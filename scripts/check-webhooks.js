#!/usr/bin/env node

/**
 * Check and manage Shopify webhooks
 *
 * Usage:
 *   node scripts/check-webhooks.js list     - List all registered webhooks
 *   node scripts/check-webhooks.js setup    - Register required webhooks
 */

const config = require('../src/config/config');
const shopifyAuthService = require('../src/services/shopify-auth.service');

const storeHost = config.shopify.storeUrl
  .replace('https://', '')
  .replace('http://', '')
  .split('.')[0];
const apiVersion = config.shopify.apiVersion;
const BASE_URL = `https://${storeHost}.myshopify.com/admin/api/${apiVersion}`;

const WEBHOOK_BASE_URL = config.webhook.baseUrl || process.env.WEBHOOK_BASE_URL;

const REQUIRED_WEBHOOKS = [
  { topic: 'orders/paid', path: '/webhooks/orders/paid' },
  { topic: 'orders/cancelled', path: '/webhooks/orders/cancelled' },
  { topic: 'orders/fulfilled', path: '/webhooks/orders/fulfilled' },
  { topic: 'refunds/create', path: '/webhooks/refunds/create' },
];

async function listWebhooks() {
  console.log('📋 Listing registered webhooks...\n');

  const accessToken = await shopifyAuthService.getAccessToken();

  const response = await fetch(`${BASE_URL}/webhooks.json`, {
    headers: {
      'X-Shopify-Access-Token': accessToken,
      'Content-Type': 'application/json',
    },
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Failed to list webhooks: ${response.status} - ${text}`);
  }

  const data = await response.json();
  const webhooks = data.webhooks || [];

  if (webhooks.length === 0) {
    console.log('⚠️  No webhooks registered!\n');
    console.log('Run: node scripts/check-webhooks.js setup');
    return;
  }

  console.log(`Found ${webhooks.length} webhook(s):\n`);
  webhooks.forEach((wh, i) => {
    console.log(`${i + 1}. ${wh.topic}`);
    console.log(`   URL: ${wh.address}`);
    console.log(`   Format: ${wh.format}`);
    console.log(`   Created: ${wh.created_at}`);
    console.log('');
  });
}

async function setupWebhooks() {
  if (!WEBHOOK_BASE_URL) {
    console.error('❌ WEBHOOK_BASE_URL not set in .env');
    console.error('   Set it to your ngrok URL (e.g., https://xxx.ngrok-free.dev)');
    process.exit(1);
  }

  console.log(`🔧 Setting up webhooks with base URL: ${WEBHOOK_BASE_URL}\n`);

  const accessToken = await shopifyAuthService.getAccessToken();

  // First, list existing webhooks
  const listResponse = await fetch(`${BASE_URL}/webhooks.json`, {
    headers: {
      'X-Shopify-Access-Token': accessToken,
      'Content-Type': 'application/json',
    },
  });

  const existingData = await listResponse.json();
  const existingWebhooks = existingData.webhooks || [];

  for (const webhook of REQUIRED_WEBHOOKS) {
    const fullUrl = `${WEBHOOK_BASE_URL}${webhook.path}`;

    // Check if already exists
    const existing = existingWebhooks.find((w) => w.topic === webhook.topic);

    if (existing) {
      if (existing.address === fullUrl) {
        console.log(`✅ ${webhook.topic} - already configured correctly`);
        continue;
      } else {
        // Delete old webhook
        console.log(`🔄 ${webhook.topic} - updating URL...`);
        await fetch(`${BASE_URL}/webhooks/${existing.id}.json`, {
          method: 'DELETE',
          headers: {
            'X-Shopify-Access-Token': accessToken,
          },
        });
      }
    }

    // Create webhook
    const createResponse = await fetch(`${BASE_URL}/webhooks.json`, {
      method: 'POST',
      headers: {
        'X-Shopify-Access-Token': accessToken,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        webhook: {
          topic: webhook.topic,
          address: fullUrl,
          format: 'json',
        },
      }),
    });

    if (createResponse.ok) {
      console.log(`✅ ${webhook.topic} -> ${fullUrl}`);
    } else {
      const error = await createResponse.text();
      console.error(`❌ ${webhook.topic} - Failed: ${error}`);
    }
  }

  console.log('\n✅ Webhook setup complete!');
}

async function main() {
  const command = process.argv[2] || 'list';

  try {
    if (command === 'list') {
      await listWebhooks();
    } else if (command === 'setup') {
      await setupWebhooks();
    } else {
      console.log('Usage:');
      console.log('  node scripts/check-webhooks.js list   - List webhooks');
      console.log('  node scripts/check-webhooks.js setup  - Register webhooks');
    }
  } catch (error) {
    console.error('❌ Error:', error.message);
    process.exit(1);
  }
}

main();
