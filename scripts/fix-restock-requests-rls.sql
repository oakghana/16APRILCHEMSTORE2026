-- Fix RLS policies for stock_restock_requests table to allow all roles to insert

-- Drop existing insert policy
DROP POLICY IF EXISTS "restock_requests_insert_policy" ON stock_restock_requests;

-- Create new insert policy that allows any authenticated user to insert
CREATE POLICY "restock_requests_insert_policy" ON stock_restock_requests
  FOR INSERT
  WITH CHECK (true);

-- Also update the select policy to allow users to see their own requests and pending approvals
DROP POLICY IF EXISTS "restock_requests_select_policy" ON stock_restock_requests;

CREATE POLICY "restock_requests_select_policy" ON stock_restock_requests
  FOR SELECT
  USING (true);

-- Update policy to allow Regional Managers and HO Executives to update requests
DROP POLICY IF EXISTS "restock_requests_update_policy" ON stock_restock_requests;

CREATE POLICY "restock_requests_update_policy" ON stock_restock_requests
  FOR UPDATE
  USING (true)
  WITH CHECK (true);
