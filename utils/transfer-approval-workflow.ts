/**
 * Transfer and Material Return Approval Workflows
 * 
 * CORRECT WORKFLOWS (per user specification):
 * 
 * DISTRICT LEVEL:
 * - District Officer/Zonal Officer initiates request
 * - Escalates to Regional Manager (of requesting officer's region)
 * - If Material Returns involved → Further escalates to Head Office Executive
 * 
 * REGIONAL LEVEL:
 * - Regional Manager initiates
 * - Moves to Head Office Executive for approval
 * - Head Office Central Stores Keeper issues the approved quantity
 * - Receiving Regional Store Keeper takes over regional handling
 * - If Inter-Regional Transfer → Consult the other Regional Manager for their input
 * - Both Regional Managers + their Regional Store Keepers handle the execution
 */

export interface TransferApprovalStep {
  stepNumber: number
  title: string
  description: string
  role: string
  isConsultation?: boolean // For inter-regional transfers, RM consultation
  isMaterialReturn?: boolean // Triggers HO Executive escalation
}

export type TransferType = 'inter_transfer' | 'material_return' | 'inter_regional_transfer'
export type InitiatorLevel = 'district' | 'regional'

/**
 * Get the approval workflow for district-level transfers/returns
 * District Officer/Zonal Officer → Regional Manager → HO Executive (if material return)
 */
export function getDistrictTransferApprovalFlow(
  isMaterialReturn: boolean = false
): TransferApprovalStep[] {
  const steps: TransferApprovalStep[] = [
    {
      stepNumber: 1,
      title: 'You submit',
      description: 'Transfer/Return request initiated',
      role: 'District Officer / Zonal Officer',
    },
    {
      stepNumber: 2,
      title: 'Regional Manager',
      description: 'Reviews request from the requesting officer\'s region',
      role: 'Regional Manager',
    },
  ]

  // Add HO Executive step if material return
  if (isMaterialReturn) {
    steps.push({
      stepNumber: 3,
      title: 'Head Office Executive',
      description: 'Final approval for material returns',
      role: 'Head Office Executive',
    })
  }

  return steps
}

/**
 * Get the approval workflow for regional-level transfers
 * Regional Manager → HO Executive → HO Central Stores Keeper → Regional Store Keeper
 */
export function getRegionalTransferApprovalFlow(
  isInterRegionalTransfer: boolean = false
): TransferApprovalStep[] {
  const steps: TransferApprovalStep[] = [
    {
      stepNumber: 1,
      title: 'You submit',
      description: 'Regional transfer/return initiated',
      role: 'Regional Manager',
    },
    {
      stepNumber: 2,
      title: 'Head Office Executive',
      description: 'Approves the regional transfer/return',
      role: 'Head Office Executive',
    },
    {
      stepNumber: 3,
      title: 'Head Office Central Stores Keeper',
      description: 'Issues the approved quantity to the receiving region',
      role: 'Head Office Central Stores Keeper',
    },
  ]

  if (isInterRegionalTransfer) {
    steps.push({
      stepNumber: 4,
      title: 'Other Regional Manager (Consultation)',
      description: 'Consulted for input on receiving region capacity/preferences',
      role: 'Regional Manager (Receiving Region)',
      isConsultation: true,
    },
    {
      stepNumber: 5,
      title: 'Both Regional Managers + Store Keepers',
      description: 'Execute the inter-regional transfer together',
      role: 'Regional Manager & Regional Store Keeper (Both Regions)',
    })
  } else {
    steps.push({
      stepNumber: 4,
      title: 'Regional Store Keeper',
      description: 'Receives and handles the issued stock within the region',
      role: 'Regional Store Keeper',
    })
  }

  return steps
}

/**
 * Determine the next approver based on transfer type, level, and current status
 */
