-- Create issuance_records table if it doesn't exist
-- This tracks which requisitions have been issued to prevent double-issuance

CREATE TABLE IF NOT EXISTS issuance_records (
  id                BIGSERIAL PRIMARY KEY,
  requisition_id    BIGINT NOT NULL REFERENCES chemical_requisitions(id) ON DELETE CASCADE,
  status            TEXT NOT NULL DEFAULT 'completed',
  issued_by         UUID REFERENCES qcc_users(id),
  issued_at         TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  voucher_number    TEXT,
  notes             TEXT,
  created_at        TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at        TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Index for fast lookups by requisition
CREATE INDEX IF NOT EXISTS idx_issuance_records_requisition_id ON issuance_records(requisition_id);

-- Enable RLS
ALTER TABLE issuance_records ENABLE ROW LEVEL SECURITY;

-- Policies (drop first to allow re-running idempotently)
DROP POLICY IF EXISTS "issuance_records_read" ON issuance_records;
DROP POLICY IF EXISTS "issuance_records_insert" ON issuance_records;

CREATE POLICY "issuance_records_read"
  ON issuance_records FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "issuance_records_insert"
  ON issuance_records FOR INSERT
  TO authenticated
  WITH CHECK (true);
