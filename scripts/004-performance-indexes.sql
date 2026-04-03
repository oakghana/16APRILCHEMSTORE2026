-- Add indexes to improve query performance for confirmation and issuance operations
-- These indexes speed up common queries that are used in the confirmation workflow

-- Index on inspection_batches for faster lookups
CREATE INDEX IF NOT EXISTS idx_inspection_batches_batch_number 
ON public.inspection_batches(batch_number);

CREATE INDEX IF NOT EXISTS idx_inspection_batches_chemical_id 
ON public.inspection_batches(chemical_id);

CREATE INDEX IF NOT EXISTS idx_inspection_batches_status 
ON public.inspection_batches(research_approval_status);

-- Index on issuance_confirmations for faster lookups
CREATE INDEX IF NOT EXISTS idx_issuance_confirmations_issuance_id 
ON public.issuance_confirmations(issuance_id);

CREATE INDEX IF NOT EXISTS idx_issuance_confirmations_receiver_id 
ON public.issuance_confirmations(receiver_id);

-- Index on chemical_issuances for faster filtering
CREATE INDEX IF NOT EXISTS idx_chemical_issuances_chemical_id 
ON public.chemical_issuances(chemical_id);

CREATE INDEX IF NOT EXISTS idx_chemical_issuances_requisition_number 
ON public.chemical_issuances(requisition_number);

CREATE INDEX IF NOT EXISTS idx_chemical_issuances_confirmed 
ON public.chemical_issuances(confirmed);

CREATE INDEX IF NOT EXISTS idx_chemical_issuances_waybill_number 
ON public.chemical_issuances(waybill_number);

-- Index on chemical_receipts for faster lookups
CREATE INDEX IF NOT EXISTS idx_chemical_receipts_chemical_id 
ON public.chemical_receipts(chemical_id);

CREATE INDEX IF NOT EXISTS idx_chemical_receipts_siv_number 
ON public.chemical_receipts(siv_number);

CREATE INDEX IF NOT EXISTS idx_chemical_receipts_location_id 
ON public.chemical_receipts(location_id);

-- Index on store_receipt_vouchers for faster lookups
CREATE INDEX IF NOT EXISTS idx_store_receipt_vouchers_voucher_number 
ON public.store_receipt_vouchers(voucher_number);

CREATE INDEX IF NOT EXISTS idx_store_receipt_vouchers_location_id 
ON public.store_receipt_vouchers(location_id);

CREATE INDEX IF NOT EXISTS idx_store_receipt_vouchers_status 
ON public.store_receipt_vouchers(status);

-- Index on store_issue_vouchers_new for faster lookups
CREATE INDEX IF NOT EXISTS idx_store_issue_vouchers_new_requisition_id 
ON public.store_issue_vouchers_new(requisition_id);

CREATE INDEX IF NOT EXISTS idx_store_issue_vouchers_new_stock_deducted 
ON public.store_issue_vouchers_new(stock_deducted);

CREATE INDEX IF NOT EXISTS idx_store_issue_vouchers_new_location 
ON public.store_issue_vouchers_new(location_id);
