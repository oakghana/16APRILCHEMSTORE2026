-- Create location_stock_logs table to track all stock movements
CREATE TABLE IF NOT EXISTS location_stock_logs (
  id BIGINT PRIMARY KEY GENERATED ALWAYS AS IDENTITY,
  chemical_id INTEGER NOT NULL REFERENCES chemicals(id),
  location_id INTEGER NOT NULL REFERENCES qcc_locations(id),
  change_type VARCHAR(50) NOT NULL, -- 'allocation', 'issuance', 'receipt', 'transfer', 'return', 'adjustment'
  quantity_change NUMERIC NOT NULL, -- Positive for receipt/return, Negative for issuance/allocation
  opening_stock NUMERIC,
  closing_stock NUMERIC,
  transaction_reference VARCHAR(100), -- requisition_id, issuance_id, etc.
  transaction_type_id BIGINT, -- Reference to the actual transaction
  approval_status VARCHAR(50) DEFAULT 'not_required', -- 'not_required', 'pending', 'approved', 'rejected'
  approval_required_by VARCHAR(100),
  created_by INTEGER REFERENCES qcc_users(id),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

CREATE INDEX idx_location_stock_logs_chemical_location ON location_stock_logs(chemical_id, location_id);
CREATE INDEX idx_location_stock_logs_created_at ON location_stock_logs(created_at DESC);
CREATE INDEX idx_location_stock_logs_transaction_ref ON location_stock_logs(transaction_reference);

-- Enable RLS
ALTER TABLE location_stock_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY location_stock_logs_read ON location_stock_logs
  FOR SELECT USING (TRUE);

CREATE POLICY location_stock_logs_insert ON location_stock_logs
  FOR INSERT WITH CHECK (TRUE);

CREATE POLICY location_stock_logs_update ON location_stock_logs
  FOR UPDATE USING (TRUE) WITH CHECK (TRUE);
