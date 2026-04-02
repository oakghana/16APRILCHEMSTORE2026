/**
 * Badge and Status Data Utilities
 * Provides comprehensive badge information for better decision-making across all modules
 * Based on user role, location, and access levels
 */

import { SupabaseClient } from '@supabase/supabase-js'

// Status badge configurations with colors, meanings, and actions
export const STATUS_BADGES = {
  // Requisition statuses
  pending_staff: { color: 'yellow', label: 'Awaiting HOD', severity: 'medium', icon: 'clock' },
  pending_hod: { color: 'yellow', label: 'Awaiting HOD Review', severity: 'medium', icon: 'user-check' },
  pending_zonal: { color: 'blue', label: 'Awaiting Zonal Officer', severity: 'high', icon: 'map-pin' },
  pending_regional: { color: 'blue', label: 'Awaiting Regional Manager', severity: 'high', icon: 'globe' },
  pending_ho_executive: { color: 'orange', label: 'Awaiting HO Executive', severity: 'critical', icon: 'briefcase' },
  pending_ho_account: { color: 'orange', label: 'Awaiting HO Account Head', severity: 'critical', icon: 'file-text' },
  approved: { color: 'green', label: 'Approved', severity: 'low', icon: 'check-circle' },
  rejected: { color: 'red', label: 'Rejected', severity: 'low', icon: 'x-circle' },
  issued: { color: 'green', label: 'Issued', severity: 'low', icon: 'check-double' },
  cancelled: { color: 'gray', label: 'Cancelled', severity: 'low', icon: 'ban' },

  // Transfer statuses
  draft: { color: 'gray', label: 'Draft', severity: 'low', icon: 'pencil' },
  in_transit: { color: 'blue', label: 'In Transit', severity: 'medium', icon: 'truck' },
  received: { color: 'green', label: 'Received', severity: 'low', icon: 'check' },
  awaiting_confirmation: { color: 'yellow', label: 'Awaiting Confirmation', severity: 'high', icon: 'alert' },

  // Inspection statuses
  pending_inspection: { color: 'yellow', label: 'Pending Inspection', severity: 'medium', icon: 'clipboard' },
  under_inspection: { color: 'blue', label: 'Under Inspection', severity: 'high', icon: 'magnifying-glass' },
  inspection_complete: { color: 'green', label: 'Inspection Complete', severity: 'low', icon: 'check' },
  failed_inspection: { color: 'red', label: 'Failed Inspection', severity: 'critical', icon: 'x' },
} as const

// Stock level badges based on percentage of total capacity
export const STOCK_LEVEL_BADGES = {
  critical: { color: 'red', label: 'Critical Stock', threshold: 10, icon: 'alert-triangle' },
  low: { color: 'orange', label: 'Low Stock', threshold: 25, icon: 'alert-circle' },
  medium: { color: 'yellow', label: 'Medium Stock', threshold: 50, icon: 'info' },
  adequate: { color: 'blue', label: 'Adequate Stock', threshold: 75, icon: 'thumbs-up' },
  high: { color: 'green', label: 'High Stock', threshold: 100, icon: 'trending-up' },
} as const

// Performance badges for approvers/roles
export const PERFORMANCE_BADGES = {
  high_backlog: { color: 'red', label: 'High Backlog', count: 10, icon: 'alert-triangle' },
  pending_approval: { color: 'orange', label: 'Awaiting Action', count: 5, icon: 'clock' },
  on_track: { color: 'green', label: 'On Track', count: 0, icon: 'check' },
  overdue: { color: 'red', label: 'Overdue', count: 1, icon: 'alert' },
} as const

/**
 * Get badge data for a chemical based on stock level
 * @param currentStock - Current stock quantity
 * @param maxCapacity - Maximum capacity
 * @param minThreshold - Minimum threshold for alerts
 */
export function getStockBadge(
  currentStock: number,
  maxCapacity: number,
  minThreshold: number = 0
): (typeof STOCK_LEVEL_BADGES)[keyof typeof STOCK_LEVEL_BADGES] & { percentage: number } {
  const percentage = (currentStock / maxCapacity) * 100

  let badge = STOCK_LEVEL_BADGES.high
  if (percentage >= STOCK_LEVEL_BADGES.high.threshold) {
    badge = STOCK_LEVEL_BADGES.high
  } else if (percentage >= STOCK_LEVEL_BADGES.adequate.threshold) {
    badge = STOCK_LEVEL_BADGES.adequate
  } else if (percentage >= STOCK_LEVEL_BADGES.medium.threshold) {
    badge = STOCK_LEVEL_BADGES.medium
  } else if (percentage >= STOCK_LEVEL_BADGES.low.threshold) {
    badge = STOCK_LEVEL_BADGES.low
  } else {
    badge = STOCK_LEVEL_BADGES.critical
  }

  return { ...badge, percentage: Math.round(percentage) }
}

/**
 * Get comprehensive status badge with contextual information
 * @param status - Current status
 * @param daysInStatus - How many days in this status
 * @param userRole - Current user role
 */
