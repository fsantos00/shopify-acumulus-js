const { Pool } = require('pg');

const config = require('../config/config');
const logger = require('../utils/logger');

const pool = new Pool(config.database);

pool.on('error', (err) => {
  logger.error('Unexpected database pool error', {
    error: err.message,
    stack: err.stack,
  });
});

if (config.server.isDevelopment) {
  pool.on('connect', () => {
    logger.debug('New database connection established');
  });
}

class DatabaseService {
  getPool() {
    return pool;
  }

  _getProp(data, camelCase, snakeCase, defaultValue = null) {
    return data[camelCase] ?? data[snakeCase] ?? defaultValue;
  }

  async saveWebhookLog(webhookId, topic, orderId, payload) {
    const query = `
      INSERT INTO webhook_log (webhook_id, topic, shopify_order_id, payload)
      VALUES ($1, $2, $3, $4)
      ON CONFLICT (webhook_id) DO NOTHING
      RETURNING *
    `;

    try {
      const result = await pool.query(query, [webhookId, topic, orderId, payload]);
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Failed to save webhook log', {
        webhookId,
        topic,
        orderId,
        error: error.message,
      });
      throw error;
    }
  }

  async markWebhookProcessed(webhookId, success = true, errorMessage = null) {
    const query = `
      UPDATE webhook_log
      SET processed = $2, processed_at = NOW(), error_message = $3
      WHERE webhook_id = $1
      RETURNING *
    `;

    try {
      const result = await pool.query(query, [webhookId, success, errorMessage]);
      return result.rows[0];
    } catch (error) {
      logger.error('Failed to mark webhook as processed', {
        webhookId,
        error: error.message,
      });
      throw error;
    }
  }

  async isWebhookProcessed(webhookId) {
    const query = 'SELECT processed FROM webhook_log WHERE webhook_id = $1';

    try {
      const result = await pool.query(query, [webhookId]);
      return result.rows[0]?.processed || false;
    } catch (error) {
      logger.error('Failed to check webhook status - assuming processed to prevent duplicates', {
        webhookId,
        error: error.message,
      });
      // Conservative fail-safe: If we can't check, assume already processed
      // to prevent duplicate invoice creation during database outages.
      // This may cause missed webhooks, but Shopify will retry them when
      // the database is restored. Duplicate invoices are harder to fix.
      return true;
    }
  }

  async getWebhooksByOrderId(orderId) {
    const query = `
      SELECT * FROM webhook_log
      WHERE shopify_order_id = $1
      ORDER BY created_at DESC
    `;

    try {
      const result = await pool.query(query, [orderId]);
      return result.rows;
    } catch (error) {
      logger.error('Failed to get webhooks by order ID', {
        orderId,
        error: error.message,
      });
      throw error;
    }
  }

  async getOrderInvoice(shopifyOrderId, invoiceType = 'invoice') {
    const query = `
      SELECT * FROM order_invoices
      WHERE shopify_order_id = $1 AND invoice_type = $2
      ORDER BY created_at DESC
      LIMIT 1
    `;

    try {
      const result = await pool.query(query, [shopifyOrderId, invoiceType]);
      return result.rows[0] || null;
    } catch (error) {
      logger.error('Failed to get order invoice', {
        shopifyOrderId,
        invoiceType,
        error: error.message,
      });
      throw error;
    }
  }

  async getAllOrderInvoices(shopifyOrderId) {
    const query = `
      SELECT * FROM order_invoices
      WHERE shopify_order_id = $1
      ORDER BY created_at DESC
    `;

    try {
      const result = await pool.query(query, [shopifyOrderId]);
      return result.rows;
    } catch (error) {
      logger.error('Failed to get all order invoices', {
        shopifyOrderId,
        error: error.message,
      });
      throw error;
    }
  }

  async saveOrderInvoice(data) {
    const query = `
      INSERT INTO order_invoices (
        shopify_order_id, shopify_order_number, acumulus_invoice_id,
        acumulus_invoice_number, acumulus_entry_id, acumulus_token,
        invoice_type, parent_invoice_id, total_amount, total_vat, currency,
        customer_email, customer_country, vat_type, vat_rate,
        status, error_message, webhook_received_at, invoice_created_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19)
      ON CONFLICT (shopify_order_id, invoice_type)
      DO UPDATE SET
        acumulus_invoice_id = EXCLUDED.acumulus_invoice_id,
        acumulus_invoice_number = EXCLUDED.acumulus_invoice_number,
        acumulus_entry_id = EXCLUDED.acumulus_entry_id,
        acumulus_token = EXCLUDED.acumulus_token,
        status = EXCLUDED.status,
        error_message = EXCLUDED.error_message,
        invoice_created_at = EXCLUDED.invoice_created_at,
        updated_at = NOW()
      RETURNING *
    `;

    const p = (cc, sc, def = null) => this._getProp(data, cc, sc, def);
    const values = [
      p('shopifyOrderId', 'shopify_order_id'),
      p('shopifyOrderNumber', 'shopify_order_number'),
      p('acumulusInvoiceId', 'acumulus_invoice_id'),
      p('acumulusInvoiceNumber', 'acumulus_invoice_number'),
      p('acumulusEntryId', 'acumulus_entry_id'),
      p('acumulusToken', 'acumulus_token'),
      p('invoiceType', 'invoice_type', 'invoice'),
      p('parentInvoiceId', 'parent_invoice_id'),
      p('totalAmount', 'total_amount'),
      p('totalVat', 'total_vat'),
      data.currency ?? 'EUR',
      p('customerEmail', 'customer_email'),
      p('customerCountry', 'customer_country'),
      p('vatType', 'vat_type'),
      p('vatRate', 'vat_rate'),
      data.status ?? 'pending',
      p('errorMessage', 'error_message'),
      p('webhookReceivedAt', 'webhook_received_at', new Date()),
      p('invoiceCreatedAt', 'invoice_created_at'),
    ];

    try {
      const result = await pool.query(query, values);
      return result.rows[0];
    } catch (error) {
      logger.error('Failed to save order invoice', {
        shopifyOrderId: data.shopifyOrderId || data.shopify_order_id,
        error: error.message,
      });
      throw error;
    }
  }

  async getAllFailedInvoices(limit = 50) {
    const query = `
      SELECT * FROM order_invoices
      WHERE status = 'failed' AND retry_count < $1
      ORDER BY created_at DESC
      LIMIT $2
    `;

    try {
      const maxRetries = config.retry.maxAttempts;
      const result = await pool.query(query, [maxRetries, limit]);
      return result.rows;
    } catch (error) {
      logger.error('Failed to get failed invoices', {
        error: error.message,
      });
      throw error;
    }
  }

  async incrementRetryCount(id) {
    const query = `
      UPDATE order_invoices
      SET retry_count = retry_count + 1, updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `;

    try {
      const result = await pool.query(query, [id]);
      return result.rows[0];
    } catch (error) {
      logger.error('Failed to increment retry count', {
        id,
        error: error.message,
      });
      throw error;
    }
  }

  async markInvoiceEmailSent(id) {
    const query = `
      UPDATE order_invoices
      SET email_sent = TRUE, email_sent_at = NOW(), updated_at = NOW()
      WHERE id = $1
      RETURNING *
    `;

    try {
      const result = await pool.query(query, [id]);
      return result.rows[0];
    } catch (error) {
      logger.error('Failed to mark invoice email as sent', {
        id,
        error: error.message,
      });
      throw error;
    }
  }

  async getDailyStatistics(date = new Date()) {
    const startOfDay = new Date(date);
    startOfDay.setHours(0, 0, 0, 0);

    const endOfDay = new Date(date);
    endOfDay.setHours(23, 59, 59, 999);

    const query = `
      SELECT
        COUNT(*) as total_orders,
        SUM(CASE WHEN status = 'invoiced' AND invoice_type = 'invoice' THEN 1 ELSE 0 END) as invoiced,
        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
        SUM(CASE WHEN invoice_type = 'credit' THEN 1 ELSE 0 END) as credit_notes,
        COUNT(DISTINCT shopify_order_id) as unique_orders
      FROM order_invoices
      WHERE created_at >= $1 AND created_at <= $2
    `;

    try {
      const result = await pool.query(query, [startOfDay, endOfDay]);
      return result.rows[0];
    } catch (error) {
      logger.error('Failed to get daily statistics', {
        date,
        error: error.message,
      });
      throw error;
    }
  }

  async testConnection() {
    try {
      const result = await pool.query('SELECT NOW() as current_time');
      logger.info('Database connection successful', {
        timestamp: result.rows[0].current_time,
      });
      return true;
    } catch (error) {
      logger.error('Database connection failed', {
        error: error.message,
        config: {
          host: config.database.host,
          port: config.database.port,
          database: config.database.database,
        },
      });
      return false;
    }
  }

  async close() {
    try {
      await pool.end();
      logger.info('Database connection pool closed');
    } catch (error) {
      logger.error('Error closing database pool', {
        error: error.message,
      });
    }
  }
}

module.exports = new DatabaseService();
