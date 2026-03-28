# Digital Forms - File Structure & Navigation Guide

## 📁 File Organization

```
/vercel/share/v0-project/
│
├── 📄 Documentation (Read These First!)
│   ├── PROJECT_SUMMARY.md                 ← START HERE - Overview of everything
│   ├── QUICK_START_TESTING.md             ← Step-by-step testing procedures
│   ├── DIGITAL_FORMS_SIMULATION_GUIDE.md  ← Detailed testing scenarios
│   └── IMPLEMENTATION_COMPLETE.md         ← Technical architecture
│
├── 🔧 Database
│   └── scripts/
│       └── create_digital_forms_schema.sql (Already Executed ✅)
│
├── 🎨 Components
│   └── components/
│       ├── material-return-form.tsx          (Material Return digitized form)
│       ├── waybill-form.tsx                  (Way-Bill digitized form)
│       ├── store-receipt-voucher-form.tsx    (Receipt Voucher digitized form)
│       ├── stores-requisition-form.tsx       (Requisition digitized form)
│       └── digital-forms-dashboard.tsx       (Dashboard for all forms)
│
├── 📄 Pages
│   └── app/
│       └── digital-forms/
│           └── page.tsx                      (Main Digital Forms page)
│
├── 🔐 Permissions & Configuration
│   └── lib/
│       ├── permissions.tsx                   (Updated with form methods)
│       └── modules-catalog.tsx               (Updated with digital-forms module)
│
└── 📚 UI Components (Pre-existing)
    └── components/ui/
        ├── button.tsx
        ├── card.tsx
        ├── input.tsx
        ├── textarea.tsx
        ├── select.tsx
        ├── tabs.tsx
        ├── dialog.tsx
        └── badge.tsx

```

---

## 🗺️ Navigation Map

### User Entry Point
```
Your App URL
    ↓
/digital-forms  (or via menu: Digital Forms)
    ↓
    ├─ Dashboard Tab (Always Visible)
    │   └─ View all forms, filters, statistics
    │
    ├─ Material Return Tab (If authorized)
    │   └─ Create/submit material returns
    │
    ├─ Way-Bill Tab (If authorized)
    │   └─ Create/submit way-bills
    │
    ├─ Receipt Tab (If authorized)
    │   └─ Create/submit receipt vouchers
    │
    └─ Requisition Tab (If authorized)
        └─ Create/submit requisitions
```

---

## 📖 How to Read the Documentation

### 1️⃣ Start Here (5 mins)
**File**: `PROJECT_SUMMARY.md`
- What was built
- Overview of all components
- Key features summary
- Success criteria

### 2️⃣ Then Test (30 mins)
**File**: `QUICK_START_TESTING.md`
- 6 step-by-step testing scenarios
- Real-world use cases
- Verification checklists
- Troubleshooting tips

### 3️⃣ For Detailed Testing (1-2 hours)
**File**: `DIGITAL_FORMS_SIMULATION_GUIDE.md`
- All role-based access scenarios
- Complete role matrix
- Database verification queries
- Advanced testing cases

### 4️⃣ For Technical Details (1 hour)
**File**: `IMPLEMENTATION_COMPLETE.md`
- Database schema details
- Component architecture
- Permissions implementation
- Technical stack

---

## 🚀 Quick Navigation

### To Access Digital Forms
```
Path 1: Menu → Digital Forms
Path 2: Direct URL → /digital-forms
Path 3: After login, click Digital Forms link
```

### To Create a Form
1. Go to `/digital-forms`
2. Select appropriate tab (Material Return, Way-Bill, etc.)
3. Fill in required fields
4. Click "Save as Draft" or "Submit"

### To Approve a Form
1. Go to `/digital-forms`
2. Dashboard tab loads by default
3. Filter by Status: "Submitted"
4. Click "View" to see details
5. Click "Approve" or "Reject"

### To Print a Form
1. Open any form (create or view)
2. Click "Print" button
3. Select print options
4. Or save as PDF

---

## 🔑 Key Files Reference

### Components (5 Total)

#### 1. **material-return-form.tsx** (356 lines)
- Purpose: Digitize Material Return Book form
- Import: `import { MaterialReturnFormComponent } from '@/components/material-return-form'`
- Database: `material_returns` & `material_return_items`
- Features: Auto-numbering, item management, signature fields

