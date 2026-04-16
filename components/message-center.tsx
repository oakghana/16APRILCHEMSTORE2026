"use client"

import { useState, useEffect, useMemo, useCallback, useRef } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Badge } from "@/components/ui/badge"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Mail, Send, Trash2, Archive, Search, Plus, MessageSquare, Clock, ArrowLeft, Megaphone, BarChart3 } from "lucide-react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { formatDistanceToNow } from "date-fns"
import { BroadcastComposer } from "./broadcast-composer"
import { MessageTemplatesModal } from "./message-templates-modal"
import type { QCCUser } from "@/lib/auth"

interface Message {
  id: string
  sender_id: number
  recipient_id: number
  subject: string
  content: string
  is_read: boolean
  created_at: string
  updated_at: string
}

interface User {
  id: number
  full_name: string
  email: string
  role_id?: number
  location_id?: number
  user_roles?: { name: string }
  qcc_locations?: { name: string; type: string; region_id?: number }
}

interface BroadcastMessage {
  id: string
  title: string
  content: string
  sender_id: number
  sender_role: string
  priority: string
  status: string
  created_at: string
  is_read?: boolean
}

export function MessageCenter() {
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [qccUser, setQccUser] = useState<QCCUser | null>(null)
  const [currentUserRole, setCurrentUserRole] = useState<string>("")
  const [messages, setMessages] = useState<Message[]>([])
  const [broadcasts, setBroadcasts] = useState<BroadcastMessage[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [selectedMessage, setSelectedMessage] = useState<Message | null>(null)
  const [selectedBroadcast, setSelectedBroadcast] = useState<BroadcastMessage | null>(null)
  const [composing, setComposing] = useState(false)
  const [broadcastDialogOpen, setBroadcastDialogOpen] = useState(false)
  const [templatesDialogOpen, setTemplatesDialogOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [filterRead, setFilterRead] = useState<"all" | "unread" | "read">("all")
  const [canSendMessages, setCanSendMessages] = useState(false)
  const [activeTab, setActiveTab] = useState<"individual" | "broadcasts">("individual")
  const supabaseRef = useRef(createClient())
  const supabase = supabaseRef.current

  const [composeData, setComposeData] = useState({
    recipient_id: "",
    subject: "",
    content: "",
  })

  const loadCurrentUser = useCallback(async () => {
    try {
      const userData = localStorage.getItem("qcc_user")
      if (userData) {
        const user = JSON.parse(userData)
        setCurrentUser(user)
        
        // Fetch full user details including role and location
        const { data: userDetails, error } = await supabase
          .from("qcc_users")
          .select(`
            *,
            user_roles(name),
            qcc_locations(name, type, region_id)
          `)
          .eq("id", user.id)
          .single()
        
        if (!error && userDetails) {
          const roleName = userDetails.user_roles?.name?.toLowerCase() || ""
          
          setCurrentUserRole(roleName)
          setQccUser(userDetails as QCCUser)
          
          const canSendRoles = [
            "admin",
            "regional manager",
            "head office executive",
            "head office account head",
            "head office head of department",
            "head office central store keeper",
            "head office central stores keeper",
            "ho central store keeper",
            "ho central stores keeper",
          ]
          const canSend =
            canSendRoles.includes(roleName) ||
            (roleName.includes("nsawam") && (roleName.includes("store keeper") || roleName.includes("stores keeper")))
          
          setCanSendMessages(canSend)
        }
      }
    } catch (error) {
      console.error("Failed to load current user:", error)
    }
  }, [supabase])

  const loadUsers = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from("qcc_users")
        .select(`
          id, full_name, email, role_id, location_id,
          user_roles(name),
          qcc_locations(name, type, region_id)
        `)
        .eq("status", "active")
        .order("full_name")

      if (error) throw error
      setUsers(data || [])
    } catch (error) {
      console.error("Failed to load users:", error)
    }
  }, [supabase])

  const allowedRecipients = useMemo(() => {
    if (!currentUser || users.length === 0) return []

    const roleName = currentUserRole.toLowerCase()

    if (roleName === "admin") {
      return users.filter((u) => u.id !== currentUser.id)
    }

    const currentUserData = users.find((u) => u.id === currentUser.id)
    if (!currentUserData) return []

    const currentRegionId = currentUserData.qcc_locations?.region_id
    const currentLocationId = currentUserData.location_id

    const canGlobalSend = [
      "admin",
      "regional manager",
      "head office executive",
      "head office account head",
      "head office head of department",
      "head office central store keeper",
      "head office central stores keeper",
      "ho central store keeper",
      "ho central stores keeper",
    ].includes(roleName) || (roleName.includes("nsawam") && (roleName.includes("store keeper") || roleName.includes("stores keeper")))

    if (canGlobalSend) {
      return users.filter((u) => u.id !== currentUser.id)
    }

    if (roleName.includes("regional") && roleName.includes("head")) {
      return users.filter((u) => {
        if (u.id === currentUser.id) return false
        return u.qcc_locations?.region_id === currentRegionId || u.location_id === currentLocationId
      })
    }

    if (roleName.includes("district") && roleName.includes("head")) {
      return users.filter((u) => u.id !== currentUser.id && u.location_id === currentLocationId)
    }

    return []
  }, [currentUser, users, currentUserRole])

  const loadMessages = useCallback(async () => {
    if (!currentUser) return

    try {
      const { data, error } = await supabase
        .from("messages")
        .select("*")
        .or(`sender_id.eq.${currentUser.id},recipient_id.eq.${currentUser.id}`)
        .order("created_at", { ascending: false })
        .is("deleted_at", null)

      if (error) throw error
      setMessages(data || [])
    } catch (error) {
      console.error("Failed to load messages:", error)
    }
  }, [currentUser, supabase])

  const loadBroadcasts = useCallback(async () => {
    if (!currentUser) return

    try {
      const response = await fetch("/api/messages/broadcasts", { cache: "no-store" })
      if (!response.ok) throw new Error("Failed to fetch broadcasts")
      
      const { broadcasts: broadcastData } = await response.json()
      setBroadcasts(broadcastData || [])
    } catch (error) {
      console.error("Failed to load broadcasts:", error)
    }
  }, [currentUser])

  const refreshMailbox = useCallback(async () => {
    if (!currentUser?.id) return
    await Promise.all([loadMessages(), loadBroadcasts()])
  }, [currentUser?.id, loadMessages, loadBroadcasts])

  useEffect(() => {
    loadCurrentUser()
    loadUsers()
  }, [loadCurrentUser, loadUsers])

  useEffect(() => {
    if (!currentUser?.id) return

    refreshMailbox()

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refreshMailbox()
      }
    }

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") {
        refreshMailbox()
      }
    }, 60000)

    document.addEventListener("visibilitychange", onVisibilityChange)

    return () => {
      clearInterval(interval)
      document.removeEventListener("visibilitychange", onVisibilityChange)
    }
  }, [currentUser?.id, refreshMailbox])

  const handleSendMessage = useCallback(async () => {
    if (!currentUser || !composeData.recipient_id || !composeData.content) {
      toast.error("Please fill in all required fields (recipient and message)")
      return
    }

    setLoading(true)
    try {
      const { error } = await supabase.from("messages").insert({
        sender_id: currentUser.id,
        recipient_id: Number.parseInt(composeData.recipient_id, 10),
        subject: composeData.subject || "No Subject",
        content: composeData.content,
        is_read: false,
      })

      if (error) throw error

      toast.success("Message sent successfully!")
      setComposeData({ recipient_id: "", subject: "", content: "" })
      setComposing(false)
      await refreshMailbox()
    } catch (error: any) {
      console.error("Send message error:", error)
      toast.error(error?.message || "Could not send message. Please try again.")
    } finally {
      setLoading(false)
    }
  }, [currentUser, composeData, supabase, refreshMailbox])

  const markAsRead = useCallback(async (messageId: string) => {
    try {
      const { error } = await supabase
        .from("messages")
        .update({ is_read: true })
        .eq("id", messageId)

      if (error) throw error
      setMessages((prev) => prev.map((message) => message.id === messageId ? { ...message, is_read: true } : message))
    } catch (error) {
      console.error("Failed to mark as read:", error)
    }
  }, [supabase])

  const deleteMessage = useCallback(async (messageId: string) => {
    try {
      const { error } = await supabase
        .from("messages")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", messageId)

      if (error) throw error
      setMessages((prev) => prev.filter((message) => message.id !== messageId))
      setSelectedMessage((prev) => prev?.id === messageId ? null : prev)
      toast.success("Message deleted")
    } catch (error) {
      toast.error("Failed to delete message")
    }
  }, [supabase])

  const userNameMap = useMemo(
    () => new Map(users.map((user) => [user.id, user.full_name || "Unknown User"])),
    [users]
  )

  const getSenderName = useCallback((userId: number) => {
    return userNameMap.get(userId) || "Unknown User"
  }, [userNameMap])

  const getRecipientName = useCallback((userId: number) => {
    return userNameMap.get(userId) || "Unknown User"
  }, [userNameMap])

  const normalizedSearchTerm = searchTerm.trim().toLowerCase()

  const filteredMessages = useMemo(() => {
    return messages.filter((msg) => {
      const isRelevant = msg.sender_id === currentUser?.id || msg.recipient_id === currentUser?.id
      const matchesSearch =
        normalizedSearchTerm.length === 0 ||
        getSenderName(msg.sender_id).toLowerCase().includes(normalizedSearchTerm) ||
        msg.subject.toLowerCase().includes(normalizedSearchTerm) ||
        msg.content.toLowerCase().includes(normalizedSearchTerm)
      const matchesFilter =
        filterRead === "all" ||
        (filterRead === "unread" && !msg.is_read) ||
        (filterRead === "read" && msg.is_read)

      return isRelevant && matchesSearch && matchesFilter
    })
  }, [messages, currentUser?.id, normalizedSearchTerm, filterRead, getSenderName])

  const unreadCount = useMemo(
    () => messages.filter((m) => m.recipient_id === currentUser?.id && !m.is_read).length,
    [messages, currentUser?.id]
  )

  const unreadBroadcastCount = useMemo(
    () => broadcasts.filter((broadcast) => !broadcast.is_read).length,
    [broadcasts]
  )

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/">
            <Button variant="outline" size="sm" className="gap-2">
              <ArrowLeft className="h-4 w-4" />
              Dashboard
            </Button>
          </Link>
          <div className="space-y-1">
            <h2 className="text-2xl font-bold flex items-center gap-2">
              <MessageSquare className="h-6 w-6 text-primary" />
              Message Center
            </h2>
            <p className="text-sm text-muted-foreground">
              Communicate with your team members
            </p>
          </div>
        </div>
        {!canSendMessages && currentUser && (
          <div className="text-xs text-muted-foreground border border-border rounded-md px-3 py-2 bg-muted/40">
            Only Admin, Regional Store Heads, District Store Heads, and Head Office Store Keepers can send messages.
          </div>
        )}
        <div className="flex gap-2">
          {canSendMessages && (
            <>
              <Button
                onClick={() => setBroadcastDialogOpen(true)}
                className="gap-2"
                variant="outline"
              >
                <Megaphone className="h-4 w-4" />
                Send Broadcast
              </Button>
              <Button
                onClick={() => setTemplatesDialogOpen(true)}
                className="gap-2"
                variant="outline"
              >
                Manage Templates
              </Button>
            </>
          )}
          {canSendMessages && (
            <Dialog open={composing} onOpenChange={setComposing}>
              <DialogTrigger asChild>
                <Button className="gap-2">
                  <Plus className="h-4 w-4" />
                  New Message
                </Button>
              </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Send a Message</DialogTitle>
              <DialogDescription>
                Send a message to a colleague
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="recipient">Recipient</Label>
                <Select
                  value={composeData.recipient_id}
                  onValueChange={(value) =>
                    setComposeData({ ...composeData, recipient_id: value })
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select a recipient" />
                  </SelectTrigger>
                  <SelectContent>
                    {allowedRecipients.length > 0 ? (
                      allowedRecipients.map((user) => (
                        <SelectItem key={user.id} value={user.id.toString()}>
                          {user.full_name} {user.qcc_locations?.name ? `(${user.qcc_locations.name})` : ""}
                        </SelectItem>
                      ))
                    ) : (
                      <SelectItem value="none" disabled>No recipients available</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="subject">Subject</Label>
                <Input
                  id="subject"
                  placeholder="Message subject (optional)"
                  value={composeData.subject}
                  onChange={(e) =>
                    setComposeData({ ...composeData, subject: e.target.value })
                  }
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="content">Message</Label>
                <Textarea
                  id="content"
                  placeholder="Type your message here..."
                  rows={5}
                  value={composeData.content}
                  onChange={(e) =>
                    setComposeData({ ...composeData, content: e.target.value })
                  }
                />
              </div>

              <Button
                onClick={handleSendMessage}
                disabled={loading || !composeData.recipient_id || !composeData.content}
                className="w-full gap-2"
              >
                {loading ? (
                  <>
                    <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    Send Message
                  </>
                )}
              </Button>
            </div>
          </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {/* Tab Switcher */}
      <div className="flex gap-2 border-b">
        <Button
          variant={activeTab === "individual" ? "default" : "ghost"}
          size="sm"
          onClick={() => setActiveTab("individual")}
          className="gap-2"
        >
          <Mail className="h-4 w-4" />
          Individual Messages
        </Button>
        <Button
          variant={activeTab === "broadcasts" ? "default" : "ghost"}
          size="sm"
          onClick={() => setActiveTab("broadcasts")}
          className="gap-2"
        >
          <Megaphone className="h-4 w-4" />
          Broadcasts
          {unreadBroadcastCount > 0 && (
            <Badge variant="secondary" className="ml-1">
              {unreadBroadcastCount}
            </Badge>
          )}
        </Button>
      </div>

      {/* Individual Messages Tab */}
      {activeTab === "individual" && (
      <div className="grid gap-4 md:grid-cols-3">
        {/* Messages List */}
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg">Messages</CardTitle>
            {unreadCount > 0 && (
              <div className="text-sm text-amber-600">
                {unreadCount} unread message{unreadCount !== 1 ? "s" : ""}
              </div>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Search and Filter */}
            <div className="space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search messages..."
                  className="pl-9"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>

              <div className="flex gap-2">
                {(["all", "unread", "read"] as const).map((filter) => (
                  <Button
                    key={filter}
                    variant={filterRead === filter ? "default" : "outline"}
                    size="sm"
                    onClick={() => setFilterRead(filter)}
                  >
                    {filter.charAt(0).toUpperCase() + filter.slice(1)}
                  </Button>
                ))}
              </div>
            </div>

            {/* Messages */}
            <ScrollArea className="h-96 border rounded-lg p-4">
              {filteredMessages.length > 0 ? (
                <div className="space-y-2">
                  {filteredMessages.map((msg) => (
                    <button
                      key={msg.id}
                      onClick={() => {
                        setSelectedMessage(msg)
                        if (!msg.is_read) {
                          markAsRead(msg.id)
                        }
                      }}
                      className={`w-full text-left p-3 rounded-lg border transition-colors ${
                        selectedMessage?.id === msg.id
                          ? "bg-primary/10 border-primary"
                          : "border-border hover:bg-muted"
                      } ${!msg.is_read ? "bg-blue-50 dark:bg-blue-950/30" : ""}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-sm line-clamp-1">
                            {msg.sender_id === currentUser?.id
                              ? `To: ${getRecipientName(msg.recipient_id)}`
                              : getSenderName(msg.sender_id)}
                          </p>
                          <p className="text-xs text-muted-foreground line-clamp-1">
                            {msg.subject}
                          </p>
                        </div>
                        {!msg.is_read && msg.recipient_id === currentUser?.id && (
                          <div className="h-2 w-2 rounded-full bg-blue-600 flex-shrink-0 mt-1.5" />
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                  <Mail className="h-8 w-8 mb-2 opacity-50" />
                  <p className="text-sm">No messages</p>
                </div>
              )}
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Message Details */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Message Details</CardTitle>
          </CardHeader>
          <CardContent>
            {selectedMessage ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">From</p>
                  <p className="font-medium">
                    {selectedMessage.sender_id === currentUser?.id
                      ? "You"
                      : getSenderName(selectedMessage.sender_id)}
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">To</p>
                  <p className="font-medium">
                    {selectedMessage.recipient_id === currentUser?.id
                      ? "You"
                      : getRecipientName(selectedMessage.recipient_id)}
                  </p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">Subject</p>
                  <p className="font-medium">{selectedMessage.subject}</p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    Sent
                  </p>
                  <p className="text-sm">
                    {formatDistanceToNow(new Date(selectedMessage.created_at), {
                      addSuffix: true,
                    })}
                  </p>
                </div>

                <div className="pt-4 border-t">
                  <p className="text-xs text-muted-foreground mb-2">Message</p>
                  <p className="text-sm whitespace-pre-wrap">
                    {selectedMessage.content}
                  </p>
                </div>

                <div className="flex gap-2 pt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    className="flex-1 gap-2"
                    onClick={() =>
                      deleteMessage(selectedMessage.id)
                    }
                  >
                    <Trash2 className="h-4 w-4" />
                    Delete
                  </Button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-80 text-muted-foreground">
                <MessageSquare className="h-8 w-8 mb-2 opacity-50" />
                <p className="text-sm text-center">
                  Select a message to view details
                </p>
            </div>
          )}
          </CardContent>
        </Card>
      </div>
      )}

      {/* Broadcasts Tab */}
      {activeTab === "broadcasts" && (
      <div className="grid gap-4 md:grid-cols-3">
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="text-lg">Broadcast Messages</CardTitle>
            {unreadBroadcastCount > 0 && (
              <div className="text-sm text-amber-600">
                {unreadBroadcastCount} unread broadcast{unreadBroadcastCount !== 1 ? "s" : ""}
              </div>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            <ScrollArea className="h-96 border rounded-lg p-4">
              {broadcasts.length > 0 ? (
                <div className="space-y-2">
                  {broadcasts.map((broadcast) => (
                    <button
                      key={broadcast.id}
                      onClick={() => setSelectedBroadcast(broadcast)}
                      className={`w-full text-left p-3 rounded-lg border transition-colors ${
                        selectedBroadcast?.id === broadcast.id
                          ? "bg-primary/10 border-primary"
                          : "border-border hover:bg-muted"
                      } ${!broadcast.is_read ? "bg-blue-50 dark:bg-blue-950/30" : ""}`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <p className="font-medium text-sm line-clamp-1">{broadcast.title}</p>
                          <p className="text-xs text-muted-foreground line-clamp-1">
                            {broadcast.sender_role}
                          </p>
                        </div>
                        {!broadcast.is_read && (
                          <div className="h-2 w-2 rounded-full bg-blue-600 flex-shrink-0 mt-1.5" />
                        )}
                      </div>
                    </button>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-muted-foreground">
                  <Megaphone className="h-8 w-8 mb-2 opacity-50" />
                  <p className="text-sm">No broadcasts received</p>
                </div>
              )}
            </ScrollArea>
          </CardContent>
        </Card>

        {/* Broadcast Details */}
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Broadcast Details</CardTitle>
          </CardHeader>
          <CardContent>
            {selectedBroadcast ? (
              <div className="space-y-4">
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">Title</p>
                  <p className="font-medium">{selectedBroadcast.title}</p>
                </div>

                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">Priority</p>
                  <Badge className={
                    selectedBroadcast.priority === "urgent" ? "bg-red-100 text-red-800" :
                    selectedBroadcast.priority === "high" ? "bg-orange-100 text-orange-800" :
                    selectedBroadcast.priority === "medium" ? "bg-yellow-100 text-yellow-800" :
                    "bg-blue-100 text-blue-800"
                  }>
                    {selectedBroadcast.priority.charAt(0).toUpperCase() + selectedBroadcast.priority.slice(1)}
                  </Badge>
                </div>

                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <Clock className="h-3 w-3" />
                    Sent
                  </p>
                  <p className="text-sm">
                    {formatDistanceToNow(new Date(selectedBroadcast.created_at), {
                      addSuffix: true,
                    })}
                  </p>
                </div>

                <div className="pt-4 border-t">
                  <p className="text-xs text-muted-foreground mb-2">Message</p>
                  <p className="text-sm whitespace-pre-wrap">{selectedBroadcast.content}</p>
                </div>
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center h-40 text-muted-foreground">
                <MessageSquare className="h-8 w-8 mb-2 opacity-50" />
                <p className="text-sm">Select a broadcast to view details</p>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
      )}

      {/* Broadcast Composer Modal */}
      <BroadcastComposer
        open={broadcastDialogOpen}
        onOpenChange={setBroadcastDialogOpen}
        currentUser={qccUser}
        onSuccess={() => {
          loadBroadcasts()
        }}
      />

      {/* Message Templates Modal */}
      <MessageTemplatesModal
        open={templatesDialogOpen}
        onOpenChange={setTemplatesDialogOpen}
        currentUser={qccUser}
      />
    </div>
  )
}
