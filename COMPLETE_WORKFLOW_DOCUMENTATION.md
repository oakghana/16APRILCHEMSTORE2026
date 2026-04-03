# CHEMSTORE - COMPLETE APPROVAL WORKFLOW DOCUMENTATION

## System Overview

The CHEMSTORE application has a **multi-tiered approval system** with THREE primary workflows that handle different types of requests across the organization hierarchy.

---

## 1. CHEMICAL REQUISITIONS WORKFLOW (Long Form Approvals)

### Purpose
Requisitions for chemicals from field locations (District/Zonal/Regional) to Head Office and back

### Tables
- **Primary**: `chemical_requisitions` (tracks entire requisition lifecycle)
- **Supporting**: `request_and_approval_workflow` (tracks approvals and routing)
- **Logs**: `approval_history`, `approval_logs`

### Approval Path by Request Type

#### **A) DISTRICT LOCATION REQUISITIONS**
Requester: District Officer/Staff at District Location
```
1. REQUESTER (District Officer)
   ├─ Status: 'pending'
   ├─ Column: None (just created)
   └─ Action: Submit requisition

2. DISTRICT OFFICER (DO)
   ├─ Column: district_officer_approval
   ├─ Status: Pending → Approved/Rejected
   ├─ FK: district_officer_id
   ├─ Timestamp: district_officer_approved_at
   ├─ Notes: district_officer_remarks
   └─ Role Check: Must be 'District Officer'

3. DISTRICT STORE KEEPER (DSK)
   ├─ Column: district_store_keeper_approval
   ├─ Status: Pending → Approved/Rejected
   ├─ FK: district_store_keeper_id
   ├─ Timestamp: district_store_keeper_approved_at
   ├─ Notes: district_store_keeper_remarks
   └─ Role Check: Must be 'District Store Keeper'

4. HEAD OF DEPARTMENT (HOD)
   ├─ Column: hod_approval
   ├─ Status: Pending → Approved/Rejected
   ├─ FK: hod_id
   ├─ Timestamp: hod_approved_at
   ├─ Notes: hod_remarks
   ├─ Requirement: Only if needs_hod = true
   └─ Role Check: Must be 'Head of Department'

5. ZONAL OFFICER (ZO)
   ├─ Column: zonal_officer_approval
   ├─ Status: Pending → Approved/Rejected
   ├─ FK: zonal_officer_id
   ├─ Timestamp: zonal_officer_approved_at
   ├─ Notes: zonal_officer_remarks
   └─ Role Check: Must be 'Zonal Officer' for district's zone

6. REGIONAL MANAGER (RM)
   ├─ Column: regional_manager_approval
   ├─ Status: Pending → Approved/Rejected
   ├─ FK: regional_manager_id
   ├─ Timestamp: regional_manager_approved_at
   ├─ Notes: regional_manager_remarks
   └─ Role Check: Must be 'Regional Manager' for district's region

7. REGIONAL STORE KEEPER (RSK)
   ├─ Column: regional_store_keeper_approval
   ├─ Status: Pending → Approved/Rejected
   ├─ FK: regional_store_keeper_id
   ├─ Timestamp: regional_store_keeper_approved_at
   ├─ Notes: regional_store_keeper_remarks
   └─ Role Check: Must be 'Regional Store Keeper' for region

8. ACCOUNT HEAD (AH) [Head Office]
   ├─ Column: account_head_approval
   ├─ Status: Pending → Approved/Rejected
   ├─ FK: account_head_id
   ├─ Timestamp: account_head_approved_at
   ├─ Notes: account_head_remarks
   └─ Role Check: Must be 'Account Head' at HO

9. EXECUTIVE (EXE) [Head Office]
   ├─ Column: executive_approval
   ├─ Status: Pending → Approved/Rejected
   ├─ FK: executive_id
   ├─ Timestamp: executive_approved_at
   ├─ Notes: executive_remarks
   └─ Role Check: Must be 'Head Office Executive'
   └─ Special: Can BYPASS HOD approval if needed

Final Status: 'approved' (full_approval) or 'rejected'
```

#### **B) ZONAL LOCATION REQUISITIONS**
Requester: Zonal Officer/Staff at Zonal Location
```
1. REQUESTER (Zonal Officer)
2. ZONAL OFFICER (ZO)
3. REGIONAL MANAGER (RM)
4. REGIONAL STORE KEEPER (RSK)
5. ACCOUNT HEAD (AH)
6. EXECUTIVE (EXE)
```

