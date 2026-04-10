# Batch Inspection Tab - Visual Role Access Diagram

## User Role Hierarchy & Tab Access

```
┌─────────────────────────────────────────────────────────────────────┐
│                      BATCH INSPECTION TAB                           │
│                                                                     │
│  Access Logic:                                                     │
│  if (isResearchStaffRole) ────→ ResearchStaffBatchPreparation      │
│  if (isAnyBatchInspectorRole) → InspectionTeamConfirmation         │
│  else ───────────────────────→ BatchInspectionRequest              │
└─────────────────────────────────────────────────────────────────────┘
                                    │
                  ┌─────────────────┼─────────────────┐
                  │                                   │
                  ▼                                   ▼
    ┌───────────────────────────┐        ┌──────────────────────────┐
    │ RESEARCH STAFF            │        │ 4 INSPECTOR DEPARTMENTS  │
    │ (ResearchStaffBatchPrep)  │        │ (InspectionTeamConfirm)  │
    │                           │        │                          │
    │ 🧪 Preparation Rates      │        │ 🔍 Audit Inspector       │
    │ • Enter prep rate         │        │ 📦 Procurement Inspector │
    │ • Set unit (ml/L, g/L...) │        │ 🔐 Security Inspector    │
    │ • Dilution ratio          │        │ 👥 User Dept Inspector   │
    │ • Concentration %         │        │                          │
    │ • Application method      │        │ → Each confirms/denies   │
    │ • Research notes          │        │   independently          │
    │ • Save to DB              │        │ → Department-specific    │
    │                           │        │   tracking               │
    └───────────────────────────┘        └──────────────────────────┘
```

---

## Role-by-Role UI Display

