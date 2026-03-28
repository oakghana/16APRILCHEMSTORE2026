-- Digital Forms Schema for QCC CHEMSTORE
-- Material Return Book, Way-Bill, Store Receipt Voucher, Stores Requisition

-- Material Returns Table (digitized version of Material Return Book form #042451)
CREATE TABLE IF NOT EXISTS material_returns (
  id SERIAL PRIMARY KEY,
  return_number VARCHAR(50) UNIQUE NOT NULL, -- Auto-generated: MRB-YYYYMMDD-XXXX
  return_date DATE NOT NULL DEFAULT CURRENT_DATE,
  from_location_id INTEGER REFERENCES qcc_locations(id),
  from_user_id INTEGER REFERENCES qcc_users(id),
  receiving_officer_id INTEGER REFERENCES qcc_users(id),
  officer_in_charge_id INTEGER REFERENCES qcc_users(id),
  receiving_officer_signature VARCHAR(255),
  officer_in_charge_signature VARCHAR(255),
  copy_type VARCHAR(20) DEFAULT 'Original', -- Original, Duplicate, Triplicate
  status VARCHAR(50) DEFAULT 'pending', -- pending, received, approved, completed, rejected
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Material Return Items Table
CREATE TABLE IF NOT EXISTS material_return_items (
  id SERIAL PRIMARY KEY,
  return_id INTEGER REFERENCES material_returns(id) ON DELETE CASCADE,
  chemical_id INTEGER REFERENCES chemicals(id),
  quantity NUMERIC NOT NULL,
  measurement_unit VARCHAR(50),
  ledger_folio VARCHAR(100), -- Ledger reference number
  description TEXT,
  remarks TEXT,
  condition VARCHAR(50) DEFAULT 'good', -- good, damaged, expired
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Waybills Table (digitized version of Way-Bill form #QC 0093051)
CREATE TABLE IF NOT EXISTS waybills (
  id SERIAL PRIMARY KEY,
  waybill_number VARCHAR(50) UNIQUE NOT NULL, -- Auto-generated: QC-YYYYMMDD-XXXX
  destination_location_id INTEGER REFERENCES qcc_locations(id),
  source_location_id INTEGER REFERENCES qcc_locations(id),
  dispatch_date DATE NOT NULL DEFAULT CURRENT_DATE,
  vehicle_registration VARCHAR(50),
  driver_name VARCHAR(255),
  driver_license VARCHAR(100),
  transported_by VARCHAR(255), -- Transport company or method
  dispatched_by_id INTEGER REFERENCES qcc_users(id),
  received_by_id INTEGER REFERENCES qcc_users(id),
  dispatched_by_signature VARCHAR(255),
  received_by_signature VARCHAR(255),
  receipt_date DATE,
  status VARCHAR(50) DEFAULT 'pending', -- pending, dispatched, in_transit, delivered, cancelled
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Waybill Items Table
CREATE TABLE IF NOT EXISTS waybill_items (
  id SERIAL PRIMARY KEY,
  waybill_id INTEGER REFERENCES waybills(id) ON DELETE CASCADE,
  chemical_id INTEGER REFERENCES chemicals(id),
  quantity NUMERIC NOT NULL,
  measurement_unit VARCHAR(50),
  description TEXT,
  remarks TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Store Receipt Vouchers Table (digitized version of Store Receipt Voucher form #AV0009901)
CREATE TABLE IF NOT EXISTS store_receipt_vouchers (
  id SERIAL PRIMARY KEY,
  voucher_number VARCHAR(50) UNIQUE NOT NULL, -- Auto-generated: AV-YYYYMMDD-XXXX
  from_source VARCHAR(255) NOT NULL, -- Source of goods
  person_id VARCHAR(100), -- P.I.D (Person ID)
  account_reference VARCHAR(100), -- a/c of reference
  voucher_date DATE NOT NULL DEFAULT CURRENT_DATE,
  storekeeper_id INTEGER REFERENCES qcc_users(id),
  storekeeper_signature VARCHAR(255),
  location_id INTEGER REFERENCES qcc_locations(id),
  total_amount_cedis NUMERIC DEFAULT 0,
  total_amount_pesewas NUMERIC DEFAULT 0,
  status VARCHAR(50) DEFAULT 'pending', -- pending, approved, completed, rejected
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Store Receipt Voucher Items Table
CREATE TABLE IF NOT EXISTS store_receipt_voucher_items (
  id SERIAL PRIMARY KEY,
  voucher_id INTEGER REFERENCES store_receipt_vouchers(id) ON DELETE CASCADE,
  ledger_folio VARCHAR(100),
  chemical_id INTEGER REFERENCES chemicals(id),
  quantity NUMERIC NOT NULL,
  description TEXT,
  rate NUMERIC DEFAULT 0, -- Unit rate
  amount_cedis NUMERIC DEFAULT 0,
  amount_pesewas NUMERIC DEFAULT 0,
  credit_to_head VARCHAR(100), -- Credit account head
  credit_to_item VARCHAR(100), -- Credit account item
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Stores Requisitions Table (digitized version of Stores Requisition form #QC No 0146581)
CREATE TABLE IF NOT EXISTS stores_requisitions (
  id SERIAL PRIMARY KEY,
  requisition_number VARCHAR(50) UNIQUE NOT NULL, -- Auto-generated: REQ-YYYYMMDD-XXXX
  requisition_date DATE NOT NULL DEFAULT CURRENT_DATE,
  department VARCHAR(255),
  requesting_officer_id INTEGER REFERENCES qcc_users(id),
  officer_name VARCHAR(255),
  officer_rank VARCHAR(100),
  officer_signature VARCHAR(255),
  purpose VARCHAR(50) DEFAULT 'immediate_use', -- immediate_use, another_store
  storekeeper_id INTEGER REFERENCES qcc_users(id),
  location_id INTEGER REFERENCES qcc_locations(id),
  status VARCHAR(50) DEFAULT 'pending', -- pending, approved, issued, completed, rejected
  approval_date TIMESTAMP WITH TIME ZONE,
  approved_by_id INTEGER REFERENCES qcc_users(id),
  notes TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Stores Requisition Items Table
CREATE TABLE IF NOT EXISTS stores_requisition_items (
  id SERIAL PRIMARY KEY,
  requisition_id INTEGER REFERENCES stores_requisitions(id) ON DELETE CASCADE,
  item_number INTEGER,
  chemical_id INTEGER REFERENCES chemicals(id),
  stock_on_hand NUMERIC, -- Current stock when requisition was made
  quantity_required_words VARCHAR(255), -- Quantity in words
  quantity_required_figures NUMERIC NOT NULL, -- Quantity in figures
  works_order_number VARCHAR(100),
  description TEXT,
  quantity_issued NUMERIC DEFAULT 0, -- Quantity actually issued
  created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Create indexes for better performance
CREATE INDEX IF NOT EXISTS idx_material_returns_date ON material_returns(return_date);
CREATE INDEX IF NOT EXISTS idx_material_returns_status ON material_returns(status);
CREATE INDEX IF NOT EXISTS idx_material_returns_from_location ON material_returns(from_location_id);
CREATE INDEX IF NOT EXISTS idx_material_return_items_return ON material_return_items(return_id);

CREATE INDEX IF NOT EXISTS idx_waybills_date ON waybills(dispatch_date);
CREATE INDEX IF NOT EXISTS idx_waybills_status ON waybills(status);
CREATE INDEX IF NOT EXISTS idx_waybills_source ON waybills(source_location_id);
CREATE INDEX IF NOT EXISTS idx_waybills_destination ON waybills(destination_location_id);
CREATE INDEX IF NOT EXISTS idx_waybill_items_waybill ON waybill_items(waybill_id);

CREATE INDEX IF NOT EXISTS idx_store_receipt_vouchers_date ON store_receipt_vouchers(voucher_date);
CREATE INDEX IF NOT EXISTS idx_store_receipt_vouchers_status ON store_receipt_vouchers(status);
CREATE INDEX IF NOT EXISTS idx_store_receipt_vouchers_location ON store_receipt_vouchers(location_id);
CREATE INDEX IF NOT EXISTS idx_store_receipt_voucher_items_voucher ON store_receipt_voucher_items(voucher_id);

CREATE INDEX IF NOT EXISTS idx_stores_requisitions_date ON stores_requisitions(requisition_date);
CREATE INDEX IF NOT EXISTS idx_stores_requisitions_status ON stores_requisitions(status);
CREATE INDEX IF NOT EXISTS idx_stores_requisitions_location ON stores_requisitions(location_id);
CREATE INDEX IF NOT EXISTS idx_stores_requisition_items_requisition ON stores_requisition_items(requisition_id);

-- Enable RLS on all new tables
ALTER TABLE material_returns ENABLE ROW LEVEL SECURITY;
ALTER TABLE material_return_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE waybills ENABLE ROW LEVEL SECURITY;
ALTER TABLE waybill_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_receipt_vouchers ENABLE ROW LEVEL SECURITY;
ALTER TABLE store_receipt_voucher_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE stores_requisitions ENABLE ROW LEVEL SECURITY;
ALTER TABLE stores_requisition_items ENABLE ROW LEVEL SECURITY;

-- RLS Policies for material_returns
CREATE POLICY "Allow all operations on material_returns" ON material_returns
  FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Allow all operations on material_return_items" ON material_return_items
  FOR ALL USING (true) WITH CHECK (true);

-- RLS Policies for waybills
CREATE POLICY "Allow all operations on waybills" ON waybills
  FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Allow all operations on waybill_items" ON waybill_items
  FOR ALL USING (true) WITH CHECK (true);

-- RLS Policies for store_receipt_vouchers
CREATE POLICY "Allow all operations on store_receipt_vouchers" ON store_receipt_vouchers
  FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Allow all operations on store_receipt_voucher_items" ON store_receipt_voucher_items
  FOR ALL USING (true) WITH CHECK (true);

-- RLS Policies for stores_requisitions
CREATE POLICY "Allow all operations on stores_requisitions" ON stores_requisitions
  FOR ALL USING (true) WITH CHECK (true);

CREATE POLICY "Allow all operations on stores_requisition_items" ON stores_requisition_items
  FOR ALL USING (true) WITH CHECK (true);

-- Function to generate unique form numbers
CREATE OR REPLACE FUNCTION generate_form_number(prefix VARCHAR, table_name VARCHAR)
RETURNS VARCHAR AS $$
DECLARE
  today_str VARCHAR;
  seq_num INTEGER;
  result VARCHAR;
BEGIN
  today_str := TO_CHAR(CURRENT_DATE, 'YYYYMMDD');
  
  -- Get the count of records created today for this table
  EXECUTE format('SELECT COUNT(*) + 1 FROM %I WHERE created_at::date = CURRENT_DATE', table_name)
  INTO seq_num;
  
  result := prefix || '-' || today_str || '-' || LPAD(seq_num::VARCHAR, 4, '0');
  RETURN result;
END;
$$ LANGUAGE plpgsql;
