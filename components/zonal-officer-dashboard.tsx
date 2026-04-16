"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ScrollArea } from "@/components/ui/scroll-area"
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  CheckCircle2,
  XCircle,
  Clock,
  Package,
  AlertTriangle,
  RefreshCw,
  MapPin,
  Users,
  FileText,
  ArrowRightLeft,
  Building2,
  TrendingUp,
  Activity,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth"
import { formatDateToDDMMYYYY } from "@/lib/date-formatter"
import { DashboardSummary, QuickStats } from "./dashboard-summary"
import { StockLevelInfoPanel } from "@/components/stock-level-info-panel"

interface ZoneDistrict {
  id: number
  name: string
  type: string
  staff_count: number
  pending_requisitions: number
  active: boolean
}

interface PendingRequisition {
  id: number
  requisition_number: string
  department: string
  officer_name: string
  location_name: string
  location_id: number
  created_at: string
  status: string
  total_items: number
  items: Array<{
    chemical_name: string
    quantity: number
    unit: string
  }>
}

interface PendingTransfer {
  id: number
  request_number: string
  from_location_name: string
  to_location_name: string
  from_location_id: number
  to_location_id: number
  requester_name: string
  created_at: string
  items_count: number
  status: string
}

interface ZoneStats {
  total_districts: number
  total_staff: number
  pending_requisitions: number
  pending_transfers: number
  approved_this_month: number
  rejected_this_month: number
}

