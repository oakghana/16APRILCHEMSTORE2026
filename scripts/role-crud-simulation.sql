-- CRUD SIMULATION FOR ALL ROLES IN CHEMSTORE
-- This script simulates Create, Read, Update, Delete operations for each role
-- and documents what each role CAN and CANNOT do

-- First, let's get all defined roles
SELECT 'ROLE DEFINITIONS' as section;
SELECT id, name, description, permissions FROM public.user_roles WHERE active = true ORDER BY name;

-- Get role permissions
SELECT 'ROLE PERMISSIONS' as section;
SELECT r.name as role, rp.permission_name FROM public.role_permissions rp
LEFT JOIN public.user_roles r ON rp.role_id = r.id
ORDER BY r.name, rp.permission_name;

-- Get sample users for each role
SELECT 'USERS BY ROLE' as section;
SELECT u.full_name, u.email, r.name as role, u.location_id, u.status 
FROM public.qcc_users u
LEFT JOIN public.user_roles r ON u.role_id = r.id
WHERE u.status = 'active'
ORDER BY r.name, u.full_name;

-- REQUISITION CRUD BY ROLE
SELECT 'REQUISITION CREATION TEST' as test;
-- Test requisition creation data
SELECT 'All roles can potentially CREATE requisitions but with location restrictions:' as note;

SELECT 
  'Research Staff' as role,
  'Can create requisitions at their location' as permission,
  'GRANTED' as access
UNION ALL
SELECT 'Head of Department', 'Can view & approve requisitions at their location', 'GRANTED'
UNION ALL
SELECT 'HO Executive', 'Can view & approve all HO requisitions', 'GRANTED'
UNION ALL
SELECT 'Account Head', 'Can view & approve requisitions for accounts', 'GRANTED'
UNION ALL
SELECT 'Storekeeper', 'Can view and issue from approved requisitions', 'GRANTED'
UNION ALL
SELECT 'Regional Manager', 'Can approve regional requisitions', 'GRANTED'
UNION ALL
SELECT 'District Officer', 'Can approve district requisitions', 'GRANTED'
UNION ALL
SELECT 'Zonal Officer', 'Can approve zonal requisitions', 'GRANTED';

-- CHEMICAL STOCK CRUD BY ROLE
SELECT 'CHEMICAL STOCK OPERATIONS' as test;
SELECT 
  'Storekeeper' as role,
  'CREATE stock receipt' as operation,
  'GRANTED' as access,
  'Can record incoming chemicals' as details
UNION ALL
SELECT 'Storekeeper', 'UPDATE stock levels after issuance', 'GRANTED', 'Can reduce stock on issue'
UNION ALL
SELECT 'Storekeeper', 'DELETE stock records', 'DENIED', 'Cannot delete, only archive'
UNION ALL
SELECT 'Storekeeper', 'READ all stock', 'GRANTED', 'Can view all chemicals at location'
UNION ALL
SELECT 'Research Staff', 'CREATE stock request', 'GRANTED', 'Can request chemicals'
UNION ALL
SELECT 'Research Staff', 'UPDATE stock allocation', 'DENIED', 'Only supervisors can'
UNION ALL
SELECT 'Regional Manager', 'UPDATE stock allocation', 'GRANTED', 'Can reassign stock'
UNION ALL
SELECT 'HO Executive', 'DELETE stock records', 'GRANTED', 'Can archive obsolete stock';

-- ISSUANCE CRUD BY ROLE
SELECT 'CHEMICAL ISSUANCE OPERATIONS' as test;
SELECT 
  'Storekeeper' as role,
  'CREATE issuance record' as operation,
  'GRANTED' as access,
  'From approved requisition' as conditions
UNION ALL
SELECT 'Storekeeper', 'READ issuance records', 'GRANTED', 'Own location only'
UNION ALL
SELECT 'Storekeeper', 'UPDATE issuance status', 'GRANTED', 'Change to issued/returned'
UNION ALL
SELECT 'Storekeeper', 'DELETE issuance', 'DENIED', 'Cannot delete issued chemicals'
UNION ALL
SELECT 'Research Staff', 'CREATE direct issuance', 'DENIED', 'Must go through requisition'
UNION ALL
SELECT 'Research Staff', 'READ issuance', 'GRANTED', 'Can view their issuances'
UNION ALL
SELECT 'Regional Storekeeper', 'APPROVE regional issuance', 'GRANTED', 'Regional oversight'
UNION ALL
SELECT 'HO Central Stores Keeper', 'OVERRIDE issuance', 'GRANTED', 'Can modify any issuance';

