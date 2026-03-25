"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  CheckCircle2,
  XCircle,
  Clock,
  Package,
  AlertTriangle,
  RefreshCw,
  Send,
  Inbox,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth"
import { formatCurrency } from "@/lib/utils/currency"

interface PendingConfirmation {
  id: number
  issuance_id: number
  chemical_name: string
  quantity: number
  unit: string
  issued_by_name: string
  issued_by_role: string
  from_location: string
  to_location: string
  issuance_date: string
  requisition_number: string
  purpose: string
  unit_price: number
  total_cost: number
  confirmation_status: "pending" | "confirmed" | "rejected"
  created_at: string
}

interface SentIssuance {
  id: number
  chemical_name: string
  quantity: number
  unit: string
  issued_to_name: string
  issued_to_role: string
  from_location: string
  to_location: string
  issuance_date: string
  requisition_number: string
  confirmation_status: "pending" | "confirmed" | "rejected"
  confirmed_at: string | null
  rejection_reason: string | null
}

export function IssuanceConfirmation() {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState("pending")
  const [pendingConfirmations, setPendingConfirmations] = useState<PendingConfirmation[]>([])
  const [sentIssuances, setSentIssuances] = useState<SentIssuance[]>([])
  const [confirmedIssuances, setConfirmedIssuances] = useState<PendingConfirmation[]>([])
  const [rejectedIssuances, setRejectedIssuances] = useState<PendingConfirmation[]>([])
  const [loading, setLoading] = useState(false)
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false)
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false)
  const [selectedIssuance, setSelectedIssuance] = useState<PendingConfirmation | null>(null)
  const [rejectionReason, setRejectionReason] = useState("")

  const loadPendingConfirmations = async () => {
    if (!user) return

    try {
      setLoading(true)
      const supabase = createClient()

      // Load issuances where current user is the recipient and status is pending
      const { data: issuances, error } = await supabase
        .from("chemical_issuances")
        .select(`
          id,
          requisition_number,
          chemical_id,
          issued_to,
          issued_by,
          from_location_id,
          to_location_id,
          number_of_units,
          unit_price,
          total_cost,
          purpose,
          issuance_date,
          confirmation_status,
          created_at
        `)
        .eq("issued_to", user.id)
        .eq("confirmation_status", "pending")
        .or("is_deactivated.is.null,is_deactivated.eq.false")
        .order("created_at", { ascending: false })

      if (error) throw error

      // Fetch related data
      const [chemicalsRes, usersRes, locationsRes] = await Promise.all([
        supabase.from("chemicals").select("id, name, measurement_unit"),
        supabase.from("qcc_users").select("id, full_name, user_roles(name)"),
        supabase.from("qcc_locations").select("id, name"),
      ])

      const chemicalsMap = new Map(chemicalsRes.data?.map(c => [c.id, c]) || [])
      const usersMap = new Map(usersRes.data?.map(u => [u.id, u]) || [])
      const locationsMap = new Map(locationsRes.data?.map(l => [l.id, l]) || [])

      const enrichedIssuances: PendingConfirmation[] = (issuances || []).map(issuance => {
        const chemical = chemicalsMap.get(issuance.chemical_id)
        const issuedBy = usersMap.get(issuance.issued_by)
        const fromLocation = locationsMap.get(issuance.from_location_id)
        const toLocation = locationsMap.get(issuance.to_location_id)

        return {
          id: issuance.id,
          issuance_id: issuance.id,
          chemical_name: chemical?.name || "Unknown",
          quantity: issuance.number_of_units,
          unit: chemical?.measurement_unit || "units",
          issued_by_name: issuedBy?.full_name || "Unknown",
          issued_by_role: issuedBy?.user_roles?.name || "Unknown",
          from_location: fromLocation?.name || "Unknown",
          to_location: toLocation?.name || "Unknown",
          issuance_date: issuance.issuance_date,
          requisition_number: issuance.requisition_number,
          purpose: issuance.purpose || "",
          unit_price: issuance.unit_price || 0,
          total_cost: issuance.total_cost || 0,
          confirmation_status: issuance.confirmation_status || "pending",
          created_at: issuance.created_at,
        }
      })

      setPendingConfirmations(enrichedIssuances)
    } catch (error: any) {
      console.error("Error loading pending confirmations:", error)
      toast.error("Failed to load pending confirmations")
    } finally {
      setLoading(false)
    }
  }

  const loadSentIssuances = async () => {
    if (!user) return

    try {
      const supabase = createClient()

      // Load issuances sent by current user
      const { data: issuances, error } = await supabase
        .from("chemical_issuances")
        .select(`
          id,
          requisition_number,
          chemical_id,
          issued_to,
          from_location_id,
          to_location_id,
          number_of_units,
          issuance_date,
          confirmation_status,
          confirmed_at,
          rejection_reason
        `)
        .eq("issued_by", user.id)
        .or("is_deactivated.is.null,is_deactivated.eq.false")
        .order("created_at", { ascending: false })

      if (error) throw error

      // Fetch related data
      const [chemicalsRes, usersRes, locationsRes] = await Promise.all([
        supabase.from("chemicals").select("id, name, measurement_unit"),
        supabase.from("qcc_users").select("id, full_name, user_roles(name)"),
        supabase.from("qcc_locations").select("id, name"),
      ])

      const chemicalsMap = new Map(chemicalsRes.data?.map(c => [c.id, c]) || [])
      const usersMap = new Map(usersRes.data?.map(u => [u.id, u]) || [])
      const locationsMap = new Map(locationsRes.data?.map(l => [l.id, l]) || [])

      const enrichedIssuances: SentIssuance[] = (issuances || []).map(issuance => {
        const chemical = chemicalsMap.get(issuance.chemical_id)
        const issuedTo = usersMap.get(issuance.issued_to)
        const fromLocation = locationsMap.get(issuance.from_location_id)
        const toLocation = locationsMap.get(issuance.to_location_id)

        return {
          id: issuance.id,
          chemical_name: chemical?.name || "Unknown",
          quantity: issuance.number_of_units,
          unit: chemical?.measurement_unit || "units",
          issued_to_name: issuedTo?.full_name || "Unknown",
          issued_to_role: issuedTo?.user_roles?.name || "Unknown",
          from_location: fromLocation?.name || "Unknown",
          to_location: toLocation?.name || "Unknown",
          issuance_date: issuance.issuance_date,
          requisition_number: issuance.requisition_number,
          confirmation_status: issuance.confirmation_status || "pending",
          confirmed_at: issuance.confirmed_at,
          rejection_reason: issuance.rejection_reason,
        }
      })

      setSentIssuances(enrichedIssuances)
    } catch (error: any) {
      console.error("Error loading sent issuances:", error)
    }
  }

  const loadConfirmedIssuances = async () => {
    if (!user) return

    try {
      const supabase = createClient()

      const { data: issuances, error } = await supabase
        .from("chemical_issuances")
        .select(`
          id,
          requisition_number,
          chemical_id,
          issued_to,
          issued_by,
          from_location_id,
          to_location_id,
          number_of_units,
          unit_price,
          total_cost,
          purpose,
          issuance_date,
          confirmation_status,
          confirmed_at,
          created_at
        `)
        .eq("issued_to", user.id)
        .eq("confirmation_status", "confirmed")
        .or("is_deactivated.is.null,is_deactivated.eq.false")
        .order("confirmed_at", { ascending: false })
        .limit(50)

      if (error) throw error

      // Fetch related data
      const [chemicalsRes, usersRes, locationsRes] = await Promise.all([
        supabase.from("chemicals").select("id, name, measurement_unit"),
        supabase.from("qcc_users").select("id, full_name, user_roles(name)"),
        supabase.from("qcc_locations").select("id, name"),
      ])

      const chemicalsMap = new Map(chemicalsRes.data?.map(c => [c.id, c]) || [])
      const usersMap = new Map(usersRes.data?.map(u => [u.id, u]) || [])
      const locationsMap = new Map(locationsRes.data?.map(l => [l.id, l]) || [])

      const enrichedIssuances: PendingConfirmation[] = (issuances || []).map(issuance => {
        const chemical = chemicalsMap.get(issuance.chemical_id)
        const issuedBy = usersMap.get(issuance.issued_by)
        const fromLocation = locationsMap.get(issuance.from_location_id)
        const toLocation = locationsMap.get(issuance.to_location_id)

        return {
          id: issuance.id,
          issuance_id: issuance.id,
          chemical_name: chemical?.name || "Unknown",
          quantity: issuance.number_of_units,
          unit: chemical?.measurement_unit || "units",
          issued_by_name: issuedBy?.full_name || "Unknown",
          issued_by_role: issuedBy?.user_roles?.name || "Unknown",
          from_location: fromLocation?.name || "Unknown",
          to_location: toLocation?.name || "Unknown",
          issuance_date: issuance.issuance_date,
          requisition_number: issuance.requisition_number,
          purpose: issuance.purpose || "",
          unit_price: issuance.unit_price || 0,
          total_cost: issuance.total_cost || 0,
          confirmation_status: "confirmed",
          created_at: issuance.created_at,
        }
      })

      setConfirmedIssuances(enrichedIssuances)
    } catch (error: any) {
      console.error("Error loading confirmed issuances:", error)
    }
  }

  const loadRejectedIssuances = async () => {
    if (!user) return

    try {
      const supabase = createClient()

      const { data: issuances, error } = await supabase
        .from("chemical_issuances")
        .select(`
          id,
          requisition_number,
          chemical_id,
          issued_to,
          issued_by,
          from_location_id,
          to_location_id,
          number_of_units,
          unit_price,
          total_cost,
          purpose,
          issuance_date,
          confirmation_status,
          rejection_reason,
          created_at
        `)
        .eq("issued_to", user.id)
        .eq("confirmation_status", "rejected")
        .or("is_deactivated.is.null,is_deactivated.eq.false")
        .order("created_at", { ascending: false })
        .limit(50)

      if (error) throw error

      // Fetch related data
      const [chemicalsRes, usersRes, locationsRes] = await Promise.all([
        supabase.from("chemicals").select("id, name, measurement_unit"),
        supabase.from("qcc_users").select("id, full_name, user_roles(name)"),
        supabase.from("qcc_locations").select("id, name"),
      ])

      const chemicalsMap = new Map(chemicalsRes.data?.map(c => [c.id, c]) || [])
      const usersMap = new Map(usersRes.data?.map(u => [u.id, u]) || [])
      const locationsMap = new Map(locationsRes.data?.map(l => [l.id, l]) || [])

      const enrichedIssuances: PendingConfirmation[] = (issuances || []).map(issuance => {
        const chemical = chemicalsMap.get(issuance.chemical_id)
        const issuedBy = usersMap.get(issuance.issued_by)
        const fromLocation = locationsMap.get(issuance.from_location_id)
        const toLocation = locationsMap.get(issuance.to_location_id)

        return {
          id: issuance.id,
          issuance_id: issuance.id,
          chemical_name: chemical?.name || "Unknown",
          quantity: issuance.number_of_units,
          unit: chemical?.measurement_unit || "units",
          issued_by_name: issuedBy?.full_name || "Unknown",
          issued_by_role: issuedBy?.user_roles?.name || "Unknown",
          from_location: fromLocation?.name || "Unknown",
          to_location: toLocation?.name || "Unknown",
          issuance_date: issuance.issuance_date,
          requisition_number: issuance.requisition_number,
          purpose: issuance.purpose || "",
          unit_price: issuance.unit_price || 0,
          total_cost: issuance.total_cost || 0,
          confirmation_status: "rejected",
          created_at: issuance.created_at,
        }
      })

      setRejectedIssuances(enrichedIssuances)
    } catch (error: any) {
      console.error("Error loading rejected issuances:", error)
    }
  }

  const handleConfirmIssuance = async () => {
    if (!selectedIssuance || !user) return

    try {
      setLoading(true)
      const supabase = createClient()

      // Update issuance confirmation status
      const { error: updateError } = await supabase
        .from("chemical_issuances")
        .update({
          confirmation_status: "confirmed",
          confirmed_at: new Date().toISOString(),
          confirmed_by: user.id,
        })
        .eq("id", selectedIssuance.id)

      if (updateError) throw updateError

      // Now deduct from sender's stock and add to receiver's stock
      // Get chemical and location info
      const { data: issuanceData } = await supabase
        .from("chemical_issuances")
        .select("chemical_id, from_location_id, to_location_id, number_of_units")
        .eq("id", selectedIssuance.id)
        .single()

      if (issuanceData) {
        // Deduct from sender's stock
        const { data: senderStock } = await supabase
          .from("chemical_stock")
          .select("id, current_stock")
          .eq("chemical_id", issuanceData.chemical_id)
          .eq("location_id", issuanceData.from_location_id)
          .single()

        if (senderStock) {
          await supabase
            .from("chemical_stock")
            .update({
              current_stock: Math.max(0, senderStock.current_stock - issuanceData.number_of_units),
            })
            .eq("id", senderStock.id)
        }

        // Add to receiver's stock
        const { data: receiverStock } = await supabase
          .from("chemical_stock")
          .select("id, current_stock")
          .eq("chemical_id", issuanceData.chemical_id)
          .eq("location_id", issuanceData.to_location_id)
          .single()

        if (receiverStock) {
          await supabase
            .from("chemical_stock")
            .update({
              current_stock: receiverStock.current_stock + issuanceData.number_of_units,
            })
            .eq("id", receiverStock.id)
        } else {
          // Create new stock record for receiver
          await supabase.from("chemical_stock").insert({
            chemical_id: issuanceData.chemical_id,
            location_id: issuanceData.to_location_id,
            current_stock: issuanceData.number_of_units,
            minimum_stock: 0,
            maximum_stock: 10000,
          })
        }
      }

      // Create notification for the issuer
      const { data: issuance } = await supabase
        .from("chemical_issuances")
        .select("issued_by")
        .eq("id", selectedIssuance.id)
        .single()

      if (issuance?.issued_by) {
        await supabase.from("notifications").insert({
          recipient_id: issuance.issued_by,
          notification_type_id: "issuance_confirmed",
          title: "Issuance Confirmed",
          message: `${user.full_name} confirmed receipt of ${selectedIssuance.quantity} ${selectedIssuance.unit} of ${selectedIssuance.chemical_name}`,
          severity: "INFO",
          data: { issuance_id: selectedIssuance.id },
        })
      }

      toast.success("Issuance confirmed successfully!", {
        description: `Stock has been updated for ${selectedIssuance.chemical_name}`,
      })

      setConfirmDialogOpen(false)
      setSelectedIssuance(null)
      loadPendingConfirmations()
      loadConfirmedIssuances()
      loadSentIssuances()
    } catch (error: any) {
      console.error("Error confirming issuance:", error)
      toast.error("Failed to confirm issuance", { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  const handleRejectIssuance = async () => {
    if (!selectedIssuance || !user || !rejectionReason.trim()) {
      toast.error("Please provide a reason for rejection")
      return
    }

    try {
      setLoading(true)
      const supabase = createClient()

      // Update issuance with rejection
      const { error: updateError } = await supabase
        .from("chemical_issuances")
        .update({
          confirmation_status: "rejected",
          rejection_reason: rejectionReason,
          rejected_at: new Date().toISOString(),
          rejected_by: user.id,
        })
        .eq("id", selectedIssuance.id)

      if (updateError) throw updateError

      // Create notification for the issuer
      const { data: issuance } = await supabase
        .from("chemical_issuances")
        .select("issued_by")
        .eq("id", selectedIssuance.id)
        .single()

      if (issuance?.issued_by) {
        await supabase.from("notifications").insert({
          recipient_id: issuance.issued_by,
          notification_type_id: "issuance_rejected",
          title: "Issuance Rejected",
          message: `${user.full_name} rejected the issuance of ${selectedIssuance.quantity} ${selectedIssuance.unit} of ${selectedIssuance.chemical_name}. Reason: ${rejectionReason}`,
          severity: "WARNING",
          data: { issuance_id: selectedIssuance.id, reason: rejectionReason },
        })
      }

      toast.success("Issuance rejected", {
        description: "The issuer has been notified of your rejection",
      })

      setRejectDialogOpen(false)
      setSelectedIssuance(null)
      setRejectionReason("")
      loadPendingConfirmations()
      loadRejectedIssuances()
      loadSentIssuances()
    } catch (error: any) {
      console.error("Error rejecting issuance:", error)
      toast.error("Failed to reject issuance", { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (user) {
      loadPendingConfirmations()
      loadSentIssuances()
      loadConfirmedIssuances()
      loadRejectedIssuances()
    }
  }, [user])

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return (
          <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
            <Clock className="h-3 w-3 mr-1" />
            Pending
          </Badge>
        )
      case "confirmed":
        return (
          <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Confirmed
          </Badge>
        )
      case "rejected":
        return (
          <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
            <XCircle className="h-3 w-3 mr-1" />
            Rejected
          </Badge>
        )
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  const IssuanceCard = ({
    issuance,
    showActions = false,
    type = "received",
  }: {
    issuance: PendingConfirmation | SentIssuance
    showActions?: boolean
    type?: "received" | "sent"
  }) => (
    <Card className="mb-3 hover:shadow-md transition-shadow">
      <CardContent className="p-4">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-2">
              <Package className="h-4 w-4 text-primary" />
              <span className="font-semibold">{issuance.chemical_name}</span>
              {getStatusBadge(issuance.confirmation_status)}
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm text-muted-foreground">
              <div>
                <span className="font-medium">Quantity:</span>{" "}
                {issuance.quantity} {issuance.unit}
              </div>
              <div>
                <span className="font-medium">REQ No:</span>{" "}
                {issuance.requisition_number}
              </div>
              <div>
                <span className="font-medium">From:</span> {issuance.from_location}
              </div>
              <div>
                <span className="font-medium">To:</span> {issuance.to_location}
              </div>
              {type === "received" && "issued_by_name" in issuance && (
                <div>
                  <span className="font-medium">Issued By:</span>{" "}
                  {issuance.issued_by_name} ({issuance.issued_by_role})
                </div>
              )}
              {type === "sent" && "issued_to_name" in issuance && (
                <div>
                  <span className="font-medium">Issued To:</span>{" "}
                  {issuance.issued_to_name} ({issuance.issued_to_role})
                </div>
              )}
              <div>
                <span className="font-medium">Date:</span>{" "}
                {new Date(issuance.issuance_date).toLocaleDateString()}
              </div>
              {"total_cost" in issuance && issuance.total_cost > 0 && (
                <div>
                  <span className="font-medium">Value:</span>{" "}
                  {formatCurrency(issuance.total_cost)}
                </div>
              )}
            </div>
            {"purpose" in issuance && issuance.purpose && (
              <div className="mt-2 text-sm">
                <span className="font-medium text-muted-foreground">Purpose:</span>{" "}
                {issuance.purpose}
              </div>
            )}
            {"rejection_reason" in issuance && issuance.rejection_reason && (
              <div className="mt-2 p-2 bg-red-50 rounded text-sm">
                <span className="font-medium text-red-700">Rejection Reason:</span>{" "}
                <span className="text-red-600">{issuance.rejection_reason}</span>
              </div>
            )}
          </div>
          {showActions && (
            <div className="flex gap-2 ml-4">
              <Button
                size="sm"
                onClick={() => {
                  setSelectedIssuance(issuance as PendingConfirmation)
                  setConfirmDialogOpen(true)
                }}
                className="bg-green-600 hover:bg-green-700"
              >
                <CheckCircle2 className="h-4 w-4 mr-1" />
                Confirm
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSelectedIssuance(issuance as PendingConfirmation)
                  setRejectDialogOpen(true)
                }}
                className="text-red-600 border-red-200 hover:bg-red-50"
              >
                <XCircle className="h-4 w-4 mr-1" />
                Reject
              </Button>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Issuance Confirmations</h2>
          <p className="text-muted-foreground">
            Confirm or reject chemicals issued to you
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            loadPendingConfirmations()
            loadSentIssuances()
            loadConfirmedIssuances()
            loadRejectedIssuances()
          }}
          disabled={loading}
        >
          <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {pendingConfirmations.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
              <span className="font-medium text-amber-800">
                You have {pendingConfirmations.length} pending confirmation
                {pendingConfirmations.length > 1 ? "s" : ""}
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="pending" className="relative">
            <Inbox className="h-4 w-4 mr-2" />
            Pending
            {pendingConfirmations.length > 0 && (
              <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-amber-500 text-white text-xs flex items-center justify-center">
                {pendingConfirmations.length}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="sent">
            <Send className="h-4 w-4 mr-2" />
            Sent
          </TabsTrigger>
          <TabsTrigger value="confirmed">
            <CheckCircle2 className="h-4 w-4 mr-2" />
            Confirmed
          </TabsTrigger>
          <TabsTrigger value="rejected">
            <XCircle className="h-4 w-4 mr-2" />
            Rejected
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="mt-4">
          <ScrollArea className="h-[500px]">
            {pendingConfirmations.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <CheckCircle2 className="h-12 w-12 mx-auto text-green-500 mb-4" />
                  <p className="text-muted-foreground">No pending confirmations</p>
                </CardContent>
              </Card>
            ) : (
              pendingConfirmations.map((issuance) => (
                <IssuanceCard
                  key={issuance.id}
                  issuance={issuance}
                  showActions
                  type="received"
                />
              ))
            )}
          </ScrollArea>
        </TabsContent>

        <TabsContent value="sent" className="mt-4">
          <ScrollArea className="h-[500px]">
            {sentIssuances.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <Send className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No issuances sent yet</p>
                </CardContent>
              </Card>
            ) : (
              sentIssuances.map((issuance) => (
                <IssuanceCard
                  key={issuance.id}
                  issuance={issuance}
                  type="sent"
                />
              ))
            )}
          </ScrollArea>
        </TabsContent>

        <TabsContent value="confirmed" className="mt-4">
          <ScrollArea className="h-[500px]">
            {confirmedIssuances.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <CheckCircle2 className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No confirmed issuances</p>
                </CardContent>
              </Card>
            ) : (
              confirmedIssuances.map((issuance) => (
                <IssuanceCard
                  key={issuance.id}
                  issuance={issuance}
                  type="received"
                />
              ))
            )}
          </ScrollArea>
        </TabsContent>

        <TabsContent value="rejected" className="mt-4">
          <ScrollArea className="h-[500px]">
            {rejectedIssuances.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <XCircle className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No rejected issuances</p>
                </CardContent>
              </Card>
            ) : (
              rejectedIssuances.map((issuance) => (
                <IssuanceCard
                  key={issuance.id}
                  issuance={issuance}
                  type="received"
                />
              ))
            )}
          </ScrollArea>
        </TabsContent>
      </Tabs>

      {/* Confirm Dialog */}
      <Dialog open={confirmDialogOpen} onOpenChange={setConfirmDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirm Receipt of Chemicals</DialogTitle>
            <DialogDescription>
              By confirming, you acknowledge that you have received the following
              chemicals and the stock will be updated accordingly.
            </DialogDescription>
          </DialogHeader>
          {selectedIssuance && (
            <div className="space-y-3 py-4">
              <div className="p-4 bg-muted rounded-lg">
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="font-medium">Chemical:</span>{" "}
                    {selectedIssuance.chemical_name}
                  </div>
                  <div>
                    <span className="font-medium">Quantity:</span>{" "}
                    {selectedIssuance.quantity} {selectedIssuance.unit}
                  </div>
                  <div>
                    <span className="font-medium">From:</span>{" "}
                    {selectedIssuance.from_location}
                  </div>
                  <div>
                    <span className="font-medium">REQ No:</span>{" "}
                    {selectedIssuance.requisition_number}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 p-3 rounded">
                <AlertTriangle className="h-4 w-4" />
                <span>
                  Stock will be deducted from the sender and added to your location
                </span>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleConfirmIssuance}
              disabled={loading}
              className="bg-green-600 hover:bg-green-700"
            >
              {loading ? "Confirming..." : "Confirm Receipt"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Dialog */}
      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Issuance</DialogTitle>
            <DialogDescription>
              Please provide a reason for rejecting this issuance. The issuer will
              be notified of your rejection.
            </DialogDescription>
          </DialogHeader>
          {selectedIssuance && (
            <div className="space-y-4 py-4">
              <div className="p-4 bg-muted rounded-lg">
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="font-medium">Chemical:</span>{" "}
                    {selectedIssuance.chemical_name}
                  </div>
                  <div>
                    <span className="font-medium">Quantity:</span>{" "}
                    {selectedIssuance.quantity} {selectedIssuance.unit}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="rejection-reason">Reason for Rejection *</Label>
                <Textarea
                  id="rejection-reason"
                  placeholder="Enter the reason for rejection..."
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  rows={3}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleRejectIssuance}
              disabled={loading || !rejectionReason.trim()}
              variant="destructive"
            >
              {loading ? "Rejecting..." : "Reject Issuance"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
