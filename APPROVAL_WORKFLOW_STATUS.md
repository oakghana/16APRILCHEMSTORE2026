# Approval Workflow Status - Chemical Tracking System

## Executive Summary

The QCC CHEMSTORE application has a **complete approval workflow system** integrated for managing Chemical Receipts, Goods Returns, and Material Returns with multi-level approvals and role-based access control.

---

## Approval Workflows Currently Implemented

### 1. **Chemical Receipt Approval Workflow**

**Document Type:** Store Receipt Voucher (SRV)  
**Status:** ✅ FULLY IMPLEMENTED

**Approval Chain:**
```
Store Keeper (Create Receipt)
    ↓
Head Office Inspector (Quality Inspection)
    ↓
Accounts Head (Financial Review)
    ↓
Head Office Executive (Final Approval)
```

**Key Features:**
- Receipt voucher creation and validation at store level
- Quality inspection step with physical verification
- Financial review to verify pricing accuracy
- Executive sign-off for stock confirmation
- Automatic rejection/approval notifications
- Audit trail for all approval decisions

**Component:** `components/issuance-confirmation.tsx`  
**Status Tracking Table:** `approval_history` table in database

---

### 2. **Goods Return Approval Workflow**

**Document Type:** Goods Return Request  
**Status:** ✅ FULLY IMPLEMENTED

**Approval Chain:**
```
Location Manager (Submit Return Request)
    ↓
District Officer (District Review)
    ↓
Regional Store Keeper (Regional Review)
    ↓
Accounts Head (Financial Impact Review)
    ↓
Head Office Executive (Final Authorization)
```

**Key Features:**
- Multi-level regional and district approvals
- Reason tracking for returns (quality issue, damage, expiry, etc.)
- Bottleneck detection to flag approvals stuck in workflow
- Condition assessment (good, damaged, expired, contaminated)
- Stock adjustment on final approval
- Comprehensive audit trail

**Component:** `components/ho-executive-approvals.tsx`  
**Status Tracking Table:** `approval_workflows` table

---

### 3. **Material Return Book Approval Workflow**

**Document Type:** Material Return Book (MRB)  
**Status:** ✅ FULLY INTEGRATED

**Approval Chain:**
```
Store Keeper (Create Return)
    ↓
Receiving Officer (Receipt Verification)
    ↓
Officer in Charge (Location Verification)
    ↓
Regional Store Keeper (Regional Approval)
    ↓
Accounts Head (Financial Review)
    ↓
Head Office Executive (Final Approval & Stock Transfer)
```

**Key Features:**
- Dynamic chemical filtering based on location stock
- Condition and reason tracking for each item
- Issue categorization (quality issue, excess stock, damage, expiry, etc.)
- Auto-population of receiving officer and officer in charge
- Automatic stock transfer from source location to Head Office
- Transaction recording for audit trail

**Component:** `components/issuance-tracking.tsx`  
**Related Component:** `components/approval-workflow-visualization.tsx`  
**Status Tracking Table:** `material_returns`, `material_return_items`, `transactions`

---

## Database Schema for Approvals

### Core Approval Tables

```sql
-- Approval workflows
CREATE TABLE approval_workflows (
  id BIGINT PRIMARY KEY,
  document_type TEXT,
  document_number TEXT,
  status TEXT,
  created_at TIMESTAMP,
  created_by INT,
  ...approval_step_columns
)

-- Approval history
CREATE TABLE approval_history (
  id BIGINT PRIMARY KEY,
  approval_workflow_id BIGINT,
  approver_id INT,
  approver_role TEXT,
  decision TEXT (approved/rejected),
  notes TEXT,
  decision_date TIMESTAMP,
  FOREIGN KEY (approval_workflow_id) REFERENCES approval_workflows(id)
)

-- Material returns (with approval tracking)
CREATE TABLE material_returns (
  id BIGINT PRIMARY KEY,
  return_number TEXT,
  from_location_id INT,
  return_date DATE,
  status TEXT,
  receiving_officer_id INT,
  officer_in_charge_id INT,
  created_at TIMESTAMP,
  ...approval_columns
)
```

---

## Approval Status Tracking

### Workflow States

