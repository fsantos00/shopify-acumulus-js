const config = require('../config/config');
const acumulusService = require('../services/acumulus.service');
const db = require('../services/database.service');
const shopifyAuthService = require('../services/shopify-auth.service');
const shopifyService = require('../services/shopify.service');
const transformService = require('../services/transform.service');
const vatService = require('../services/vat.service');
const logger = require('../utils/logger');

function buildInvoiceRecord(order, vatInfo, result = null, options = {}) {
  return {
    shopifyOrderId: order.id,
    shopifyOrderNumber: order.order_number,
    acumulusInvoiceId: result?.invoiceId ?? null,
    acumulusInvoiceNumber: result?.invoiceNumber ?? null,
    acumulusEntryId: result?.entryId ?? null,
    acumulusToken: result?.token ?? null,
    invoiceType: options.invoiceType ?? 'invoice',
    parentInvoiceId: options.parentInvoiceId ?? null,
    totalAmount: options.totalAmount ?? order.total_price,
    totalVat: options.totalVat ?? order.total_tax,
    currency: order.currency,
    customerEmail: order.email,
    customerCountry: vatInfo.countryCode,
    vatType: vatInfo.type,
    vatRate: vatInfo.vatRate,
    status: options.status ?? (result?.success ? 'invoiced' : 'failed'),
    errorMessage: options.errorMessage ?? (result?.success ? null : result?.error),
    webhookReceivedAt: options.webhookReceivedAt ?? new Date(order.created_at),
    invoiceCreatedAt: result?.success ? new Date() : null,
  };
}

async function handleWebhookError(topic, webhookId, context, error, res) {
  logger.error(`Error processing ${topic} webhook`, {
    webhookId,
    ...context,
    error: error.message,
    stack: error.stack,
  });

  try {
    await db.markWebhookProcessed(webhookId, false, error.message);
  } catch (dbError) {
    logger.error('Failed to mark webhook as processed', {
      webhookId,
      error: dbError.message,
    });
  }

  return res.status(200).json({
    success: false,
    error: 'Internal server error',
  });
}

async function handleOrderPaid(req, res) {
  const webhookId = req.webhook.id;
  const order = req.body;
  const orderId = order.id;
  const orderNumber = order.order_number;

  logger.info('Processing orders/paid webhook', {
    webhookId,
    orderId,
    orderNumber,
  });

  logger.debug('Incoming order data for invoice', {
    orderId: order.id,
    hasCustomer: !!order.customer,
    customerEmail: order.customer?.email || order.email,
    hasBillingAddress: !!order.billing_address,
    billingName: order.billing_address?.name,
    billingFirstName: order.billing_address?.first_name,
    billingLastName: order.billing_address?.last_name,
    billingAddress1: order.billing_address?.address1,
    billingCity: order.billing_address?.city,
    billingZip: order.billing_address?.zip,
    billingPhone: order.billing_address?.phone,
    billingCountryCode: order.billing_address?.country_code,
  });

  try {
    await db.saveWebhookLog(webhookId, 'orders/paid', orderId, order);

    const existingInvoice = await db.getOrderInvoice(orderId, 'invoice');
    if (existingInvoice && existingInvoice.status === 'invoiced') {
      logger.info('Invoice already exists for this order', {
        orderId,
        invoiceId: existingInvoice.acumulus_invoice_id,
      });

      await db.markWebhookProcessed(webhookId);

      return res.status(200).json({
        success: true,
        message: 'Invoice already exists',
        invoiceId: existingInvoice.acumulus_invoice_id,
      });
    }

    const vatInfo = await vatService.determineVATType(order);
    logger.debug('VAT type determined', {
      orderId,
      vatType: vatInfo.type,
      vatRate: vatInfo.vatRate,
    });

    const invoiceData = await transformService.transformOrderToInvoice(order, vatInfo);

    const validation = acumulusService.validateInvoiceData(invoiceData);
    if (!validation.valid) {
      logger.error('Invalid invoice data', {
        orderId,
        errors: validation.errors,
      });

      await db.saveOrderInvoice(
        buildInvoiceRecord(order, vatInfo, null, {
          status: 'failed',
          errorMessage: `Validation failed: ${validation.errors.join(', ')}`,
        })
      );

      await db.markWebhookProcessed(webhookId);

      return res.status(200).json({
        success: false,
        error: 'Invoice validation failed',
      });
    }

    const result = await acumulusService.createInvoice(invoiceData, orderId);

    if (result.success) {
      await db.saveOrderInvoice(buildInvoiceRecord(order, vatInfo, result));

      logger.logInvoice(
        orderId,
        result.invoiceNumber,
        result.invoiceId,
        vatInfo.type,
        order.total_price
      );

      const pdfUrl = result.token ? acumulusService.getPdfUrl(result.token) : null;
      const metafieldResult = await shopifyService.storeInvoiceMetafields(orderId, {
        invoiceNumber: result.invoiceNumber,
        pdfUrl: pdfUrl,
        status: 'invoiced',
      });

      if (metafieldResult.success) {
        logger.info('Invoice metafields stored in Shopify', {
          orderId,
          invoiceNumber: result.invoiceNumber,
          hasPdfUrl: !!pdfUrl,
        });
      } else {
        logger.warn('Failed to store some invoice metafields in Shopify', {
          orderId,
          errors: metafieldResult.errors,
        });
      }

      logger.info('Invoice created successfully', {
        orderId,
        orderNumber,
        acumulusInvoiceId: result.invoiceId,
      });
    } else {
      await db.saveOrderInvoice(buildInvoiceRecord(order, vatInfo, result));

      logger.error('Failed to create invoice', {
        orderId,
        error: result.error,
      });
    }

    await db.markWebhookProcessed(webhookId);

    return res.status(200).json({
      success: result.success,
      invoiceId: result.invoiceId,
      invoiceNumber: result.invoiceNumber,
    });
  } catch (error) {
    return handleWebhookError('orders/paid', webhookId, { orderId }, error, res);
  }
}

