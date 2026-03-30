-- Populate departments table with standard departments
-- The table already exists with the correct schema

-- Insert common departments if not already present (using ON CONFLICT to skip duplicates)
INSERT INTO departments (name, description, code, status) 
VALUES
  ('ACCOUNTS', 'Finance and Accounts Department', 'ACC', 'active'),
  ('ITD', 'Information Technology Department', 'IT', 'active'),
  ('OPERATIONS', 'Operations Department', 'OPS', 'active'),
  ('HR', 'Human Resources Department', 'HR', 'active'),
  ('PROCUREMENT', 'Procurement and Purchasing Department', 'PROC', 'active'),
  ('ADMIN', 'Administration Department', 'ADMIN', 'active'),
  ('STORES', 'Central Stores Department', 'STORES', 'active'),
  ('LEGAL', 'Legal Affairs Department', 'LEGAL', 'active'),
  ('AUDIT', 'Internal Audit Department', 'AUDIT', 'active'),
  ('MARKETING', 'Marketing and Sales Department', 'MKT', 'active')
ON CONFLICT (code) DO NOTHING;
