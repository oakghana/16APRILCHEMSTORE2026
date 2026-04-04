/**
 * WORKFLOW ROUTING SYSTEM - UPDATED SPECIFICATION
 * 
 * Determines the approval path for each transaction type based on:
 * - Location hierarchy (HO/Regional/District/Zonal)
 * - User role
 * - Transaction type
 * 
 * 4 DIGITIZED APPROVAL WORKFLOWS AS SPECIFIED:
 * 1. Chemical Requisition & Issuance (HO/Regional/District/Zonal flows)
 * 2. Material Return Approval (Regional/District returns)
 * 3. Inter-Location Stock Transfer (Regional→District, Regional→Regional)
 * 4. Restock Requests (Fast Track)
 */

export type WorkflowType = 'requisition' | 'restock' | 'transfer' | 'return'
export type LocationLevel = 'head_office' | 'regional' | 'district' | 'zonal'

export interface WorkflowStep {
  step: number
  role: string
  description: string
  statusColumn?: string
}

export interface WorkflowPath {
  type: WorkflowType
  locationLevel: LocationLevel
  path: WorkflowStep[]
  totalSteps: number
  flowName: string
}

/**
 * WORKFLOW 1: CHEMICAL REQUISITION/ISSUANCE
 * (Three location-based approval branches)
 */

export const REQUISITION_WORKFLOWS = {
  // Head Office workflow: Requester → HOD → HO Executive → Accounts Head → HO Store Keeper
  head_office: {
    type: 'requisition' as const,
    locationLevel: 'head_office' as const,
    flowName: 'HO Staff Requisition',
    path: [
      { step: 1, role: 'Requester (HO Staff)', description: 'Create requisition', statusColumn: 'created' },
      { step: 2, role: 'Head of Department (HOD)', description: 'Review & approve budget', statusColumn: 'hod_approval' },
      { step: 3, role: 'HO Executive', description: 'Final authority approval', statusColumn: 'executive_approval' },
      { step: 4, role: 'Accounts Head', description: 'Financial verification & budget code', statusColumn: 'account_head_approval' },
      { step: 5, role: 'HO Store Keeper', description: 'Issue chemicals from HO store', statusColumn: 'issued' }
    ],
    totalSteps: 5
  },

  // Regional workflow: Requester → Regional Manager → Regional Store Keeper
  regional: {
    type: 'requisition' as const,
    locationLevel: 'regional' as const,
    flowName: 'Regional Staff Requisition',
    path: [
      { step: 1, role: 'Requester (Regional Staff)', description: 'Create requisition', statusColumn: 'created' },
      { step: 2, role: 'Regional Manager', description: 'Approve stock release', statusColumn: 'regional_manager_approval' },
      { step: 3, role: 'Regional Store Keeper', description: 'Issue from regional store', statusColumn: 'issued' }
    ],
    totalSteps: 3
  },

  // District workflow: District Officer → District Store Keeper (Fast Track - no SK at this location)
  district: {
    type: 'requisition' as const,
    locationLevel: 'district' as const,
    flowName: 'District Requisition (Fast Track)',
    path: [
      { step: 1, role: 'District Officer', description: 'Create & approve requisition', statusColumn: 'created' },
      { step: 2, role: 'Issuance', description: 'Issue from district store', statusColumn: 'issued' }
    ],
    totalSteps: 2
  },

  // Zonal workflow: Zonal Head → Issuance (Fast Track - no SK at this location)
  zonal: {
    type: 'requisition' as const,
    locationLevel: 'zonal' as const,
    flowName: 'Zonal Requisition (Fast Track)',
    path: [
      { step: 1, role: 'Zonal Head', description: 'Create & approve requisition', statusColumn: 'created' },
      { step: 2, role: 'Issuance', description: 'Issue from zonal store', statusColumn: 'issued' }
    ],
    totalSteps: 2
  }
}

/**
 * WORKFLOW 2: RESTOCK REQUESTS (Fast Track)
 * Approval & Execution Flow:
 * Regional Manager (auto-assigned) → HO Executive → Head Office central store keeper → Issue/Dispatch
 */

export const RESTOCK_REQUEST_WORKFLOW: WorkflowPath = {
  type: 'restock' as const,
  locationLevel: 'district' as const,
  flowName: 'Restock Request (Fast Track)',
  path: [
    { step: 1, role: 'Requester (District/Zonal Officer)', description: 'Create restock request for low inventory', statusColumn: 'created' },
    { step: 2, role: 'Regional Manager (Auto-Assigned)', description: 'Review availability & approve', statusColumn: 'regional_status' },
    { step: 3, role: 'HO Executive', description: 'Validate source & approve', statusColumn: 'ho_status' },
    { step: 4, role: 'HO Central Store Keeper', description: 'Assign source location & prepare', statusColumn: 'source_assigned' },
    { step: 5, role: 'Store Keeper', description: 'Issue/Dispatch chemicals to requesting location', statusColumn: 'issued' }
  ],
  totalSteps: 5
}

/**
 * WORKFLOW 3: MATERIAL RETURN APPROVAL
 * (Two location-based approval branches)
 */

