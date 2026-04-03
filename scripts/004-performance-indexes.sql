-- Add indexes to improve query performance for confirmation operations
-- These indexes speed up common queries that are used in the confirmation workflow

-- Index on chemical_issuance_approval_status for batch lookups
CREATE INDEX IF NOT EXISTS idx_chemical_issuance_approval_status_batch_id 
ON public.chemical_issuance_approval_status(batch_id);

CREATE INDEX IF NOT EXISTS idx_chemical_issuance_approval_status_chemical_id 
ON public.chemical_issuance_approval_status(chemical_id);

CREATE INDEX IF NOT EXISTS idx_chemical_issuance_approval_status_location_id 
ON public.chemical_issuance_approval_status(location_id);

-- Composite index for common filter combinations
CREATE INDEX IF NOT EXISTS idx_chemical_issuance_approval_status_lookup 
ON public.chemical_issuance_approval_status(batch_id, chemical_id, location_id);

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

-- Index on chemical_receipts for faster lookups
CREATE INDEX IF NOT EXISTS idx_chemical_receipts_chemical_id 
ON public.chemical_receipts(chemical_id);

CREATE INDEX IF NOT EXISTS idx_chemical_receipts_batch_number 
ON public.chemical_receipts(batch_number);

CREATE INDEX IF NOT EXISTS idx_chemical_receipts_siv_number 
ON public.chemical_receipts(siv_number);

-- Index on inspection_entries for faster lookups during confirmations
CREATE INDEX IF NOT EXISTS idx_inspection_entries_batch_id 
ON public.inspection_entries(batch_id);

CREATE INDEX IF NOT EXISTS idx_inspection_entries_inspection_id 
ON public.inspection_entries(inspection_id);

-- Index on inspection_requests for status tracking
CREATE INDEX IF NOT EXISTS idx_inspection_requests_status 
ON public.inspection_requests(status);

CREATE INDEX IF NOT EXISTS idx_inspection_requests_created_at 
ON public.inspection_requests(created_at DESC);
