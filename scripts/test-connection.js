/**
 * Connection Test Script
 *
 * Tests connectivity to all external services:
 * - PostgreSQL database
 * - Acumulus API
 * - Shopify API (optional)
 *
 * Usage: node scripts/test-connection.js
 */

const config = require('../src/config/config');
const db = require('../src/services/database.service');
const shopifyAuthService = require('../src/services/shopify-auth.service');

console.log('🔌 Connection Test Script\n');
console.log('='.repeat(70));
console.log('Testing connectivity to all external services...');
console.log('='.repeat(70) + '\n');

/**
 * Test PostgreSQL connection
 */
async function testDatabase() {
  console.log('1️⃣  Testing PostgreSQL Database...');
  try {
    const result = await db.testConnection();
    if (result) {
      console.log('   ✅ Database connection successful');

      // Check if tables exist
      const pool = db.getPool();
      const tablesResult = await pool.query(`
        SELECT COUNT(*) as count
        FROM information_schema.tables
        WHERE table_schema = 'public'
        AND table_name IN ('order_invoices', 'webhook_log')
      `);

      const tableCount = parseInt(tablesResult.rows[0].count, 10);
      if (tableCount === 2) {
        console.log('   ✅ Database schema exists (2 tables found)');
      } else {
        console.log(`   ⚠️  Database schema incomplete (${tableCount}/2 tables found)`);
        console.log('   📝 Run: node scripts/setup-db.js');
      }

      return true;
    } else {
      console.log('   ❌ Database connection failed');
      return false;
    }
  } catch (error) {
    console.log('   ❌ Database test failed');
    console.log(`   Error: ${error.message}`);
    return false;
  }
}

/**
 * Test Acumulus API connection
 */
async function testAcumulus() {
  console.log('\n2️⃣  Testing Acumulus API...');

  if (!config.acumulus.contractCode || !config.acumulus.username || !config.acumulus.password) {
    console.log('   ⚠️  Acumulus credentials not configured');
    console.log('   📝 Fill in ACUMULUS_* variables in .env file');
    return false;
  }

  try {
    // Prepare XML request body (Acumulus requires XML format)
    const xmlRequest = `<?xml version="1.0" encoding="UTF-8"?>
<myxml>
  <contract>
    <contractcode>${config.acumulus.contractCode}</contractcode>
    <username>${config.acumulus.username}</username>
    <password>${config.acumulus.password}</password>
  </contract>
  <format>json</format>
</myxml>`;

    // Acumulus API expects form-urlencoded with xmlstring parameter
    const formData = new URLSearchParams();
    formData.append('xmlstring', xmlRequest);

    // Test by fetching account info
    const response = await fetch(`${config.acumulus.baseUrl}/general/general_about.php`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
      },
      body: formData.toString(),
    });

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();

    // Check for API errors
    if (data.errors && data.errors.error && data.errors.error.length > 0) {
      console.log('   ❌ Acumulus API authentication failed');
      data.errors.error.forEach((error) => {
        console.log(`   Error [${error.code}]: ${error.message}`);
      });
      console.log('   📝 Check your Acumulus credentials in .env file');
      return false;
    }

    console.log('   ✅ Acumulus API connection successful');
    console.log(`   Mode: ${config.acumulus.testMode ? 'TEST (sandbox)' : 'PRODUCTION'}`);
    console.log(`   Contract: ${config.acumulus.contractCode}`);
    if (data.about) {
      console.log(`   Version: ${data.about.versioninformation || 'N/A'}`);
    }

    return true;
  } catch (error) {
    console.log('   ❌ Acumulus API test failed');
    console.log(`   Error: ${error.message}`);
    return false;
  }
}

/**
 * Normalize store URL to extract store name
 * Handles: "my-store", "my-store.myshopify.com", "https://my-store.myshopify.com"
 */
function normalizeStoreUrl(storeUrl) {
  let store = storeUrl;
  // Remove protocol if present
  store = store.replace('https://', '').replace('http://', '');
  // Extract store name if full myshopify.com URL
  if (store.includes('.myshopify.com')) {
    store = store.split('.')[0];
  }
  // Remove any trailing slashes or paths
  store = store.split('/')[0];
  return store;
}