async function handleRefundCreate(req, res) {
  const webhookId = req.webhook.id;
  const refund = req.body;
  const orderId = refund.order_id;
  const refundId = refund.id;

  logger.info('Processing refunds/create webhook', {
    webhookId,
    orderId,
    refundId,
  });

  try {
    await db.saveWebhookLog(webhookId, 'refunds/create', orderId, refund);

    const existingCreditNote = await db.getOrderInvoice(orderId, 'credit');
    if (existingCreditNote && existingCreditNote.status === 'invoiced') {
      logger.info('Credit note already exists for this refund', {
        orderId,
        refundId,
        invoiceId: existingCreditNote.acumulus_invoice_id,
      });

      await db.markWebhookProcessed(webhookId);

      return res.status(200).json({
        success: true,
        message: 'Credit note already exists',
        invoiceId: existingCreditNote.acumulus_invoice_id,
      });
    }

    const originalInvoice = await db.getOrderInvoice(orderId, 'invoice');
    if (!originalInvoice) {
      logger.error('Original invoice not found for refund', {
        orderId,
        refundId,
      });

      await db.markWebhookProcessed(webhookId);

      return res.status(200).json({
        success: false,
        error: 'Original invoice not found',
      });
    }

    const order = await fetchOrderFromShopify(orderId);
    if (!order) {
      logger.error('Failed to fetch order from Shopify', {
        orderId,
        refundId,
      });

      await db.markWebhookProcessed(webhookId);

      return res.status(200).json({
        success: false,
        error: 'Failed to fetch order details',
      });
    }

    const vatInfo = await vatService.determineVATType(order);

    const creditNoteData = await transformService.transformRefundToCreditNote(
      order,
      refund,
      vatInfo,
      originalInvoice
    );

    const validation = acumulusService.validateInvoiceData(creditNoteData);
    if (!validation.valid) {
      logger.error('Invalid credit note data', {
        orderId,
        refundId,
        errors: validation.errors,
      });

      await db.markWebhookProcessed(webhookId);

      return res.status(200).json({
        success: false,
        error: 'Credit note validation failed',
      });
    }

    const result = await acumulusService.createCreditNote(creditNoteData, orderId, refundId);

    if (result.success) {
      await db.saveOrderInvoice(
        buildInvoiceRecord(order, vatInfo, result, {
          invoiceType: 'credit',
          parentInvoiceId: originalInvoice.id,
          totalAmount: -Math.abs(refund.total || 0),
          totalVat: -Math.abs(refund.total_tax || 0),
          webhookReceivedAt: new Date(refund.created_at),
        })
      );

      const creditPdfUrl = result.token ? acumulusService.getPdfUrl(result.token) : null;
      await shopifyService.storeCreditNoteMetafields(orderId, {
        invoiceNumber: result.invoiceNumber,
        pdfUrl: creditPdfUrl,
      });

      logger.info('Credit note created successfully', {
        orderId,
        refundId,
        acumulusInvoiceId: result.invoiceId,
      });
    } else {
      logger.error('Failed to create credit note', {
        orderId,
        refundId,
        error: result.error,
      });
    }

    await db.markWebhookProcessed(webhookId);

    return res.status(200).json({
      success: result.success,
      invoiceId: result.invoiceId,
      invoiceNumber: result.invoiceNumber,
    });
  } catch (error) {
    return handleWebhookError('refunds/create', webhookId, { orderId, refundId }, error, res);
  }
}

