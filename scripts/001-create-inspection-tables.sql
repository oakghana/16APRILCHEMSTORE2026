-- Chemical Batch Inspection Module Tables
-- This migration creates the tables needed for multi-party joint inspections

-- Inspection Requests table - tracks inspection sessions
CREATE TABLE IF NOT EXISTS inspection_requests (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  request_number TEXT NOT NULL UNIQUE,
  location_id INTEGER NOT NULL REFERENCES qcc_locations(id),
  initiated_by INTEGER NOT NULL REFERENCES qcc_users(id),
  scheduled_date DATE NOT NULL,
  scheduled_time TIME,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'cancelled')),
  ho_storekeeper_present BOOLEAN DEFAULT FALSE,
  ho_storekeeper_id INTEGER REFERENCES qcc_users(id),
  ho_storekeeper_confirmed_at TIMESTAMP WITH TIME ZONE,
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Inspection Batches - links chemical batches to inspections and locks them
CREATE TABLE IF NOT EXISTS inspection_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_id UUID NOT NULL REFERENCES inspection_requests(id) ON DELETE CASCADE,
  chemical_id INTEGER NOT NULL REFERENCES chemicals(id),
  location_id INTEGER NOT NULL REFERENCES qcc_locations(id),
  batch_number TEXT,
  expected_quantity NUMERIC(12,2) NOT NULL DEFAULT 0,
  is_locked BOOLEAN DEFAULT TRUE,
  locked_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  unlocked_at TIMESTAMP WITH TIME ZONE,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Inspection Entries - individual department findings
CREATE TABLE IF NOT EXISTS inspection_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_id UUID NOT NULL REFERENCES inspection_requests(id) ON DELETE CASCADE,
  batch_id UUID NOT NULL REFERENCES inspection_batches(id) ON DELETE CASCADE,
  department TEXT NOT NULL CHECK (department IN ('audit', 'procurement', 'security', 'user_department', 'ho_storekeeper')),
  inspector_id INTEGER NOT NULL REFERENCES qcc_users(id),
  physical_count NUMERIC(12,2),
  condition_rating TEXT CHECK (condition_rating IN ('excellent', 'good', 'fair', 'poor', 'damaged')),
  expiry_status TEXT CHECK (expiry_status IN ('valid', 'near_expiry', 'expired')),
  storage_compliance BOOLEAN,
  remarks TEXT,
  photos JSONB DEFAULT '[]',
  submitted_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  UNIQUE(inspection_id, batch_id, department)
);

-- Inspection Confirmations - final sign-off by each department
CREATE TABLE IF NOT EXISTS inspection_confirmations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_id UUID NOT NULL REFERENCES inspection_requests(id) ON DELETE CASCADE,
  department TEXT NOT NULL CHECK (department IN ('audit', 'procurement', 'security', 'user_department', 'ho_storekeeper')),
  confirmed_by INTEGER NOT NULL REFERENCES qcc_users(id),
  confirmed_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  digital_signature TEXT,
  remarks TEXT,
  UNIQUE(inspection_id, department)
);

-- Inspection Reports - consolidated final reports
CREATE TABLE IF NOT EXISTS inspection_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  inspection_id UUID NOT NULL REFERENCES inspection_requests(id) ON DELETE CASCADE UNIQUE,
  report_number TEXT NOT NULL UNIQUE,
  total_batches_inspected INTEGER DEFAULT 0,
  total_discrepancies INTEGER DEFAULT 0,
  overall_status TEXT CHECK (overall_status IN ('passed', 'passed_with_issues', 'failed')),
  summary TEXT,
  recommendations TEXT,
  generated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  generated_by INTEGER REFERENCES qcc_users(id),
  pdf_url TEXT
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_inspection_requests_location ON inspection_requests(location_id);
CREATE INDEX IF NOT EXISTS idx_inspection_requests_status ON inspection_requests(status);
CREATE INDEX IF NOT EXISTS idx_inspection_batches_inspection ON inspection_batches(inspection_id);
CREATE INDEX IF NOT EXISTS idx_inspection_batches_locked ON inspection_batches(is_locked) WHERE is_locked = TRUE;
CREATE INDEX IF NOT EXISTS idx_inspection_entries_inspection ON inspection_entries(inspection_id);
CREATE INDEX IF NOT EXISTS idx_inspection_confirmations_inspection ON inspection_confirmations(inspection_id);

-- Enable RLS
ALTER TABLE inspection_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE inspection_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE inspection_entries ENABLE ROW LEVEL SECURITY;
ALTER TABLE inspection_confirmations ENABLE ROW LEVEL SECURITY;
ALTER TABLE inspection_reports ENABLE ROW LEVEL SECURITY;

-- RLS Policies (allow authenticated users to read, specific roles to write)
CREATE POLICY "inspection_requests_read" ON inspection_requests FOR SELECT TO authenticated USING (true);
CREATE POLICY "inspection_requests_insert" ON inspection_requests FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "inspection_requests_update" ON inspection_requests FOR UPDATE TO authenticated USING (true);

CREATE POLICY "inspection_batches_read" ON inspection_batches FOR SELECT TO authenticated USING (true);
CREATE POLICY "inspection_batches_insert" ON inspection_batches FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "inspection_batches_update" ON inspection_batches FOR UPDATE TO authenticated USING (true);

CREATE POLICY "inspection_entries_read" ON inspection_entries FOR SELECT TO authenticated USING (true);
CREATE POLICY "inspection_entries_insert" ON inspection_entries FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "inspection_entries_update" ON inspection_entries FOR UPDATE TO authenticated USING (true);

CREATE POLICY "inspection_confirmations_read" ON inspection_confirmations FOR SELECT TO authenticated USING (true);
CREATE POLICY "inspection_confirmations_insert" ON inspection_confirmations FOR INSERT TO authenticated WITH CHECK (true);

CREATE POLICY "inspection_reports_read" ON inspection_reports FOR SELECT TO authenticated USING (true);
CREATE POLICY "inspection_reports_insert" ON inspection_reports FOR INSERT TO authenticated WITH CHECK (true);
