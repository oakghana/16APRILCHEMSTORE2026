-- Add Head Office Account Head role if it doesn't exist
-- This role is needed for the approval workflow: HOD → HO Executive → Account Head → HO Central SK

INSERT INTO user_roles (name, description, active, permissions, created_at, updated_at)
SELECT 
  'Head Office Account Head',
  'Head Office Account Head responsible for final financial authorization in the approval workflow',
  true,
  '{"can_approve_requisitions": true, "can_view_financials": true, "can_manage_accounts": true}'::jsonb,
  NOW(),
  NOW()
WHERE NOT EXISTS (
  SELECT 1 FROM user_roles WHERE name = 'Head Office Account Head'
);

-- Verify the role was added
SELECT id, name, description, active FROM user_roles WHERE name = 'Head Office Account Head';
