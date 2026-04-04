# CHEMSTORE - UPDATED APPROVAL WORKFLOW SPECIFICATION

## Executive Summary

This document details the **4 digitized approval workflow systems** implemented in CHEMSTORE, each adapting based on location (HO/Regional/District). The workflows ensure proper authorization, inventory tracking, and audit trails for all chemical transactions.

---

## WORKFLOW SYSTEM 1: CHEMICAL REQUISITION/ISSUANCE

Chemical request and issuance processes with location-specific approval chains.

### A. HEAD OFFICE (HO) WORKFLOW

**Flow**: Requester → HOD → HO Executive → Accounts Head → HO Store Keeper

**Approval Path**:
1. **Requester (HO Staff)** - Creates requisition at HO location
2. **Head of Department (HOD)** - Validates department need and budget
3. **HO Executive** - Final authority approval for HO stock release
4. **Accounts Head** - Financial verification and budget code assignment
5. **HO Store Keeper** - Issues chemicals from HO store

**Status Tracking**: `requisition_status` = pending → hod_approved → exec_approved → accounts_approved → issued

**Who Needs to Act**: Shown at each stage with approver name and action required

### B. REGIONAL WORKFLOW

**Flow**: Requester (Regional Staff) → Regional Manager → Regional Store Keeper

**Approval Path**:
1. **Requester (Regional Staff)** - Creates requisition at Regional location
2. **Regional Manager** - Approves regional staff request and stock release
3. **Regional Store Keeper** - Issues from regional store inventory

**Status Tracking**: `requisition_status` = pending → rm_approved → issued

**Special Logic**: Auto-routes to Regional Manager based on location hierarchy

### C. DISTRICT WORKFLOW

**Flow**: District Officer → District Store Keeper (Issuance Direct)

**Approval Path**:
1. **District Officer** - Creates and self-approves request at district
2. **District Store Keeper** - Issues chemicals from district stock directly

**Status Tracking**: `requisition_status` = pending → do_approved → issued

**Fast Track**: No external approvals needed - district handles internally

---

## WORKFLOW SYSTEM 2: MATERIAL RETURN APPROVAL

Handles returns of defective, expired, or rejected chemicals.

### A. REGIONAL RETURNS WORKFLOW

**Flow**: Regional Manager → HO Executive

**Approval Path**:
1. **Initiator** - Regional Manager identifies defective stock
2. **Regional Manager** - Initiates return request with reason (defective/expired/damaged)
3. **HO Executive** - Reviews and authorizes return disposition
4. **HO Store Keeper** - Receives returned items (stock NOT added to inventory)
5. **Disposition**: Items held for supplier recondition pickup or resale

**Status Tracking**: `return_status` = pending → rm_approved → hoe_approved → received

### B. DISTRICT RETURNS WORKFLOW

**Flow**: District Officer/Zonal Head → Regional Manager → HO Executive

**Approval Path**:
1. **District Officer or Zonal Head** - Identifies defective stock at district/zone
2. **District Officer/Zonal Head** - Initiates return with details
3. **Regional Manager** - Reviews and approves return from their region
4. **HO Executive** - Final authorization for return disposition
5. **HO Store Keeper** - Receives items (held for supplier/resale, not added to stock)

**Status Tracking**: `return_status` = pending → district_approved → rm_approved → hoe_approved → received

**Key Feature**: Returned items DO NOT get added back to stock - held for supplier pickup or resale separately

---

## WORKFLOW SYSTEM 3: INTER-LOCATION STOCK TRANSFER

Transfers chemicals between locations while maintaining chain of custody.

### A. REGIONAL → DISTRICT TRANSFER WORKFLOW

**Flow**: Regional Manager → HO Executive → District Officer → District Store Keeper

**Approval Path**:
1. **Sending Regional Manager** - Initiates transfer from regional to district stock
2. **HO Executive** - Approves inter-regional movement and validates inventory
3. **Receiving District Officer** - Confirms receipt at district location
4. **Receiving District Store Keeper** - Confirms stock receipt and updates local inventory

**Status Tracking**: `transfer_status` = pending → rm_approved → hoe_approved → do_received → complete

**Validation**: Confirms sending location has sufficient stock before approval

### B. REGIONAL → REGIONAL TRANSFER WORKFLOW

