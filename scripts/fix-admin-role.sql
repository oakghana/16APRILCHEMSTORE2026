-- Fix Admin Role - Enable All Permissions
BEGIN TRANSACTION;

-- Check current admin role
SELECT id, name, permissions 
FROM user_roles 
WHERE id = 1 OR name = 'Admin';

-- Update admin permissions - set all to true
UPDATE user_roles 
SET permissions = jsonb_set(
  permissions,
  '{}',
  '{
    "tab_roles": true,
    "tab_users": true,
    "tab_backup": true,
    "view_usage": true,
    "audit_trail": true,
    "tab_regions": true,
    "tab_reports": true,
    "manage_roles": true,
    "manage_stock": true,
    "manage_users": true,
    "tab_issuance": true,
    "view_reports": true,
    "system_backup": true,
    "tab_analytics": true,
    "tab_approvals": true,
    "tab_chemicals": true,
    "tab_inventory": true,
    "tab_locations": true,
    "tab_suppliers": true,
    "tab_transfers": true,
    "manage_regions": true,
    "monitor_system": true,
    "tab_expiration": true,
    "transfer_stock": true,
    "view_analytics": true,
    "view_inventory": true,
    "admin_dashboard": true,
    "issue_chemicals": true,
    "send_broadcasts": true,
    "tab_allocations": true,
    "approve_requests": true,
    "manage_chemicals": true,
    "manage_locations": true,
    "manage_suppliers": true,
    "tab_requisitions": true,
    "confirm_issuances": true,
    "receive_chemicals": true,
    "tab_confirmations": true,
    "create_inspections": true,
    "confirm_inspections": true,
    "create_requisitions": true,
    "perform_inspections": true,
    "tab_issue_chemicals": true,
    "approve_requisitions": true,
    "tab_batch_inspection": true,
    "tab_usage_monitoring": true
  }'::jsonb
)
WHERE id = 1 OR name = 'Admin';

-- Verify update
SELECT id, name, permissions 
FROM user_roles 
WHERE id = 1 OR name = 'Admin';

COMMIT;
