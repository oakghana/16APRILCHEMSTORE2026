"use client"

import { useEffect, useCallback, useRef } from "react"
import { messageToasts } from "@/components/sleek-toast-notifications"

const INVALID_MESSAGE_TEXT = new Set(["", "null", "undefined"])

function getMessageKey(msg: any): string {
  return String(msg?.broadcast_message_id || msg?.id || "")
}

function getNumericMessageId(msg: any): number | null {
  const rawId = msg?.broadcast_message_id || msg?.id
  const parsed = typeof rawId === "number" ? rawId : Number.parseInt(String(rawId || ""), 10)
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null
}

function hasMeaningfulText(value: unknown): boolean {
  const normalized = String(value || "").trim().toLowerCase()
  return !INVALID_MESSAGE_TEXT.has(normalized)
}

export function useMessageDelivery(user: any) {
  // Track IDs already toasted THIS session to avoid duplicate toasts during the same login
  // The source of truth for read/unread is `is_read` in `broadcast_recipients` (database).
  // When a user marks a message as read, is_read=true is persisted in the DB, so on next
  // login the API returns is_read=true and we never toast it again.
  const toastedThisSession = useRef<Set<string>>(new Set())
  const hasRunInitialCheck = useRef(false)
  const isFetching = useRef(false)
  const abortControllerRef = useRef<AbortController | null>(null)

  useEffect(() => {
    toastedThisSession.current.clear()
    hasRunInitialCheck.current = false
  }, [user?.id])

  const fetchAndDisplayMessages = useCallback(async () => {
    if (!user?.id || isFetching.current) return
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return

    abortControllerRef.current?.abort()
    const controller = new AbortController()
    abortControllerRef.current = controller
    isFetching.current = true

    try {
      const response = await fetch(`/api/broadcasts/get?userId=${encodeURIComponent(String(user.id))}`, {
        signal: controller.signal,
        cache: 'no-store',
      })
      const data = await response.json()

      if (!response.ok) return

      const received: any[] = Array.isArray(data.received_broadcasts) ? data.received_broadcasts : []
      const urgentMessages: any[] = []
      const messageIds: number[] = []
      let normalCount = 0

      for (const msg of received) {
        const messageKey = getMessageKey(msg)
        const isUnread =
          msg?.is_read === false ||
          msg?.is_read === 0 ||
          String(msg?.is_read).toLowerCase() === "false"

        const hasValidContent = hasMeaningfulText(msg?.title) || hasMeaningfulText(msg?.content)
        const hasPlaceholderType = Boolean(msg?.message_type) && ["system_placeholder", "test", "dummy"].includes(String(msg.message_type))

        if (!isUnread || !messageKey || toastedThisSession.current.has(messageKey) || !hasValidContent || hasPlaceholderType) {
          continue
        }

        toastedThisSession.current.add(messageKey)

        if (msg.priority === "urgent") {
          urgentMessages.push(msg)
        } else {
          normalCount += 1
        }

        const numericMessageId = getNumericMessageId(msg)
        if (numericMessageId) {
          messageIds.push(numericMessageId)
        }
      }

      if (urgentMessages.length > 0 || normalCount > 0) {
        for (const msg of urgentMessages) {
          const title = String(msg.title || "Notification").trim()
          const desc = String(msg.content || "").substring(0, 80).trim() || "Check your messages"
          messageToasts.urgent(title, desc)
        }

        const totalCount = urgentMessages.length + normalCount
        if (normalCount > 0) {
          messageToasts.bulkNotification(totalCount)
        }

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
      }
    } catch (error) {
      if (error instanceof Error && error.name !== 'AbortError') {
        console.error('[v0] Failed to poll broadcast messages:', error)
      }
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null
      }
      isFetching.current = false
    }
  }, [user?.id])

  useEffect(() => {
    if (!user?.id) return

    if (!hasRunInitialCheck.current) {
      hasRunInitialCheck.current = true
      fetchAndDisplayMessages()
    }

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        fetchAndDisplayMessages()
      }
    }

    const interval = setInterval(fetchAndDisplayMessages, 60000)
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      abortControllerRef.current?.abort()
      abortControllerRef.current = null
      isFetching.current = false
    }
  }, [user?.id, fetchAndDisplayMessages])

  return { fetchAndDisplayMessages }
}