export function getNextApproverForTransfer(
  currentStatus: string,
  transferType: TransferType,
  initiatorLevel: InitiatorLevel,
  isInterRegionalTransfer: boolean = false,
  isMaterialReturn: boolean = false
): string | null {
  // District level transfers
  if (initiatorLevel === 'district') {
    if (currentStatus === 'pending') {
      return 'Regional Manager'
    }
    if (currentStatus === 'regional_approved' && isMaterialReturn) {
      return 'Head Office Executive'
    }
    if (currentStatus === 'ho_approved' || currentStatus === 'approved') {
      return 'District Officer' // For execution/issuance
    }
    return null
  }

  // Regional level transfers
  if (initiatorLevel === 'regional') {
    if (currentStatus === 'pending') {
      return 'Head Office Executive'
    }
    if (currentStatus === 'ho_approved') {
      return 'Head Office Central Stores Keeper'
    }
    if (currentStatus === 'issued_to_region' && isInterRegionalTransfer) {
      return 'Regional Manager' // Other RM for consultation
    }
    if (currentStatus === 'issued_to_region' || currentStatus === 'rm_consulted') {
      return isInterRegionalTransfer
        ? 'Regional Manager & Regional Store Keeper'
        : 'Regional Store Keeper'
    }
    return null
  }

  return null
}

/**
 * Check if the current user can approve at this stage
 */
export function canApproveTransferAtStatus(
  userRole: string,
  currentStatus: string,
  transferType: TransferType,
  initiatorLevel: InitiatorLevel,
  isInterRegionalTransfer: boolean = false,
  isMaterialReturn: boolean = false
): boolean {
  const nextApprover = getNextApproverForTransfer(
    currentStatus,
    transferType,
    initiatorLevel,
    isInterRegionalTransfer,
    isMaterialReturn
  )

  if (!nextApprover) return false
  if (userRole === 'Admin') return true

  // Handle role matching including multi-role scenarios
  return nextApprover
    .split(' & ')
    .map(r => r.trim())
    .some(role => userRole === role)
}

/**
 * Get the status after approval by a role in transfer workflow
 */
export function getTransferStatusAfterApproval(
  approverRole: string,
  initiatorLevel: InitiatorLevel
): string {
  if (initiatorLevel === 'district') {
    if (approverRole === 'Regional Manager') return 'regional_approved'
    if (approverRole === 'Head Office Executive') return 'ho_approved'
    if (approverRole === 'District Officer') return 'executed'
  }

  if (initiatorLevel === 'regional') {
    if (approverRole === 'Head Office Executive') return 'ho_approved'
    if (approverRole === 'Head Office Central Stores Keeper') return 'issued_to_region'
    if (approverRole.includes('Regional Manager')) return 'rm_consulted'
    if (approverRole.includes('Regional Store Keeper')) return 'received'
    if (approverRole.includes('Store Keeper')) return 'executed'
  }

  return 'approved'
}

/**
 * Get workflow summary for display
 */
export function getTransferWorkflowSummary(
  initiatorLevel: InitiatorLevel,
  isInterRegionalTransfer: boolean = false,
  isMaterialReturn: boolean = false
): string {
  if (initiatorLevel === 'district') {
    if (isMaterialReturn) {
      return 'District Officer → Regional Manager → HO Executive'
    }
    return 'District Officer → Regional Manager'
  }

  if (initiatorLevel === 'regional') {
    if (isInterRegionalTransfer) {
      return 'Regional Manager → HO Executive → Head Office Central Stores Keeper → Other Regional Manager (consult) → Both RMs & SKs execute'
    }
    return 'Regional Manager → HO Executive → Head Office Central Stores Keeper → Regional Store Keeper'
  }

  return 'Unknown workflow'
}

/**
 * Validate if a transfer request is properly configured
 */
export function validateTransferRequest(
  fromLocation: { type: string; region_id?: number } | null,
  toLocation: { type: string; region_id?: number } | null,
  transferType: TransferType
): { valid: boolean; error?: string } {
  if (!fromLocation || !toLocation) {
    return { valid: false, error: 'Both locations must be selected' }
  }

  // Validate inter-regional transfer
  if (transferType === 'inter_regional_transfer') {
    if (fromLocation.type !== 'region' || toLocation.type !== 'region') {
      return { valid: false, error: 'Inter-regional transfer requires both locations to be regions' }
    }
    if (fromLocation.region_id === toLocation.region_id) {
      return { valid: false, error: 'Cannot transfer to the same region' }
    }
  }

  return { valid: true }
}
