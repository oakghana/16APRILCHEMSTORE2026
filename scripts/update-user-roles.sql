-- Update user_roles table: add "Head Office Head of Department", mark unused roles as inactive
BEGIN;

-- Insert "Head Office Head of Department" if it doesn't exist
INSERT INTO user_roles (name, description, active, created_at, updated_at)
VALUES ('Head Office Head of Department', 'Head of department at head office', true, NOW(), NOW())
ON CONFLICT(name) DO UPDATE SET active = true, updated_at = NOW();

-- Mark old/unwanted roles as inactive
UPDATE user_roles SET active = false, updated_at = NOW() WHERE name IN (
  'Research Lab Staff',
  'Security Role',
  'District Officer',
  'Security Inspector',
  'Procurement Inspector',
  'Staff',
  'District Staff',
  'Regional Staff',
  'Head Office Staff'
) AND active = true;

-- Ensure core roles remain active
UPDATE user_roles SET active = true, updated_at = NOW() WHERE name IN (
  'Admin',
  'Head Office Executive',
  'Head Office Authority',
  'Regional Manager',
  'Officer in Charge',
  'Central Storekeeper',
  'Head Office Central Stores Keeper',
  'Head Office Account Head',
  'Head Office Head of Department'
);

COMMIT;
