# CHEMSTORE End-to-End Validation Execution Plan
**Date**: April 4, 2026
**Status**: Active Execution
**Phase**: Comprehensive Testing & Error Resolution

---

## Executive Summary
This document outlines the comprehensive validation plan for CHEMSTORE application to ensure all workflows, CRUD operations, approvals, and system functionalities operate according to approved design and business requirements.

---

## Phase 1: Error Identification & Resolution

### 1.1 System-Level Error Audit
- [ ] TypeScript compilation check - No build errors
- [ ] Runtime console errors - None in browser
- [ ] API endpoint validation - All endpoints respond correctly
- [ ] Database connectivity - Supabase connection active
- [ ] RLS policies - Properly configured and enforced
- [ ] Component rendering - No crashes or undefined references

### 1.2 Critical API Endpoints to Validate
```
POST /api/requisitions/submit       - Create new requisition
POST /api/requisitions/approve      - Approve requisition
POST /api/requisitions/reject       - Reject requisition
POST /api/requisitions/fetch        - Get requisition details
GET  /api/requisitions/list         - List all requisitions

POST /api/transfers/create          - Create stock transfer
POST /api/transfers/approve         - Approve transfer
POST /api/transfers/confirm         - Confirm receipt

POST /api/issuance/save             - Save issuance record
POST /api/issuance/confirm          - Confirm issuance
POST /api/issuance/list             - Get issuance records

POST /api/inspections/create        - Create inspection
POST /api/inspections/update        - Update inspection rates
POST /api/inspections/approve       - Approve inspection

GET  /api/broadcasts/get            - Get notifications
POST /api/chemicals/add             - Add chemical
POST /api/chemicals/deactivate      - Soft-delete chemical
```

### 1.3 Known Issues to Address
- [ ] Confirm all error handling returns correct HTTP status codes
- [ ] Verify try-catch blocks capture and log errors appropriately
- [ ] Check for unhandled promise rejections
- [ ] Validate error messages are user-friendly
- [ ] Ensure no sensitive data in error responses

---

## Phase 2: CRUD Operations Validation

### 2.1 Chemical Management
- **Create**: Add new chemical via form
  - Input validation ✓
  - Database persistence ✓
  - List refresh ✓
  
- **Read**: Retrieve chemicals with filters
  - Active chemicals only ✓
  - Search/filter working ✓
  - Pagination functional ✓

- **Update**: Modify chemical properties
  - Fields update correctly ✓
  - Validation applied ✓
  - Audit trail recorded ✓

- **Delete (Soft)**: Deactivate chemical
  - Marked as deleted, not removed ✓
  - Can be reactivated ✓
  - Excluded from lists ✓

### 2.2 Requisition Management
- **Create**: Draft requisition
  - All fields captured ✓
  - Status: "draft" ✓
  - ID generated ✓

- **Read**: Fetch by ID
  - All fields populated ✓
  - Related data loaded ✓
  - Permissions checked ✓

- **Update**: Modify quantities/details
  - Changes persist ✓
  - No duplicate entries ✓
  - Validation applied ✓

- **Delete (Soft)**: Cancel requisition
  - Status: "cancelled" ✓
  - Original data preserved ✓
  - Audit logged ✓

### 2.3 Issuance Management
- **Create**: Record chemical issuance
  - Timestamp created ✓
  - Stock updated ✓
  - Audit entry created ✓

- **Read**: Retrieve issuance records
  - Filtering by location/staff ✓
  - Date range filtering ✓
  - Complete details returned ✓

- **Update**: Confirmation status
  - Status: "confirmed" ✓
  - Stock transactions created ✓
  - Cannot be modified after ✓

- **Delete (Soft)**: Void issuance
  - Stock reversed ✓
  - Status: "voided" ✓
  - Audit preserved ✓

### 2.4 Batch/Inspection Management
- **Create**: New inspection
  - Status: "pending" ✓
  - Audit entry created ✓
  - All items added ✓

- **Read**: Get inspection with relationships
  - Complete data returned ✓
  - Related records accessible ✓
  - Approval history shown ✓

