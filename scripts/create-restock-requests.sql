-- Create stock_restock_requests table for location restocking
CREATE TABLE IF NOT EXISTS stock_restock_requests (
  id SERIAL PRIMARY KEY,
  -- Requesting Location
  requesting_location_id INTEGER REFERENCES qcc_locations(id),
  requesting_officer_id INTEGER REFERENCES qcc_users(id),
  requesting_officer_role VARCHAR(50),
  
  -- Chemical Details
  chemical_id INTEGER REFERENCES chemicals(id),
  requested_quantity NUMERIC NOT NULL,
  measurement_unit VARCHAR(50),
  
  -- Approval Workflow
  status VARCHAR(50) DEFAULT 'pending', -- pending, zonal_approved, regional_approved, ho_approved, source_assigned, approved, rejected, completed
  
  -- Zonal Officer Approval (if applicable)
  zonal_officer_id INTEGER REFERENCES qcc_users(id),
  zonal_approved_at TIMESTAMP WITH TIME ZONE,
  zonal_status VARCHAR(50),
  zonal_notes TEXT,
  
  -- Regional Manager Approval
  regional_manager_id INTEGER REFERENCES qcc_users(id),
  regional_approved_at TIMESTAMP WITH TIME ZONE,
  regional_status VARCHAR(50),
  regional_notes TEXT,
  
  -- HO Executive Source Assignment
  ho_executive_id INTEGER REFERENCES qcc_users(id),
  source_location_id INTEGER REFERENCES qcc_locations(id),
  source_assigned_at TIMESTAMP WITH TIME ZONE,
  ho_status VARCHAR(50),
  ho_notes TEXT,
  
  -- Source Location Notification (for stock deduction)
  source_location_notified_at TIMESTAMP WITH TIME ZONE,
  
  -- Completion
  completed_at TIMESTAMP WITH TIME ZONE,
  rejection_reason TEXT,
  
  -- Metadata
  reason TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  
  CONSTRAINT valid_status CHECK (status IN ('pending', 'zonal_approved', 'regional_approved', 'ho_approved', 'source_assigned', 'approved', 'rejected', 'completed'))
);

-- Create indexes for faster queries
CREATE INDEX idx_restock_requests_requesting_location ON stock_restock_requests(requesting_location_id);
CREATE INDEX idx_restock_requests_requesting_officer ON stock_restock_requests(requesting_officer_id);
CREATE INDEX idx_restock_requests_chemical ON stock_restock_requests(chemical_id);
CREATE INDEX idx_restock_requests_status ON stock_restock_requests(status);
CREATE INDEX idx_restock_requests_source_location ON stock_restock_requests(source_location_id);
CREATE INDEX idx_restock_requests_regional_manager ON stock_restock_requests(regional_manager_id);
CREATE INDEX idx_restock_requests_ho_executive ON stock_restock_requests(ho_executive_id);
CREATE INDEX idx_restock_requests_created_at ON stock_restock_requests(created_at DESC);

-- Enable RLS
ALTER TABLE stock_restock_requests ENABLE ROW LEVEL SECURITY;

-- Create RLS policies
CREATE POLICY restock_requests_select_policy ON stock_restock_requests
  FOR SELECT
  USING (true);

CREATE POLICY restock_requests_insert_policy ON stock_restock_requests
  FOR INSERT
  WITH CHECK (true);

CREATE POLICY restock_requests_update_policy ON stock_restock_requests
  FOR UPDATE
  USING (true);
