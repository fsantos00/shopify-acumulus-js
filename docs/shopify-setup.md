# Shopify Setup Guide

**Configure Shopify for the Acumulus invoice integration using modern Client Credentials authentication.**

This guide covers the 2025/2026 authentication model using the Shopify Dev Dashboard.

---

## Table of Contents

- [Overview](#overview)
- [Prerequisites](#prerequisites)
- [Step 1: Create App in Dev Dashboard](#step-1-create-app-in-dev-dashboard)
- [Step 2: Configure API Scopes](#step-2-configure-api-scopes)
- [Step 3: Get Client Credentials](#step-3-get-client-credentials)
- [Step 4: Register Webhooks](#step-4-register-webhooks)
- [Step 5: Test Configuration](#step-5-test-configuration)
- [Understanding the Authentication Flow](#understanding-the-authentication-flow)
- [Webhook Reference](#webhook-reference)
- [Troubleshooting](#troubleshooting)
- [Security Best Practices](#security-best-practices)

---

## Overview

### What Changed (2025/2026)

Shopify has modernized their authentication system:

| Old Method | New Method |
|------------|------------|
| Permanent `shpat_` access tokens | 24-hour rotating access tokens |
| Custom apps in Shopify Admin | Apps in Dev Dashboard |
| Separate webhook secret | Client secret used for both auth AND webhooks |
| Manual token management | Automatic token refresh |

### Benefits of New Authentication

- **More secure:** Tokens expire every 24 hours
- **Simpler:** One secret for everything
- **Modern:** OAuth 2.0 Client Credentials Grant
- **Automatic:** The integration handles token refresh

---

## Prerequisites

- Shopify store (any plan)
- Store owner or admin access
- The integration deployed and running (see [QUICKSTART.md](QUICKSTART.md))

---

## Step 1: Create App in Dev Dashboard

### 1.1 Access the Dev Dashboard

1. Go to [dev.shopify.com/dashboard](https://dev.shopify.com/dashboard)
2. Log in with your Shopify credentials
3. You'll see a list of your stores

### 1.2 Select Your Store

1. Find your store in the list
2. Click on it to access the dashboard

### 1.3 Create New App

1. Click **Apps** in the left sidebar
2. Click **Create App** (top right)
3. Enter app details:
   - **App name:** `Acumulus Invoice Integration`
   - **App URL:** Your Railway URL (e.g., `https://your-app.up.railway.app`)
4. Click **Create**

---

## Step 2: Configure API Scopes

### 2.1 Access Configuration

1. In your new app, click the **Configuration** tab
2. Find **Admin API integration** section
3. Click **Configure**

### 2.2 Enable Required Scopes

Scroll through the list and enable these scopes:

#### Required Scopes

| Scope | Purpose |
|-------|---------|
| `read_orders` | Read order data for invoice creation |
| `write_orders` | Store invoice metafields on orders |
| `read_customers` | Read customer info for invoices |
| `read_products` | Read product details for line items |

#### How to Enable

1. Find each scope in the list
2. Toggle it to **enabled** (green)
3. After enabling all required scopes, click **Save**

### 2.3 Verify Scopes

After saving, you should see your enabled scopes listed in the configuration.

---

## Step 3: Get Client Credentials

### 3.1 Access API Credentials

1. Go to the **API credentials** tab in your app

### 3.2 Copy Client ID

1. Find **Client ID** under "Admin API credentials"
2. Click the copy button or select and copy the value
3. This is a long alphanumeric string

**Example:** `dc587f2eb42885c66b350e329e74b520`

### 3.3 Copy Client Secret

1. Find **Client secret** under "Admin API credentials"
2. Click **Show** to reveal the secret
3. Copy the full value (starts with `shpss_`)

**Example:** `shpss_xxxxxxxxxxxxxxxxxxxxxxxxxxxx`

> **Important:** The client secret is used for:
> - Exchanging for access tokens (OAuth)
> - Verifying webhook signatures (HMAC)
>
> Keep it secure and never commit it to version control!

### 3.4 Find Your Store URL

Your store URL is the `.myshopify.com` domain:

1. Go to Shopify Admin > Settings > Domains
2. Find your `.myshopify.com` URL

**Example:** `apex-racing-parts.myshopify.com`

> **Note:** Use the `.myshopify.com` domain, NOT your custom domain!

### 3.5 Update Environment Variables

Add these to your `.env` file or Railway environment:

```env
SHOPIFY_CLIENT_ID=your_client_id_here
SHOPIFY_CLIENT_SECRET=shpss_your_secret_here
SHOPIFY_STORE_URL=your-store.myshopify.com
SHOPIFY_API_VERSION=2025-10
```

---

## Step 4: Register Webhooks

Webhooks notify your integration when events occur in Shopify.

### 4.1 Required Webhooks

| Webhook Topic | Purpose | Endpoint |
|---------------|---------|----------|
| `orders/paid` | Create invoice when order is paid | `/webhooks/orders/paid` |
| `orders/fulfilled` | Send invoice email when shipped | `/webhooks/orders/fulfilled` |
| `orders/cancelled` | Create credit note for cancellations | `/webhooks/orders/cancelled` |
| `refunds/create` | Create credit note for refunds | `/webhooks/refunds/create` |

### 4.2 Option A: Automated Setup (Recommended)

Use the included script to register webhooks:

```bash
# Set your webhook base URL first
export WEBHOOK_BASE_URL=https://your-railway-url.up.railway.app

# Or add to .env:
# WEBHOOK_BASE_URL=https://your-railway-url.up.railway.app

# Run the setup script
node scripts/check-webhooks.js setup
```

Expected output:
```
Setting up webhooks with base URL: https://your-railway-url.up.railway.app

orders/paid -> https://your-railway-url.up.railway.app/webhooks/orders/paid
orders/fulfilled -> https://your-railway-url.up.railway.app/webhooks/orders/fulfilled
orders/cancelled -> https://your-railway-url.up.railway.app/webhooks/orders/cancelled
refunds/create -> https://your-railway-url.up.railway.app/webhooks/refunds/create

Webhook setup complete!
```

### 4.3 Option B: Manual Setup (Shopify Admin)

1. Go to **Shopify Admin** > **Settings** > **Notifications**
2. Scroll to **Webhooks** section
3. Click **Create webhook** for each:

#### Webhook 1: Order Payment
- **Event:** Order payment
- **Format:** JSON
- **URL:** `https://your-url/webhooks/orders/paid`
- **API version:** 2025-10

#### Webhook 2: Order Fulfilled
- **Event:** Order fulfilled
- **Format:** JSON
- **URL:** `https://your-url/webhooks/orders/fulfilled`
- **API version:** 2025-10

#### Webhook 3: Order Cancelled
- **Event:** Order cancelled
- **Format:** JSON
- **URL:** `https://your-url/webhooks/orders/cancelled`
- **API version:** 2025-10

#### Webhook 4: Refund Created
- **Event:** Refund created
- **Format:** JSON
- **URL:** `https://your-url/webhooks/refunds/create`
- **API version:** 2025-10

### 4.4 Verify Webhooks

List registered webhooks:

```bash
node scripts/check-webhooks.js list
```

You should see 4 webhooks listed with correct URLs.

---

## Step 5: Test Configuration

### 5.1 Test Connection

```bash
node scripts/test-connection.js
```

Expected output:
```
Testing connections...

Shopify Connection:
  Status: Connected
  Token expires: 2026-01-12T10:30:00.000Z
  Scopes: read_orders, write_orders, read_customers, read_products

Database Connection:
  Status: Connected
  Tables: order_invoices, webhook_log

Acumulus Connection:
  Status: Connected
  Contract: 123456
  Test Mode: true

All connections successful!
```

### 5.2 Test Webhook Endpoint

Send a test webhook from Shopify:

1. Go to **Settings** > **Notifications** > **Webhooks**
2. Click on a webhook
3. Click **Send test notification**

Check your application logs for:
```
Webhook received: orders/paid
HMAC verification successful
```

### 5.3 Create Test Order

1. Create a draft order in Shopify
2. Mark it as paid
3. Check logs for invoice creation
4. Verify invoice in Acumulus

---

## Understanding the Authentication Flow

### How It Works

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│  Your App       │────>│  Shopify OAuth  │────>│  Shopify API    │
│  (Integration)  │     │  Endpoint       │     │                 │
└─────────────────┘     └─────────────────┘     └─────────────────┘
        │                       │                       │
        │  1. Exchange          │                       │
        │  client_id +          │                       │
        │  client_secret        │                       │
        │──────────────────────>│                       │
        │                       │                       │
        │  2. Receive           │                       │
        │  access_token         │                       │
        │  (24hr expiry)        │                       │
        │<──────────────────────│                       │
        │                       │                       │
        │  3. Make API calls with access_token          │
        │──────────────────────────────────────────────>│
        │                       │                       │
        │  4. Auto-refresh before expiry                │
        │──────────────────────>│                       │
```

### Token Management

The integration automatically:
1. Exchanges credentials for an access token on startup
2. Caches the token for 24 hours
3. Refreshes 5 minutes before expiration
4. Retries with fresh token on 401 errors

You don't need to manage tokens manually.

---

## Webhook Reference

### Webhook Flow

```
Shopify Event ──> Webhook ──> Your App ──> Acumulus
                     │
                     └──> HMAC Verification
                          (uses client_secret)
```

### Webhook Headers

Every webhook includes these headers:

| Header | Description |
|--------|-------------|
| `X-Shopify-Hmac-SHA256` | HMAC signature for verification |
| `X-Shopify-Webhook-Id` | Unique webhook ID (for idempotency) |
| `X-Shopify-Topic` | Event type (e.g., `orders/paid`) |
| `X-Shopify-Shop-Domain` | Your store domain |
| `X-Shopify-Api-Version` | API version used |

### HMAC Verification

Webhooks are verified using the client secret:

```javascript
const crypto = require('crypto');

function verifyWebhook(rawBody, hmacHeader, clientSecret) {
  const hash = crypto
    .createHmac('sha256', clientSecret)
    .update(rawBody, 'utf8')
    .digest('base64');

  return crypto.timingSafeEqual(
    Buffer.from(hash),
    Buffer.from(hmacHeader)
  );
}
```

The integration handles this automatically.

---

## Troubleshooting

### "Token exchange failed"

**Symptoms:** App can't get access token, API calls fail

**Solutions:**
1. Verify `SHOPIFY_CLIENT_ID` is correct
2. Verify `SHOPIFY_CLIENT_SECRET` starts with `shpss_`
3. Check store URL is the `.myshopify.com` domain
4. Ensure app is properly configured in Dev Dashboard

### "HMAC verification failed"

**Symptoms:** Webhooks rejected with 401 error

**Solutions:**
1. Verify `SHOPIFY_CLIENT_SECRET` matches Dev Dashboard
2. Ensure webhook was registered after getting new credentials
3. Re-register webhooks: `node scripts/check-webhooks.js setup`

### "Insufficient scopes"

**Symptoms:** API calls return 403 Forbidden

**Solutions:**
1. Go to Dev Dashboard > Your App > Configuration
2. Enable missing scopes
3. The access token will automatically get new scopes

### Webhooks not received

**Symptoms:** No webhook logs, no invoices created

**Solutions:**
1. Verify webhooks are registered: `node scripts/check-webhooks.js list`
2. Check webhook URL is correct (HTTPS required in production)
3. Test with Shopify's "Send test notification"
4. Check your application is running and accessible

### "Store not found"

**Symptoms:** Can't access store in Dev Dashboard

**Solutions:**
1. Ensure you're logged in with store owner account
2. Check store is on a paid plan (some features require it)
3. Contact Shopify support if store doesn't appear

---

## Security Best Practices

### Protect Credentials

- **Never commit** credentials to version control
- **Use environment variables** for all secrets
- **Rotate credentials** periodically (every 6-12 months)
- **Use secrets manager** in production (Railway Variables, AWS Secrets Manager)

### Secure Webhook Endpoints

- **Always verify HMAC** signatures (handled automatically)
- **Use HTTPS** for all webhook URLs
- **Implement rate limiting** (configured in the integration)
- **Track webhook IDs** to prevent replay attacks (handled automatically)

### Access Control

- **Limit API scopes** to only what's needed
- **Use separate credentials** for development and production
- **Monitor API usage** in Shopify Admin
- **Enable 2FA** on your Shopify account

### Audit Trail

The integration maintains audit logs:
- All webhooks logged to `webhook_log` table
- Invoice creation logged to `order_invoices` table
- Errors logged to application logs

---

## API Limits

### REST Admin API

| Plan | Rate Limit | Burst |
|------|-----------|-------|
| Standard | 2 requests/second | 40 requests |
| Shopify Plus | 4 requests/second | 80 requests |

### Webhooks

| Limit | Value |
|-------|-------|
| Max payload size | 256 KB |
| Delivery timeout | 5 seconds |
| Retry attempts | Up to 19 over 48 hours |

The integration handles rate limits with automatic retry logic.

---

## Next Steps

After completing Shopify setup:

1. **Test the full flow** - Create a test order and verify invoice creation
2. **Configure Acumulus template** - See [acumulus-template-setup.md](acumulus-template-setup.md)
3. **Go live** - Set `ACUMULUS_TEST_MODE=false`
4. **Monitor** - Check logs for the first few real orders

---

## Related Documentation

- [QUICKSTART.md](QUICKSTART.md) - Complete deployment guide
- [deployment.md](deployment.md) - Production deployment options
- [acumulus-template-setup.md](acumulus-template-setup.md) - Invoice customization
- [Shopify API Docs](https://shopify.dev/docs/api/admin-rest) - Official documentation
