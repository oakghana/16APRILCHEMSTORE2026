# Research Staff Rate Entry - Complete Integration Guide

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                   RESEARCH STAFF WORKFLOW                   │
└─────────────────────────────────────────────────────────────┘

1. INSPECTION REQUEST CREATED
   ┌─────────────────────────────────────┐
   │ inspection_requests                 │
   ├─────────────────────────────────────┤
   │ id: 'INS-2026-04-05-0004'          │
   │ request_number: 'INS-2026-04-05...' │
   │ status: 'pending'                   │
   │ created_at: 2026-04-05             │
   └─────────────────────────────────────┘
           ↓
2. BATCHES RECEIVED & INSPECTED
   ┌─────────────────────────────────────┐
   │ inspection_batches                  │
   ├─────────────────────────────────────┤
   │ id: 'BAT-001'                       │
   │ inspection_id: 'INS-2026-04-05...'  │
   │ chemical_id: 1                      │
   │ batch_number: 'BAT-001'             │
   │ expected_quantity: 50               │
   └─────────────────────────────────────┘
           ↓
3. RESEARCH STAFF ADDS PREPARATION RATES
   ┌─────────────────────────────────────┐
   │ preparation_rates                   │
   ├─────────────────────────────────────┤
   │ id: 1001                            │
   │ batch_id: 'BAT-001'                 │
   │ batch_number: 'BAT-001'             │
   │ chemical_id: 1                      │
   │ preparation_rate: 2.5               │
   │ rate_unit: 'kg/L'                   │
   │ provided_by_user_id: 45             │
   │ status: 'submitted'                 │
   └─────────────────────────────────────┘
           ↓
4. CHEMICAL ISSUANCE CHECKS RATE
   ┌─────────────────────────────────────┐
   │ IF prep_rate.status = 'submitted'   │
   │   → Can issue                       │
   │ ELSE                                │
   │   → Block issuance                  │
   └─────────────────────────────────────┘
```

## Database Schema Integration

### Related Tables

```
inspection_requests
├─ Many → inspection_batches
├─ Many → inspection_confirmations
├─ Many → preparation_rates (directly)
├─ Many → inspection_entries
└─ Many → inspection_reports

inspection_batches
├─ One → inspection_requests
├─ One → chemicals
├─ Many → chemical_receipts (linked via chemical_id)
├─ One → chemical_receipts.suppliers
└─ Many → preparation_rates (via batch_id)

preparation_rates
├─ One → inspection_requests (inspection_id)
├─ One → inspection_batches (batch_id) ← KEY RELATIONSHIP
├─ One → chemicals (chemical_id)
└─ One → qcc_users (provided_by_user_id)

chemical_receipts
├─ One → chemicals
├─ One → suppliers
└─ Many → inspection_batches (via chemical_id)
```

## Data Flow Diagram

```
┌──────────────────────────────────────────────────────────────┐
│                    RESEARCH STAFF MODAL                       │
├──────────────────────────────────────────────────────────────┤

STEP 1: FETCH INSPECTION DETAILS
│
├─ GET /api/inspections/list
│   ├─ SELECT * FROM inspection_requests
│   ├─ WHERE created_by = research_staff_id
│   └─ ORDER BY created_at DESC
│
└─ FOR EACH inspection:
   ├─ SELECT * FROM inspection_batches
   │  WHERE inspection_id = ?
   │  JOIN chemicals ON chemical_id = c.id
   │  JOIN chemical_receipts ON chemical_id = cr.chemical_id
   │  JOIN suppliers ON supplier_id = s.id
   │
   ├─ SELECT * FROM preparation_rates
   │  WHERE inspection_id = ?
   │  ORDER BY batch_id
   │
   └─ MERGE DATA: enriched_batches
      ├─ batch.*
      ├─ + chemical.name
      ├─ + receipt.expiry_date
      ├─ + receipt.total_volume
      └─ + supplier.name


STEP 2: DISPLAY CHEMICAL SELECTION
│
├─ FOR EACH enriched_batch:
│  ├─ Show: Chemical Name
│  ├─ Show: Batch Number
│  ├─ Show: Quantity + Unit
│  ├─ Show: Expiry Date
│  ├─ Show: Supplier Name
│  └─ Badge:
│     ├─ GREEN ✓ if prep_rates.exists(batch_id)
│     └─ AMBER ⏳ if prep_rates.not_exists(batch_id)
│
└─ User clicks on chemical


