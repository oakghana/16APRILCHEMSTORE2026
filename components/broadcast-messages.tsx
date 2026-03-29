"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Bell, CheckCircle, Clock, Users } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { formatDistanceToNow } from "date-fns"

interface BroadcastMessage {
  id: string
  title: string
  content: string
  priority: string
  sender_id: number
  sender_name?: string
  sender_role?: string
  created_at: string
  is_read?: boolean
  read_at?: string | null
  broadcast_recipients?: Array<{
    id: string
    is_read: boolean
    read_at: string | null
  }>
  qcc_users?: {
    full_name: string
  }
  read_count?: number
  total_recipients?: number
  read_percentage?: number
}

interface BroadcastMessagesProps {
  currentUser: any
}

export function BroadcastMessages({ currentUser }: BroadcastMessagesProps) {
  const [receivedMessages, setReceivedMessages] = useState<BroadcastMessage[]>([])
  const [sentMessages, setSentMessages] = useState<BroadcastMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [selectedMessage, setSelectedMessage] = useState<BroadcastMessage | null>(null)
  const [tab, setTab] = useState("inbox")

  useEffect(() => {
    if (currentUser?.id) {
      loadBroadcasts()
    }
  }, [])  // Remove currentUser dependency to prevent infinite loops

  const loadBroadcasts = async () => {
    if (!currentUser || !currentUser.id) {
      console.log("[v0] No current user to load broadcasts for")
      return
    }
    
    setLoading(true)
    try {
      const response = await fetch(`/api/broadcasts/get?userId=${currentUser.id}`)
      const data = await response.json()

      if (data.received_broadcasts) {
        setReceivedMessages(data.received_broadcasts)
      }
      
      if (data.sent_broadcasts) {
        setSentMessages(data.sent_broadcasts)
      }
    } catch (error) {
      console.error("[v0] Failed to load broadcasts:", error)
    } finally {
      setLoading(false)
    }
  }

  // Auto-mark message as read when selected
  const handleMessageSelect = async (msg: BroadcastMessage) => {
    setSelectedMessage(msg)
    
    // Mark as read if not already read
    if (!msg.is_read) {
      try {
        await fetch(`/api/broadcasts/mark-read`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ broadcast_id: msg.id })
        })
        
        // Update local state
        setReceivedMessages(prev => 
          prev.map(m => m.id === msg.id ? { ...m, is_read: true, read_at: new Date().toISOString() } : m)
        )
      } catch (error) {
        console.error("[v0] Failed to mark broadcast as read:", error)
      }
    }
  }

  const getPriorityBadgeStyle = (priority: string) => {
    switch (priority) {
      case "urgent":
        return "bg-red-100 text-red-800 dark:bg-red-950/30 dark:text-red-300"
      case "high":
        return "bg-orange-100 text-orange-800 dark:bg-orange-950/30 dark:text-orange-300"
      case "medium":
        return "bg-blue-100 text-blue-800 dark:bg-blue-950/30 dark:text-blue-300"
      case "low":
        return "bg-green-100 text-green-800 dark:bg-green-950/30 dark:text-green-300"
      default:
        return "bg-gray-100 text-gray-800"
    }
  }

  const getReadStats = (msg: BroadcastMessage) => {
    if (msg.read_count !== undefined && msg.total_recipients !== undefined) {
      return { read: msg.read_count, total: msg.total_recipients }
    }
    if (!msg.broadcast_recipients) return { read: 0, total: 0 }
    const total = msg.broadcast_recipients.length
    const read = msg.broadcast_recipients.filter((r) => r.is_read).length
    return { read, total }
  }

  return (
    <div className="space-y-4">
      <Tabs value={tab} onValueChange={setTab} className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="inbox" className="gap-2">
            <Bell className="h-4 w-4" />
            Inbox ({receivedMessages.length})
          </TabsTrigger>
          <TabsTrigger value="sent" className="gap-2">
            <Users className="h-4 w-4" />
            Sent ({sentMessages.length})
          </TabsTrigger>
        </TabsList>

        {/* Received Messages */}
        <TabsContent value="inbox" className="space-y-4">
          {receivedMessages.length > 0 ? (
            <div className="space-y-3">
              {receivedMessages.map((msg) => (
                <Card
                  key={msg.id}
                  className="cursor-pointer hover:shadow-md transition-shadow"
                  onClick={() => handleMessageSelect(msg)}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 mb-1">
                          <CardTitle className="text-base truncate">{msg.title}</CardTitle>
                          <Badge className={getPriorityBadgeStyle(msg.priority)}>
                            {msg.priority}
                          </Badge>
                        </div>
                        <CardDescription className="text-xs">
                          From {msg.qcc_users?.full_name} • {formatDistanceToNow(new Date(msg.created_at), { addSuffix: true })}
                        </CardDescription>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="text-sm text-muted-foreground line-clamp-2">{msg.content}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          ) : (
            <Card>
              <CardContent className="pt-12 text-center text-muted-foreground">
                <Bell className="h-12 w-12 mx-auto mb-4 opacity-20" />
                <p>No broadcast messages yet</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        {/* Sent Messages */}
        <TabsContent value="sent" className="space-y-4">
          {sentMessages.length > 0 ? (
            <div className="space-y-3">
              {sentMessages.map((msg) => {
                const stats = getReadStats(msg)
                const readPercentage = msg.read_percentage || (stats.total > 0 ? (stats.read / stats.total) * 100 : 0)
                return (
                  <Card
                    key={msg.id}
                    className="cursor-pointer hover:shadow-md transition-shadow"
                    onClick={() => setSelectedMessage(msg)}
                  >
                    <CardHeader className="pb-3">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-1">
                            <CardTitle className="text-base truncate">{msg.title}</CardTitle>
                            <Badge className={getPriorityBadgeStyle(msg.priority)}>
                              {msg.priority}
                            </Badge>
                          </div>
                          <CardDescription className="text-xs">
                            Sent {formatDistanceToNow(new Date(msg.created_at), { addSuffix: true })}
                          </CardDescription>
                        </div>
                      </div>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      <p className="text-sm text-muted-foreground line-clamp-2">{msg.content}</p>
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">Read Status</span>
                          <span className="font-medium">
                            {msg.read_count || stats.read} of {msg.total_recipients || stats.total} read
                          </span>
                        </div>
                        <Progress value={readPercentage} className="h-2" />
                      </div>
                    </CardContent>
                  </Card>
                )
              })}
            </div>
          ) : (
            <Card>
              <CardContent className="pt-12 text-center text-muted-foreground">
                <Users className="h-12 w-12 mx-auto mb-4 opacity-20" />
                <p>No sent messages yet</p>
              </CardContent>
            </Card>
          )}
        </TabsContent>
      </Tabs>

      {/* Message Detail View */}
      {selectedMessage && (
        <Card className="border-primary/50 bg-primary/5">
          <CardHeader>
            <div className="flex items-start justify-between">
              <div className="flex-1">
                <div className="flex items-center gap-2 mb-2">
                  <CardTitle>{selectedMessage.title}</CardTitle>
                  <Badge className={getPriorityBadgeStyle(selectedMessage.priority)}>
                    {selectedMessage.priority}
                  </Badge>
                </div>
                <CardDescription>
                  {selectedMessage.sender_id === currentUser?.id
                    ? "Your message"
                    : `From ${selectedMessage.qcc_users?.full_name}`}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="whitespace-pre-wrap text-sm">{selectedMessage.content}</p>

            {selectedMessage.sender_id === currentUser?.id && (
              <div className="border-t pt-4 space-y-3">
                <h4 className="font-semibold text-sm">Delivery Statistics</h4>
                {selectedMessage.broadcast_recipients && selectedMessage.broadcast_recipients.length > 0 ? (
                  <>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2">
                          <CheckCircle className="h-4 w-4 text-green-600" />
                          Read
                        </span>
                        <span className="font-medium">
                          {selectedMessage.broadcast_recipients.filter((r) => r.is_read).length} /{" "}
                          {selectedMessage.broadcast_recipients.length}
                        </span>
                      </div>
                      <Progress
                        value={
                          (selectedMessage.broadcast_recipients.filter((r) => r.is_read).length /
                            selectedMessage.broadcast_recipients.length) *
                          100
                        }
                        className="h-2"
                      />
                    </div>
                    <div className="text-xs text-muted-foreground pt-2">
                      <p>
                        {selectedMessage.broadcast_recipients.filter((r) => r.is_read).length} of{" "}
                        {selectedMessage.broadcast_recipients.length} recipients have read this message
                      </p>
                    </div>
                  </>
                ) : (
                  <p className="text-sm text-muted-foreground">No delivery data available</p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
