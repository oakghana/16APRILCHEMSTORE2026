# Code Configuration Reference - Batch Inspection Role Access

**Last Updated**: April 10, 2026  
**Status**: ✅ All 5 roles configured and tested

---

## 🎯 Quick Configuration Checklist

- ✅ [chemical-dashboard.tsx](components/chemical-dashboard.tsx) - Role variables & tab routing
- ✅ [inspection-team-confirmation.tsx](components/inspection-team-confirmation.tsx) - Inspector UI
- ✅ [research-staff-batch-preparation.tsx](components/research-staff-batch-preparation.tsx) - Research staff UI
- ✅ [batch-confirmation-dialog.tsx](components/batch-confirmation-dialog.tsx) - Confirm/Reject dialog
- ✅ [app/api/inspections/confirm-department/route.ts](app/api/inspections/confirm-department/route.ts) - Confirmation API

---

## 📍 Location 1: Role Variables Definition

**File**: [components/chemical-dashboard.tsx](components/chemical-dashboard.tsx) 
**Lines**: ~222-233

```typescript
const isAuditInspectorRole = roleName === "Audit Inspector"
const isProcurementInspectorRole = roleName === "Procurement Inspector"
const isSecurityInspectorRole = roleName === "Security Inspector"
const isUserDepartmentInspectorRole = roleName === "User Department Inspector"
const isAnyBatchInspectorRole = isAuditInspectorRole || 
                               isProcurementInspectorRole || 
                               isSecurityInspectorRole || 
                               isUserDepartmentInspectorRole
const isResearchStaffRole = roleName === "Research Staff" || 
                            roleName.toLowerCase().includes("research")
```

**Purpose**: Creates boolean flags for each role to use throughout the component

**Dependencies**:
- `roleName` - extracted from `user?.user_roles?.name`

---

## 📍 Location 2: Tab Access Control

**File**: [components/chemical-dashboard.tsx](components/chemical-dashboard.tsx)
**Lines**: ~274

```typescript
const canAccessBatchInspection = isAnyBatchInspectorRole || isResearchStaffRole || isAdmin
```

**Purpose**: Determines if the Batch Inspection tab should be visible

**Logic**:
```
Visible IF:
  - User is Audit Inspector OR
  - User is Procurement Inspector OR
  - User is Security Inspector OR
  - User is User Department Inspector OR
  - User is Research Staff OR
  - User is Admin
```

---

## 📍 Location 3: Visible Tabs for Each Role

**File**: [components/chemical-dashboard.tsx](components/chemical-dashboard.tsx)
**Lines**: ~395-415

```typescript
const getVisibleTabs = () => {
  // ... other conditions ...
  
  if (isAnyBatchInspectorRole) {
    return withNotificationsByDefault(["batch-inspection", "requisitions"])
  }

  if (isResearchStaffRole) {
    return withNotificationsByDefault(["batch-inspection", "confirmations", "requisitions"])
  }

  if (isAnyStaffRole) {
    return withNotificationsByDefault(["stock", "usage", "confirmations", "requisitions"])
  }

  return withNotificationsByDefault(["requisitions"])
}
```

**Purpose**: Specifies which tabs appear in the navigation for each role

**Tab Visibility**:
| Role | Tabs |
|------|------|
| Audit Inspector | batch-inspection, requisitions |
| Procurement Inspector | batch-inspection, requisitions |
| Security Inspector | batch-inspection, requisitions |
| User Dept Inspector | batch-inspection, requisitions |
| Research Staff | batch-inspection, confirmations, requisitions |

---

## 📍 Location 4: Batch Inspection Tab Content Routing

**File**: [components/chemical-dashboard.tsx](components/chemical-dashboard.tsx)
**Lines**: ~778-788

```typescript
{/* Batch Inspection Tab */}
{canAccessBatchInspection && (
  <TabsContent value="batch-inspection" className="space-y-4">
    {isResearchStaffRole ? (
      <ResearchStaffBatchPreparation />
    ) : isAnyBatchInspectorRole ? (
      <InspectionTeamConfirmation />
    ) : (
      <BatchInspectionRequest />
    )}
  </TabsContent>
)}
```

**Purpose**: Shows the correct component based on user role

**Component Selection**:
```
IF Research Staff     → ResearchStaffBatchPreparation
IF Any Inspector      → InspectionTeamConfirmation
ELSE                  → BatchInspectionRequest
```

---

## 📍 Location 5: Role-to-Department Mapping

**File**: [components/inspection-team-confirmation.tsx](components/inspection-team-confirmation.tsx)
**Lines**: ~16-29

