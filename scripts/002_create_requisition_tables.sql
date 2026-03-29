-- Create chemical_requisitions table
CREATE TABLE IF NOT EXISTS chemical_requisitions (
  id SERIAL PRIMARY KEY,
  requisition_number VARCHAR(50) UNIQUE,
  requester_id INTEGER REFERENCES auth.users(id),
  requester_location_id INTEGER REFERENCES qcc_locations(id),
  department VARCHAR(100),
  purpose TEXT,
  requisition_date DATE DEFAULT CURRENT_DATE,
  status VARCHAR(50) DEFAULT 'Draft',
  approval_workflow_id INTEGER,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create requisition_items table
CREATE TABLE IF NOT EXISTS requisition_items (
  id SERIAL PRIMARY KEY,
  requisition_id INTEGER REFERENCES chemical_requisitions(id) ON DELETE CASCADE,
  item_number INTEGER,
  chemical_id INTEGER REFERENCES chemicals(id),
  stock_on_hand NUMERIC(15, 2),
  quantity_required NUMERIC(15, 2),
  quantity_issued NUMERIC(15, 2) DEFAULT 0,
  description TEXT,
  works_order_number VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create issuance_records table
CREATE TABLE IF NOT EXISTS issuance_records (
  id SERIAL PRIMARY KEY,
  requisition_id INTEGER REFERENCES chemical_requisitions(id),
  issued_by_id INTEGER REFERENCES auth.users(id),
  issued_location_id INTEGER REFERENCES qcc_locations(id),
  issue_voucher_number VARCHAR(50) UNIQUE,
  ledger_folio VARCHAR(100),
  issued_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  total_amount NUMERIC(15, 2),
  status VARCHAR(50) DEFAULT 'Pending Confirmation',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create issuance_items table
CREATE TABLE IF NOT EXISTS issuance_items (
  id SERIAL PRIMARY KEY,
  issuance_id INTEGER REFERENCES issuance_records(id) ON DELETE CASCADE,
  chemical_id INTEGER REFERENCES chemicals(id),
  batch_number VARCHAR(100),
  quantity_issued NUMERIC(15, 2),
  unit_rate NUMERIC(15, 2),
  amount NUMERIC(15, 2),
  expiry_date DATE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create issuance_confirmations table
CREATE TABLE IF NOT EXISTS issuance_confirmations (
  id SERIAL PRIMARY KEY,
  issuance_id INTEGER REFERENCES issuance_records(id) ON DELETE CASCADE,
  receiver_id INTEGER REFERENCES auth.users(id),
  confirmed_at TIMESTAMP,
  receiver_signature VARCHAR(500),
  delivery_location_id INTEGER REFERENCES qcc_locations(id),
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create approval_workflows table
CREATE TABLE IF NOT EXISTS approval_workflows (
  id SERIAL PRIMARY KEY,
  requisition_id INTEGER REFERENCES chemical_requisitions(id),
  current_step INTEGER DEFAULT 1,
  current_approver_id INTEGER REFERENCES auth.users(id),
  current_approver_role VARCHAR(100),
  status VARCHAR(50) DEFAULT 'Pending',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create approval_history table
CREATE TABLE IF NOT EXISTS approval_history (
  id SERIAL PRIMARY KEY,
  workflow_id INTEGER REFERENCES approval_workflows(id),
  approver_id INTEGER REFERENCES auth.users(id),
  approver_role VARCHAR(100),
  step_number INTEGER,
  action VARCHAR(50),
  comments TEXT,
  approved_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes
CREATE INDEX IF NOT EXISTS idx_requisitions_status ON chemical_requisitions(status);
CREATE INDEX IF NOT EXISTS idx_requisitions_requester ON chemical_requisitions(requester_id);
CREATE INDEX IF NOT EXISTS idx_requisitions_number ON chemical_requisitions(requisition_number);
CREATE INDEX IF NOT EXISTS idx_issuance_status ON issuance_records(status);
CREATE INDEX IF NOT EXISTS idx_issuance_requisition ON issuance_records(requisition_id);
CREATE INDEX IF NOT EXISTS idx_approval_workflow_status ON approval_workflows(status);