-- APPROVAL WORKFLOW CRUD BY ROLE
SELECT 'APPROVAL WORKFLOW OPERATIONS' as test;
SELECT 
  'Head of Department' as role,
  'APPROVE requisition (HOD level)' as operation,
  'GRANTED' as access,
  'First approval step' as conditions
UNION ALL
SELECT 'HO Executive', 'APPROVE requisition (Executive level)', 'GRANTED', 'Second approval step'
UNION ALL
SELECT 'Account Head', 'APPROVE requisition (Accounts level)', 'GRANTED', 'Final approval step'
UNION ALL
SELECT 'HO Executive', 'REJECT requisition', 'GRANTED', 'Can return with comments'
UNION ALL
SELECT 'Research Staff', 'APPROVE any requisition', 'DENIED', 'Cannot approve'
UNION ALL
SELECT 'Regional Manager', 'APPROVE regional requisition', 'GRANTED', 'Regional level approval'
UNION ALL
SELECT 'District Officer', 'APPROVE district requisition', 'GRANTED', 'District level approval'
UNION ALL
SELECT 'Zonal Officer', 'APPROVE zonal requisition', 'GRANTED', 'Zonal level approval';

-- INSPECTION CRUD BY ROLE
SELECT 'BATCH INSPECTION OPERATIONS' as test;
SELECT 
  'Inspection Officer' as role,
  'CREATE inspection request' as operation,
  'GRANTED' as access,
  'For received batches' as conditions
UNION ALL
SELECT 'Inspection Officer', 'UPDATE inspection findings', 'GRANTED', 'Record observations'
UNION ALL
SELECT 'Inspection Officer', 'SUBMIT inspection report', 'GRANTED', 'Mark batch status'
UNION ALL
SELECT 'Inspection Officer', 'DELETE inspection record', 'DENIED', 'Cannot remove records'
UNION ALL
SELECT 'Research Supervisor', 'APPROVE inspection', 'GRANTED', 'Research approval'
UNION ALL
SELECT 'HO Executive', 'OVERRIDE inspection', 'GRANTED', 'Final authority'
UNION ALL
SELECT 'Storekeeper', 'CREATE inspection', 'DENIED', 'Only Inspection Officer'
UNION ALL
SELECT 'Storekeeper', 'RECEIVE inspection results', 'GRANTED', 'Can view results';

-- MATERIAL RETURN CRUD BY ROLE
SELECT 'MATERIAL RETURN OPERATIONS' as test;
SELECT 
  'Research Staff' as role,
  'CREATE return request' as operation,
  'GRANTED' as access,
  'For unused/excess chemicals' as conditions
UNION ALL
SELECT 'Research Staff', 'SUBMIT return with notes', 'GRANTED', 'Document condition'
UNION ALL
SELECT 'Research Staff', 'DELETE return request', 'DENIED', 'Cannot cancel after submission'
UNION ALL
SELECT 'Research Supervisor', 'APPROVE return', 'GRANTED', 'Authorization required'
UNION ALL
SELECT 'Storekeeper', 'RECEIVE returned chemicals', 'GRANTED', 'Process return'
UNION ALL
SELECT 'Storekeeper', 'UPDATE stock from return', 'GRANTED', 'Add back to inventory'
UNION ALL
SELECT 'Regional Manager', 'REJECT return', 'GRANTED', 'Can refuse return'
UNION ALL
SELECT 'HO Executive', 'FORCE DELETE return', 'GRANTED', 'Archive/void returns';

-- LOCATION & REGION PERMISSIONS
SELECT 'LOCATION & REGION ACCESS' as test;
SELECT 
  'Research Staff' as role,
  'ACCESS data at own location' as operation,
  'GRANTED' as access,
  'Default access' as conditions
