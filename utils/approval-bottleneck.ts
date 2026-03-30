/**
 * Bottleneck Detection Utility
 * Identifies which approver is currently delaying a request and calculates delay duration
 */

export interface ApprovalBottleneck {
  requestId: string
  currentApprover: string
  approverRole: string
  approverName?: string
  delayHours: number
  delayMinutes: number
  createdAt: Date
  lastUpdateAt: Date
  isOverSLA: boolean
  slaHours: number
}

export interface ApprovalStep {
  field: string
  role: string
  approverName?: string
  approvalValue: string | null
  approvedAt?: string
}

/**
 * Detect which approver is currently blocking a request
 * @param request - The approval request object
 * @param currentUserRole - Current user's role
 * @returns ApprovalBottleneck info or null if no bottleneck
 */
export function detectApprovalBottleneck(
  request: any,
  currentUserRole: string
): ApprovalBottleneck | null {
  const createdAt = new Date(request.created_at)
  const now = new Date()
  const hoursElapsed = (now.getTime() - createdAt.getTime()) / (1000 * 60 * 60)
  const minutesElapsed = Math.round((hoursElapsed % 1) * 60)
  const floorHours = Math.floor(hoursElapsed)

  // Determine request type and approval chain
  const requestType = request.request_type || "unknown"
  let approvalChain: ApprovalStep[] = []

  if (requestType === "ho_staff_requisition") {
    approvalChain = [
      {
        field: "hod_approval",
        role: "Head Office Head of Department",
        approvalValue: request.hod_approval || null,
      },
      {
        field: "head_office_executive_approval",
        role: "Head Office Executive",
        approvalValue: request.head_office_executive_approval || null,
      },
      {
        field: "head_office_account_head_approval",
        role: "Head Office Account Head",
        approvalValue: request.head_office_account_head_approval || null,
      },
    ]
  } else if (requestType === "regional_requisition") {
    approvalChain = [
      {
        field: "regional_manager_approval",
        role: "Regional Manager",
        approvalValue: request.regional_manager_approval || null,
      },
      {
        field: "regional_store_keeper_approval",
        role: "Regional Store Keeper",
        approvalValue: request.regional_store_keeper_approval || null,
      },
    ]
  } else if (requestType === "district_requisition") {
    approvalChain = [
      {
        field: "district_officer_approval",
        role: "District Officer",
        approvalValue: request.district_officer_approval || null,
      },
      {
        field: "district_store_keeper_approval",
        role: "District Store Keeper",
        approvalValue: request.district_store_keeper_approval || null,
      },
    ]
  }

  // Find the current bottleneck (first pending approval)
  for (const step of approvalChain) {
    if (step.approvalValue === null) {
      // This step hasn't been approved yet — this is the bottleneck
      const SLA_HOURS = 24 // 24-hour SLA per approval step
      const isOverSLA = floorHours >= SLA_HOURS

      return {
        requestId: request.id,
        currentApprover: step.role,
        approverRole: step.role,
        delayHours: floorHours,
        delayMinutes: minutesElapsed,
        createdAt,
        lastUpdateAt: new Date(request.updated_at || request.created_at),
        isOverSLA,
        slaHours: SLA_HOURS,
      }
    }
  }

  // No bottleneck — all approvals done or rejected
  return null
}

/**
 * Get next approver for a request
 * Useful for notifications and UI display
 */
export function getNextApprover(request: any): { role: string; name?: string } | null {
  const bottleneck = detectApprovalBottleneck(request, "")
  if (!bottleneck) return null

  return {
    role: bottleneck.approverRole,
    name: bottleneck.approverName,
  }
}

/**
 * Format bottleneck message for display
 */
export function formatBottleneckMessage(bottleneck: ApprovalBottleneck): string {
  const { currentApprover, delayHours, delayMinutes, isOverSLA } = bottleneck

  if (isOverSLA) {
    return `OVERDUE: Awaiting ${currentApprover} for ${delayHours}h ${delayMinutes}m (${bottleneck.slaHours}h SLA exceeded)`
  }

  return `Awaiting ${currentApprover} for ${delayHours}h ${delayMinutes}m`
}

/**
 * Get all pending approvers for a request (for multi-level approval visibility)
 */
export function getPendingApprovers(request: any): string[] {
  const requestType = request.request_type || "unknown"
  let approvalChain: ApprovalStep[] = []

  if (requestType === "ho_staff_requisition") {
    approvalChain = [
      { field: "hod_approval", role: "HOD", approvalValue: request.hod_approval || null },
      { field: "head_office_executive_approval", role: "HO Executive", approvalValue: request.head_office_executive_approval || null },
      { field: "head_office_account_head_approval", role: "Account Head", approvalValue: request.head_office_account_head_approval || null },
    ]
  } else if (requestType === "regional_requisition") {
    approvalChain = [
      { field: "regional_manager_approval", role: "RM", approvalValue: request.regional_manager_approval || null },
      { field: "regional_store_keeper_approval", role: "RSK", approvalValue: request.regional_store_keeper_approval || null },
    ]
  } else if (requestType === "district_requisition") {
    approvalChain = [
      { field: "district_officer_approval", role: "DO", approvalValue: request.district_officer_approval || null },
      { field: "district_store_keeper_approval", role: "DSK", approvalValue: request.district_store_keeper_approval || null },
    ]
  }

  return approvalChain
    .filter(step => step.approvalValue === null)
    .map(step => step.role)
}
