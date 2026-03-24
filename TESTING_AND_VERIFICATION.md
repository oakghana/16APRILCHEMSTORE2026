# CHEMSTORE System Testing & Verification Guide

## Overview
This document provides comprehensive testing procedures for the complete CHEMSTORE system including the new Research Lab Staff role, soft delete functionality, and supervisor approval workflows.

---

## TEST SCENARIO 1: Admin User Login & Main Dashboard

### Test Steps:
1. Navigate to `/auth/login`
2. Enter admin email and password
3. Click "Sign in"
4. Verify redirect to `/` (main dashboard)
5. Verify admin sees all modules and full access

### Expected Results:
- ✓ Login successful
- ✓ Redirected to home dashboard
- ✓ All tabs visible (chemicals, issuance, expiry, analytics, etc.)
- ✓ Can perform all CRUD operations
- ✓ Access to user management module
- ✓ Access to database backup module

---

## TEST SCENARIO 2: Research Lab Staff Login

### Test Steps:
1. Navigate to `/auth/login`
2. Enter research lab staff email and password
3. Click "Sign in"
4. System should verify role is "Research Lab Staff"
5. Verify redirect to `/research-lab`

### Expected Results:
- ✓ Login successful
- ✓ Redirected to `/research-lab` page (NOT home dashboard)
- ✓ Dashboard shows "Chemical Tracking" header
- ✓ Stats cards show: Total Allocated, Pending Approval, Total Used
- ✓ Three tabs visible: Allocated, Pending, Usage History

### Verification Checks:
- Check localStorage contains user with `user_roles.name = "Research Lab Staff"`
- Verify allocations are fetched from API `/api/research-lab/allocations/[staffId]`
- Check permission check: `isResearchLabStaff()` returns true

---

## TEST SCENARIO 3: Research Lab Staff Views Allocated Chemicals

### Prerequisites:
- User must be logged in as Research Lab Staff
- Database must contain `chemical_allocations_research` records for this staff member

### Test Steps:
1. Log in as Research Lab Staff
2. Navigate to `/research-lab`
3. Click on "Allocated" tab
4. Verify allocations appear with:
   - Chemical name
   - Quantity
   - Allocation date
   - Status badge (should show "approved")

### Expected Results:
- ✓ Allocated chemicals list displays
- ✓ Each item shows complete information
- ✓ Safety notes appear in amber box if present
- ✓ Search functionality filters by chemical name
- ✓ Can click to select allocation for usage history

---

## TEST SCENARIO 4: Research Lab Staff Logs Chemical Usage

### Prerequisites:
- Staff member has approved allocations
- Database has `chemical_usage_log` table

### Test Steps:
1. On `/research-lab` dashboard
2. Click on "Log Usage" button
3. Fill in usage details:
   - Select allocation
   - Enter quantity used
   - Enter purpose (e.g., "Calibration Test")
   - Enter experiment name
   - Select date used
   - Optional: Add notes
4. Click "Submit"

### Expected Results:
- ✓ Usage log created with status "pending_approval"
- ✓ Record appears in "Usage History" tab
- ✓ Status shows as "Pending" badge
- ✓ Can see logged by, date, and purpose
- ✓ Supervisor receives notification

---

## TEST SCENARIO 5: Research Supervisor Login

### Test Steps:
1. Navigate to `/auth/login`
2. Enter research supervisor email and password
3. Click "Sign in"
4. System should verify role is "Research Supervisor"
5. Verify redirect to `/supervisor/dashboard`

### Expected Results:
- ✓ Login successful
- ✓ Redirected to `/supervisor/dashboard` (NOT home dashboard)
- ✓ Dashboard shows "Supervisor Dashboard" header
- ✓ Three tabs visible: Pending Allocations, Pending Usage Reviews, Approved

### Verification Checks:
- Check localStorage contains user with `user_roles.name = "Research Supervisor"`
- Verify `canApproveUsage()` returns true
- Verify `isResearchSupervisor()` returns true

---

## TEST SCENARIO 6: Supervisor Approves Chemical Allocation

