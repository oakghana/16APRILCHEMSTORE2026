"use client"

import { useState, useEffect } from "react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { createClient } from "@/lib/supabase/client"
import { formatDistanceToNow } from "date-fns"
import { Bell, Send, CheckCheck, Clock, X, RefreshCw, Users } from "lucide-react"
import { cn } from "@/lib/utils"

interface BroadcastMessage {
  id: string
  title: string
  content: string
  priority: string
  sender_id: number
  sender_name?: string
  created_at: string
  is_read?: boolean
  read_at?: string | null
  broadcast_recipients?: Array<{ id: string; is_read: boolean; read_at: string | null }>
  read_count?: number
  total_recipients?: number
  read_percentage?: number
}

interface BroadcastMessagesProps {
  currentUser: any
}

const PRIORITY_CONFIG: Record<string, { label: string; cls: string; dot: string }> = {
  urgent: { label: "Urgent",  cls: "bg-red-50 text-red-700 border-red-200",     dot: "bg-red-500" },
  high:   { label: "High",    cls: "bg-orange-50 text-orange-700 border-orange-200", dot: "bg-orange-500" },
  medium: { label: "Medium",  cls: "bg-blue-50 text-blue-700 border-blue-200",   dot: "bg-blue-500" },
  low:    { label: "Low",     cls: "bg-green-50 text-green-700 border-green-200", dot: "bg-green-500" },
}

