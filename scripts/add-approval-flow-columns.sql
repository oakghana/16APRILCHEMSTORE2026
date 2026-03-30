-- ============================================================
-- Migration: Add multi-location approval flow columns
-- Covers: Regional, District, and Head Office paths
-- ============================================================

-- ── request_and_approval_workflow ──────────────────────────

-- Location type tag so we know which path a request follows
ALTER TABLE request_and_approval_workflow
  ADD COLUMN IF NOT EXISTS location_type character varying DEFAULT NULL;

-- District Officer step (District path: District Officer → District SK)
ALTER TABLE request_and_approval_workflow
  ADD COLUMN IF NOT EXISTS district_officer_id integer DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS district_officer_approval character varying DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS district_officer_notes text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS district_officer_approved_at timestamp without time zone DEFAULT NULL;

-- Regional Store Keeper step (Regional path: RM → Regional SK)
ALTER TABLE request_and_approval_workflow
  ADD COLUMN IF NOT EXISTS regional_store_keeper_id integer DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS regional_store_keeper_approval character varying DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS regional_store_keeper_notes text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS regional_store_keeper_approved_at timestamp without time zone DEFAULT NULL;

-- District Store Keeper step (District path final step)
ALTER TABLE request_and_approval_workflow
  ADD COLUMN IF NOT EXISTS district_store_keeper_id integer DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS district_store_keeper_approval character varying DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS district_store_keeper_notes text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS district_store_keeper_approved_at timestamp without time zone DEFAULT NULL;

-- HO Account Head step (was missing from workflow table)
ALTER TABLE request_and_approval_workflow
  ADD COLUMN IF NOT EXISTS head_office_account_head_id integer DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS head_office_account_head_approval character varying DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS head_office_account_head_notes text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS head_office_account_head_approved_at timestamp without time zone DEFAULT NULL;

-- ── chemical_requisitions ───────────────────────────────────

-- District Officer columns (mirror of regional_manager columns)
ALTER TABLE chemical_requisitions
  ADD COLUMN IF NOT EXISTS district_officer_id integer DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS district_officer_approval text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS district_officer_approved_at timestamp with time zone DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS district_officer_remarks text DEFAULT NULL;

-- Regional Store Keeper columns
ALTER TABLE chemical_requisitions
  ADD COLUMN IF NOT EXISTS regional_store_keeper_id integer DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS regional_store_keeper_approval text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS regional_store_keeper_approved_at timestamp with time zone DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS regional_store_keeper_remarks text DEFAULT NULL;

-- District Store Keeper columns
ALTER TABLE chemical_requisitions
  ADD COLUMN IF NOT EXISTS district_store_keeper_id integer DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS district_store_keeper_approval text DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS district_store_keeper_approved_at timestamp with time zone DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS district_store_keeper_remarks text DEFAULT NULL;

-- Location type tag on requisitions
ALTER TABLE chemical_requisitions
  ADD COLUMN IF NOT EXISTS location_type text DEFAULT NULL;
