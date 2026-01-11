require('dotenv').config();

const config = {
  server: {
    port: parseInt(process.env.PORT || '3000', 10),
    nodeEnv: process.env.NODE_ENV || 'development',
    isDevelopment: (process.env.NODE_ENV || 'development') === 'development',
    isProduction: process.env.NODE_ENV === 'production',
  },

  shopify: {
    clientId: process.env.SHOPIFY_CLIENT_ID,
    clientSecret: process.env.SHOPIFY_CLIENT_SECRET,
    storeUrl: process.env.SHOPIFY_STORE_URL,
    apiVersion: process.env.SHOPIFY_API_VERSION || '2025-10',
  },

  acumulus: {
    contractCode: process.env.ACUMULUS_CONTRACT_CODE,
    username: process.env.ACUMULUS_USERNAME,
    password: process.env.ACUMULUS_PASSWORD,
    costCenter: parseInt(process.env.ACUMULUS_COST_CENTER || '0', 10),
    templateId: parseInt(process.env.ACUMULUS_TEMPLATE_ID || '1', 10),
    creditNoteTemplateId: parseInt(
      process.env.ACUMULUS_CREDIT_NOTE_TEMPLATE_ID || process.env.ACUMULUS_TEMPLATE_ID || '1',
      10
    ),
    testMode: process.env.ACUMULUS_TEST_MODE === 'true',
    baseUrl: 'https://api.sielsystems.nl/acumulus/stable',
  },

  database: process.env.DATABASE_URL
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: process.env.DB_SSL === 'false' ? false : { rejectUnauthorized: false },
        max: parseInt(process.env.DB_POOL_SIZE || '10', 10),
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000,
      }
    : {
        host: process.env.DB_HOST || 'localhost',
        port: parseInt(process.env.DB_PORT || '5432', 10),
        database: process.env.DB_NAME || 'shopify_acumulus',
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: false } : false,
        max: parseInt(process.env.DB_POOL_SIZE || '10', 10),
        idleTimeoutMillis: 30000,
        connectionTimeoutMillis: 10000,
      },

  email: {
    bcc: process.env.BCC_EMAIL || null,
  },

  retry: {
    maxAttempts: parseInt(process.env.RETRY_MAX_ATTEMPTS || '3', 10),
    delays: [1000, 5000, 30000],
  },

  api: {
    timeout: parseInt(process.env.API_TIMEOUT_MS || '30000', 10),
  },

  webhook: {
    baseUrl: process.env.WEBHOOK_BASE_URL || '',
  },
};

function validateConfig() {
  const required = {
    SHOPIFY_CLIENT_ID: config.shopify.clientId,
    SHOPIFY_CLIENT_SECRET: config.shopify.clientSecret,
    SHOPIFY_STORE_URL: config.shopify.storeUrl,
    ACUMULUS_CONTRACT_CODE: config.acumulus.contractCode,
    ACUMULUS_USERNAME: config.acumulus.username,
    ACUMULUS_PASSWORD: config.acumulus.password,
    DB_USER: config.database.user,
    DB_PASSWORD: config.database.password,
  };

  const missing = Object.entries(required)
    .filter(([_, value]) => !value)
    .map(([key]) => key);

  if (missing.length > 0) {
    throw new Error(
      `Missing required environment variables: ${missing.join(', ')}\n\n` +
        'Please ensure you have:\n' +
        '1. Created a .env file (copy from .env.example)\n' +
        '2. Filled in all required values\n' +
        '3. Restarted the application\n\n' +
        `Missing: ${missing.join(', ')}`
    );
  }

  if (config.server.isProduction && config.acumulus.testMode) {
    console.warn(
      'WARNING: Running in production mode but Acumulus is in test mode!\n' +
        '   Set ACUMULUS_TEST_MODE=false for production invoices.'
    );
  }

  if (config.server.isProduction && config.database.ssl === false) {
    console.warn(
      'WARNING: Database SSL is disabled in production!\n' +
        '   Set DB_SSL=true for secure database connections.'
    );
  }
}

function logConfigSummary() {
  console.log('Configuration loaded:');
  console.log(`   Environment: ${config.server.nodeEnv}`);
  console.log(`   Port: ${config.server.port}`);
  console.log(`   Shopify Store: ${config.shopify.storeUrl || '(not set)'}`);
  console.log(`   Acumulus: ${config.acumulus.testMode ? 'TEST MODE' : 'PRODUCTION'}`);
  if (config.database.connectionString) {
    console.log('   Database: (using DATABASE_URL)');
  } else {
    console.log(
      `   Database: ${config.database.user}@${config.database.host}:${config.database.port}/${config.database.database}`
    );
  }
  console.log(`   Database SSL: ${config.database.ssl ? 'enabled' : 'disabled'}`);
  console.log('');
}

try {
  validateConfig();
  if (!process.env.NODE_ENV || process.env.NODE_ENV === 'development') {
    logConfigSummary();
  }
} catch (error) {
  console.error('Configuration Error:');
  console.error(error.message);
  console.error('');
  process.exit(1);
}

config.validate = validateConfig;

module.exports = config;
