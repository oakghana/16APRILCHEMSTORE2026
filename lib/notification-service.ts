"use client"

import { createClient } from "@/lib/supabase/client"
import { auditLogger } from "@/lib/audit-logger"

export interface Notification {
  id: string
  notification_type_id: string
  recipient_id: string
  title: string
  message: string
  data?: any
  severity: "INFO" | "WARNING" | "ERROR" | "CRITICAL"
  read_at?: string
  dismissed_at?: string
  expires_at?: string
  created_at: string
  notification_types?: {
    name: string
    category: string
  }
}

export interface NotificationPreferences {
  notification_type_id: string
  in_app_enabled: boolean
  email_enabled: boolean
  sms_enabled: boolean
  push_enabled: boolean
  notification_types?: {
    name?: string
    description?: string
    category?: string
  }
}

export class NotificationService {
  private static instance: NotificationService
  private supabase = createClient()
  private eventSource?: EventSource

  private constructor() {}

  private formatError(error: any) {
    if (!error) return "Unknown error"
    if (typeof error === "string") return error
    if (error.message || error.code || error.details || error.hint) {
      return {
        message: error.message,
        code: error.code,
        details: error.details,
        hint: error.hint,
      }
    }
    return error
  }

  private getCurrentQccUserId(): number | null {
    if (typeof window === "undefined") return null
    try {
      const raw = localStorage.getItem("qcc_user") || localStorage.getItem("currentUser")
      if (!raw) return null
      const parsed = JSON.parse(raw)
      return typeof parsed?.id === "number" ? parsed.id : null
    } catch {
      return null
    }
  }

  private mapAuthNotificationToNotification(row: any): Notification {
    const typeName = String(row?.type || "system").replace(/_/g, " ")
    const level = String(row?.priority || "medium").toLowerCase()
    const severity: Notification["severity"] =
      level === "urgent" ? "CRITICAL" :
      level === "high" ? "ERROR" :
      level === "medium" ? "WARNING" : "INFO"

    return {
      id: String(row?.id),
      notification_type_id: String(row?.type || "authorization"),
      recipient_id: String(row?.user_id || ""),
      title: row?.title || "Notification",
      message: row?.message || "",
      data: row?.data || null,
      severity,
      read_at: row?.is_read ? (row?.created_at || new Date().toISOString()) : undefined,
      dismissed_at: undefined,
      expires_at: undefined,
      created_at: row?.created_at || new Date().toISOString(),
      notification_types: {
        name: typeName,
        category: "system",
      },
    }
  }

  public static getInstance(): NotificationService {
    if (!NotificationService.instance) {
      NotificationService.instance = new NotificationService()
    }
    return NotificationService.instance
  }

  // Get notifications for current user
  async getNotifications(filters?: {
    unreadOnly?: boolean
    severity?: string
    category?: string
    limit?: number
    offset?: number
  }): Promise<{ data: Notification[]; count: number }> {
    try {
      let query = this.supabase
        .from("notifications")
        .select(
          `
          *,
          notification_types(name, category)
        `,
          { count: "exact" },
        )
        .order("created_at", { ascending: false })

      if (filters?.unreadOnly) {
        query = query.is("read_at", null)
      }

      if (filters?.severity) {
        query = query.eq("severity", filters.severity)
      }

      if (filters?.category) {
        query = query.eq("notification_types.category", filters.category)
      }

      if (filters?.limit) {
        query = query.limit(filters.limit)
      }

      if (filters?.offset) {
        query = query.range(filters.offset, filters.offset + (filters.limit || 50) - 1)
      }

      // Only show non-expired notifications
      query = query.or(`expires_at.is.null,expires_at.gt.${new Date().toISOString()}`)

      const { data, error, count } = await query

      if (error) {
        // Fallback path for deployments using authorization_notifications.
        const userId = this.getCurrentQccUserId()
        if (!userId) {
          console.warn("Notifications fallback skipped: user id not found", this.formatError(error))
          return { data: [], count: 0 }
        }

        const response = await fetch(`/api/notifications/auth?userId=${userId}`)
        if (!response.ok) {
          console.warn("Error fetching notifications:", this.formatError(error))
          return { data: [], count: 0 }
        }

        const json = await response.json()
        const sourceRows = Array.isArray(json?.notifications)
          ? json.notifications
          : Array.isArray(json)
            ? json
            : []
        const mapped = sourceRows.map((row: any) =>
          this.mapAuthNotificationToNotification(row),
        )

        let filtered = mapped
        if (filters?.unreadOnly) filtered = filtered.filter((n) => !n.read_at)
        if (filters?.severity) filtered = filtered.filter((n) => n.severity === filters.severity)
        if (filters?.category) filtered = filtered.filter((n) => n.notification_types?.category === filters.category)

        const offset = filters?.offset || 0
        const limit = filters?.limit || filtered.length || 100
        const paged = filtered.slice(offset, offset + limit)

        return { data: paged, count: filtered.length }
      }

      return { data: data || [], count: count || 0 }
    } catch (error) {
      console.warn("Error fetching notifications:", this.formatError(error))
      return { data: [], count: 0 }
    }
  }

