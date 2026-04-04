# WORKFLOW HINT SYSTEM INTEGRATION GUIDE

## Overview

The new Workflow Hint System provides standardized, location-aware approval hints for all transactions in CHEMSTORE. Every transaction now displays:

- **Who needs to act next** with their name and role
- **Approval progress** with visual indicators  
- **Full approval history** showing who already approved
- **Workflow path** displayed as a clear chain
- **Rejection details** if applicable

---

## Quick Integration Steps

### 1. Import the Components

```typescript
import { TransactionWorkflowStatus } from '@/components/transaction-workflow-status'
import { WorkflowHintDisplay } from '@/components/workflow-hint-display'
```

### 2. Determine Transaction Type & Location

```typescript
// Determine from the transaction data
const transactionType = 'requisition' // or 'restock', 'transfer', 'return'
const locationLevel = 'district' // or 'head_office', 'regional', 'zonal'

// For transfers, also specify sub-type
const subType = 'regional_to_district' // or 'regional_to_regional'
```

### 3. Add to Transaction View

```typescript
<TransactionWorkflowStatus
  transactionType="requisition"
  locationLevel="district"
  transactionId="REQ-2024-001"
  currentStatus="pending"
  currentStep={2} // Which step the transaction is at
  
  previousApprovals={[
    {
      approverName: "John Doe",
      approverRole: "District Officer",
      approvedAt: "2024-04-04 14:30"
    }
  ]}
  
  nextApproverName="Ama Osei"
  nextApproverRole="Regional Manager"
  nextApproverDueDate="2024-04-05"
  
  isRejected={false}
/>
```

---

## Usage Examples by Transaction Type

### Chemical Requisition (District)

```typescript
<TransactionWorkflowStatus
  transactionType="requisition"
  locationLevel="district"
  transactionId={requisition.id}
  currentStatus={requisition.status}
  currentStep={getDistrictRequisitionStep(requisition)}
  
  previousApprovals={requisition.approvals}
  nextApproverName={requisition.nextApprover?.name}
  nextApproverRole={requisition.nextApprover?.role}
/>
```

Expected Flow: **District Officer → District Store Keeper**

### Restock Request (from any location)

```typescript
<TransactionWorkflowStatus
  transactionType="restock"
  locationLevel="district"
  transactionId={restockRequest.id}
  currentStatus={restockRequest.status}
  currentStep={getRestockStep(restockRequest)}
  
  previousApprovals={restockRequest.approvals}
  nextApproverName={restockRequest.regionalManager?.name}
/>
```

Expected Flow: **Regional Manager → HO Executive → Source Assignment → Issue**

### Stock Transfer (Regional to District)

```typescript
<TransactionWorkflowStatus
  transactionType="transfer"
  locationLevel="regional"
  transactionId={transfer.id}
  currentStatus={transfer.status}
  currentStep={getTransferStep(transfer)}
  
  previousApprovals={transfer.approvals}
  nextApproverName={transfer.nextApprover?.name}
  subType="regional_to_district"
/>
```

Expected Flow: **RM → HO Executive → District Officer → District Store Keeper**

### Material Return (from District)

```typescript
<TransactionWorkflowStatus
  transactionType="return"
  locationLevel="district"
  transactionId={returnRequest.id}
  currentStatus={returnRequest.status}
  currentStep={getReturnStep(returnRequest)}
  
  previousApprovals={returnRequest.approvals}
  nextApproverName={returnRequest.nextApprover?.name}
  rejectionReason={returnRequest.rejectionReason}
  isRejected={returnRequest.status === 'rejected'}
/>
```

Expected Flow: **DO/ZH → Regional Manager → HO Executive → HO Store Keeper**

---

## Helper Functions

### Get Current Step

