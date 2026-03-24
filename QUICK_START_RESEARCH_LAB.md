# Quick Start Guide - Research Lab Features

## Prerequisites

Before starting, ensure you have:
- Access to the Supabase database
- Admin credentials for user management
- The CHEMSTORE app running locally

---

## Step 1: Run Database Migrations

Execute the migration scripts in order:

```bash
# First: Add soft delete columns to existing tables
npm run migrate scripts/30_add_soft_delete_columns.sql

# Second: Add research lab role and new tables
npm run migrate scripts/31_add_research_lab_role.sql
```

Or manually in Supabase SQL editor:
1. Copy contents of `30_add_soft_delete_columns.sql` and execute
2. Copy contents of `31_add_research_lab_role.sql` and execute

---

## Step 2: Create Research Lab Staff Users

In your Supabase dashboard, insert test users:

```sql
-- Create Research Lab Staff user
INSERT INTO qcc_users (
  email,
  full_name,
  password_hash,
  status,
  location_id,
  user_role_id
) VALUES (
  'researcher@lab.com',
  'Dr. Sarah Johnson',
  'password123',
  'active',
  1,
  (SELECT id FROM user_roles WHERE name = 'Research Lab Staff')
);

-- Create Research Supervisor user
INSERT INTO qcc_users (
  email,
  full_name,
  password_hash,
  status,
  location_id,
  user_role_id
) VALUES (
  'supervisor@lab.com',
  'Dr. Michael Chen',
  'password123',
  'active',
  1,
  (SELECT id FROM user_roles WHERE name = 'Research Supervisor')
);
```

---

## Step 3: Allocate Test Chemicals

Create a test allocation:

```sql
INSERT INTO chemical_allocations_research (
  chemical_id,
  staff_id,
  quantity,
  supervisor_id,
  status,
  allocated_at,
  notes
) VALUES (
  1,  -- chemical ID
  (SELECT id FROM qcc_users WHERE email = 'researcher@lab.com'),
  500,
  (SELECT id FROM qcc_users WHERE email = 'supervisor@lab.com'),
  'approved',
  NOW(),
  'For calibration experiments'
);
```

---

## Step 4: Test the Features

### Research Lab Staff Dashboard
1. Go to `/research-lab/login`
2. Login with email: `researcher@lab.com` / password: `password123`
3. You'll see your allocated chemicals
4. View the usage history
5. Check pending approvals

### Supervisor Dashboard
1. Go to `/supervisor/dashboard`
2. View pending allocations
3. Review pending usage
4. Approve or reject with notes

---

## Features to Test

### 1. Soft Delete Functionality
```typescript
// In browser console or API call
import { deactivateChemical } from '@/lib/crud-operations'

// Deactivate a chemical
await deactivateChemical(1, 'Discontinued product')

// Reactivate it
import { reactivateChemical } from '@/lib/crud-operations'
await reactivateChemical(1)
```

### 2. Chemical Allocation
```typescript
import { allocateChemicalToResearchStaff } from '@/lib/crud-operations'

await allocateChemicalToResearchStaff({
  chemical_id: 2,
  staff_id: 10,
  quantity: 1000,
  supervisor_id: 15,
  notes: "For quality control testing"
})
```

### 3. Log Usage
```typescript
import { logChemicalUsage } from '@/lib/crud-operations'

await logChemicalUsage({
  allocation_id: 1,
  staff_id: 10,
  quantity_used: 100,
  purpose: "Calibration verification",
  experiment_name: "CalibExp001",
  date_used: "2024-03-23",
  notes: "Successful test run"
})
```

### 4. View Dashboard
- Navigate to `/research-lab` to see research staff dashboard
- Navigate to `/supervisor/dashboard` to see supervisor panel
- Both show real-time data with search and filter

---

## Troubleshooting

### Issue: "You don't have permission to access"
**Solution:** Make sure user has correct role assigned in database

### Issue: No allocated chemicals showing
**Solution:** 
1. Verify allocations exist in `chemical_allocations_research` table
2. Check staff_id matches logged-in user
3. Ensure `is_deactivated` is false

### Issue: Usage not saving
**Solution:**
1. Verify `chemical_usage_log` table exists
2. Check allocation_id is valid
3. Ensure supervisor_id is set

### Issue: Login not working
**Solution:**
1. Verify user exists in `qcc_users` table
2. Check password matches
3. Verify status is 'active'
4. Ensure user_role_id points to correct role

---

## Database Queries for Debugging

```sql
-- Check soft delete status
SELECT id, name, is_deactivated, deactivated_at 
FROM chemicals 
LIMIT 10;

-- View all research staff
SELECT u.id, u.full_name, u.email, r.name 
FROM qcc_users u 
JOIN user_roles r ON u.user_role_id = r.id 
WHERE r.name IN ('Research Lab Staff', 'Research Supervisor');

-- View allocations for a staff member
SELECT ca.id, c.name, ca.quantity, ca.status, ca.allocated_at
FROM chemical_allocations_research ca
JOIN chemicals c ON ca.chemical_id = c.id
WHERE ca.staff_id = 10
AND ca.is_deactivated = false;

-- View usage history
SELECT cl.id, cl.quantity_used, cl.purpose, cl.date_used, cl.status
FROM chemical_usage_log cl
WHERE cl.allocation_id = 1
ORDER BY cl.date_used DESC;
```

---

## Configuration

### Change Login Credentials
Update `/components/research-lab-login-form.tsx`:
- Modify email validation rules
- Add company logo
- Adjust color scheme

### Modify Dashboard
Update `/components/research-lab-dashboard.tsx`:
- Add/remove fields from allocation cards
- Change tab order
- Adjust stats display

### Update Permissions
Edit `/lib/permissions.tsx`:
- Add new permission checks
- Modify role definitions
- Add supervisor hierarchy

---

## Deployment Checklist

Before deploying to production:

- ✅ Run database migrations
- ✅ Create production user accounts
- ✅ Test soft delete functionality
- ✅ Test research lab dashboard
- ✅ Test supervisor approvals
- ✅ Verify permissions work
- ✅ Check audit trail logging
- ✅ Load test with multiple users
- ✅ Backup database before deployment
- ✅ Train staff on new features

---

## Support

For issues or questions:
1. Check `/RESEARCH_LAB_IMPLEMENTATION.md` for detailed documentation
2. Review component JSDoc comments
3. Check database schema in migration files
4. Run debugging queries provided above

---

## Next Steps

1. Create all production user accounts
2. Train research staff on dashboard
3. Train supervisors on approval workflow
4. Monitor usage during rollout
5. Gather feedback for improvements
6. Plan Phase 2 enhancements