UNION ALL
SELECT 'Head of Department', 'ACCESS all departments at location', 'GRANTED', 'Department level'
UNION ALL
SELECT 'Storekeeper', 'ACCESS own store location only', 'GRANTED', 'Store isolation'
UNION ALL
SELECT 'Regional Storekeeper', 'ACCESS regional stores', 'GRANTED', 'Regional scope'
UNION ALL
SELECT 'Regional Manager', 'ACCESS all regional data', 'GRANTED', 'Full regional view'
UNION ALL
SELECT 'Zonal Officer', 'ACCESS zonal locations', 'GRANTED', 'Zone scope'
UNION ALL
SELECT 'District Officer', 'ACCESS district locations', 'GRANTED', 'District scope'
UNION ALL
SELECT 'HO Executive', 'ACCESS all locations', 'GRANTED', 'Global scope';

-- DOCUMENT & AUDIT PERMISSIONS
SELECT 'DOCUMENT & AUDIT OPERATIONS' as test;
SELECT 
  'Any Role' as role,
  'VIEW audit log of own actions' as operation,
  'GRANTED' as access,
  'Read own activity' as conditions
UNION ALL
SELECT 'Manager', 'VIEW audit logs of team', 'GRANTED', 'Supervisory access'
UNION ALL
SELECT 'HO Executive', 'VIEW all audit logs', 'GRANTED', 'Complete visibility'
UNION ALL
SELECT 'Any Role', 'DELETE audit records', 'DENIED', 'Immutable records'
UNION ALL
SELECT 'Any Role', 'EXPORT audit logs', 'GRANTED', 'For compliance'
UNION ALL
SELECT 'Any Role', 'MODIFY stored records', 'DENIED', 'Prevents tampering'
UNION ALL
SELECT 'Any Role', 'GENERATE audit reports', 'GRANTED', 'For analysis';

-- NOTIFICATION & MESSAGING PERMISSIONS
SELECT 'NOTIFICATION & MESSAGING' as test;
SELECT 
  'Any Role' as role,
  'RECEIVE requisition notifications' as operation,
  'GRANTED' as access,
  'Role-specific alerts' as conditions
UNION ALL
SELECT 'Any Role', 'SEND internal messages', 'GRANTED', 'Inter-office communication'
UNION ALL
SELECT 'Any Role', 'MARK notifications as read', 'GRANTED', 'Personal preference'
UNION ALL
SELECT 'Any Role', 'DELETE received messages', 'GRANTED', 'Cleanup only'
UNION ALL
SELECT 'Manager', 'BROADCAST messages to team', 'GRANTED', 'Department-wide'
UNION ALL
SELECT 'HO Executive', 'BROADCAST to all staff', 'GRANTED', 'System-wide announcements'
UNION ALL
SELECT 'Any Role', 'MODIFY broadcast messages', 'DENIED', 'Immutable once sent';

-- SUMMARY REPORT
SELECT 'ROLE-BASED SUMMARY' as section;
SELECT 
  'Head of Department (HOD)' as role,
  array['Create requisitions', 'Approve at HOD level', 'View department data', 'Manage department chemicals'] as permissions,
  array['Approve beyond HOD', 'Access other departments', 'Delete records', 'Override executives'] as restrictions
UNION ALL
SELECT 
  'HO Executive',
  array['Create requisitions', 'Approve HO level', 'Override approvals', 'Access global data'],
  array['Storekeeper operations', 'Field staff management', 'Delete permanent records']
UNION ALL
SELECT 
  'Account Head',
  array['Review financial aspects', 'Final approval', 'View cost allocations', 'Generate financial reports'],
  array['Operationally manage stock', 'Delete records', 'Override storekeeper']
UNION ALL
SELECT 
  'Storekeeper',
  array['Issue approved chemicals', 'Receive incoming stock', 'Record issuances', 'Generate vouchers', 'Manage own location stock'],
  array['Create requisitions', 'Approve requisitions', 'Delete records', 'Access other stores', 'Override approvals']
UNION ALL
SELECT 
  'Research Staff',
  array['Create requisitions', 'Request chemicals', 'View allocations', 'Report usage', 'Submit returns'],
  array['Approve requisitions', 'Access other locations', 'Delete records', 'Modify approvals']
