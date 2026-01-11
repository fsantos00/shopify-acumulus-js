/**
 * Test Acumulus Invoice Template - All VAT Scenarios
 *
 * Creates test invoices for all 4 VAT scenarios to verify your template
 * handles different cases correctly.
 *
 * Usage:
 *   node scripts/test-template-scenarios.js [scenario]
 *
 * Scenarios:
 *   1 - NL B2C (21% Dutch VAT)
 *   2 - EU B2C (19% German VAT - OSS)
 *   3 - EU B2B (0% Reverse Charge)
 *   4 - Non-EU Export (0% VAT)
 *   all - All scenarios (default)
 */

require('dotenv').config();
const acumulusService = require('../src/services/acumulus.service');
const { formatDate } = require('../src/utils/format-date');

const scenario = process.argv[2] || 'all';

/**
 * Test Scenario 1: NL B2C (Dutch consumer, 21% VAT)
 */
async function testNLB2C() {
  console.log('🇳🇱 Scenario 1: Netherlands B2C (21% Dutch VAT)\n');

  const invoice = {
    customer: {
      type: 1,
      contactname: 'Piet Jansen',
      companyname1: '',
      address1: 'Kalverstraat 100',
      address2: '',
      postalcode: '1012 PH',
      city: 'Amsterdam',
      countrycode: 'NL',
      vatnumber: '',
      telephone: '+31 20 1234567',
      email: 'piet@example.nl',
      overwriteifexists: 1,
      mark: 'Test - NL B2C Customer',
    },
    invoice: {
      concept: 1,
      issuedate: formatDate(new Date()),
      costcenter: parseInt(process.env.ACUMULUS_COST_CENTER || '0', 10),
      template: parseInt(process.env.ACUMULUS_TEMPLATE_ID || '1', 10),
      invoicenumber: 'SHOPIFY-TEST-NL-B2C',
      description: 'Test: NL Consumer - 21% Dutch VAT',
      paymentstatus: 2,
      paymentdate: formatDate(new Date()),
      line: [
        {
          itemnumber: 'PROD-001',
          product: 'Smartphone Case',
          nature: 'Product',
          unitprice: '16.53',
          quantity: 1,
          vatrate: 21,
          vatamount: '3.47',
        },
        {
          itemnumber: 'SHIPPING',
          product: 'Shipping - Standard Delivery',
          nature: 'Service',
          unitprice: '4.13',
          quantity: 1,
          vatrate: 21,
          vatamount: '0.87',
        },
      ],
    },
  };

  return await createTestInvoice(invoice, 'NL B2C');
}

/**
 * Test Scenario 2: EU B2C (German consumer, 19% German VAT - OSS)
 */
async function testEUB2C() {
  console.log('🇪🇺 Scenario 2: EU B2C - Germany (19% German VAT via OSS)\n');

  const invoice = {
    customer: {
      type: 1,
      contactname: 'Hans Mueller',
      companyname1: '',
      address1: 'Hauptstrasse 42',
      address2: '',
      postalcode: '10115',
      city: 'Berlin',
      countrycode: 'DE',
      vatnumber: '',
      telephone: '+49 30 12345678',
      email: 'hans@example.de',
      overwriteifexists: 1,
      mark: 'Test - EU B2C Customer (Germany)',
    },
    invoice: {
      concept: 1,
      issuedate: formatDate(new Date()),
      costcenter: parseInt(process.env.ACUMULUS_COST_CENTER || '0', 10),
      template: parseInt(process.env.ACUMULUS_TEMPLATE_ID || '1', 10),
      invoicenumber: 'SHOPIFY-TEST-EU-B2C',
      description: 'Test: EU Consumer - 19% German VAT (OSS)',
      paymentstatus: 2,
      paymentdate: formatDate(new Date()),
      line: [
        {
          itemnumber: 'PROD-001',
          product: 'Smartphone Case',
          nature: 'Product',
          unitprice: '16.81', // €20.00 / 1.19
          quantity: 1,
          vatrate: 19, // German VAT rate
          vatamount: '3.19',
        },
        {
          itemnumber: 'SHIPPING',
          product: 'Shipping - Express EU Delivery',
          nature: 'Service',
          unitprice: '4.20', // €5.00 / 1.19
          quantity: 1,
          vatrate: 19,
          vatamount: '0.80',
        },
      ],
    },
  };

  return await createTestInvoice(invoice, 'EU B2C (OSS)');
}

