-- Add the four inspection team roles to user_roles
-- These roles will appear on the dashboard with ONLY Batch Inspection + Requisitions tabs

BEGIN;

INSERT INTO user_roles (name, description, active, created_at, updated_at)
VALUES
  ('Audit Inspector',              'Head Office audit team inspector — confirms batch inspections',             true, NOW(), NOW()),
  ('Procurement Inspector',        'Head Office procurement team inspector — confirms batch inspections',       true, NOW(), NOW()),
  ('Security Inspector',           'Head Office security team inspector — confirms batch inspections',          true, NOW(), NOW()),
  ('User Department Inspector',    'Head Office user department inspector — confirms batch inspections',        true, NOW(), NOW())
ON CONFLICT (name) DO UPDATE
  SET active = true,
      description = EXCLUDED.description,
      updated_at = NOW();

-- Also ensure legacy short-name variants are active (used in existing confirm-department logic)
INSERT INTO user_roles (name, description, active, created_at, updated_at)
VALUES
  ('Audit',            'Audit department inspector (legacy name)',            true, NOW(), NOW()),
  ('Procurement',      'Procurement department inspector (legacy name)',      true, NOW(), NOW()),
  ('Security',         'Security department inspector (legacy name)',         true, NOW(), NOW()),
  ('User Department',  'User department inspector (legacy name)',             true, NOW(), NOW())
ON CONFLICT (name) DO UPDATE
  SET active = true,
      updated_at = NOW();

COMMIT;
