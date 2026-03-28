# Quick Start: Testing Digital Forms Simulation

## 🚀 Quick Access
**URL**: `/digital-forms`

## 📋 Pre-Requisites
- Be logged into the application
- Have an active user account
- Have appropriate role assigned

---

## 🎯 Scenario 1: Staff Creates & Submits Material Return (5 mins)

### Step 1: Login as Staff
```
Role: Head Office Staff / Regional Staff / District Staff
Expected: Dashboard loads
```

### Step 2: Navigate to Digital Forms
```
Menu → Digital Forms
Or Direct: /digital-forms
Expected: Tabs appear with form options
```

### Step 3: Create Material Return Form
```
Tab: Material Return
Fill In:
  - From Location: "Head Office Store"
  - Date: Today's date
  - Add Item 1:
    - Description: "Sulfuric Acid Solution"
    - Quantity: 50
    - Folio: "A-001"
    - Remarks: "Unused stock"
  - Add Item 2:
    - Description: "Sodium Chloride"
    - Quantity: 25
    - Folio: "B-002"
    - Remarks: "Damaged packaging"
```

### Step 4: Submit Form
```
Click: "Submit" button
Expected: 
  ✅ Success toast message
  ✅ Form number generated (MRB-XXXXXX)
  ✅ Page refreshes, new blank form ready
```

### Step 5: Verify in Dashboard
```
Click: "Dashboard" tab
Filter:
  - Form Type: "Material Return"
  - Status: "Submitted"
Expected:
  ✅ Your form appears in list
  ✅ Shows "Submitted" badge in blue
  ✅ Form number matches
```

---

## 🎯 Scenario 2: Store Keeper Reviews & Approves (5 mins)

### Prerequisites
- Complete Scenario 1 first
- Have another user account with Store Keeper role OR
- Have Admin role

### Step 1: Logout & Relogin
```
Logout as Staff
Login as: Store Keeper or Admin
Expected: Dashboard loads
```

### Step 2: Navigate to Digital Forms
```
→ Digital Forms
Expected: Dashboard tab visible
```

### Step 3: Find Submitted Forms
```
Dashboard tab loads automatically
Filter by Status: "Submitted"
Expected:
  ✅ Form from Step 1 appears
  ✅ Shows "Submitted" badge
  ✅ "View" button available
```

### Step 4: View Form Details
```
Click: "View" button on submitted form
Expected:
  ✅ Full form displays
  ✅ All entered data visible
  ✅ Items show quantities, descriptions
  ✅ Approve/Reject buttons appear
```

### Step 5: Approve Form
```
Click: "Approve" button
Expected:
  ✅ Success message appears
  ✅ Status changes to "Approved" (green badge)
  ✅ Form returns to dashboard
  ✅ Status shows "Approved" in list
```

### Step 6: Verify Workflow
```
Switch to any "Submitted" status filter
Expected:
  ✅ Your approved form no longer appears
  
Switch to "Approved" status filter
Expected:
  ✅ Your approved form appears here
```

---

## 🎯 Scenario 3: Create Way-Bill (5 mins)

### Step 1: Ensure Store Keeper Role
```
Login as: Store Keeper
Expected: All form tabs visible
```

### Step 2: Navigate to Way-Bill
```
Tab: Way-Bill
Expected: Form displays
```

### Step 3: Fill Way-Bill
```
To: "Regional Office - Kumasi"
Date: Today
Vehicle: "ABC-123-GL"

Add Item 1:
  - Quantity: 100
  - Description: "Distilled Water, 20L containers"
  - Remarks: "For lab use"

Add Item 2:
  - Quantity: 50
  - Description: "Sodium Hydroxide Solution"
  - Remarks: "Hazmat certified packaging"

Officer Details:
  - Dispatched by: "John Owusu"
  - Driver's Name: "Samuel Mensah"
```

### Step 4: Save & Print
```
Click: "Save as Draft" (if testing)
Click: "Print" to see form layout
Expected:
  ✅ Print preview shows professional form
  ✅ All fields visible
  ✅ Format matches original Way-Bill
```

### Step 5: Submit
```
Click: "Submit"
Expected:
  ✅ Form saved
  ✅ Form number generated (QC-XXXXXXX)
  ✅ Status: Submitted
```

---

## 🎯 Scenario 4: Receipt Voucher with Calculations (5 mins)

### Step 1: Navigate to Receipt Tab
```
Tab: Store Receipt Voucher (labeled as "Receipt")
Expected: Form displays with accounting fields
```

### Step 2: Fill Receipt Voucher
```
From: "Central Procurement Department"
Account of: Today's date

Item 1:
  - Ledger Folio: "A-001"
  - Quantity: 100
  - Description: "Test Tubes - Box of 100"
  - Rate: 50.00
  - Amount: Auto-calculates to 5,000.00
  - Credit Head: "102"
  - Credit Item: "05"

Item 2:
  - Ledger Folio: "B-002"
  - Quantity: 25
  - Description: "Beakers - 1000ml"
  - Rate: 75.00
  - Amount: Auto-calculates to 1,875.00
  - Credit Head: "102"
  - Credit Item: "06"
```

### Step 3: Verify Auto-Calculations
```
Expected:
  ✅ Item 1 Amount = 100 × 50.00 = 5,000.00
  ✅ Item 2 Amount = 25 × 75.00 = 1,875.00
  ✅ Total at bottom = 6,875.00
```

### Step 4: Submit & Print
```
Click: "Print"
Expected:
  ✅ Professional receipt format
  ✅ Shows all accounting columns
  ✅ Total displayed
  
Click: "Submit"
Expected:
  ✅ Form saved with status: Submitted
```