#### 2. **waybill-form.tsx** (360 lines)
- Purpose: Digitize Way-Bill form
- Import: `import { WaybillFormComponent } from '@/components/waybill-form'`
- Database: `waybills` & `waybill_items`
- Features: Transport tracking, dispatch info, recipient details

#### 3. **store-receipt-voucher-form.tsx** (425 lines)
- Purpose: Digitize Store Receipt Voucher form
- Import: `import { StoreReceiptVoucherFormComponent } from '@/components/store-receipt-voucher-form'`
- Database: `store_receipt_vouchers` & `store_receipt_voucher_items`
- Features: Auto-calculations, accounting fields, ledger tracking

#### 4. **stores-requisition-form.tsx** (418 lines)
- Purpose: Digitize Stores Requisition form
- Import: `import { StoresRequisitionFormComponent } from '@/components/stores-requisition-form'`
- Database: `stores_requisitions` & `stores_requisition_items`
- Features: Item auto-numbering, works order tracking, officer details

#### 5. **digital-forms-dashboard.tsx** (354 lines)
- Purpose: Dashboard for viewing and managing all forms
- Import: `import { DigitalFormsDashboard } from '@/components/digital-forms-dashboard'`
- Database: All 4 form tables
- Features: Filtering, statistics, status tracking, role-based actions

### Pages (1 Total)

#### **app/digital-forms/page.tsx** (156 lines)
- Purpose: Main page for digital forms module
- Route: `/digital-forms`
- Features: Tab navigation, permission checks, form layout

### Configuration Files (2 Modified)

#### **lib/permissions.tsx** (+28 lines)
- Methods Added:
  ```javascript
  canCreateDigitalForms()      // Can user create forms?
  canApproveDigitalForms()     // Can user approve forms?
  canViewAllDigitalForms()     // Can user see all forms?
  canAccessDigitalFormsDashboard() // Can user access module?
  ```

#### **lib/modules-catalog.tsx** (+11 lines)
- Module Added:
  ```javascript
  {
    id: 'digital-forms',
    name: 'Digital Forms',
    description: '...',
    category: 'operations',
    badge: 'New'
  }
  ```

---

## 💾 Database Reference

### Tables Created (8 Total)

#### Header Tables (Form Overview)
1. **material_returns**
   - Columns: id, form_number, from_location, date_created, status, created_by...
   - Primary Key: id
   - Indexes: form_number (unique), created_by, status

2. **waybills**
   - Columns: id, form_number, recipient, vehicle, date_created, status, created_by...
   - Primary Key: id
   - Indexes: form_number (unique), created_by, status

3. **store_receipt_vouchers**
   - Columns: id, form_number, received_from, date_created, status, created_by...
   - Primary Key: id
   - Indexes: form_number (unique), created_by, status

4. **stores_requisitions**
   - Columns: id, form_number, to_storekeeper, department, status, created_by...
   - Primary Key: id
   - Indexes: form_number (unique), created_by, status

#### Detail Tables (Line Items)
5. **material_return_items**
   - Foreign Key: material_return_id → material_returns
   - Columns: description, quantity, folio, remarks...

6. **waybill_items**
   - Foreign Key: waybill_id → waybills
   - Columns: quantity, description, remarks...

7. **store_receipt_voucher_items**
   - Foreign Key: store_receipt_voucher_id → store_receipt_vouchers
   - Columns: ledger_folio, quantity, rate, amount, credit_to_head, credit_to_item...

8. **stores_requisition_items**
   - Foreign Key: stores_requisition_id → stores_requisitions
   - Columns: item_number, stock_on_hand, quantity_required_figures, description...

---

## 🔗 Component Relationships

```
/app/digital-forms/page.tsx (Main Page)
    ├─ <Tabs> (Tab Navigation)
    │   ├─ <TabsTrigger value="dashboard">
    │   │   └─ <DigitalFormsDashboard>
    │   │       └─ Fetches from all 4 form tables
    │   │
    │   ├─ <TabsTrigger value="material-return">
    │   │   └─ <MaterialReturnFormComponent>
    │   │       └─ Saves to material_returns table
    │   │
    │   ├─ <TabsTrigger value="waybill">
    │   │   └─ <WaybillFormComponent>
    │   │       └─ Saves to waybills table
    │   │
    │   ├─ <TabsTrigger value="receipt">
    │   │   └─ <StoreReceiptVoucherFormComponent>
    │   │       └─ Saves to store_receipt_vouchers table
    │   │
    │   └─ <TabsTrigger value="requisition">
    │       └─ <StoresRequisitionFormComponent>
    │           └─ Saves to stores_requisitions table
    │
    └─ <PermissionGuard>
        └─ Validates user role via usePermissions()
```

