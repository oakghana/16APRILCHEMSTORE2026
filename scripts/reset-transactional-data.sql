-- CHEMSTORE TRANSACTIONAL DATA RESET
-- Purpose: Clear operational/transactional data so the app can start fresh.
-- Preserves: auth.users, auth.sessions, qcc_users, user_roles, locations, regions,
-- zones, chemicals, suppliers, and all lookup/master/config tables.
--
-- Run in Supabase SQL Editor as a privileged role (service role / postgres).
-- IMPORTANT: Backup database before running.

begin;

-- Helper note:
-- to_regclass() returns any relation (tables, views, matviews, etc.).
-- TRUNCATE works only on tables, so each DO block below filters relkind to:
--   r = ordinary table, p = partitioned table.

-- 1) Clear heavy transactional tables first (child/dependent records)
do $$
declare
  target_tables text[] := array[
    'issuance_confirmations',
    'issuance_items',
    'waybill_items',
    'store_issue_voucher_items',
    'store_issue_voucher_items_new',
    'store_receipt_voucher_items',
    'stores_requisition_items',
    'requisition_items',
    'chemical_usage',
    'chemical_usage_log',
    'chemical_usage_approvals',
    'staff_usage_records',
    'transactions',
    'tally_entries',
    'tally_cards',
    'goods_return_items',
    'goods_return_approvals',
    'goods_return_logs',
    'location_stock_logs',
    'material_return_items',
    'inspection_entries',
    'inspection_confirmations',
    'inspection_batches',
    'chemical_receipt_inspections',
    'chemical_batch_inspections',
    'chemical_issuance_approval_status',
    'approval_queue',
    'request_and_approval_workflow',
    'approval_workflows',
    'audit_logs',
    'odf_reporting',
    'preparation_rates_executive_report',
    'authorization_notifications',
    'authorization_approvals',
    'notifications',
    'broadcast_reads',
    'message_reads',
    'broadcast_messages',
    'inspection_reports'
  ];
  existing_tables text;
begin
  select string_agg(format('%I.%I', n.nspname, c.relname), ', ')
  into existing_tables
  from unnest(target_tables) as t
  join pg_class c on c.oid = to_regclass(t)
  join pg_namespace n on n.oid = c.relnamespace
  where c.relkind in ('r', 'p');

  if existing_tables is not null then
    execute 'truncate table ' || existing_tables || ' restart identity cascade';
  end if;
end $$;

-- 2) Clear parent/transaction headers
do $$
declare
  target_tables text[] := array[
    'staff_issuances',
    'chemical_issuances',
    'issuance_records',
    'waybills',
    'store_issue_vouchers_new',
    'store_issue_vouchers',
    'chemical_requisitions',
    'stores_requisitions',
    'authorization_requests',
    'storekeeper_requests',
    'goods_return_requests',
    'material_returns',
    'stock_restock_requests',
    'inspection_requests',
    'chemical_allocations',
    'staff_chemical_allocations',
    'store_receipt_vouchers',
    'stock_transfer_requests',
    'chemical_receipts',
    'chemical_requests',
    'chemical_assignments',
    'chemical_inspections',
    'batch_inspections',
    'preparation_rates',
    'messages'
  ];
  existing_tables text;
begin
  select string_agg(format('%I.%I', n.nspname, c.relname), ', ')
  into existing_tables
  from unnest(target_tables) as t
  join pg_class c on c.oid = to_regclass(t)
  join pg_namespace n on n.oid = c.relnamespace
  where c.relkind in ('r', 'p');

  if existing_tables is not null then
    execute 'truncate table ' || existing_tables || ' restart identity cascade';
  end if;
end $$;

-- 2b) Explicit chemical requisition cleanup safeguard
-- Keeps the same delete order used by clear-chemical-requisitions.sql.
delete from public.store_issue_vouchers_new where requisition_id is not null;
delete from public.requisition_items;
delete from public.chemical_requisitions;

-- 3) Reset computed stock balances but keep stock master rows intact
-- NOTE: We intentionally do not delete chemical_stock rows because they are
-- part of the inventory master structure for the configured chemicals/locations.
update chemical_stock
set
  current_stock = 0,
  reserved_stock = 0,
  last_updated = now();

-- 4) Optional: clear request tracking artifacts if used in your deployment
do $$
declare
  target_tables text[] := array[
    'restock_transfer_confirmations',
    'transaction_workflow_status',
    'request_workflow_status',
    'requisition_approval_status'
  ];
  existing_tables text;
begin
  select string_agg(format('%I.%I', n.nspname, c.relname), ', ')
  into existing_tables
  from unnest(target_tables) as t
  join pg_class c on c.oid = to_regclass(t)
  join pg_namespace n on n.oid = c.relnamespace
  where c.relkind in ('r', 'p');

  if existing_tables is not null then
    execute 'truncate table ' || existing_tables || ' restart identity cascade';
  end if;
end $$;

commit;

-- Post-check (optional)
-- select 'chemical_requisitions' as table_name, count(*) from chemical_requisitions
-- union all select 'requisition_items', count(*) from requisition_items
-- union all select 'staff_issuances', count(*) from staff_issuances
-- union all select 'chemical_issuances', count(*) from chemical_issuances
-- union all select 'store_issue_vouchers_new', count(*) from store_issue_vouchers_new
-- union all select 'chemical_receipts', count(*) from chemical_receipts
-- union all select 'goods_return_requests', count(*) from goods_return_requests
-- union all select 'authorization_requests', count(*) from authorization_requests
-- union all select 'storekeeper_requests', count(*) from storekeeper_requests;
