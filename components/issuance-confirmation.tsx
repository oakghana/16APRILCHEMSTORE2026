"use client"

// Build cache buster: confirmation-redesign-requisition-based-20260413-v1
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
  Eye,
  FileText,
  MapPin,
  Calendar,
  User,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth"
import { formatCurrency } from "@/lib/utils/currency"
import { ConfirmChemicalReceiptModal } from "@/components/confirm-chemical-receipt-modal"
import { usePagination } from "@/lib/hooks/use-pagination"
import { PaginationControls } from "@/components/ui/pagination-controls"

interface PendingConfirmation {
  id: number
  issuance_id: number
  source_type?: "staff_issuance" | "chemical_issuance"
  chemical_name: string
  batch_number: string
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
  batch_number: string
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

interface PreparationGuideRow {
  id: number
  chemical_name: string
  preparation_rate: number | null
  rate_unit: string | null
  concentration_percentage: number | null
  dilution_ratio: string | null
  application_method: string | null
  research_notes: string | null
  location_name: string | null
  confirmed_at: string | null
}

// Represents a chemical_requisitions row with items for the staff confirmation flow
interface StaffRequisitionPending {
  id: number
  requisition_number: string
  department: string
  purpose: string
  officer_name: string
  status: string
  location_name: string
  created_at: string
  updated_at: string
  items: Array<{
    id: number
    chemical_name: string
    batch_number: string
    quantity: number
    unit: string
    preparation_rate?: number | null
    rate_unit?: string | null
    unit_rate: number
    amount: number
    chemical_id: number
  }>
  // raw row forwarded to ConfirmChemicalReceiptModal
  _raw: any
}

const PURPOSE_LABELS: Record<string, string> = {
  immediate_use: "Immediate Use",
  stock_replenish: "Stock Replenishment",
  replenishment: "Stock Replenishment",
  routine_operation: "Routine Operation",
  emergency_use: "Emergency Use",
  research: "Research",
}

function formatIssuanceReason(purpose?: string | null, notes?: string | null) {
  const normalizedPurposeKey = String(purpose || "").trim().toLowerCase()
  const purposeLabel = PURPOSE_LABELS[normalizedPurposeKey] || String(purpose || "").replace(/_/g, " ").trim()
  const notesText = String(notes || "").trim()

  if (purposeLabel && notesText) {
    return `${purposeLabel}: ${notesText}`
  }

  return notesText || purposeLabel || ""
}

function fmtBatch(value?: string | null) {
  const text = String(value || "").trim()
  return text || "BATCH-UNTRACKED"
}

function isReadyForStaffReceiptConfirmation(status: string | null | undefined) {
  const normalized = String(status || "").trim().toLowerCase()
  return normalized === "issued"
}

function resolveBatchFromMaps(
  chemicalId: number | null | undefined,
  locationId: number | null | undefined,
  byChemicalAndLocation: Map<string, string>,
  byChemical: Map<number, string>,
  explicitBatch?: string | null | undefined,
) {
  const chemId = Number(chemicalId || 0)
  const locId = Number(locationId || 0)
  if (chemId && locId) {
    const scoped = byChemicalAndLocation.get(`${chemId}:${locId}`)
    if (scoped) return scoped
  }
  if (chemId) {
    const chemicalOnly = byChemical.get(chemId)
    if (chemicalOnly) return chemicalOnly
  }
  return fmtBatch(explicitBatch)
}

async function buildLatestBatchMaps(
  supabase: ReturnType<typeof createClient>,
  chemicalIds: number[],
  locationIds?: number[]
) {
  const byChemicalAndLocation = new Map<string, string>()
  const byChemical = new Map<number, string>()

  const normalizedChemicals = Array.from(new Set(chemicalIds.map((id) => Number(id || 0)).filter(Boolean)))
  if (normalizedChemicals.length === 0) return { byChemicalAndLocation, byChemical }

  let query = supabase
    .from("chemical_receipts")
    .select("chemical_id, location_id, batch_number, receipt_date")
    .in("chemical_id", normalizedChemicals)
    .eq("is_deactivated", false)
    .order("receipt_date", { ascending: false })

  const normalizedLocations = Array.from(new Set((locationIds || []).map((id) => Number(id || 0)).filter(Boolean)))
  if (normalizedLocations.length > 0) {
    query = query.in("location_id", normalizedLocations)
  }

  const { data } = await query
  for (const row of data || []) {
    const chemId = Number((row as any).chemical_id || 0)
    const locId = Number((row as any).location_id || 0)
    const batch = fmtBatch((row as any).batch_number)
    if (chemId && locId && !byChemicalAndLocation.has(`${chemId}:${locId}`)) {
      byChemicalAndLocation.set(`${chemId}:${locId}`, batch)
    }
    if (chemId && !byChemical.has(chemId)) {
      byChemical.set(chemId, batch)
    }
  }

  return { byChemicalAndLocation, byChemical }
}

async function loadRequisitionReasonMap(supabase: ReturnType<typeof createClient>, requisitionNumbers: Array<string | null | undefined>) {
  const uniqueNumbers = Array.from(
    new Set(
      requisitionNumbers
        .map((value) => String(value || "").trim())
        .filter(Boolean)
    )
  )

  if (uniqueNumbers.length === 0) {
    return new Map<string, string>()
  }

  const { data, error } = await supabase
    .from("chemical_requisitions")
    .select("requisition_number, purpose, notes")
    .in("requisition_number", uniqueNumbers)

  if (error) {
    console.warn("[v0] Failed to load requisition reasons:", error.message)
    return new Map<string, string>()
  }

  return new Map(
    (data || [])
      .map((row: any) => {
        const key = String(row.requisition_number || "").trim()
        const value = formatIssuanceReason(row.purpose, row.notes)
        return key && value ? [key, value] : null
      })
      .filter(Boolean) as Array<[string, string]>
  )
}

export function IssuanceConfirmation({ onUseChemical }: { onUseChemical?: (issuanceId: number) => void }) {
  const { user } = useAuth()
  const [activeTab, setActiveTab] = useState("pending")
  const [pendingConfirmations, setPendingConfirmations] = useState<PendingConfirmation[]>([])
  const [sentIssuances, setSentIssuances] = useState<SentIssuance[]>([])
  const [confirmedIssuances, setConfirmedIssuances] = useState<PendingConfirmation[]>([])
  const [rejectedIssuances, setRejectedIssuances] = useState<PendingConfirmation[]>([])
  // Staff-specific state: requisition-based confirmation
  const [staffPendingReqs, setStaffPendingReqs] = useState<StaffRequisitionPending[]>([])
  const [staffConfirmedReqs, setStaffConfirmedReqs] = useState<StaffRequisitionPending[]>([])
  const [confirmReceiptOpen, setConfirmReceiptOpen] = useState(false)
  const [confirmReceiptRequisition, setConfirmReceiptRequisition] = useState<any | null>(null)
  const [loading, setLoading] = useState(false)
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false)
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false)
  const [selectedIssuance, setSelectedIssuance] = useState<PendingConfirmation | null>(null)
  const [rejectionReason, setRejectionReason] = useState("")
  const [prepGuideDialogOpen, setPrepGuideDialogOpen] = useState(false)
  const [prepGuideLoading, setPrepGuideLoading] = useState(false)
  const [prepGuideRows, setPrepGuideRows] = useState<PreparationGuideRow[]>([])
  const [prepGuideChemicalName, setPrepGuideChemicalName] = useState<string>("")

  const pendingPagination = usePagination(pendingConfirmations, { defaultPageSize: 10 })
  const sentPagination = usePagination(sentIssuances, { defaultPageSize: 10 })
  const confirmedPagination = usePagination(confirmedIssuances, { defaultPageSize: 10 })
  const rejectedPagination = usePagination(rejectedIssuances, { defaultPageSize: 10 })
  const staffPendingPagination = usePagination(staffPendingReqs, { defaultPageSize: 10 })
  const staffConfirmedPagination = usePagination(staffConfirmedReqs, { defaultPageSize: 10 })

  const normalizeRequisitionRows = (rows: any[]): StaffRequisitionPending[] => {
    return (rows || []).map((req: any) => ({
      id: req.id,
      requisition_number: req.requisition_number,
      department: req.department || "",
      purpose: req.purpose || "",
      officer_name: req.officer_name || "",
      status: String(req.status || "").toLowerCase(),
      location_name: req.qcc_locations?.name || req.target_store?.name || req.location?.name || "Store",
      created_at: req.created_at,
      updated_at: req.updated_at,
      items: (req.requisition_items || []).map((item: any) => ({
        id: item.id,
        chemical_name: item.chemical?.name || "Unknown Chemical",
        batch_number: fmtBatch(item.batch_number),
        quantity: Number(item.quantity_figures || 0),
        unit: item.chemical?.measurement_unit || "units",
        unit_rate: Number(item.unit_rate || 0),
        amount: Number(item.amount_ghc || 0),
        chemical_id: item.chemical_id,
      })),
      _raw: req,
    }))
  }

  const loadStaffRequisitionBuckets = async (userId: number) => {
    const params = new URLSearchParams({
      userId: String(userId),
      hoTracker: "false",
    })

    params.set('_ts', String(Date.now()))

    const response = await fetch(`/api/requisitions/list?${params.toString()}`, {
      cache: 'no-store',
    })
    const payload = await response.json().catch(() => ({ data: [] }))

    if (!response.ok) {
      throw new Error(payload?.error || "Failed to load requisitions for confirmation")
    }

    const allRows = Array.isArray(payload) ? payload : (payload?.data || [])
    const normalized = normalizeRequisitionRows(allRows)
    const supabase = createClient()

    const batchChemIds = normalized.flatMap((req) => req.items.map((item) => Number(item.chemical_id || 0))).filter(Boolean)
    const { byChemicalAndLocation, byChemical } = await buildLatestBatchMaps(supabase, batchChemIds)

    const prepRateByChemical = new Map<number, { preparation_rate: number; rate_unit: string | null }>()
    if (batchChemIds.length > 0) {
      const { data: prepRates } = await supabase
        .from('preparation_rates')
        .select('chemical_id, preparation_rate, rate_unit, status, created_at')
        .in('chemical_id', Array.from(new Set(batchChemIds)))
        .neq('status', 'rejected')
        .order('created_at', { ascending: false })

      for (const row of prepRates || []) {
        const chemId = Number((row as any).chemical_id || 0)
        if (!chemId || prepRateByChemical.has(chemId)) continue
        prepRateByChemical.set(chemId, {
          preparation_rate: Number((row as any).preparation_rate || 0),
          rate_unit: (row as any).rate_unit || null,
        })
      }
    }

    const batchEnriched = normalized.map((req) => ({
      ...req,
      items: req.items.map((item) => ({
        ...item,
        batch_number: resolveBatchFromMaps(
          item.chemical_id,
          null,
          byChemicalAndLocation,
          byChemical,
          item.batch_number,
        ),
        preparation_rate: prepRateByChemical.get(Number(item.chemical_id || 0))?.preparation_rate ?? null,
        rate_unit: prepRateByChemical.get(Number(item.chemical_id || 0))?.rate_unit ?? null,
      })),
    }))

    const requisitionIds = batchEnriched.map((req) => req.id)
    const requisitionNumbers = batchEnriched.map((req) => req.requisition_number).filter(Boolean)

    const [voucherResult, staffIssuanceResult, chemicalIssuanceResult] = await Promise.all([
      requisitionIds.length > 0
        ? supabase
            .from('store_issue_vouchers_new')
            .select('requisition_id, received_at, stock_deducted, issued_by')
            .in('requisition_id', requisitionIds)
        : Promise.resolve({ data: [] } as any),
      requisitionNumbers.length > 0
        ? supabase
            .from('staff_issuances')
            .select('requisition_number, status, issued_by_user_id, siv_number')
            .in('requisition_number', requisitionNumbers)
            .eq('is_deactivated', false)
        : Promise.resolve({ data: [] } as any),
      requisitionIds.length > 0
        ? supabase
            .from('chemical_issuances')
            .select('requisition_id, confirmed, issued_by')
            .in('requisition_id', requisitionIds)
        : Promise.resolve({ data: [] } as any),
    ])

    const confirmedById = new Set<number>()
    const issuedById = new Set<number>()

    for (const voucher of voucherResult.data || []) {
      if (Boolean((voucher as any)?.stock_deducted) && Number((voucher as any)?.issued_by || 0) > 0) {
        issuedById.add(Number((voucher as any).requisition_id))
      }
      if ((voucher as any)?.received_at) {
        confirmedById.add(Number((voucher as any).requisition_id))
      }
    }

    const staffStatuses = new Map<string, string[]>()
    for (const row of staffIssuanceResult.data || []) {
      const key = String((row as any).requisition_number || '')
      const current = staffStatuses.get(key) || []
      current.push(String((row as any).status || '').toLowerCase())
      staffStatuses.set(key, current)

      const hasIssuedStaffArtifact = Number((row as any).issued_by_user_id || 0) > 0 || Boolean((row as any).siv_number)
      if (hasIssuedStaffArtifact) {
        const req = batchEnriched.find((item) => String(item.requisition_number || '') === key)
        if (req?.id) {
          issuedById.add(Number(req.id))
        }
      }
    }

    for (const row of chemicalIssuanceResult.data || []) {
      if (Number((row as any).issued_by || 0) > 0) {
        issuedById.add(Number((row as any).requisition_id))
      }
    }

    for (const req of batchEnriched) {
      const statuses = staffStatuses.get(String(req.requisition_number || '')) || []
      if (statuses.some((status) => ['received', 'in_use', 'confirmed'].includes(status))) {
        confirmedById.add(Number(req.id))
      }
    }

    const confirmed = batchEnriched.filter((req: any) => {
      if ((req as any)._raw?.receipt_confirmed === true) return true
      const hasIssuedArtifact = issuedById.has(Number(req.id))
      return isReadyForStaffReceiptConfirmation(req.status) && hasIssuedArtifact && !isConfirmed
    })
    const pending = batchEnriched.filter((req: any) => {
      const isConfirmed = (req as any)._raw?.receipt_confirmed === true || confirmedById.has(Number(req.id))
      return isReadyForStaffReceiptConfirmation(req.status) && !isConfirmed
    })

    return { pending, confirmed }
  }

  const loadPendingConfirmations = async () => {
    if (!user) return

    try {
      setLoading(true)
      const supabase = createClient()

      const userRole = user.user_roles?.name || ''
      const userLocationId = user.location_id
      const userRoleLower = userRole.toLowerCase()

      // Check if user is a Staff role (they receive issuances via staff_issuances table)
      const isStaffRole = userRoleLower.includes('staff') && !userRoleLower.includes('store')
      
      // ROLE-BASED ACCESS CONTROL:
      const canConfirmRoles = [
        'regional store keeper',
        'regional storekeeper',
        'district store keeper',
        'district storekeeper',
        'district officer',
        'zonal officer',
        'zonal head',
        'head office central stores keeper',
        'head office storekeeper',
        'admin',
      ]
      const isAuthorisedToConfirm = canConfirmRoles.some(r => userRoleLower.includes(r))
      const isAdmin = userRoleLower.includes('admin')

      // === STAFF ROLE: use chemical_requisitions as source of truth ===
      if (isStaffRole) {
        const { pending } = await loadStaffRequisitionBuckets(user.id)
        console.log("[v0] Staff pending requisitions loaded via API:", pending.length, "for user:", user.id)
        setStaffPendingReqs(pending)
        setPendingConfirmations([])
        return
      }

      // === CHEMICAL ISSUANCES (for Storekeepers/Officers) ===
      // Non-storekeeper roles see nothing in the confirmation tab (except Staff handled above)
      if (!isAuthorisedToConfirm) {
        setPendingConfirmations([])
        return
      }

      let query = supabase
        .from("chemical_issuances")
        .select(`
          id,
          requisition_number,
          waybill_number,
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
          confirmed,
          created_at
        `)
        .or("confirmed.is.null,confirmed.eq.false")

      if (isAdmin) {
        // Admins see all pending confirmations
      } else if (userLocationId) {
        // Storekeeper/Officer: only see issuances destined for their location
        query = query.eq("to_location_id", userLocationId)
      } else {
        // Fallback: no location set - show nothing to avoid leaking data
        setPendingConfirmations([])
        return
      }

      const { data: issuances, error } = await query
        .order("created_at", { ascending: false })

      console.log("[v0] Pending issuances query - user:", user.id, "error:", error, "data count:", issuances?.length)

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
      const batchChemIds = (issuances || []).map((issuance) => Number(issuance.chemical_id || 0)).filter(Boolean)
      const batchLocationIds = (issuances || []).map((issuance) => Number(issuance.from_location_id || 0)).filter(Boolean)
      const { byChemicalAndLocation, byChemical } = await buildLatestBatchMaps(supabase, batchChemIds, batchLocationIds)

      const enrichedIssuances: PendingConfirmation[] = (issuances || []).map(issuance => {
        const chemical = chemicalsMap.get(issuance.chemical_id)
        const issuedBy = usersMap.get(issuance.issued_by)
        const fromLocation = locationsMap.get(issuance.from_location_id)
        const toLocation = locationsMap.get(issuance.to_location_id)

        return {
          id: issuance.id,
          issuance_id: issuance.id,
          chemical_name: chemical?.name || "Unknown",
          batch_number: resolveBatchFromMaps(
            issuance.chemical_id,
            issuance.from_location_id,
            byChemicalAndLocation,
            byChemical,
            null,
          ),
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
          confirmation_status: issuance.confirmed ? "confirmed" : "pending",
          created_at: issuance.created_at,
        }
      })

      setPendingConfirmations(enrichedIssuances)
    } catch (error: any) {
      console.error("[v0] Load pending confirmations error:", error)
      console.error("[v0] Error message:", error.message)
      toast.error("Failed to load confirmations", { description: error.message || "An unexpected error occurred" })
    } finally {
      setLoading(false)
    }
  }

  const loadSentIssuances = async () => {
    if (!user) return

    try {
      const supabase = createClient()
      const userRole = user.user_roles?.name || ''
      const userRoleLower = userRole.toLowerCase()
      const isStaffRole = userRoleLower.includes('staff') && !userRoleLower.includes('store')

      // Staff don't send issuances, they only receive them
      if (isStaffRole) {
        setSentIssuances([])
        return
      }

      // Load chemical_issuances sent by current user
      let query = supabase
        .from("chemical_issuances")
        .select(`
          id,
          requisition_number,
          waybill_number,
          chemical_id,
          issued_to,
          from_location_id,
          to_location_id,
          number_of_units,
          issuance_date,
          confirmed,
          created_at
        `)
        .eq("issued_by", user.id)
      
      // Add location filter: only see issuances from their location (if not admin)
      if (user.location_id && !user.user_roles?.name?.includes("Admin")) {
        query = query.eq("from_location_id", user.location_id)
      }
      
      const { data: issuances, error } = await query
        .order("created_at", { ascending: false })

      // Also load staff_issuances sent by this user (for storekeepers)
      const { data: staffIssuancesSent, error: staffError } = await supabase
        .from("staff_issuances")
        .select(`
          id,
          siv_number,
          chemical_id,
          issued_to_staff_id,
          issued_by_user_id,
          from_location_id,
          quantity_issued,
          measurement_unit,
          issue_date,
          issue_to_station,
          requisition_number,
          status,
          created_at
        `)
        .eq("issued_by_user_id", user.id)
        .eq("is_deactivated", false)
        .order("created_at", { ascending: false })

      console.log("[v0] Sent issuances query - user:", user.id, "chemical_issuances:", issuances?.length, "staff_issuances:", staffIssuancesSent?.length)

      if (error) throw error

      // Fetch related data
      const allChemicalIds = [
        ...(issuances || []).map(i => i.chemical_id),
        ...(staffIssuancesSent || []).map(s => s.chemical_id)
      ].filter(Boolean)
      const allUserIds = [
        ...(issuances || []).map(i => i.issued_to),
        ...(staffIssuancesSent || []).map(s => s.issued_to_staff_id)
      ].filter(Boolean)
      const allLocationIds = [
        ...(issuances || []).flatMap(i => [i.from_location_id, i.to_location_id]),
        ...(staffIssuancesSent || []).map(s => s.from_location_id)
      ].filter(Boolean)

      const [chemicalsRes, usersRes, locationsRes] = await Promise.all([
        allChemicalIds.length > 0 ? supabase.from("chemicals").select("id, name, measurement_unit").in("id", [...new Set(allChemicalIds)]) : { data: [] },
        allUserIds.length > 0 ? supabase.from("qcc_users").select("id, full_name, user_roles(name)").in("id", [...new Set(allUserIds)]) : { data: [] },
        allLocationIds.length > 0 ? supabase.from("qcc_locations").select("id, name").in("id", [...new Set(allLocationIds)]) : { data: [] },
      ])

      const chemicalsMap = new Map((chemicalsRes.data || []).map(c => [c.id, c]))
      const usersMap = new Map((usersRes.data || []).map(u => [u.id, u]))
      const locationsMap = new Map((locationsRes.data || []).map(l => [l.id, l]))
      const batchChemIds = allChemicalIds.map((id) => Number(id || 0)).filter(Boolean)
      const batchLocationIds = [
        ...(issuances || []).map((i) => Number(i.from_location_id || 0)),
        ...(staffIssuancesSent || []).map((s) => Number(s.from_location_id || 0)),
      ].filter(Boolean)
      const { byChemicalAndLocation, byChemical } = await buildLatestBatchMaps(supabase, batchChemIds, batchLocationIds)

      // Enrich chemical_issuances
      const enrichedChemicalIssuances: SentIssuance[] = (issuances || []).map(issuance => {
        const chemical = chemicalsMap.get(issuance.chemical_id)
        const issuedTo = usersMap.get(issuance.issued_to)
        const fromLocation = locationsMap.get(issuance.from_location_id)
        const toLocation = locationsMap.get(issuance.to_location_id)

        return {
          id: issuance.id,
          chemical_name: chemical?.name || "Unknown",
          batch_number: resolveBatchFromMaps(
            issuance.chemical_id,
            issuance.from_location_id,
            byChemicalAndLocation,
            byChemical,
            null,
          ),
          quantity: issuance.number_of_units,
          unit: chemical?.measurement_unit || "units",
          issued_to_name: issuedTo?.full_name || "Unknown",
          issued_to_role: (issuedTo?.user_roles as any)?.name || "Unknown",
          from_location: fromLocation?.name || "Unknown",
          to_location: toLocation?.name || "Unknown",
          issuance_date: issuance.issuance_date,
          requisition_number: issuance.requisition_number,
          confirmation_status: issuance.confirmed ? "confirmed" : "pending",
          confirmed_at: issuance.created_at,
          rejection_reason: null,
        }
      })

      // Enrich staff_issuances
      const enrichedStaffIssuances: SentIssuance[] = (staffIssuancesSent || []).map(si => {
        const chemical = chemicalsMap.get(si.chemical_id)
        const issuedTo = usersMap.get(si.issued_to_staff_id)
        const fromLocation = locationsMap.get(si.from_location_id)

        return {
          id: si.id,
          chemical_name: chemical?.name || "Unknown",
          batch_number: resolveBatchFromMaps(
            si.chemical_id,
            si.from_location_id,
            byChemicalAndLocation,
            byChemical,
            null,
          ),
          quantity: si.quantity_issued,
          unit: si.measurement_unit || chemical?.measurement_unit || "units",
          issued_to_name: issuedTo?.full_name || "Staff",
          issued_to_role: (issuedTo?.user_roles as any)?.name || "Staff",
          from_location: fromLocation?.name || "Unknown",
          to_location: si.issue_to_station || "Staff",
          issuance_date: si.issue_date,
          requisition_number: si.requisition_number || si.siv_number || "",
          confirmation_status: si.status === "received" ? "confirmed" : "pending",
          confirmed_at: si.created_at,
          rejection_reason: null,
        }
      })

      // Combine and sort by date
      const allSent = [...enrichedChemicalIssuances, ...enrichedStaffIssuances]
        .sort((a, b) => new Date(b.issuance_date).getTime() - new Date(a.issuance_date).getTime())

      setSentIssuances(allSent)
    } catch (error: any) {
      console.error("Error loading sent issuances:", error)
    }
  }

  const loadConfirmedIssuances = async () => {
    if (!user) return

    try {
      const supabase = createClient()

      const userRole = user.user_roles?.name || ''
      const userRoleLower = userRole.toLowerCase()
      const confirmedIsAdmin = userRoleLower.includes('admin')
      const confirmedLocationId = user.location_id

      // Check if user is a Staff role
      const isStaffRole = userRoleLower.includes('staff') && !userRoleLower.includes('store')

      // === STAFF ROLE: use chemical_requisitions as source of truth ===
      if (isStaffRole) {
        const { confirmed } = await loadStaffRequisitionBuckets(user.id)
        setStaffConfirmedReqs(confirmed)
        setConfirmedIssuances([])
        return
      }

      // === CHEMICAL ISSUANCES (for Storekeepers/Officers) ===
      const canConfirmRoles = [
        'regional store keeper', 'regional storekeeper',
        'district store keeper', 'district storekeeper',
        'district officer', 'zonal officer', 'zonal head',
        'head office central stores keeper', 'head office storekeeper', 'admin',
      ]
      const isAuthorisedToConfirm = canConfirmRoles.some(r => userRoleLower.includes(r))

      if (!isAuthorisedToConfirm) {
        setConfirmedIssuances([])
        return
      }

      let confirmedQuery = supabase
        .from("chemical_issuances")
        .select(`
          id,
          requisition_number,
          waybill_number,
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
          confirmed,
          created_at
        `)
        .eq("confirmed", true)

      if (!confirmedIsAdmin && confirmedLocationId) {
        confirmedQuery = confirmedQuery.eq("to_location_id", confirmedLocationId)
      } else if (!confirmedIsAdmin) {
        confirmedQuery = confirmedQuery.eq("issued_to", user.id)
      }

      const { data: issuances, error } = await confirmedQuery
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
      const batchChemIds = (issuances || []).map((issuance) => Number(issuance.chemical_id || 0)).filter(Boolean)
      const batchLocationIds = (issuances || []).map((issuance) => Number(issuance.from_location_id || 0)).filter(Boolean)
      const { byChemicalAndLocation, byChemical } = await buildLatestBatchMaps(supabase, batchChemIds, batchLocationIds)

      const enrichedIssuances: PendingConfirmation[] = (issuances || []).map(issuance => {
        const chemical = chemicalsMap.get(issuance.chemical_id)
        const issuedBy = usersMap.get(issuance.issued_by)
        const fromLocation = locationsMap.get(issuance.from_location_id)
        const toLocation = locationsMap.get(issuance.to_location_id)

        return {
          id: issuance.id,
          issuance_id: issuance.id,
          chemical_name: chemical?.name || "Unknown",
          batch_number: resolveBatchFromMaps(
            issuance.chemical_id,
            issuance.from_location_id,
            byChemicalAndLocation,
            byChemical,
            null,
          ),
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
      // Note: Rejected status not yet supported with current schema
      // For now, set empty array
      setRejectedIssuances([])
    } catch (error: any) {
      console.error("Error loading rejected issuances:", error)
    }
  }

  const handleConfirmIssuance = async () => {
    if (!selectedIssuance || !user) {
      console.error("[v0] Cannot confirm - selectedIssuance:", selectedIssuance, "user:", user)
      toast.error("Error", "Missing required data for confirmation. Please try again.")
      return
    }

    try {
      setLoading(true)

      const userRole = user.user_roles?.name || ''
      const userRoleLower = userRole.toLowerCase()
      const isStaffRole = userRoleLower.includes('staff') && !userRoleLower.includes('store')

      console.log("[v0] Confirming issuance:", selectedIssuance.id, "isStaffRole:", isStaffRole)

      const supabase = createClient()

      // === STAFF ISSUANCE CONFIRMATION ===
      if (isStaffRole && selectedIssuance.source_type !== "chemical_issuance") {
        // Update staff_issuances table directly
        const { error: staffUpdateError } = await supabase
          .from("staff_issuances")
          .update({
            status: "received",
            staff_received_signature: user.full_name || user.email || "Confirmed",
            updated_at: new Date().toISOString(),
          })
          .eq("id", selectedIssuance.id)
          .eq("issued_to_staff_id", user.id)

        if (staffUpdateError) {
          console.error("[v0] Staff issuance update error:", staffUpdateError)
          throw new Error(staffUpdateError.message || "Failed to confirm staff issuance")
        }

        // Create notification for the issuer
        const { data: staffIssuance } = await supabase
          .from("staff_issuances")
          .select("issued_by_user_id, chemical_id, quantity_issued")
          .eq("id", selectedIssuance.id)
          .single()

        if (staffIssuance?.issued_by_user_id) {
          await supabase.from("authorization_notifications").insert({
            user_id: staffIssuance.issued_by_user_id,
            title: "Staff Confirmed Receipt",
            description: `${user.full_name || 'Staff'} confirmed receipt of ${selectedIssuance.quantity} ${selectedIssuance.unit} of ${selectedIssuance.chemical_name}`,
            type: "staff_issuance_confirmed",
            read: false,
          })
        }

        console.log("[v0] Staff issuance confirmation complete")

        toast.success("Receipt confirmed successfully!", {
          description: `You have confirmed receipt of ${selectedIssuance.quantity} ${selectedIssuance.unit} of ${selectedIssuance.chemical_name}.`,
        })

        setConfirmDialogOpen(false)
        setSelectedIssuance(null)
        loadPendingConfirmations()
        loadConfirmedIssuances()
        return
      }

      if (isStaffRole && selectedIssuance.source_type === "chemical_issuance") {
        const { error: directUpdateError } = await supabase
          .from("chemical_issuances")
          .update({ confirmed: true })
          .eq("id", selectedIssuance.issuance_id || selectedIssuance.id)
          .eq("issued_to", user.id)

        if (directUpdateError) {
          console.error("[v0] Direct staff chemical issuance confirm error:", directUpdateError)
          throw new Error(directUpdateError.message || "Failed to confirm issuance")
        }

        toast.success("Receipt confirmed successfully!", {
          description: `You have confirmed receipt of ${selectedIssuance.quantity} ${selectedIssuance.unit} of ${selectedIssuance.chemical_name}.`,
        })

        setConfirmDialogOpen(false)
        setSelectedIssuance(null)
        loadPendingConfirmations()
        loadConfirmedIssuances()
        return
      }

      // === CHEMICAL ISSUANCE CONFIRMATION (Storekeepers/Officers) ===
      // Call the issuance confirmation API
      const response = await fetch('/api/issuance/confirm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          issuanceId: selectedIssuance.issuance_id || selectedIssuance.id,
          receivingLocationId: user.location_id,
          confirmedBy: user.id,
          confirmedByRole: user.user_roles?.name || '',
        })
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || 'Failed to confirm issuance')
      }

      console.log("[v0] Issuance confirmation API response:", result)

      // Update issuance confirmation status for backward compatibility
      const { error: updateError } = await supabase
        .from("chemical_issuances")
        .update({
          confirmed: true,
        })
        .eq("id", selectedIssuance.id)

      if (updateError) {
        console.error("[v0] Update error:", updateError)
      }

      console.log("[v0] Issuance confirmation complete")

      toast.success("Receipt confirmed successfully!", {
        description: `Confirmed receipt of ${selectedIssuance.quantity} ${selectedIssuance.unit} of ${selectedIssuance.chemical_name}. Stock was transferred at issuance time.`,
      })

      setConfirmDialogOpen(false)
      setSelectedIssuance(null)
      loadPendingConfirmations()
      loadConfirmedIssuances()
      loadSentIssuances()
    } catch (error: any) {
      console.error("[v0] Confirmation error:", error)
      toast.error("Failed to confirm issuance", {
        description: error.message || "An unexpected error occurred",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleRejectIssuance = async () => {
    // Rejection feature not yet supported with current schema
    // This will be implemented when rejection columns are added to the database
    toast.error("Rejection feature coming soon", {
      description: "Please contact the admin if you need to reject an issuance",
    })
  }

  useEffect(() => {
    if (user) {
      loadPendingConfirmations()
      loadSentIssuances()
      loadConfirmedIssuances()
      loadRejectedIssuances()
    }
  }, [user])

  // Helper: is the current user a staff role (not SK)?
  const isCurrentUserStaff = (() => {
    const roleStr = String(user?.user_roles?.name || "").toLowerCase()
    return roleStr.includes("staff") && !roleStr.includes("store")
  })()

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

  const openPreparationGuide = async (issuance: PendingConfirmation | SentIssuance) => {
    const chemicalName = issuance.chemical_name
    setPrepGuideChemicalName(chemicalName)
    setPrepGuideDialogOpen(true)
    setPrepGuideLoading(true)

    try {
      const supabase = createClient()
      
      // First, get the chemical ID from the chemical name
      const { data: chemicalData, error: chemError } = await supabase
        .from("chemicals")
        .select("id")
        .eq("name", chemicalName)
        .single()

      if (chemError || !chemicalData) {
        console.log("[v0] Chemical not found for name:", chemicalName)
        setPrepGuideRows([])
        return
      }

      const chemicalId = chemicalData.id

      // Try confirmed preparation rates first from the executive report view
      const { data: confirmedRates, error: confirmedError } = await supabase
        .from("preparation_rates_executive_report")
        .select(
          "id, preparation_rate, rate_unit, concentration_percentage, dilution_ratio, application_method, research_notes, location_name, confirmed_at, chemical_name"
        )
        .eq("chemical_name", chemicalName)
        .order("confirmed_at", { ascending: false })
        .limit(5)

      if (confirmedError) throw confirmedError

      if (confirmedRates && confirmedRates.length > 0) {
        setPrepGuideRows(
          confirmedRates.map((item: any) => ({
            id: item.id,
            chemical_name: chemicalName,
            preparation_rate: item.preparation_rate,
            rate_unit: item.rate_unit,
            concentration_percentage: item.concentration_percentage,
            dilution_ratio: item.dilution_ratio,
            application_method: item.application_method,
            research_notes: item.research_notes,
            location_name: item.location_name,
            confirmed_at: item.confirmed_at,
          })) as PreparationGuideRow[]
        )
        return
      }

      // Fallback to recent confirmed rates from preparation_rates
      const { data: fallbackRates, error: fallbackError } = await supabase
        .from("preparation_rates")
        .select(
          "id, preparation_rate, rate_unit, concentration_percentage, dilution_ratio, application_method, research_notes, location_name, confirmed_at, created_at"
        )
        .eq("chemical_id", chemicalId)
        .eq("status", "confirmed")
        .order("confirmed_at", { ascending: false })
        .limit(5)

      if (fallbackError) throw fallbackError

      if (fallbackRates && fallbackRates.length > 0) {
        setPrepGuideRows(
          fallbackRates.map((item: any) => ({
            id: item.id,
            chemical_name: chemicalName,
            preparation_rate: item.preparation_rate,
            rate_unit: item.rate_unit,
            concentration_percentage: item.concentration_percentage,
            dilution_ratio: item.dilution_ratio,
            application_method: item.application_method,
            research_notes: item.research_notes,
            location_name: item.location_name,
            confirmed_at: item.confirmed_at || item.created_at,
          })) as PreparationGuideRow[]
        )
        return
      }

      // Fallback to research staff preparation notes if no confirmed rates exist
      const { data: prepInfoData, error: prepError } = await supabase
        .from("chemical_preparation_info")
        .select("id, preparation_instructions, storage_instructions, safety_notes, evidence_image_url, created_at")
        .eq("chemical_id", chemicalId)
        .order("created_at", { ascending: false })
        .limit(5)

      if (prepError) throw prepError

      setPrepGuideRows(
        (prepInfoData || []).map((item: any) => ({
          id: item.id,
          chemical_name: chemicalName,
          preparation_rate: null,
          rate_unit: null,
          concentration_percentage: null,
          dilution_ratio: null,
          application_method: null,
          research_notes: `Instructions: ${item.preparation_instructions || ''}. Safety: ${item.safety_notes || ''}. Storage: ${item.storage_instructions || ''}`.trim(),
          location_name: null,
          confirmed_at: item.created_at,
        })) as PreparationGuideRow[]
      )
    } catch (error: any) {
      console.error("[v0] Failed to load preparation guide:", error)
      toast.error("Failed to load preparation guide", {
        description: error?.message || "Please try again",
      })
      setPrepGuideRows([])
    } finally {
      setPrepGuideLoading(false)
    }
  }

  // RequisitionCard - displays a chemical_requisitions row with all its chemicals
  const RequisitionCard = ({
    req,
    showConfirmButton = false,
  }: {
    req: StaffRequisitionPending
    showConfirmButton?: boolean
  }) => {
    const isConfirmed = ["completed", "received", "confirmed"].includes(req.status)
    const totalValue = req.items.reduce((sum, it) => sum + it.amount, 0)

    return (
      <Card className={`mb-4 transition-shadow hover:shadow-md ${showConfirmButton ? "border-amber-200 bg-amber-50/30" : "border-green-200 bg-green-50/20"}`}>
        <CardHeader className="pb-3 pt-4 px-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <FileText className="h-4 w-4 text-primary shrink-0" />
                <span className="font-semibold text-sm font-mono">{req.requisition_number}</span>
                {isConfirmed ? (
                  <Badge className="bg-green-100 text-green-800 border-green-200 text-xs">
                    <CheckCircle2 className="h-3 w-3 mr-1" />
                    Receipt Confirmed
                  </Badge>
                ) : (
                  <Badge className="bg-amber-100 text-amber-800 border-amber-200 text-xs">
                    <Clock className="h-3 w-3 mr-1" />
                    Awaiting Confirmation
                  </Badge>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-4 gap-y-1 mt-2 text-xs text-muted-foreground">
                {req.department && (
                  <div className="flex items-center gap-1">
                    <User className="h-3 w-3 shrink-0" />
                    <span>{req.department}</span>
                  </div>
                )}
                {req.location_name && (
                  <div className="flex items-center gap-1">
                    <MapPin className="h-3 w-3 shrink-0" />
                    <span className="truncate">{req.location_name}</span>
                  </div>
                )}
                <div className="flex items-center gap-1">
                  <Calendar className="h-3 w-3 shrink-0" />
                  <span>{new Date(req.updated_at || req.created_at).toLocaleDateString()}</span>
                </div>
              </div>
            </div>
            {showConfirmButton && (
              <Button
                size="sm"
                className="bg-green-600 hover:bg-green-700 shrink-0"
                onClick={() => {
                  setConfirmReceiptRequisition(req._raw)
                  setConfirmReceiptOpen(true)
                }}
              >
                <CheckCircle2 className="h-4 w-4 mr-1" />
                Confirm Receipt
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="px-4 pb-4 pt-0">
          <div className="text-xs font-medium text-muted-foreground mb-2 uppercase tracking-wide">
            Chemicals Issued ({req.items.length})
          </div>
          <div className="space-y-2">
            {req.items.length === 0 ? (
              <p className="text-sm text-muted-foreground">No chemical items found</p>
            ) : (
              req.items.map((item, idx) => (
                <div
                  key={item.id || idx}
                  className="flex items-center justify-between rounded-md border bg-background px-3 py-2 text-sm"
                >
                  <div className="flex items-center gap-2">
                    <Package className="h-3.5 w-3.5 text-primary shrink-0" />
                    <span className="font-medium">{item.chemical_name}</span>
                    <Badge variant="outline" className="font-mono text-[10px]">
                      {fmtBatch(item.batch_number)}
                    </Badge>
                    {item.preparation_rate != null && item.preparation_rate > 0 && (
                      <Badge variant="secondary" className="text-[10px]">
                        Prep: {item.preparation_rate} {item.rate_unit || item.unit}
                      </Badge>
                    )}
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2"
                      title="View preparation guide"
                      onClick={() =>
                        openPreparationGuide({
                          id: Number(item.id || idx),
                          issuance_id: Number(req.id),
                          source_type: "staff_issuance",
                          chemical_name: item.chemical_name,
                          batch_number: item.batch_number,
                          quantity: item.quantity,
                          unit: item.unit,
                          issued_by_name: req.officer_name || "",
                          issued_by_role: "",
                          from_location: req.location_name || "",
                          to_location: req.location_name || "",
                          issuance_date: req.updated_at || req.created_at,
                          requisition_number: req.requisition_number,
                          purpose: req.purpose || "",
                          unit_price: item.unit_rate || 0,
                          total_cost: item.amount || 0,
                          confirmation_status: "pending",
                          created_at: req.created_at,
                        })
                      }
                    >
                      <Eye className="h-3.5 w-3.5 mr-1" />
                      Guide
                    </Button>
                  </div>
                  <div className="flex items-center gap-3 text-muted-foreground text-xs">
                    <span className="font-semibold text-foreground">{item.quantity} {item.unit}</span>
                    {item.amount > 0 && (
                      <span className="hidden sm:inline">{formatCurrency(item.amount)}</span>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>
          {totalValue > 0 && (
            <div className="mt-3 flex justify-end text-xs text-muted-foreground">
              <span className="font-medium">Total Value: <span className="text-foreground">{formatCurrency(totalValue)}</span></span>
            </div>
          )}
        </CardContent>
      </Card>
    )
  }

  // IssuanceCard component displays a single chemical issuance  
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
              <Button
                size="sm"
                variant="ghost"
                className="h-7 px-2"
                title="View preparation guidance"
                onClick={() => openPreparationGuide(issuance)}
              >
                <Eye className="h-3.5 w-3.5 mr-1" />
                Guide
              </Button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-1 text-xs sm:text-sm text-muted-foreground">
              <div>
                <span className="font-medium">Qty:</span>{" "}
                {issuance.quantity} {issuance.unit}
              </div>
              <div>
                <span className="font-medium">REQ:</span>{" "}
                <span className="font-mono">{issuance.requisition_number}</span>
              </div>
              <div>
                <span className="font-medium">Batch:</span>{" "}
                <span className="font-mono">{fmtBatch((issuance as any).batch_number)}</span>
              </div>
              <div className="truncate">
                <span className="font-medium">From:</span> {issuance.from_location}
              </div>
              <div className="truncate">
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
            {onUseChemical && type === "received" && issuance.confirmation_status === "confirmed" && (
              <div className="mt-4">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => onUseChemical(issuance.issuance_id)}
                >
                  Use Chemical
                </Button>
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
      {isCurrentUserStaff && staffPendingReqs.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
              <span className="font-medium text-amber-800">
                You have {staffPendingReqs.length} issued requisition{staffPendingReqs.length > 1 ? "s" : ""} awaiting your receipt confirmation
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="grid w-full grid-cols-2 sm:grid-cols-4 gap-1 h-auto">
          <TabsTrigger value="pending" className="relative text-xs sm:text-sm py-2">
            <Inbox className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
            Pending
            {(isCurrentUserStaff ? staffPendingReqs.length : pendingConfirmations.length) > 0 && (
              <span className="absolute -top-1 -right-1 h-4 w-4 sm:h-5 sm:w-5 rounded-full bg-amber-500 text-white text-[10px] sm:text-xs flex items-center justify-center">
                {isCurrentUserStaff ? staffPendingReqs.length : pendingConfirmations.length}
              </span>
            )}
          </TabsTrigger>
          <TabsTrigger value="sent" className="text-xs sm:text-sm py-2">
            <Send className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
            Sent
          </TabsTrigger>
          <TabsTrigger value="confirmed" className="text-xs sm:text-sm py-2">
            <CheckCircle2 className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
            Confirmed
          </TabsTrigger>
          <TabsTrigger value="rejected" className="text-xs sm:text-sm py-2">
            <XCircle className="h-3 w-3 sm:h-4 sm:w-4 mr-1 sm:mr-2" />
            Rejected
          </TabsTrigger>
        </TabsList>

        {/* ====== PENDING TAB ====== */}
        <TabsContent value="pending" className="mt-4">
          <ScrollArea className="h-[560px] pr-1">
            {loading ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <RefreshCw className="h-8 w-8 mx-auto text-muted-foreground mb-3 animate-spin" />
                  <p className="text-muted-foreground text-sm">Loading...</p>
                </CardContent>
              </Card>
            ) : isCurrentUserStaff ? (
              staffPendingReqs.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center">
                    <CheckCircle2 className="h-12 w-12 mx-auto text-green-500 mb-4" />
                    <p className="font-medium text-muted-foreground">No pending confirmations</p>
                    <p className="text-sm text-muted-foreground mt-1">
                      All your issued requisitions have been confirmed.
                    </p>
                  </CardContent>
                </Card>
              ) : (
                staffPendingPagination.paginatedItems.map((req) => (
                  <RequisitionCard key={req.id} req={req} showConfirmButton />
                ))
              )
            ) : (
              pendingConfirmations.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center">
                    <CheckCircle2 className="h-12 w-12 mx-auto text-green-500 mb-4" />
                    <p className="text-muted-foreground">No pending confirmations</p>
                  </CardContent>
                </Card>
              ) : (
                pendingPagination.paginatedItems.map((issuance) => (
                  <IssuanceCard
                    key={issuance.id}
                    issuance={issuance}
                    showActions
                    type="received"
                  />
                ))
              )
            )}
            {(isCurrentUserStaff ? staffPendingReqs.length : pendingConfirmations.length) > 0 && (
              <PaginationControls
                currentPage={isCurrentUserStaff ? staffPendingPagination.currentPage : pendingPagination.currentPage}
                pageSize={isCurrentUserStaff ? staffPendingPagination.pageSize : pendingPagination.pageSize}
                totalItems={isCurrentUserStaff ? staffPendingPagination.totalItems : pendingPagination.totalItems}
                totalPages={isCurrentUserStaff ? staffPendingPagination.totalPages : pendingPagination.totalPages}
                startIndex={isCurrentUserStaff ? staffPendingPagination.startIndex : pendingPagination.startIndex}
                endIndex={isCurrentUserStaff ? staffPendingPagination.endIndex : pendingPagination.endIndex}
                onPageChange={isCurrentUserStaff ? staffPendingPagination.setCurrentPage : pendingPagination.setCurrentPage}
                onPageSizeChange={isCurrentUserStaff ? staffPendingPagination.setPageSize : pendingPagination.setPageSize}
                itemLabel={isCurrentUserStaff ? "pending requisitions" : "pending confirmations"}
                className="mt-3 flex flex-col gap-3 border-t border-border/50 pt-3 sm:flex-row sm:items-center sm:justify-between"
              />
            )}
          </ScrollArea>
        </TabsContent>

        {/* ====== SENT TAB ====== */}
        <TabsContent value="sent" className="mt-4">
          <ScrollArea className="h-[560px] pr-1">
            {sentIssuances.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <Send className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No issuances sent yet</p>
                </CardContent>
              </Card>
            ) : (
              sentPagination.paginatedItems.map((issuance) => (
                <IssuanceCard
                  key={issuance.id}
                  issuance={issuance}
                  type="sent"
                />
              ))
            )}
            {sentIssuances.length > 0 && (
              <PaginationControls
                currentPage={sentPagination.currentPage}
                pageSize={sentPagination.pageSize}
                totalItems={sentPagination.totalItems}
                totalPages={sentPagination.totalPages}
                startIndex={sentPagination.startIndex}
                endIndex={sentPagination.endIndex}
                onPageChange={sentPagination.setCurrentPage}
                onPageSizeChange={sentPagination.setPageSize}
                itemLabel="sent issuances"
                className="mt-3 flex flex-col gap-3 border-t border-border/50 pt-3 sm:flex-row sm:items-center sm:justify-between"
              />
            )}
          </ScrollArea>
        </TabsContent>

        {/* ====== CONFIRMED TAB ====== */}
        <TabsContent value="confirmed" className="mt-4">
          <ScrollArea className="h-[560px] pr-1">
            {isCurrentUserStaff ? (
              staffConfirmedReqs.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center">
                    <CheckCircle2 className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                    <p className="text-muted-foreground">No confirmed requisitions yet</p>
                  </CardContent>
                </Card>
              ) : (
                staffConfirmedPagination.paginatedItems.map((req) => (
                  <RequisitionCard key={req.id} req={req} showConfirmButton={false} />
                ))
              )
            ) : (
              confirmedIssuances.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center">
                    <CheckCircle2 className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                    <p className="text-muted-foreground">No confirmed issuances</p>
                  </CardContent>
                </Card>
              ) : (
                confirmedPagination.paginatedItems.map((issuance) => (
                  <IssuanceCard
                    key={issuance.id}
                    issuance={issuance}
                    type="received"
                  />
                ))
              )
            )}
            {(isCurrentUserStaff ? staffConfirmedReqs.length : confirmedIssuances.length) > 0 && (
              <PaginationControls
                currentPage={isCurrentUserStaff ? staffConfirmedPagination.currentPage : confirmedPagination.currentPage}
                pageSize={isCurrentUserStaff ? staffConfirmedPagination.pageSize : confirmedPagination.pageSize}
                totalItems={isCurrentUserStaff ? staffConfirmedPagination.totalItems : confirmedPagination.totalItems}
                totalPages={isCurrentUserStaff ? staffConfirmedPagination.totalPages : confirmedPagination.totalPages}
                startIndex={isCurrentUserStaff ? staffConfirmedPagination.startIndex : confirmedPagination.startIndex}
                endIndex={isCurrentUserStaff ? staffConfirmedPagination.endIndex : confirmedPagination.endIndex}
                onPageChange={isCurrentUserStaff ? staffConfirmedPagination.setCurrentPage : confirmedPagination.setCurrentPage}
                onPageSizeChange={isCurrentUserStaff ? staffConfirmedPagination.setPageSize : confirmedPagination.setPageSize}
                itemLabel={isCurrentUserStaff ? "confirmed requisitions" : "confirmed issuances"}
                className="mt-3 flex flex-col gap-3 border-t border-border/50 pt-3 sm:flex-row sm:items-center sm:justify-between"
              />
            )}
          </ScrollArea>
        </TabsContent>

        {/* ====== REJECTED TAB ====== */}
        <TabsContent value="rejected" className="mt-4">
          <ScrollArea className="h-[560px] pr-1">
            {rejectedIssuances.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <XCircle className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No rejected issuances</p>
                </CardContent>
              </Card>
            ) : (
              rejectedPagination.paginatedItems.map((issuance) => (
                <IssuanceCard
                  key={issuance.id}
                  issuance={issuance}
                  type="received"
                />
              ))
            )}
            {rejectedIssuances.length > 0 && (
              <PaginationControls
                currentPage={rejectedPagination.currentPage}
                pageSize={rejectedPagination.pageSize}
                totalItems={rejectedPagination.totalItems}
                totalPages={rejectedPagination.totalPages}
                startIndex={rejectedPagination.startIndex}
                endIndex={rejectedPagination.endIndex}
                onPageChange={rejectedPagination.setCurrentPage}
                onPageSizeChange={rejectedPagination.setPageSize}
                itemLabel="rejected issuances"
                className="mt-3 flex flex-col gap-3 border-t border-border/50 pt-3 sm:flex-row sm:items-center sm:justify-between"
              />
            )}
          </ScrollArea>
        </TabsContent>
      </Tabs>

      {/* Staff receipt confirmation modal (requisition-based) */}
      <ConfirmChemicalReceiptModal
        open={confirmReceiptOpen}
        onOpenChange={setConfirmReceiptOpen}
        requisition={confirmReceiptRequisition}
        onConfirmationComplete={() => {
          setConfirmReceiptOpen(false)
          setConfirmReceiptRequisition(null)
          loadPendingConfirmations()
          loadConfirmedIssuances()
        }}
      />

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

      {/* Preparation Guide Dialog */}
      <Dialog open={prepGuideDialogOpen} onOpenChange={setPrepGuideDialogOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Preparation Guide</DialogTitle>
            <DialogDescription>
              {prepGuideChemicalName} - Latest confirmed preparation rates
            </DialogDescription>
          </DialogHeader>

          {prepGuideLoading ? (
            <div className="py-8 text-center text-sm text-muted-foreground">Loading preparation guide...</div>
          ) : prepGuideRows.length === 0 ? (
            <div className="py-8 text-center text-sm text-muted-foreground">
              No confirmed preparation rate found for this chemical yet.
            </div>
          ) : (
            <div className="space-y-3 max-h-[60vh] overflow-y-auto">
              {prepGuideRows.map((rate) => (
                <div key={rate.id} className="rounded-lg border p-3 space-y-2">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm">
                    <p><span className="font-medium">Preparation Rate:</span> {rate.preparation_rate ?? "-"} {rate.rate_unit || ""}</p>
                    <p><span className="font-medium">Concentration:</span> {rate.concentration_percentage != null ? `${rate.concentration_percentage}%` : "-"}</p>
                    <p><span className="font-medium">Dilution Ratio:</span> {rate.dilution_ratio || "-"}</p>
                    <p><span className="font-medium">Application Method:</span> {rate.application_method || "-"}</p>
                    <p><span className="font-medium">Location:</span> {rate.location_name || "-"}</p>
                    <p><span className="font-medium">Confirmed:</span> {rate.confirmed_at ? new Date(rate.confirmed_at).toLocaleString() : "-"}</p>
                  </div>
                  {rate.research_notes && (
                    <div className="text-sm">
                      <span className="font-medium">Research Notes:</span> {rate.research_notes}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setPrepGuideDialogOpen(false)}>Close</Button>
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
