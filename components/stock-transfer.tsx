"use client"

import { useState, useEffect, useMemo } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { formatDateToDDMMYYYY } from "@/lib/date-formatter"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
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
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  ArrowRightLeft,
  CheckCircle2,
  XCircle,
  Clock,
  Package,
  AlertTriangle,
  RefreshCw,
  Send,
  Inbox,
  Building2,
  Globe,
  Edit2,
  Trash2,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth"
import { isCentralKeeperRole } from "@/lib/role-utils"
import { RegionalStockTransfer } from "./regional-stock-transfer"
import { RequestApprovalFlow } from "./request-approval-flow"
import { StockRestockRequest } from "./stock-restock-request"
import { StoreIssueVoucherModal } from "./store-issue-voucher-modal"
import { buildRegionalManagerEscalationNote, getExecutiveTransferTrackingRequests, getRegionalChemicalStockTotal, hasTransferWorkflowMarker, isMissingColumnError, normalizeTransferWorkflowStatus, pickPreferredIssueRecipient, shouldAllowHeadOfficeEscalation, stripTransferWorkflowMarkers } from "@/utils/transfer-stock-validation"

interface TransferRequest {
  id: number
  chemical_id: number
  chemical_name: string
  from_district_id: number
  from_district_name: string
  to_district_id: number
  to_district_name: string
  quantity: number
  unit: string
  reason: string
  status: "pending" | "pending_ho_approval" | "ho_approved" | "issued_to_region" | "approved" | "rejected" | "received"
  requested_by: number
  requested_by_name: string
  approved_by: number | null
  approved_by_name: string | null
  rejection_reason: string | null
  created_at: string
  approved_at: string | null
}

interface DistrictStock {
  location_id: number
  location_name: string
  chemical_id: number
  chemical_name: string
  current_stock: number
  unit: string
}

