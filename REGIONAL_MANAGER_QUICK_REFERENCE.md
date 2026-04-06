# Regional Manager Operations - Quick Reference

## Dashboard Access

### Regional Manager Tabs
1. **Notifications** - Broadcasts and system notifications
2. **Stock & Inventory Analytics** - View stock across all locations in region
3. **Confirmations** - Batch inspection confirmations
4. **Approval Workflow** - ✅ **MAIN APPROVAL TAB** (same as HO Executive)
5. **Requisitions Management** - View/manage requisitions  
6. **Stock Transfers** - Regional stock transfer requests
7. **Restock Requests** - Restock request management

---

## Approval Workflow (Line 654-663, 997-1004)

### How Regional Manager Approves
1. Navigate to **Approval Workflow** tab
2. View pending `regional_requisition` type requests
3. Review chemical details, quantities, and requirements
4. Click **Approve** or **Reject**
5. PDF generates automatically with approval stamp
6. Status changes from `pending` → `regional_approved`
7. Regional Store Keeper can now issue chemicals

### Approval Component
- **Component**: `HOExecutiveApprovals` (line 1002)
- **Same as**: Head Office Executive workflow
- **Features**:
  - Quantity modification before approval
  - PDF download button
  - Approval history
  - Rejection reason capture
  - Batch approval option

---

## PDF Generation for Regional Approvals

### Automatic PDF Creation
- PDF generated when RM approval submitted
- Includes: RM name, approval timestamp, status
- Contains all requisition details with regional context

### Manual PDF Download
- Click **Download PDF** button in approval workflow
- File saved as: `QC-REQ-XXXXX-regional-approval.pdf`
- Contains: Full requisition + all approvals to date

---

## Requisition Status Flow (Regional)

```
┌─────────────────────────────────────┐
│  Staff Creates Regional Requisition │
│        Status: pending              │
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│  Regional Manager Reviews & Approves│
│    Sets status: regional_approved   │
│  Recorded: regional_manager_id      │
│  Timestamp: regional_manager_approved_at
└──────────────┬──────────────────────┘
               │
               ▼
┌─────────────────────────────────────┐
│  Regional Store Keeper Issues       │
│    Sets status: issued              │
│  Chemicals released to staff        │
└─────────────────────────────────────┘
```

---

## Key Database Fields

| Field | Purpose |
|-------|---------|
| `regional_manager_id` | Which RM approved |
| `regional_manager_approval` | 'approved' or 'rejected' |
| `regional_manager_approved_at` | When RM approved |
| `status` | Current workflow state (regional_approved) |
| `request_type` | Must be 'regional_requisition' |

---

## Workflow Equivalence

### Regional Manager = Head Office Executive

| Aspect | Regional Manager | HO Executive |
|--------|------------------|--------------|
| **Approval Component** | HOExecutiveApprovals | HOExecutiveApprovals |
| **PDF Generation** | ✅ Yes | ✅ Yes |
| **Status Field** | regional_manager_approval | executive_approval |
| **Timestamp Field** | regional_manager_approved_at | executive_approved_at |
| **Location Scope** | Their Region | Head Office |

---

## Troubleshooting

### Regional Manager not seeing requisitions?
- Verify user role is "Regional Manager"
- Check requisition has `request_type: 'regional_requisition'` (not 'district_requisition')
- Confirm staff location is linked to RM's region

### PDF not downloading?
- Ensure browser allows PDF downloads
- Check browser console for errors
- Verify `generateRequisitionPDF()` loaded in network tab

### Status not changing to regional_approved?
- Check `/api/requisitions/approve` endpoint response
- Verify RM has necessary permissions
- Confirm database write succeeded

---

## API Endpoints Used

### Fetch Pending Requisitions
```
GET /api/requisitions/fetch?userId=<RM_ID>&role=Regional Manager
```
Returns: All pending regional_requisition requests

### Submit Approval
```
POST /api/requisitions/approve
Body: {
  requisition_id: number,
  approve: boolean,
  remarks?: string
}
```
Sets: regional_manager_approval, regional_manager_approved_at, status

### Generate PDF
```javascript
const { generateRequisitionPDF } = await import('@/lib/pdf-generator')
const pdf = generateRequisitionPDF(requisition_data)
pdf.save('QC-REQ-00001.pdf')
```

---

## Production Status: ✅ LIVE

All Regional Manager workflows are fully operational and production-ready.
