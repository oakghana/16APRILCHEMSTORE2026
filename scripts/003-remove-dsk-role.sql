-- Migration: Remove District Store Keeper Role
-- Per new workflow: District Officer handles ALL district-level approvals AND issuance
-- DSK users will be migrated to District Officer role

-- 1. Get the District Officer role ID
DO $$
DECLARE
    v_do_role_id INTEGER;
    v_dsk_role_id INTEGER;
BEGIN
    -- Get District Officer role ID
    SELECT id INTO v_do_role_id FROM user_roles WHERE name = 'District Officer';
    
    -- Get District Store Keeper role ID
    SELECT id INTO v_dsk_role_id FROM user_roles WHERE name = 'District Store Keeper';
    
    IF v_dsk_role_id IS NOT NULL AND v_do_role_id IS NOT NULL THEN
        -- 2. Migrate DSK users to District Officer role
        UPDATE qcc_users 
        SET role_id = v_do_role_id,
            updated_at = NOW()
        WHERE role_id = v_dsk_role_id;
        
        RAISE NOTICE 'Migrated DSK users to District Officer role';
    END IF;
END $$;

-- 3. Soft-delete the District Store Keeper role (set active = false)
-- We don't hard delete to preserve audit trail
UPDATE user_roles 
SET active = false,
    description = 'DEPRECATED: Role removed in workflow redesign. District Officer now handles all district-level functions.',
    updated_at = NOW()
WHERE name = 'District Store Keeper';

-- 4. Update District Officer permissions to include stock management
UPDATE user_roles 
SET permissions = '{
    "chemicals": {"create": false, "read": true, "update": false, "delete": false},
    "stock": {"create": true, "read": true, "update": true, "delete": false},
    "requisitions": {"create": true, "read": true, "update": true, "delete": false},
    "transfers": {"create": true, "read": true, "update": true, "delete": false},
    "users": {"create": false, "read": true, "update": false, "delete": false},
    "reports": {"create": false, "read": true, "update": false, "delete": false},
    "issuance": {"create": true, "read": true, "update": true, "delete": false},
    "inspection": {"create": true, "read": true, "update": true, "delete": false}
}'::jsonb,
    description = 'District Officer: Handles all district-level approvals, stock management, and chemical issuance.',
    updated_at = NOW()
WHERE name = 'District Officer';

-- 5. Clear any pending approval workflows assigned to DSK
-- Reassign to District Officer at the same location
UPDATE request_and_approval_workflow
SET district_store_keeper_id = NULL,
    district_store_keeper_approval = NULL,
    updated_at = NOW()
WHERE district_store_keeper_approval = 'pending';

-- 6. Update chemical_requisitions to clear DSK fields for pending ones
UPDATE chemical_requisitions
SET district_store_keeper_id = NULL,
    district_store_keeper_approval = NULL,
    district_store_keeper_remarks = NULL,
    updated_at = NOW()
WHERE district_store_keeper_approval = 'pending' OR district_store_keeper_approval IS NULL;

-- Summary: This migration removes the District Store Keeper role.
-- Existing DSK users are migrated to District Officer.
-- District Officer now has full stock management and issuance permissions.
-- The DSK role is soft-deleted (active=false) to preserve audit history.
