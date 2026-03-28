# Digital Forms Implementation - Simulation Guide

## Overview
This document provides a comprehensive guide for testing and simulating the digitized physical forms throughout the application with all user roles.

## Physical Forms Digitized

### 1. Material Return Book (QC Form 042451)
- **Purpose**: Record materials being returned into store
- **Digital Component**: `MaterialReturnFormComponent`
- **Database Table**: `material_returns`, `material_return_items`
- **Features**:
  - Auto-generated form numbers (MRB-XXXXXX)
  - Line items for returned goods
  - Folio and remarks tracking
  - Receiving officer and officer in charge signatures
  - Print-ready format matching original form

### 2. Way-Bill (QC Form 0093051)
- **Purpose**: Document items being dispatched/transported
- **Digital Component**: `WaybillFormComponent`
- **Database Table**: `waybills`, `waybill_items`
- **Features**:
  - Recipient and vehicle tracking
  - Quantity and description of items
  - Driver and transport information
  - Dispatch and receipt signatures
  - Print-ready format

### 3. Store Receipt Voucher (AV0009901)
- **Purpose**: Record items received into store with accounting entries
- **Digital Component**: `StoreReceiptVoucherFormComponent`
- **Database Table**: `store_receipt_vouchers`, `store_receipt_voucher_items`
- **Features**:
  - Ledger folio tracking
  - Quantity, rate, and amount calculations
  - Credit allocation (Head/Item)
  - Automatic amount calculation
  - P.I.D. reference
  - Print-ready format

### 4. Stores Requisition (QC Form 0146551)
- **Purpose**: Request items from store for departmental use
- **Digital Component**: `StoresRequisitionFormComponent`
- **Database Table**: `stores_requisitions`, `stores_requisition_items`
- **Features**:
  - Item numbering
  - Stock on hand tracking
  - Quantity required (words and figures)
  - Works order number reference
  - Requesting officer signature and rank
  - Print-ready format

## User Roles & Permissions

### Role Matrix for Digital Forms

| Role | Create | Submit | Approve | View All | Approve Workflow |
|------|--------|--------|---------|----------|-----------------|
| Admin | ✅ | ✅ | ✅ | ✅ | Full Access |
| Store Keeper (Any Level) | ✅ | ✅ | ✅ | Own/Regional | Approve/Reject |
| Staff (Any Level) | ✅ | ✅ | ❌ | Own | Submit Only |
| Officer in Charge | ❌ | ❌ | ✅ | ✅ | Review & Approve |
| Supervisor | ❌ | ❌ | ✅ | ❌ | Review & Approve |
| Researcher/Lab Staff | ❌ | ❌ | ❌ | ❌ | No Access |

## Simulation Scenarios

### Scenario 1: Staff Creates and Submits Material Return
**User Flow**:
1. Login as: **Head Office Staff** / **Regional Staff** / **District Staff**
2. Navigate to: **Digital Forms** menu
3. Select tab: **Material Return**
4. Fill form:
   - From Location: "Head Office Store"
   - Date: Today
   - Items: Add 3 items with quantities, descriptions, folios
5. Actions:
   - **Save as Draft** - Form saved with status: `draft`
   - **Submit** - Form status changes to: `submitted`
6. Expected Result: Form appears in dashboard with "Submitted" badge

**Verification**:
- [ ] Form number auto-generated (MRB-XXXXXX)
- [ ] Form saved to database
- [ ] Status shows "submitted"
- [ ] Form appears in Digital Forms Dashboard

---

### Scenario 2: Keeper Reviews and Approves Form
**User Flow**:
1. Login as: **Store Keeper** (any level) / **Admin**
2. Navigate to: **Digital Forms Dashboard**
3. Filter by: **Form Type**: Material Return, **Status**: Submitted
4. Click: **View** on submitted form
5. Review form details
6. Actions:
   - **Approve** - Form status: `approved`, triggers stock update
   - **Reject** - Form status: `rejected`, prevents stock update
7. Expected Result: Form shows approval decision with timestamp

**Verification**:
- [ ] Approve button visible for keepers
- [ ] Form status updates to "approved" or "rejected"
- [ ] Dashboard reflects status change immediately
- [ ] Non-keepers cannot approve forms

---

### Scenario 3: Way-Bill Dispatch and Reception
**User Flow**:
1. Login as: **Store Keeper**
2. Navigate to: **Digital Forms** → **Way-Bill**
3. Fill form:
   - To (Recipient): "Regional Office - Kumasi"
   - Date: Today
   - Vehicle: "ABC-123-GL"
   - Items: Add chemicals being shipped (quantity, description)
   - Dispatched by: Staff name
   - Driver's Name: Driver name
4. Click: **Submit**
5. Expected Result: Way-Bill created with unique form number

**Verification**:
- [ ] Form number generated (QC-XXXXXXX)
- [ ] Recipient and vehicle info captured
- [ ] Items listed with quantities
- [ ] Dispatch signature fields present
- [ ] Print format displays correctly

---

### Scenario 4: Receipt Voucher with Accounting
**User Flow**:
1. Login as: **Store Keeper**
2. Navigate to: **Digital Forms** → **Receipt**
3. Fill form:
   - From: "Central Procurement"
   - Account Date: Today
   - Items: Add multiple items with:
     - Ledger Folio: "A-001"
     - Quantity: 50
     - Description: "Chemical XYZ"
     - Rate: 100.00
     - Amount: Auto-calculated
     - Credit To: Head/Item codes
