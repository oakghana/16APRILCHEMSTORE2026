-- Merge "Head Office Authority" into "Head Office Executive"
-- Per user instruction: Head Office Authority and Head Office Executive are the same role.

-- Step 1: Ensure "Head Office Executive" exists and is active
INSERT INTO user_roles (name, description, active)
SELECT 'Head Office Executive', 'Head Office Executive — approves requisitions, regional transfers, and batch inspections at HO level.', true
WHERE NOT EXISTS (
  SELECT 1 FROM user_roles WHERE name = 'Head Office Executive'
);

-- Step 2: Re-assign any users currently on "Head Office Authority" to "Head Office Executive"
UPDATE qcc_users
SET role_id = (SELECT id FROM user_roles WHERE name = 'Head Office Executive' LIMIT 1)
WHERE role_id = (SELECT id FROM user_roles WHERE name = 'Head Office Authority' LIMIT 1);

-- Step 3: Deactivate "Head Office Authority" so it no longer appears in dropdowns
UPDATE user_roles
SET active = false
WHERE name = 'Head Office Authority';