export function StockTransfer() {
  const { user } = useAuth()
  const isExecutiveInit = user?.user_roles?.name === "Head Office Executive"
  const isCentralKeeperInit = isCentralKeeperRole(user?.user_roles?.name)
  const isHOViewOnlyInit = user?.user_roles?.name === "Head Office Account Head"
  // District Officer and Zonal Officer submit transfers but do NOT approve them —
  // their requests go to the Regional Manager for approval.
  const canApproveInit =
    user?.user_roles?.name === "Admin"
  const isAdminInit = user?.user_roles?.name === "Admin"
  const isZonalOfficerInit = user?.user_roles?.name === "Zonal Officer"
  const [activeTab, setActiveTab] = useState(
    isExecutiveInit ? "approve"
      : (isCentralKeeperInit || isHOViewOnlyInit) ? "all-transfers"
      : "create"
  )
  const [loading, setLoading] = useState(false)
  const [transferRequests, setTransferRequests] = useState<TransferRequest[]>([])
  const [pendingApprovals, setPendingApprovals] = useState<TransferRequest[]>([])
  const [districtStocks, setDistrictStocks] = useState<DistrictStock[]>([])
  const [districts, setDistricts] = useState<{ id: number; name: string; zone_id?: number; zone_name?: string }[]>([])
  const [zones, setZones] = useState<{ id: number; name: string }[]>([])
  const [chemicals, setChemicals] = useState<{ id: number; name: string; measurement_unit: string }[]>([])
  
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [approveDialogOpen, setApproveDialogOpen] = useState(false)
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [viewFlowRequest, setViewFlowRequest] = useState<TransferRequest | null>(null)
  const [selectedRequest, setSelectedRequest] = useState<TransferRequest | null>(null)
  const [selectedTransferForIssuance, setSelectedTransferForIssuance] = useState<TransferRequest | null>(null)
  const [transferVoucherRequisition, setTransferVoucherRequisition] = useState<any | null>(null)
  const [transferIssueVoucherOpen, setTransferIssueVoucherOpen] = useState(false)
  const [rejectionReason, setRejectionReason] = useState("")

  const [transferForm, setTransferForm] = useState({
    from_district_id: user?.location_id?.toString() || "",
    to_district_id: user?.location_id?.toString() || "",
    chemical_id: "",
    quantity: "",
    reason: "",
  })

  const isRegionalStoreKeeper = user?.user_roles?.name === "Regional Store Keeper"
  // DSK role removed - District Officer now handles all district operations
  const isZonalOfficer = user?.user_roles?.name === "Zonal Officer"
  const isRegionalManager = user?.user_roles?.name === "Regional Manager"
  const isDistrictOfficer = user?.user_roles?.name === "District Officer"
  const isAdmin = user?.user_roles?.name === "Admin"
  const isHOExecutive = user?.user_roles?.name === "Head Office Executive"
  const isHOCentralKeeper = isCentralKeeperRole(user?.user_roles?.name)
  const isHOAccountHead = user?.user_roles?.name === "Head Office Account Head"
  const canIssueFromHO = isHOCentralKeeper || isAdmin
  const canViewAllTransfers = isRegionalStoreKeeper || isHOCentralKeeper || isHOAccountHead || isHOExecutive || isAdmin || isZonalOfficer
  // HO Account Head is view-only; HO Central Stores Keeper issues after HO Executive approval
  const isHOViewOnly = isHOAccountHead
  // Approval chain for stock transfers: Regional Manager → HO Executive → HO Central Stores Keeper → Regional Store Keeper
  // District Officer and Zonal Officer only initiate — they cannot approve transfers
  const canApprove = isRegionalManager || isHOExecutive || isAdmin
  // Regional Manager, District Officer, Zonal Officer, and Store Keepers can initiate transfer requests
  const canInitiateTransfer = isRegionalStoreKeeper || isZonalOfficer || isRegionalManager || isDistrictOfficer || isAdmin
  // isHOApprover used to decide if pending approvals query is filtered by location
  const isHOApprover = isHOExecutive || isAdmin

  const loadDistricts = async () => {
    if (!user) return

    try {
      const supabase = createClient()

      let query = supabase
        .from("qcc_locations")
        .select("id, name, zone_id, zones(id, name)")
        .eq("active", true)

      // Regional Manager and Regional SK: only districts in their region
      if ((isRegionalManager || isRegionalStoreKeeper) && user.region_id) {
        query = query.eq("region_id", user.region_id)
      }
      // Zonal Officer: only districts in their region (refine by zone when zone_id available)
      else if (isZonalOfficer && user.region_id) {
        query = query.eq("region_id", user.region_id)
      }
      // District Officer: only their own district
      else if (isDistrictOfficer && user.location_id) {
        query = query.eq("id", user.location_id)
      }

      const { data, error } = await query

      if (error) throw error
      
      // Transform data to include zone_name
      const transformedData = (data || []).map((item: any) => ({
        id: item.id,
        name: item.name,
        zone_id: item.zone_id,
        zone_name: item.zones?.name || "No Zone",
      }))
      
      setDistricts(transformedData)
    } catch (error: any) {
      console.error("Error loading districts:", error)
    }
  }

  const loadZones = async () => {
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("zones")
        .select("id, name")
        .eq("active", true)
        .order("name", { ascending: true })

      if (error) throw error
      setZones(data || [])
    } catch (error: any) {
      console.error("Error loading zones:", error)
    }
  }

  const loadChemicals = async () => {
    try {
      const supabase = createClient()
      // Load ALL active chemicals in the database for selection
      const { data, error } = await supabase
        .from("chemicals")
        .select("id, name, measurement_unit")
        .eq("active", true)
        .order("name", { ascending: true })

      if (error) throw error
      setChemicals(data || [])
    } catch (error: any) {
      console.error("Error loading chemicals:", error)
      toast.error("Failed to load chemicals")
    }
  }

  const loadDistrictStocks = async () => {
    if (!user) return

    try {
      const supabase = createClient()

      // Get stock levels for districts
      let stockQuery = supabase
        .from("chemical_stock")
        .select(`
          id,
          chemical_id,
          location_id,
          current_stock,
          chemicals(name, measurement_unit),
          qcc_locations(name, region_id, zone_id, type)
        `)
        .gt("current_stock", 0)

      const { data: stockData, error } = await stockQuery

      if (error) throw error

      // Determine region/zone scoping based on role
      const filteredStocks = (stockData || [])
        .filter((stock: any) => {
          if (!stock.qcc_locations) return false
          if (stock.qcc_locations.type !== "District") return false
          // Regional Manager and Regional Store Keeper: only their region
          if ((isRegionalManager || isRegionalStoreKeeper) && user.region_id) {
            return stock.qcc_locations.region_id === user.region_id
          }
          // District Officer: only their own district
          if (isDistrictOfficer && user.location_id) {
            return stock.location_id === user.location_id
          }
          // Zonal Officer: only their zone (via zone_id if available, else region)
          if (isZonalOfficer && user.region_id) {
            return stock.qcc_locations.region_id === user.region_id
          }
          return true
        })
        .map((stock: any) => ({
          location_id: stock.location_id,
          location_name: stock.qcc_locations?.name || "Unknown",
          chemical_id: stock.chemical_id,
          chemical_name: stock.chemicals?.name || "Unknown",
          current_stock: stock.current_stock,
          unit: stock.chemicals?.measurement_unit || "units",
        }))

      setDistrictStocks(filteredStocks)
    } catch (error: any) {
      console.error("Error loading district stocks:", error)
    }
  }

  const loadTransferRequests = async () => {
    if (!user) return

    try {
      const supabase = createClient()

      const buildTransferQuery = (includeSoftDeleteFilter = true) => {
        let query = supabase
          .from("stock_transfer_requests")
          .select("*")

        if (includeSoftDeleteFilter) {
          query = query.is("deleted_at", null)
        }

        query = query.order("created_at", { ascending: false })

        if (isHOViewOnly || isHOCentralKeeper || isAdmin || isHOExecutive) {
          return query
        }
        if (isZonalOfficer) {
          return query.eq("requested_by", user.id)
        }
        if (isRegionalManager) {
          return query.or(`requested_by.eq.${user.id},approved_by.eq.${user.id},status.eq.pending`)
        }
        if (isDistrictOfficer) {
          return query.or(`from_district_id.eq.${user.location_id},to_district_id.eq.${user.location_id}`)
        }

        return query
      }

      let { data, error } = await buildTransferQuery(true)

      if (error && isMissingColumnError(error, "deleted_at")) {
        ;({ data, error } = await buildTransferQuery(false))
      }

      if (error) throw error

      // Enrich with related data
      const [chemicalsRes, locationsRes, usersRes] = await Promise.all([
        supabase.from("chemicals").select("id, name, measurement_unit"),
        supabase.from("qcc_locations").select("id, name"),
        supabase.from("qcc_users").select("id, full_name"),
      ])

      const chemicalsMap = new Map(chemicalsRes.data?.map(c => [c.id, c]) || [])
      const locationsMap = new Map(locationsRes.data?.map(l => [l.id, l]) || [])
      const usersMap = new Map(usersRes.data?.map(u => [u.id, u]) || [])

      const enrichedRequests: TransferRequest[] = (data || []).map(req => ({
        id: req.id,
        chemical_id: req.chemical_id,
        chemical_name: chemicalsMap.get(req.chemical_id)?.name || "Unknown",
        from_district_id: req.from_district_id,
        from_district_name: locationsMap.get(req.from_district_id)?.name || "Unknown",
        to_district_id: req.to_district_id,
        to_district_name: locationsMap.get(req.to_district_id)?.name || "Unknown",
        quantity: req.quantity,
        unit: chemicalsMap.get(req.chemical_id)?.measurement_unit || "units",
        reason: req.reason,
        status: normalizeTransferWorkflowStatus(req.status, req.approved_by, req.reason, req.issued_by, req.received_by) as TransferRequest["status"],
        requested_by: req.requested_by,
        requested_by_name: usersMap.get(req.requested_by)?.full_name || "Unknown",
        approved_by: req.approved_by,
        approved_by_name: req.approved_by ? usersMap.get(req.approved_by)?.full_name || "Unknown" : null,
        rejection_reason: req.rejection_reason,
        created_at: req.created_at,
        approved_at: req.approved_at,
      }))

      if (isRegionalStoreKeeper && user.region_id) {
        const regionLocationIds = new Set(
          (locationsRes.data || [])
            .filter((location: any) => location.region_id === user.region_id)
            .map((location: any) => location.id)
        )

        setTransferRequests(
          enrichedRequests.filter(
            (request) => regionLocationIds.has(request.from_district_id) || regionLocationIds.has(request.to_district_id)
          )
        )
        return
      }

      setTransferRequests(enrichedRequests)
    } catch (error: any) {
      console.error("Error loading transfer requests:", error)
    }
  }

  const loadPendingApprovals = async () => {
    if (!user || !canApprove) return

    try {
      const supabase = createClient()

      // Regional Manager sees pending transfers in their region; HO Executive/Admin see all.
      // Any approver is excluded from approving their own submissions.
      const buildPendingQuery = (includeSoftDeleteFilter = true) => {
        let pendingQuery = supabase
          .from("stock_transfer_requests")
          .select("*")
          .neq("requested_by", user.id) // never approve your own request

        if (includeSoftDeleteFilter) {
          pendingQuery = pendingQuery.is("deleted_at", null)
        }

        pendingQuery = pendingQuery.order("created_at", { ascending: false })

        if (isHOExecutive) {
          return pendingQuery.in("status", ["pending", "pending_ho_approval"])
        }
        if (isRegionalManager && !isHOApprover) {
          return pendingQuery.eq("status", "pending")
        }
        return pendingQuery.in("status", ["pending", "pending_ho_approval"])
      }

      let { data, error } = await buildPendingQuery(true)

      if (error && isMissingColumnError(error, "deleted_at")) {
        ;({ data, error } = await buildPendingQuery(false))
      }

      if (error) throw error

      // Enrich with related data
      const [chemicalsRes, locationsRes, usersRes] = await Promise.all([
        supabase.from("chemicals").select("id, name, measurement_unit"),
        supabase.from("qcc_locations").select("id, name"),
        supabase.from("qcc_users").select("id, full_name"),
      ])

      const chemicalsMap = new Map(chemicalsRes.data?.map(c => [c.id, c]) || [])
      const locationsMap = new Map(locationsRes.data?.map(l => [l.id, l]) || [])
      const usersMap = new Map(usersRes.data?.map(u => [u.id, u]) || [])

      const enrichedRequests: TransferRequest[] = (data || []).map(req => {
        const normalizedStatus = normalizeTransferWorkflowStatus(req.status, req.approved_by, req.reason, req.issued_by, req.received_by)
        return {
          id: req.id,
          chemical_id: req.chemical_id,
          chemical_name: chemicalsMap.get(req.chemical_id)?.name || "Unknown",
          from_district_id: req.from_district_id,
          from_district_name: locationsMap.get(req.from_district_id)?.name || "Unknown",
          to_district_id: req.to_district_id,
          to_district_name: locationsMap.get(req.to_district_id)?.name || "Unknown",
          quantity: req.quantity,
          unit: chemicalsMap.get(req.chemical_id)?.measurement_unit || "units",
          reason: stripTransferWorkflowMarkers(req.reason),
          status: normalizedStatus as TransferRequest["status"],
          requested_by: req.requested_by,
          requested_by_name: usersMap.get(req.requested_by)?.full_name || "Unknown",
          approved_by: req.approved_by,
          approved_by_name: req.approved_by ? usersMap.get(req.approved_by)?.full_name || "Unknown" : null,
          rejection_reason: req.rejection_reason,
          created_at: req.created_at,
          approved_at: req.approved_at,
        }
      })

      const visiblePendingRequests = enrichedRequests.filter((request) => {
        if (isRegionalManager && !isHOApprover) {
          return request.status === "pending" && request.approved_by !== user?.id
        }
        if (isHOExecutive) {
          return request.status === "pending_ho_approval"
        }
        return ["pending", "pending_ho_approval"].includes(request.status)
      })

      setPendingApprovals(visiblePendingRequests)
    } catch (error: any) {
      console.error("Error loading pending approvals:", error)
    }
  }

  const notifyHeadOfficeExecutives = async (
    supabase: ReturnType<typeof createClient>,
    requestId: number,
    message: string
  ) => {
    const { data: hoRole } = await supabase
      .from("user_roles")
      .select("id")
      .ilike("name", "%Head Office Executive%")
      .maybeSingle()

    if (!hoRole?.id) return

    const { data: hoExecutives } = await supabase
      .from("qcc_users")
      .select("id")
      .eq("role_id", hoRole.id)

    for (const executive of hoExecutives || []) {
      await supabase.from("authorization_notifications").insert({
        user_id: executive.id,
        type: "transfer_request",
        title: "Regional shortage needs Head Office approval",
        description: message,
        read: false,
        related_request_id: requestId,
      })
    }
  }

  const persistTransferMutation = async (
    action: "update" | "approve" | "reject" | "issue" | "receive" | "soft-delete",
    requestId: number,
    payload?: Record<string, any>
  ) => {
    if (!user) {
      throw new Error("You must be signed in to continue")
    }

    const response = await fetch("/api/transfers/mutate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        action,
        requestId,
        userId: user.id,
        payload,
      }),
    })

    const result = await response.json()

    if (!response.ok) {
      throw new Error(result?.error || "Failed to save transfer changes")
    }

    return result.transfer
  }

  const handleCreateTransfer = async () => {
    if (!user) return

    try {
      setLoading(true)
      const supabase = createClient()

      if (!transferForm.from_district_id || !transferForm.chemical_id || !transferForm.quantity || !transferForm.reason) {
        toast.error("Please fill in all required fields")
        return
      }

      const quantity = parseInt(transferForm.quantity)
      if (quantity <= 0) {
        toast.error("Quantity must be greater than 0")
        return
      }

      // Note: Stock validation removed - users can request any active chemical
      // The Regional Manager/HO Executive will verify stock availability during approval

      // Create transfer request — to_district_id uses from_district_id as placeholder
      // (NOT NULL constraint requires a value; Regional Manager updates destination on approval)
      const { data, error } = await supabase
        .from("stock_transfer_requests")
        .insert({
          chemical_id: parseInt(transferForm.chemical_id),
          from_district_id: parseInt(transferForm.from_district_id),
          to_district_id: parseInt(transferForm.to_district_id || transferForm.from_district_id),
          quantity: parseInt(transferForm.quantity),
          reason: transferForm.reason,
          requested_by: user.id,
          status: "pending",
        })
        .select()
        .single()

      if (error) throw error

      // Notify the Regional Manager(s) in the requester's region — they approve stock transfers
      const fromDistrictLoc = await supabase
        .from("qcc_locations")
        .select("region_id")
        .eq("id", parseInt(transferForm.from_district_id))
        .maybeSingle()

      const regionId = fromDistrictLoc.data?.region_id

      if (regionId) {
        const { data: rmRole } = await supabase
          .from("user_roles")
          .select("id")
          .ilike("name", "%Regional Manager%")
          .maybeSingle()

        if (rmRole) {
          const { data: regionalManagers } = await supabase
            .from("qcc_users")
            .select("id")
            .eq("role_id", rmRole.id)
            .eq("region_id", regionId)

          for (const rm of regionalManagers || []) {
            await supabase.from("authorization_notifications").insert({
              user_id: rm.id,
              type: "transfer_request",
              title: "Stock Transfer Request Awaiting Approval",
              description: `${user.full_name} has requested to transfer ${transferForm.quantity} units of chemical. Your approval as Regional Manager is required.`,
              read: false,
              related_request_id: data.id,
            })
          }
        }
      }

      toast.success("Transfer request created", {
        description: "The Regional Manager will determine the destination district",
      })

      setCreateDialogOpen(false)
      setTransferForm({
        from_district_id: "",
        to_district_id: "",
        chemical_id: "",
        quantity: "",
        reason: "",
      })
      loadTransferRequests()
    } catch (error: any) {
      console.error("[v0] Error creating transfer:", error.message)
      toast.error("Failed to create transfer request", { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  const handleEditTransfer = (request: TransferRequest) => {
    if (request.status !== "pending") {
      toast.info("This request cannot be edited", {
        description: request.status === "approved" 
          ? "It has already been approved. Please contact your supervisor if changes are needed."
          : request.status === "rejected"
          ? "It has been rejected. You may create a new request instead."
          : "It is no longer in pending status.",
        duration: 5000,
      })
      return
    }

    const canEditOwnRequest = request.requested_by === user?.id
    const canEditAsReviewer = canApprove

    if (!canEditOwnRequest && !canEditAsReviewer) {
      toast.info("Cannot edit this request", {
        description: "You can only edit your own request unless you are the reviewing approver.",
        duration: 4000,
      })
      return
    }

    setSelectedRequest(request)
    setTransferForm({
      from_district_id: request.from_district_id?.toString() || "",
      to_district_id: request.to_district_id?.toString() || "",
      chemical_id: request.chemical_id.toString(),
      quantity: request.quantity.toString(),
      reason: request.reason,
    })
    setEditDialogOpen(true)
  }

  const handleUpdateTransfer = async () => {
    if (!selectedRequest || !user) return

    try {
      setLoading(true)
      const supabase = createClient()

      if (!transferForm.chemical_id || !transferForm.quantity || !transferForm.reason) {
        toast.error("Please fill in all required fields")
        return
      }

      const newQuantity = parseInt(transferForm.quantity)
      if (newQuantity <= 0) {
        toast.error("Quantity must be greater than 0")
        return
      }

      const updatedFromDistrictId = parseInt(transferForm.from_district_id || String(selectedRequest.from_district_id))
      const updatedToDistrictId = parseInt(transferForm.to_district_id || String(selectedRequest.to_district_id || selectedRequest.from_district_id))

      const sourceDistrictStock = districtStocks.find(
        (stock) => stock.location_id === updatedFromDistrictId && stock.chemical_id === parseInt(transferForm.chemical_id)
      )?.current_stock || 0

      const escalationDecision = shouldAllowHeadOfficeEscalation({
        userRole: user.user_roles?.name || "",
        chemicalId: parseInt(transferForm.chemical_id),
        requestedQuantity: newQuantity,
        sourceDistrictStock,
        districtStocks,
      })

      if (!escalationDecision.allowUpdate) {
        toast.error(
          `Insufficient stock in the selected source district. Available: ${sourceDistrictStock} units.`
        )
        return
      }

      const shouldEscalateOnSave = isRegionalManager && escalationDecision.escalatesToHeadOffice
      const rmShortageNote = `No district stock is currently available in this RM location for this chemical.`
      const savedReason = shouldEscalateOnSave
        ? buildRegionalManagerEscalationNote(transferForm.reason, rmShortageNote)
        : transferForm.reason

      const updatePayload: Record<string, any> = {
        chemical_id: parseInt(transferForm.chemical_id),
        from_district_id: updatedFromDistrictId,
        to_district_id: updatedToDistrictId,
        quantity: newQuantity,
        reason: savedReason,
      }

      if (shouldEscalateOnSave) {
        updatePayload.status = "pending_ho_approval"
        updatePayload.approved_by = user.id
        updatePayload.approved_at = new Date().toISOString()
      }

      const persistedTransfer = await persistTransferMutation("update", selectedRequest.id, updatePayload)

      const updatedChemical = chemicals.find((chem) => chem.id === parseInt(transferForm.chemical_id))
      const updatedRequest: TransferRequest = {
        ...selectedRequest,
        from_district_id: updatedFromDistrictId,
        to_district_id: updatedToDistrictId,
        chemical_id: parseInt(transferForm.chemical_id),
        chemical_name: updatedChemical?.name || selectedRequest.chemical_name,
        quantity: newQuantity,
        unit: updatedChemical?.measurement_unit || selectedRequest.unit,
        reason: stripTransferWorkflowMarkers(persistedTransfer.reason || savedReason),
        status: normalizeTransferWorkflowStatus(persistedTransfer.status, persistedTransfer.approved_by) as TransferRequest["status"],
        approved_by: persistedTransfer.approved_by ?? null,
        approved_by_name: persistedTransfer.approved_by
          ? (persistedTransfer.approved_by === user.id ? user.full_name || selectedRequest.approved_by_name : selectedRequest.approved_by_name)
          : null,
        approved_at: persistedTransfer.approved_at || null,
      }

      setTransferRequests((prev) => {
        const hasExisting = prev.some((request) => request.id === selectedRequest.id)
        if (hasExisting) {
          return prev.map((request) => request.id === selectedRequest.id ? updatedRequest : request)
        }
        return [updatedRequest, ...prev]
      })
      setPendingApprovals((prev) => shouldEscalateOnSave
        ? prev.filter((request) => request.id !== selectedRequest.id)
        : prev.map((request) => request.id === selectedRequest.id ? updatedRequest : request)
      )

      if (shouldEscalateOnSave) {
        await notifyHeadOfficeExecutives(
          supabase,
          selectedRequest.id,
          `${selectedRequest.requested_by_name} requested ${newQuantity} ${selectedRequest.unit} of ${selectedRequest.chemical_name}. Regional stock is unavailable. ${savedReason.replace(/\s+/g, ' ').trim()}`
        )

        if (typeof window !== "undefined") {
          sessionStorage.setItem("qcc-open-transfer-request-chemical", "1")
          sessionStorage.removeItem("qcc-open-transfer-approve")
        }
        setActiveTab("request-chemical")
        toast.success("Changes saved and forwarded to Head Office Executive")
      } else {
        toast.success("Transfer request updated successfully")
      }
      setEditDialogOpen(false)
      setSelectedRequest(null)
      setTransferForm({ from_district_id: "", to_district_id: "", chemical_id: "", quantity: "", reason: "" })
      await Promise.all([loadTransferRequests(), loadPendingApprovals()])
    } catch (error: any) {
      console.error("[v0] Error updating transfer:", error.message)
      toast.error(error.message || "Failed to update transfer request")
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteTransfer = async (requestId: number) => {
    const request = transferRequests.find(r => r.id === requestId)
    
    if (!request) {
      toast.error("Transfer request not found")
      return
    }

    if (request.status !== "pending") {
      toast.error("Only pending transfer requests can be deleted")
      return
    }

    if (request.requested_by !== user?.id) {
      toast.error("You can only delete your own transfer requests")
      return
    }

    if (!window.confirm("Are you sure you want to delete this transfer request?")) return

    try {
      setLoading(true)
      await persistTransferMutation("soft-delete", requestId)

      toast.success("Transfer request deleted successfully")
      await loadTransferRequests()
    } catch (error: any) {
      console.error("[v0] Error deleting transfer:", error.message)
      toast.error(error.message || "Failed to delete transfer request")
    } finally {
      setLoading(false)
    }
  }

  const handleApproveTransfer = async () => {
    if (!selectedRequest || !user) return

    try {
      setLoading(true)
      const supabase = createClient()

      const sourceDistrictStock = districtStocks.find(
        (stock) => stock.location_id === selectedRequest.from_district_id && stock.chemical_id === selectedRequest.chemical_id
      )?.current_stock || 0

      const escalationDecision = shouldAllowHeadOfficeEscalation({
        userRole: user.user_roles?.name || "",
        chemicalId: selectedRequest.chemical_id,
        requestedQuantity: selectedRequest.quantity,
        sourceDistrictStock,
        districtStocks,
      })

      if (isRegionalManager && escalationDecision.escalatesToHeadOffice) {
        const forwardedReason = buildRegionalManagerEscalationNote(
          selectedRequest.reason,
          "No district stock is currently available in this RM location for this chemical."
        )

        const persistedTransfer = await persistTransferMutation("approve", selectedRequest.id, {
          status: "pending_ho_approval",
          reason: forwardedReason,
        })

        await notifyHeadOfficeExecutives(
          supabase,
          selectedRequest.id,
          `${selectedRequest.requested_by_name} requested ${selectedRequest.quantity} ${selectedRequest.unit} of ${selectedRequest.chemical_name}. Regional stock is unavailable. ${forwardedReason.replace(/\s+/g, ' ').trim()}`
        )

        const forwardedRequest: TransferRequest = {
          ...selectedRequest,
          status: normalizeTransferWorkflowStatus(persistedTransfer.status, persistedTransfer.approved_by) as TransferRequest["status"],
          reason: stripTransferWorkflowMarkers(persistedTransfer.reason || forwardedReason),
          approved_by: persistedTransfer.approved_by ?? user.id,
          approved_by_name: user.full_name || selectedRequest.approved_by_name,
          approved_at: persistedTransfer.approved_at || new Date().toISOString(),
        }

        if (typeof window !== "undefined") {
          sessionStorage.setItem("qcc-open-transfer-request-chemical", "1")
          sessionStorage.removeItem("qcc-open-transfer-approve")
        }

        setPendingApprovals((prev) => prev.filter((request) => request.id !== selectedRequest.id))
        setTransferRequests((prev) => {
          const hasExisting = prev.some((request) => request.id === selectedRequest.id)
          if (hasExisting) {
            return prev.map((request) => request.id === selectedRequest.id ? forwardedRequest : request)
          }
          return [forwardedRequest, ...prev]
        })
        setActiveTab("request-chemical")

        toast.success("Forwarded to Head Office Executive", {
          description: "Regional stock is empty, so Head Office will decide the source of supply.",
        })

        setApproveDialogOpen(false)
        setSelectedRequest(null)
        loadPendingApprovals()
        loadTransferRequests()
        return
      }

      if (isHOExecutive && selectedRequest.status === "pending_ho_approval") {
        await persistTransferMutation("approve", selectedRequest.id, {
          status: "ho_approved",
        })

        const { data: hoStoreRoles } = await supabase
          .from("user_roles")
          .select("id, name")

        const hoStoreRoleIds = (hoStoreRoles || [])
          .filter((role: any) => isCentralKeeperRole(role.name))
          .map((role: any) => role.id)

        if (hoStoreRoleIds.length > 0) {
          const { data: hoStoreKeepers } = await supabase
            .from("qcc_users")
            .select("id")
            .in("role_id", hoStoreRoleIds)

          for (const keeper of hoStoreKeepers || []) {
            await supabase.from("authorization_notifications").insert({
              user_id: keeper.id,
              type: "transfer_issue",
              title: "Approved transfer ready for issuance",
              description: `${selectedRequest.quantity} ${selectedRequest.unit} of ${selectedRequest.chemical_name} has been approved by Head Office Executive. Please issue it to the receiving region's Regional Store Keeper.`,
              read: false,
              related_request_id: selectedRequest.id,
            })
          }
        }

        toast.success("Approved and sent for HO issuance", {
          description: "Head Office Central Stores Keeper will now issue the approved quantity to the receiving region's Regional Store Keeper.",
        })

        setApproveDialogOpen(false)
        setSelectedRequest(null)
        loadPendingApprovals()
        loadTransferRequests()
        return
      }

      if (isRegionalManager && !escalationDecision.allowUpdate) {
        toast.error(`Insufficient stock. Available: ${sourceDistrictStock} ${selectedRequest.unit}`)
        return
      }

      await persistTransferMutation("approve", selectedRequest.id, {
        status: "approved",
      })

      // Notify requester
      await supabase.from("authorization_notifications").insert({
        user_id: selectedRequest.requested_by,
        type: "transfer_approved",
        title: "Transfer Request Approved",
        description: `Your transfer request for ${selectedRequest.quantity} of ${selectedRequest.chemical_name} has been approved and stock has been moved.`,
        read: false,
        related_request_id: selectedRequest.id,
      })

      toast.success("Transfer approved", {
        description: "Stock has been moved between districts",
      })

      setApproveDialogOpen(false)
      setSelectedRequest(null)
      loadPendingApprovals()
      loadTransferRequests()
      loadDistrictStocks()
    } catch (error: any) {
      console.error("Error approving transfer:", error)
      toast.error("Failed to approve transfer", { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  const handleIssueToRegionalStoreKeeper = async (request: TransferRequest) => {
    if (!user) return

    try {
      setLoading(true)
      const supabase = createClient()

      const { data: destinationDistrict } = await supabase
        .from("qcc_locations")
        .select("id, region_id, name")
        .eq("id", request.to_district_id)
        .maybeSingle()

      let destinationRegionalStoreKeeper: { id: number; full_name: string; location_id: number | null; role_name?: string | null; location_name?: string | null } | null = null

      if (destinationDistrict?.region_id) {
        const { data: destinationStaff } = await supabase
          .from("qcc_users")
          .select("id, full_name, location_id, region_id, user_roles(name), qcc_locations(name)")
          .or(`region_id.eq.${destinationDistrict.region_id},location_id.eq.${request.to_district_id}`)
          .eq("status", "active")

        const preferredRecipient = pickPreferredIssueRecipient(
          (destinationStaff || []).map((staff: any) => ({
            id: staff.id,
            full_name: staff.full_name,
            location_id: staff.location_id,
            role_name: staff.user_roles?.name || '',
            location_name: staff.qcc_locations?.name || '',
          })),
          {
            locationId: request.to_district_id,
            officerName: request.to_district_name,
          }
        )

        if (preferredRecipient) {
          destinationRegionalStoreKeeper = preferredRecipient
        }
      }

      setSelectedTransferForIssuance(request)
      setTransferVoucherRequisition({
        id: null,
        transfer_id: request.id,
        requisition_number: `TRF-${String(request.id).padStart(6, "0")}`,
        officer_name: destinationRegionalStoreKeeper?.full_name || request.to_district_name,
        department: destinationRegionalStoreKeeper?.role_name || "Regional Transfer",
        station: destinationRegionalStoreKeeper?.location_name || destinationDistrict?.name || request.to_district_name,
        requested_by: destinationRegionalStoreKeeper?.id || null,
        location_id: destinationRegionalStoreKeeper?.location_id || request.to_district_id,
        notes: `Transfer from ${request.from_district_name} to ${request.to_district_name}. ${stripTransferWorkflowMarkers(request.reason)}`.trim(),
        requisition_items: [
          {
            id: request.id,
            chemical_id: request.chemical_id,
            quantity_figures: request.quantity,
            chemicals: {
              id: request.chemical_id,
              name: request.chemical_name,
              measurement_unit: request.unit,
            },
          },
        ],
      })

      setTransferIssueVoucherOpen(true)
      toast.info("Transfer voucher ready", {
        description: "Review the prefilled issue voucher and save it to complete the transfer.",
      })
    } catch (error: any) {
      console.error("Error preparing transfer issuance:", error)
      toast.error("Failed to prepare issuance form", { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  const handleSoftDeleteTransfer = async (requestId: number) => {
    if (!window.confirm("Are you sure you want to delete this transfer request? This action cannot be undone.")) {
      return
    }

    try {
      setLoading(true)
      const supabase = createClient()

      // Soft delete by marking deleted_at timestamp
      await persistTransferMutation("soft-delete", requestId)

      toast.success("Transfer request deleted successfully")
      loadTransferRequests()
    } catch (error: any) {
      toast.error("Failed to delete transfer request", { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  const handleRejectTransfer = async () => {
    if (!selectedRequest || !user || !rejectionReason.trim()) {
      toast.error("Please provide a reason for rejection")
      return
    }

    try {
      setLoading(true)
      const supabase = createClient()

      await persistTransferMutation("reject", selectedRequest.id, {
        rejection_reason: rejectionReason,
      })

      // Notify requester
      await supabase.from("authorization_notifications").insert({
        user_id: selectedRequest.requested_by,
        type: "transfer_rejected",
        title: "Transfer Request Rejected",
        description: `Your transfer request for ${selectedRequest.quantity} of ${selectedRequest.chemical_name} has been rejected. Reason: ${rejectionReason}`,
        read: false,
        related_request_id: selectedRequest.id,
      })

      toast.success("Transfer rejected", {
        description: "The Regional SK has been notified",
      })

      setRejectDialogOpen(false)
      setSelectedRequest(null)
      setRejectionReason("")
      loadPendingApprovals()
      loadTransferRequests()
    } catch (error: any) {
      console.error("Error rejecting transfer:", error)
      toast.error("Failed to reject transfer", { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  const handleConfirmDistrictReceipt = async (request: TransferRequest) => {
    if (!user) return
    try {
      setLoading(true)
      const supabase = createClient()

      await persistTransferMutation("receive", request.id)

      toast.success(`Receipt confirmed: ${request.quantity} ${request.unit} of ${request.chemical_name} received.`)
      loadTransferRequests()
      loadDistrictStocks()
    } catch (error: any) {
      console.error("Error confirming district receipt:", error)
      toast.error("Failed to confirm receipt")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (user) {
      loadDistricts()
      loadZones()
      loadChemicals()
      loadDistrictStocks()
      loadTransferRequests()
      if (canApprove) {
        loadPendingApprovals()
      }

      const shouldOpenHoWaiting = typeof window !== "undefined" && sessionStorage.getItem("qcc-open-transfer-request-chemical") === "1"
      if (shouldOpenHoWaiting) {
        setActiveTab("request-chemical")
        sessionStorage.removeItem("qcc-open-transfer-request-chemical")
        sessionStorage.removeItem("qcc-open-transfer-approve")
      } else {
        const shouldOpenApprove = typeof window !== "undefined" && sessionStorage.getItem("qcc-open-transfer-approve") === "1"
        if (shouldOpenApprove) {
          setActiveTab(canApprove ? "approve" : "create")
          sessionStorage.removeItem("qcc-open-transfer-approve")
        }
      }
    }
  }, [user])

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return (
          <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
            <Clock className="h-3 w-3 mr-1" />
            Pending Approval
          </Badge>
        )
      case "pending_ho_approval":
        return (
          <Badge variant="outline" className="bg-blue-50 text-blue-700 border-blue-200">
            <Send className="h-3 w-3 mr-1" />
            Awaiting HO Approval
          </Badge>
        )
      case "ho_approved":
        return (
          <Badge variant="outline" className="bg-violet-50 text-violet-700 border-violet-200">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Awaiting HO Issue
          </Badge>
        )
      case "issued_to_region":
        return (
          <Badge variant="outline" className="bg-cyan-50 text-cyan-700 border-cyan-200">
            <Send className="h-3 w-3 mr-1" />
            Issued to Region
          </Badge>
        )
      case "approved":
        return (
          <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
            <CheckCircle2 className="h-3 w-3 mr-1" />
            Approved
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

  const availableStockForTransfer = useMemo(() => {
    return districtStocks.filter(
      s => s.location_id === parseInt(transferForm.from_district_id) &&
           s.chemical_id === parseInt(transferForm.chemical_id)
    )[0]?.current_stock || 0
  }, [districtStocks, transferForm.from_district_id, transferForm.chemical_id])

  const sourceStockOptions = useMemo(() => {
    const selectedChemicalId = parseInt(transferForm.chemical_id)
    if (!selectedChemicalId) return [] as DistrictStock[]

    return districtStocks
      .filter((stock) => stock.chemical_id === selectedChemicalId)
      .sort((a, b) => b.current_stock - a.current_stock)
  }, [districtStocks, transferForm.chemical_id])

  const hoWaitingRequests = useMemo(
    () => transferRequests.filter((request) => ["pending_ho_approval", "ho_approved", "issued_to_region"].includes(request.status)),
    [transferRequests]
  )

  const executiveTrackingRequests = useMemo(
    () => getExecutiveTransferTrackingRequests(transferRequests),
    [transferRequests]
  )

  // Check access permissions
  const hasAccess = Boolean(
    isRegionalStoreKeeper || isZonalOfficer || isDistrictOfficer ||
    isRegionalManager || isHOCentralKeeper || isHOViewOnly || isHOExecutive || isAdmin
  )

  // Show access denied if user doesn't have permission
  if (!hasAccess) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <AlertTriangle className="h-12 w-12 mx-auto text-amber-500 mb-4" />
          <p className="text-muted-foreground">
            Stock transfers are only available to Regional Store Keepers, District Officers, Zonal Officers, Regional Managers, and Head Office staff.
          </p>
        </CardContent>
      </Card>
    )
  }

  // Render main content for authorized users
  return (
    <Tabs defaultValue="district" className="w-full">
      <TabsList>
        <TabsTrigger value="district">
          <Building2 className="h-4 w-4 mr-2" />
          District Stocks
        </TabsTrigger>
        {(isRegionalStoreKeeper || isRegionalManager || isHOCentralKeeper || isHOExecutive || isAdmin) && (
          <TabsTrigger value="regional">
            <Globe className="h-4 w-4 mr-2" />
            Regional Stocks
          </TabsTrigger>
        )}
      </TabsList>

      <TabsContent value="district" className="mt-4">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold">Stock Transfers</h2>
              <p className="text-muted-foreground">
                {isRegionalStoreKeeper
                  ? "Track transfers affecting your region and receive Head Office-issued stock"
                  : canIssueFromHO
                  ? "Issue Head Office-approved quantities to the receiving region's Regional Store Keeper"
                  : isHOViewOnly
                  ? "View all inter-regional and district transfer requests"
                  : canApprove
                  ? "Approve or reject transfer requests for your district"
                  : "View transfer requests"}
              </p>
            </div>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  loadTransferRequests()
                  loadPendingApprovals()
                  loadDistrictStocks()
                }}
                disabled={loading}
              >
                <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
              {canInitiateTransfer && (
                <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
                  <DialogTrigger asChild>
                    <Button>
                      <ArrowRightLeft className="h-4 w-4 mr-2" />
                      New Transfer
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="max-w-lg">
                    <DialogHeader>
                      <DialogTitle>{selectedRequest ? "Edit Stock Transfer" : "Create Stock Transfer"}</DialogTitle>
                      <DialogDescription>
                        Request chemicals from management. Approval goes through Regional Manager then Head Office.
                      </DialogDescription>
                    </DialogHeader>
                    <div className="space-y-4 py-4">
                      <div className="space-y-2">
                        <Label>Your Location *</Label>
                        <Select
                          value={transferForm.from_district_id}
                          onValueChange={(value) =>
                            setTransferForm({ ...transferForm, from_district_id: value })
                          }
                          disabled={!!user?.location_id}
                        >
                          <SelectTrigger>
                            <SelectValue placeholder={user?.qcc_locations?.name || "Select location"} />
                          </SelectTrigger>
                          <SelectContent>
                            {districts.map((district) => (
                              <SelectItem key={district.id} value={district.id.toString()}>
                                {district.name} {district.zone_name && `(Zone: ${district.zone_name})`}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="p-2.5 bg-primary/10 border border-primary/20 rounded-md">
                        <p className="text-xs text-primary font-medium">
                          Destination will be assigned during approval process.
                        </p>
                      </div>

                      <div className="space-y-2">
                        <Label>Chemical *</Label>
                        <Select
                          value={transferForm.chemical_id}
                          onValueChange={(value) =>
                            setTransferForm({ ...transferForm, chemical_id: value })
                          }
                        >
                          <SelectTrigger>
                            <SelectValue placeholder="Select chemical" />
                          </SelectTrigger>
                          <SelectContent>
                            {chemicals.map((chemical) => {
                              const stock = districtStocks.find(
                                (s) =>
                                  s.location_id === parseInt(transferForm.from_district_id) &&
                                  s.chemical_id === chemical.id
                              )
                              return (
                                <SelectItem
                                  key={chemical.id}
                                  value={chemical.id.toString()}
                                >
                                  <div className="flex flex-col">
                                    <span>{chemical.name}</span>
                                    <span className="text-xs text-muted-foreground">
                                      {stock?.current_stock ? `In stock: ${stock.current_stock} ${chemical.measurement_unit}` : "Not in local stock"}
                                    </span>
                                  </div>
                                </SelectItem>
                              )
                            })}
                          </SelectContent>
                        </Select>
                      </div>

                      <div className="space-y-2">
                        <Label>Quantity *</Label>
                        <Input
                          type="number"
                          value={transferForm.quantity}
                          onChange={(e) =>
                            setTransferForm({ ...transferForm, quantity: e.target.value })
                          }
                          placeholder="Enter quantity"
                          max={availableStockForTransfer}
                        />
                        {transferForm.from_district_id && transferForm.chemical_id && (
                          <p className="text-xs text-muted-foreground">
                            Available: {availableStockForTransfer}
                          </p>
                        )}
                      </div>

                      <div className="space-y-2">
                        <Label>Reason *</Label>
                        <Textarea
                          value={transferForm.reason}
                          onChange={(e) =>
                            setTransferForm({ ...transferForm, reason: e.target.value })
                          }
                          placeholder="Explain why this transfer is needed"
                          rows={3}
                        />
                      </div>

                      <p className="text-xs text-muted-foreground text-center">
                        Approval: Regional Manager then Head Office Executive
                      </p>
                    </div>
                    <DialogFooter>
                      <Button variant="outline" onClick={() => {
                        setCreateDialogOpen(false)
                        setSelectedRequest(null)
                        setTransferForm({
                          from_district_id: "",
                          chemical_id: "",
                          quantity: "",
                          reason: "",
                        })
                      }}>
                        Cancel
                      </Button>
                      <Button
                        onClick={selectedRequest ? handleUpdateTransfer : handleCreateTransfer}
                        disabled={
                          loading ||
                          !transferForm.from_district_id ||
                          !transferForm.chemical_id ||
                          !transferForm.quantity ||
                          !transferForm.reason
                        }
                      >
                        {loading ? (selectedRequest ? "Updating..." : "Creating...") : (selectedRequest ? "Update Transfer Request" : "Create Transfer Request")}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              )}
            </div>
          </div>

          {canApprove && pendingApprovals.length > 0 && (
            <Card className="border-amber-200 bg-amber-50/50 mb-4">
              <CardContent className="p-4">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-amber-600" />
                  <span className="font-medium text-amber-800">
                    {pendingApprovals.length} pending transfer{pendingApprovals.length > 1 ? "s" : ""} awaiting your review
                  </span>
                </div>
              </CardContent>
            </Card>
          )}

          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList>
              {(isDistrictOfficer || isZonalOfficer || isRegionalManager || isRegionalStoreKeeper) && (
                <TabsTrigger value="create">
                  <Send className="h-4 w-4 mr-2" />
                  My Requests
                </TabsTrigger>
              )}
              {canApprove && (
                <TabsTrigger value="approve" className="relative">
                  <Inbox className="h-4 w-4 mr-2" />
                  Pending Approval
                  {pendingApprovals.length > 0 && (
                    <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-amber-500 text-white text-xs flex items-center justify-center">
                      {pendingApprovals.length}
                    </span>
                  )}
                </TabsTrigger>
              )}
              {canViewAllTransfers && (
                <TabsTrigger value="all-transfers">
                  <ArrowRightLeft className="h-4 w-4 mr-2" />
                  All Transfers
                </TabsTrigger>
              )}
              {(isHOExecutive || isAdmin) && (
                <TabsTrigger value="executive-tracking" className="relative">
                  <CheckCircle2 className="h-4 w-4 mr-2" />
                  Authorized Tracking
                  {executiveTrackingRequests.length > 0 && (
                    <span className="absolute -top-1 -right-1 h-5 min-w-5 rounded-full bg-violet-600 px-1 text-white text-[10px] flex items-center justify-center">
                      {executiveTrackingRequests.length}
                    </span>
                  )}
                </TabsTrigger>
              )}
              {(isDistrictOfficer || isZonalOfficer || isRegionalManager) && (
                <TabsTrigger value="request-chemical" className="relative">
                  <Package className="h-4 w-4 mr-2" />
                  Request Chemical
                  {hoWaitingRequests.length > 0 && (
                    <span className="absolute -top-1 -right-1 h-5 min-w-5 rounded-full bg-blue-600 px-1 text-white text-[10px] flex items-center justify-center">
                      {hoWaitingRequests.length}
                    </span>
                  )}
                </TabsTrigger>
              )}
            </TabsList>

            {canViewAllTransfers && (
              <TabsContent value="all-transfers" className="mt-4">
                <ScrollArea className="h-[500px]">
                  {transferRequests.length === 0 ? (
                    <Card>
                      <CardContent className="p-8 text-center">
                        <ArrowRightLeft className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                        <p className="text-muted-foreground">No transfer requests found</p>
                      </CardContent>
                    </Card>
                  ) : (
                transferRequests.map((request) => {
                  // District Officer can receive approved transfers to their district
                  const canReceive =
                    isDistrictOfficer &&
                    request.status === 'approved' &&
                    request.to_district_id === user?.location_id
                  const voucherSavedForTransfer = hasTransferWorkflowMarker(request.reason, 'voucher-saved')
                  const canIssueToRegion = canIssueFromHO && (request.status === 'ho_approved' || (request.status === 'issued_to_region' && !voucherSavedForTransfer))
                  const isRegionalReceiptNotice = isRegionalStoreKeeper && request.status === 'issued_to_region'

                  return (
                    <Card
                      key={request.id}
                      className={`mb-3 transition-shadow ${canReceive ? 'border-green-300 shadow-sm hover:shadow-md' : ''}`}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              <Package className="h-4 w-4 text-primary" />
                              <span className="font-semibold">{request.chemical_name}</span>
                              {getStatusBadge(request.status)}
                            </div>
                            <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm text-muted-foreground">
                              <div><span className="font-medium">Qty:</span> {request.quantity} {request.unit}</div>
                              <div><span className="font-medium">From:</span> {request.from_district_name}</div>
                              <div><span className="font-medium">To:</span> {request.to_district_name}</div>
                              <div><span className="font-medium">Requested By:</span> {request.requested_by_name}</div>
                              <div><span className="font-medium">Date:</span> {formatDateToDDMMYYYY(request.created_at)}</div>
                              {request.approved_by_name && (
                                <div><span className="font-medium">Approved By:</span> {request.approved_by_name}</div>
                              )}
                            </div>
                            {request.reason && (
                              <div className="mt-2 text-sm">
                                <span className="font-medium text-muted-foreground">Reason:</span> {request.reason}
                              </div>
                            )}
                            {request.rejection_reason && (
                              <div className="mt-2 p-2 bg-red-50 rounded text-sm">
                                <span className="font-medium text-red-700">Rejection:</span>{" "}
                                <span className="text-red-600">{request.rejection_reason}</span>
                              </div>
                            )}
                            {canIssueToRegion && (
                              <div className="mt-3 pt-3 border-t border-violet-200 flex items-center justify-between gap-3">
                                <p className="text-xs text-violet-700 font-medium">
                                  {request.status === 'issued_to_region'
                                    ? "This transfer still needs a saved issue voucher so it appears in the issuance view. Open the prefilled voucher to finalize it."
                                    : "Head Office Executive has approved this request. Open the prefilled issue voucher for the receiving region's Regional Store Keeper."}
                                </p>
                                <Button
                                  size="sm"
                                  className="bg-violet-600 hover:bg-violet-700 gap-1"
                                  onClick={() => handleIssueToRegionalStoreKeeper(request)}
                                  disabled={loading}
                                >
                                  <Send className="h-4 w-4" />
                                  {request.status === 'issued_to_region' ? 'Complete Issue Voucher' : 'Issue to Region'}
                                </Button>
                              </div>
                            )}
                            {isRegionalReceiptNotice && (
                              <div className="mt-3 pt-3 border-t border-cyan-200">
                                <p className="text-xs text-cyan-700 font-medium">
                                  Head Office has issued the approved quantity for your region. Please continue with your regional store handling.
                                </p>
                              </div>
                            )}
                            {canReceive && (
                              <div className="mt-3 pt-3 border-t border-green-200 flex items-center justify-between">
                                <p className="text-xs text-green-700 font-medium">
                                  This transfer is approved and ready to receive into your district store.
                                </p>
                                <Button
                                  size="sm"
                                  className="bg-green-600 hover:bg-green-700 gap-1"
                                  onClick={() => handleConfirmDistrictReceipt(request)}
                                  disabled={loading}
                                >
                                  <CheckCircle2 className="h-4 w-4" />
                                  Confirm Receipt
                                </Button>
                              </div>
                            )}
                          </div>
                          
                          {/* Action Buttons - Edit and Delete for requester only, and only for draft/pending transfers */}
                          {request.requested_by === user?.id && !['approved', 'rejected', 'received'].includes(request.status) && (
                            <div className="flex gap-2 flex-shrink-0">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleEditTransfer(request)}
                                disabled={loading}
                                title="Edit this transfer request"
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              {/* Only show delete button for admins, and only if transfer is not approved/confirmed */}
                              {isAdmin && !['approved', 'confirmed', 'received'].includes(request.status) && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-red-600 border-red-200 hover:bg-red-50"
                                  onClick={() => handleSoftDeleteTransfer(request.id)}
                                  disabled={loading}
                                  title="Delete this transfer request (Admin only)"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  )
                })
              )}
            </ScrollArea>
          </TabsContent>
        )}

        {(isDistrictOfficer || isZonalOfficer || isRegionalManager || isRegionalStoreKeeper) && (
          <TabsContent value="create" className="mt-4">
            <ScrollArea className="h-[500px]">
              {transferRequests.filter(r => r.requested_by === user?.id).length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center">
                    <ArrowRightLeft className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                    <p className="text-muted-foreground">No transfer requests yet</p>
                    <p className="text-xs text-muted-foreground mt-1">Use the New Transfer button above to submit one</p>
                  </CardContent>
                </Card>
              ) : transferRequests.filter(r => r.requested_by === user?.id).map((request) => {
                  const canEdit = request.status === "pending"
                  const editBlockedReason = !canEdit 
                    ? request.status === "approved" 
                      ? "Already approved - contact supervisor for changes"
                      : request.status === "rejected"
                      ? "Request rejected - create a new one instead"
                      : "Cannot edit - status is " + request.status
                    : null
                  
                  return (
                  <Card key={request.id} className="mb-3">
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <Package className="h-4 w-4 text-primary" />
                            <span className="font-semibold">{request.chemical_name}</span>
                            {getStatusBadge(request.status)}
                          </div>
                          <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm text-muted-foreground">
                            <div>
                              <span className="font-medium">Quantity:</span>{" "}
                              {request.quantity} {request.unit}
                            </div>
                            <div>
                              <span className="font-medium">From:</span>{" "}
                              {request.from_district_name}
                            </div>
                            <div>
                              <span className="font-medium">To:</span>{" "}
                              {request.to_district_name || "Pending assignment"}
                            </div>
                            <div>
                              <span className="font-medium">Date:</span>{" "}
                              {formatDateToDDMMYYYY(request.created_at)}
                            </div>
                            <div>
                              <span className="font-medium">Time:</span>{" "}
                              {new Date(request.created_at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                            </div>
                            {request.approved_at && (
                              <div>
                                <span className="font-medium">Approved:</span>{" "}
                                {formatDateToDDMMYYYY(request.approved_at)}
                              </div>
                            )}
                          </div>
                          {request.reason && (
                            <div className="mt-2 text-sm">
                              <span className="font-medium text-muted-foreground">Reason:</span>{" "}
                              {request.reason}
                            </div>
                          )}
                          {request.rejection_reason && (
                            <div className="mt-2 p-2 bg-red-50 rounded text-sm">
                              <span className="font-medium text-red-700">Rejection:</span>{" "}
                              <span className="text-red-600">{request.rejection_reason}</span>
                            </div>
                          )}
                          {editBlockedReason && (
                            <div className="mt-2 text-xs text-muted-foreground italic">
                              {editBlockedReason}
                            </div>
                          )}
                        </div>
                        <div className="flex flex-col gap-2 ml-4 shrink-0">
                          {request.status === "pending" && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1"
                                onClick={() => handleEditTransfer(request)}
                                disabled={loading}
                              >
                                <Edit2 className="h-4 w-4" />
                                Edit
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="gap-1 text-red-600 hover:text-red-700"
                                onClick={() => handleDeleteTransfer(request.id)}
                                disabled={loading}
                              >
                                <Trash2 className="h-4 w-4" />
                                Delete
                              </Button>
                            </>
                          )}
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-xs"
                            onClick={() => setViewFlowRequest(request)}
                          >
                            View Flow
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                  )
                })}
            </ScrollArea>
          </TabsContent>
        )}

        {canApprove && (
          <TabsContent value="approve" className="mt-4">
            <ScrollArea className="h-[500px]">
              {pendingApprovals.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center">
                    <CheckCircle2 className="h-12 w-12 mx-auto text-green-500 mb-4" />
                    <p className="text-muted-foreground">No pending approvals</p>
                  </CardContent>
                </Card>
              ) : (
                pendingApprovals.map((request) => (
                  <Card key={request.id} className="mb-3 border-amber-200">
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-2">
                            <Package className="h-4 w-4 text-primary" />
                            <span className="font-semibold">{request.chemical_name}</span>
                            {getStatusBadge(request.status)}
                          </div>
                          <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm text-muted-foreground">
                            <div>
                              <span className="font-medium">Quantity:</span>{" "}
                              {request.quantity} {request.unit}
                            </div>
                            <div>
                              <span className="font-medium">From:</span>{" "}
                              {request.from_district_name || "Pending source selection"}
                            </div>
                            <div>
                              <span className="font-medium">To:</span>{" "}
                              {request.to_district_name || "Pending destination selection"}
                            </div>
                            <div>
                              <span className="font-medium">Requested By:</span>{" "}
                              {request.requested_by_name}
                            </div>
                            <div>
                              <span className="font-medium">Date:</span>{" "}
                              {new Date(request.created_at).toLocaleDateString()}
                            </div>
                          </div>
                          {request.reason && (
                            <div className="mt-2 text-sm">
                              <span className="font-medium text-muted-foreground">Reason:</span>{" "}
                              {request.reason}
                            </div>
                          )}
                        </div>
                        <div className="flex gap-2 ml-4">
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-blue-600 border-blue-200 hover:bg-blue-50"
                            onClick={() => handleEditTransfer(request)}
                            disabled={loading}
                          >
                            <Edit2 className="h-4 w-4 mr-1" />
                            Edit
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => {
                              setSelectedRequest(request)
                              setApproveDialogOpen(true)
                            }}
                            className="bg-green-600 hover:bg-green-700"
                          >
                            <CheckCircle2 className="h-4 w-4 mr-1" />
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedRequest(request)
                              setRejectDialogOpen(true)
                            }}
                            className="text-red-600 border-red-200 hover:bg-red-50"
                          >
                            <XCircle className="h-4 w-4 mr-1" />
                            Reject
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </ScrollArea>
          </TabsContent>
        )}

        {(isHOExecutive || isAdmin) && (
          <TabsContent value="executive-tracking" className="mt-4">
            <ScrollArea className="h-[500px]">
              {executiveTrackingRequests.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center">
                    <CheckCircle2 className="h-12 w-12 mx-auto text-violet-500 mb-4" />
                    <p className="text-muted-foreground">No authorized regional transfers to track</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="space-y-3">
                  {executiveTrackingRequests.map((request) => {
                    const statusNote =
                      request.status === "ho_approved"
                        ? "Approved by Head Office Executive and waiting for Head Office Central Stores Keeper issuance."
                        : request.status === "issued_to_region"
                        ? "Issued to the receiving region and awaiting final receipt confirmation."
                        : "Successfully received by the destination region."

                    return (
                      <Card key={request.id} className="border-violet-200">
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                              <div className="flex items-center gap-2 mb-2">
                                <Package className="h-4 w-4 text-primary" />
                                <span className="font-semibold">{request.chemical_name}</span>
                                {getStatusBadge(request.status)}
                              </div>
                              <div className="grid grid-cols-2 gap-x-6 gap-y-1 text-sm text-muted-foreground">
                                <div><span className="font-medium">Qty:</span> {request.quantity} {request.unit}</div>
                                <div><span className="font-medium">From:</span> {request.from_district_name || "Pending source selection"}</div>
                                <div><span className="font-medium">To:</span> {request.to_district_name || "Pending destination selection"}</div>
                                <div><span className="font-medium">Requested By:</span> {request.requested_by_name}</div>
                                <div><span className="font-medium">Created:</span> {formatDateToDDMMYYYY(request.created_at)}</div>
                                {request.approved_at && (
                                  <div><span className="font-medium">Approved:</span> {formatDateToDDMMYYYY(request.approved_at)}</div>
                                )}
                              </div>
                              {request.reason && (
                                <div className="mt-2 text-sm">
                                  <span className="font-medium text-muted-foreground">Reason:</span> {request.reason}
                                </div>
                              )}
                              <div className="mt-3 rounded border border-violet-200 bg-violet-50 p-3 text-xs text-violet-800">
                                {statusNote}
                              </div>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>
              )}
            </ScrollArea>
          </TabsContent>
        )}

        {/* Request Chemical Tab — for District/Zonal Officers and Regional Managers */}
        {(isDistrictOfficer || isZonalOfficer || isRegionalManager) && (
          <TabsContent value="request-chemical" className="mt-4 space-y-4">
            {hoWaitingRequests.length > 0 && (
              <Card className="border-blue-200 bg-blue-50/50">
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-center gap-2">
                    <Clock className="h-5 w-5 text-blue-600" />
                    <span className="font-medium text-blue-800">
                      {hoWaitingRequests.length} request{hoWaitingRequests.length > 1 ? "s" : ""} waiting for Head Office Executive approval
                    </span>
                  </div>
                  <div className="space-y-2">
                    {hoWaitingRequests.map((request) => (
                      <div key={request.id} className="rounded border border-blue-200 bg-white p-3 text-sm">
                        <div className="flex items-center justify-between gap-2 mb-1">
                          <span className="font-semibold">{request.chemical_name}</span>
                          {getStatusBadge(request.status)}
                        </div>
                        <div className="text-muted-foreground">
                          Qty: {request.quantity} {request.unit} • To: {request.to_district_name || "Pending destination"}
                        </div>
                        <div className="mt-1 text-xs text-blue-700">
                          This request has left Regional Manager pending review and is now in the Head Office approval pipeline.
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            )}
            <StockRestockRequest />
          </TabsContent>
        )}
      </Tabs>

      </div>
      </TabsContent>

      <StoreIssueVoucherModal
        open={transferIssueVoucherOpen}
        onOpenChange={(open) => {
          setTransferIssueVoucherOpen(open)
          if (!open) {
            setSelectedTransferForIssuance(null)
            setTransferVoucherRequisition(null)
          }
        }}
        requisition={transferVoucherRequisition || undefined}
        chemical={selectedTransferForIssuance ? {
          id: selectedTransferForIssuance.chemical_id,
          name: selectedTransferForIssuance.chemical_name,
          measurement_unit: selectedTransferForIssuance.unit,
        } : null}
        onIssuanceComplete={async () => {
          if (!selectedTransferForIssuance) return

          try {
            await persistTransferMutation("issue", selectedTransferForIssuance.id)
            toast.success("Transfer voucher saved", {
              description: "The issuance has been recorded and is now visible in the issuance view.",
            })

            await Promise.all([loadTransferRequests(), loadPendingApprovals(), loadDistrictStocks()])
          } catch (error: any) {
            console.error("Error finalizing transfer issuance:", error)
            toast.error("Voucher saved but transfer update failed", { description: error.message })
          } finally {
            setTransferIssueVoucherOpen(false)
            setSelectedTransferForIssuance(null)
            setTransferVoucherRequisition(null)
          }
        }}
      />

      {/* Edit Transfer Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Transfer Request</DialogTitle>
            <DialogDescription>
              Review and amend the transfer details before approval. Only pending requests can be edited.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            {canApprove && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="edit-from-district">Source District *</Label>
                  <Select value={transferForm.from_district_id} onValueChange={(value) =>
                    setTransferForm({ ...transferForm, from_district_id: value })
                  }>
                    <SelectTrigger id="edit-from-district">
                      <SelectValue placeholder="Select source district" />
                    </SelectTrigger>
                    <SelectContent>
                      {districts.map((district) => {
                        const districtStock = districtStocks.find(
                          (stock) => stock.location_id === district.id && stock.chemical_id === parseInt(transferForm.chemical_id)
                        )
                        return (
                          <SelectItem key={district.id} value={district.id.toString()}>
                            {district.name}{districtStock ? ` — ${districtStock.current_stock} ${districtStock.unit}` : " — 0"}
                          </SelectItem>
                        )
                      })}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="edit-to-district">Destination District *</Label>
                  <Select value={transferForm.to_district_id} onValueChange={(value) =>
                    setTransferForm({ ...transferForm, to_district_id: value })
                  }>
                    <SelectTrigger id="edit-to-district">
                      <SelectValue placeholder="Select destination district" />
                    </SelectTrigger>
                    <SelectContent>
                      {districts.map((district) => (
                        <SelectItem key={district.id} value={district.id.toString()}>
                          {district.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </>
            )}
            <div className="space-y-2">
              <Label htmlFor="edit-chemical">Chemical *</Label>
              <Select value={transferForm.chemical_id} onValueChange={(value) =>
                setTransferForm({ ...transferForm, chemical_id: value })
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
            {canApprove && transferForm.chemical_id && (
              <div className="rounded-md border border-blue-200 bg-blue-50 p-3 space-y-2">
                <div className="text-xs font-semibold text-blue-800">District stock levels for selected chemical</div>
                {sourceStockOptions.length === 0 ? (
                  <div className="space-y-1">
                    <p className="text-xs text-blue-700">No district in your region currently has this chemical in stock.</p>
                    <p className="text-xs text-amber-700 font-medium">RM can still forward this shortage to Head Office Executive for approval.</p>
                  </div>
                ) : (
                  <div className="space-y-1 max-h-32 overflow-auto">
                    {sourceStockOptions.map((stock) => (
                      <div
                        key={`${stock.location_id}-${stock.chemical_id}`}
                        className={`flex items-center justify-between rounded px-2 py-1 text-xs ${String(stock.location_id) === String(transferForm.from_district_id) ? "bg-white border border-blue-300" : "bg-white/70"}`}
                      >
                        <span className="font-medium">{stock.location_name}</span>
                        <span className={stock.current_stock > 0 ? "text-green-700 font-semibold" : "text-red-600 font-semibold"}>
                          {stock.current_stock} {stock.unit}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="edit-quantity">Quantity *</Label>
              <Input
                id="edit-quantity"
                type="number"
                value={transferForm.quantity}
                onChange={(e) => setTransferForm({ ...transferForm, quantity: e.target.value })}
                placeholder="Enter quantity"
                min="1"
                max={availableStockForTransfer || undefined}
              />
              {canApprove && transferForm.from_district_id && transferForm.chemical_id && (
                <p className="text-xs text-muted-foreground">
                  Available in selected source district: {availableStockForTransfer}
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-reason">Reason / RM remarks to Head Office *</Label>
              <Textarea
                id="edit-reason"
                value={transferForm.reason}
                onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })}
                placeholder="Explain why this transfer is needed"
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setEditDialogOpen(false)
              setSelectedRequest(null)
              setTransferForm({ from_district_id: "", to_district_id: "", chemical_id: "", quantity: "", reason: "" })
            }}>
              Cancel
            </Button>
            <Button
              onClick={handleUpdateTransfer}
              disabled={loading}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {loading ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Approve Dialog */}
      <Dialog open={approveDialogOpen} onOpenChange={setApproveDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve Transfer</DialogTitle>
            <DialogDescription>
              {selectedRequest && isHOExecutive && selectedRequest.status === "pending_ho_approval"
                ? "Approving will send this request to the Head Office Central Stores Keeper for issuance to the receiving region's Regional Store Keeper."
                : selectedRequest && isRegionalManager && getRegionalChemicalStockTotal(districtStocks, selectedRequest.chemical_id) <= 0
                ? "No district stock is available in this region. Approval will forward this request to Head Office Executive."
                : "By approving, stock will be moved from the source location to the destination district."}
            </DialogDescription>
          </DialogHeader>
          {selectedRequest && (
            <div className="space-y-3 py-4">
              <div className="p-4 bg-muted rounded-lg">
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="font-medium">Chemical:</span>{" "}
                    {selectedRequest.chemical_name}
                  </div>
                  <div>
                    <span className="font-medium">Quantity:</span>{" "}
                    {selectedRequest.quantity} {selectedRequest.unit}
                  </div>
                  <div>
                    <span className="font-medium">To:</span>{" "}
                    {selectedRequest.to_district_name}
                  </div>
                  <div>
                    <span className="font-medium">Requested By:</span>{" "}
                    {selectedRequest.requested_by_name}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 text-sm text-amber-600 bg-amber-50 p-3 rounded">
                <AlertTriangle className="h-4 w-4" />
                <span>
                  {selectedRequest && isHOExecutive && selectedRequest.status === "pending_ho_approval"
                    ? "After this approval, Head Office Central Stores Keeper will issue only the approved quantity to the receiving region."
                    : selectedRequest && isRegionalManager && getRegionalChemicalStockTotal(districtStocks, selectedRequest.chemical_id) <= 0
                    ? "This region has no stock for the selected chemical. The request will be sent to Head Office Executive instead of being blocked."
                    : "Stock will be deducted from your district immediately upon approval"}
                </span>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setApproveDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleApproveTransfer}
              disabled={loading}
              className="bg-green-600 hover:bg-green-700"
            >
              {loading ? "Approving..." : selectedRequest && isHOExecutive && selectedRequest.status === "pending_ho_approval" ? "Approve & Send to HO Store" : "Approve Transfer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Transfer Flow Dialog */}
      <Dialog open={!!viewFlowRequest} onOpenChange={() => setViewFlowRequest(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Transfer Request Flow</DialogTitle>
            {viewFlowRequest && (
              <p className="text-sm text-muted-foreground">
                {viewFlowRequest.chemical_name} — {viewFlowRequest.quantity} {viewFlowRequest.unit}
              </p>
            )}
          </DialogHeader>
          {viewFlowRequest && (
            <RequestApprovalFlow type="transfer" record={viewFlowRequest} />
          )}
        </DialogContent>
      </Dialog>

      {/* Reject Dialog */}
      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Transfer</DialogTitle>
            <DialogDescription>
              Please provide a reason for rejecting this transfer request.
            </DialogDescription>
          </DialogHeader>
          {selectedRequest && (
            <div className="space-y-4 py-4">
              <div className="p-4 bg-muted rounded-lg">
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="font-medium">Chemical:</span>{" "}
                    {selectedRequest.chemical_name}
                  </div>
                  <div>
                    <span className="font-medium">Quantity:</span>{" "}
                    {selectedRequest.quantity} {selectedRequest.unit}
                  </div>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="transfer-rejection-reason">Reason for Rejection *</Label>
                <Textarea
                  id="transfer-rejection-reason"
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
              onClick={handleRejectTransfer}
              disabled={loading || !rejectionReason.trim()}
              variant="destructive"
            >
              {loading ? "Rejecting..." : "Reject Transfer"}
            </Button>
          </DialogFooter>
        </DialogContent>
        </Dialog>

      {/* Regional Transfers Tab */}
      {(isRegionalStoreKeeper || user?.user_roles?.name === "Head Office Central Stores Keeper" || user?.user_roles?.name === "Head Office Executive" || isAdmin) && (
        <TabsContent value="regional" className="mt-4">
          <RegionalStockTransfer />
        </TabsContent>
      )}
    </Tabs>
  )
}


