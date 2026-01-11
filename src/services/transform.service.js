const config = require('../config/config');
const { formatDate } = require('../utils/format-date');
const logger = require('../utils/logger');

class TransformService {
  async transformOrderToInvoice(order, vatInfo) {
    logger.debug('Transforming order to invoice', {
      orderId: order.id,
      orderNumber: order.order_number,
      vatType: vatInfo.type,
    });

    const customer = this.buildCustomer(order, vatInfo);
    const lines = await this.buildInvoiceLines(order, vatInfo);

    const invoice = {
      customer,
      invoice: {
        concept: config.acumulus.testMode ? 1 : 0,
        issuedate: this.formatDate(new Date(order.created_at)),
        costcenter: config.acumulus.costCenter,
        accountnumber: '',
        template: config.acumulus.templateId,
        invoicenumber: `SHOPIFY-${order.order_number}`,
        description: `Shopify Order #${order.order_number}`,
        paymentstatus: this.getPaymentStatus(order),
        paymentdate: this.getPaymentDate(order),
        line: lines,
      },
    };

    logger.debug('Invoice transformation complete', {
      orderId: order.id,
      lineCount: lines.length,
      totalAmount: order.total_price,
    });

    return invoice;
  }

  async transformRefundToCreditNote(order, refund, vatInfo, originalInvoice) {
    logger.debug('Transforming refund to credit note', {
      orderId: order.id,
      refundId: refund.id,
      originalInvoiceId: originalInvoice.acumulus_invoice_id,
    });

    const customer = this.buildCustomer(order, vatInfo);
    const lines = await this.buildRefundLines(refund, vatInfo);

    const creditNote = {
      customer,
      invoice: {
        concept: config.acumulus.testMode ? 1 : 0,
        issuedate: this.formatDate(new Date(refund.created_at)),
        costcenter: config.acumulus.costCenter,
        accountnumber: '',
        template: config.acumulus.creditNoteTemplateId,
        invoicenumber: `SHOPIFY-${order.order_number}-CREDIT-${refund.id}`,
        description: `Credit Note for Order #${order.order_number}`,
        paymentstatus: 2,
        paymentdate: this.formatDate(new Date(refund.processed_at || refund.created_at)),
        line: lines,
      },
    };

    return creditNote;
  }

  buildCustomer(order, vatInfo) {
    const billing = order.billing_address || order.shipping_address || {};
    const customer = order.customer || {};
    const type = vatInfo.vatNumber ? 2 : 1;

    return {
      type,
      fullname: this.getCustomerName(billing, customer),
      companyname1: billing.company || '',
      companyname2: '',
      address1: billing.address1 || '',
      address2: billing.address2 || '',
      postalcode: billing.zip || '',
      city: this.formatCity(billing),
      countrycode: vatInfo.countryCode,
      vatnumber: vatInfo.vatNumber || '',
      telephone: billing.phone || customer.phone || '',
      email: customer.email || order.email || '',
      overwriteifexists: 1,
      mark: `Shopify Customer #${customer.id || 'Guest'}`,
    };
  }

  async buildInvoiceLines(order, vatInfo) {
    const lines = [];

    for (const item of order.line_items) {
      // eslint-disable-next-line no-await-in-loop -- sequential processing ensures predictable order
      const line = await this.buildProductLine(item, vatInfo);
      lines.push(line);
    }

    if (order.shipping_lines && order.shipping_lines.length > 0) {
      for (const shipping of order.shipping_lines) {
        const line = this.buildShippingLine(shipping, vatInfo);
        lines.push(line);
      }
    }

    if (order.discount_applications && order.discount_applications.length > 0) {
      for (const discount of order.discount_applications) {
        const line = this.buildDiscountLine(discount, vatInfo);
        lines.push(line);
      }
    }

    return lines;
  }

  _parsePrice(price, context) {
    if (price === null || price === undefined) {
      throw new Error(`Invalid price for ${context}: price is null/undefined`);
    }
    const parsed = parseFloat(price);
    if (isNaN(parsed)) {
      throw new Error(`Invalid price for ${context}: '${price}' is not a number`);
    }
    return parsed;
  }

  buildProductLine(item, vatInfo) {
    const unitPriceInclVAT = this._parsePrice(
      item.price,
      `item ${item.id || item.sku || 'unknown'}`
    );
    const quantity = item.quantity || 1;
    const unitPriceExclVAT = this.calculatePriceExclVAT(unitPriceInclVAT, vatInfo.vatRate);

    return {
      itemnumber: item.sku || item.variant_id || item.product_id,
      product: this.truncate(item.name, 128),
      nature: 'Product',
      unitprice: this.formatPrice(unitPriceExclVAT),
      quantity: quantity,
      vatrate: vatInfo.vatRate,
      vatamount: this.formatPrice(
        this.calculateVATAmount(unitPriceExclVAT * quantity, vatInfo.vatRate)
      ),
      costprice: 0,
    };
  }

  buildShippingLine(shipping, vatInfo) {
    const priceInclVAT = this._parsePrice(shipping.price, 'shipping');
    const priceExclVAT = this.calculatePriceExclVAT(priceInclVAT, vatInfo.vatRate);

    return {
      itemnumber: 'SHIPPING',
      product: this.truncate(shipping.title || 'Shipping', 128),
      nature: 'Service',
      unitprice: this.formatPrice(priceExclVAT),
      quantity: 1,
      vatrate: vatInfo.vatRate,
      vatamount: this.formatPrice(this.calculateVATAmount(priceExclVAT, vatInfo.vatRate)),
    };
  }

