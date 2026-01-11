# Docker Quick Start Guide

**Deploy the Shopify-Acumulus integration using Docker in 5 minutes.**

## Prerequisites

- Docker 20.10+ installed ([Download](https://www.docker.com/get-started))
- Docker Compose V2 installed (included with Docker Desktop)
- Domain name pointing to your server (for HTTPS)

## Quick Deploy

### 1. Clone Repository

```bash
git clone https://github.com/yourusername/shopify-acumulus.git
cd shopify-acumulus
```

### 2. Configure Environment

```bash
# Copy example environment file
cp .env.example .env

# Edit with your credentials
nano .env
```

**Required variables:**

> **Note**: `SHOPIFY_STORE_URL` must be your `.myshopify.com` domain, NOT your custom domain.
> Find it in Shopify Admin → Settings → Domains.
>
> **Authentication**: This integration uses Shopify's Client Credentials Grant (2025/2026 model).
> Get credentials from [Dev Dashboard](https://dev.shopify.com/dashboard), not Shopify Admin.

```env
# Shopify (Client Credentials Grant - get from Dev Dashboard)
SHOPIFY_CLIENT_ID=your_client_id_here
SHOPIFY_CLIENT_SECRET=shpss_your_client_secret_here
SHOPIFY_STORE_URL=your-store.myshopify.com
SHOPIFY_API_VERSION=2025-10

# Acumulus
ACUMULUS_CONTRACT_CODE=your_contract_code
ACUMULUS_USERNAME=your_acumulus_username
ACUMULUS_PASSWORD=your_password
ACUMULUS_TEMPLATE_ID=0
ACUMULUS_TEST_MODE=true

# Database
DB_NAME=shopify_acumulus
DB_USER=postgres
DB_PASSWORD=secure_random_password_here
```

### 3. Build and Start

```bash
# Build and start containers
docker-compose up -d

# View logs
docker-compose logs -f app

# Check status
docker-compose ps
```

### 4. Run Database Migrations

```bash
# Option A: Automatic (migrations run on first startup)
# Already done if you started with docker-compose!

# Option B: Manual (if needed)
docker-compose exec app node scripts/setup-db.js
```

### 5. Verify Deployment

```bash
# Check health endpoint
curl http://localhost:3000/health

# Expected response:
# {"status":"healthy","timestamp":"2026-01-10T...","environment":"production","testMode":false}
```

## Common Commands

```bash
# Start containers
docker-compose up -d

# Stop containers
docker-compose down

# View logs (all)
docker-compose logs -f

# View logs (app only)
docker-compose logs -f app

# View logs (database only)
docker-compose logs -f db

# Restart application
docker-compose restart app

# Rebuild after code changes
docker-compose up -d --build

# Access app shell
docker-compose exec app sh

# Access database shell
docker-compose exec db psql -U postgres -d shopify_acumulus

# View resource usage
docker stats
```

## Production Deployment

### With Nginx Reverse Proxy (Recommended)

**1. Install Nginx and Certbot**
```bash
sudo apt update
sudo apt install -y nginx certbot python3-certbot-nginx
```

**2. Configure Nginx**

Create `/etc/nginx/sites-available/shopify-acumulus`:
```nginx
server {
    listen 80;
    server_name your-domain.com;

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
    }
}
```

**3. Enable Site and Get SSL**
```bash
sudo ln -s /etc/nginx/sites-available/shopify-acumulus /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx

# Get SSL certificate
sudo certbot --nginx -d your-domain.com
```

### Environment Variables for Production

Update `.env`:
```env
NODE_ENV=production
ACUMULUS_TEST_MODE=false
DB_SSL=false  # true only for remote/cloud databases
```

Restart:
```bash
docker-compose up -d --build
```

## Deployment on Popular Platforms

### Railway.app

1. Create account at [Railway.app](https://railway.app)
2. Click "New Project" → "Deploy from GitHub repo"
3. Select your repository
4. Railway auto-detects Docker and deploys
5. Add PostgreSQL: "New" → "Database" → "PostgreSQL"
6. Add environment variables in Railway dashboard
7. Get auto-generated HTTPS URL

**Cost**: ~$5-10/month

### Render.com

1. Create account at [Render.com](https://render.com)
2. "New" → "Web Service"
3. Connect GitHub repository
4. Runtime: Docker
5. Add PostgreSQL: "New" → "PostgreSQL"
6. Add environment variables
7. Get auto-generated HTTPS URL

**Cost**: ~$14/month ($7 app + $7 database)

### DigitalOcean App Platform

1. Create account at [DigitalOcean](https://www.digitalocean.com)
2. "Create" → "Apps"
3. Connect GitHub repository
4. Detects Dockerfile automatically
5. Add managed PostgreSQL database
6. Add environment variables
7. Auto-deploys with HTTPS

**Cost**: ~$12-18/month

## Monitoring

### View Container Stats
```bash
# Real-time resource usage
docker stats

# Container health
docker ps
```

### Application Logs
```bash
# All logs
docker-compose logs -f

# Last 100 lines
docker-compose logs --tail=100 app

# Since 1 hour ago
docker-compose logs --since 1h app
```

### Database Monitoring
```bash
# Check database size
docker-compose exec db psql -U postgres -d shopify_acumulus -c "SELECT pg_size_pretty(pg_database_size('shopify_acumulus'));"

# Active connections
docker-compose exec db psql -U postgres -c "SELECT count(*) FROM pg_stat_activity;"

# Recent invoices
docker-compose exec db psql -U postgres -d shopify_acumulus -c "SELECT * FROM order_invoices ORDER BY created_at DESC LIMIT 5;"
```

## Backups

### Automated Backup Script

Create `backup.sh`:
```bash
#!/bin/bash
DATE=$(date +%Y-%m-%d_%H-%M-%S)
BACKUP_DIR="./backups"
mkdir -p $BACKUP_DIR

# Backup database
docker-compose exec -T db pg_dump -U postgres shopify_acumulus | gzip > $BACKUP_DIR/backup_$DATE.sql.gz

# Delete backups older than 30 days
find $BACKUP_DIR -name "backup_*.sql.gz" -mtime +30 -delete

echo "Backup completed: backup_$DATE.sql.gz"
```

**Setup cron** (run daily at 2 AM):
```bash
chmod +x backup.sh
crontab -e

# Add this line:
0 2 * * * /path/to/shopify-acumulus/backup.sh >> /path/to/shopify-acumulus/backup.log 2>&1
```

### Restore from Backup
```bash
gunzip -c backups/backup_2026-01-10_02-00-00.sql.gz | docker-compose exec -T db psql -U postgres shopify_acumulus
```

## Troubleshooting

### Container Won't Start
```bash
# Check logs
docker-compose logs app

# Common issues:
# - Missing .env file
# - Invalid environment variables
# - Port 3000 already in use
```

### Database Connection Failed
```bash
# Check database status
docker-compose ps db

# Check database logs
docker-compose logs db

# Verify database credentials in .env
```

### Application Not Responding
```bash
# Check if app is running
docker-compose ps

# Restart application
docker-compose restart app

# Check health endpoint
curl http://localhost:3000/health
```

### Memory Issues
```bash
# Check resource usage
docker stats

# Increase memory limit in docker-compose.yml:
# Add under app service:
#   deploy:
#     resources:
#       limits:
#         memory: 512M
```

## Updating the Application

```bash
# Pull latest code
git pull origin master

# Rebuild and restart
docker-compose up -d --build

# Verify update
docker-compose logs -f app
```

## Scaling

### Horizontal Scaling (Multiple Instances)

Update `docker-compose.yml`:
```yaml
services:
  app:
    deploy:
      replicas: 3  # Run 3 instances
```

Add load balancer (Nginx):
```nginx
upstream shopify_acumulus {
    server localhost:3000;
    server localhost:3001;
    server localhost:3002;
}

server {
    location / {
        proxy_pass http://shopify_acumulus;
    }
}
```

### Vertical Scaling (More Resources)

Update `docker-compose.yml`:
```yaml
services:
  app:
    deploy:
      resources:
        limits:
          cpus: '2.0'
          memory: 2G
```

## Security Checklist

- [ ] Use strong database password (minimum 32 characters)
- [ ] Enable SSL/HTTPS in production
- [ ] Keep Docker images updated (`docker-compose pull`)
- [ ] Use non-root user in Dockerfile (already configured)
- [ ] Enable firewall (UFW or iptables)
- [ ] Regularly backup database
- [ ] Monitor logs for suspicious activity
- [ ] Rotate credentials every 6 months

## Next Steps

1. **Register Shopify Webhooks**: `node scripts/check-webhooks.js setup` (see [shopify-setup.md](shopify-setup.md))
2. **Configure Acumulus Template**: See [acumulus-template-setup.md](acumulus-template-setup.md)
3. **Test with Real Order**: Create test order in Shopify
4. **Set Up Monitoring**: UptimeRobot for health checks
5. **Configure Backups**: Set up automated daily backups

## Support

- **Beginner Guide**: [QUICKSTART.md](QUICKSTART.md) - Zero to production with Railway
- **Deployment Guide**: [deployment.md](deployment.md) - Complete guide for all platforms
- **Shopify Setup**: [shopify-setup.md](shopify-setup.md) - Webhook and auth configuration
- **Project Overview**: [../README.md](../README.md) - Architecture and features

---

**Your Shopify-Acumulus integration is now running in Docker!**
