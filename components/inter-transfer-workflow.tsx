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
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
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
  RotateCcw,
  Plus,
  Eye,
  Download,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth"
import { formatDateToDDMMYYYY } from "@/lib/date-formatter"
import { generateMaterialGoodsReturnPDF, downloadPDF } from "@/lib/pdf-generator"
import { transferStock } from "@/lib/stock-transaction-processor"

// Types
interface TransferRequest {
  id: number
  request_number: string
  request_type: "inter_transfer" | "material_return"
  from_location_id: number
  from_location_name: string
  to_location_id: number
  to_location_name: string
  status: "pending" | "approved" | "rejected" | "executed"
  requester_id: number
  requester_name: string
  requester_role: string
  current_approver_role: string
  approval_trail: ApprovalStep[]
  items: TransferItem[]
  notes: string
  created_at: string
  updated_at: string
}

interface TransferItem {
  id: number
  chemical_id: number
  chemical_name: string
  quantity: number
  measurement_unit: string
  condition: string
  remarks: string
}

interface ApprovalStep {
  role: string
  status: "pending" | "approved" | "rejected"
  approver_name?: string
  approved_at?: string
  comments?: string
}

interface Location {
  id: number
  name: string
  type: "head_office" | "region" | "district"
  parent_location_id: number | null
  region_id: number | null
}

interface Chemical {
  id: number
  name: string
  measurement_unit: string
}

// Workflow approval rules based on CORRECTED spec:
// District Level: District Officer/Zonal Officer → Regional Manager → HO Executive (if material return)
// Regional Level: Regional Manager → HO Executive → Other RM (consult if inter-regional) → Both RMs & SKs execute
const APPROVAL_WORKFLOWS = {
  // District transfers - all go to Regional Manager
  district_transfer: {
    initiator: "District Officer / Zonal Officer",
    approver: "Regional Manager",
    executor: "District Officer",
  },
  // District material returns - escalates to HO Executive
  district_material_return: {
    initiator: "District Officer / Zonal Officer",
    approvers: ["Regional Manager", "Head Office Executive"],
    executor: "District Officer",
  },
  // Regional transfers
  regional_transfer: {
    initiator: "Regional Manager",
    approver: "Head Office Executive",
    executor: "Regional Store Keeper",
  },
  // Inter-regional transfers - requires consultation with other RM
  inter_regional_transfer: {
    initiator: "Regional Manager",
    approvers: ["Head Office Executive", "Regional Manager (Other Region - Consultation)"],
    executors: ["Regional Manager", "Regional Store Keeper", "Regional Manager (Other Region)", "Regional Store Keeper (Other Region)"],
  },
}

