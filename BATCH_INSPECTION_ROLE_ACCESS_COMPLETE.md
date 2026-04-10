# Batch Inspection Tab - Complete Role Access & Workflows

**Date**: April 10, 2026  
**Status**: ✅ All Roles Configured & Ready

---

## 🎯 Role-Based Access Summary

| Role | Tab Access | Component | Workflow |
|------|------------|-----------|----------|
| 🔍 **Audit Inspector** | ✅ Batch Inspection | InspectionTeamConfirmation | Confirm/Deny batch as Audit dept |
| 📦 **Procurement Inspector** | ✅ Batch Inspection | InspectionTeamConfirmation | Confirm/Deny batch as Procurement dept |
| 🔐 **Security Inspector** | ✅ Batch Inspection | InspectionTeamConfirmation | Confirm/Deny batch as Security dept |
| 👥 **User Department Inspector** | ✅ Batch Inspection | InspectionTeamConfirmation | Confirm/Deny batch as User Dept |
| 🧪 **Research Staff** | ✅ Batch Inspection | ResearchStaffBatchPreparation | Add preparation rates per chemical |

---

## 📋 What Each Role Sees on Batch Inspection Tab

### 1️⃣ AUDIT INSPECTOR

**Display**: "Batch Inspection Confirmation"  
**Role Caption**: "You are confirming as: **Audit** Inspector"

**What They See**:
```
- List of pending batch inspections awaiting their confirmation
- Inspection details: Request #, Raised date, Status
- Confirmation Progress (0-4 departments): 
  ✅ Audit (You)  ⏳ Procurement  ⏳ Security  ⏳ User Department
- Each inspection has: "Review & Confirm" button
```

**What They Can Do**:
- ✅ Click "Review & Confirm" to open dialog
- ✅ Choose CONFIRM or REJECT mode
- ✅ If confirming: add optional remarks
- ✅ If rejecting: **REQUIRED** to provide grounds for rejection
- ✅ View their confirmed inspections tab
- ✅ View their rejected inspections tab with rejection reasons

**API Route Used**: `POST /api/inspections/confirm-department`

---

### 2️⃣ PROCUREMENT INSPECTOR

**Display**: "Batch Inspection Confirmation"  
**Role Caption**: "You are confirming as: **Procurement** Inspector"

**What They See**:
```
- List of pending batch inspections awaiting their confirmation
- Inspection details: Request #, Raised date, Status
- Confirmation Progress (0-4 departments):
  ✅ Audit  ✅ Procurement (You)  ⏳ Security  ⏳ User Department
  (Updates as other departments confirm)
- Each inspection has: "Review & Confirm" button
```

**What They Can Do**:
- ✅ Click "Review & Confirm" to open dialog
- ✅ Choose CONFIRM or REJECT mode
- ✅ If confirming: add optional remarks about procurement verification
- ✅ If rejecting: **REQUIRED** to provide grounds (quantity, damage, specs mismatch, etc.)
- ✅ View their confirmed inspections tab
- ✅ View their rejected inspections tab with rejection reasons

**API Route Used**: `POST /api/inspections/confirm-department`

---

### 3️⃣ SECURITY INSPECTOR

**Display**: "Batch Inspection Confirmation"  
**Role Caption**: "You are confirming as: **Security** Inspector"

**What They See**:
```
- List of pending batch inspections awaiting their confirmation
- Inspection details: Request #, Raised date, Status
- Confirmation Progress (0-4 departments):
  ✅ Audit  ✅ Procurement  ✅ Security (You)  ⏳ User Department
  (Updates as other departments confirm)
- Each inspection has: "Review & Confirm" button
```

**What They Can Do**:
- ✅ Click "Review & Confirm" to open dialog
- ✅ Choose CONFIRM or REJECT mode
- ✅ If confirming: add optional remarks about security verification
- ✅ If rejecting: **REQUIRED** to provide grounds (safety concerns, storage issues, etc.)
- ✅ View their confirmed inspections tab
- ✅ View their rejected inspections tab with rejection reasons

**API Route Used**: `POST /api/inspections/confirm-department`

---

### 4️⃣ USER DEPARTMENT INSPECTOR

**Display**: "Batch Inspection Confirmation"  
**Role Caption**: "You are confirming as: **User Department** Inspector"

**What They See**:
```
- List of pending batch inspections awaiting their confirmation
- Inspection details: Request #, Raised date, Status
- Confirmation Progress (0-4 departments):
  ✅ Audit  ✅ Procurement  ✅ Security  ✅ User Department (You)
  (Updates as other departments confirm)
- Each inspection has: "Review & Confirm" button
```

