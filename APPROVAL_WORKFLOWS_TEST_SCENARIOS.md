# CHEMSTORE - Approval Workflows Testing Guide

## Complete Test Scenarios for All Three Locations

**Document Purpose**: Comprehensive testing checklist for all approval workflow scenarios  
**Date**: April 2026  
**Status**: For QA and UAT teams

---

## Part 1: HEAD OFFICE TESTING SCENARIOS

### Test Case HO-01: Standard HO Non-Accounts Requisition Full Approval

**Objective**: Verify complete 5-step HO requisition workflow for non-accounts department  
**User Types Involved**: HO Staff → HOD → Executive → Account Head → Store Keeper  

**Setup**:
```
User 1 (HO Staff): john.smith@ho.qcc
Department: Operations (Non-Accounts)
Location: Head Office

Users for each step:
- HOD: margaret.johnson@ho.qcc
- Executive: david.brown@ho.qcc
- Account Head: finance.head@ho.qcc
- Store Keeper: keeper.central@ho.qcc
```

**Test Steps**:

| Step | User | Action | Expected Result | Pass/Fail |
|------|------|--------|-----------------|-----------|
| 1 | HO Staff | Login, navigate to Requisitions | Dashboard loads | ☐ |
| 2 | HO Staff | Create new requisition | Form opens | ☐ |
| 3 | HO Staff | Fill: Department="Operations", Items=[Aspirin:100], Purpose="Daily Operations" | Form validates, no errors | ☐ |
| 4 | HO Staff | Submit requisition | Status: Pending, notification sent | ☐ |
| 5 | HO Staff | View my requisitions | Shows as "Pending HOD Approval" | ☐ |
| 6 | HOD | Login, check pending requisitions | Shows john.smith's request | ☐ |
| 7 | HOD | Open requisition, review details | All details visible and correct | ☐ |
| 8 | HOD | Add approval notes: "Approved for department" | Notes saved | ☐ |
| 9 | HOD | Click "Approve" | Status changes to "Pending HO Approval" | ☐ |
| 10 | Executive | Login, check approvals | Shows requisition | ☐ |
| 11 | Executive | Review and approve | Status: "Pending Accounts" | ☐ |
| 12 | Account Head | Login, check financial items | Shows requisition | ☐ |
| 13 | Account Head | Verify cost (should auto-calculate) | Amount shown and validated | ☐ |
| 14 | Account Head | Approve with budget verification | Status: "Pending Store" | ☐ |
| 15 | Store Keeper | Login, check items to issue | Shows in issuance list | ☐ |
| 16 | Store Keeper | Verify stock available | Aspirin stock ≥ 100 units | ☐ |
| 17 | Store Keeper | Issue stock and add notes | Status: "ISSUED" | ☐ |
| 18 | HO Staff | Check requisition status | Shows "ISSUED" ✅ | ☐ |
| 19 | Audit Trail | View complete approval history | 5 steps logged with timestamps | ☐ |

**Verification Checklist**:
- ✓ Timeline: Should complete in 72-96 hours with immediate actions
- ✓ Status transitions correct: Pending → PendingHOD → PendingExec → PendingAccounts → PendingStore → Issued
- ✓ All users notified at each step
- ✓ Audit trail complete with all user actions
- ✓ Timestamps recorded
- ✓ Stock inventory updated

---

### Test Case HO-02: Accounts Department Fast-Track Requisition

**Objective**: Verify Accounts dept bypasses HOD step  
**User Types**: Accounts Staff → Executive → Account Head → Store Keeper  

**Setup**:
```
User 1 (Accounts Staff): accounts.officer@ho.qcc
Department: Accounts (should auto-detect)
Location: Head Office
```

**Test Steps**:

| Step | Action | Expected Status | Pass/Fail |
|------|--------|-----------------|-----------|
| Create & Submit | Accounts staff submits requisition | Pending | ☐ |
| Verify Routing | Check approval flow - HOD should be SKIPPED | Goes directly to Executive | ☐ |
| Executive Review | Executive approves | Pending Accounts | ☐ |
| Account Head Review | Account Head approves | Pending Store | ☐ |
| Store Keeper Issue | Store Keeper issues stock | ISSUED | ☐ |
| Verify Timeline | Complete process | Should be 48-72 hours (faster) | ☐ |

