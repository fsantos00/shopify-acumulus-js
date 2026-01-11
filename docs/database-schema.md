# Database Schema

PostgreSQL database schema for the Shopify-Acumulus integration.

## Entity Relationship Diagram

```mermaid
erDiagram
    order_invoices {
        serial id PK
        bigint shopify_order_id "NOT NULL"
        varchar shopify_order_number
        integer acumulus_invoice_id
        varchar acumulus_invoice_number
        integer acumulus_entry_id
        varchar acumulus_token "For PDF/email operations"
        varchar invoice_type "invoice|credit"
        integer parent_invoice_id FK "Self-ref for credits"
        decimal total_amount
        decimal total_vat
        varchar currency "Default: EUR"
        varchar customer_email
        varchar customer_country "2-char ISO"
        varchar vat_type "NL|EU_B2C_OSS|EU_B2B|NON_EU"
        decimal vat_rate
        varchar status "pending|invoiced|failed"
        text error_message
        integer retry_count "Default: 0"
        boolean email_sent "Default: false"
        timestamp email_sent_at
        timestamp webhook_received_at
        timestamp invoice_created_at
        timestamp created_at
        timestamp updated_at
    }

    webhook_log {
        serial id PK
        varchar webhook_id UK "NOT NULL, idempotency key"
        varchar topic "NOT NULL"
        bigint shopify_order_id
        jsonb payload "NOT NULL"
        boolean processed "Default: false"
        timestamp processed_at
        text error_message
        timestamp created_at
    }

    order_invoices ||--o{ order_invoices : "parent_invoice_id"
```

## Tables

### order_invoices

Tracks the relationship between Shopify orders and Acumulus invoices/credit notes.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | SERIAL | PRIMARY KEY | Auto-increment ID |
| `shopify_order_id` | BIGINT | NOT NULL | Shopify order ID |
| `shopify_order_number` | VARCHAR(50) | | Human-readable order number |
| `acumulus_invoice_id` | INTEGER | | Acumulus invoice ID |
| `acumulus_invoice_number` | VARCHAR(50) | | Acumulus invoice number |
| `acumulus_entry_id` | INTEGER | | Acumulus entry ID |
| `acumulus_token` | VARCHAR(255) | | Token for PDF download/email |
| `invoice_type` | VARCHAR(20) | CHECK (invoice\|credit) | Type of document |
| `parent_invoice_id` | INTEGER | FK → order_invoices(id) | For credit notes |
| `total_amount` | DECIMAL(10,2) | | Order total |
| `total_vat` | DECIMAL(10,2) | | VAT amount |
| `currency` | VARCHAR(3) | DEFAULT 'EUR' | Currency code |
| `customer_email` | VARCHAR(255) | | Customer email |
| `customer_country` | VARCHAR(2) | | ISO country code |
| `vat_type` | VARCHAR(50) | | VAT scenario |
| `vat_rate` | DECIMAL(5,2) | | Applied VAT rate |
| `status` | VARCHAR(20) | CHECK (pending\|invoiced\|failed) | Processing status |
| `error_message` | TEXT | | Error details if failed |
| `retry_count` | INTEGER | DEFAULT 0 | Retry attempts |
| `email_sent` | BOOLEAN | DEFAULT FALSE | Invoice email sent? |
| `email_sent_at` | TIMESTAMP | | When email was sent |
| `webhook_received_at` | TIMESTAMP | | Original webhook time |
| `invoice_created_at` | TIMESTAMP | | When invoice created |
| `created_at` | TIMESTAMP | DEFAULT NOW() | Record creation |
| `updated_at` | TIMESTAMP | DEFAULT NOW() | Last update |

**Unique Constraint:** `(shopify_order_id, invoice_type)` - One invoice and one credit per order.

### webhook_log

Logs all incoming Shopify webhooks for idempotency and debugging.

