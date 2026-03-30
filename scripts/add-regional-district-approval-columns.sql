-- Add Regional/District approval chain columns to request_and_approval_workflow
-- Regional flow:  RM → Regional Store Keeper
-- District flow:  District Officer → District Store Keeper
-- Also add HO Account Head approval column (was missing from workflow table)

DO $$
BEGIN
  -- Regional Store Keeper step
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'request_and_approval_workflow'
    AND column_name = 'regional_store_keeper_approval'
  ) THEN
    ALTER TABLE request_and_approval_workflow
      ADD COLUMN regional_store_keeper_id integer,
      ADD COLUMN regional_store_keeper_approval character varying,
      ADD COLUMN regional_store_keeper_approved_at timestamp without time zone,
      ADD COLUMN regional_store_keeper_notes text;
  END IF;

  -- District Officer step
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'request_and_approval_workflow'
    AND column_name = 'district_officer_approval'
  ) THEN
    ALTER TABLE request_and_approval_workflow
      ADD COLUMN district_officer_id integer,
      ADD COLUMN district_officer_approval character varying,
      ADD COLUMN district_officer_approved_at timestamp without time zone,
      ADD COLUMN district_officer_notes text;
  END IF;

  -- District Store Keeper step
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'request_and_approval_workflow'
    AND column_name = 'district_store_keeper_approval'
  ) THEN
    ALTER TABLE request_and_approval_workflow
      ADD COLUMN district_store_keeper_id integer,
      ADD COLUMN district_store_keeper_approval character varying,
      ADD COLUMN district_store_keeper_approved_at timestamp without time zone,
      ADD COLUMN district_store_keeper_notes text;
  END IF;

  -- HO Account Head step on workflow table (was only on chemical_requisitions before)
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'request_and_approval_workflow'
    AND column_name = 'head_office_account_head_approval'
  ) THEN
    ALTER TABLE request_and_approval_workflow
      ADD COLUMN head_office_account_head_id integer,
      ADD COLUMN head_office_account_head_approval character varying,
      ADD COLUMN head_office_account_head_approved_at timestamp without time zone,
      ADD COLUMN head_office_account_head_notes text;
  END IF;

  -- request_type enum values: 'regional_requisition', 'district_requisition', 'ho_staff_requisition'
  -- Also store the location type so approvers can filter correctly
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'request_and_approval_workflow'
    AND column_name = 'location_type'
  ) THEN
    ALTER TABLE request_and_approval_workflow
      ADD COLUMN location_type character varying;
  END IF;

END
$$;
