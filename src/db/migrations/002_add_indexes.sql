-- ==============================================================================
-- Shopify-Acumulus Integration - Database Indexes
-- ==============================================================================
-- Migration: 002_add_indexes.sql
-- Description: Creates indexes for optimized query performance
-- Author: Shopify-Acumulus Integration
-- Date: 2026-01-09
-- ==============================================================================

-- ==============================================================================
-- Indexes for order_invoices table
-- ==============================================================================

-- Index: Lookup invoices by Shopify order ID (most common query)
-- Used by: getOrderInvoice(), checking if invoice exists
-- Query pattern: WHERE shopify_order_id = ?
CREATE INDEX IF NOT EXISTS idx_order_invoices_shopify_order_id
    ON order_invoices(shopify_order_id);

-- Index: Lookup invoices by Acumulus invoice ID
-- Used by: Fetching invoice details, reconciliation
-- Query pattern: WHERE acumulus_invoice_id = ?
CREATE INDEX IF NOT EXISTS idx_order_invoices_acumulus_invoice_id
    ON order_invoices(acumulus_invoice_id);

-- Index: Find failed invoices for retry
-- Used by: Retry script, monitoring dashboards
-- Query pattern: WHERE status = 'failed' AND retry_count < ?
CREATE INDEX IF NOT EXISTS idx_order_invoices_status
    ON order_invoices(status);

-- Index: Time-based queries (daily reconciliation, reports)
-- Used by: Daily reports, monitoring, analytics
-- Query pattern: WHERE created_at >= ? AND created_at < ?
CREATE INDEX IF NOT EXISTS idx_order_invoices_created_at
    ON order_invoices(created_at DESC);

-- Index: Find invoices by customer email (support queries)
-- Used by: Customer support, manual lookups
-- Query pattern: WHERE customer_email = ?
CREATE INDEX IF NOT EXISTS idx_order_invoices_customer_email
    ON order_invoices(customer_email);

-- Composite Index: Status + retry count for efficient failed invoice queries
-- Used by: Retry script filtering
-- Query pattern: WHERE status = 'failed' AND retry_count < ?
CREATE INDEX IF NOT EXISTS idx_order_invoices_status_retry
    ON order_invoices(status, retry_count)
    WHERE status = 'failed';

-- Index: Invoice type for separating invoices from credit notes
-- Used by: Reporting, analytics
-- Query pattern: WHERE invoice_type = ?
CREATE INDEX IF NOT EXISTS idx_order_invoices_type
    ON order_invoices(invoice_type);

-- Composite Index: Shopify order ID + invoice type (ensures unique constraint)
-- Note: This is automatically created by the UNIQUE constraint, but listed here for documentation
-- Query pattern: WHERE shopify_order_id = ? AND invoice_type = ?

-- ==============================================================================
-- Indexes for webhook_log table
-- ==============================================================================

-- Index: Webhook ID lookup (idempotency check)
-- Used by: isWebhookProcessed(), every webhook handler
-- Query pattern: WHERE webhook_id = ?
-- Note: UNIQUE constraint automatically creates this index, but listed here for documentation
-- CREATE UNIQUE INDEX IF NOT EXISTS idx_webhook_log_webhook_id
--     ON webhook_log(webhook_id);

-- Index: Find webhooks by Shopify order ID
-- Used by: Debugging, finding all webhooks for an order
-- Query pattern: WHERE shopify_order_id = ?
CREATE INDEX IF NOT EXISTS idx_webhook_log_shopify_order_id
    ON webhook_log(shopify_order_id);

-- Index: Find webhooks by topic
-- Used by: Analytics, monitoring webhook types
-- Query pattern: WHERE topic = ?
CREATE INDEX IF NOT EXISTS idx_webhook_log_topic
    ON webhook_log(topic);

-- Index: Find unprocessed webhooks
-- Used by: Manual processing, error recovery
-- Query pattern: WHERE processed = false
CREATE INDEX IF NOT EXISTS idx_webhook_log_processed
    ON webhook_log(processed);

-- Index: Time-based queries for webhook logs
-- Used by: Debugging, analytics, log retention
-- Query pattern: WHERE created_at >= ? AND created_at < ?
CREATE INDEX IF NOT EXISTS idx_webhook_log_created_at
    ON webhook_log(created_at DESC);

-- Composite Index: Topic + processed status
-- Used by: Finding unprocessed webhooks of a specific type
-- Query pattern: WHERE topic = ? AND processed = false
CREATE INDEX IF NOT EXISTS idx_webhook_log_topic_processed
    ON webhook_log(topic, processed)
    WHERE processed = false;

-- ==============================================================================
-- JSONB Indexes (for webhook payload queries)
-- ==============================================================================

-- GIN Index: Enable fast queries on JSONB payload
-- Used by: Searching webhook payloads, debugging
-- Query pattern: WHERE payload @> '{"financial_status": "paid"}'
-- Note: GIN indexes are large but enable fast JSONB queries
CREATE INDEX IF NOT EXISTS idx_webhook_log_payload_gin
    ON webhook_log USING GIN (payload);

-- ==============================================================================
-- Performance Notes
-- ==============================================================================

-- Index Maintenance:
-- - PostgreSQL automatically maintains indexes
-- - Run ANALYZE periodically for optimal query plans: ANALYZE order_invoices; ANALYZE webhook_log;
-- - Monitor index usage: SELECT * FROM pg_stat_user_indexes WHERE schemaname = 'public';
-- - Remove unused indexes to reduce write overhead

-- Index Size Monitoring:
-- - Check index sizes: SELECT schemaname, tablename, indexname, pg_size_pretty(pg_relation_size(indexrelid))
--   FROM pg_stat_user_indexes WHERE schemaname = 'public' ORDER BY pg_relation_size(indexrelid) DESC;

-- Query Performance:
-- - Use EXPLAIN ANALYZE to check if indexes are being used
-- - Example: EXPLAIN ANALYZE SELECT * FROM order_invoices WHERE shopify_order_id = 123;

-- ==============================================================================
-- Expected Query Patterns & Index Usage
-- ==============================================================================

-- Query: Check if order has invoice
-- SELECT * FROM order_invoices WHERE shopify_order_id = 123 AND invoice_type = 'invoice';
-- Indexes used: idx_order_invoices_shopify_order_id

-- Query: Check webhook idempotency
-- SELECT processed FROM webhook_log WHERE webhook_id = 'abc123';
-- Indexes used: webhook_id UNIQUE index (automatic)

-- Query: Find failed invoices for retry
-- SELECT * FROM order_invoices WHERE status = 'failed' AND retry_count < 3;
-- Indexes used: idx_order_invoices_status_retry

-- Query: Daily reconciliation
-- SELECT COUNT(*) FROM order_invoices WHERE created_at >= '2025-01-01' AND created_at < '2025-01-02';
-- Indexes used: idx_order_invoices_created_at

-- Query: Find unprocessed webhooks
-- SELECT * FROM webhook_log WHERE processed = false AND topic = 'orders/paid';
-- Indexes used: idx_webhook_log_topic_processed

-- ==============================================================================
-- Migration Complete
-- ==============================================================================

-- Verify indexes created successfully
SELECT
    schemaname,
    tablename,
    indexname,
    indexdef
FROM pg_indexes
WHERE schemaname = 'public'
  AND (tablename = 'order_invoices' OR tablename = 'webhook_log')
ORDER BY tablename, indexname;