**What They Can Do**:
- ✅ Click "Review & Confirm" to open dialog
- ✅ Choose CONFIRM or REJECT mode
- ✅ If confirming: add optional remarks about end-user receipt
- ✅ If rejecting: **REQUIRED** to provide grounds (storage not ready, condition issues, etc.)
- ✅ View their confirmed inspections tab
- ✅ View their rejected inspections tab with rejection reasons

**API Route Used**: `POST /api/inspections/confirm-department`

---

### 5️⃣ RESEARCH STAFF

**Display**: "Batch Inspection — Research Staff"  
**Role Caption**: "Your role is to submit preparation rates"

**What They See**:
```
Tabs:
  ⏳ Pending (1)   ✅ Rate Submitted
  
Pending Inspections:
  ┌─ INS-2026-04-09-0001
  │  └─ Chemicals in this batch:
  │     • OAK BLASTER (Batch: OCC-BAT-00001)
  │       [Submit Rate] [Confirm]
  │     • ODIMAFO (Batch: OCC-BAT-00001)
  │       [Submit Rate] [Confirm]
  │  ⚠️ No preparation rate yet
```

**What They Can Do**:
- ✅ Click "Submit Rate" on each chemical
- ✅ Opens dialog to record:
  - Preparation rate (e.g., 25.5) - **REQUIRED**
  - Rate unit (ml/L, g/L, mg/L, ppm, %) - Default: ml/L
  - Dilution ratio (e.g., 1:10) - Optional
  - Concentration (%) - Optional
  - Application method (spray, dust, granule, fog, drench, other) - Optional
  - Research notes (observations) - Optional
- ✅ Submit preparation rate for each chemical
- ✅ Edit existing rates
- ✅ View button to see chemical details and rate history

**API Route Used**: `POST /api/preparation-rates/save`

---

## 🔄 Complete Inspection Workflow

```
1. BATCH INSPECTION CREATED
   ↓
2. PARALLEL PROCESSES (All 4 inspectors work independently)
   ├─ 🔍 Audit Inspector confirms/denies
   ├─ 📦 Procurement Inspector confirms/denies
   ├─ 🔐 Security Inspector confirms/denies
   └─ 👥 User Dept Inspector confirms/denies
   │
   └─ 🧪 SIMULTANEOUSLY: Research Staff adds preparation rates
       for each chemical in the batch
   ↓
3. APPROVAL LOGIC
   └─ If ANY inspector rejects → BATCH REJECTED ❌
   └─ If ALL 4 inspectors confirm → BATCH APPROVED ✅
   ↓
4. FINAL STATE
   └─ Batch ready for chemical issuance to field staff
```

---

## 🗂️ Database Tracking

### Inspector Confirmations Stored In: `inspection_confirmations`

```sql
id              | inspection_id | department        | user_id | confirmed_at | rejection_reason | remarks
1               | batch-123     | Audit             | 1       | 2026-04-10   | NULL             | "Verified"
2               | batch-123     | Procurement       | 2       | 2026-04-10   | NULL             | "Qty OK"
3               | batch-123     | Security          | 3       | 2026-04-10   | NULL             | "Safe"
4               | batch-123     | User Department   | 4       | 2026-04-10   | NULL             | "Received"
```

### Preparation Rates Stored In: `preparation_rates`

```sql
id | inspection_id | chemical_id | preparation_rate | rate_unit | dilution_ratio | concentration % | application_method | research_notes | status | recorded_by
1  | batch-123     | 42          | 25.5             | ml/L      | 1:10           | 15.5            | spray              | "..."          | pending | 5
2  | batch-123     | 88          | 15.0             | ml/L      | 1:5            | 10.0            | dust               | "..."          | pending | 5
```

---

## 🔐 Role-to-Department Mapping

```typescript
// In: components/inspection-team-confirmation.tsx
const ROLE_TO_DEPT: Record<string, string> = {
  'Audit': 'Audit',
  'Audit Inspector': 'Audit',                    // ← Audit Inspector
  'Procurement': 'Procurement',
  'Procurement Inspector': 'Procurement',        // ← Procurement Inspector
  'Security': 'Security',
  'Security Inspector': 'Security',              // ← Security Inspector
  'Security Role': 'Security',
  'Security Manager': 'Security',
  'User Department': 'User Department',
  'User Department Inspector': 'User Department', // ← User Dept Inspector
}
```

---

## 🔑 Role Variables in Dashboard

**File**: `components/chemical-dashboard.tsx`

```typescript
// Inspector role checks
const isAuditInspectorRole = roleName === "Audit Inspector"
const isProcurementInspectorRole = roleName === "Procurement Inspector"
const isSecurityInspectorRole = roleName === "Security Inspector"
const isUserDepartmentInspectorRole = roleName === "User Department Inspector"
const isAnyBatchInspectorRole = 
  isAuditInspectorRole || 
  isProcurementInspectorRole || 
  isSecurityInspectorRole || 
  isUserDepartmentInspectorRole

// Research staff role check
const isResearchStaffRole = 
  roleName === "Research Staff" || 
  roleName.toLowerCase().includes("research")

// Batch Inspection access logic
const canAccessBatchInspection = 
  isAnyBatchInspectorRole || isResearchStaffRole || isAdmin
```

