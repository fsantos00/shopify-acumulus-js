const logger = require('../utils/logger');

// EU Member States (27 countries as of 2024)
const EU_COUNTRIES = [
  'AT',
  'BE',
  'BG',
  'HR',
  'CY',
  'CZ',
  'DK',
  'EE',
  'FI',
  'FR',
  'DE',
  'GR',
  'HU',
  'IE',
  'IT',
  'LV',
  'LT',
  'LU',
  'MT',
  'NL',
  'PL',
  'PT',
  'RO',
  'SK',
  'SI',
  'ES',
  'SE',
];

// EU VAT Rates by Country (Standard rates as of 2024)
const EU_VAT_RATES = {
  AT: 20,
  BE: 21,
  BG: 20,
  HR: 25,
  CY: 19,
  CZ: 21,
  DK: 25,
  EE: 22,
  FI: 25.5,
  FR: 20,
  DE: 19,
  GR: 24,
  HU: 27,
  IE: 23,
  IT: 22,
  LV: 21,
  LT: 21,
  LU: 17,
  MT: 18,
  NL: 21,
  PL: 23,
  PT: 23,
  RO: 19,
  SK: 20,
  SI: 22,
  ES: 21,
  SE: 25,
};

// Acumulus VAT Type codes - see https://www.siel.nl/acumulus/API/Picklists/VAT_Types/
const ACUMULUS_VAT_TYPES = {
  NL: 1,
  EU_B2C_OSS: 1,
  EU_B2B_REVERSE_CHARGE: 3,
  NON_EU_EXPORT: 4,
  MARGIN_SCHEME: 5,
};

class VATService {
  async determineVATType(order) {
    const countryCode = this.getCountryCode(order);
    const vatNumber = this.extractVATNumber(order);

    logger.debug('Determining VAT type', {
      orderId: order.id,
      orderNumber: order.order_number,
      countryCode,
      hasVATNumber: !!vatNumber,
    });

    // Scenario 1: Netherlands - 21% Dutch BTW
    if (countryCode === 'NL') {
      return {
        type: 'NL',
        vatRate: 21,
        acumulusVatType: ACUMULUS_VAT_TYPES.NL,
        countryCode: 'NL',
        vatNumber: null,
        description: 'Netherlands - 21% Dutch BTW',
      };
    }

    // Scenario 2 & 3: EU country
    if (EU_COUNTRIES.includes(countryCode)) {
      if (vatNumber) {
        const isValid = await this.validateVATNumber(countryCode, vatNumber);

        if (isValid) {
          // Scenario 3: EU B2B - 0% Reverse charge
          return {
            type: 'EU_B2B',
            vatRate: 0,
            acumulusVatType: ACUMULUS_VAT_TYPES.EU_B2B_REVERSE_CHARGE,
            countryCode,
            vatNumber,
            description: `EU B2B (${countryCode}) - 0% Reverse Charge`,
          };
        }

        logger.warn('Invalid VAT number provided, treating as B2C', {
          orderId: order.id,
          countryCode,
          vatNumber,
        });
      }

      // Scenario 2: EU B2C - Dutch VAT (under 10k OSS threshold)
      return {
        type: 'EU_B2C_OSS',
        vatRate: 21,
        acumulusVatType: ACUMULUS_VAT_TYPES.EU_B2C_OSS,
        countryCode,
        vatNumber: null,
        description: `EU B2C (${countryCode}) - 21% Dutch BTW (under threshold)`,
      };
    }

    // Scenario 4: Outside EU - 0% Export
    return {
      type: 'NON_EU',
      vatRate: 0,
      acumulusVatType: ACUMULUS_VAT_TYPES.NON_EU_EXPORT,
      countryCode,
      vatNumber: null,
      description: `Export (${countryCode}) - 0% VAT`,
    };
  }

