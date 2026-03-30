-- Create departments table for managing organizational departments
-- This table stores the list of departments that can be assigned to users

CREATE TABLE IF NOT EXISTS departments (
  id SERIAL PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  description TEXT,
  is_active BOOLEAN DEFAULT true,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Create index for faster lookups
CREATE INDEX IF NOT EXISTS idx_departments_name ON departments(name);
CREATE INDEX IF NOT EXISTS idx_departments_active ON departments(is_active);

-- Insert common departments if table is empty
INSERT INTO departments (name, description, is_active) 
SELECT * FROM (VALUES
  ('ACCOUNTS', 'Finance and Accounts Department', true),
  ('ITD', 'Information Technology Department', true),
  ('OPERATIONS', 'Operations Department', true),
  ('HR', 'Human Resources Department', true),
  ('PROCUREMENT', 'Procurement and Purchasing Department', true),
  ('ADMIN', 'Administration Department', true),
  ('STORES', 'Central Stores Department', true),
  ('LEGAL', 'Legal Affairs Department', true),
  ('AUDIT', 'Internal Audit Department', true),
  ('MARKETING', 'Marketing and Sales Department', true)
) AS v(name, description, is_active)
WHERE NOT EXISTS (SELECT 1 FROM departments LIMIT 1);

-- Add trigger for updated_at
CREATE OR REPLACE FUNCTION update_departments_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS departments_updated_at_trigger ON departments;
CREATE TRIGGER departments_updated_at_trigger
  BEFORE UPDATE ON departments
  FOR EACH ROW
  EXECUTE FUNCTION update_departments_updated_at();

-- Grant permissions
GRANT SELECT ON departments TO authenticated;
GRANT ALL ON departments TO service_role;