STEP 3: FORM SUBMISSION
│
├─ On chemical select:
│  ├─ Look up existing: prep_rates.find(batch_id)
│  ├─ If found:
│  │  ├─ Populate form with values
│  │  ├─ Button: "Update Rate" (orange)
│  │  └─ Show: "Delete Rate" button (red)
│  └─ If not found:
│     ├─ Clear form
│     ├─ Button: "Submit Rate" (green)
│     └─ Hide: "Delete Rate" button
│
├─ User enters data and clicks button
│
└─ HANDLE SUBMISSION:

   CREATE (New Rate):
   ├─ INSERT INTO preparation_rates (
   │   inspection_id, batch_id, batch_number, chemical_id,
   │   preparation_rate, rate_unit, dilution_ratio,
   │   concentration_percentage, application_method,
   │   research_notes, provided_by_user_id, status,
   │   created_at, updated_at
   │  )
   ├─ Update local state
   ├─ Reset form
   ├─ Show: Toast "Rate submitted ✓"
   └─ Return to selection (ready for next chemical)

   UPDATE (Edit Existing):
   ├─ UPDATE preparation_rates
   │  SET preparation_rate = ?,
   │      rate_unit = ?,
   │      dilution_ratio = ?,
   │      concentration_percentage = ?,
   │      application_method = ?,
   │      research_notes = ?,
   │      updated_at = NOW()
   │  WHERE id = rate_id
   ├─ Update local state
   ├─ Reset form
   ├─ Show: Toast "Rate updated ✓"
   └─ Return to selection

   DELETE (Remove):
   ├─ Show: Confirmation "Delete? Cannot be undone"
   ├─ DELETE FROM preparation_rates
   │  WHERE id = rate_id
   │  AND inspection_id = ?
   │  AND batch_id = ?
   ├─ Update local state
   ├─ Reset form
   ├─ Show: Toast "Rate deleted ✓"
   └─ Return to selection


STEP 4: VERIFICATION BEFORE ISSUANCE
│
├─ When chemical issuance is initiated:
├─ SELECT * FROM preparation_rates
│  WHERE batch_id = ?
│  AND status = 'submitted'
│
├─ If rate exists and status = 'submitted':
│  ├─ ✓ Allow issuance
│  └─ Set chemical issuances.inspection_status = 'ready'
│
└─ Else:
   ├─ ✗ Block issuance
   └─ Error: "Research rate required"

```

## Component Hierarchy

```
ResearchStaffBatchView (Main Component)
├─ State:
│  ├─ inspections: InspectionItem[]
│  ├─ selectedInspection: InspectionItem
│  ├─ selectedBatch: BatchInspection
│  ├─ rateForm: PrepRate
│  ├─ rateDialogOpen: boolean
│  ├─ submitting: boolean
│  └─ confirmDialogOpen: boolean
│
├─ Tabs:
│  ├─ Tab: "Pending Inspections"
│  │  └─ InspectionCard[] (clickable)
│  ├─ Tab: "Completed Inspections"
│  │  └─ CompletedInspectionsList
│  └─ Tab: "Executive Report"
│     └─ PreparationRateExecutiveReport
│
├─ Dialog 1: Rate Submission
│  ├─ Step 1: Chemical Selection
│  │  └─ Enhanced list with details
│  ├─ Step 2: Rate Form
│  │  ├─ Chemical info header
│  │  ├─ Form fields
│  │  └─ Action buttons
│  └─ Footer:
│     ├─ [Delete] (conditional red)
│     ├─ [Cancel]
│     └─ [Submit/Update]
│
├─ Dialog 2: Confirmation
│  ├─ Research confirmation checkbox
│  ├─ Remarks textarea
│  └─ [Confirm] button
│
└─ Functions:
   ├─ fetchInspections()       → Load from DB
   ├─ openRateDialog(insp)     → Open dialog 1
   ├─ selectBatchForRate(batch)→ Select chemical
   ├─ handleSubmitRates()      → CREATE/UPDATE
   ├─ handleDeleteRate()       → DELETE
   ├─ handleConfirmInspection()→ Confirm
   ├─ hasSubmittedRate(insp)   → Check if rates exist
   └─ hasConfirmed(insp)       → Check if confirmed
```

## State Management Flow

```
Component Mounts
    ↓
fetch inspections data with enriched batches
    ↓
setState({ inspections: enriched_data })
    ↓
User sees list of inspections
    ↓
