-- Debug script to check restock requests
-- Run this to see what restock requests exist and their RM assignments

-- 1. Check how many Regional Managers exist
SELECT id, full_name, role_id FROM qcc_users WHERE is_deactivated = false ORDER BY id LIMIT 20;

-- 2. Check the Regional Manager role ID
SELECT id, name FROM user_roles WHERE name ILIKE '%regional manager%';

-- 3. Check all restock requests
SELECT id, chemical_id, requesting_officer_id, requesting_location_id, regional_manager_id, regional_status, status, created_at FROM stock_restock_requests ORDER BY created_at DESC LIMIT 20;

-- 4. Check if there are any pending restock requests with a regional_manager_id set
SELECT id, regional_manager_id, regional_status FROM stock_restock_requests WHERE regional_status = 'pending' AND regional_manager_id IS NOT NULL;