```typescript
import { getWorkflowPath } from '@/lib/workflow-routing'

function getCurrentStep(transaction: any, transactionType: string, locationLevel: string): number {
  const workflow = getWorkflowPath(transactionType, locationLevel)
  if (!workflow) return 1
  
  // Count how many statuses are completed
  let step = 1
  for (const approvalStep of workflow.path) {
    if (approvalStep.statusColumn && transaction[approvalStep.statusColumn]) {
      step++
    }
  }
  return Math.min(step, workflow.totalSteps)
}
```

### Format Approvals

```typescript
function formatApprovals(transaction: any): ApprovalDetail[] {
  return [
    transaction.district_officer_approval && {
      approverName: transaction.district_officer_name,
      approverRole: "District Officer",
      approvedAt: formatDate(transaction.district_officer_approved_at),
      notes: transaction.district_officer_remarks
    },
    // ... continue for each approval column
  ].filter(Boolean)
}
```

---

## Display in Different Contexts

### In Transaction List/Cards

```typescript
<Card>
  <CardHeader>
    <CardTitle>Requisition {requisition.id}</CardTitle>
    <CardDescription>
      <WorkflowHintDisplay
        transactionType="requisition"
        currentStatus={requisition.status}
        currentStep={3}
        totalSteps={5}
        nextApprover={{
          name: requisition.nextApprover?.name,
          role: requisition.nextApprover?.role
        }}
        workflowPath={["DO", "DSK", "HOD", "Executive", "Accounts"]}
      />
    </CardDescription>
  </CardHeader>
</Card>
```

### In Detail/View Page

```typescript
<Tabs>
  <TabsList>
    <TabsTrigger>Details</TabsTrigger>
    <TabsTrigger>Workflow Status</TabsTrigger>
    <TabsTrigger>Approvals</TabsTrigger>
  </TabsList>
  
  <TabsContent value="Workflow Status">
    <TransactionWorkflowStatus
      transactionType={transaction.type}
      locationLevel={transaction.location_level}
      transactionId={transaction.id}
      currentStatus={transaction.status}
      currentStep={getStep(transaction)}
      // ... other props
    />
  </TabsContent>
</Tabs>
```

### In Approval Dashboard

```typescript
// Show what action is needed
{pendingApprovals.map(approval => (
  <div key={approval.id}>
    <TransactionWorkflowStatus
      transactionType={approval.type}
      locationLevel={approval.location_level}
      transactionId={approval.transaction_id}
      currentStatus={approval.status}
      currentStep={approval.current_step}
      nextApproverName={currentUser.name}
      nextApproverRole={currentUser.role}
    />
    
    <ApprovalActionButtons
      onApprove={() => handleApprove(approval.id)}
      onReject={() => setRejectionReason(true)}
    />
  </div>
))}
```

---

## Styling

All components use shadcn/ui and Tailwind CSS:

- **Alert Boxes**: Colored based on status (green=complete, amber=pending, red=rejected)
- **Progress Bars**: Visual indication of workflow completion
- **Badges**: Step counter and status indicators
- **Cards**: Organized sections for approvals and workflow details

Colors are automatically applied based on transaction state, no custom styling needed.

---

## Workflow Types Reference

| Type | Abbreviation | Use Case |
|------|------|----------|
| `requisition` | REQ | Chemical requests |
| `restock` | RST | Stock replenishment |
| `transfer` | TRN | Inter-location transfers |
| `return` | RET | Returns of defective items |

## Location Levels Reference

| Level | Scope | Example |
|-------|-------|---------|
| `head_office` | HO location only | HO staff requisitions |
| `regional` | Regional + districts | Regional office requests |
| `district` | District location | District officer requests |
| `zonal` | Zonal office | Zonal staff requests |

---

## Next Steps

1. Add `TransactionWorkflowStatus` to all transaction detail pages
2. Add `WorkflowHintDisplay` to transaction list cards
3. Update approval dashboards to show workflow hints
4. Test each workflow type with sample data
5. Train users on interpreting workflow hints