4. Click: **Submit**
5. Review totals calculated automatically

**Verification**:
- [ ] Amount field auto-calculates (Quantity × Rate)
- [ ] Total amount calculated correctly at bottom
- [ ] Ledger folio tracked
- [ ] Credit allocation captured
- [ ] Print shows accounting format

---

### Scenario 5: Stores Requisition Request
**User Flow**:
1. Login as: **District Staff** / **Regional Staff**
2. Navigate to: **Digital Forms** → **Requisition**
3. Fill form:
   - To Storekeeper: "District Store Keeper"
   - Department: "Quality Assurance"
   - Items: Add multiple requisitions
     - Stock on Hand: Current amount
     - Quantity Required: Words and Figures
     - Works Order: WO-2024-001
     - Description: Item details
   - Officer Name & Rank
4. Click: **Submit**

**Verification**:
- [ ] Item numbers auto-increment
- [ ] Words and figures captured
- [ ] Works order tracking
- [ ] Officer signature fields present
- [ ] Status shows "submitted"

---

### Scenario 6: Dashboard Analysis & Filtering
**User Flow**:
1. Login as: **Admin** or **Store Keeper**
2. Navigate to: **Digital Forms Dashboard**
3. Apply Filters:
   - Form Type: Select each type individually
   - Status: Draft → Submitted → Approved → Rejected
4. Observe:
   - Form counts by status
   - Recent forms listed
   - Summary stats updated
5. Click: **View** on a form to see details

**Verification**:
- [ ] All form types visible in dashboard
- [ ] Filters work correctly
- [ ] Status badges color-coded (Draft=Gray, Submitted=Blue, Approved=Green, Rejected=Red)
- [ ] Forms sortable by date
- [ ] Summary stats accurate

---

### Scenario 7: Role-Based Access Control
**Test Cases**:

#### 7a: Admin - Full Access
- Login as **Admin**
- Can see: All tabs, all forms, can approve
- Expected: All 5 tabs visible (Dashboard + 4 form types)

#### 7b: Store Keeper - Create & Approve
- Login as **Store Keeper**
- Can see: Dashboard, form creation tabs
- Can do: Create, submit, approve other forms
- Expected: All tabs visible, approve buttons available

#### 7c: Staff - Create Only
- Login as **Staff** (any level)
- Can see: Dashboard, form creation tabs
- Can do: Create and submit, but NOT approve
- Expected: All form tabs visible, but NO approve buttons

#### 7d: Officer in Charge - Approve Only
- Login as **Officer in Charge**
- Can see: Dashboard only
- Can do: View and approve submitted forms
- Expected: Dashboard tab only, approve buttons on submitted forms

#### 7e: Researcher - No Access
- Login as **Research Lab Staff**
- Expected: Redirect away, cannot access Digital Forms

---

## Database Verification

### Tables Created
```sql
-- Check tables exist:
SELECT table_name FROM information_schema.tables 
WHERE table_schema = 'public' AND table_name LIKE '%material_return%';

-- Count records:
SELECT COUNT(*) FROM material_returns;
SELECT COUNT(*) FROM waybills;
SELECT COUNT(*) FROM store_receipt_vouchers;
SELECT COUNT(*) FROM stores_requisitions;
```

### Form Status Workflow
```
draft → submitted → approved
                 ↘ rejected
```

---

## Testing Checklist

### Form Creation
- [ ] Material Return form creates with auto-numbered form
- [ ] Way-Bill form creates with auto-numbered form
- [ ] Receipt Voucher auto-calculates amounts
- [ ] Requisition auto-numbers items
- [ ] All forms have print functionality

### Form Submission
- [ ] Draft forms can be saved without submission
- [ ] Submit button changes status to "submitted"
- [ ] Submitted forms appear in dashboard
- [ ] Forms cannot be edited after submission

### Approval Workflow
- [ ] Only authorized roles can approve
- [ ] Approve button available on submitted forms
- [ ] Reject button available on submitted forms
- [ ] Approval updates form status immediately
- [ ] Approval triggers notifications (if configured)

### Dashboard Features
- [ ] All form types display correctly
- [ ] Filters work independently
- [ ] Summary stats accurate
- [ ] Status badges color-coded
- [ ] Recent forms listed first

### Print Functionality
- [ ] Print layouts match physical forms
- [ ] All fields display in print view
- [ ] No UI controls appear in print preview
- [ ] Totals calculate correctly in print

### Permissions
- [ ] Staff can only see/edit own forms (drafts)
- [ ] Keepers can see regional/subordinate forms
- [ ] Admins see all forms
- [ ] Non-authorized roles cannot access module

---

## Troubleshooting

### Form Not Saving
- Check Supabase connection
- Verify user is authenticated
- Check browser console for errors
- Verify form has required fields

### Numbers Not Auto-Generating
- Check database sequence
- Verify table has data
- Try refreshing page

### Print Not Working
- Check browser print settings
- Ensure JavaScript enabled
- Try different browser
- Check print CSS

### Permission Denied
- Verify user role in database
- Check permissions.tsx configuration
- Clear browser cache and login again
- Check user status is "active"

---

## Success Criteria

✅ All 4 forms digitized and functional
✅ Auto-numbering working for all form types
✅ Draft/Submit/Approve workflow functional
✅ Role-based access control enforced
✅ Dashboard displays all forms with filtering
✅ Print functionality works for all forms
✅ Database records all transactions
✅ No errors in browser console
✅ All forms match physical document layouts