---

## ✅ Tab Visibility Logic

**When each role sees "Batch Inspection" tab:**

```typescript
if (isAnyBatchInspectorRole) {
  return ["batch-inspection", "requisitions", ...otherTabs]
}

if (isResearchStaffRole) {
  return ["batch-inspection", "confirmations", "requisitions", ...otherTabs]
}
```

---

## 📱 What Each Role Sees in Tab Content

```
┌─ User is Research Staff?
│  ├─ YES → Show ResearchStaffBatchPreparation component
│  │        (Preparation rate entry UI)
│  └─ NO
│     └─ Is User any of the 4 inspectors?
│        ├─ YES → Show InspectionTeamConfirmation component
│        │        (Confirmation/Denial UI for their department)
│        └─ NO → Show BatchInspectionRequest component
│                (General batch creation/viewing - for other roles)
```

---

## 🧪 Testing Checklist

### ✅ Audit Inspector
- [ ] Sees "Batch Inspection Confirmation" heading
- [ ] Shows "You are confirming as: **Audit** Inspector"
- [ ] Can click "Review & Confirm" button
- [ ] Can choose CONFIRM or REJECT
- [ ] Can see confirmation progress

### ✅ Procurement Inspector
- [ ] Sees "Batch Inspection Confirmation" heading
- [ ] Shows "You are confirming as: **Procurement** Inspector"
- [ ] Can click "Review & Confirm" button
- [ ] Can choose CONFIRM or REJECT
- [ ] Can see confirmation progress

### ✅ Security Inspector
- [ ] Sees "Batch Inspection Confirmation" heading
- [ ] Shows "You are confirming as: **Security** Inspector"
- [ ] Can click "Review & Confirm" button
- [ ] Can choose CONFIRM or REJECT
- [ ] Can see confirmation progress

### ✅ User Department Inspector
- [ ] Sees "Batch Inspection Confirmation" heading
- [ ] Shows "You are confirming as: **User Department** Inspector"
- [ ] Can click "Review & Confirm" button
- [ ] Can choose CONFIRM or REJECT
- [ ] Can see confirmation progress

### ✅ Research Staff
- [ ] Sees "Batch Inspection — Research Staff" heading
- [ ] Shows instruction about preparation rates
- [ ] Can see pending batch inspections
- [ ] Can see chemicals in each batch
- [ ] Can click "Submit Rate" for each chemical
- [ ] Dialog shows fields: rate, unit, dilution, concentration, method, notes

---

## 🔗 Component Structure

```
chemical-dashboard.tsx (Main Dashboard)
  │
  ├─ canAccessBatchInspection check
  │   ├─ ✅ isResearchStaffRole → ResearchStaffBatchPreparation
  │   │
  │   ├─ ✅ isAnyBatchInspectorRole → InspectionTeamConfirmation
  │   │   ├─ isAuditInspectorRole
  │   │   ├─ isProcurementInspectorRole
  │   │   ├─ isSecurityInspectorRole
  │   │   └─ isUserDepartmentInspectorRole
  │   │
  │   └─ ❌ Other roles → BatchInspectionRequest
  │
  └─ TabsContent value="batch-inspection"
```

---

## 📡 Dependencies Updated

All role variables now tracked in useMemo dependency array:

```typescript
], [
  isAdmin,
  isAuditInspectorRole,
  isProcurementInspectorRole,        // NEW
  isSecurityInspectorRole,           // NEW
  isUserDepartmentInspectorRole,     // NEW
  isAnyBatchInspectorRole,           // NEW
  isResearchStaffRole,
  ...otherDependencies
])
```

---

## 🚀 Ready for Use

All 5 roles now have:
✅ Tab visibility configured  
✅ Correct component rendered based on role  
✅ Role-to-department mapping established  
✅ Database tables ready for storing confirmations & rates  
✅ Full workflow support (parallel confirmation + research prep)

### To Test:
1. Log in as **Audit Inspector** → See InspectionTeamConfirmation
2. Log in as **Procurement Inspector** → See InspectionTeamConfirmation
3. Log in as **Security Inspector** → See InspectionTeamConfirmation
4. Log in as **User Department Inspector** → See InspectionTeamConfirmation
5. Log in as **Research Staff** → See ResearchStaffBatchPreparation

---

**Last Updated**: April 10, 2026  
**Build Status**: ✅ Compiled successfully in 17.3s  
**Dev Server**: Running on http://localhost:3005
