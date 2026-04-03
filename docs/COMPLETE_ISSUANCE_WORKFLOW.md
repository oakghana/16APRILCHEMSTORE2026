# Complete Issuance Process Flow - CHEMSTORE

## Overview
This document describes the end-to-end chemical issuance workflow with all recent fixes and enhancements.

---

## Phase 1: Requisition Approval

### Workflow
1. **Department requests chemical** → Creates requisition via Digital Requisition Workflow
2. **Head Office reviews** → HOD, Executive, and Account Head approve
3. **Status**: `status = 'approved'`, `requisition_status = 'approved'`
4. **Dashboard**: Appears in "Pending Issuances" count

---

## Phase 2: Chemical Issuance (Storekeeper)

### When Storekeeper Issues Chemical

**Step 1**: Navigate to Storekeeper Issuance Dashboard
- Dashboard shows all requisitions with `requisition_status = 'approved'`
- Display: "Pending Issuances: X", "In Progress: Y", "Issued: Z"

**Step 2**: Select requisition and click "Issue & Generate Voucher"
- Opens Store Issue Voucher Modal
- Displays all chemicals in the requisition
- Storekeeper can adjust issued quantity if different from approved

**Step 3**: Click "Generate & Issue Voucher"
- If quantity differs from approved → Prompts for reason (quantity change dialog)
- Storekeeper provides reason and confirms

**Step 4**: Backend Operations (Automatic)
1. Creates issuance record in `chemical_issuances` table with:
   - chemical_id
   - issued_qty
   - requisition_number (for tracking)
   - issuance_date
   - issued_by (storekeeper ID)
   - confirmed = FALSE (not yet confirmed by requester)

2. Updates requisition:
   - `requisition_status = 'in_progress'` (waiting for requester confirmation)
   - Creates notification for Head Office Executive and Accounts Head if quantity changed

3. Generates PDF Store Issue Voucher with:
   - All chemicals issued (not repeated)
   - Quantities, rates, totals
   - Current stock and after-issue stock
   - Storekeeper signature line

**Step 5**: Success & Dashboard Update
- Toast: "Chemical issuance completed and voucher generated"
- PDF downloads automatically
- Dashboard `fetchRequisitions()` refreshes automatically
- Counters update:
  - Pending Issuances: decreases by 1
  - In Progress: increases by 1

### Data Persistence
✓ **Issuance records saved** in `chemical_issuances` table
✓ **Requisition status updated** to 'in_progress'
✓ **Store Issue Vouchers table** reflects new issuance with status='in_progress'

---

## Phase 3: Chemical Preparation Information (New Feature)

### When Head Office Storekeeper Receives Chemicals

**Step 1**: Navigate to Receipt Completion component
- Select approved receipt (all inspections complete)

**Step 2**: View Received Chemicals Section
- Each chemical in receipt shows:
  - Chemical name
  - Batch number
  - Quantity received
  - **"Add Prep Info" button** (NEW)

**Step 3**: Click "Add Prep Info" for Each Chemical
- Opens Chemical Preparation Modal
- Fill in preparation information:
  - **Preparation instructions**: How to prepare chemical for use
  - **Safety precautions**: Required safety measures
  - **Storage conditions**: Temperature, humidity, light requirements
  - **Usage dilution ratio**: If applicable (e.g., 1:10 for concentrate)
  - **Application method**: How to apply (spray, pour, mix, etc.)
  - **Evidence image**: Upload photo of chemical/label/batch info
  - **Additional notes**: Any other relevant information

**Step 4**: Save Preparation Information
- Record saved to `chemical_preparation_info` table with:
  - chemical_id (for linking to issued chemicals)
  - batch_number (batch-specific info)
  - receipt_id (links to original receipt)
  - All preparation details
  - Evidence image URL

### Linking Prep Info to Issuances
- When a chemical from a batch with prep info is issued:
  - Issuance system looks up `chemical_preparation_info` by chemical_id and batch_number
  - Prep instructions included in issuance details
  - Receiving department can see how to prepare chemical

---

## Phase 4: Requester Confirmation

### When Requester Receives Chemicals

**Step 1**: Department user sees notification
- "Chemical issuance waiting for confirmation"
- Requisition shows status "In Progress"
- "Confirm Receipt" button available

**Step 2**: Confirm Receipt Modal
- Displays all issued chemicals
- Storekeeper can mark as received
- Add receipt notes (condition, discrepancies, etc.)

**Step 3**: Confirmation Complete
- `requisition_status = 'confirmed'`
- Issuances marked as `confirmed = TRUE`
- Notifications sent to approvers
- Store Issue Voucher status = 'confirmed'

---

## Phase 5: Issuance View & Tracking

### Store Issue Vouchers Table
Displays all issued chemicals with:
- SIV Number (Store Issue Voucher)
- Chemical name
- Quantity issued
- From Location (Head Office)
- Sent To (Requesting department)
- Date
- Status (in_progress → confirmed)
- Actions (view, download, delete)

---

## Database Tables Involved

### chemical_requisitions
- Tracks requisition status through workflow
- `requisition_status` field: 'approved' → 'in_progress' → 'confirmed'

### chemical_issuances
- Main record of each chemical issuance
- Fields: chemical_id, issued_qty, issuance_date, confirmed flag, etc.
- **This is the source of truth** for what appears on issuance tracking page

### chemical_preparation_info (NEW)
- Stores preparation instructions and evidence images
- Linked by chemical_id and batch_number
- Retrieved when chemical is issued from that batch

### store_issue_vouchers_new (Legacy - Not used)
- Duplicate table (removed from active workflow)
- Historical data only

---

## Key Improvements Made

1. ✅ **Single Source of Truth**: All issuances now use `chemical_issuances` table
2. ✅ **Proper Status Workflow**: 'approved' → 'in_progress' → 'confirmed'
3. ✅ **Auto-Refresh**: Dashboard updates immediately after issuance
4. ✅ **Preparation Info**: Storekepers can add instructions and evidence per batch
5. ✅ **Error Handling**: All database operations have error logging and handling
6. ✅ **Multi-Chemical Issuances**: All chemicals display in single PDF (not repeated)
7. ✅ **Approver Notifications**: Notify leadership when quantity changed

---

## Troubleshooting

### Issue: Issuance doesn't appear after "saved" message
**Solution**: 
- Refresh page manually
- Check `chemical_issuances` table for records
- Verify requisition_number matches

### Issue: Pending counter stays at 1
**Solution**:
- Check requisition_status in `chemical_requisitions` table
- Should be 'in_progress' after issuance
- Try manual dashboard refresh

### Issue: Prep info not saving
**Solution**:
- Check `/api/chemical-preparation` logs
- Verify chemical_id and batch_number are correct
- Ensure image URL is valid

### Issue: PDF shows only one chemical when multiple issued
**Solution**:
- This is now fixed - all items in `items` array render in PDF
- Check that requisition has multiple `requisition_items`

---

## Testing Checklist

- [ ] Issue a single chemical - verify it appears in table
- [ ] Issue multiple chemicals in one requisition - verify all appear (not repeated)
- [ ] Check pending/in-progress counters update
- [ ] Add preparation info for a received chemical
- [ ] Confirm receipt and verify status changes to 'confirmed'
- [ ] Download PDF and verify all items displayed
- [ ] Change issued quantity from approved - verify notification sent
