/**
 * Approval Workflow Definitions based on Location Type
 * Dynamically determines the approval steps based on user's location (HO, Regional, or District)
 */

export interface WorkflowStep {
  stepNumber: number
  title: string
  description: string
  role: string
  isAccountsPath?: boolean
}

export type LocationType = 'HO' | 'Regional' | 'District'

/**
 * Get the approval workflow steps based on location type and department
 * @param locationType - User's location type (HO, Regional, District)
 * @param department - User's department (checks if it's Accounts)
 * @returns Array of workflow steps specific to that location
 */
// Roles that bypass HOD and go directly to HO Executive
const STORE_KEEPER_ROLES = [
  'head office central stores keeper',
  'head office central store keeper',
  'ho central store keeper',
  'ho central stores keeper',
]

export function isStoreKeeperRole(role?: string): boolean {
  return STORE_KEEPER_ROLES.includes((role || '').toLowerCase())
}

export function getApprovalWorkflow(locationType: LocationType, department?: string, role?: string): WorkflowStep[] {
  // Store keepers and Accounts dept both bypass HOD — they go directly to HO Executive
  const isAccountsDept = department?.toLowerCase().includes('account') || isStoreKeeperRole(role)

  if (locationType === 'HO') {
    if (isAccountsDept) {
      // HO Accounts Department - skips HOD, goes directly to Executive
      return [
        {
          stepNumber: 1,
          title: 'You submit',
          description: 'Requisition created with status "Pending"',
          role: 'Requester',
        },
        {
          stepNumber: 2,
          title: 'HO Executive',
          description: 'Reviews and approves before Account Head',
          role: 'Executive',
        },
        {
          stepNumber: 3,
          title: 'HO Account Head',
          description: 'Final financial authorization',
          role: 'Account Head',
        },
        {
          stepNumber: 4,
          title: 'HO Central Store Keeper',
          description: 'Issues stock after all approvals',
          role: 'Store Keeper',
        },
      ]
    } else {
      // HO Non-Accounts Department - full approval chain
      return [
        {
          stepNumber: 1,
          title: 'You submit',
          description: 'Requisition created with status "Pending"',
          role: 'Requester',
        },
        {
          stepNumber: 2,
          title: 'HO Head of Department',
          description: 'HOD reviews and approves before Executive',
          role: 'HOD',
        },
        {
          stepNumber: 3,
          title: 'HO Executive',
          description: 'Reviews after HOD signs off',
          role: 'Executive',
        },
        {
          stepNumber: 4,
          title: 'HO Account Head',
          description: 'Final financial authorization',
          role: 'Account Head',
        },
        {
          stepNumber: 5,
          title: 'HO Central Store Keeper',
          description: 'Issues stock after all approvals',
          role: 'Store Keeper',
        },
      ]
    }
  }

  if (locationType === 'Regional') {
    // Regional Location - Regional Manager approval only
    return [
      {
        stepNumber: 1,
        title: 'You submit',
        description: 'Requisition created with status "Pending"',
        role: 'Requester',
      },
      {
        stepNumber: 2,
        title: 'Regional Manager',
        description: 'Reviews and approves at regional level',
        role: 'Regional Manager',
      },
      {
        stepNumber: 3,
        title: 'Regional Store Keeper',
        description: 'Issues stock after approval',
        role: 'Regional Store Keeper',
      },
    ]
  }

  if (locationType === 'District') {
    // District Location - District Officer approval only
    return [
      {
        stepNumber: 1,
        title: 'You submit',
        description: 'Requisition created with status "Pending"',
        role: 'Requester',
      },
      {
        stepNumber: 2,
        title: 'District Officer',
        description: 'Reviews and approves at district level',
        role: 'District Officer',
      },
      {
        stepNumber: 3,
        title: 'District Store Keeper',
        description: 'Issues stock after approval',
        role: 'District Store Keeper',
      },
    ]
  }

  // Fallback to HO Non-Accounts if location type not recognized
  return [
    {
      stepNumber: 1,
      title: 'You submit',
      description: 'Requisition created with status "Pending"',
      role: 'Requester',
    },
    {
      stepNumber: 2,
      title: 'HO Head of Department',
      description: 'HOD reviews and approves before Executive',
      role: 'HOD',
    },
    {
      stepNumber: 3,
      title: 'HO Executive',
      description: 'Reviews after HOD signs off',
      role: 'Executive',
    },
    {
      stepNumber: 4,
      title: 'HO Account Head',
      description: 'Final financial authorization',
      role: 'Account Head',
    },
    {
      stepNumber: 5,
      title: 'HO Central Store Keeper',
      description: 'Issues stock after all approvals',
      role: 'Store Keeper',
    },
  ]
}

/**
 * Get workflow summary based on location type
 */
export function getWorkflowSummary(locationType: LocationType, department?: string, role?: string): string {
  const isAccountsDeptOrSK = department?.toLowerCase().includes('account') || isStoreKeeperRole(role)

  if (locationType === 'Regional') {
    return 'Regional approval workflow'
  }
  if (locationType === 'District') {
    return 'District approval workflow'
  }
  if (isAccountsDeptOrSK) {
    return 'HO direct-to-Executive workflow (no HOD step)'
  }
  return 'HO standard approval workflow'
}