| Column | Type | Constraints | Description |
|--------|------|-------------|-------------|
| `id` | SERIAL | PRIMARY KEY | Auto-increment ID |
| `webhook_id` | VARCHAR(100) | UNIQUE, NOT NULL | Shopify webhook ID |
| `topic` | VARCHAR(100) | NOT NULL | Webhook topic |
| `shopify_order_id` | BIGINT | | Related order ID |
| `payload` | JSONB | NOT NULL | Full webhook payload |
| `processed` | BOOLEAN | DEFAULT FALSE | Processing complete? |
| `processed_at` | TIMESTAMP | | When processed |
| `error_message` | TEXT | | Error if failed |
| `created_at` | TIMESTAMP | DEFAULT NOW() | Record creation |

## Indexes

### order_invoices

| Index | Columns | Purpose |
|-------|---------|---------|
| `idx_order_invoices_shopify_order_id` | shopify_order_id | Order lookup |
| `idx_order_invoices_acumulus_invoice_id` | acumulus_invoice_id | Invoice lookup |
| `idx_order_invoices_status` | status | Status filtering |
| `idx_order_invoices_created_at` | created_at DESC | Time queries |
| `idx_order_invoices_customer_email` | customer_email | Support queries |
| `idx_order_invoices_status_retry` | status, retry_count | Failed invoice retry (partial) |
| `idx_order_invoices_type` | invoice_type | Type filtering |
| `idx_order_invoices_email_pending` | email_sent, status | Unsent emails (partial) |

### webhook_log

| Index | Columns | Purpose |
|-------|---------|---------|
| `webhook_id` (unique) | webhook_id | Idempotency check |
| `idx_webhook_log_shopify_order_id` | shopify_order_id | Order webhooks |
| `idx_webhook_log_topic` | topic | Topic filtering |
| `idx_webhook_log_processed` | processed | Unprocessed webhooks |
| `idx_webhook_log_created_at` | created_at DESC | Time queries |
| `idx_webhook_log_topic_processed` | topic, processed | Unprocessed by topic (partial) |
| `idx_webhook_log_payload_gin` | payload (GIN) | JSONB queries |

## VAT Types

| Type | Description | VAT Rate | Acumulus Type |
|------|-------------|----------|---------------|
| `NL` | Netherlands domestic | 21% | 1 |
| `EU_B2C_OSS` | EU consumer (OSS) | Destination rate | 1 |
| `EU_B2B` | EU business (reverse charge) | 0% | 6 |
| `NON_EU` | Export outside EU | 0% | 7 |

## Migrations

Run in order:

```bash
# 1. Initial schema
docker-compose exec db psql -U postgres -d shopify_acumulus -f /app/src/db/migrations/001_initial_schema.sql

# 2. Performance indexes
docker-compose exec db psql -U postgres -d shopify_acumulus -f /app/src/db/migrations/002_add_indexes.sql

# 3. Email tracking (invoice-on-shipment)
docker-compose exec db psql -U postgres -d shopify_acumulus -f /app/src/db/migrations/003_add_email_tracking.sql
```

## Common Queries

```sql
-- Check if order has invoice
SELECT * FROM order_invoices
WHERE shopify_order_id = 123 AND invoice_type = 'invoice';

-- Find failed invoices for retry
SELECT * FROM order_invoices
WHERE status = 'failed' AND retry_count < 3;

-- Find orders with unsent invoice emails
SELECT * FROM order_invoices
WHERE status = 'invoiced' AND email_sent = FALSE;

-- Daily statistics
SELECT
  COUNT(*) as total,
  SUM(CASE WHEN status = 'invoiced' THEN 1 ELSE 0 END) as invoiced,
  SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed,
  SUM(CASE WHEN email_sent THEN 1 ELSE 0 END) as emails_sent
FROM order_invoices
WHERE created_at >= CURRENT_DATE;

-- Check webhook processing status
SELECT topic, processed, COUNT(*)
FROM webhook_log
WHERE created_at >= CURRENT_DATE
GROUP BY topic, processed;
```
