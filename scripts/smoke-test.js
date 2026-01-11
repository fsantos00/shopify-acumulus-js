#!/usr/bin/env node
/**
 * E2E Smoke Test for Shopify-Acumulus Integration
 *
 * Tests the complete invoice creation flow:
 * 1. VAT determination
 * 2. Order transformation
 * 3. Invoice validation
 * 4. Acumulus API invoice creation
 * 5. Database record creation
 * 6. Verification of created records
 *
 * Usage:
 *   node scripts/smoke-test.js              # Default NL B2C scenario
 *   node scripts/smoke-test.js --json       # JSON output only
 *   node scripts/smoke-test.js --no-cleanup # Skip cleanup for debugging
 *   node scripts/smoke-test.js --help       # Show help
 *
 * Requirements:
 *   - ACUMULUS_TEST_MODE=true (creates concept invoices)
 *   - Database connection available
 *   - Acumulus API credentials configured
 */

require('dotenv').config();
const config = require('../src/config/config');
const acumulusService = require('../src/services/acumulus.service');
const db = require('../src/services/database.service');
const transformService = require('../src/services/transform.service');
const vatService = require('../src/services/vat.service');
const logger = require('../src/utils/logger');

// ============================================================================
// Configuration
// ============================================================================

const args = process.argv.slice(2);
const JSON_OUTPUT = args.includes('--json');
const SKIP_CLEANUP = args.includes('--no-cleanup');
const SHOW_HELP = args.includes('--help') || args.includes('-h');

// Generate unique test ID based on timestamp
const TEST_ID = `smoke-${Date.now()}`;
// Use negative order IDs to avoid conflicts with real orders
const TEST_ORDER_ID = -(999000 + (Date.now() % 1000));
const TEST_ORDER_NUMBER = `SMOKE-${TEST_ID}`;

// ============================================================================
// Result Tracking
// ============================================================================

const result = {
  success: false,
  testId: TEST_ID,
  testOrderId: TEST_ORDER_ID,
  timestamp: new Date().toISOString(),
  mode: 'simulated',

  steps: {
    preflight: { status: 'pending', duration: null, error: null, details: {} },
    vatDetermination: { status: 'pending', duration: null, error: null, details: {} },
    transform: { status: 'pending', duration: null, error: null, details: {} },
    validation: { status: 'pending', duration: null, error: null, details: {} },
    acumulusCreate: { status: 'pending', duration: null, error: null, details: {} },
    databaseSave: { status: 'pending', duration: null, error: null, details: {} },
    verification: { status: 'pending', duration: null, error: null, details: {} },
  },

  cleanup: {
    attempted: false,
    database: false,
    acumulusNote: null,
  },

  summary: {
    totalSteps: 7,
    passed: 0,
    failed: 0,
    skipped: 0,
    duration: null,
  },
};

// ============================================================================
// Helper Functions
// ============================================================================

/**
 * Create timer for measuring step duration
 */
function createTimer() {
  const start = Date.now();
  return () => Date.now() - start;
}

/**
 * Log step result to console (unless JSON mode)
 */
function logStep(status, message, duration = null) {
  if (JSON_OUTPUT) return;

  const icons = {
    pass: '\x1b[32m[PASS]\x1b[0m',
    fail: '\x1b[31m[FAIL]\x1b[0m',
    skip: '\x1b[33m[SKIP]\x1b[0m',
    note: '\x1b[36m[NOTE]\x1b[0m',
    run: '\x1b[34m[....]\x1b[0m',
  };

  const durationStr = duration !== null ? ` (${duration}ms)` : '';
  console.log(`  ${icons[status]} ${message}${durationStr}`);
}

/**
 * Log section header
 */
function logSection(title) {
  if (JSON_OUTPUT) return;
  console.log('');
  console.log('-'.repeat(79));
  console.log(title);
  console.log('-'.repeat(79));
}

/**
 * Execute a step with timing and error handling
 */