### Prerequisites:
- Supervisor is logged in
- Pending allocation exists in `chemical_allocations_research` with status "pending_approval"

### Test Steps:
1. Navigate to supervisor dashboard
2. Click "Pending Allocations" tab
3. Find pending allocation
4. Click allocation card
5. Dialog opens with details:
   - Staff member name
   - Chemical name and quantity
   - Notes from requester
6. Add approval notes if needed
7. Click "Approve" button

### Expected Results:
- ✓ Allocation status updated to "approved"
- ✓ approved_at timestamp set
- ✓ approval_notes saved
- ✓ Allocation moves to "Approved" tab
- ✓ Staff member can now see allocation in "Allocated" tab

### Verification Checks:
- Check database: `chemical_allocations_research.status = 'approved'` for this allocation
- Verify `approved_at` is not null
- Check audit log contains this action

---

## TEST SCENARIO 7: Supervisor Reviews Chemical Usage

### Prerequisites:
- Supervisor is logged in
- Staff member has logged usage with status "pending_approval"

### Test Steps:
1. Navigate to supervisor dashboard
2. Click "Pending Usage Reviews" tab
3. Find usage entry
4. Click usage card to view details:
   - Staff member who logged it
   - Chemical used
   - Quantity used
   - Purpose and experiment name
   - Date used
   - Notes
5. Add supervisor notes if needed
6. Click "Approve" button

### Expected Results:
- ✓ Usage status updated to "approved"
- ✓ approved_at timestamp set
- ✓ approval_notes saved
- ✓ Usage moves to history
- ✓ Staff can see approved usage in history

---

## TEST SCENARIO 8: Soft Delete - Deactivate Chemical

### Prerequisites:
- Admin is logged in
- Chemical exists in database

### Test Steps:
1. On main dashboard, find chemical to deactivate
2. Click three-dot menu
3. Select "Deactivate" (NOT "Delete")
4. Optionally enter deactivation reason
5. Click "Confirm"

### Expected Results:
- ✓ Chemical still exists in database (NOT deleted)
- ✓ `is_deactivated` set to true
- ✓ `deactivated_at` set to current timestamp
- ✓ `deactivation_reason` saved
- ✓ Chemical disappears from active chemical list
- ✓ Audit log entry created
- ✓ Chemical can be reactivated later

### Verification Checks:
- Query database: `SELECT * FROM chemicals WHERE id = X`
- Verify row exists with `is_deactivated = true`
- Verify `getChemicals()` excludes deactivated by default
- Verify `getChemicals({ includeDeactivated: true })` includes them

---

## TEST SCENARIO 9: Soft Delete - Deactivate Supplier

### Test Steps:
1. Navigate to supplier management
2. Find supplier to deactivate
3. Click three-dot menu
4. Select "Deactivate"
5. Enter reason
6. Confirm

### Expected Results:
- ✓ Supplier deactivated (not deleted)
- ✓ `suppliers.is_deactivated = true`
- ✓ `suppliers.deactivated_at` set
- ✓ Supplier hidden from active lists
- ✓ Can be restored

---

## TEST SCENARIO 10: Soft Delete - Deactivate Category

### Test Steps:
1. Navigate to chemical categories
2. Find category to deactivate
3. Click three-dot menu
4. Select "Deactivate"
5. Enter reason
6. Confirm

### Expected Results:
- ✓ Category deactivated
- ✓ `chemical_categories.is_deactivated = true`
- ✓ Hidden from active lists
- ✓ Can be restored

---

## TEST SCENARIO 11: Permission Checks - Research Lab Staff Cannot Access Admin Panel

### Test Steps:
1. Log in as Research Lab Staff
2. Try to access `/` (main dashboard)
3. Or try to manually navigate to `/api/admin/*`

### Expected Results:
- ✓ Permission guard blocks access
- ✓ Shows "You don't have permission..." message
- ✓ Cannot access user management, backup, or other admin features

---

## TEST SCENARIO 12: Permission Checks - Regular Staff Cannot Approve Usage

### Test Steps:
1. Log in as Research Lab Staff
2. Try to access `/supervisor/dashboard`
3. Or check if "Approve" button is disabled