  // Mark notification as read
  async markAsRead(notificationId: string): Promise<boolean> {
    try {
      const { error } = await this.supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .eq("id", notificationId)

      if (error) {
        const userId = this.getCurrentQccUserId()
        if (!userId) {
          console.error("Error marking notification as read:", error)
          return false
        }

        const response = await fetch('/api/notifications/auth/mark-read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: [notificationId], userId }),
        })

        if (!response.ok) {
          console.error("Error marking notification as read:", error)
          return false
        }
      }

      await auditLogger.log({
        action: "READ",
        module: "notifications",
        description: `Marked notification ${notificationId} as read`,
      })

      return true
    } catch (error) {
      console.error("Error marking notification as read:", error)
      return false
    }
  }

  // Mark all notifications as read
  async markAllAsRead(): Promise<boolean> {
    try {
      const { error } = await this.supabase
        .from("notifications")
        .update({ read_at: new Date().toISOString() })
        .is("read_at", null)

      if (error) {
        const userId = this.getCurrentQccUserId()
        if (!userId) {
          console.error("Error marking all notifications as read:", error)
          return false
        }

        const res = await fetch(`/api/notifications/auth?userId=${userId}`)
        if (!res.ok) {
          console.error("Error marking all notifications as read:", error)
          return false
        }

        const json = await res.json()
        const authRows = Array.isArray(json?.notifications)
          ? json.notifications
          : Array.isArray(json)
            ? json
            : []
        const unreadIds = authRows
          .filter((row: any) => !(row?.is_read ?? row?.read))
          .map((row: any) => row.id)

        if (unreadIds.length > 0) {
          const markRes = await fetch('/api/notifications/auth/mark-read', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ids: unreadIds, userId }),
          })

          if (!markRes.ok) {
            console.error("Error marking all notifications as read:", error)
            return false
          }
        }
      }

      await auditLogger.log({
        action: "READ_ALL",
        module: "notifications",
        description: "Marked all notifications as read",
      })

      return true
    } catch (error) {
      console.error("Error marking all notifications as read:", error)
      return false
    }
  }

  // Dismiss notification
  async dismissNotification(notificationId: string): Promise<boolean> {
    try {
      const { error } = await this.supabase
        .from("notifications")
        .update({ dismissed_at: new Date().toISOString() })
        .eq("id", notificationId)

      if (error) {
        console.error("Error dismissing notification:", error)
        return false
      }

      await auditLogger.log({
        action: "DISMISS",
        module: "notifications",
        description: `Dismissed notification ${notificationId}`,
      })

      return true
    } catch (error) {
      console.error("Error dismissing notification:", error)
      return false
    }
  }

  // Send notification (for system use)
  async sendNotification(
    type: string,
    recipientId: string,
    title: string,
    message: string,
    data?: any,
    expiresAt?: Date,
  ): Promise<string | null> {
    try {
      const { data: result, error } = await this.supabase.rpc("send_notification", {
        p_notification_type: type,
        p_recipient_id: recipientId,
        p_title: title,
        p_message: message,
        p_data: data,
        p_expires_at: expiresAt?.toISOString(),
      })

      if (error) {
        console.error("Error sending notification:", error)
        return null
      }

      await auditLogger.log({
        action: "SEND",
        module: "notifications",
        description: `Sent ${type} notification to user ${recipientId}`,
        metadata: { type, title, recipientId },
      })

      return result
    } catch (error) {
      console.error("Error sending notification:", error)
      return null
    }
  }

  // Get user notification preferences
  async getPreferences(): Promise<NotificationPreferences[]> {
    try {
      const { data, error } = await this.supabase.from("user_notification_preferences").select(`
          *,
          notification_types(name, description, category)
        `)

      if (error) {
        // If preferences table/view is unavailable, return defaults from notification_types or local defaults.
        const { data: types } = await this.supabase.from("notification_types").select("id, name, description, category")
        if (types && types.length > 0) {
          return types.map((t: any) => ({
            notification_type_id: String(t.id),
            in_app_enabled: true,
            email_enabled: false,
            sms_enabled: false,
            push_enabled: false,
            notification_types: {
              name: t.name,
              description: t.description,
              category: t.category,
            },
          }))
        }

        return [
          {
            notification_type_id: "authorization",
            in_app_enabled: true,
            email_enabled: false,
            sms_enabled: false,
            push_enabled: false,
            notification_types: { name: "Authorization", category: "system" },
          },
        ]
      }

      return data || []
    } catch (error) {
      console.warn("Error fetching preferences:", this.formatError(error))
      return [
        {
          notification_type_id: "authorization",
          in_app_enabled: true,
          email_enabled: false,
          sms_enabled: false,
          push_enabled: false,
          notification_types: { name: "Authorization", category: "system" },
        },
      ]
    }
  }

  // Update notification preferences
  async updatePreferences(notificationTypeId: string, preferences: Partial<NotificationPreferences>): Promise<boolean> {
    try {
      const { error } = await this.supabase.from("user_notification_preferences").upsert({
        notification_type_id: notificationTypeId,
        ...preferences,
        updated_at: new Date().toISOString(),
      })

      if (error) {
        console.error("Error updating preferences:", error)
        return false
      }

      await auditLogger.log({
        action: "UPDATE_PREFERENCES",
        module: "notifications",
        description: `Updated notification preferences for type ${notificationTypeId}`,
      })

      return true
    } catch (error) {
      console.error("Error updating preferences:", error)
      return false
    }
  }

  // Subscribe to real-time notifications
  subscribeToNotifications(callback: (notification: Notification) => void): () => void {
    const channel = this.supabase
      .channel("notifications-and-auth-notifications")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
        },
        (payload) => {
          callback(payload.new as Notification)
        },
      )
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "authorization_notifications",
        },
        (payload: any) => {
          const row = payload.new
          const userId = this.getCurrentQccUserId()
          if (!userId || Number(row?.user_id) !== userId) return
          callback(this.mapAuthNotificationToNotification(row))
        },
      )
      .subscribe()

    return () => {
      this.supabase.removeChannel(channel)
    }
  }

  // Request browser notification permission
  async requestNotificationPermission(): Promise<boolean> {
    if (!("Notification" in window)) {
      console.warn("This browser does not support notifications")
      return false
    }

    if (Notification.permission === "granted") {
      return true
    }

    if (Notification.permission === "denied") {
      return false
    }

    const permission = await Notification.requestPermission()
    return permission === "granted"
  }

  // Show browser notification
  showBrowserNotification(title: string, options?: NotificationOptions): void {
    if (Notification.permission === "granted") {
      new Notification(title, {
        icon: "/favicon.ico",
        badge: "/favicon.ico",
        ...options,
      })
    }
  }

  // Check for expiring chemicals (admin function)
  async checkExpiringChemicals(): Promise<number> {
    try {
      const { data, error } = await this.supabase.rpc("check_expiring_chemicals")

      if (error) {
        console.error("Error checking expiring chemicals:", error)
        return 0
      }

      return data || 0
    } catch (error) {
      console.error("Error checking expiring chemicals:", error)
      return 0
    }
  }

  // Check for low stock (admin function)
  async checkLowStock(): Promise<number> {
    try {
      const { data, error } = await this.supabase.rpc("check_low_stock")

      if (error) {
        console.error("Error checking low stock:", error)
        return 0
      }

      return data || 0
    } catch (error) {
      console.error("Error checking low stock:", error)
      return 0
    }
  }
}

// Export singleton instance
export const notificationService = NotificationService.getInstance()

// Hook for using notification service in React components
export function useNotifications() {
  return notificationService
}