  getCountryCode(order) {
    if (order.billing_address && order.billing_address.country_code) {
      return order.billing_address.country_code.toUpperCase();
    }

    if (order.shipping_address && order.shipping_address.country_code) {
      return order.shipping_address.country_code.toUpperCase();
    }

    logger.warn('No country code found in order, defaulting to NL', {
      orderId: order.id,
    });
    return 'NL';
  }

  extractVATNumber(order) {
    if (order.tax_exemptions?.[0]) {
      return this.cleanVATNumber(order.tax_exemptions[0]);
    }

    if (order.note_attributes && order.note_attributes.length > 0) {
      const vatField = order.note_attributes.find(
        (attr) =>
          attr.name.toLowerCase().includes('vat') ||
          attr.name.toLowerCase().includes('btw') ||
          attr.name.toLowerCase() === 'tax_id'
      );
      if (vatField && vatField.value) {
        return this.cleanVATNumber(vatField.value);
      }
    }

    if (order.customer && order.customer.note) {
      const vatMatch = order.customer.note.match(/(?:VAT|BTW)[:\s]*([A-Z]{2}[0-9A-Z]+)/i);
      if (vatMatch) {
        return this.cleanVATNumber(vatMatch[1]);
      }
    }

    if (order.billing_address && order.billing_address.company) {
      const company = order.billing_address.company;
      const vatMatch = company.match(/\b([A-Z]{2}[0-9A-Z]{8,12})\b/);
      if (vatMatch) {
        return this.cleanVATNumber(vatMatch[1]);
      }
    }

    return null;
  }

  cleanVATNumber(vatNumber) {
    if (!vatNumber) return null;

    const cleaned = vatNumber
      .toString()
      .replace(/[\s\-.]/g, '')
      .toUpperCase();

    if (!/^[A-Z]{2}/.test(cleaned)) {
      logger.debug('VAT number does not start with country code', { vatNumber });
      return null;
    }

    return cleaned;
  }

  async validateVATNumber(countryCode, vatNumber) {
    if (!vatNumber) return false;

    const cleaned = this.cleanVATNumber(vatNumber);
    if (!cleaned) return false;

    const vatNumberOnly = cleaned.substring(2);

    logger.debug('Validating VAT number via VIES', {
      countryCode,
      vatNumber: cleaned,
    });

    try {
      const response = await fetch(
        `https://ec.europa.eu/taxation_customs/vies/rest-api/ms/${countryCode}/vat/${vatNumberOnly}`,
        {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            'User-Agent': 'Shopify-Acumulus-Integration/1.0',
          },
        }
      );

      if (!response.ok) {
        logger.warn('VIES API request failed', {
          status: response.status,
          countryCode,
          vatNumber: cleaned,
        });
        return false;
      }

      const data = await response.json();
      const isValid = data.isValid === true;

      logger.info('VAT number validation result', {
        countryCode,
        vatNumber: cleaned,
        isValid,
        companyName: data.name || null,
      });

      return isValid;
    } catch (error) {
      logger.error('VIES API validation error', {
        error: error.message,
        countryCode,
        vatNumber: cleaned,
      });

      // On error, treat as B2C to be safe (charge VAT rather than give incorrect reverse charge)
      return false;
    }
  }

  isEUCountry(countryCode) {
    return EU_COUNTRIES.includes(countryCode.toUpperCase());
  }

  getVATRate(countryCode) {
    return EU_VAT_RATES[countryCode.toUpperCase()] || 0;
  }

  formatVATInfo(vatInfo) {
    if (!vatInfo) return 'Unknown';

    switch (vatInfo.type) {
      case 'NL':
        return 'NL - 21% Dutch BTW';
      case 'EU_B2C_OSS':
        return `${vatInfo.countryCode} - ${vatInfo.vatRate}% OSS`;
      case 'EU_B2B':
        return `${vatInfo.countryCode} - 0% Reverse Charge (${vatInfo.vatNumber})`;
      case 'NON_EU':
        return `${vatInfo.countryCode} - 0% Export`;
      default:
        return `Unknown - ${vatInfo.type}`;
    }
  }
}

module.exports = new VATService();