export function getStatusBadgeWithContext(
  status: string,
  daysInStatus: number = 0,
  userRole: string = ''
): (typeof STATUS_BADGES)[keyof typeof STATUS_BADGES] & { isOverdue?: boolean } {
  const badge = (STATUS_BADGES as any)[status] || {
    color: 'gray',
    label: status,
    severity: 'low',
    icon: 'help-circle',
  }

  // Check for overdue (stuck in same status for > 3 days)
  const isOverdue = daysInStatus > 3

  return { ...badge, isOverdue }
}

/**
 * Get role-based approval metrics and badges
 * Useful for dashboards showing approver workload
 */
export async function getRoleApprovalMetrics(
  supabase: SupabaseClient,
  userId: number,
  userRole: string
) {
  try {
    // Fetch pending approvals for this user based on role
    let query = supabase
      .from('chemical_requisitions')
      .select('id, status, created_at', { count: 'exact' })

    // Filter based on role
    switch (userRole) {
      case 'Head Office Executive':
        query = query.eq('status', 'pending_ho_executive')
        break
      case 'Head Office Account Head':
        query = query.eq('status', 'pending_ho_account')
        break
      case 'Regional Manager':
        query = query.eq('status', 'pending_regional')
        break
      case 'Zonal Officer':
        query = query.eq('status', 'pending_zonal')
        break
      default:
        return null
    }

    const { data, error, count } = await query.limit(100)

    if (error) throw error

    // Determine performance badge based on pending count
    const pendingCount = count || 0
    let performanceBadge = PERFORMANCE_BADGES.on_track

    if (pendingCount > 20) {
      performanceBadge = PERFORMANCE_BADGES.high_backlog
    } else if (pendingCount > 10) {
      performanceBadge = PERFORMANCE_BADGES.pending_approval
    }

    // Check for overdue (stuck > 3 days)
    const overdue = data?.filter((req: any) => {
      const daysDiff = Math.floor(
        (new Date().getTime() - new Date(req.created_at).getTime()) / (1000 * 60 * 60 * 24)
      )
      return daysDiff > 3
    }).length || 0

    return {
      pendingCount,
      performanceBadge,
      overdueCount: overdue,
      averageWaitDays: pendingCount > 0 ? Math.round(pendingCount / 5) : 0, // Rough estimate
    }
  } catch (error) {
    console.error('[v0] Error fetching approval metrics:', error)
    return null
  }
}

/**
 * Get location-based stock distribution badges
 * Shows which locations are running low on key chemicals
 */
export async function getLocationStockBadges(
  supabase: SupabaseClient,
  locationId: number
): Promise<Array<{ chemicalName: string; badge: any; currentStock: number; capacity: number }>> {
  try {
    const { data: stocks, error } = await supabase
      .from('chemical_stock')
      .select(
        `
        id,
        current_stock,
        max_capacity,
        chemicals(name)
      `
      )
      .eq('location_id', locationId)
      .gt('max_capacity', 0)

    if (error) throw error

    return (stocks || []).map((stock: any) => ({
      chemicalName: stock.chemicals?.name || 'Unknown',
      badge: getStockBadge(stock.current_stock, stock.max_capacity),
      currentStock: stock.current_stock,
      capacity: stock.max_capacity,
    }))
  } catch (error) {
    console.error('[v0] Error fetching location stock badges:', error)
    return []
  }
}

/**
 * Get access-based visibility badges
 * Helps users understand what data they can access per role
 */
export function getAccessBadges(userRole: string, userLocation: string) {
  const badges: any = {
    chemicals: { visible: true, label: 'View Chemicals', icon: 'eye' },
    stock: { visible: true, label: 'View Stock', icon: 'eye' },
    requisitions: { visible: true, label: 'View Requisitions', icon: 'eye' },
    transfers: { visible: true, label: 'View Transfers', icon: 'eye' },
    approvals: { visible: false, label: 'Cannot Approve', icon: 'lock' },
    reports: { visible: false, label: 'Limited Reports', icon: 'bar-chart' },
  }

  // Override based on role
  if (['Head Office Executive', 'Head Office Account Head', 'Head Office Central Stores Keeper'].includes(userRole)) {
    badges.stock.visible = true
    badges.approvals.visible = true
    badges.reports.visible = true
  }

  if (['Regional Manager', 'Zonal Officer', 'District Officer'].includes(userRole)) {
    badges.approvals.visible = true
    badges.reports.visible = true
  }

  return badges
}

/**
 * Format badge display info for UI rendering
 */
export function formatBadgeForUI(
  badge: any,
  options?: { showPercentage?: boolean; showIcon?: boolean; compact?: boolean }
) {
  const { showPercentage = false, showIcon = true, compact = false } = options || {}

  let label = badge.label
  if (showPercentage && badge.percentage !== undefined) {
    label += ` (${badge.percentage}%)`
  }

  return {
    label,
    color: badge.color,
    severity: badge.severity,
    icon: showIcon ? badge.icon : undefined,
    className: `badge-${badge.color}${compact ? ' compact' : ''}`,
  }
}