async function executeStep(stepName, description, fn) {
  const timer = createTimer();

  try {
    const output = await fn();
    const duration = timer();

    result.steps[stepName] = {
      status: 'passed',
      duration,
      error: null,
      details: output || {},
    };
    result.summary.passed++;

    logStep('pass', description, duration);
    return { success: true, output, duration };
  } catch (error) {
    const duration = timer();

    result.steps[stepName] = {
      status: 'failed',
      duration,
      error: error.message,
      details: {},
    };
    result.summary.failed++;

    logStep('fail', `${description}: ${error.message}`, duration);
    return { success: false, error, duration };
  }
}

/**
 * Create mock Shopify order (NL B2C scenario)
 */
function createMockOrder() {
  const now = new Date();

  return {
    id: TEST_ORDER_ID,
    order_number: TEST_ORDER_NUMBER,
    name: `#${TEST_ORDER_NUMBER}`,

    // Timestamps
    created_at: now.toISOString(),
    processed_at: now.toISOString(),
    updated_at: now.toISOString(),

    // Financial info
    financial_status: 'paid',
    total_price: '24.99',
    subtotal_price: '20.65',
    total_tax: '4.34',
    currency: 'EUR',

    // Email
    email: 'smoke-test@example.com',

    // Customer
    customer: {
      id: TEST_ORDER_ID,
      email: 'smoke-test@example.com',
      first_name: 'Smoke',
      last_name: 'Test',
      phone: '+31612345678',
      note: null,
      tax_exemptions: [],
    },

    // Billing address (Netherlands - B2C)
    billing_address: {
      first_name: 'Smoke',
      last_name: 'Test',
      address1: 'Teststraat 123',
      address2: '',
      city: 'Amsterdam',
      zip: '1011 AB',
      country: 'Netherlands',
      country_code: 'NL',
      phone: '+31612345678',
      company: null,
    },

    // Shipping address (same as billing)
    shipping_address: {
      first_name: 'Smoke',
      last_name: 'Test',
      address1: 'Teststraat 123',
      address2: '',
      city: 'Amsterdam',
      zip: '1011 AB',
      country: 'Netherlands',
      country_code: 'NL',
      phone: '+31612345678',
    },

    // Line items
    line_items: [
      {
        id: TEST_ORDER_ID + 1,
        product_id: 1001,
        variant_id: 2001,
        sku: 'SMOKE-TEST-PROD',
        name: 'Smoke Test Product',
        price: '20.65', // Price including VAT
        quantity: 1,
      },
    ],

    // Shipping
    shipping_lines: [
      {
        id: TEST_ORDER_ID + 2,
        title: 'Standard Shipping',
        price: '4.34', // Price including VAT
      },
    ],

    // No discounts
    discount_applications: [],

    // No VAT number (B2C consumer)
    tax_exemptions: [],
    note_attributes: [],
  };
}

// ============================================================================
// Test Phases
// ============================================================================

/**
 * Phase 1: Preflight checks
 */
async function runPreflightChecks() {
  logSection('PHASE 1: Preflight Checks');

  const checks = {
    testMode: false,
    database: false,
    acumulus: false,
  };

  // Check test mode
  if (config.acumulus.testMode === true) {
    checks.testMode = true;
    logStep('pass', 'Test mode enabled (ACUMULUS_TEST_MODE=true)');
  } else {
    logStep('fail', 'Test mode NOT enabled - refusing to run (set ACUMULUS_TEST_MODE=true)');
    throw new Error('ACUMULUS_TEST_MODE must be true to run smoke tests');
  }

  // Check database connection
  const timer1 = createTimer();
  try {
    const dbConnected = await db.testConnection();
    if (dbConnected) {
      checks.database = true;
      logStep('pass', 'Database connection verified', timer1());
    } else {
      logStep('fail', 'Database connection failed', timer1());
      throw new Error('Database connection failed');
    }
  } catch (error) {
    logStep('fail', `Database connection error: ${error.message}`, timer1());
    throw error;
  }

  // Check Acumulus API connection
  const timer2 = createTimer();
  try {
    const acumulusConnected = await acumulusService.testConnection();
    if (acumulusConnected) {
      checks.acumulus = true;
      logStep('pass', 'Acumulus API connection verified', timer2());
    } else {
      logStep('fail', 'Acumulus API connection failed', timer2());
      throw new Error('Acumulus API connection failed');
    }
  } catch (error) {
    logStep('fail', `Acumulus API error: ${error.message}`, timer2());
    throw error;
  }

  return checks;
}