#### **C) HEAD OFFICE REQUISITIONS**
Requester: HO Staff at Head Office Location
```
1. REQUESTER (HO Staff)
2. HEAD OF DEPARTMENT (HOD) [if required]
3. ACCOUNT HEAD (AH)
4. EXECUTIVE (EXE)
```

### Key Characteristics
- **Long form** - Many approval steps
- **Sequential** - Each step must approve before next sees it
- **Role-based routing** - Automatically routes to next approver based on role hierarchy
- **Rejection possible** - At any step, request can be rejected with reason
- **Remarks/Notes** - Each approver can add notes at their step

---

## 2. RESTOCK REQUESTS WORKFLOW (Stock Replenishment)

### Purpose
Restock requests from lower locations when stock is low - requests for fresh chemicals from higher-level store

### Tables
- **Primary**: `stock_restock_requests`
- **Supporting**: `chemical_stock` (inventory tracking)

### Approval Path

#### **DISTRICT/ZONAL RESTOCK REQUEST**
Requester: District Officer/Zonal Officer requesting stock from Regional Store
```
1. REQUESTER (District/Zonal Officer)
   └─ Creates request with chemical, quantity, reason

2. REGIONAL MANAGER (RM)
   ├─ Column: regional_manager_id (FK to assigned RM)
   ├─ Status Column: regional_status
   ├─ Status Values: pending → approved/rejected
   ├─ Timestamp: regional_approved_at
   ├─ Notes: regional_notes
   └─ Action: Approve/Reject stock request

3. HEAD OFFICE EXECUTIVE (HO)
   ├─ Column: ho_executive_id
   ├─ Status Column: ho_status
   ├─ Status Values: pending → approved/rejected
   ├─ Timestamp: ho_approved_at (if needed)
   ├─ Notes: ho_notes
   └─ Action: Verify if HO should source the stock

4. SOURCE ASSIGNMENT
   ├─ Column: source_location_id (assign which location has stock)
   ├─ Status: source_assigned
   ├─ Timestamp: source_assigned_at
   └─ Action: Dispatch from source location

5. ISSUANCE (via Store Issue Voucher)
   ├─ From: Regional SK or HO SK
   ├─ To: Requesting location
   └─ Status: completed when issued
```

### Key Characteristics
- **Short form** - Only 3-4 steps
- **Stock-focused** - Tracks which location has stock
- **Parallel to Requisitions** - Different workflow, faster processing
- **Purpose-driven** - Can't exceed current stock levels
- **Auto-routing** - Regional Manager assigned based on region link

---

## 3. STOCK TRANSFER WORKFLOW (Inter-location Transfers)

### Purpose
Transfer chemicals between locations (District ↔ District, Region ↔ Region, HO ↔ Region)

### Tables
- **Primary**: `stock_transfer_requests`
- **Validation**: `chemical_stock`, `qcc_locations`

### Approval Path

```
1. REQUESTER (District/Zonal Officer)
   ├─ From: Source location
   └─ To: Destination location

2. ZONAL OFFICER (if different zones)
   ├─ Column: zonal_officer_id
   ├─ Status: zonal_status (pending/approved)
   └─ Action: Approve transfer between districts

3. APPROVAL COMPLETE
   ├─ Status: approved
   ├─ Timestamp: approved_at
   └─ Next: Create waybill, dispatch chemicals
```

### Key Characteristics
- **Short & Direct** - Only 2-3 steps
- **Zone-based routing** - Same zone = simpler; Cross-zone = needs ZO approval
- **Inventory validation** - Ensures source has stock
- **Waybill generation** - Creates transport document after approval

---

## 4. STORE ISSUE VOUCHERS (Issuance)

### Purpose
Final step - issuing approved chemicals to requesting officer

### Tables
- **Primary**: `store_issue_vouchers_new`, `chemical_issuances`
- **Supporting**: `requisition_items`, `issuance_items`

### Approval Path

