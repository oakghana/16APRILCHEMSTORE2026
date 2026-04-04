# CHEMSTORE - DIGITIZED APPROVAL WORKFLOW SYSTEM (UPDATED)

## Executive Summary

This document details the **4 digitized approval workflow systems** implemented in CHEMSTORE as specified. Each workflow adapts based on location hierarchy (HO/Regional/District/Zonal), ensuring proper authorization, inventory tracking, and audit trails for all chemical transactions.

---

## WORKFLOW 1: CHEMICAL REQUISITION & ISSUANCE

Chemical request and issuance processes with **3 location-specific approval branches** (plus fast-track options).

### A. HEAD OFFICE (HO) WORKFLOW

**Flow**: Requester → HOD → HO Executive → Accounts Head → HO Store Keeper

**Approval Path** (5 steps):
1. **Requester (HO Staff)** - Creates requisition at HO
2. **Head of Department (HOD)** - Reviews department need and validates budget
3. **HO Executive** - Final authority approval for HO stock release
4. **Accounts Head** - Financial verification and budget code assignment
5. **HO Store Keeper** - Issues chemicals from HO store inventory

**Status**: `pending` → `hod_approved` → `executive_approved` → `account_head_approved` → `issued`

### B. REGIONAL WORKFLOW

**Flow**: Requester (Regional Staff) → Regional Manager → Regional Store Keeper

**Approval Path** (3 steps):
1. **Requester (Regional Staff)** - Creates requisition at Regional location
2. **Regional Manager** - Approves regional staff request and stock release
3. **Regional Store Keeper** - Issues from regional store inventory

**Status**: `pending` → `rm_approved` → `issued`

### C. DISTRICT WORKFLOW (Fast Track)

**Flow**: District Officer → Issuance

**Approval Path** (2 steps):
1. **District Officer** - Creates and self-approves requisition at district
2. **Issuance** - Direct issue from district store (no separate SK)

**Status**: `pending` → `do_approved` → `issued`

### D. ZONAL WORKFLOW (Fast Track)

**Flow**: Zonal Head → Issuance

**Approval Path** (2 steps):
1. **Zonal Head** - Creates and self-approves requisition at zone
2. **Issuance** - Direct issue from zonal store (no separate SK)

**Status**: `pending` → `zh_approved` → `issued`

---

## WORKFLOW 2: MATERIAL RETURN APPROVAL

Handles returns of defective, damaged, or expired chemicals. **Items are held separately - NOT added back to stock for issuance but for supplier reconditioning pickup or resale.**

### A. REGIONAL RETURNS WORKFLOW

**Flow**: Regional Manager → HO Executive

**Approval Path** (3 steps):
1. **Initiator** - Regional Manager identifies defective/damaged stock
2. **Regional Manager** - Initiates return with reason
3. **HO Executive** - Reviews and authorizes return disposition
4. **HO Store Keeper** - Receives items (held separately for supplier/resale)

**Key Feature**: Returned items DO NOT get added to stock inventory

### B. DISTRICT / ZONAL RETURNS WORKFLOW

**Flow**: District Officer/Zonal Head → Regional Manager → HO Executive

**Approval Path** (4 steps):
1. **District Officer/Zonal Head** - Identifies defective stock at location
2. **District Officer/Zonal Head** - Initiates return with details
3. **Regional Manager** - Reviews and approves return from their region
4. **HO Executive** - Authorizes return disposition
5. **HO Store Keeper** - Receives items (held for supplier/resale, not added to stock)

**Key Feature**: Separate holding area for returns - not available for regular issuance

---

## WORKFLOW 3: INTER-LOCATION STOCK TRANSFER

Transfers chemicals between locations while maintaining chain of custody and proper approvals.

### A. REGIONAL → DISTRICT TRANSFER

**Flow**: Sending Regional Manager → HO Executive → Receiving District Officer → Receiving District Store Keeper

**Approval Path** (4 steps):
1. **Sending Regional Manager** - Initiates transfer from regional to district
2. **HO Executive** - Validates inventory and approves inter-location movement
3. **Receiving District Officer** - Confirms receipt at district location
4. **Receiving District Store Keeper** - Updates local inventory

**Validation**: System confirms sending location has sufficient stock before approval

### B. REGIONAL → REGIONAL TRANSFER

**Flow**: Sending Regional Manager → HO Executive → Receiving Regional Manager

**Approval Path** (4 steps):
1. **Sending Regional Manager** - Initiates transfer to another region
2. **HO Executive** - Validates inventory and approves inter-regional movement
3. **Receiving Regional Manager** - Confirms receipt (notification)
4. **Receiving Regional Store Keeper** - Updates regional inventory

**Simpler Path**: Directly between regions; simpler than regional-to-district due to regional-to-regional coordination

---

## WORKFLOW 4: RESTOCK REQUESTS (Fast Track)

Fast-track system for locations requesting stock replenishment from higher level stores.

**Flow**: Regional Manager (Auto-Assigned) → HO Executive → HO Central Store Keeper → Issue/Dispatch