**Key Verification**: HOD step completely bypassed for Accounts dept

---

### Test Case HO-03: HO Rejection & Resubmission

**Objective**: Test rejection at various points and resubmission workflow  

**Test Steps**:
1. Submit requisition through full chain
2. **HOD rejects** with reason: "Missing business justification"
3. Verify: Status → "Rejected", notification sent to requester
4. Requester views rejection reason
5. Requester modifies requisition (add justification)
6. Resubmit
7. Verify: Restarts from HOD (step 2 of workflow)
8. HOD approves on resubmission
9. Verify: Flow continues normally

**Expected Result**: Rejection handled gracefully, resubmission accepted

---

### Test Case HO-04: Multiple Rejections → Auto-Escalation

**Objective**: Test that 3rd rejection auto-escalates to Executive  

**Test Steps**:
1. Submit requisition
2. HOD rejects - Resubmit - Resubmit count: 1
3. HOD rejects again - Resubmit - Resubmit count: 2
4. HOD rejects 3rd time
5. Verify: Status → "Escalated to Executive"
6. Executive receives escalated requisition with all history
7. Executive can approve directly, bypassing HOD
8. Verify: Flow continues to Account Head

**Expected Result**: System breaks rejection loop via escalation

---

### Test Case HO-05: Receipt & Inspection Quality Check

**Objective**: Verify receipt inspection workflow with quality ratings  

**Setup**:
```
Receipt Details:
- Chemical: Aspirin
- Supplier: PharmaCorp Ltd
- Quantity: 500 units
- Batch: BATCH-2026-001
- Expiry: 2028-12-31
```

**Test Steps**:

| Step | User | Action | Status | Result |
|------|------|--------|--------|--------|
| 1 | Store Keeper | Create receipt record | Receipt Created | Shows all details |
| 2 | HO Inspector | Login, view pending inspections | In Queue | Batch appears |
| 3 | HO Inspector | Open inspection form | Inspection UI | Quality form loads |
| 4 | HO Inspector | Rate quality: 8/10 (Good) | Rating Set | Selection recorded |
| 5 | HO Inspector | Add remarks: "Good condition, expiry valid" | Notes Added | Comments saved |
| 6 | HO Inspector | Approve batch | Status: Approved | Marked approved |
| 7 | Account Head | Verify pricing | Cost: $X | Amount validated |
| 8 | Account Head | Approve financial | Status: Accounts Verified | Financial cleared |
| 9 | HO Executive | Final authorization | Status: COMPLETED | Receipt complete |
| 10 | Store Keeper | Verify stock updated | Inventory | Aspirin +500 units |

**Quality Rating Scenarios**:

| Rating | Result | Action |
|--------|--------|--------|
| 9-10 (Excellent) | Auto-approve | Continues to next step |
| 7-8 (Good) | Approve with notes | Continues to next step |
| 5-6 (Fair) | Approve with caution | Marked for monitoring |
| 3-4 (Poor) | Conditional acceptance | Requires senior approval |
| 1-2 (Defective) | Auto-reject | Triggers return workflow |

**Test All Scenarios**

---

### Test Case HO-06: Material Return Workflow

**Objective**: Test complete material return from HO to supplier  

**Setup**:
```
Return Reason: Expired batch discovered
Chemical: Paracetamol
Original Batch: BATCH-2024-003
Quantity: 200 units
Expiry: 2024-03-31 (EXPIRED)
```

**Test Steps**:

| Step | User | Action | Expected |
|------|------|--------|----------|
| 1 | HO Staff | Submit material return form | Return Created |
| 2 | Location Officer | Verify items in warehouse | Items confirmed |
| 3 | Regional SK | Receive returned items | Regional Received |
| 4 | Account Head | Update financial records | Amount credited/noted |
| 5 | HO Executive | Final confirmation | Return COMPLETED |
| 6 | Inventory | Check stock reduced | Paracetamol -200 units |
| 7 | Audit Trail | View complete return history | 5 steps logged |