UNION ALL
SELECT 
  'Regional Manager',
  array['Approve regional requisitions', 'View regional data', 'Manage regional stock', 'Override districts'],
  array['Storekeeper operations', 'Delete permanent records', 'Access HO-only functions']
UNION ALL
SELECT 
  'Inspection Officer',
  array['Create inspections', 'Record findings', 'Submit reports', 'Track batch status'],
  array['Delete inspection records', 'Approve requisitions', 'Modify stock', 'Override decisions']
UNION ALL
SELECT 
  'HO Central Stores Keeper',
  array['Manage all HO stock', 'Override any storekeeper', 'View all issuances', 'Approve transfers'],
  array['Create requisitions', 'Approve at higher levels', 'Delete permanent records'];

-- DATA VISIBILITY SCOPE TABLE
CREATE TEMP TABLE role_visibility_scope AS
SELECT 
  'Research Staff' as role,
  'Location' as scope_level,
  'Own location and approved allocations' as can_see,
  'Other locations, other users allocations' as cannot_see
UNION ALL SELECT 'Head of Department', 'Location', 'All department data at location', 'Other departments, other locations'
UNION ALL SELECT 'Storekeeper', 'Location', 'Own store inventory and issuances', 'Other stores,requisitions, approvals'
UNION ALL SELECT 'Regional Storekeeper', 'Region', 'All stores in region', 'Other regions, HO details'
UNION ALL SELECT 'Regional Manager', 'Region', 'All regional operations', 'HO headquarters operations'
UNION ALL SELECT 'Zonal Officer', 'Zone', 'All zones operations', 'Other zones, HO operations'
UNION ALL SELECT 'District Officer', 'District', 'District operations', 'Other districts, HO operations'
UNION ALL SELECT 'HO Executive', 'Organization', 'All data across organization', 'Cannot see archived before 2 years'
UNION ALL SELECT 'Inspection Officer', 'Location', 'Assigned inspection batches', 'Approved batches, non-assigned';

SELECT 'DATA VISIBILITY BY ROLE' as section;
SELECT * FROM role_visibility_scope;

-- POTENTIAL ERRORS & SOLUTIONS
SELECT 'POTENTIAL CRUD ERRORS & SOLUTIONS' as section;
SELECT 
  'PermissionDenied' as error_type,
  'Storekeeper tries to create requisition' as scenario,
  'Validate role before allowing requisition creation. Use check: WHERE requester_role IN ("Research Staff", "Head of Department", "Staff")' as solution
UNION ALL SELECT 
  'PermissionDenied',
  'Research Staff tries to approve requisition',
  'Add RLS policy: requisitions can only be approved by designated roles at each level'
UNION ALL SELECT 
  'LocationMismatch',
  'Staff at District tries to access Regional store data',
  'Enforce location hierarchy. Check: WHERE user_location_id IN (SELECT id FROM locations WHERE parent_location_id = user_location OR id = user_location)'
UNION ALL SELECT 
  'RLSViolation',
  'Storekeeper A tries to access Storekeeper B inventory',
  'RLS policy: (SELECT) auth.uid()::int = storekeeper_id AND storekeeper_location_id = auth_user_location_id'
UNION ALL SELECT 
  'AuditFailure',
  'No record of who approved a requisition',
  'Ensure every approval updates audit_logs with user_id, role, timestamp, decision'
UNION ALL SELECT 
  'StockMismatch',
  'Issued quantity exceeds approved quantity',
  'Add constraint: issued_qty <= approved_qty. Check at UI and DB level'
UNION ALL SELECT 
  'ArchiveIssue',
  'Staff tries to delete inspection records',
  'Prevent DELETE. Instead, add soft delete: UPDATE inspection SET is_deleted=true, deleted_by=auth.uid(), deleted_at=now()'
UNION ALL SELECT 
  'NotificationMiss',
  'Approver not notified of pending requisition',
  'Trigger function: ON INSERT INTO requisitions EXECUTE notification_function(requisition_id, required_approver_role)'
