const express = require('express');
const rateLimit = require('express-rate-limit');
const helmet = require('helmet');

const config = require('./config/config');
const webhooksController = require('./controllers/webhooks.controller');
const { errorHandler, notFoundHandler } = require('./middleware/error-handler.middleware');
const { verifyWebhook, rawBodyCapture } = require('./middleware/webhook-verify.middleware');
const db = require('./services/database.service');
const logger = require('./utils/logger');

const app = express();

app.set('trust proxy', 1);
app.use(helmet());

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  message: 'Too many requests from this IP, please try again later',
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(globalLimiter);

const webhookLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 100,
  message: 'Too many webhook requests, please try again later',
  standardHeaders: true,
  legacyHeaders: false,
  skip: (req) => {
    return req.get('X-Shopify-Shop-Domain') && req.get('X-Shopify-Hmac-SHA256');
  },
});

app.use(
  express.json({
    limit: '10mb',
    verify: rawBodyCapture,
  })
);

app.get('/health', (req, res) => {
  res.status(200).json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    environment: config.server.nodeEnv,
    testMode: config.acumulus.testMode,
  });
});

app.get('/health/db', async (req, res) => {
  try {
    await db.testConnection();
    res.status(200).json({
      status: 'healthy',
      database: 'connected',
    });
  } catch (error) {
    logger.error('Database health check failed', { error: error.message });
    res.status(503).json({
      status: 'unhealthy',
      database: 'disconnected',
      error: error.message,
    });
  }
});

app.post(
  '/webhooks/orders/paid',
  webhookLimiter,
  verifyWebhook,
  webhooksController.handleOrderPaid
);
app.post(
  '/webhooks/refunds/create',
  webhookLimiter,
  verifyWebhook,
  webhooksController.handleRefundCreate
);
app.post(
  '/webhooks/orders/cancelled',
  webhookLimiter,
  verifyWebhook,
  webhooksController.handleOrderCancelled
);
app.post(
  '/webhooks/orders/fulfilled',
  webhookLimiter,
  verifyWebhook,
  webhooksController.handleOrderFulfilled
);

app.use(notFoundHandler);
app.use(errorHandler);

async function startServer() {
  try {
    logger.info('Validating configuration...');
    config.validate();
    logger.info('Configuration validated successfully');

    logger.info('Testing database connection...');
    await db.testConnection();
    logger.info('Database connection successful');

    const port = config.server.port;
    app.listen(port, () => {
      logger.info('Shopify-Acumulus Integration Server started', {
        port,
        environment: config.server.nodeEnv,
        testMode: config.acumulus.testMode,
        nodeVersion: process.version,
      });

      logger.info('Webhook endpoints ready', {
        ordersPaid: 'POST /webhooks/orders/paid',
        refundsCreate: 'POST /webhooks/refunds/create',
        ordersCancelled: 'POST /webhooks/orders/cancelled',
        ordersFulfilled: 'POST /webhooks/orders/fulfilled',
      });

      if (config.acumulus.testMode) {
        logger.warn('[TEST MODE] Invoices will be created as concepts');
      }

      logger.info('Server ready to receive webhooks');
    });

    process.on('SIGTERM', () => {
      logger.info('SIGTERM signal received: closing HTTP server');
      app.close(() => {
        logger.info('HTTP server closed');
        db.close();
        process.exit(0);
      });
    });

    process.on('SIGINT', () => {
      logger.info('SIGINT signal received: closing HTTP server');
      process.exit(0);
    });
  } catch (error) {
    logger.error('Failed to start server', {
      error: error.message,
      stack: error.stack,
    });
    process.exit(1);
  }
}

process.on('uncaughtException', (error) => {
  logger.error('Uncaught exception', {
    error: error.message,
    stack: error.stack,
  });
  process.exit(1);
});

process.on('unhandledRejection', (reason, _promise) => {
  logger.error('Unhandled promise rejection', {
    reason: reason instanceof Error ? reason.message : reason,
    stack: reason instanceof Error ? reason.stack : undefined,
  });
  process.exit(1);
});

if (require.main === module) {
  startServer();
}

module.exports = app;
