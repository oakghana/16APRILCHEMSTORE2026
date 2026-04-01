# CHEMSTORE - Approval Workflows Visual Summary & Diagrams

## Quick Reference Diagrams

---

## 1. CHEMICAL REQUISITION WORKFLOW DIAGRAMS

### 1.1 HEAD OFFICE - Non-Accounts Department

```
┌──────────────────────────────────────────────────────────────────┐
│                    HO REQUISITION WORKFLOW                       │
│                   (Non-Accounts Department)                      │
└──────────────────────────────────────────────────────────────────┘

    1. HO STAFF
        │ Creates Requisition
        ▼
    [Status: Pending]
        │
        ├─────────────────────────────────────┐
        │                                     │
    2. HEAD OF DEPARTMENT (HOD)          4-24 hours
        │ Reviews & Approves
        ▼
    [Status: Pending HO Approval]
        │
        ├─────────────────────────────────────┐
        │                                     │
    3. HO EXECUTIVE                       24 hours
        │ Strategic Review
        ▼
    [Status: Pending Accounts]
        │
        ├─────────────────────────────────────┐
        │                                     │
    4. ACCOUNT HEAD (Finance)             24 hours
        │ Financial Authorization
        ▼
    [Status: Pending Store]
        │
        ├─────────────────────────────────────┐
        │                                     │
    5. HO CENTRAL STORE KEEPER           Immediate
        │ Issues Stock
        ▼
    ✅ [Status: ISSUED]

    Timeline: 72-96 hours
    Rejection Points: All steps
```

---

### 1.2 HEAD OFFICE - Accounts Department (Fast Track)

```
┌──────────────────────────────────────────────────────────────────┐
│                    HO REQUISITION WORKFLOW                       │
│              (Accounts Department - HOD BYPASSED)                │
└──────────────────────────────────────────────────────────────────┘

    1. ACCOUNTS STAFF
        │ Creates Requisition
        ▼
    [Status: Pending]
        │
        ├─────────────────────────────────────┐
        │   HOD Step SKIPPED                  │
        │   Direct to Executive               │
        ▼
    2. HO EXECUTIVE                       24 hours
        │ Approves Directly
        ▼
    [Status: Pending Accounts]
        │
        ├─────────────────────────────────────┐
        │                                     │
    3. ACCOUNT HEAD (Finance)             24 hours
        │ Internal Coordination
        ▼
    [Status: Pending Store]
        │
        ├─────────────────────────────────────┐
        │                                     │
    4. HO CENTRAL STORE KEEPER           Immediate
        │ Issues Stock
        ▼
    ✅ [Status: ISSUED]

    Timeline: 48-72 hours (Faster - HOD bypassed)
    Key: Department role determines routing
```

---

### 1.3 REGIONAL LOCATION

```
┌──────────────────────────────────────────────────────────────────┐
│                  REGIONAL REQUISITION WORKFLOW                   │
│                      (Simplified Process)                        │
└──────────────────────────────────────────────────────────────────┘

    1. REGIONAL STAFF
        │ Creates Requisition
        ▼
    [Status: Pending]
        │
        ├─────────────────────────────────────┐
        │                                     │
    2. REGIONAL MANAGER                  24-36 hours
        │ Reviews & Approves
        ▼
    [Status: Pending Regional]
        │
        ├─────────────────────────────────────┐
        │                                     │
    3. REGIONAL STORE KEEPER             Immediate
        │ Issues Stock
        ▼
    ✅ [Status: ISSUED]

    Timeline: 24-36 hours
    Note: Faster than HO (only 2 approval levels)
    Location-specific: No HO escalation needed
```

---

### 1.4 DISTRICT LOCATION

```
┌──────────────────────────────────────────────────────────────────┐
│                   DISTRICT REQUISITION WORKFLOW                  │
│                    (Most Streamlined Process)                    │
└──────────────────────────────────────────────────────────────────┘

    1. DISTRICT STAFF
        │ Creates Requisition
        ▼
    [Status: Pending]
        │
        ├─────────────────────────────────────┐
        │                                     │
    2. DISTRICT OFFICER                  24-36 hours
        │ Reviews & Approves
        ▼
    [Status: Pending District]
        │
        ├─────────────────────────────────────┐
        │                                     │
    3. DISTRICT STORE KEEPER             Immediate
        │ Issues Stock
        ▼
    ✅ [Status: ISSUED]

    Timeline: 24-36 hours
    Note: Fastest - only 2 levels, self-contained
    No escalation to higher authorities
```

---

## 2. RECEIPT & INSPECTION WORKFLOW

### 2.1 HEAD OFFICE - Receipt Inspection

