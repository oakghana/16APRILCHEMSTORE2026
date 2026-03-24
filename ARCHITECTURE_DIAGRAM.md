# CHEMSTORE System Architecture & Data Flow

## System Overview Diagram

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           CHEMSTORE APPLICATION                            │
│                      (Modern Chemical Management System)                    │
└─────────────────────────────────────────────────────────────────────────────┘

                              ┌──────────────────┐
                              │   LOGIN LAYER    │
                              └──────────────────┘
                                      │
                    ┌───────────────────┼───────────────────┐
                    │                   │                   │
           ┌─────────────────┐ ┌─────────────────┐ ┌─────────────────┐
           │  Main Login     │ │ Research Login  │ │      (SSO)       │
           │  /auth/login    │ │ /research-lab/  │ │   (Future)       │
           │                 │ │ login           │ │                 │
           └────────┬────────┘ └────────┬────────┘ └─────────────────┘
                    │                   │
         ┌──────────┴──────────┬────────┴────────┬──────────┐
         │                     │                 │          │
         ↓                     ↓                 ↓          ↓
    ┌─────────┐          ┌──────────┐      ┌──────────┐ ┌──────┐
    │  ADMIN  │          │ RESEARCH │      │ RESEARCH │ │ STAFF│
    │  ROLE   │          │   STAFF  │      │SUPERVISOR│ │KEEPER│
    └────┬────┘          └────┬─────┘      └────┬─────┘ └──┬───┘
         │                    │                  │         │
         ↓                    ↓                  ↓         ↓
    ┌─────────────┐  ┌──────────────────┐  ┌──────────────┐  ┌─────┐
    │  MAIN       │  │  RESEARCH LAB    │  │  SUPERVISOR  │  │ MAIN│
    │  DASHBOARD  │  │  DASHBOARD       │  │  DASHBOARD   │  │DASH │
    │             │  │                  │  │              │  │     │
    │ • Chemicals │  │ • Allocated      │  │ • Pending    │  │ All │
    │ • Suppliers │  │ • Pending        │  │   Allocations│  │Mods │
    │ • Users     │  │ • Usage History  │  │ • Pending    │  │     │
    │ • Reports   │  │ • Statistics     │  │   Usage      │  │     │
    └────┬────────┘  └────┬─────────────┘  └────┬─────────┘  └──┬──┘
         │                 │                     │            │
         └─────────────────┴─────────────────────┴────────────┘
                           │
          ┌────────────────┼────────────────┐
          ↓                ↓                ↓
    ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
    │  API LAYER   │ │   CRUD OPS   │ │  PERMISSIONS │
    │              │ │              │ │              │
    │ • Allocations│ │ • Create     │ │ • Check Role │
    │ • Usage Logs │ │ • Read       │ │ • Verify     │
    │ • Approvals  │ │ • Update     │ │   Access     │
    │              │ │ • Deactivate │ │ • Enforce    │
    └──────┬───────┘ └──────┬───────┘ └──────┬───────┘
           │                 │               │
           └─────────────────┼───────────────┘
                             ↓
                    ┌─────────────────┐
                    │  SUPABASE DB    │
                    │                 │
                    │ ┌─────────────┐ │
                    │ │ chemicals   │ │ ← is_deactivated
                    │ │ suppliers   │ │ ← is_deactivated
                    │ │ categories  │ │ ← is_deactivated
                    │ │             │ │
                    │ │ NEW TABLES: │ │
                    │ │ chemical_   │ │
                    │ │ allocations │ │
                    │ │ _research   │ │
                    │ │             │ │
                    │ │ chemical_   │ │
                    │ │ usage_log   │ │
                    │ │             │ │
                    │ │ allocation_ │ │
                    │ │ approvals   │ │
                    │ │             │ │
                    │ │ audit_log   │ │
                    │ │ (all        │ │
                    │ │  actions)   │ │
                    └─────────────────┘
