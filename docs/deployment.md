# Deployment Guide

**Complete guide to deploying the Shopify-Acumulus integration to production.**

This guide covers Railway (recommended), Docker, VPS, and other deployment options with SSL setup, monitoring, and security best practices.

---

## Quick Links

- **New to deployment?** Start with [QUICKSTART.md](QUICKSTART.md) for a beginner-friendly guide
- **Just need Railway?** Jump to [Option A: Railway](#option-a-railway-recommended)
- **Self-hosting?** See [Option B: Docker Compose](#option-b-docker-compose) or [Option C: PM2 on VPS](#option-c-pm2-on-vps)

---

## Table of Contents

- [Prerequisites](#prerequisites)
- [Deployment Options](#deployment-options)
  - [Option A: Railway (Recommended)](#option-a-railway-recommended)
  - [Option B: Docker Compose](#option-b-docker-compose)
  - [Option C: PM2 on VPS](#option-c-pm2-on-vps)
  - [Option D: Heroku](#option-d-heroku)
- [SSL Certificate Setup](#ssl-certificate-setup)
- [Environment Configuration](#environment-configuration)
- [Database Setup](#database-setup)
- [Webhook Registration](#webhook-registration)
- [Security Hardening](#security-hardening)
- [Monitoring & Logging](#monitoring--logging)
- [Backup Strategy](#backup-strategy)
- [Post-Deployment Testing](#post-deployment-testing)
- [Troubleshooting](#troubleshooting)

---

## Prerequisites

### Server Requirements
- **CPU**: 1 core minimum, 2+ cores recommended
- **RAM**: 1GB minimum, 2GB+ recommended
- **Storage**: 20GB minimum, 50GB+ recommended
- **OS**: Ubuntu 22.04 LTS (recommended) or similar Linux distribution
- **Network**: Static IP address or domain name with SSL

### Software Requirements
- **Node.js**: 18+ LTS
- **PostgreSQL**: 14+
- **Git**: 2.x
- **Docker**: 20.10+ (for Docker deployment)
- **Nginx**: 1.18+ (for reverse proxy)

### Accounts Required
- Domain name (for SSL certificate)
- Shopify Admin API access
- Acumulus API credentials

---

## Deployment Options

### Option A: Railway (Recommended)

**Best for**: Beginners, quick deployment, automatic SSL, managed PostgreSQL, zero DevOps

Railway is a modern cloud platform that makes deployment simple. It has a generous free tier and automatic scaling.

#### Why Railway?

- **Zero configuration**: Auto-detects Node.js projects
- **Free PostgreSQL**: Managed database included
- **Automatic SSL**: HTTPS enabled by default
- **GitHub integration**: Auto-deploy on push
- **Environment variables**: Secure secrets management
- **Logs and monitoring**: Built-in observability

#### 1. Prerequisites

- GitHub account with your forked repository
- Railway account ([railway.app](https://railway.app/))

#### 2. Create Project

1. Go to [Railway Dashboard](https://railway.app/dashboard)
2. Click **New Project**
3. Select **Deploy from GitHub repo**
4. Choose your `shopify-acumulus` repository
5. Railway auto-detects Node.js and deploys

#### 3. Add PostgreSQL Database

1. In your project, click **+ New**
2. Select **Database** → **PostgreSQL**
3. Wait for provisioning (about 30 seconds)

#### 4. Configure Environment Variables

1. Click on your app service
2. Go to **Variables** tab
3. Add these variables:

```env
# Server
NODE_ENV=production
PORT=3000

# Shopify (Client Credentials Grant - 2025/2026)
SHOPIFY_CLIENT_ID=your_client_id
SHOPIFY_CLIENT_SECRET=shpss_your_client_secret
SHOPIFY_STORE_URL=your-store.myshopify.com
SHOPIFY_API_VERSION=2025-10

# Acumulus
ACUMULUS_CONTRACT_CODE=123456
ACUMULUS_USERNAME=your_username
ACUMULUS_PASSWORD=your_password
ACUMULUS_COST_CENTER=0
ACUMULUS_TEMPLATE_ID=0
ACUMULUS_TEST_MODE=false

# Database (use Railway's variable references)
DB_HOST=${{Postgres.PGHOST}}
DB_PORT=${{Postgres.PGPORT}}
DB_NAME=${{Postgres.PGDATABASE}}
DB_USER=${{Postgres.PGUSER}}
DB_PASSWORD=${{Postgres.PGPASSWORD}}
DB_SSL=true
DB_POOL_SIZE=10

# Optional
BCC_EMAIL=invoices@yourdomain.com
RETRY_MAX_ATTEMPTS=3
```

#### 5. Generate Public URL

1. Click on your app service
2. Go to **Settings** → **Networking**
3. Click **Generate Domain**
4. Copy the URL (e.g., `shopify-acumulus-production.up.railway.app`)

#### 6. Register Webhooks

After deployment, register webhooks with your Railway URL:

```bash
# Local machine with credentials configured
WEBHOOK_BASE_URL=https://your-app.up.railway.app node scripts/check-webhooks.js setup
```

#### 7. Verify Deployment

```bash
curl https://your-app.up.railway.app/health
```

Expected response:
```json
{"status":"healthy","environment":"production","testMode":false}
```

#### Railway Pricing

| Tier | Cost | Resources |
|------|------|-----------|
| Hobby | $5/month | 8GB RAM, 8 vCPU |
| Pro | $20/month | Team features |

The Hobby tier is sufficient for most Shopify stores.

---

### Option B: Docker Compose

**Best for**: Self-hosting, full control, isolated environment

#### 1. Create Dockerfile

Create `Dockerfile` in project root:

```dockerfile
FROM node:18-alpine

# Install dependencies for node-postgres
RUN apk add --no-cache postgresql-client

# Create app directory
WORKDIR /usr/src/app

# Copy package files
COPY package*.json ./

# Install production dependencies
RUN npm ci --only=production

# Copy application code
COPY src ./src
COPY scripts ./scripts

# Create logs directory
RUN mkdir -p logs

# Expose port
EXPOSE 3000

# Health check
HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/health', (r) => {process.exit(r.statusCode === 200 ? 0 : 1)})"

# Start application
CMD ["node", "src/index.js"]
```

#### 2. Create docker-compose.yml

```yaml
version: '3.8'

services:
  app:
    build: .
    container_name: shopify-acumulus-app
    restart: unless-stopped
    ports:
      - "3000:3000"
    env_file:
      - .env
    environment:
      - NODE_ENV=production
      - DB_HOST=db
      - DB_PORT=5432
    depends_on:
      - db
    networks:
      - app-network
    volumes:
      - ./logs:/usr/src/app/logs
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"

  db:
    image: postgres:14-alpine
    container_name: shopify-acumulus-db
    restart: unless-stopped
    environment:
      - POSTGRES_DB=${DB_NAME}
      - POSTGRES_USER=${DB_USER}
      - POSTGRES_PASSWORD=${DB_PASSWORD}
    volumes:
      - postgres_data:/var/lib/postgresql/data
      - ./src/db/migrations:/docker-entrypoint-initdb.d
    networks:
      - app-network
    ports:
      - "5432:5432"
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U ${DB_USER}"]
      interval: 10s
      timeout: 5s
      retries: 5

networks:
  app-network:
    driver: bridge

volumes:
  postgres_data:
    driver: local
```

#### 3. Create .dockerignore

```
node_modules
npm-debug.log
.env
.git
.gitignore
README.md
*.md
logs
.vscode
.idea
```

#### 4. Deploy

```bash
# Build and start containers
docker-compose up -d

# View logs
docker-compose logs -f app

# Check status
docker-compose ps

# Run database migrations (first time only)
docker-compose exec app node scripts/setup-db.js

# Stop containers
docker-compose down

# Stop and remove volumes (WARNING: deletes database)
docker-compose down -v
```

#### 5. Update Deployment

```bash
# Pull latest code
git pull origin main

# Rebuild and restart
docker-compose up -d --build

# View logs for errors
docker-compose logs -f app
```

---

### Option B: PM2 on VPS

**Best for**: Traditional VPS hosting, more control, cost-effective

#### 1. Provision VPS

**Recommended providers**:
- DigitalOcean ($12/month - 2GB RAM)
- Linode ($12/month - 2GB RAM)
- Vultr ($12/month - 2GB RAM)
- Hetzner ($5/month - 2GB RAM)

**Server specs**: Ubuntu 22.04 LTS, 2GB RAM, 50GB SSD

#### 2. Initial Server Setup

```bash
# Connect via SSH
ssh root@your-server-ip

# Update system
apt update && apt upgrade -y

# Create non-root user
adduser shopify
usermod -aG sudo shopify
su - shopify
```

#### 3. Install Dependencies

```bash
# Install Node.js 18 LTS
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt install -y nodejs

# Verify installation
node --version  # Should show v18.x.x
npm --version

# Install PostgreSQL 14
sudo apt install -y postgresql postgresql-contrib

# Install Git
sudo apt install -y git

# Install PM2 globally
sudo npm install -g pm2
```

#### 4. Configure PostgreSQL

```bash
# Switch to postgres user
sudo -u postgres psql

# Create database and user
CREATE DATABASE shopify_acumulus;
CREATE USER shopify_user WITH PASSWORD 'secure_password_here';
GRANT ALL PRIVILEGES ON DATABASE shopify_acumulus TO shopify_user;
\q

# Test connection
psql -U shopify_user -d shopify_acumulus -h localhost
```

#### 5. Clone and Configure Application

```bash
# Clone repository
cd /home/shopify
git clone https://github.com/yourusername/shopify-acumulus.git
cd shopify-acumulus

# Install dependencies
npm ci --only=production

# Create .env file
cp .env.example .env
nano .env

# Update .env with production credentials
```

#### 6. Run Database Migrations

```bash
node scripts/setup-db.js
```

#### 7. Configure PM2

Create `ecosystem.config.js`:

```javascript
module.exports = {
  apps: [{
    name: 'shopify-acumulus',
    script: './src/index.js',
    instances: 2,
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production'
    },
    error_file: './logs/pm2-error.log',
    out_file: './logs/pm2-out.log',
    log_date_format: 'YYYY-MM-DD HH:mm:ss Z',
    merge_logs: true,
    max_memory_restart: '500M',
    autorestart: true,
    watch: false,
    max_restarts: 10,
    min_uptime: '10s'
  }]
};
```

#### 8. Start Application with PM2

```bash
# Start application
pm2 start ecosystem.config.js

# Setup PM2 startup script (auto-restart on server reboot)
pm2 startup systemd
# Run the command it outputs

# Save PM2 process list
pm2 save

# View logs
pm2 logs shopify-acumulus

# Monitor application
pm2 monit

# Restart application
pm2 restart shopify-acumulus

# Stop application
pm2 stop shopify-acumulus
```

---

### Option D: Heroku

**Best for**: Quick deployment, minimal DevOps, automatic SSL

> **Note**: Railway is now recommended over Heroku due to better pricing and developer experience.

#### 1. Install Heroku CLI

```bash
curl https://cli-assets.heroku.com/install.sh | sh
heroku login
```

#### 2. Create Heroku App

```bash
heroku create shopify-acumulus-prod

# Add PostgreSQL addon
heroku addons:create heroku-postgresql:mini

# Set environment variables (Client Credentials Grant - 2025/2026)
heroku config:set NODE_ENV=production
heroku config:set SHOPIFY_CLIENT_ID=your_client_id
heroku config:set SHOPIFY_CLIENT_SECRET=shpss_your_client_secret
heroku config:set SHOPIFY_STORE_URL=your-store.myshopify.com
heroku config:set SHOPIFY_API_VERSION=2025-10
heroku config:set ACUMULUS_CONTRACT_CODE=123456
heroku config:set ACUMULUS_USERNAME=your_username
heroku config:set ACUMULUS_PASSWORD=your_password
heroku config:set ACUMULUS_COST_CENTER=0
heroku config:set ACUMULUS_TEMPLATE_ID=0
heroku config:set ACUMULUS_TEST_MODE=false
heroku config:set DB_SSL=true
```

#### 3. Create Procfile

```
web: node src/index.js
release: node scripts/setup-db.js
```

#### 4. Deploy

```bash
git push heroku main

# View logs
heroku logs --tail

# Open application
heroku open
```

---

## SSL Certificate Setup

### Option 1: Let's Encrypt with Nginx (Free)

**Best for**: VPS deployments

#### 1. Install Nginx

```bash
sudo apt install -y nginx
```

#### 2. Configure Nginx Reverse Proxy

Create `/etc/nginx/sites-available/shopify-acumulus`:

```nginx
server {
    listen 80;
    server_name your-domain.com www.your-domain.com;

    location / {
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;

        # Webhook timeout settings
        proxy_connect_timeout 60s;
        proxy_send_timeout 60s;
        proxy_read_timeout 60s;
    }

    # Rate limiting
    location /webhooks/ {
        limit_req zone=webhook_limit burst=20 nodelay;
        proxy_pass http://localhost:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}

# Rate limit zone (add to http block in /etc/nginx/nginx.conf)
limit_req_zone $binary_remote_addr zone=webhook_limit:10m rate=10r/s;
```

#### 3. Enable Site

```bash
sudo ln -s /etc/nginx/sites-available/shopify-acumulus /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

#### 4. Install Certbot

```bash
sudo apt install -y certbot python3-certbot-nginx
```

#### 5. Obtain SSL Certificate

```bash
sudo certbot --nginx -d your-domain.com -d www.your-domain.com

# Test auto-renewal
sudo certbot renew --dry-run
```

Certbot automatically:
- Obtains SSL certificate
- Updates Nginx configuration
- Sets up auto-renewal (cron job)

### Option 2: Cloudflare SSL (Free + DDoS Protection)

1. Add domain to Cloudflare
2. Update nameservers at domain registrar
3. Enable "Full (strict)" SSL/TLS encryption mode
4. Turn on "Always Use HTTPS"
5. Configure firewall rules to block non-Cloudflare IPs (optional)

---

## Environment Configuration

### Production .env Template

```env
# Server
PORT=3000
NODE_ENV=production

# Shopify (Client Credentials Grant - 2025/2026 model)
# Get these from Dev Dashboard: https://dev.shopify.com/dashboard
SHOPIFY_CLIENT_ID=your_client_id_here
SHOPIFY_CLIENT_SECRET=shpss_your_client_secret_here
SHOPIFY_STORE_URL=your-store.myshopify.com
SHOPIFY_API_VERSION=2025-10

# Acumulus
ACUMULUS_CONTRACT_CODE=123456
ACUMULUS_USERNAME=your_username
ACUMULUS_PASSWORD=your_password
ACUMULUS_COST_CENTER=0
ACUMULUS_TEMPLATE_ID=0
ACUMULUS_TEST_MODE=false  # IMPORTANT: false for production

# Database
DB_HOST=db  # Use 'localhost' for PM2, or Railway variable reference
DB_PORT=5432
DB_NAME=shopify_acumulus
DB_USER=shopify_user
DB_PASSWORD=secure_random_password_here
DB_SSL=true  # true for production/cloud databases
DB_POOL_SIZE=10

# Email (optional - receive copy of all invoices)
BCC_EMAIL=invoices@yourdomain.nl

# Retry
RETRY_MAX_ATTEMPTS=3

# Webhook Registration (for scripts/check-webhooks.js)
WEBHOOK_BASE_URL=https://your-domain.com
```

### Authentication Notes

This integration uses Shopify's **Client Credentials Grant** (2025/2026 model):

- **No more `shpat_` tokens**: Access tokens are now generated automatically
- **Single secret**: `SHOPIFY_CLIENT_SECRET` is used for both OAuth token exchange AND webhook HMAC verification
- **24-hour tokens**: The integration automatically refreshes tokens before they expire
- **Dev Dashboard**: Credentials come from [dev.shopify.com/dashboard](https://dev.shopify.com/dashboard), not Shopify Admin

See [shopify-setup.md](shopify-setup.md) for detailed setup instructions.

### Generate Secure Passwords

```bash
# Generate random password
openssl rand -base64 32
```

---

## Database Setup

### Automated Migration

```bash
node scripts/setup-db.js
```

### Manual Migration (if needed)

```bash
psql -U shopify_user -d shopify_acumulus -h localhost -f src/db/migrations/001_initial_schema.sql
psql -U shopify_user -d shopify_acumulus -h localhost -f src/db/migrations/002_add_indexes.sql
```

### Verify Database

```bash
node scripts/test-connection.js
```

Expected output:
```
✅ Database connection successful
✅ Tables exist: order_invoices, webhook_log
✅ Indexes created: 13 indexes
```

---

## Webhook Registration

### Option 1: Automated Script (Recommended)

Use the included webhook management script:

```bash
# Set your deployment URL
export WEBHOOK_BASE_URL=https://your-domain.com

# Or add to .env file:
# WEBHOOK_BASE_URL=https://your-domain.com

# List existing webhooks
node scripts/check-webhooks.js list

# Register all required webhooks
node scripts/check-webhooks.js setup
```

The script registers these 4 webhooks:

| Topic | Endpoint | Purpose |
|-------|----------|---------|
| `orders/paid` | `/webhooks/orders/paid` | Create invoice |
| `orders/fulfilled` | `/webhooks/orders/fulfilled` | Send invoice email |
| `orders/cancelled` | `/webhooks/orders/cancelled` | Create credit note |
| `refunds/create` | `/webhooks/refunds/create` | Create credit note |

### Option 2: Manual Registration (Shopify Admin)

1. Go to **Shopify Admin** → **Settings** → **Notifications**
2. Scroll to **Webhooks** section
3. Click **Create webhook** for each:

#### Webhook 1: Order Payment
- **Event**: Order payment
- **Format**: JSON
- **URL**: `https://your-domain.com/webhooks/orders/paid`
- **API version**: 2025-10

#### Webhook 2: Order Fulfilled
- **Event**: Order fulfilled
- **Format**: JSON
- **URL**: `https://your-domain.com/webhooks/orders/fulfilled`
- **API version**: 2025-10

#### Webhook 3: Order Cancelled
- **Event**: Order cancelled
- **Format**: JSON
- **URL**: `https://your-domain.com/webhooks/orders/cancelled`
- **API version**: 2025-10

#### Webhook 4: Refund Created
- **Event**: Refund created
- **Format**: JSON
- **URL**: `https://your-domain.com/webhooks/refunds/create`
- **API version**: 2025-10

### Verify Webhooks

```bash
node scripts/check-webhooks.js list
```

Expected output:
```
Found 4 webhook(s):

1. orders/paid
   URL: https://your-domain.com/webhooks/orders/paid
   Format: json

2. orders/fulfilled
   URL: https://your-domain.com/webhooks/orders/fulfilled
   Format: json

3. orders/cancelled
   URL: https://your-domain.com/webhooks/orders/cancelled
   Format: json

4. refunds/create
   URL: https://your-domain.com/webhooks/refunds/create
   Format: json
```

---

## Security Hardening

### Firewall Configuration (UFW)

```bash
# Install UFW
sudo apt install -y ufw

# Allow SSH
sudo ufw allow OpenSSH

# Allow HTTP and HTTPS
sudo ufw allow 'Nginx Full'

# Enable firewall
sudo ufw enable

# Check status
sudo ufw status
```

### PostgreSQL Security

```bash
# Edit PostgreSQL config
sudo nano /etc/postgresql/14/main/postgresql.conf

# Set listen_addresses to localhost only
listen_addresses = 'localhost'

# Restart PostgreSQL
sudo systemctl restart postgresql
```

### Fail2Ban (Prevent Brute Force)

```bash
# Install Fail2Ban
sudo apt install -y fail2ban

# Copy default config
sudo cp /etc/fail2ban/jail.conf /etc/fail2ban/jail.local

# Edit config
sudo nano /etc/fail2ban/jail.local

# Enable nginx-limit-req jail
[nginx-limit-req]
enabled = true

# Restart Fail2Ban
sudo systemctl restart fail2ban
```

### Environment Variables Security

```bash
# Set correct permissions
chmod 600 .env
chown shopify:shopify .env
```

### Keep System Updated

```bash
# Enable automatic security updates
sudo apt install -y unattended-upgrades
sudo dpkg-reconfigure --priority=low unattended-upgrades
```

---

## Monitoring & Logging

### PM2 Monitoring

```bash
# Real-time monitoring
pm2 monit

# View logs
pm2 logs shopify-acumulus --lines 100

# Application metrics
pm2 show shopify-acumulus
```

### Log Rotation

Create `/etc/logrotate.d/shopify-acumulus`:

```
/home/shopify/shopify-acumulus/logs/*.log {
    daily
    rotate 14
    compress
    delaycompress
    notifempty
    missingok
    create 644 shopify shopify
}
```

### Health Check Monitoring

Use **UptimeRobot** (free) or **Pingdom**:
- Monitor URL: `https://your-domain.com/health`
- Check interval: 5 minutes
- Alert on: Down status, slow response (>5s)

### Application Performance Monitoring (APM)

**Option 1: PM2 Plus** (paid)
```bash
pm2 link your-secret-key your-public-key
```

**Option 2: New Relic** (free tier available)
```bash
npm install newrelic
# Add require('newrelic') at top of src/index.js
```

### Database Monitoring

```bash
# Check database connections
sudo -u postgres psql -c "SELECT count(*) FROM pg_stat_activity;"

# Check database size
sudo -u postgres psql -d shopify_acumulus -c "SELECT pg_size_pretty(pg_database_size('shopify_acumulus'));"
```

---

## Backup Strategy

### Database Backups

#### Automated Daily Backup Script

Create `/home/shopify/backup-db.sh`:

```bash
#!/bin/bash

BACKUP_DIR="/home/shopify/backups"
DATE=$(date +%Y-%m-%d_%H-%M-%S)
DB_NAME="shopify_acumulus"
DB_USER="shopify_user"

# Create backup directory
mkdir -p $BACKUP_DIR

# Dump database
pg_dump -U $DB_USER -h localhost $DB_NAME | gzip > $BACKUP_DIR/backup_$DATE.sql.gz

# Delete backups older than 30 days
find $BACKUP_DIR -name "backup_*.sql.gz" -mtime +30 -delete

echo "Backup completed: backup_$DATE.sql.gz"
```

#### Setup Cron Job

```bash
chmod +x /home/shopify/backup-db.sh
crontab -e

# Add daily backup at 2 AM
0 2 * * * /home/shopify/backup-db.sh >> /home/shopify/backup.log 2>&1
```

#### Restore from Backup

```bash
gunzip -c /home/shopify/backups/backup_2024-01-09_02-00-00.sql.gz | psql -U shopify_user -d shopify_acumulus
```

### Application Code Backups

Use Git for version control:
```bash
git remote add origin https://github.com/yourusername/shopify-acumulus.git
git push origin main
```

---

## Post-Deployment Testing

### 1. Health Check

```bash
curl https://your-domain.com/health
```

Expected response:
```json
{"status":"healthy","timestamp":"2024-01-09T12:00:00.000Z","environment":"production","testMode":false}
```

### 2. Database Health Check

```bash
curl https://your-domain.com/health/db
```

### 3. Test Webhook Endpoint

```bash
# This will fail HMAC verification but confirms endpoint is reachable
curl -X POST https://your-domain.com/webhooks/orders/paid \
  -H "Content-Type: application/json" \
  -d '{"test": "data"}'
```

Expected: 401 Unauthorized (HMAC verification failed) - This is correct!

### 4. Create Test Order in Shopify

1. Go to Shopify Admin → Orders
2. Create a draft order with small amount (€1.00)
3. Mark as paid
4. Check logs for invoice creation

```bash
# PM2
pm2 logs shopify-acumulus --lines 50

# Docker
docker-compose logs -f app
```

### 5. Verify Invoice in Acumulus

1. Log in to Acumulus
2. Go to **Verkoop** → **Facturen**
3. Find invoice with number `SHOPIFY-{order_number}`
4. Verify customer details, products, VAT calculation

### 6. Database Verification

```bash
psql -U shopify_user -d shopify_acumulus -h localhost

SELECT * FROM order_invoices ORDER BY created_at DESC LIMIT 5;
SELECT * FROM webhook_log ORDER BY created_at DESC LIMIT 5;
```

---

## Troubleshooting

### Application Won't Start

```bash
# Check logs
pm2 logs shopify-acumulus --err

# Check environment variables
pm2 show shopify-acumulus | grep env

# Restart application
pm2 restart shopify-acumulus
```

### Database Connection Issues

```bash
# Check PostgreSQL status
sudo systemctl status postgresql

# Check connection
psql -U shopify_user -d shopify_acumulus -h localhost

# Check logs
sudo tail -f /var/log/postgresql/postgresql-14-main.log
```

### Nginx Issues

```bash
# Test configuration
sudo nginx -t

# Check error logs
sudo tail -f /var/log/nginx/error.log

# Restart Nginx
sudo systemctl restart nginx
```

### SSL Certificate Issues

```bash
# Check certificate expiry
sudo certbot certificates

# Force renewal
sudo certbot renew --force-renewal

# Check Nginx SSL configuration
sudo nginx -t
```

### High Memory Usage

```bash
# Check memory usage
free -h
pm2 monit

# Restart application
pm2 restart shopify-acumulus

# Reduce PM2 instances in ecosystem.config.js
instances: 1  # Instead of 2
```

### Webhooks Not Received

1. **Check firewall**: Ensure ports 80/443 are open
2. **Check Nginx logs**: `sudo tail -f /var/log/nginx/access.log`
3. **Verify webhook URL**: Must be HTTPS with valid SSL
4. **Test from Shopify**: Settings → Notifications → Webhooks → Send test webhook

---

## Deployment Checklist

### Pre-Deployment
- [ ] Domain name configured and DNS propagated
- [ ] SSL certificate obtained and verified
- [ ] .env file configured with production credentials
- [ ] ACUMULUS_TEST_MODE=false
- [ ] DB_SSL=true
- [ ] Acumulus template configured in English
- [ ] Database created and migrations run

### Deployment
- [ ] Application deployed (Docker/PM2/Heroku)
- [ ] Application starts without errors
- [ ] Health check endpoints responding
- [ ] Nginx reverse proxy configured (if applicable)
- [ ] Firewall configured (UFW)
- [ ] Fail2Ban configured

### Post-Deployment
- [ ] Webhooks registered in Shopify
- [ ] Test order processed successfully
- [ ] Invoice created in Acumulus
- [ ] Database tracking order correctly
- [ ] Logs showing no errors
- [ ] PM2 startup script configured
- [ ] Database backups scheduled
- [ ] Monitoring configured (UptimeRobot)
- [ ] SSL auto-renewal tested

### Documentation
- [ ] Server credentials documented securely
- [ ] Deployment process documented
- [ ] Rollback procedure documented
- [ ] Emergency contacts documented

---

## Maintenance

### Weekly Tasks
- [ ] Review error logs
- [ ] Check failed invoices in database
- [ ] Verify database backups exist

### Monthly Tasks
- [ ] Review application performance
- [ ] Update dependencies: `npm update`
- [ ] Review security updates: `sudo apt update && sudo apt upgrade`
- [ ] Test SSL certificate auto-renewal: `sudo certbot renew --dry-run`

### Quarterly Tasks
- [ ] Review and rotate credentials
- [ ] Load test application
- [ ] Review and optimize database queries
- [ ] Update documentation

---

## Scaling Considerations

### Horizontal Scaling (Multiple Instances)

**PM2 Cluster Mode**:
```javascript
// ecosystem.config.js
instances: 4  // Increase based on CPU cores
```

**Docker with Load Balancer**:
```yaml
# docker-compose.yml
services:
  app:
    deploy:
      replicas: 3
```

### Vertical Scaling (More Resources)

Upgrade VPS:
- 2GB RAM → 4GB RAM
- 2 CPU cores → 4 CPU cores

### Database Scaling

- Enable PostgreSQL connection pooling
- Add read replicas for reporting queries
- Consider managed PostgreSQL (AWS RDS, DigitalOcean Managed Database)

---

**Deployment complete! Your Shopify-Acumulus integration is now live.**

For ongoing support, see:
- [../README.md](../README.md) - General documentation
- [shopify-setup.md](shopify-setup.md) - Shopify configuration
- [acumulus-template-setup.md](acumulus-template-setup.md) - Template configuration