```
┌──────────────────────────────────────────────────────────────────┐
│             HO RECEIPT & INSPECTION WORKFLOW                     │
│                (With Quality Assurance)                          │
└──────────────────────────────────────────────────────────────────┘

    1. STORE KEEPER
        │ Creates Receipt Record
        │ (Supplier, Quantity, Batch Info)
        ▼
    [Status: Receipt Created]
        │
        ├──────────────────────────────────────┐
        │                                      │
    2. HO QUALITY INSPECTOR              24-48 hours
        │ Physical Inspection
        │ • Check condition
        │ • Verify quantity
        │ • Rate quality (1-10)
        │ • Document findings
        ▼
    ┌─────────────────────────────────┐
    │ Quality Rating Decision         │
    │ ┌──────────┬──────────────────┐ │
    │ │ 9-10     │ Excellent ✅    │ │
    │ │ 7-8      │ Good ✅         │ │
    │ │ 5-6      │ Fair ✅ (+note) │ │
    │ │ 3-4      │ Poor ⚠️         │ │
    │ │ 1-2      │ Reject ❌       │ │
    │ └──────────┴──────────────────┘ │
    └──────────────────┬───────────────┘
                       │
        ┌──────────────┴──────────────┐
        │                             │
     PASS                          FAIL
        │                             │
        ▼                             ▼
    [Approved]               [Return to Supplier]
        │
        ├──────────────────────────────┐
        │                              │
    3. ACCOUNT HEAD                 24 hours
        │ Financial Review
        │ • Verify pricing
        │ • Match invoice
        │ • Authorization
        ▼
    [Status: Financial Cleared]
        │
        ├──────────────────────────────┐
        │                              │
    4. HO EXECUTIVE                 24 hours
        │ Final Authorization
        │ • Confirm receipt
        │ • Update inventory
        │ • Release for use
        ▼
    ✅ [Status: COMPLETED]

    Timeline: 72-96 hours
    Key Points:
    • Batch tracking mandatory
    • Quality rating required
    • Financial controls strict
```

---

### 2.2 REGIONAL - Receipt Inspection (Simplified)

```
┌──────────────────────────────────────────────────────────────────┐
│           REGIONAL RECEIPT & INSPECTION WORKFLOW                 │
│                  (Manager Performs Check)                        │
└──────────────────────────────────────────────────────────────────┘

    1. REGIONAL STORE KEEPER
        │ Creates Receipt
        ▼
    [Status: Receipt Recorded]
        │
        ├──────────────────────────────────┐
        │                                  │
    2. REGIONAL MANAGER               24-36 hours
        │ Quality Verification
        │ • Review condition
        │ • Verify quantities
        │ • Check documentation
        ▼
    [Status: Verified]
        │
        ├──────────────────────────────────┐
        │                                  │
    3. REGIONAL MANAGER
        │ Confirm in System
        ▼
    ✅ [Status: COMPLETED]

    Timeline: 24-36 hours
    Note: No separate inspector role
```

---

### 2.3 DISTRICT - Receipt Inspection (Most Simple)

```
┌──────────────────────────────────────────────────────────────────┐
│            DISTRICT RECEIPT & INSPECTION WORKFLOW                │
│                     (Officer Verification)                       │
└──────────────────────────────────────────────────────────────────┘

    1. DISTRICT STORE KEEPER
        │ Creates Receipt
        ▼
    [Status: Recorded]
        │
        ├──────────────────────────────┐
        │                              │
    2. DISTRICT OFFICER           24 hours
        │ Verify & Approve
        │ • Check items
        │ • Confirm quantities
        ▼
    ✅ [Status: COMPLETED]

    Timeline: 24 hours
    Note: Fastest process
```

---

## 3. MATERIAL RETURN WORKFLOW

```
┌──────────────────────────────────────────────────────────────────┐
│                  MATERIAL RETURN WORKFLOW                        │
│                  (Complex Multi-Step Process)                    │
└──────────────────────────────────────────────────────────────────┘

    1. ANY LOCATION STAFF
        │ Submit Return Form
        │ • List items
        │ • Specify reason
        │ • Note quantities
        ▼
    [Status: Return Created]
        │
        ├──────────────────────────────────┐
        │                                  │
    2. LOCATION OFFICER            12-24 hours
        │ Verify Items
        │ • Confirm items match docs
        │ • Assess condition
        ├──────────────────────────────────┐
        │
    3. REGIONAL STORE KEEPER       24-48 hours
        │ Receive Returned Stock
        │ • Accept items
        │ • Update inventory
        ├──────────────────────────────────┐
        │
    4. ACCOUNT HEAD                24 hours
        │ Reconciliation
        │ • Update financial records
        │ • Process refund/credit
        ├──────────────────────────────────┐
        │
    5. HO EXECUTIVE                24 hours
        │ Final Confirmation
        │ • Approve return
        │ • Close process
        ▼
    ✅ [Status: COMPLETED]

    Timeline: 96-120 hours
    Return Reasons Tracked:
    • Damaged/defective
    • Expired/near-expiry
    • Overstocked
    • Administrative correction
    • Quality issues
```

