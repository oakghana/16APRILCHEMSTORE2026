-- Check user status and sync is_deactivated with status field
-- File: scripts/fix-user-status-consistency.sql

-- 1. Check current status of exe@qccgh.com
SELECT id, email, full_name, status, is_deactivated, deactivated_at, created_at, updated_at 
FROM qcc_users 
WHERE email = 'exe@qccgh.com' OR email LIKE '%exec%';

-- 2. Update all users where is_deactivated doesn't match status
UPDATE qcc_users 
SET status = 'inactive'
WHERE is_deactivated = true AND status != 'inactive';

-- 3. Update all users where status is null to 'active' (assuming they should be active)
UPDATE qcc_users 
SET status = 'active'
WHERE status IS NULL;

-- 4. Ensure exe@qccgh.com is set to active with proper role
UPDATE qcc_users 
SET 
  status = 'active',
  is_deactivated = false,
  deactivated_at = NULL,
  last_login = CURRENT_TIMESTAMP
WHERE email = 'exe@qccgh.com';

-- 5. Verify the fix
SELECT id, email, full_name, status, is_deactivated, role_id, user_roles.name as role_name
FROM qcc_users
LEFT JOIN user_roles ON qcc_users.role_id = user_roles.id
WHERE email = 'exe@qccgh.com';

-- 6. Check all inspectors and their status
SELECT id, email, full_name, status, is_deactivated, user_roles.name as role_name
FROM qcc_users
LEFT JOIN user_roles ON qcc_users.role_id = user_roles.id
WHERE user_roles.name LIKE '%Audit%' OR user_roles.name LIKE '%Procurement%' OR user_roles.name LIKE '%Security%'
ORDER BY user_roles.name, email;

-- 7. Ensure all active inspectors have proper status
UPDATE qcc_users 
SET status = 'active', is_deactivated = false, deactivated_at = NULL
WHERE role_id IN (
  SELECT id FROM user_roles 
  WHERE name LIKE '%Inspector%' OR name LIKE '%Audit%'
)
AND status != 'active';
