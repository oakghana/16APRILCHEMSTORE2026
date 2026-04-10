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

      const isUnread = (msg: any) =>
        msg?.is_read === false || msg?.is_read === 0 || String(msg?.is_read).toLowerCase() === 'false'

      const hasValidContent = (msg: any) => {
        const title = String(msg?.title || '').trim()
        const content = String(msg?.content || '').trim()
        const hasTitle = title.length > 0 && title.toLowerCase() !== 'null' && title.toLowerCase() !== 'undefined'
        const hasDescription = content.length > 0 && content.toLowerCase() !== 'null' && content.toLowerCase() !== 'undefined'
        return hasTitle || hasDescription
      }

      const isValidMessage = (msg: any) => {
        // Must have a valid ID
        const id = msg?.broadcast_message_id || msg?.id
        if (!id) return false
        // Must have valid content (not placeholder/empty)
        if (!hasValidContent(msg)) return false
        // Message type should be reasonable
        if (msg?.message_type && ['system_placeholder', 'test', 'dummy'].includes(msg.message_type)) return false
        return true
      }

      // Only toast for messages that are unread, have real content, are valid, and have not yet been shown this session
      const newUnread = received.filter((msg: any) => {
        const messageKey = String(msg.broadcast_message_id || msg.id || '')
        return isUnread(msg) && isValidMessage(msg) && Boolean(messageKey) && !toastedThisSession.current.has(messageKey)
      })

      if (newUnread.length > 0) {
        // Mark these as toasted so they don't repeat within the same login session
        newUnread.forEach((msg: any) => {
          const messageKey = String(msg.broadcast_message_id || msg.id || '')
          if (messageKey) toastedThisSession.current.add(messageKey)
        })

        // Show modern, meaningful toasts
        const urgent = newUnread.filter((msg: any) => msg.priority === "urgent")
        const normal = newUnread.filter((msg: any) => msg.priority !== "urgent")

        // Show urgent messages individually with sleek toast
        urgent.forEach((msg: any) => {
          const title = String(msg.title || 'Notification').trim()
          const desc = String(msg.content || '').substring(0, 80).trim() || 'Check your messages'
          messageToasts.urgent(title, desc)
        })

        // Show summary for normal messages (only if there are messages to display)
        const totalCount = urgent.length + normal.length
        if (totalCount > 0 && normal.length > 0) {
          messageToasts.bulkNotification(totalCount)
        }

        // Automatically mark all toasted messages as read in the database
        // This prevents them from showing toasts again on next login
        try {
          const messageIds = newUnread
            .map((msg: any) => {
              const id = msg.broadcast_message_id || msg.id
              return typeof id === 'number' ? id : (typeof id === 'string' ? parseInt(id, 10) : null)
            })
            .filter((id: any): id is number => Number.isFinite(id) && id > 0)

          if (messageIds.length > 0) {
            await fetch('/api/broadcasts/mark-read', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                message_ids: messageIds,
                user_id: user.id,
              }),
            }).catch(err => console.error('[v0] Failed to mark messages as read:', err))
          }
        } catch (err) {
          console.error('[v0] Error processing message IDs:', err)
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
