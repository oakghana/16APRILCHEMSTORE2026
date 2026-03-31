-- Drop the existing check constraint on inspection_confirmations
ALTER TABLE inspection_confirmations 
DROP CONSTRAINT IF EXISTS inspection_confirmations_department_check;

-- Add a new check constraint that allows all four inspection department values
ALTER TABLE inspection_confirmations
ADD CONSTRAINT inspection_confirmations_department_check 
CHECK (department IN ('Audit', 'Procurement', 'Security', 'User Department'));