- **Update**: Add inspection rates
  - Rates saved ✓
  - Calculations verified ✓
  - Validation applied ✓

- **Delete (Soft)**: Cancel inspection
  - Status: "cancelled" ✓
  - Data preserved ✓
  - History intact ✓

---

## Phase 3: Module Workflow Testing

### 3.1 Application Core Module
1. **Login Flow**
   - Authenticate user ✓
   - Assign correct role ✓
   - Display role-based dashboard ✓
   - Session maintained ✓

2. **Dashboard**
   - All widgets load ✓
   - Stats accurate ✓
   - Recent activities correct ✓
   - No timeouts ✓

3. **Navigation**
   - All menu items accessible ✓
   - Breadcrumbs working ✓
   - Back buttons functional ✓
   - State preserved ✓

### 3.2 Transfer Module
1. **Create Transfer**
   - Select source location ✓
   - Select destination ✓
   - Add chemicals/quantities ✓
   - Status: "pending" ✓

2. **Approval Chain**
   - Location officer approves ✓
   - Regional manager approves ✓
   - HO executive final approval ✓
   - Notifications sent ✓

3. **Completion**
   - Confirm receipt ✓
   - Stock updated at both locations ✓
   - Transactions created ✓

4. **Cancellation**
   - Mark as "cancelled" ✓
   - Stock remains at source ✓

### 3.3 Requisition Module
1. **District Requisition Flow**
   - Create by staff ✓
   - District Officer approves ✓
   - Zonal Officer approves ✓
   - Regional Manager approves ✓
   - HO Executive approves ✓
   - HO Central SK issues ✓

2. **Regional Requisition Flow**
   - Create by staff ✓
   - Regional Manager approves ✓
   - HO Executive approves ✓
   - HO Central SK issues ✓

3. **HO Requisition Flow**
   - Create by staff ✓
   - HOD approves ✓
   - HO Executive approves ✓
   - Account Head approves ✓
   - HO Central SK issues ✓

### 3.4 Batch Management Module
1. **Batch Creation**
   - Receive batch ✓
   - Capture data ✓
   - Generate ID ✓
   - Link to transactions ✓

2. **Batch Inspection**
   - Initiate inspection ✓
   - QA inspects items ✓
   - Enter rates ✓
   - Document issues ✓

3. **Batch Approval**
   - Review inspection ✓
   - Mark approved/rejected ✓
   - Update stock (if approved) ✓

---

## Phase 4: Confirmation & Approval Processes

### 4.1 Confirmation Dialogs
- [ ] "Confirm" triggers dialog correctly
- [ ] "Yet to Confirm" badge shows count
- [ ] "Pending Approval" indicates current step
- [ ] Dialog displays accurate data
- [ ] Action buttons (Confirm/Cancel/Reject) work
- [ ] All required information visible

### 4.2 Approval Hierarchy
- [ ] District Officer: District-level only
- [ ] Zonal Officer: Zone-level only
- [ ] Regional Manager: Regional-level only
- [ ] HO Executive: All levels visible
- [ ] Account Head: Financial approvals only
- [ ] Permission enforcement: 403 Forbidden on unauthorized access

### 4.3 Approval Flow Conditions

**Initiation Stage**
- Only authorized staff can submit ✓
- All required fields validated ✓
- Submit button enabled for staff only ✓

**Review Stage**
- Approver sees all details ✓
- Can add remarks ✓
- Can reject with reason ✓

**Confirmation Stage**
- Confirmed items cannot be edited ✓
- Dialog shows all approvers' decisions ✓

**Final Approval Stage**
- Only final approver can issue ✓
- Issue marks requisition complete ✓

---

## Phase 5: PDF Generation & Documentation

### 5.1 Requisition PDF
- [ ] Generates without errors
- [ ] Contains: Document type, number, items, approvals, location, requester
- [ ] Professional formatting
- [ ] All text readable
- [ ] Proper page breaks

### 5.2 Transfer PDF
- [ ] Generates successfully
- [ ] Contains: From/To locations, items, dates, approvals
- [ ] Signature blocks present
- [ ] Audit trail included

