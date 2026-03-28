-- Update Storekeeper role permissions for multi-department inspection workflow
-- The storekeeper becomes a REQUESTER who initiates the inspection workflow
-- and RECEIVER who completes the receipt after all approvals

-- Insert or update storekeeper role with new permissions
INSERT INTO public.user_roles (name, description, active, permissions)
VALUES (
  'Central Storekeeper',
  'Head Office Central Store Keeper - Initiates inspection requests and completes receipts',
  true,
  jsonb_build_object(
    'can_create_inspection_requests', true,
    'can_view_inspection_status', true,
    'can_complete_receipts', true,
    'can_view_all_inspections', true,
    'can_file_vouchers', true,
    'inspection_roles', jsonb_build_array(
      'requester',
      'final_receiver'
    )
  )
)
ON CONFLICT (name) DO UPDATE
SET 
  description = 'Head Office Central Store Keeper - Initiates inspection requests and completes receipts',
  permissions = jsonb_build_object(
    'can_create_inspection_requests', true,
    'can_view_inspection_status', true,
    'can_complete_receipts', true,
    'can_view_all_inspections', true,
    'can_file_vouchers', true,
    'inspection_roles', jsonb_build_array(
      'requester',
      'final_receiver'
    )
  );

-- Update role permissions mapping
INSERT INTO public.role_permissions (role_id, permission_name)
SELECT 
  r.id,
  perm.permission
FROM public.user_roles r
CROSS JOIN (
  VALUES 
    ('inspection:create'),
    ('inspection:view_all'),
    ('inspection:complete_receipt'),
    ('inspection:file_voucher'),
    ('receipt:receive'),
    ('receipt:file')
) AS perm(permission)
WHERE r.name = 'Central Storekeeper'
ON CONFLICT DO NOTHING;
