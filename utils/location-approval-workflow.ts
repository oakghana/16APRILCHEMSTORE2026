/**
 * Approval Workflow Definitions based on Location Type
 * Updated to include Zonal Officer in the approval chain
 * 
 * NEW WORKFLOW (per spec):
 * - District: Staff → HOD → Zonal Officer → Regional Manager → HO Executive → HO Central SK (issues)
 * - Regional: Staff → HOD → Regional Manager → HO Executive → HO Central SK (issues)
 * - HO: Staff → HOD → HO Executive → HO Account Head → HO Central SK (issues)
 * 
 * NOTE: District Store Keeper role has been removed. District Officer now handles
 * all district-level approvals AND issuance.
 */

export interface WorkflowStep {
  stepNumber: number
  title: string
  description: string
  role: string
  isAccountsPath?: boolean
  isZonalStep?: boolean
}

export type LocationType = 'HO' | 'Regional' | 'District'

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

/**
 * Get the approval workflow steps based on location type and department
 * @param locationType - User's location type (HO, Regional, District)
 * @param department - User's department (checks if it's Accounts)
 * @param role - User's role
 * @param hasZone - Whether the district is part of a zone (affects workflow)
 * @returns Array of workflow steps specific to that location
 */
export function getApprovalWorkflow(
  locationType: LocationType, 
  department?: string, 
  role?: string,
  hasZone: boolean = true // Default to true since zones are now mandatory per spec
): WorkflowStep[] {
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
          role: 'Head Office Executive',
        },
        {
          stepNumber: 3,
          title: 'HO Account Head',
          description: 'Final financial authorization',
          role: 'Head Office Account Head',
        },
        {
          stepNumber: 4,
          title: 'HO Central Store Keeper',
          description: 'Issues stock after all approvals',
          role: 'Head Office Central Stores Keeper',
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
          role: 'Head Office Head of Department',
        },
        {
          stepNumber: 3,
          title: 'HO Executive',
          description: 'Reviews after HOD signs off',
          role: 'Head Office Executive',
        },
        {
          stepNumber: 4,
          title: 'HO Account Head',
          description: 'Final financial authorization',
          role: 'Head Office Account Head',
        },
        {
          stepNumber: 5,
          title: 'HO Central Store Keeper',
          description: 'Issues stock after all approvals',
          role: 'Head Office Central Stores Keeper',
        },
      ]
    }
  }

  if (locationType === 'Regional') {
    // Regional Location - Regional Manager → HO Executive → HO Central SK (issues)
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
        title: 'HO Executive',
        description: 'Final approval at Head Office',
        role: 'Head Office Executive',
      },
      {
        stepNumber: 4,
        title: 'HO Central Store Keeper',
        description: 'Issues stock after all approvals',
        role: 'Head Office Central Stores Keeper',
      },
    ]
  }

  if (locationType === 'District') {
    // District Location - NEW WORKFLOW with Zonal Officer
    // Staff → HOD → Zonal Officer → Regional Manager → HO Executive → HO Central SK (issues)
    // Note: District Officer now handles issuance at district level (DSK role removed)
    
    if (hasZone) {
      // District is part of a zone - includes Zonal Officer step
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
          title: 'Zonal Officer',
          description: 'Reviews zone-level requests before regional approval',
          role: 'Zonal Officer',
          isZonalStep: true,
        },
        {
          stepNumber: 4,
          title: 'Regional Manager',
          description: 'Approves after zonal review',
          role: 'Regional Manager',
        },
        {
          stepNumber: 5,
          title: 'HO Executive',
          description: 'Final approval at Head Office',
          role: 'Head Office Executive',
        },
        {
          stepNumber: 6,
          title: 'HO Central Store Keeper',
          description: 'Issues stock after all approvals',
          role: 'Head Office Central Stores Keeper',
        },
      ]
    } else {
      // District not in a zone (legacy - should be rare after zone implementation)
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
          title: 'Regional Manager',
          description: 'Approves at regional level',
          role: 'Regional Manager',
        },
        {
          stepNumber: 4,
          title: 'HO Executive',
          description: 'Final approval at Head Office',
          role: 'Head Office Executive',
        },
        {
          stepNumber: 5,
          title: 'HO Central Store Keeper',
          description: 'Issues stock after all approvals',
          role: 'Head Office Central Stores Keeper',
        },
      ]
    }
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
      role: 'Head Office Head of Department',
    },
    {
      stepNumber: 3,
      title: 'HO Executive',
      description: 'Reviews after HOD signs off',
      role: 'Head Office Executive',
    },
    {
      stepNumber: 4,
      title: 'HO Account Head',
      description: 'Final financial authorization',
      role: 'Head Office Account Head',
    },
    {
      stepNumber: 5,
      title: 'HO Central Store Keeper',
      description: 'Issues stock after all approvals',
      role: 'Head Office Central Stores Keeper',
    },
  ]
}