export function InterTransferWorkflow() {
  const { user } = useAuth()
  const supabase = createClient()

  // Role checks
  // DSK role removed - District Officer now handles all district operations including issuance
  const userRole = user?.user_roles?.name || ""
  const isDistrictOfficer = userRole === "District Officer"
  const isZonalOfficer = userRole === "Zonal Officer"
  const isRegionalManager = userRole === "Regional Manager"
  const isRegionalSK = userRole === "Regional Store Keeper"
  const isHOExecutive = userRole === "Head Office Executive"
  const isHOCentralSK = userRole === "Head Office Central Stores Keeper"
  const isAdmin = userRole === "Admin"

  // Permission checks
  const canInitiateTransfer = isDistrictOfficer || isZonalOfficer || isRegionalManager || isAdmin
  // Zonal Officer can approve intra-zone transfers
  const canApprove = isZonalOfficer || isRegionalManager || isHOExecutive || isAdmin
  // HO Executive executes HO-level transfers; HO Central SK does NOT execute (per policy)
  const canExecuteTransfer = isDistrictOfficer || isRegionalSK || isHOExecutive || isAdmin
  const isViewOnly = !canInitiateTransfer && !canApprove && !canExecuteTransfer

  // State
  const [activeTab, setActiveTab] = useState(
    canApprove ? "pending-approvals" : canExecuteTransfer ? "execute" : "my-requests"
  )
  const [loading, setLoading] = useState(false)
  const [requests, setRequests] = useState<TransferRequest[]>([])
  const [allTransfers, setAllTransfers] = useState<TransferRequest[]>([])
  const [pendingApprovals, setPendingApprovals] = useState<TransferRequest[]>([])
  const [executionQueue, setExecutionQueue] = useState<TransferRequest[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [chemicals, setChemicals] = useState<Chemical[]>([])

  // Dialog states
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [viewDialogOpen, setViewDialogOpen] = useState(false)
  const [approveDialogOpen, setApproveDialogOpen] = useState(false)
  const [executeDialogOpen, setExecuteDialogOpen] = useState(false)
  const [selectedRequest, setSelectedRequest] = useState<TransferRequest | null>(null)

  // Form states
  const [requestType, setRequestType] = useState<"inter_transfer" | "material_return">("inter_transfer")
  const [fromLocationId, setFromLocationId] = useState("")
  const [toLocationId, setToLocationId] = useState("")
  const [transferItems, setTransferItems] = useState<Partial<TransferItem>[]>([
    { chemical_id: 0, quantity: 0, condition: "good", remarks: "" },
  ])
  const [notes, setNotes] = useState("")
  const [approvalComments, setApprovalComments] = useState("")
  const [executionNotes, setExecutionNotes] = useState("")
  const [approvedItemQuantities, setApprovedItemQuantities] = useState<Record<number, number>>({})

  useEffect(() => {
    if (user) {
      loadData()
    }
  }, [user])

  const loadData = async () => {
    setLoading(true)
    try {
      await Promise.all([
        loadRequests(),
        isHOCentralSK ? loadAllTransfers() : Promise.resolve(),
        loadPendingApprovals(),
        loadExecutionQueue(),
        loadLocations(),
        loadChemicals(),
      ])
    } finally {
      setLoading(false)
    }
  }

  const loadRequests = async () => {
    if (!user) return

    try {
      let query = supabase
        .from("goods_return_requests")
        .select(`
          *,
          goods_return_items(*),
          goods_return_approvals(*)
        `)
        .order("created_at", { ascending: false })

      const filters: string[] = []
      if (user.id != null) {
        filters.push(`requester_id.eq.${user.id}`)
      }
      if (user.location_id != null) {
        filters.push(`from_location_id.eq.${user.location_id}`)
      }

      if (filters.length > 0) {
        query = query.or(filters.join(","))
      }

      const { data, error } = await query

      if (error) {
        console.error("Error loading requests:", {
          message: error.message,
          details: error.details,
          hint: error.hint,
          code: error.code,
        })
        return
      }

      // Enrich with location and user names
      const enrichedRequests = await enrichRequests(data || [])
      setRequests(enrichedRequests)
    } catch {
      // Structured Supabase error details are logged above when available.
    }
  }

  const loadAllTransfers = async () => {
    // HO Central Keeper can see ALL transfers in the system
    if (!isHOCentralSK) return

    try {
      const { data, error } = await supabase
        .from("goods_return_requests")
        .select(`
          *,
          goods_return_items(*),
          goods_return_approvals(*)
        `)
        .order("created_at", { ascending: false })

      if (error) throw error

      // Enrich with location and user names
      const enrichedRequests = await enrichRequests(data || [])
      setAllTransfers(enrichedRequests)
    } catch (error) {
      console.error("[v0] Error loading all transfers:", error)
    }
  }

  const loadPendingApprovals = async () => {
    if (!user || !canApprove) return

    try {
      let query = supabase
        .from("goods_return_requests")
        .select(`
          *,
          goods_return_items(*),
          goods_return_approvals(*)
        `)
        .eq("status", "pending")
        .order("created_at", { ascending: false })

      // Filter based on role
      if (isZonalOfficer) {
        // Zonal Officer approves inter-district transfers within their zone
        const zoneId = (user as any).zone_id
        if (zoneId) {
          const { data: zoneLocations } = await supabase
            .from("qcc_locations")
            .select("id")
            .eq("zone_id", zoneId)
            .eq("type", "District")

          const zoneLocationIds = zoneLocations?.map(l => l.id) || []
          if (zoneLocationIds.length > 0) {
            query = query.in("from_location_id", zoneLocationIds)
          }
        }
      } else if (isRegionalManager) {
        // Regional Manager approves district requests within their region (inter-zone)
        const { data: districtLocations } = await supabase
          .from("qcc_locations")
          .select("id")
          .eq("region_id", user.region_id)
          .eq("type", "District")

        const districtIds = districtLocations?.map(l => l.id) || []
        if (districtIds.length > 0) {
          query = query.in("from_location_id", districtIds)
        }
      } else if (isHOExecutive) {
        // HO Executive approves regional requests
        const { data: regionalLocations } = await supabase
          .from("qcc_locations")
          .select("id")
          .eq("type", "Regional")

        const regionIds = regionalLocations?.map(l => l.id) || []
        if (regionIds.length > 0) {
          query = query.in("from_location_id", regionIds)
        }
      }

      const { data, error } = await query

      if (error) throw error

      const enrichedRequests = await enrichRequests(data || [])
      setPendingApprovals(enrichedRequests)
    } catch (error) {
      console.error("Error loading pending approvals:", error)
    }
  }

  const loadExecutionQueue = async () => {
    if (!user || !canExecuteTransfer) return

    try {
      let query = supabase
        .from("goods_return_requests")
        .select(`
          *,
          goods_return_items(*),
          goods_return_approvals(*)
        `)
        .eq("status", "approved")
        .order("created_at", { ascending: false })

      // Filter based on role and location
      // District Officer now handles execution (DSK role removed)
      if (isDistrictOfficer) {
        query = query.eq("from_location_id", user.location_id)
      } else if (isRegionalSK) {
        query = query.eq("from_location_id", user.location_id)
      }

      const { data, error } = await query

      if (error) throw error

      const enrichedRequests = await enrichRequests(data || [])
      setExecutionQueue(enrichedRequests)
    } catch (error) {
      console.error("Error loading execution queue:", error)
    }
  }

  const loadLocations = async () => {
    try {
      const { data, error } = await supabase
        .from("qcc_locations")
        .select("id, name, type, parent_location_id, region_id")
        .eq("active", true)
        .order("name")

      if (error) throw error
      setLocations(data || [])
    } catch (error) {
      console.error("Error loading locations:", error)
    }
  }

  const loadChemicals = async () => {
    try {
      const { data, error } = await supabase
        .from("chemicals")
        .select("id, name, measurement_unit")
        .eq("active", true)
        .order("name")

      if (error) throw error
      setChemicals(data || [])
    } catch (error) {
      console.error("Error loading chemicals:", error)
    }
  }

  const enrichRequests = async (rawRequests: any[]): Promise<TransferRequest[]> => {
    if (rawRequests.length === 0) return []

    // Load users and locations for enrichment
    const [usersRes, locationsRes, chemicalsRes] = await Promise.all([
      supabase.from("qcc_users").select("id, full_name, role_id, user_roles(name)"),
      supabase.from("qcc_locations").select("id, name, type"),
      supabase.from("chemicals").select("id, name, measurement_unit"),
    ])

    const usersMap = new Map(usersRes.data?.map(u => [u.id, u]) || [])
    const locationsMap = new Map(locationsRes.data?.map(l => [l.id, l]) || [])
    const chemicalsMap = new Map(chemicalsRes.data?.map(c => [c.id, c]) || [])

    return rawRequests.map(req => {
      const requester = usersMap.get(req.requester_id)
      const fromLocation = locationsMap.get(req.from_location_id)
      const toLocation = locationsMap.get(req.to_location_id)

      // Build approval trail from goods_return_approvals
      const approvalTrail: ApprovalStep[] = (req.goods_return_approvals || []).map((a: any) => ({
        role: a.approver_role,
        status: a.status,
        approver_name: usersMap.get(a.approver_id)?.full_name || "Unknown",
        approved_at: a.created_at,
        comments: a.comments,
      }))

      // Build items
      const items: TransferItem[] = (req.goods_return_items || []).map((item: any) => {
        const chemical = chemicalsMap.get(item.chemical_id)
        return {
          id: item.id,
          chemical_id: item.chemical_id,
          chemical_name: chemical?.name || "Unknown",
          quantity: item.quantity,
          measurement_unit: chemical?.measurement_unit || item.measurement_unit || "units",
          condition: item.condition || "good",
          remarks: item.remarks || "",
        }
      })

      return {
        id: req.id,
        request_number: req.request_number,
        request_type: req.request_type || "inter_transfer",
        from_location_id: req.from_location_id,
        from_location_name: fromLocation?.name || "Unknown",
        to_location_id: req.to_location_id,
        to_location_name: toLocation?.name || "Unknown",
        status: req.status,
        requester_id: req.requester_id,
        requester_name: requester?.full_name || "Unknown",
        requester_role: (requester?.user_roles as any)?.name || "Unknown",
        current_approver_role: determineCurrentApprover(fromLocation?.type, req.status),
        approval_trail: approvalTrail,
        items,
        notes: req.notes || "",
        created_at: req.created_at,
        updated_at: req.updated_at,
      }
    })
  }

  const determineCurrentApprover = (
    locationType: string | undefined,
    status: string
  ): string => {
    if (status !== "pending") return ""

    // Simple logic: District transfers go to Regional Manager, Regional go to HO Executive
    if (locationType === "region" || locationType === "Regional") {
      return "Head Office Executive"
    }
    return "Regional Manager"
  }

  const generateRequestNumber = async (): Promise<string> => {
    const prefix = requestType === "inter_transfer" ? "ITR" : "MRN"
    const { data } = await supabase
      .from("goods_return_requests")
      .select("id")
      .order("id", { ascending: false })
      .limit(1)

    const nextNum = (data?.[0]?.id || 0) + 1
    return `${prefix}-${String(nextNum).padStart(6, "0")}`
  }

  const handleCreateRequest = async () => {
    if (!user || !fromLocationId || !toLocationId || transferItems.length === 0) {
      toast.error("Please fill in all required fields")
      return
    }

    // Validate items
    const validItems = transferItems.filter(item => item.chemical_id && item.quantity && item.quantity > 0)
    if (validItems.length === 0) {
      toast.error("Please add at least one item with valid quantity")
      return
    }

    try {
      setLoading(true)

      const requestNumber = await generateRequestNumber()

      // Create the request
      const { data: newRequest, error: requestError } = await supabase
        .from("goods_return_requests")
        .insert({
          request_number: requestNumber,
          from_location_id: parseInt(fromLocationId),
          to_location_id: parseInt(toLocationId),
          requester_id: user.id,
          status: "pending",
          notes,
        })
        .select()
        .single()

      if (requestError) throw requestError

      // Create items
      const itemsToInsert = validItems.map(item => ({
        return_request_id: newRequest.id,
        chemical_id: item.chemical_id,
        quantity: item.quantity,
        condition: item.condition || "good",
        remarks: item.remarks || "",
        measurement_unit: chemicals.find(c => c.id === item.chemical_id)?.measurement_unit || "units",
      }))

      const { error: itemsError } = await supabase
        .from("goods_return_items")
        .insert(itemsToInsert)

      if (itemsError) throw itemsError

      // Determine approver and notify them
      const fromLocation = locations.find(l => l.id === parseInt(fromLocationId))
      const approverRole = fromLocation?.type === "district" ? "Regional Manager" : "Head Office Executive"

      // Find approvers to notify
      const { data: approverRoleData } = await supabase
        .from("user_roles")
        .select("id")
        .ilike("name", `%${approverRole}%`)
        .maybeSingle()

      if (approverRoleData) {
        let approversQuery = supabase
          .from("qcc_users")
          .select("id")
          .eq("role_id", approverRoleData.id)
          .eq("status", "active")

        if (fromLocation?.type === "district") {
          approversQuery = approversQuery.eq("region_id", fromLocation.region_id)
        }

        const { data: approvers } = await approversQuery

        // Create notifications for approvers
        for (const approver of approvers || []) {
          await supabase.from("authorization_notifications").insert({
            user_id: approver.id,
            type: "transfer_approval_required",
            title: `${requestType === "inter_transfer" ? "Inter-Transfer" : "Material Return"} Request Pending`,
            description: `Request ${requestNumber} requires your approval.`,
            action_url: `/approvals?request=${newRequest.id}`,
          })
        }
      }

      toast.success("Request created successfully", {
        description: `Request ${requestNumber} has been submitted for approval`,
      })

      // Reset form
      setCreateDialogOpen(false)
      setFromLocationId("")
      setToLocationId("")
      setTransferItems([{ chemical_id: 0, quantity: 0, condition: "good", remarks: "" }])
      setNotes("")
      loadData()
    } catch (error: any) {
      console.error("Error creating request:", error)
      toast.error("Failed to create request", { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  const handleApprove = async (approved: boolean) => {
    if (!selectedRequest || !user) return

    try {
      setLoading(true)

      // Build approved quantities note for HO Executive approvals
      const approvedQtySummary = isHOExecutive && Object.keys(approvedItemQuantities).length > 0
        ? `\n[Approved Quantities: ${selectedRequest.items.map(item =>
            `${item.chemical_name}: ${approvedItemQuantities[item.id] ?? item.quantity} ${item.measurement_unit}`
          ).join(", ")}]`
        : ""

      // Create approval record
      const { error: approvalError } = await supabase
        .from("goods_return_approvals")
        .insert({
          return_request_id: selectedRequest.id,
          approver_id: user.id,
          approver_role: userRole,
          status: approved ? "approved" : "rejected",
          comments: approvalComments + approvedQtySummary,
        })

      if (approvalError) throw approvalError

      // Update request status
      const newStatus = approved ? "approved" : "rejected"
      const { error: updateError } = await supabase
        .from("goods_return_requests")
        .update({
          status: newStatus,
          approved_by: user.id,
          approval_timestamp: new Date().toISOString(),
          rejection_reason: approved ? null : approvalComments,
        })
        .eq("id", selectedRequest.id)

      if (updateError) throw updateError

      // Notify requester
      await supabase.from("authorization_notifications").insert({
        user_id: selectedRequest.requester_id,
        type: approved ? "transfer_approved" : "transfer_rejected",
        title: `Request ${selectedRequest.request_number} ${approved ? "Approved" : "Rejected"}`,
        description: approved
          ? `Your request has been approved and is ready for execution by the storekeeper.`
          : `Your request has been rejected. Reason: ${approvalComments}`,
        action_url: `/transfers?request=${selectedRequest.id}`,
      })

      // If approved, notify the relevant officer/storekeeper to execute
      // DSK role removed - District Officer now handles execution at district level
      if (approved) {
        const fromLocation = locations.find(l => l.id === selectedRequest.from_location_id)
        const executorRole = (fromLocation?.type === "district" || fromLocation?.type === "District") 
          ? "District Officer" 
          : "Regional Store Keeper"

        const { data: executorRoleData } = await supabase
          .from("user_roles")
          .select("id")
          .ilike("name", `%${executorRole}%`)
          .maybeSingle()

        if (executorRoleData) {
          const { data: executors } = await supabase
            .from("qcc_users")
            .select("id")
            .eq("role_id", executorRoleData.id)
            .eq("location_id", selectedRequest.from_location_id)
            .eq("status", "active")

          for (const executor of executors || []) {
            await supabase.from("authorization_notifications").insert({
              user_id: executor.id,
              type: "transfer_execution_required",
              title: `Execute ${selectedRequest.request_type === "inter_transfer" ? "Inter-Transfer" : "Material Return"}`,
              description: `Request ${selectedRequest.request_number} has been approved and requires execution.`,
              action_url: `/transfers?execute=${selectedRequest.id}`,
            })
          }
        }
      }

      toast.success(`Request ${approved ? "approved" : "rejected"} successfully`)

      setApproveDialogOpen(false)
      setSelectedRequest(null)
      setApprovalComments("")
      setApprovedItemQuantities({})
      loadData()
    } catch (error: any) {
      console.error("Error processing approval:", error)
      toast.error("Failed to process approval", { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  const handleExecute = async () => {
    if (!selectedRequest || !user) return

    try {
      setLoading(true)

      // Create execution log
      const { error: logError } = await supabase
        .from("goods_return_logs")
        .insert({
          return_request_id: selectedRequest.id,
          executed_by: user.id,
          execution_status: "completed",
          execution_details: executionNotes,
        })

      if (logError) throw logError

      // Update stock levels using stock transaction processor
      for (const item of selectedRequest.items) {
        const result = await transferStock(
          item.chemical_id.toString(),
          selectedRequest.from_location_id.toString(),
          selectedRequest.to_location_id.toString(),
          item.quantity,
          user.user.id,
          selectedRequest.id.toString()
        )
        
        if (!result.success) {
          console.warn(`[v0] Stock transfer failed for chemical ${item.chemical_id}:`, result.error)
        }
      }

      // Update request status
      const { error: updateError } = await supabase
        .from("goods_return_requests")
        .update({
          status: "executed",
          executed_at: new Date().toISOString(),
        })
        .eq("id", selectedRequest.id)

      if (updateError) throw updateError

      // Notify requester
      await supabase.from("authorization_notifications").insert({
        user_id: selectedRequest.requester_id,
        type: "transfer_executed",
        title: `Request ${selectedRequest.request_number} Executed`,
        description: `The ${selectedRequest.request_type === "inter_transfer" ? "inter-transfer" : "material return"} has been completed.`,
        action_url: `/transfers?request=${selectedRequest.id}`,
      })

      toast.success("Transfer executed successfully", {
        description: "Stock levels have been updated",
      })

      setExecuteDialogOpen(false)
      setSelectedRequest(null)
      setExecutionNotes("")
      loadData()
    } catch (error: any) {
      console.error("Error executing transfer:", error)
      toast.error("Failed to execute transfer", { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  const handleDownloadDocument = (request: TransferRequest) => {
    try {
      const returnData = {
        return_number: request.request_number,
        return_date: request.created_at,
        from_name: request.from_location_name,
        from_location_name: request.from_location_name,
        to_location_name: request.to_location_name,
        receiving_officer_name: request.to_location_name,
        officer_in_charge_name: user?.full_name || 'Officer in Charge',
        items: (request.items || []).map(item => ({
          description: item.chemical_name || item.chemical_id?.toString() || 'Chemical',
          quantity: item.quantity ?? 0,
          unit: item.unit ?? '',
          condition: item.condition ?? '',
          folio: "",
          remarks: item.remarks ?? '',
        })),
      }
      const pdf = generateMaterialGoodsReturnPDF(returnData)
      downloadPDF(pdf, `${request.request_number}.pdf`)
      toast.success("Document downloaded")
    } catch (error) {
      console.error('[v0] PDF generation error:', error)
      toast.error("Failed to generate document")
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return <Badge className="bg-amber-100 text-amber-800 gap-1"><Clock className="h-3 w-3" />Pending</Badge>
      case "approved":
        return <Badge className="bg-blue-100 text-blue-800 gap-1"><CheckCircle2 className="h-3 w-3" />Approved</Badge>
      case "rejected":
        return <Badge className="bg-red-100 text-red-800 gap-1"><XCircle className="h-3 w-3" />Rejected</Badge>
      case "executed":
        return <Badge className="bg-green-100 text-green-800 gap-1"><CheckCircle2 className="h-3 w-3" />Executed</Badge>
      default:
        return <Badge variant="outline">{status}</Badge>
    }
  }

  const addItem = () => {
    setTransferItems([...transferItems, { chemical_id: 0, quantity: 0, condition: "good", remarks: "" }])
  }

  const removeItem = (index: number) => {
    if (transferItems.length > 1) {
      setTransferItems(transferItems.filter((_, i) => i !== index))
    }
  }

  const updateItem = (index: number, field: string, value: any) => {
    const updated = [...transferItems]
    updated[index] = { ...updated[index], [field]: value }
    setTransferItems(updated)
  }

  // Get available destination locations based on user's location type
  const getDestinationLocations = () => {
    const fromLocation = locations.find(l => l.id === parseInt(fromLocationId))
    if (!fromLocation) return locations

    // District can transfer to other districts in same region OR to their regional office
    if (fromLocation.type === "district") {
      return locations.filter(l => 
        (l.type === "district" && l.region_id === fromLocation.region_id && l.id !== fromLocation.id) ||
        (l.type === "region" && l.id === fromLocation.region_id)
      )
    }

    // Region can transfer to other regions OR to head office
    if (fromLocation.type === "region") {
      return locations.filter(l => 
        (l.type === "region" && l.id !== fromLocation.id) ||
        l.type === "head_office"
      )
    }

    return locations
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Inter-Transfer & Material Returns</h2>
          <p className="text-muted-foreground">
            Manage chemical transfers between districts, regions, and head office
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          {canInitiateTransfer && (
            <Button onClick={() => setCreateDialogOpen(true)}>
              <Plus className="h-4 w-4 mr-2" />
              New Request
            </Button>
          )}
        </div>
      </div>

      {/* Workflow Info Card - CORRECTED FLOWS */}
      <Card className="bg-gradient-to-r from-emerald-50 to-teal-50 border-emerald-200">
        <CardHeader className="pb-2">
          <CardTitle className="text-lg flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5 text-emerald-600" />
            Approval Workflow & Status
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div className="flex items-start gap-3 pb-3 border-b md:border-b-0 md:border-r">
              <Building2 className="h-5 w-5 text-emerald-600 mt-0.5 flex-shrink-0" />
              <div className="space-y-2">
                <p className="font-medium">District Level</p>
                <ul className="text-muted-foreground space-y-1 text-xs">
                  <li>• District Officer/Zonal Officer initiates</li>
                  <li>• Request escalates to Regional Manager</li>
                  <li>• If Material Return → escalates to HO Executive</li>
                  <li>• District Officer executes approved transfers</li>
                </ul>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <Globe className="h-5 w-5 text-teal-600 mt-0.5 flex-shrink-0" />
              <div className="space-y-2">
                <p className="font-medium">Regional Level</p>
                <ul className="text-muted-foreground space-y-1 text-xs">
                  <li>• Regional Manager initiates transfer</li>
                  <li>• HO Executive approves</li>
                  <li>• Inter-Regional: Consult other Regional Manager</li>
                  <li>• Both RMs & Regional SKs execute transfer</li>
                </ul>
              </div>
            </div>
          </div>
          <div className="text-xs text-muted-foreground border-t pt-3">
            <p className="font-medium mb-1">Transfer Types:</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              <span className="bg-blue-50 px-2 py-1 rounded">Inter-Transfer: Between locations</span>
              <span className="bg-orange-50 px-2 py-1 rounded">Material Return: Return to source</span>
              <span className="bg-purple-50 px-2 py-1 rounded">Inter-Regional: Between regions</span>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="my-requests" className="gap-1">
            <Send className="h-4 w-4" />
            My Requests
            {requests.length > 0 && (
              <Badge variant="secondary" className="ml-1">{requests.length}</Badge>
            )}
          </TabsTrigger>
          {canApprove && (
            <TabsTrigger value="pending-approvals" className="gap-1">
              <Inbox className="h-4 w-4" />
              Pending Approvals
              {pendingApprovals.length > 0 && (
                <Badge variant="destructive" className="ml-1">{pendingApprovals.length}</Badge>
              )}
            </TabsTrigger>
          )}
          {canExecuteTransfer && (
            <TabsTrigger value="execute" className="gap-1">
              <Package className="h-4 w-4" />
              Execute Transfers
              {executionQueue.length > 0 && (
                <Badge className="ml-1 bg-blue-500">{executionQueue.length}</Badge>
              )}
            </TabsTrigger>
          )}
          <TabsTrigger value="all" className="gap-1">
            <ArrowRightLeft className="h-4 w-4" />
            All Transfers
          </TabsTrigger>
        </TabsList>

        {/* My Requests Tab */}
        <TabsContent value="my-requests">
          <Card>
            <CardHeader>
              <CardTitle>My Transfer Requests</CardTitle>
              <CardDescription>Requests you have initiated</CardDescription>
            </CardHeader>
            <CardContent>
              {requests.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <ArrowRightLeft className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>No requests found</p>
                </div>
              ) : (
                <ScrollArea className="h-[400px]">
                  <div className="space-y-3">
                    {requests.map(request => (
                      <Card key={request.id} className="hover:shadow-md transition-shadow">
                        <CardContent className="p-4">
                          <div className="flex items-start justify-between">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="font-mono font-semibold">{request.request_number}</span>
                                {getStatusBadge(request.status)}
                              </div>
                              <p className="text-sm text-muted-foreground">
                                From: {request.from_location_name} → To: {request.to_location_name}
                              </p>
                              <p className="text-xs text-muted-foreground">
                                Created: {formatDateToDDMMYYYY(request.created_at)}
                              </p>
                            </div>
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  setSelectedRequest(request)
                                  setViewDialogOpen(true)
                                }}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleDownloadDocument(request)}
                              >
                                <Download className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Pending Approvals Tab */}
        {canApprove && (
          <TabsContent value="pending-approvals">
            <Card>
              <CardHeader>
                <CardTitle>Pending Approvals</CardTitle>
                <CardDescription>Requests awaiting your approval</CardDescription>
              </CardHeader>
              <CardContent>
                {pendingApprovals.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <CheckCircle2 className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>No pending approvals</p>
                  </div>
                ) : (
                  <ScrollArea className="h-[400px]">
                    <div className="space-y-3">
                      {pendingApprovals.map(request => (
                        <Card key={request.id} className="border-amber-200 bg-amber-50/50">
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between">
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-semibold">{request.request_number}</span>
                                  <Badge className="bg-amber-100 text-amber-800">Awaiting Your Approval</Badge>
                                </div>
                                <p className="text-sm">
                                  <span className="font-medium">Requester:</span> {request.requester_name} ({request.requester_role})
                                </p>
                                <p className="text-sm text-muted-foreground">
                                  From: {request.from_location_name} → To: {request.to_location_name}
                                </p>
                                <p className="text-sm">
                                  <span className="font-medium">Items:</span> {request.items.length} chemical(s)
                                </p>
                              </div>
                              <div className="flex gap-2">
                                <Button
                                  size="sm"
                                  className="bg-green-600 hover:bg-green-700"
                                  onClick={() => {
                                    setSelectedRequest(request)
                                    // Pre-fill approved quantities with requested quantities
                                    const initQtys: Record<number, number> = {}
                                    request.items.forEach(item => { initQtys[item.id] = item.quantity })
                                    setApprovedItemQuantities(initQtys)
                                    setApproveDialogOpen(true)
                                  }}
                                >
                                  <CheckCircle2 className="h-4 w-4 mr-1" />
                                  Review
                                </Button>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </ScrollArea>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* Execute Transfers Tab */}
        {canExecuteTransfer && (
          <TabsContent value="execute">
            <Card>
              <CardHeader>
                <CardTitle>Transfers Ready for Execution</CardTitle>
                <CardDescription>Approved transfers awaiting stock movement</CardDescription>
              </CardHeader>
              <CardContent>
                {executionQueue.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <Package className="h-12 w-12 mx-auto mb-4 opacity-50" />
                    <p>No transfers to execute</p>
                  </div>
                ) : (
                  <ScrollArea className="h-[400px]">
                    <div className="space-y-3">
                      {executionQueue.map(request => (
                        <Card key={request.id} className="border-blue-200 bg-blue-50/50">
                          <CardContent className="p-4">
                            <div className="flex items-start justify-between">
                              <div className="space-y-1">
                                <div className="flex items-center gap-2">
                                  <span className="font-mono font-semibold">{request.request_number}</span>
                                  <Badge className="bg-blue-100 text-blue-800">Ready to Execute</Badge>
                                </div>
                                <p className="text-sm">
                                  From: {request.from_location_name} → To: {request.to_location_name}
                                </p>
                                <div className="mt-2">
                                  <p className="text-xs font-medium text-muted-foreground mb-1">Items to Transfer:</p>
                                  {request.items.slice(0, 3).map(item => (
                                    <p key={item.id} className="text-sm">
                                      • {item.chemical_name}: {item.quantity} {item.measurement_unit}
                                    </p>
                                  ))}
                                  {request.items.length > 3 && (
                                    <p className="text-sm text-muted-foreground">
                                      +{request.items.length - 3} more items
                                    </p>
                                  )}
                                </div>
                              </div>
                              <Button
                                className="bg-blue-600 hover:bg-blue-700"
                                onClick={() => {
                                  setSelectedRequest(request)
                                  setExecuteDialogOpen(true)
                                }}
                              >
                                <Package className="h-4 w-4 mr-1" />
                                Execute
                              </Button>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </ScrollArea>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}

        {/* All Transfers Tab */}
        <TabsContent value="all">
          <Card>
            <CardHeader>
              <CardTitle>All Transfer History</CardTitle>
              <CardDescription>
                {isHOCentralSK 
                  ? "Complete history of all transfers in the system" 
                  : "Complete history of all transfers"}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Request #</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>From</TableHead>
                    <TableHead>To</TableHead>
                    <TableHead>Requester</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {(isHOCentralSK ? allTransfers : requests).length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                        No transfer records found
                      </TableCell>
                    </TableRow>
                  ) : (
                    (isHOCentralSK ? allTransfers : requests).map(request => (
                      <TableRow key={request.id}>
                        <TableCell className="font-mono">{request.request_number}</TableCell>
                        <TableCell>
                          {request.request_type === "inter_transfer" ? (
                            <Badge variant="outline" className="gap-1">
                              <ArrowRightLeft className="h-3 w-3" />
                              Transfer
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="gap-1">
                              <RotateCcw className="h-3 w-3" />
                              Return
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell>{request.from_location_name}</TableCell>
                        <TableCell>{request.to_location_name}</TableCell>
                        <TableCell>{request.requester_name}</TableCell>
                        <TableCell>{getStatusBadge(request.status)}</TableCell>
                        <TableCell>{formatDateToDDMMYYYY(request.created_at)}</TableCell>
                        <TableCell>
                          <div className="flex gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => {
                                setSelectedRequest(request)
                                setViewDialogOpen(true)
                              }}
                            >
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => handleDownloadDocument(request)}
                            >
                              <Download className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Create Request Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create New Transfer Request</DialogTitle>
            <DialogDescription>
              Submit a new inter-transfer or material return request
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            {/* Request Type */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Request Type</Label>
                <Select value={requestType} onValueChange={(v: any) => setRequestType(v)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="inter_transfer">Inter-Transfer</SelectItem>
                    <SelectItem value="material_return">Material Return</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Locations */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>From Location *</Label>
                <Select value={fromLocationId} onValueChange={setFromLocationId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select source" />
                  </SelectTrigger>
                  <SelectContent>
                    {locations
                      .filter(l => l.id === user?.location_id || isAdmin)
                      .map(location => (
                        <SelectItem key={location.id} value={String(location.id)}>
                          {location.name} ({location.type})
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>To Location *</Label>
                <Select value={toLocationId} onValueChange={setToLocationId} disabled={!fromLocationId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Select destination" />
                  </SelectTrigger>
                  <SelectContent>
                    {getDestinationLocations().map(location => (
                      <SelectItem key={location.id} value={String(location.id)}>
                        {location.name} ({location.type})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Items */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <Label>Items to Transfer *</Label>
                <Button type="button" variant="outline" size="sm" onClick={addItem}>
                  <Plus className="h-4 w-4 mr-1" />
                  Add Item
                </Button>
              </div>
              <ScrollArea className="h-[200px] border rounded-lg p-2">
                {transferItems.map((item, index) => (
                  <div key={index} className="grid grid-cols-12 gap-2 mb-2 items-end">
                    <div className="col-span-5">
                      <Select
                        value={String(item.chemical_id || "")}
                        onValueChange={(v) => updateItem(index, "chemical_id", parseInt(v))}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select chemical" />
                        </SelectTrigger>
                        <SelectContent>
                          {chemicals.map(chem => (
                            <SelectItem key={chem.id} value={String(chem.id)}>
                              {chem.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-2">
                      <Input
                        type="number"
                        placeholder="Qty"
                        value={item.quantity || ""}
                        onChange={(e) => updateItem(index, "quantity", parseFloat(e.target.value) || 0)}
                      />
                    </div>
                    <div className="col-span-2">
                      <Select
                        value={item.condition || "good"}
                        onValueChange={(v) => updateItem(index, "condition", v)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="good">Good</SelectItem>
                          <SelectItem value="fair">Fair</SelectItem>
                          <SelectItem value="poor">Poor</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="col-span-2">
                      <Input
                        placeholder="Remarks"
                        value={item.remarks || ""}
                        onChange={(e) => updateItem(index, "remarks", e.target.value)}
                      />
                    </div>
                    <div className="col-span-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => removeItem(index)}
                        disabled={transferItems.length === 1}
                        className="text-red-500"
                      >
                        <XCircle className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))}
              </ScrollArea>
            </div>

            {/* Notes */}
            <div>
              <Label>Additional Notes</Label>
              <Textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Any additional information..."
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>
              Cancel
            </Button>
            <Button onClick={handleCreateRequest} disabled={loading}>
              {loading ? "Creating..." : "Submit Request"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* View Request Dialog */}
      <Dialog open={viewDialogOpen} onOpenChange={setViewDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Request Details - {selectedRequest?.request_number}</DialogTitle>
          </DialogHeader>

          {selectedRequest && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <Label className="text-muted-foreground">Status</Label>
                  <div className="mt-1">{getStatusBadge(selectedRequest.status)}</div>
                </div>
                <div>
                  <Label className="text-muted-foreground">Created</Label>
                  <p className="mt-1">{formatDateToDDMMYYYY(selectedRequest.created_at)}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">From</Label>
                  <p className="mt-1">{selectedRequest.from_location_name}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">To</Label>
                  <p className="mt-1">{selectedRequest.to_location_name}</p>
                </div>
                <div>
                  <Label className="text-muted-foreground">Requester</Label>
                  <p className="mt-1">{selectedRequest.requester_name} ({selectedRequest.requester_role})</p>
                </div>
              </div>

              <div>
                <Label className="text-muted-foreground">Items</Label>
                <Table className="mt-2">
                  <TableHeader>
                    <TableRow>
                      <TableHead>Chemical</TableHead>
                      <TableHead>Quantity</TableHead>
                      <TableHead>Condition</TableHead>
                      <TableHead>Remarks</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {selectedRequest.items.map(item => (
                      <TableRow key={item.id}>
                        <TableCell>{item.chemical_name}</TableCell>
                        <TableCell>{item.quantity} {item.measurement_unit}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{item.condition}</Badge>
                        </TableCell>
                        <TableCell>{item.remarks || "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>

              {selectedRequest.approval_trail.length > 0 && (
                <div>
                  <Label className="text-muted-foreground">Approval Trail</Label>
                  <div className="mt-2 space-y-2">
                    {selectedRequest.approval_trail.map((step, i) => (
                      <div key={i} className="flex items-center gap-2 text-sm">
                        {step.status === "approved" ? (
                          <CheckCircle2 className="h-4 w-4 text-green-500" />
                        ) : step.status === "rejected" ? (
                          <XCircle className="h-4 w-4 text-red-500" />
                        ) : (
                          <Clock className="h-4 w-4 text-amber-500" />
                        )}
                        <span className="font-medium">{step.role}:</span>
                        <span>{step.status}</span>
                        {step.approver_name && <span className="text-muted-foreground">by {step.approver_name}</span>}
                        {step.comments && <span className="text-muted-foreground">- "{step.comments}"</span>}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {selectedRequest.notes && (
                <div>
                  <Label className="text-muted-foreground">Notes</Label>
                  <p className="mt-1 text-sm">{selectedRequest.notes}</p>
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setViewDialogOpen(false)}>
              Close
            </Button>
            <Button onClick={() => selectedRequest && handleDownloadDocument(selectedRequest)}>
              <Download className="h-4 w-4 mr-1" />
              Download
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Approve/Reject Dialog */}
      <Dialog open={approveDialogOpen} onOpenChange={setApproveDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Review Request - {selectedRequest?.request_number}</DialogTitle>
            <DialogDescription>
              Approve or reject this transfer request
            </DialogDescription>
          </DialogHeader>

          {selectedRequest && (
            <div className="space-y-4">
              <div className="p-4 bg-muted rounded-lg space-y-2">
                <p><span className="font-medium">From:</span> {selectedRequest.from_location_name}</p>
                <p><span className="font-medium">To:</span> {selectedRequest.to_location_name}</p>
                <p><span className="font-medium">Requester:</span> {selectedRequest.requester_name}</p>
              </div>

              {/* Per-item approved quantity inputs — HO Executive sets exact approved qty */}
              <div>
                <Label className="font-semibold text-sm mb-2 block">
                  Approved Quantities
                  <span className="ml-2 text-xs font-normal text-muted-foreground">(Enter the quantity you wish to approve for each item)</span>
                </Label>
                <div className="border rounded-lg overflow-hidden">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/50">
                        <TableHead>Chemical</TableHead>
                        <TableHead className="text-right">Requested</TableHead>
                        <TableHead className="text-right w-36">Approved Qty</TableHead>
                        <TableHead>Unit</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {selectedRequest.items.map(item => (
                        <TableRow key={item.id}>
                          <TableCell className="font-medium">{item.chemical_name}</TableCell>
                          <TableCell className="text-right">{item.quantity}</TableCell>
                          <TableCell className="text-right">
                            <Input
                              type="number"
                              min={0}
                              max={item.quantity}
                              value={approvedItemQuantities[item.id] ?? item.quantity}
                              onChange={(e) =>
                                setApprovedItemQuantities(prev => ({
                                  ...prev,
                                  [item.id]: parseFloat(e.target.value) || 0
                                }))
                              }
                              className="h-8 text-right w-24 ml-auto"
                            />
                          </TableCell>
                          <TableCell className="text-muted-foreground">{item.measurement_unit}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>

              <div>
                <Label>Comments</Label>
                <Textarea
                  value={approvalComments}
                  onChange={(e) => setApprovalComments(e.target.value)}
                  placeholder="Add any comments..."
                />
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setApproveDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => handleApprove(false)}
              disabled={loading || !approvalComments.trim()}
            >
              <XCircle className="h-4 w-4 mr-1" />
              Reject
            </Button>
            <Button
              className="bg-green-600 hover:bg-green-700"
              onClick={() => handleApprove(true)}
              disabled={loading}
            >
              <CheckCircle2 className="h-4 w-4 mr-1" />
              Approve
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Execute Transfer Dialog */}
      <Dialog open={executeDialogOpen} onOpenChange={setExecuteDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Execute Transfer - {selectedRequest?.request_number}</DialogTitle>
            <DialogDescription>
              Confirm stock movement for this approved transfer
            </DialogDescription>
          </DialogHeader>

          {selectedRequest && (
            <div className="space-y-4">
              <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
                <p className="font-medium text-blue-800 mb-2">Stock Movement</p>
                <p className="text-sm"><span className="font-medium">From:</span> {selectedRequest.from_location_name}</p>
                <p className="text-sm"><span className="font-medium">To:</span> {selectedRequest.to_location_name}</p>
              </div>

              <div>
                <Label className="text-muted-foreground mb-2 block">Items to Transfer</Label>
                <div className="border rounded-lg overflow-hidden">
                  <table className="w-full text-sm">
                    <thead className="bg-muted">
                      <tr>
                        <th className="text-left p-2 font-medium">Chemical</th>
                        <th className="text-right p-2 font-medium">Qty Requested</th>
                        <th className="text-right p-2 font-medium">Qty Approved</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedRequest.items.map(item => (
                        <tr key={item.id} className="border-t">
                          <td className="p-2">{item.chemical_name}</td>
                          <td className="p-2 text-right text-muted-foreground">{item.requested_quantity || item.quantity} {item.measurement_unit}</td>
                          <td className="p-2 text-right font-medium text-green-700">{item.quantity} {item.measurement_unit}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div>
                <Label>Execution Notes</Label>
                <Textarea
                  value={executionNotes}
                  onChange={(e) => setExecutionNotes(e.target.value)}
                  placeholder="Any notes about the execution..."
                />
              </div>

              <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                <AlertTriangle className="h-5 w-5 text-amber-600 mt-0.5" />
                <p className="text-sm text-amber-800">
                  Executing this transfer will deduct stock from the source location and add to the destination.
                  This action cannot be undone.
                </p>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setExecuteDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              className="bg-blue-600 hover:bg-blue-700"
              onClick={handleExecute}
              disabled={loading}
            >
              <Package className="h-4 w-4 mr-1" />
              {loading ? "Executing..." : "Execute Transfer"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