---

## 🎯 Scenario 5: Create Stores Requisition (5 mins)

### Step 1: Navigate to Requisition
```
Tab: Stores Requisition (labeled as "Requisition")
Expected: Form for requesting items from store
```

### Step 2: Fill Requisition
```
To Storekeeper: "District Store Keeper"
Date: Today
Please issue to DEPT: "Quality Assurance Lab"

Item 1 (auto-numbered as 1):
  - Stock on Hand: "500ml"
  - Quantity Required (Words): "Five liters"
  - Quantity Required (Figures): 5000
  - Works Order: "WO-2024-001"
  - Description: "Sulfuric Acid Solution, 98%"

Item 2 (auto-numbered as 2):
  - Stock on Hand: "1 carton"
  - Quantity Required (Words): "Two cartons"
  - Quantity Required (Figures): 2
  - Works Order: "WO-2024-001"
  - Description: "Test tubes, 10ml capacity"

Officer:
  - Name: "Dr. Jane Smith"
  - Rank: "Senior Technician"
```

### Step 3: Verify Auto-Numbering
```
Expected:
  ✅ Item 1 shows number: 1
  ✅ Item 2 shows number: 2
  ✅ Add more items would auto-number as 3, 4, etc.
```

### Step 4: Submit
```
Click: "Submit"
Expected:
  ✅ Form saved
  ✅ Form number generated (QC-XXXXXX)
  ✅ Status: Submitted
```

---

## 🎯 Scenario 6: Dashboard Analysis (5 mins)

### Step 1: Navigate to Dashboard
```
Tab: Dashboard
Expected: Overview of all forms
```

### Step 2: View Statistics
```
Expected to see:
  ✅ "Draft Forms" count
  ✅ "Pending Review" count
  ✅ "Approved" count
  ✅ "Rejected" count
```

### Step 3: Apply Filters
```
Filter by Form Type: "Material Return"
Expected:
  ✅ Only Material Return forms shown
  
Filter by Status: "Approved"
Expected:
  ✅ Only approved forms shown
  
Reset filters to: All Types, All Status
Expected:
  ✅ All forms displayed again
```

### Step 4: Test Role-Based Views
```
As Admin or Store Keeper:
  ✅ See all forms
  ✅ Approve buttons available
  
As Staff:
  ✅ See own forms
  ✅ No approve buttons
  
As Officer in Charge:
  ✅ Dashboard only (no create tabs)
  ✅ Approve buttons on submitted forms
```

---

## ✅ Verification Checklist

### Database
- [ ] `material_returns` table contains your forms
- [ ] `waybills` table contains your forms
- [ ] `store_receipt_vouchers` table contains your forms
- [ ] `stores_requisitions` table contains your forms
- [ ] Form status updates to "approved" when approved

### Forms
- [ ] Material Return form number: MRB-XXXXXX
- [ ] Way-Bill form number: QC-XXXXXXX
- [ ] Receipt Voucher form number: AVXXXXXXX
- [ ] Requisition form number: QC-XXXXXX

### Functionality
- [ ] Auto-numbering works for all forms
- [ ] Item addition/removal works
- [ ] Amount calculations work (Receipt Voucher)
- [ ] Print layouts match physical forms
- [ ] Status workflow: Draft → Submitted → Approved/Rejected
- [ ] Role-based access controls enforced
- [ ] Dashboard filters work
- [ ] Totals and summaries calculate correctly

### Permissions
- [ ] Staff can create forms
- [ ] Staff cannot approve forms
- [ ] Store Keepers can create AND approve
- [ ] Admin has full access
- [ ] Non-authorized roles cannot access module
- [ ] Approved button only shows on submitted forms

---

## 🔍 Troubleshooting

### Forms Not Saving
```
Check:
  1. Are all required fields filled?
  2. Is your browser console showing errors?
  3. Is Supabase connection active?
  
Solution:
  - Refresh page
  - Check browser console (F12 → Console tab)
  - Verify user is still logged in
```

### Permission Denied
```
Check:
  1. What is your user role?
  2. Is your account status "active"?
  3. Are you accessing /digital-forms URL?
  
Solution:
  - Try as Admin account first
  - Clear browser cache and login again
  - Check user role in database users table
```

### Form Numbers Not Generating
```
Check:
  1. Form tables have data
  2. Database sequences working
  
Solution:
  - Try submitting form again
  - Check if first form in sequence (should be 000001)
  - Refresh page
```

### Print Not Working
```
Check:
  1. Browser print settings
  2. JavaScript is enabled
  
Solution:
  - Try different browser
  - Enable print stylesheets
  - Check print preview format
```

---

## 📊 Expected Results Summary

| Scenario | Expected Outcome | Verification |
|----------|------------------|--------------|
| Staff Creates | Form saves, number generated | Dashboard shows form |
| Keeper Approves | Status changes to Approved | Form moves to "Approved" filter |
| Way-Bill Created | Unique form number QC-XXXXXXX | Database has record |
| Receipt Voucher | Amounts auto-calculate | Total = Sum of amounts |
| Requisition | Items auto-numbered | Item numbers 1, 2, 3... |
| Print | PDF-ready format | Matches physical form |
| Dashboard | All forms visible with filters | Filter results accurate |

---

## ⏱️ Estimated Total Time
- **Scenario 1**: 5 minutes
- **Scenario 2**: 5 minutes  
- **Scenario 3**: 5 minutes
- **Scenario 4**: 5 minutes
- **Scenario 5**: 5 minutes
- **Scenario 6**: 5 minutes

**Total**: ~30 minutes for complete simulation

