import { useState, useEffect, useCallback } from 'react'
import { useToast } from '@/hooks/use-toast'
import {
  subscribeToAllocationChanges,
  getNotificationIcon,
  getNotificationTitle,
  getNotificationColor,
  type AllocationNotification,
  type AllocationNotificationType,
} from '@/lib/allocation-notifications'

export const useAllocationNotifications = (
  userId: string,
  userRole: string,
  enabled: boolean = true
) => {
  const [notifications, setNotifications] = useState<AllocationNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const { toast } = useToast()

  const showToast = useCallback(
    (notification: AllocationNotification) => {
      const icon = getNotificationIcon(notification.notification_type)
      const title = getNotificationTitle(notification.notification_type)

      let description = ''
      if (notification.notification_type === 'depleted') {
        description = `${notification.staff_name} has depleted all ${notification.chemical_name} (${notification.chemical_id})`
      } else if (notification.notification_type === 'critical') {
        description = `${notification.staff_name}'s ${notification.chemical_name} is at critical level: ${notification.current_quantity}/${notification.allocated_quantity} units`
      } else if (notification.notification_type === 'low') {
        description = `${notification.staff_name}'s ${notification.chemical_name} is running low: ${notification.current_quantity}/${notification.allocated_quantity} units`
      }

      const variant =
        notification.notification_type === 'depleted' ||
        notification.notification_type === 'critical'
          ? 'destructive'
          : 'default'

      toast({
        title: `${icon} ${title}`,
        description,
        variant,
        duration: notification.notification_type === 'depleted' ? 10000 : 6000,
      })
    },
    [toast]
  )

  useEffect(() => {
    if (!enabled || !userId || !userRole) return

    const unsubscribe = subscribeToAllocationChanges(
      (notification) => {
        setNotifications((prev) => [notification, ...prev].slice(0, 100))
        setUnreadCount((prev) => prev + 1)
        showToast(notification)
      },
      userId,
      userRole
    )

    return () => unsubscribe()
  }, [userId, userRole, enabled, showToast])

  const markAsRead = useCallback((notificationId: string) => {
    setNotifications((prev) =>
      prev.map((n) =>
        n.id === notificationId ? { ...n, read: true } : n
      )
    )
    setUnreadCount((prev) => Math.max(0, prev - 1))
  }, [])

  const markAllAsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
    setUnreadCount(0)
  }, [])

  const clearNotifications = useCallback(() => {
    setNotifications([])
    setUnreadCount(0)
  }, [])

  return {
    notifications,
    unreadCount,
    markAsRead,
    markAllAsRead,
    clearNotifications,
  }
}