async function handleOrderCancelled(req, res) {
  const webhookId = req.webhook.id;
  const order = req.body;
  const orderId = order.id;
  const orderNumber = order.order_number;

  logger.info('Processing orders/cancelled webhook', {
    webhookId,
    orderId,
    orderNumber,
  });

  try {
    await db.saveWebhookLog(webhookId, 'orders/cancelled', orderId, order);

    const originalInvoice = await db.getOrderInvoice(orderId, 'invoice');
    if (!originalInvoice) {
      logger.info('No invoice found for cancelled order (order may not have been paid)', {
        orderId,
        orderNumber,
      });

      await db.markWebhookProcessed(webhookId);

      return res.status(200).json({
        success: true,
        message: 'No invoice to cancel',
      });
    }

    const existingCreditNote = await db.getOrderInvoice(orderId, 'credit');
    if (existingCreditNote && existingCreditNote.status === 'invoiced') {
      logger.info('Credit note already exists for cancelled order', {
        orderId,
        invoiceId: existingCreditNote.acumulus_invoice_id,
      });

      await db.markWebhookProcessed(webhookId);

      return res.status(200).json({
        success: true,
        message: 'Credit note already exists',
        invoiceId: existingCreditNote.acumulus_invoice_id,
      });
    }

    const vatInfo = await vatService.determineVATType(order);

    const creditNoteData = await transformService.transformOrderToInvoice(order, vatInfo);

    creditNoteData.invoice.line.forEach((line) => {
      line.unitprice = (-Math.abs(parseFloat(line.unitprice))).toFixed(2);
      line.vatamount = (-Math.abs(parseFloat(line.vatamount))).toFixed(2);
    });

    creditNoteData.invoice.invoicenumber = `SHOPIFY-${orderNumber}-CANCELLED`;
    creditNoteData.invoice.description = `Credit Note for Cancelled Order #${orderNumber}`;

    const validation = acumulusService.validateInvoiceData(creditNoteData);
    if (!validation.valid) {
      logger.error('Invalid credit note data', {
        orderId,
        errors: validation.errors,
      });

      await db.markWebhookProcessed(webhookId);

      return res.status(200).json({
        success: false,
        error: 'Credit note validation failed',
      });
    }

    const result = await acumulusService.createInvoice(creditNoteData, orderId);

    if (result.success) {
      await db.saveOrderInvoice(
        buildInvoiceRecord(order, vatInfo, result, {
          invoiceType: 'credit',
          parentInvoiceId: originalInvoice.id,
          totalAmount: -Math.abs(parseFloat(order.total_price)),
          totalVat: -Math.abs(parseFloat(order.total_tax)),
          webhookReceivedAt: new Date(order.cancelled_at || order.updated_at),
        })
      );

      const creditPdfUrl = result.token ? acumulusService.getPdfUrl(result.token) : null;
      await shopifyService.storeCreditNoteMetafields(orderId, {
        invoiceNumber: result.invoiceNumber,
        pdfUrl: creditPdfUrl,
      });

      logger.info('Credit note created for cancelled order', {
        orderId,
        orderNumber,
        acumulusInvoiceId: result.invoiceId,
      });
    } else {
      logger.error('Failed to create credit note for cancelled order', {
        orderId,
        error: result.error,
      });
    }

    await db.markWebhookProcessed(webhookId);

    return res.status(200).json({
      success: result.success,
      invoiceId: result.invoiceId,
      invoiceNumber: result.invoiceNumber,
    });
  } catch (error) {
    return handleWebhookError('orders/cancelled', webhookId, { orderId }, error, res);
  }
}