**Flow**: Sending Regional Manager → HO Executive

**Approval Path**:
1. **Sending Regional Manager** - Initiates transfer from one region to another
2. **HO Executive** - Authorizes inter-regional movement and validates inventory
3. **Receiving Regional Manager** - Confirms receipt (notification only)
4. **Receiving Regional Store Keeper** - Updates inventory at receiving region

**Status Tracking**: `transfer_status` = pending → sending_rm_initiated → hoe_approved → received → complete

**Note**: Simpler than regional-district due to direct regional-to-regional coordination

---

## WORKFLOW SYSTEM 4: STOCK RESTOCK REQUESTS

Fast-track system for locations requesting stock replenishment from higher level.

### RESTOCK REQUEST FLOW

**From**: District/Zonal Officers requesting fresh chemicals from Regional/HO stores

**Approval Path**:
1. **Requester (District/Zonal Officer)** - Creates restock request for low inventory
2. **Regional Manager** - Reviews availability in regional stock and approves
3. **HO Executive** - Validates if regional stock insufficient, sources from HO
4. **Source Assignment** - System assigns which location fulfills the request
5. **Regional Store Keeper** - Issues chemicals to requesting location

**Status Tracking**: `restock_status` = pending → rm_approved → hoe_approved → source_assigned → issued

**Auto-Routing**: Regional Manager auto-assigned based on requesting location's region link

---

## FLOW HINT DISPLAY SYSTEM

Every transaction in the system displays a **"Flow Hint"** showing:

### Information Provided
- **Current Status** - Where request is now in workflow
- **Who Needs to Act Next** - Name and role of next approver
- **Previous Approvals** - Who already approved and when
- **Timeline Progress** - Visual indicator of completion percentage
- **Approval Requirements** - What each step needs

### Display Format

```
📋 REQUISITION STATUS: PENDING HO EXECUTIVE APPROVAL
├─ Status: In Progress (Step 3 of 5)
├─ ⏳ NEXT: HO Executive (OWURAKO) - needs approval by 05/04/2026
├─ ✓ Previous Approvals:
│  ├─ HOD (Kwame Opoku) - Approved 04/04/2026 14:30
│  └─ Regional Manager (Ama Osei) - Approved 04/04/2026 13:15
├─ ⏭ Next Steps: Accounts Head → HO Store Keeper
└─ Progress: ████░░░░░░ 60% complete
```

### Colors & Icons

- 🟢 **Approved** - Completed step
- 🟡 **Pending** - Current step awaiting action
- 🔴 **Rejected** - Step was rejected
- ⏳ **In Queue** - Awaiting their turn
- ✓ **Complete** - Final step done

---

## WORKFLOW MATRIX BY LOCATION TYPE

| Workflow | HO Staff | Regional Staff | District Staff | Zonal Staff |
|----------|----------|---|---|---|
| **Chemical Requisition** | HOD→Exec→AH→SK | RM→RSK | DO→DSK | ZO→RM→RSK |
| **Material Return** | Held at HO | RM→HOE | DO→RM→HOE | ZH→RM→HOE |
| **Stock Transfer** | Can send/receive | RM approval needed | DO approval needed | Via RM |
| **Restock Request** | N/A | RM→HOE→SK | RM→HOE→SK | RM→HOE→SK |

---

## KEY DESIGN PRINCIPLES

1. **Location Hierarchy Respected**: Lower locations cannot skip approvers
2. **Role-Based Routing**: Automatically routes based on roles and location hierarchy
3. **Clear Ownership**: Each approver explicitly knows they need to act
4. **Audit Trail**: Every approval logged with timestamp, user, and notes
5. **Stock Validation**: System prevents issuing more than available
6. **Rejection Handling**: Rejections clearly explain why, allow resubmit
7. **Fast Track Options**: District-level issuances can complete locally
8. **Transparency**: All stakeholders see full approval chain and current status

---

## COMPONENT IMPLEMENTATION

All workflows use these standardized components:

- **WorkflowHintDisplay** - Shows "who needs to act next" on every transaction
- **TransactionWorkflowStatus** - Timeline of all approvals and current step
- **ApprovalAlertBox** - Highlights pending action required
- **FlowProgressBar** - Visual representation of workflow completion
- **NextApproverCard** - Details of next person to act

