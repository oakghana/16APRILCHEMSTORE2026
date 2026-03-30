# CHEMSTORE Workflow Validation Guide

## Overview
This document validates all approval workflows in the CHEMSTORE application and provides testing guidelines for each workflow type.

---

## 1. CHEMICAL REQUISITION APPROVAL WORKFLOW

### Approval Chain
1. **District/Regional Store Keeper** (Creates requisition)
2. **Regional Store Keeper** (Approves if District) → via `approval_queue`
3. **HO Executive** (Approves) → via `approval_queue`
4. **HO Accounts Head** (Final approval) → via `approval_queue`

### Location Routing Logic (`app/api/requisitions/submit/route.ts`)
- **For Non-HO locations** (District/Regional):
  - Routes to Regional Store Keeper FIRST (approval_type: 'regional_storekeeper')
  - Then to HO Executive (approval_type: 'executive')
  - Then to Account Head (approval_type: 'account_head')

- **For HO locations** (Head Office/Central):
  - Skips Regional SK (already at HO)
  - Routes to HO Executive (approval_type: 'executive')
  - Then to Account Head (approval_type: 'account_head')

### Status Flow
- Created: `pending` status
- After each approval: Moves to next approver in queue
- Final approval: Status changes to `approved`
- Rejection at any stage: Status becomes `rejected`

### Notification Sent
- Type: "requisition_submitted", "requisition_approved", "requisition_rejected"
- Recipients: At each stage, the next approver receives a notification

### Key Components
- **Submit Form**: `components/chemical-requisition-form.tsx`
- **Approval Queue Handler**: `app/api/requisitions/submit/route.ts` (lines 70-158)
- **Approver View**: `components/ho-executive-approvals.tsx` (for approvers)

### Testing Checklist
- [ ] District SK creates requisition → routes to Regional SK
- [ ] Regional SK approves → routes to HO Executive
- [ ] HO Executive approves → routes to HO Accounts Head
- [ ] HO Accounts Head approves → status changes to "approved"
- [ ] Rejection at Regional SK → moves back to creator
- [ ] Rejection at HO Executive → moves back to creator
- [ ] Creator sees requisition in "Your Requisitions" panel with correct status

---

## 2. DISTRICT STOCK TRANSFER WORKFLOW

### Approval Chain
1. **Regional Store Keeper** (Creates transfer request)
2. **District Store Keeper (Source District)** (Approves or Rejects)
3. Stock deducted from source, added to destination on approval

### Visibility Rules
- **District Store Keepers** see only their own district's pending transfers
- **Regional Store Keepers** see all transfers within their region
- **HO Executive** sees all transfers across all districts
- **HO Central Stores Keeper** can view all transfers (read-only)

### Approval Logic (`components/stock-transfer.tsx` lines 407-493)
1. **On Approve**:
   - Update `stock_transfer_requests` status to "approved"
   - Deduct quantity from `chemical_stock` at source district
   - Add quantity to `chemical_stock` at destination district (or create new entry)
   - Send notification to Regional SK with message "Transfer Request Approved"
   - Reload pending approvals and transfer list

2. **On Reject**:
   - Update `stock_transfer_requests` status to "rejected"
   - Store rejection reason
   - Send notification to Regional SK with rejection reason
   - No stock movement

### Stock Deduction Details
- Source: `chemical_stock` table filtered by `chemical_id` + `from_district_id`
- Uses `Math.max(0, current_stock - quantity)` to prevent negative stock
- Destination: Creates new entry if stock doesn't exist in destination

### Testing Checklist
- [ ] Regional SK creates transfer between two districts
- [ ] District SK at source district sees pending transfer
- [ ] District SK approves → stock moves from source to destination
- [ ] District SK can view transfer history in "All Transfers"
- [ ] Reject transfers → shows rejection reason in notification
- [ ] HO Executive can view and manage transfers from all districts
- [ ] Stock deduction doesn't go below zero
- [ ] New stock entries created for destination if needed

---

## 3. REGIONAL STOCK TRANSFER WORKFLOW

### Approval Chain
1. **Regional Store Keeper** (Creates inter-regional transfer)
2. **HO Central Stores Keeper** (Approves or Rejects)
3. **HO Executive** (View only)

### Visibility Rules
- **Regional Store Keepers** see transfers from their region
- **HO Central Stores Keeper** sees all inter-regional transfers, can approve/reject
- **HO Executive** sees all transfers (read-only)