---

## 🎯 Common Tasks

### Task: Add a New Form Type
1. Create component in `/components/new-form-type.tsx`
2. Add database table in SQL migration
3. Add tab in `/app/digital-forms/page.tsx`
4. Add permission method in `/lib/permissions.tsx`
5. Add module in `/lib/modules-catalog.tsx`

### Task: Change Form Numbering Format
1. Edit numbering logic in form component (generateFormNumber function)
2. Change prefix (e.g., MRB- to MRT-)
3. Adjust padding (e.g., padStart(6, '0'))
4. Test with new form submission

### Task: Add New Role
1. Add role to `/lib/permissions.tsx`
2. Add role checks in permission methods
3. Test access in `/app/digital-forms`
4. Update role matrix in documentation

### Task: Modify Approval Workflow
1. Update status values in database
2. Update workflow constants in components
3. Add new status badges in dashboard
4. Update documentation

---

## 📊 Feature Checklist by File

### material-return-form.tsx
✅ Draft/Submit workflow
✅ Auto-numbering (MRB-XXXXXX)
✅ Dynamic item addition/removal
✅ Form validation
✅ Print functionality
✅ Database integration

### waybill-form.tsx
✅ Draft/Submit workflow
✅ Auto-numbering (QC-XXXXXXX)
✅ Dynamic item addition/removal
✅ Transport tracking
✅ Print functionality
✅ Database integration

### store-receipt-voucher-form.tsx
✅ Draft/Submit workflow
✅ Auto-numbering (AVXXXXXXX)
✅ Dynamic item addition/removal
✅ Auto-calculation of amounts
✅ Accounting field tracking
✅ Print functionality
✅ Database integration

### stores-requisition-form.tsx
✅ Draft/Submit workflow
✅ Auto-numbering (QC-XXXXXX)
✅ Item auto-numbering
✅ Dynamic item addition/removal
✅ Works order tracking
✅ Print functionality
✅ Database integration

### digital-forms-dashboard.tsx
✅ Display all form types
✅ Filter by type
✅ Filter by status
✅ Real-time status updates
✅ Role-based action buttons
✅ Summary statistics
✅ Recent forms list

### app/digital-forms/page.tsx
✅ Tab-based navigation
✅ Permission guards
✅ Responsive layout
✅ User role detection
✅ Error handling

---

## 🆘 Troubleshooting Quick Links

| Issue | Solution | File |
|-------|----------|------|
| Forms not saving | Check useAuth, verify Supabase | Any form component |
| Can't see approve button | Check user role permissions | digital-forms-dashboard.tsx |
| Form numbers not generating | Check form table, refresh page | Any form component |
| Print not working | Check browser console, try another browser | Any form component |
| Permission denied | Check user role/status, see QUICK_START_TESTING.md | app/digital-forms/page.tsx |
| Amounts not calculating | Check store-receipt-voucher-form logic | store-receipt-voucher-form.tsx |

---

## 📝 Notes for Developers

### When Adding New Features
1. Follow existing component patterns
2. Update permissions in permissions.tsx
3. Update module catalog if new module
4. Add database tables/columns in migration
5. Update documentation
6. Test with multiple roles

### Important Patterns Used
- Client-side components (marked with 'use client')
- Supabase client for database operations
- useToast hook for notifications
- Permission checks with usePermissions hook
- React hooks for state management
- Tailwind CSS for styling
- Shadcn/ui components for UI

### Files NOT to Modify
- UI component library (unless fixing bugs)
- Core auth system (unless updating roles)
- Existing database migration (add new migrations instead)
- Other module components (unless collaborating)

---

## ✨ Project Complete!

All documentation, components, and configurations are ready for testing. Follow the navigation guide above and refer to the appropriate documentation file for your needs.

**Happy Testing! 🚀**

