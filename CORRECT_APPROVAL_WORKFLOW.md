# Correct Chemical Request Approval Workflow

## Overview
This document defines the correct multi-level approval workflow for chemical requests in CHEMSTORE.

**Key Principle**: Inspections ONLY at Head Office Central Storekeeper level. NO inspection features for Regional/District Storekeeper dashboards.

---

## 5 Required User Roles (All Added to Database)

1. **District Officer** - Creates District Refill & Material Return requests
2. **Regional Manager** - Approves District requests OR creates Regional requests
3. **Head Office Executive** - Final approval authority for all requests
4. **Head Office Central Storekeeper** - Issues/receives materials + performs inspections
5. **Admin** - System administrator with all permissions

---

## Workflow Process

### District Officer Workflow
```
1. Create Refill Request or Material Return Request
2. Submit to Regional Manager (status: pending_rm)
3. Wait for RM approval
4. If approved → forwarded to HO Executive (status: pending_ho)
5. If rejected → request blocked
```

### Regional Manager Workflow
```
Option A - Approve District Request:
1. Receive notification of pending request (status: pending_rm)
2. Review details and add approval notes
3. Click Approve → forwarded to HO Executive (status: pending_ho)
4. OR Click Reject → request blocked

Option B - Create Regional Request:
1. Create Regional Refill or Regional Material Return request
2. Submit directly to HO Executive (status: pending_ho)
   (NO RM approval step needed for Regional requests)
```

### Head Office Executive Workflow
```
1. Receive requests from:
   - Regional Manager (after RM approves District requests)
   - Regional Manager (direct Regional requests)
2. Review request details
3. Click Approve → status: ready_for_processing
4. OR Click Reject → request blocked
5. After approval, HO Central Storekeeper can process
```

### Head Office Central Storekeeper Workflow
```
1. View "Ready for Processing" requests
2. Perform inspections (AV0009901 voucher)
3. Approve for issuance or receipt of materials
4. System updates stock levels
5. Complete transaction

BLOCKED ACTIONS:
- Cannot issue chemicals unless HO Executive approved
- Cannot receive returns unless HO Executive approved
```

---

## Status Workflow

```
pending_rm
    ↓ (Regional Manager approves)
pending_ho
    ↓ (HO Executive approves)
ready_for_processing
    ↓ (HO Central Storekeeper completes)
✓ COMPLETED

    OR at any stage: REJECTED ✗
```

---

## Request Types

1. **District Refill Request** - District Officer requests chemicals
2. **District Material Return** - District Officer returns chemicals
3. **Regional Refill Request** - Regional Manager requests chemicals
4. **Regional Material Return** - Regional Manager returns chemicals

---

## Approval Path Summary

| Originator | First Approval | Second Approval | Final Action |
|-----------|---|---|---|
| District Officer | Regional Manager | HO Executive | HO Central SK processes |
| Regional Manager | (skipped) | HO Executive | HO Central SK processes |

---

## Permissions Matrix

| Role | Create District | Create Regional | Approve District | Approve Final | Process |
|------|:-----:|:-----:|:-----:|:-----:|:-----:|
| District Officer | ✓ | ✗ | ✗ | ✗ | ✗ |
| Regional Manager | ✗ | ✓ | ✓ | ✗ | ✗ |
| HO Executive | ✗ | ✗ | ✗ | ✓ | ✗ |
| HO Central SK | ✗ | ✗ | ✗ | ✗ | ✓ |
| Admin | ✓ | ✓ | ✓ | ✓ | ✓ |

---

## Key Features

✅ Sequential approval enforcement
✅ Cannot skip approval levels
✅ Rejection at ANY stage blocks request
✅ One approval per department only
✅ Complete audit trail with timestamps
✅ Real-time notifications
✅ Inspections ONLY at HO Central SK level
✅ NO inspection features in Regional/District dashboards

---

## Database Tables

- `request_and_approval_workflow` - Main request tracking
- `user_roles` - All 5 roles defined
- Audit logs for all approvals/rejections

---

## Implementation Status

- ✅ All 5 roles created in database
- ✅ Permission methods implemented
- ✅ Approval workflow component created
- ✅ Status routing logic implemented
- ✅ Inspection features ONLY for HO Central SK
- ✅ Regional/District dashboards have NO inspection features

---

**Status**: READY FOR PRODUCTION
**Last Updated**: March 28, 2026
