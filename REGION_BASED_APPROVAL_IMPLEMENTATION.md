# REGION-BASED REQUEST APPROVAL SYSTEM - COMPLETE IMPLEMENTATION

## Overview

This system enforces automatic region-based routing for all requests, ensuring that District and Zonal officers' requests automatically route to their Regional Manager without manual intervention.

---

## Core Principles

### 1. **One Region Per District/Zone**
- Every District office must be linked to exactly one Region
- Every Zonal office must be linked to exactly one Region
- Validation prevents misconfiguration

### 2. **One Regional Manager Per Region**
- Each Region must have exactly one active Regional Manager assigned
- The system enforces this through validation
- Request cannot proceed without a valid RM

### 3. **Automatic Routing**
- No manual assignment needed
- System automatically determines Regional Manager based on location hierarchy
- District/Zonal officers' requests automatically route to their region's RM

---

## System Components

### 1. **region-approval-system.ts**

Core utility library providing:

#### `getRegionConfigForLocation(locationId)`
- Fetches region configuration for any location
- Validates location-to-region link exists
- Confirms Regional Manager is assigned
- Returns complete region config or error

**Usage:**
```typescript
const regionConfig = await getRegionConfigForLocation(districtLocationId)
if (regionConfig?.is_active) {
  console.log('RM:', regionConfig.regional_manager_name)
}
```

#### `shouldRouteToRegionalManager(requesterRole, locationLevel)`
- Determines if request should route to RM
- Checks requester role (District Officer, Zonal Head, etc.)
- Checks location level (District, Zonal)
- Returns boolean

**Usage:**
```typescript
const needsRMApproval = shouldRouteToRegionalManager(
  userRole,
  userLocationLevel
)
```

#### `autoAssignRegionalManager(requesterId, locationId)`
- Automatically assigns RM to a request
- Called during request creation
- Returns assigned RM ID or error

**Usage:**
```typescript
const result = await autoAssignRegionalManager(userId, locationId)
if (result.success) {
  const rmId = result.regional_manager_id
}
```

#### `validateRegionConfiguration()`
- Validates entire region configuration
- Checks all districts/zones linked to regions
- Checks all regions have RMs assigned
- Returns validation report

**Usage:**
```typescript
const validation = await validateRegionConfiguration()
if (!validation.is_valid) {
  console.log('Issues:', validation.issues)
}
```

### 2. **request-creation-with-routing.ts**

Request creation utility with automatic region routing:

#### `createRequestWithRegionalRouting(options)`
- Creates requisition/restock/transfer/return requests
- Automatically assigns Regional Manager based on location
- Ensures routing rules are enforced
- Returns request ID and routing info

**Parameters:**
```typescript
{
  transactionType: 'requisition' | 'restock' | 'transfer' | 'return',
  requesterId: number,
  requestingLocationId: number,
  details: {
    chemical_id?: number,
    quantity?: number,
    reason?: string,
    // ... transaction-specific fields
  }
}
```

**Returns:**
```typescript
{
  success: boolean,
  request_id?: number,
  regional_manager_id?: number,
  error?: string,
  routingInfo?: {
    routed_to_rm: boolean,
    region_name: string,
    rm_name: string
  }
}
```

**Example:**
```typescript
const result = await createRequestWithRegionalRouting({
  transactionType: 'restock',
  requesterId: districtOfficerId,
  requestingLocationId: districtId,
  details: {
    chemical_id: 42,
    quantity: 10,
    unit: 'liters',
    reason: 'Low stock'
  }
})

// Result:
// - Request created with ID
// - Automatically routed to Ashanti Regional Manager
// - RM sees it in their approval queue
```

#### `getWorkflowHintData(requestId, transactionType)`
- Fetches complete workflow status for display
- Builds approval timeline with all approvals
- Determines next approver
- Returns data formatted for WorkflowHintDisplay component