### 5.3 Issuance PDF
- [ ] Generates for confirmation
- [ ] Contains: Recipient, chemicals, date, signatures, transaction ID
- [ ] Professional appearance

### 5.4 Batch Inspection PDF
- [ ] Generates for inspection record
- [ ] Contains: Batch number, chemicals, rates, assessment, signatures
- [ ] Complete data included

---

## Phase 6: Approval & Authorization Controls

### 6.1 Role-Based Access Control (RBAC)

**District Officer**
- [ ] Create district requisitions
- [ ] Approve district requisitions only
- [ ] Cannot approve regional/HO
- [ ] View district data only
- [ ] No admin access

**Zonal Officer**
- [ ] Approve zone requisitions
- [ ] Cannot create requisitions
- [ ] Cannot approve outside zone
- [ ] View zone data only
- [ ] No role modifications

**Regional Manager**
- [ ] Approve regional requisitions
- [ ] View all regional data
- [ ] Cannot approve district/HO
- [ ] No finance access
- [ ] Can reassign pending items

**HO Executive**
- [ ] Approve all levels
- [ ] View all requisitions
- [ ] Reassign pending items
- [ ] Generate reports
- [ ] Cannot process financial approvals

**HO Account Head**
- [ ] Approve financial aspects
- [ ] View financial data
- [ ] Cannot approve operational workflows
- [ ] Generate financial reports
- [ ] No role modifications

**HO Central Stores Keeper**
- [ ] Issue chemicals
- [ ] View all stock levels
- [ ] Manage stock transfers
- [ ] Cannot approve requisitions
- [ ] No finance access

**Admin**
- [ ] Full system access
- [ ] Modify all roles
- [ ] View all data
- [ ] Generate system reports
- [ ] Manage user accounts

### 6.2 Approval Escalation
- [ ] District → Zonal → Regional → HO (auto-routing)
- [ ] Regional → HO Executive → Account Head (notifications)
- [ ] HO Requisitions → HOD → Executive → Account Head → SK
- [ ] Bottleneck detection alerts
- [ ] Rejection notifications to requester

### 6.3 Permission Checks
- [ ] Create: Staff only
- [ ] Read: Location-based + admins see all
- [ ] Update: Creator (draft) or approvers only
- [ ] Delete: Soft-delete only, authorized roles

---

## Phase 7: Chemical Usage Flow & Conditions

### 7.1 Chemical Availability Determination

A chemical can be used ONLY when ALL conditions are met:

1. **Chemical Status**
   - [ ] not deactivated (is_deactivated = false)

2. **Stock Availability**
   - [ ] available_quantity > 0

3. **Batch Approval**
   - [ ] batch status = "approved"

4. **Requisition Approved**
   - [ ] requisition status = "approved"

5. **Issuance Not Confirmed**
   - [ ] issuance status != "confirmed"

6. **No Usage Restrictions**
   - [ ] usage_restricted = false

7. **Expiration Valid**
   - [ ] expiration_date > NOW()

8. **Staff Authorization**
   - [ ] user location matches chemical location

### 7.2 Usage Workflow (Happy Path)

1. **Batch Received**
   - Status: "received"
   - Chemical available for inspection

2. **Batch Approved**
   - QA inspection completed
   - Status: "approved"
   - Chemical now available for requisition

3. **Requisition Created**
   - Staff creates requisition
   - Status: "draft"

4. **Requisition Approved**
   - All approval levels completed
   - Status: "approved"
   - All conditions 1-7 validated

5. **Issuance Processing**
   - Staff issues chemical
   - Status: "pending_confirmation"
   - Stock: available_quantity reduced

6. **Issuance Confirmed**
   - Receipt confirmed
   - Status: "confirmed"
   - Transaction finalized
   - Cannot be modified

### 7.3 Error Path Testing

- [ ] Deactivated chemical not shown in forms
- [ ] Insufficient quantity shows error
- [ ] Batch not approved prevents issuance
- [ ] Requisition not approved prevents issuance
- [ ] Expired chemical not available
- [ ] Staff cannot access other locations
- [ ] Usage restricted shows special approval requirement

---

## Phase 8: Approval Flow Conditions (Per Stage)

