const config = require('../config/config');
const { fetchWithTimeout } = require('../utils/fetch-with-timeout');
const logger = require('../utils/logger');

class AcumulusService {
  constructor() {
    this.baseUrl = config.acumulus.baseUrl;
    this.contractCode = config.acumulus.contractCode;
    this.username = config.acumulus.username;
    this.password = config.acumulus.password;
    this.testMode = config.acumulus.testMode;
  }

  async createInvoice(invoiceData, shopifyOrderId) {
    logger.debug('Creating invoice in Acumulus', {
      shopifyOrderId,
      testMode: this.testMode,
      invoiceNumber: invoiceData.invoice.invoicenumber,
    });

    try {
      const customerEmail = invoiceData.customer?.email || this.username;

      const xmlRequest = `<?xml version="1.0" encoding="UTF-8"?>
<myxml>
  <contract>
    <contractcode>${this.contractCode}</contractcode>
    <username>${this.username}</username>
    <password>${this.password}</password>
    <emailonerror>${customerEmail}</emailonerror>
    <emailonwarning>${customerEmail}</emailonwarning>
  </contract>
  <format>json</format>
  <customer>
    <type>${invoiceData.customer.type}</type>
    <fullname>${this.escapeXml(invoiceData.customer.fullname)}</fullname>
    ${invoiceData.customer.companyname1 ? `<companyname1>${this.escapeXml(invoiceData.customer.companyname1)}</companyname1>` : ''}
    ${invoiceData.customer.companyname2 ? `<companyname2>${this.escapeXml(invoiceData.customer.companyname2)}</companyname2>` : ''}
    <address1>${this.escapeXml(invoiceData.customer.address1)}</address1>
    ${invoiceData.customer.address2 ? `<address2>${this.escapeXml(invoiceData.customer.address2)}</address2>` : ''}
    <postalcode>${this.escapeXml(invoiceData.customer.postalcode)}</postalcode>
    <city>${this.escapeXml(invoiceData.customer.city)}</city>
    <countrycode>${invoiceData.customer.countrycode}</countrycode>
    ${invoiceData.customer.vatnumber ? `<vatnumber>${this.escapeXml(invoiceData.customer.vatnumber)}</vatnumber>` : ''}
    ${invoiceData.customer.telephone ? `<telephone>${this.escapeXml(invoiceData.customer.telephone)}</telephone>` : ''}
    <email>${this.escapeXml(invoiceData.customer.email)}</email>
    <overwriteifexists>${invoiceData.customer.overwriteifexists || 1}</overwriteifexists>
    ${invoiceData.customer.mark ? `<mark>${this.escapeXml(invoiceData.customer.mark)}</mark>` : ''}
    <invoice>
      <concept>${invoiceData.invoice.concept || 0}</concept>
      <issuedate>${invoiceData.invoice.issuedate}</issuedate>
      <costcenter>${invoiceData.invoice.costcenter || 0}</costcenter>
      <accountnumber>${invoiceData.invoice.accountnumber || ''}</accountnumber>
      <template>${invoiceData.invoice.template || 0}</template>
      ${invoiceData.invoice.invoicenumber ? `<invoicenumber>${this.escapeXml(invoiceData.invoice.invoicenumber)}</invoicenumber>` : ''}
      ${invoiceData.invoice.description ? `<description>${this.escapeXml(invoiceData.invoice.description)}</description>` : ''}
      <paymentstatus>${invoiceData.invoice.paymentstatus || 1}</paymentstatus>
      ${invoiceData.invoice.paymentdate ? `<paymentdate>${invoiceData.invoice.paymentdate}</paymentdate>` : ''}
      ${invoiceData.invoice.line
        .map(
          (line) => `
      <line>
        ${line.itemnumber ? `<itemnumber>${this.escapeXml(line.itemnumber)}</itemnumber>` : ''}
        <product>${this.escapeXml(line.product)}</product>
        ${line.nature ? `<nature>${this.escapeXml(line.nature)}</nature>` : ''}
        <unitprice>${line.unitprice}</unitprice>
        <quantity>${line.quantity}</quantity>
        <vatrate>${line.vatrate}</vatrate>
        ${line.vatamount ? `<vatamount>${line.vatamount}</vatamount>` : ''}
      </line>`
        )
        .join('')}
    </invoice>
  </customer>
</myxml>`;

      logger.debug('Acumulus XML request (customer section)', {
        shopifyOrderId,
        fullname: invoiceData.customer.fullname,
        companyname1: invoiceData.customer.companyname1,
        email: invoiceData.customer.email,
        address1: invoiceData.customer.address1,
        city: invoiceData.customer.city,
        postalcode: invoiceData.customer.postalcode,
        countrycode: invoiceData.customer.countrycode,
        telephone: invoiceData.customer.telephone,
      });

      const formData = new URLSearchParams();
      formData.append('xmlstring', xmlRequest);

      const response = await fetchWithTimeout(
        `${this.baseUrl}/invoices/invoice_add.php`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
            'User-Agent': 'Shopify-Acumulus-Integration/1.0',
          },
          body: formData.toString(),
        },
        config.api.timeout
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();

      this._checkAcumulusErrors(data);
      this._logAcumulusWarnings(data, { shopifyOrderId });

      const parseIntOrNull = (val) => {
        if (val === null || val === undefined || typeof val === 'object') return null;
        const parsed = parseInt(val, 10);
        return isNaN(parsed) ? null : parsed;
      };

      const invoiceInfo = {
        invoiceId: parseIntOrNull(data.invoice?.invoiceid),
        entryId: parseIntOrNull(data.invoice?.entryid),
        invoiceNumber: data.invoice?.invoicenumber || invoiceData.invoice.invoicenumber,
        token: typeof data.invoice?.token === 'string' ? data.invoice.token : null,
      };

      logger.info('Invoice created in Acumulus', {
        shopifyOrderId,
        acumulusInvoiceId: invoiceInfo.invoiceId,
        acumulusEntryId: invoiceInfo.entryId,
        invoiceNumber: invoiceInfo.invoiceNumber,
        testMode: this.testMode,
      });

      return {
        success: true,
        ...invoiceInfo,
      };
    } catch (error) {
      logger.error('Failed to create invoice in Acumulus', {
        shopifyOrderId,
        error: error.message,
        stack: error.stack,
      });

      return {
        success: false,
        error: error.message,
      };
    }
  }

  async createCreditNote(creditNoteData, shopifyOrderId, shopifyRefundId) {
    logger.debug('Creating credit note in Acumulus', {
      shopifyOrderId,
      shopifyRefundId,
      testMode: this.testMode,
    });

    const result = await this.createInvoice(creditNoteData, shopifyOrderId);

    if (result.success) {
      logger.info('Credit note created in Acumulus', {
        shopifyOrderId,
        shopifyRefundId,
        acumulusInvoiceId: result.invoiceId,
        invoiceNumber: result.invoiceNumber,
      });
    }

    return result;
  }

  async getInvoice(invoiceId) {
    logger.debug('Fetching invoice from Acumulus', { invoiceId });

    try {
      const requestBody = {
        contract: {
          contractcode: this.contractCode,
          username: this.username,
          password: this.password,
        },
        invoiceid: invoiceId,
      };

      const response = await fetchWithTimeout(
        `${this.baseUrl}/invoices/invoice_get.php`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(requestBody),
        },
        config.api.timeout
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();

      this._checkAcumulusErrors(data);

      return data.invoice || null;
    } catch (error) {
      logger.error('Failed to fetch invoice from Acumulus', {
        invoiceId,
        error: error.message,
      });
      return null;
    }
  }

  async getVATInfo() {
    logger.debug('Fetching VAT info from Acumulus');

    try {
      const requestBody = {
        contract: {
          contractcode: this.contractCode,
          username: this.username,
          password: this.password,
        },
      };

      const response = await fetchWithTimeout(
        `${this.baseUrl}/picklists/picklist_vatinfo.php`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(requestBody),
        },
        config.api.timeout
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();

      this._checkAcumulusErrors(data);

      return data.picklist || [];
    } catch (error) {
      logger.error('Failed to fetch VAT info from Acumulus', {
        error: error.message,
      });
      return [];
    }
  }

  async testConnection() {
    logger.info('Testing Acumulus API connection');

    try {
      const vatInfo = await this.getVATInfo();

      if (vatInfo && vatInfo.length > 0) {
        logger.info('Acumulus API connection successful', {
          contractCode: this.contractCode,
          testMode: this.testMode,
          vatTypesCount: vatInfo.length,
        });
        return true;
      } else {
        logger.error('Acumulus API returned empty VAT info');
        return false;
      }
    } catch (error) {
      logger.error('Acumulus API connection failed', {
        error: error.message,
      });
      return false;
    }
  }

  validateInvoiceData(invoiceData) {
    const errors = [];

    if (!invoiceData.customer) {
      errors.push('Missing customer data');
    } else {
      if (!invoiceData.customer.fullname && !invoiceData.customer.companyname1) {
        errors.push('Customer must have either fullname or companyname1');
      }
      if (!invoiceData.customer.countrycode) {
        errors.push('Customer country code is required');
      }
    }

    if (!invoiceData.invoice) {
      errors.push('Missing invoice data');
    } else {
      if (!invoiceData.invoice.issuedate) {
        errors.push('Invoice issue date is required');
      }
      if (!invoiceData.invoice.line || invoiceData.invoice.line.length === 0) {
        errors.push('Invoice must have at least one line item');
      }
    }

    if (invoiceData.invoice && invoiceData.invoice.line) {
      invoiceData.invoice.line.forEach((line, index) => {
        if (!line.product) {
          errors.push(`Line ${index + 1}: product name is required`);
        }
        if (line.unitprice === undefined || line.unitprice === null) {
          errors.push(`Line ${index + 1}: unitprice is required`);
        }
        if (!line.quantity) {
          errors.push(`Line ${index + 1}: quantity is required`);
        }
        if (line.vatrate === undefined || line.vatrate === null) {
          errors.push(`Line ${index + 1}: vatrate is required`);
        }
      });
    }

    return {
      valid: errors.length === 0,
      errors,
    };
  }

  getPdfUrl(token) {
    if (!token) {
      logger.warn('Cannot generate PDF URL: no token provided');
      return null;
    }
    return `${this.baseUrl}/invoices/invoice_get_pdf.php?token=${token}`;
  }

  async sendInvoiceEmail(token, emailTo, emailBcc = null) {
    logger.debug('Sending invoice email via Acumulus', {
      emailTo,
      hasBcc: !!emailBcc,
    });

    try {
      if (!token) {
        throw new Error('Invoice token is required to send email');
      }

      if (!emailTo) {
        throw new Error('Customer email address is required');
      }

      const emailXml = `<?xml version="1.0" encoding="UTF-8"?>
<myxml>
  <contract>
    <contractcode>${this.contractCode}</contractcode>
    <username>${this.username}</username>
    <password>${this.password}</password>
  </contract>
  <format>json</format>
  <token>${this.escapeXml(token)}</token>
  <emailaspdf>
    <emailto>${this.escapeXml(emailTo)}</emailto>${
      emailBcc
        ? `
    <emailbcc>${this.escapeXml(emailBcc)}</emailbcc>`
        : ''
    }
  </emailaspdf>
</myxml>`;

      const formData = new URLSearchParams();
      formData.append('xmlstring', emailXml);

      const response = await fetchWithTimeout(
        `${this.baseUrl}/invoices/invoice_mail.php`,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Accept: 'application/json',
            'User-Agent': 'Shopify-Acumulus-Integration/1.0',
          },
          body: formData.toString(),
        },
        config.api.timeout
      );

      if (!response.ok) {
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();

      this._checkAcumulusErrors(data);
      this._logAcumulusWarnings(data, { emailTo });

      logger.info('Invoice email sent successfully via Acumulus', {
        emailTo,
        hasBcc: !!emailBcc,
      });

      return { success: true };
    } catch (error) {
      logger.error('Failed to send invoice email via Acumulus', {
        emailTo,
        error: error.message,
      });

      return {
        success: false,
        error: error.message,
      };
    }
  }

  _checkAcumulusErrors(data, context = '') {
    if (data.errors?.error?.length > 0) {
      const errors = data.errors.error.map((e) => `${e.code}: ${e.message}`).join('; ');
      throw new Error(`Acumulus API errors${context ? ` (${context})` : ''}: ${errors}`);
    }
  }

  _logAcumulusWarnings(data, logContext = {}) {
    if (data.warnings?.warning?.length > 0) {
      const warnings = data.warnings.warning.map((w) => `${w.code}: ${w.message}`).join('; ');
      logger.warn('Acumulus API warnings', { ...logContext, warnings });
    }
  }

  escapeXml(str) {
    if (!str) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  formatError(error) {
    if (typeof error === 'string') return error;
    if (error.message) return error.message;
    if (error.code && error.message) return `${error.code}: ${error.message}`;
    return JSON.stringify(error);
  }
}

module.exports = new AcumulusService();