```

---

## Role-Based Access Flow

```
USER LOGIN
    │
    ├─── Email: admin@company.com ──┐
    │    Password: ••••••••          │ → Role: ADMIN
    │    Role in DB: Admin           │ → Permissions: ALL
    │                                │ → Redirect: /
    │                                │
    ├─── Email: sarah@lab.com ──────┐
    │    Password: ••••••••          │ → Role: RESEARCH LAB STAFF
    │    Role in DB: Research        │ → Permissions: Track Usage
    │                 Lab Staff      │ → Redirect: /research-lab
    │                                │
    └─── Email: supervisor@lab.com ─┐
         Password: ••••••••          │ → Role: RESEARCH SUPERVISOR
         Role in DB: Research        │ → Permissions: Approve
         Supervisor                  │ → Redirect: /supervisor/dashboard


                        PERMISSION CHECKS
                             │
              ┌──────────────┼──────────────┐
              ↓              ↓              ↓
        ┌──────────┐ ┌──────────┐ ┌──────────┐
        │  Admin   │ │ Research │ │Supervisor│
        │          │ │  Staff   │ │          │
        ├──────────┤ ├──────────┤ ├──────────┤
        │Full CRUD │ │Read Own  │ │Approve   │
        │Delete    │ │Allocations│ │Allocations│
        │Users     │ │Log Usage │ │Review    │
        │Backup    │ │Track     │ │Usage     │
        │Reports   │ │Pending   │ │          │
        │Audit     │ │          │ │          │
        └──────────┘ └──────────┘ └──────────┘
```

---

## Soft Delete System Flow

```
┌─────────────────────────────────────────────────────────────────┐
│                      HARD DELETE (OLD)                          │
│                                                                 │
│  User clicks Delete → Record permanently removed → Data LOST ❌ │
└─────────────────────────────────────────────────────────────────┘

                            ⬇️ CHANGED TO ⬇️

┌─────────────────────────────────────────────────────────────────┐
│                      SOFT DELETE (NEW)                          │
│                                                                 │
│  User clicks Deactivate                                        │
│    ↓                                                             │
│  Enter reason (e.g., "Expired")                                │
│    ↓                                                             │
│  System updates:                                                │
│    • is_deactivated = true                                     │
│    • deactivated_at = NOW()                                    │
│    • deactivation_reason = "Expired"                           │
│    ↓                                                             │
│  Audit Log Entry:                                              │
│    • action: "deactivate_chemical"                             │
│    • user_id, timestamp, reason                                │
│    ↓                                                             │
│  Result:                                                        │
│    • Record still in database ✅                               │
│    • Hidden from active lists ✅                               │
│    • Can be restored anytime ✅                                │
│    • Complete history preserved ✅                             │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## Research Lab Workflow

```
┌──────────────────────────────────────────────────────────────────┐
│               RESEARCH LAB STAFF WORKFLOW                        │
└──────────────────────────────────────────────────────────────────┘

STEP 1: LOGIN
  └─ Navigate to /research-lab/login
  └─ Enter credentials
  └─ System validates: role = "Research Lab Staff"
  └─ Redirect to /research-lab

STEP 2: VIEW ALLOCATIONS
  └─ Dashboard loads with 3 tabs
  └─ Click "Allocated" tab
  └─ See chemicals supervisor allocated
  └─ Each shows: name, quantity, date, safety notes

STEP 3: LOG USAGE
  └─ Click "Log Usage" button
  └─ Fill form:
     • Chemical (dropdown)
     • Quantity used
     • Purpose (free text)
     • Experiment name
     • Date used
     • Notes
  └─ Submit
  └─ Record created with status: "pending_approval"

STEP 4: WAIT FOR APPROVAL
  └─ Usage appears in "Usage History"
  └─ Status shows: "Pending" badge
  └─ Wait for supervisor review

STEP 5: TRACK HISTORY
  └─ Can see all past usage
  └─ Filter by date, purpose, chemical
  └─ Export usage reports


┌──────────────────────────────────────────────────────────────────┐
│              RESEARCH SUPERVISOR WORKFLOW                       │
└──────────────────────────────────────────────────────────────────┘

STEP 1: LOGIN
  └─ Navigate to /auth/login
  └─ Enter credentials
  └─ System validates: role = "Research Supervisor"
  └─ Redirect to /supervisor/dashboard

STEP 2: REVIEW PENDING ALLOCATIONS
  └─ Dashboard shows pending tab
  └─ Click allocation card
  └─ Dialog shows:
     • Staff member name
     • Chemical requested
     • Quantity & date
     • Staff's notes
  └─ Add supervisor notes
  └─ Click Approve or Reject

STEP 3: APPROVE ALLOCATION
  └─ Status updated to "approved"
  └─ Timestamp recorded
  └─ Staff can now see in their dashboard
  └─ Audit log entry created

STEP 4: REVIEW PENDING USAGE
  └─ Click "Pending Usage Reviews" tab
  └─ See usage logs from supervised staff
  └─ Click to view:
     • Staff name who logged it
     • Chemical used
     • Quantity & date
     • Purpose & experiment
     • Staff notes
  └─ Add approval notes
  └─ Click Approve or Reject

STEP 5: APPROVE USAGE
  └─ Status updated to "approved"
  └─ Timestamp recorded
  └─ Audit log entry created
  └─ Usage now part of compliance record


┌──────────────────────────────────────────────────────────────────┐
│                  ADMIN DEACTIVATION FLOW                        │
└──────────────────────────────────────────────────────────────────┘

STEP 1: IDENTIFY ITEM TO DEACTIVATE
  └─ Chemical, Supplier, or Category
  └─ Find in list/search

STEP 2: DEACTIVATE (NOT DELETE)
  └─ Click three-dot menu
  └─ Select "Deactivate" (NOT "Delete")
  └─ Enter reason:
     • "Expired"
     • "Contaminated"
     • "Out of Stock"
     • "Other: ___"

STEP 3: CONFIRM DEACTIVATION
  └─ Click "Confirm"
  └─ Record marked inactive:
     • is_deactivated = true
     • deactivated_at = timestamp
     • deactivation_reason = provided reason

STEP 4: SYSTEM UPDATES
  └─ Item hidden from active lists
  └─ Can still view in history/archive
  └─ Audit log records:
     • Who deactivated
     • When deactivated
     • Reason
  └─ Can be reactivated later

STEP 5: COMPLIANCE READY
  └─ Complete audit trail
  └─ Recovery possible if needed
  └─ Historical records preserved
```

