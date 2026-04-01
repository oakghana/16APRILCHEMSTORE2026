# Security Officer & District Officer Role Implementation

## Overview
This document outlines the implementation of proper role-based dashboard configurations for Security Officer and District Officer roles in the QCC CHEMSTORE application.

## Issues Fixed

### 1. Security Officer Role - Missing Tab Access
**Problem:** Security Officer logged into the dashboard but could only see "Inventory" and "Requisitions" tabs, when they should have access to read-only views of multiple modules.

**Solution:** Added dedicated Security Officer role detection and tab rendering:
- Added `isSecurityOfficer()` callback function to detect Security Officer role
- Created a separate tab list for Security Officer with read-only access to:
  - Inventory (read-only)
  - Transfers (read-only)
  - Reports (read-only)
  - Approvals (read-only)
  - Audit Logs (read-only)
  - Batch Inspection (read-only)
  - Requisitions (view-only)

**Implementation Details:**
- File: `/components/chemical-dashboard.tsx`
- Line ~237-239: Added `isSecurityOfficer()` callback
- Line ~605-621: Added Security Officer tab triggers
- Line ~815-857: Added Security Officer tab content rendering
- Security Officer tabs are rendered in their own conditional block before the standard user tabs

### 2. District Officer Role - Missing Approval Workflow Tabs
**Problem:** District Officer couldn't see approval workflow and related tabs in their dashboard needed for their approval workflow responsibilities.

**Solution:** Added dedicated District Officer role detection and tab rendering:
- Added `isDistrictOfficer()` callback function to detect District Officer role
- Created a separate tab list for District Officer with:
  - Approvals tab (for approving requisitions)
  - Approval Workflow tab (for workflow management)
  - Requisitions tab (for viewing requisitions)

**Implementation Details:**
- File: `/components/chemical-dashboard.tsx`
- Line ~241-243: Added `isDistrictOfficer()` callback
- Line ~623-629: Added District Officer tab triggers
- Line ~859-872: Added District Officer tab content rendering
- District Officer tabs are rendered in their own conditional block

## Technical Changes

### Tab Rendering Logic (chemical-dashboard.tsx)

#### Before:
```typescript
{!isStaff() && !isInspectionTeamMember() && (
  // All non-staff, non-inspection users rendered here
)}
```

#### After:
```typescript
{isSecurityOfficer() ? (
  // Security Officer specific tabs
) : isDistrictOfficer() ? (
  // District Officer specific tabs
) : !isStaff() && !isInspectionTeamMember() && (
  // Standard user tabs
)}
```

### Updated Function: `canSeeApprovalTab()`
- Added District Officer and Security Officer to the approval tab visibility check
- Security Officer can now see approvals for audit purposes
- District Officer can see and work with approval workflows

### Updated Batch Inspection Access
- Added "Security Officer" to the batch inspection role check
- Security Officer can now access batch inspection records

## Tab Content Mapping

### Security Officer Dashboard
| Tab | Component | Mode |
|-----|-----------|------|
| Inventory | ChemicalList | Read-only |
| Transfers | InterTransferWorkflow | View-only |
| Reports | CustomReports | Read-only |
| Approvals | HOExecutiveApprovals | View-only |
| Audit Logs | AuditTrailViewer | Read-only |
| Batch Inspection | BatchInspectionRequest | View-only |
| Requisitions | ChemicalRequisitionForm | View-only |

### District Officer Dashboard
| Tab | Component | Mode |
|-----|-----------|------|
| Approvals | HOExecutiveApprovals | Full access |
| Approval Workflow | DigitalRequisitionWorkflow | Full access |
| Requisitions | ChemicalRequisitionForm | Full access |

## Permissions Integration

The implementation aligns with the permissions system defined in `/lib/permissions.tsx`:
- `canAccessSecurityOfficerModules()` - Validates Security Officer can access their modules
- `canViewSecurityOfficerReadOnlyData(dataType)` - Grants read-only access to specific data
- `canSeeTab(tabKey)` - Updated to include Security Officer and District Officer tabs

## Testing Checklist

To verify the implementation works correctly:

1. **Security Officer Login Test:**
   - [ ] Log in as Security Officer
   - [ ] Verify 7 tabs appear (Inventory, Transfers, Reports, Approvals, Audit Logs, Batch Inspection, Requisitions)
   - [ ] Verify all tabs show content
   - [ ] Verify cannot perform write operations (create, update, delete)

2. **District Officer Login Test:**
   - [ ] Log in as District Officer
   - [ ] Verify 3 tabs appear (Approvals, Approval Workflow, Requisitions)
   - [ ] Verify all tabs show content
   - [ ] Verify can see only district-level requisitions

3. **Other Roles Not Affected:**
   - [ ] Staff role dashboard unchanged
   - [ ] Keeper roles dashboard unchanged
   - [ ] HO Executive dashboard unchanged
   - [ ] Admin dashboard unchanged

## Role Identity

The implementation assumes:
- **Security Officer Role Name:** "Security Officer" (in `user_roles.name`)
- **District Officer Role Name:** "District Officer" (in `user_roles.name`)

If your database uses different role names, update the conditions in lines 238 and 242 of `chemical-dashboard.tsx`.

## Related Files Modified

1. `/components/chemical-dashboard.tsx` - Main implementation
2. `/lib/permissions.tsx` - Permission methods added (from previous implementation)
3. `/components/chemical-usage-tracker.tsx` - "Notes" field renamed to "Location"

## Future Enhancements

- Add write permission controls for specific data types in Security Officer dashboard
- Implement district-level data filtering for District Officer
- Add activity logging for Security Officer actions
- Create compliance reports specific to Security Officer role