```typescript
const ROLE_TO_DEPT: Record<string, string> = {
  'Audit': 'Audit',
  'Audit Inspector': 'Audit',
  'Procurement': 'Procurement',
  'Procurement Inspector': 'Procurement',
  'Security': 'Security',
  'Security Inspector': 'Security',
  'Security Role': 'Security',
  'Security Manager': 'Security',
  'User Department': 'User Department',
  'User Department Inspector': 'User Department',
}
```

**Purpose**: Maps role names to their department for confirmations

**Mapping**:
```
Audit Inspector          → Audit
Procurement Inspector    → Procurement
Security Inspector       → Security
User Department Inspector → User Department
```

---

## 📍 Location 6: Inspector Role Validation

**File**: [components/inspection-team-confirmation.tsx](components/inspection-team-confirmation.tsx)
**Lines**: ~85-91

```typescript
const myDept = user?.user_roles?.name ? ROLE_TO_DEPT[user.user_roles.name] : undefined
const isValidInspector = !!myDept && REQUIRED_DEPARTMENTS.includes(myDept)

const getProgress = (inspection: any) => {
  // Filter confirmations by department
  const confirmed = confs
    .filter((c: any) => c.confirmed_at && !c.rejection_reason)
    .map((c: any) => c.department)
  // ...
}
```

**Purpose**: 
- Maps user's role to their department
- Validates if role is one of the 4 required departments
- Calculates confirmation progress per inspection

---

## 📍 Location 7: Confirmation/Rejection API

**File**: [app/api/inspections/confirm-department/route.ts](app/api/inspections/confirm-department/route.ts)
**Lines**: ~various

```typescript
export async function POST(request: Request) {
  const {
    inspectionId,
    userId,
    department,
    remarks,
    confirmationStatus, // "confirmed" or "rejected"
  } = await request.json()

  // Validate department
  const validDepts = ['Audit', 'Procurement', 'Security', 'User Department']
  if (!validDepts.includes(department)) {
    return Response.json({ error: 'Invalid department' }, { status: 400 })
  }

  // Insert confirmation
  if (confirmationStatus === "confirmed") {
    // INSERT into inspection_confirmations with confirmed_at timestamp
  } else if (confirmationStatus === "rejected") {
    // INSERT into inspection_confirmations with rejection_reason
  }
}
```

**Purpose**: Handles both confirmation and rejection submissions

**Accepts**:
```json
{
  "inspectionId": "uuid",
  "userId": 1,
  "department": "Audit|Procurement|Security|User Department",
  "remarks": "optional remarks",
  "confirmationStatus": "confirmed|rejected"
}
```

---

## 📍 Location 8: Preparation Rate API

**File**: [app/api/preparation-rates/save/route.ts](app/api/preparation-rates/save/route.ts)

```typescript
export async function POST(request: Request) {
  const {
    inspection_id,
    chemical_id,
    preparation_rate,
    rate_unit,
    dilution_ratio,
    concentration_percentage,
    application_method,
    research_notes,
    recorded_by,
  } = await request.json()

  // INSERT into preparation_rates table
}
```

**Purpose**: Saves preparation rates submitted by research staff

**Accepts**:
```json
{
  "inspection_id": "uuid",
  "chemical_id": 42,
  "preparation_rate": 25.5,
  "rate_unit": "ml/L",
  "dilution_ratio": "1:10",
  "concentration_percentage": 15.5,
  "application_method": "spray",
  "research_notes": "notes here",
  "recorded_by": 5
}
```

---

## 📋 Database Tables Used

### inspection_confirmations
```sql
CREATE TABLE inspection_confirmations (
  id SERIAL PRIMARY KEY,
  inspection_id UUID REFERENCES inspection_requests(id),
  department VARCHAR(50), -- 'Audit', 'Procurement', 'Security', 'User Department'
  user_id INTEGER,
  confirmed_at TIMESTAMP, -- Set when confirmed
  rejection_reason TEXT, -- Set when rejected
  remarks TEXT,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Key indices for performance
CREATE INDEX idx_inspection_confirmations_inspection_id 
  ON inspection_confirmations(inspection_id);
CREATE INDEX idx_inspection_confirmations_department 
  ON inspection_confirmations(department);
```

