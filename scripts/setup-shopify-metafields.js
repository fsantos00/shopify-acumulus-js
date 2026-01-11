#!/usr/bin/env node

/**
 * Setup Shopify Order Metafield Definitions
 *
 * Creates the required metafield definitions in Shopify for storing
 * Acumulus invoice data on orders.
 *
 * Usage:
 *   node scripts/setup-shopify-metafields.js
 *
 * Requirements:
 *   - SHOPIFY_STORE_URL, SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET in .env
 *   - App needs write_orders scope
 */

const config = require('../src/config/config');
const { fetchWithTimeout } = require('../src/utils/fetch-with-timeout');
const shopifyAuthService = require('../src/services/shopify-auth.service');

const storeHost = config.shopify.storeUrl
  .replace('https://', '')
  .replace('http://', '')
  .split('.')[0];
const apiVersion = config.shopify.apiVersion;
const GRAPHQL_URL = `https://${storeHost}.myshopify.com/admin/api/${apiVersion}/graphql.json`;

const METAFIELD_DEFINITIONS = [
  {
    name: 'Invoice Number',
    namespace: 'acumulus',
    key: 'invoice_number',
    description: 'Acumulus invoice number for this order',
    type: 'single_line_text_field',
  },
  {
    name: 'Invoice PDF URL',
    namespace: 'acumulus',
    key: 'invoice_pdf_url',
    description: 'URL to download the invoice PDF from Acumulus',
    type: 'url',
  },
  {
    name: 'Invoice Status',
    namespace: 'acumulus',
    key: 'invoice_status',
    description: 'Current invoice status (invoiced, credited, failed)',
    type: 'single_line_text_field',
  },
  {
    name: 'Credit Note Number',
    namespace: 'acumulus',
    key: 'credit_note_number',
    description: 'Acumulus credit note number for refunded orders',
    type: 'single_line_text_field',
  },
  {
    name: 'Credit Note PDF URL',
    namespace: 'acumulus',
    key: 'credit_note_pdf_url',
    description: 'URL to download the credit note PDF from Acumulus',
    type: 'url',
  },
];

async function graphqlRequest(query, variables = {}) {
  const accessToken = await shopifyAuthService.getAccessToken();
  const response = await fetchWithTimeout(
    GRAPHQL_URL,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Shopify-Access-Token': accessToken,
      },
      body: JSON.stringify({ query, variables }),
    },
    30000
  );

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`GraphQL request failed: ${response.status} - ${text}`);
  }

  const data = await response.json();

  if (data.errors) {
    throw new Error(`GraphQL errors: ${JSON.stringify(data.errors)}`);
  }

  return data;
}

async function getExistingDefinitions() {
  const query = `
    query {
      metafieldDefinitions(first: 50, ownerType: ORDER, namespace: "acumulus") {
        nodes {
          id
          namespace
          key
          name
        }
      }
    }
  `;

  const result = await graphqlRequest(query);
  return result.data.metafieldDefinitions.nodes;
}

async function createMetafieldDefinition(definition) {
  const query = `
    mutation CreateMetafieldDefinition($definition: MetafieldDefinitionInput!) {
      metafieldDefinitionCreate(definition: $definition) {
        createdDefinition {
          id
          namespace
          key
          name
        }
        userErrors {
          field
          message
        }
      }
    }
  `;

  const variables = {
    definition: {
      name: definition.name,
      namespace: definition.namespace,
      key: definition.key,
      description: definition.description,
      type: definition.type,
      ownerType: 'ORDER',
    },
  };

  const result = await graphqlRequest(query, variables);

  if (result.data.metafieldDefinitionCreate.userErrors.length > 0) {
    const errors = result.data.metafieldDefinitionCreate.userErrors;
    throw new Error(`Failed to create: ${JSON.stringify(errors)}`);
  }

  return result.data.metafieldDefinitionCreate.createdDefinition;
}

async function main() {
  console.log('='.repeat(60));
  console.log('  SHOPIFY METAFIELD DEFINITIONS SETUP');
  console.log('='.repeat(60));
  console.log();
  console.log(`Store: ${config.shopify.storeUrl}`);
  console.log(`API Version: ${apiVersion}`);
  console.log();

  // Check existing definitions
  console.log('Checking existing metafield definitions...');
  let existing;
  try {
    existing = await getExistingDefinitions();
    console.log(`Found ${existing.length} existing definition(s) in 'acumulus' namespace`);
  } catch (error) {
    console.error('Failed to fetch existing definitions:', error.message);
    process.exit(1);
  }

  const existingKeys = new Set(existing.map((d) => d.key));

  console.log();
  console.log('-'.repeat(60));
  console.log('Creating metafield definitions...');
  console.log('-'.repeat(60));

  let created = 0;
  let skipped = 0;

  for (const definition of METAFIELD_DEFINITIONS) {
    const fullKey = `${definition.namespace}.${definition.key}`;

    if (existingKeys.has(definition.key)) {
      console.log(`  [SKIP] ${fullKey} - already exists`);
      skipped++;
      continue;
    }

    try {
      await createMetafieldDefinition(definition);
      console.log(`  [OK]   ${fullKey} - created`);
      created++;
    } catch (error) {
      console.error(`  [FAIL] ${fullKey} - ${error.message}`);
    }
  }

  console.log();
  console.log('='.repeat(60));
  console.log(`  COMPLETE: ${created} created, ${skipped} skipped`);
  console.log('='.repeat(60));
  console.log();
  console.log('Metafields will now appear in Shopify Admin:');
  console.log('  Orders > [any order] > Metafields section');
  console.log();
}

main().catch((error) => {
  console.error('Setup failed:', error.message);
  process.exit(1);
});