UNION ALL SELECT 
  'ScopeExceed',
  'User can see data beyond their scope',
  'RLS must filter on: location_id, region_id, zone_id depending on user role'
UNION ALL SELECT 
  'TimestampIssue',
  'Approval timestamps out of sequence',
  'Validate: approval_timestamp > previous_approval_timestamp. Set current_timestamp server-side, not client';

-- Generate detailed role capability matrix
SELECT 'DETAILED ROLE CAPABILITY MATRIX' as section;

WITH role_capabilities AS (
  SELECT 'Research Staff' as role, 'CREATE' as operation, 'Chemical Requisition' as resource, true as allowed, 'Own location, needs approval' as notes
  UNION ALL SELECT 'Research Staff', 'READ', 'Requisition', true, 'Own and approved'
  UNION ALL SELECT 'Research Staff', 'UPDATE', 'Requisition', false, 'Cannot modify after submission'
  UNION ALL SELECT 'Research Staff', 'DELETE', 'Requisition', false, 'Cannot delete'
  
  UNION ALL SELECT 'Head of Department', 'CREATE', 'Requisition Approval', true, 'At HOD level only'
  UNION ALL SELECT 'Head of Department', 'READ', 'All Dept Requisitions', true, 'Own department'
  UNION ALL SELECT 'Head of Department', 'UPDATE', 'Approval Status', true, 'Approve/reject only'
  UNION ALL SELECT 'Head of Department', 'DELETE', 'Records', false, 'No delete rights'
  
  UNION ALL SELECT 'HO Executive', 'CREATE', 'Executive Approval', true, 'HO level approvals'
  UNION ALL SELECT 'HO Executive', 'READ', 'All Requisitions', true, 'Global view'
  UNION ALL SELECT 'HO Executive', 'UPDATE', 'Approval Status', true, 'Can override HOD'
  UNION ALL SELECT 'HO Executive', 'DELETE', 'Records', false, 'Cannot delete'
  
  UNION ALL SELECT 'Account Head', 'CREATE', 'Financial Approval', true, 'Cost validation'
  UNION ALL SELECT 'Account Head', 'READ', 'Cost Data', true, 'Financial view'
  UNION ALL SELECT 'Account Head', 'UPDATE', 'Account Codes', true, 'Allocate costs'
  UNION ALL SELECT 'Account Head', 'DELETE', 'Records', false, 'No delete'
  
  UNION ALL SELECT 'Storekeeper', 'CREATE', 'Issuance', true, 'From approved requisition'
  UNION ALL SELECT 'Storekeeper', 'READ', 'Own Location Stock', true, 'Store inventory'
  UNION ALL SELECT 'Storekeeper', 'UPDATE', 'Stock Levels', true, 'After issuance'
  UNION ALL SELECT 'Storekeeper', 'DELETE', 'Stock', false, 'Use archive method'
  
  UNION ALL SELECT 'Inspection Officer', 'CREATE', 'Inspection Record', true, 'For batches'
  UNION ALL SELECT 'Inspection Officer', 'READ', 'Batch Data', true, 'Assigned batches'
  UNION ALL SELECT 'Inspection Officer', 'UPDATE', 'Inspection Status', true, 'Record findings'
  UNION ALL SELECT 'Inspection Officer', 'DELETE', 'Records', false, 'Cannot delete'
)
SELECT role, operation, resource, CASE WHEN allowed THEN 'YES' ELSE 'NO' END as allowed, notes
FROM role_capabilities
ORDER BY role, operation, resource;

-- Final validation check
SELECT 'ROLE VALIDATION CHECKS' as section;
SELECT 
  'All users have a role_id' as check_name,
  COUNT(*) as total_users,
  COUNT(CASE WHEN role_id IS NOT NULL THEN 1 END) as with_role,
  COUNT(CASE WHEN role_id IS NULL THEN 1 END) as missing_role
FROM public.qcc_users;

SELECT 
  'All active roles have permissions' as check_name,
  COUNT(DISTINCT r.id) as active_roles,
  COUNT(DISTINCT rp.role_id) as roles_with_permissions
FROM public.user_roles r
LEFT JOIN public.role_permissions rp ON r.id = rp.role_id
WHERE r.active = true;