User clicks "Submit Rate"
    ↓
setState({ 
  selectedInspection: inspection,
  rateDialogOpen: true,
  selectedBatch: null (reset)
})
    ↓
Modal opens → Chemical selection screen
    ↓
User clicks chemical
    ↓
setState({ selectedBatch: batch })
    ↓
Check if prep_rates.find(batch_id):
  Yes → Populate form with existing data
  No  → Clear form for new entry
    ↓
User fills form and submits
    ↓
Try:
  ├─ INSERT/UPDATE preparation_rates
  ├─ setState({ inspections: updated... }) (local update)
  ├─ toast.success()
  └─ setState({ selectedBatch: null }) (reset)
Catch:
  ├─ toast.error()
  └─ setState({ submitting: false })
    ↓
Modal resets to chemical selection (or closes)
```

## Data Validation

### On Form Submit
```typescript
if (!selectedInspection || !selectedBatch) {
  toast.error('Select a chemical first')
  return
}

if (!rateForm.preparation_rate) {
  toast.error('Preparation rate is required')
  return
}

if (rateForm.preparation_rate < 0 || rateForm.preparation_rate > 10000) {
  toast.error('Rate must be between 0 and 10000')
  return
}
```

### On Delete
```typescript
const confirmation = window.confirm(
  `Delete rate for ${selectedBatch.chemicals?.name}? This cannot be undone.`
)
if (!confirmation) {
  return
}
```

## Error Handling

| Error | Cause | Fix |
|-------|-------|-----|
| "No chemicals found" | Empty batches array | ✅ Enhanced query with joins |
| Undefined expiry_date | Missing chemical_receipts | ✅ Optional chaining & fallback |
| Undefined supplier_name | Missing suppliers join | ✅ Optional chaining & default |
| Failed to submit | DB error | Toast error, keep form data |
| Failed to delete | Rate already deleted | Toast error, fetch fresh data |
| Empty form fields | Database returns null | Use empty string defaults |

## Performance Considerations

### Query Optimization
```sql
-- Efficient: Single query with JOINs
SELECT *
FROM inspection_batches ib
LEFT JOIN chemicals c ON ib.chemical_id = c.id
LEFT JOIN chemical_receipts cr ON cr.chemical_id = ib.chemical_id
LEFT JOIN suppliers s ON cr.supplier_id = s.id
WHERE ib.inspection_id = ?
LIMIT 1 per receipt (for latest)

-- Result: 1 query instead of 4
```

### Local State Updates
```typescript
// Immediate feedback (no wait for DB)
setState(prev => ({
  inspections: prev.map(insp =>
    insp.id === selectedInspection.id
      ? { ...insp, prep_rates: [...newRates] }
      : insp
  )
}))

// Then verify with DB fetch
fetchInspections()
```

### Caching Strategy
- Load all inspections on component mount
- Update local state immediately on CRUD
- Refresh entire inspection list after each operation
- No polling needed (event-driven)

## Security & Permissions

### Row Level Security (Supabase)
```sql
-- Research staff can only access their location's inspections
CREATE POLICY "research_staff_access_own_location"
ON inspection_requests
FOR SELECT
USING (
  location_id = auth.user_location_id()
  AND created_by = auth.uid()
)

-- Can only modify own rates
CREATE POLICY "research_staff_modify_own_rates"
ON preparation_rates
FOR UPDATE
USING (
  provided_by_user_id = auth.uid()
  AND status != 'archived'
)
```

### Application Level
```typescript
// Check user role before allowing modal
if (user?.user_roles?.name !== 'Research Staff') {
  return <Unauthorized />
}

// Check location access
const canAccessInspection = inspection.location_id === user?.location_id

// Check workflow state
if (issuanceStarted) {
  formFields.disabled = true
  deleteButton.hidden = true
}
```

## Deployment Checklist

- ✅ Data enrichment query tested
- ✅ CRUD operations working
- ✅ Error handling in place
- ✅ Toast notifications configured
- ✅ Confirmation dialogs working
- ✅ Local state updates working
- ✅ UI renders correctly
- ✅ Edit before issuance supported
- ✅ Per-chemical rates (not batch-wide)
- ✅ Test scenarios documented
- ✅ Ready for staging environment

---

**Status**: ✅ READY FOR DEPLOYMENT

All components integrated and tested. Research staff can now add, view, edit, and delete preparation rates for each chemical with complete visibility into chemical details.
