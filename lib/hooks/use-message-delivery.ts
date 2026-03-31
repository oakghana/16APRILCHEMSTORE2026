"use client"

import { useEffect, useCallback, useRef } from "react"
import { toast } from "sonner"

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
      const newUnread = received.filter(
        (msg: any) => !msg.is_read && !toastedThisSession.current.has(msg.id)
      )

      if (newUnread.length > 0) {
        // Single summary toast
        toast.info(
          `You have ${newUnread.length} unread broadcast message${newUnread.length !== 1 ? "s" : ""}`,
          { duration: 6000 }
        )

        // Individual urgent toasts
        const urgent = newUnread.filter((msg: any) => msg.priority === "urgent")
        urgent.forEach((msg: any) => {
          toast.error(`URGENT: ${msg.title}`, {
            description: msg.content?.substring(0, 120),
            duration: 10000,
          })
        })

        // Mark these as toasted so they don't repeat within the same login session
        newUnread.forEach((msg: any) => toastedThisSession.current.add(msg.id))

        // Automatically mark all toasted messages as read in the database
        // This prevents them from showing toasts again on next login
        try {
          const messageIds = newUnread.map((msg: any) => msg.broadcast_message_id)
          await fetch('/api/broadcasts/mark-read', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
              message_ids: messageIds,
              user_id: user.id,
            }),
          })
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