```
1. STOREKEEPER PREPARES VOUCHER
   ├─ Selects chemicals to issue
   ├─ Validates batch numbers
   ├─ Gets preparation info if needed
   └─ Status: in_progress (draft)

2. STOREKEEPER CONFIRMS
   ├─ Signature: storekeeper_signature
   ├─ Timestamp: storekeeper_signed_at
   └─ Status: issued (draft → ready for delivery)

3. SUPERVISING OFFICER APPROVES
   ├─ Officer: supervising_officer_id
   ├─ Signature: supervising_officer_signature
   ├─ Timestamp: supervising_officer_signed_at
   └─ Validates quantities against requisition

4. REQUESTER CONFIRMS RECEIPT
   ├─ Receiver: received_by (officer receiving)
   ├─ Signature: receiver_signature
   ├─ Timestamp: received_at
   └─ Status: confirmed (final)

5. STOCK DEDUCTION
   ├─ Chemical stock reduced from location
   ├─ Timestamp: stock_deducted_at
   └─ Column: stock_deducted = true
```

### Key Characteristics
- **Physical handoff** - Requires signatures from multiple people
- **Final confirmation** - Requester must confirm receipt
- **Stock impact** - Deducts from inventory when confirmed
- **Reversible** - Before confirmation, can be edited/cancelled

---

## 5. INSPECTION & QUALITY WORKFLOW

### Purpose
Verify quality of received chemicals before stock acceptance

### Tables
- **Primary**: `chemical_inspections`, `chemical_batch_inspections`
- **Approvals**: `inspection_approvals_new`, `inspection_batches`

### Approval Path

```
1. INSPECTION REQUEST
   ├─ Location: inspection_requests
   ├─ Initiator: initiated_by
   └─ Status: pending_inspection

2. INSPECTOR CONDUCTS INSPECTION
   ├─ Chemical ID, Batch Number
   ├─ Quality Rating (1-5)
   ├─ Condition Assessment
   ├─ Checklist items (passed/failed)
   └─ Status: inspected

3. RESEARCH STAFF APPROVAL (if applicable)
   ├─ Table: inspection_batches
   ├─ Column: research_approval_status
   ├─ Status: pending → approved/rejected
   └─ Role: Research staff member

4. QUALITY APPROVAL (HO)
   ├─ Approver: approved_by_user_id
   ├─ Status: approved/rejected
   ├─ Timestamp: approved_at
   └─ Role: Quality Officer/Inspector

5. RECEIPT PROCESSING
   ├─ If approved: Add to chemical_stock
   ├─ If rejected: Create goods_return_request
   └─ Status: received_and_processed
```

### Key Characteristics
- **Quality-first** - Blocks stock acceptance until passed
- **Batch tracking** - Each batch inspected separately
- **Research integration** - Some chemicals need research approval
- **Returns handling** - Failed inspections trigger return workflow

---

## 6. GOODS RETURN WORKFLOW

### Purpose
Return defective or rejected chemicals back to supplier/source

### Tables
- **Primary**: `goods_return_requests`
- **Items**: `goods_return_items`
- **Approvals**: `goods_return_approvals`
- **Logs**: `goods_return_logs`

### Approval Path

```
1. REQUEST CREATION
   ├─ From: Location with defective stock
   ├─ To: Source location (usually HO)
   ├─ Reason: Defective/Expired/Damaged
   └─ Status: pending

2. APPROVER REVIEW
   ├─ Approver Role: Zonal/Regional/HO based on severity
   ├─ Status: approved/rejected
   ├─ Comments: rejection reason or approval notes
   └─ Timestamp: created_at

3. EXECUTION
   ├─ Executor: executed_by
   ├─ Details: execution_details (what happened)
   ├─ Status: execution_status (completed/partial/failed)
   └─ Timestamp: Recorded in goods_return_logs

4. COMPLETION
   ├─ Stock removed from requesting location
   ├─ Added back to source location (if valid)
   └─ Audit logged
```

### Key Characteristics
- **Exception handling** - Only for defective stock
- **Location routing** - Routes based on source location
- **Execution tracking** - Must document what was done
- **Inventory correction** - Updates stock levels

---

## WORKFLOW STATUS TRACKING SYSTEM

### Master Status Values (Across All Workflows)

| Status | Meaning | Next Steps |
|--------|---------|-----------|
| `pending` | Awaiting action | At current approver |
| `approved` | Step completed positively | Move to next step |
| `rejected` | Step rejected, blocked | Can edit & resubmit or appeal |
| `in_progress` | Being processed | Awaiting next milestone |
| `completed` | Workflow finished | Closed |
| `cancelled` | Manually cancelled | Can reopen if needed |
| `on_hold` | Temporarily halted | Awaiting external event |