/**
 * Phase 2: Execute full invoice creation flow
 */
async function runInvoiceFlow() {
  logSection('PHASE 2: Execute Flow (NL B2C Scenario)');

  // Create mock order
  const order = createMockOrder();
  let vatInfo = null;
  let invoiceData = null;
  let acumulusResult = null;
  let dbRecord = null;

  // Step 1: VAT Determination
  const vatStep = await executeStep('vatDetermination', 'VAT determination', async () => {
    vatInfo = await vatService.determineVATType(order);

    // Verify expected NL B2C result
    if (vatInfo.type !== 'NL') {
      throw new Error(`Expected VAT type 'NL', got '${vatInfo.type}'`);
    }
    if (vatInfo.vatRate !== 21) {
      throw new Error(`Expected VAT rate 21, got ${vatInfo.vatRate}`);
    }

    return {
      type: vatInfo.type,
      vatRate: vatInfo.vatRate,
      description: vatInfo.description,
    };
  });

  if (!vatStep.success) {
    return { success: false, reason: 'VAT determination failed' };
  }

  // Step 2: Transform order to invoice
  const transformStep = await executeStep('transform', 'Order transformation', async () => {
    invoiceData = await transformService.transformOrderToInvoice(order, vatInfo);

    // Verify invoice structure
    if (!invoiceData.customer) {
      throw new Error('Missing customer in invoice data');
    }
    if (!invoiceData.invoice || !invoiceData.invoice.line) {
      throw new Error('Missing invoice lines');
    }

    return {
      customerName: invoiceData.customer.fullname,
      lineCount: invoiceData.invoice.line.length,
      invoiceNumber: invoiceData.invoice.invoicenumber,
    };
  });

  if (!transformStep.success) {
    return { success: false, reason: 'Order transformation failed' };
  }

  // Step 3: Validate invoice data
  const validationStep = await executeStep('validation', 'Invoice validation', async () => {
    const validation = acumulusService.validateInvoiceData(invoiceData);

    if (!validation.valid) {
      throw new Error(`Validation errors: ${validation.errors.join(', ')}`);
    }

    return { valid: true, errorCount: 0 };
  });

  if (!validationStep.success) {
    return { success: false, reason: 'Invoice validation failed' };
  }

  // Step 4: Create invoice in Acumulus
  const acumulusStep = await executeStep(
    'acumulusCreate',
    'Acumulus invoice creation',
    async () => {
      acumulusResult = await acumulusService.createInvoice(invoiceData, TEST_ORDER_ID);

      if (!acumulusResult.success) {
        throw new Error(acumulusResult.error || 'Unknown Acumulus error');
      }

      return {
        invoiceId: acumulusResult.invoiceId,
        entryId: acumulusResult.entryId,
        invoiceNumber: acumulusResult.invoiceNumber,
      };
    }
  );

  if (!acumulusStep.success) {
    return { success: false, reason: 'Acumulus invoice creation failed' };
  }

  // Step 5: Save to database
  const dbStep = await executeStep('databaseSave', 'Database record creation', async () => {
    dbRecord = await db.saveOrderInvoice({
      shopifyOrderId: TEST_ORDER_ID,
      shopifyOrderNumber: TEST_ORDER_NUMBER,
      acumulusInvoiceId: acumulusResult.invoiceId,
      acumulusInvoiceNumber: acumulusResult.invoiceNumber,
      acumulusEntryId: acumulusResult.entryId,
      invoiceType: 'invoice',
      totalAmount: parseFloat(order.total_price),
      totalVat: parseFloat(order.total_tax),
      currency: order.currency,
      customerEmail: order.email,
      customerCountry: vatInfo.countryCode,
      vatType: vatInfo.type,
      vatRate: vatInfo.vatRate,
      status: 'invoiced',
      webhookReceivedAt: new Date(),
      invoiceCreatedAt: new Date(),
    });

    if (!dbRecord || !dbRecord.id) {
      throw new Error('Database record not created');
    }

    return {
      recordId: dbRecord.id,
      status: dbRecord.status,
    };
  });

  if (!dbStep.success) {
    return { success: false, reason: 'Database record creation failed' };
  }

  return {
    success: true,
    order,
    vatInfo,
    invoiceData,
    acumulusResult,
    dbRecord,
  };
}