**Verification**:
- ✓ Return reason recorded
- ✓ Stock decremented
- ✓ Financial records updated
- ✓ Supplier can be contacted for replacement/credit

---

### Test Case HO-07: Bottleneck Detection & Escalation

**Objective**: Test system detection of approval delays  

**Test Steps**:
1. Submit requisition
2. **DO NOT APPROVE** - Let it sit at HOD for >24 hours
3. System should detect: "Pending > 24 hours"
4. Email alert sent to HOD manager
5. After 48 hours: Status → "High Priority Bottleneck"
6. Alert sent to Executive
7. After 72 hours: Auto-escalate to Executive
8. Executive receives with note: "Escalated due to delay"
9. Verify: Executive can now approve (bypassing HOD)

**Expected Result**: Bottleneck automatically escalated

---

## Part 2: REGIONAL LOCATION TESTING

### Test Case REG-01: Regional Requisition Approval

**Objective**: Verify 3-step regional approval workflow  

**Setup**:
```
User 1 (Regional Staff): regional.officer@region.qcc
Region: Eastern Region
Location: Regional Office

Users:
- Regional Manager: region.manager@region.qcc
- Regional SK: region.keeper@region.qcc
```

**Test Steps**:

| Step | User | Action | Status | Verify |
|------|------|--------|--------|--------|
| 1 | Regional Staff | Create requisition | Pending | Form opens |
| 2 | Regional Staff | Submit (Items: Gloves 1000) | Pending | Status set |
| 3 | Regional Mgr | Review & approve | Pending Regional | Notified |
| 4 | Regional SK | Issue stock | ISSUED | Stock -1000 |
| 5 | Regional Staff | Check status | ISSUED ✅ | Complete |

**Key Verification**:
- Timeline: Should be 24-36 hours (much faster than HO)
- Only 3 approval levels
- No HO involvement unless stock unavailable

---

### Test Case REG-02: Regional to District Transfer

**Objective**: Verify inter-location stock transfer  

**Setup**:
```
From: Eastern Regional Office
To: Eastern District Office
Chemical: Antiseptic Solution
Quantity: 50 liters
```

**Test Steps**:
1. Regional Staff initiates transfer request
2. Regional Manager approves
3. District Officer receives for approval
4. District Officer approves
5. District SK accepts into inventory
6. Verify: Stock moved from Regional → District

---

### Test Case REG-03: Regional Receipt Processing

**Objective**: Test simplified receipt process at regional level  

**Test Steps**:
1. Regional SK creates receipt
2. Regional Manager verifies (no separate inspector)
3. Manager confirms quality
4. Status: COMPLETED
5. Verify: Much simpler than HO process

---

## Part 3: DISTRICT LOCATION TESTING

### Test Case DIST-01: District Requisition Fast Approval

**Objective**: Verify streamlined 3-step district workflow  

**Setup**:
```
User: District Staff - district.staff@district.qcc
Location: Southern District Office
Officer: District Officer - district.officer@district.qcc
Keeper: District SK - district.keeper@district.qcc
```

**Test Steps**:

| Step | User | Action | Status | Timeline |
|------|------|--------|--------|----------|
| 1 | District Staff | Create & submit requisition | Pending | Immediate |
| 2 | District Officer | Approve within 24hrs | Approved | 24 hours |
| 3 | District SK | Issue stock | ISSUED | Immediate |
| Final | District Staff | Check status | ISSUED ✅ | 24-36 hrs total |

**Expected Result**: Fastest workflow (most streamlined)

---

### Test Case DIST-02: District Receipt Processing

**Objective**: Test simplest receipt processing  

**Test Steps**:
1. District SK creates receipt
2. District Officer verifies and approves
3. Status: COMPLETED
4. Verify: Fastest process (2 steps only)

---

### Test Case DIST-03: District Escalation to Regional

**Objective**: Test escalation when district stock unavailable  