---

## Database Schema (Simplified)

```
NEW COLUMNS (added to existing tables):
├── chemicals
│   ├── is_deactivated (BOOLEAN) ← NEW
│   ├── deactivated_at (TIMESTAMP) ← NEW
│   └── deactivation_reason (TEXT) ← NEW
│
├── suppliers
│   ├── is_deactivated (BOOLEAN) ← NEW
│   ├── deactivated_at (TIMESTAMP) ← NEW
│   └── deactivation_reason (TEXT) ← NEW
│
├── chemical_categories
│   ├── is_deactivated (BOOLEAN) ← NEW
│   ├── deactivated_at (TIMESTAMP) ← NEW
│   └── deactivation_reason (TEXT) ← NEW
│
└── chemical_assignments
    ├── is_deactivated (BOOLEAN) ← NEW
    ├── deactivated_at (TIMESTAMP) ← NEW
    └── deactivation_reason (TEXT) ← NEW


NEW TABLES (complete):
├── chemical_allocations_research
│   ├── id (PK)
│   ├── chemical_id (FK)
│   ├── staff_id (FK → qcc_users)
│   ├── supervisor_id (FK → qcc_users)
│   ├── quantity (NUMERIC)
│   ├── status (ENUM: pending_approval, approved, rejected, in_use)
│   ├── allocated_at (TIMESTAMP)
│   ├── approved_at (TIMESTAMP)
│   ├── approval_notes (TEXT)
│   ├── is_deactivated (BOOLEAN)
│   ├── deactivated_at (TIMESTAMP)
│   └── deactivation_reason (TEXT)
│
├── chemical_usage_log
│   ├── id (PK)
│   ├── allocation_id (FK)
│   ├── staff_id (FK → qcc_users)
│   ├── quantity_used (NUMERIC)
│   ├── purpose (TEXT)
│   ├── experiment_name (TEXT)
│   ├── date_used (DATE)
│   ├── notes (TEXT)
│   ├── logged_at (TIMESTAMP)
│   ├── status (ENUM: pending_approval, approved, rejected)
│   ├── approval_notes (TEXT)
│   ├── approved_at (TIMESTAMP)
│   ├── is_deactivated (BOOLEAN)
│   ├── deactivated_at (TIMESTAMP)
│   └── deactivation_reason (TEXT)
│
└── allocation_approvals
    ├── id (PK)
    ├── allocation_id (FK)
    ├── supervisor_id (FK → qcc_users)
    ├── action (ENUM: approved, rejected)
    ├── notes (TEXT)
    └── created_at (TIMESTAMP)


UPDATED ROLES:
├── Admin
│   └── Full system access
│
├── Research Lab Staff ← NEW
│   ├── Can view allocated chemicals
│   ├── Can log usage
│   ├── Cannot approve
│   ├── Cannot delete (deactivate only)
│   └── Limited to their allocations
│
├── Research Supervisor ← NEW
│   ├── Can approve allocations
│   ├── Can review usage logs
│   ├── Can add approval notes
│   ├── Limited to supervised staff
│   └── Cannot delete (deactivate only)
│
└── Other Roles (unchanged)
    ├── Store Keeper
    ├── Regional Staff
    └── District Staff
```

---

## API Endpoints

