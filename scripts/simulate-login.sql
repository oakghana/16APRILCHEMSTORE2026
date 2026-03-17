-- Login Simulation for ohemengappiah@qccgh.com
-- This script checks if the user exists and what their password_hash looks like

-- 1. Check if user exists
SELECT 
  id,
  email,
  full_name,
  status,
  password_hash,
  role_id,
  location_id
FROM qcc_users 
WHERE email = 'ohemengappiah@qccgh.com';

-- 2. Check user role
SELECT 
  u.id,
  u.email,
  u.full_name,
  r.name as role_name,
  r.permissions
FROM qcc_users u
LEFT JOIN user_roles r ON u.role_id = r.id
WHERE u.email = 'ohemengappiah@qccgh.com';

-- 3. Check user location
SELECT 
  u.id,
  u.email,
  l.name as location_name,
  l.type as location_type
FROM qcc_users u
LEFT JOIN qcc_locations l ON u.location_id = l.id
WHERE u.email = 'ohemengappiah@qccgh.com';