**Test Steps**:
1. District Staff requests chemical
2. District Officer checks stock
3. Stock unavailable at district level
4. System suggests: "Escalate to Regional"
5. Request escalated to Regional Manager
6. Regional Manager routes to central or regional stock
7. Request fulfilled from higher level
8. Verify: Escalation handled correctly

---

## Part 4: CROSS-LOCATION TESTING

### Test Case XLoc-01: HO Staff Requests Regional Stock

**Objective**: Test requisition spanning multiple locations  

**Test Steps**:
1. HO Staff submits requisition
2. System checks: Central stock insufficient
3. Routes request to Regional Manager
4. Regional Manager approves
5. Regional SK prepares for HO delivery
6. Stock transferred to HO
7. HO Staff receives

**Expected**: Multi-location coordination works smoothly

---

### Test Case XLoc-02: Escalation from District to HO

**Objective**: Test complete escalation chain  

**Test Steps**:
1. District Staff submits high-priority chemical request
2. District Officer approves
3. District SK checks: Stock unavailable
4. Escalates to Regional Manager
5. Regional Manager checks: Still insufficient
6. Escalates to HO Executive
7. HO Executive authorizes from central stock
8. Central SK prepares for shipment to district
9. Verify: Complete chain works

---

## Part 5: INSPECTION WORKFLOW TESTING

### Test Case INS-01: Quality Inspection All Scenarios

**Objective**: Test all quality rating outcomes  

**Setup**: Create 5 separate receipt batches with different quality levels

**Batch 1: Excellent (Rating 9-10)**
```
Expected Action: Auto-approve, continue to finance
Status Sequence: Created → Approved → Financial OK → Issued
Timeline: ~48 hours
```

**Batch 2: Good (Rating 7-8)**
```
Expected Action: Approve with notes, continue normally
Status: Created → Approved → Financial → Issued
Timeline: ~48 hours
```

**Batch 3: Fair (Rating 5-6)**
```
Expected Action: Approve with monitoring flag
Status: Created → Approved (Monitor) → Financial → Issued
Note: Add to monitoring dashboard
```

**Batch 4: Poor (Rating 3-4)**
```
Expected Action: Requires senior approval
Status: Created → Flagged → Executive Review → Decision
```

**Batch 5: Defective (Rating 1-2)**
```
Expected Action: Auto-reject, trigger return
Status: Created → Rejected → Return Initiated
Next: Material Return Workflow
```

**Test All 5 Scenarios**

---

## Part 6: REJECTION & APPEAL TESTING

### Test Case REJ-01: Single Rejection Handling

**Objective**: Test basic rejection and resubmission  

**Test Steps**:
1. Submit requisition
2. Approver rejects with reason: "Budget exceeded"
3. Verify: Notification sent
4. Requester views rejection reason
5. Requester modifies quantity (lower)
6. Resubmit
7. Verify: Workflow restarts from beginning
8. Verify: History shows rejection + resubmission

---

### Test Case REJ-02: Triple Rejection Auto-Escalation

**Objective**: Test escalation after 3 rejections  

**Test Steps**:
1. Submit requisition
2. **Rejection 1**: Approved again
3. **Rejection 2**: Budget issue - Resubmit
4. **Rejection 3**: Resubmit → System auto-escalates to HO Executive
5. Verify: "This request has been escalated" message
6. Executive bypasses lower-level approvals
7. Executive approves
8. Verify: Flow continues

---

## Part 7: BOTTLENECK MONITORING

### Test Case BOT-01: 24-Hour Bottleneck Detection

**Objective**: Verify system detects and alerts on delays  

**Setup**: Create requisition and don't approve for 24+ hours

**Test Steps**:
1. Submit requisition at 10:00 AM on Day 1
2. HOD does not approve
3. System monitors approval time
4. At 24-hour mark: Alert triggered
5. HOD manager receives email: "Pending approval > 24 hours"
6. Dashboard shows: "High Priority - Needs Action"
7. Verify: Alert mechanism works

---

### Test Case BOT-02: 48-Hour Escalation

**Objective**: Verify auto-escalation after 48 hours  