/**
 * Phase 3: Verification
 */
async function runVerification(flowResult) {
  logSection('PHASE 3: Verification');

  if (!flowResult.success) {
    logStep('skip', 'Skipping verification - flow failed');
    result.summary.skipped++;
    return { success: false };
  }

  const verifyStep = await executeStep('verification', 'Record verification', async () => {
    const verifications = {
      database: false,
      acumulus: false,
    };

    // Verify database record
    const dbRecord = await db.getOrderInvoice(TEST_ORDER_ID, 'invoice');
    if (!dbRecord) {
      throw new Error('Database record not found');
    }
    if (dbRecord.acumulus_invoice_id !== flowResult.acumulusResult.invoiceId) {
      throw new Error(
        `Invoice ID mismatch: DB=${dbRecord.acumulus_invoice_id}, Expected=${flowResult.acumulusResult.invoiceId}`
      );
    }
    if (dbRecord.status !== 'invoiced') {
      throw new Error(`Unexpected status: ${dbRecord.status}`);
    }
    verifications.database = true;

    // Verify Acumulus invoice exists (if we have an invoice ID)
    if (flowResult.acumulusResult.invoiceId) {
      const acumulusInvoice = await acumulusService.getInvoice(flowResult.acumulusResult.invoiceId);
      if (acumulusInvoice) {
        verifications.acumulus = true;
      } else {
        // Note: getInvoice may not work for concept invoices in some Acumulus configurations
        // This is a soft failure - the invoice was created successfully
        logger.warn(
          'Could not verify Acumulus invoice via API (may be expected for concept invoices)'
        );
      }
    }

    return verifications;
  });

  return verifyStep;
}

/**
 * Phase 4: Cleanup
 */
async function runCleanup(flowResult) {
  logSection('PHASE 4: Cleanup');

  result.cleanup.attempted = true;

  if (SKIP_CLEANUP) {
    logStep('skip', 'Cleanup skipped (--no-cleanup flag)');
    result.cleanup.database = false;
    result.cleanup.acumulusNote = 'Cleanup skipped by user';
    return;
  }

  // Delete database records
  try {
    const pool = db.getPool();

    // Delete from order_invoices
    await pool.query('DELETE FROM order_invoices WHERE shopify_order_id = $1', [TEST_ORDER_ID]);

    // Delete from webhook_log (if any)
    await pool.query('DELETE FROM webhook_log WHERE shopify_order_id = $1', [TEST_ORDER_ID]);

    result.cleanup.database = true;
    logStep('pass', 'Database records deleted');
  } catch (error) {
    logStep('fail', `Database cleanup error: ${error.message}`);
    result.cleanup.database = false;
  }

  // Note about Acumulus cleanup
  if (flowResult.success && flowResult.acumulusResult) {
    const invoiceNumber = flowResult.acumulusResult.invoiceNumber || `SHOPIFY-${TEST_ORDER_NUMBER}`;
    result.cleanup.acumulusNote = `Manual cleanup required: Delete concept invoice "${invoiceNumber}" in Acumulus > Verkoop > Conceptfacturen`;
    logStep('note', `Manual cleanup: Delete concept invoice "${invoiceNumber}" in Acumulus`);
  }
}

/**
 * Print final report
 */
