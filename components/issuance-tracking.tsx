"use client"

import { useState, useEffect, useCallback } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/lib/auth"
import { isCentralKeeperRole } from "@/lib/role-utils"
import { formatCurrency } from "@/lib/utils/currency"
import { toast } from "sonner"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Plus, FileText, Package, RotateCcw, Eye, Loader2, X, Maximize2, Minimize2, Pencil, Truck, Download } from "lucide-react"
import { PaginationControls } from "@/components/pagination-controls"
import { DigitalWaybill, type WaybillFormData } from "@/components/digital-waybill"
import { generateChemicalIssuanceVoucherPDF, generateChemicalReceiptPDF, downloadPDF } from "@/lib/pdf-generator"
import { getChemicalRates, formatCurrencyNumber } from "@/lib/chemical-rate-lookup"
import { groupReceiptsByBatch, groupIssuancesByRequisition, groupMaterialReturnsByReturnNumber, getChemicalUnitPriceFromReceipts } from "@/lib/record-grouping-helper"
import { formatDocumentNumber, formatTemporaryDocumentNumber } from "@/lib/document-identifiers"

// ─── Types ───────────────────────────────────────────────────────────────────

interface Chemical {
  id: number
  name: string
  measurement_unit: string
  unit_price?: number
}

interface ChemicalStock {
  chemical_id: number
  unit_price: number
  current_stock: number
  unit_type?: string
  location_id?: number
}

interface Location {
  id: number
  name: string
  region_id?: number
}

interface UserProfile {
  id: number
  full_name: string
}

interface IssuanceRecord {
  id: number
  chemical_id: number
  from_location_id: number
  to_location_id?: number
  issued_by: number
  issued_to: number
  requisition_number: string
  waybill_number?: string
  number_of_units: number
  unit_type: string
  unit_price: number | null
  total_cost: number | null
  issuance_date: string
  purpose: string
  notes: string
  confirmed: boolean
  authorization_status: string
  created_at: string
  is_deactivated: boolean
  chemicals?: { name: string; measurement_unit: string }
}

interface ReceiptRecord {
  id: number
  chemical_id: number
  location_id: number
  supplier_id?: number
  number_of_units: number | null
  total_volume?: number | null
  total_weight?: number | null
  unit_price: number
  batch_number: string
  expiry_date: string
  receipt_date: string
  notes: string
  inspection_status?: string | null
  created_at: string
  chemicals?: { name: string; measurement_unit: string }
  suppliers?: { id: number; name: string }
}

interface MaterialReturnRecord {
  id: number
  return_number: string
  from_location_id: number
  from_user_id: number | null
  return_date: string
  status: string
  receiving_officer_signature: string | null
  officer_in_charge_signature: string | null
  notes: string | null
  created_at: string
  material_return_items?: Array<{
    id: number
    chemical_id: number
    quantity: number
    ledger_folio: string | null
    remarks: string | null
    condition: string | null
    chemicals?: { name: string; measurement_unit: string }
  }>
}

// Voucher row for issuance form
interface VoucherRow {
  chemical_id: number | null
  quantity: number
  unit_type: string
  ledger_folio: string
  rate: number
  amount_cedis: number
  amount_pesewas: number
}

const emptyRow = (): VoucherRow => ({
  chemical_id: null,
  quantity: 0,
  unit_type: "",
  ledger_folio: "",
  rate: 0,
  amount_cedis: 0,
  amount_pesewas: 0,
})

const roundToTwoDecimals = (value: number) => Math.round((Number(value) + Number.EPSILON) * 100) / 100

const getReceiptQuantity = (receipt: Partial<ReceiptRecord> & Record<string, any>) => {
  const quantity = Number(receipt.number_of_units ?? receipt.total_volume ?? receipt.total_weight ?? 0)
  return Number.isFinite(quantity) ? quantity : 0
}

const buildReceiptQuantityColumns = (quantity: number, unitType?: string) => {
  const normalizedQuantity = roundToTwoDecimals(quantity)
  const normalizedUnit = String(unitType || '').trim().toLowerCase()
  const isWeightUnit = normalizedUnit.includes('kg') || normalizedUnit.includes('gram') || normalizedUnit.includes('g')
  const integerFallbackUnits = Math.max(0, Math.round(normalizedQuantity))

  if (!Number.isFinite(normalizedQuantity) || normalizedQuantity <= 0) {
    return {
      number_of_units: 0,
      total_volume: null,
      total_weight: null,
    }
  }

  if (Number.isInteger(normalizedQuantity)) {
    return {
      number_of_units: normalizedQuantity,
      total_volume: null,
      total_weight: null,
    }
  }

  return {
    // Keep NOT NULL integer compatibility while preserving exact decimal quantity below.
    number_of_units: integerFallbackUnits,
    total_volume: isWeightUnit ? null : normalizedQuantity,
    total_weight: isWeightUnit ? normalizedQuantity : null,
  }
}

interface IssuanceTrackingProps {
  readOnly?: boolean
  prePopulateRequisition?: {
    id: number
    requisition_number: string
    officer_name: string
    department: string
    station?: string
    requisition_items: Array<{
      chemical_id: number
      quantity_figures: number
      chemicals?: { id: number; name: string; measurement_unit: string }
    }>
  } | null
  onPrePopulateConsumed?: () => void
}

// ─── Component ───────────────────────────────────────────────────────────────

