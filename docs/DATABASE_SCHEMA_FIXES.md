# Database Schema Fixes - Column Error Resolution

## Issue
The code was attempting to use a nonexistent column `requisition_status` in the `chemical_requisitions` table. This caused PostgreSQL error `42703: column chemical_requisitions.requisition_status does not exist`.

```sql
-- Error occurred when trying to:
SELECT status, requisition_status FROM chemical_requisitions
```

## Root Cause
The codebase had been enhanced to track requisition workflow stages through a `requisition_status` field (approved → in_progress → confirmed), but this column was never created in the database. The actual `chemical_requisitions` table only has a `status` field with values like 'approved', 'issued', 'rejected', etc.

## Files Fixed

### 1. **app/api/requisitions/list/route.ts**
- **Fixed**: Removed `requisition_status` from the SELECT query
- **Impact**: API now successfully fetches requisitions without column errors

### 2. **app/api/requisitions/approve/route.ts**  
- **Removed**: Lines 141-145 that attempted to set `requisition_status = 'approved'`
- **Removed**: Line 170 that tried to update both `status` and `requisition_status`
- **Fixed**: Updated HO requisition logic to only update `status` field

### 3. **components/storekeeper-issuance-dashboard.tsx**
- **Changed**: Status filtering logic from `req.requisition_status === 'approved'` to checking `approvedStatuses.includes(req.status)`
- **Fixed**: Dashboard now correctly identifies pending issuances using the existing `status` field
- **Impact**: "Pending Issuances" counter now displays correctly

### 4. **components/chemical-requisition-form.tsx**
- **Changed**: All requisition status checks to use `req.status` field
- **Fixed**: Button visibility logic for issue/confirm actions
- **Impact**: Form now displays requisition cards without errors

### 5. **components/store-issue-voucher-modal.tsx**
- **Removed**: Entire block attempting to update `requisition_status: 'in_progress'` (lines 351-365)
- **Impact**: Issuance modal now completes without database errors

### 6. **components/confirm-chemical-receipt-modal.tsx**
- **Commented**: Receipt confirmation logic that updated nonexistent fields
- **Added**: Placeholder for future implementation when schema is updated
- **Impact**: Prevents errors from attempting updates to nonexistent columns

## Existing Database Schema

The `chemical_requisitions` table has:
- `status` (text) - Current requisition state: 'approved', 'issued', 'rejected', 'multi_approval_pending', etc.
- Various approval fields: `hod_approval`, `executive_approval`, `account_head_approval`, etc.
- Timestamps for each approval level

## Current Workflow Using Existing Fields

**Using only existing database columns:**
- ✅ Approved requisitions: `status = 'approved'` (or similar variants like 'account_approved', 'ho_approved')
- ✅ Issued requisitions: `status = 'issued'`
- ✅ Rejected: `status = 'rejected'`

## Future Enhancement: Schema Extension

To fully implement the planned workflow (Pending → In Progress → Confirmed), add these fields:

```sql
ALTER TABLE chemical_requisitions
ADD COLUMN requisition_status TEXT DEFAULT 'approved' CHECK (requisition_status IN ('approved', 'in_progress', 'confirmed')),
ADD COLUMN received_by INTEGER,
ADD COLUMN received_at TIMESTAMP WITH TIME ZONE,
ADD COLUMN receipt_notes TEXT;
```

Then uncomment the code blocks in:
- `store-issue-voucher-modal.tsx` (lines that set status to 'in_progress')
- `confirm-chemical-receipt-modal.tsx` (lines that set status to 'confirmed')
- `storekeeper-issuance-dashboard.tsx` (if separate tracking is needed)

## Testing

The application should now:
1. ✅ Fetch requisitions without PostgreSQL errors
2. ✅ Display pending issuances correctly
3. ✅ Create issuance records in `chemical_issuances` table
4. ✅ Generate vouchers without database errors
