"use client"

import { useEffect, useCallback } from "react"
import { toast } from "sonner"

export function useMessageDelivery(user: any) {
  const fetchAndDisplayMessages = useCallback(async () => {
    if (!user || !user.id) {
      console.log("[v0] No user available for message delivery")
      return
    }

    try {
      console.log("[v0] Fetching messages for user:", user.id, user.full_name)

      const response = await fetch(`/api/broadcasts/get?userId=${user.id}`)
      const data = await response.json()

      if (!response.ok) {
        console.error("[v0] Failed to fetch messages:", data.error)
        return
      }

      console.log("[v0] Message delivery data:", {
        received: data.received_broadcasts?.length || 0,
        sent: data.sent_broadcasts?.length || 0
      })

      // Show unread message notification
      const unreadCount = data.received_broadcasts?.filter((msg: any) => !msg.is_read).length || 0
      
      if (unreadCount > 0) {
        console.log("[v0] Found", unreadCount, "unread messages")
        toast.info(`You have ${unreadCount} unread broadcast message${unreadCount !== 1 ? 's' : ''}`)
      }

      // Check for urgent messages
      const urgentMessages = data.received_broadcasts?.filter((msg: any) => msg.priority === "urgent" && !msg.is_read) || []
      if (urgentMessages.length > 0) {
        console.log("[v0] Found", urgentMessages.length, "urgent messages")
        urgentMessages.forEach((msg: any) => {
          toast.error(`URGENT: ${msg.title}`, {
            description: msg.content?.substring(0, 100),
            duration: 10000
          })
        })
      }

      // Store message delivery timestamp
      localStorage.setItem(`last_message_check_${user.id}`, new Date().toISOString())
      
    } catch (error) {
      console.error("[v0] Error in message delivery hook:", error)
    }
  }, [user])

  // Check messages when user loads
  useEffect(() => {
    if (user) {
      fetchAndDisplayMessages()
      
      // Set interval to check for new messages every 30 seconds
      const interval = setInterval(fetchAndDisplayMessages, 30000)
      
      return () => clearInterval(interval)
    }
  }, [user, fetchAndDisplayMessages])

  return { fetchAndDisplayMessages }
}
