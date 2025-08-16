-- Creating 14 dummy users with specified roles for QCC CHEMSTORE
-- Insert 14 dummy users with the specified roles

-- First, let's ensure we have some locations and regions (if they don't exist)
INSERT INTO qcc_regions (name, code) VALUES 
('Greater Accra', 'GAR'),
('Ashanti', 'ASH'),
('Western', 'WES'),
('Northern', 'NOR')
ON CONFLICT (name) DO NOTHING;

INSERT INTO qcc_locations (name, type, region_id, address, contact_person, phone, email, active) VALUES 
('Head Office - Accra', 'head_office', 1, 'Liberation Road, Accra', 'John Mensah', '+233244123456', 'headoffice@qcc.gov.gh', true),
('Kumasi Regional Office', 'regional', 2, 'Bantama, Kumasi', 'Mary Asante', '+233244234567', 'kumasi@qcc.gov.gh', true),
('Takoradi Regional Office', 'regional', 3, 'Market Circle, Takoradi', 'Peter Adjei', '+233244345678', 'takoradi@qcc.gov.gh', true),
('Tamale Regional Office', 'regional', 4, 'Central Market, Tamale', 'Fatima Ibrahim', '+233244456789', 'tamale@qcc.gov.gh', true),
('Tema District Office', 'district', 1, 'Community 1, Tema', 'Samuel Tetteh', '+233244567890', 'tema@qcc.gov.gh', true),
('Obuasi District Office', 'district', 2, 'Obuasi Town Center', 'Grace Owusu', '+233244678901', 'obuasi@qcc.gov.gh', true)
ON CONFLICT (name) DO NOTHING;

-- Now insert the 14 dummy users
INSERT INTO qcc_users (email, full_name, phone, role_id, location_id, region_id, employee_id, department, status) VALUES 
-- Admin (1 user)
('admin@qcc.gov.gh', 'Dr. Emmanuel Kwame Asante', '+233244111001', 1, 1, 1, 'QCC001', 'Administration', 'active'),

-- Head Office Central Stores Keeper (2 users)
('stores.keeper1@qcc.gov.gh', 'Margaret Akosua Boateng', '+233244111002', 2, 1, 1, 'QCC002', 'Central Stores', 'active'),
('stores.keeper2@qcc.gov.gh', 'Joseph Kwaku Mensah', '+233244111003', 2, 1, 1, 'QCC003', 'Central Stores', 'active'),

-- Regional Store Keeper (3 users)
('regional.keeper.kumasi@qcc.gov.gh', 'Akosua Frimpong', '+233244111004', 3, 2, 2, 'QCC004', 'Regional Stores', 'active'),
('regional.keeper.takoradi@qcc.gov.gh', 'Kwame Nkrumah Osei', '+233244111005', 3, 3, 3, 'QCC005', 'Regional Stores', 'active'),
('regional.keeper.tamale@qcc.gov.gh', 'Amina Mohammed', '+233244111006', 3, 4, 4, 'QCC006', 'Regional Stores', 'active'),

-- District Store Keeper (3 users)
('district.keeper.tema@qcc.gov.gh', 'Samuel Tetteh Larbi', '+233244111007', 4, 5, 1, 'QCC007', 'District Stores', 'active'),
('district.keeper.obuasi@qcc.gov.gh', 'Grace Yaa Owusu', '+233244111008', 4, 6, 2, 'QCC008', 'District Stores', 'active'),
('district.keeper.ho@qcc.gov.gh', 'Francis Koku Agbenyega', '+233244111009', 4, 1, 1, 'QCC009', 'District Stores', 'active'),

-- Head Office Staff (2 users)
('staff.ho1@qcc.gov.gh', 'Elizabeth Ama Sarpong', '+233244111010', 5, 1, 1, 'QCC010', 'Quality Assurance', 'active'),
('staff.ho2@qcc.gov.gh', 'Michael Kofi Asiedu', '+233244111011', 5, 1, 1, 'QCC011', 'Laboratory Services', 'active'),

-- Regional Staff (2 users)
('staff.regional1@qcc.gov.gh', 'Comfort Adjoa Mensah', '+233244111012', 6, 2, 2, 'QCC012', 'Field Operations', 'active'),
('staff.regional2@qcc.gov.gh', 'Ibrahim Abdul Rahman', '+233244111013', 6, 4, 4, 'QCC013', 'Field Operations', 'active'),

-- District Staff (1 user)
('staff.district1@qcc.gov.gh', 'Rebecca Efua Asante', '+233244111014', 7, 5, 1, 'QCC014', 'Field Inspection', 'active');

-- Update some users with last login times to make it realistic
UPDATE qcc_users SET last_login = NOW() - INTERVAL '1 day' WHERE id IN (1, 2, 4);
UPDATE qcc_users SET last_login = NOW() - INTERVAL '3 days' WHERE id IN (3, 5, 7);
UPDATE qcc_users SET last_login = NOW() - INTERVAL '1 week' WHERE id IN (6, 8, 10);
