-- Add missing updated_at column to stock_transfer_requests table
ALTER TABLE stock_transfer_requests 
ADD COLUMN updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;

-- Create index on updated_at for better query performance
CREATE INDEX idx_stock_transfer_requests_updated_at ON stock_transfer_requests(updated_at);

-- Add missing updated_at column to stock_restock_requests table (if not already present)
ALTER TABLE stock_restock_requests 
ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP;

-- Ensure all rows have updated_at value
UPDATE stock_transfer_requests SET updated_at = CURRENT_TIMESTAMP WHERE updated_at IS NULL;
UPDATE stock_restock_requests SET updated_at = CURRENT_TIMESTAMP WHERE updated_at IS NULL;
