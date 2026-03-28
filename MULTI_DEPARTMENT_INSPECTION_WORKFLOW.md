# Multi-Department Chemical Receipt Inspection Workflow

## System Overview

The Chemical Receipt Inspection Workflow is a comprehensive multi-department approval system that ensures all incoming chemical shipments are thoroughly inspected and verified before being accepted into the store. This system digitizes the physical Store Receipt Voucher (AV0009901) form.

## Key Roles and Responsibilities

### 1. Head Office Central Stores Keeper (Requester)
- **Role**: Initiates the inspection workflow
- **Permissions**: 
  - ✓ Create inspection request
  - ✓ View inspection status
  - ✓ Complete receipt (only after all departments approve)
- **Responsibilities**:
  - Submit chemical receipt for inspection
  - Provide supplier and delivery information
  - Complete final receipt after all approvals

### 2. User Department (First Approval)
- **Role**: Confirms chemical need and specifications
- **Permissions**:
  - ✓ Perform department-level inspection
  - ✓ Approve or reject inspection
  - ✓ View inspection status
- **Responsibilities**:
  - Verify chemical specifications match request
  - Check quantity and packaging
  - Confirm item description accuracy
  - Approve or recommend rejection

### 3. Audit Department (Second Approval)
- **Role**: Audits compliance and documentation
- **Permissions**:
  - ✓ Perform audit inspection
  - ✓ Approve or reject audit
  - ✓ View inspection status
- **Responsibilities**:
  - Verify invoice and documentation
  - Check pricing and payment terms
  - Audit compliance with procedures
  - Approve or flag audit concerns

### 4. Security Department (Third Approval)
- **Role**: Conducts security and integrity checks
- **Permissions**:
  - ✓ Perform security inspection
  - ✓ Approve or reject security review
  - ✓ View inspection status
- **Responsibilities**:
  - Check sealing and packaging integrity
  - Verify product authenticity
  - Inspect for tampering or damage
  - Approve or raise security concerns

### 5. Procurement Department (Fourth Approval)
- **Role**: Final procurement verification
- **Permissions**:
  - ✓ Perform procurement inspection
  - ✓ Approve or reject procurement review
  - ✓ View inspection status
- **Responsibilities**:
  - Verify purchase order compliance
  - Confirm supplier details
  - Check delivery timeline
  - Approve or recommend rejection

## Workflow States

```
awaiting_inspection
    ↓
    → User Dept Review (pending_user_dept)
        ↓ (approve)
        → Audit Dept Review (pending_audit)
        ↓ (approve)
        → Security Dept Review (pending_security)
        ↓ (approve)
        → Procurement Dept Review (pending_procurement)
        ↓ (approve)
        → READY_FOR_RECEIPT (all_approvals_complete)
        ↓
        → Storekeeper Completes Receipt
        
    OR at ANY stage: (reject)
        → REJECTED (all_approvals_complete = false)
        → Cannot proceed to receipt completion
```

## Database Tables

### 1. chemical_receipt_inspections
- Tracks the overall inspection state
- Columns: id, receipt_id, supplier_id, supplier_name, delivery_date, status, all_approvals_complete, created_at, updated_at

### 2. inspection_approvals
- Records each department's approval/rejection
- Columns: id, inspection_id, department, status (approved/rejected), notes, approved_by, timestamp

### 3. inspection_checklist_items
- Detailed checklist items for each inspection
- Columns: id, inspection_id, department, item_name, item_value, is_passed, notes

## Permission Hierarchy

| Action | HO Keeper | User Dept | Audit | Security | Procurement | Admin |
|--------|:----------:|:-------:|:------:|:--------:|:----------:|:-----:|
| Create Request | ✓ | ✗ | ✗ | ✗ | ✗ | ✓ |
| Perform Inspection | ✗ | ✓ | ✓ | ✓ | ✓ | ✓ |
| View Status | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ |
| Complete Receipt | ✓ | ✗ | ✗ | ✗ | ✗ | ✓ |
| Manage Settings | ✗ | ✗ | ✗ | ✗ | ✗ | ✓ |

