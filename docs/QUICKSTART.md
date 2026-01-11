# Complete Deployment Guide: Zero to Production

**Deploy your Shopify-Acumulus integration from scratch, even if you've never done this before.**

This guide walks you through every step, from creating accounts to receiving your first automated invoice.

---

## What This Integration Does

When a customer pays for an order on your Shopify store, this integration automatically:

1. Receives a notification from Shopify (webhook)
2. Calculates the correct VAT based on customer location
3. Creates a professional invoice in Acumulus
4. Sends the invoice to your customer via email (when you ship the order)

It also handles refunds and cancellations by creating credit notes automatically.

---

## Time Required

| Step | Time |
|------|------|
| Account setup | 15-30 minutes |
| Railway deployment | 10-15 minutes |
| Shopify configuration | 10-15 minutes |
| Testing | 10-15 minutes |
| **Total** | **45-75 minutes** |

---

## Prerequisites Checklist

Before starting, make sure you have:

- [ ] A Shopify store (any plan)
- [ ] An Acumulus account ([Register here](https://www.siel.nl/acumulus/) if needed)
- [ ] A GitHub account ([Create one](https://github.com/signup) - it's free)
- [ ] A Railway account ([Create one](https://railway.app/) - has free tier)
- [ ] Your Acumulus API credentials (we'll show you where to find them)
- [ ] About 1 hour of uninterrupted time

---

## Step 1: Get Your Acumulus API Credentials

**Time: 5 minutes**

### 1.1 Log in to Acumulus

1. Go to [Acumulus Login](https://www.sielsystems.nl/acumulus/login.php)
2. Enter your credentials and contract code
3. Click **Inloggen** (Login)

### 1.2 Find Your Contract Code

Your contract code is shown on the login page and in the top-right corner after login.

**Write it down:** `_______________`

### 1.3 Create API Credentials

1. Click **Beheer** (Manage) in the left menu
2. Click **API-instellingen** (API Settings)
3. If you don't have API credentials yet:
   - Click **Nieuwe API-gebruiker** (New API User)
   - Choose a username (e.g., `shopify-integration`)
   - Set a strong password
   - Click **Opslaan** (Save)

**Write down your API credentials:**
- Username: `_______________`
- Password: `_______________`

### 1.4 Verification

You should now have:
- [ ] Contract Code (6-digit number)
- [ ] API Username
- [ ] API Password

---

## Step 2: Get Your Shopify App Credentials

**Time: 10 minutes**

Shopify uses a modern authentication system called "Client Credentials Grant". Here's how to set it up:

### 2.1 Access the Shopify Partners/Dev Dashboard

1. Go to [Shopify Dev Dashboard](https://dev.shopify.com/dashboard)
2. Log in with your Shopify account (same as your store admin)
3. If prompted, authorize access to your store

### 2.2 Create a New App

1. Click **Apps** in the left sidebar
2. Click **Create App** button
3. Fill in:
   - **App name:** `Acumulus Invoice Integration`
   - **App URL:** `https://example.com` (placeholder, we'll update later)
4. Click **Create**

### 2.3 Configure API Scopes

1. In your new app, go to **Configuration** tab
2. Under **Admin API integration**, click **Configure**
3. Find and enable these scopes:
   - `read_orders` - Read order data
   - `write_orders` - Update order metafields
   - `read_customers` - Read customer data for invoices
   - `read_products` - Read product details
4. Click **Save**

### 2.4 Get Your Credentials

1. Go to **API credentials** tab
2. Under **Admin API credentials**, you'll find:
   - **Client ID** - A long alphanumeric string
   - **Client secret** - Starts with `shpss_`

3. Click **Show** next to Client secret to reveal it

**Write down your Shopify credentials:**
- Client ID: `_______________`
- Client Secret: `shpss________________`

### 2.5 Find Your Store URL

Your store URL is your `.myshopify.com` domain (NOT your custom domain).

1. Go to your Shopify Admin
2. Click **Settings** (bottom left)
3. Click **Domains**
4. Find the `.myshopify.com` domain (e.g., `my-store.myshopify.com`)

**Write it down:** `_______________.myshopify.com`

### 2.6 Verification

You should now have:
- [ ] Client ID
- [ ] Client Secret (starts with `shpss_`)
- [ ] Store URL (ends with `.myshopify.com`)

---

## Step 3: Deploy to Railway

**Time: 15 minutes**

Railway is a cloud platform that makes deployment easy. It has a free tier that's perfect for this integration.

### 3.1 Fork the Repository

1. Go to the GitHub repository for this project
2. Click **Fork** (top right)
3. This creates a copy in your GitHub account

### 3.2 Connect Railway to GitHub

1. Go to [Railway](https://railway.app/)
2. Click **Start a New Project**
3. Select **Deploy from GitHub repo**
4. Authorize Railway to access your GitHub (if prompted)
5. Select your forked `shopify-acumulus` repository

### 3.3 Add PostgreSQL Database

Before configuring the app, add a database:

1. In your Railway project, click **+ New**
2. Select **Database**
3. Choose **PostgreSQL**
4. Wait for it to provision (takes about 30 seconds)

### 3.4 Configure Environment Variables

1. Click on your **shopify-acumulus** service (not the database)
2. Go to **Variables** tab
3. Click **Raw Editor** (easier for bulk adding)
4. Paste the following (replace values with your actual credentials):

```env
NODE_ENV=production
PORT=3000

# Shopify (from Step 2)
SHOPIFY_CLIENT_ID=your_client_id_here
SHOPIFY_CLIENT_SECRET=shpss_your_client_secret_here
SHOPIFY_STORE_URL=your-store.myshopify.com
SHOPIFY_API_VERSION=2025-10

# Acumulus (from Step 1)
ACUMULUS_CONTRACT_CODE=123456
ACUMULUS_USERNAME=your_api_username
ACUMULUS_PASSWORD=your_api_password
ACUMULUS_COST_CENTER=0
ACUMULUS_TEMPLATE_ID=0
ACUMULUS_TEST_MODE=true

# Email (optional - receive copy of all invoices)
BCC_EMAIL=your-email@example.com

# Retry settings
RETRY_MAX_ATTEMPTS=3
```

5. Click **Update Variables**

### 3.5 Link Database Variables

Railway can automatically link database credentials:

1. Click on your **PostgreSQL** service
2. Go to **Connect** tab
3. Copy the connection values, or use Railway's variable references

Add these database variables to your app service:

```env
DB_HOST=${{Postgres.PGHOST}}
DB_PORT=${{Postgres.PGPORT}}
DB_NAME=${{Postgres.PGDATABASE}}
DB_USER=${{Postgres.PGUSER}}
DB_PASSWORD=${{Postgres.PGPASSWORD}}
DB_SSL=true
DB_POOL_SIZE=10
```

**Or manually copy** from the PostgreSQL service's **Connect** tab.

### 3.6 Deploy

1. Railway should automatically deploy when you add variables
2. Watch the **Deployments** tab for progress
3. Wait for status to show **Success** (green checkmark)

### 3.7 Get Your Public URL

1. Click on your **shopify-acumulus** service
2. Go to **Settings** tab
3. Under **Networking**, click **Generate Domain**
4. Railway creates a URL like: `shopify-acumulus-production.up.railway.app`

**Write down your Railway URL:** `https://_______________`

### 3.8 Verify Deployment

Open your browser and go to:
```
https://your-railway-url.up.railway.app/health
```

You should see:
```json
{
  "status": "healthy",
  "environment": "production",
  "testMode": true
}
```

If you see this, your deployment is working.

### 3.9 Troubleshooting Deployment

**If deployment fails:**
1. Check **Deployments** tab for error messages
2. Common issues:
   - Missing environment variables
   - Typos in variable names
   - Database not linked correctly

**If health check fails:**
1. Check **Logs** tab in Railway
2. Look for error messages
3. Verify all environment variables are set

---

## Step 4: Set Up Database

**Time: 5 minutes**

The database tables are created automatically on first start, but let's verify:

### 4.1 Check Logs

1. In Railway, go to your app service
2. Click **Logs** tab
3. Look for these messages:
   ```
   Database connection successful
   Tables exist: order_invoices, webhook_log
   ```

### 4.2 If Tables Don't Exist

Railway can run commands via the CLI, or you can trigger a redeploy:

1. Go to **Deployments** tab
2. Click **Redeploy** on the latest deployment

The app automatically runs migrations on startup.

---

## Step 5: Register Webhooks in Shopify

**Time: 10 minutes**

Now we need to tell Shopify to send notifications to your Railway app.

### 5.1 Option A: Use the Setup Script (Recommended)

On your local machine (with Node.js installed):

1. Clone your forked repository:
   ```bash
   git clone https://github.com/YOUR_USERNAME/shopify-acumulus.git
   cd shopify-acumulus
   npm install
   ```

2. Create a `.env` file with your credentials:
   ```bash
   cp .env.example .env
   ```

3. Edit `.env` and add:
   ```env
   SHOPIFY_CLIENT_ID=your_client_id
   SHOPIFY_CLIENT_SECRET=shpss_your_client_secret
   SHOPIFY_STORE_URL=your-store.myshopify.com
   WEBHOOK_BASE_URL=https://your-railway-url.up.railway.app
   ```

4. Run the webhook setup script:
   ```bash
   node scripts/check-webhooks.js setup
   ```

5. You should see:
   ```
   Setting up webhooks with base URL: https://your-railway-url.up.railway.app

   orders/paid -> https://your-railway-url.up.railway.app/webhooks/orders/paid
   orders/fulfilled -> https://your-railway-url.up.railway.app/webhooks/orders/fulfilled
   orders/cancelled -> https://your-railway-url.up.railway.app/webhooks/orders/cancelled
   refunds/create -> https://your-railway-url.up.railway.app/webhooks/refunds/create

   Webhook setup complete!
   ```

### 5.2 Option B: Manual Setup (Shopify Admin)

If you can't run the script, set up webhooks manually:

1. Go to **Shopify Admin** > **Settings** > **Notifications**
2. Scroll down to **Webhooks**
3. Click **Create webhook** for each:

| Event | URL |
|-------|-----|
| Order payment | `https://your-railway-url/webhooks/orders/paid` |
| Order fulfilled | `https://your-railway-url/webhooks/orders/fulfilled` |
| Order cancelled | `https://your-railway-url/webhooks/orders/cancelled` |
| Refund created | `https://your-railway-url/webhooks/refunds/create` |

For each webhook:
- **Format:** JSON
- **API version:** 2025-10

### 5.3 Verify Webhooks

List your registered webhooks:
```bash
node scripts/check-webhooks.js list
```

You should see 4 webhooks listed.

---

## Step 6: Test the Integration

**Time: 10 minutes**

Let's create a test order to verify everything works.

### 6.1 Create a Test Order

1. Go to **Shopify Admin** > **Orders**
2. Click **Create order**
3. Add:
   - A customer (or create a test customer)
   - A product (use a cheap product or set custom price to €1.00)
4. Click **Mark as paid**

### 6.2 Check Railway Logs

1. Go to Railway > Your app service > **Logs**
2. You should see:
   ```
   Processing orders/paid webhook
   VAT type determined: NL (21%)
   Invoice created in Acumulus
   Invoice metafields stored in Shopify
   ```

### 6.3 Check Acumulus

1. Log in to Acumulus
2. Go to **Verkoop** > **Conceptfacturen** (Concept Invoices)
3. You should see a new invoice with:
   - Invoice number starting with `SHOPIFY-`
   - Your test order details
   - Correct VAT calculation

### 6.4 Test Invoice Email (Optional)

To test the email feature:

1. In Shopify, go to your test order
2. Click **Mark as fulfilled**
3. Check your customer's email (or BCC email) for the invoice

### 6.5 Troubleshooting Test

**If no invoice appears:**
1. Check Railway logs for errors
2. Verify webhook URL is correct
3. Make sure `ACUMULUS_TEST_MODE=true` (creates concept invoices)

**If logs show "401 Unauthorized":**
1. Verify `SHOPIFY_CLIENT_SECRET` is correct
2. Make sure it starts with `shpss_`

**If Acumulus returns errors:**
1. Verify Acumulus credentials
2. Check contract code is correct
3. Try logging into Acumulus manually to verify access

---

## Step 7: Go Live

**Time: 5 minutes**

Once testing is successful, switch to production mode.

### 7.1 Update Environment Variables

In Railway, update these variables:

```env
ACUMULUS_TEST_MODE=false
```

This changes invoices from "Concept" to "Final" invoices.

### 7.2 Clean Up Test Data

1. In Acumulus, delete any test invoices:
   - Go to **Verkoop** > **Conceptfacturen**
   - Delete test invoices

2. In Shopify, cancel/archive test orders

### 7.3 Monitor First Real Orders

Watch your Railway logs for the first few real orders to ensure everything works correctly.

---

## Webhook Reference

| Webhook | Trigger | Action |
|---------|---------|--------|
| `orders/paid` | Customer completes payment | Creates invoice in Acumulus |
| `orders/fulfilled` | You ship the order | Sends invoice email to customer |
| `orders/cancelled` | Order is cancelled | Creates credit note (if invoice exists) |
| `refunds/create` | You issue a refund | Creates credit note |

---

## Environment Variables Reference

### Required Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `SHOPIFY_CLIENT_ID` | From Shopify Dev Dashboard | `abc123def456...` |
| `SHOPIFY_CLIENT_SECRET` | From Shopify Dev Dashboard | `shpss_abc123...` |
| `SHOPIFY_STORE_URL` | Your .myshopify.com domain | `my-store.myshopify.com` |
| `ACUMULUS_CONTRACT_CODE` | Your Acumulus contract | `123456` |
| `ACUMULUS_USERNAME` | Acumulus API username | `api-user` |
| `ACUMULUS_PASSWORD` | Acumulus API password | `secretpass` |
| `DB_HOST` | PostgreSQL host | From Railway |
| `DB_PORT` | PostgreSQL port | `5432` |
| `DB_NAME` | Database name | From Railway |
| `DB_USER` | Database user | From Railway |
| `DB_PASSWORD` | Database password | From Railway |

### Optional Variables

| Variable | Description | Default |
|----------|-------------|---------|
| `PORT` | Server port | `3000` |
| `NODE_ENV` | Environment | `production` |
| `SHOPIFY_API_VERSION` | Shopify API version | `2025-10` |
| `ACUMULUS_COST_CENTER` | Cost center ID | `0` |
| `ACUMULUS_TEMPLATE_ID` | Invoice template ID | `0` |
| `ACUMULUS_TEST_MODE` | Create concept invoices | `false` |
| `DB_SSL` | Use SSL for database | `true` |
| `DB_POOL_SIZE` | Connection pool size | `10` |
| `BCC_EMAIL` | Receive invoice copies | (none) |
| `RETRY_MAX_ATTEMPTS` | Retry failed invoices | `3` |

---

## Common Issues & Solutions

### "Invalid HMAC signature" or "401 Unauthorized"

**Cause:** Webhook signature verification failed

**Solutions:**
1. Verify `SHOPIFY_CLIENT_SECRET` is correct (starts with `shpss_`)
2. Re-register webhooks after changing the secret
3. Wait 5 minutes for changes to propagate

### "Database connection failed"

**Cause:** PostgreSQL connection issue

**Solutions:**
1. Verify database variables are set correctly
2. Check if PostgreSQL service is running in Railway
3. Ensure `DB_SSL=true` for Railway

### "Acumulus API error"

**Cause:** Authentication or data issue

**Solutions:**
1. Verify Acumulus credentials
2. Log in to Acumulus manually to check account status
3. Check contract code is correct

### Webhooks not received

**Cause:** Webhooks not registered or URL incorrect

**Solutions:**
1. Run `node scripts/check-webhooks.js list` to verify
2. Check Railway URL is correct
3. Ensure Railway service is deployed and running

### Invoice not created

**Cause:** Various possible issues

**Debug steps:**
1. Check Railway logs for error messages
2. Verify order was actually paid (not just created)
3. Check database for failed invoice records

---

## Maintenance

### Daily
- No action needed (runs automatically)

### Weekly
- Check Railway logs for errors
- Review failed invoices in Acumulus

### Monthly
- Review Railway usage (stay within free tier)
- Update dependencies if security patches released

### When Shopify releases new API version
- Update `SHOPIFY_API_VERSION` in environment variables
- Re-register webhooks with new version

---

## Getting Help

### Logs
- **Railway logs:** Your app service > Logs tab
- **Application logs:** Also visible in Railway

### Support Resources
- **Acumulus Support:** klantenservice@acumulus.nl / 071-5601675
- **Shopify Support:** help.shopify.com
- **Railway Support:** railway.app/help

### Useful Commands

```bash
# Check webhook status
node scripts/check-webhooks.js list

# Register webhooks
node scripts/check-webhooks.js setup

# Test database connection (local)
node scripts/test-connection.js

# Validate configuration (local)
node scripts/test-setup.js
```

---

## Next Steps

Once everything is working:

1. **Customize invoice template** - See [Acumulus Template Setup](acumulus-template-setup.md)
2. **Set up monitoring** - Consider UptimeRobot for health check alerts
3. **Review VAT settings** - Ensure correct VAT rates for your business

---

**Congratulations! Your Shopify-Acumulus integration is now live.**

Every paid order will automatically create an invoice in Acumulus, and invoice emails will be sent when you fulfill orders.