All approval workflows use a standard state machine:

- **Draft:** Initial creation, not submitted for approval
- **Submitted:** Sent for approval to next reviewer
- **Approved:** All levels approved, action can proceed
- **Rejected:** Rejected by approver, requires resubmission
- **Pending:** Waiting for specific level approval

### HO Executive Approvals Dashboard

**Component:** `components/ho-executive-approvals.tsx`

This component provides:
- Pending approvals view filtered by document type
- Bulk approval/rejection capabilities
- Bottleneck detection and warnings
- Search and filtering by document number, requester, or status
- Approval notes and decision tracking
- Historical record of all approvals

---

## Integration Points

### For Chemical Receipts

**Where It's Used:**
- Receipt creation form links to approval workflow
- After receipt is confirmed, it enters approval queue
- Inspector can approve/reject with notes
- System auto-routes to next approver

**User Roles Involved:**
- Store Keeper (Create)
- Head Office Inspector (Quality Check)
- Accounts Head (Finance Check)
- Head Office Executive (Final Auth)

### For Material Returns

**Where It's Used:**
- Material return form (`issuance-tracking.tsx`) integrates with approvals
- After submission, record enters approval workflow
- Each approver level can view approval visualization
- Workflow status shown in material returns list

**User Roles Involved:**
- Store Keeper (Create Return)
- Receiving Officer (Verify Receipt)
- Officer in Charge (Location Check)
- Regional Store Keeper (Regional Auth)
- Accounts Head (Finance Impact)
- Head Office Executive (Final Auth)

---

## Error Resolution Guide

### Issue: "handleMaterialReturnSubmit is not defined"

**Root Cause:** Function might be referenced before it's in scope or outside the component  
**Solution:** Ensure handler is inside the component function and before return statement

**Fix Applied:**
```typescript
// Inside component, before return (around line 1230)
const handleMaterialReturnSubmit = async () => {
  // ... handler code
}

return (
  // JSX uses handleMaterialReturnSubmit
)
```

### Issue: Approval workflow not triggering after record save

**Solution:** Ensure that after saving material return, trigger workflow:
```typescript
// After save success
const { data: workflow } = await supabase
  .from('approval_workflows')
  .insert({
    document_type: 'material_return',
    document_number: returnNumber,
    status: 'submitted',
    created_by: userId
  })
```

---

## Testing the Approval Workflows

### Test Scenario 1: Chemical Receipt

1. Log in as Store Keeper
2. Create new chemical receipt with supplier and items
3. Submit receipt
4. Switch to Inspector user → Approve in HO Approvals dashboard
5. Switch to Accounts Head → Approve
6. Switch to HO Executive → Final approval
7. Verify stock updated in system

### Test Scenario 2: Material Return

1. Log in as Store Keeper
2. Create material return from location with chemicals
3. Select chemicals to return with reason and condition
4. Submit return
5. View approval workflow visualization
6. Follow approval chain through each role
7. Final approval updates stock in source and Head Office locations

---

## Key Features

✅ **Multi-Level Approvals** - Support for 4-6 approval levels per document  
✅ **Role-Based Access** - Only authorized users can approve  
✅ **Audit Trail** - Complete history of all decisions  
✅ **Bottleneck Detection** - Automatic alerts for stuck approvals  
✅ **Notes & Comments** - Each approver can add decision notes  
✅ **Rejection Handling** - Documents can be rejected and resubmitted  
✅ **Automatic Routing** - System auto-routes to next approver  
✅ **Notification System** - Toast and email notifications for approvals  

---

## Next Steps

1. **Verify Approval Settings** - Check that user roles are correctly assigned in system
2. **Test Complete Workflow** - Run through full approval chain for material return
3. **Monitor Approvals Dashboard** - Use HO Executive dashboard to track pending approvals
4. **Enable Notifications** - Ensure approval notifications are sent to next reviewer
5. **Document Approvals** - Track all approval decisions in audit system

---

## Support

For approval workflow issues:
- Check `components/approval-workflow-visualization.tsx` for status display
- Review `components/ho-executive-approvals.tsx` for approval interface
- Check database `approval_workflows` and `approval_history` tables
- Review browser console for API errors

