# CHEMSTORE Implementation Verification Checklist

## Pre-Flight Checks

### Database Migrations
- [ ] Run migration: `30_add_soft_delete_columns.sql`
  - Adds soft delete columns to 5 tables
  - Run: `npm run db:migrate 30`
  
- [ ] Run migration: `31_add_research_lab_role.sql`
  - Creates research lab tables and roles
  - Run: `npm run db:migrate 31`

### Verify Database State
```sql
-- Check soft delete columns exist
SELECT * FROM information_schema.columns 
WHERE table_name = 'chemicals' AND column_name = 'is_deactivated';

-- Check research lab tables exist
SELECT * FROM information_schema.tables 
WHERE table_name IN ('chemical_allocations_research', 'chemical_usage_log');

-- Check roles exist
SELECT * FROM user_roles WHERE name IN ('Research Lab Staff', 'Research Supervisor');
```

---

## Component Verification

### Routes Exist
- [ ] `/auth/login` - Main login
- [ ] `/research-lab` - Research staff dashboard
- [ ] `/research-lab/login` - Research staff login portal
- [ ] `/supervisor/dashboard` - Supervisor approval panel
- [ ] `/` - Main admin dashboard

### Components Load
- [ ] `ResearchLabDashboard` renders without errors
- [ ] `ResearchLabLoginForm` renders without errors
- [ ] `SupervisorApprovalPanel` renders without errors
- [ ] `LoginForm` has role-based redirect logic

### API Endpoints Respond
- [ ] GET `/api/research-lab/allocations/[staffId]` → 200 OK
- [ ] POST `/api/research-lab/usage` → 201 Created
- [ ] GET `/api/supervisor/allocations/[supervisorId]` → 200 OK
- [ ] POST `/api/supervisor/allocations/[allocationId]` → 200 OK

---

## Functional Testing - Admin User

### Scenario: Admin can deactivate chemicals
- [ ] Login as admin
- [ ] Navigate to chemical list
- [ ] Find "Deactivate" option (not "Delete")
- [ ] Click deactivate
- [ ] Verify soft delete (record still exists in DB)
- [ ] Verify removed from active list
- [ ] Check audit log entry created

### Scenario: Admin sees all modules
- [ ] Login as admin
- [ ] Verify on main dashboard `/`
- [ ] All tabs visible (chemicals, issuance, expiry, etc.)
- [ ] Can perform all operations

---

## Functional Testing - Research Lab Staff

### Scenario: Staff member can login to research portal
- [ ] Go to `/research-lab/login`
- [ ] Enter research staff credentials
- [ ] Verify "Research Lab Staff" role validation
- [ ] Verify redirect to `/research-lab` (NOT `/`)
- [ ] Verify dashboard shows "Chemical Tracking"

### Scenario: Staff can view allocated chemicals
- [ ] Ensure database has allocations for this staff
- [ ] Login as research staff
- [ ] Navigate to dashboard
- [ ] Click "Allocated" tab
- [ ] Verify allocations display with all details
- [ ] Click on allocation to select
- [ ] Usage history should be empty initially

### Scenario: Staff cannot access admin features
- [ ] Login as research staff
- [ ] Try to access main dashboard `/`
- [ ] Verify permission guard blocks it
- [ ] Try to access `/api/admin/*`
- [ ] Verify API rejects request
- [ ] Cannot see user management module

---

## Functional Testing - Research Supervisor

### Scenario: Supervisor can login
- [ ] Go to `/auth/login`
- [ ] Enter supervisor credentials
- [ ] Verify role "Research Supervisor"
- [ ] Verify redirect to `/supervisor/dashboard` (NOT `/`)

### Scenario: Supervisor can approve allocations
- [ ] Ensure database has pending allocations for supervised staff
- [ ] Login as supervisor
- [ ] Navigate to dashboard
- [ ] Click "Pending Allocations" tab
- [ ] Find pending allocation
- [ ] Click to open details
- [ ] Add approval notes
- [ ] Click "Approve"
- [ ] Verify status changed to "approved"
- [ ] Verify allocation appears in "Approved" tab

### Scenario: Supervisor can review usage
- [ ] Ensure database has pending usage logs
- [ ] Login as supervisor
- [ ] Click "Pending Usage Reviews" tab
- [ ] Find usage entry
- [ ] Click to view details
- [ ] Add supervisor notes
- [ ] Click "Approve"
- [ ] Verify status changed to "approved"

### Scenario: Supervisor cannot approve wrong supervisor's items
- [ ] Verify CRUD logic checks `supervisor_id`
- [ ] Only items assigned to this supervisor should appear
- [ ] Query API endpoint with wrong supervisor ID
- [ ] Should return empty or error

---

## Permission Verification

### Admin Permissions
- [ ] `isAdmin()` → true
- [ ] `canAccessStockDashboard()` → true
- [ ] `canAllocateChemicals()` → true
- [ ] `canApproveUsage()` → true
- [ ] `canTrackChemicalUsage()` → true