/**
 * Test Shopify API connection using Client Credentials Grant
 */
async function testShopify() {
  console.log('\n3️⃣  Testing Shopify API (Client Credentials Grant)...');

  if (!config.shopify.storeUrl || !config.shopify.clientId || !config.shopify.clientSecret) {
    console.log('   ⚠️  Shopify credentials not configured');
    console.log(
      '   📝 Fill in SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET, and SHOPIFY_STORE_URL in .env file'
    );
    return false;
  }

  try {
    // First, test token exchange
    console.log('   Testing token exchange...');
    const accessToken = await shopifyAuthService.getAccessToken();
    console.log('   ✅ Token obtained successfully');

    const tokenInfo = shopifyAuthService.getTokenInfo();
    console.log(`   Token expires in: ${tokenInfo.expiresIn} seconds`);
    if (tokenInfo.scopes) {
      console.log(`   Scopes: ${tokenInfo.scopes}`);
    }

    // Now test the API
    const storeName = normalizeStoreUrl(config.shopify.storeUrl);
    const apiVersion = config.shopify.apiVersion;
    const shopifyUrl = `https://${storeName}.myshopify.com/admin/api/${apiVersion}/shop.json`;

    console.log(`   URL: ${shopifyUrl}`);

    const response = await fetch(shopifyUrl, {
      headers: {
        'X-Shopify-Access-Token': accessToken,
      },
    });

    if (response.status === 401) {
      throw new Error('401 Unauthorized: Token may be invalid or expired');
    }
    if (response.status === 403) {
      throw new Error('403 Forbidden: Check app has required scopes (read_orders, write_orders)');
    }
    if (response.status === 404) {
      const body = await response.text();
      console.log(`   Response body: ${body.substring(0, 200)}`);
      throw new Error(
        '404 Not Found: Store URL may be incorrect or store does not exist.\n' +
          '   Verify SHOPIFY_STORE_URL is correct (e.g., "my-store" or "my-store.myshopify.com")'
      );
    }
    if (!response.ok) {
      const body = await response.text();
      throw new Error(
        `HTTP ${response.status}: ${response.statusText}\n   Body: ${body.substring(0, 200)}`
      );
    }

    const data = await response.json();

    console.log('   ✅ Shopify API connection successful');
    console.log(`   Store: ${data.shop.name}`);
    console.log(`   Domain: ${data.shop.domain}`);
    console.log(`   Currency: ${data.shop.currency}`);
    console.log(`   API Version: ${apiVersion}`);

    return true;
  } catch (error) {
    console.log('   ❌ Shopify API test failed');
    console.log(`   Error: ${error.message}`);
    console.log('   💡 Check your Shopify credentials and store URL');
    return false;
  }
}

/**
 * Main test function
 */
async function runTests() {
  const results = {
    database: false,
    acumulus: false,
    shopify: false,
  };

  results.database = await testDatabase();
  results.acumulus = await testAcumulus();
  results.shopify = await testShopify();

  // Summary
  console.log('\n' + '='.repeat(70));
  console.log('📊 CONNECTION TEST SUMMARY');
  console.log('='.repeat(70));

  const allPassed = results.database && results.acumulus;

  if (allPassed) {
    console.log('✅ All critical connections successful!');
    console.log('\n📝 Next Steps:');
    console.log('   1. Register webhooks: node scripts/setup-webhooks.js');
    console.log('   2. Start server: npm start');
    console.log('   3. Test with a real order in Shopify\n');
  } else {
    console.log('⚠️  Some connections failed');
    console.log('\n📝 Fix the failing connections before proceeding:');
    if (!results.database) {
      console.log('   - Database: Check PostgreSQL is running and credentials are correct');
    }
    if (!results.acumulus) {
      console.log('   - Acumulus: Verify API credentials in Acumulus dashboard');
    }
    if (!results.shopify) console.log('   - Shopify: (Optional) Verify store URL and access token');
    console.log('');
  }

  // Close database connection
  await db.close();

  process.exit(allPassed ? 0 : 1);
}

// Run all tests
runTests().catch((error) => {
  console.error('\n❌ Unexpected error:', error);
  process.exit(1);
});
