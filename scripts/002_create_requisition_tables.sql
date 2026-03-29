-- Supporting tables for requisition and issuance workflow
-- These tables extend the existing chemical_requisitions and inspection infrastructure

-- Create issuance_records table for tracking issued chemicals
CREATE TABLE IF NOT EXISTS issuance_records (
  id BIGSERIAL PRIMARY KEY,
  requisition_id BIGINT,
  issued_by_id INTEGER,
  issued_location_id INTEGER,
  issue_voucher_number VARCHAR(50) UNIQUE,
  ledger_folio VARCHAR(100),
  issued_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  total_amount NUMERIC(15, 2),
  status VARCHAR(50) DEFAULT 'Pending Confirmation',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create issuance_items table for items in each issuance
CREATE TABLE IF NOT EXISTS issuance_items (
  id BIGSERIAL PRIMARY KEY,
  issuance_id BIGINT REFERENCES issuance_records(id) ON DELETE CASCADE,
  chemical_id INTEGER,
  batch_number VARCHAR(100),
  quantity_issued NUMERIC(15, 2),
  unit_rate NUMERIC(15, 2),
  amount NUMERIC(15, 2),
  expiry_date DATE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create issuance_confirmations table for delivery confirmations
CREATE TABLE IF NOT EXISTS issuance_confirmations (
  id BIGSERIAL PRIMARY KEY,
  issuance_id BIGINT REFERENCES issuance_records(id) ON DELETE CASCADE,
  receiver_id INTEGER,
  confirmed_at TIMESTAMP,
  receiver_signature VARCHAR(500),
  delivery_location_id INTEGER,
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create approval_workflows table for tracking approval chain
CREATE TABLE IF NOT EXISTS approval_workflows (
  id BIGSERIAL PRIMARY KEY,
  requisition_id BIGINT,
  current_step INTEGER DEFAULT 1,
  current_approver_id INTEGER,
  current_approver_role VARCHAR(100),
  status VARCHAR(50) DEFAULT 'Pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create approval_history table for audit trail
CREATE TABLE IF NOT EXISTS approval_history (
  id BIGSERIAL PRIMARY KEY,
  workflow_id BIGINT REFERENCES approval_workflows(id) ON DELETE CASCADE,
  approver_id INTEGER,
  approver_role VARCHAR(100),
  step_number INTEGER,
  action VARCHAR(50),
  comments TEXT,
  approved_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create chemical_batch_inspections table for batch inspection workflow
CREATE TABLE IF NOT EXISTS chemical_batch_inspections (
  id BIGSERIAL PRIMARY KEY,
  inspection_request_id UUID,
  chemical_id INTEGER,
  batch_number VARCHAR(100),
  quantity_expected NUMERIC(15, 2),
  inspection_status VARCHAR(50) DEFAULT 'Pending',
  quality_rating INTEGER,
  remarks TEXT,
  inspected_by INTEGER,
  inspected_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_issuance_records_status ON issuance_records(status);
CREATE INDEX IF NOT EXISTS idx_issuance_records_requisition ON issuance_records(requisition_id);
CREATE INDEX IF NOT EXISTS idx_approval_workflows_status ON approval_workflows(status);
CREATE INDEX IF NOT EXISTS idx_approval_workflows_requisition ON approval_workflows(requisition_id);
CREATE INDEX IF NOT EXISTS idx_batch_inspections_request ON chemical_batch_inspections(inspection_request_id);
CREATE INDEX IF NOT EXISTS idx_batch_inspections_status ON chemical_batch_inspections(inspection_status);