function printReport(startTime) {
  const duration = Date.now() - startTime;
  result.summary.duration = duration;
  result.success = result.summary.failed === 0 && result.summary.passed > 0;

  if (JSON_OUTPUT) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  console.log('');
  console.log('='.repeat(79));
  console.log('SUMMARY');
  console.log('='.repeat(79));
  console.log('');
  console.log(`  Test ID:     ${TEST_ID}`);
  console.log(`  Order ID:    ${TEST_ORDER_ID}`);
  console.log(`  Duration:    ${(duration / 1000).toFixed(2)}s`);
  console.log('');
  console.log(`  Steps:       ${result.summary.totalSteps}`);
  console.log(`  \x1b[32mPassed:\x1b[0m      ${result.summary.passed}`);
  console.log(`  \x1b[31mFailed:\x1b[0m      ${result.summary.failed}`);
  console.log(`  \x1b[33mSkipped:\x1b[0m     ${result.summary.skipped}`);
  console.log('');

  if (result.success) {
    console.log('  \x1b[32m========================================\x1b[0m');
    console.log('  \x1b[32m  RESULT: ALL TESTS PASSED\x1b[0m');
    console.log('  \x1b[32m========================================\x1b[0m');
  } else {
    console.log('  \x1b[31m========================================\x1b[0m');
    console.log('  \x1b[31m  RESULT: TESTS FAILED\x1b[0m');
    console.log('  \x1b[31m========================================\x1b[0m');
  }

  console.log('');

  if (result.cleanup.acumulusNote) {
    console.log('\x1b[36mCleanup Note:\x1b[0m');
    console.log(`  ${result.cleanup.acumulusNote}`);
    console.log('');
  }
}

/**
 * Print help
 */
function printHelp() {
  console.log(`
Shopify-Acumulus E2E Smoke Test
===============================

Usage: node scripts/smoke-test.js [options]

Options:
  --json        Output results as JSON only (for CI/CD)
  --no-cleanup  Skip cleanup (useful for debugging)
  --help, -h    Show this help message

Description:
  This script tests the complete invoice creation flow:
  1. VAT determination (NL B2C scenario = 21% Dutch BTW)
  2. Order transformation to Acumulus format
  3. Invoice data validation
  4. Invoice creation in Acumulus (concept/draft mode)
  5. Database record creation
  6. Verification of created records
  7. Cleanup of test data

Requirements:
  - ACUMULUS_TEST_MODE=true in .env (creates concept invoices)
  - Database connection configured and running
  - Acumulus API credentials configured

Examples:
  node scripts/smoke-test.js              # Run with console output
  node scripts/smoke-test.js --json       # JSON output for CI/CD
  node scripts/smoke-test.js --no-cleanup # Keep test data for debugging

Exit Codes:
  0 = All tests passed
  1 = One or more tests failed
`);
}

// ============================================================================
// Main
// ============================================================================

async function main() {
  if (SHOW_HELP) {
    printHelp();
    process.exit(0);
  }

  const startTime = Date.now();

  if (!JSON_OUTPUT) {
    console.log('');
    console.log('='.repeat(79));
    console.log('  SHOPIFY-ACUMULUS E2E SMOKE TEST');
    console.log('='.repeat(79));
    console.log('');
    console.log(`  Test ID: ${TEST_ID}`);
    console.log('  Mode: Simulated (direct service calls)');
    console.log('  Scenario: NL B2C (21% Dutch BTW)');
  }

  let flowResult = { success: false };

  try {
    // Phase 1: Preflight
    await executeStep('preflight', 'Preflight checks', async () => {
      return await runPreflightChecks();
    });

    // Check if preflight passed
    if (result.steps.preflight.status !== 'passed') {
      throw new Error('Preflight checks failed');
    }

    // Phase 2: Execute flow
    flowResult = await runInvoiceFlow();

    // Phase 3: Verification
    await runVerification(flowResult);
  } catch (error) {
    logger.error('Smoke test error', { error: error.message, stack: error.stack });
  } finally {
    // Phase 4: Cleanup (always runs)
    await runCleanup(flowResult);

    // Close database connection
    try {
      await db.close();
    } catch (_e) {
      // Ignore close errors
    }
  }

  // Print report
  printReport(startTime);

  // Exit with appropriate code
  process.exit(result.success ? 0 : 1);
}

// Run main
main().catch((error) => {
  console.error('Fatal error:', error);
  process.exit(1);
});
