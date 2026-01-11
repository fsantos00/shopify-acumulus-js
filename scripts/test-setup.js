/**
 * Test Setup Script
 *
 * Verifies that the basic infrastructure is working:
 * - Configuration loading
 * - Logger functionality
 * - Environment variables
 *
 * Run with: node scripts/test-setup.js
 */

console.log('🧪 Testing Shopify-Acumulus Setup...\n');

// Test 1: Check if .env file exists
const fs = require('fs');
const path = require('path');

const envPath = path.join(__dirname, '..', '.env');
const envExists = fs.existsSync(envPath);

console.log('1. Environment File Check:');
if (envExists) {
  console.log('   ✅ .env file found');
} else {
  console.log('   ❌ .env file NOT found');
  console.log('   📝 Action required: Copy .env.example to .env and fill in your credentials');
  console.log('   Command: cp .env.example .env (Mac/Linux) or copy .env.example .env (Windows)\n');
  process.exit(1);
}

// Test 2: Load and validate configuration
console.log('\n2. Configuration Loading:');
try {
  const config = require('../src/config/config');
  console.log('   ✅ Configuration loaded successfully');
  console.log(`   Environment: ${config.server.nodeEnv}`);
  console.log(`   Port: ${config.server.port}`);
  console.log(`   Shopify Store: ${config.shopify.storeUrl || '(not set)'}`);
  console.log(`   Acumulus Mode: ${config.acumulus.testMode ? 'TEST' : 'PRODUCTION'}`);
  console.log(
    `   Database: ${config.database.user}@${config.database.host}:${config.database.port}/${config.database.database}`
  );
} catch (error) {
  console.log('   ❌ Configuration failed to load');
  console.log(`   Error: ${error.message}\n`);
  process.exit(1);
}

// Test 3: Test logger
console.log('\n3. Logger Test:');
try {
  const logger = require('../src/utils/logger');

  // Create logs directory if it doesn't exist
  const logsDir = path.join(__dirname, '..', 'logs');
  if (!fs.existsSync(logsDir)) {
    fs.mkdirSync(logsDir, { recursive: true });
  }

  logger.debug('Debug message test');
  logger.info('Info message test', { testData: 'example' });
  logger.warn('Warning message test');

  console.log('   ✅ Logger working correctly');
  console.log(`   Log files will be in: ${logsDir}`);
} catch (error) {
  console.log('   ❌ Logger failed');
  console.log(`   Error: ${error.message}\n`);
  process.exit(1);
}

// Test 4: Check database credentials (without connecting)
console.log('\n4. Database Configuration Check:');
const config = require('../src/config/config');

const requiredDbFields = {
  DB_HOST: config.database.host,
  DB_PORT: config.database.port,
  DB_NAME: config.database.database,
  DB_USER: config.database.user,
  DB_PASSWORD: config.database.password,
};

let dbConfigComplete = true;
Object.entries(requiredDbFields).forEach(([key, value]) => {
  if (!value) {
    console.log(`   ❌ Missing: ${key}`);
    dbConfigComplete = false;
  }
});

if (dbConfigComplete) {
  console.log('   ✅ All database credentials configured');
  console.log('   📝 Next step: Run "node scripts/setup-db.js" to create the database schema');
} else {
  console.log('   ⚠️  Database credentials incomplete');
  console.log('   📝 Action required: Fill in database credentials in .env file');
}

// Test 5: Check Shopify credentials (Client Credentials Grant)
console.log('\n5. Shopify Configuration Check (Client Credentials Grant):');
const shopifyComplete =
  config.shopify.clientId && config.shopify.clientSecret && config.shopify.storeUrl;

if (shopifyComplete) {
  console.log('   ✅ Shopify credentials configured');
  console.log(`   Store: ${config.shopify.storeUrl}`);
  console.log(`   API Version: ${config.shopify.apiVersion}`);
} else {
  console.log('   ⚠️  Shopify credentials incomplete');
  if (!config.shopify.clientId) console.log('   ❌ Missing: SHOPIFY_CLIENT_ID');
  if (!config.shopify.clientSecret) console.log('   ❌ Missing: SHOPIFY_CLIENT_SECRET');
  if (!config.shopify.storeUrl) console.log('   ❌ Missing: SHOPIFY_STORE_URL');
}

// Test 6: Check Acumulus credentials
console.log('\n6. Acumulus Configuration Check:');
const acumulusComplete =
  config.acumulus.contractCode && config.acumulus.username && config.acumulus.password;

if (acumulusComplete) {
  console.log('   ✅ Acumulus credentials configured');
  console.log(
    `   Mode: ${config.acumulus.testMode ? 'TEST (sandbox)' : 'PRODUCTION (live invoices!)'}`
  );
} else {
  console.log('   ⚠️  Acumulus credentials incomplete');
  if (!config.acumulus.contractCode) console.log('   ❌ Missing: ACUMULUS_CONTRACT_CODE');
  if (!config.acumulus.username) console.log('   ❌ Missing: ACUMULUS_USERNAME');
  if (!config.acumulus.password) console.log('   ❌ Missing: ACUMULUS_PASSWORD');
}

// Summary
console.log('\n' + '='.repeat(70));
console.log('📊 SETUP SUMMARY');
console.log('='.repeat(70));

if (envExists && dbConfigComplete && shopifyComplete && acumulusComplete) {
  console.log('✅ All configuration complete!');
  console.log('\n📝 Next Steps:');
  console.log('   1. Install PostgreSQL if not already installed');
  console.log('   2. Run: node scripts/setup-db.js (creates database schema)');
  console.log('   3. Run: node scripts/test-connection.js (tests all connections)');
  console.log('   4. Run: npm start (starts the webhook server)');
} else {
  console.log('⚠️  Configuration incomplete');
  console.log('\n📝 Required Actions:');
  if (!envExists) console.log('   - Create .env file from .env.example');
  if (!dbConfigComplete) console.log('   - Fill in database credentials');
  if (!shopifyComplete) console.log('   - Fill in Shopify credentials');
  if (!acumulusComplete) console.log('   - Fill in Acumulus credentials');
}

console.log('\n');
