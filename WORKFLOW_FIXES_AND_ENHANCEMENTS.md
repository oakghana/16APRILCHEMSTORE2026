# CHEMSTORE Workflow Fixes & Enhancements

## Issues Identified

### 1. Chemical Receipt Workflow
- **Issue**: Should only be done at Head Office location
- **Current State**: Not restricted to HO only
- **Required Fix**: Add location-based validation to restrict chemical receipts to HO only
- **Affected Files**: 
  - `components/storekeeper-receipt-completion.tsx`
  - `components/chemical-receipt-inspection.tsx`
  - Approval workflow for chemical receipts

### 2. Batch Inspection Workflow
- **Issue**: Only occurs at Head Office location
- **Current State**: May not be properly restricted
- **Required Fix**: Add location validation to ensure only HO can initiate batch inspections
- **Affected Files**: 
  - `components/batch-inspection-workflow.tsx`
  - `app/batch-inspection/[id]/page.tsx`
  - Batch inspection requests

### 3. Approved Requisitions Not Moving to "Issued" Tab
- **Issue**: Approved and issued requisitions stay in "Pending Issuances" tab
- **Cause**: Status filtering logic not correctly moving items between tabs
- **Current State**: 6 pending issuances shown but many are already approved and dealt with
- **Required Fix**: 
  - Update tab filtering logic in `storekeeper-issuance-dashboard.tsx`
  - Ensure proper status transitions: Approved → In Progress → Issued
  - Move completed issuances to "Issued" tab automatically
- **Affected Files**: 
  - `components/storekeeper-issuance-dashboard.tsx` (PRIMARY)
  - `digital-requisition-workflow.tsx` (Status tracking)

### 4. Missing Quantity Display in Approval Workflow
- **Issue**: Quantity of chemicals not shown in approval workflow information
- **Current State**: Users see requisition ID, department, but not requested quantities
- **Required Fix**: Display quantity per item on requisition view pages and approval workflow
- **Affected Files**:
  - `components/digital-requisition-workflow.tsx`
  - `components/ho-executive-approvals.tsx`
  - Requisition detail views

### 5. Material Return Book Enhancements
- **Issue**: Missing critical fields for tracking returned materials
- **Missing Fields**:
  1. Supplier name and contact
  2. Expiry date of chemical
  3. Inspection status (whether batch has been inspected)
  4. Link to initiate batch inspection from actions
- **Required Fix**: 
  - Add supplier field (from chemical_receipts table)
  - Add expiry_date field (from chemical_receipts table)
  - Add batch_inspection_status field
  - Add "Initiate Inspection" action button
  - Add batch inspection link in actions section
- **Affected Files**:
  - `components/material-return-form.tsx` (PRIMARY)
  - Database schema update for material_returns table

## Implementation Plan

### Phase 1: Fix Issuance Tab Management (HIGH PRIORITY)
**File**: `components/storekeeper-issuance-dashboard.tsx`

**Changes**:
- Update tab filtering to correctly categorize requisitions:
  - **Pending Issuances**: Status = 'Approved' AND voucher_generated = true AND NOT yet issued
  - **In Progress**: Status = 'Approved' AND actual_issuance_started = true
  - **Issued**: Status = 'Issued' OR voucher_generated = true AND items_fully_issued = true
- Add logic to automatically move items when status updates
- Fix double issuance prevention logic

### Phase 2: Add Quantity Display to Approval Workflow
**Files**: 
- `components/digital-requisition-workflow.tsx`
- `components/ho-executive-approvals.tsx`

**Changes**:
- Display chemical name + quantity on each item in requisition view
- Show unit type (Liters, Kg, etc.) in approval workflow
- Display summary of requested quantities in approval decision section

### Phase 3: Enhance Material Return Book
**File**: `components/material-return-form.tsx`

**Changes**:
- Add supplier field (dropdown from suppliers table)
- Add expiry_date field (from chemical_receipts data)
- Add batch_inspection_status field (from chemical_batch_inspections)
- Add "Initiate Batch Inspection" action button
- Link to batch inspection form for HO store keeper
- Display inspection status and link under actions section

### Phase 4: Restrict Chemical Receipt to Head Office
**File**: `components/storekeeper-receipt-completion.tsx`

