-- Add chemical assignments for staff users to fix empty assignment data
INSERT INTO chemical_assignments (user_id, chemical_id, assigned_by, assigned_date, active)
SELECT 
  u.id as user_id,
  c.id as chemical_id,
  1 as assigned_by, -- Assuming admin user ID is 1
  CURRENT_DATE as assigned_date,
  true as active
FROM qcc_users u
CROSS JOIN chemicals c
WHERE u.user_roles_id IN (
  SELECT id FROM qcc_user_roles WHERE name LIKE '%Staff%'
)
AND NOT EXISTS (
  SELECT 1 FROM chemical_assignments ca 
  WHERE ca.user_id = u.id AND ca.chemical_id = c.id
);

-- Add recommended stock levels columns to chemicals table if they don't exist
ALTER TABLE chemicals 
ADD COLUMN IF NOT EXISTS recommended_min_stock INTEGER,
ADD COLUMN IF NOT EXISTS recommended_max_stock INTEGER,
ADD COLUMN IF NOT EXISTS unit_weight DECIMAL(10,2);