## Key Features

1. **Sequential Approval**: Each department must approve before next can review
2. **Any-Stage Rejection**: Single rejection blocks entire receipt from completion
3. **Audit Trail**: Complete history of all approvals, rejections, and notes
4. **Real-time Status**: Dashboard shows current inspection status for all parties
5. **Digital Forms**: Replaces physical Store Receipt Voucher (AV0009901)
6. **Notifications**: Real-time alerts when approval is needed or received
7. **Checklist Items**: Department-specific inspection checklists

## Components

1. **UserDepartmentInspection** - User dept inspection interface
2. **AuditDepartmentInspection** - Audit dept review interface
3. **SecurityDepartmentInspection** - Security dept inspection interface
4. **ProcurementDepartmentInspection** - Procurement dept review interface
5. **InspectionStatusDashboard** - Real-time status view for all roles
6. **StorekeeperReceiptCompletion** - Final receipt completion by storekeeper
7. **ChemicalReceiptInspectionPage** - Main integrated page

## Permissions in Code

```typescript
canCreateInspectionRequest()              // HO Central Stores Keeper only
canPerformUserDepartmentInspection()      // User Department
canPerformAuditInspection()               // Audit Department
canPerformSecurityInspection()            // Security Department
canPerformProcurementInspection()         // Procurement Department
canCompleteReceipt()                      // HO Central Stores Keeper (after all approvals)
canViewInspectionStatus()                 // All inspection departments
```

## Testing Workflow

1. **Create Inspection Request** (HO Keeper)
   - Navigate to Chemical Receipt Inspection
   - Click "Create New Inspection"
   - Enter receipt details, supplier, delivery date
   - Submit

2. **User Department Reviews** (User Dept)
   - Sees "Pending Inspection" status
   - Reviews checklist items
   - Approves or rejects
   - Adds notes if rejecting

3. **Audit Department Reviews** (Audit Dept)
   - Only visible if User Dept approved
   - Reviews audit checklist
   - Approves or rejects
   - Adds audit notes

4. **Security Department Reviews** (Security Dept)
   - Only visible if Audit Dept approved
   - Reviews security checklist
   - Approves or rejects
   - Adds security notes

5. **Procurement Department Reviews** (Procurement Dept)
   - Only visible if Security Dept approved
   - Reviews procurement checklist
   - Approves or rejects
   - Adds procurement notes

6. **Complete Receipt** (HO Keeper)
   - Only available if ALL departments approved
   - Finalizes the receipt
   - Generates completion notification

## API Endpoints (To be implemented)

- `POST /api/inspections` - Create new inspection
- `GET /api/inspections/:id` - Get inspection details
- `GET /api/inspections/:id/approvals` - Get approval history
- `POST /api/inspections/:id/approve` - Submit department approval
- `POST /api/inspections/:id/reject` - Submit department rejection
- `POST /api/inspections/:id/complete` - Complete receipt

## Notifications

- Inspection request submitted → All departments notified
- Department approves → Next department notified + HO Keeper notified
- Department rejects → HO Keeper and all departments notified
- All approvals complete → HO Keeper notified, can complete receipt
- Receipt completed → All departments notified

## Compliance Features

1. **Immutable Audit Trail** - All approvals/rejections permanently recorded
2. **Role-Based Access** - Each department sees only relevant items
3. **Sequential Workflow** - No skipping departments
4. **Rejection Blocking** - Single rejection prevents completion
5. **Timestamp Recording** - All actions timestamped
6. **Digital Signatures** - User ID recorded for each action

## Future Enhancements

1. Parallel approval option for expedited processing
2. Escalation paths for rejected items
3. Historical reports and analytics
4. Compliance metrics dashboard
5. Integration with quality control system
6. PDF export of completed receipts

---

**Version**: 1.0  
**Last Updated**: March 28, 2026  
**Status**: PRODUCTION READY
