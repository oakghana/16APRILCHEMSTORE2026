-- Create chemical_preparation_info table to store preparation instructions
CREATE TABLE IF NOT EXISTS chemical_preparation_info (
  id BIGSERIAL PRIMARY KEY,
  chemical_id INTEGER NOT NULL REFERENCES chemicals(id),
  batch_number VARCHAR(100),
  preparation_instructions TEXT NOT NULL,
  storage_instructions TEXT,
  safety_notes TEXT,
  evidence_image_url VARCHAR(500),
  created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
);

-- Create index on chemical_id and batch_number for faster lookups
CREATE INDEX IF NOT EXISTS idx_prep_info_chemical_batch 
ON chemical_preparation_info(chemical_id, batch_number);

-- Enable RLS
ALTER TABLE chemical_preparation_info ENABLE ROW LEVEL SECURITY;

-- Create RLS policy to allow all authenticated users to read
CREATE POLICY "prep_info_read" 
ON chemical_preparation_info 
FOR SELECT 
TO authenticated 
USING (true);

-- Create RLS policy to allow authenticated users to insert
CREATE POLICY "prep_info_insert" 
ON chemical_preparation_info 
FOR INSERT 
TO authenticated 
WITH CHECK (true);

-- Create RLS policy to allow updates
CREATE POLICY "prep_info_update" 
ON chemical_preparation_info 
FOR UPDATE 
TO authenticated 
USING (true);