export function ZonalOfficerDashboard() {
  const { user } = useAuth()
  const supabase = createClient()

  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState("overview")
  const [zoneInfo, setZoneInfo] = useState<{ id: number; name: string; code: string } | null>(null)
  const [districts, setDistricts] = useState<ZoneDistrict[]>([])
  const [pendingRequisitions, setPendingRequisitions] = useState<PendingRequisition[]>([])
  const [pendingTransfers, setPendingTransfers] = useState<PendingTransfer[]>([])
  const [stats, setStats] = useState<ZoneStats>({
    total_districts: 0,
    total_staff: 0,
    pending_requisitions: 0,
    pending_transfers: 0,
    approved_this_month: 0,
    rejected_this_month: 0,
  })

  // Dialog states
  const [approvalDialogOpen, setApprovalDialogOpen] = useState(false)
  const [selectedRequisition, setSelectedRequisition] = useState<PendingRequisition | null>(null)
  const [selectedTransfer, setSelectedTransfer] = useState<PendingTransfer | null>(null)
  const [approvalRemarks, setApprovalRemarks] = useState("")
  const [approvalType, setApprovalType] = useState<"requisition" | "transfer">("requisition")

  useEffect(() => {
    if (user) {
      loadDashboardData()
    }
  }, [user])

  const loadDashboardData = async () => {
    setLoading(true)
    try {
      await Promise.all([
        loadZoneInfo(),
        loadDistricts(),
        loadPendingRequisitions(),
        loadPendingTransfers(),
        loadStats(),
      ])
    } finally {
      setLoading(false)
    }
  }

  const loadZoneInfo = async () => {
    if (!user) return

    // Get zone info from user's zone_id
    const zoneId = (user as any).zone_id
    if (!zoneId) return

    const { data, error } = await supabase
      .from("zones")
      .select("id, name, code")
      .eq("id", zoneId)
      .single()

    if (!error && data) {
      setZoneInfo(data)
    }
  }

  const loadDistricts = async () => {
    if (!user) return

    const zoneId = (user as any).zone_id
    if (!zoneId) return

    try {
      // Get all districts in this zone
      const { data: locations, error } = await supabase
        .from("qcc_locations")
        .select("id, name, type, active")
        .eq("zone_id", zoneId)
        .eq("type", "District")
        .order("name")

      if (error) throw error

      // Get staff count and pending requisitions for each district
      const enrichedDistricts = await Promise.all(
        (locations || []).map(async (loc) => {
          // Count staff
          const { count: staffCount } = await supabase
            .from("qcc_users")
            .select("id", { count: "exact", head: true })
            .eq("location_id", loc.id)
            .eq("status", "active")

          // Count pending requisitions
          const { count: pendingCount } = await supabase
            .from("chemical_requisitions")
            .select("id", { count: "exact", head: true })
            .eq("location_id", loc.id)
            .eq("status", "pending")

          return {
            ...loc,
            staff_count: staffCount || 0,
            pending_requisitions: pendingCount || 0,
          }
        })
      )

      setDistricts(enrichedDistricts)
    } catch (error) {
      console.error("Error loading districts:", error)
    }
  }

  const loadPendingRequisitions = async () => {
    if (!user) return

    const zoneId = (user as any).zone_id
    if (!zoneId) return

    try {
      // Get all locations in this zone
      const { data: zoneLocations } = await supabase
        .from("qcc_locations")
        .select("id")
        .eq("zone_id", zoneId)

      const locationIds = (zoneLocations || []).map(l => l.id)
      if (locationIds.length === 0) return

      // Get pending requisitions awaiting zonal review or intervention
      const { data, error } = await supabase
        .from("chemical_requisitions")
        .select(`
          id, requisition_number, department, officer_name, location_id, created_at, status,
          location:qcc_locations!chemical_requisitions_location_id_fkey(name),
          requisition_items(
            id,
            chemical:chemicals!requisition_items_chemical_id_fkey(name, measurement_unit),
            quantity_figures
          )
        `)
        .in("location_id", locationIds)
        .eq("status", "pending")
        .is("zonal_officer_id", null)
        .is("regional_manager_id", null)
        .neq("requested_by", user.id)
        .order("created_at", { ascending: false })

      if (error) throw error

      const requisitions: PendingRequisition[] = (data || []).map((req: any) => ({
        id: req.id,
        requisition_number: req.requisition_number,
        department: req.department,
        officer_name: req.officer_name,
        location_name: req.location?.name || "Unknown",
        location_id: req.location_id,
        created_at: req.created_at,
        status: req.status,
        total_items: req.requisition_items?.length || 0,
        items: (req.requisition_items || []).map((item: any) => ({
          chemical_name: item.chemical?.name || "Unknown",
          quantity: item.quantity_figures,
          unit: item.chemical?.measurement_unit || "units",
        })),
      }))

      setPendingRequisitions(requisitions)
    } catch (error) {
      console.error("Error loading pending requisitions:", error)
    }
  }

  const loadPendingTransfers = async () => {
    if (!user) return

    const zoneId = (user as any).zone_id
    if (!zoneId) return

    try {
      // Get all locations in this zone
      const { data: zoneLocations } = await supabase
        .from("qcc_locations")
        .select("id")
        .eq("zone_id", zoneId)

      const locationIds = (zoneLocations || []).map(l => l.id)
      if (locationIds.length === 0) return

      // Get pending inter-district transfers (within zone)
      const { data, error } = await supabase
        .from("stock_transfer_requests")
        .select(`
          id, status, created_at,
          from_location:qcc_locations!stock_transfer_requests_from_district_id_fkey(name),
          to_location:qcc_locations!stock_transfer_requests_to_district_id_fkey(name),
          requester:qcc_users!stock_transfer_requests_requested_by_fkey(full_name)
        `)
        .in("from_district_id", locationIds)
        .in("to_district_id", locationIds)
        .eq("status", "pending")
        .order("created_at", { ascending: false })

      if (error) throw error

      const transfers: PendingTransfer[] = (data || []).map((t: any) => ({
        id: t.id,
        request_number: `TRF-${String(t.id).padStart(6, "0")}`,
        from_location_name: t.from_location?.name || "Unknown",
        to_location_name: t.to_location?.name || "Unknown",
        from_location_id: t.from_district_id,
        to_location_id: t.to_district_id,
        requester_name: t.requester?.full_name || "Unknown",
        created_at: t.created_at,
        items_count: 1, // Would need to join with transfer items
        status: t.status,
      }))

      setPendingTransfers(transfers)
    } catch (error) {
      console.error("Error loading pending transfers:", error)
    }
  }

  const loadStats = async () => {
    if (!user) return

    const zoneId = (user as any).zone_id
    if (!zoneId) return

    try {
      // Get zone locations
      const { data: zoneLocations } = await supabase
        .from("qcc_locations")
        .select("id")
        .eq("zone_id", zoneId)

      const locationIds = (zoneLocations || []).map(l => l.id)

      // Get stats
      const [districtsCount, staffCount, pendingReqCount, pendingTransCount] = await Promise.all([
        supabase
          .from("qcc_locations")
          .select("id", { count: "exact", head: true })
          .eq("zone_id", zoneId)
          .eq("type", "District"),
        supabase
          .from("qcc_users")
          .select("id", { count: "exact", head: true })
          .in("location_id", locationIds)
          .eq("status", "active"),
        supabase
          .from("chemical_requisitions")
          .select("id", { count: "exact", head: true })
          .in("location_id", locationIds)
          .eq("status", "pending"),
        supabase
          .from("stock_transfer_requests")
          .select("id", { count: "exact", head: true })
          .in("from_district_id", locationIds)
          .in("to_district_id", locationIds)
          .eq("status", "pending"),
      ])

      setStats({
        total_districts: districtsCount.count || 0,
        total_staff: staffCount.count || 0,
        pending_requisitions: pendingReqCount.count || 0,
        pending_transfers: pendingTransCount.count || 0,
        approved_this_month: 0, // Would need date filtering
        rejected_this_month: 0,
      })
    } catch (error) {
      console.error("Error loading stats:", error)
    }
  }

  const handleApproveRequisition = async (approved: boolean) => {
    if (!selectedRequisition || !user) return

    try {
      setLoading(true)

      const response = await fetch("/api/requisitions/approve", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requisitionId: selectedRequisition.id,
          approve: approved,
          userId: user.id,
          roleName: "Zonal Officer",
          remarks: approvalRemarks,
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || "Failed to process approval")
      }

      toast.success(`Requisition ${approved ? "approved" : "rejected"} successfully`)

      setApprovalDialogOpen(false)
      setSelectedRequisition(null)
      setApprovalRemarks("")
      loadDashboardData()
    } catch (error: any) {
      console.error("Error processing approval:", error)
      toast.error("Failed to process approval", { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  const handleApproveTransfer = async (approved: boolean) => {
    if (!selectedTransfer || !user) return

    try {
      setLoading(true)

      // Update transfer request
      const { error } = await supabase
        .from("stock_transfer_requests")
        .update({
          zonal_officer_id: user.id,
          zonal_status: approved ? "approved" : "rejected",
          zonal_approved_at: new Date().toISOString(),
          status: approved ? "approved" : "rejected",
        })
        .eq("id", selectedTransfer.id)

      if (error) throw error

      toast.success(`Transfer ${approved ? "approved" : "rejected"} successfully`)

      setApprovalDialogOpen(false)
      setSelectedTransfer(null)
      setApprovalRemarks("")
      loadDashboardData()
    } catch (error: any) {
      console.error("Error processing transfer approval:", error)
      toast.error("Failed to process approval", { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  const openApprovalDialog = (type: "requisition" | "transfer", item: PendingRequisition | PendingTransfer) => {
    setApprovalType(type)
    if (type === "requisition") {
      setSelectedRequisition(item as PendingRequisition)
    } else {
      setSelectedTransfer(item as PendingTransfer)
    }
    setApprovalDialogOpen(true)
  }

  if (loading && !zoneInfo) {
    return (
      <div className="flex items-center justify-center p-8">
        <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
        <span className="ml-2 text-muted-foreground">Loading zone data...</span>
      </div>
    )
  }

  if (!zoneInfo) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <AlertTriangle className="h-12 w-12 mx-auto text-amber-500 mb-4" />
          <p className="text-muted-foreground">
            No zone assigned. Please contact an administrator to assign you to a zone.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {/* Zone Header */}
      <Card className="border-primary/20 bg-primary/5">
        <CardHeader>
          <div className="flex items-center gap-3">
            <MapPin className="h-8 w-8 text-primary" />
            <div>
              <CardTitle className="text-2xl">{zoneInfo.name}</CardTitle>
              <CardDescription>Zone Code: {zoneInfo.code}</CardDescription>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Quick Stats */}
      <QuickStats
        stats={[
          { title: "Districts", value: stats.total_districts, icon: <Building2 className="h-4 w-4" /> },
          { title: "Staff", value: stats.total_staff, icon: <Users className="h-4 w-4" /> },
          { title: "Pending Requisitions", value: stats.pending_requisitions, icon: <FileText className="h-4 w-4" /> },
          { title: "Pending Transfers", value: stats.pending_transfers, icon: <ArrowRightLeft className="h-4 w-4" /> },
        ]}
      />

      {/* Main Content Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="requisitions" className="relative">
            Requisitions
            {pendingRequisitions.length > 0 && (
              <Badge variant="destructive" className="absolute -top-2 -right-2 h-5 w-5 p-0 flex items-center justify-center text-xs">
                {pendingRequisitions.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="transfers" className="relative">
            Transfers
            {pendingTransfers.length > 0 && (
              <Badge variant="destructive" className="absolute -top-2 -right-2 h-5 w-5 p-0 flex items-center justify-center text-xs">
                {pendingTransfers.length}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="districts">Districts</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            {/* Pending Approvals Summary */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Clock className="h-5 w-5 text-amber-500" />
                  Pending Approvals
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                    <div className="flex items-center gap-2">
                      <FileText className="h-4 w-4 text-primary" />
                      <span>Requisitions</span>
                    </div>
                    <Badge variant={pendingRequisitions.length > 0 ? "destructive" : "secondary"}>
                      {pendingRequisitions.length}
                    </Badge>
                  </div>
                  <div className="flex items-center justify-between p-3 bg-muted/30 rounded-lg">
                    <div className="flex items-center gap-2">
                      <ArrowRightLeft className="h-4 w-4 text-primary" />
                      <span>Inter-District Transfers</span>
                    </div>
                    <Badge variant={pendingTransfers.length > 0 ? "destructive" : "secondary"}>
                      {pendingTransfers.length}
                    </Badge>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Districts Summary */}
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Building2 className="h-5 w-5 text-primary" />
                  Districts in Zone
                </CardTitle>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[200px]">
                  <div className="space-y-2">
                    {districts.map((district) => (
                      <div
                        key={district.id}
                        className="flex items-center justify-between p-2 bg-muted/30 rounded-lg"
                      >
                        <span className="font-medium">{district.name}</span>
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="text-xs">
                            {district.staff_count} staff
                          </Badge>
                          {district.pending_requisitions > 0 && (
                            <Badge variant="destructive" className="text-xs">
                              {district.pending_requisitions} pending
                            </Badge>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </ScrollArea>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* Requisitions Tab */}
        <TabsContent value="requisitions">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Pending Requisitions</CardTitle>
                  <CardDescription>
                    Requisitions from districts in your zone awaiting your approval
                  </CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={loadDashboardData} disabled={loading}>
                  <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
                  Refresh
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {pendingRequisitions.length === 0 ? (
                <div className="text-center py-8">
                  <CheckCircle2 className="h-12 w-12 mx-auto text-success mb-4" />
                  <p className="text-muted-foreground">No pending requisitions</p>
                </div>
              ) : (
                <ScrollArea className="h-[400px]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Requisition #</TableHead>
                        <TableHead>District</TableHead>
                        <TableHead>Officer</TableHead>
                        <TableHead>Department</TableHead>
                        <TableHead>Items</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pendingRequisitions.map((req) => (
                        <TableRow key={req.id}>
                          <TableCell className="font-medium">{req.requisition_number}</TableCell>
                          <TableCell>{req.location_name}</TableCell>
                          <TableCell>{req.officer_name}</TableCell>
                          <TableCell>{req.department}</TableCell>
                          <TableCell>
                            <Badge variant="outline">{req.total_items} items</Badge>
                          </TableCell>
                          <TableCell>{formatDateToDDMMYYYY(req.created_at)}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-success hover:text-success"
                                onClick={() => openApprovalDialog("requisition", req)}
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-destructive hover:text-destructive"
                                onClick={() => {
                                  setSelectedRequisition(req)
                                  setApprovalType("requisition")
                                  setApprovalDialogOpen(true)
                                }}
                              >
                                <XCircle className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Transfers Tab */}
        <TabsContent value="transfers">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>Pending Inter-District Transfers</CardTitle>
                  <CardDescription>
                    Stock transfers between districts in your zone
                  </CardDescription>
                </div>
                <Button variant="outline" size="sm" onClick={loadDashboardData} disabled={loading}>
                  <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
                  Refresh
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {pendingTransfers.length === 0 ? (
                <div className="text-center py-8">
                  <CheckCircle2 className="h-12 w-12 mx-auto text-success mb-4" />
                  <p className="text-muted-foreground">No pending transfers</p>
                </div>
              ) : (
                <ScrollArea className="h-[400px]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Transfer #</TableHead>
                        <TableHead>From</TableHead>
                        <TableHead>To</TableHead>
                        <TableHead>Requester</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {pendingTransfers.map((transfer) => (
                        <TableRow key={transfer.id}>
                          <TableCell className="font-medium">{transfer.request_number}</TableCell>
                          <TableCell>{transfer.from_location_name}</TableCell>
                          <TableCell>{transfer.to_location_name}</TableCell>
                          <TableCell>{transfer.requester_name}</TableCell>
                          <TableCell>{formatDateToDDMMYYYY(transfer.created_at)}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-success hover:text-success"
                                onClick={() => openApprovalDialog("transfer", transfer)}
                              >
                                <CheckCircle2 className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="text-destructive hover:text-destructive"
                                onClick={() => openApprovalDialog("transfer", transfer)}
                              >
                                <XCircle className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Districts Tab */}
        <TabsContent value="districts">
          <Card>
            <CardHeader>
              <CardTitle>Districts in {zoneInfo.name}</CardTitle>
              <CardDescription>
                Manage and monitor districts under your zone
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>District Name</TableHead>
                    <TableHead>Staff Count</TableHead>
                    <TableHead>Pending Requisitions</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {districts.map((district) => (
                    <TableRow key={district.id}>
                      <TableCell className="font-medium">{district.name}</TableCell>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Users className="h-4 w-4 text-muted-foreground" />
                          {district.staff_count}
                        </div>
                      </TableCell>
                      <TableCell>
                        {district.pending_requisitions > 0 ? (
                          <Badge variant="destructive">{district.pending_requisitions}</Badge>
                        ) : (
                          <Badge variant="secondary">0</Badge>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={district.active ? "default" : "secondary"}>
                          {district.active ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Approval Dialog */}
      <Dialog open={approvalDialogOpen} onOpenChange={setApprovalDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {approvalType === "requisition" ? "Review Requisition" : "Review Transfer"}
            </DialogTitle>
            <DialogDescription>
              {approvalType === "requisition"
                ? `Requisition ${selectedRequisition?.requisition_number} from ${selectedRequisition?.location_name}`
                : `Transfer from ${selectedTransfer?.from_location_name} to ${selectedTransfer?.to_location_name}`}
            </DialogDescription>
          </DialogHeader>

          {approvalType === "requisition" && selectedRequisition && (
            <div className="space-y-4">
              {/* Stock Level Information for Decision Making */}
              <StockLevelInfoPanel
                chemicalIds={selectedRequisition.items.map((item: any) => item.chemical_id).filter(Boolean)}
                showAggregated={false}
                className="mb-2"
              />

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-muted-foreground">Officer:</span>
                  <p className="font-medium">{selectedRequisition.officer_name}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Department:</span>
                  <p className="font-medium">{selectedRequisition.department}</p>
                </div>
              </div>
              <div>
                <span className="text-muted-foreground text-sm">Items:</span>
                <div className="mt-2 space-y-1">
                  {selectedRequisition.items.map((item: any, idx: number) => (
                    <div key={idx} className="flex justify-between text-sm bg-muted/30 p-2 rounded">
                      <span>{item.chemical_name}</span>
                      <span className="font-medium">{item.quantity} {item.unit}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="remarks">Remarks (optional)</Label>
            <Textarea
              id="remarks"
              value={approvalRemarks}
              onChange={(e) => setApprovalRemarks(e.target.value)}
              placeholder="Add any remarks for this approval..."
            />
          </div>

          <DialogFooter className="gap-2">
            <Button
              variant="outline"
              onClick={() => setApprovalDialogOpen(false)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (approvalType === "requisition") {
                  handleApproveRequisition(false)
                } else {
                  handleApproveTransfer(false)
                }
              }}
              disabled={loading}
            >
              <XCircle className="h-4 w-4 mr-2" />
              Reject
            </Button>
            <Button
              onClick={() => {
                if (approvalType === "requisition") {
                  handleApproveRequisition(true)
                } else {
                  handleApproveTransfer(true)
                }
              }}
              disabled={loading}
            >
              <CheckCircle2 className="h-4 w-4 mr-2" />
              Approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