export function BroadcastMessages({ currentUser }: BroadcastMessagesProps) {
  const [receivedMessages, setReceivedMessages] = useState<BroadcastMessage[]>([])
  const [sentMessages, setSentMessages] = useState<BroadcastMessage[]>([])
  const [loading, setLoading] = useState(false)
  const [selectedMessage, setSelectedMessage] = useState<BroadcastMessage | null>(null)
  const [tab, setTab] = useState<"inbox" | "sent">("inbox")

  useEffect(() => {
    if (currentUser?.id) loadBroadcasts()
  }, [currentUser?.id])

  const loadBroadcasts = async () => {
    if (!currentUser?.id) return
    setLoading(true)
    try {
      const res = await fetch(`/api/broadcasts/get?userId=${currentUser.id}`)
      const data = await res.json()
      if (data.received_broadcasts) setReceivedMessages(data.received_broadcasts)
      if (data.sent_broadcasts)     setSentMessages(data.sent_broadcasts)
    } catch (e) {
      console.error("Failed to load broadcasts:", e)
    } finally {
      setLoading(false)
    }
  }

  const markAsRead = async (msg: BroadcastMessage) => {
    if (msg.is_read) return
    try {
      await fetch("/api/broadcasts/mark-read", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messageId: msg.id,
          recipientId: currentUser?.id,
        }),
      })
      const now = new Date().toISOString()
      setReceivedMessages(prev =>
        prev.map(m => m.id === msg.id ? { ...m, is_read: true, read_at: now } : m)
      )
      setSelectedMessage(prev => prev?.id === msg.id ? { ...prev, is_read: true, read_at: now } : prev)
    } catch (e) {
      console.error("Failed to mark read:", e)
    }
  }

  const handleSelect = async (msg: BroadcastMessage) => {
    setSelectedMessage(msg)
    // Auto-mark as read when the user opens the message
    if (!msg.is_read) {
      await markAsRead(msg)
    }
  }

  const unreadCount = receivedMessages.filter(m => !m.is_read).length
  const activeList = tab === "inbox" ? receivedMessages : sentMessages

  const pCfg = (p: string) => PRIORITY_CONFIG[p] || PRIORITY_CONFIG.low

  return (
    <div className="flex h-[calc(100vh-260px)] min-h-[480px] border border-border rounded-xl overflow-hidden bg-background shadow-sm">
      {/* ── Left panel: message list ── */}
      <div className="w-80 flex-shrink-0 border-r border-border flex flex-col">
        {/* Tab bar */}
        <div className="flex border-b border-border">
          <button
            onClick={() => { setTab("inbox"); setSelectedMessage(null) }}
            className={cn(
              "flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium transition-colors",
              tab === "inbox"
                ? "border-b-2 border-primary text-primary bg-primary/5"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Bell className="h-4 w-4" />
            Inbox
            {unreadCount > 0 && (
              <span className="bg-primary text-primary-foreground text-xs rounded-full px-1.5 py-0.5 leading-none font-bold">
                {unreadCount}
              </span>
            )}
          </button>
          <button
            onClick={() => { setTab("sent"); setSelectedMessage(null) }}
            className={cn(
              "flex-1 flex items-center justify-center gap-2 py-3 text-sm font-medium transition-colors",
              tab === "sent"
                ? "border-b-2 border-primary text-primary bg-primary/5"
                : "text-muted-foreground hover:text-foreground"
            )}
          >
            <Send className="h-4 w-4" />
            Sent ({sentMessages.length})
          </button>
        </div>

        {/* Refresh */}
        <div className="px-3 py-2 border-b border-border flex items-center justify-between">
          <span className="text-xs text-muted-foreground">
            {tab === "inbox" ? `${receivedMessages.length} message${receivedMessages.length !== 1 ? "s" : ""}` : `${sentMessages.length} sent`}
          </span>
          <Button variant="ghost" size="sm" onClick={loadBroadcasts} disabled={loading} className="h-7 w-7 p-0">
            <RefreshCw className={cn("h-3.5 w-3.5", loading && "animate-spin")} />
          </Button>
        </div>

        {/* List */}
        <div className="flex-1 overflow-y-auto">
          {activeList.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full gap-3 text-muted-foreground py-12">
              {tab === "inbox" ? <Bell className="h-10 w-10 opacity-20" /> : <Send className="h-10 w-10 opacity-20" />}
              <p className="text-sm">{tab === "inbox" ? "No messages" : "Nothing sent yet"}</p>
            </div>
          ) : (
            activeList.map((msg) => {
              const cfg = pCfg(msg.priority)
              const isSelected = selectedMessage?.id === msg.id
              const isUnread = tab === "inbox" && !msg.is_read
              return (
                <button
                  key={msg.id}
                  onClick={() => handleSelect(msg)}
                  className={cn(
                    "w-full text-left px-4 py-3 border-b border-border/50 transition-colors hover:bg-muted/50",
                    isSelected && "bg-primary/8 border-l-2 border-l-primary",
                    isUnread && !isSelected && "bg-blue-50/40"
                  )}
                >
                  <div className="flex items-start gap-2">
                    {isUnread && (
                      <span className="mt-1.5 w-2 h-2 rounded-full bg-primary flex-shrink-0" />
                    )}
                    {!isUnread && tab === "inbox" && (
                      <span className="mt-1.5 w-2 h-2 rounded-full flex-shrink-0" />
                    )}
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-1 mb-0.5">
                        <span className={cn("text-sm font-medium truncate", isUnread ? "text-foreground" : "text-muted-foreground")}>
                          {msg.title}
                        </span>
                        <span className={cn("w-2 h-2 rounded-full flex-shrink-0", cfg.dot)} title={cfg.label} />
                      </div>
                      <p className="text-xs text-muted-foreground truncate mb-1">
                        {tab === "inbox"
                          ? `From ${msg.sender_name ?? "Unknown"}`
                          : `${msg.read_count ?? 0}/${msg.total_recipients ?? 0} read`}
                      </p>
                      <p className="text-xs text-muted-foreground/70">
                        {formatDistanceToNow(new Date(msg.created_at), { addSuffix: true })}
                      </p>
                    </div>
                  </div>
                </button>
              )
            })
          )}
        </div>
      </div>

      {/* ── Right panel: message detail ── */}
      <div className="flex-1 flex flex-col overflow-hidden">
        {selectedMessage ? (
          <>
            {/* Header */}
            <div className="px-6 py-4 border-b border-border flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 flex-wrap mb-1">
                  <h2 className="text-lg font-semibold leading-tight">{selectedMessage.title}</h2>
                  <Badge
                    variant="outline"
                    className={cn("text-xs font-medium", pCfg(selectedMessage.priority).cls)}
                  >
                    {pCfg(selectedMessage.priority).label}
                  </Badge>
                  {tab === "inbox" && selectedMessage.is_read && (
                    <span className="flex items-center gap-1 text-xs text-muted-foreground">
                      <CheckCheck className="h-3.5 w-3.5 text-green-600" />
                      Read
                    </span>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  {tab === "inbox"
                    ? `From ${selectedMessage.sender_name ?? "Unknown"} · ${formatDistanceToNow(new Date(selectedMessage.created_at), { addSuffix: true })}`
                    : `Sent ${formatDistanceToNow(new Date(selectedMessage.created_at), { addSuffix: true })}`}
                </p>
              </div>
              <Button variant="ghost" size="sm" className="h-8 w-8 p-0 flex-shrink-0" onClick={() => setSelectedMessage(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Body */}
            <div className="flex-1 overflow-y-auto px-6 py-5">
              <p className="text-sm leading-relaxed whitespace-pre-wrap text-foreground">
                {selectedMessage.content}
              </p>

              {/* Acknowledgment footer — inbox only */}
              {tab === "inbox" && (
                <div className="mt-6 pt-4 border-t border-border">
                  {selectedMessage.is_read ? (
                    <div className="flex items-center gap-2 text-sm text-green-700 bg-green-50 border border-green-200 rounded-lg px-4 py-2.5">
                      <CheckCheck className="h-4 w-4 shrink-0" />
                      <span className="font-medium">Acknowledged</span>
                      {selectedMessage.read_at && (
                        <span className="text-green-600 text-xs ml-auto">
                          {formatDistanceToNow(new Date(selectedMessage.read_at), { addSuffix: true })}
                        </span>
                      )}
                    </div>
                  ) : (
                    <Button
                      onClick={() => markAsRead(selectedMessage)}
                      className="flex items-center gap-2 bg-primary hover:bg-primary/90"
                      size="sm"
                    >
                      <CheckCheck className="h-4 w-4" />
                      Mark as Read / Acknowledge
                    </Button>
                  )}
                </div>
              )}
            </div>

            {/* Delivery stats for sent messages */}
            {tab === "sent" && (
              <div className="px-6 py-4 border-t border-border bg-muted/30">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">
                  Delivery Statistics
                </h4>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2 text-sm">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    <span className="font-medium">{selectedMessage.total_recipients ?? 0}</span>
                    <span className="text-muted-foreground">recipients</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <CheckCheck className="h-4 w-4 text-green-600" />
                    <span className="font-medium">{selectedMessage.read_count ?? 0}</span>
                    <span className="text-muted-foreground">read</span>
                  </div>
                </div>
                <div className="mt-3">
                  <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                    <span>Read rate</span>
                    <span>
                      {selectedMessage.total_recipients
                        ? Math.round(((selectedMessage.read_count ?? 0) / selectedMessage.total_recipients) * 100)
                        : 0}%
                    </span>
                  </div>
                  <Progress
                    value={selectedMessage.total_recipients
                      ? ((selectedMessage.read_count ?? 0) / selectedMessage.total_recipients) * 100
                      : 0}
                    className="h-1.5"
                  />
                </div>
              </div>
            )}
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-muted-foreground">
            <Bell className="h-16 w-16 opacity-10" />
            <p className="text-sm font-medium">Select a message to read</p>
            <p className="text-xs opacity-60">
              {unreadCount > 0 ? `You have ${unreadCount} unread message${unreadCount !== 1 ? "s" : ""}` : "All messages are read"}
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
