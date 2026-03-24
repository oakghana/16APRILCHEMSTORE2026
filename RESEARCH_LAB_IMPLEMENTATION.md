# CHEMSTORE Implementation Guide: Soft Delete & Research Lab Features

## Overview

This document describes the major changes to CHEMSTORE including the transition from hard deletes to soft deletes (deactivation) and the new Research Lab Staff role with chemical tracking capabilities.

## Part 1: Soft Delete Implementation (Soft Deletes Instead of Deletion)

### Why Soft Deletes?

Soft deletes preserve the complete audit trail of all changes in the system. Instead of permanently removing data, records are marked as "deactivated" with timestamps and reasons. This allows:

- Complete historical tracking of all changes
- Ability to reactivate deactivated items if needed
- Regulatory compliance and audit requirements
- Data integrity and relationship preservation

### Changes Made

#### 1. Database Schema Changes

Added to these tables:
- `chemicals`
- `chemical_categories`
- `suppliers`
- `chemical_assignments`
- `qcc_users`

New columns:
- `is_deactivated` (boolean, default: false)
- `deactivated_at` (timestamp, nullable)
- `deactivation_reason` (text, nullable)

#### 2. CRUD Operations Updated

**Old Pattern:**
```typescript
await deleteChemical(id)  // Permanently deleted record
```

**New Pattern:**
```typescript
await deactivateChemical(id, reason?: string)  // Marks as inactive
await reactivateChemical(id)  // Restores if needed
```

#### 3. Data Filtering

By default, all queries exclude deactivated items:
```typescript
// Automatically excludes deactivated=true
const chemicals = await getChemicals()

// Include deactivated items when needed (admin only)
const allChemicals = await getChemicals({ includeDeactivated: true })
```

#### 4. Affected CRUD Functions

- `deactivateChemical()` - Mark chemical as deactivated
- `reactivateChemical()` - Restore deactivated chemical
- `deactivateCategory()` - Mark category as deactivated
- `deactivateSupplier()` - Mark supplier as deactivated

### Audit Trail Integration

All deactivations are automatically logged to the `audit_logs` table with:
- User who performed deactivation
- Timestamp
- Reason for deactivation
- Previous values

## Part 2: Research Lab Staff Role

### New User Role: Research Lab Staff

This role is designed for researchers working in laboratory settings to:
- View their allocated chemicals
- Track chemical usage by purpose, date, and supervisor
- Log experiments and chemical consumption
- Request supervisor approval for usage

### Database Schema for Research Lab Features

#### New Tables

1. **chemical_allocations_research**
   - Links chemicals to research staff
   - Tracks quantities allocated
   - Maintains allocation status (pending_approval, approved, in_use, completed)
   - Stores supervisor assignment

2. **chemical_usage_log**
   - Records each time a chemical is used
   - Stores purpose, experiment name, quantity used, date
   - Tracks supervisor approval status
   - Maintains complete usage history

3. **allocation_approvals**
   - Supervisor approval workflow
   - Tracks approval/rejection with notes
   - Timestamps for compliance

### Key Features

#### Allocation System
```typescript
// Allocate chemical to research staff
allocateChemicalToResearchStaff({
  chemical_id: 5,
  staff_id: 10,
  quantity: 500,
  supervisor_id: 15,
  notes: "For calibration experiments"
})
```

#### Usage Logging
```typescript
// Log chemical usage
logChemicalUsage({
  allocation_id: 1,
  staff_id: 10,
  quantity_used: 50,
  purpose: "Calibration Test A",
  experiment_name: "CalibExp001",
  date_used: "2024-03-23",
  notes: "Used for pH calibration"
})
```

#### Tracking
```typescript
// Fetch staff's allocations
const allocations = await getResearchLabAllocations(staffId)

// Get usage history for allocation
const usage = await getChemicalUsageHistory(allocationId)
```

### User Roles

#### Research Lab Staff
- Can view allocated chemicals
- Can log chemical usage with details
- Cannot allocate chemicals (supervisor does this)
- Cannot approve their own usage

#### Research Supervisor
- Can allocate chemicals to staff
- Can approve chemical usage logs
- Can view all staff's chemicals and usage
- Can deactivate allocations if needed

#### Admin
- Full access to all features
- Can manually deactivate/reactivate anything
- Can view complete audit trail
- Can modify supervisor assignments

## Part 3: Component Usage

### Research Lab Dashboard

