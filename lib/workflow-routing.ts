/**
 * WORKFLOW ROUTING SYSTEM
 * 
 * Determines the approval path for each transaction type based on:
 * - Location hierarchy (HO/Regional/District)
 * - User role
 * - Transaction type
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
}

/**
 * WORKFLOW 1: CHEMICAL REQUISITION/ISSUANCE
 */

export const REQUISITION_WORKFLOWS = {
  // Head Office workflow: HOD → Exec → Accounts Head → HO Store Keeper
  head_office: {
    type: 'requisition' as const,
    locationLevel: 'head_office' as const,
    path: [
      { step: 1, role: 'Requester (HO Staff)', description: 'Create requisition', statusColumn: 'created' },
      { step: 2, role: 'Head of Department', description: 'Review & approve budget', statusColumn: 'hod_approval' },
      { step: 3, role: 'HO Executive', description: 'Final authority approval', statusColumn: 'executive_approval' },
      { step: 4, role: 'Accounts Head', description: 'Financial verification', statusColumn: 'account_head_approval' },
      { step: 5, role: 'HO Store Keeper', description: 'Issue from HO store', statusColumn: 'issued' }
    ],
    totalSteps: 5
  },

  // Regional workflow: Regional Manager → Regional Store Keeper
  regional: {
    type: 'requisition' as const,
    locationLevel: 'regional' as const,
    path: [
      { step: 1, role: 'Requester (Regional Staff)', description: 'Create requisition', statusColumn: 'created' },
      { step: 2, role: 'Regional Manager', description: 'Approve stock release', statusColumn: 'regional_manager_approval' },
      { step: 3, role: 'Regional Store Keeper', description: 'Issue from regional store', statusColumn: 'issued' }
    ],
    totalSteps: 3
  },

  // District workflow: District Officer → District Store Keeper
  district: {
    type: 'requisition' as const,
    locationLevel: 'district' as const,
    path: [
      { step: 1, role: 'District Officer', description: 'Create & approve requisition', statusColumn: 'created' },
      { step: 2, role: 'District Store Keeper', description: 'Issue from district store', statusColumn: 'issued' }
    ],
    totalSteps: 2
  }
}

/**
 * WORKFLOW 2: RESTOCK REQUESTS
 */

export const RESTOCK_REQUEST_WORKFLOW = {
  type: 'restock' as const,
  locationLevel: 'district' as const, // Can be from district or zonal
  path: [
    { step: 1, role: 'Requester (District/Zonal Officer)', description: 'Create restock request', statusColumn: 'created' },
    { step: 2, role: 'Regional Manager', description: 'Validate availability & approve', statusColumn: 'regional_status' },
    { step: 3, role: 'HO Executive', description: 'Source validation', statusColumn: 'ho_status' },
    { step: 4, role: 'Source Assignment', description: 'Assign fulfilling location', statusColumn: 'status' },
    { step: 5, role: 'Store Keeper', description: 'Issue chemicals to requester', statusColumn: 'issued' }
  ],
  totalSteps: 5
}

/**
 * WORKFLOW 3: MATERIAL RETURNS
 */

export const RETURN_WORKFLOWS = {
  // Regional returns: RM → HO Executive
  regional: {
    type: 'return' as const,
    locationLevel: 'regional' as const,
    path: [
      { step: 1, role: 'Regional Manager', description: 'Identify defective stock', statusColumn: 'initiated' },
      { step: 2, role: 'HO Executive', description: 'Authorize return & disposition', statusColumn: 'hoe_approved' },
      { step: 3, role: 'HO Store Keeper', description: 'Receive items (held separately)', statusColumn: 'received' }
    ],
    totalSteps: 3
  },

  // District returns: DO/ZH → RM → HO Executive
  district: {
    type: 'return' as const,
    locationLevel: 'district' as const,
    path: [
      { step: 1, role: 'District Officer/Zonal Head', description: 'Identify defective stock', statusColumn: 'initiated' },
      { step: 2, role: 'Regional Manager', description: 'Review & approve return', statusColumn: 'rm_approved' },
      { step: 3, role: 'HO Executive', description: 'Authorize return & disposition', statusColumn: 'hoe_approved' },
      { step: 4, role: 'HO Store Keeper', description: 'Receive items (held separately)', statusColumn: 'received' }
    ],
    totalSteps: 4
  }
}

/**
 * WORKFLOW 4: INTER-LOCATION TRANSFERS
 */

export const TRANSFER_WORKFLOWS = {
  // Regional → District: RM → HOE → DO → DSK
  regional_to_district: {
    type: 'transfer' as const,
    path: [
      { step: 1, role: 'Sending Regional Manager', description: 'Initiate transfer', statusColumn: 'initiated' },
      { step: 2, role: 'HO Executive', description: 'Validate & approve movement', statusColumn: 'hoe_approved' },
      { step: 3, role: 'Receiving District Officer', description: 'Confirm receipt', statusColumn: 'do_received' },
      { step: 4, role: 'Receiving District Store Keeper', description: 'Update local inventory', statusColumn: 'completed' }
    ],
    totalSteps: 4
  },

  // Regional → Regional: Sending RM → HOE
  regional_to_regional: {
    type: 'transfer' as const,
    path: [
      { step: 1, role: 'Sending Regional Manager', description: 'Initiate transfer', statusColumn: 'initiated' },
      { step: 2, role: 'HO Executive', description: 'Validate & approve movement', statusColumn: 'hoe_approved' },
      { step: 3, role: 'Receiving Regional Manager', description: 'Confirm receipt', statusColumn: 'received' },
      { step: 4, role: 'Receiving Regional Store Keeper', description: 'Update regional inventory', statusColumn: 'completed' }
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
      return REQUISITION_WORKFLOWS[locationLevel as 'head_office' | 'regional' | 'district'] || null

    case 'restock':
      return RESTOCK_REQUEST_WORKFLOW

    case 'return':
      return RETURN_WORKFLOWS[locationLevel as 'regional' | 'district'] || null

    case 'transfer':
      if (subType === 'regional_to_district') {
        return TRANSFER_WORKFLOWS.regional_to_district
      } else if (subType === 'regional_to_regional') {
        return TRANSFER_WORKFLOWS.regional_to_regional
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
export function getWorkflowDescription(
  transactionType: WorkflowType,
  locationLevel: LocationLevel
): string {
  const descriptions: Record<WorkflowType, Record<string, string>> = {
    requisition: {
      head_office: 'Head Office Staff Requisition: HOD → Executive → Accounts → Store Keeper',
      regional: 'Regional Staff Requisition: Regional Manager → Regional Store Keeper',
      district: 'District Requisition: District Officer → District Store Keeper (Local)',
      zonal: 'Zonal Staff Requisition: Regional Manager → Regional Store Keeper'
    },
    restock: {
      head_office: 'Restock Request: RM → HO Executive → Source Assignment',
      regional: 'Restock Request: RM → HO Executive → Source Assignment',
      district: 'Restock Request: RM → HO Executive → Source Assignment',
      zonal: 'Restock Request: RM → HO Executive → Source Assignment'
    },
    transfer: {
      head_office: 'Inter-location Transfer',
      regional: 'Inter-location Transfer',
      district: 'Inter-location Transfer',
      zonal: 'Inter-location Transfer'
    },
    return: {
      head_office: 'Material Return: HO Executive',
      regional: 'Regional Material Return: RM → HO Executive',
      district: 'District Material Return: DO/ZH → RM → HO Executive',
      zonal: 'Zonal Material Return: ZH → RM → HO Executive'
    }
  }

  return descriptions[transactionType]?.[locationLevel] || 'Unknown workflow'
}