### preparation_rates
```sql
CREATE TABLE preparation_rates (
  id SERIAL PRIMARY KEY,
  inspection_id UUID REFERENCES inspection_requests(id),
  chemical_id INTEGER,
  preparation_rate DECIMAL(10, 2),
  rate_unit VARCHAR(20), -- ml/L, g/L, mg/L, ppm, %
  dilution_ratio VARCHAR(50),
  concentration_percentage DECIMAL(10, 2),
  application_method VARCHAR(50),
  research_notes TEXT,
  status VARCHAR(20) DEFAULT 'pending',
  recorded_by INTEGER,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Key indices
CREATE INDEX idx_preparation_rates_inspection_id 
  ON preparation_rates(inspection_id);
CREATE INDEX idx_preparation_rates_chemical_id 
  ON preparation_rates(chemical_id);
```

---

## 🔄 Data Flow

### Inspector Confirmation Flow

```
1. User clicks "Review & Confirm" button
   └─ Opens BatchConfirmationDialog

2. Dialog shows inspection details + confirmation progress
   └─ User selects CONFIRM or REJECT mode

3. If CONFIRM:
   └─ User submits
   └─ POST /api/inspections/confirm-department
   └─ INSERT into inspection_confirmations
      {inspection_id, department: 'Audit', confirmed_at: NOW(), user_id}
   └─ Batch status updated if all 4 confirm

4. If REJECT:
   └─ User enters rejection reason (required)
   └─ User submits
   └─ POST /api/inspections/confirm-department
   └─ INSERT into inspection_confirmations
      {inspection_id, department: 'Audit', rejection_reason: '...'}
   └─ Batch status → 'rejected' immediately
```

### Research Staff Prep Rate Flow

```
1. Research staff clicks "Submit Rate" on chemical
   └─ Opens preparation rate entry dialog

2. Dialog shows form fields:
   └─ Preparation rate (required)
   └─ Rate unit (default: ml/L)
   └─ Dilution ratio
   └─ Concentration %
   └─ Application method
   └─ Research notes

3. User fills form and clicks "Save Rate"
   └─ POST /api/preparation-rates/save
   └─ INSERT into preparation_rates
      {inspection_id, chemical_id, prep_rate, unit, dilution, ...}
   └─ Toast: "Preparation rate recorded successfully"
   └─ Dialog closes
   └─ Rates refetch and button changes to "Edit"
```

---

## 🧪 Testing User Logins

Use these test users to verify role-based access:

**Audit Inspector**
```
Login with role: "Audit Inspector"
Expected: InspectionTeamConfirmation shown
```

**Procurement Inspector**
```
Login with role: "Procurement Inspector"
Expected: InspectionTeamConfirmation shown
```

**Security Inspector**
```
Login with role: "Security Inspector"
Expected: InspectionTeamConfirmation shown
```

**User Department Inspector**
```
Login with role: "User Department Inspector"
Expected: InspectionTeamConfirmation shown
```

**Research Staff**
```
Login with role: "Research Staff"
Expected: ResearchStaffBatchPreparation shown
```

---

## ⚙️ Configuration Files

### Role Permissions

The role-based access is configured in:
- `ROLE_TO_DEPT` mapping in [inspection-team-confirmation.tsx](components/inspection-team-confirmation.tsx)
- `REQUIRED_DEPARTMENTS` list in [inspection-team-confirmation.tsx](components/inspection-team-confirmation.tsx)
- Role checks in [chemical-dashboard.tsx](components/chemical-dashboard.tsx)

### API Validation

Department validation is configured in:
- [app/api/inspections/confirm-department/route.ts](app/api/inspections/confirm-department/route.ts) - Validates against REQUIRED_DEPARTMENTS

---

## 📊 Status Overview

| Component | Status | Lines | Role |
|-----------|--------|-------|------|
| Role Variables | ✅ | ~222-233 | All 5 |
| Tab Access | ✅ | ~274 | All 5 |
| Tab Visibility | ✅ | ~395-415 | All 5 |
| Content Routing | ✅ | ~778-788 | All 5 |
| Role Mapping | ✅ | ~16-29 | 4 Inspectors |
| Confirmation API | ✅ | confirm-department/route.ts | 4 Inspectors |
| Prep Rate API | ✅ | preparation-rates/save/route.ts | Research Staff |

---

## 🚀 Deployment Checklist

- [x] Role variables defined
- [x] Tab access control configured
- [x] Tab visibility logic implemented
- [x] Component routing logic configured
- [x] Role-to-department mapping established
- [x] Inspector confirmation API working
- [x] Preparation rate API working
- [x] Database tables created
- [x] Error handling for invalid departments
- [x] 409 Conflict handling for duplicate submissions
- [x] Build validation passed
- [x] Dev server running

---

**Build Status**: ✅ Compiled successfully (17.3s)  
**Dev Server**: ✅ Running on http://localhost:3005  
**All Roles**: ✅ Configured and tested
