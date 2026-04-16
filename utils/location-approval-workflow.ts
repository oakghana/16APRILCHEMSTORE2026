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

function normalizeLocationType(locationType?: string | null): LocationType {
  const normalized = String(locationType || '').trim().toLowerCase()

  if (!normalized) return 'HO'
  if (normalized === 'ho' || normalized.includes('head office') || normalized.includes('head_office') || normalized.includes('hq')) {
    return 'HO'
  }
  if (normalized === 'region' || normalized.includes('regional')) {
    return 'Regional'
  }
  if (normalized.includes('district') || normalized.includes('zonal') || normalized.includes('zone')) {
    return 'District'
  }

  return 'HO'
}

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
  locationType: LocationType | string,
  department?: string,
  role?: string,
  hasZone: boolean = true,
): WorkflowStep[] {
  const normalizedLocationType = normalizeLocationType(locationType)
  const normalizedDepartment = String(department || '').toLowerCase()
  const isAccountsDept =
    normalizedDepartment.includes('account') ||
    normalizedDepartment.includes('finance') ||
    isStoreKeeperRole(role)

  if (normalizedLocationType === 'HO') {
    if (isAccountsDept) {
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
    }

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

  if (normalizedLocationType === 'Regional') {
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
        description: 'Issues stock after regional approval',
        role: 'Regional Store Keeper',
      },
    ]
  }

  return [
    {
      stepNumber: 1,
      title: 'You submit',
      description: 'Requisition created with status "Pending"',
      role: 'Requester',
    },
    {
      stepNumber: 2,
      title: 'District / Zonal / Regional Approval',
      description: 'A District Officer, Zonal Officer/Head, or the supervising Regional Manager can approve the request',
      role: 'District Officer / Zonal Officer / Regional Manager',
      isZonalStep: hasZone,
    },
    {
      stepNumber: 3,
      title: 'District / Zonal Issuance',
      description: 'The District or Zonal Officer issues stock to the requesting staff',
      role: 'District Officer / Zonal Officer',
    },
  ]
}

/**
 * Get workflow summary based on location type
 */
export function getWorkflowSummary(locationType: LocationType | string, department?: string, role?: string, hasZone: boolean = true): string {
  const normalizedLocationType = normalizeLocationType(locationType)
  const normalizedDepartment = String(department || '').toLowerCase()
  const isAccountsDeptOrSK =
    normalizedDepartment.includes('account') ||
    normalizedDepartment.includes('finance') ||
    isStoreKeeperRole(role)

  if (normalizedLocationType === 'Regional') {
    return 'Regional Manager → Regional Store Keeper'
  }
  if (normalizedLocationType === 'District') {
    return 'District/Zonal/Regional Approval → District/Zonal Issuance'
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
  locationType: LocationType | string,
  hasZone: boolean = true,
): string | null {
  const normalizedLocationType = normalizeLocationType(locationType)
  const normalizedStatus = String(currentStatus || '').trim().toLowerCase()

  const statusToRoleMap: Record<LocationType, Record<string, string | null>> = {
    District: {
      pending: 'District Officer / Zonal Officer / Regional Manager',
      district_approved: 'District Officer / Zonal Officer (Issuance)',
      zonal_approved: 'District Officer / Zonal Officer (Issuance)',
      regional_approved: 'District Officer / Zonal Officer (Issuance)',
      issued: null,
      rejected: null,
    },
    Regional: {
      pending: 'Regional Manager',
      regional_approved: 'Regional Store Keeper',
      issued: null,
      rejected: null,
    },
    HO: {
      pending: 'Head Office Head of Department',
      hod_approved: 'Head Office Executive',
      ho_approved: 'Head Office Account Head',
      account_approved: 'Head Office Central Stores Keeper',
      issued: null,
      rejected: null,
    },
  }

  return statusToRoleMap[normalizedLocationType]?.[normalizedStatus] || null
}

/**
 * Check if a role can approve at a given status
 */
export function canApproveAtStatus(
  roleName: string,
  currentStatus: string,
  locationType: LocationType | string,
  hasZone: boolean = true,
): boolean {
  const normalizedRoleName = String(roleName || '').trim().toLowerCase()
  const nextRole = getNextApproverRole(currentStatus, locationType, hasZone)
  if (!nextRole) return false

  if (normalizedRoleName === 'admin') return true

  return nextRole
    .toLowerCase()
    .split('/')
    .map((rolePart) => rolePart.trim())
    .some((rolePart) => normalizedRoleName === rolePart || normalizedRoleName.includes(rolePart) || rolePart.includes(normalizedRoleName))
}

/**
 * Get the status after approval by a role
 */
export function getStatusAfterApproval(
  approverRole: string,
  locationType: LocationType | string,
  hasZone: boolean = true,
): string {
  const normalizedRole = String(approverRole || '').trim().toLowerCase()
  const normalizedLocationType = normalizeLocationType(locationType)

  if (normalizedLocationType === 'District') {
    if (normalizedRole.includes('regional manager')) {
      return 'regional_approved'
    }
    if (normalizedRole.includes('district officer')) {
      return 'district_approved'
    }
    if (normalizedRole.includes('zonal')) {
      return 'zonal_approved'
    }
  }

  if (normalizedLocationType === 'Regional') {
    if (normalizedRole.includes('regional manager')) {
      return 'regional_approved'
    }
    if (normalizedRole.includes('regional store')) {
      return 'issued'
    }
  }

  if (normalizedRole.includes('head office head of department')) return 'hod_approved'
  if (normalizedRole.includes('head office executive')) return 'ho_approved'
  if (normalizedRole.includes('account head')) return 'account_approved'
  if (normalizedRole.includes('central store')) return 'issued'

  return hasZone ? 'pending' : 'pending'
}
