-- Simple user credentials for demo (plain text passwords)
-- This replaces the previous bcrypt version for easier testing

-- Clear existing users
DELETE FROM qcc_users;

-- Insert users with plain text passwords for demo
INSERT INTO qcc_users (
  full_name, email, employee_id, password_hash, role_id, location_id, 
  region_id, department, phone, status, created_at
) VALUES
-- Admin
('QCC Administrator', 'admin@qcc.gov.gh', 'QCC001', 'admin123', 1, 1, 1, 'Administration', '+233244123456', 'active', NOW()),

-- Head Office Central Stores Keeper
('Kwame Asante', 'kwame.asante@qcc.gov.gh', 'QCC002', 'keeper123', 2, 1, 1, 'Central Stores', '+233244234567', 'active', NOW()),

-- Regional Store Keepers
('Ama Osei', 'ama.osei@qcc.gov.gh', 'QCC003', 'regional123', 3, 2, 2, 'Regional Stores', '+233244345678', 'active', NOW()),
('Yaw Boateng', 'yaw.boateng@qcc.gov.gh', 'QCC004', 'regional123', 3, 3, 3, 'Regional Stores', '+233244456789', 'active', NOW()),

-- District Store Keepers
('Kofi Mensah', 'kofi.mensah@qcc.gov.gh', 'QCC005', 'district123', 4, 4, 2, 'District Stores', '+233244567890', 'active', NOW()),
('Akosua Frimpong', 'akosua.frimpong@qcc.gov.gh', 'QCC006', 'district123', 4, 5, 3, 'District Stores', '+233244678901', 'active', NOW()),
('Kwaku Owusu', 'kwaku.owusu@qcc.gov.gh', 'QCC007', 'district123', 4, 6, 4, 'District Stores', '+233244789012', 'active', NOW()),

-- Head Office Staff
('Efua Adjei', 'efua.adjei@qcc.gov.gh', 'QCC008', 'staff123', 5, 1, 1, 'Quality Control', '+233244890123', 'active', NOW()),
('Kojo Appiah', 'kojo.appiah@qcc.gov.gh', 'QCC009', 'staff123', 5, 1, 1, 'Procurement', '+233244901234', 'active', NOW()),

-- Regional Staff
('Abena Sarpong', 'abena.sarpong@qcc.gov.gh', 'QCC010', 'regional123', 6, 2, 2, 'Regional Operations', '+233245012345', 'active', NOW()),
('Kwesi Danso', 'kwesi.danso@qcc.gov.gh', 'QCC011', 'regional123', 6, 3, 3, 'Regional Operations', '+233245123456', 'active', NOW()),

-- District Staff
('Adwoa Nyong', 'adwoa.nyong@qcc.gov.gh', 'QCC012', 'district123', 7, 4, 2, 'District Operations', '+233245234567', 'active', NOW()),
('Fiifi Gharbin', 'fiifi.gharbin@qcc.gov.gh', 'QCC013', 'district123', 7, 5, 3, 'District Operations', '+233245345678', 'active', NOW()),
('Nana Akoto', 'nana.akoto@qcc.gov.gh', 'QCC014', 'district123', 7, 6, 4, 'District Operations', '+233245456789', 'active', NOW());