/**
 * Test Scenario 3: EU B2B (German business, 0% Reverse Charge)
 */
async function testEUB2B() {
  console.log('🏢 Scenario 3: EU B2B - Germany (0% Reverse Charge)\n');

  const invoice = {
    customer: {
      type: 2, // Business
      contactname: 'Klaus Schmidt',
      companyname1: 'Schmidt GmbH',
      companyname2: '',
      address1: 'Industriestrasse 15',
      address2: '',
      postalcode: '80331',
      city: 'Munich',
      countrycode: 'DE',
      vatnumber: 'DE123456789', // Valid format German VAT number
      telephone: '+49 89 12345678',
      email: 'info@schmidt-gmbh.de',
      overwriteifexists: 1,
      mark: 'Test - EU B2B Customer (Germany)',
    },
    invoice: {
      concept: 1,
      issuedate: formatDate(new Date()),
      costcenter: parseInt(process.env.ACUMULUS_COST_CENTER || '0', 10),
      template: parseInt(process.env.ACUMULUS_TEMPLATE_ID || '1', 10),
      invoicenumber: 'SHOPIFY-TEST-EU-B2B',
      description: 'Test: EU Business - 0% Reverse Charge',
      paymentstatus: 2,
      paymentdate: formatDate(new Date()),
      line: [
        {
          itemnumber: 'PROD-001',
          product: 'Smartphone Case (Bulk Order)',
          nature: 'Product',
          unitprice: '20.00',
          quantity: 10,
          vatrate: 0, // 0% - Reverse Charge
          vatamount: '0.00',
        },
        {
          itemnumber: 'SHIPPING',
          product: 'Shipping - Business Freight',
          nature: 'Service',
          unitprice: '15.00',
          quantity: 1,
          vatrate: 0,
          vatamount: '0.00',
        },
      ],
    },
  };

  return await createTestInvoice(invoice, 'EU B2B (Reverse Charge)');
}

/**
 * Test Scenario 4: Non-EU Export (UK customer, 0% VAT)
 */
async function testNonEUExport() {
  console.log('🌍 Scenario 4: Non-EU Export - UK (0% VAT)\n');

  const invoice = {
    customer: {
      type: 1,
      contactname: 'John Smith',
      companyname1: '',
      address1: '10 Downing Street',
      address2: '',
      postalcode: 'SW1A 2AA',
      city: 'London',
      countrycode: 'GB',
      vatnumber: '',
      telephone: '+44 20 1234 5678',
      email: 'john@example.co.uk',
      overwriteifexists: 1,
      mark: 'Test - Non-EU Export Customer (UK)',
    },
    invoice: {
      concept: 1,
      issuedate: formatDate(new Date()),
      costcenter: parseInt(process.env.ACUMULUS_COST_CENTER || '0', 10),
      template: parseInt(process.env.ACUMULUS_TEMPLATE_ID || '1', 10),
      invoicenumber: 'SHOPIFY-TEST-EXPORT',
      description: 'Test: Non-EU Export - 0% VAT',
      paymentstatus: 2,
      paymentdate: formatDate(new Date()),
      line: [
        {
          itemnumber: 'PROD-001',
          product: 'Smartphone Case',
          nature: 'Product',
          unitprice: '20.00',
          quantity: 1,
          vatrate: 0, // 0% - Export
          vatamount: '0.00',
        },
        {
          itemnumber: 'SHIPPING',
          product: 'International Shipping',
          nature: 'Service',
          unitprice: '12.00',
          quantity: 1,
          vatrate: 0,
          vatamount: '0.00',
        },
      ],
    },
  };

  return await createTestInvoice(invoice, 'Non-EU Export');
}

