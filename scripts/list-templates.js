#!/usr/bin/env node

/**
 * List Acumulus Invoice Templates
 *
 * Fetches and displays all available invoice templates from your Acumulus account.
 * Use this to find the template IDs for ACUMULUS_TEMPLATE_ID and ACUMULUS_CREDIT_NOTE_TEMPLATE_ID.
 *
 * Usage:
 *   node scripts/list-templates.js
 *
 * Requirements:
 *   - ACUMULUS_CONTRACT_CODE, ACUMULUS_USERNAME, ACUMULUS_PASSWORD in .env
 */

const config = require('../src/config/config');
const { fetchWithTimeout } = require('../src/utils/fetch-with-timeout');

const API_URL = `${config.acumulus.baseUrl}/picklists/picklist_invoicetemplates.php`;

async function listTemplates() {
  console.log('='.repeat(60));
  console.log('  ACUMULUS INVOICE TEMPLATES');
  console.log('='.repeat(60));
  console.log();

  try {
    // Build XML request
    const xmlRequest = `<?xml version="1.0" encoding="UTF-8"?>
<myxml>
  <contract>
    <contractcode>${config.acumulus.contractCode}</contractcode>
    <username>${config.acumulus.username}</username>
    <password>${config.acumulus.password}</password>
  </contract>
  <format>json</format>
</myxml>`;

    // Make API request
    const formData = new URLSearchParams();
    formData.append('xmlstring', xmlRequest);

    const response = await fetchWithTimeout(
      API_URL,
      {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: 'application/json',
          'User-Agent': 'Shopify-Acumulus-Integration/1.0',
        },
        body: formData.toString(),
      },
      30000
    );

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}: ${response.statusText}`);
    }

    const data = await response.json();

    // Check for errors
    if (data.errors?.error?.length > 0) {
      const errors = data.errors.error.map((e) => `${e.code}: ${e.message}`).join('; ');
      throw new Error(`Acumulus API errors: ${errors}`);
    }

    // Extract templates
    const templates = data.invoicetemplates?.invoicetemplate || [];

    if (!templates || templates.length === 0) {
      console.log('No templates found in your Acumulus account.');
      console.log();
      console.log('To create templates:');
      console.log('  1. Go to Acumulus > Beheer > Sjablonen > Facturen');
      console.log('  2. Create templates for invoices and credit notes');
      return;
    }

    // Handle single template (API returns object instead of array)
    const templateList = Array.isArray(templates) ? templates : [templates];

    console.log(`Found ${templateList.length} template(s):`);
    console.log();
    console.log('-'.repeat(60));
    console.log('  ID    | Name');
    console.log('-'.repeat(60));

    for (const template of templateList) {
      const id = String(template.invoicetemplateid || '?').padStart(5);
      const name = template.invoicetemplatename || '(unnamed)';
      console.log(`  ${id}  | ${name}`);
    }

    console.log('-'.repeat(60));
    console.log();
    console.log('Usage in .env:');
    console.log();
    console.log('  # For pre-paid webshop orders (Shopify)');
    console.log('  ACUMULUS_TEMPLATE_ID=<id>');
    console.log();
    console.log('  # For credit notes (refunds)');
    console.log('  ACUMULUS_CREDIT_NOTE_TEMPLATE_ID=<id>');
    console.log();
  } catch (error) {
    console.error('Error fetching templates:', error.message);
    console.log();
    console.log('Troubleshooting:');
    console.log('  - Check ACUMULUS_CONTRACT_CODE in .env');
    console.log('  - Check ACUMULUS_USERNAME and ACUMULUS_PASSWORD in .env');
    console.log('  - Verify API user has correct permissions in Acumulus');
    process.exit(1);
  }
}

listTemplates();
