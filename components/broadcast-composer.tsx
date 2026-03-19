"use client"

import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Badge } from "@/components/ui/badge"
import { AlertCircle, Send, Loader2, AlertTriangle } from "lucide-react"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import type { QCCUser } from "@/lib/auth"

interface BroadcastComposerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentUser: QCCUser | null
  onSuccess?: () => void
}

interface RecipientGroup {
  role: string
  count: number
  selected: boolean
}

const PRIORITY_LEVELS = [
  { value: "low", label: "Low", color: "bg-blue-100 text-blue-800" },
  { value: "medium", label: "Medium", color: "bg-yellow-100 text-yellow-800" },
  { value: "high", label: "High", color: "bg-orange-100 text-orange-800" },
  { value: "urgent", label: "Urgent", color: "bg-red-100 text-red-800" },
]

const CATEGORIES = [
  "General Update",
  "Stock Alert",
  "Safety Notice",
  "Schedule Change",
  "Training",
  "Maintenance",
  "Emergency",
  "Other",
]

export function BroadcastComposer({
  open,
  onOpenChange,
  currentUser,
  onSuccess,
}: BroadcastComposerProps) {
  const [step, setStep] = useState<"type" | "recipients" | "compose" | "preview">("type")
  const [messageType, setMessageType] = useState<"individual" | "broadcast">("broadcast")
  const [priority, setPriority] = useState("high")
  const [category, setCategory] = useState("")
  const [title, setTitle] = useState("")
  const [content, setContent] = useState("")
  const [loading, setLoading] = useState(false)
  const [selectedRecipients, setSelectedRecipients] = useState<number[]>([])
  const [recipients, setRecipients] = useState<RecipientGroup[]>([])
  const [recipientUsers, setRecipientUsers] = useState<QCCUser[]>([])
  const [broadcastScope, setBroadcastScope] = useState<{
    targetRoles?: string[]
    locationIds?: number[]
    regionIds?: number[]
  }>({})

  useEffect(() => {
    if (open && currentUser) {
      loadRecipients()
    }
  }, [open, currentUser])

  const loadRecipients = async () => {
    try {
      const supabase = createClient()

      // Get users based on current user's role hierarchy
      const recipientRoles = getAccessibleRoles()

      const { data: users, error } = await supabase
        .from("qcc_users")
        .select(
          `
          id,
          full_name,
          email,
          role_id,
          location_id,
          user_roles(name),
          qcc_locations(name, type, region_id)
        `
        )
        .in("user_roles.name", recipientRoles)
        .eq("status", "active")

      if (error) throw error

      setRecipientUsers(users || [])

      // Group by role for broadcast
      const roleGroups: Record<string, number> = {}
      users?.forEach((user) => {
        const roleName = user.user_roles?.name || "Unknown"
        roleGroups[roleName] = (roleGroups[roleName] || 0) + 1
      })

      const groupedRecipients = Object.entries(roleGroups).map(([role, count]) => ({
        role,
        count,
        selected: false,
      }))

      setRecipients(groupedRecipients)
    } catch (error) {
      console.error("Error loading recipients:", error)
      toast.error("Failed to load recipients")
    }
  }

  const getAccessibleRoles = (): string[] => {
    if (!currentUser) return []

    const roleName = currentUser.user_roles?.name || ""

    const roleHierarchy: Record<string, string[]> = {
      Admin: [
        "Admin",
        "Head Office Central Stores Keeper",
        "Regional Store Keeper",
        "District Store Keeper",
        "Head Office Staff",
        "Regional Staff",
        "District Staff",
      ],
      "Head Office Central Stores Keeper": [
        "Head Office Central Stores Keeper",
        "Regional Store Keeper",
        "District Store Keeper",
        "Head Office Staff",
        "Regional Staff",
        "District Staff",
      ],
      "Regional Store Keeper": [
        "District Store Keeper",
        "Regional Staff",
        "District Staff",
      ],
      "District Store Keeper": ["District Staff"],
    }

    return roleHierarchy[roleName] || []
  }

  const handleRecipientToggle = (role: string) => {
    setRecipients(
      recipients.map((r) =>
        r.role === role ? { ...r, selected: !r.selected } : r
      )
    )
  }

  const getSelectedRecipientsCount = () => {
    return recipientUsers.filter((user) => {
      const roleName = user.user_roles?.name || ""
      const isRoleSelected = recipients.find(
        (r) => r.role === roleName && r.selected
      )
      return !!isRoleSelected
    }).length
  }

  const handleSendBroadcast = async () => {
    if (!currentUser || !title.trim() || !content.trim()) {
      toast.error("Please fill in all required fields")
      return
    }

    if (messageType === "broadcast" && recipients.filter((r) => r.selected).length === 0) {
      toast.error("Please select at least one recipient group")
      return
    }

    setLoading(true)
    try {
      const supabase = createClient()

      // Get recipient IDs based on selected roles
      const selectedRoles = recipients.filter((r) => r.selected).map((r) => r.role)
      const recipientIds = recipientUsers
        .filter((user) => selectedRoles.includes(user.user_roles?.name || ""))
        .map((user) => user.id)

      // Create broadcast message
      const { data: broadcast, error: broadcastError } = await supabase
        .from("broadcast_messages")
        .insert({
          sender_id: currentUser.id,
          sender_role: currentUser.user_roles?.name || "Unknown",
          message_type: "broadcast_role",
          title,
          content,
          priority,
          broadcast_scope: {
            targetRoles: selectedRoles,
          },
          status: "sent",
        })
        .select()
        .single()

      if (broadcastError) throw broadcastError

      // Create recipient records
      if (recipientIds.length > 0) {
        const recipientRecords = recipientIds.map((id) => ({
          broadcast_message_id: broadcast.id,
          recipient_id: id,
          is_read: false,
        }))

        const { error: recipientError } = await supabase
          .from("broadcast_recipients")
          .insert(recipientRecords)

        if (recipientError) throw recipientError
      }

      toast.success(
        `Broadcast sent to ${recipientIds.length} recipient${recipientIds.length !== 1 ? "s" : ""}`
      )
      
      // Reset form
      setTitle("")
      setContent("")
      setCategory("")
      setPriority("high")
      setRecipients(recipients.map((r) => ({ ...r, selected: false })))
      setStep("type")
      onOpenChange(false)
      
      if (onSuccess) {
        onSuccess()
      }
    } catch (error) {
      console.error("Error sending broadcast:", error)
      toast.error("Failed to send broadcast message")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Send Message</DialogTitle>
          <DialogDescription>
            {step === "type" && "Choose message type"}
            {step === "recipients" && "Select recipients"}
            {step === "compose" && "Compose your message"}
            {step === "preview" && "Review before sending"}
          </DialogDescription>
        </DialogHeader>

        {/* Step 1: Message Type */}
        {step === "type" && (
          <div className="space-y-4">
            <div className="grid gap-4">
              <Button
                variant="outline"
                className="h-24 justify-start p-4 text-left"
                onClick={() => {
                  setMessageType("individual")
                  setStep("recipients")
                }}
              >
                <div>
                  <div className="font-semibold">Individual Message</div>
                  <div className="text-sm text-muted-foreground">
                    Send to one specific person
                  </div>
                </div>
              </Button>

              <Button
                variant="outline"
                className="h-24 justify-start p-4 text-left"
                onClick={() => {
                  setMessageType("broadcast")
                  setStep("recipients")
                }}
              >
                <div>
                  <div className="font-semibold">Broadcast Message</div>
                  <div className="text-sm text-muted-foreground">
                    Send to multiple recipients by role or location
                  </div>
                </div>
              </Button>
            </div>
          </div>
        )}

        {/* Step 2: Recipients */}
        {step === "recipients" && (
          <div className="space-y-4">
            {messageType === "broadcast" && recipients.length > 0 && (
              <div className="space-y-3">
                <Label>Select Recipient Groups</Label>
                {recipients.map((group) => (
                  <div
                    key={group.role}
                    className="flex items-center space-x-2 p-3 border rounded-lg hover:bg-slate-50"
                  >
                    <Checkbox
                      id={group.role}
                      checked={group.selected}
                      onCheckedChange={() => handleRecipientToggle(group.role)}
                    />
                    <label
                      htmlFor={group.role}
                      className="flex-1 cursor-pointer"
                    >
                      <div className="font-medium">{group.role}</div>
                      <div className="text-sm text-muted-foreground">
                        {group.count} user{group.count !== 1 ? "s" : ""}
                      </div>
                    </label>
                  </div>
                ))}
                <div className="pt-2">
                  <Badge variant="secondary">
                    {getSelectedRecipientsCount()} recipients selected
                  </Badge>
                </div>
              </div>
            )}

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setStep("type")}
              >
                Back
              </Button>
              <Button
                onClick={() => setStep("compose")}
                disabled={
                  messageType === "broadcast" &&
                  recipients.filter((r) => r.selected).length === 0
                }
              >
                Continue
              </Button>
            </div>
          </div>
        )}

        {/* Step 3: Compose */}
        {step === "compose" && (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="category">Category (Optional)</Label>
              <Select value={category} onValueChange={setCategory}>
                <SelectTrigger id="category">
                  <SelectValue placeholder="Select a category" />
                </SelectTrigger>
                <SelectContent>
                  {CATEGORIES.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="priority">Priority</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger id="priority">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PRIORITY_LEVELS.map((level) => (
                    <SelectItem key={level.value} value={level.value}>
                      {level.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="title">Title *</Label>
              <Input
                id="title"
                placeholder="Message title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="content">Message *</Label>
              <Textarea
                id="content"
                placeholder="Type your message here..."
                className="min-h-32"
                value={content}
                onChange={(e) => setContent(e.target.value)}
              />
            </div>

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setStep("recipients")}
              >
                Back
              </Button>
              <Button
                onClick={() => setStep("preview")}
                disabled={!title.trim() || !content.trim()}
              >
                Review
              </Button>
            </div>
          </div>
        )}

        {/* Step 4: Preview */}
        {step === "preview" && (
          <div className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">{title}</CardTitle>
                <CardDescription className="space-y-2">
                  <div className="flex gap-2 flex-wrap">
                    {priority && (
                      <Badge className={
                        priority === "urgent" ? "bg-red-100 text-red-800" :
                        priority === "high" ? "bg-orange-100 text-orange-800" :
                        priority === "medium" ? "bg-yellow-100 text-yellow-800" :
                        "bg-blue-100 text-blue-800"
                      }>
                        {priority.charAt(0).toUpperCase() + priority.slice(1)}
                      </Badge>
                    )}
                    {category && <Badge variant="outline">{category}</Badge>}
                  </div>
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="whitespace-pre-wrap text-sm">{content}</div>
              </CardContent>
            </Card>

            {messageType === "broadcast" && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Recipients</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="space-y-2">
                    {recipients
                      .filter((r) => r.selected)
                      .map((group) => (
                        <div key={group.role} className="text-sm">
                          <span className="font-medium">{group.role}:</span> {group.count}{" "}
                          recipient{group.count !== 1 ? "s" : ""}
                        </div>
                      ))}
                    <div className="pt-2 border-t">
                      <span className="font-medium text-sm">
                        Total: {getSelectedRecipientsCount()} recipients
                      </span>
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setStep("compose")}
              >
                Back
              </Button>
              <Button
                onClick={handleSendBroadcast}
                disabled={loading}
                className="gap-2"
              >
                {loading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Sending...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    Send Message
                  </>
                )}
              </Button>
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