/**
 * Get workflow summary based on location type
 */
export function getWorkflowSummary(locationType: LocationType, department?: string, role?: string, hasZone: boolean = true): string {
  const isAccountsDeptOrSK = department?.toLowerCase().includes('account') || isStoreKeeperRole(role)

  if (locationType === 'Regional') {
    return 'Regional → HO Executive → HO Central SK'
  }
  if (locationType === 'District') {
    if (hasZone) {
      return 'District → Zonal → Regional → HO Executive → HO Central SK'
    }
    return 'District → Regional → HO Executive → HO Central SK'
  }
  if (isAccountsDeptOrSK) {
    return 'HO Executive → HO Account Head → HO Central SK (bypasses HOD)'
  }
  return 'HO HOD → HO Executive → HO Account Head → HO Central SK'
}

/**
 * Get the next approver role based on current status and location type
 */
export function getNextApproverRole(
  currentStatus: string, 
  locationType: LocationType, 
  hasZone: boolean = true
): string | null {
  const statusToRoleMap: Record<LocationType, Record<string, string | null>> = {
    'District': hasZone ? {
      'pending': 'District Officer',
      'district_approved': 'Zonal Officer',
      'zonal_approved': 'Regional Manager',
      'regional_approved': 'Head Office Executive',
      'ho_approved': 'Head Office Central Stores Keeper',
      'issued': null,
    } : {
      'pending': 'District Officer',
      'district_approved': 'Regional Manager',
      'regional_approved': 'Head Office Executive',
      'ho_approved': 'Head Office Central Stores Keeper',
      'issued': null,
    },
    'Regional': {
      'pending': 'Regional Manager',
      'regional_approved': 'Head Office Executive',
      'ho_approved': 'Head Office Central Stores Keeper',
      'issued': null,
    },
    'HO': {
      'pending': 'Head Office Head of Department',
      'hod_approved': 'Head Office Executive',
      'ho_approved': 'Head Office Account Head',
      'account_approved': 'Head Office Central Stores Keeper',
      'issued': null,
    },
  }

  return statusToRoleMap[locationType]?.[currentStatus] || null
}

/**
 * Check if a role can approve at a given status
 */
export function canApproveAtStatus(
  roleName: string,
  currentStatus: string,
  locationType: LocationType,
  hasZone: boolean = true
): boolean {
  const nextRole = getNextApproverRole(currentStatus, locationType, hasZone)
  if (!nextRole) return false
  
  // Admin can always approve
  if (roleName === 'Admin') return true
  
  return roleName === nextRole
}

/**
 * Get the status after approval by a role
 */
export function getStatusAfterApproval(
  approverRole: string,
  locationType: LocationType,
  hasZone: boolean = true
): string {
  const roleToStatusMap: Record<string, string> = {
    'District Officer': 'district_approved',
    'Zonal Officer': 'zonal_approved',
    'Regional Manager': 'regional_approved',
    'Head Office Head of Department': 'hod_approved',
    'Head Office Executive': 'ho_approved',
    'Head Office Account Head': 'account_approved',
    'Head Office Central Stores Keeper': 'issued',
  }

  return roleToStatusMap[approverRole] || 'pending'
}
