'use client'

import { useState, useCallback, useRef, useEffect } from 'react'
import { Bell, X, Clock, AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { Button } from '@/components/ui/button'

interface Notification {
  id: string
  type: 'success' | 'error' | 'info' | 'warning' | 'loading'
  title: string
  description?: string
  timestamp: Date
  read: boolean
}

/**
 * Global notification center that maintains notification history
 * Can be toggled to show notification log
 */
export function NotificationCenter() {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const notificationIdRef = useRef(0)

  // Update unread count whenever notifications change
  useEffect(() => {
    const count = notifications.filter((n) => !n.read).length
    setUnreadCount(count)
  }, [notifications])

  /**
   * Add a new notification to the center
   */
  const addNotification = useCallback(
    (
      type: Notification['type'],
      title: string,
      description?: string,
      autoDismissMs: number = 5000
    ) => {
      const id = `notif-${notificationIdRef.current++}`
      const notification: Notification = {
        id,
        type,
        title,
        description,
        timestamp: new Date(),
        read: false,
      }

      setNotifications((prev) => [notification, ...prev].slice(0, 50)) // Keep last 50

      if (autoDismissMs > 0 && type !== 'error') {
        setTimeout(() => {
          markAsRead(id)
        }, autoDismissMs)
      }

      return id
    },
    []
  )

  /**
   * Mark a notification as read
   */
  const markAsRead = useCallback((id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    )
  }, [])

  /**
   * Mark all notifications as read
   */
  const markAllAsRead = useCallback(() => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })))
  }, [])

  /**
   * Remove a notification
   */
  const removeNotification = useCallback((id: string) => {
    setNotifications((prev) => prev.filter((n) => n.id !== id))
  }, [])

  /**
   * Clear all notifications
   */
  const clearAll = useCallback(() => {
    setNotifications([])
  }, [])

  const getIcon = (type: Notification['type']) => {
    const iconClass = 'h-4 w-4'
    switch (type) {
      case 'success':
        return <CheckCircle2 className={`${iconClass} text-green-600`} />
      case 'error':
        return <AlertTriangle className={`${iconClass} text-red-600`} />
      case 'warning':
        return <AlertTriangle className={`${iconClass} text-amber-600`} />
      case 'info':
        return <Info className={`${iconClass} text-blue-600`} />
      case 'loading':
        return <div className={`${iconClass} animate-spin text-blue-600`}>⟳</div>
      default:
        return null
    }
  }

  const getNotificationColor = (type: Notification['type']) => {
    switch (type) {
      case 'success':
        return 'bg-green-50 border-green-200'
      case 'error':
        return 'bg-red-50 border-red-200'
      case 'warning':
        return 'bg-amber-50 border-amber-200'
      case 'info':
        return 'bg-blue-50 border-blue-200'
      case 'loading':
        return 'bg-blue-50 border-blue-200'
      default:
        return 'bg-gray-50 border-gray-200'
    }
  }

  const formatTime = (date: Date) => {
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffMins < 1) return 'Just now'
    if (diffMins < 60) return `${diffMins}m ago`
    if (diffHours < 24) return `${diffHours}h ago`
    if (diffDays < 7) return `${diffDays}d ago`

    return date.toLocaleDateString()
  }

  const recentNotifications = notifications.slice(0, 5)
  const hasUnread = unreadCount > 0

  return (
    <div className="relative">
      {/* Notification Bell Button */}
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative inline-flex items-center justify-center w-10 h-10 rounded-lg transition-colors hover:bg-gray-100"
      >
        <Bell className="h-5 w-5 text-gray-700" />
        {hasUnread && (
          <span className="absolute top-2 right-2 inline-flex items-center justify-center w-5 h-5 text-xs font-bold text-white bg-red-600 rounded-full">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {/* Notification Dropdown Panel */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 bg-white rounded-lg shadow-lg border border-gray-200 z-50 max-h-96 flex flex-col">
          {/* Header */}
          <div className="flex items-center justify-between p-4 border-b border-gray-200">
            <div>
              <h3 className="font-semibold text-gray-900">Notifications</h3>
              {unreadCount > 0 && (
                <p className="text-xs text-gray-500">{unreadCount} unread</p>
              )}
            </div>
            <button
              onClick={() => setIsOpen(false)}
              className="text-gray-500 hover:text-gray-700 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Notifications List */}
          <div className="flex-1 overflow-y-auto">
            {notifications.length === 0 ? (
              <div className="flex flex-col items-center justify-center p-8 text-center">
                <Bell className="h-12 w-12 text-gray-300 mb-2" />
                <p className="text-sm text-gray-500">No notifications yet</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {recentNotifications.map((notification) => (
                  <div
                    key={notification.id}
                    className={`p-3 transition-colors hover:bg-gray-50 ${
                      !notification.read ? 'bg-blue-50' : ''
                    }`}
                  >
                    <div className="flex items-start gap-2">
                      <div className="flex-shrink-0 mt-0.5">
                        {getIcon(notification.type)}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-gray-900">
                          {notification.title}
                        </p>
                        {notification.description && (
                          <p className="text-xs text-gray-600 mt-1 line-clamp-2">
                            {notification.description}
                          </p>
                        )}
                        <div className="flex items-center justify-between mt-2">
                          <span className="text-xs text-gray-500 flex items-center gap-1">
                            <Clock className="h-3 w-3" />
                            {formatTime(notification.timestamp)}
                          </span>
                          <button
                            onClick={() => removeNotification(notification.id)}
                            className="text-gray-400 hover:text-gray-600 transition-colors"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer Actions */}
          {notifications.length > 0 && (
            <div className="flex items-center gap-2 p-3 border-t border-gray-200 bg-gray-50">
              <Button
                variant="ghost"
                size="sm"
                className="flex-1 text-xs"
                onClick={markAllAsRead}
              >
                Mark all as read
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="flex-1 text-xs"
                onClick={clearAll}
              >
                Clear all
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Expose API for external usage */}
      <div
        className="hidden"
        data-api-add-notification={JSON.stringify({ addNotification })}
      />
    </div>
  )
}

/**
 * Hook to access notification center functionality
 * Usage: const { addNotification } = useNotificationCenter()
 */
export function useNotificationCenter() {
  const [notificationCenter, setNotificationCenter] = useState<{
    addNotification?: (
      type: Notification['type'],
      title: string,
      description?: string,
      autoDismissMs?: number
    ) => string
  } | null>(null)

  // This would be implemented via context in production
  return notificationCenter || {}
}