The `ResearchLabDashboard` component displays:
- Summary stats (total allocated, pending, used)
- Tab view for allocated chemicals, pending approvals, usage history
- Search and filter capabilities
- Interactive allocation cards

**Location:** `/components/research-lab-dashboard.tsx`
**Route:** `/research-lab`

### Research Lab Login

The `ResearchLabLoginForm` component provides:
- Modern, professional login interface
- Role-specific login (Research Lab Staff only)
- Password and email validation
- Feature showcase

**Location:** `/components/research-lab-login-form.tsx`
**Route:** `/research-lab/login`

### Supervisor Approval Panel

The `SupervisorApprovalPanel` component enables supervisors to:
- Review pending allocations
- Review pending usage logs
- Approve or reject with notes
- View approved allocations

**Location:** `/components/supervisor-approval-panel.tsx`
**Route:** `/supervisor/dashboard`

## Part 4: Permissions

### Updated Permission System

New permission checks in `/lib/permissions.tsx`:

```typescript
// Check if user is research lab staff
permissionChecker.isResearchLabStaff()

// Check if user is research supervisor
permissionChecker.isResearchSupervisor()

// Check access to research dashboard
permissionChecker.canAccessResearchLabDashboard()

// Check if can allocate chemicals
permissionChecker.canAllocateChemicals()

// Check if can approve usage
permissionChecker.canApproveUsage()

// Check if can track usage
permissionChecker.canTrackChemicalUsage()
```

## Part 5: Implementation Checklist

### Deactivation System
- ✅ Added soft delete columns to all relevant tables
- ✅ Updated CRUD operations with deactivate/reactivate functions
- ✅ Updated getChemicals() to exclude deactivated by default
- ✅ Integrated with audit logger
- ✅ Added deactivateCategory() and deactivateSupplier() functions

### Research Lab Role
- ✅ Created Research Lab Staff and Research Supervisor roles in database
- ✅ Added chemical_allocations_research table
- ✅ Added chemical_usage_log table
- ✅ Implemented CRUD functions for allocations and usage logging
- ✅ Added getResearchLabAllocations() and getChemicalUsageHistory()

### UI Components
- ✅ Created ResearchLabDashboard component
- ✅ Created ResearchLabLoginForm component
- ✅ Created SupervisorApprovalPanel component
- ✅ Created research-lab page route
- ✅ Created research-lab/login page route
- ✅ Created supervisor/dashboard page route

### Permissions
- ✅ Added isResearchLabStaff() method
- ✅ Added isResearchSupervisor() method
- ✅ Added research-specific permission checks
- ✅ Updated usePermissions() hook

## Part 6: Next Steps & Configuration

### Database
1. Run the soft delete migration: `30_add_soft_delete_columns.sql`
2. Run the research lab schema migration: `31_add_research_lab_role.sql`

### Staff Management
1. Assign Research Lab Staff role to relevant users
2. Assign Research Supervisor role to supervisors
3. Link staff to their supervisors in the system

### UI Integration
1. Add navigation link to research lab for eligible staff
2. Add link to supervisor dashboard for supervisors
3. Update main dashboard to show research lab option

### Audit Compliance
1. All deactivations are logged
2. Complete usage history is maintained
3. Approval workflow is tracked
4. Timeline of all changes is preserved

## API Endpoints to Create (Optional)

If building REST APIs for external integration:

```
POST /api/research-lab/allocate - Allocate chemical to staff
POST /api/research-lab/usage - Log chemical usage
GET /api/research-lab/allocations/:staffId - Get staff allocations
GET /api/research-lab/usage/:allocationId - Get usage history
PUT /api/research-lab/approve/:allocationId - Approve allocation
PUT /api/research-lab/approve-usage/:usageId - Approve usage
```

## Security Considerations

1. **Role-Based Access Control**: Only Research Lab Staff and Supervisors can access research features
2. **Data Isolation**: Staff can only see their own allocations and usage
3. **Approval Workflow**: Usage must be approved by supervisor before final record
4. **Audit Trail**: All changes logged with user info and timestamps
5. **Soft Deletes**: No data loss, all historical records preserved

## Testing Recommendations

1. Test deactivation/reactivation of chemicals
2. Test research lab staff login
3. Test chemical allocation workflow
4. Test usage logging and supervisor approval
5. Test permission checks for different roles
6. Verify audit logs capture all changes
7. Test search and filter in dashboard
8. Verify data isolation between staff
