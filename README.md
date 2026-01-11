# Shopify-Acumulus Integration

[![Node.js](https://img.shields.io/badge/Node.js-18%2B-green.svg)](https://nodejs.org/)
[![PostgreSQL](https://img.shields.io/badge/PostgreSQL-14%2B-blue.svg)](https://www.postgresql.org/)
[![License](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

**Production-ready webhook integration that automatically creates invoices in Acumulus for Dutch e-commerce Shopify stores with full EU VAT compliance.**

---

## 📋 Table of Contents

- [Features](#-features)
- [Architecture](#-architecture)
- [Prerequisites](#-prerequisites)
- [Installation](#-installation)
- [Configuration](#-configuration)
- [Database Setup](#-database-setup)
- [Running the Application](#-running-the-application)
- [Webhook Registration](#-webhook-registration)
- [EU VAT Compliance](#-eu-vat-compliance)
- [API Endpoints](#-api-endpoints)
- [Monitoring](#-monitoring)
- [Troubleshooting](#-troubleshooting)
- [Development](#-development)
- [Deployment](#-deployment)
- [Contributing](#-contributing)
- [License](#-license)

---

## ✨ Features

### Core Functionality
- **Automatic Invoice Creation**: Webhooks trigger invoice creation in Acumulus when orders are paid
- **Credit Notes**: Automatic credit note generation for refunds and cancellations
- **EU VAT Compliance**: Handles 4 VAT scenarios (NL, EU B2C OSS, EU B2B Reverse Charge, Non-EU Export)
- **VIES Integration**: Validates EU VAT numbers via official VIES API
- **Idempotency**: Prevents duplicate invoice creation via webhook ID tracking
- **Retry Logic**: Automatic retry with exponential backoff for failed invoices

### Security
- **HMAC-SHA256 Verification**: Validates webhook authenticity using Shopify signatures
- **Rate Limiting**: Protects against abuse (1000 req/15min global, 100 req/min webhooks)
- **Security Headers**: Helmet.js for XSS, clickjacking, and other attack prevention
- **Replay Attack Prevention**: Tracks processed webhook IDs in database

### Performance & Reliability
- **Connection Pooling**: PostgreSQL connection pool (max 10 connections)
- **Structured Logging**: Winston with JSON logs for production, console for development
- **Database Indexes**: 13 performance indexes for fast queries
- **Health Checks**: Endpoints for application and database health monitoring
- **Graceful Shutdown**: Proper cleanup on SIGTERM/SIGINT signals

### Developer Experience
- **Comprehensive Documentation**: Inline JSDoc comments throughout codebase
- **Test Scripts**: Setup validation, connection testing, database migrations
- **Environment Validation**: Fail-fast on missing configuration
- **Error Handling**: Detailed error messages with context
- **Development Mode**: Auto-reload with nodemon

---

## 🏗️ Architecture

```
┌─────────────┐
│   Shopify   │
│   Orders    │
└──────┬──────┘
       │ Webhooks (HMAC-SHA256)
       │
       ▼
┌──────────────────────────────────────┐
│    Express.js Application            │
│  ┌────────────────────────────────┐  │
│  │  HMAC Verification Middleware  │  │
│  └────────────┬───────────────────┘  │
│               │                      │
│  ┌────────────▼───────────────────┐  │
│  │   Webhook Controllers          │  │
│  │  - orders/paid                 │  │
│  │  - orders/fulfilled            │  │
│  │  - orders/cancelled            │  │
│  │  - refunds/create              │  │
│  └────────────┬───────────────────┘  │
│               │                      │
│  ┌────────────▼───────────────────┐  │
│  │   Core Services                │  │
│  │  - VAT Service (4 scenarios)   │  │
│  │  - Transform Service           │  │
│  │  - Acumulus API Client         │  │
│  └────────────┬───────────────────┘  │
│               │                      │
│  ┌────────────▼───────────────────┐  │
│  │   Database Service             │  │
│  │  - Idempotency checks          │  │
│  │  - Invoice storage             │  │
│  │  - Retry management            │  │
│  └────────────┬───────────────────┘  │
└───────────────┼───────────────────────┘
                │
                ▼
        ┌───────────────┐
        │  PostgreSQL   │
        │   Database    │
        └───────────────┘
                │
                ▼
        ┌───────────────┐
        │   Acumulus    │
        │     API       │
        └───────────────┘
```

### Data Flow

1. **Shopify** sends webhook (orders/paid, orders/fulfilled, orders/cancelled, refunds/create)
2. **HMAC Middleware** verifies webhook signature using `SHOPIFY_CLIENT_SECRET`
3. **Webhook Controller** receives verified webhook
4. **Database Service** checks idempotency (webhook already processed?)
5. **VAT Service** determines VAT type (NL/EU B2C/EU B2B/Non-EU)
6. **Transform Service** converts Shopify order to Acumulus invoice format
7. **Acumulus Service** creates invoice via API (or sends email on fulfillment)
8. **Database Service** saves invoice record with status
9. **Response** always 200 OK (prevents Shopify retries)

---

## 📦 Prerequisites

- **Node.js** 18+ ([Download](https://nodejs.org/))
- **PostgreSQL** 14+ ([Download](https://www.postgresql.org/download/))
- **Shopify Store** with Admin API access
- **Acumulus Account** ([Register](https://www.siel.nl/acumulus/))
- **npm** or **yarn** package manager

---

## 🚀 Installation

### 1. Clone Repository

```bash
git clone https://github.com/yourusername/shopify-acumulus.git
cd shopify-acumulus
```

### 2. Install Dependencies

```bash
npm install
```

**Result:** 481 packages installed with 0 vulnerabilities ✅

### 3. Verify Installation

```bash
node scripts/test-setup.js
```

This validates your configuration and environment.

---

## ⚙️ Configuration

### Quick Start

**New to this project?** See [docs/QUICKSTART.md](docs/QUICKSTART.md) for a complete step-by-step guide from zero to production.

### 1. Create `.env` File

Copy the example configuration:

```bash
cp .env.example .env
```

### 2. Configure Environment Variables

Edit `.env` and fill in your credentials:

```env
# Server Configuration
PORT=3000
NODE_ENV=production

# Shopify Configuration (Client Credentials Grant - 2025/2026 model)
# Get these from Dev Dashboard: https://dev.shopify.com/dashboard
SHOPIFY_CLIENT_ID=your_client_id_here
SHOPIFY_CLIENT_SECRET=shpss_your_client_secret_here
SHOPIFY_STORE_URL=your-store.myshopify.com
SHOPIFY_API_VERSION=2025-10

# Acumulus Configuration
ACUMULUS_CONTRACT_CODE=123456
ACUMULUS_USERNAME=your-username
ACUMULUS_PASSWORD=your-password
ACUMULUS_COST_CENTER=0
ACUMULUS_TEMPLATE_ID=0
ACUMULUS_TEST_MODE=true  # Set to false for production!

# Database Configuration
DB_HOST=localhost
DB_PORT=5432
DB_NAME=shopify_acumulus
DB_USER=postgres
DB_PASSWORD=your-secure-password
DB_SSL=false  # Set to true for production
DB_POOL_SIZE=10

# Email (optional)
BCC_EMAIL=invoices@yourdomain.com
```

### Getting Your Credentials

#### Shopify Credentials (2025/2026 Model)

This integration uses **Client Credentials Grant** - the modern Shopify authentication model:

1. **Go to Dev Dashboard**: [dev.shopify.com/dashboard](https://dev.shopify.com/dashboard)
2. **Create App**: Apps → Create App → Name it "Acumulus Invoice Integration"
3. **Configure Scopes**: Configuration → Admin API → Enable:
   - `read_orders`, `write_orders`, `read_customers`, `read_products`
4. **Get Credentials**: API credentials tab → Copy Client ID and Client Secret

> **Note**: The `SHOPIFY_CLIENT_SECRET` (starts with `shpss_`) is used for both token exchange AND webhook verification.

See [docs/shopify-setup.md](docs/shopify-setup.md) for detailed instructions.

#### Acumulus Credentials

1. Log in to [Acumulus](https://www.sielsystems.nl/acumulus/)
2. Go to **Beheer** → **API-instellingen**
3. Create API user or note existing credentials
4. Note your Contract Code (shown on login page)

---

## 🗄️ Database Setup

### 1. Create Database

```bash
# Using psql
createdb -U postgres shopify_acumulus

# Or with Docker
docker run --name shopify-acumulus-db \
  -e POSTGRES_PASSWORD=yourpassword \
  -e POSTGRES_DB=shopify_acumulus \
  -p 5432:5432 \
  -d postgres:14-alpine
```

### 2. Run Migrations

```bash
node scripts/setup-db.js
```

This creates:
- `order_invoices` table (tracks order → invoice mapping)
- `webhook_log` table (idempotency and replay prevention)
- 13 performance indexes

### 3. Verify Database Connection

```bash
node scripts/test-connection.js
```

Expected output:
```
✅ Database connection successful
✅ Tables exist: order_invoices, webhook_log
✅ Indexes created: 13 indexes
✅ Acumulus API connection successful
✅ Shopify API connection successful
```

---

## 🏃 Running the Application

### Development Mode

```bash
npm run dev
```

Features:
- Auto-reload on file changes (nodemon)
- Colorized console logging
- Debug mode enabled

### Production Mode

```bash
npm start
```

Features:
- JSON file logging (`logs/combined.log`, `logs/error.log`)
- Performance optimizations
- No auto-reload

### Expected Output

```
🔧 Configuration loaded:
   Environment: production
   Port: 3000
   Shopify Store: your-store.myshopify.com
   Acumulus: PRODUCTION
   Database: postgres@localhost:5432/shopify_acumulus

✅ Configuration validated successfully
✅ Database connection successful

🚀 Shopify-Acumulus Integration Server started
   Port: 3000
   Environment: production
   Test Mode: false

Webhook endpoints ready:
   POST /webhooks/orders/paid
   POST /webhooks/orders/fulfilled
   POST /webhooks/orders/cancelled
   POST /webhooks/refunds/create

Server ready to receive webhooks!
```

---

## 🔗 Webhook Registration

### Automated Registration (Recommended)

Use the included webhook management script:

```bash
# Set your deployment URL
export WEBHOOK_BASE_URL=https://your-domain.com

# Register all webhooks
node scripts/check-webhooks.js setup

# List registered webhooks
node scripts/check-webhooks.js list
```

### Manual Registration (Shopify Admin)

1. Go to **Settings → Notifications → Webhooks**
2. Click **Create webhook** for each:

| Event | URL | Purpose |
|-------|-----|---------|
| Order payment | `/webhooks/orders/paid` | Create invoice |
| Order fulfilled | `/webhooks/orders/fulfilled` | Send invoice email |
| Order cancelled | `/webhooks/orders/cancelled` | Create credit note |
| Refund created | `/webhooks/refunds/create` | Create credit note |

Use **JSON** format and **API version 2025-10** for all webhooks.

---

## 🇪🇺 EU VAT Compliance

This integration implements **4 VAT scenarios** based on customer location and business status:

### Scenario 1: Netherlands Domestic (NL)
- **Customer:** Located in Netherlands
- **VAT Rate:** 21% (Dutch BTW)
- **Acumulus VAT Type:** 1 (Dutch VAT)
- **Example:** Dutch consumer buying from Dutch store

### Scenario 2: EU B2C - One Stop Shop (OSS)
- **Customer:** EU consumer without VAT number
- **VAT Rate:** Destination country rate (e.g., Germany 19%, France 20%)
- **Acumulus VAT Type:** 1 (OSS)
- **Example:** German consumer buying from Dutch store → 19% German VAT

**EU VAT Rates (2024):**
- Austria: 20% | Belgium: 21% | Bulgaria: 20% | Croatia: 25%
- Cyprus: 19% | Czech Republic: 21% | Denmark: 25% | Estonia: 22%
- Finland: 25.5% | France: 20% | Germany: 19% | Greece: 24%
- Hungary: 27% | Ireland: 23% | Italy: 22% | Latvia: 21%
- Lithuania: 21% | Luxembourg: 17% | Malta: 18% | Netherlands: 21%
- Poland: 23% | Portugal: 23% | Romania: 19% | Slovakia: 20%
- Slovenia: 22% | Spain: 21% | Sweden: 25%

### Scenario 3: EU B2B - Reverse Charge
- **Customer:** EU business with valid VAT number
- **VAT Rate:** 0% (Reverse charge / Verlegd BTW)
- **Acumulus VAT Type:** 6 (Reverse charge)
- **Validation:** VAT number validated via [VIES API](https://ec.europa.eu/taxation_customs/vies/)
- **Example:** German business (DE123456789) buying from Dutch store → 0% VAT

**VIES Validation:**
- Real-time validation via EU VIES REST API
- Fallback to B2C if VAT number is invalid
- Cached results for performance

### Scenario 4: Non-EU Export
- **Customer:** Located outside EU (e.g., UK, USA, Switzerland)
- **VAT Rate:** 0% (Export)
- **Acumulus VAT Type:** 7 (Export)
- **Example:** UK customer buying from Dutch store → 0% VAT

---

## 🔌 API Endpoints

### Health Checks

#### `GET /health`
Basic health check

**Response:**
```json
{
  "status": "healthy",
  "timestamp": "2024-01-09T12:00:00.000Z",
  "environment": "production",
  "testMode": false
}
```

#### `GET /health/db`
Database health check

**Response:**
```json
{
  "status": "healthy",
  "database": "connected"
}
```

### Webhooks

#### `POST /webhooks/orders/paid`
Creates invoice in Acumulus when order is paid

**Headers Required:**
- `X-Shopify-Hmac-SHA256`: HMAC signature
- `X-Shopify-Webhook-Id`: Unique webhook ID
- `X-Shopify-Topic`: `orders/paid`
- `X-Shopify-Shop-Domain`: Your shop domain

**Response:**
```json
{
  "success": true,
  "invoiceId": 123456,
  "invoiceNumber": "SHOPIFY-1001"
}
```

#### `POST /webhooks/orders/fulfilled`
Sends invoice email to customer when order is shipped

**Note:** Invoice must already exist (created by orders/paid). This triggers the email, not invoice creation.

#### `POST /webhooks/orders/cancelled`
Creates credit note in Acumulus for cancelled orders

#### `POST /webhooks/refunds/create`
Creates credit note in Acumulus for refunds

---

## 📊 Monitoring

### Logs

**Development:**
- Console output with colors
- Debug level enabled

**Production:**
- `logs/combined.log` - All logs (info, warn, error, debug)
- `logs/error.log` - Error logs only
- JSON format for log aggregation tools

### Log Levels

```javascript
logger.debug('Debug information');
logger.info('Informational message');
logger.warn('Warning message');
logger.error('Error message', { error: error.message });
```

### Database Queries

**Get daily statistics:**
```sql
SELECT
  COUNT(*) as total_orders,
  SUM(CASE WHEN status = 'invoiced' THEN 1 ELSE 0 END) as invoiced,
  SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed
FROM order_invoices
WHERE created_at >= CURRENT_DATE;
```

**Get failed invoices:**
```sql
SELECT * FROM order_invoices
WHERE status = 'failed' AND retry_count < 3
ORDER BY created_at DESC;
```

---

## 🔧 Troubleshooting

### Issue: "Missing required environment variables"

**Solution:** Ensure all required variables are set in `.env`:
```bash
node scripts/test-setup.js
```

### Issue: "Database connection failed"

**Checks:**
1. PostgreSQL is running: `pg_isready`
2. Database exists: `psql -U postgres -l | grep shopify_acumulus`
3. Credentials correct in `.env`
4. Port 5432 not blocked by firewall

**Solution:**
```bash
# Restart PostgreSQL
sudo systemctl restart postgresql

# Test connection
node scripts/test-connection.js
```

### Issue: "Invalid HMAC signature" or "401 Unauthorized"

**Causes:**
- Incorrect `SHOPIFY_CLIENT_SECRET` in `.env`
- Webhook not from Shopify (manual testing)
- Raw body not captured properly
- Docker container running old code (needs rebuild)

**Solution:**
1. Verify `SHOPIFY_CLIENT_SECRET` matches Dev Dashboard (starts with `shpss_`)
2. Re-register webhooks: `node scripts/check-webhooks.js setup`
3. For Docker: `docker-compose down && docker-compose build --no-cache && docker-compose up -d`
4. Use tools like [ngrok](https://ngrok.com/) for local testing

### Issue: "VIES validation timeout"

**Causes:**
- VIES API temporarily unavailable
- Network connectivity issues
- VAT number format invalid

**Solution:**
- System falls back to B2C (charges VAT) on VIES error
- Check logs for error details
- Manually verify VAT number at https://ec.europa.eu/taxation_customs/vies/

### Issue: "Acumulus API error: 403"

**Causes:**
- Incorrect contract code, username, or password
- Acumulus account suspended

**Solution:**
```bash
node scripts/test-connection.js
```
Verify credentials at https://www.siel.nl/acumulus/

---

## 👨‍💻 Development

### Project Structure

```
shopify-acumulus/
├── src/
│   ├── config/          # Configuration loading and validation
│   ├── controllers/     # Webhook request handlers
│   ├── middleware/      # Express middleware (HMAC, errors)
│   ├── services/        # Business logic (VAT, transform, Acumulus)
│   ├── utils/           # Utilities (logger)
│   ├── db/migrations/   # Database schema
│   └── index.js         # Express application entry point
├── scripts/             # Utility scripts (setup, testing)
├── logs/                # Log files (gitignored)
├── tests/               # Unit and integration tests (TODO)
├── .env                 # Environment variables (gitignored)
├── .env.example         # Environment template
└── package.json         # Dependencies and scripts
```

### Code Style

- **ES6+** syntax with async/await
- **JSDoc** comments for all functions
- **Camel case** for JavaScript variables
- **Snake case** for database columns
- **Error handling:** Always try-catch async operations
- **Logging:** Use logger instead of console.log

### Adding New Features

1. Create feature branch: `git checkout -b feature/my-feature`
2. Write tests first (TDD)
3. Implement feature with proper error handling
4. Add JSDoc documentation
5. Update README if needed
6. Submit pull request

---

## 🚀 Deployment

### Quick Deploy: Railway (Recommended)

1. **Fork this repository** to your GitHub account
2. **Create Railway account** at [railway.app](https://railway.app)
3. **Deploy from GitHub**: New Project → Deploy from GitHub Repo
4. **Add PostgreSQL**: Right-click canvas → Add Database → PostgreSQL
5. **Configure environment variables** in Railway dashboard

See [docs/QUICKSTART.md](docs/QUICKSTART.md) for complete step-by-step instructions.

### Docker Deployment (Local/Self-hosted)

```bash
# Start application with PostgreSQL
docker-compose up -d

# View logs
docker-compose logs -f app

# Stop
docker-compose down
```

See [docs/docker-quickstart.md](docs/docker-quickstart.md) for detailed Docker instructions.

### PM2 Deployment

```bash
# Install PM2
npm install -g pm2

# Start application
pm2 start src/index.js --name shopify-acumulus

# Auto-restart on crash
pm2 startup
pm2 save

# View logs
pm2 logs shopify-acumulus

# Monitoring
pm2 monit
```

### Environment Checklist

- [ ] PostgreSQL 14+ installed and running
- [ ] Database created and migrations run
- [ ] `.env` configured with production credentials
- [ ] `ACUMULUS_TEST_MODE=false` in production
- [ ] `DB_SSL=true` for remote database
- [ ] `NODE_ENV=production`
- [ ] HTTPS/SSL certificate for webhook endpoint
- [ ] Firewall allows PostgreSQL port (5432)
- [ ] Firewall allows application port (3000 or custom)
- [ ] Webhooks registered in Shopify
- [ ] Monitoring/alerting configured

---

## 🤝 Contributing

Contributions are welcome! Please:

1. Fork the repository
2. Create feature branch (`git checkout -b feature/amazing-feature`)
3. Commit changes (`git commit -m 'Add amazing feature'`)
4. Push to branch (`git push origin feature/amazing-feature`)
5. Open Pull Request

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## 🙏 Acknowledgments

- [Shopify](https://shopify.dev/) for comprehensive webhook documentation
- [Acumulus](https://apidoc.sielsystems.nl/acumulus/stable/) for API documentation
- [European Commission VIES](https://ec.europa.eu/taxation_customs/vies/) for VAT validation

---

## 📞 Support

- **Issues:** [GitHub Issues](https://github.com/yourusername/shopify-acumulus/issues)
- **Documentation:**
  - [QUICKSTART.md](docs/QUICKSTART.md) - Zero to production deployment guide
  - [shopify-setup.md](docs/shopify-setup.md) - Shopify configuration
  - [acumulus-template-setup.md](docs/acumulus-template-setup.md) - Invoice customization
  - [deployment.md](docs/deployment.md) - Advanced deployment options

---

**Made with ❤️ for Dutch e-commerce**