### Expected Results:
- ✓ Redirected to `/research-lab`
- ✓ Cannot see supervisor panel
- ✓ `canApproveUsage()` returns false

---

## TEST SCENARIO 13: Audit Trail - Deactivation Logged

### Test Steps:
1. Deactivate a chemical (Scenario 8)
2. Navigate to Audit Trail view
3. Search for deactivation entry

### Expected Results:
- ✓ Audit entry shows:
  - Action: "deactivate_chemical"
  - Timestamp
  - Admin name
  - Chemical name and ID
  - Deactivation reason
  - Before/after state

---

## TEST SCENARIO 14: Audit Trail - Supervisor Approvals Logged

### Test Steps:
1. Supervisor approves allocation (Scenario 6)
2. Navigate to Audit Trail
3. Search for approval entry

### Expected Results:
- ✓ Audit entry shows:
  - Action: "approve_allocation"
  - Supervisor name
  - Staff member name
  - Timestamp
  - Approval notes

---

## TEST SCENARIO 15: Role-Based Navigation After Login

### Test Cases:

#### Admin Login:
- Enter admin credentials
- Verify redirect to `/`
- Verify dashboard shows all modules

#### Research Lab Staff Login:
- Enter staff credentials
- Verify redirect to `/research-lab`
- Verify chemical tracking dashboard shown

#### Research Supervisor Login:
- Enter supervisor credentials
- Verify redirect to `/supervisor/dashboard`
- Verify approval panels shown

#### Regular Staff/Keeper:
- Enter regular credentials
- Verify redirect to `/`
- Verify appropriate modules shown based on role

---

## TEST SCENARIO 16: API Endpoint Verification

### Test: GET /api/research-lab/allocations/[staffId]
```bash
curl -X GET https://your-domain/api/research-lab/allocations/123
# Expected: 200 OK with allocation list
```

### Test: POST /api/research-lab/usage
```bash
curl -X POST https://your-domain/api/research-lab/usage \
  -H "Content-Type: application/json" \
  -d '{
    "allocation_id": 1,
    "staff_id": 123,
    "quantity_used": 50,
    "purpose": "Test",
    "experiment_name": "Experiment A",
    "date_used": "2024-03-24"
  }'
# Expected: 201 Created with usage log entry
```

### Test: GET /api/supervisor/allocations/[supervisorId]
```bash
curl -X GET https://your-domain/api/supervisor/allocations/456
# Expected: 200 OK with pending allocations
```

---

## Common Issues & Fixes

### Issue: "You don't have permission to access..."
**Solution**: Verify user role in database and that permissions are set correctly

### Issue: Redirect loop between login and dashboard
**Solution**: Check localStorage "qcc_user" is being set correctly after login

### Issue: Research lab dashboard showing blank
**Solution**: Verify allocations exist in database for this staff member

### Issue: Supervisor can't see pending items
**Solution**: Verify supervisor_id is correctly set in allocation records

### Issue: Deactivation not working
**Solution**: Verify columns exist (`is_deactivated`, `deactivated_at`) in database

---

## Database Verification Checklist

- [ ] `chemicals` table has `is_deactivated`, `deactivated_at`, `deactivation_reason` columns
- [ ] `suppliers` table has soft delete columns
- [ ] `chemical_categories` table has soft delete columns
- [ ] `chemical_allocations_research` table exists with all required fields
- [ ] `chemical_usage_log` table exists with all required fields
- [ ] `user_roles` contains "Research Lab Staff" and "Research Supervisor" entries
- [ ] Test users exist with correct role assignments
- [ ] Audit log table captures all deactivations and approvals

---

## Sign-Off Checklist

Before considering the implementation complete:

- [ ] All 16 test scenarios pass
- [ ] No console errors during testing
- [ ] Soft delete works for chemicals, suppliers, categories
- [ ] Research staff can login and see dashboard
- [ ] Supervisors can approve allocations and usage
- [ ] Audit trail captures all actions
- [ ] Permission checks prevent unauthorized access
- [ ] Role-based redirects work correctly
- [ ] API endpoints respond correctly
- [ ] Database has no orphaned records
