-- Fix the missing used_at column in user_otps table
ALTER TABLE user_otps ADD COLUMN IF NOT EXISTS used_at TIMESTAMPTZ;

-- Fix the relationship issue by ensuring proper foreign key exists
-- The issue is that chemical_receipts.received_by should reference qcc_users.id
ALTER TABLE chemical_receipts 
DROP CONSTRAINT IF EXISTS chemical_receipts_received_by_fkey;

ALTER TABLE chemical_receipts 
ADD CONSTRAINT chemical_receipts_received_by_fkey 
FOREIGN KEY (received_by) REFERENCES qcc_users(id);

-- Update measurement units to be more specific
UPDATE unit_types SET name = 'ml' WHERE name LIKE '%milliliter%' OR name LIKE '%ml%';
UPDATE unit_types SET name = 'l' WHERE name LIKE '%liter%' OR name LIKE '%litre%' OR name = 'L';
UPDATE unit_types SET name = 'kg' WHERE name LIKE '%kilogram%' OR name LIKE '%kg%';
UPDATE unit_types SET name = 'g' WHERE name LIKE '%gram%' OR name = 'grams';

-- Insert specific measurement units if they don't exist
INSERT INTO unit_types (name, description) VALUES 
('ml', 'Milliliters'),
('l', 'Liters'), 
('kg', 'Kilograms'),
('g', 'Grams')
ON CONFLICT (name) DO NOTHING;

-- Update container types to be more specific
UPDATE container_types SET name = 'bottles' WHERE name LIKE '%bottle%';
UPDATE container_types SET name = 'canisters' WHERE name LIKE '%canister%' OR name LIKE '%can%';
UPDATE container_types SET name = 'pcs' WHERE name LIKE '%piece%' OR name LIKE '%pcs%';

-- Insert specific container types if they don't exist
INSERT INTO container_types (name, description) VALUES 
('bottles', 'Bottles'),
('canisters', 'Canisters'),
('pcs', 'Pieces'),
('drums', 'Drums'),
('bags', 'Bags'),
('boxes', 'Boxes')
ON CONFLICT (name) DO NOTHING;
