-- Add "Security Officer" role to user_roles
-- This role has read-only access to issuance, approval, analytics, and report sections
-- for audit, compliance, and security oversight purposes

INSERT INTO user_roles (name, description, permissions, active, created_at, updated_at)
SELECT
  'Security Officer',
  'Security and compliance officer with read-only access to issuance, approval, analytics, and reports for audit and oversight.',
  '{
    "issuance": {"read": true},
    "approval": {"read": true},
    "analytics": {"read": true},
    "reports": {"read": true},
    "audit_trail": {"read": true},
    "chemicals": {"read": true},
    "chemical_stock": {"read": true},
    "users": {"read": true},
    "locations": {"read": true},
    "scope": "global"
  }'::jsonb,
  true,
  now(),
  now()
WHERE NOT EXISTS (
  SELECT 1 FROM user_roles WHERE name = 'Security Officer'
);

-- Grant tab visibility permissions for Security Officer
-- Note: These permissions align with tab_issuance, tab_approvals, tab_analytics, tab_reports
-- in the role-management component

UPDATE user_roles
SET permissions = jsonb_set(
  permissions,
  '{tab_issuance}',
  'true'::jsonb
)
WHERE name = 'Security Officer';

UPDATE user_roles
SET permissions = jsonb_set(
  permissions,
  '{tab_approvals}',
  'true'::jsonb
)
WHERE name = 'Security Officer';

UPDATE user_roles
SET permissions = jsonb_set(
  permissions,
  '{tab_analytics}',
  'true'::jsonb
)
WHERE name = 'Security Officer';

UPDATE user_roles
SET permissions = jsonb_set(
  permissions,
  '{tab_reports}',
  'true'::jsonb
)
WHERE name = 'Security Officer';