export function IssuanceTracking({ readOnly = false, prePopulateRequisition = null, onPrePopulateConsumed }: IssuanceTrackingProps) {
  const { user } = useAuth()

  const describeQueryError = (error: unknown): string | null => {
    if (!error) return null
    if (typeof error === "string") return error

    if (typeof error === "object") {
      const err = error as Record<string, any>
      const message = [err.message, err.details, err.hint, err.code].filter(Boolean).join(" | ")
      if (message) return message

      const keys = Object.keys(err)
      if (keys.length === 0) return null

      try {
        return JSON.stringify(err)
      } catch {
        return String(err)
      }
    }

    return String(error)
  }

  const logQueryError = (label: string, error: unknown) => {
    const details = describeQueryError(error)
    if (details) {
      console.error(`[v0] ${label} error: ${details}`)
    }
  }

  // Reference data
  const [chemicals, setChemicals] = useState<Chemical[]>([])
  const [chemicalStocks, setChemicalStocks] = useState<ChemicalStock[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [users, setUsers] = useState<UserProfile[]>([])

  // Records
  const [issuances, setIssuances] = useState<IssuanceRecord[]>([])
  const [receipts, setReceipts] = useState<ReceiptRecord[]>([])
  const [materialReturns, setMaterialReturns] = useState<MaterialReturnRecord[]>([])
  
  // Grouped records for display
  const [groupedReceipts, setGroupedReceipts] = useState<any[]>([])
  const [groupedIssuances, setGroupedIssuances] = useState<any[]>([])
  const [groupedReturns, setGroupedReturns] = useState<any[]>([])

  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  // Pagination state
  const [issuancePage, setIssuancePage] = useState(1)
  const [receiptPage, setReceiptPage] = useState(1)
  const [returnPage, setReturnPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)

  // Dialogs
  const [showIssueDialog, setShowIssueDialog] = useState(false)
  const [issueDialogExpanded, setIssueDialogExpanded] = useState(false)
  const [showReceiptDialog, setShowReceiptDialog] = useState(false)
  const [receiptDialogExpanded, setReceiptDialogExpanded] = useState(false)
  const [showReturnDialog, setShowReturnDialog] = useState(false)
  const [viewRecord, setViewRecord] = useState<IssuanceRecord | null>(null)
  const [editingIssuanceId, setEditingIssuanceId] = useState<number | null>(null)
  const [editingIssuanceIds, setEditingIssuanceIds] = useState<number[]>([])
  const [editingReceiptId, setEditingReceiptId] = useState<number | null>(null)
  const [editingReceiptRowIds, setEditingReceiptRowIds] = useState<number[]>([])

  // ── Issuance form state ──
  const [sivNumber, setSivNumber] = useState("")
  const [issueDate, setIssueDate] = useState(new Date().toISOString().split("T")[0])
  const [department, setDepartment] = useState("")
  const [issueTo, setIssueTo] = useState("")
  const [requisitionNo, setRequisitionNo] = useState("")
  const [isPrePopulated, setIsPrePopulated] = useState(false) // Lock fields when auto-populated from requisition
  const [voucherRows, setVoucherRows] = useState<VoucherRow[]>([emptyRow()])
  const [storekeeperSig, setStorekeeperSig] = useState("")
  const [supervisingSig, setSupervisingSig] = useState("")
  const [receivedBy, setReceivedBy] = useState("")
  const [dateReceived, setDateReceived] = useState("")
  const [fromLocationId, setFromLocationId] = useState<number | null>(null)
  const [toLocationId, setToLocationId] = useState<number | null>(null)
  const [station, setStation] = useState("")
  
  // ── Digital Waybill state (for Regional Store Keeper destinations) ──
  const [showWaybillDialog, setShowWaybillDialog] = useState(false)
  const [isRegionalDestination, setIsRegionalDestination] = useState(false)
  const [pendingWaybillData, setPendingWaybillData] = useState<WaybillFormData | null>(null)
  const [selectedOfficerName, setSelectedOfficerName] = useState("")
  const [selectedOfficerRole, setSelectedOfficerRole] = useState("")
  
  // ── Receipt form state (Store Receipt Voucher) ──
  const [receiptVoucherNo, setReceiptVoucherNo] = useState("")
  const [receiptDate, setReceiptDate] = useState(new Date().toISOString().split("T")[0])
  const [receiptBatchNumber, setReceiptBatchNumber] = useState("")
  const [receiptExpiryDate, setReceiptExpiryDate] = useState("")
  const [receiptSupplierId, setReceiptSupplierId] = useState<number | null>(null)
  const [receiptLocationId, setReceiptLocationId] = useState<number | null>(null)
  const [receiptRows, setReceiptRows] = useState<VoucherRow[]>([emptyRow()])
  const [receiptStorekeeperSig, setReceiptStorekeeperSig] = useState("")
  const [suppliers, setSuppliers] = useState<{ id: number; name: string }[]>([])
  const [receiptRateMap, setReceiptRateMap] = useState<Record<string, number>>({})

  // ── Material Return form state ──
  const [returnDate, setReturnDate] = useState(new Date().toISOString().split("T")[0])
  const [returnFrom, setReturnFrom] = useState("")
  const [returnRows, setReturnRows] = useState<{ chemical_id: number | null; quantity: number; ledger_folio: string; description: string; remarks: string }[]>(
    [{ chemical_id: null, quantity: 0, ledger_folio: "", description: "", remarks: "" }]
  )
  const [receivingOfficer, setReceivingOfficer] = useState("")
  const [officerInCharge, setOfficerInCharge] = useState("")

  // ── Material Return view / edit state ──
  const [viewReturnRecord, setViewReturnRecord] = useState<MaterialReturnRecord | null>(null)
  const [showReturnViewDialog, setShowReturnViewDialog] = useState(false)
  const [editReturnRecord, setEditReturnRecord] = useState<MaterialReturnRecord | null>(null)
  const [showReturnEditDialog, setShowReturnEditDialog] = useState(false)
  const [editReturnStatus, setEditReturnStatus] = useState("")
  const [editReturnNotes, setEditReturnNotes] = useState("")
  const [editReturnReceivingOfficer, setEditReturnReceivingOfficer] = useState("")
  const [editReturnOfficerInCharge, setEditReturnOfficerInCharge] = useState("")
  const [editReturnSaving, setEditReturnSaving] = useState(false)
  const [returnLocationId, setReturnLocationId] = useState<number | null>(null)

  // ── Auto-populate material return officers when dialog opens ──
  useEffect(() => {
    if (showReturnDialog) {
      // Set receiving officer to current user's name
      if (user?.full_name) {
        setReceivingOfficer(user.full_name)
      }

      // Fetch and set officer in charge (Nsawam Store Head)
      const fetchOfficerInCharge = async () => {
        try {
          const supabase = createClient()
          
          // Find Nsawam location dynamically
          const nsawamLocation = locations.find(l => l.name?.includes("Nsawam") || l.name?.includes("Stores"))
          if (!nsawamLocation) return
          
          // Find any store staff at Nsawam location
          const { data: nsawamStaff, error } = await supabase
            .from("qcc_users")
            .select("id, full_name")
            .eq("location_id", nsawamLocation.id)
            .limit(1)

          if (error || !nsawamStaff || nsawamStaff.length === 0) return

          setOfficerInCharge(nsawamStaff[0].full_name || "")
        } catch {
          // Silently fail - user can enter manually
        }
      }

      fetchOfficerInCharge()
    } else {
      // Clear when dialog closes
      setReceivingOfficer("")
      setOfficerInCharge("")
    }
  }, [showReturnDialog, user?.full_name, locations])

  // ── Role / location helpers ──
  const userRole: string = user?.user_roles?.name ?? ""
  const userLocationId: number | null = (user as any)?.location_id ?? null
  const userRegionId: number | null = (user as any)?.region_id ?? null

  const isHOUser = useCallback(() => {
    return userRole === "Admin" || userRole === "Head Office Executive" || isCentralKeeperRole(userRole)
  }, [userRole])

  // Regional & District Store Keepers cannot create receipts
  const canCreateReceipt = useCallback(() => {
    return userRole !== "Regional Store Keeper" && userRole !== "District Store Keeper"
  }, [userRole])

  const isHOCentralKeeper = useCallback(() => {
    return isCentralKeeperRole(userRole)
  }, [userRole])

  const canViewReceiptsTab = useCallback(() => {
    return isHOUser() || isHOCentralKeeper() || canCreateReceipt()
  }, [isHOUser, isHOCentralKeeper, canCreateReceipt])

  // ── Load reference data filtered by user's region/location ──
  const loadReferenceData = useCallback(async () => {
    if (!user) return
    const supabase = createClient()

    // Chemicals - get measurement_unit from chemicals table
    const chemRes = await supabase
      .from("chemicals")
      .select("id, name, measurement_unit")
      .eq("active", true)
      .order("name")

    // Chemical stock - get only unit_price and current_stock (no unit_type here)
    let stockQuery = supabase
      .from("chemical_stock")
      .select("chemical_id, unit_price, current_stock, location_id")
    
    // HO users see all locations' stock; others see only their location
    if (!isHOUser() && userLocationId) {
      stockQuery = stockQuery.eq("location_id", userLocationId)
    }
    const stockRes = await stockQuery

    // Suppliers
    const suppRes = await supabase
      .from("suppliers")
      .select("id, name")
      .eq("active", true)
      .eq("is_deactivated", false)
      .order("name")

    // Locations: HO users see all; others see only their region's locations
    let locQuery = supabase.from("qcc_locations").select("id, name, region_id").eq("active", true).order("name")
    if (!isHOUser() && userRegionId) {
      locQuery = locQuery.eq("region_id", userRegionId)
    }
    const locRes = await locQuery

// Users: HO Central SK sees Regional Store Keepers + HO staff only.
  // Regional SK sees region users; District SK sees location users.
  // Include user_roles and qcc_locations to filter by role and location type.
  let userQuery = supabase
    .from("qcc_users")
    .select("id, full_name, location_id, user_roles(name), qcc_locations(name, type)")
    .eq("status", "active")
    .order("full_name")

    if (isCentralKeeperRole(userRole)) {
      // Only show Regional Store Keepers and Head Office staff (any HO role)
      // We filter client-side after fetch since Supabase can't OR across joined tables easily
    } else if (!isHOUser()) {
      if (userRole === "Regional Store Keeper" && userRegionId) {
        userQuery = userQuery.eq("region_id", userRegionId)
      } else if (userLocationId) {
        userQuery = userQuery.eq("location_id", userLocationId)
      }
    }
    const userRes = await userQuery

    // Latest non-zero unit rates from chemical_receipts (fallback when stock rate is 0)
    let receiptRatesQuery = supabase
      .from("chemical_receipts")
      .select("chemical_id, location_id, unit_price, receipt_date, created_at")
      .eq("is_deactivated", false)
      .gt("unit_price", 0)
      .order("receipt_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(1000)

    if (!isHOUser() && userLocationId) {
      receiptRatesQuery = receiptRatesQuery.eq("location_id", userLocationId)
    }
    const receiptRatesRes = await receiptRatesQuery

    // For HO Central-equivalent roles (including Nsawam Stores Keeper):
    // issue only to Regional Store Keeper and Head Office Staff.
    let filteredUsers = userRes.data || []
    if (isCentralKeeperRole(userRole)) {
      filteredUsers = filteredUsers.filter((u: any) => {
        const roleName = u.user_roles?.name || ""
        const isRegionalSK = roleName === "Regional Store Keeper"
        const isHOStaff = roleName === "Head Office Staff"
        return isRegionalSK || isHOStaff
      })
    }

    if (chemRes.data) setChemicals(chemRes.data)
    if (stockRes.data) {
      setChemicalStocks(stockRes.data as any)
    }
    if (suppRes.data) setSuppliers(suppRes.data as any)
    if (locRes.data) setLocations(locRes.data as any)
    setUsers(filteredUsers as any)

    if (receiptRatesRes.data) {
      const map: Record<string, number> = {}
      for (const rec of receiptRatesRes.data as any[]) {
        const chemId = Number(rec.chemical_id)
        const locId = Number(rec.location_id)
        const rate = Number(rec.unit_price || 0)
        if (!chemId || !locId || rate <= 0) continue

        const byLocationKey = `${chemId}:${locId}`
        const fallbackKey = `${chemId}:any`

        // Query is newest-first, so keep first seen as latest value.
        if (map[byLocationKey] == null) map[byLocationKey] = rate
        if (map[fallbackKey] == null) map[fallbackKey] = rate
      }
      setReceiptRateMap(map)
    }
  }, [user, isHOUser, userRole, userLocationId, userRegionId])

  // ── Auto-set from-location to logged-in user's location (only when dialogs are closed) ──
  useEffect(() => {
    if (userLocationId && !fromLocationId) {
      setFromLocationId(userLocationId)
    }
    // Only default receiptLocationId to user's location when not actively editing a receipt
    if (userLocationId && !receiptLocationId && !showReceiptDialog) {
      setReceiptLocationId(userLocationId)
    }
    if (userLocationId && !returnLocationId) {
      setReturnLocationId(userLocationId)
    }
  }, [userLocationId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-fill receipt identity fields for new receipts.
  useEffect(() => {
    if (!showReceiptDialog || editingReceiptId) return
    const today = new Date().toISOString().split('T')[0]
    setReceiptDate(today)
    setReceiptStorekeeperSig((user?.full_name || (user as any)?.name || '').trim())
    setReceiptVoucherNo('Auto-generated')
    setReceiptBatchNumber('Auto-generated')
  }, [showReceiptDialog, editingReceiptId, user?.full_name, user])

  // ── Load records filtered by location ──
  const loadRecords = useCallback(async () => {
    const supabase = createClient()
    setLoading(true)
    try {
      // Build base queries
      let issuanceQuery = supabase
        .from("chemical_issuances")
        .select("id, chemical_id, from_location_id, to_location_id, issued_by, issued_to, requisition_number, waybill_number, number_of_units, unit_type, unit_price, total_cost, issuance_date, purpose, notes, confirmed, authorization_status, created_at, chemicals(name, measurement_unit), from_qcc_locations:from_location_id(name), to_qcc_locations:to_location_id(name)")
        .eq("is_deactivated", false)
        .order("created_at", { ascending: false })
        .limit(100)

      // Also fetch from store_issue_vouchers_new (new voucher flow)
      let sivQuery = supabase
        .from("store_issue_vouchers_new")
        .select(`
          id, voucher_number, requisition_id, location_id, issued_by,
          issue_to, station, department, stock_deducted, issued_at, created_at,
          from_qcc_locations:location_id(name)
        `)
        .order("created_at", { ascending: false })
        .limit(100)

      let receiptQuery = supabase
        .from("chemical_receipts")
        .select("id, chemical_id, location_id, supplier_id, number_of_units, total_volume, total_weight, unit_price, batch_number, expiry_date, receipt_date, notes, created_at, chemicals(name, measurement_unit), suppliers(id, name)")
        .order("created_at", { ascending: false })
        .limit(100)

      let returnQuery = supabase
        .from("material_returns")
        .select("id, return_number, from_location_id, from_user_id, return_date, status, receiving_officer_signature, officer_in_charge_signature, notes, created_at, material_return_items(id, chemical_id, quantity, ledger_folio, remarks, condition, chemicals(name, measurement_unit))")
        .order("created_at", { ascending: false })
        .limit(100)

      // Non-HO users see only issuances FROM their location (they issued) OR TO their location (they received)
      if (!isHOUser() && userLocationId) {
        issuanceQuery = issuanceQuery.or(`from_location_id.eq.${userLocationId},to_location_id.eq.${userLocationId}`)
        sivQuery = sivQuery.eq("location_id", userLocationId)
        receiptQuery = receiptQuery.eq("location_id", userLocationId)
        returnQuery = returnQuery.eq("from_location_id", userLocationId)
      }

      const [issuanceRes, sivRes, receiptRes, returnRes] = await Promise.all([
        issuanceQuery, sivQuery, receiptQuery, returnQuery
      ])

      // Fetch SIV items in a separate query to avoid schema-cache FK issues on nested joins.
      let sivItems: any[] = []
      let sivItemsError: any = null
      const sivIds = (sivRes.data || []).map((v: any) => v.id).filter(Boolean)

      if (sivIds.length > 0) {
        const byVoucherIdRes = await supabase
          .from("store_issue_voucher_items")
          .select("id, chemical_id, qty_issued, unit, voucher_id, chemicals:chemical_id(name, measurement_unit)")
          .in("voucher_id", sivIds)

        if (byVoucherIdRes.error) {
          // Fallback for schemas that use siv_id instead of voucher_id.
          const bySivIdRes = await supabase
            .from("store_issue_voucher_items")
            .select("id, chemical_id, qty_issued, unit, siv_id, chemicals:chemical_id(name, measurement_unit)")
            .in("siv_id", sivIds)

          sivItems = bySivIdRes.data || []
          sivItemsError = bySivIdRes.error
        } else {
          sivItems = byVoucherIdRes.data || []
        }
      }

      console.log('[v0] issuanceRes data:', issuanceRes.data?.length || 0, 'items', issuanceRes.data)
      console.log('[v0] sivRes data:', sivRes.data?.length || 0, 'items')
      logQueryError("issuance", issuanceRes.error)
      logQueryError("siv", sivRes.error)
      logQueryError("siv_items", sivItemsError)
      logQueryError("receipt", receiptRes.error)
      logQueryError("material_returns", returnRes.error)

      // Map store_issue_vouchers_new rows to IssuanceRecord shape so they appear in the same list.
      // Each voucher may have multiple items — expand one synthetic record per item.
      const sivRecords: IssuanceRecord[] = []
      const itemsByVoucher = new Map<number, any[]>()
      for (const item of sivItems) {
        const parentId = Number((item as any).voucher_id ?? (item as any).siv_id)
        if (!parentId) continue
        if (!itemsByVoucher.has(parentId)) itemsByVoucher.set(parentId, [])
        itemsByVoucher.get(parentId)!.push(item)
      }

      for (const v of (sivRes.data ?? [])) {
        const items: any[] = itemsByVoucher.get(Number((v as any).id)) ?? []
        if (items.length === 0) {
          // Voucher with no items — still show it as a placeholder row
          sivRecords.push({
            id: v.id * -1, // negative to avoid clash with chemical_issuances ids
            chemical_id: null,
            from_location_id: (v as any).location_id,
            to_location_id: (v as any).issue_to,
            issued_by: (v as any).issued_by,
            issued_to: null,
            requisition_number: (v as any).requisition_id ? `REQ-${(v as any).requisition_id}` : null,
            waybill_number: (v as any).voucher_number,
            number_of_units: 0,
            unit_type: "",
            unit_price: 0,
            total_cost: 0,
            issuance_date: (v as any).issued_at?.split("T")[0] ?? (v as any).created_at?.split("T")[0],
            purpose: null,
            notes: null,
            confirmed: (v as any).stock_deducted ?? true,
            authorization_status: "approved",
            created_at: (v as any).created_at,
            chemicals: null,
            from_qcc_locations: (v as any).from_qcc_locations,
            to_qcc_locations: { name: (v as any).issue_to || (v as any).station || "Unknown destination" },
          } as any)
        } else {
          for (const item of items) {
            sivRecords.push({
              id: item.id * -1,
              chemical_id: item.chemical_id,
              from_location_id: (v as any).location_id,
              to_location_id: (v as any).issue_to,
              issued_by: (v as any).issued_by,
              issued_to: null,
              requisition_number: (v as any).requisition_id ? `REQ-${(v as any).requisition_id}` : null,
              waybill_number: (v as any).voucher_number,
              number_of_units: item.qty_issued ?? 0,
              unit_type: item.unit ?? (item.chemicals as any)?.measurement_unit ?? "",
              unit_price: 0,
              total_cost: 0,
              issuance_date: (v as any).issued_at?.split("T")[0] ?? (v as any).created_at?.split("T")[0],
              purpose: null,
              notes: null,
              confirmed: (v as any).stock_deducted ?? true,
              authorization_status: "approved",
              created_at: (v as any).created_at,
              chemicals: item.chemicals ?? null,
              from_qcc_locations: (v as any).from_qcc_locations,
              to_qcc_locations: { name: (v as any).issue_to || (v as any).station || "Unknown destination" },
            } as any)
          }
        }
      }

      // Merge both sources, newest first
      const allIssuances = [
        ...(issuanceRes.data as IssuanceRecord[] ?? []),
        ...sivRecords,
      ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

      const isRegionalStoreKeeperUser = userRole === "Regional Store Keeper" || userRole === "Regional Storekeeper"
      let scopedIssuances = allIssuances

      if (isRegionalStoreKeeperUser) {
        if (!userLocationId) {
          scopedIssuances = []
        } else {
          scopedIssuances = allIssuances.filter((row: any) => {
            const fromLocationId = Number(row?.from_location_id || 0)
            const toLocationId = Number(row?.to_location_id || 0)
            return fromLocationId === Number(userLocationId) || toLocationId === Number(userLocationId)
          })
        }
      }

      console.log('[v0] Total issuances to display:', scopedIssuances.length, scopedIssuances)
      setIssuances(scopedIssuances)
      setReceipts((receiptRes.data as ReceiptRecord[]) ?? [])
      setMaterialReturns((returnRes.data as MaterialReturnRecord[]) ?? [])
    } finally {
      setLoading(false)
    }
  }, [userLocationId, userRole])

  useEffect(() => {
    loadReferenceData()
    loadRecords()
  }, [loadReferenceData, loadRecords])

  useEffect(() => {
    if (!showIssueDialog || isPrePopulated) return
    if (!sivNumber) setSivNumber(formatTemporaryDocumentNumber('SIV'))
    if (!requisitionNo) setRequisitionNo(formatTemporaryDocumentNumber('REQ'))
  }, [showIssueDialog, isPrePopulated, sivNumber, requisitionNo])

  useEffect(() => {
    if (!showIssueDialog) return

    const issuerName = String(user?.full_name || (user as any)?.name || '').trim()
    if (issuerName && !storekeeperSig) {
      setStorekeeperSig(issuerName)
    }

    if (!dateReceived) {
      setDateReceived(issueDate || new Date().toISOString().split('T')[0])
    }
  }, [showIssueDialog, user, user?.full_name, storekeeperSig, dateReceived, issueDate])

  // Group records by batch/requisition number whenever data changes
  useEffect(() => {
    const groupData = async () => {
      try {
        const grouped = await groupReceiptsByBatch(receipts)
        setGroupedReceipts(grouped)
      } catch (err) {
        console.error("[v0] Error grouping receipts:", err)
        setGroupedReceipts([])
      }
    }
    groupData()
  }, [receipts])

  useEffect(() => {
    const grouped = groupIssuancesByRequisition(issuances)
    setGroupedIssuances(grouped)
  }, [issuances])

  useEffect(() => {
    const grouped = groupMaterialReturnsByReturnNumber(materialReturns)
    setGroupedReturns(grouped)
  }, [materialReturns])

  // ── Auto-populate form from prePopulateRequisition ──
  useEffect(() => {
    if (prePopulateRequisition && chemicals.length > 0) {
      // Set basic fields
      setRequisitionNo(prePopulateRequisition.requisition_number)
      setDepartment(prePopulateRequisition.department || "")
      setStation(prePopulateRequisition.station || prePopulateRequisition.department || "")
      
      // Pre-fill voucher rows from requisition items
      const filledRows = prePopulateRequisition.requisition_items.map((item: any) => {
        // Get chemical_id from item.chemical_id or from nested item.chemical.id or item.chemicals.id
        const chemicalId = item.chemical_id || item.chemical?.id || item.chemicals?.id
        const relevantStocks = chemicalStocks.filter(s => s.chemical_id === chemicalId)
        const stockInfo = relevantStocks.find(s => s.location_id === userLocationId) || relevantStocks[0]
        const fallbackRate = getLatestReceiptRateForChemical(chemicalId, userLocationId)
        const chemical = chemicals.find(c => c.id === chemicalId)
        return {
          chemical_id: chemicalId,
          quantity: item.quantity_figures,
          unit_type: chemical?.measurement_unit || item.chemical?.measurement_unit || item.chemicals?.measurement_unit || "units",
          rate: (stockInfo?.unit_price && stockInfo.unit_price > 0) ? stockInfo.unit_price : fallbackRate,
          ledger_folio: item.ledger_folio || "",
        }
      })
      
      // Add empty rows if less than 3
      while (filledRows.length < 3) {
        filledRows.push(emptyRow())
      }
      
      setVoucherRows(filledRows)
      setIsPrePopulated(true) // Lock department, requisition no, quantities
      
      // Open the issue dialog
      setShowIssueDialog(true)
      
      // Notify parent to clear the prop
      if (onPrePopulateConsumed) {
        onPrePopulateConsumed()
      }
    }
  }, [prePopulateRequisition, chemicals, onPrePopulateConsumed, receiptRateMap, userLocationId])

  // ── Auto-populate rate when chemical selected in voucher row ──
  const getStockForChemical = (chemId: number): ChemicalStock | undefined => {
    // Get stock for user's current location first, then fall back to any available stock
    let relevantStocks = chemicalStocks.filter((s) => s.chemical_id === chemId)
    if (!isHOUser() && userLocationId) {
      // For non-HO users: try to get from their location first
      const locStock = relevantStocks.find(s => s.location_id === userLocationId)
      if (locStock) return locStock
    }
    // Fall back to first available stock
    return relevantStocks[0]
  }

  const getLatestReceiptRateForChemical = (chemId: number, locationId?: number | null) => {
    if (!chemId) return 0

    if (locationId) {
      const byLocation = receiptRateMap[`${chemId}:${locationId}`]
      if (byLocation != null && byLocation > 0) return byLocation
    }

    const fallback = receiptRateMap[`${chemId}:any`]
    return fallback != null && fallback > 0 ? fallback : 0
  }

  const getAvailableChemicals = () => {
    return chemicals
      .filter(c => {
        // For non-HO users: show only their location's stock; for HO users: show all
        let relevantStocks = chemicalStocks.filter(s => s.chemical_id === c.id)
        if (!isHOUser() && userLocationId) {
          relevantStocks = relevantStocks.filter(s => s.location_id === userLocationId)
        }
        const totalStock = relevantStocks.reduce((sum, s) => sum + (s.current_stock ?? 0), 0)
        return totalStock > 0
      })
      .sort((a, b) => a.name.localeCompare(b.name))
  }

  const getChemicalQuantity = (chemicalId: number) => {
    // For non-HO users: show only their location's stock; for HO users: aggregate all
    let relevantStocks = chemicalStocks.filter(s => s.chemical_id === chemicalId)
    if (!isHOUser() && userLocationId) {
      relevantStocks = relevantStocks.filter(s => s.location_id === userLocationId)
    }
    const quantity = relevantStocks.reduce((sum, s) => sum + (s.current_stock ?? 0), 0)
    return quantity
  }

  const updateVoucherRow = (rows: VoucherRow[], setRows: (r: VoucherRow[]) => void, index: number, field: keyof VoucherRow, value: any) => {
    const updated = rows.map((row, i) => {
      if (i !== index) return row
      const newRow = { ...row, [field]: value }
      // Auto-populate rate and unit_type from stock/chemical when chemical selected
      if (field === "chemical_id" && value) {
        const selectedChemicalId = Number(value)
        const stock = getStockForChemical(selectedChemicalId)
        const chemical = chemicals.find(c => c.id === selectedChemicalId)
        const selectedLocationId = fromLocationId ?? userLocationId
        const fallbackRate = getLatestReceiptRateForChemical(selectedChemicalId, selectedLocationId)

        if (stock && Number(stock.unit_price || 0) > 0) {
          newRow.rate = Number(stock.unit_price)
        } else {
          newRow.rate = fallbackRate
        }
        if (chemical) {
          newRow.unit_type = chemical.measurement_unit ?? ""
        }
      }
      // Recompute amount
      const rate = field === "rate" ? Number(value) : newRow.rate
      const qty = field === "quantity" ? Number(value) : newRow.quantity
      const total = rate * qty
      newRow.amount_cedis = Math.floor(total)
      newRow.amount_pesewas = Math.round((total - Math.floor(total)) * 100)
      return newRow
    })
    setRows(updated)
  }

  const totalCedis = (rows: VoucherRow[]) => rows.reduce((s, r) => s + (r.amount_cedis || 0), 0)
  const totalPesewas = (rows: VoucherRow[]) => rows.reduce((s, r) => s + (r.amount_pesewas || 0), 0)
  const grandTotal = (rows: VoucherRow[]) => {
    const c = totalCedis(rows)
    const p = totalPesewas(rows)
    const extra = Math.floor(p / 100)
    return { cedis: c + extra, pesewas: p % 100 }
  }

  // ── Submit Store Issue Voucher ──
  const submitIssuance = async (waybillData?: WaybillFormData) => {
    const activeRows = voucherRows.filter((r) => r.chemical_id && r.quantity > 0)
    if (!activeRows.length) { toast.error("Add at least one article"); return }
    if (!fromLocationId) { toast.error("Select issuing location"); return }
    if (!requisitionNo || requisitionNo.trim() === "") { toast.error("Requisition No. is mandatory"); return }
    if (!issueTo) { toast.error("Select an officer to issue to"); return }
    
    // If destination is a Regional Store Keeper and no waybill data, show waybill dialog
    if (isRegionalDestination && !waybillData && !pendingWaybillData) {
      setShowWaybillDialog(true)
      return
    }
    
    // Use provided waybill data or pending data
    const finalWaybillData = waybillData || pendingWaybillData

    setSubmitting(true)
    const supabase = createClient()
    const gt = grandTotal(voucherRows)
    const totalCost = gt.cedis + gt.pesewas / 100

    try {
      if (editingIssuanceId) {
        const targetIds = editingIssuanceIds.length > 0
          ? editingIssuanceIds
          : [editingIssuanceId]

        const baseRecord = issuances.find((r) => r.id === targetIds[0])
        const notesText = finalWaybillData
          ? `Vehicle: ${finalWaybillData.vehicleNumber}. Driver: ${finalWaybillData.driverName}. Transported by: ${finalWaybillData.transportedBy}. Station: ${station}. Storekeeper: ${storekeeperSig}. Supervising: ${supervisingSig}. Received by: ${receivedBy}.`
          : `Station: ${station}. Storekeeper: ${storekeeperSig}. Supervising: ${supervisingSig}. Received by: ${receivedBy}.`

        // 1) Update existing rows up to the number of active form rows.
        const updateCount = Math.min(targetIds.length, activeRows.length)
        for (let i = 0; i < updateCount; i += 1) {
          const row = activeRows[i]
          const id = targetIds[i]
          const { error: updateError } = await supabase
            .from("chemical_issuances")
            .update({
              chemical_id: row.chemical_id,
              from_location_id: fromLocationId,
              to_location_id: toLocationId,
              issued_to: Number(issueTo) || null,
              requisition_number: requisitionNo,
              waybill_number: finalWaybillData?.qcSerialNo || sivNumber,
              number_of_units: row.quantity,
              unit_type: row.unit_type,
              unit_price: row.rate,
              total_cost: row.rate * row.quantity,
              issuance_date: issueDate,
              confirmed: (baseRecord as any)?.confirmed ?? false,
              purpose: department,
              notes: notesText,
              is_deactivated: false,
            })
            .eq("id", id)

          if (updateError) throw updateError
        }

        // 2) Soft-deactivate extra old rows if form now has fewer rows.
        const idsToDeactivate = targetIds.slice(updateCount)
        if (idsToDeactivate.length > 0) {
          const { error: deactivateError } = await supabase
            .from("chemical_issuances")
            .update({ is_deactivated: true })
            .in("id", idsToDeactivate)

          if (deactivateError) throw deactivateError
        }

        // 3) Insert extra new rows if form now has more rows.
        const rowsToInsert = activeRows.slice(updateCount)
        if (rowsToInsert.length > 0) {
          const inserts = rowsToInsert.map((row) => ({
            chemical_id: row.chemical_id,
            from_location_id: fromLocationId,
            to_location_id: toLocationId,
            issued_by: baseRecord?.issued_by || user?.id,
            issued_to: Number(issueTo) || null,
            requisition_number: requisitionNo,
            waybill_number: finalWaybillData?.qcSerialNo || sivNumber,
            number_of_units: row.quantity,
            unit_type: row.unit_type,
            unit_price: row.rate,
            total_cost: row.rate * row.quantity,
            issuance_date: issueDate,
            confirmed: false,
            purpose: department,
            notes: notesText,
            is_deactivated: false,
          }))

          const { error: insertError } = await supabase
            .from("chemical_issuances")
            .insert(inserts)

          if (insertError) throw insertError
        }

        toast.success("Store Issue Voucher updated successfully")
        setEditingIssuanceId(null)
        setEditingIssuanceIds([])
        setShowIssueDialog(false)
        resetIssueForm()
        await loadRecords()
        return
      }

      // Insert one issuance per row (linked by waybill/requisition)
      const inserts = activeRows.map((r) => ({
        chemical_id: r.chemical_id,
        from_location_id: fromLocationId,  // Always the user's location
        to_location_id: toLocationId,      // Auto-populated from selected officer's location
        issued_by: user?.id,
        issued_to: Number(issueTo) || null,
        requisition_number: requisitionNo, // Now mandatory
        waybill_number: finalWaybillData?.qcSerialNo || sivNumber,
        number_of_units: r.quantity,
        unit_type: r.unit_type,
        unit_price: r.rate,
        total_cost: r.rate * r.quantity,
        issuance_date: issueDate,
        confirmed: false,
        purpose: department,
        notes: finalWaybillData 
          ? `Vehicle: ${finalWaybillData.vehicleNumber}. Driver: ${finalWaybillData.driverName}. Transported by: ${finalWaybillData.transportedBy}. Station: ${station}. Storekeeper: ${storekeeperSig}. Supervising: ${supervisingSig}. Received by: ${receivedBy}.`
          : `Station: ${station}. Storekeeper: ${storekeeperSig}. Supervising: ${supervisingSig}. Received by: ${receivedBy}.`,
        is_deactivated: false,
      }))

      const { error } = await supabase.from("chemical_issuances").insert(inserts)
      if (error) throw error

      toast.success("Store Issue Voucher saved successfully")
      setShowIssueDialog(false)
      resetIssueForm()
      loadRecords()
    } catch (err: any) {
      toast.error(err.message || "Failed to save issuance")
    } finally {
      setSubmitting(false)
    }
  }

const resetIssueForm = () => {
setSivNumber(formatTemporaryDocumentNumber('SIV')); setDepartment(""); setIssueTo(""); setRequisitionNo(formatTemporaryDocumentNumber('REQ'))
setStorekeeperSig(String(user?.full_name || (user as any)?.name || "").trim()); setSupervisingSig(""); setReceivedBy(""); setDateReceived(new Date().toISOString().split("T")[0])
setStation(""); setFromLocationId(null); setToLocationId(null)
setEditingIssuanceId(null)
setEditingIssuanceIds([])
setIsPrePopulated(false) // Unlock fields when form is reset
setVoucherRows([emptyRow()])
    setIssueDate(new Date().toISOString().split("T")[0])
    // Reset waybill state
    setPendingWaybillData(null)
    setIsRegionalDestination(false)
    setSelectedOfficerName("")
    setSelectedOfficerRole("")
  }

  // ── Submit Store Receipt Voucher ──
  const submitReceipt = async () => {
    // Immediate feedback to user that button was clicked
    toast.info("Processing receipt...")
    
    const activeRows = receiptRows.filter((r) => r.chemical_id && r.quantity > 0)
    
    if (!activeRows.length) { 
      toast.error("Add at least one item with a chemical selected and quantity > 0")
      return 
    }
    if (!receiptLocationId) { 
      toast.error("Select receiving location")
      return 
    }
    if (!receiptSupplierId) { 
      toast.error("Select a supplier")
      return 
    }
    if (!receiptExpiryDate) {
      toast.error("Select expiry date")
      return
    }
    setSubmitting(true)
    const supabase = createClient()

    const addToDeltaMap = (map: Map<string, { locationId: number; chemicalId: number; delta: number }>, locationId: number, chemicalId: number, delta: number) => {
      if (!locationId || !chemicalId || !Number.isFinite(delta) || delta === 0) return
      const key = `${locationId}:${chemicalId}`
      const current = map.get(key)
      if (current) {
        current.delta += delta
        map.set(key, current)
      } else {
        map.set(key, { locationId, chemicalId, delta })
      }
    }

    const applyStockDeltas = async (deltaMap: Map<string, { locationId: number; chemicalId: number; delta: number }>) => {
      const deltas = Array.from(deltaMap.values()).filter((item) => Number.isFinite(item.delta) && item.delta !== 0)
      if (deltas.length === 0) return

      const locationIds = Array.from(new Set(deltas.map((d) => d.locationId)))
      const chemicalIds = Array.from(new Set(deltas.map((d) => d.chemicalId)))

      const { data: existingStocks, error: existingStocksError } = await supabase
        .from("chemical_stock")
        .select("id, location_id, chemical_id, current_stock, reserved_stock")
        .in("location_id", locationIds)
        .in("chemical_id", chemicalIds)

      if (existingStocksError) {
        throw existingStocksError
      }

      const existingMap = new Map(
        (existingStocks || []).map((stock: any) => [`${stock.location_id}:${stock.chemical_id}`, stock])
      )

      const nowIso = new Date().toISOString()
      const stockOps: Promise<any>[] = []

      for (const deltaRow of deltas) {
        const key = `${deltaRow.locationId}:${deltaRow.chemicalId}`
        const existing = existingMap.get(key)
        if (existing) {
          const newStock = Math.max(0, Number(existing.current_stock || 0) + deltaRow.delta)
          stockOps.push(
            supabase
              .from("chemical_stock")
              .update({
                current_stock: Number(newStock.toFixed(2)),
                last_updated: nowIso,
              })
              .eq("id", existing.id)
          )
        } else if (deltaRow.delta > 0) {
          stockOps.push(
            supabase
              .from("chemical_stock")
              .insert({
                chemical_id: deltaRow.chemicalId,
                location_id: deltaRow.locationId,
                current_stock: Number(deltaRow.delta.toFixed(2)),
                reserved_stock: 0,
                last_updated: nowIso,
              })
          )
        }
      }

      if (stockOps.length > 0) {
        const results = await Promise.allSettled(stockOps)
        const failed = results.find((result) => result.status === "rejected") as PromiseRejectedResult | undefined
        if (failed) {
          throw failed.reason
        }
      }
    }

    try {
      // Use user from useAuth hook that's already loaded
      if (!user?.id) {
        throw new Error("User session not available. Please refresh and try again.")
      }

      const storekeeperName = String(user.full_name || (user as any).name || receiptStorekeeperSig || 'System User').trim()
      const transactionDate = receiptDate || new Date().toISOString().split('T')[0]

      if (editingReceiptId) {
        // ── UPDATE existing receipt - now support multiple items ──
        console.log('[v0] Updating receipt', editingReceiptId, 'with', activeRows.length, 'items')
        const stableBatchNumber = (receiptBatchNumber || '').trim()
        if (!stableBatchNumber || stableBatchNumber === 'Auto-generated') {
          throw new Error('Existing receipt is missing batch number; cannot update safely.')
        }

        const existingRowIds = editingReceiptRowIds.filter((id) => Number.isFinite(id) && id > 0)
        if (existingRowIds.length === 0) {
          throw new Error('Missing existing receipt row IDs; cannot update safely.')
        }

        const { data: existingRows, error: existingRowsError } = await supabase
          .from("chemical_receipts")
          .select("id, location_id, chemical_id, number_of_units, total_volume, total_weight")
          .in("id", existingRowIds)

        if (existingRowsError) {
          throw existingRowsError
        }

        const updates = activeRows.map((r) => ({
          chemical_id: r.chemical_id,
          location_id: receiptLocationId,
          supplier_id: receiptSupplierId,
          ...buildReceiptQuantityColumns(r.quantity, r.unit_type),
          unit_price: r.rate,
          batch_number: stableBatchNumber,
          expiry_date: receiptExpiryDate,
          receipt_date: transactionDate,
          notes: `Voucher: ${receiptVoucherNo}. Batch: ${stableBatchNumber}. Storekeeper: ${storekeeperName}.`,
          is_deactivated: false,
          received_by: user.id,
        }))

        const rowsToUpdate = Math.min(existingRowIds.length, updates.length)
        for (let i = 0; i < rowsToUpdate; i++) {
          const { error: updateError } = await supabase
            .from("chemical_receipts")
            .update(updates[i])
            .eq("id", existingRowIds[i])

          if (updateError) {
            console.error('[v0] Error updating receipt row:', existingRowIds[i], updateError)
            throw updateError
          }
        }

        if (updates.length > existingRowIds.length) {
          const extraRows = updates.slice(existingRowIds.length)
          const { error: insertExtrasError } = await supabase.from("chemical_receipts").insert(extraRows)
          if (insertExtrasError) {
            console.error('[v0] Error inserting extra receipt rows:', insertExtrasError)
            throw insertExtrasError
          }
        }

        if (existingRowIds.length > updates.length) {
          const deleteIds = existingRowIds.slice(updates.length)
          const { error: deleteExtrasError } = await supabase
            .from("chemical_receipts")
            .delete()
            .in("id", deleteIds)

          if (deleteExtrasError) {
            console.error('[v0] Error deleting removed receipt rows:', deleteExtrasError)
            throw deleteExtrasError
          }
        }

        // Keep chemical_stock in sync after receipt edits (including moved location, added/removed rows, and quantity changes).
        const stockDeltaMap = new Map<string, { locationId: number; chemicalId: number; delta: number }>()

        for (const row of existingRows || []) {
          const oldQty = getReceiptQuantity(row as any)
          addToDeltaMap(stockDeltaMap, Number((row as any).location_id || 0), Number((row as any).chemical_id || 0), -oldQty)
        }

        for (const row of updates) {
          const newQty = getReceiptQuantity(row as any)
          addToDeltaMap(stockDeltaMap, Number((row as any).location_id || 0), Number((row as any).chemical_id || 0), newQty)
        }

        await applyStockDeltas(stockDeltaMap)

        console.log('[v0] Saving receipt updates:', updates.map(u => ({
          chemical_id: u.chemical_id,
          qty: getReceiptQuantity(u as any),
          unit_price: u.unit_price
        })))
        
        console.log('[v0] Receipt updated successfully with all items')
        toast.success(`Receipt updated successfully with ${activeRows.length} item${activeRows.length !== 1 ? 's' : ''}`)
        setEditingReceiptId(null)
        setEditingReceiptRowIds([])
      } else {
        // ── INSERT new receipts ──
        const provisionalVoucher = formatTemporaryDocumentNumber('SRV')
        const provisionalBatch = formatTemporaryDocumentNumber('BAT')

        const inserts = activeRows.map((r) => ({
          chemical_id: r.chemical_id,
          location_id: receiptLocationId,
          supplier_id: receiptSupplierId,
          ...buildReceiptQuantityColumns(r.quantity, r.unit_type),
          unit_price: r.rate,
          batch_number: provisionalBatch,
          expiry_date: receiptExpiryDate,
          receipt_date: transactionDate,
          notes: `Voucher: ${provisionalVoucher}. Batch: ${provisionalBatch}. Storekeeper: ${storekeeperName}.`,
          is_deactivated: false,
          received_by: user.id,
        }))

        const { data: insertedRows, error } = await supabase
          .from("chemical_receipts")
          .insert(inserts)
          .select('id')

        if (error) {
          console.error('[v0] Supabase insert error:', error)
          console.error('[v0] Error code:', error.code)
          console.error('[v0] Tried to insert:', inserts)
          throw error
        }

        if (!insertedRows || insertedRows.length === 0) {
          throw new Error('Failed to create receipt rows')
        }

        const receiptSequence = Math.min(...insertedRows.map((row: any) => Number(row.id)).filter((id: number) => Number.isFinite(id)))
        const finalVoucherNumber = formatDocumentNumber('SRV', receiptSequence)
        const finalBatchNumber = formatDocumentNumber('BAT', receiptSequence)

        const { error: updateNumbersError } = await supabase
          .from('chemical_receipts')
          .update({
            batch_number: finalBatchNumber,
            notes: `Voucher: ${finalVoucherNumber}. Batch: ${finalBatchNumber}. Storekeeper: ${storekeeperName}.`,
          })
          .in('id', insertedRows.map((row: any) => row.id))

        if (updateNumbersError) {
          throw updateNumbersError
        }

        // Keep chemical_stock in sync for new receipts.
        const stockDeltaMap = new Map<string, { locationId: number; chemicalId: number; delta: number }>()
        for (const row of activeRows) {
          addToDeltaMap(stockDeltaMap, Number(receiptLocationId || 0), Number(row.chemical_id || 0), Number(row.quantity || 0))
        }
        await applyStockDeltas(stockDeltaMap)

        // Also create transaction records for audit trail
        const transactionInserts = activeRows.map((r) => ({
          chemical_id: r.chemical_id,
          location_id: receiptLocationId,
          user_id: user.id,
          type: "receipt",
          quantity: r.quantity,
          remarks: `Received from ${receiptSupplierId} - Batch: ${finalBatchNumber}`,
        }))

        const { error: transactionError } = await supabase.from("transactions").insert(transactionInserts)
        if (transactionError) console.warn("Transaction log failed (non-critical):", transactionError)

        toast.success(`Store Receipt Voucher saved successfully (${finalVoucherNumber})`)
      }
      setShowReceiptDialog(false)
      resetReceiptForm()
      await loadRecords()
  } catch (err: any) {
  console.error("[v0] Receipt save error:", err)
  const errorMsg = err?.message || err?.details || "Unknown error"
  toast.error(`Failed to save receipt: ${errorMsg}`)
  } finally {
  setSubmitting(false)
  }
  }

  const resetReceiptForm = () => {
    setReceiptVoucherNo("")
    setReceiptBatchNumber("")
    setReceiptExpiryDate("")
    setReceiptSupplierId(null)
    setReceiptLocationId(null)
    setReceiptStorekeeperSig("")
    setEditingReceiptRowIds([])
    setReceiptRows([emptyRow()])
    setReceiptDate(new Date().toISOString().split("T")[0])
  }

  // ── Delete Issuance (Soft Delete) ──
  const deleteIssuance = async (issuanceId: number, issuedBy: number) => {
    if (readOnly) {
      toast.error("You have view-only access and cannot delete issuances")
      return
    }
    // Check if user is the one who created it or is admin
    if (user?.id !== issuedBy && !isHOUser()) {
      toast.error("You can only delete your own issuances")
      return
    }

    if (!confirm("Are you sure you want to delete this issuance? This action cannot be undone.")) {
      return
    }

    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("chemical_issuances")
        .update({ is_deactivated: true })
        .eq("id", issuanceId)

      if (error) throw error
      toast.success("Issuance deleted successfully")
      loadRecords()
    } catch (err: any) {
      toast.error(err.message || "Failed to delete issuance")
    }
  }

  // ── Edit Issuance ──
  const editIssuance = (issuance: IssuanceRecord) => {
    if (readOnly) {
      toast.error("You have view-only access and cannot edit issuances")
      return
    }
    // Check if user is the one who created it
    if (user?.id !== issuance.issued_by && !isHOUser()) {
      toast.error("You can only edit your own issuances")
      return
    }

    // Check if not yet confirmed (inspection not complete)
    if (issuance.confirmed) {
      toast.error("Cannot edit confirmed issuances — inspection is already complete")
      return
    }

    // Load issuance data into form for editing
    setEditingIssuanceId(issuance.id)
    setSivNumber(issuance.waybill_number || "")
    setDepartment(issuance.purpose || "")
    setIssueTo(String(issuance.issued_to || ""))
    setToLocationId(issuance.to_location_id ?? null)
    setFromLocationId(issuance.from_location_id ?? null)
    setIssueDate(issuance.issuance_date || new Date().toISOString().split("T")[0])
    setDateReceived(issuance.issuance_date || new Date().toISOString().split("T")[0])
    setStorekeeperSig(String(user?.full_name || (user as any)?.name || "").trim())
    setRequisitionNo(issuance.requisition_number || "")

    // Load voucher rows
    setVoucherRows([
      {
        chemical_id: issuance.chemical_id,
        quantity: issuance.number_of_units,
        unit_type: issuance.unit_type,
        rate: issuance.unit_price || 0,
        ledger_folio: "",
        amount_cedis: 0,
        amount_pesewas: 0,
      },
    ])

    setShowIssueDialog(true)
  }

  // ── Edit an Issuance Group (all chemicals for one SIV / requisition) ──
  const editIssuanceGroup = (groupKey: string) => {
    const groupRows = issuances.filter((r) => (r.waybill_number || r.requisition_number || `#${r.id}`) === groupKey)
    if (groupRows.length === 0) {
      toast.error("Could not load issuance rows for editing")
      return
    }

    const anchor = groupRows[0]

    if (readOnly) {
      toast.error("You have view-only access and cannot edit issuances")
      return
    }
    if (user?.id !== anchor.issued_by && !isHOUser()) {
      toast.error("You can only edit your own issuances")
      return
    }
    if (groupRows.some((r) => r.confirmed)) {
      toast.error("Cannot edit confirmed issuances — inspection is already complete")
      return
    }

    setEditingIssuanceId(anchor.id)
    setEditingIssuanceIds(groupRows.map((r) => r.id))
    setSivNumber(anchor.waybill_number || "")
    setDepartment(anchor.purpose || "")
    setIssueTo(String(anchor.issued_to || ""))
    setToLocationId(anchor.to_location_id ?? null)
    setFromLocationId(anchor.from_location_id ?? null)
    setIssueDate(anchor.issuance_date || new Date().toISOString().split("T")[0])
    setDateReceived(anchor.issuance_date || new Date().toISOString().split("T")[0])
    setStorekeeperSig(String(user?.full_name || (user as any)?.name || "").trim())
    setRequisitionNo(anchor.requisition_number || "")

    const rows = groupRows.map((row) => ({
      chemical_id: row.chemical_id,
      quantity: row.number_of_units,
      unit_type: row.unit_type,
      rate: row.unit_price || 0,
      ledger_folio: "",
      amount_cedis: Math.floor((row.unit_price || 0) * (row.number_of_units || 0)),
      amount_pesewas: Math.round((((row.unit_price || 0) * (row.number_of_units || 0)) % 1) * 100),
    }))

    setVoucherRows(rows.length > 0 ? rows : [emptyRow()])
    setShowIssueDialog(true)
  }

  // ── Edit a Receipt (HO Central Stores Keeper only, before inspection is done) ──
  // Now accepts ALL items in the group, not just one
  const editReceipt = useCallback((receipts: ReceiptRecord | ReceiptRecord[]) => {
    if (!isHOCentralKeeper()) {
      toast.error("Only the Head Office Central Stores Keeper can edit receipts")
      return
    }
    
    // Handle both single receipt and array of receipts
    const receiptArray = Array.isArray(receipts) ? receipts : [receipts]
    const firstReceipt = receiptArray[0]
    
    // Always use Head Office Central Stores (Nsawam) as receiving location
    const nsawamLocation = locations.find(l =>
      l.name?.toLowerCase().includes('nsawam') ||
      (l.name?.toLowerCase().includes('head office') && l.name?.toLowerCase().includes('store'))
    )
    setEditingReceiptId(firstReceipt.id)
    setEditingReceiptRowIds(receiptArray.map((r) => r.id))
    setReceiptVoucherNo(firstReceipt.batch_number || "")
    setReceiptDate(firstReceipt.receipt_date || new Date().toISOString().split("T")[0])
    setReceiptBatchNumber(firstReceipt.batch_number || "")
    setReceiptExpiryDate(firstReceipt.expiry_date || "")
    setReceiptSupplierId(firstReceipt.supplier_id ?? null)
    setReceiptLocationId(nsawamLocation?.id ?? null)
    
    // Create rows for ALL chemicals in this receipt batch
    const allRows = receiptArray.map((receipt: ReceiptRecord) => ({
      chemical_id: receipt.chemical_id,
      quantity: getReceiptQuantity(receipt),
      unit_type: receipt.chemicals?.measurement_unit || "",
      rate: receipt.unit_price || 0,
      ledger_folio: "",
      amount_cedis: 0,
      amount_pesewas: 0,
    }))
    
    setReceiptRows(allRows)
    setShowReceiptDialog(true)
  }, [isHOCentralKeeper, locations])

  const statusBadge = (record: any) => {
    const confirmed = record?.confirmed
    const approvalStatus = record?.authorization_status || record?.approval_status
    const approvalRequired = record?.approval_required

    // Check if stock deduction is pending approval
    if (approvalRequired && approvalStatus === 'pending') {
      return (
        <div className="flex items-center gap-1">
          <Badge className="bg-amber-100 text-amber-800 text-xs flex items-center gap-1">
            <AlertCircle className="h-3 w-3" />
            Pending Approval
          </Badge>
        </div>
      )
    }

    // Show confirmed status
    if (confirmed) {
      return <Badge className="bg-green-100 text-green-800 text-xs">Confirmed</Badge>
    }

    // Default pending status
    return <Badge variant="outline" className="text-xs">Pending</Badge>
  }

  const getIssuanceBatchNumber = (record: any): string => {
    const directBatch = String(record?.batch_number || '').trim()
    if (directBatch) return directBatch.toUpperCase()

    const notes = String(record?.notes || '').trim()
    if (notes) {
      const match = notes.match(/batch\s*:\s*([a-z0-9\-_/]+)/i)
      if (match?.[1]) return String(match[1]).trim().toUpperCase()
    }

    const ref = String(record?.waybill_number || record?.requisition_number || '').trim()
    if (ref) return `REF-${ref}`

    return 'N/A'
  }

  // Handle Material Return form submission
  const handleMaterialReturnSubmit = async () => {
    try {
      if (!returnLocationId) {
        toast.error("Please select a location")
        return
      }

      if (!returnRows.some((r) => r.chemical_id)) {
        toast.error("Please add at least one chemical item")
        return
      }

      const receivingOfficerTrimmed = receivingOfficer?.trim() || ""
      const officerInChargeTrimmed = officerInCharge?.trim() || ""

      if (!receivingOfficerTrimmed || !officerInChargeTrimmed) {
        toast.error("Please fill in receiving officer and officer in charge")
        return
      }

      setSubmitting(true)
      const supabase = createClient()

      // Generate a unique return number
      const now = new Date()
      const returnNumber = `MR-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}-${String(now.getTime()).slice(-4)}`

      // Create material return record
      const { data: returnRecord, error: returnError } = await supabase
        .from("material_returns")
        .insert({
          return_number: returnNumber,
          from_location_id: returnLocationId,
          from_user_id: user?.id ?? null,
          return_date: returnDate,
          status: "submitted",
          receiving_officer_signature: receivingOfficerTrimmed,
          officer_in_charge_signature: officerInChargeTrimmed,
          created_at: new Date().toISOString(),
        })
        .select()

      if (returnError) throw new Error(returnError.message || returnError.details || "Database error saving return")
      if (!returnRecord || returnRecord.length === 0) throw new Error("Failed to create return record")

      const returnId = returnRecord[0].id

      // Insert return items
      const itemsToInsert = returnRows
        .filter((r) => r.chemical_id)
        .map((row) => ({
          return_id: returnId,
          chemical_id: row.chemical_id,
          quantity: row.quantity,
          ledger_folio: row.ledger_folio,
          remarks: row.remarks,
          condition: "good",
          created_at: new Date().toISOString(),
        }))

      if (itemsToInsert.length > 0) {
        const { error: itemsError } = await supabase
          .from("material_return_items")
          .insert(itemsToInsert)
        if (itemsError) throw itemsError
      }

      // Create stock transactions for audit trail (best-effort, don't fail the whole save)
      for (const row of returnRows.filter((r) => r.chemical_id)) {
        try {
          await supabase.from("transactions").insert({
            chemical_id: row.chemical_id,
            location_id: returnLocationId,
            quantity: -row.quantity,
            type: "material_return",
            remarks: `Return: ${row.remarks}`,
            created_at: new Date().toISOString(),
          })

          const headOfficeLocation = locations.find((l) => l.name?.toLowerCase().includes("head office"))
          if (headOfficeLocation) {
            await supabase.from("transactions").insert({
              chemical_id: row.chemical_id,
              location_id: headOfficeLocation.id,
              quantity: row.quantity,
              type: "material_return",
              remarks: `Returned item: ${row.remarks}`,
              created_at: new Date().toISOString(),
            })
          }
        } catch {
          // Audit trail failure is non-critical — continue
        }
      }

      toast.success("Material return record saved successfully!")

      // Reset form
      setReturnDate(new Date().toISOString().split("T")[0])
      setReturnFrom("")
      setReturnLocationId(null)
      setReturnRows([{ chemical_id: null, quantity: 0, ledger_folio: "", description: "", remarks: "" }])
      setReceivingOfficer("")
      setOfficerInCharge("")
      setShowReturnDialog(false)
      
      if (loadRecords) await loadRecords()
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to save material return")
    } finally {
      setSubmitting(false)
    }
  }

  // ── Material Return view handler ──
  const handleViewReturn = (r: MaterialReturnRecord) => {
    setViewReturnRecord(r)
    setShowReturnViewDialog(true)
  }

  // ── Material Return edit handler ──
  const handleEditReturn = (r: MaterialReturnRecord) => {
    setEditReturnRecord(r)
    setEditReturnStatus(r.status || "submitted")
    setEditReturnNotes(r.notes || "")
    setEditReturnReceivingOfficer(r.receiving_officer_signature || "")
    setEditReturnOfficerInCharge(r.officer_in_charge_signature || "")
    setShowReturnEditDialog(true)
  }

  const handleSaveReturnEdit = async () => {
    if (!editReturnRecord) return
    setEditReturnSaving(true)
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("material_returns")
        .update({
          status: editReturnStatus,
          notes: editReturnNotes,
          receiving_officer_signature: editReturnReceivingOfficer,
          officer_in_charge_signature: editReturnOfficerInCharge,
        })
        .eq("id", editReturnRecord.id)
      if (error) throw error
      toast.success("Material return updated successfully")
      setShowReturnEditDialog(false)
      if (loadRecords) await loadRecords()
    } catch (err: any) {
      toast.error(err.message || "Failed to update material return")
    } finally {
      setEditReturnSaving(false)
    }
  }

  return (
    <div className="space-y-4">

      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-semibold">Store Documents</h2>
          <p className="text-sm text-muted-foreground">QCC CHEMSTORE — Issuance, Receipts &amp; Material Returns</p>
        </div>
        {!readOnly && (
          <div className="flex gap-2">
            <Button size="sm" onClick={() => setShowIssueDialog(true)}>
              <Plus className="h-4 w-4 mr-1" /> New Issue Voucher
            </Button>
            {canCreateReceipt() && (
              <Button size="sm" variant="outline" onClick={() => {
                // Find Head Office Central Stores (Nsawam) automatically
                const nsawamLocation = locations.find(l =>
                  l.name?.toLowerCase().includes('nsawam') ||
                  (l.name?.toLowerCase().includes('head office') && l.name?.toLowerCase().includes('store'))
                )
                setReceiptLocationId(nsawamLocation?.id ?? userLocationId ?? null)
                resetReceiptForm()
                setEditingReceiptId(null)
                setShowReceiptDialog(true)
              }}>
                <FileText className="h-4 w-4 mr-1" /> New Receipt Voucher
              </Button>
            )}
          </div>
        )}
      </div>

      {/* Tabs */}
      <Tabs defaultValue="issuances">
        <TabsList>
          <TabsTrigger value="issuances"><Package className="h-4 w-4 mr-1" />Issuances</TabsTrigger>
          {canViewReceiptsTab() && (
            <TabsTrigger value="receipts"><FileText className="h-4 w-4 mr-1" />Receipts</TabsTrigger>
          )}
          <TabsTrigger value="returns"><RotateCcw className="h-4 w-4 mr-1" />Material Returns</TabsTrigger>
        </TabsList>

        {/* ── Issuances Tab ── */}
        <TabsContent value="issuances" className="mt-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Store Issue Vouchers</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
              ) : issuances.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <Package className="h-10 w-10 mx-auto mb-2 opacity-40" />
                  <p>No issuances recorded{!isHOUser() ? " for your location" : ""}</p>
                </div>
              ) : (
                <div className="overflow-x-auto -mx-4 md:mx-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="whitespace-nowrap">SIV / Req. No.</TableHead>
                      <TableHead className="whitespace-nowrap">Chemicals</TableHead>
                      <TableHead className="whitespace-nowrap">Total Qty</TableHead>
                      <TableHead className="whitespace-nowrap hidden sm:table-cell">From Location</TableHead>
                      <TableHead className="whitespace-nowrap hidden sm:table-cell">Sent To</TableHead>
                      <TableHead className="whitespace-nowrap">Date</TableHead>
                      <TableHead className="whitespace-nowrap">Status</TableHead>
                      <TableHead className="text-center whitespace-nowrap">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {/* Group issuances by SIV/waybill number */}
                    {Object.entries(
                      issuances.reduce((acc: any, r) => {
                        const key = r.waybill_number || r.requisition_number || `#${r.id}`
                        if (!acc[key]) {
                          acc[key] = {
                            key,
                            items: [],
                            fromLocation: (r.from_qcc_locations as any)?.name,
                            toLocation: (r.to_qcc_locations as any)?.name,
                            date: r.issuance_date,
                            confirmed: r.confirmed,
                            issuedBy: r.issued_by,
                            id: r.id
                          }
                        }
                        acc[key].items.push({
                          id: r.id,
                          chemical_id: r.chemical_id,
                          chemical: (r.chemicals as any)?.name || `ID:${r.chemical_id}`,
                          batchNumber: getIssuanceBatchNumber(r),
                          qty: r.number_of_units,
                          unit: r.unit_type,
                          rate: r.unit_price || 0,
                          amount_ghs: r.total_cost || 0,
                          current_stock: 0,
                        })
                        return acc
                      }, {})
                    ).map(([key, group]: any) => (
                      <TableRow key={key}>
                        <TableCell className="font-mono text-xs sm:text-sm whitespace-nowrap font-medium">{key}</TableCell>
                        <TableCell className="max-w-[200px]">
                          <div className="space-y-1">
                            {group.items.map((item: any, idx: number) => (
                              <div key={idx} className="text-xs leading-tight">
                                <span>{item.chemical} ({item.qty} {item.unit})</span>
                                <span className="ml-1.5 inline-flex items-center rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground tracking-wide uppercase">
                                  {item.batchNumber || '-'}
                                </span>
                              </div>
                            ))}
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-nowrap font-medium">
                          {group.items.reduce((sum: number, item: any) => sum + item.qty, 0)} items
                        </TableCell>
                        <TableCell className="hidden sm:table-cell text-xs truncate">{group.fromLocation || "—"}</TableCell>
                        <TableCell className="hidden sm:table-cell text-xs truncate">{group.toLocation || "—"}</TableCell>
                        <TableCell className="whitespace-nowrap">{group.date}</TableCell>
                        <TableCell>{statusBadge(group)}</TableCell>
                        <TableCell className="text-center flex gap-1 justify-center">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={() => setViewRecord(issuances.find(r => r.id === group.id))} 
                            title="View details"
                          >
                            <Eye className="h-4 w-4" />
                          </Button>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            onClick={async () => {
                              // Extract chemical IDs to fetch rates
                              const chemicalIds = group.items
                                .map((item: any) => item.chemical_id)
                                .filter((id: number) => id)
                              
                              // Fetch rates from store_receipt_vouchers table
                              const rateMap = await getChemicalRates(chemicalIds)
                              
                              const groupedItems = group.items.map((item: any) => ({
                                quantity_figures: item.qty,
                                unit: item.unit,
                                description: item.chemical,
                                ledger_folio: '',
                                chemical_id: item.chemical_id,
                                rate: rateMap.get(item.chemical_id) || item.rate || 0,
                                amount: item.amount_ghs || 0,
                                current_stock: item.current_stock || 0,
                              }))
                              
                              const voucherData = {
                                voucherNumber: key,
                                department: issuances.find(r => r.id === group.id)?.department || group.toLocation || 'N/A',
                                officer_rank: issuances.find(r => r.id === group.id)?.officer_rank || 'N/A',
                                officer_name: issuances.find(r => r.id === group.id)?.officer_name || group.toLocation || 'N/A',
                                issue_to: issuances.find(r => r.id === group.id)?.officer_name || group.toLocation || 'N/A',
                                date_issued: group.date,
                                station: group.toLocation || '',
                                from_source: group.fromLocation || '',
                                items: groupedItems,
                              }
                              const pdf = generateChemicalIssuanceVoucherPDF(voucherData)
                              downloadPDF(pdf, `Chemical-Issuance-${key}.pdf`)
                              toast.success(`Voucher downloaded with ${groupedItems.length} item(s)`)
                            }}
                            title="Download voucher"
                          >
                            <Download className="h-4 w-4" />
                          </Button>
                          {!readOnly && !group.confirmed && (user?.id === group.issuedBy || isHOUser()) && (
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              onClick={() => editIssuanceGroup(key)} 
                              title="Edit issuance"
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          )}
                          {!readOnly && (user?.id === group.issuedBy || isHOUser()) && (
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              onClick={() => {
                                // Delete all items in this group
                                group.items.forEach((item: any) => deleteIssuance(item.id, group.issuedBy))
                              }}
                              className="text-red-500 hover:text-red-700"
                              title="Delete group"
                            >
                              <X className="h-4 w-4" />
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Receipts Tab ── */}
        <TabsContent value="receipts" className="mt-4">
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-base">Store Receipt Vouchers</CardTitle>
            </CardHeader>
            <CardContent>
              {loading ? (
                <div className="flex justify-center py-8"><Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /></div>
              ) : receipts.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <FileText className="h-10 w-10 mx-auto mb-2 opacity-40" />
                  <p>No receipts recorded{!isHOUser() ? " for your location" : ""}</p>
                </div>
              ) : (
                <div className="overflow-x-auto -mx-4 md:mx-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="whitespace-nowrap">Batch / Voucher No.</TableHead>
                      <TableHead className="whitespace-nowrap">Chemical</TableHead>
                      <TableHead className="whitespace-nowrap">Qty</TableHead>
                      <TableHead className="whitespace-nowrap hidden sm:table-cell">Supplier</TableHead>
                      <TableHead className="whitespace-nowrap hidden sm:table-cell">Total (GH¢)</TableHead>
                      <TableHead className="whitespace-nowrap hidden md:table-cell">Receipt Date</TableHead>
                      <TableHead className="whitespace-nowrap">Expiry</TableHead>
                      <TableHead className="whitespace-nowrap">Inspection Status</TableHead>
                      {isHOCentralKeeper() && <TableHead className="text-center whitespace-nowrap">Actions</TableHead>}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {groupedReceipts.map((group: any) => {
                      const total = group.total_value || 0
                      const normalizedInspectionStatus = String(group.inspection_status || '').toLowerCase()
                      return (
                        <TableRow key={`${group.batch_number}-grouped`}>
                          <TableCell className="font-mono text-xs sm:text-sm whitespace-nowrap">
                            <span>{group.batch_number}</span>
                            {group.item_count > 1 && (
                              <Badge className="ml-2 bg-blue-100 text-blue-800">{group.item_count} items</Badge>
                            )}
                          </TableCell>
                          <TableCell className="max-w-[200px]">
                            {(group.chemical_names && group.chemical_names.length > 1) ? (
                              <div className="text-xs leading-tight space-y-0.5">
                                {group.chemical_names.map((name: string, idx: number) => (
                                  <div key={idx} className="truncate">{name}</div>
                                ))}
                              </div>
                            ) : (
                              <span className="text-sm">
                                {group.chemical_names?.[0] || group.chemical_name || group.items?.[0]?.chemicals?.name || 'Unknown'}
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="whitespace-nowrap">{group.total_quantity}</TableCell>
                          <TableCell className="hidden sm:table-cell">{group.supplier_name || 'Unknown Supplier'}</TableCell>
                          <TableCell className="hidden sm:table-cell">{formatCurrency(total)}</TableCell>
                          <TableCell className="hidden md:table-cell whitespace-nowrap">{group.receipt_date || "—"}</TableCell>
                          <TableCell className="whitespace-nowrap">{group.expiry_date || "—"}</TableCell>
                          <TableCell className="whitespace-nowrap">
                            {normalizedInspectionStatus === 'pending' && (
                              <Badge className="bg-yellow-100 text-yellow-800 border border-yellow-300">
                                <span className="inline-block w-2 h-2 rounded-full bg-yellow-600 mr-1"></span>
                                Pending
                              </Badge>
                            )}
                            {(normalizedInspectionStatus === 'approved' || normalizedInspectionStatus === 'completed') && (
                              <Badge className="bg-green-100 text-green-800 border border-green-300">
                                <span className="inline-block w-2 h-2 rounded-full bg-green-600 mr-1"></span>
                                Completed
                              </Badge>
                            )}
                            {normalizedInspectionStatus === 'rejected' && (
                              <Badge className="bg-red-100 text-red-800 border border-red-300">
                                <span className="inline-block w-2 h-2 rounded-full bg-red-600 mr-1"></span>
                                Rejected
                              </Badge>
                            )}
                            {!normalizedInspectionStatus && (
                              <Badge className="bg-gray-100 text-gray-800 border border-gray-300">
                                <span className="inline-block w-2 h-2 rounded-full bg-gray-600 mr-1"></span>
                                Not Inspected
                              </Badge>
                            )}
                          </TableCell>
                          {isHOCentralKeeper() && (
                            <TableCell className="text-center flex gap-1 justify-center">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={async () => {
                                  // Re-fetch fresh from DB by batch number — same query as the edit form
                                  // This guarantees chemicals(name) join is intact for every row
                                  const supabase = createClient()
                                  const { data: freshRows, error } = await supabase
                                    .from("chemical_receipts")
                                    .select("id, chemical_id, location_id, supplier_id, number_of_units, total_volume, total_weight, unit_price, batch_number, expiry_date, receipt_date, notes, created_at, chemicals(name, measurement_unit), suppliers(id, name), qcc_locations:location_id(name)")
                                    .eq("batch_number", group.batch_number)
                                    .order("created_at", { ascending: true })

                                  if (error || !freshRows || freshRows.length === 0) {
                                    toast.error("Could not load receipt data for PDF")
                                    return
                                  }

                                  // Debug: log what we fetched from the database
                                  console.log("[v0] PDF freshRows from DB:", freshRows.map((r: any) => ({
                                    id: r.id,
                                    chemical: r.chemicals?.name,
                                    qty: getReceiptQuantity(r),
                                    unit_price: r.unit_price
                                  })))

                                  const allItems = freshRows.map((receipt: any) => {
                                    const qty = getReceiptQuantity(receipt)
                                    const rate = Number(receipt.unit_price) || 0
                                    const chemName = receipt.chemicals?.name || 'Unknown'
                                    return {
                                      description: chemName,
                                      chemical_name: chemName,
                                      quantity: qty,
                                      quantity_figures: qty,
                                      unit: receipt.chemicals?.measurement_unit || 'units',
                                      rate: rate,
                                      unit_price: rate,
                                      amount: qty * rate,
                                      credit_to_head: 'Head',
                                      credit_to_item: 'Item',
                                    }
                                  })

                                  const first = freshRows[0] as any
                                  const supplierName = first?.suppliers?.name || ''
                                  const locationName = first?.qcc_locations?.name || 'Head Office'
                                  const receiptDate = first?.receipt_date || new Date().toISOString().split('T')[0]

                                  const receiptData = {
                                    voucher_number: group.batch_number,
                                    receipt_number: group.batch_number,
                                    voucher_date: receiptDate,
                                    receipt_date: receiptDate,
                                    from_source: supplierName,
                                    from_name: supplierName,
                                    supplier_name: supplierName,
                                    account_of: locationName,
                                    receiving_location: locationName,
                                    location_name: locationName,
                                    items: allItems,
                                  }
                                  const pdf = generateChemicalReceiptPDF(receiptData)
                                  downloadPDF(pdf, `Chemical-Receipt-${group.batch_number}.pdf`)
                                  toast.success(`Receipt downloaded with ${allItems.length} item(s)`)
                                }}
                                title="Download receipt"
                              >
                                <Download className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => editReceipt(group.items)}
                                title="Edit receipt"
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                            </TableCell>
                          )}
                        </TableRow>
                      )
                    })}
                  </TableBody>
                </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Material Returns Tab ── */}
        <TabsContent value="returns" className="mt-4">
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <CardTitle className="text-base">Material Return Book</CardTitle>
                {!readOnly && (
                  <Button size="sm" variant="outline" onClick={() => setShowReturnDialog(true)}>
                    <Plus className="h-4 w-4 mr-1" /> New Return
                  </Button>
                )}
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {/* Workflow info banner */}
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800 space-y-1.5">
                <p className="font-semibold flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5" /> Material Return Workflow
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 mt-1">
                  <div className="bg-white/60 rounded p-2 border border-blue-100">
                    <p className="font-semibold text-blue-900">1. Submitted</p>
                    <p className="text-blue-700">Return is recorded by the issuing officer. Head Office Central Stores Keeper is notified to receive the goods.</p>
                  </div>
                  <div className="bg-white/60 rounded p-2 border border-blue-100">
                    <p className="font-semibold text-blue-900">2. Received</p>
                    <p className="text-blue-700">HO Central Stores Keeper confirms receipt of returned chemicals and updates stock accordingly.</p>
                  </div>
                  <div className="bg-white/60 rounded p-2 border border-blue-100">
                    <p className="font-semibold text-blue-900">3. Completed</p>
                    <p className="text-blue-700">Head Office Executive reviews and closes the return. Stock is reconciled and tally cards updated.</p>
                  </div>
                </div>
              </div>

              {materialReturns.length === 0 ? (
                <div className="text-center py-8 text-muted-foreground">
                  <RotateCcw className="h-10 w-10 mx-auto mb-2 opacity-40" />
                  <p>No material returns recorded</p>
                </div>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Return No.</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Items</TableHead>
                      <TableHead>Receiving Officer</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {materialReturns.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-mono text-xs">{r.return_number || `MR-${r.id}`}</TableCell>
                        <TableCell>{r.return_date}</TableCell>
                        <TableCell>
                          {r.material_return_items && r.material_return_items.length > 0 ? (
                            <div className="space-y-0.5">
                              {r.material_return_items.map((item) => (
                                <div key={item.id} className="text-xs">
                                  {item.chemicals?.name ?? `Chemical #${item.chemical_id}`} &times; {item.quantity}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-muted-foreground text-xs">No items</span>
                          )}
                        </TableCell>
                        <TableCell>{r.receiving_officer_signature || "—"}</TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={`text-xs capitalize ${
                              r.status === "completed" ? "bg-green-50 text-green-700 border-green-200" :
                              r.status === "received" ? "bg-blue-50 text-blue-700 border-blue-200" :
                              "bg-amber-50 text-amber-700 border-amber-200"
                            }`}
                          >
                            {r.status || "submitted"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-7 w-7 p-0"
                              title="Preview return"
                              onClick={() => handleViewReturn(r)}
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                            {!readOnly && (r.status === "submitted" || user?.user_roles?.name === "Admin" || user?.user_roles?.name === "Head Office Central Stores Keeper") && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 w-7 p-0"
                                title="Edit return"
                                onClick={() => handleEditReturn(r)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* ══════════════════════════��═════════════════════════
          STORE ISSUE VOUCHER DIALOG (QCC SL No. / Store Form 4)
          ════════════════��═════════════════════���═���═══════════ */}
      <Dialog open={showIssueDialog} onOpenChange={(v) => { setShowIssueDialog(v); if (!v) { setIssueDialogExpanded(false); resetIssueForm() } }}>
        <DialogContent
          className={`transition-all duration-300 max-h-[95vh] overflow-y-auto ${
            issueDialogExpanded 
              ? "!fixed !top-1/2 !left-1/2 !-translate-x-1/2 !-translate-y-1/2 !w-[95vw] !h-[90vh] !max-w-[95vw]" 
              : "w-[95vw] max-w-6xl"
          }`}
        >
          <DialogHeader>
            <DialogTitle className="sr-only">Store Issue Voucher Dialog</DialogTitle>
            <div className="flex items-center justify-between border-b pb-3">
              <div className="text-center flex-1">
                <p className="font-bold text-base uppercase">Quality Control Company Ltd (COCOBOD)</p>
                <p className="text-xs text-muted-foreground uppercase tracking-wide">Store Issue Voucher (Allocated Store)</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 ml-2"
                onClick={() => setIssueDialogExpanded(!issueDialogExpanded)}
                title={issueDialogExpanded ? "Restore size" : "Expand to full screen"}
              >
                {issueDialogExpanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </Button>
            </div>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            {/* Row 1: SIV No + Date */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">QCC SL No. (SIV Number)</Label>
                <Input
                  placeholder="Auto-generated on save"
                  value={sivNumber}
                  className="mt-1 bg-muted cursor-not-allowed"
                  readOnly
                  disabled
                />
              </div>
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Issue Date</Label>
                <Input
                  type="date"
                  value={issueDate}
                  onChange={(e) => {
                    setIssueDate(e.target.value)
                    setDateReceived(e.target.value)
                  }}
                  className="mt-1"
                />
              </div>
            </div>

            {/* Row 2: Department + Station */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Department</Label>
                <Input placeholder="Department name" value={department} onChange={(e) => setDepartment(e.target.value)} className={`mt-1 ${isPrePopulated ? 'bg-muted cursor-not-allowed' : ''}`} readOnly={isPrePopulated} />
              </div>
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Station / Location</Label>
                <Input placeholder="e.g. Head Office" value={station} onChange={(e) => setStation(e.target.value)} className="mt-1" />
              </div>
            </div>

            {/* Row 3: Issue To + Requisition No */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Issue To</Label>
<Select
  value={issueTo}
  onValueChange={(userId) => {
  setIssueTo(userId)
  // Auto-populate destination with the selected user's location
  const selectedUser = users.find((u: any) => String(u.id) === userId)
  if (selectedUser?.location_id) {
  setToLocationId(selectedUser.location_id)
  }
  // Check if destination is a Regional Store Keeper (requires waybill)
  setSelectedOfficerName(selectedUser?.full_name || "")
  setSelectedOfficerRole(selectedUser?.user_roles?.name || "")
  const isRegionalSK = selectedUser?.user_roles?.name === "Regional Store Keeper"
  setIsRegionalDestination(isRegionalSK)
  }}
  >
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select officer" />
                  </SelectTrigger>
                  <SelectContent>
                    {users.map((u) => (
                      <SelectItem key={u.id} value={String(u.id)}>{u.full_name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div>
<Label className="text-xs font-semibold uppercase tracking-wide">Requisition No. *</Label>
<Input
  placeholder="Auto-generated on save"
  value={requisitionNo}
  className="mt-1 bg-muted cursor-not-allowed"
  readOnly
  disabled
/>
              </div>
            </div>

            {/* Row 4: From Location (read-only) + To Location (auto-populated) */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Issuing Location (From)</Label>
                <Input
                  className="mt-1 bg-muted cursor-not-allowed"
                  value={locations.find((l) => l.id === fromLocationId)?.name ?? user?.qcc_locations?.name ?? "Your Location"}
                  readOnly
                  disabled
                  title="Issuing location is automatically set to your current location"
                />
              </div>
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Destination (To)</Label>
                {isPrePopulated && toLocationId ? (
                  // When pre-populated from requisition, show as read-only
                  <Input
                    className="mt-1 bg-muted cursor-not-allowed"
                    value={locations.find(l => l.id === toLocationId)?.name || ""}
                    readOnly
                    disabled
                    title="Destination is set from the approved requisition"
                  />
                ) : (
                  <Select
                    value={toLocationId ? String(toLocationId) : ""}
                    onValueChange={(v) => setToLocationId(Number(v))}
                  >
                    <SelectTrigger className="mt-1">
                      <SelectValue placeholder="Select destination location" />
                    </SelectTrigger>
                    <SelectContent>
                      {/* All locations sorted - Regional first then HO departments */}
                      {[...locations]
                        .sort((a, b) => {
                          const aIsHO = a.name?.toLowerCase().includes('head office')
                          const bIsHO = b.name?.toLowerCase().includes('head office')
                          if (aIsHO && !bIsHO) return 1
                          if (!aIsHO && bIsHO) return -1
                          return a.name.localeCompare(b.name)
                        })
                        .map((loc) => (
                          <SelectItem key={loc.id} value={String(loc.id)}>
                            {loc.name}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>

            {/* Articles Table */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide mb-2">The following articles:</p>
              <div className="overflow-x-auto rounded border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="p-2 text-left font-semibold w-48">Article (Chemical)</th>
                      <th className="p-2 text-center font-semibold w-24">Quantity</th>
                      <th className="p-2 text-center font-semibold w-20">Unit</th>
                      <th className="p-2 text-right font-semibold w-28">Rate (GHC)</th>
                      <th className="p-2 text-right font-semibold w-24">Amt GHC</th>
                      <th className="p-2 text-right font-semibold w-16">Gp</th>
                    </tr>
                  </thead>
                  <tbody>
                    {voucherRows.map((row, i) => (
                      <tr key={i} className="border-t">
                        <td className="p-1">
                          <Select
                            value={row.chemical_id ? String(row.chemical_id) : ""}
                            onValueChange={(v) => updateVoucherRow(voucherRows, setVoucherRows, i, "chemical_id", Number(v))}
                            disabled={isPrePopulated && !!row.chemical_id}
                          >
                            <SelectTrigger className={`h-8 text-xs ${isPrePopulated && row.chemical_id ? 'bg-muted cursor-not-allowed' : ''}`}>
                              <SelectValue placeholder="Select..." />
                            </SelectTrigger>
                            <SelectContent>
                              {getAvailableChemicals().map((c) => {
                                const qty = getChemicalQuantity(c.id)
                                return (
                                  <SelectItem key={c.id} value={String(c.id)}>
                                    {c.name} ({qty} {c.measurement_unit})
                                  </SelectItem>
                                )
                              })}
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="p-1">
                          <Input type="number" min="0" value={row.quantity || ""} placeholder="0"
                            onChange={(e) => updateVoucherRow(voucherRows, setVoucherRows, i, "quantity", Number(e.target.value))}
                            className={`h-8 text-xs text-center ${isPrePopulated && row.chemical_id ? 'bg-muted cursor-not-allowed' : ''}`}
                            readOnly={isPrePopulated && !!row.chemical_id} />
                        </td>
                        <td className="p-1">
                          <Input value={row.unit_type} placeholder="unit"
                            onChange={(e) => updateVoucherRow(voucherRows, setVoucherRows, i, "unit_type", e.target.value)}
                            className="h-8 text-xs text-center" readOnly={row.chemical_id != null} title="Auto-populated from chemical, click to edit" />
                        </td>
                        <td className="p-1">
                          <Input type="number" min="0" step="0.01" value={row.rate || ""}
                            onChange={(e) => updateVoucherRow(voucherRows, setVoucherRows, i, "rate", Number(e.target.value))}
                            className="h-8 text-xs text-right" readOnly={row.chemical_id != null} title="Auto-populated from chemical stock, click to edit" />
                        </td>
                        <td className="p-1 text-right pr-3 text-sm font-medium">{row.amount_cedis || 0}</td>
                        <td className="p-1 text-right pr-3 text-sm text-muted-foreground">{String(row.amount_pesewas || 0).padStart(2, "0")}</td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t bg-muted/30">
                      <td colSpan={4} className="p-2 text-right font-semibold text-sm">Total</td>
                      <td className="p-2 text-right font-bold">{grandTotal(voucherRows).cedis}</td>
                      <td className="p-2 text-right font-bold">{String(grandTotal(voucherRows).pesewas).padStart(2, "0")}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <Button variant="ghost" size="sm" className="mt-2 text-xs"
                onClick={() => setVoucherRows([...voucherRows, emptyRow()])}>
                <Plus className="h-3 w-3 mr-1" /> Add row
              </Button>
            </div>

            {/* Signatures */}
            <div className="grid grid-cols-3 gap-4 pt-2 border-t">
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Storekeeper</Label>
                <Input placeholder="Name &amp; signature" value={storekeeperSig} onChange={(e) => setStorekeeperSig(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Supervising Officer</Label>
                <Input placeholder="Countersignature" value={supervisingSig} onChange={(e) => setSupervisingSig(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Received By</Label>
                <Input placeholder="Name &amp; title" value={receivedBy} onChange={(e) => setReceivedBy(e.target.value)} className="mt-1" />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs text-muted-foreground">Date Received</Label>
                <Input type="date" value={dateReceived} onChange={(e) => setDateReceived(e.target.value)} className="mt-1" />
              </div>
              <div className="flex items-end">
                <p className="text-sm text-muted-foreground">
                  Total: <span className="font-bold text-foreground">GH¢ {grandTotal(voucherRows).cedis}.{String(grandTotal(voucherRows).pesewas).padStart(2, "0")}</span>
                </p>
              </div>
            </div>
          </div>

  <DialogFooter className="pt-4 border-t">
  {isRegionalDestination && (
    <div className="flex items-center gap-2 mr-auto text-sm text-amber-600">
      <Truck className="h-4 w-4" />
      <span>Waybill required for regional transport</span>
    </div>
  )}
  <Button variant="outline" onClick={() => setShowIssueDialog(false)}>Cancel</Button>
  <Button onClick={() => submitIssuance()} disabled={submitting}>
  {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
  {isRegionalDestination ? "Continue to Waybill" : "Save Issue Voucher"}
  </Button>
  </DialogFooter>
  </DialogContent>
  </Dialog>

  {/* ═���══════════════════════════════════════════════════
     DIGITAL WAYBILL DIALOG (For Regional Store Keeper destinations)
  ═══════════════════════��══════════════════════��═════ */}
  <DigitalWaybill
    open={showWaybillDialog}
    onOpenChange={(open) => {
      setShowWaybillDialog(open)
      if (!open) setPendingWaybillData(null)
    }}
    onComplete={async (waybillData) => {
      setPendingWaybillData(waybillData)
      setShowWaybillDialog(false)
      // Now complete the issuance with waybill data
      await submitIssuance(waybillData)
    }}
    requisitionNumber={requisitionNo}
    destinationStore={locations.find(l => l.id === toLocationId)?.name || selectedOfficerName}
    destinationRegion={selectedOfficerRole === "Regional Store Keeper" ? "Regional Store" : ""}
    items={voucherRows
      .filter(r => r.chemical_id && r.quantity > 0)
      .map(r => ({
        quantity: r.quantity,
        description: `${chemicals.find(c => c.id === r.chemical_id)?.name || "Chemical"} (${r.unit_type || "units"})`,
        remarks: "",
      }))}
    issuedBy={String(user?.id || "")}
    issuedByName={user?.full_name || "Central Store Keeper"}
  />
  
  {/* ═══════════════════���════════════════════════════════
  STORE RECEIPT VOUCHER DIALOG (AV Number)
  ════════════════════════════════════════════════════ */}
      <Dialog open={showReceiptDialog} onOpenChange={(v) => { setShowReceiptDialog(v); if (!v) { setReceiptDialogExpanded(false); setEditingReceiptId(null); resetReceiptForm() } }}>
        <DialogContent
          className={`transition-all duration-300 max-h-[95vh] overflow-y-auto ${
            receiptDialogExpanded 
              ? "!fixed !top-1/2 !left-1/2 !-translate-x-1/2 !-translate-y-1/2 !w-[95vw] !h-[90vh] !max-w-[95vw]" 
              : "w-[95vw] max-w-6xl"
          }`}
        >
          <DialogHeader>
            <DialogTitle className="sr-only">Store Receipt Voucher Dialog</DialogTitle>
            <div className="flex items-center justify-between border-b pb-3">
              <div className="text-center flex-1">
                <p className="font-bold text-base uppercase">Quality Control Company Ltd (COCOBOD)</p>
                <p className="font-semibold text-sm uppercase">{editingReceiptId ? "Edit Store Receipt Voucher" : "Store Receipt Voucher"}</p>
                <p className="text-xs text-muted-foreground">{editingReceiptId ? `Editing receipt #${editingReceiptId}` : "This ORIGINAL to be handed to the Officer from whom the Stores are received"}</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="shrink-0 ml-2"
                onClick={() => setReceiptDialogExpanded(!receiptDialogExpanded)}
                title={receiptDialogExpanded ? "Restore size" : "Expand to full screen"}
              >
                {receiptDialogExpanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </Button>
            </div>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            {/* Row 1: Voucher No + Date */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Voucher No. (SRV Number)</Label>
                <Input
                  placeholder="Auto-generated on save"
                  value={receiptVoucherNo}
                  onChange={(e) => setReceiptVoucherNo(e.target.value)}
                  className="mt-1"
                  readOnly={!editingReceiptId}
                  disabled={!editingReceiptId}
                />
              </div>
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Receipt Date</Label>
                <Input
                  type="date"
                  value={receiptDate}
                  onChange={(e) => setReceiptDate(e.target.value)}
                  className="mt-1"
                  readOnly={!editingReceiptId}
                  disabled={!editingReceiptId}
                />
              </div>
            </div>

            {/* Row 1B: Batch Number + Expiry Date */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Batch Number</Label>
                <Input
                  placeholder="Auto-generated on save"
                  value={receiptBatchNumber}
                  onChange={(e) => setReceiptBatchNumber(e.target.value)}
                  className="mt-1"
                  readOnly={!editingReceiptId}
                  disabled={!editingReceiptId}
                />
              </div>
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Expiry Date *</Label>
                <Input type="date" value={receiptExpiryDate} onChange={(e) => setReceiptExpiryDate(e.target.value)} className="mt-1" required />
              </div>
            </div>

            {/* Row 2: Supplier + Location */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">From (Supplier / Source) *</Label>
                <Select value={receiptSupplierId ? String(receiptSupplierId) : ""} onValueChange={(v) => setReceiptSupplierId(Number(v))}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select supplier" />
                  </SelectTrigger>
                  <SelectContent>
                    {suppliers.map((s) => (
                      <SelectItem key={s.id} value={String(s.id)}>{s.name}</SelectItem>
                    ))}
                    {/* Show placeholder entry if current supplier_id not in the loaded list */}
                    {receiptSupplierId && !suppliers.find(s => s.id === receiptSupplierId) && (
                      <SelectItem value={String(receiptSupplierId)}>Supplier #{receiptSupplierId}</SelectItem>
                    )}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Receiving Location *</Label>
                <Select value={receiptLocationId ? String(receiptLocationId) : ""} onValueChange={(v) => setReceiptLocationId(Number(v))}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select location" />
                  </SelectTrigger>
                  <SelectContent>
                    {locations.map((l) => (
                      <SelectItem key={l.id} value={String(l.id)}>{l.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {receiptLocationId && locations.find(l => l.id === receiptLocationId)?.name?.toLowerCase().includes('nsawam') && (
                  <p className="text-xs text-muted-foreground mt-0.5">Head Office Central Stores — Nsawam</p>
                )}
              </div>
            </div>

            {/* Items Table */}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide mb-2">I CERTIFY that I have received into Store the following:</p>
              <div className="overflow-x-auto rounded border">
                <table className="w-full text-sm">
                  <thead className="bg-muted/50">
                    <tr>
                      <th className="p-2 text-center font-semibold w-24">Quantity</th>
                      <th className="p-2 text-left font-semibold flex-1">Description of Goods</th>
                      <th className="p-2 text-center font-semibold w-16">Unit</th>
                      <th className="p-2 text-right font-semibold w-28">Rate (GHC)</th>
                      <th className="p-2 text-right font-semibold w-20">Amt GHC</th>
                      <th className="p-2 text-right font-semibold w-16">P</th>
                      <th className="p-2 text-center font-semibold w-20">Credit To Head</th>
                    </tr>
                  </thead>
                  <tbody>
                    {receiptRows.map((row, i) => (
                      <tr key={i} className="border-t">
                        <td className="p-1">
                          <Input type="number" min="0" step="0.01" value={row.quantity || ""} placeholder="0"
                            onChange={(e) => updateVoucherRow(receiptRows, setReceiptRows, i, "quantity", Number.parseFloat(e.target.value || "0"))}
                            className="h-8 text-xs text-center" />
                        </td>
                        <td className="p-1">
                          <Select
                            value={row.chemical_id ? String(row.chemical_id) : ""}
                            onValueChange={(v) => updateVoucherRow(receiptRows, setReceiptRows, i, "chemical_id", Number(v))}
                          >
                            <SelectTrigger className="h-8 text-xs">
                              <SelectValue placeholder="Select chemical..." />
                            </SelectTrigger>
                            <SelectContent>
                              {chemicals.map((c) => (
                                <SelectItem key={c.id} value={String(c.id)}>
                                  {c.name} ({getChemicalQuantity(c.id)} {c.measurement_unit})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </td>
                        <td className="p-1">
                          <Input value={row.unit_type} placeholder="unit"
                            onChange={(e) => updateVoucherRow(receiptRows, setReceiptRows, i, "unit_type", e.target.value)}
                            className="h-8 text-xs text-center" readOnly={row.chemical_id != null} title="Auto-populated from chemical" />
                        </td>
                        <td className="p-1">
                          <Input type="number" min="0" step="0.01" value={row.rate || ""}
                            onChange={(e) => updateVoucherRow(receiptRows, setReceiptRows, i, "rate", Number(e.target.value))}
                            className="h-8 text-xs text-right"
                            placeholder="0.00"
                            step="0.01"
                            min="0"
                            type="number"
                            title="Enter the unit price for this chemical" />
                        </td>
                        <td className="p-1 text-right pr-3 text-sm font-medium">{formatCurrency((row.amount_cedis || 0) + ((row.amount_pesewas || 0) / 100), false)}</td>
                        <td className="p-1 text-right pr-3 text-sm text-muted-foreground"></td>
                        <td className="p-1"><Input placeholder="Head" className="h-8 text-xs text-center" /></td>
                        <td className="p-1"><Input placeholder="Item" className="h-8 text-xs text-center" /></td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t bg-muted/30">
                      <td colSpan={5} className="p-2 text-right font-semibold text-sm">Total</td>
                      <td className="p-2 text-right font-bold">{formatCurrency(grandTotal(receiptRows).cedis + (grandTotal(receiptRows).pesewas / 100), false)}</td>
                      <td className="p-2 text-right font-bold"></td>
                      <td colSpan={1}></td>
                    </tr>
                  </tfoot>
                </table>
              </div>
              <Button variant="ghost" size="sm" className="mt-2 text-xs"
                onClick={() => setReceiptRows([...receiptRows, emptyRow()])}>
                <Plus className="h-3 w-3 mr-1" /> Add row
              </Button>
            </div>

            {/* Storekeeper Signature */}
            <div className="grid grid-cols-2 gap-4 pt-2 border-t">
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Signature of Storekeeper</Label>
                <Input placeholder="Name &amp; signature" value={receiptStorekeeperSig}
                  onChange={(e) => setReceiptStorekeeperSig(e.target.value)} className="mt-1"
                  readOnly={!editingReceiptId}
                  disabled={!editingReceiptId}
                />
              </div>
              <div className="flex items-end">
                <p className="text-sm text-muted-foreground">
                  Total: <span className="font-bold text-foreground">{formatCurrency(grandTotal(receiptRows).cedis + (grandTotal(receiptRows).pesewas / 100))}</span>
                </p>
              </div>
            </div>
          </div>

          <DialogFooter className="pt-4 border-t">
            <Button variant="outline" onClick={() => setShowReceiptDialog(false)}>Cancel</Button>
            <Button onClick={submitReceipt} disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
              {editingReceiptId ? "Update Receipt" : "Save Receipt Voucher"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ════════════════════════════════════════════���═══════
          MATERIAL RETURN BOOK DIALOG
          ════════════════════════════════════════════════════ */}
      <Dialog open={showReturnDialog} onOpenChange={setShowReturnDialog}>
        <DialogContent className="max-w-6xl w-full max-h-[95vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="sr-only">Material Return Book Dialog</DialogTitle>
            <div className="text-center border-b pb-3">
              <p className="font-bold text-base uppercase">Quality Control Division (Ghana Cocoa Board)</p>
              <p className="font-semibold text-sm uppercase">Material Return Book</p>
              <p className="text-xs text-muted-foreground">I CERTIFY that I have returned into Store the following:</p>
            </div>
          </DialogHeader>

          <div className="space-y-4 pt-2">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Return Date</Label>
                <Input type="date" value={returnDate} onChange={(e) => setReturnDate(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Location</Label>
                <Select value={returnLocationId ? String(returnLocationId) : ""} onValueChange={(v) => setReturnLocationId(Number(v))}>
                  <SelectTrigger className="mt-1">
                    <SelectValue placeholder="Select location" />
                  </SelectTrigger>
                  <SelectContent>
                    {locations.map((l) => (
                      <SelectItem key={l.id} value={String(l.id)}>{l.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div>
              <Label className="text-xs font-semibold uppercase tracking-wide">From</Label>
              <Input placeholder="Returning officer / unit" value={returnFrom} onChange={(e) => setReturnFrom(e.target.value)} className="mt-1" />
            </div>

            {/* Returns Table - Folio column hidden */}
            <div className="overflow-x-auto rounded border">
              <table className="w-full text-sm">
                <thead className="bg-muted/50">
                  <tr>
                    <th className="p-2 text-left font-semibold w-28">Date</th>
                    <th className="p-2 text-center font-semibold w-24">Quantity</th>
                    <th className="p-2 text-left font-semibold">Description of Goods</th>
                    <th className="p-2 text-left font-semibold">Remarks</th>
                  </tr>
                </thead>
                <tbody>
                  {returnRows.map((row, i) => (
                    <tr key={i} className="border-t">
                      <td className="p-1">
                        <Input type="date" defaultValue={returnDate} className="h-8 text-xs" />
                      </td>
                      <td className="p-1">
                        <Input type="number" min="0" value={row.quantity || ""} placeholder="0"
                          onChange={(e) => setReturnRows(returnRows.map((r, j) => j === i ? { ...r, quantity: Number(e.target.value) } : r))}
                          className="h-8 text-xs text-center" />
                      </td>
                      <td className="p-1">
                        <Select
                          value={row.chemical_id ? String(row.chemical_id) : ""}
                          onValueChange={(v) => setReturnRows(returnRows.map((r, j) => j === i ? { ...r, chemical_id: Number(v) } : r))}
                        >
                          <SelectTrigger className="h-8 text-xs">
                            <SelectValue placeholder="Select chemical..." />
                          </SelectTrigger>
                          <SelectContent>
                            {getAvailableChemicals().map((c) => {
                              const qty = getChemicalQuantity(c.id)
                              return (
                                <SelectItem key={c.id} value={String(c.id)}>
                                  {c.name} ({qty} {c.measurement_unit})
                                </SelectItem>
                              )
                            })}
                          </SelectContent>
                        </Select>
                      </td>
                      <td className="p-1">
                        <Input value={row.remarks} placeholder="Remarks"
                          onChange={(e) => setReturnRows(returnRows.map((r, j) => j === i ? { ...r, remarks: e.target.value } : r))}
                          className="h-8 text-xs" />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Button variant="ghost" size="sm" className="text-xs"
              onClick={() => setReturnRows([...returnRows, { chemical_id: null, quantity: 0, ledger_folio: "", description: "", remarks: "" }])}>
              <Plus className="h-3 w-3 mr-1" /> Add row
            </Button>

            <div className="grid grid-cols-2 gap-4 pt-2 border-t">
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Receiving Officer</Label>
                <Input placeholder="Auto-populated with your name" value={receivingOfficer} onChange={(e) => setReceivingOfficer(e.target.value)} className="mt-1" />
              </div>
              <div>
                <Label className="text-xs font-semibold uppercase tracking-wide">Officer in Charge</Label>
                <Input placeholder="Auto-populated (Nsawam Store Head)" value={officerInCharge} onChange={(e) => setOfficerInCharge(e.target.value)} className="mt-1" />
              </div>
            </div>
          </div>

          <DialogFooter className="pt-4 border-t">
            <Button variant="outline" onClick={() => setShowReturnDialog(false)}>Cancel</Button>
            <Button disabled={submitting} onClick={handleMaterialReturnSubmit} className="bg-green-600 hover:bg-green-700">
              {submitting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save Return Record"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── View Record Dialog ── */}
      {viewRecord && (
        <Dialog open={!!viewRecord} onOpenChange={() => setViewRecord(null)}>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Issuance Details</DialogTitle>
            </DialogHeader>
            <div className="space-y-2 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <div><span className="text-muted-foreground">Voucher/Req No:</span><br /><strong>{viewRecord.waybill_number || viewRecord.requisition_number || "—"}</strong></div>
                <div><span className="text-muted-foreground">Date:</span><br /><strong>{viewRecord.issuance_date}</strong></div>
                <div><span className="text-muted-foreground">Batch Number:</span><br /><strong>{getIssuanceBatchNumber(viewRecord)}</strong></div>
                <div><span className="text-muted-foreground">Chemical:</span><br /><strong>{(viewRecord.chemicals as any)?.name}</strong></div>
                <div><span className="text-muted-foreground">Quantity:</span><br /><strong>{viewRecord.number_of_units} {viewRecord.unit_type}</strong></div>
                <div><span className="text-muted-foreground">Unit Price:</span><br /><strong>{viewRecord.unit_price != null ? `GH¢ ${viewRecord.unit_price.toFixed(2)}` : "—"}</strong></div>
                <div><span className="text-muted-foreground">Total Cost:</span><br /><strong>{viewRecord.total_cost != null ? `GH¢ ${viewRecord.total_cost.toFixed(2)}` : "—"}</strong></div>
                    <div><span className="text-muted-foreground">Status:</span><br />{statusBadge(viewRecord)}</div>
                <div><span className="text-muted-foreground">Auth Status:</span><br /><Badge variant="outline" className="text-xs">{viewRecord.authorization_status}</Badge></div>
              </div>
              {viewRecord.notes && (
                <div className="pt-2 border-t">
                  <span className="text-muted-foreground">Notes:</span>
                  <p className="mt-1">{viewRecord.notes}</p>
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setViewRecord(null)}>Close</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}

      {/* ── Material Return View Dialog ── */}
      <Dialog open={showReturnViewDialog} onOpenChange={setShowReturnViewDialog}>
        <DialogContent className="max-w-lg max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RotateCcw className="h-4 w-4" />
              {viewReturnRecord?.return_number || `MR-${viewReturnRecord?.id}`}
            </DialogTitle>
          </DialogHeader>
          {viewReturnRecord && (
            <div className="space-y-4 text-sm">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <p className="text-xs text-muted-foreground">Date</p>
                  <p className="font-medium">{viewReturnRecord.return_date}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Status</p>
                  <Badge
                    variant="outline"
                    className={`text-xs capitalize mt-0.5 ${
                      viewReturnRecord.status === "completed" ? "bg-green-50 text-green-700 border-green-200" :
                      viewReturnRecord.status === "received" ? "bg-blue-50 text-blue-700 border-blue-200" :
                      "bg-amber-50 text-amber-700 border-amber-200"
                    }`}
                  >
                    {viewReturnRecord.status || "submitted"}
                  </Badge>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Receiving Officer</p>
                  <p className="font-medium">{viewReturnRecord.receiving_officer_signature || "—"}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Officer in Charge</p>
                  <p className="font-medium">{viewReturnRecord.officer_in_charge_signature || "—"}</p>
                </div>
              </div>

              <div className="border rounded-lg overflow-hidden">
                <table className="w-full text-xs">
                  <thead className="bg-muted">
                    <tr>
                      <th className="px-3 py-2 text-left">Chemical</th>
                      <th className="px-3 py-2 text-right">Qty</th>
                      <th className="px-3 py-2 text-left">Condition</th>
                      <th className="px-3 py-2 text-left">Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {(viewReturnRecord.material_return_items || []).map((item) => (
                      <tr key={item.id} className="hover:bg-muted/50">
                        <td className="px-3 py-2">{item.chemicals?.name ?? `Chemical #${item.chemical_id}`}</td>
                        <td className="px-3 py-2 text-right">{item.quantity} {item.chemicals?.measurement_unit ?? ""}</td>
                        <td className="px-3 py-2 capitalize">{item.condition || "—"}</td>
                        <td className="px-3 py-2 text-muted-foreground">{item.remarks || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {viewReturnRecord.notes && (
                <div className="rounded border p-3 bg-muted/30">
                  <p className="text-xs text-muted-foreground mb-1">Notes</p>
                  <p>{viewReturnRecord.notes}</p>
                </div>
              )}

              {/* Next step guidance */}
              <div className={`rounded-lg border p-3 text-xs space-y-1 ${
                viewReturnRecord.status === "submitted" ? "bg-amber-50 border-amber-200 text-amber-800" :
                viewReturnRecord.status === "received" ? "bg-blue-50 border-blue-200 text-blue-800" :
                "bg-green-50 border-green-200 text-green-800"
              }`}>
                <p className="font-semibold">
                  {viewReturnRecord.status === "submitted" && "Pending: Awaiting HO Central Stores Keeper"}
                  {viewReturnRecord.status === "received" && "Pending: Awaiting Head Office Executive Review"}
                  {viewReturnRecord.status === "completed" && "Completed: Return processed and stock reconciled"}
                </p>
                <p>
                  {viewReturnRecord.status === "submitted" && "The Head Office Central Stores Keeper (Nsawam) needs to physically receive the returned chemicals and update this record to 'Received'."}
                  {viewReturnRecord.status === "received" && "The Head Office Executive needs to review this return, verify stock reconciliation, and mark it as 'Completed'."}
                  {viewReturnRecord.status === "completed" && "No further action required. The tally cards and stock levels have been updated accordingly."}
                </p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowReturnViewDialog(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Material Return Edit Dialog ── */}
      <Dialog open={showReturnEditDialog} onOpenChange={setShowReturnEditDialog}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Pencil className="h-4 w-4" />
              Edit Return — {editReturnRecord?.return_number}
            </DialogTitle>
          </DialogHeader>
          {editReturnRecord && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold uppercase tracking-wide">Status</Label>
                <Select value={editReturnStatus} onValueChange={setEditReturnStatus}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="submitted">Submitted</SelectItem>
                    <SelectItem value="received">Received (HO Central Stores Keeper)</SelectItem>
                    <SelectItem value="completed">Completed (HO Executive)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold uppercase tracking-wide">Receiving Officer</Label>
                <Input value={editReturnReceivingOfficer} onChange={e => setEditReturnReceivingOfficer(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold uppercase tracking-wide">Officer in Charge</Label>
                <Input value={editReturnOfficerInCharge} onChange={e => setEditReturnOfficerInCharge(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs font-semibold uppercase tracking-wide">Notes</Label>
                <Textarea value={editReturnNotes} onChange={e => setEditReturnNotes(e.target.value)} rows={3} className="resize-none" />
              </div>

              {/* Items (read-only in edit mode) */}
              <div className="border rounded-lg overflow-hidden">
                <p className="text-xs font-semibold px-3 py-1.5 bg-muted text-muted-foreground">Return Items (read-only)</p>
                <table className="w-full text-xs">
                  <tbody className="divide-y">
                    {(editReturnRecord.material_return_items || []).map((item) => (
                      <tr key={item.id}>
                        <td className="px-3 py-2">{item.chemicals?.name ?? `Chemical #${item.chemical_id}`}</td>
                        <td className="px-3 py-2 text-right font-medium">{item.quantity} {item.chemicals?.measurement_unit ?? ""}</td>
                        <td className="px-3 py-2 text-muted-foreground capitalize">{item.condition || "—"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowReturnEditDialog(false)} disabled={editReturnSaving}>Cancel</Button>
            <Button onClick={handleSaveReturnEdit} disabled={editReturnSaving}>
              {editReturnSaving ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