### Research Staff Permissions
- [ ] `isResearchLabStaff()` → true
- [ ] `canAccessResearchLabDashboard()` → true
- [ ] `canTrackChemicalUsage()` → true
- [ ] `canApproveUsage()` → false
- [ ] `canAllocateChemicals()` → false

### Research Supervisor Permissions
- [ ] `isResearchSupervisor()` → true
- [ ] `canAccessResearchLabDashboard()` → true
- [ ] `canApproveUsage()` → true
- [ ] `canAllocateChemicals()` → true
- [ ] `canTrackChemicalUsage()` → true

---

## Audit Trail Verification

### Deactivation Audit
- [ ] Deactivate a chemical
- [ ] Navigate to audit log
- [ ] Verify entry exists with:
  - [ ] Action type: "deactivate_chemical"
  - [ ] Timestamp
  - [ ] Admin name
  - [ ] Reason provided

### Allocation Approval Audit
- [ ] Supervisor approves allocation
- [ ] Navigate to audit log
- [ ] Verify entry exists with:
  - [ ] Action type: "approve_allocation"
  - [ ] Supervisor name
  - [ ] Timestamp
  - [ ] Notes

### Usage Approval Audit
- [ ] Supervisor approves usage
- [ ] Navigate to audit log
- [ ] Verify entry exists with:
  - [ ] Action type: "approve_usage"
  - [ ] Timestamp
  - [ ] Approval notes

---

## Data Integrity Checks

### Soft Delete Integrity
```sql
-- Should return 0 (no hard deletes)
SELECT COUNT(*) FROM chemicals WHERE deleted_at IS NOT NULL;

-- Should show deactivated records still exist
SELECT * FROM chemicals WHERE is_deactivated = TRUE;

-- Active list should exclude deactivated
SELECT * FROM chemicals WHERE is_deactivated = FALSE;
```

### Relationship Integrity
```sql
-- Verify no orphaned allocations
SELECT * FROM chemical_allocations_research 
WHERE chemical_id NOT IN (SELECT id FROM chemicals);

-- Verify no orphaned usage logs
SELECT * FROM chemical_usage_log 
WHERE allocation_id NOT IN (SELECT id FROM chemical_allocations_research);
```

### Foreign Key Constraints
```sql
-- All supervisor_ids should exist in qcc_users
SELECT * FROM chemical_allocations_research car
WHERE supervisor_id NOT IN (SELECT id FROM qcc_users);

-- All staff_ids should exist in qcc_users
SELECT * FROM chemical_allocations_research car
WHERE staff_id NOT IN (SELECT id FROM qcc_users);
```

---

## Performance Checks

### Query Performance
- [ ] Allocations query returns < 500ms
- [ ] Usage history query returns < 500ms
- [ ] Supervisor pending items query returns < 500ms
- [ ] Dashboard stats calculate < 1000ms

### Frontend Performance
- [ ] Dashboard loads without lag
- [ ] Tab switching is instant
- [ ] Search/filter responsive (< 300ms delay)
- [ ] No console errors or warnings

---

## Security Checks

### Authentication
- [ ] Passwords not stored in plaintext (check database)
- [ ] Sessions properly managed
- [ ] Logout clears localStorage

### Authorization
- [ ] Research staff cannot access admin APIs
- [ ] Supervisors only see their supervised staff
- [ ] Role-based access enforced on all pages

### Data Protection
- [ ] Soft deleted data protected (cannot be deleted)
- [ ] Audit trail tamper-proof
- [ ] Allocation data only visible to involved parties

---

## Browser Compatibility

- [ ] Chrome/Chromium ✓
- [ ] Firefox ✓
- [ ] Safari ✓
- [ ] Edge ✓

---

## Mobile Responsiveness

- [ ] Dashboard responsive on mobile
- [ ] Forms fill correctly on small screens
- [ ] Tables scroll properly on mobile
- [ ] Touch interactions work

---

## Final Sign-Off

### Ready for Staging
- [ ] All database migrations completed
- [ ] All components rendering
- [ ] All APIs responding
- [ ] All permissions working
- [ ] All audit trails recording
- [ ] No console errors

### Ready for Production
- [ ] User acceptance testing passed
- [ ] Performance acceptable
- [ ] Security audited
- [ ] Backup procedures tested
- [ ] Disaster recovery plan in place

---

## Rollback Plan

If issues occur:
1. Stop application deployment
2. Revert migrations: `npm run db:rollback 31 30`
3. Restore from backup if needed
4. Check error logs in SYSTEM_STATUS_REPORT.md
5. Follow troubleshooting in TESTING_AND_VERIFICATION.md

---

## Support Resources

- **Testing Guide**: `TESTING_AND_VERIFICATION.md` (16 scenarios)
- **Implementation Details**: `RESEARCH_LAB_IMPLEMENTATION.md`
- **Quick Start**: `QUICK_START_RESEARCH_LAB.md`
- **System Status**: `SYSTEM_STATUS_REPORT.md`
- **This Checklist**: `IMPLEMENTATION_CHECKLIST.md`

---

**Verification Date**: ________________

**Verified By**: ________________

**Sign-Off**: ________________