**Changes**:
- Add location validation: only allow if location_id = Head Office
- Show error message if user from non-HO location attempts receipt
- Add warning banner if not at HO location

### Phase 5: Restrict Batch Inspection to Head Office
**File**: `components/batch-inspection-workflow.tsx`

**Changes**:
- Add location validation: only HO can view/initiate batch inspections
- Filter batches to only show those from HO received chemicals
- Restrict action buttons to HO staff only

### Phase 6: Embed CHEMSTORE Logo on Generated Files
**Files**: All PDF/export generation components
- Add logo to top of all generated PDFs
- Add logo to exported Excel files
- Add logo to all printed documents
- Use: `/public/logo.png` (CHEMSTORE Quality Control Company logo)

---

## Database Queries

### Query 1: Move Requisitions to Correct Tab
```sql
-- Check requisitions that should move to "Issued" tab
SELECT 
  r.id,
  r.requisition_number,
  r.status,
  r.voucher_generated,
  COUNT(ri.id) as total_items,
  COUNT(CASE WHEN ri.issued_quantity >= ri.quantity_required THEN 1 END) as issued_items
FROM chemical_requisitions r
LEFT JOIN requisition_items ri ON r.id = ri.requisition_id
WHERE r.status = 'Approved' 
  AND r.voucher_generated = true
GROUP BY r.id
HAVING COUNT(CASE WHEN ri.issued_quantity >= ri.quantity_required THEN 1 END) = COUNT(ri.id)
```

### Query 2: Get Material Returns with Supplier and Expiry Info
```sql
SELECT 
  mr.id,
  mr.form_number,
  mr.date_created,
  mr.status,
  mri.chemical_id,
  ch.name as chemical_name,
  mri.quantity,
  cr.supplier_id,
  s.name as supplier_name,
  cr.expiry_date,
  cbi.inspection_status
FROM material_returns mr
JOIN material_return_items mri ON mr.id = mri.material_return_id
JOIN chemicals ch ON mri.chemical_id = ch.id
LEFT JOIN chemical_receipts cr ON mri.receipt_id = cr.id
LEFT JOIN suppliers s ON cr.supplier_id = s.id
LEFT JOIN chemical_batch_inspections cbi ON cr.batch_number = cbi.batch_number
ORDER BY mr.date_created DESC
```

---

## Testing Checklist

### Issuance Tab Management
- [ ] Requisition moves to "Issued" tab after voucher generation and issuance
- [ ] "Pending Issuances" only shows requisitions ready for issuance
- [ ] "In Progress" shows currently being issued
- [ ] No double issuances possible
- [ ] Tab counts are accurate

### Quantity Display
- [ ] Approval workflow shows quantity per chemical
- [ ] Unit type displayed (Liters, Kg, etc.)
- [ ] Requisition view page shows all item quantities
- [ ] Total quantity summary visible

### Material Return Book
- [ ] Supplier field populated correctly
- [ ] Expiry date shows from chemical receipt
- [ ] Inspection status displays correctly
- [ ] "Initiate Inspection" button works for HO staff
- [ ] Batch inspection form opens with pre-filled data

### Location Restrictions
- [ ] Chemical receipt only accessible from HO location
- [ ] Batch inspection only accessible from HO location
- [ ] Non-HO users see appropriate error messages
- [ ] Warning banner displays for non-HO users

### Logo Embedding
- [ ] Logo appears on all generated PDFs
- [ ] Logo appears on all exported files
- [ ] Logo positioned correctly (top center or header)
- [ ] Logo quality maintained in exports

---

## Files to Modify

1. `components/storekeeper-issuance-dashboard.tsx` - Fix tab filtering
2. `components/digital-requisition-workflow.tsx` - Add quantity display
3. `components/ho-executive-approvals.tsx` - Add quantity in approvals
4. `components/material-return-form.tsx` - Add supplier, expiry, inspection fields
5. `components/storekeeper-receipt-completion.tsx` - Add HO-only restriction
6. `components/batch-inspection-workflow.tsx` - Add HO-only restriction
7. All PDF/export generation files - Add logo embedding

---

## Continue With Todo Tasks

After completing these workflow fixes, proceed with:
1. Export functionality for saved materials with good records
2. Logo embedding on all generated files
3. Continue optimization todo tasks
4. Download/Export functionality
