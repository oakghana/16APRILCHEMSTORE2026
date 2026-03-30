-- Test Approval Workflow Data
INSERT INTO chemical_requisitions (requisition_number, requested_by, location_id, department, purpose, status, created_at, updated_at)
VALUES ('HO-001', 1, 1, 'Non-Accounts', 'Test', 'submitted', NOW(), NOW());