**Test Steps**:
1. Requisition pending for 48+ hours
2. System auto-escalates to HO Executive
3. Status changes to: "Escalated_overdue"
4. Executive receives notification
5. CEO/Director receives copy of alert
6. Verify: Escalation triggers

---

### Test Case BOT-03: 72-Hour Critical Alert

**Objective**: Verify critical escalation after 72 hours  

**Test Steps**:
1. Requisition pending for 72+ hours
2. System marks as: "CRITICAL"
3. Multiple alerts sent:
   - Direct manager
   - Department head
   - CFO/Finance head
   - Executive director
4. Dashboard shows: "URGENT - Escalation Required"
5. System suggests delegation option

---

## Part 8: AUDIT TRAIL TESTING

### Test Case AUD-01: Complete Audit Trail Capture

**Objective**: Verify all actions logged with audit trail  

**Test Steps**:
1. Submit requisition
2. Each approver adds notes
3. Navigate to "Audit History"
4. Verify captured:

```
✓ Created: John Smith, 2026-04-15 10:00
  - Status: Pending
  - Timestamp: ISO format
  - User ID: john.smith

✓ Reviewed by HOD: Margaret Johnson, 2026-04-16 09:30
  - Status: Pending_HO_Approval
  - Notes: "Approved for department"
  - Timestamp: ISO format
  - User ID: margaret.johnson

✓ Reviewed by Executive: David Brown, 2026-04-16 14:00
  - Status: Pending_Accounts
  - Timestamp: ISO format
  
✓ Reviewed by Accounts: Finance Head, 2026-04-17 10:00
  - Status: Pending_Store
  - Notes: "Budget verified"
  - Timestamp: ISO format

✓ Issued: Store Keeper, 2026-04-17 15:00
  - Status: ISSUED
  - Quantity: 100 units
  - Timestamp: ISO format
```

**Verification**:
- All timestamps in ISO 8601 format
- All user actions logged
- Complete chain maintained
- Cannot edit/delete history

---

## Part 9: PERMISSION & ACCESS TESTING

### Test Case PERM-01: Role-Based Access Control

**Objective**: Verify users can only see/do appropriate actions  

**Test Steps**:

| User Role | Can Create | Can Approve | Can View | Can Edit |
|-----------|-----------|-----------|----------|----------|
| HO Staff | Requisition | NO | Own only | Own pending |
| HOD | Requisition | YES (HOD) | Dept items | Dept items |
| Executive | NO | YES (Final) | All items | Any item |
| Account Head | NO | YES (Finance) | Financial | Financial |
| Store Keeper | NO | YES (Issue) | All items | Own items |
| Regional Staff | Requisition | NO | Regional | Own pending |
| Regional Manager | NO | YES | Regional | Regional |
| District Staff | Requisition | NO | District | Own pending |
| District Officer | NO | YES | District | District |

**Test All Permissions**

---

### Test Case PERM-02: Unauthorized Access Prevention

**Objective**: Verify users cannot bypass permissions  

**Test Steps**:
1. Login as District Staff
2. Try to access HO requisition directly (via URL hack)
3. Expected: "Access Denied" or 403 error
4. Try to approve someone else's requisition
5. Expected: Button disabled or error
6. Try to view another location's data
7. Expected: Filtered out or access denied

---

## Part 10: NOTIFICATION TESTING

### Test Case NOT-01: Email Notifications

**Objective**: Verify users receive notifications at each step  

**Test Steps**:
1. Submit requisition
2. Verify: HOD receives email: "[Requisition #] Awaiting Your Approval"
3. HOD approves
4. Verify: Executive receives email: "[Requisition #] Awaiting Your Review"
5. Executive approves
6. Verify: Account Head receives email: "[Requisition #] Financial Review Needed"
7. Verify: Original requester can see status updated
8. Verify: All notifications have:
   - Clear subject
   - Approval link
   - Deadline/timeline
   - Requestor details

---

### Test Case NOT-02: Dashboard Notifications

**Objective**: Verify in-app notifications appear  

