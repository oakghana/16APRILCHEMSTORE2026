-- Digital Requisition & Issuance Workflow Tables
-- This migration creates tables for the chemical requisition and issuance workflow

-- Chemical Requisitions - main requisition requests (Stores Form No. 6)
CREATE TABLE IF NOT EXISTS chemical_requisitions (
  id BIGSERIAL PRIMARY KEY,
  requisition_number TEXT NOT NULL UNIQUE, -- QC No. format
  location_id INTEGER NOT NULL REFERENCES qcc_locations(id),
  department TEXT NOT NULL,
  requested_by INTEGER NOT NULL REFERENCES qcc_users(id),
  requested_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Approval workflow
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN (
    'pending',           -- Waiting for approval
    'approved',          -- Approved by manager/executive
    'rejected',          -- Rejected
    'ready_for_issue',   -- Approved and ready for storekeeper
    'issued',            -- Storekeeper has issued
    'received',          -- Receiver confirmed receipt
    'cancelled'          -- Cancelled
  )),
  
  -- Approvals (varies by location type)
  regional_manager_id INTEGER REFERENCES qcc_users(id),
  regional_manager_approved_at TIMESTAMP WITH TIME ZONE,
  regional_manager_remarks TEXT,
  
  executive_id INTEGER REFERENCES qcc_users(id),
  executive_approved_at TIMESTAMP WITH TIME ZONE,
  executive_remarks TEXT,
  
  account_head_id INTEGER REFERENCES qcc_users(id),
  account_head_approved_at TIMESTAMP WITH TIME ZONE,
  account_head_remarks TEXT,
  
  -- For immediate use or another store
  purpose TEXT DEFAULT 'immediate_use' CHECK (purpose IN ('immediate_use', 'another_store')),
  target_store_id INTEGER REFERENCES qcc_locations(id),
  
  -- Officer details
  officer_name TEXT,
  officer_rank TEXT,
  officer_signature TEXT,
  
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Requisition Items - individual items in a requisition
CREATE TABLE IF NOT EXISTS requisition_items (
  id BIGSERIAL PRIMARY KEY,
  requisition_id BIGINT NOT NULL REFERENCES chemical_requisitions(id) ON DELETE CASCADE,
  item_number INTEGER NOT NULL,
  chemical_id INTEGER NOT NULL REFERENCES chemicals(id),
  stock_on_hand NUMERIC(12,2), -- Current stock at time of request
  quantity_words TEXT, -- Quantity in words
  quantity_figures NUMERIC(12,2) NOT NULL, -- Quantity in figures
  works_order_no TEXT,
  description TEXT,
  
  -- Issuance details (filled by storekeeper)
  quantity_issued NUMERIC(12,2),
  unit_rate NUMERIC(12,2),
  amount_ghc NUMERIC(12,2),
  amount_gp NUMERIC(12,2),
  ledger_folio TEXT,
  batch_number TEXT,
  
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Store Issue Vouchers - generated when requisition is issued (Store Form 4)
CREATE TABLE IF NOT EXISTS store_issue_vouchers_new (
  id BIGSERIAL PRIMARY KEY,
  voucher_number TEXT NOT NULL UNIQUE, -- QCC SL No. format
  requisition_id BIGINT NOT NULL REFERENCES chemical_requisitions(id),
  location_id INTEGER NOT NULL REFERENCES qcc_locations(id),
  department TEXT NOT NULL,
  station TEXT,
  
  issue_to TEXT NOT NULL,
  issued_by INTEGER NOT NULL REFERENCES qcc_users(id),
  issued_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  -- Totals
  total_amount_ghc NUMERIC(12,2) DEFAULT 0,
  total_amount_gp NUMERIC(12,2) DEFAULT 0,
  
  -- Signatures
  storekeeper_signature TEXT,
  storekeeper_signed_at TIMESTAMP WITH TIME ZONE,
  supervising_officer_id INTEGER REFERENCES qcc_users(id),
  supervising_officer_signature TEXT,
  supervising_officer_signed_at TIMESTAMP WITH TIME ZONE,
  
  -- Receiver confirmation
  received_by INTEGER REFERENCES qcc_users(id),
  received_at TIMESTAMP WITH TIME ZONE,
  receiver_signature TEXT,
  receiver_title TEXT,
  
  -- Stock deduction happens only after receiver confirmation
  stock_deducted BOOLEAN DEFAULT FALSE,
  stock_deducted_at TIMESTAMP WITH TIME ZONE,
  
  pdf_url TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Approval Queue - tracks pending approvals for dashboard
CREATE TABLE IF NOT EXISTS approval_queue (
  id BIGSERIAL PRIMARY KEY,
  requisition_id BIGINT NOT NULL REFERENCES chemical_requisitions(id) ON DELETE CASCADE,
  approver_id INTEGER NOT NULL REFERENCES qcc_users(id),
  approval_type TEXT NOT NULL CHECK (approval_type IN ('regional_manager', 'executive', 'account_head')),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  actioned_at TIMESTAMP WITH TIME ZONE,
  UNIQUE(requisition_id, approval_type)
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_requisitions_location ON chemical_requisitions(location_id);
CREATE INDEX IF NOT EXISTS idx_requisitions_status ON chemical_requisitions(status);
CREATE INDEX IF NOT EXISTS idx_requisitions_requested_by ON chemical_requisitions(requested_by);
CREATE INDEX IF NOT EXISTS idx_requisition_items_requisition ON requisition_items(requisition_id);
CREATE INDEX IF NOT EXISTS idx_vouchers_requisition ON store_issue_vouchers_new(requisition_id);
CREATE INDEX IF NOT EXISTS idx_vouchers_location ON store_issue_vouchers_new(location_id);
CREATE INDEX IF NOT EXISTS idx_approval_queue_approver ON approval_queue(approver_id, status);

-- Enable RLS
ALTER TABLE chemical_requisitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE requisition_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_issue_vouchers_new ENABLE ROW LEVEL SECURITY;
ALTER TABLE approval_queue ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "requisitions_read" ON chemical_requisitions FOR SELECT TO authenticated USING (true);
CREATE POLICY "requisitions_insert" ON chemical_requisitions FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "requisitions_update" ON chemical_requisitions FOR UPDATE TO authenticated USING (true);

CREATE POLICY "requisition_items_read" ON requisition_items FOR SELECT TO authenticated USING (true);
CREATE POLICY "requisition_items_insert" ON requisition_items FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "requisition_items_update" ON requisition_items FOR UPDATE TO authenticated USING (true);

CREATE POLICY "vouchers_read" ON store_issue_vouchers_new FOR SELECT TO authenticated USING (true);
CREATE POLICY "vouchers_insert" ON store_issue_vouchers_new FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "vouchers_update" ON store_issue_vouchers_new FOR UPDATE TO authenticated USING (true);

CREATE POLICY "approval_queue_read" ON approval_queue FOR SELECT TO authenticated USING (true);
CREATE POLICY "approval_queue_insert" ON approval_queue FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "approval_queue_update" ON approval_queue FOR UPDATE TO authenticated USING (true);

-- Function to generate requisition number
CREATE OR REPLACE FUNCTION generate_requisition_number()
RETURNS TEXT AS $$
DECLARE
  next_num INTEGER;
BEGIN
  SELECT COALESCE(MAX(CAST(SUBSTRING(requisition_number FROM 4) AS INTEGER)), 0) + 1
  INTO next_num
  FROM chemical_requisitions;
  RETURN 'QC-' || LPAD(next_num::TEXT, 7, '0');
END;
$$ LANGUAGE plpgsql;

-- Function to generate voucher number
CREATE OR REPLACE FUNCTION generate_voucher_number()
RETURNS TEXT AS $$
DECLARE
  next_num INTEGER;
BEGIN
  SELECT COALESCE(MAX(CAST(SUBSTRING(voucher_number FROM 8) AS INTEGER)), 0) + 1
  INTO next_num
  FROM store_issue_vouchers_new;
  RETURN 'QCC-SL-' || LPAD(next_num::TEXT, 7, '0');
END;
$$ LANGUAGE plpgsql;