### Key Difference from District Transfers
- Aggregates stock from ALL districts within a region (regional-level view)
- Approver is always HO Central Stores Keeper (not district-level)
- Used for large-scale stock balancing between regions

### Component
- `components/regional-stock-transfer.tsx`

### Testing Checklist
- [ ] Regional SK creates inter-regional transfer
- [ ] HO Central Stores Keeper sees pending approval
- [ ] HO Central Stores Keeper approves → stock moves between regions
- [ ] Regional-level stock aggregation shows correct totals
- [ ] Reject transfers → notification sent to Regional SK
- [ ] HO Executive can view all regional transfers (read-only, no approve button)

---

## 4. BATCH INSPECTION REQUEST WORKFLOW

### Approval/Completion Chain
1. **Head Office Central Stores Keeper / HO Account Head** (Creates inspection request)
2. **Selects chemical batches** to lock for inspection
3. **Inspection status updated** as batches are inspected
4. **When all batches inspected**: Inspection marked as completed

### Visibility & Permissions
- **HO Central Stores Keeper**: Can CREATE and MANAGE inspection requests
- **HO Account Head**: Can CREATE and MANAGE inspection requests
- **Regional/District Keepers**: Can VIEW inspections (read-only)

### Batch Locking
- When inspection created, selected batches are locked (`is_locked = true` in `inspection_batches`)
- Locked batches cannot be transferred during inspection period
- On completion, batches are unlocked

### Key Component
- `components/batch-inspection-request.tsx`

### Testing Checklist
- [ ] HO Central Keeper creates inspection request
- [ ] Only Nsawam Stores (Head Office/Central) batches available
- [ ] Selected batches are locked
- [ ] Cannot transfer locked batches
- [ ] Inspection status displays "Pending Inspection"
- [ ] On completion, batches unlocked
- [ ] Regional/District Keepers can view inspection details

---

## 5. USER & ROLE MANAGEMENT WORKFLOWS

### Admin Tasks
1. **Creating Users**: `components/user-management.tsx`
   - Select location and role
   - Assign email
   - System generates password or allows custom password

2. **Assigning Roles**: `components/admin-user-role-manager.tsx`
   - Fetch active roles from `user_roles` table dynamically
   - Only active roles (active = true) appear in dropdown
   - Users see role-specific tabs based on their role

3. **Role Visibility**:
   - **Admin**: See all tabs
   - **HO Executive**: Approvals, Transfers, Analytics, Reports
   - **HO Central Stores Keeper**: Receipts (IssuanceTracking), Transfers (Regional), Batch Inspection, Stock Ledger
   - **HO Accounts Head**: Requisitions, Receipts, Expiration
   - **Regional Store Keeper**: Stock Transfers, Requisitions, My Requests
   - **District Store Keeper**: Stock Transfers (district-level), Requisitions

### Active Roles in System (from `user_roles` table, active = true)
- Admin
- Head Office Executive
- Head Office Central Stores Keeper
- Head Office Accounts Head
- Regional Store Keeper
- District Store Keeper
- Officer in Charge
- Central Storekeeper
- Regional Manager
- Head Office Head of Department

### Components Involved
- **User Creation**: `components/user-management.tsx`
- **Role Assignment**: `components/admin-user-role-manager.tsx`
- **Role Fetching**: Dynamically from `user_roles` table (only active=true)

### Testing Checklist
- [ ] Admin can create user with specific role
- [ ] New user assigned correct location
- [ ] User login routes to correct dashboard based on role
- [ ] Role-specific tabs visible/hidden correctly
- [ ] Deactivating role (active=false) removes it from all dropdowns
- [ ] Adding new role (active=true) appears in all role selector dropdowns
- [ ] User permissions match role permissions
- [ ] Approval workflows route to correct approvers based on role

---

## 6. STOCK DEDUCTION & INVENTORY TRACKING

### When Stock is Deducted
1. **District Transfer Approval**: Deducted from source, added to destination
2. **Chemical Issuance**: Deducted from store when issuance is confirmed
3. **Manual Inventory Adjustment**: Admin can adjust stock levels
4. **Requisition Issuance**: Stock deducted when issued to requester

### Stock Tracking Tables
- `chemical_stock`: Current stock levels by chemical and location
- `stock_movements`: Audit trail of all stock changes (chemical_id, location_id, quantity_change, reason)
- `chemical_issuances`: Records of chemicals issued with timestamp and approver
- `stock_transfer_requests`: Records of transfers between locations