async function fetchOrderFromShopify(orderId) {
  try {
    const apiVersion = config.shopify.apiVersion;
    const accessToken = await shopifyAuthService.getAccessToken();
    const response = await fetch(
      `https://${config.shopify.storeUrl}/admin/api/${apiVersion}/orders/${orderId}.json`,
      {
        method: 'GET',
        headers: {
          'X-Shopify-Access-Token': accessToken,
          'Content-Type': 'application/json',
        },
      }
    );

    if (!response.ok) {
      logger.error('Failed to fetch order from Shopify', {
        orderId,
        status: response.status,
      });
      return null;
    }

    const data = await response.json();
    return data.order || null;
  } catch (error) {
    logger.error('Error fetching order from Shopify', {
      orderId,
      error: error.message,
    });
    return null;
  }
}

async function handleOrderFulfilled(req, res) {
  const webhookId = req.webhook.id;
  const order = req.body;
  const orderId = order.id;

  logger.debug('Processing orders/fulfilled webhook', {
    webhookId,
    orderId,
    orderNumber: order.order_number,
  });

  res.status(200).json({ received: true });

  try {
    const webhookLog = await db.saveWebhookLog(webhookId, 'orders/fulfilled', orderId, order);
    if (!webhookLog) {
      logger.info('Duplicate webhook, skipping', { webhookId, orderId });
      return;
    }

    const invoice = await db.getOrderInvoice(orderId, 'invoice');

    if (!invoice) {
      logger.warn('No invoice found for fulfilled order', { orderId });
      await db.markWebhookProcessed(webhookId, true);
      return;
    }

    if (!invoice.acumulus_token) {
      logger.warn('Invoice exists but no token available', { orderId, invoiceId: invoice.id });
      await db.markWebhookProcessed(webhookId, true);
      return;
    }

    if (invoice.email_sent) {
      logger.info('Invoice email already sent, skipping', { orderId, invoiceId: invoice.id });
      await db.markWebhookProcessed(webhookId, true);
      return;
    }

    const customerEmail = order.email || invoice.customer_email;
    if (!customerEmail) {
      logger.warn('No customer email available', { orderId });
      await db.markWebhookProcessed(webhookId, true);
      return;
    }

    const bccEmail = config.email?.bcc || null;
    const result = await acumulusService.sendInvoiceEmail(
      invoice.acumulus_token,
      customerEmail,
      bccEmail
    );

    if (result.success) {
      await db.markInvoiceEmailSent(invoice.id);
      logger.info('Invoice email sent on fulfillment', {
        orderId,
        orderNumber: order.order_number,
        invoiceNumber: invoice.acumulus_invoice_number,
        customerEmail,
      });
    } else {
      logger.error('Failed to send invoice email on fulfillment', {
        orderId,
        error: result.error,
      });
    }

    await db.markWebhookProcessed(webhookId, true);
  } catch (error) {
    logger.error('Error processing orders/fulfilled webhook', {
      webhookId,
      orderId,
      error: error.message,
      stack: error.stack,
    });

    try {
      await db.markWebhookProcessed(webhookId, false, error.message);
    } catch (dbError) {
      logger.error('Failed to mark webhook as processed', {
        webhookId,
        error: dbError.message,
      });
    }
  }
}

module.exports = {
  handleOrderPaid,
  handleRefundCreate,
  handleOrderCancelled,
  handleOrderFulfilled,
};