---

## 4. INTER-LOCATION TRANSFER WORKFLOWS

### 4.1 CENTRAL TO REGIONAL

```
HO Central Stores
        │ Request stock transfer
        ▼
    ┌─────────────────────────────────┐
    │ HO EXECUTIVE                    │
    │ Authorizes release              │
    └────────┬────────────────────────┘
             │ (48-72 hrs)
             ▼
    ┌─────────────────────────────────┐
    │ REGIONAL MANAGER                │
    │ Receives & Authorizes           │
    └────────┬────────────────────────┘
             │ (24 hrs)
             ▼
    ┌─────────────────────────────────┐
    │ REGIONAL STORE KEEPER           │
    │ Accepts into inventory          │
    └─────────────────────────────────┘
             │
             ▼
    ✅ Transfer Complete
```

### 4.2 REGIONAL TO DISTRICT

```
Regional Stores
        │ Request transfer to district
        ▼
    ┌─────────────────────────────────┐
    │ REGIONAL MANAGER                │
    │ Approves release                │
    └────────┬────────────────────────┘
             │ (24 hrs)
             ▼
    ┌─────────────────────────────────┐
    │ DISTRICT OFFICER                │
    │ Authorizes receipt              │
    └────────┬────────────────────────┘
             │ (24 hrs)
             ▼
    ┌─────────────────────────────────┐
    │ DISTRICT STORE KEEPER           │
    │ Accepts into inventory          │
    └─────────────────────────────────┘
             │
             ▼
    ✅ Transfer Complete
```

---

## 5. APPROVAL STATUS FLOWCHART

```
┌────────────────────────────────────────────────────────────────┐
│              APPROVAL STATUS FLOW DIAGRAM                      │
└────────────────────────────────────────────────────────────────┘

        SUBMITTED (New)
            │
            ▼
        PENDING
        ├─────────┬──────────┬──────────┐
        │         │          │          │
        ▼         ▼          ▼          ▼
     [Awaiting  [Awaiting  [Awaiting  [Other
      HOD]      Exec]     Accounts]   Approvals]
        │         │          │
        ├─────────┴──────────┼──────────┐
        │                    │          │
        │                    ▼          │
        │              ❌ REJECTED ◄────┤
        │                    │          │
        │                    ▼          │
        │              (Back to Create)
        │
        ▼
    APPROVED
        │
        ├─────────┬──────────┐
        │         │          │
        ▼         ▼          ▼
    ISSUED   ESCALATED   HOLD
        │         │
        │         ▼
        │     Escalation
        │     Completed
        │         │
        └────┬────┘
             ▼
        COMPLETED ✅
```

---

## 6. REJECTION & APPEAL WORKFLOW

```
┌────────────────────────────────────────────────────────────────┐
│           REJECTION & APPEAL WORKFLOW                          │
└────────────────────────────────────────────────────────────────┘

    Submission 1
        │
        ├─► Rejected by Approver ❌
        │       │
        │       ▼
        │   Requester Notified
        │       │
        │       ▼ (Requester modifies)
        │   Resubmission 1
        │       │
        │       ├─► Rejected by Approver ❌
        │       │       │
        │       │       ▼
        │       │   Requester Notified
        │       │       │
        │       │       ▼ (Requester revises)
        │       │   Resubmission 2
        │       │       │
        │       │       ├─► Rejected by Approver ❌
        │       │       │       │
        │       │       │       ▼
        │       │       │   ⚠️ 3RD REJECTION
        │       │       │   AUTO-ESCALATES
        │       │       │       │
        │       │       │       ▼
        │       │       │   HO EXECUTIVE
        │       │       │   Approves/Reviews
        │       │       │   (Bypasses lower approvers)
        │       │       │
        │       │       └─► Approved ✅

    Timeline: Escalation after 3 rejections
    Purpose: Break rejection loops
    Benefit: Prevents indefinite hold-up
```

---

## 7. LOCATION HIERARCHY FOR APPROVALS

