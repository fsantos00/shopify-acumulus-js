-- ==============================================================================
-- Shopify-Acumulus Integration - Initial Database Schema
-- ==============================================================================
-- Migration: 001_initial_schema.sql
-- Description: Creates core tables for tracking invoices and webhook processing
-- Author: Shopify-Acumulus Integration
-- Date: 2026-01-09
-- ==============================================================================

-- ==============================================================================
-- Table: order_invoices
-- ==============================================================================
-- Tracks the relationship between Shopify orders and Acumulus invoices/credit notes
-- Stores invoice metadata, VAT information, and processing status
--
-- Key Features:
-- - Supports both invoices and credit notes (invoice_type)
-- - Tracks VAT type for EU compliance (NL, EU_B2C_OSS, EU_B2B, NON_EU)
-- - Parent-child relationship for credit notes referencing original invoices
-- - Retry tracking for failed invoice creations
-- - Unique constraint prevents duplicate invoices per order
-- ==============================================================================

CREATE TABLE IF NOT EXISTS order_invoices (
    -- Primary key
    id SERIAL PRIMARY KEY,

    -- Shopify order identification
    shopify_order_id BIGINT NOT NULL,
    shopify_order_number VARCHAR(50),

    -- Acumulus invoice identification
    acumulus_invoice_id INTEGER,
    acumulus_invoice_number VARCHAR(50),
    acumulus_entry_id INTEGER,

    -- Invoice type and relationships
    invoice_type VARCHAR(20) DEFAULT 'invoice' CHECK (invoice_type IN ('invoice', 'credit')),
    parent_invoice_id INTEGER REFERENCES order_invoices(id) ON DELETE SET NULL,

    -- Financial information
    total_amount DECIMAL(10,2),
    total_vat DECIMAL(10,2),
    currency VARCHAR(3) DEFAULT 'EUR',

    -- Customer information
    customer_email VARCHAR(255),
    customer_country VARCHAR(2),

    -- VAT information (critical for Dutch/EU compliance)
    vat_type VARCHAR(50),  -- 'NL', 'EU_B2C_OSS', 'EU_B2B', 'NON_EU'
    vat_rate DECIMAL(5,2),

    -- Processing status
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'invoiced', 'failed')),
    error_message TEXT,
    retry_count INTEGER DEFAULT 0,

    -- Timestamps
    webhook_received_at TIMESTAMP,
    invoice_created_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    -- Constraints
    CONSTRAINT unique_shopify_order_invoice UNIQUE (shopify_order_id, invoice_type)
);

-- Trigger to automatically update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_order_invoices_updated_at
    BEFORE UPDATE ON order_invoices
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ==============================================================================
-- Table: webhook_log
-- ==============================================================================
-- Logs all incoming Shopify webhooks for idempotency, debugging, and replay
--
-- Key Features:
-- - Prevents duplicate processing via webhook_id uniqueness
-- - Stores full webhook payload as JSONB for debugging/replay
-- - Tracks processing status and errors
-- - Enables webhook replay in case of failures
-- ==============================================================================

CREATE TABLE IF NOT EXISTS webhook_log (
    -- Primary key
    id SERIAL PRIMARY KEY,

    -- Webhook identification
    webhook_id VARCHAR(100) UNIQUE NOT NULL,
    topic VARCHAR(100) NOT NULL,

    -- Order reference
    shopify_order_id BIGINT,

    -- Full webhook payload (stored as JSONB for querying)
    payload JSONB NOT NULL,

    -- Processing status
    processed BOOLEAN DEFAULT FALSE,
    processed_at TIMESTAMP,
    error_message TEXT,

    -- Timestamps
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ==============================================================================
-- Comments (Database documentation)
-- ==============================================================================

COMMENT ON TABLE order_invoices IS 'Tracks Shopify orders and their corresponding Acumulus invoices/credit notes';
COMMENT ON COLUMN order_invoices.shopify_order_id IS 'Shopify order ID (unique identifier from Shopify)';
COMMENT ON COLUMN order_invoices.invoice_type IS 'Type of document: invoice (initial) or credit (refund/cancellation)';
COMMENT ON COLUMN order_invoices.parent_invoice_id IS 'For credit notes: references the original invoice ID';
COMMENT ON COLUMN order_invoices.vat_type IS 'VAT scenario: NL (21%), EU_B2C_OSS (destination VAT), EU_B2B (reverse charge), NON_EU (0% export)';
COMMENT ON COLUMN order_invoices.status IS 'Processing status: pending (not yet processed), invoiced (successfully created), failed (error occurred)';
COMMENT ON COLUMN order_invoices.retry_count IS 'Number of retry attempts for failed invoice creations';

COMMENT ON TABLE webhook_log IS 'Logs all incoming Shopify webhooks for idempotency and debugging';
COMMENT ON COLUMN webhook_log.webhook_id IS 'Unique webhook ID from X-Shopify-Webhook-Id header (prevents duplicates)';
COMMENT ON COLUMN webhook_log.topic IS 'Webhook topic: orders/paid, refunds/create, orders/cancelled';
COMMENT ON COLUMN webhook_log.payload IS 'Full webhook payload as JSONB (enables debugging and replay)';

-- ==============================================================================
-- Sample Queries (for documentation)
-- ==============================================================================

-- Find all failed invoices that need retry
-- SELECT * FROM order_invoices WHERE status = 'failed' AND retry_count < 3;

-- Check if webhook has been processed (idempotency check)
-- SELECT processed FROM webhook_log WHERE webhook_id = 'abc123';

-- Get invoice for a specific Shopify order
-- SELECT * FROM order_invoices WHERE shopify_order_id = 5765432123 AND invoice_type = 'invoice';

-- Get all credit notes for an order
-- SELECT * FROM order_invoices WHERE shopify_order_id = 5765432123 AND invoice_type = 'credit';

-- Daily reconciliation: orders with invoices vs without
-- SELECT COUNT(*) as total_orders,
--        SUM(CASE WHEN status = 'invoiced' THEN 1 ELSE 0 END) as invoiced,
--        SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) as failed
-- FROM order_invoices
-- WHERE created_at >= CURRENT_DATE;

-- ==============================================================================
-- Migration Complete
-- ==============================================================================
