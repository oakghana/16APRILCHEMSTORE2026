"use client"

// Build cache buster: ho-workflow-override-20260331-v6
import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { QuantityEditModal, type QuantityEditItem } from "@/components/quantity-edit-modal"
import { 
  CheckCircle2, 
  XCircle, 
  Clock, 
  Search, 
  RefreshCw, 
  Filter,
  Package,
  ArrowRightLeft,
  FileText,
  AlertTriangle,
  MapPin,
  Calendar,
  User,
  Building2,
  Eye,
  AlertCircle,
  Download,
  Edit2
} from "lucide-react"
import { requisitionToasts, systemToasts, showModernToast } from "@/components/sleek-toast-notifications"
import { detectApprovalBottleneck, formatBottleneckMessage, getPendingApprovers } from "@/utils/approval-bottleneck"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/lib/auth"
import { format } from "date-fns"
import { formatDateToDDMMYYYY } from "@/lib/date-formatter"
import { PaginationControls } from "@/components/pagination-controls"
import { StockLevelInfoPanel } from "@/components/stock-level-info-panel"
import { RequestApprovalFlow } from "@/components/request-approval-flow"
import type { ApprovalStockSummary } from "@/utils/approval-stock-guard"

interface WorkflowRequest {
  id: number
  request_type: string
  status: string
  location_type: string | null
  requester_id: number
  requester_role: string
  requester_location_id: number
  request_details: Record<string, unknown>
  // Regional flow
  regional_manager_approval: string | null
  regional_manager_notes: string | null
  regional_manager_approved_at: string | null
  regional_manager_id: number | null
  regional_store_keeper_approval: string | null
  regional_store_keeper_notes: string | null
  regional_store_keeper_approved_at: string | null
  regional_store_keeper_id: number | null
  // District flow
  district_officer_approval: string | null
  district_officer_notes: string | null
  district_officer_approved_at: string | null
  district_officer_id: number | null
  district_store_keeper_approval: string | null
  district_store_keeper_notes: string | null
  district_store_keeper_approved_at: string | null
  district_store_keeper_id: number | null
  // HO flow
  hod_id: number | null
  hod_approval: string | null
  hod_notes: string | null
  hod_approved_at: string | null
  head_office_executive_approval: string | null
  head_office_executive_notes: string | null
  head_office_executive_approved_at: string | null
  head_office_executive_id: number | null
  head_office_account_head_approval: string | null
  head_office_account_head_notes: string | null
  head_office_account_head_approved_at: string | null
  head_office_account_head_id: number | null
  created_at: string
  updated_at: string
  // Joined fields
  requester_name?: string
  location_name?: string
  region_name?: string
}

interface AuthorizationRequest {
  id: number
  chemical_id: number
  quantity: number
  unit_type: string
  status: string
  requester_id: number
  requester_role: string
  location_id: number
  required_approver_role: string
  notes: string | null
  created_at: string
  // Joined fields
  chemical_name?: string
  requester_name?: string
  location_name?: string
}

interface StorekeeperRequest {
  id: string
  chemical_id: number
  quantity: number
  reason: string
  status: string
  storekeeper_id: number
  created_at: string
  // Joined fields
  chemical_name?: string
  storekeeper_name?: string
  location_name?: string
}

