"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { ScrollArea } from "@/components/ui/scroll-area"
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
import { Mail, Send, Trash2, Archive, Search, Plus, MessageSquare, Clock } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/hooks/use-toast"
import { formatDistanceToNow } from "date-fns"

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
}

export function MessageCenter() {
  const { toast } = useToast()
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [users, setUsers] = useState<User[]>([])
  const [selectedMessage, setSelectedMessage] = useState<Message | null>(null)
  const [composing, setComposing] = useState(false)
  const [loading, setLoading] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [filterRead, setFilterRead] = useState<"all" | "unread" | "read">("all")

  const [composeData, setComposeData] = useState({
    recipient_id: "",
    subject: "",
    content: "",
  })

  useEffect(() => {
    loadCurrentUser()
    loadUsers()
  }, [])

  useEffect(() => {
    if (currentUser) {
      loadMessages()
      const interval = setInterval(loadMessages, 30000) // Refresh every 30 seconds
      return () => clearInterval(interval)
    }
  }, [currentUser])

  const loadCurrentUser = async () => {
    try {
      const userData = localStorage.getItem("qcc_user")
      if (userData) {
        setCurrentUser(JSON.parse(userData))
      }
    } catch (error) {
      console.error("Failed to load current user:", error)
    }
  }

  const loadUsers = async () => {
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("qcc_users")
        .select("id, full_name, email")
        .eq("status", "active")
        .order("full_name")

      if (error) throw error
      setUsers(data || [])
    } catch (error) {
      console.error("Failed to load users:", error)
    }
  }

  const loadMessages = async () => {
    if (!currentUser) return

    try {
      const supabase = createClient()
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
  }

  const handleSendMessage = async () => {
    if (!currentUser || !composeData.recipient_id || !composeData.content) {
      toast({
        title: "Error",
        description: "Please fill in all fields",
        variant: "destructive",
      })
      return
    }

    setLoading(true)
    try {
      const supabase = createClient()
      const { error } = await supabase.from("messages").insert({
        sender_id: currentUser.id,
        recipient_id: parseInt(composeData.recipient_id),
        subject: composeData.subject || "No Subject",
        content: composeData.content,
        is_read: false,
      })

      if (error) throw error

      toast({
        title: "Success",
        description: "Message sent successfully",
      })

      setComposeData({ recipient_id: "", subject: "", content: "" })
      setComposing(false)
      loadMessages()
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to send message",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const markAsRead = async (messageId: string) => {
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("messages")
        .update({ is_read: true })
        .eq("id", messageId)

      if (error) throw error
      loadMessages()
    } catch (error) {
      console.error("Failed to mark as read:", error)
    }
  }

  const deleteMessage = async (messageId: string) => {
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("messages")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", messageId)

      if (error) throw error
      loadMessages()
      setSelectedMessage(null)
      toast({
        title: "Success",
        description: "Message deleted",
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to delete message",
        variant: "destructive",
      })
    }
  }

  const getSenderName = (userId: number) => {
    const user = users.find((u) => u.id === userId)
    return user?.full_name || "Unknown User"
  }

  const getRecipientName = (userId: number) => {
    const user = users.find((u) => u.id === userId)
    return user?.full_name || "Unknown User"
  }

  const filteredMessages = messages.filter((msg) => {
    const isRelevant =
      msg.sender_id === currentUser?.id ||
      msg.recipient_id === currentUser?.id
    const matchesSearch =
      getSenderName(msg.sender_id).toLowerCase().includes(searchTerm.toLowerCase()) ||
      msg.subject.toLowerCase().includes(searchTerm.toLowerCase()) ||
      msg.content.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesFilter =
      filterRead === "all" ||
      (filterRead === "unread" && !msg.is_read) ||
      (filterRead === "read" && msg.is_read)

    return isRelevant && matchesSearch && matchesFilter
  })

  const unreadCount = messages.filter(
    (m) => m.recipient_id === currentUser?.id && !m.is_read
  ).length

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="space-y-1">
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <MessageSquare className="h-6 w-6 text-primary" />
            Message Center
          </h2>
          <p className="text-sm text-muted-foreground">
            Communicate with your team members
          </p>
        </div>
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
                    {users
                      .filter((u) => u.id !== currentUser?.id)
                      .map((user) => (
                        <SelectItem key={user.id} value={user.id.toString()}>
                          {user.full_name}
                        </SelectItem>
                      ))}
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
                disabled={loading}
                className="w-full gap-2"
              >
                <Send className="h-4 w-4" />
                Send Message
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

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
    </div>
  )
}