### Testing Checklist
- [ ] Stock deduction doesn't occur until approval
- [ ] Stock movement audit trail records all changes
- [ ] Stock cannot go below zero
- [ ] Manual adjustments create audit entries
- [ ] Issuance confirmation triggers stock deduction
- [ ] Transfers create movement records with correct reason

---

## 7. NOTIFICATION ROUTING & ALERTS

### Notification Triggers
- **Requisition Created**: Routed approvers notified
- **Requisition Approved/Rejected**: Creator notified
- **Transfer Requested**: District SK notified (if district transfer)
- **Transfer Approved/Rejected**: Regional SK notified
- **Inspection Created**: HO Executive notified
- **Issuance Confirmed**: Requester notified

### Notification System
- Stored in `notifications` table
- Type: "requisition_submitted", "transfer_approved", "transfer_rejected", etc.
- Severity: "INFO", "WARNING", "CRITICAL"
- Recipients: Identified by `recipient_id` (user ID)
- Link to entity: `data` field contains related IDs for linking

### Components
- `components/modern-notification-system.tsx`

### Testing Checklist
- [ ] All approvers receive notifications when routing
- [ ] Notification messages include relevant details (chemical name, quantity, etc.)
- [ ] Notifications marked as read when clicked
- [ ] Notification count decrements after reading
- [ ] Historical notifications retained in database

---

## CRITICAL WORKFLOWS SUMMARY TABLE

| Workflow | Initiator | Approvers | Stock Change | Notification |
|----------|-----------|-----------|--------------|--------------|
| Chemical Requisition | District/Regional SK | Regional SK → HO Exec → HO AH | None (at approval stage) | Yes, at each step |
| District Transfer | Regional SK | District SK (source) | Deduct source, add dest | Yes, on approve/reject |
| Regional Transfer | Regional SK | HO Central Keeper | Deduct region, add region | Yes, on approve/reject |
| Batch Inspection | HO SK / HO AH | Self-approved | None (lock only) | Yes, on create |
| Issuance | Any | Self-approved | Deduct from stock | Yes, on confirm |
| Receipt | HO SK / HO AH | Self-approved | Add to stock | Yes, on save |

---

## DEBUGGING TIPS

### If Approvals Not Appearing
1. Check user has correct role: `qcc_users.role_id` → `user_roles.active = true`
2. Check `approval_queue` table for pending approvals for this user
3. Check user's location matches required location for approval

### If Stock Not Deducting
1. Verify `chemical_stock` entry exists for that chemical + location
2. Check approval status changed to "approved"
3. Check stock movement didn't fail due to insufficient stock
4. Review `stock_movements` table for error records

### If Notifications Not Sent
1. Check `notifications` table has entry with correct `recipient_id`
2. Verify notification type exists in system
3. Check user's notification preferences (if implemented)
4. Check frontend is subscribed to notification updates

### If Role Not Visible
1. Check `active = true` in `user_roles` table
2. Check user's `role_id` matches that role
3. Verify role-based visibility logic in component (`isHeadOfficeExecutive()`, etc.)
4. Check localStorage auth is refreshed (user profile loaded)

---

## WORKFLOW DIAGRAM

```
REQUISITION FLOW:
District/Regional SK
    ↓
Creates Requisition (pending)
    ↓
Routes to Regional SK (if not at HO)
    ↓ [Regional SK Reviews]
Regional SK Approves → Routes to HO Executive
    ↓ [HO Executive Reviews]
HO Executive Approves → Routes to HO Accounts Head
    ↓ [HO Accounts Head Reviews]
HO Accounts Head Approves → Status = "approved"
    ↓
Chemical Issued

DISTRICT TRANSFER FLOW:
Regional SK Creates Transfer
    ↓
Routes to District SK (source district)
    ↓ [District SK Reviews]
District SK Approves
    ↓
Stock: Source_Location -= Qty
         Destination_Location += Qty
    ↓
Transfer Status = "approved"

REGIONAL TRANSFER FLOW:
Regional SK Creates Transfer
    ↓
Routes to HO Central Stores Keeper
    ↓ [HO Central Keeper Reviews]
HO Central Keeper Approves
    ↓
Regional Stock Aggregated & Moved
    ↓
Transfer Status = "approved"
```

---

## Next Steps
1. Test each workflow with sample users
2. Verify all notifications sent correctly
3. Check stock audit trail for each deduction
4. Validate role-based visibility matches requirements
5. Test rejection paths and error handling
