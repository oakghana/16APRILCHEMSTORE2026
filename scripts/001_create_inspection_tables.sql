-- Create inspection_requests table
CREATE TABLE IF NOT EXISTS inspection_requests (
  id SERIAL PRIMARY KEY,
  created_by INTEGER REFERENCES auth.users(id),
  created_by_role VARCHAR(100),
  initiated_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  storekeeper_presence_verified BOOLEAN DEFAULT FALSE,
  storekeeper_verified_at TIMESTAMP,
  storekeeper_id INTEGER REFERENCES auth.users(id),
  status VARCHAR(50) DEFAULT 'Pending - Awaiting Physical',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create chemical_batch_inspections table
CREATE TABLE IF NOT EXISTS chemical_batch_inspections (
  id SERIAL PRIMARY KEY,
  inspection_request_id INTEGER REFERENCES inspection_requests(id) ON DELETE CASCADE,
  batch_id INTEGER,
  locked_at TIMESTAMP,
  locked_by INTEGER REFERENCES auth.users(id),
  status VARCHAR(100) DEFAULT 'Pending Physical',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create inspection_entries table
CREATE TABLE IF NOT EXISTS inspection_entries (
  id SERIAL PRIMARY KEY,
  inspection_id INTEGER REFERENCES chemical_batch_inspections(id) ON DELETE CASCADE,
  department VARCHAR(50),
  inspector_id INTEGER REFERENCES auth.users(id),
  physical_count NUMERIC(15, 2),
  system_stock NUMERIC(15, 2),
  discrepancy_notes TEXT,
  photos JSONB,
  variance_status VARCHAR(50),
  submitted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create inspection_confirmations table
CREATE TABLE IF NOT EXISTS inspection_confirmations (
  id SERIAL PRIMARY KEY,
  inspection_id INTEGER REFERENCES chemical_batch_inspections(id) ON DELETE CASCADE,
  approver_role VARCHAR(100),
  approver_id INTEGER REFERENCES auth.users(id),
  confirmation_status VARCHAR(50) DEFAULT 'Pending',
  confirmed_at TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS idx_inspection_requests_status ON inspection_requests(status);
CREATE INDEX IF NOT EXISTS idx_inspection_requests_created_by ON inspection_requests(created_by);
CREATE INDEX IF NOT EXISTS idx_chemical_batch_inspections_status ON chemical_batch_inspections(status);
CREATE INDEX IF NOT EXISTS idx_inspection_entries_department ON inspection_entries(department);
CREATE INDEX IF NOT EXISTS idx_inspection_confirmations_inspection_id ON inspection_confirmations(inspection_id);
