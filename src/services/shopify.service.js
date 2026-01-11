const config = require('../config/config');
const { fetchWithTimeout } = require('../utils/fetch-with-timeout');
const logger = require('../utils/logger');

const shopifyAuthService = require('./shopify-auth.service');

class ShopifyService {
  constructor() {
    this.storeUrl = config.shopify.storeUrl;
    this.apiVersion = config.shopify.apiVersion;
  }

  getBaseUrl() {
    let store = this.storeUrl;
    if (store.includes('.myshopify.com')) {
      store = store.replace('https://', '').replace('http://', '').split('.')[0];
    }
    return `https://${store}.myshopify.com/admin/api/${this.apiVersion}`;
  }

  async updateOrderMetafield(orderId, namespace, key, value, type = 'single_line_text_field') {
    logger.debug('Updating order metafield', {
      orderId,
      namespace,
      key,
      valueLength: value?.length,
    });

    try {
      const url = `${this.getBaseUrl()}/orders/${orderId}/metafields.json`;
      const accessToken = await shopifyAuthService.getAccessToken();

      const metafieldData = {
        metafield: {
          namespace,
          key,
          value,
          type,
        },
      };

      const response = await fetchWithTimeout(
        url,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Shopify-Access-Token': accessToken,
          },
          body: JSON.stringify(metafieldData),
        },
        config.api.timeout
      );

      if (response.status === 401) {
        logger.error('Shopify API authentication failed', {
          orderId,
          status: 401,
          hint: 'Check SHOPIFY_ACCESS_TOKEN is valid and not expired',
        });
        throw new Error('401 Unauthorized: Check SHOPIFY_ACCESS_TOKEN is valid and not expired');
      }

      if (response.status === 403) {
        logger.error('Shopify API access denied', {
          orderId,
          status: 403,
          hint: 'Check app has required scopes (read_orders, write_orders)',
        });
        throw new Error('403 Forbidden: Check app has required scopes (read_orders, write_orders)');
      }

      if (response.status === 429) {
        const retryAfter = response.headers.get('Retry-After') || '2';
        logger.warn('Shopify rate limit hit, will retry', {
          orderId,
          retryAfter,
        });
        throw new Error(`Rate limited, retry after ${retryAfter}s`);
      }

      if (!response.ok) {
        const errorBody = await response.text();
        throw new Error(`HTTP ${response.status}: ${errorBody}`);
      }

      const data = await response.json();

      logger.info('Order metafield updated successfully', {
        orderId,
        namespace,
        key,
        metafieldId: data.metafield?.id,
      });

      return {
        success: true,
        metafield: data.metafield,
      };
    } catch (error) {
      logger.error('Failed to update order metafield', {
        orderId,
        namespace,
        key,
        error: error.message,
      });

      return {
        success: false,
        error: error.message,
      };
    }
  }

  async getOrderMetafields(orderId, namespace = null) {
    logger.debug('Fetching order metafields', { orderId, namespace });

    try {
      let url = `${this.getBaseUrl()}/orders/${orderId}/metafields.json`;
      if (namespace) {
        url += `?namespace=${encodeURIComponent(namespace)}`;
      }
      const accessToken = await shopifyAuthService.getAccessToken();

      const response = await fetchWithTimeout(
        url,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'X-Shopify-Access-Token': accessToken,
          },
        },
        config.api.timeout
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();

      return {
        success: true,
        metafields: data.metafields || [],
      };
    } catch (error) {
      logger.error('Failed to fetch order metafields', {
        orderId,
        error: error.message,
      });

      return {
        success: false,
        error: error.message,
        metafields: [],
      };
    }
  }

  async _storeMetafields(orderId, metafields, logContext) {
    const results = { success: true, errors: [] };

    for (const { key, value, type } of metafields) {
      if (value) {
        const result = await this.updateOrderMetafield(orderId, 'acumulus', key, value, type);
        if (!result.success) {
          results.errors.push(`${key}: ${result.error}`);
        }
      }
    }

    results.success = results.errors.length === 0;

    if (!results.success) {
      logger.warn(`Some ${logContext} metafields failed to save`, {
        orderId,
        errors: results.errors,
      });
    }

    return results;
  }

  async storeInvoicePdfUrl(orderId, pdfUrl) {
    return this.updateOrderMetafield(orderId, 'acumulus', 'invoice_pdf_url', pdfUrl, 'url');
  }

  async storeInvoiceMetafields(orderId, invoiceData) {
    logger.debug('Storing invoice metafields', {
      orderId,
      invoiceNumber: invoiceData.invoiceNumber,
      hasPdfUrl: !!invoiceData.pdfUrl,
      status: invoiceData.status,
    });

    const metafields = [
      { key: 'invoice_number', value: invoiceData.invoiceNumber, type: 'single_line_text_field' },
      { key: 'invoice_pdf_url', value: invoiceData.pdfUrl, type: 'url' },
      { key: 'invoice_status', value: invoiceData.status, type: 'single_line_text_field' },
    ];

    const results = await this._storeMetafields(orderId, metafields, 'invoice');

    if (results.success) {
      logger.info('All invoice metafields stored successfully', {
        orderId,
        invoiceNumber: invoiceData.invoiceNumber,
      });
    }

    return results;
  }

  async storeCreditNoteMetafields(orderId, creditNoteData) {
    logger.debug('Storing credit note metafields', {
      orderId,
      creditNoteNumber: creditNoteData.invoiceNumber,
      hasPdfUrl: !!creditNoteData.pdfUrl,
    });

    const metafields = [
      {
        key: 'credit_note_number',
        value: creditNoteData.invoiceNumber,
        type: 'single_line_text_field',
      },
      { key: 'credit_note_pdf_url', value: creditNoteData.pdfUrl, type: 'url' },
      { key: 'invoice_status', value: 'credited', type: 'single_line_text_field' },
    ];

    const results = await this._storeMetafields(orderId, metafields, 'credit_note');

    if (results.success) {
      logger.info('All credit note metafields stored successfully', {
        orderId,
        creditNoteNumber: creditNoteData.invoiceNumber,
      });
    }

    return results;
  }

  async testConnection() {
    logger.info('Testing Shopify Admin API connection');

    try {
      const url = `${this.getBaseUrl()}/shop.json`;
      const accessToken = await shopifyAuthService.getAccessToken();

      const response = await fetchWithTimeout(
        url,
        {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
            'X-Shopify-Access-Token': accessToken,
          },
        },
        config.api.timeout
      );

      if (response.status === 401) {
        logger.error('Shopify API authentication failed', {
          status: 401,
          hint: 'Check SHOPIFY_ACCESS_TOKEN is valid and not expired',
        });
        throw new Error('401 Unauthorized: Check SHOPIFY_ACCESS_TOKEN is valid and not expired');
      }

      if (response.status === 403) {
        logger.error('Shopify API access denied', {
          status: 403,
          hint: 'Check app has required scopes (read_orders, write_orders)',
        });
        throw new Error('403 Forbidden: Check app has required scopes (read_orders, write_orders)');
      }

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();

      logger.info('Shopify Admin API connection successful', {
        shopName: data.shop?.name,
        shopDomain: data.shop?.domain,
        apiVersion: this.apiVersion,
      });

      return true;
    } catch (error) {
      logger.error('Shopify Admin API connection failed', {
        error: error.message,
        apiVersion: this.apiVersion,
      });
      return false;
    }
  }
}

module.exports = new ShopifyService();