### 🔍 AUDIT INSPECTOR
```
┌─────────────────────────────────────────────────────────────────┐
│ Batch Inspection Confirmation                                  │
├─────────────────────────────────────────────────────────────────┤
│ You are confirming as: Audit Inspector                          │
│                                                                 │
│ ℹ️  All four departments must individually confirm each batch   │
│    If any rejects, batch is rejected. Once all confirm,         │
│    chemicals are released for issuance.                         │
│                                                                 │
│ ⏳ AWAITING YOUR CONFIRMATION (1)                                │
│                                                                 │
│  ┌─────────────────────┐                                       │
│  │ INS-2026-04-09-0001 │ Pending                                │
│  │ Raised 09/04/2026   │                                        │
│  │                     │                                        │
│  │ REQUEST # INS-2026-04-09-0001                                │
│  │ RAISED    09/04/2026                                         │
│  │ Notes: Can we inspect at 4pm today?                          │
│  │                                                              │
│  │ CONFIRMATION PROGRESS (0/4)                                  │
│  │ 🟡 Audit (You)  ⚪ Procurement  ⚪ Security  ⚪ User Dept   │
│  │                                                              │
│  │ [Review & Confirm]                                           │
│  └─────────────────────┘                                       │
│                                                                 │
│ ✅ CONFIRMED (0)                                                │
│ ❌ REJECTED (0)                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 📦 PROCUREMENT INSPECTOR
```
┌─────────────────────────────────────────────────────────────────┐
│ Batch Inspection Confirmation                                  │
├─────────────────────────────────────────────────────────────────┤
│ You are confirming as: Procurement Inspector                    │
│                                                                 │
│ ℹ️  All four departments must individually confirm each batch   │
│    If any rejects, batch is rejected. Once all confirm,         │
│    chemicals are released for issuance.                         │
│                                                                 │
│ ⏳ AWAITING YOUR CONFIRMATION (1)                                │
│                                                                 │
│  ┌─────────────────────┐                                       │
│  │ INS-2026-04-09-0001 │ Pending                                │
│  │ Raised 09/04/2026   │                                        │
│  │                     │                                        │
│  │ REQUEST # INS-2026-04-09-0001                                │
│  │ RAISED    09/04/2026                                         │
│  │ Notes: Can we inspect at 4pm today?                          │
│  │                                                              │
│  │ CONFIRMATION PROGRESS (1/4)                                  │
│  │ ✅ Audit  🟡 Procurement (You)  ⚪ Security  ⚪ User Dept  │
│  │                                                              │
│  │ [Review & Confirm]                                           │
│  └─────────────────────┘                                       │
│ --- ---                                                        │
│ ✅ CONFIRMED (0)                                                │
│ ❌ REJECTED (0)                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 🔐 SECURITY INSPECTOR
```
┌─────────────────────────────────────────────────────────────────┐
│ Batch Inspection Confirmation                                  │
├─────────────────────────────────────────────────────────────────┤
│ You are confirming as: Security Inspector                       │
│                                                                 │
│ ℹ️  All four departments must individually confirm each batch   │
│    If any rejects, batch is rejected. Once all confirm,         │
│    chemicals are released for issuance.                         │
│                                                                 │
│ ⏳ AWAITING YOUR CONFIRMATION (1)                                │
│                                                                 │
│  ┌─────────────────────┐                                       │
│  │ INS-2026-04-09-0001 │ Pending                                │
│  │ Raised 09/04/2026   │                                        │
│  │                     │                                        │
│  │ REQUEST # INS-2026-04-09-0001                                │
│  │ RAISED    09/04/2026                                         │
│  │ Notes: Can we inspect at 4pm today?                          │
│  │                                                              │
│  │ CONFIRMATION PROGRESS (2/4)                                  │
│  │ ✅ Audit  ✅ Procurement  🟡 Security (You)  ⚪ User Dept │
│  │                                                              │
│  │ [Review & Confirm]                                           │
│  └─────────────────────┘                                       │
│                                                                 │
│ ✅ CONFIRMED (0)                                                │
│ ❌ REJECTED (0)                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 👥 USER DEPARTMENT INSPECTOR
```
┌─────────────────────────────────────────────────────────────────┐
│ Batch Inspection Confirmation                                  │
├─────────────────────────────────────────────────────────────────┤
│ You are confirming as: User Department Inspector                │
│                                                                 │
│ ℹ️  All four departments must individually confirm each batch   │
│    If any rejects, batch is rejected. Once all confirm,         │
│    chemicals are released for issuance.                         │
│                                                                 │
│ ⏳ AWAITING YOUR CONFIRMATION (1)                                │
│                                                                 │
│  ┌─────────────────────┐                                       │
│  │ INS-2026-04-09-0001 │ Pending                                │
│  │ Raised 09/04/2026   │                                        │
│  │                     │                                        │
│  │ REQUEST # INS-2026-04-09-0001                                │
│  │ RAISED    09/04/2026                                         │
│  │ Notes: Can we inspect at 4pm today?                          │
│  │                                                              │
│  │ CONFIRMATION PROGRESS (3/4)                                  │
│  │ ✅ Audit  ✅ Procurement  ✅ Security  🟡 User Dept (You)  │
│  │                                                              │
│  │ [Review & Confirm]                                           │
│  └─────────────────────┘                                       │
│                                                                 │
│ ✅ CONFIRMED (0)                                                │
│ ❌ REJECTED (0)                                                 │
└─────────────────────────────────────────────────────────────────┘
```

### 🧪 RESEARCH STAFF
```
┌─────────────────────────────────────────────────────────────────┐
│ 🧪 Batch Inspection — Research Staff                            │
├─────────────────────────────────────────────────────────────────┤
│ Review inspection requests, submit preparation rates, and       │
│ confirm batches for issuance.                                   │
│                                                                 │
│ ℹ️  As Research Staff, your role is to submit preparation       │
│    rates (dilution ratios, concentration, application method)   │
│    for each inspected batch and confirm the batch meets         │
│    quality standards before it can be issued to field staff.    │
│                                                                 │
│ ⏳ PENDING (1)    ✅ RATE SUBMITTED                              │
│                                                                 │
│  ┌─────────────────────────────────────────────────────────┐  │
│  │ 📋 INS-2026-04-09-0001              🟡 pending          │  │
│  │ 9 Apr 2026                                              │  │
│  │                                                         │  │
│  │ 🧪 OAK BLASTER                                          │  │
│  │ Batch: OCC-BAT-00001                                    │  │
│  │                         [View]  [Submit Rate]           │  │
│  │                                                         │  │
│  │ 🧪 ODIMAFO                                              │  │
│  │ Batch: OCC-BAT-00001                                    │  │
│  │                         [View]  [Submit Rate]           │  │
│  │                                                         │  │
│  │ ⚠️ No preparation rate yet                              │  │
│  │                                                         │  │
│  │ [Submit Rate for Batch]              [Confirm]          │  │
│  └─────────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────────┘
```

---

## Confirmation Dialog - Inspector Example

```
┌──────────────────────────────────────────────────────┐
│ ✓  Batch Inspection Confirmation                     │
│ You are confirming as Audit Inspector for            │
│ inspection request INS-2026-04-09-0001               │
├──────────────────────────────────────────────────────┤
│                                                      │
│ 📋 Inspection Details                               │
│ ┌────────────────────────────────────────────────┐  │
│ │ REQUEST #: INS-2026-04-09-0001                │  │
│ │ RAISED: 09/04/2026                            │  │
│ │ STATUS: PENDING                               │  │
│ │                                               │  │
│ │ Confirmation Progress                         │  │
│ │ ✅ Audit (You)  ⚪ Procurement  ⚪ Security   │  │
│ │ ⚪ User Department                            │  │
│ └────────────────────────────────────────────────┘  │
│                                                      │
│ 🎯 Action                                           │
│ ┌────────────────────────────────────────────────┐  │
│ │ Choose:                                        │  │
│ │  ○ CONFIRM  ○ REJECT                          │  │
│ │                                               │  │
│ │ If confirming:                                │  │
│ │ [Optional remarks box]                        │  │
│ │ ┌─────────────────────────────────────────┐  │  │
│ │ │ Audit team confirms batch receipt...    │  │  │
│ │ └─────────────────────────────────────────┘  │  │
│ │                                               │  │
│ │ [Cancel]  [Confirm]                          │  │
│ └────────────────────────────────────────────────┘  │
│                                                      │
└──────────────────────────────────────────────────────┘
```

---

## Preparation Rate Dialog - Research Staff Example

```
┌──────────────────────────────────────────────────────┐
│ ✓  Record Preparation Rate                           │
│ Enter preparation rate details for OAK BLASTER       │
├──────────────────────────────────────────────────────┤
│                                                      │
│ Preparation Rate *                                  │
│ ┌─────────────────┬──────────┐                      │
│ │ 25.5            │ ml/L  ▼  │                      │
│ └─────────────────┴──────────┘                      │
│                                                      │
│ Dilution Ratio                                      │
│ ┌────────────────────────────────────────────────┐ │
│ │ 1:10                                           │ │
│ └────────────────────────────────────────────────┘ │
│                                                      │
│ Concentration (%)                                   │
│ ┌────────────────────────────────────────────────┐ │
│ │ 15.5                                           │ │
│ └────────────────────────────────────────────────┘ │
│                                                      │
│ Application Method                                  │
│ ┌────────────────────────────────────────────────┐ │
│ │ spray               ▼ (spray/dust/fog/...)   │ │
│ └────────────────────────────────────────────────┘ │
│                                                      │
│ Research Notes                                      │
│ ┌────────────────────────────────────────────────┐ │
│ │ Standard preparation. Efficacy tests passed.  │ │
│ │ Ready for field deployment.                   │ │
│ └────────────────────────────────────────────────┘ │
│                                                      │
│ [Cancel]  [Save Rate]                              │
└──────────────────────────────────────────────────────┘
```

---

## Data Flow Diagram

```
User Logs In with Role
        │
        ▼