**Returns:**
```typescript
{
  transactionId: string,
  transactionType: string,
  currentStatus: string,
  currentStep: number,
  totalSteps: number,
  flowName: string,
  nextApprover?: {
    name: string,
    role: string,
    dueDate?: string
  },
  previousApprovals: Array<{
    approverName: string,
    approverRole: string,
    approvedAt: string,
    notes?: string
  }>,
  workflowPath: string[],
  rejectionReason?: string,
  isRejected: boolean
}
```

### 3. **workflow-hint-display.tsx**

React component displaying workflow status on every transaction:

#### Props:
- `transactionId` - Unique transaction identifier
- `transactionType` - Type of transaction
- `locationLevel` - HO/Regional/District/Zonal
- `currentStatus` - Current approval status
- `currentStep` - Which step in workflow
- `totalSteps` - Total steps in workflow
- `flowName` - Human-readable workflow name
- `nextApprover` - Who needs to act next
- `previousApprovals` - Timeline of who approved
- `workflowPath` - Complete approval chain
- `rejectionReason` - If rejected, why
- `isRejected` - Whether request was rejected

#### Display Features:
- ⏳ **Next Approver Alert** - Highlights who must act next
- 📊 **Progress Bar** - Visual indicator of completion
- ✓ **Previous Approvals** - Timeline with names and dates
- 🔴 **Rejection Reason** - If request was rejected
- 📋 **Workflow Path** - Complete approval chain visualization

---

## Integration Guide

### In Requisition/Request Creation Pages

```typescript
import { createRequestWithRegionalRouting } from '@/lib/request-creation-with-routing'

async function submitRequest(formData) {
  const result = await createRequestWithRegionalRouting({
    transactionType: 'restock',
    requesterId: user.id,
    requestingLocationId: user.location_id,
    details: {
      chemical_id: formData.chemical_id,
      quantity: formData.quantity,
      reason: formData.reason
    }
  })

  if (result.success) {
    // Show success with routing info
    console.log(`Request ${result.request_id} routed to ${result.routingInfo?.rm_name}`)
  } else {
    // Show error
    console.error(result.error)
  }
}
```

### In Transaction Detail/View Pages

```typescript
import { getWorkflowHintData } from '@/lib/request-creation-with-routing'
import { WorkflowHintDisplay } from '@/components/workflow-hint-display'

export async function RequestDetailPage({ params }) {
  const hintData = await getWorkflowHintData(
    params.requestId,
    'restock'
  )

  return (
    <div>
      <h1>Request Details</h1>
      
      {/* Display workflow status at top */}
      {hintData && <WorkflowHintDisplay {...hintData} />}

      {/* Rest of request details below */}
    </div>
  )
}
```

### In Approval Dashboards

```typescript
import { getWorkflowHintData } from '@/lib/request-creation-with-routing'
import { WorkflowHintDisplay } from '@/components/workflow-hint-display'

export function RequestsList({ requests }) {
  return (
    <div className="space-y-4">
      {requests.map(req => (
        <div key={req.id} className="border rounded-lg p-4">
          {/* Get workflow status for this request */}
          <WorkflowHintForRequest requestId={req.id} type={req.type} />
          
          {/* Rest of request card */}
        </div>
      ))}
    </div>
  )
}

function WorkflowHintForRequest({ requestId, type }) {
  const [hintData, setHintData] = useState(null)

  useEffect(() => {
    getWorkflowHintData(requestId, type).then(setHintData)
  }, [requestId, type])

  return hintData ? <WorkflowHintDisplay {...hintData} /> : null
}
```

---

## Validation & Enforcement

### During Request Creation

The system validates:
1. Requester location is linked to a region ✓
2. Region has an assigned Regional Manager ✓
3. Regional Manager is active and not deactivated ✓
4. Region configuration is valid ✓

**If validation fails:** Request creation is blocked with clear error message

### Configuration Validation

Run periodic validation:

```typescript
import { validateRegionConfiguration } from '@/lib/region-approval-system'

const validation = await validateRegionConfiguration()

if (!validation.is_valid) {
  console.log('Configuration Issues:')
  validation.issues.forEach(issue => console.log('- ', issue))
  
  console.log('Summary:', {
    total_regions: validation.summary.total_regions,
    regions_with_rm: validation.summary.regions_with_rm,
    regions_without_rm: validation.summary.regions_without_rm,
    districts_without_region: validation.summary.districts_without_region
  })
}
```

