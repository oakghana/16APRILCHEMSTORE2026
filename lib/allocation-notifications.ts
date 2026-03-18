import { createClient } from '@/lib/supabase/client'
import type { RealtimePostgresChangesPayload } from '@supabase/supabase-js'

export type AllocationNotificationType = 'depleted' | 'critical' | 'low' | 'restored'

export interface AllocationNotification {
  id: string
  staff_id: string
  staff_name: string
  chemical_id: string
  chemical_name: string
  current_quantity: number
  allocated_quantity: number
  notification_type: AllocationNotificationType
  region_id?: string
  district_id?: string
  location_id: string
  created_at: string
  read: boolean
}

// Get notification thresholds based on allocated quantity
export const getThreshold = (allocated: number) => ({
  critical: allocated * 0.05, // 5%
  low: allocated * 0.2, // 20%
})

// Determine notification type based on remaining quantity
export const determineNotificationType = (
  remaining: number,
  allocated: number
): AllocationNotificationType | null => {
  if (remaining === 0) return 'depleted'
  if (remaining <= getThreshold(allocated).critical) return 'critical'
  if (remaining <= getThreshold(allocated).low) return 'low'
  return null
}

// Subscribe to chemical usage changes for a specific role
export const subscribeToAllocationChanges = (
  callback: (notification: AllocationNotification) => void,
  userId: string,
  userRole: string
) => {
  const supabase = createClient()

  // Subscribe to chemical_assignments table changes
  const subscription = supabase
    .channel(`allocations-${userId}`)
    .on(
      'postgres_changes',
      {
        event: 'UPDATE',
        schema: 'public',
        table: 'chemical_assignments',
      },
      async (payload: RealtimePostgresChangesPayload<any>) => {
        const newData = payload.new
        const oldData = payload.old

        // Only process if used status changed
        if (newData.used !== oldData.used) {
          // Get staff, chemical details
          const [staffRes, chemicalRes] = await Promise.all([
            supabase.from('qcc_users').select('*').eq('id', newData.user_id).single(),
            supabase.from('chemicals').select('*').eq('id', newData.chemical_id).single(),
          ])

          const notificationType = newData.used ? 'depleted' : 'restored'

          if (notificationType) {
            // Check if user should receive this notification
            const shouldNotify = await checkNotificationPermission(
              userId,
              userRole,
              newData.user_id,
              staffRes.data
            )

            if (shouldNotify) {
              const notification: AllocationNotification = {
                id: `${Date.now()}-${Math.random()}`,
                staff_id: newData.user_id,
                staff_name: staffRes.data?.full_name || 'Unknown Staff',
                chemical_id: newData.chemical_id,
                chemical_name: chemicalRes.data?.name || 'Unknown Chemical',
                current_quantity: newData.used ? 0 : 1,
                allocated_quantity: 1,
                notification_type: notificationType,
                location_id: staffRes.data?.location_id,
                created_at: new Date().toISOString(),
                read: false,
              }

              callback(notification)
            }
          }
        }
      }
    )
    .subscribe()

  return () => {
    subscription.unsubscribe()
  }
}

// Check if user has permission to receive this notification
async function checkNotificationPermission(
  userId: string,
  userRole: string,
  staffId: string,
  staff: any
): Promise<boolean> {
  const supabase = createClient()
  const userRes = await supabase.from('qcc_users').select('*').eq('id', userId).single()
  const user = userRes.data

  if (!user) return false

  // Admin and head office central store can receive all notifications
  if (userRole === 'admin' || userRole === 'head_office_central_store')
    return true

  // Regional store head sees notifications for their region
  if (userRole === 'regional_store_head') {
    return staff?.region_id === user.region_id
  }

  // District store head sees notifications for their district
  if (userRole === 'district_store_head') {
    return staff?.location_id === user.location_id
  }

  return false
}

// Get notification color based on type
export const getNotificationColor = (type: AllocationNotificationType) => {
  switch (type) {
    case 'depleted':
      return 'destructive'
    case 'critical':
      return 'destructive'
    case 'low':
      return 'warning'
    case 'restored':
      return 'success'
    default:
      return 'default'
  }
}

// Get notification icon based on type
export const getNotificationIcon = (type: AllocationNotificationType) => {
  switch (type) {
    case 'depleted':
      return '⛔'
    case 'critical':
      return '⚠️'
    case 'low':
      return '📉'
    case 'restored':
      return '✅'
    default:
      return 'ℹ️'
  }
}

// Get notification title based on type
export const getNotificationTitle = (type: AllocationNotificationType) => {
  switch (type) {
    case 'depleted':
      return 'Chemical Allocation Depleted'
    case 'critical':
      return 'Critical Chemical Level'
    case 'low':
      return 'Low Chemical Level'
    case 'restored':
      return 'Chemical Restored'
    default:
      return 'Allocation Update'
  }
}
