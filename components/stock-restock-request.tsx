"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/lib/auth"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { AlertTriangle, Plus, CheckCircle2, XCircle, Clock, RefreshCw, Edit2, Trash2, ChevronDown } from "lucide-react"
import { RestockRequestWorkflowTimeline } from "./restock-request-workflow-display"

interface RestockRequest {
  id: number
  chemical_id: number
  chemical_name: string
  requesting_location_id: number
  requesting_location_name: string
  requesting_location_type: string
  requested_quantity: number
  quantity_requested?: number // mapped field
  measurement_unit: string
  unit: string
  reason: string
  status: string
  regional_status?: string
  ho_status?: string
  zonal_status?: string
  requesting_officer_id: number
  requesting_officer_role: string
  requested_by_name?: string
  regional_manager_id?: number
  approved_by_regional_manager_name?: string
  ho_executive_id?: number
  approved_by_ho_executive_name?: string
  zonal_officer_id?: number
  source_location_id?: number
  source_location_name?: string
  rejection_reason?: string
  regional_notes?: string
  ho_notes?: string
  zonal_notes?: string
  created_at: string
  updated_at: string
}

interface Chemical {
  id: number
  name: string
  measurement_unit: string
}

interface Location {
  id: number
  name: string
  location_type: string
}

export function StockRestockRequest() {
  const { user } = useAuth()
  const [loading, setLoading] = useState(false)
  const [restockRequests, setRestockRequests] = useState<RestockRequest[]>([])
  const [pendingApprovals, setPendingApprovals] = useState<RestockRequest[]>([])
  const [chemicals, setChemicals] = useState<Chemical[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [availableSourceLocations, setAvailableSourceLocations] = useState<Location[]>([])
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [approveDialogOpen, setApproveDialogOpen] = useState(false)
  const [selectedRequest, setSelectedRequest] = useState<RestockRequest | null>(null)
  const [selectedSourceLocation, setSelectedSourceLocation] = useState("")
  const [rejectionReason, setRejectionReason] = useState("")
  const [expandedRequestId, setExpandedRequestId] = useState<number | null>(null)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [editingRequest, setEditingRequest] = useState<RestockRequest | null>(null)
  const [editQuantity, setEditQuantity] = useState("")
  const [editReason, setEditReason] = useState("")
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [deletingRequest, setDeletingRequest] = useState<RestockRequest | null>(null)

  // Line items state for multiple chemicals in one request
  interface LineItem {
    id: string
    chemical_id: string
    quantity_requested: string
  }

  const [lineItems, setLineItems] = useState<LineItem[]>([
    { id: "1", chemical_id: "", quantity_requested: "" }
  ])
  const [requestReason, setRequestReason] = useState("")

  const [restockForm, setRestockForm] = useState({
    chemical_id: "",
    quantity_requested: "",
    reason: "",
  })

  // Check user role
  const isDistrictOfficer = user?.user_roles?.name === "District Officer"
  const isZonalOfficer = user?.user_roles?.name === "Zonal Officer"
  const isRegionalManager = user?.user_roles?.name === "Regional Manager"
  const isHOExecutive = user?.user_roles?.name === "Head Office Executive"
  const isAdmin = user?.user_roles?.name === "Admin"

  const canRequestRestock = isDistrictOfficer || isZonalOfficer || isRegionalManager || isAdmin
  const canApproveAsRegionalManager = isRegionalManager || isAdmin
  const canApproveAsHOExecutive = isHOExecutive || isAdmin

  useEffect(() => {
    loadChemicals()
    loadLocations()
    loadRestockRequests()
    if (canApproveAsRegionalManager || canApproveAsHOExecutive) {
      loadPendingApprovals()
    }
  }, [])

  const loadChemicals = async () => {
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("chemicals")
        .select("id, name, measurement_unit")
        .eq("active", true)
        .order("name")

      if (error) throw error
      setChemicals(data || [])
    } catch (error: any) {
      console.error("[v0] Error loading chemicals:", error)
    }
  }

  const loadLocations = async () => {
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("qcc_locations")
        .select("id, name, location_type")
        .eq("active", true)
        .order("name")

      if (error) throw error
      setLocations(data || [])
    } catch (error: any) {
      console.error("Error loading locations:", error)
    }
  }

  const loadRestockRequests = async () => {
    try {
      const supabase = createClient()
      
      let query = supabase
        .from("stock_restock_requests")
        .select(`
          *,
          chemicals(name, measurement_unit),
          requesting_location:qcc_locations!requesting_location_id(name, type),
          source_location:qcc_locations!source_location_id(name),
          requesting_officer:qcc_users!requesting_officer_id(full_name),
          regional_manager:qcc_users!regional_manager_id(full_name),
          ho_executive:qcc_users!ho_executive_id(full_name)
        `)

      // Filter by requesting location for non-admin users
      if (!isAdmin) {
        if (isDistrictOfficer || isZonalOfficer) {
          // Get user's location
          const { data: userData } = await supabase
            .from("qcc_users")
            .select("location_id")
            .eq("id", user?.id)
            .single()

          if (userData) {
            query = query.eq("requesting_location_id", userData.location_id)
          }
        }
      }

      const { data, error } = await query.order("created_at", { ascending: false })

      if (error) throw error
      
      const formattedData = data?.map(req => ({
        ...req,
        chemical_name: req.chemicals?.name,
        unit: req.chemicals?.measurement_unit || req.measurement_unit,
        quantity_requested: req.requested_quantity,
        requesting_location_name: req.requesting_location?.name,
        requesting_location_type: req.requesting_location?.type,
        source_location_name: req.source_location?.name,
        requested_by_name: req.requesting_officer?.full_name,
        approved_by_regional_manager_name: req.regional_manager?.full_name,
        approved_by_ho_executive_name: req.ho_executive?.full_name,
      })) || []

      setRestockRequests(formattedData)
    } catch (error: any) {
      console.error("Error loading restock requests:", error)
      toast.error("Failed to load restock requests")
    }
  }

  const loadPendingApprovals = async () => {
    try {
      const supabase = createClient()

      // Determine which requests to show based on user role
      let query = supabase
        .from("stock_restock_requests")
        .select(`
          *,
          chemicals(name, measurement_unit),
          requesting_location:qcc_locations!requesting_location_id(name, type),
          requesting_officer:qcc_users!requesting_officer_id(full_name),
          regional_manager:qcc_users!regional_manager_id(full_name)
        `)

      // Filter based on role and pending status
      if (canApproveAsRegionalManager && !isHOExecutive) {
        // Regional Manager: Show only requests assigned to them with pending regional status
        query = query
          .eq("regional_status", "pending")
          .eq("regional_manager_id", user?.id || 0)
      } else if (canApproveAsHOExecutive) {
        // HO Executive: Show only requests assigned to them with pending HO status
        query = query
          .eq("ho_status", "pending")
          .eq("ho_executive_id", user?.id || 0) // Filter by assigned HO Executive
      } else {
        return
      }

      const { data, error } = await query.order("created_at", { ascending: true })

      if (error) throw error

      const formattedData = data?.map(req => ({
        ...req,
        chemical_name: req.chemicals?.name,
        unit: req.chemicals?.measurement_unit || req.measurement_unit,
        quantity_requested: req.requested_quantity,
        requesting_location_name: req.requesting_location?.name,
        requesting_location_type: req.requesting_location?.type,
        requested_by_name: req.requesting_officer?.full_name,
      })) || []

      setPendingApprovals(formattedData)
    } catch (error: any) {
      console.error("[v0] Error loading pending approvals:", error)
    }
  }

  const handleCreateRestockRequest = async () => {
    if (!user) return

    try {
      setLoading(true)
      const supabase = createClient()

      // Validate at least one item is added
      if (lineItems.length === 0 || lineItems.some(item => !item.chemical_id || !item.quantity_requested)) {
        toast.error("Please add at least one chemical to the request")
        return
      }

      if (!requestReason) {
        toast.error("Please provide a reason for the restock request")
        return
      }

      // Get user's location
      const { data: userData } = await supabase
        .from("qcc_users")
        .select("location_id")
        .eq("id", user.id)
        .single()

      if (!userData) {
        toast.error("Unable to determine your location")
        return
      }

      // Get the regional manager for this district/location
      const { data: locationData } = await supabase
        .from("qcc_locations")
        .select("region_id, parent_location_id")
        .eq("id", userData.location_id)
        .single()

      let regionId = locationData?.region_id
      let regionalManagerId: number | null = null

      // If location doesn't have region_id, try to find region via parent
      if (!regionId && locationData?.parent_location_id) {
        const { data: parentLoc } = await supabase
          .from("qcc_locations")
          .select("region_id, id")
          .eq("id", locationData.parent_location_id)
          .single()
        regionId = parentLoc?.region_id
      }

      // Find the regional manager for this region
      // Strategy: look up RM by region_id on the user record first,
      // then fall back to matching via RM's location.region_id
      if (regionId) {
        const { data: rmRole } = await supabase
          .from("user_roles")
          .select("id")
          .eq("name", "Regional Manager")
          .single()

        const rmRoleId = rmRole?.id

        if (rmRoleId) {
          // Primary: RM whose own region_id matches
          const { data: rmByRegion } = await supabase
            .from("qcc_users")
            .select("id")
            .eq("region_id", regionId)
            .eq("role_id", rmRoleId)
            .eq("is_deactivated", false)
            .maybeSingle()

          if (rmByRegion) {
            regionalManagerId = rmByRegion.id
          } else {
            // Fallback: RM whose assigned location belongs to this region
            const { data: locationRMs } = await supabase
              .from("qcc_users")
              .select("id, location_id")
              .eq("role_id", rmRoleId)
              .eq("is_deactivated", false)

            if (locationRMs && locationRMs.length > 0) {
              const locationIds = locationRMs.map((u: any) => u.location_id).filter(Boolean)
              const { data: matchingLocs } = await supabase
                .from("qcc_locations")
                .select("id")
                .eq("region_id", regionId)
                .in("id", locationIds)

              if (matchingLocs && matchingLocs.length > 0) {
                const matchedLocId = matchingLocs[0].id
                const matchedRM = locationRMs.find((u: any) => u.location_id === matchedLocId)
                if (matchedRM) regionalManagerId = matchedRM.id
              }
            }
          }
        }
      }

      // Get chemical measurement unit for the first item
      const chemical = chemicals.find(c => c.id === parseInt(lineItems[0].chemical_id))

      // Create restock request for each line item
      const createdRequests: any[] = []
      for (const item of lineItems) {
        const chemicalForItem = chemicals.find(c => c.id === parseInt(item.chemical_id))
        const { data, error } = await supabase
          .from("stock_restock_requests")
          .insert({
            chemical_id: parseInt(item.chemical_id),
            requesting_location_id: userData.location_id,
            requested_quantity: parseFloat(item.quantity_requested),
            measurement_unit: chemicalForItem?.measurement_unit || "unit",
            reason: requestReason,
            requesting_officer_id: user.id,
            requesting_officer_role: user?.user_roles?.name || "Unknown",
            status: "pending",
            regional_manager_id: regionalManagerId, // CRITICAL: Assign to RM so they see it
            regional_status: "pending", // RM needs to approve it
            zonal_status: "pending",
            created_at: new Date().toISOString(),
          })
          .select()

        if (error) throw error
        createdRequests.push(data)
      }

      toast.success(`Restock request created successfully with ${lineItems.length} item(s)`)
      setCreateDialogOpen(false)
      setLineItems([{ id: "1", chemical_id: "", quantity_requested: "" }])
      setRequestReason("")
      await Promise.all([loadRestockRequests(), loadPendingApprovals()])
    } catch (error: any) {
      console.error("[v0] Error creating restock request:", {
        message: error.message,
        code: error.code,
        details: error.details,
        hint: error.hint,
        fullError: error,
      })
      toast.error(error.message || "Failed to create restock request")
    } finally {
      setLoading(false)
    }
  }

  const addLineItem = () => {
    const newId = Math.max(0, ...lineItems.map(item => parseInt(item.id))) + 1
    setLineItems([...lineItems, { id: newId.toString(), chemical_id: "", quantity_requested: "" }])
  }

  const removeLineItem = (id: string) => {
    if (lineItems.length > 1) {
      setLineItems(lineItems.filter(item => item.id !== id))
    } else {
      toast.error("At least one item must remain in the request")
    }
  }

  const updateLineItem = (id: string, field: "chemical_id" | "quantity_requested", value: string) => {
    setLineItems(lineItems.map(item =>
      item.id === id ? { ...item, [field]: value } : item
    ))
  }

  const handleApproveAsRegionalManager = async (requestId: number) => {
    if (!user) return

    try {
      setLoading(true)
      const supabase = createClient()

      const { error } = await supabase
        .from("stock_restock_requests")
        .update({
          status: "pending", // Keep as pending while other statuses track sub-approvals
          regional_status: "approved",
          regional_manager_id: user.id,
          regional_approved_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", requestId)

      if (error) throw error

      // Notify HO Executive
      const { data: hoeRole } = await supabase
        .from("user_roles")
        .select("id")
        .ilike("name", "%HO Executive%")
        .single()

      if (hoeRole) {
        const { data: hoeUsers } = await supabase
          .from("qcc_users")
          .select("id")
          .eq("role_id", hoeRole.id)
          .eq("active", true)

        const request = restockRequests.find(r => r.id === requestId)
        for (const hoe of hoeUsers || []) {
          await supabase.from("authorization_notifications").insert({
            user_id: hoe.id,
            type: "restock_request_approval",
            title: "Restock Request Approved by Regional Manager",
            description: `${request?.requesting_location_name} is requesting ${request?.quantity_requested} units of ${request?.chemical_name}. Select source location and approve.`,
            read: false,
            related_request_id: requestId,
          })
        }
      }

      toast.success("Request forwarded to Head Office Executive")
      await Promise.all([loadRestockRequests(), loadPendingApprovals()])
    } catch (error: any) {
      console.error("Error approving request:", error)
      toast.error("Failed to approve request")
    } finally {
      setLoading(false)
    }
  }

  const handleApproveAsHOExecutive = async (requestId: number) => {
    if (!user || !selectedSourceLocation) {
      toast.error("Please select a source location")
      return
    }

    try {
      setLoading(true)
      const supabase = createClient()

      const request = pendingApprovals.find(r => r.id === requestId)
      if (!request) return

      // Update restock request
      const { error: updateError } = await supabase
        .from("stock_restock_requests")
        .update({
          status: "approved",
          ho_status: "approved",
          source_location_id: parseInt(selectedSourceLocation),
          source_assigned_at: new Date().toISOString(),
          ho_executive_id: user.id,
          updated_at: new Date().toISOString(),
        })
        .eq("id", requestId)

      if (updateError) throw updateError

      // Notify source location to deduct and send to requesting location
      const { data: sourceStoreKeeperRole } = await supabase
        .from("user_roles")
        .select("id")
        .ilike("name", "%Store Keeper%")
        .single()

      if (sourceStoreKeeperRole) {
        const { data: sourceUsers } = await supabase
          .from("qcc_users")
          .select("id")
          .eq("location_id", parseInt(selectedSourceLocation))
          .eq("role_id", sourceStoreKeeperRole.id)
          .eq("active", true)

        for (const user of sourceUsers || []) {
          await supabase.from("authorization_notifications").insert({
            user_id: user.id,
            type: "restock_transfer_instruction",
            title: "Restock Transfer Instruction",
            description: `Transfer ${request.quantity_requested} units of ${request.chemical_name} to ${request.requesting_location_name}. This will be deducted from your location stock.`,
            read: false,
            related_request_id: requestId,
          })
        }
      }

      toast.success("Restock request approved and source location notified")
      setApproveDialogOpen(false)
      setSelectedRequest(null)
      setSelectedSourceLocation("")
      await Promise.all([loadRestockRequests(), loadPendingApprovals()])
    } catch (error: any) {
      console.error("Error approving as HO Executive:", error)
      toast.error("Failed to approve request")
    } finally {
      setLoading(false)
    }
  }

  const handleRejectRequest = async (requestId: number) => {
    if (!rejectionReason.trim()) {
      toast.error("Please provide a rejection reason")
      return
    }

    try {
      setLoading(true)
      const supabase = createClient()

      const { error } = await supabase
        .from("stock_restock_requests")
        .update({
          status: "rejected",
          rejection_reason: rejectionReason,
          updated_at: new Date().toISOString(),
        })
        .eq("id", requestId)

      if (error) throw error

      toast.success("Restock request rejected")
      setApproveDialogOpen(false)
      setSelectedRequest(null)
      setRejectionReason("")
      await Promise.all([loadRestockRequests(), loadPendingApprovals()])
    } catch (error: any) {
      console.error("Error rejecting request:", error)
      toast.error("Failed to reject request")
    } finally {
      setLoading(false)
    }
  }

  const handleEditClick = (request: RestockRequest) => {
    setEditingRequest(request)
    setEditQuantity(String(request.quantity_requested ?? request.requested_quantity ?? ""))
    setEditReason(request.reason)
    setEditDialogOpen(true)
  }

  const handleEditSave = async () => {
    if (!editingRequest) return
    if (!editQuantity || Number(editQuantity) <= 0) {
      toast.error("Please enter a valid quantity")
      return
    }
    try {
      setLoading(true)
      const supabase = createClient()
      const { error } = await supabase
        .from("stock_restock_requests")
        .update({
          requested_quantity: Number(editQuantity),
          reason: editReason,
          updated_at: new Date().toISOString(),
        })
        .eq("id", editingRequest.id)
      if (error) throw error
      toast.success("Request updated successfully")
      setEditDialogOpen(false)
      setEditingRequest(null)
      await loadRestockRequests()
    } catch (err: any) {
      toast.error("Failed to update request")
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteClick = (request: RestockRequest) => {
    setDeletingRequest(request)
    setDeleteDialogOpen(true)
  }

  const handleDeleteConfirm = async () => {
    if (!deletingRequest) return
    try {
      setLoading(true)
      const supabase = createClient()
      const { error } = await supabase
        .from("stock_restock_requests")
        .delete()
        .eq("id", deletingRequest.id)
      if (error) throw error
      toast.success("Request deleted")
      setDeleteDialogOpen(false)
      setDeletingRequest(null)
      await loadRestockRequests()
    } catch (err: any) {
      toast.error("Failed to delete request")
    } finally {
      setLoading(false)
    }
  }

  const getStatusColor = (status: string) => {
    const colors: { [key: string]: string } = {
      pending: "bg-yellow-100 text-yellow-800",
      pending_regional: "bg-yellow-100 text-yellow-800",
      pending_ho: "bg-blue-100 text-blue-800",
      pending_ho_executive: "bg-blue-100 text-blue-800",
      approved: "bg-green-100 text-green-800",
      rejected: "bg-red-100 text-red-800",
      completed: "bg-green-100 text-green-800",
    }
    return colors[status] || "bg-gray-100 text-gray-800"
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "pending_regional":
      case "pending_ho_executive":
        return <Clock className="h-3 w-3" />
      case "approved":
        return <CheckCircle2 className="h-3 w-3" />
      case "rejected":
        return <XCircle className="h-3 w-3" />
      default:
        return null
    }
  }

  if (!canRequestRestock && !canApproveAsRegionalManager && !canApproveAsHOExecutive) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <AlertTriangle className="h-12 w-12 mx-auto text-amber-500 mb-4" />
          <p className="text-muted-foreground">
            Restock requests are only available to District Officers, Zonal Officers, Regional Managers, and Head Office staff.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="w-full space-y-6">
      <div>
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-2xl font-bold">Stock Restock Requests</h2>
            <p className="text-muted-foreground">Request unavailable chemicals through Regional Manager approval</p>
          </div>
          {canRequestRestock && (
            <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
              <DialogTrigger asChild>
                <Button className="gap-2">
                  <Plus className="h-4 w-4" />
                  New Restock Request
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>Create Restock Request</DialogTitle>
                  <DialogDescription>
                    Request chemicals that your district/zone doesn&apos;t currently have in stock. These requests must be reviewed by the Regional Manager who manages regional stock distribution. After RM approval, the Head Office Executive will assign the source location.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="rounded-lg border border-blue-200 bg-blue-50 p-3">
                    <p className="text-sm text-blue-900">
                      <span className="font-semibold">About Restock Requests:</span> Submit requests when chemicals are unavailable at your location. Unlike regular transfers, these go through the Regional Manager first (they coordinate regional stock), then to Head Office for final approval and source assignment.
                    </p>
                  </div>
                  <div className="space-y-3 border rounded-lg p-3 bg-muted/50 max-h-[300px] overflow-y-auto">
                    <div className="flex items-center justify-between">
                      <Label className="font-semibold">Items to Request</Label>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={addLineItem}
                        className="gap-1"
                      >
                        <Plus className="h-3 w-3" />
                        Add Item
                      </Button>
                    </div>

                    {lineItems.map((item, index) => (
                      <div key={item.id} className="flex gap-2 items-end bg-white p-2 rounded border">
                        <div className="flex-1 space-y-1">
                          <Label htmlFor={`chem-${item.id}`} className="text-xs">Chemical</Label>
                          <Select
                            value={item.chemical_id || ""}
                            onValueChange={(value) => {
                              updateLineItem(item.id, "chemical_id", value)
                            }}
                          >
                            <SelectTrigger id={`chem-${item.id}`}>
                              <SelectValue placeholder="Select chemical" />
                            </SelectTrigger>
                            <SelectContent>
                              {chemicals && chemicals.length > 0 ? (
                                chemicals.map((chem) => (
                                  <SelectItem key={chem.id} value={String(chem.id)}>
                                    {chem.name}
                                  </SelectItem>
                                ))
                              ) : (
                                <div className="px-2 py-1.5 text-sm text-muted-foreground">
                                  No chemicals available
                                </div>
                              )}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="w-24 space-y-1">
                          <Label className="text-xs">Qty</Label>
                          <Input
                            type="number"
                            value={item.quantity_requested}
                            onChange={(e) => updateLineItem(item.id, "quantity_requested", e.target.value)}
                            placeholder="Qty"
                            min="1"
                          />
                        </div>
                        {lineItems.length > 1 && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:text-red-700"
                            onClick={() => removeLineItem(item.id)}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>

                  <div className="space-y-2">
                    <Label>Reason for Request *</Label>
                    <Textarea
                      value={requestReason}
                      onChange={(e) => setRequestReason(e.target.value)}
                      placeholder="Explain why you need these chemicals"
                      rows={3}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={handleCreateRestockRequest} disabled={loading}>
                    {loading ? "Submitting..." : "Submit Request"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          )}
        </div>
      </div>

      {pendingApprovals.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
              <span className="font-medium text-amber-800">
                {pendingApprovals.length} pending restock request{pendingApprovals.length > 1 ? "s" : ""} awaiting your review
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="my-requests" className="w-full">
        <TabsList>
          {canRequestRestock && (
            <TabsTrigger value="my-requests">
              My Requests
            </TabsTrigger>
          )}
          {(canApproveAsRegionalManager || canApproveAsHOExecutive) && (
            <TabsTrigger value="pending-approval">
              Pending Approval ({pendingApprovals.length})
            </TabsTrigger>
          )}
        </TabsList>

        {canRequestRestock && (
          <TabsContent value="my-requests" className="mt-4">
            {restockRequests.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <p className="text-muted-foreground">No restock requests yet</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {restockRequests.map((request) => (
                  <Card key={request.id}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <h4 className="font-semibold">{request.chemical_name}</h4>
                            <Badge className={getStatusColor(request.status)}>
                              <span className="mr-1">{getStatusIcon(request.status)}</span>
                              {request.status.replace(/_/g, " ")}
                            </Badge>
                          </div>
                          <div className="text-sm text-muted-foreground space-y-1">
                            <p>Quantity: {request.quantity_requested} {request.unit}</p>
                            <p>Reason: {request.reason}</p>
                            {request.source_location_name && (
                              <p>Source: {request.source_location_name}</p>
                            )}
                            {request.rejection_reason && (
                              <p className="text-red-600">Rejection: {request.rejection_reason}</p>
                            )}
                            <p className="text-xs">{new Date(request.created_at).toLocaleDateString()}</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1 ml-2">
                          {/* Only allow edit/delete on pending requests not yet in approval */}
                          {(request.status === "pending") && (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                                onClick={() => handleEditClick(request)}
                                title="Edit request"
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-8 w-8 p-0 text-muted-foreground hover:text-red-600"
                                onClick={() => handleDeleteClick(request)}
                                title="Delete request"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setExpandedRequestId(expandedRequestId === request.id ? null : request.id)}
                            className="h-8 w-8 p-0"
                          >
                            <ChevronDown className={`h-4 w-4 transition-transform ${expandedRequestId === request.id ? 'rotate-180' : ''}`} />
                          </Button>
                        </div>
                      </div>
                      
                      {/* Workflow Timeline */}
                      {expandedRequestId === request.id && (
                        <div className="mt-4 pt-4 border-t">
                          <RestockRequestWorkflowTimeline
                            request={request}
                            requestingOfficerName={request.requested_by_name}
                            regionalManagerName={request.approved_by_regional_manager_name}
                            hoExecutiveName={request.approved_by_ho_executive_name}
                            zonalOfficerName={request.requested_by_name}
                            requestingLocationName={request.requesting_location_name}
                          />
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        )}

        {(canApproveAsRegionalManager || canApproveAsHOExecutive) && (
          <TabsContent value="pending-approval" className="mt-4">
            {pendingApprovals.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <p className="text-muted-foreground">No pending approvals</p>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                {pendingApprovals.map((request) => (
                  <Card key={request.id}>
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <h4 className="font-semibold">{request.chemical_name}</h4>
                            <span className="text-sm text-muted-foreground">
                              {request.requesting_location_name}
                            </span>
                          </div>
                          <div className="text-sm text-muted-foreground space-y-1">
                            <p>Quantity Requested: {request.quantity_requested} {request.unit}</p>
                            <p>Reason: {request.reason}</p>
                            <p>Requested by: {request.requested_by_name}</p>
                          </div>
                        </div>
                        <Dialog open={approveDialogOpen && selectedRequest?.id === request.id} onOpenChange={setApproveDialogOpen}>
                          <DialogTrigger asChild>
                            <Button
                              onClick={() => setSelectedRequest(request)}
                              disabled={loading}
                            >
                              Review
                            </Button>
                          </DialogTrigger>
                          <DialogContent>
                            <DialogHeader>
                              <DialogTitle>
                                {canApproveAsRegionalManager && !canApproveAsHOExecutive ? "Approve Request" : "Select Source and Approve"}
                              </DialogTitle>
                            </DialogHeader>
                            <div className="space-y-4">
                              <div className="p-3 bg-blue-50 rounded-lg text-sm">
                                <p className="font-medium mb-1">{request.chemical_name}</p>
                                <p className="text-muted-foreground">
                                  {request.requesting_location_name} requesting {request.quantity_requested} {request.unit}
                                </p>
                              </div>

                              {canApproveAsHOExecutive && (
                                <div className="space-y-2">
                                  <Label>Select Source Location *</Label>
                                  <Select value={selectedSourceLocation} onValueChange={setSelectedSourceLocation}>
                                    <SelectTrigger>
                                      <SelectValue placeholder="Select where to source this chemical" />
                                    </SelectTrigger>
                                    <SelectContent>
                                      {locations.filter(loc => loc.name !== request.requesting_location_name).map((loc) => (
                                        <SelectItem key={loc.id} value={loc.id.toString()}>
                                          {loc.name}
                                        </SelectItem>
                                      ))}
                                    </SelectContent>
                                  </Select>
                                </div>
                              )}

                              <div className="space-y-2">
                                <Label>Rejection Reason (Optional)</Label>
                                <Textarea
                                  value={rejectionReason}
                                  onChange={(e) => setRejectionReason(e.target.value)}
                                  placeholder="Leave empty to approve"
                                  rows={2}
                                />
                              </div>
                            </div>
                            <DialogFooter>
                              <Button
                                variant="outline"
                                onClick={() => {
                                  setApproveDialogOpen(false)
                                  setSelectedRequest(null)
                                  setRejectionReason("")
                                  setSelectedSourceLocation("")
                                }}
                              >
                                Cancel
                              </Button>
                              <Button
                                variant="destructive"
                                onClick={() => rejectionReason && handleRejectRequest(request.id)}
                                disabled={!rejectionReason || loading}
                              >
                                Reject
                              </Button>
                              <Button
                                onClick={() => {
                                  if (canApproveAsRegionalManager && !canApproveAsHOExecutive) {
                                    handleApproveAsRegionalManager(request.id)
                                  } else if (canApproveAsHOExecutive) {
                                    handleApproveAsHOExecutive(request.id)
                                  }
                                }}
                                disabled={canApproveAsHOExecutive && !selectedSourceLocation || loading}
                              >
                                {loading ? "Processing..." : "Approve"}
                              </Button>
                            </DialogFooter>
                          </DialogContent>
                        </Dialog>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        )}
      </Tabs>

      {/* Edit Request Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Edit Restock Request</DialogTitle>
            <DialogDescription>
              Update the quantity or reason for this restock request. Only pending requests can be edited.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Chemical</Label>
              <Input value={editingRequest?.chemical_name ?? ""} disabled className="bg-muted" />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-quantity">Quantity Requested *</Label>
              <Input
                id="edit-quantity"
                type="number"
                min="1"
                value={editQuantity}
                onChange={(e) => setEditQuantity(e.target.value)}
                placeholder="Enter quantity"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-reason">Reason *</Label>
              <Textarea
                id="edit-reason"
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
                placeholder="Explain why you need this chemical"
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialogOpen(false)} disabled={loading}>
              Cancel
            </Button>
            <Button onClick={handleEditSave} disabled={loading}>
              {loading ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Delete Restock Request</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete the restock request for{" "}
              <span className="font-semibold text-foreground">{deletingRequest?.chemical_name}</span>?
              This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)} disabled={loading}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={handleDeleteConfirm} disabled={loading}>
              {loading ? "Deleting..." : "Delete Request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