---

## Example Workflow: District Officer Creates Restock Request

### Step 1: Officer submits request
```
Offinso District Officer (Nana Akoto) → Creates Restock Request
```

### Step 2: System auto-assigns Regional Manager
```typescript
const result = await createRequestWithRegionalRouting({
  transactionType: 'restock',
  requesterId: nanaAkotoId,
  requestingLocationId: offinsoDistrictId,
  details: { chemical_id: 42, quantity: 10, reason: 'Low stock' }
})

// System determines:
// 1. Nana Akoto is "District Officer"
// 2. Offinso is in Ashanti Region
// 3. Ashanti Region has Regional Manager: OWURAKO
// Result: Request assigned to OWURAKO's queue
```

### Step 3: Request shows in RM's Approvals tab
```
Regional Manager sees in "Workflow Approval Requests":
  - GLYPHOSATE 480 SL - 2L
  - Status: Pending Regional Manager Approval
  - From: Offinso District (Nana Akoto)
```

### Step 4: WorkflowHintDisplay shows next approver
```
⏳ Next Approver Alert: OWURAKO (Regional Manager)
📊 Progress: 20% (Step 1 of 5)
📋 Chain: DO → RM → HO Executive → Store Keeper → Issue
```

### Step 5: RM Approves
```
OWURAKO approves → Request moves to HO Executive queue
```

---

## Error Handling & Messages

### Configuration Issues

**No Region Linked:**
```
Error: Location "Offinso District" is not linked to any region
Action: Admin must link Offinso to Ashanti Region in qcc_locations
```

**No Regional Manager:**
```
Error: Region "Ashanti" has no active Regional Manager assigned
Action: Admin must assign Regional Manager to Ashanti region
```

**Invalid RM:**
```
Error: Regional Manager for Ashanti region is deactivated
Action: Activate RM user or assign new Regional Manager
```

### Request Creation

All errors are caught and returned in response:
```typescript
if (!result.success) {
  toast.error(result.error) // Show user-friendly message
  console.error(result.error) // Log for debugging
}
```

---

## Database Tables Used

- `qcc_locations` - Location info with region_id link
- `qcc_regions` - Region info
- `qcc_users` - User info with region_id and role
- `user_roles` - User roles (Regional Manager, etc.)
- `stock_restock_requests` - Restock requests with regional_manager_id
- `request_and_approval_workflow` - General workflow requests
- `stock_transfer_requests` - Stock transfer requests
- `goods_return_requests` - Return requests

---

## API Endpoints Used

- `GET /qcc_locations` - Get location details with region
- `GET /qcc_regions` - Get region details
- `GET /qcc_users` - Get user details with role
- `POST /stock_restock_requests` - Create restock with auto-routing
- `GET /request_and_approval_workflow` - Get workflow requests

---

## Testing Checklist

- [ ] District officer creates restock request → auto-routed to RM
- [ ] Zonal head creates request → auto-routed to region's RM
- [ ] Regional staff creates request → routes to their RM
- [ ] HO staff creates request → doesn't route to RM
- [ ] Request appears in RM's approval queue within seconds
- [ ] WorkflowHintDisplay shows correct next approver
- [ ] Previous approvals shown with timestamps
- [ ] Rejection reasons displayed clearly
- [ ] Validation catches missing region link
- [ ] Validation catches missing Regional Manager
- [ ] Error messages are user-friendly

---

## Summary

This system ensures:
✅ Automatic Regional Manager assignment based on location  
✅ No manual routing or approver selection needed  
✅ Clear visibility of approval status on every transaction  
✅ Enforcement of region configuration rules  
✅ Complete audit trail with timestamps  
✅ User-friendly error messages for configuration issues  

All requests are automatically routed, removing the need for manual intervention and ensuring consistent, reliable approval workflows!