**Test Steps**:
1. Open dashboard
2. Check notification badge count
3. Click notification bell
4. Verify pending items listed
5. Click notification item
6. Verify navigates to requisition
7. Verify can approve from there

---

## Part 11: SYSTEM PERFORMANCE TESTING

### Test Case PERF-01: Bulk Requisitions

**Objective**: Test system performance with many requisitions  

**Setup**: Create 100 requisitions simultaneously across all locations

**Test**:
- Page loads with list of 100 items: <3 seconds
- Filter/search by department: <1 second
- Sort by date: <1 second
- Export to CSV: <5 seconds
- Navigate between pages: <2 seconds

---

### Test Case PERF-02: Large Attachments

**Objective**: Test requisitions with multiple attachments  

**Setup**: Create requisition with:
- 5 PDF documents
- 3 images
- 2 spreadsheets
- Total size: ~50 MB

**Test**:
- Upload completes
- All files visible
- Download successful
- No timeouts

---

## Part 12: EDGE CASES & SCENARIOS

### Test Case EDGE-01: Duplicate Requisition Submission

**Objective**: Test system handles duplicate submissions  

**Test Steps**:
1. Create requisition
2. User accidentally clicks "Submit" twice quickly
3. Verify: Only one requisition created (deduplication)
4. Verify: No duplicate entries in audit trail

---

### Test Case EDGE-02: Missing Stock at Each Level

**Objective**: Test requisition when stock unavailable  

**Test Steps**:
1. District Staff requests chemical
2. District stock insufficient
3. Verify: System escalates to Regional
4. Regional stock insufficient
5. Verify: System escalates to Central
6. Central stock sufficient
7. Verify: Approved and routed from central

---

### Test Case EDGE-03: Invalid Department Mapping

**Objective**: Test system handles incorrect department  

**Test Steps**:
1. Create requisition with invalid/unknown department
2. Verify: System shows error or assigns to default
3. Verify: Requisition can still proceed with correction

---

### Test Case EDGE-04: User on Leave During Approval

**Objective**: Test system when approver unavailable  

**Test Steps**:
1. Requisition reaches HOD
2. HOD marked as "On Leave" in system
3. Verify: System suggests backup/delegate
4. Backup can approve on HOD's behalf
5. Verify: Audit trail shows backup approver

---

## Part 13: DATA INTEGRITY TESTING

### Test Case DATA-01: Approval Trail Immutability

**Objective**: Verify audit trail cannot be modified  

**Test Steps**:
1. View approval history
2. Attempt to edit timestamp: Cannot edit ✓
3. Attempt to delete approval entry: Cannot delete ✓
4. Attempt to add retroactive entry: Cannot add ✓
5. Verify: System prevents all modifications

---

### Test Case DATA-02: Stock Inventory Consistency

**Objective**: Verify stock updates match requisitions  

**Test Steps**:
1. View inventory before requisition
2. Create and approve requisition for 100 units
3. View inventory after
4. Verify: Inventory decreased by exactly 100
5. Check audit trail
6. Verify: All inventory changes logged

---

## Testing Checklist Summary

### Pre-Testing Checklist
- [ ] Test environment ready
- [ ] Test data loaded (users, chemicals, locations)
- [ ] Database backup taken
- [ ] Email capture system ready (notifications)
- [ ] Audit trail monitoring active

### Documentation Checklist
- [ ] Pass/Fail recorded for each test
- [ ] Screenshots/logs captured for failures
- [ ] Defects logged with severity
- [ ] Edge cases documented
- [ ] Performance metrics recorded

### Post-Testing Checklist
- [ ] Summary report generated
- [ ] All critical tests passed
- [ ] High-priority issues resolved
- [ ] Regressions verified fixed
- [ ] Sign-off obtained from stakeholders

---

## Known Test Issues & Workarounds

| Issue | Workaround | Status |
|-------|-----------|--------|
| Email delivery slow | Check spam folder | Monitor |
| Dashboard lag with 1000+ items | Use filters/search | OK |
| PDF export timeout (>100MB) | Split export | Known limitation |

---

**Testing Document Complete**  
**QA Team Reference Guide**  
**April 2026**
