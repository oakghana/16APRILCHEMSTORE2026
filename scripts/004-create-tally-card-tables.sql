-- Create tally_cards table for tracking chemical inventory
CREATE TABLE IF NOT EXISTS tally_cards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  card_number VARCHAR(50) NOT NULL UNIQUE,
  chemical_id UUID NOT NULL REFERENCES chemicals(id) ON DELETE CASCADE,
  location_id UUID NOT NULL REFERENCES locations(id) ON DELETE CASCADE,
  created_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  opening_balance DECIMAL(15,2) NOT NULL DEFAULT 0,
  opening_unit VARCHAR(20),
  notes TEXT,
  is_active BOOLEAN DEFAULT true,
  created_by UUID REFERENCES auth.users(id),
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create tally_entries table for recording each transaction on a tally card
CREATE TABLE IF NOT EXISTS tally_entries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  card_id UUID NOT NULL REFERENCES tally_cards(id) ON DELETE CASCADE,
  entry_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  receipt_qty DECIMAL(15,2),
  issue_qty DECIMAL(15,2),
  balance DECIMAL(15,2) NOT NULL,
  entry_type VARCHAR(20) CHECK (entry_type IN ('receipt', 'issue', 'adjustment')),
  reference_number VARCHAR(100),
  recorded_by UUID REFERENCES auth.users(id),
  notes TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Create indexes for better query performance
CREATE INDEX idx_tally_cards_chemical ON tally_cards(chemical_id);
CREATE INDEX idx_tally_cards_location ON tally_cards(location_id);
CREATE INDEX idx_tally_cards_active ON tally_cards(is_active);
CREATE INDEX idx_tally_entries_card ON tally_entries(card_id);
CREATE INDEX idx_tally_entries_date ON tally_entries(entry_date);

-- Add row level security policies for tally_cards
ALTER TABLE tally_cards ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow authenticated users to read tally cards"
  ON tally_cards FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Allow head office staff to create tally cards"
  ON tally_cards FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM qcc_users qu
      JOIN user_roles ur ON qu.user_role_id = ur.id
      WHERE qu.id = auth.uid()
      AND ur.name = 'Head Office Central Stores Keeper'
    )
  );

CREATE POLICY "Allow card creator to update tally cards"
  ON tally_cards FOR UPDATE
  TO authenticated
  USING (created_by = auth.uid())
  WITH CHECK (created_by = auth.uid());

-- Add row level security policies for tally_entries
ALTER TABLE tally_entries ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow authenticated users to read tally entries"
  ON tally_entries FOR SELECT
  TO authenticated
  USING (true);

CREATE POLICY "Allow head office staff to create tally entries"
  ON tally_entries FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM qcc_users qu
      JOIN user_roles ur ON qu.user_role_id = ur.id
      WHERE qu.id = auth.uid()
      AND ur.name IN ('Head Office Central Stores Keeper', 'Regional Store Keeper')
    )
  );
