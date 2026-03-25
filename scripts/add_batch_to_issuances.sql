-- Add batch_number column to chemical_issuances for tracking
ALTER TABLE chemical_issuances ADD COLUMN batch_number VARCHAR(255);

-- Add receipt_id column to reference the source receipt/batch
ALTER TABLE chemical_issuances ADD COLUMN receipt_id INTEGER REFERENCES chemical_receipts(id);

-- Create index for batch_number lookup
CREATE INDEX idx_chemical_issuances_batch_number ON chemical_issuances(batch_number);
CREATE INDEX idx_chemical_issuances_receipt_id ON chemical_issuances(receipt_id);
