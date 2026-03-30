-- Add "Head Office Head of Department" role to user_roles
-- This role sits in the HO staff requisition approval chain:
-- HO Staff → HO Head of Department → HO Executive → HO Account Head → HO CSK (issues)

INSERT INTO user_roles (name, description, permissions, active, created_at, updated_at)
SELECT
  'Head Office Head of Department',
  'Head of a specific department at Head Office. Approves chemical requisitions submitted by HO staff in their department before forwarding to HO Executive.',
  '{
    "requisitions": {"read": true, "update": true},
    "issuance": {"read": true},
    "inventory": {"read": true},
    "reports": {"read": true}
  }'::jsonb,
  true,
  now(),
  now()
WHERE NOT EXISTS (
  SELECT 1 FROM user_roles WHERE name = 'Head Office Head of Department'
);

-- Also add the column to chemical_requisitions to track HOD approval step
-- (Only if the column does not already exist)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'chemical_requisitions'
    AND column_name = 'hod_approved_at'
  ) THEN
    ALTER TABLE chemical_requisitions
      ADD COLUMN hod_id integer REFERENCES qcc_users(id),
      ADD COLUMN hod_approval text,
      ADD COLUMN hod_approved_at timestamp with time zone,
      ADD COLUMN hod_remarks text;
  END IF;
END
$$;

-- Add column to request_and_approval_workflow for HOD step too
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'request_and_approval_workflow'
    AND column_name = 'hod_approval'
  ) THEN
    ALTER TABLE request_and_approval_workflow
      ADD COLUMN hod_id integer,
      ADD COLUMN hod_approval character varying,
      ADD COLUMN hod_approved_at timestamp without time zone,
      ADD COLUMN hod_notes text;
  END IF;
END
$$;