export function HOExecutiveApprovals() {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState("workflow")
  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState("pending")
  const [isLoading, setIsLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  
  // Data states
  const [workflowRequests, setWorkflowRequests] = useState<WorkflowRequest[]>([])
  const [authRequests, setAuthRequests] = useState<AuthorizationRequest[]>([])
  const [storekeeperRequests, setStorekeeperRequests] = useState<StorekeeperRequest[]>([])
  // Direct chemical_requisitions — loaded in parallel for roles that need them
  const [directRequisitions, setDirectRequisitions] = useState<any[]>([])
  // My approved requests (for HO Executive to track their approvals sent to next step)
  const [myApprovedRequests, setMyApprovedRequests] = useState<any[]>([])
  
  // Action states
  const [selectedRequest, setSelectedRequest] = useState<WorkflowRequest | AuthorizationRequest | StorekeeperRequest | null>(null)
  const [actionType, setActionType] = useState<"approve" | "reject" | null>(null)
  const [actionNotes, setActionNotes] = useState("")
  const [isProcessing, setIsProcessing] = useState(false)
  const [viewDetailRequest, setViewDetailRequest] = useState<any | null>(null)
  // Approved quantities per requisition item (itemId -> approvedQty) for HO Executive & Account Head
  const [approvedQuantities, setApprovedQuantities] = useState<Record<number, string>>({})
  const [stockSummary, setStockSummary] = useState<ApprovalStockSummary | null>(null)

  // Quantity edit modal state
  const [editQuantityOpen, setEditQuantityOpen] = useState(false)
  const [editingRequestId, setEditingRequestId] = useState<bigint | null>(null)

  // Stats
  const [stats, setStats] = useState({
    pendingWorkflow: 0,
    pendingAuth: 0,
    pendingStorekeeper: 0,
    approvedToday: 0,
    rejectedToday: 0
  })

  // Pagination states for each tab
  const [workflowPage, setWorkflowPage] = useState(1)
  const [workflowItemsPerPage, setWorkflowItemsPerPage] = useState(10)
  const [authPage, setAuthPage] = useState(1)
  const [authItemsPerPage, setAuthItemsPerPage] = useState(10)
  const [skPage, setSkPage] = useState(1)
  const [skItemsPerPage, setSkItemsPerPage] = useState(10)
  const [myApprovedPage, setMyApprovedPage] = useState(1)
  const [myApprovedItemsPerPage, setMyApprovedItemsPerPage] = useState(10)

  // Pagination helper function
  const paginateData = (data: any[], page: number, itemsPerPage: number) => {
    const totalPages = Math.ceil(data.length / itemsPerPage)
    const startIdx = (page - 1) * itemsPerPage
    const endIdx = startIdx + itemsPerPage
    const paginatedData = data.slice(startIdx, endIdx)
    return { paginatedData, totalPages, startIdx, endIdx }
  }

  const loadAllRequests = useCallback(async () => {
    if (!user) return
    
    setIsLoading(true)
    const supabase = createClient()
    
    try {
      // Determine user role for filtering
      const userRole = user?.user_roles?.name
      const isRegionalManager = userRole === "Regional Manager"
      const isRegionalSK = userRole === "Regional Store Keeper"
      const isDistrictOfficer = userRole === "District Officer"
      const isZonalOfficer = userRole === "Zonal Officer" || userRole === "Zonal Head"
      const isDistrictSK = userRole === "District Store Keeper"
      const isHOHOD = userRole === "Head Office Head of Department"
      const isHOExecutive = userRole === "Head Office Executive"
      const isHOAccountHead = userRole === "Head Office Account Head"
      const userLocationId = user?.location_id

      // Load workflow requests (transfers, requisition approvals, etc.)
      let workflowQuery = supabase
        .from("request_and_approval_workflow")
        .select(`
          *
        `)
        .order("created_at", { ascending: false })

      // Filter based on user role
      if (isRegionalManager && userLocationId) {
        // Regional Manager sees requisitions from ALL districts in their region
        // Get the RM's region first, then fetch their location's region ID
        const { data: rmLocation } = await supabase
          .from("qcc_locations")
          .select("region_id, qcc_regions(id, name)")
          .eq("id", userLocationId)
          .single()

        const rmRegionId = rmLocation?.region_id

        if (rmRegionId) {
          // Get all districts/zones in this region
          const { data: locationsInRegion } = await supabase
            .from("qcc_locations")
            .select("id")
            .eq("region_id", rmRegionId)

          const locationIds = locationsInRegion?.map(l => l.id) || []
          console.log("[v0] RM Region ID:", rmRegionId, "Locations in region:", locationIds)

          // Regional Manager sees pending regional, district, and zonal requisitions in their region.
          if (locationIds.length > 0) {
            workflowQuery = workflowQuery
              .in("requester_location_id", locationIds)
              .in("request_type", ["regional_requisition", "district_requisition"])
              .eq("status", "pending")
              .is("regional_manager_approval", null)
              .neq("requester_id", user?.id)
          }
        }
      } else if (isZonalOfficer && userLocationId) {
        const { data: userLocation } = await supabase
          .from("qcc_locations")
          .select("zone_id")
          .eq("id", userLocationId)
          .single()

        const zoneId = userLocation?.zone_id
        if (zoneId) {
          const { data: zoneLocations } = await supabase
            .from("qcc_locations")
            .select("id")
            .eq("zone_id", zoneId)

          const locationIds = zoneLocations?.map((location) => location.id) || []
          if (locationIds.length > 0) {
            workflowQuery = workflowQuery
              .eq("request_type", "district_requisition")
              .in("requester_location_id", locationIds)
              .eq("status", "pending")
              .is("zonal_officer_approval", null)
              .neq("requester_id", user?.id)
          }
        }
      } else if (isRegionalSK && userLocationId) {
        // Regional Store Keeper sees RM-approved requests from their location not yet processed by RSK
        workflowQuery = workflowQuery
          .eq("request_type", "regional_requisition")
          .eq("requester_location_id", userLocationId)
          .eq("regional_manager_approval", "approved")
          .is("regional_store_keeper_approval", null)
      } else if (isDistrictOfficer && userLocationId) {
        // District Officer sees district_requisition requests from their location with no DO approval yet
        // Excludes requests they submitted themselves — a user cannot approve their own submission
        workflowQuery = workflowQuery
          .eq("request_type", "district_requisition")
          .eq("requester_location_id", userLocationId)
          .is("district_officer_approval", null)
          .neq("requester_id", user?.id)
      } else if (isDistrictSK && userLocationId) {
        // District Store Keeper sees District Officer-approved requests not yet processed
        workflowQuery = workflowQuery
          .eq("request_type", "district_requisition")
          .eq("requester_location_id", userLocationId)
          .eq("district_officer_approval", "approved")
          .is("district_store_keeper_approval", null)
      } else if (isHOHOD) {
        // HO Head of Department sees only HO staff requisitions that require HOD approval
        // (needs_hod = true in request_details — excludes Accounts dept and HO CSK submissions)
        workflowQuery = workflowQuery
          .eq("request_type", "ho_staff_requisition")
          .is("hod_approval", null)
          .eq("request_details->>needs_hod", "true")
      } else if (isHOExecutive) {
        // HO Executive sees ALL HO requisitions that have not yet been actioned by the executive.
        // The HOD gate is enforced at submission time (hod_approval must be set before executive
        // can act), but we show the full list so the executive has visibility of the pipeline.
        // Requests where needs_hod=true will still show "Awaiting HOD" in the approval path badges.
        workflowQuery = workflowQuery
          .eq("request_type", "ho_staff_requisition")
          .is("head_office_executive_approval", null)
      } else if (isHOAccountHead) {
        // HO Account Head sees requests approved by HO Executive that need Account Head approval
        workflowQuery = workflowQuery
          .eq("request_type", "ho_staff_requisition")
          .eq("head_office_executive_approval", "approved")
          .is("head_office_account_head_approval", null)
      }
      
      const { data: workflows, error: wfError } = await workflowQuery
      
      if (wfError) {
        console.error("[v0] Error loading workflow requests:", {
          message: (wfError as any)?.message,
          details: (wfError as any)?.details,
          hint: (wfError as any)?.hint,
          code: (wfError as any)?.code,
        })
        setWorkflowRequests([])
      } else {
        console.log("[v0] Workflows found:", workflows?.length, "Role:", userRole, "IsRM:", isRegionalManager)
        const workflowRows = (workflows || []) as any[]

        const requesterIds = Array.from(new Set(workflowRows.map((w) => Number(w.requester_id || 0)).filter(Boolean)))
        const requesterLocationIds = Array.from(new Set(workflowRows.map((w) => Number(w.requester_location_id || 0)).filter(Boolean)))

        const [requestersRes, locationsRes] = await Promise.all([
          requesterIds.length > 0
            ? supabase
                .from("qcc_users")
                .select("id, full_name, department")
                .in("id", requesterIds)
            : Promise.resolve({ data: [], error: null } as any),
          requesterLocationIds.length > 0
            ? supabase
                .from("qcc_locations")
                .select("id, name, region_id")
                .in("id", requesterLocationIds)
            : Promise.resolve({ data: [], error: null } as any),
        ])

        const regionIds = Array.from(new Set(((locationsRes.data || []) as any[]).map((l) => Number(l.region_id || 0)).filter(Boolean)))
        const regionsRes = regionIds.length > 0
          ? await supabase.from("qcc_regions").select("id, name").in("id", regionIds)
          : ({ data: [], error: null } as any)

        const requesterMap = new Map(((requestersRes.data || []) as any[]).map((r) => [Number(r.id), r]))
        const locationMap = new Map(((locationsRes.data || []) as any[]).map((l) => [Number(l.id), l]))
        const regionMap = new Map(((regionsRes.data || []) as any[]).map((r) => [Number(r.id), r.name]))

        const mappedWorkflows = workflowRows.map((w) => {
          const requester = requesterMap.get(Number(w.requester_id || 0))
          const location = locationMap.get(Number(w.requester_location_id || 0))
          const requestDetails = (w.request_details || {}) as any
          const fallbackRequesterName =
            String(requester?.full_name || '').trim() ||
            String((w as any).requester_name || '').trim() ||
            String(requestDetails.requester_name || requestDetails.officer_name || requestDetails.requested_by || '').trim() ||
            'Unknown'
          return {
            ...w,
            requester_name: fallbackRequesterName,
            location_name: location?.name || "Unknown",
            region_name: regionMap.get(Number(location?.region_id || 0)) || "Unknown",
          }
        })
        // CRITICAL: Add restock requests if Regional Manager
        if (isRegionalManager) {
          console.log("[v0] RM loading restock requests with regional_manager_id:", user?.id)
          try {
            const res = await fetch('/api/restock-requests/pending-for-rm', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                userId: user?.id,
                regionId: user?.region_id,
              }),
            })
            const json = await res.json()
            console.log("[v0] Restock API response status:", res.status, "requests:", json.restock_requests?.length || 0, "error:", json.error)
            
            if (res.ok && json.restock_requests && Array.isArray(json.restock_requests)) {
              const mappedRestockRequests = json.restock_requests.map((r: any) => ({
                ...r,
                request_type: "restock_request",
                requester_role: r.requester_role || "District Officer",
                status: r.regional_status || "pending",
                regional_status: r.regional_status || "pending",
                ho_status: r.ho_status || "pending",
                created_at: r.created_at,
                id: r.id,
              }))
              console.log("[v0] Mapped restock requests:", mappedRestockRequests.length, "sample:", mappedRestockRequests[0])
              mappedWorkflows.push(...mappedRestockRequests)
              console.log("[v0] Total workflow items now:", mappedWorkflows.length)
            } else {
              console.error("[v0] Error from restock API or invalid response:", json.error)
            }
          } catch (restockErr) {
            console.error("[v0] Error fetching restock requests:", restockErr)
          }
        }
        
        setWorkflowRequests(mappedWorkflows)
      }

        // Load chemical_requisitions via service-role API to bypass RLS
      let directReqs: any[] = []
      try {
        const res = await fetch('/api/requisitions/fetch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            roleName: user?.user_roles?.name || '',
            userId: user?.id,
            locationId: userLocationId,
            zoneId: user?.zone_id,
            department: user?.department || '',
          }),
        })
        const json = await res.json()
        if (!res.ok) {
          console.error('[ho-executive-approvals] fetch error:', json.error)
        } else {
          directReqs = json.requisitions || []
          setDirectRequisitions(directReqs.map((r: any) => ({
            ...r,
            requester_name:
              String(r.requester?.full_name || '').trim() ||
              String(r.officer_name || '').trim() ||
              String(r.request_details?.requester_name || r.request_details?.officer_name || '').trim() ||
              "Unknown",
            requester_role: r.requester?.user_roles?.name || "Unknown",
            location_name: r.location?.name || "Unknown",
            region_name: r.location?.qcc_regions?.name || r.location?.name || "Unknown",
            _source: "chemical_requisitions",
          })))
        }
      } catch (fetchErr) {
        console.error('[v0] Error fetching direct requisitions:', fetchErr)
      }

      // Load "My Approved" requests for approvers across all tiers — requisitions they approved
      // Uses server-side API to bypass RLS
      const approverRoles = [
        "District Officer", "District Store Keeper",
        "Regional Manager", "Regional Store Keeper",
        "Head Office Executive", "Head Office Account Head", "Head Office Head of Department"
      ]
      if (approverRoles.includes(user?.user_roles?.name || "")) {
        try {
          const myApprovedRes = await fetch('/api/requisitions/my-approved', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              userId: user?.id,
              roleName: user?.user_roles?.name,
            }),
          })
          const myApprovedJson = await myApprovedRes.json()
          if (myApprovedRes.ok && myApprovedJson.data) {
            setMyApprovedRequests(myApprovedJson.data)
          } else {
            console.error('[v0] Error loading my approved requests:', myApprovedJson.error)
          }
        } catch (err) {
          console.error('[v0] Error fetching my approved requests:', err)
        }
      }

      // Load authorization requests (for keepers)
      const { data: authReqs, error: authError } = await supabase
        .from("authorization_requests")
        .select(`
          *,
          chemical:chemicals(name),
          requester:qcc_users!authorization_requests_requester_id_fkey(full_name),
          location:qcc_locations(name)
        `)
        .order("created_at", { ascending: false })
      
      if (authError) {
        console.error("[v0] Error loading auth requests:", authError)
      } else {
        const mappedAuth = (authReqs || []).map(a => ({
          ...a,
          chemical_name: a.chemical?.name || "Unknown",
          requester_name: a.requester?.full_name || "Unknown",
          location_name: a.location?.name || "Unknown"
        }))
        setAuthRequests(mappedAuth)
      }

      // Load storekeeper requests
      const { data: skReqs, error: skError } = await supabase
        .from("storekeeper_requests")
        .select(`
          *,
          chemical:chemicals(name),
          storekeeper:qcc_users!storekeeper_requests_storekeeper_id_fkey(full_name, location_id, qcc_locations(name))
        `)
        .order("created_at", { ascending: false })
      
      if (skError) {
        console.error("[v0] Error loading storekeeper requests:", skError)
      } else {
        const mappedSk = (skReqs || []).map(s => ({
          ...s,
          chemical_name: s.chemical?.name || "Unknown",
          storekeeper_name: s.storekeeper?.full_name || "Unknown",
          location_name: s.storekeeper?.qcc_locations?.name || "Unknown"
        }))
        setStorekeeperRequests(mappedSk)
      }

      // Calculate stats
      const today = new Date().toISOString().split("T")[0]
      
      let pendingWf = 0
      // directReqs always contributes to the pending count for any applicable role
      const directPending = directReqs.length
      if (isRegionalManager) {
        pendingWf = (workflows || []).filter(w => !w.regional_manager_approval).length + directPending
      } else if (isRegionalSK) {
        pendingWf = (workflows || []).filter(w => w.regional_manager_approval === "approved" && !w.regional_store_keeper_approval).length + directPending
      } else if (isDistrictOfficer) {
        pendingWf = (workflows || []).filter(w => !w.district_officer_approval).length + directPending
      } else if (isDistrictSK) {
        pendingWf = (workflows || []).filter(w => w.district_officer_approval === "approved" && !w.district_store_keeper_approval).length + directPending
      } else if (isHOHOD) {
        pendingWf = (workflows || []).filter(w => !w.hod_approval).length + directPending
      } else if (isHOExecutive) {
        // Workflow rows where executive hasn't acted (HOD done or skipped)
        const wfPending = (workflows || []).filter(w =>
          !w.head_office_executive_approval && (
            w.hod_approval === "approved" ||
            (w.request_details as any)?.needs_hod === false ||
            (w.request_details as any)?.needs_hod === undefined
          )
        ).length
        pendingWf = wfPending + directPending
      } else if (isHOAccountHead) {
        pendingWf = (workflows || []).filter(w =>
          w.head_office_executive_approval === "approved" && !w.head_office_account_head_approval
        ).length + directPending
      }
      
      const pendingAuth = (authReqs || []).filter(a => a.status === "pending").length
      const pendingSk = (skReqs || []).filter(s => s.status === "pending").length
      
      // Count approvals from workflow table
      const workflowApprovedToday = (workflows || []).filter(w => {
        if (isRegionalManager) {
          return w.regional_manager_approved_at?.startsWith(today) && w.regional_manager_approval === "approved"
        } else if (isRegionalSK) {
          return w.regional_store_keeper_approved_at?.startsWith(today) && w.regional_store_keeper_approval === "approved"
        } else if (isDistrictOfficer) {
          return w.district_officer_approved_at?.startsWith(today) && w.district_officer_approval === "approved"
        } else if (isDistrictSK) {
          return w.district_store_keeper_approved_at?.startsWith(today) && w.district_store_keeper_approval === "approved"
        } else if (isHOHOD) {
          return w.hod_approved_at?.startsWith(today) && w.hod_approval === "approved"
        } else if (isHOExecutive) {
          return w.head_office_executive_approved_at?.startsWith(today) && w.head_office_executive_approval === "approved"
        } else if (isHOAccountHead) {
          return w.head_office_account_head_approved_at?.startsWith(today) && w.head_office_account_head_approval === "approved"
        }
        return false
      }).length

      // Count approvals from direct chemical_requisitions for HO roles
      let directApprovedToday = 0
      if (isDistrictOfficer && directReqs) {
        directApprovedToday = directReqs.filter((r: any) => r.district_officer_approved_at?.startsWith(today)).length
      } else if (isDistrictSK && directReqs) {
        directApprovedToday = directReqs.filter((r: any) => r.district_store_keeper_approved_at?.startsWith(today)).length
      } else if (isRegionalManager && directReqs) {
        directApprovedToday = directReqs.filter((r: any) => r.regional_manager_approved_at?.startsWith(today)).length
      } else if (isRegionalSK && directReqs) {
        directApprovedToday = directReqs.filter((r: any) => r.regional_store_keeper_approved_at?.startsWith(today)).length
      } else if (isHOExecutive && directReqs) {
        directApprovedToday = directReqs.filter((r: any) => r.executive_approved_at?.startsWith(today)).length
      } else if (isHOAccountHead && directReqs) {
        directApprovedToday = directReqs.filter((r: any) => r.account_head_approved_at?.startsWith(today)).length
      } else if (isHOHOD && directReqs) {
        directApprovedToday = directReqs.filter((r: any) => r.hod_approved_at?.startsWith(today)).length
      }

      const authApprovedToday = (authReqs || []).filter(a => a.status === "approved" && a.created_at?.startsWith(today)).length
      
      const approvedToday = workflowApprovedToday + directApprovedToday + authApprovedToday
      
      // Count rejections from workflow table
      const workflowRejectedToday = (workflows || []).filter(w => {
        if (isRegionalManager) {
          return w.regional_manager_approved_at?.startsWith(today) && w.regional_manager_approval === "rejected"
        } else if (isRegionalSK) {
          return w.regional_store_keeper_approved_at?.startsWith(today) && w.regional_store_keeper_approval === "rejected"
        } else if (isDistrictOfficer) {
          return w.district_officer_approved_at?.startsWith(today) && w.district_officer_approval === "rejected"
        } else if (isDistrictSK) {
          return w.district_store_keeper_approved_at?.startsWith(today) && w.district_store_keeper_approval === "rejected"
        } else if (isHOHOD) {
          return w.hod_approved_at?.startsWith(today) && w.hod_approval === "rejected"
        } else if (isHOExecutive) {
          return w.head_office_executive_approved_at?.startsWith(today) && w.head_office_executive_approval === "rejected"
        } else if (isHOAccountHead) {
          return w.head_office_account_head_approved_at?.startsWith(today) && w.head_office_account_head_approval === "rejected"
        }
        return false
      }).length

      // Count rejections from direct chemical_requisitions (status = 'rejected')
      let directRejectedToday = 0
      if ((isHOExecutive || isHOAccountHead || isHOHOD) && directReqs) {
        directRejectedToday = directReqs.filter((r: any) => 
          r.status?.toLowerCase() === 'rejected' && r.created_at?.startsWith(today)
        ).length
      }

      const authRejectedToday = (authReqs || []).filter(a => a.status === "rejected" && a.created_at?.startsWith(today)).length
      
      const rejectedToday = workflowRejectedToday + directRejectedToday + authRejectedToday

      setStats({
        pendingWorkflow: pendingWf,
        pendingAuth: pendingAuth,
        pendingStorekeeper: pendingSk,
        approvedToday,
        rejectedToday
      })

    } catch (err: any) {
      console.error("[v0] Error loading requests:", err?.message || err)
      console.error("[v0] Error stack:", err?.stack)
      systemToasts.error("Failed to load requests", "Please refresh the page or try again")
    } finally {
      setIsLoading(false)
      setIsRefreshing(false)
    }
  }, [user])

  useEffect(() => {
    loadAllRequests()
  }, [loadAllRequests])

  // Update approvedToday stat when myApprovedRequests changes (fetched via separate API)
  useEffect(() => {
    if (myApprovedRequests.length > 0) {
      const today = new Date().toISOString().slice(0, 10)
      const ur = user?.user_roles?.name
      
      let approvedTodayCount = 0
      if (ur === "District Officer") {
        approvedTodayCount = myApprovedRequests.filter((r: any) => r.district_officer_approved_at?.startsWith(today)).length
      } else if (ur === "District Store Keeper") {
        approvedTodayCount = myApprovedRequests.filter((r: any) => r.district_store_keeper_approved_at?.startsWith(today)).length
      } else if (ur === "Regional Manager") {
        approvedTodayCount = myApprovedRequests.filter((r: any) => r.regional_manager_approved_at?.startsWith(today)).length
      } else if (ur === "Regional Store Keeper") {
        approvedTodayCount = myApprovedRequests.filter((r: any) => r.regional_store_keeper_approved_at?.startsWith(today)).length
      } else if (ur === "Head Office Executive") {
        approvedTodayCount = myApprovedRequests.filter((r: any) => r.executive_approved_at?.startsWith(today)).length
      } else if (ur === "Head Office Account Head") {
        approvedTodayCount = myApprovedRequests.filter((r: any) => r.account_head_approved_at?.startsWith(today)).length
      } else if (ur === "Head Office Head of Department") {
        approvedTodayCount = myApprovedRequests.filter((r: any) => r.hod_approved_at?.startsWith(today)).length
      }
      
      if (approvedTodayCount > 0) {
        setStats(prev => ({ ...prev, approvedToday: approvedTodayCount }))
      }
    }
  }, [myApprovedRequests, user?.user_roles?.name])

  // Periodic bottleneck notifications for approvers
  useEffect(() => {
    if (!user) return

    const checkBottlenecks = () => {
      const allRequests = [...workflowRequests, ...directRequisitions]
      const bottleneckRequests: any[] = []

      allRequests.forEach(req => {
        const bottleneck = detectApprovalBottleneck(req, user.user_roles?.name || '')
        if (bottleneck) {
          bottleneckRequests.push({ req, bottleneck })
        }
      })

      // Show toast only for requests over SLA
      bottleneckRequests
        .filter(({ bottleneck }) => bottleneck.isOverSLA)
        .slice(0, 1) // Show one at a time to avoid spam
        .forEach(({ req, bottleneck }) => {
          showModernToast('warning', `SLA Breach: ${bottleneck.approverRole}`, `${req.requisition_number} pending ${bottleneck.delayHours}h ${bottleneck.delayMinutes}m (SLA: ${bottleneck.slaHours}h)`, { duration: 8000 })
        })
    }

    // Initial check on load
    checkBottlenecks()

    // Periodic check every 10 minutes
    const interval = setInterval(checkBottlenecks, 10 * 60 * 1000)
    return () => clearInterval(interval)
  }, [workflowRequests, directRequisitions, user])

  // Re-fetch requests every 3 minutes to catch updates
  useEffect(() => {
    const interval = setInterval(() => {
      loadAllRequests()
    }, 3 * 60 * 1000)
    return () => clearInterval(interval)
  }, [loadAllRequests])

  useEffect(() => {
    if (actionType !== "approve") {
      setStockSummary(null)
    }
  }, [actionType, selectedRequest])

  const handleRefresh = () => {
    setIsRefreshing(true)
    loadAllRequests()
  }

  const handleSaveEditedQuantities = async (updatedItems: QuantityEditItem[], remarks: string) => {
    if (!editingRequestId || !user) throw new Error("Missing requisition or user context")

    const response = await fetch('/api/requisitions/update-quantities', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        requisitionId: editingRequestId,
        updatedItems,
        remarks,
        approverRole: user?.user_roles?.name,
        approverId: user?.id,
      }),
    })

    if (!response.ok) {
      const error = await response.json()
      throw new Error(error.error || 'Failed to update quantities')
    }

    // Refresh the selected request to show updated quantities
    if (selectedRequest && "id" in selectedRequest) {
      const supabase = createClient()
      const { data: updated } = await supabase
        .from('chemical_requisitions')
        .select(`
          *,
          requester:qcc_users!chemical_requisitions_requested_by_fkey(full_name, department, phone, employee_id, user_roles(name)),
          location:qcc_locations!chemical_requisitions_location_id_fkey(name, type, zone_id, qcc_regions(name)),
          requisition_items(
            id, item_number, description, quantity_figures, quantity_words,
            unit_rate, amount_ghc, works_order_no, ledger_folio, stock_on_hand,
            chemical_id,
            chemical:chemicals!requisition_items_chemical_id_fkey(id, name, measurement_unit)
          )
        `)
        .eq('id', editingRequestId)
        .single()

      if (updated) {
        setSelectedRequest(updated)
      }
    }
  }

  const handleStartInterTransfer = async (request: any) => {
    if (!user) return

    try {
      setIsProcessing(true)
      const supabase = createClient()
      const requisitionItems = Array.isArray(request?.requisition_items) ? request.requisition_items : []

      if (requisitionItems.length === 0) {
        systemToasts.error("No items found", "This requisition has no chemical items to transfer.")
        return
      }

      const requestLocationId = Number(request?.location_id || request?.requester_location_id || 0)
      const requesterId = Number(request?.requested_by || request?.requester_id || user.id)
      let createdCount = 0

      for (const item of requisitionItems) {
        if (!item?.chemical_id || !item?.quantity_figures) continue

        const existingReasonToken = String(request?.requisition_number || request?.id || '')
        const { data: existingTransfer } = await supabase
          .from("stock_transfer_requests")
          .select("id")
          .eq("chemical_id", Number(item.chemical_id))
          .eq("from_district_id", requestLocationId)
          .eq("status", "pending")
          .ilike("reason", `%${existingReasonToken}%`)
          .maybeSingle()

        if (existingTransfer) continue

        const transferReason = `RM inter-transfer support for requisition ${request?.requisition_number || request?.id} from ${request?.location_name || 'district location'} due to insufficient local stock.`

        const { error: transferError } = await supabase
          .from("stock_transfer_requests")
          .insert({
            chemical_id: Number(item.chemical_id),
            from_district_id: requestLocationId,
            to_district_id: requestLocationId,
            quantity: Number(item.quantity_figures),
            reason: transferReason,
            requested_by: requesterId,
            status: "pending",
          })

        if (transferError) throw transferError
        createdCount += 1
      }

      if (typeof window !== "undefined") {
        sessionStorage.setItem("qcc-open-transfer-approve", "1")
        window.dispatchEvent(new Event("qcc-open-transfer-approvals"))
      }

      setDirectRequisitions((prev) => prev.filter((row: any) => Number(row.id) !== Number(request?.id)))
      setWorkflowRequests((prev) => prev.filter((row: any) => Number((row as any)?.request_details?.requisition_id || row.id) !== Number(request?.id)))

      if (createdCount === 0) {
        showModernToast('warning', 'Transfer already started', 'A pending inter-transfer request already exists for this requisition.')
      } else {
        await supabase.from("authorization_notifications").insert({
          user_id: requesterId,
          type: "transfer_request",
          title: "Inter-Transfer Started by Regional Manager",
          description: `An inter-transfer request has been started for requisition ${request?.requisition_number || request?.id} because local stock is unavailable.`,
          read: false,
          related_request_id: request?.id,
        })

        showModernToast('approved', 'Inter-transfer started', `${createdCount} shortage line item(s) have been escalated for stock transfer.`)
      }

      setSelectedRequest(null)
      setActionType(null)
      setActionNotes("")
      setApprovedQuantities({})
      setTimeout(() => loadAllRequests(), 300)
    } catch (err) {
      console.error("[transfer escalation] Error creating inter-transfer:", err)
      systemToasts.error("Failed to start inter-transfer", (err as Error).message)
    } finally {
      setIsProcessing(false)
    }
  }

  const handleAction = async () => {
    if (!selectedRequest || !actionType || !user) return
    
    setIsProcessing(true)
    const supabase = createClient()
    
    try {
      const isApproval = actionType === "approve"
      const now = new Date().toISOString()
      const userRole = user?.user_roles?.name

      // Determine request type and update accordingly
      if ("request_type" in selectedRequest && "head_office_executive_approval" in selectedRequest) {
        // Workflow request - determine which role's approval field to update
        let updateData: Record<string, any> = {}
        
        if (userRole === "Regional Manager") {
          updateData = {
            regional_manager_approval: isApproval ? "approved" : "rejected",
            regional_manager_notes: actionNotes,
            regional_manager_approved_at: now,
            regional_manager_id: user.id,
            updated_at: now
          }
          if (!isApproval) updateData.status = "rejected"
        } else if (userRole === "Regional Store Keeper") {
          updateData = {
            regional_store_keeper_approval: isApproval ? "approved" : "rejected",
            regional_store_keeper_notes: actionNotes,
            regional_store_keeper_approved_at: now,
            regional_store_keeper_id: user.id,
            updated_at: now
          }
          // Regional SK is the FINAL step — mark as issued (chemicals dispensed) or rejected
          updateData.status = isApproval ? "issued" : "rejected"
        } else if (userRole === "District Officer") {
          updateData = {
            district_officer_approval: isApproval ? "approved" : "rejected",
            district_officer_notes: actionNotes,
            district_officer_approved_at: now,
            district_officer_id: user.id,
            updated_at: now,
            status: isApproval ? "district_approved" : "rejected"
          }
        } else if (userRole === "Zonal Officer" || userRole === "Zonal Head") {
          updateData = {
            zonal_officer_approval: isApproval ? "approved" : "rejected",
            zonal_officer_notes: actionNotes,
            zonal_officer_approved_at: now,
            zonal_officer_id: user.id,
            updated_at: now,
            status: isApproval ? "zonal_approved" : "rejected"
          }
        } else if (userRole === "District Store Keeper") {
          updateData = {
            district_store_keeper_approval: isApproval ? "approved" : "rejected",
            district_store_keeper_notes: actionNotes,
            district_store_keeper_approved_at: now,
            district_store_keeper_id: user.id,
            updated_at: now
          }
          // District SK is the final step — mark fully approved or rejected
          updateData.status = isApproval ? "approved" : "rejected"
        } else if (userRole === "Head Office Head of Department") {
          updateData = {
            hod_approval: isApproval ? "approved" : "rejected",
            hod_notes: actionNotes,
            hod_approved_at: now,
            hod_id: user.id,
            updated_at: now
          }
          // If rejected, mark workflow status as rejected
          if (!isApproval) updateData.status = "rejected"
        } else if (userRole === "Head Office Executive") {
          updateData = {
            head_office_executive_approval: isApproval ? "approved" : "rejected",
            head_office_executive_notes: actionNotes,
            head_office_executive_approved_at: now,
            head_office_executive_id: user.id,
            updated_at: now
          }
        } else if (userRole === "Head Office Account Head") {
          updateData = {
            head_office_account_head_approval: isApproval ? "approved" : "rejected",
            head_office_account_head_notes: actionNotes,
            head_office_account_head_approved_at: now,
            head_office_account_head_id: user.id,
            updated_at: now
          }
          
          // If HOD + HO Executive + Account Head all approved, mark as fully approved for HO CSK to issue
          if (isApproval && (selectedRequest as WorkflowRequest).head_office_executive_approval === "approved") {
            updateData.status = "approved"
          }
          if (!isApproval) updateData.status = "rejected"
        }
        
        const { error } = await supabase
          .from("request_and_approval_workflow")
          .update(updateData)
          .eq("id", selectedRequest.id)
        
        if (error) throw error
        if (isApproval) {
          showModernToast('approved', 'Workflow Request Approved', `${(selectedRequest as WorkflowRequest).request_type?.replace('_', ' ')} — next stage notified`)
        } else {
          showModernToast('error', 'Workflow Request Rejected', actionNotes || 'Request has been rejected')
        }
        
      } else if ("required_approver_role" in selectedRequest) {
        // Authorization request
        const { error } = await supabase
          .from("authorization_requests")
          .update({
            status: isApproval ? "approved" : "rejected",
            approver_id: user.id,
            approved_at: now,
            notes: actionNotes || selectedRequest.notes
          })
          .eq("id", selectedRequest.id)
        
        if (error) throw error
        showModernToast(isApproval ? 'approved' : 'error', `Authorization ${isApproval ? 'Approved' : 'Rejected'}`, isApproval ? 'Authorization request has been approved' : (actionNotes || 'Authorization request rejected'))
        
      } else if ("storekeeper_id" in selectedRequest) {
        // Storekeeper request
        const { error } = await supabase
          .from("storekeeper_requests")
          .update({
            status: isApproval ? "approved" : "rejected",
            approved_by: user.id,
            response_notes: actionNotes,
            updated_at: now
          })
          .eq("id", selectedRequest.id)
        
        if (error) throw error
        showModernToast(isApproval ? 'approved' : 'error', `Storekeeper Request ${isApproval ? 'Approved' : 'Rejected'}`, isApproval ? 'Request approved and storekeeper notified' : (actionNotes || 'Request has been rejected'))
      } else if ("requisition_number" in selectedRequest) {
        // Direct chemical requisition from chemical_requisitions table
        // Use the server-side API to bypass RLS
        const res = await fetch('/api/requisitions/approve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            requisitionId: selectedRequest.id,
            approve: isApproval,
            userId: user.id,
            roleName: userRole,
            remarks: actionNotes,
          }),
        })
        
        const json = await res.json()
        if (!res.ok) throw new Error(json.error || 'Failed to process approval')

        // Save approved quantities to requisition_items for HO Executive and Account Head
        if (isApproval && Object.keys(approvedQuantities).length > 0 &&
            (userRole === "Head Office Executive" || userRole === "Head Office Account Head")) {
          const supabase = createClient()
          console.log('[v0] Cascading quantity updates for approved requisition:', selectedRequest.id)
          
          for (const [itemId, qty] of Object.entries(approvedQuantities)) {
            const parsedQty = parseFloat(qty)
            if (!isNaN(parsedQty) && parsedQty >= 0) {
              console.log('[v0] Triggering cascade update for item', itemId, 'approved qty to:', parsedQty)
              
              try {
                // Call the cascade update API to update all related tables
                const cascadeRes = await fetch('/api/requisitions/cascade-quantity', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    requisition_id: selectedRequest.id,
                    item_id: parseInt(itemId),
                    new_quantity: parsedQty,
                    location_id: selectedRequest.location_id
                  })
                })
                
                const cascadeData = await cascadeRes.json()
                if (!cascadeRes.ok) {
                  console.error('[v0] Cascade update failed:', cascadeData.error)
                } else {
                  console.log('[v0] Cascade update completed for item:', itemId)
                }
              } catch (cascadeErr) {
                console.error('[v0] Error calling cascade API:', cascadeErr)
              }
            }
          }
        }
        
        if (isApproval) {
          requisitionToasts.approved((selectedRequest as any).requisition_number, user.full_name || user.name || 'Approver')
        } else {
          requisitionToasts.rejected((selectedRequest as any).requisition_number, actionNotes || 'Rejected by approver')
        }
      }

      // Close dialog and reset state immediately — prevent flickering
      setSelectedRequest(null)
      setActionType(null)
      setActionNotes("")
      setApprovedQuantities({})
      
    } catch (err) {
      console.error("[approval] Error processing request:", err)
      systemToasts.error("Failed to process request", (err as Error).message)
    } finally {
      setIsProcessing(false)
      // Refresh list after modal is already closed — do not await so UI is not blocked
      setTimeout(() => loadAllRequests(), 300)
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status?.toLowerCase()) {
      case "approved":
        return <Badge className="bg-green-100 text-green-800 border-green-200">Approved</Badge>
      case "rejected":
        return <Badge className="bg-red-100 text-red-800 border-red-200">Rejected</Badge>
      case "pending":
        return <Badge className="bg-amber-100 text-amber-800 border-amber-200">Pending</Badge>
      default:
        return <Badge variant="outline">{status || "Unknown"}</Badge>
    }
  }

  const getRequestTypeBadge = (type: string) => {
    switch (type?.toLowerCase()) {
      case "stock_transfer":
        return <Badge variant="outline" className="border-blue-300 text-blue-700"><ArrowRightLeft className="h-3 w-3 mr-1" />Transfer</Badge>
      case "chemical_request":
        return <Badge variant="outline" className="border-green-300 text-green-700"><Package className="h-3 w-3 mr-1" />Chemical</Badge>
      default:
        return <Badge variant="outline"><FileText className="h-3 w-3 mr-1" />{type || "Request"}</Badge>
    }
  }

  /**
   * Generate and download requisition report as PDF with robust error handling
   */
  const handleDownloadRequisition = async (requisition: any) => {
    let pdfBlob = null
    try {
      console.log('[v0] Starting PDF download for requisition:', requisition.id, 'number:', requisition.requisition_number)
      
      if (!requisition || !requisition.id) {
        throw new Error('Invalid requisition data')
      }
      
      // Import PDF utilities
      const { generateRequisitionPDF } = await import('@/lib/pdf-generator')
      
      // Generate the PDF
      console.log('[v0] Generating PDF with data')
      const pdf = generateRequisitionPDF(requisition)
      
      // Convert to blob for download
      pdfBlob = pdf.output('blob')
      console.log('[v0] PDF blob created, size:', pdfBlob.size, 'bytes')
      
      if (!pdfBlob || pdfBlob.size === 0) {
        throw new Error('PDF generation resulted in empty file')
      }
      
      // Create download link
      const url = URL.createObjectURL(pdfBlob)
      const filename = `Requisition-${requisition.requisition_number || requisition.id}.pdf`
      
      // Create and trigger download
      const link = document.createElement('a')
      link.href = url
      link.download = filename
      link.style.display = 'none'
      
      document.body.appendChild(link)
      console.log('[v0] Clicking download link for:', filename)
      link.click()
      
      // Clean up
      setTimeout(() => {
        document.body.removeChild(link)
        URL.revokeObjectURL(url)
        console.log('[v0] Download link cleaned up')
      }, 100)
      
      console.log('[v0] PDF download initiated successfully')
      showModernToast('success', 'Download Started', `${filename}`)
    } catch (error) {
      console.error('[v0] PDF download error:', error)
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      console.error('[v0] Error stack:', error instanceof Error ? error.stack : 'No stack')
      showModernToast('error', 'Download Failed', `Could not generate PDF: ${errorMessage}`)
    }
  }

  const filterRequests = <T extends { status?: string }>(requests: T[], includeMyApproved = false): T[] => {
    const ur = user?.user_roles?.name
    return requests.filter((r: any) => {
      if (statusFilter === "all") return true
      if (statusFilter === "pending") return r.status?.toLowerCase() === "pending"
      if (statusFilter === "approved") return r.status?.toLowerCase() === "approved" || r.status?.toLowerCase() === "issued"
      if (statusFilter === "rejected") return r.status?.toLowerCase() === "rejected"
      if (statusFilter === "my_approved" && includeMyApproved) {
        // Filter for requisitions this user has personally approved
        if (ur === "Head Office Executive") {
          return !!r.executive_id || !!r.head_office_executive_approval
        } else if (ur === "Head Office Account Head") {
          return !!r.account_head_id || !!r.head_office_account_head_approval
        } else if (ur === "Head Office Head of Department") {
          return !!r.hod_id || !!r.hod_approval
        }
      }
      return true
    })
  }

  const filteredWorkflows = filterRequests(workflowRequests, true).filter(w => 
    !searchTerm || 
    w.requester_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    w.location_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    w.request_type?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const filteredAuthRequests = filterRequests(authRequests).filter(a =>
    !searchTerm ||
    a.requester_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    a.chemical_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    a.location_name?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const filteredStorekeeperRequests = filterRequests(storekeeperRequests).filter(s =>
    !searchTerm ||
    s.storekeeper_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.chemical_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    s.location_name?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const totalPending = stats.pendingWorkflow + stats.pendingAuth + stats.pendingStorekeeper

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            {user?.user_roles?.name === "Head Office Head of Department" ? "Department Requisition Approvals"
              : user?.user_roles?.name === "Head Office Account Head" ? "Final Requisition Approvals"
              : "Nationwide Approvals"}
          </h2>
          <p className="text-muted-foreground">
            {user?.user_roles?.name === "Head Office Head of Department"
              ? "Review and approve HO staff requisitions from your department before they reach the HO Executive"
              : user?.user_roles?.name === "Head Office Account Head"
              ? "Final financial approval for HO requisitions already cleared by the HO Executive"
              : user?.user_roles?.name === "Head Office Executive"
              ? "Review HO requisitions approved by HOD (or bypassing HOD for Accounts dept) before Account Head sign-off"
              : "Review and approve requests from all locations across the country"}
          </p>
        </div>
        <Button onClick={handleRefresh} disabled={isRefreshing} variant="outline" className="gap-2">
          <RefreshCw className={`h-4 w-4 ${isRefreshing ? "animate-spin" : ""}`} />
          Refresh
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-amber-100 rounded-lg">
                <Clock className="h-5 w-5 text-amber-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{totalPending}</p>
                <p className="text-xs text-muted-foreground">Pending</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-100 rounded-lg">
                <ArrowRightLeft className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.pendingWorkflow}</p>
                <p className="text-xs text-muted-foreground">Workflows</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-purple-100 rounded-lg">
                <Package className="h-5 w-5 text-purple-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.pendingAuth}</p>
                <p className="text-xs text-muted-foreground">Authorizations</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-green-100 rounded-lg">
                <CheckCircle2 className="h-5 w-5 text-green-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.approvedToday}</p>
                <p className="text-xs text-muted-foreground">Approved Today</p>
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-red-100 rounded-lg">
                <XCircle className="h-5 w-5 text-red-600" />
              </div>
              <div>
                <p className="text-2xl font-bold">{stats.rejectedToday}</p>
                <p className="text-xs text-muted-foreground">Rejected Today</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-4">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search by name, location, or chemical..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[180px]">
            <Filter className="h-4 w-4 mr-2" />
            <SelectValue placeholder="Filter by status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Status</SelectItem>
            <SelectItem value="pending">Pending</SelectItem>
            <SelectItem value="approved">Approved</SelectItem>
            {(user?.user_roles?.name === "Head Office Executive" || 
              user?.user_roles?.name === "Head Office Account Head" ||
              user?.user_roles?.name === "Head Office Head of Department") && (
              <SelectItem value="my_approved">My Approved</SelectItem>
            )}
            <SelectItem value="rejected">Rejected</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Request Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className={`grid w-full ${["Head Office Executive", "Head Office Account Head", "Head Office Head of Department", "Regional Manager", "District Officer", "Zonal Officer", "Zonal Head", "Regional Store Keeper", "District Store Keeper"].includes(user?.user_roles?.name || "") ? "grid-cols-4" : "grid-cols-3"}`}>
          <TabsTrigger value="workflow" className="gap-2">
            <ArrowRightLeft className="h-4 w-4" />
            Workflow Requests
            {stats.pendingWorkflow > 0 && (
              <Badge variant="destructive" className="ml-1">{stats.pendingWorkflow}</Badge>
            )}
          </TabsTrigger>
          {(user?.user_roles?.name === "Head Office Executive" || 
            user?.user_roles?.name === "Head Office Account Head" ||
            user?.user_roles?.name === "Head Office Head of Department" ||
            user?.user_roles?.name === "Regional Manager" ||
            user?.user_roles?.name === "Regional Store Keeper" ||
            user?.user_roles?.name === "District Officer" ||
            user?.user_roles?.name === "Zonal Officer" ||
            user?.user_roles?.name === "Zonal Head" ||
            user?.user_roles?.name === "District Store Keeper") && (
            <TabsTrigger value="myapproved" className="gap-2">
              <CheckCircle2 className="h-4 w-4" />
              My Approved
              {myApprovedRequests.length > 0 && (
                <Badge variant="secondary" className="ml-1">{myApprovedRequests.length}</Badge>
              )}
            </TabsTrigger>
          )}
          <TabsTrigger value="authorization" className="gap-2">
            <Package className="h-4 w-4" />
            Authorizations
            {stats.pendingAuth > 0 && (
              <Badge variant="destructive" className="ml-1">{stats.pendingAuth}</Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="storekeeper" className="gap-2">
            <Building2 className="h-4 w-4" />
            Storekeeper Requests
            {stats.pendingStorekeeper > 0 && (
              <Badge variant="destructive" className="ml-1">{stats.pendingStorekeeper}</Badge>
            )}
          </TabsTrigger>
        </TabsList>

        {/* Workflow Requests Tab */}
        <TabsContent value="workflow" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Workflow Approval Requests</CardTitle>
              <CardDescription>
                Chemical requisitions and other workflow requests pending your action
              </CardDescription>
            </CardHeader>
            <CardContent>
              {(() => {
                // Combine request_and_approval_workflow rows with direct chemical_requisitions.
                // directRequisitions captures legacy rows submitted before the workflow table was in place.
                const directFiltered = directRequisitions.filter(r => {
                  const match =
                    r.requester_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    r.location_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    r.requisition_number?.toLowerCase().includes(searchTerm.toLowerCase())
                  return searchTerm ? match : true
                })
                
                // Apply location-based filtering for non-HO Executive and non-HO Account Head roles
                const userRole = user?.user_roles?.name
                const isHOExecutive = userRole === "Head Office Executive"
                const isHOAccountHead = userRole === "Head Office Account Head"
                const isRegionalManager = userRole === "Regional Manager"
                const isRegionalSK = userRole === "Regional Store Keeper"
                const isDistrictOfficer = userRole === "District Officer"
                const isZonalOfficer = userRole === "Zonal Officer" || userRole === "Zonal Head"
                const isHOHOD = userRole === "Head Office Head of Department"
                const userLocationId = user?.location_id
                
                const shouldSkipLocationFilter = isHOExecutive || isHOAccountHead || isRegionalManager || isRegionalSK || isDistrictOfficer || isZonalOfficer || isHOHOD
                
                // Filter workflow requests by location for non-HO users (except RM who gets pre-filtered data)
                const locationFilteredWorkflows = !shouldSkipLocationFilter && userLocationId 
                  ? filteredWorkflows.filter(w => w.requester_location_id === userLocationId)
                  : filteredWorkflows
                
                // Filter direct requisitions by location for non-HO users (except RM who gets pre-filtered data)
                const locationFilteredDirect = !shouldSkipLocationFilter && userLocationId 
                  ? directFiltered.filter(d => (d as any).location_id === userLocationId)
                  : directFiltered
                
                const allItems = [...locationFilteredWorkflows, ...locationFilteredDirect]
                return isLoading ? (
                <div className="flex items-center justify-center py-8">
                  <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : allItems.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <FileText className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>No workflow requests found</p>
                </div>
              ) : (
                <ScrollArea className="h-[400px]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Type</TableHead>
                        <TableHead>Requester</TableHead>
                        <TableHead>Location</TableHead>
                        <TableHead>Region</TableHead>
                        <TableHead>Approval Path</TableHead>
                        <TableHead>Overall Status</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {allItems.map((req) => {
                        const isDirect = (req as any)._source === "chemical_requisitions"
                        const isRestockRequest = req.request_type === "restock_request"
                        const needsHod = (req.request_details as any)?.needs_hod !== false
                        const ur = user?.user_roles?.name

                        // Detect flow type — for direct requisitions infer from requester's role
                        const directRequesterRole = isDirect
                          ? ((req as any).requester?.user_roles?.name || (req as any).requester_role || '')
                          : ''
                        const directLocationType = isDirect
                          ? String((req as any).location?.type || (req as any).location_type || '')
                          : ''
                        const normalizedDirectRole = directRequesterRole.toLowerCase()
                        const normalizedDirectLocationType = directLocationType.toLowerCase()

                        const isDirectDistrict = isDirect && (
                          normalizedDirectRole.includes('district') ||
                          normalizedDirectRole.includes('zonal') ||
                          normalizedDirectLocationType.includes('district') ||
                          normalizedDirectLocationType.includes('zonal') ||
                          normalizedDirectLocationType.includes('zone')
                        )
                        const isDirectRegional = isDirect && !isDirectDistrict && (
                          normalizedDirectRole.includes('regional') ||
                          normalizedDirectLocationType === 'region' ||
                          normalizedDirectLocationType.includes('regional')
                        )

                        const isRegionalFlow = (!isDirect && !isRestockRequest && req.request_type === "regional_requisition") || isDirectRegional
                        const isDistrictFlow = (!isDirect && !isRestockRequest && req.request_type === "district_requisition") || isDirectDistrict
                        const isHOFlow = (isDirect && !isDirectDistrict && !isDirectRegional) || req.request_type === "ho_staff_requisition"

                        const execDone = isDirect ? !!(req as any).executive_id : !!req.head_office_executive_approval
                        const hodDone = isDirect ? !!(req as any).hod_id : req.hod_approval === "approved"
                        const districtOfficerDone = isDirect ? !!(req as any).district_officer_id : req.district_officer_approval === "approved"
                        const zonalOfficerDone = isDirect ? !!(req as any).zonal_officer_id : req.zonal_officer_approval === "approved"
                        const regionalManagerDone = isDirect ? !!(req as any).regional_manager_id : req.regional_manager_approval === "approved"
                        const regionalSKDone = isDirect ? !!(req as any).regional_store_keeper_id : req.regional_store_keeper_approval === "approved"
                        const districtApprovalDone = districtOfficerDone || zonalOfficerDone || regionalManagerDone
                        const districtIssuanceDone = String((req as any).status || '').toLowerCase() === 'issued' || String((req as any).status || '').toLowerCase() === 'inactive'
                        const needsInterTransfer = !!(req as any).needs_inter_transfer
                        const transferStarted = !!(req as any).transfer_started
                        
                        const restockRMDone = isRestockRequest && req.regional_status === "approved"
                        const restockHODone = isRestockRequest && req.ho_status === "approved"
                        const restockSourceAssigned = isRestockRequest && req.status === "source_assigned"

                        const myApprovalPending =
                          (ur === "Regional Manager" && isRestockRequest && req.regional_status === "pending") ||
                          (ur === "Regional Manager" && isRegionalFlow && !regionalManagerDone) ||
                          (ur === "Regional Store Keeper" && isRegionalFlow && regionalManagerDone && !regionalSKDone) ||
                          ((ur === "District Officer" || ur === "Zonal Officer" || ur === "Zonal Head") && isDistrictFlow && !districtApprovalDone && String((req as any).status || '').toLowerCase() === 'pending') ||
                          (ur === "Head Office Head of Department" && isHOFlow && !hodDone && !execDone) ||
                          (ur === "Head Office Executive" && isHOFlow && !execDone) ||
                          (ur === "Head Office Account Head" && isHOFlow && execDone && !(req as any).account_head_id && !req.head_office_account_head_approval)
                        
                        const rowKey = isDirect ? `direct-${req.id}` : `wf-${req.id}`
                        return (
                        <TableRow key={rowKey}>
                          <TableCell>
                            {isRestockRequest
                              ? <Badge variant="outline" className="gap-1 bg-blue-50 text-blue-700 border-blue-200"><Package className="h-3 w-3" />Restock Req</Badge>
                              : isDirect
                              ? <Badge variant="outline" className="gap-1"><FileText className="h-3 w-3" />Chemical Req</Badge>
                              : getRequestTypeBadge(req.request_type)}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <User className="h-4 w-4 text-muted-foreground" />
                              <span className="font-medium">{req.requester_name}</span>
                            </div>
                            <span className="text-xs text-muted-foreground">
                              {isDirect ? (req as any).requester?.user_roles?.name || req.requester_role : req.requester_role}
                            </span>
                            {isDirect && (req as any).requisition_number && (
                              <span className="text-xs text-blue-600 font-mono">{(req as any).requisition_number}</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <MapPin className="h-3 w-3 text-muted-foreground" />
                              {req.location_name}
                            </div>
                          </TableCell>
                          <TableCell>{req.region_name}</TableCell>
                          {/* Approval Path column — dynamic step badges per flow type */}
                          <TableCell>
                            <div className="flex items-center gap-1 flex-wrap">
                              {isRestockRequest ? (
                                // Restock Request workflow: RM → HO → Source Assignment
                                <>
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium border ${restockRMDone ? "bg-green-50 text-green-700 border-green-200" : req.status === "rejected" ? "bg-red-50 text-red-700 border-red-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>RM</span>
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium border ${restockHODone ? "bg-green-50 text-green-700 border-green-200" : req.status === "rejected" ? "bg-red-50 text-red-700 border-red-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>HO</span>
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium border ${restockSourceAssigned ? "bg-green-50 text-green-700 border-green-200" : req.status === "rejected" ? "bg-red-50 text-red-700 border-red-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>Source</span>
                                </>
                              ) : isDistrictFlow ? (
                                // District/Zonal workflow: local approval → local issuance; shortages escalate to RM transfer support
                                <>
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium border ${districtApprovalDone ? "bg-green-50 text-green-700 border-green-200" : req.status === "rejected" ? "bg-red-50 text-red-700 border-red-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>DO/ZO</span>
                                  {needsInterTransfer && !districtApprovalDone && (
                                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium border ${transferStarted ? "bg-slate-100 text-slate-600 border-slate-200" : "bg-blue-50 text-blue-700 border-blue-200"}`}>
                                      {transferStarted ? "Transfer Started" : "Transfer"}
                                    </span>
                                  )}
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium border ${districtIssuanceDone ? "bg-green-50 text-green-700 border-green-200" : req.status === "rejected" ? "bg-red-50 text-red-700 border-red-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>Issue</span>
                                </>
                              ) : isRegionalFlow ? (
                                // Regional workflow: RM → RSK
                                <>
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium border ${regionalManagerDone ? "bg-green-50 text-green-700 border-green-200" : req.status === "rejected" ? "bg-red-50 text-red-700 border-red-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>RM</span>
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium border ${regionalSKDone ? "bg-green-50 text-green-700 border-green-200" : req.status === "rejected" ? "bg-red-50 text-red-700 border-red-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>RSK</span>
                                </>
                              ) : (
                                // HO workflow: HOD (optional) → Exec → Accts → Central Store Keeper
                                // Executive approval can override/bypass HOD
                                <>
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium border ${hodDone ? "bg-green-50 text-green-700 border-green-200" : execDone ? "bg-slate-100 text-slate-500 border-slate-200 line-through" : req.status === "rejected" ? "bg-red-50 text-red-700 border-red-200" : "bg-amber-50 text-amber-700 border-amber-200"}`} title={execDone && !hodDone ? "Bypassed by Executive" : "HOD Approval"}>HOD</span>
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium border ${execDone ? "bg-green-50 text-green-700 border-green-200" : req.status === "rejected" ? "bg-red-50 text-red-700 border-red-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>Exec</span>
                                  <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium border ${!!(req as any).account_head_id || req.head_office_account_head_approval === "approved" ? "bg-green-50 text-green-700 border-green-200" : req.status === "rejected" ? "bg-red-50 text-red-700 border-red-200" : "bg-amber-50 text-amber-700 border-amber-200"}`}>Accts</span>
                                </>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>
                            {getStatusBadge(isDirect ? (req as any).status || "Submitted" : req.status)}
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1 text-sm text-muted-foreground">
                              <Calendar className="h-3 w-3" />
                              {formatDateToDDMMYYYY(req.created_at)}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                title="View full details"
                                onClick={() => setViewDetailRequest(req)}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              {ur === "Regional Manager" && isDistrictFlow && needsInterTransfer && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className={transferStarted ? "text-slate-500 border-slate-200 bg-slate-50" : "text-blue-600 border-blue-200 hover:bg-blue-50"}
                                  title={transferStarted ? "Inter-transfer already started for this requisition" : "Start inter-transfer for this shortage"}
                                  onClick={() => void handleStartInterTransfer(req)}
                                  disabled={isProcessing || transferStarted}
                                >
                                  <ArrowRightLeft className="h-4 w-4" />
                                </Button>
                              )}
                              {myApprovalPending && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-green-600 border-green-200 hover:bg-green-50"
                                    onClick={() => {
                                      setSelectedRequest(req)
                                      setActionType("approve")
                                      // Pre-fill approved quantities with requested quantities
                                      const initQtys: Record<number, string> = {}
                                      if (req.requisition_items) {
                                        req.requisition_items.forEach((item: any) => {
                                          initQtys[item.id] = String(item.quantity_figures ?? "")
                                        })
                                      }
                                      setApprovedQuantities(initQtys)
                                    }}
                                  >
                                    <CheckCircle2 className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-red-600 border-red-200 hover:bg-red-50"
                                    onClick={() => {
                                      setSelectedRequest(req)
                                      setActionType("reject")
                                    }}
                                  >
                                    <XCircle className="h-4 w-4" />
                                  </Button>
                                </>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </ScrollArea>
              )
                })()}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Authorization Requests Tab */}
        <TabsContent value="authorization" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Authorization Requests</CardTitle>
              <CardDescription>Chemical issuance and usage authorization requests</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="flex items-center justify-center py-8">
                  <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : filteredAuthRequests.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Package className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>No authorization requests found</p>
                </div>
              ) : (
                <ScrollArea className="h-[400px]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Chemical</TableHead>
                        <TableHead>Quantity</TableHead>
                        <TableHead>Requester</TableHead>
                        <TableHead>Location</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredAuthRequests.map((req) => (
                        <TableRow key={req.id}>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Package className="h-4 w-4 text-green-600" />
                              <span className="font-medium">{req.chemical_name}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <span className="font-semibold">{req.quantity}</span>
                            <span className="text-muted-foreground ml-1">{req.unit_type}</span>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <User className="h-4 w-4 text-muted-foreground" />
                              <span>{req.requester_name}</span>
                            </div>
                            <span className="text-xs text-muted-foreground">{req.requester_role}</span>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <MapPin className="h-3 w-3 text-muted-foreground" />
                              {req.location_name}
                            </div>
                          </TableCell>
                          <TableCell>{getStatusBadge(req.status)}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1 text-sm text-muted-foreground">
                              <Calendar className="h-3 w-3" />
                              {formatDateToDDMMYYYY(req.created_at)}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                title="View full details"
                                onClick={() => setViewDetailRequest(req)}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              {req.status === "pending" && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-green-600 border-green-200 hover:bg-green-50"
                                    onClick={() => {
                                      setSelectedRequest(req)
                                      setActionType("approve")
                                    }}
                                  >
                                    <CheckCircle2 className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-red-600 border-red-200 hover:bg-red-50"
                                    onClick={() => {
                                      setSelectedRequest(req)
                                      setActionType("reject")
                                    }}
                                  >
                                    <XCircle className="h-4 w-4" />
                                  </Button>
                                </>
                              )}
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

        {/* Storekeeper Requests Tab */}
        <TabsContent value="storekeeper" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Storekeeper Requests</CardTitle>
              <CardDescription>Stock replenishment and supply requests from storekeepers</CardDescription>
            </CardHeader>
            <CardContent>
              {isLoading ? (
                <div className="flex items-center justify-center py-8">
                  <RefreshCw className="h-6 w-6 animate-spin text-muted-foreground" />
                </div>
              ) : filteredStorekeeperRequests.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Building2 className="h-12 w-12 mx-auto mb-4 opacity-50" />
                  <p>No storekeeper requests found</p>
                </div>
              ) : (
                <ScrollArea className="h-[400px]">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Chemical</TableHead>
                        <TableHead>Quantity</TableHead>
                        <TableHead>Storekeeper</TableHead>
                        <TableHead>Location</TableHead>
                        <TableHead>Reason</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {filteredStorekeeperRequests.map((req) => (
                        <TableRow key={req.id}>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Package className="h-4 w-4 text-green-600" />
                              <span className="font-medium">{req.chemical_name}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <span className="font-semibold">{req.quantity}</span>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <User className="h-4 w-4 text-muted-foreground" />
                              <span>{req.storekeeper_name}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <MapPin className="h-3 w-3 text-muted-foreground" />
                              {req.location_name}
                            </div>
                          </TableCell>
                          <TableCell>
                            <span className="text-sm text-muted-foreground line-clamp-2">{req.reason}</span>
                          </TableCell>
                          <TableCell>{getStatusBadge(req.status)}</TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1 text-sm text-muted-foreground">
                              <Calendar className="h-3 w-3" />
                              {formatDateToDDMMYYYY(req.created_at)}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex justify-end gap-1">
                              <Button
                                size="sm"
                                variant="ghost"
                                title="View full details"
                                onClick={() => setViewDetailRequest(req)}
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              {req.status === "pending" && (
                                <>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-green-600 border-green-200 hover:bg-green-50"
                                    onClick={() => {
                                      setSelectedRequest(req)
                                      setActionType("approve")
                                    }}
                                  >
                                    <CheckCircle2 className="h-4 w-4" />
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="text-red-600 border-red-200 hover:bg-red-50"
                                    onClick={() => {
                                      setSelectedRequest(req)
                                      setActionType("reject")
                                    }}
                                  >
                                    <XCircle className="h-4 w-4" />
                                  </Button>
                                </>
                              )}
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

        {/* My Approved Tab - For all approver roles to track their approvals */}
        {(user?.user_roles?.name === "Head Office Executive" || 
          user?.user_roles?.name === "Head Office Account Head" ||
          user?.user_roles?.name === "Head Office Head of Department" ||
          user?.user_roles?.name === "Regional Manager" ||
          user?.user_roles?.name === "Regional Store Keeper" ||
          user?.user_roles?.name === "District Officer" ||
          user?.user_roles?.name === "Zonal Officer" ||
          user?.user_roles?.name === "Zonal Head" ||
          user?.user_roles?.name === "District Store Keeper") && (
          <TabsContent value="myapproved" className="mt-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">My Approved Requests</CardTitle>
                <CardDescription>
                  {user?.user_roles?.name === "Regional Manager"
                    ? "Requisitions you approved — now pending regional or local issuance"
                    : user?.user_roles?.name === "District Officer" || user?.user_roles?.name === "Zonal Officer" || user?.user_roles?.name === "Zonal Head"
                    ? "Requisitions you approved — now pending local issuance or completion"
                    : user?.user_roles?.name === "Regional Store Keeper" || user?.user_roles?.name === "District Store Keeper"
                    ? "Requisitions you have issued"
                    : "Requisitions you have approved — track their progress through the approval chain"}
                </CardDescription>
              </CardHeader>
              <CardContent>
                {myApprovedRequests.length === 0 ? (
                  <div className="text-center py-8 text-muted-foreground">
                    <CheckCircle2 className="h-12 w-12 mx-auto mb-2 opacity-50" />
                    <p>No approved requests yet</p>
                  </div>
                ) : (
                  <ScrollArea className="h-[400px]">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Requisition</TableHead>
                          <TableHead>Requester</TableHead>
                          <TableHead>Location</TableHead>
                          <TableHead>Your Action</TableHead>
                          <TableHead>Current Status</TableHead>
                          <TableHead>Next Step</TableHead>
                          <TableHead>Pending Since</TableHead>
                          <TableHead className="text-right">Action</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {(() => {
                          const { paginatedData } = paginateData(myApprovedRequests, myApprovedPage, myApprovedItemsPerPage)
                          const ur = user?.user_roles?.name || ""

                          return paginatedData.map((req: any) => {
                            // Determine my approval timestamp and next step based on role
                            let myApprovedAt: string | null = null
                            let nextApprover = "Completed"

                            if (ur === "Regional Manager") {
                              myApprovedAt = req.regional_manager_approved_at
                              const isLocalFlow = ["district", "zonal", "zone"].some((term) => String(req.location?.type || req.location_type || '').toLowerCase().includes(term))
                              const isIssued = ["issued", "inactive"].includes(String(req.status || '').toLowerCase())
                              nextApprover = isIssued ? "Completed" : isLocalFlow ? "District / Zonal Issuance" : "Regional Store Keeper"
                            } else if (ur === "Regional Store Keeper") {
                              myApprovedAt = req.regional_store_keeper_approved_at
                              nextApprover = "Completed"
                            } else if (ur === "District Officer") {
                              myApprovedAt = req.district_officer_approved_at
                              nextApprover = ["issued", "inactive"].includes(String(req.status || '').toLowerCase()) ? "Completed" : "Local Issuance"
                            } else if (ur === "Zonal Officer" || ur === "Zonal Head") {
                              myApprovedAt = req.zonal_officer_approved_at
                              nextApprover = ["issued", "inactive"].includes(String(req.status || '').toLowerCase()) ? "Completed" : "Local Issuance"
                            } else if (ur === "District Store Keeper") {
                              myApprovedAt = req.district_store_keeper_approved_at
                              nextApprover = "Completed"
                            } else if (ur === "Head Office Head of Department") {
                              // HOD step is skipped for HO requisitions, but kept for workflow requisitions
                              myApprovedAt = req.hod_approved_at
                              const execDone = !!req.executive_id
                              nextApprover = execDone ? (!!req.account_head_id ? (req.status?.toLowerCase() === 'issued' ? "Completed" : "Central Store Keeper") : "Account Head") : "HO Executive"
                            } else if (ur === "Head Office Executive") {
                              myApprovedAt = req.executive_approved_at
                              const acctDone = !!req.account_head_id
                              nextApprover = acctDone ? (req.status?.toLowerCase() === 'issued' ? "Completed" : "Central Store Keeper") : "Account Head"
                            } else if (ur === "Head Office Account Head") {
                              myApprovedAt = req.account_head_approved_at
                              nextApprover = req.status?.toLowerCase() === 'issued' ? "Completed" : "Central Store Keeper"
                            }

                            const pendingTime = myApprovedAt ? Math.floor((Date.now() - new Date(myApprovedAt).getTime()) / (1000 * 60 * 60)) : 0
                            const isOverdue = pendingTime > 24 && nextApprover !== "Completed"

                            return (
                              <TableRow key={req.id} className={isOverdue ? "bg-red-50" : ""}>
                                <TableCell>
                                  <span className="font-mono text-sm font-medium">{req.requisition_number}</span>
                                  <p className="text-xs text-muted-foreground">{req.department}</p>
                                </TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-2">
                                    <User className="h-4 w-4 text-muted-foreground" />
                                    <span className="font-medium">{req.requester_name}</span>
                                  </div>
                                  <span className="text-xs text-muted-foreground">{req.requester_role}</span>
                                </TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-1">
                                    <MapPin className="h-3 w-3 text-muted-foreground" />
                                    {req.location_name}
                                  </div>
                                </TableCell>
                                <TableCell>
                                  <div className="flex items-center gap-1 text-green-600">
                                    <CheckCircle2 className="h-4 w-4" />
                                    <span className="text-xs">{myApprovedAt ? format(new Date(myApprovedAt), "MMM d, HH:mm") : "Approved"}</span>
                                  </div>
                                </TableCell>
                                <TableCell>
                                  {getStatusBadge(req.status || "pending")}
                                </TableCell>
                                <TableCell>
                                  {nextApprover === "Completed" ? (
                                    <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                                      <CheckCircle2 className="h-3 w-3 mr-1" />
                                      Issued
                                    </Badge>
                                  ) : (
                                    <div className={`flex items-center gap-1 ${isOverdue ? "text-red-600 font-medium" : "text-amber-600"}`}>
                                      {isOverdue && <AlertTriangle className="h-4 w-4" />}
                                      <span className="text-xs">{nextApprover}</span>
                                    </div>
                                  )}
                                </TableCell>
                                <TableCell>
                                  {nextApprover !== "Completed" && myApprovedAt && (
                                    <div className={`text-xs ${isOverdue ? "text-red-600 font-medium" : "text-muted-foreground"}`}>
                                      {pendingTime}h pending
                                      {isOverdue && <span className="block text-red-500">Overdue!</span>}
                                    </div>
                                  )}
                                </TableCell>
                                <TableCell className="text-right">
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => handleDownloadRequisition(req)}
                                    className="gap-2 text-blue-600 hover:text-blue-700 hover:bg-blue-50"
                                    title="Download requisition report"
                                  >
                                    <Download className="h-4 w-4" />
                                    <span className="text-xs hidden sm:inline">Download</span>
                                  </Button>
                                </TableCell>
                              </TableRow>
                            )
                          })
                        })()}
                      </TableBody>
                    </Table>
                  </ScrollArea>
                )}
                {myApprovedRequests.length > myApprovedItemsPerPage && (
                  <div className="mt-4">
                    <PaginationControls
                      currentPage={myApprovedPage}
                      totalPages={Math.ceil(myApprovedRequests.length / myApprovedItemsPerPage)}
                      onPageChange={setMyApprovedPage}
                      itemsPerPage={myApprovedItemsPerPage}
                      onItemsPerPageChange={setMyApprovedItemsPerPage}
                      totalItems={myApprovedRequests.length}
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>

      {/* Read-only View Details Dialog */}
      <Dialog open={!!viewDetailRequest} onOpenChange={() => setViewDetailRequest(null)}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              Requisition Details
            </DialogTitle>
            <DialogDescription>
              Full details of the selected requisition request
            </DialogDescription>
          </DialogHeader>

          {viewDetailRequest && (
            <div className="space-y-4 text-sm">
              {/* Header info */}
              <div className="flex items-start justify-between gap-4 pb-3 border-b">
                <div>
                  {viewDetailRequest.requisition_number && (
                    <p className="font-mono text-xs text-muted-foreground mb-1">{viewDetailRequest.requisition_number}</p>
                  )}
                  <p className="font-semibold text-base">
                    {viewDetailRequest.department || viewDetailRequest.chemical_name || "Request Details"}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Submitted: {new Date(viewDetailRequest.created_at).toLocaleString('en-GB', {
                      day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
                    })}
                  </p>
                </div>
                {getStatusBadge(viewDetailRequest.status || "pending")}
              </div>

              {/* Requester / Location */}
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Requested by</p>
                  <p className="font-medium">{viewDetailRequest.requester_name || "Unknown"}</p>
                  <p className="text-xs text-muted-foreground">
                    {viewDetailRequest.requester?.user_roles?.name || viewDetailRequest.requester_role || ""}
                  </p>
                  {viewDetailRequest.requester?.department && (
                    <p className="text-xs text-muted-foreground">Dept: {viewDetailRequest.requester.department}</p>
                  )}
                  {viewDetailRequest.requester?.employee_id && (
                    <p className="text-xs text-muted-foreground">ID: {viewDetailRequest.requester.employee_id}</p>
                  )}
                  {viewDetailRequest.requester?.phone && (
                    <p className="text-xs text-muted-foreground">Phone: {viewDetailRequest.requester.phone}</p>
                  )}
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Location</p>
                  <p className="font-medium">{viewDetailRequest.location_name || "Unknown"}</p>
                  {viewDetailRequest.region_name && (
                    <p className="text-xs text-muted-foreground">{viewDetailRequest.region_name} Region</p>
                  )}
                  {viewDetailRequest.location?.type && (
                    <p className="text-xs text-muted-foreground capitalize">{viewDetailRequest.location.type.replace('_', ' ')}</p>
                  )}
                </div>
              </div>

              {/* Purpose */}
              {viewDetailRequest.purpose && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Purpose</p>
                  <p className="text-sm leading-relaxed">{viewDetailRequest.purpose}</p>
                </div>
              )}

              {/* Notes */}
              {viewDetailRequest.notes && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Notes</p>
                  <p className="text-sm leading-relaxed">{viewDetailRequest.notes}</p>
                </div>
              )}

              {/* Stock Level Information Panel */}
              {viewDetailRequest.requisition_items?.length > 0 && (
                <StockLevelInfoPanel
                  chemicalIds={viewDetailRequest.requisition_items.map((item: any) => item.chemical_id).filter(Boolean)}
                  showAggregated={false}
                  className="mb-2"
                />
              )}

              {/* Chemical items table */}
              {viewDetailRequest.requisition_items?.length > 0 && (
                <div className="space-y-2">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    Chemicals Requested ({viewDetailRequest.requisition_items.length} item{viewDetailRequest.requisition_items.length !== 1 ? 's' : ''})
                  </p>
                  <div className="border rounded-md overflow-hidden">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/60">
                        <tr>
                          <th className="text-left p-2 font-medium">#</th>
                          <th className="text-left p-2 font-medium">Chemical</th>
                          <th className="text-right p-2 font-medium">Qty Requested</th>
                          <th className="text-left p-2 font-medium">Unit</th>
                          <th className="text-right p-2 font-medium">Amount (GHS)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {viewDetailRequest.requisition_items.map((item: any, idx: number) => (
                          <tr key={item.id} className={idx % 2 === 0 ? '' : 'bg-muted/30'}>
                            <td className="p-2 text-muted-foreground">{item.item_number || idx + 1}</td>
                            <td className="p-2 font-medium">{item.chemical?.name || item.description || 'Unknown'}</td>
                            <td className="p-2 text-right font-medium">{item.quantity_figures} {item.chemical?.measurement_unit || ''}</td>
                            <td className="p-2 text-muted-foreground">{item.chemical?.measurement_unit || '—'}</td>
                            <td className="p-2 text-right">{item.amount_ghc != null ? Number(item.amount_ghc).toFixed(2) : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Single chemical (authorization request) */}
              {viewDetailRequest.chemical_name && !viewDetailRequest.requisition_items && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Chemical</p>
                    <p className="font-medium">{viewDetailRequest.chemical_name}</p>
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Quantity</p>
                    <p className="font-medium">{viewDetailRequest.quantity} {viewDetailRequest.unit_type}</p>
                  </div>
                </div>
              )}

              {/* Storekeeper reason */}
              {viewDetailRequest.reason && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Reason</p>
                  <p className="text-sm leading-relaxed">{viewDetailRequest.reason}</p>
                </div>
              )}

              {/* Approval Flow */}
              <div className="space-y-2 pt-2 border-t">
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Approval Flow</p>
                <RequestApprovalFlow
                  type={viewDetailRequest.request_type === "stock_transfer" ? "transfer" : "requisition"}
                  record={viewDetailRequest}
                />
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setViewDetailRequest(null)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Approval/Rejection Dialog */}
      <Dialog open={!!selectedRequest && !!actionType} onOpenChange={() => {
        setSelectedRequest(null)
        setActionType(null)
        setActionNotes("")
      }}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {actionType === "approve" ? (
                <>
                  <CheckCircle2 className="h-5 w-5 text-green-600" />
                  Approve Request
                </>
              ) : (
                <>
                  <XCircle className="h-5 w-5 text-red-600" />
                  Reject Request
                </>
              )}
            </DialogTitle>
            <DialogDescription>
              Review the full requisition details below before taking action.
            </DialogDescription>
          </DialogHeader>

          {/* Full requisition detail panel */}
          {selectedRequest && (
            <div className="space-y-4 border rounded-lg p-4 bg-muted/30 text-sm">
              {/* Header info */}
              <div className="flex items-start justify-between gap-4">
                <div>
                  {(selectedRequest as any).requisition_number && (
                    <p className="font-mono text-xs text-muted-foreground">{(selectedRequest as any).requisition_number}</p>
                  )}
                  <p className="font-semibold text-base">
                    {(selectedRequest as any).department || (selectedRequest as any).chemical_name || "Request Details"}
                  </p>
                </div>
                {getStatusBadge((selectedRequest as any).status || "pending")}
              </div>

              {/* Requester / Location grid */}
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Requested by</p>
                  <p className="font-medium">{(selectedRequest as any).requester_name || "Unknown"}</p>
                  <p className="text-xs text-muted-foreground">
                    {(selectedRequest as any).requester?.user_roles?.name || (selectedRequest as any).requester_role || ""}
                  </p>
                  {(selectedRequest as any).requester?.employee_id && (
                    <p className="text-xs text-muted-foreground">ID: {(selectedRequest as any).requester.employee_id}</p>
                  )}
                  {(selectedRequest as any).requester?.phone && (
                    <p className="text-xs text-muted-foreground">Phone: {(selectedRequest as any).requester.phone}</p>
                  )}
                </div>
                <div className="space-y-0.5">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Location</p>
                  <p className="font-medium">{(selectedRequest as any).location_name || "Unknown"}</p>
                  {(selectedRequest as any).region_name && (
                    <p className="text-xs text-muted-foreground">{(selectedRequest as any).region_name} Region</p>
                  )}
                </div>
              </div>

              {/* Purpose */}
              {(selectedRequest as any).purpose && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Purpose</p>
                  <p>{(selectedRequest as any).purpose}</p>
                </div>
              )}

              {/* Notes (for authorization/storekeeper requests) */}
              {(selectedRequest as any).notes && !(selectedRequest as any).purpose && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Notes</p>
                  <p>{(selectedRequest as any).notes}</p>
                </div>
              )}

              {/* Chemical items table (for chemical_requisitions) */}
              {(selectedRequest as any).requisition_items?.length > 0 && (
                <div className="space-y-1">
                  <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                    Chemicals Requested ({(selectedRequest as any).requisition_items.length} item{(selectedRequest as any).requisition_items.length !== 1 ? 's' : ''})
                  </p>
                  <div className="border rounded-md overflow-hidden bg-background">
                    <table className="w-full text-xs">
                      <thead className="bg-muted/60">
                        <tr>
                          <th className="text-left p-2 font-medium">#</th>
                          <th className="text-left p-2 font-medium">Chemical</th>
                          <th className="text-right p-2 font-medium">Qty Requested</th>
                          <th className="text-left p-2 font-medium">Unit</th>
                          <th className="text-right p-2 font-medium">Amount (GHS)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(selectedRequest as any).requisition_items.map((item: any, idx: number) => (
                          <tr key={item.id} className={idx % 2 === 0 ? '' : 'bg-muted/30'}>
                            <td className="p-2 text-muted-foreground">{item.item_number || idx + 1}</td>
                            <td className="p-2 font-medium">{item.chemical?.name || item.description || 'Unknown'}</td>
                            <td className="p-2 text-right font-medium">{item.quantity_figures} {item.chemical?.measurement_unit || ''}</td>
                            <td className="p-2 text-muted-foreground">{item.chemical?.measurement_unit || '—'}</td>
                            <td className="p-2 text-right">{item.amount_ghc != null ? Number(item.amount_ghc).toFixed(2) : '—'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Single chemical (for authorization requests) */}
              {(selectedRequest as any).chemical_name && !(selectedRequest as any).requisition_items && (
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-0.5">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Chemical</p>
                    <p className="font-medium">{(selectedRequest as any).chemical_name}</p>
                  </div>
                  <div className="space-y-0.5">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">Quantity</p>
                    <p className="font-medium">{(selectedRequest as any).quantity} {(selectedRequest as any).unit_type}</p>
                  </div>
                </div>
              )}

              {/* Submission date */}
              <p className="text-xs text-muted-foreground">
                Submitted: {new Date((selectedRequest as any).created_at).toLocaleString('en-GB', {
                  day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit'
                })}
              </p>
            </div>
          )}
          
          <div className="space-y-4 pt-2">
            {/* Stock level information for decision making */}
            {/* Shows: Physical Stock, Reserved (approved but not issued), Pending, Available for Approval */}
            {selectedRequest && (selectedRequest as any)?.requisition_items?.length > 0 && (
              <>
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm">
                  <div className="flex items-center gap-2 font-semibold text-blue-800 mb-1">
                    <Package className="h-4 w-4" />
                    Stock Availability for Decision Making
                  </div>
                  <p className="text-xs text-blue-700">
                    Review current stock levels before approving. &quot;Reserved&quot; shows quantities already approved but not yet issued by the storekeeper.
                  </p>
                </div>
                <StockLevelInfoPanel
                  chemicalIds={(selectedRequest as any).requisition_items.map((item: any) => item.chemical_id).filter(Boolean)}
                  locationId={(selectedRequest as any).target_store_id || (selectedRequest as any).location_id}
                  showAggregated={true}
                  className="mb-2"
                  onSummaryChange={setStockSummary}
                />
              </>
            )}

            {/* Approved quantities section — for HO Executive and Account Head when approving */}
            {actionType === "approve" &&
              (user?.user_roles?.name === "Head Office Executive" || user?.user_roles?.name === "Head Office Account Head") &&
              (selectedRequest as any)?.requisition_items?.length > 0 && (
                <div className="space-y-2">
                  <p className="text-sm font-semibold flex items-center gap-2">
                    <Package className="h-4 w-4 text-green-600" />
                    Approved Quantities
                    <span className="text-xs font-normal text-muted-foreground">(Edit each item&apos;s approved quantity)</span>
                  </p>
                  <div className="border rounded-lg overflow-hidden">
                    <table className="w-full text-sm">
                      <thead className="bg-muted/60">
                        <tr>
                          <th className="text-left p-2 font-medium">#</th>
                          <th className="text-left p-2 font-medium">Chemical</th>
                          <th className="text-right p-2 font-medium">Requested</th>
                          <th className="text-right p-2 font-medium">Approved Qty</th>
                          <th className="text-left p-2 font-medium">Unit</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(selectedRequest as any).requisition_items.map((item: any, idx: number) => (
                          <tr key={item.id} className={idx % 2 === 0 ? "" : "bg-muted/30"}>
                            <td className="p-2 text-muted-foreground">{item.item_number || idx + 1}</td>
                            <td className="p-2 font-medium">{item.chemical?.name || item.description || "Unknown"}</td>
                            <td className="p-2 text-right">{item.quantity_figures}</td>
                            <td className="p-2 text-right">
                              <input
                                type="number"
                                min={0}
                                value={approvedQuantities[item.id] ?? item.quantity_figures ?? ""}
                                onChange={(e) =>
                                  setApprovedQuantities(prev => ({
                                    ...prev,
                                    [item.id]: e.target.value,
                                  }))
                                }
                                className="w-24 text-right border rounded px-2 py-1 text-sm bg-background focus:outline-none focus:ring-1 focus:ring-green-500 ml-auto block"
                              />
                            </td>
                            <td className="p-2 text-muted-foreground">{item.chemical?.measurement_unit || "—"}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

            {actionType === "approve" && stockSummary?.approvalBlocked && (
              <div className="flex items-center gap-2 text-sm text-red-700 bg-red-50 border border-red-200 rounded-md p-2">
                <AlertTriangle className="h-4 w-4" />
                {stockSummary.blockReason}
              </div>
            )}

            <Textarea
              placeholder={actionType === "approve" ? "Optional approval notes..." : "Reason for rejection (required)"}
              value={actionNotes}
              onChange={(e) => setActionNotes(e.target.value)}
              rows={3}
            />
            
            {actionType === "reject" && !actionNotes && (
              <div className="flex items-center gap-2 text-sm text-amber-600">
                <AlertTriangle className="h-4 w-4" />
                Please provide a reason for rejection
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setSelectedRequest(null)
                setActionType(null)
                setActionNotes("")
              }}
            >
              Cancel
            </Button>
            {actionType === "approve" && (selectedRequest as any)?.requisition_items?.length > 0 && (
              <Button
                variant="secondary"
                onClick={() => {
                  setEditingRequestId((selectedRequest as any).id)
                  setEditQuantityOpen(true)
                }}
              >
                <Edit2 className="h-4 w-4 mr-2" />
                Edit Quantities
              </Button>
            )}
            <Button
              onClick={handleAction}
              disabled={
                isProcessing ||
                (actionType === "reject" && !actionNotes) ||
                (actionType === "approve" && ((selectedRequest as any)?.requisition_items?.length > 0) && (!stockSummary || stockSummary.approvalBlocked))
              }
              className={actionType === "approve"
                ? ((selectedRequest as any)?.requisition_items?.length > 0) && (!stockSummary || stockSummary.approvalBlocked)
                  ? "bg-gray-400 hover:bg-gray-400 text-white cursor-not-allowed"
                  : "bg-green-600 hover:bg-green-700 text-white"
                : "bg-red-600 hover:bg-red-700 text-white"}
            >
              {isProcessing ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin mr-2" />
                  {actionType === "approve" ? "Saving Approval..." : "Saving Rejection..."}
                </>
              ) : actionType === "approve" ? (
                <>
                  <CheckCircle2 className="h-4 w-4 mr-2" />
                  Confirm Approval
                </>
              ) : (
                <>
                  <XCircle className="h-4 w-4 mr-2" />
                  Confirm Rejection
                </>
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Quantity Edit Modal */}
      <QuantityEditModal
        open={editQuantityOpen}
        onOpenChange={setEditQuantityOpen}
        requisition={selectedRequest as any}
        onSave={handleSaveEditedQuantities}
      />
    </div>
  )
}