```
┌─────────────────────────────────────────────────────────────────┐
│                    RESEARCH LAB APIs                           │
└─────────────────────────────────────────────────────────────────┘

GET /api/research-lab/allocations/[staffId]
    Input:  Staff ID from URL
    Output: List of allocations for this staff
    Example:
    {
      "success": true,
      "data": [
        {
          "id": 1,
          "chemical_id": 5,
          "quantity": 500,
          "status": "approved",
          "chemicals": { "name": "Sodium Chloride", ... },
          "allocated_at": "2024-03-20T10:00:00Z"
        }
      ]
    }


POST /api/research-lab/usage
    Input:  {
              "allocation_id": 1,
              "staff_id": 123,
              "quantity_used": 50,
              "purpose": "Calibration Test",
              "experiment_name": "Test A",
              "date_used": "2024-03-24",
              "notes": "Optional notes"
            }
    Output: Created usage log entry
    Status: pending_approval (awaits supervisor review)


GET /api/research-lab/usage/[allocationId]
    Input:  Allocation ID from URL
    Output: Usage history for this allocation
    Contains: All usage logs with staff names and dates


┌─────────────────────────────────────────────────────────────────┐
│                    SUPERVISOR APIs                             │
└─────────────────────────────────────────────────────────────────┘

GET /api/supervisor/allocations/[supervisorId]
    Returns: Pending allocations for this supervisor


POST /api/supervisor/allocations/[allocationId]
    Input:  { "action": "approve" or "reject", "notes": "..." }
    Updates: Status to approved/rejected, adds notes, sets timestamp


GET /api/supervisor/usage/[supervisorId]
    Returns: Pending usage logs from supervised staff


POST /api/supervisor/usage/[usageId]
    Input:  { "action": "approve" or "reject", "notes": "..." }
    Updates: Usage log status, adds approval notes
```

---

## Data Flow Diagram

```
┌─────────────┐
│ User Logs   │
│   In        │
└──────┬──────┘
       │
       ↓
┌──────────────────────────┐
│  Verify Email & Password │
│  Check Role in DB        │
└──────┬───────────────────┘
       │
       ↓
┌────────────────────────────────────────┐
│  Role-Based Permission Check           │
│  (isAdmin, isResearchStaff, etc.)      │
└──────┬─────────────────────────────────┘
       │
       ├─ ADMIN ──────────────┐
       │                      ↓
       │              ┌──────────────┐
       │              │ Main Dash    │
       │              │ All Modules  │
       │              └──────────────┘
       │
       ├─ RESEARCH STAFF ────┐
       │                     ↓
       │              ┌──────────────────┐
       │              │Research Dashboard│
       │              │ Track Chemicals  │
       │              │ Log Usage        │
       │              └──────────────────┘
       │
       └─ RESEARCH SUPER. ──┐
                            ↓
                     ┌──────────────────┐
                     │Supervisor Panel  │
                     │Approve Items     │
                     │Review Usage      │
                     └──────────────────┘


┌────────────────────────────────────┐
│  USER PERFORMS ACTION              │
│  (Log Usage, Approve, Deactivate) │
└──────┬─────────────────────────────┘
       │
       ↓
┌────────────────────────────────────┐
│  Permission Check                  │
│  Can user perform this action?     │
└──────┬─────────────────────────────┘
       │
       ├─ NO ────────→ ERROR: Access Denied
       │
       └─ YES
          │
          ↓
     ┌──────────────┐
     │ Call CRUD    │
     │ Function     │
     └──────┬───────┘
            │
            ↓
     ┌──────────────────┐
     │ Database Update  │
     │ (Supabase)       │
     └──────┬───────────┘
            │
            ↓
     ┌──────────────────┐
     │ Log to Audit     │
     │ Trail            │
     └──────┬───────────┘
            │
            ↓
     ┌──────────────────┐
     │ Return Success   │
     │ Update UI        │
     └──────────────────┘
```

---

## Security & Compliance

```
SECURITY LAYERS
│
├─ Authentication
│  └─ Email + Password validation
│
├─ Authorization
│  ├─ Role-based access control (RBAC)
│  ├─ Permission checks on all operations
│  └─ Cannot escalate privileges
│
├─ Data Protection
│  ├─ Soft deletes preserve data
│  ├─ No permanent data loss
│  └─ Can recover deactivated items
│
└─ Audit & Compliance
   ├─ All actions logged
   ├─ Timestamp preserved
   ├─ User tracked
   ├─ Reason recorded
   └─ Compliance-ready reports

AUDIT TRAIL TRACKS:
• WHO (user_id)
• WHAT (action type)
• WHEN (timestamp)
• WHERE (entity_id, entity_type)
• WHY (reason/notes)
• BEFORE (original values)
• AFTER (new values)
```

This comprehensive system provides complete tracking, soft delete preservation, and role-based chemical management for your research lab operations!