### Multi-Step Status Columns

Each major workflow has 3-5 approval status columns:

**Chemical Requisitions** (9 steps):
- `district_officer_approval`
- `district_store_keeper_approval`
- `hod_approval`
- `zonal_officer_approval`
- `regional_manager_approval`
- `regional_store_keeper_approval`
- `account_head_approval`
- `executive_approval`
- Master status: `status`

**Restock Requests** (3 steps):
- `regional_status` (RM approval)
- `ho_status` (HO Executive approval)
- `status` (master: pending/source_assigned/completed)

**Stock Transfer** (2 steps):
- `zonal_status` (if cross-zone)
- `status` (master: pending/approved/completed)

---

## ROLE-BASED ROUTING MATRIX

### Who Can Act at Each Step

| Role | Can Approve | Workflows | Scope |
|------|------------|-----------|-------|
| **District Officer** | DO Approval | Requisitions | Own district only |
| **District Store Keeper** | DSK Approval | Requisitions | Own district |
| **Zonal Officer** | ZO Approval, Transfer Approval | Requisitions, Transfers | Own zone |
| **Regional Manager** | RM Approval, Restock RM Step | Requisitions, Restock | Own region + child districts |
| **Regional Store Keeper** | RSK Approval | Requisitions | Own region |
| **HOD** | HOD Approval | Requisitions (if required) | Own department |
| **Account Head** | AH Approval | Requisitions | HO-wide |
| **Head Office Executive** | Executive Approval, HO Restock | Requisitions, Restock HO step | Nationwide |
| **Inspector** | Quality approval | Inspections | Assigned batches |
| **Storekeeper** | Issue vouchers, stock deduction | Issuances | Own location |

---

## LOCATION HIERARCHY & ROUTING LOGIC

```
HEAD OFFICE (HO)
├─ Region 1 (Ashanti)
│  ├─ District 1 (Offinso)
│  ├─ District 2 (Obuasi)
│  └─ Zonal Office (Ashanti Zonal)
├─ Region 2 (Greater Accra)
│  ├─ District 1
│  ├─ District 2
│  └─ Zonal Office
└─ Region 3 (Eastern)
   └─ ...
```

### Auto-Routing Rules

1. **Requisition from District** → Routes through: DO → DSK → ZO → RM → RSK → AH/Exec
2. **Restock from District** → Routes to: Regional Manager (auto-assigned via region_id link)
3. **Transfer between districts in same zone** → Zonal Officer approval only
4. **Transfer between zones** → Regional managers of both zones
5. **Return request** → Routes to source location's management

---

## CURRENTLY IMPLEMENTED COMPONENTS

### Approval Dashboards
- `ho-executive-approvals.tsx` - HO Executive approval interface
- `admin-user-role-manager.tsx` - Role management
- `digital-requisition-workflow.tsx` - Digital form workflows
- `zonal-officer-dashboard.tsx` - Zonal approvals
- `stock-transfer.tsx` - Transfer approvals
- `request-approval-workflow.tsx` - General approval UI
- `storekeeper-requisitions-view.tsx` - Storekeeper interface

### Request Creation
- `chemical-requisition-form.tsx` - Create requisitions
- `stock-restock-request.tsx` - Create restock requests
- `store-issue-voucher-modal.tsx` - Create issuance vouchers
- `inter-transfer-workflow.tsx` - Create transfers

### Utilities
- `utils/transfer-approval-workflow.ts` - Transfer logic
- `utils/location-approval-workflow.ts` - Location routing logic

---

## KEY BUSINESS RULES

1. **Stock Protection**: Can't issue more than available in location
2. **Hierarchy Enforcement**: Lower roles can't skip approvers
3. **Rejection Handling**: Rejections halt the workflow; requester must revise and resubmit
4. **Batch Tracking**: Quality inspection must pass before acceptance
5. **Signature Requirements**: Physical issuances require multiple signatures
6. **Audit Trail**: All approvals logged with timestamp, user ID, and notes
7. **Auto-Assignment**: Regional Managers auto-assigned based on district → region link
8. **Cross-Location Validation**: Transfers verify both locations exist and have capacity

---

## DEPLOYMENT STATUS

✅ **Fully Deployed**: Chemical Requisitions, Restock Requests, Stock Transfers, Issuances, Inspections, Returns workflows all operational with proper role-based routing, multi-step approvals, and audit logging.