export const RETURN_WORKFLOWS = {
  // Regional Returns: Regional Manager → HO Executive
  // Items held separately for supplier return or resale
  regional: {
    type: 'return' as const,
    locationLevel: 'regional' as const,
    flowName: 'Regional Material Return',
    path: [
      { step: 1, role: 'Regional Manager', description: 'Identify & initiate defective/damaged stock return', statusColumn: 'initiated' },
      { step: 2, role: 'HO Executive', description: 'Review & authorize return disposition', statusColumn: 'hoe_approved' },
      { step: 3, role: 'HO Store Keeper', description: 'Receive items (held separately - NOT added to stock)', statusColumn: 'received' }
    ],
    totalSteps: 3
  },

  // District Returns: District Officer/Zonal Head → Regional Manager → HO Executive
  // Items held for supplier return or resale
  district: {
    type: 'return' as const,
    locationLevel: 'district' as const,
    flowName: 'District/Zonal Material Return',
    path: [
      { step: 1, role: 'District Officer / Zonal Head', description: 'Identify defective/damaged stock at location', statusColumn: 'initiated' },
      { step: 2, role: 'Regional Manager', description: 'Review & approve return from their region', statusColumn: 'rm_approved' },
      { step: 3, role: 'HO Executive', description: 'Authorize return & disposition', statusColumn: 'hoe_approved' },
      { step: 4, role: 'HO Store Keeper', description: 'Receive items (held for supplier/resale - NOT added to stock)', statusColumn: 'received' }
    ],
    totalSteps: 4
  }
}

/**
 * WORKFLOW 4: INTER-LOCATION STOCK TRANSFER
 * (Two transfer scenarios between regions and districts)
 */

export const TRANSFER_WORKFLOWS = {
  // Regional → District Transfer
  // Regional Manager → HO Executive → District Officer → District Store Keeper
  regional_to_district: {
    type: 'transfer' as const,
    flowName: 'Regional → District Transfer',
    path: [
      { step: 1, role: 'Sending Regional Manager', description: 'Initiate transfer from regional to district stock', statusColumn: 'initiated' },
      { step: 2, role: 'HO Executive', description: 'Validate inventory & approve inter-location movement', statusColumn: 'hoe_approved' },
      { step: 3, role: 'Receiving District Officer', description: 'Confirm receipt at district location', statusColumn: 'do_received' },
      { step: 4, role: 'District Store Keeper', description: 'Confirm & update local inventory', statusColumn: 'completed' }
    ],
    totalSteps: 4
  },

  // Regional → Regional Transfer
  // Sending Regional Manager → HO Executive → Receiving Regional Manager
  regional_to_regional: {
    type: 'transfer' as const,
    flowName: 'Regional → Regional Transfer',
    path: [
      { step: 1, role: 'Sending Regional Manager', description: 'Initiate transfer to another region', statusColumn: 'initiated' },
      { step: 2, role: 'HO Executive', description: 'Validate inventory & approve inter-regional movement', statusColumn: 'hoe_approved' },
      { step: 3, role: 'Receiving Regional Manager', description: 'Confirm receipt at receiving region (notification)', statusColumn: 'received' },
      { step: 4, role: 'Regional Store Keeper', description: 'Update regional inventory', statusColumn: 'completed' }
    ],
    totalSteps: 4
  }
}

/**
 * Get the workflow path for a transaction
 */
export function getWorkflowPath(
  transactionType: WorkflowType,
  locationLevel: LocationLevel,
  subType?: string
): WorkflowPath | null {
  switch (transactionType) {
    case 'requisition':
      return REQUISITION_WORKFLOWS[locationLevel as 'head_office' | 'regional' | 'district' | 'zonal'] || null

    case 'restock':
      return RESTOCK_REQUEST_WORKFLOW

    case 'return':
      return RETURN_WORKFLOWS[locationLevel as 'regional' | 'district'] || null

    case 'transfer':
      if (subType === 'regional_to_district') {
        return TRANSFER_WORKFLOWS.regional_to_district as any
      } else if (subType === 'regional_to_regional') {
        return TRANSFER_WORKFLOWS.regional_to_regional as any
      }
      return null

    default:
      return null
  }
}

/**
 * Get next approver role in workflow
 */
export function getNextApproverRole(
  workflow: WorkflowPath,
  currentStep: number
): string | null {
  if (currentStep < workflow.totalSteps) {
    return workflow.path[currentStep]?.role || null
  }
  return null
}

/**
 * Get workflow path as string array (for display)
 */
export function getWorkflowPathDisplay(workflow: WorkflowPath): string[] {
  return workflow.path.map(step => step.role)
}

/**
 * Calculate progress percentage
 */
export function getWorkflowProgress(currentStep: number, totalSteps: number): number {
  return Math.round((currentStep / totalSteps) * 100)
}

/**
 * Determine next approver details based on current status
 */
export interface ApproverDetails {
  name: string
  role: string
  dueDate?: string
}

export function getNextApproverDetails(
  workflow: WorkflowPath,
  currentStep: number,
  approverName?: string
): ApproverDetails | null {
  if (currentStep >= workflow.totalSteps) {
    return null // Workflow complete
  }

  const nextStep = workflow.path[currentStep]
  if (!nextStep) return null

  return {
    name: approverName || 'Pending',
    role: nextStep.role,
    dueDate: undefined // Can be populated from data
  }
}

/**
 * Get workflow description
 */
export function getWorkflowDescription(workflow: WorkflowPath | null): string {
  if (!workflow) return 'Unknown workflow'
  return workflow.flowName
}

/**
 * Helper: Determine transaction type based on table/object
 */
export function determineTransactionType(obj: any): WorkflowType {
  if (obj.table === 'stock_restock_requests') return 'restock'
  if (obj.table === 'goods_return_requests') return 'return'
  if (obj.table === 'stock_transfer_requests') return 'transfer'
  if (obj.table === 'chemical_requisitions') return 'requisition'
  return 'requisition'
}

/**
 * Helper: Determine location level from location data
 */
export function determineLocationLevel(location: any): LocationLevel {
  const type = location?.type?.toLowerCase() || ''
  if (type.includes('head') || type.includes('hq')) return 'head_office'
  if (type.includes('regional')) return 'regional'
  if (type.includes('zonal')) return 'zonal'
  if (type.includes('district')) return 'district'
  return 'district' // default
}

