"use client"

import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  AlertCircle,
  Send,
  Radio,
  MapPin,
  Users,
} from "lucide-react"
import { toast } from "sonner"
import { createClient } from "@/lib/supabase/client"
import type { QCCUser } from "@/lib/auth"

interface BroadcastComposerProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentUser: QCCUser | null
  onSuccess?: () => void
}

export function BroadcastComposer({
  open,
  onOpenChange,
  currentUser,
  onSuccess,
}: BroadcastComposerProps) {
  const [loading, setLoading] = useState(false)
  const [broadcastType, setBroadcastType] = useState<"role" | "location" | "hierarchy">("role")
  const [priority, setPriority] = useState<"low" | "medium" | "high" | "urgent">("medium")
  const [locations, setLocations] = useState<any[]>([])
  const [regions, setRegions] = useState<any[]>([])
  const [selectedLocations, setSelectedLocations] = useState<number[]>([])
  const [selectedRegions, setSelectedRegions] = useState<number[]>([])
  const [recipientCount, setRecipientCount] = useState(0)

  const [formData, setFormData] = useState({
    title: "",
    content: "",
  })

  useEffect(() => {
    if (open) {
      loadLocationsAndRegions()
    }
  }, [open])

  useEffect(() => {
    calculateRecipientCount()
  }, [broadcastType, selectedLocations, selectedRegions])

  const loadLocationsAndRegions = async () => {
    try {
      const supabase = createClient()
      const [locationsRes, regionsRes] = await Promise.all([
        supabase
          .from("qcc_locations")
          .select("id, name, type")
          .eq("active", true),
        supabase
          .from("qcc_regions")
          .select("id, name"),
      ])

      if (locationsRes.data) setLocations(locationsRes.data)
      if (regionsRes.data) setRegions(regionsRes.data)
    } catch (error) {
      console.error("Failed to load locations/regions:", error)
    }
  }

  const calculateRecipientCount = async () => {
    if (!currentUser) return

    try {
      const supabase = createClient()
      let query = supabase.from("qcc_users").select("id", { count: "exact", head: true })

      if (broadcastType === "role") {
        // All staff - simplified for now
        query = query.neq("id", currentUser.id)
      } else if (broadcastType === "location" && selectedLocations.length > 0) {
        query = query.in("location_id", selectedLocations)
      } else if (broadcastType === "hierarchy" && selectedRegions.length > 0) {
        query = query.in("region_id", selectedRegions)
      } else {
        setRecipientCount(0)
        return
      }

      const { count } = await query.eq("status", "active")
      setRecipientCount(count || 0)
    } catch (error) {
      console.error("Failed to calculate recipients:", error)
    }
  }

  const handleSendBroadcast = async () => {
    if (!formData.title || !formData.content) {
      toast.error("Please fill in title and message")
      return
    }

    if (broadcastType === "location" && selectedLocations.length === 0) {
      toast.error("Please select at least one location")
      return
    }

    if (broadcastType === "hierarchy" && selectedRegions.length === 0) {
      toast.error("Please select at least one region")
      return
    }

    setLoading(true)
    try {
      console.log("[v0] Sending broadcast with payload:", {
        title: formData.title,
        content: formData.content,
        priority,
        broadcast_type: broadcastType,
        target_location_ids: selectedLocations,
        target_region_ids: selectedRegions,
        sender_id: currentUser?.id,
        sender_email: currentUser?.email,
      })

      const response = await fetch("/api/broadcasts/send", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: formData.title,
          content: formData.content,
          priority,
          broadcast_type: broadcastType,
          target_location_ids: selectedLocations,
          target_region_ids: selectedRegions,
          sender_id: currentUser?.id,
          sender_email: currentUser?.email,
        }),
      })

      const data = await response.json()
      console.log("[v0] API response:", response.status, data)

      if (!response.ok) {
        console.error("[v0] API error:", data.error)
        throw new Error(data.error || "Failed to send broadcast")
      }

      toast.success(`Broadcast sent to ${data.recipient_count} recipients`)
      setFormData({ title: "", content: "" })
      setSelectedLocations([])
      setSelectedRegions([])
      onOpenChange(false)
      onSuccess?.()
    } catch (error: any) {
      console.error("[v0] Broadcast error:", error)
      toast.error(error.message || "Failed to send broadcast")
    } finally {
      setLoading(false)
    }
  }

  const toggleLocation = (locationId: number) => {
    setSelectedLocations((prev) =>
      prev.includes(locationId)
        ? prev.filter((id) => id !== locationId)
        : [...prev, locationId]
    )
  }

  const toggleRegion = (regionId: number) => {
    setSelectedRegions((prev) =>
      prev.includes(regionId)
        ? prev.filter((id) => id !== regionId)
        : [...prev, regionId]
    )
  }

  const getPriorityColor = (level: string) => {
    switch (level) {
      case "urgent":
        return "bg-red-100 text-red-900 border-red-300 dark:bg-red-950/30 dark:text-red-300 dark:border-red-800"
      case "high":
        return "bg-orange-100 text-orange-900 border-orange-300 dark:bg-orange-950/30 dark:text-orange-300 dark:border-orange-800"
      case "medium":
        return "bg-blue-100 text-blue-900 border-blue-300 dark:bg-blue-950/30 dark:text-blue-300 dark:border-blue-800"
      case "low":
        return "bg-green-100 text-green-900 border-green-300 dark:bg-green-950/30 dark:text-green-300 dark:border-green-800"
      default:
        return "bg-gray-100 text-gray-900 border-gray-300"
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button className="gap-2">
          <Send className="h-4 w-4" />
          Send Broadcast
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Send Broadcast Message</DialogTitle>
          <DialogDescription>
            Send a message to multiple staff members across your hierarchy
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Priority Selection */}
          <div className="space-y-3">
            <Label>Message Priority</Label>
            <div className="flex gap-2 flex-wrap">
              {(["low", "medium", "high", "urgent"] as const).map((level) => (
                <button
                  key={level}
                  onClick={() => setPriority(level)}
                  className={`px-4 py-2 rounded-lg border-2 transition-all ${
                    priority === level
                      ? getPriorityColor(level)
                      : "border-border bg-background hover:border-primary"
                  }`}
                >
                  <span className="capitalize font-medium">{level}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div className="space-y-2">
            <Label htmlFor="title">Message Title</Label>
            <Input
              id="title"
              placeholder="e.g., System Maintenance Notice"
              value={formData.title}
              onChange={(e) => setFormData({ ...formData, title: e.target.value })}
            />
          </div>

          {/* Content */}
          <div className="space-y-2">
            <Label htmlFor="content">Message Content</Label>
            <Textarea
              id="content"
              placeholder="Type your message here..."
              rows={5}
              value={formData.content}
              onChange={(e) => setFormData({ ...formData, content: e.target.value })}
              className="resize-none"
            />
          </div>

          {/* Broadcast Type Selection */}
          <div className="space-y-3">
            <Label>Broadcast Target</Label>
            <Tabs value={broadcastType} onValueChange={(v: any) => setBroadcastType(v)}>
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="role" className="gap-2">
                  <Users className="h-4 w-4" />
                  By Role
                </TabsTrigger>
                <TabsTrigger value="location" className="gap-2">
                  <MapPin className="h-4 w-4" />
                  By Location
                </TabsTrigger>
                <TabsTrigger value="hierarchy" className="gap-2">
                  <Radio className="h-4 w-4" />
                  By Region
                </TabsTrigger>
              </TabsList>

              <TabsContent value="role" className="space-y-4">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Message will be sent to all active staff</CardTitle>
                    <CardDescription>Recipients: All staff members</CardDescription>
                  </CardHeader>
                </Card>
              </TabsContent>

              <TabsContent value="location" className="space-y-4">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Select Locations</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 gap-3 max-h-48 overflow-y-auto">
                      {locations.map((location) => (
                        <button
                          key={location.id}
                          onClick={() => toggleLocation(location.id)}
                          className={`p-3 rounded-lg border-2 text-left transition-all ${
                            selectedLocations.includes(location.id)
                              ? "border-primary bg-primary/10"
                              : "border-border hover:border-primary"
                          }`}
                        >
                          <p className="font-medium text-sm">{location.name}</p>
                          <p className="text-xs text-muted-foreground">{location.type}</p>
                        </button>
                      ))}
                    </div>
                    <p className="text-sm text-muted-foreground mt-3">
                      Selected: {selectedLocations.length} location{selectedLocations.length !== 1 ? "s" : ""}
                    </p>
                  </CardContent>
                </Card>
              </TabsContent>

              <TabsContent value="hierarchy" className="space-y-4">
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-base">Select Regions</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 gap-3 max-h-48 overflow-y-auto">
                      {regions.map((region) => (
                        <button
                          key={region.id}
                          onClick={() => toggleRegion(region.id)}
                          className={`p-3 rounded-lg border-2 text-left transition-all ${
                            selectedRegions.includes(region.id)
                              ? "border-primary bg-primary/10"
                              : "border-border hover:border-primary"
                          }`}
                        >
                          <p className="font-medium text-sm">{region.name}</p>
                        </button>
                      ))}
                    </div>
                    <p className="text-sm text-muted-foreground mt-3">
                      Selected: {selectedRegions.length} region{selectedRegions.length !== 1 ? "s" : ""}
                    </p>
                  </CardContent>
                </Card>
              </TabsContent>
            </Tabs>
          </div>

          {/* Recipient Count */}
          <Card className="bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800">
            <CardContent className="pt-6">
              <p className="text-sm">
                <span className="font-medium">Recipients: </span>
                <span className="text-blue-900 dark:text-blue-300">{recipientCount} staff member{recipientCount !== 1 ? "s" : ""}</span>
              </p>
            </CardContent>
          </Card>

          {/* Urgency Warning */}
          {priority === "urgent" && (
            <div className="flex gap-3 p-3 bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-900 rounded-lg">
              <AlertCircle className="h-5 w-5 text-red-600 dark:text-red-400 flex-shrink-0 mt-0.5" />
              <p className="text-sm text-red-900 dark:text-red-300">
                This message will be marked as urgent and highlighted for all recipients.
              </p>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex gap-3 justify-end pt-4">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSendBroadcast}
              disabled={loading || !formData.title || !formData.content || recipientCount === 0}
              className="gap-2"
            >
              {loading ? (
                <>
                  <div className="h-4 w-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  Sending...
                </>
              ) : (
                <>
                  <Send className="h-4 w-4" />
                  Send Broadcast
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
