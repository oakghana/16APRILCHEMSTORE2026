"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { ProgressBar } from "@/components/ui/progress"
import { Eye, EyeOff, Clock, CheckCircle2, Users } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { formatDistanceToNow, format } from "date-fns"

interface BroadcastMessage {
  id: string
  title: string
  content: string
  sender_id: number
  sender_role: string
  priority: string
  status: string
  created_at: string
  broadcast_scope?: Record<string, any>
}

interface ReadReceipt {
  recipient_id: number
  is_read: boolean
  read_at: string | null
  user_full_name: string
  user_email: string
}

interface BroadcastStatsProps {
  messageId: string
  message: BroadcastMessage
}

const PRIORITY_COLORS: Record<string, string> = {
  low: "bg-blue-100 text-blue-800",
  medium: "bg-yellow-100 text-yellow-800",
  high: "bg-orange-100 text-orange-800",
  urgent: "bg-red-100 text-red-800",
}

export function BroadcastStatsPanel({ messageId, message }: BroadcastStatsProps) {
  const [readReceipts, setReadReceipts] = useState<ReadReceipt[]>([])
  const [loading, setLoading] = useState(true)
  const [totalRecipients, setTotalRecipients] = useState(0)
  const [readCount, setReadCount] = useState(0)

  useEffect(() => {
    loadReadReceipts()
  }, [messageId])

  const loadReadReceipts = async () => {
    try {
      setLoading(true)
      const supabase = createClient()

      const { data: receipts, error } = await supabase
        .from("broadcast_recipients")
        .select(
          `
          recipient_id,
          is_read,
          read_at,
          qcc_users!recipient_id(full_name, email)
        `
        )
        .eq("broadcast_message_id", messageId)

      if (error) throw error

      const formattedReceipts = receipts?.map((receipt) => ({
        recipient_id: receipt.recipient_id,
        is_read: receipt.is_read,
        read_at: receipt.read_at,
        user_full_name: receipt.qcc_users?.full_name || "Unknown",
        user_email: receipt.qcc_users?.email || "",
      })) || []

      setReadReceipts(formattedReceipts)
      setTotalRecipients(formattedReceipts.length)
      setReadCount(formattedReceipts.filter((r) => r.is_read).length)
    } catch (error) {
      console.error("Error loading read receipts:", error)
    } finally {
      setLoading(false)
    }
  }

  const readPercentage = totalRecipients > 0 ? (readCount / totalRecipients) * 100 : 0

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Recipients
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-muted-foreground" />
              <div className="text-2xl font-bold">{totalRecipients}</div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Read
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-green-600" />
              <div className="text-2xl font-bold">{readCount}</div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Unread
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center gap-2">
              <EyeOff className="w-4 h-4 text-orange-600" />
              <div className="text-2xl font-bold">{totalRecipients - readCount}</div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Read Rate Progress */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Read Rate</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-2">
            <div className="w-full bg-slate-200 rounded-full h-2">
              <div
                className="bg-green-600 h-2 rounded-full transition-all duration-300"
                style={{ width: `${readPercentage}%` }}
              />
            </div>
            <div className="text-sm text-muted-foreground">
              {readPercentage.toFixed(0)}% read ({readCount}/{totalRecipients})
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Message Details */}
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between">
            <div>
              <CardTitle className="text-base">{message.title}</CardTitle>
              <CardDescription>
                Sent {formatDistanceToNow(new Date(message.created_at), { addSuffix: true })}
              </CardDescription>
            </div>
            <Badge
              className={PRIORITY_COLORS[message.priority] || "bg-gray-100 text-gray-800"}
            >
              {message.priority.charAt(0).toUpperCase() + message.priority.slice(1)}
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          <div className="whitespace-pre-wrap text-sm text-muted-foreground">
            {message.content}
          </div>
        </CardContent>
      </Card>

      {/* Read Receipts List */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Recipient Status</CardTitle>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-center text-muted-foreground">Loading...</div>
          ) : readReceipts.length === 0 ? (
            <div className="text-center text-muted-foreground">No recipients</div>
          ) : (
            <div className="space-y-2">
              {readReceipts.map((receipt) => (
                <div
                  key={receipt.recipient_id}
                  className="flex items-center justify-between p-2 border rounded-lg"
                >
                  <div>
                    <div className="text-sm font-medium">{receipt.user_full_name}</div>
                    <div className="text-xs text-muted-foreground">{receipt.user_email}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    {receipt.is_read ? (
                      <>
                        <CheckCircle2 className="w-4 h-4 text-green-600" />
                        <span className="text-xs text-muted-foreground">
                          Read {receipt.read_at && format(new Date(receipt.read_at), "MMM d, HH:mm")}
                        </span>
                      </>
                    ) : (
                      <>
                        <Clock className="w-4 h-4 text-yellow-600" />
                        <span className="text-xs text-muted-foreground">Unread</span>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
