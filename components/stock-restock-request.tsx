"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/hooks/use-auth"
import { useToast } from "@/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { AlertTriangle, Plus, CheckCircle2, XCircle, Clock, RefreshCw, Edit2, Trash2 } from "lucide-react"

interface RestockRequest {
  id: number
  chemical_id: number
  chemical_name: string
  requesting_location_id: number
  requesting_location_name: string
  requesting_location_type: string
  quantity_requested: number
  unit: string
  reason: string
  status: "pending_regional" | "pending_ho_executive" | "approved" | "rejected"
  requested_by: string
  requested_by_name: string
  approved_by_regional_manager?: string
  approved_by_regional_manager_name?: string
  approved_by_ho_executive?: string
  approved_by_ho_executive_name?: string
  source_location_id?: number
  source_location_name?: string
  rejection_reason?: string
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
  const { toast } = useToast()
  const [loading, setLoading] = useState(false)
  const [restockRequests, setRestockRequests] = useState<RestockRequest[]>([])
  const [pendingApprovals, setPendingApprovals] = useState<RestockRequest[]>([])
  const [chemicals, setChemicals] = useState<Chemical[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [availableSourceLocations, setAvailableSourceLocations] = useState<Location[]>([])
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [approveDialogOpen, setApproveDialogOpen] = useState(false)
  const [selectedRequest, setSelectedRequest] = useState<RestockRequest | null>(null)
  const [selectedSourceLocation, setSelectedSourceLocation] = useState("")
  const [rejectionReason, setRejectionReason] = useState("")

  const [restockForm, setRestockForm] = useState({
    chemical_id: "",
    quantity_requested: "",
    reason: "",
  })

  // Check user role
  const isDistrictOfficer = user?.role?.name?.includes("District Officer")
  const isZonalOfficer = user?.role?.name?.includes("Zonal Officer")
  const isRegionalManager = user?.role?.name?.includes("Regional Manager")
  const isHOExecutive = user?.role?.name?.includes("HO Executive")
  const isAdmin = user?.role?.name?.includes("Admin")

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
      console.error("Error loading chemicals:", error)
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
          requesting_location:qcc_locations(name, location_type),
          source_location:qcc_locations(name),
          requested_by_user:qcc_users(full_name),
          approved_by_rm:qcc_users(full_name),
          approved_by_hoe:qcc_users(full_name)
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
        unit: req.chemicals?.measurement_unit,
        requesting_location_name: req.requesting_location?.name,
        requesting_location_type: req.requesting_location?.location_type,
        source_location_name: req.source_location?.name,
        requested_by_name: req.requested_by_user?.full_name,
        approved_by_regional_manager_name: req.approved_by_rm?.full_name,
        approved_by_ho_executive_name: req.approved_by_hoe?.full_name,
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

      let status = ""
      if (canApproveAsRegionalManager && !isHOExecutive) {
        status = "pending_regional"
      } else if (canApproveAsHOExecutive) {
        status = "pending_ho_executive"
      }

      if (!status) return

      const { data, error } = await supabase
        .from("stock_restock_requests")
        .select(`
          *,
          chemicals(name, measurement_unit),
          requesting_location:qcc_locations(name, location_type),
          requested_by_user:qcc_users(full_name)
        `)
        .eq("status", status)
        .order("created_at", { ascending: true })

      if (error) throw error

      const formattedData = data?.map(req => ({
        ...req,
        chemical_name: req.chemicals?.name,
        unit: req.chemicals?.measurement_unit,
        requesting_location_name: req.requesting_location?.name,
        requesting_location_type: req.requesting_location?.location_type,
        requested_by_name: req.requested_by_user?.full_name,
      })) || []

      setPendingApprovals(formattedData)
    } catch (error: any) {
      console.error("Error loading pending approvals:", error)
    }
  }

  const handleCreateRestockRequest = async () => {
    if (!user) return

    try {
      setLoading(true)
      const supabase = createClient()

      if (!restockForm.chemical_id || !restockForm.quantity_requested || !restockForm.reason) {
        toast.error("Please fill in all required fields")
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

      const { data, error } = await supabase
        .from("stock_restock_requests")
        .insert({
          chemical_id: parseInt(restockForm.chemical_id),
          requesting_location_id: userData.location_id,
          quantity_requested: parseInt(restockForm.quantity_requested),
          reason: restockForm.reason,
          requested_by: user.id,
          status: isRegionalManager ? "pending_ho_executive" : "pending_regional",
          created_at: new Date().toISOString(),
        })
        .select()

      if (error) throw error

      toast.success("Restock request created successfully")
      setCreateDialogOpen(false)
      setRestockForm({ chemical_id: "", quantity_requested: "", reason: "" })
      await Promise.all([loadRestockRequests(), loadPendingApprovals()])
    } catch (error: any) {
      console.error("Error creating restock request:", error)
      toast.error("Failed to create restock request")
    } finally {
      setLoading(false)
    }
  }

  const handleEditRequest = (request: RestockRequest) => {
    setSelectedRequest(request)
    setRestockForm({
      chemical_id: request.chemical_id.toString(),
      quantity_requested: request.quantity_requested.toString(),
      reason: request.reason,
    })
    setEditDialogOpen(true)
  }

  const handleUpdateRestockRequest = async () => {
    if (!selectedRequest || !user) return

    try {
      setLoading(true)
      const supabase = createClient()

      if (!restockForm.chemical_id || !restockForm.quantity_requested || !restockForm.reason) {
        toast.error("Please fill in all required fields")
        return
      }

      const { error } = await supabase
        .from("stock_restock_requests")
        .update({
          chemical_id: parseInt(restockForm.chemical_id),
          quantity_requested: parseInt(restockForm.quantity_requested),
          reason: restockForm.reason,
          updated_at: new Date().toISOString(),
        })
        .eq("id", selectedRequest.id)

      if (error) throw error

      toast.success("Restock request updated successfully")
      setEditDialogOpen(false)
      setSelectedRequest(null)
      setRestockForm({ chemical_id: "", quantity_requested: "", reason: "" })
      await loadRestockRequests()
    } catch (error: any) {
      console.error("Error updating restock request:", error)
      toast.error("Failed to update restock request")
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteRequest = async (requestId: number) => {
    if (!window.confirm("Are you sure you want to delete this restock request?")) return

    try {
      setLoading(true)
      const supabase = createClient()

      const { error } = await supabase
        .from("stock_restock_requests")
        .delete()
        .eq("id", requestId)

      if (error) throw error

      toast.success("Restock request deleted successfully")
      await loadRestockRequests()
    } catch (error: any) {
      console.error("Error deleting restock request:", error)
      toast.error("Failed to delete restock request")
    } finally {
      setLoading(false)
    }
  }

  const handleApproveAsRegionalManager = async (requestId: number) => {
    if (!user) return

    try {
      setLoading(true)
      const supabase = createClient()

      const { error } = await supabase
        .from("stock_restock_requests")
        .update({
          status: "pending_ho_executive",
          approved_by_regional_manager: user.id,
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
          source_location_id: parseInt(selectedSourceLocation),
          approved_by_ho_executive: user.id,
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

  const getStatusColor = (status: string) => {
    const colors: { [key: string]: string } = {
      pending_regional: "bg-yellow-100 text-yellow-800",
      pending_ho_executive: "bg-blue-100 text-blue-800",
      approved: "bg-green-100 text-green-800",
      rejected: "bg-red-100 text-red-800",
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
            <p className="text-muted-foreground">Request chemicals from management</p>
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
                    Request chemicals that you don't currently have in stock. Your request will be reviewed and approved by the appropriate management level.
                  </DialogDescription>
                </DialogHeader>
                <div className="space-y-4">
                  <div className="space-y-2">
                    <Label>Chemical *</Label>
                    <Select value={restockForm.chemical_id} onValueChange={(value) =>
                      setRestockForm({ ...restockForm, chemical_id: value })
                    }>
                      <SelectTrigger>
                        <SelectValue placeholder="Select chemical" />
                      </SelectTrigger>
                      <SelectContent>
                        {chemicals.map((chem) => (
                          <SelectItem key={chem.id} value={chem.id.toString()}>
                            {chem.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>Quantity Requested *</Label>
                    <Input
                      type="number"
                      value={restockForm.quantity_requested}
                      onChange={(e) => setRestockForm({ ...restockForm, quantity_requested: e.target.value })}
                      placeholder="Enter quantity"
                      min="1"
                    />
                  </div>

                  <div className="space-y-2">
                    <Label>Reason for Request *</Label>
                    <Textarea
                      value={restockForm.reason}
                      onChange={(e) => setRestockForm({ ...restockForm, reason: e.target.value })}
                      placeholder="Explain why you need this chemical"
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
                        <div className="flex flex-col gap-2 ml-4">
                          {request.status === "pending_regional" && request.requested_by === user?.id && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1"
                                onClick={() => handleEditRequest(request)}
                                disabled={loading}
                              >
                                <Edit2 className="h-4 w-4" />
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1 text-red-600 hover:text-red-700"
                                onClick={() => handleDeleteRequest(request.id)}
                                disabled={loading}
                              >
                                <Trash2 className="h-4 w-4" />
                                Delete
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        )}

        {/* Edit Dialog */}
        <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit Restock Request</DialogTitle>
              <DialogDescription>
                Update your restock request details. Only pending requests can be edited.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="edit-chemical">Chemical *</Label>
                <Select value={restockForm.chemical_id} onValueChange={(value) =>
                  setRestockForm({ ...restockForm, chemical_id: value })
                }>
                  <SelectTrigger id="edit-chemical">
                    <SelectValue placeholder="Select chemical" />
                  </SelectTrigger>
                  <SelectContent>
                    {chemicals.map((chem) => (
                      <SelectItem key={chem.id} value={chem.id.toString()}>
                        {chem.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-quantity">Quantity Requested *</Label>
                <Input
                  id="edit-quantity"
                  type="number"
                  value={restockForm.quantity_requested}
                  onChange={(e) => setRestockForm({ ...restockForm, quantity_requested: e.target.value })}
                  placeholder="Enter quantity"
                  min="1"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-reason">Reason for Restock *</Label>
                <Textarea
                  id="edit-reason"
                  value={restockForm.reason}
                  onChange={(e) => setRestockForm({ ...restockForm, reason: e.target.value })}
                  placeholder="Explain why this restock is needed"
                  rows={3}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => {
                setEditDialogOpen(false)
                setSelectedRequest(null)
                setRestockForm({ chemical_id: "", quantity_requested: "", reason: "" })
              }}>
                Cancel
              </Button>
              <Button
                onClick={handleUpdateRestockRequest}
                disabled={loading}
                className="bg-blue-600 hover:bg-blue-700"
              >
                {loading ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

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
    </div>
  )
}
