"use client"

import { useEffect, useCallback, useRef } from "react"
import { messageToasts } from "@/components/sleek-toast-notifications"

export function useMessageDelivery(user: any) {
  // Track IDs already toasted THIS session to avoid duplicate toasts during the same login
  // The source of truth for read/unread is `is_read` in `broadcast_recipients` (database).
  // When a user marks a message as read, is_read=true is persisted in the DB, so on next
  // login the API returns is_read=true and we never toast it again.
  const toastedThisSession = useRef<Set<string>>(new Set())
  const hasRunInitialCheck = useRef(false)

  const fetchAndDisplayMessages = useCallback(async () => {
    if (!user || !user.id) return

    try {
      const response = await fetch(`/api/broadcasts/get?userId=${user.id}`)
      const data = await response.json()

      if (!response.ok) return

      const received: any[] = data.received_broadcasts || []

      // Only toast for messages that are UNREAD in the database AND not yet toasted this session
      const newUnread = received.filter((msg: any) => {
        const messageKey = String(msg.id || '')
        return msg?.is_read === false && Boolean(messageKey) && !toastedThisSession.current.has(messageKey)
      })

      if (newUnread.length > 0) {
        // Mark these as toasted so they don't repeat within the same login session
        newUnread.forEach((msg: any) => toastedThisSession.current.add(String(msg.id)))

        // Show modern, meaningful toasts
        const urgent = newUnread.filter((msg: any) => msg.priority === "urgent")
        const normal = newUnread.filter((msg: any) => msg.priority !== "urgent")

        // Show urgent messages individually with sleek toast
        urgent.forEach((msg: any) => {
          messageToasts.urgent(msg.title, msg.content?.substring(0, 80) || 'Check your messages')
        })

        // Show summary for normal messages
        if (normal.length > 0) {
          messageToasts.bulkNotification(normal.length + urgent.length)
        } else if (urgent.length === 1) {
          // Already shown urgent individually, no need for summary
        }

        // Automatically mark all toasted messages as read in the database
        // This prevents them from showing toasts again on next login
        try {
          const messageIds = newUnread
            .map((msg: any) => Number(msg.broadcast_message_id))
            .filter((id: number) => Number.isFinite(id) && id > 0)

          if (messageIds.length > 0) {
            await fetch('/api/broadcasts/mark-read', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                message_ids: messageIds,
                user_id: user.id,
              }),
            })
          }
        } catch (err) {
          console.error('[v0] Failed to mark messages as read:', err)
        }
      }
    } catch {
      // Silently ignore network errors for background polling
    }
  }, [user])

  useEffect(() => {
    if (!user) return

    // Run once on login
    if (!hasRunInitialCheck.current) {
      hasRunInitialCheck.current = true
      fetchAndDisplayMessages()
    }

    // Then poll every 60 seconds (reduced from 30s to avoid spamming)
    const interval = setInterval(fetchAndDisplayMessages, 60000)
    return () => clearInterval(interval)
  }, [user, fetchAndDisplayMessages])

  return { fetchAndDisplayMessages }
}