Chemical Dashboard loaded
        │
        ├─ Extract role: localStorage['qcc_user'].user_roles.name
        │
        ├─ Check role against:
        │  ├─ isProcurementInspectorRole?
        │  ├─ isSecurityInspectorRole?
        │  ├─ isUserDepartmentInspectorRole?
        │  ├─ isAuditInspectorRole?
        │  └─ isResearchStaffRole?
        │
        ├─ Calculate: isAnyBatchInspectorRole
        │
        ├─ Calculate: canAccessBatchInspection
        │            = isAnyBatchInspectorRole OR
        │              isResearchStaffRole OR
        │              isAdmin
        │
        ├─ Render "Batch Inspection" tab IF canAccessBatchInspection
        │
        └─ On Tab Click:
           │
           ├─ isResearchStaffRole?
           │  └─ YES → ResearchStaffBatchPreparation
           │          (preparation_rates/save API)
           │
           ├─ isAnyBatchInspectorRole?
           │  └─ YES → InspectionTeamConfirmation
           │          (inspections/confirm-department API)
           │
           └─ ELSE → BatchInspectionRequest
                    (general viewing)
```

---

## State Transitions

```
BATCH INSPECTION REQUEST CREATED
        │
        ├─ status: "pending"
        ├─ inspection_confirmations: []
        ├─ preparation_rates: []
        │
        ├─ 🔍 Audit Inspector confirms
        │  └─ inspection_confirmations[0] = {department: 'Audit', confirmed_at: now}
        │
        ├─ 📦 Procurement Inspector confirms
        │  └─ inspection_confirmations[1] = {department: 'Procurement', confirmed_at: now}
        │
        ├─ 🔐 Security Inspector confirms
        │  └─ inspection_confirmations[2] = {department: 'Security', confirmed_at: now}
        │
        ├─ 👥 User Dept Inspector confirms
        │  └─ inspection_confirmations[3] = {department: 'User Department', confirmed_at: now}
        │
        ├─ 🧪 Research Staff adds rates
        │  └─ preparation_rates[] = {chemical_id, rate, unit, dilution...}
        │
        └─ ALL CONFIRMED?
           └─ YES → status: "completed" → ✅ READY FOR ISSUANCE
           └─ NO/REJECTED → status: "rejected" → ❌ BLOCKED
```

---

## Role Access Matrix

```
          Audit  Procurement  Security  User Dept  Research Staff
          Inspector Inspector  Inspector Inspector  (Role)
Tab       ✅      ✅          ✅        ✅         ✅
Access

Component InspTeamConfirm    InspTeamConfirm    ResearchStaffPrep
Shown

Confirm/  ✅      ✅          ✅        ✅         ❌ (Can't confirm)
Reject

Add Prep  ❌      ❌          ❌        ❌         ✅ (Must add)
Rate

View      ✅      ✅          ✅        ✅         ✅
Details

Edit      ✅*     ✅*         ✅*       ✅*        ✅
* If not yet confirmed

Delete    ✅*     ✅*         ✅*       ✅*        ✅*
* If not yet confirmed
```

---

**Generated**: April 10, 2026  
**Components**: 5 roles mapped to 2 distinct UI workflows  
**Status**: ✅ All roles configured and ready