```
┌──────────────────────────────────────────────────────────────────┐
│                  ORGANIZATIONAL HIERARCHY                        │
│              (Approval Authority Structure)                      │
└──────────────────────────────────────────────────────────────────┘


                    ┌─────────────────┐
                    │   HO EXECUTIVE  │
                    │  (Top Authority)│
                    └────────┬────────┘
                             │
        ┌────────────────────┼────────────────────┐
        │                    │                    │
        ▼                    ▼                    ▼
    ┌────────────┐   ┌──────────────┐   ┌────────────────┐
    │ HOD (HO)   │   │ Regional Mgr │   │ District Off   │
    │ Dept Auth  │   │ Regional Auth│   │ District Auth  │
    └──────┬─────┘   └──────┬───────┘   └────────┬───────┘
           │                │                    │
           ▼                ▼                    ▼
    ┌─────────────┐  ┌───────────────┐  ┌────────────────┐
    │ HO Staff    │  │ Regional Staff│  │ District Staff │
    │ (Requesters)│  │ (Requesters)  │  │ (Requesters)   │
    └─────────────┘  └───────────────┘  └────────────────┘

    Key:
    • HO Executive: Overrides all other authority
    • Regional Manager: Authority over regional + districts
    • District Officer: Authority over district only
    • All levels: Can escalate to HO Executive
```

---

## 8. BOTTLENECK DETECTION FLOW

```
┌────────────────────────────────────────────────────────────┐
│        APPROVAL BOTTLENECK DETECTION SYSTEM                │
└────────────────────────────────────────────────────────────┘

    Requisition Submitted
            │
            ├─► Pending 24+ hours?
            │       │
            │       YES ──┐
            │       │      ▼
            │       │   Flag: Medium
            │       │   Alert sent to manager
            │       │
            │       └──►
            │
            ├─► Pending 48+ hours?
            │       │
            │       YES ──┐
            │       │      ▼
            │       │   Flag: High
            │       │   Alert to senior mgmt
            │       │   Auto-escalate to next level
            │       │
            │       └──►
            │
            ├─► Pending 72+ hours?
            │       │
            │       YES ──┐
            │       │      ▼
            │       │   Flag: Critical
            │       │   Escalate to HO Executive
            │       │   CEO notification
            │       │
            │       └──►
            │
            └─► Monitor Complete

    System Actions:
    ✓ Email notifications
    ✓ Dashboard alerts
    ✓ Escalation triggers
    ✓ Auto-reassignment option
    ✓ Executive override capability
```

---

## 9. QUICK REFERENCE CHECKLIST

### HO Requisition Checklist
- [ ] Submitter is HO Staff
- [ ] Department correctly specified (Accounts vs Non-Accounts)
- [ ] Will route to correct approver (HOD or Executive)
- [ ] All required fields completed
- [ ] Quantity reasonable for budget
- [ ] Approval path: 4-5 steps depending on dept

### Regional Requisition Checklist
- [ ] Submitter is Regional Staff
- [ ] Regional Manager designated
- [ ] Stock availability at regional level confirmed
- [ ] Approval path: 3 steps (simple)
- [ ] Timeline: 24-36 hours expected

### District Requisition Checklist
- [ ] Submitter is District Staff
- [ ] District Officer designated
- [ ] Stock availability confirmed
- [ ] Approval path: 3 steps (simplest)
- [ ] Timeline: 24-36 hours expected
- [ ] No escalation unless stock unavailable

---

## 10. DECISION TREE: Where Does My Request Go?

```
START: You are submitting a requisition
    │
    ├─ Are you HO staff?
    │   │ YES
    │   └─► Is your department "Accounts"?
    │       │ YES ─► HOD BYPASSED, go to Executive (4 steps)
    │       │ NO  ─► Go to HOD first (5 steps)
    │
    ├─ Are you Regional staff?
    │   │ YES ─► Go to Regional Manager (3 steps)
    │
    ├─ Are you District staff?
    │   │ YES ─► Go to District Officer (3 steps)
    │
    └─ UNKNOWN ─► Error - Contact Admin

Timeline:
• HO Normal: 72-96 hrs
• HO Accounts: 48-72 hrs
• Regional: 24-36 hrs
• District: 24-36 hrs
```

---

## 11. STATUS LEGEND

| Symbol | Status | Meaning |
|--------|--------|---------|
| ⏳ | PENDING | Awaiting action |
| ⚙️ | IN PROGRESS | Being processed |
| ✅ | APPROVED | Accepted |
| ❌ | REJECTED | Denied |
| 🔄 | ESCALATED | Moved to higher authority |
| ⚠️ | ON HOLD | Temporarily paused |
| 🎯 | ISSUED | Stock released |
| ✓ | COMPLETED | Process finished |

---

**Visual Summary Document**  
**For Quick Reference During Approvals**  
**Last Updated**: April 2026
