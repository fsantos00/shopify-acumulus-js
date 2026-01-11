-- Migration: Add email tracking columns for invoice-on-shipment feature
-- Run: docker-compose exec db psql -U postgres -d shopify_acumulus -f migrations/003_add_email_tracking.sql

-- Add token column (Acumulus returns this for PDF/email operations)
ALTER TABLE order_invoices
ADD COLUMN IF NOT EXISTS acumulus_token VARCHAR(255);

-- Add email tracking columns
ALTER TABLE order_invoices
ADD COLUMN IF NOT EXISTS email_sent BOOLEAN DEFAULT FALSE;

ALTER TABLE order_invoices
ADD COLUMN IF NOT EXISTS email_sent_at TIMESTAMP;

-- Add comments for documentation
COMMENT ON COLUMN order_invoices.acumulus_token IS 'Token from Acumulus API for PDF download and email sending';
COMMENT ON COLUMN order_invoices.email_sent IS 'Whether invoice email has been sent to customer';
COMMENT ON COLUMN order_invoices.email_sent_at IS 'Timestamp when invoice email was sent';

-- Add index for querying unsent emails (for retry script)
CREATE INDEX IF NOT EXISTS idx_order_invoices_email_pending
ON order_invoices (email_sent, status)
WHERE email_sent = FALSE AND status = 'invoiced';