  buildDiscountLine(discount, vatInfo) {
    const discountAmountInclVAT = Math.abs(parseFloat(discount.value || 0));
    const discountAmountExclVAT = this.calculatePriceExclVAT(
      discountAmountInclVAT,
      vatInfo.vatRate
    );

    return {
      itemnumber: 'DISCOUNT',
      product: this.truncate(discount.title || discount.code || 'Discount', 128),
      nature: 'Service',
      unitprice: this.formatPrice(-discountAmountExclVAT),
      quantity: 1,
      vatrate: vatInfo.vatRate,
      vatamount: this.formatPrice(-this.calculateVATAmount(discountAmountExclVAT, vatInfo.vatRate)),
    };
  }

  async buildRefundLines(refund, vatInfo) {
    const lines = [];

    if (refund.refund_line_items && refund.refund_line_items.length > 0) {
      for (const item of refund.refund_line_items) {
        const line = this.buildRefundProductLine(item, vatInfo);
        lines.push(line);
      }
    }

    if (refund.transactions && refund.transactions.length > 0) {
      const totalRefunded = refund.transactions.reduce((sum, tx) => {
        return sum + parseFloat(tx.amount || 0);
      }, 0);

      const lineItemsTotal = (refund.refund_line_items || []).reduce((sum, item) => {
        if (
          !item ||
          !item.line_item ||
          item.line_item.price === null ||
          item.line_item.price === undefined
        ) {
          logger.warn('Skipping invalid refund line item in shipping calculation', { item });
          return sum;
        }
        const price = parseFloat(item.line_item.price);
        if (isNaN(price)) {
          logger.warn('Skipping refund line item with invalid price', {
            price: item.line_item.price,
          });
          return sum;
        }
        return sum + price * (item.quantity || 1);
      }, 0);

      const shippingRefund = totalRefunded - lineItemsTotal;
      if (shippingRefund > 0.01) {
        lines.push(this.buildRefundShippingLine(shippingRefund, vatInfo));
      }
    }

    return lines;
  }

  buildRefundProductLine(item, vatInfo) {
    if (!item?.line_item) {
      throw new Error('Invalid refund line item: missing line_item property');
    }
    const lineItem = item.line_item;
    const unitPriceInclVAT = this._parsePrice(
      lineItem.price,
      `refund item ${lineItem.id || 'unknown'}`
    );
    const quantity = item.quantity || 1;
    const unitPriceExclVAT = this.calculatePriceExclVAT(unitPriceInclVAT, vatInfo.vatRate);

    return {
      itemnumber: lineItem.sku || lineItem.variant_id || lineItem.product_id,
      product: this.truncate(lineItem.name + ' (Refund)', 128),
      nature: 'Product',
      unitprice: this.formatPrice(-unitPriceExclVAT),
      quantity: quantity,
      vatrate: vatInfo.vatRate,
      vatamount: this.formatPrice(
        -this.calculateVATAmount(unitPriceExclVAT * quantity, vatInfo.vatRate)
      ),
    };
  }

  buildRefundShippingLine(amount, vatInfo) {
    const amountExclVAT = this.calculatePriceExclVAT(amount, vatInfo.vatRate);

    return {
      itemnumber: 'SHIPPING',
      product: 'Shipping Refund',
      nature: 'Service',
      unitprice: this.formatPrice(-amountExclVAT),
      quantity: 1,
      vatrate: vatInfo.vatRate,
      vatamount: this.formatPrice(-this.calculateVATAmount(amountExclVAT, vatInfo.vatRate)),
    };
  }

  calculatePriceExclVAT(priceInclVAT, vatRate) {
    if (vatRate === 0) return priceInclVAT;
    return priceInclVAT / (1 + vatRate / 100);
  }

  calculateVATAmount(priceExclVAT, vatRate) {
    return priceExclVAT * (vatRate / 100);
  }

  getCustomerName(billing, customer) {
    if (billing.first_name && billing.last_name) {
      return `${billing.first_name} ${billing.last_name}`;
    }
    if (billing.name) {
      return billing.name;
    }
    if (customer.first_name && customer.last_name) {
      return `${customer.first_name} ${customer.last_name}`;
    }
    return 'Guest Customer';
  }

  formatCity(billing) {
    const city = billing.city || '';
    const province = billing.province || '';

    if (province && province !== city) {
      return `${city}, ${province}`;
    }
    return city;
  }

  getPaymentStatus(order) {
    if (order.financial_status === 'paid') {
      return 2;
    }
    return 1;
  }

  getPaymentDate(order) {
    if (order.financial_status === 'paid') {
      const date = order.processed_at || order.created_at;
      return this.formatDate(new Date(date));
    }
    return null;
  }

  formatDate(date) {
    return formatDate(date);
  }

  formatPrice(price) {
    return parseFloat(price).toFixed(2);
  }

  truncate(str, maxLength) {
    if (!str) return '';
    if (str.length <= maxLength) return str;
    return str.substring(0, maxLength - 3) + '...';
  }

  calculateInvoiceTotals(lines) {
    let subtotal = 0;
    let vat = 0;

    for (const line of lines) {
      const lineSubtotal = parseFloat(line.unitprice) * line.quantity;
      const lineVAT = parseFloat(line.vatamount);

      subtotal += lineSubtotal;
      vat += lineVAT;
    }

    return {
      subtotal: this.formatPrice(subtotal),
      vat: this.formatPrice(vat),
      total: this.formatPrice(subtotal + vat),
    };
  }
}

module.exports = new TransformService();
