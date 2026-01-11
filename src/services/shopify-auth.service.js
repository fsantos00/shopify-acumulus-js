const config = require('../config/config');
const { fetchWithTimeout } = require('../utils/fetch-with-timeout');
const logger = require('../utils/logger');

class ShopifyAuthService {
  constructor() {
    this.accessToken = null;
    this.tokenExpiresAt = null;
    this.tokenScopes = null;
    this.refreshBuffer = 5 * 60 * 1000; // 5 minutes before expiry
  }

  getStoreName() {
    let store = config.shopify.storeUrl;
    if (!store) {
      throw new Error('SHOPIFY_STORE_URL is not configured');
    }
    if (store.includes('.myshopify.com')) {
      store = store.replace('https://', '').replace('http://', '').split('.')[0];
    }
    return store;
  }

  getTokenEndpoint() {
    const store = this.getStoreName();
    return `https://${store}.myshopify.com/admin/oauth/access_token`;
  }

  isTokenValid() {
    if (!this.accessToken || !this.tokenExpiresAt) {
      return false;
    }
    return this.tokenExpiresAt > Date.now() + this.refreshBuffer;
  }

  async getAccessToken() {
    if (this.isTokenValid()) {
      logger.debug('Using cached Shopify access token', {
        expiresIn: Math.round((this.tokenExpiresAt - Date.now()) / 1000),
      });
      return this.accessToken;
    }

    return this.refreshToken();
  }

  async refreshToken() {
    logger.info('Refreshing Shopify access token via Client Credentials Grant');

    const clientId = config.shopify.clientId;
    const clientSecret = config.shopify.clientSecret;

    if (!clientId || !clientSecret) {
      throw new Error(
        'SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET are required for Client Credentials Grant'
      );
    }

    const tokenEndpoint = this.getTokenEndpoint();

    try {
      const response = await fetchWithTimeout(
        tokenEndpoint,
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: new URLSearchParams({
            grant_type: 'client_credentials',
            client_id: clientId,
            client_secret: clientSecret,
          }).toString(),
        },
        config.api.timeout
      );

      if (!response.ok) {
        const errorBody = await response.text();
        logger.error('Failed to obtain Shopify access token', {
          status: response.status,
          error: errorBody,
        });

        if (response.status === 401) {
          throw new Error(
            'Invalid client credentials. Check SHOPIFY_CLIENT_ID and SHOPIFY_CLIENT_SECRET.'
          );
        }
        if (response.status === 403) {
          throw new Error(
            'App not installed or access denied. Ensure the app is installed on the store.'
          );
        }
        throw new Error(`Token exchange failed: HTTP ${response.status} - ${errorBody}`);
      }

      const data = await response.json();

      this.accessToken = data.access_token;
      this.tokenScopes = data.scope;

      const expiresIn = data.expires_in || 86399; // ~24 hours default
      this.tokenExpiresAt = Date.now() + expiresIn * 1000;

      logger.info('Shopify access token obtained successfully', {
        scopes: this.tokenScopes,
        expiresIn,
      });

      return this.accessToken;
    } catch (error) {
      logger.error('Error refreshing Shopify access token', {
        error: error.message,
      });
      throw error;
    }
  }

  async forceRefresh() {
    this.accessToken = null;
    this.tokenExpiresAt = null;
    return this.refreshToken();
  }

  getTokenInfo() {
    return {
      hasToken: !!this.accessToken,
      isValid: this.isTokenValid(),
      expiresAt: this.tokenExpiresAt ? new Date(this.tokenExpiresAt).toISOString() : null,
      expiresIn: this.tokenExpiresAt ? Math.round((this.tokenExpiresAt - Date.now()) / 1000) : null,
      scopes: this.tokenScopes,
    };
  }

  async testAuthentication() {
    try {
      await this.getAccessToken();
      return true;
    } catch {
      return false;
    }
  }
}

module.exports = new ShopifyAuthService();
