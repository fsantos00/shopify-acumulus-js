const crypto = require('crypto');

const config = require('../config/config');
const db = require('../services/database.service');
const logger = require('../utils/logger');

async function verifyWebhook(req, res, next) {
  const hmacHeader = req.get('X-Shopify-Hmac-SHA256');
  const webhookId = req.get('X-Shopify-Webhook-Id');
  const topic = req.get('X-Shopify-Topic');
  const shopDomain = req.get('X-Shopify-Shop-Domain');

  logger.debug('Received webhook', {
    topic,
    shopDomain,
    webhookId,
    hasHmac: !!hmacHeader,
  });

  if (!hmacHeader) {
    logger.warn('Webhook missing HMAC header', {
      topic,
      shopDomain,
      ip: req.ip,
    });
    return res.status(401).json({
      success: false,
      error: 'Missing HMAC signature',
    });
  }

  if (!webhookId) {
    logger.warn('Webhook missing ID header', {
      topic,
      shopDomain,
      ip: req.ip,
    });
    return res.status(401).json({
      success: false,
      error: 'Missing webhook ID',
    });
  }

  try {
    const rawBody = req.rawBody;

    if (!rawBody) {
      logger.error('Raw body not available for HMAC verification');
      return res.status(500).json({
        success: false,
        error: 'Internal server error',
      });
    }

    // Calculate HMAC using clientSecret (same secret for token exchange and webhook verification)
    const hash = crypto
      .createHmac('sha256', config.shopify.clientSecret)
      .update(rawBody, 'utf8')
      .digest('base64');

    // Constant-time comparison to prevent timing attacks
    const isValid = crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(hmacHeader));

    if (!isValid) {
      logger.warn('Invalid webhook HMAC signature', {
        topic,
        shopDomain,
        webhookId,
        ip: req.ip,
      });
      return res.status(401).json({
        success: false,
        error: 'Invalid HMAC signature',
      });
    }

    const isProcessed = await db.isWebhookProcessed(webhookId);
    if (isProcessed) {
      logger.info('Webhook already processed (idempotency check)', {
        webhookId,
        topic,
      });
      return res.status(200).json({
        success: true,
        message: 'Webhook already processed',
      });
    }

    // eslint-disable-next-line require-atomic-updates -- req is scoped to this request, no race condition
    req.webhook = {
      id: webhookId,
      topic,
      shopDomain,
      verified: true,
    };

    logger.debug('Webhook HMAC verified successfully', {
      webhookId,
      topic,
      shopDomain,
    });

    next();
  } catch (error) {
    logger.error('Error verifying webhook HMAC', {
      error: error.message,
      stack: error.stack,
      topic,
      webhookId,
    });

    return res.status(500).json({
      success: false,
      error: 'Internal server error',
    });
  }
}

function rawBodyCapture(req, res, buf) {
  if (buf && buf.length) {
    req.rawBody = buf.toString('utf8');
  }
}

module.exports = {
  verifyWebhook,
  rawBodyCapture,
};
