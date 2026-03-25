"use client"

import { useEffect, useCallback, useRef } from "react"
import { toast } from "sonner"

export function useMessageDelivery(user: any) {
  // Track IDs of messages that have already triggered a toast so we never repeat them
  const notifiedIds = useRef<Set<string>>(new Set())

  const fetchAndDisplayMessages = useCallback(async () => {
    if (!user || !user.id) return

    try {
      const response = await fetch(`/api/broadcasts/get?userId=${user.id}`)
      const data = await response.json()

      if (!response.ok) return

      const received: any[] = data.received_broadcasts || []

      // Only consider messages that are unread AND have not been notified yet this session
      const newUnread = received.filter(
        (msg: any) => !msg.is_read && !notifiedIds.current.has(msg.id)
      )

      if (newUnread.length > 0) {
        // Show a single summary toast for all newly discovered unread messages
        toast.info(
          `You have ${newUnread.length} unread broadcast message${newUnread.length !== 1 ? "s" : ""}`
        )

        // Mark urgent ones individually
        const urgent = newUnread.filter((msg: any) => msg.priority === "urgent")
        urgent.forEach((msg: any) => {
          toast.error(`URGENT: ${msg.title}`, {
            description: msg.content?.substring(0, 100),
            duration: 10000,
          })
        })

        // Record these IDs so they never toast again this session
        newUnread.forEach((msg: any) => notifiedIds.current.add(msg.id))
      }

      localStorage.setItem(`last_message_check_${user.id}`, new Date().toISOString())
    } catch (error) {
      // Silently ignore network errors for background polling
    }
  }, [user])

  useEffect(() => {
    if (user) {
      fetchAndDisplayMessages()

      const interval = setInterval(fetchAndDisplayMessages, 30000)
      return () => clearInterval(interval)
    }
  }, [user, fetchAndDisplayMessages])

  return { fetchAndDisplayMessages }
}
