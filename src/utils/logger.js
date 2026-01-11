const fs = require('fs');
const path = require('path');

const winston = require('winston');

const config = require('../config/config');

const logsDir = path.join(process.cwd(), 'logs');
if (!fs.existsSync(logsDir)) {
  fs.mkdirSync(logsDir, { recursive: true });
}

const consoleFormat = winston.format.combine(
  winston.format.colorize(),
  winston.format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  winston.format.printf(({ timestamp, level, message, ...metadata }) => {
    let msg = `${timestamp} [${level}]: ${message}`;

    const metaStr = JSON.stringify(metadata);
    if (metaStr !== '{}') {
      msg += ` ${metaStr}`;
    }

    return msg;
  })
);

const jsonFormat = winston.format.combine(
  winston.format.timestamp(),
  winston.format.errors({ stack: true }),
  winston.format.json()
);

const logger = winston.createLogger({
  level: config.server.isProduction ? 'info' : 'debug',
  format: jsonFormat,
  defaultMeta: {
    service: 'shopify-acumulus',
    environment: config.server.nodeEnv,
  },
  transports: [
    new winston.transports.File({
      filename: path.join(logsDir, 'error.log'),
      level: 'error',
      maxsize: 5242880,
      maxFiles: 5,
    }),

    new winston.transports.File({
      filename: path.join(logsDir, 'combined.log'),
      maxsize: 5242880,
      maxFiles: 5,
    }),
  ],
  exitOnError: false,
});

logger.add(
  new winston.transports.Console({
    format: config.server.isProduction ? jsonFormat : consoleFormat,
  })
);

logger.stream = {
  write: (message) => {
    logger.info(message.trim());
  },
};

logger.logWebhook = (topic, orderId, status, metadata = {}) => {
  logger.info('Webhook processed', {
    topic,
    orderId,
    status,
    ...metadata,
  });
};

logger.logInvoice = (orderId, invoiceNumber, invoiceId, vatType, amount) => {
  logger.info('Invoice created', {
    orderId,
    invoiceNumber,
    invoiceId,
    vatType,
    amount,
  });
};

logger.logVAT = (orderId, country, vatType, vatRate, vatNumber = null) => {
  logger.debug('VAT determined', {
    orderId,
    country,
    vatType,
    vatRate,
    vatNumber,
  });
};

logger.logError = (message, error, context = {}) => {
  logger.error(message, {
    error: error.message,
    stack: error.stack,
    ...context,
  });
};

logger.logStartup = (port) => {
  logger.info('Shopify-Acumulus Integration started', {
    port,
    environment: config.server.nodeEnv,
    acumulusMode: config.acumulus.testMode ? 'TEST' : 'PRODUCTION',
  });
};

module.exports = logger;