**Approval Path** (5 steps):
1. **Requester (District/Zonal Officer)** - Creates restock request for low inventory
2. **Regional Manager (Auto-Assigned)** - Reviews availability in regional stock and approves
3. **HO Executive** - Validates if regional stock insufficient, sources from HO
4. **HO Central Store Keeper** - Assigns source location and prepares shipment
5. **Store Keeper** - Issues/Dispatches chemicals to requesting location

**Status**: `pending` → `regional_status: approved` → `ho_status: approved` → `source_assigned` → `issued`

**Key Feature**: Regional Manager auto-assigned based on requesting location's region link

---

## WORKFLOW HINT DISPLAY SYSTEM

Every transaction displays a **real-time workflow hint** showing:

### Components Displayed

**1. Next Approver Alert** (⏳)
- Shows who must act next with name + role
- Displays due date if applicable
- Highlighted in amber to indicate action needed

**2. Progress Bar** (📊)
- Visual indicator of workflow completion percentage
- Green when complete, blue when in progress, red if rejected

**3. Previous Approvals** (✓)
- Lists all who already approved
- Shows timestamp for each approval
- Displays approver notes/comments if any

**4. Rejection Details** (🔴)
- Shows rejection reason clearly
- Indicates need for resubmission
- Explains what needs to be changed

**5. Workflow Path** (📋)
- Complete approval chain from start to finish
- Highlights current step
- Shows all remaining steps to come

### Display Format Example

```
📋 RESTOCK REQUEST - REQ-2026-00142
Flow: Restock Request (Fast Track)
├─ Progress: ████████░░ 80% complete (Step 4 of 5)
├─ ⏳ Next Approver: OWURAKO (HO Executive) - Due 05/04/2026
├─ ✓ Previous Approvals:
│  ├─ Nana Akoto (District Officer) - 04/04/2026 09:15 - "Urgent need"
│  └─ OWURAKO (Regional Manager) - 04/04/2026 11:30 - "Approved from regional stock"
├─ 📋 Approval Chain:
│  District Officer → Regional Manager → HO Executive → Store Keeper → Issued
└─ Status: In Progress
```

### Visual Indicators

- 🟢 **Approved** - Completed step
- 🟡 **Pending** - Current step awaiting action
- 🔴 **Rejected** - Step was rejected
- ⏳ **In Queue** - Awaiting their turn
- ✓ **Complete** - Final step done

---

## LOCATION HIERARCHY & AUTO-ROUTING

The system automatically routes approvals based on location hierarchy:

```
Head Office
├── Regional Office
│   ├── District
│   │   ├── Zone/Sub-zone
│   │   └── Facility
│   └── Zonal Head
└── Central Store
```

**Routing Rules**:
- Requisitions route through location hierarchy
- Restock requests route to Regional Manager (auto-assigned based on region link)
- Returns route up the hierarchy for approval
- Transfers validated at HO level for cross-location movement

---

## WORKFLOW MATRIX SUMMARY

| Workflow | HO Staff | Regional Staff | District Staff | Zonal Staff |
|----------|----------|---|---|---|
| **Requisition** | HOD→Exec→AH→SK | RM→RSK | DO (Fast) | ZH (Fast) |
| **Material Return** | At HO | RM→HOE | DO→RM→HOE | ZH→RM→HOE |
| **Stock Transfer** | Can send/receive | Needs RM approval | Needs DO approval | Via RM |
| **Restock Request** | Source | RM→HOE→SK | RM→HOE→SK | RM→HOE→SK |

---

## KEY DESIGN PRINCIPLES

1. **Location Hierarchy Respected** - Lower locations cannot skip approvers in chain
2. **Role-Based Auto-Routing** - Automatically routes to correct approver based on role/location
3. **Clear Ownership** - Each approver explicitly knows what action they must take
4. **Complete Audit Trail** - Every approval logged with timestamp, user, and notes
5. **Inventory Validation** - System prevents issuing more than available stock
6. **Rejection Handling** - Clear explanation of rejection reason, allows resubmission
7. **Fast Track Options** - District/Zonal can complete requisitions locally
8. **Full Transparency** - All stakeholders see complete approval chain and current status
9. **Returns Segregation** - Returned items held separately, not mixed with issuable stock
10. **Material Hold** - Returned items available for supplier pickup/resale only

---

## IMPLEMENTATION COMPONENTS

All workflows use standardized, reusable components:

### Core Components
- **WorkflowHintDisplay** - Shows "who needs to act next" on every transaction
- **TransactionWorkflowStatus** - Timeline of all approvals and current step
- **ApprovalAlertBox** - Highlights pending action required
- **FlowProgressBar** - Visual representation of workflow completion
- **NextApproverCard** - Details of next person to act

### Utility Functions
- `getWorkflowPath()` - Returns correct workflow for transaction type/location
- `getNextApproverRole()` - Returns role that needs to act next
- `getWorkflowProgress()` - Calculates percentage complete
- `getWorkflowDescription()` - Returns human-readable workflow name
- `determineTransactionType()` - Identifies transaction type from data
- `determineLocationLevel()` - Identifies location level from data

### Styling
- All components use shadcn/ui for consistency
- Responsive design for mobile/tablet/desktop
- Accessibility features (ARIA labels, keyboard navigation)
- Color-coded status indicators (green/blue/amber/red)