### 8.1 Initiation Stage

**Preconditions**
- [ ] User is authenticated
- [ ] User has "Staff" role
- [ ] User account not suspended
- [ ] Chemical not deactivated

**Actions**
- [ ] Select chemical(s)
- [ ] Enter quantity requested
- [ ] Select delivery location
- [ ] Add reason/remarks
- [ ] Submit requisition

**Validation**
- [ ] All required fields filled
- [ ] Quantity > 0
- [ ] Quantity <= available
- [ ] Location valid

**System Response**
- [ ] Requisition created with ID
- [ ] Status: "draft"
- [ ] Notification sent to next approver
- [ ] Broadcast message created

### 8.2 Review Stage

**Preconditions**
- [ ] Requisition status: "submitted" or "in_review"
- [ ] User is authorized approver
- [ ] User role matches approval level

**Actions Available**
- [ ] View all requisition details
- [ ] Review chemical requests
- [ ] Add approval remarks
- [ ] Request additional information
- [ ] Approve requisition
- [ ] Reject with reason

**Validation**
- [ ] Remarks field optional
- [ ] Rejection reason required if rejecting
- [ ] Can view but not edit quantities
- [ ] Can view approval history

**System Response**
- **If Approved**
  - [ ] Move to next approval level
  - [ ] Send notification to next approver
  - [ ] Update audit trail

- **If Rejected**
  - [ ] Return to draft status
  - [ ] Send notification to requester
  - [ ] Include rejection reason
  - [ ] Allow resubmission

### 8.3 Confirmation Stage

**Preconditions**
- [ ] Requisition status: "approved"
- [ ] All approvals completed
- [ ] Chemical available for issuance

**Actions Available**
- [ ] View confirmation dialog
- [ ] Review all approvals
- [ ] See "Yet to Confirm" badge
- [ ] Confirm issuance
- [ ] Generate receipt/PDF

**Validation**
- [ ] Confirmed items marked as read-only
- [ ] Cannot modify quantities
- [ ] Cannot edit chemical selection
- [ ] Cannot change delivery location

**System Response**
- [ ] Issuance status: "confirmed"
- [ ] Transaction finalized
- [ ] Stock updated
- [ ] Audit record created
- [ ] Receipt generated

### 8.4 Final Approval Stage (Issuance)

**Preconditions**
- [ ] User is HO Central SK or equivalent
- [ ] Requisition status: "approved"
- [ ] All prior approvals completed
- [ ] Chemical in stock

**Actions Available**
- [ ] Issue chemicals
- [ ] Confirm issuance
- [ ] Generate PDF receipt
- [ ] Close transaction

**Validation**
- [ ] Issue quantity <= available quantity
- [ ] Stock levels verified
- [ ] Expiration date checked
- [ ] All approvals confirmed

**System Response**
- [ ] Issuance processed
- [ ] Requisition status: "issued"
- [ ] Stock: available_quantity reduced
- [ ] Transaction created
- [ ] Receipt generated
- [ ] Workflow complete

---

## Validation Testing Checklist

### ✅ Pre-Testing Setup
- [ ] Environment variables configured
- [ ] Database connected and schema verified
- [ ] All dependencies installed
- [ ] Application running without errors
- [ ] Admin user account available
- [ ] Test data seeded (users, chemicals, locations)

### ✅ Test Execution
- [ ] Phase 1: Error audit completed
- [ ] Phase 2: CRUD operations validated
- [ ] Phase 3: Module workflows tested
- [ ] Phase 4: Confirmations & approvals verified
- [ ] Phase 5: PDFs generated and validated
- [ ] Phase 6: RBAC and authorization tested
- [ ] Phase 7: Chemical usage flow validated
- [ ] Phase 8: All approval stages tested

### ✅ Post-Testing
- [ ] All issues documented
- [ ] No regressions introduced
- [ ] Performance acceptable
- [ ] Security checks passed
- [ ] Audit trails complete
- [ ] Report generated

---

## Sign-Off

**Validation Status**: _________
**Date Completed**: _________
**Issues Resolved**: _________ / _________
**Pass Rate**: _________%