/**
 * Create test invoice in Acumulus
 */
async function createTestInvoice(invoiceData, scenarioName) {
  const validation = acumulusService.validateInvoiceData(invoiceData);
  if (!validation.valid) {
    console.error('❌ Invoice validation failed:');
    validation.errors.forEach((error) => console.error(`   - ${error}`));
    return false;
  }

  try {
    const result = await acumulusService.createInvoice(
      invoiceData,
      invoiceData.invoice.invoicenumber
    );

    if (result.success) {
      console.log(`✅ Success! ${scenarioName} test invoice created`);
      console.log(`   Invoice Number: ${result.invoiceNumber}`);
      console.log(`   Invoice ID: ${result.invoiceId}\n`);
      return true;
    } else {
      console.error(`❌ Failed to create ${scenarioName} invoice`);
      console.error(`   Error: ${result.error}\n`);
      return false;
    }
  } catch (error) {
    console.error(`❌ Error creating ${scenarioName} invoice:`);
    console.error(`   ${error.message}\n`);
    return false;
  }
}

/**
 * Run tests
 */
async function runTests() {
  console.log('🧪 Testing Acumulus Invoice Template - All VAT Scenarios\n');
  console.log('═══════════════════════════════════════════════════════\n');

  const results = {
    nlB2C: false,
    euB2C: false,
    euB2B: false,
    nonEU: false,
  };

  if (scenario === 'all' || scenario === '1') {
    results.nlB2C = await testNLB2C();
    console.log('───────────────────────────────────────────────────────\n');
  }

  if (scenario === 'all' || scenario === '2') {
    results.euB2C = await testEUB2C();
    console.log('───────────────────────────────────────────────────────\n');
  }

  if (scenario === 'all' || scenario === '3') {
    results.euB2B = await testEUB2B();
    console.log('───────────────────────────────────────────────────────\n');
  }

  if (scenario === 'all' || scenario === '4') {
    results.nonEU = await testNonEUExport();
    console.log('───────────────────────────────────────────────────────\n');
  }

  // Summary
  console.log('📊 Test Summary\n');
  console.log('═══════════════════════════════════════════════════════\n');

  if (scenario === 'all') {
    const total = Object.values(results).filter(Boolean).length;
    const totalTests = Object.values(results).length;

    console.log(`✅ Scenario 1 (NL B2C): ${results.nlB2C ? 'PASS' : 'FAIL'}`);
    console.log(`✅ Scenario 2 (EU B2C): ${results.euB2C ? 'PASS' : 'FAIL'}`);
    console.log(`✅ Scenario 3 (EU B2B): ${results.euB2B ? 'PASS' : 'FAIL'}`);
    console.log(`✅ Scenario 4 (Export): ${results.nonEU ? 'PASS' : 'FAIL'}`);
    console.log('');
    console.log(`Total: ${total}/${totalTests} scenarios passed\n`);
  }

  console.log('👀 View your test invoices:\n');
  console.log('1. Log in to Acumulus');
  console.log('2. Go to Verkoop → Conceptfacturen');
  console.log('3. Look for invoices starting with "SHOPIFY-TEST-"');
  console.log('4. Check if each scenario displays correctly:\n');
  console.log('   ✓ NL B2C: Should show 21% VAT');
  console.log('   ✓ EU B2C: Should show 19% VAT (OSS note)');
  console.log('   ✓ EU B2B: Should show 0% with "Reverse Charge" note');
  console.log('   ✓ Export: Should show 0% with "Export" note\n');
  console.log('💡 Delete these test invoices when done testing\n');
}

// Run tests
runTests().catch((error) => {
  console.error('❌ Unexpected error:');
  console.error(error);
  process.exit(1);
});
