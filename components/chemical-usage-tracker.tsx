"use client"

import { useState, useEffect, useMemo } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { MapPin, Calendar, Star, Plus, Edit, Calculator } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { usePermissions } from "@/lib/permissions"
import { toast } from "sonner"
import { ChemicalQuantityCalculator } from "@/components/chemical-quantity-calculator"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"

interface ChemicalUsage {
  id: number
  issuance_id: number
  staff_issuance_id?: number
  staff_id: number
  usage_date: string
  volume_used: number
  quantity_used: number
  area_treated: number
  effectiveness_rating: number
  notes: string
  usage_location?: string
  site_dimensions?: string
  free_text_notes?: string
  assigned_quantity?: number
  remaining_quantity?: number
  created_at: string
  chemical_name?: string
  measurement_unit?: string
  staff_name?: string
  usage_source?: "staff_usage" | "chemical_usage"
}

interface ChemicalUsageTrackerProps {
  issuanceId?: number
  onUsageRecorded?: () => void
}

export function ChemicalUsageTracker({ issuanceId, onUsageRecorded }: ChemicalUsageTrackerProps) {
  const { user } = usePermissions()
  const [usages, setUsages] = useState<ChemicalUsage[]>([])
  const [allocations, setAllocations] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [addDialog, setAddDialog] = useState(false)
  const [editingUsage, setEditingUsage] = useState<ChemicalUsage | null>(null)
  const [availableIssuances, setAvailableIssuances] = useState<any[]>([])
  const [usageForm, setUsageForm] = useState({
    issuance_id: issuanceId || 0,
    usage_date: new Date().toISOString().split("T")[0],
    volume_used: "",
    quantity_used: "",
    area_treated: "",
    usage_location: "",
    site_dimensions: "",
    notes: "",
  })
  const [selectedAssignment, setSelectedAssignment] = useState<any>(null)
  const [calculatorDialogOpen, setCalculatorDialogOpen] = useState(false)

  const matchesSelectedIssuance = (issuance: any, selectedId: number) => {
    if (!issuance || !selectedId) return false
    return Number(issuance.id) === Number(selectedId) || Number(issuance.chemical_issuance_id) === Number(selectedId)
  }

  const activeIssuance =
    selectedAssignment ||
    availableIssuances.find((issuance) => matchesSelectedIssuance(issuance, usageForm.issuance_id))

  const usageTracking = useMemo(() => {
    const totalEntries = usages.length
    const totalQuantityUsed = usages.reduce((sum, row) => sum + Number(row.quantity_used || 0), 0)
    const totalAreaTreated = usages.reduce((sum, row) => sum + Number(row.area_treated || 0), 0)
    const inLast30Days = usages.filter((row) => {
      const entryDate = new Date(row.usage_date)
      const ageMs = Date.now() - entryDate.getTime()
      return ageMs <= 30 * 24 * 60 * 60 * 1000
    })

    const last30Quantity = inLast30Days.reduce((sum, row) => sum + Number(row.quantity_used || 0), 0)

    const monthlyMap = new Map<string, { label: string; quantity: number; area: number; entries: number }>()
    for (const row of usages) {
      const d = new Date(row.usage_date)
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`
      const label = d.toLocaleDateString(undefined, { month: "short", year: "numeric" })
      const current = monthlyMap.get(key) || { label, quantity: 0, area: 0, entries: 0 }
      current.quantity += Number(row.quantity_used || 0)
      current.area += Number(row.area_treated || 0)
      current.entries += 1
      monthlyMap.set(key, current)
    }

    const monthlyRows = Array.from(monthlyMap.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(-6)
      .map(([, value]) => value)

    return {
      totalEntries,
      totalQuantityUsed,
      totalAreaTreated,
      last30Quantity,
      monthlyRows,
    }
  }, [usages])

  const parseUsageNotes = (raw: string | null | undefined) => {
    const text = String(raw || "")
    const locationMatch = text.match(/Location::\s*(.+)/i)
    const dimensionsMatch = text.match(/Dimensions::\s*(.+)/i)
    const notesMatch = text.match(/Notes::\s*([\s\S]+)/i)

    if (!locationMatch && !dimensionsMatch && !notesMatch) {
      return {
        usage_location: "",
        site_dimensions: "",
        free_text_notes: text,
      }
    }

    return {
      usage_location: locationMatch?.[1]?.trim() || "",
      site_dimensions: dimensionsMatch?.[1]?.trim() || "",
      free_text_notes: notesMatch?.[1]?.trim() || "",
    }
  }

  const composeUsageNotes = () => {
    return [
      `Location:: ${usageForm.usage_location || "-"}`,
      `Dimensions:: ${usageForm.site_dimensions || "-"}`,
      `Notes:: ${usageForm.notes || "-"}`,
    ].join("\n")
  }

  useEffect(() => {
    loadUsages()
    loadAvailableIssuances()
    loadAllocations()
  }, [user, issuanceId])

  useEffect(() => {
    if (!issuanceId) return

    setUsageForm((prev) => ({
      ...prev,
      issuance_id: issuanceId,
    }))
    setAddDialog(true)
  }, [issuanceId])

  useEffect(() => {
    if (!issuanceId) return

    const match =
      availableIssuances.find((issuance) => matchesSelectedIssuance(issuance, issuanceId)) ||
      allocations.find((assignment) => matchesSelectedIssuance(assignment, issuanceId))

    if (match) {
      setSelectedAssignment(match)
      setUsageForm((prev) => ({
        ...prev,
        issuance_id: issuanceId,
      }))
    }
  }, [issuanceId, availableIssuances, allocations])

  // Helper function to round quantities and avoid floating-point precision errors
  const roundQuantity = (value: number, decimals: number = 4): number => {
    if (!Number.isFinite(value)) return 0
    return Math.round(value * Math.pow(10, decimals)) / Math.pow(10, decimals)
  }

  const loadUsages = async () => {
    if (!user) return

    try {
      setLoading(true)
      const supabase = createClient()
      const userRole = user?.user_roles?.name || ''
      const userRoleLower = userRole.toLowerCase()
      const isStaffRole = userRoleLower.includes('staff') && !userRoleLower.includes('store')

      if (isStaffRole) {
        // For staff users: Load from staff_usage_records
        const { data: usageData, error: usageError } = await supabase
          .from("staff_usage_records")
          .select(`
            id,
            staff_issuance_id,
            usage_date,
            volume_amount,
            area_size,
            quantity_used,
            area_dropdown,
            remarks,
            approval_status,
            volume_unit,
            area_unit,
            created_at
          `)
          .eq("recorded_by_user_id", user.id)
          .order("usage_date", { ascending: false })

        if (usageError) {
          console.error("[v0] Error loading staff usage records:", usageError)
          toast.error("Failed to load usage records.")
          setUsages([])
          return
        }

        // Fetch related staff_issuances, chemicals, and users
        const staffIssuanceIds = [...new Set((usageData || []).map(u => u.staff_issuance_id).filter(Boolean))]
        
        let staffIssuancesMap = new Map()
        let chemicalsMap = new Map()
        let usersMap = new Map()

        if (staffIssuanceIds.length > 0) {
          const { data: staffIssuances } = await supabase
            .from("staff_issuances")
            .select("id, chemical_id, quantity_issued, quantity_remaining, measurement_unit, issued_by_user_id")
            .in("id", staffIssuanceIds)

          staffIssuancesMap = new Map((staffIssuances || []).map(si => [si.id, si]))

          // Get chemicals
          const chemicalIds = [...new Set((staffIssuances || []).map(si => si.chemical_id).filter(Boolean))]
          const userIds = [...new Set((staffIssuances || []).map(si => si.issued_by_user_id).filter(Boolean))]

          if (chemicalIds.length > 0) {
            const { data: chemicals } = await supabase
              .from("chemicals")
              .select("id, name, measurement_unit")
              .in("id", chemicalIds)
            chemicalsMap = new Map((chemicals || []).map(c => [c.id, c]))
          }

          if (userIds.length > 0) {
            const { data: users } = await supabase
              .from("qcc_users")
              .select("id, full_name")
              .in("id", userIds)
            usersMap = new Map((users || []).map(u => [u.id, u]))
          }
        }

        // Calculate total used per staff_issuance
        const usageTotalsByIssuance: Record<number, number> = {}
        for (const row of usageData || []) {
          const key = Number(row.staff_issuance_id)
          usageTotalsByIssuance[key] = (usageTotalsByIssuance[key] || 0) + Number(row.quantity_used || 0)
        }

        // Enrich usage data
        const enrichedUsages = (usageData || []).map((usage) => {
          const staffIssuance = staffIssuancesMap.get(usage.staff_issuance_id)
          const chemical = chemicalsMap.get(staffIssuance?.chemical_id)
          const assignedUser = usersMap.get(staffIssuance?.issued_by_user_id)
          const assignedQty = Number(staffIssuance?.quantity_issued || 0)
          const totalUsed = usageTotalsByIssuance[Number(usage.staff_issuance_id)] || 0

          return {
            id: usage.id,
            issuance_id: usage.staff_issuance_id,
            staff_issuance_id: usage.staff_issuance_id,
            staff_id: user.id,
            chemical_name: chemical?.name || "Unknown",
            measurement_unit: chemical?.measurement_unit || usage.volume_unit || "units",
            usage_date: usage.usage_date,
            quantity_used: usage.quantity_used,
            volume_used: usage.volume_amount,
            area_treated: usage.area_size,
            usage_location: usage.area_dropdown || "Not specified",
            site_dimensions: "",
            free_text_notes: usage.remarks || "",
            assigned_quantity: assignedQty,
            remaining_quantity: Math.max(0, assignedQty - totalUsed),
            assigned_by: assignedUser?.full_name || "Unknown",
            approval_status: usage.approval_status,
            created_at: usage.created_at,
            usage_source: "staff_usage",
          }
        })

        setUsages(enrichedUsages)
      } else {
        // For non-staff users: Load from chemical_usage
        let usageQuery = supabase
          .from("chemical_usage")
          .select("*")
          .eq("staff_id", user.id)
          .order("usage_date", { ascending: false })

        if (issuanceId) {
          usageQuery = usageQuery.eq("issuance_id", issuanceId)
        }

        const { data: usageData, error: usageError } = await usageQuery

        if (usageError) {
          console.error("[v0] Error loading chemical usage:", usageError)
          toast.error("Failed to load usage records.")
          setUsages([])
          return
        }

        // Get related data separately
        const [issuancesData, chemicalsData, usersData] = await Promise.all([
          supabase.from("chemical_issuances").select("id, chemical_id, number_of_units"),
          supabase.from("chemicals").select("id, name, measurement_unit"),
          supabase.from("qcc_users").select("id, full_name"),
        ])

        // Create lookup maps
        const issuancesMap = new Map(issuancesData.data?.map((i) => [i.id, i]) || [])
        const chemicalsMap = new Map(chemicalsData.data?.map((c) => [c.id, c]) || [])
        const usersMap = new Map(usersData.data?.map((u) => [u.id, u]) || [])

        const usageTotalsByIssuance: Record<number, number> = {}
        for (const row of usageData || []) {
          const key = Number(row.issuance_id)
          usageTotalsByIssuance[key] = (usageTotalsByIssuance[key] || 0) + Number(row.quantity_used || 0)
        }

        // Enrich usage data
        const enrichedUsages =
          usageData?.map((usage) => {
            const issuance = issuancesMap.get(usage.issuance_id)
            const chemical = chemicalsMap.get(issuance?.chemical_id)
            const staff = usersMap.get(usage.staff_id)
            const parsedNotes = parseUsageNotes(usage.notes)
            const assignedQty = Number((issuance as any)?.number_of_units || 0)
            const totalUsed = usageTotalsByIssuance[Number(usage.issuance_id)] || 0

            return {
              ...usage,
              usage_source: "chemical_usage",
              chemical_name: chemical?.name || "Unknown",
              measurement_unit: chemical?.measurement_unit || "units",
              staff_name: staff?.full_name || "Unknown",
              usage_location: parsedNotes.usage_location,
              site_dimensions: parsedNotes.site_dimensions,
              free_text_notes: parsedNotes.free_text_notes,
              assigned_quantity: assignedQty,
              remaining_quantity: Math.max(0, assignedQty - totalUsed),
            }
          }) || []

        setUsages(enrichedUsages)
      }
    } catch (error) {
      console.error("[v0] Error loading usage records:", error)
      toast.error("Failed to load usage records.")
      setUsages([])
    } finally {
      setLoading(false)
    }
  }

  const loadAvailableIssuances = async () => {
    if (!user) return

    try {
      const supabase = createClient()
      const userRole = user.user_roles?.name || ''
      const userRoleLower = userRole.toLowerCase()

      // Check if user is a Staff role (like DANIEL - Head Office Staff)
      const isStaffRole = userRoleLower.includes('staff') && !userRoleLower.includes('store')

      if (isStaffRole) {
        // For staff users: Query staff_issuances table (received/in_use status only)
        const { data: staffIssuances, error: staffError } = await supabase
          .from("staff_issuances")
          .select(`
            id,
            chemical_id,
            quantity_issued,
            quantity_remaining,
            measurement_unit,
            issue_date,
            requisition_number,
            siv_number,
            issued_by_user_id,
            status
          `)
          .eq("issued_to_staff_id", user.id)
          .eq("is_deactivated", false)
          .in("status", ["received", "in_use"])
          .order("issue_date", { ascending: false })

        if (staffError) {
          console.error("[v0] Error loading staff issuances:", staffError)
          return
        }

        // Fetch chemical and user details
        const chemicalIds = [...new Set((staffIssuances || []).map(si => si.chemical_id).filter(Boolean))]
        const userIds = [...new Set((staffIssuances || []).map(si => si.issued_by_user_id).filter(Boolean))]

        const [chemicalsRes, usersRes] = await Promise.all([
          chemicalIds.length > 0 
            ? supabase.from("chemicals").select("id, name, measurement_unit").in("id", chemicalIds)
            : { data: [] },
          userIds.length > 0
            ? supabase.from("qcc_users").select("id, full_name").in("id", userIds)
            : { data: [] },
        ])

        const chemicalsMap = new Map((chemicalsRes.data || []).map(c => [c.id, c]))
        const usersMap = new Map((usersRes.data || []).map(u => [u.id, u]))

        const staffIssuanceIds = (staffIssuances || []).map((si) => si.id)
        let usageTotalsByIssuance: Record<number, number> = {}
        if (staffIssuanceIds.length > 0) {
          const { data: usageData } = await supabase
            .from("staff_usage_records")
            .select("staff_issuance_id, quantity_used")
            .in("staff_issuance_id", staffIssuanceIds)

          usageTotalsByIssuance = (usageData || []).reduce((acc, row) => {
            const key = Number((row as any).staff_issuance_id)
            acc[key] = roundQuantity((acc[key] || 0) + Number((row as any).quantity_used || 0))
            return acc
          }, {} as Record<number, number>)
        }

        const enrichedIssuances = (staffIssuances || [])
          .map(issuance => {
            const assigned = roundQuantity(issuance.quantity_issued || 0)
            const totalUsed = roundQuantity(usageTotalsByIssuance[Number(issuance.id)] || 0)
            const remaining = roundQuantity(Math.max(0, assigned - totalUsed))
            return {
              id: issuance.id,
              source_type: "staff_issuance",
              chemical_id: issuance.chemical_id,
              chemicals: chemicalsMap.get(issuance.chemical_id),
              quantity_assigned: assigned,
              totalUsed,
              remainingQty: remaining,
              number_of_units: assigned,
              issuance_date: issuance.issue_date,
              assigned_date: issuance.issue_date,
              requisition_number: issuance.requisition_number || issuance.siv_number || "",
              issued_by_user: usersMap.get(issuance.issued_by_user_id),
              confirmed: true,
              status: issuance.status,
              measurement_unit: issuance.measurement_unit,
            }
          })
          .filter(issuance => issuance.remainingQty > 0)

        // Fallback path: direct chemical_issuances assigned to staff accounts.
        const { data: directIssuances, error: directError } = await supabase
          .from("chemical_issuances")
          .select("id, chemical_id, number_of_units, unit_type, issuance_date, requisition_number, issued_by, confirmed")
          .eq("issued_to", user.id)
          .eq("is_deactivated", false)
          .eq("confirmed", true)
          .order("issuance_date", { ascending: false })

        if (directError) {
          console.warn("[v0] Direct chemical issuances lookup warning:", directError.message)
          setAvailableIssuances(enrichedIssuances)
          return
        }

        const directChemicalIds = [...new Set((directIssuances || []).map(di => di.chemical_id).filter(Boolean))]
        const directUserIds = [...new Set((directIssuances || []).map(di => di.issued_by).filter(Boolean))]

        const [directChemicalsRes, directUsersRes] = await Promise.all([
          directChemicalIds.length > 0
            ? supabase.from("chemicals").select("id, name, measurement_unit").in("id", directChemicalIds)
            : { data: [] },
          directUserIds.length > 0
            ? supabase.from("qcc_users").select("id, full_name").in("id", directUserIds)
            : { data: [] },
        ])

        const directChemicalsMap = new Map((directChemicalsRes.data || []).map(c => [c.id, c]))
        const directUsersMap = new Map((directUsersRes.data || []).map(u => [u.id, u]))

        const directIssuanceIds = (directIssuances || []).map(di => di.id)
        let directUsageTotals: Record<number, number> = {}
        if (directIssuanceIds.length > 0) {
          const { data: usageData } = await supabase
            .from("chemical_usage")
            .select("issuance_id, quantity_used")
            .eq("staff_id", user.id)
            .in("issuance_id", directIssuanceIds)

          directUsageTotals = (usageData || []).reduce((acc, row) => {
            const key = Number((row as any).issuance_id)
            acc[key] = roundQuantity((acc[key] || 0) + Number((row as any).quantity_used || 0))
            return acc
          }, {} as Record<number, number>)
        }

        const fallbackIssuances = (directIssuances || [])
          .map((issuance) => {
            const assigned = roundQuantity(issuance.number_of_units || 0)
            const totalUsed = roundQuantity(directUsageTotals[Number(issuance.id)] || 0)
            const remaining = roundQuantity(Math.max(0, assigned - totalUsed))
            return {
              id: -Number(issuance.id),
              source_type: "chemical_issuance",
              chemical_issuance_id: issuance.id,
              chemical_id: issuance.chemical_id,
              chemicals: directChemicalsMap.get(issuance.chemical_id),
              quantity_assigned: assigned,
              totalUsed,
              remainingQty: remaining,
              number_of_units: assigned,
              issuance_date: issuance.issuance_date,
              assigned_date: issuance.issuance_date,
              requisition_number: issuance.requisition_number || "",
              issued_by_user: directUsersMap.get(issuance.issued_by),
              confirmed: issuance.confirmed,
              status: issuance.confirmed ? "received" : "pending",
              measurement_unit: issuance.unit_type,
            }
          })
          .filter((issuance) => issuance.remainingQty > 0)

        setAvailableIssuances([...enrichedIssuances, ...fallbackIssuances])
        return
      }

      // For non-staff users (storekeepers, officers): Query chemical_issuances
      const { data: chemicalIssuances, error: chemicalError } = await supabase
        .from("chemical_issuances")
        .select("id, chemical_id, number_of_units, issuance_date, issued_by, confirmed, requisition_number")
        .eq("confirmed", true)
        .order("issuance_date", { ascending: false })

      if (chemicalError) {
        console.error("[v0] Error loading chemical issuances:", chemicalError)
        return
      }

      // Fetch chemical and user details
      const chemicalIds = [...new Set((chemicalIssuances || []).map(ci => ci.chemical_id).filter(Boolean))]
      const userIds = [...new Set((chemicalIssuances || []).map(ci => ci.issued_by).filter(Boolean))]

      const [chemicalsRes, usersRes] = await Promise.all([
        chemicalIds.length > 0
          ? supabase.from("chemicals").select("id, name, measurement_unit").in("id", chemicalIds)
          : { data: [] },
        userIds.length > 0
          ? supabase.from("qcc_users").select("id, full_name").in("id", userIds)
          : { data: [] },
      ])

      const chemicalsMap = new Map((chemicalsRes.data || []).map(c => [c.id, c]))
      const usersMap = new Map((usersRes.data || []).map(u => [u.id, u]))

      const enrichedIssuances = (chemicalIssuances || []).map(issuance => ({
        id: issuance.id,
        chemical_id: issuance.chemical_id,
        chemicals: chemicalsMap.get(issuance.chemical_id),
        quantity_assigned: issuance.number_of_units,
        number_of_units: issuance.number_of_units,
        issuance_date: issuance.issuance_date,
        assigned_date: issuance.issuance_date,
        requisition_number: issuance.requisition_number || "",
        issued_by_user: usersMap.get(issuance.issued_by),
        confirmed: issuance.confirmed,
        totalUsed: 0,
        remainingQty: issuance.number_of_units,
      }))

      setAvailableIssuances(enrichedIssuances)
    } catch (error) {
      console.error("[v0] Error loading available issuances:", error)
      setAvailableIssuances([])
    }
  }

  // Load all allocations for staff (with assigner info)
  const loadAllocations = async () => {
    if (!user) return
    try {
      const supabase = createClient()
      const userRole = user?.user_roles?.name || ''
      const userRoleLower = userRole.toLowerCase()
      const isStaffRole = userRoleLower.includes('staff') && !userRoleLower.includes('store')

      if (isStaffRole) {
        // For staff users: Query staff_issuances with staff_usage_records
        const { data: staffIssuances, error: staffError } = await supabase
          .from("staff_issuances")
          .select(`
            id,
            chemical_id,
            quantity_issued,
            quantity_remaining,
            measurement_unit,
            issue_date,
            requisition_number,
            siv_number,
            issued_by_user_id,
            status
          `)
          .eq("issued_to_staff_id", user.id)
          .eq("is_deactivated", false)
          .order("issue_date", { ascending: false })

        if (staffError) {
          console.error("[v0] Error loading staff issuances:", staffError)
          setAllocations([])
          return
        }

        // Fetch chemical and user details
        const chemicalIds = [...new Set((staffIssuances || []).map(si => si.chemical_id).filter(Boolean))]
        const userIds = [...new Set((staffIssuances || []).map(si => si.issued_by_user_id).filter(Boolean))]

        const [chemicalsRes, usersRes] = await Promise.all([
          chemicalIds.length > 0
            ? supabase.from("chemicals").select("id, name, measurement_unit").in("id", chemicalIds)
            : { data: [] },
          userIds.length > 0
            ? supabase.from("qcc_users").select("id, full_name").in("id", userIds)
            : { data: [] },
        ])

        const chemicalsMap = new Map((chemicalsRes.data || []).map(c => [c.id, c]))
        const usersMap = new Map((usersRes.data || []).map(u => [u.id, u]))

        // Fetch usage records for each staff issuance
        const staffIssuanceIds = (staffIssuances || []).map(si => si.id)
        let usageTotals: Record<number, number> = {}
        if (staffIssuanceIds.length > 0) {
          const { data: usageData } = await supabase
            .from("staff_usage_records")
            .select("staff_issuance_id, quantity_used")
            .in("staff_issuance_id", staffIssuanceIds)

          usageTotals = (usageData || []).reduce((acc, u) => {
            const qty = roundQuantity(parseFloat(u.quantity_used || 0))
            acc[u.staff_issuance_id] = roundQuantity((acc[u.staff_issuance_id] || 0) + qty)
            return acc
          }, {} as Record<number, number>)
        }

        const staffAllocations = (staffIssuances || []).map(si => {
          const assignedQty = roundQuantity(si.quantity_issued || 0)
          const totalUsed = roundQuantity(usageTotals[si.id] || 0)
          const remainingQty = roundQuantity(Math.max(0, assignedQty - totalUsed))
          return {
            id: si.id,
            chemical_id: si.chemical_id,
            chemicals: chemicalsMap.get(si.chemical_id),
            issued_by_user: usersMap.get(si.issued_by_user_id),
            quantity_assigned: assignedQty,
            number_of_units: assignedQty,
            assigned_date: si.issue_date,
            issuance_date: si.issue_date,
            confirmed: true,
            used: remainingQty <= 0,
            totalUsed,
            remainingQty,
            measurement_unit: si.measurement_unit,
            status: si.status,
            siv_number: si.siv_number,
          }
        })

        const { data: directIssuances, error: directError } = await supabase
          .from("chemical_issuances")
          .select("id, chemical_id, number_of_units, unit_type, issuance_date, requisition_number, issued_by, confirmed")
          .eq("issued_to", user.id)
          .eq("is_deactivated", false)
          .eq("confirmed", true)
          .order("issuance_date", { ascending: false })

        if (directError) {
          console.warn("[v0] Error loading direct staff allocations:", directError.message)
          setAllocations(staffAllocations)
          return
        }

        const directChemicalIds = [...new Set((directIssuances || []).map(di => di.chemical_id).filter(Boolean))]
        const directUserIds = [...new Set((directIssuances || []).map(di => di.issued_by).filter(Boolean))]

        const [directChemicalsRes, directUsersRes] = await Promise.all([
          directChemicalIds.length > 0
            ? supabase.from("chemicals").select("id, name, measurement_unit").in("id", directChemicalIds)
            : { data: [] },
          directUserIds.length > 0
            ? supabase.from("qcc_users").select("id, full_name").in("id", directUserIds)
            : { data: [] },
        ])

        const directChemicalsMap = new Map((directChemicalsRes.data || []).map(c => [c.id, c]))
        const directUsersMap = new Map((directUsersRes.data || []).map(u => [u.id, u]))

        const directIssuanceIds = (directIssuances || []).map(di => di.id)
        let directUsageTotals: Record<number, number> = {}
        if (directIssuanceIds.length > 0) {
          const { data: directUsageData } = await supabase
            .from("chemical_usage")
            .select("issuance_id, quantity_used")
            .eq("staff_id", user.id)
            .in("issuance_id", directIssuanceIds)

          directUsageTotals = (directUsageData || []).reduce((acc, row) => {
            const key = Number((row as any).issuance_id)
            acc[key] = roundQuantity((acc[key] || 0) + Number((row as any).quantity_used || 0))
            return acc
          }, {} as Record<number, number>)
        }

        const directAllocations = (directIssuances || []).map((issuance) => {
          const assigned = roundQuantity(issuance.number_of_units || 0)
          const totalUsed = roundQuantity(directUsageTotals[Number(issuance.id)] || 0)
          const remainingQty = roundQuantity(Math.max(0, assigned - totalUsed))
          return {
            id: -Number(issuance.id),
            chemical_issuance_id: issuance.id,
            source_type: "chemical_issuance",
            chemical_id: issuance.chemical_id,
            chemicals: directChemicalsMap.get(issuance.chemical_id),
            issued_by_user: directUsersMap.get(issuance.issued_by),
            quantity_assigned: assigned,
            number_of_units: assigned,
            assigned_date: issuance.issuance_date,
            issuance_date: issuance.issuance_date,
            confirmed: true,
            used: remainingQty <= 0,
            totalUsed,
            remainingQty,
            measurement_unit: issuance.unit_type,
            status: remainingQty > 0 ? "received" : "used",
            requisition_number: issuance.requisition_number,
          }
        })

        setAllocations([...staffAllocations, ...directAllocations])
      } else {
        // For non-staff users: Query chemical_issuances with chemical_usage
        const selectColumns = "id, chemical_id, issued_by, number_of_units, unit_type, issuance_date, issued_to, issued_to_staff_id, confirmed, used"

        const [issuedToResult, issuedToStaffResult] = await Promise.all([
          supabase.from("chemical_issuances").select(selectColumns).eq("issued_to", user.id),
          supabase.from("chemical_issuances").select(selectColumns).eq("issued_to_staff_id", user.id),
        ])

        if (issuedToResult.error || issuedToStaffResult.error) {
          console.error("[v0] Error loading allocations:", issuedToResult.error || issuedToStaffResult.error)
          setAllocations([])
          return
        }

        const issuancesRaw = [
          ...(issuedToResult.data || []),
          ...(issuedToStaffResult.data || []),
        ].reduce((acc: any[], item) => {
          if (!acc.some((existing) => existing.id === item.id)) acc.push(item)
          return acc
        }, [])

        // Fetch chemical and assigner details
        const chemicalIds = issuancesRaw.map((a) => a.chemical_id)
        const assignerIds = issuancesRaw.map((a) => a.issued_by)
        let chemicalsMap: Record<number, any> = {}
        let assignersMap: Record<number, any> = {}

        if (chemicalIds.length > 0) {
          const { data: chemicalsData } = await supabase
            .from("chemicals")
            .select("id, name, measurement_unit")
            .in("id", chemicalIds)
          chemicalsMap = (chemicalsData || []).reduce((acc, chem) => {
            acc[chem.id] = chem
            return acc
          }, {} as Record<number, any>)
        }

        if (assignerIds.length > 0) {
          const { data: assignersData, error: assignersError } = await supabase
            .from("qcc_users")
            .select("id, full_name")
            .in("id", assignerIds)
          if (assignersError) {
            console.error("[v0] Error loading assigners from qcc_users table:", assignersError)
          }
          assignersMap = (assignersData || []).reduce((acc, user) => {
            acc[user.id] = user
            return acc
          }, {} as Record<number, any>)
        }

        // Fetch usage totals for each issuance
        const issuanceIds = (issuancesRaw || []).map(a => a.id)
        let usageTotals: Record<number, number> = {}
        if (issuanceIds.length > 0) {
          const { data: usageData } = await supabase
            .from("chemical_usage")
            .select("issuance_id, quantity_used")
            .in("issuance_id", issuanceIds)
          usageTotals = (usageData || []).reduce((acc, u) => {
            const qty = roundQuantity(parseFloat(u.quantity_used || 0))
            acc[u.issuance_id] = roundQuantity((acc[u.issuance_id] || 0) + qty)
            return acc
          }, {} as Record<number, number>)
        }

        const allocations = (issuancesRaw || []).map(a => {
          const totalUsed = roundQuantity(usageTotals[a.id] || 0)
          const remainingQty = roundQuantity((a.number_of_units ?? 0) - totalUsed)
          return {
            ...a,
            chemicals: chemicalsMap[a.chemical_id] || null,
            issued_by_user: assignersMap[a.issued_by] || null,
            quantity_assigned: roundQuantity(a.number_of_units || 0),
            assigned_date: a.issuance_date,
            confirmed: !!a.confirmed,
            used: !!a.used,
            totalUsed,
            remainingQty,
          }
        })

        setAllocations(allocations)
      }
    } catch (error) {
      console.error("[v0] Error loading allocations:", error)
      setAllocations([])
    }
  }

  const handleEditUsage = (usage: ChemicalUsage) => {
    setEditingUsage(usage)
    setUsageForm({
      issuance_id: usage.issuance_id,
      usage_date: usage.usage_date,
      volume_used: usage.volume_used?.toString() ?? "",
      quantity_used: (usage as any).quantity_used?.toString() ?? "",
      area_treated: usage.area_treated?.toString() ?? "",
      usage_location: usage.usage_location ?? "",
      site_dimensions: usage.site_dimensions ?? "",
      notes: usage.free_text_notes ?? usage.notes ?? "",
    })
    setAddDialog(true)
  }

  const handleSaveEditUsage = async () => {
    if (!editingUsage) return
    
    // Verify staff can only edit their own usage
    if (editingUsage.staff_id !== user?.id) {
      toast.error("Unauthorized", {
        description: "You can only edit your own usage entries.",
      })
      return
    }

    try {
      const supabase = createClient()
      const isStaffUsageSource = editingUsage.usage_source === "staff_usage"

      const { error } = isStaffUsageSource
        ? await supabase
            .from("staff_usage_records")
            .update({
              usage_date: usageForm.usage_date,
              volume_amount: Number.parseFloat(usageForm.volume_used),
              quantity_used: Number.parseFloat(usageForm.quantity_used),
              area_size: Number.parseFloat(usageForm.area_treated),
              area_dropdown: usageForm.usage_location,
              remarks: usageForm.notes,
            })
            .eq("id", editingUsage.id)
            .eq("recorded_by_user_id", user?.id)
        : await supabase
            .from("chemical_usage")
            .update({
              usage_date: usageForm.usage_date,
              volume_used: Number.parseFloat(usageForm.volume_used),
              quantity_used: Number.parseFloat(usageForm.quantity_used),
              area_treated: Number.parseFloat(usageForm.area_treated),
              notes: composeUsageNotes(),
            })
            .eq("id", editingUsage.id)
            .eq("staff_id", user?.id)

      if (error) {
        toast.error(`Failed to update usage record: ${error.message}`)
        return
      }

      toast.success("Usage record updated successfully.")
      setEditingUsage(null)
      setAddDialog(false)
      setUsageForm({ issuance_id: issuanceId || 0, usage_date: new Date().toISOString().split("T")[0], volume_used: "", quantity_used: "", area_treated: "", usage_location: "", site_dimensions: "", notes: "" })
      loadUsages()
      loadAvailableIssuances()
      loadAllocations()
      onUsageRecorded?.()
    } catch (error) {
      toast.error("Failed to update usage record.")
    }
  }

  const handleSave = async () => {
    if (!usageForm.issuance_id || !usageForm.volume_used || !usageForm.area_treated || !usageForm.quantity_used || !usageForm.usage_location) {
      toast.error("Please fill in all required fields.")
      return
    }

    const supabase = createClient()
    const userRole = user?.user_roles?.name || ''
    const userRoleLower = userRole.toLowerCase()
    const isStaffRole = userRoleLower.includes('staff') && !userRoleLower.includes('store')

    // Find the selected issuance to get assigned quantity
    let selectedIssuance =
      availableIssuances.find((i) => matchesSelectedIssuance(i, usageForm.issuance_id)) ||
      selectedAssignment

    if (!selectedIssuance) {
      toast.error("Selected chemical issuance not found. Please choose a valid chemical.")
      return
    }

    const assignedQty = Number(selectedIssuance?.number_of_units ?? selectedIssuance?.quantity_assigned ?? 0)
    const alreadyUsed = Number(selectedIssuance?.totalUsed ?? 0)
    const qtyUsedNow = Number.parseFloat(usageForm.quantity_used)
    const availableQty = Math.max(0, assignedQty - alreadyUsed)

    if (!Number.isFinite(qtyUsedNow) || qtyUsedNow <= 0) {
      toast.error("Quantity used must be greater than 0.")
      return
    }

    if (qtyUsedNow > availableQty) {
      toast.error(`Quantity used cannot exceed remaining quantity (${availableQty}).`)
      return
    }

    try {
      if (isStaffRole) {
        if (selectedIssuance?.source_type === "chemical_issuance") {
          const directIssuanceId = Number(selectedIssuance?.chemical_issuance_id || Math.abs(usageForm.issuance_id || 0))
          const { error } = await supabase.from("chemical_usage").insert([
            {
              issuance_id: directIssuanceId,
              staff_id: user?.id,
              usage_date: usageForm.usage_date,
              volume_used: Number.parseFloat(usageForm.volume_used),
              area_treated: Number.parseFloat(usageForm.area_treated),
              quantity_used: Number.parseFloat(usageForm.quantity_used),
              notes: composeUsageNotes(),
            },
          ])

          if (error) {
            console.error("[v0] Error recording direct issuance usage:", error)
            toast.error(`Failed to record chemical usage: ${error.message}`)
            return
          }
        } else {
        // For staff users: insert into staff_usage_records (linked to staff_issuances)
        const { error } = await supabase.from("staff_usage_records").insert([
          {
            staff_issuance_id: usageForm.issuance_id,
            recorded_by_user_id: user?.id,
            usage_date: usageForm.usage_date,
            volume_amount: Number.parseFloat(usageForm.volume_used),
            area_size: Number.parseFloat(usageForm.area_treated),
            quantity_used: Number.parseFloat(usageForm.quantity_used),
            area_dropdown: usageForm.usage_location,
            remarks: usageForm.notes,
            approval_status: "pending",
            volume_unit: selectedIssuance?.measurement_unit || "Liters",
            area_unit: "m²",
            created_at: new Date().toISOString(),
          },
        ])

        if (error) {
          console.error("[v0] Error recording staff usage:", error)
          toast.error(`Failed to record chemical usage: ${error.message}`)
          return
        }

        // Update the staff_issuances remaining quantity
        const newRemaining = Math.max(0, availableQty - qtyUsedNow)
        await supabase
          .from("staff_issuances")
          .update({ 
            quantity_remaining: newRemaining,
            status: newRemaining > 0 ? "in_use" : "used",
            last_usage_date: usageForm.usage_date
          })
          .eq("id", usageForm.issuance_id)
        }
      } else {
        // For other users: insert into chemical_usage (linked to chemical_issuances)
        const { error } = await supabase.from("chemical_usage").insert([
          {
            issuance_id: usageForm.issuance_id,
            staff_id: user?.id,
            usage_date: usageForm.usage_date,
            volume_used: Number.parseFloat(usageForm.volume_used),
            area_treated: Number.parseFloat(usageForm.area_treated),
            quantity_used: Number.parseFloat(usageForm.quantity_used),
            notes: composeUsageNotes(),
          },
        ])

        if (error) {
          console.error("[v0] Error recording usage:", error)
          toast.error(`Failed to record chemical usage: ${error.message}`)
          return
        }
      }

      toast.success("Chemical usage recorded successfully.")
      setAddDialog(false)
      setUsageForm({
        issuance_id: 0,
        usage_date: new Date().toISOString().split("T")[0],
        volume_used: "",
        quantity_used: "",
        area_treated: "",
        usage_location: "",
        site_dimensions: "",
        notes: "",
      })
      setSelectedAssignment(null)
      
      // Reload data
      if (onUsageRecorded) onUsageRecorded()
      loadAvailableIssuances()
      loadAllocations()
    } catch (error) {
      console.error("[v0] Error:", error)
      toast.error("Failed to record chemical usage.")
    }
  }

  return (
    <>
      <Card className="backdrop-blur-sm bg-background/95 border-border/50">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <MapPin className="h-5 w-5 text-primary" />
                Chemical Usage Tracking
                <Badge variant="outline" className="ml-2 text-xs">
                  {usages.length} Records
                </Badge>
              </CardTitle>
              <CardDescription>Record area treated and volume used for chemical applications</CardDescription>
            </div>
            <Button
              onClick={() => {
                const defaultIssuance = availableIssuances[0] || allocations[0] || null
                if (defaultIssuance) {
                  setSelectedAssignment(defaultIssuance)
                  setUsageForm((prev) => ({ ...prev, issuance_id: defaultIssuance.id }))
                }
                setAddDialog(true)
              }}
              className="gap-2 bg-primary hover:bg-primary/90"
            >
              <Plus className="h-4 w-4" />
              Record Usage
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="record" className="w-full">
            <TabsList className="mb-4 grid w-full grid-cols-2">
              <TabsTrigger value="record">Record Usage</TabsTrigger>
              <TabsTrigger value="history">Usage History & Tracking</TabsTrigger>
            </TabsList>

            <TabsContent value="record" className="space-y-6">
              {allocations.length > 0 && (
                <div className="mb-8">
                  <h3 className="text-lg font-semibold mb-2">Allocated Chemicals</h3>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Chemical</TableHead>
                          <TableHead>Unit</TableHead>
                          <TableHead>Assigned Qty</TableHead>
                          <TableHead>Assignment Date</TableHead>
                          <TableHead>Assigned By</TableHead>
                          <TableHead>Confirmed</TableHead>
                          <TableHead>Remaining Qty</TableHead>
                          <TableHead>Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {allocations.map((assignment) => (
                          <TableRow key={assignment.id}>
                            <TableCell>{assignment.chemicals?.name}</TableCell>
                            <TableCell>{assignment.chemicals?.measurement_unit}</TableCell>
                            <TableCell>{assignment.quantity_assigned || "N/A"}</TableCell>
                            <TableCell>
                              {assignment.assigned_date
                                ? new Date(assignment.assigned_date).toLocaleDateString()
                                : "N/A"}
                            </TableCell>
                            <TableCell>{assignment.issued_by_user?.full_name || "Unknown"}</TableCell>
                            <TableCell>
                              <Badge variant={assignment.confirmed === true ? "default" : "secondary"}>
                                {assignment.confirmed === true ? "Yes" : "No"}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Badge variant={assignment.remainingQty > 0 ? "secondary" : "default"}>
                                {assignment.remainingQty > 0
                                  ? `${assignment.remainingQty} ${assignment.chemicals?.measurement_unit || ""}`
                                  : "Fully Used"}
                              </Badge>
                            </TableCell>
                            <TableCell>
                              <Button
                                variant="default"
                                size="sm"
                                disabled={assignment.remainingQty <= 0}
                                onClick={() => {
                                  setUsageForm({
                                    ...usageForm,
                                    issuance_id: assignment.id,
                                    volume_used: "",
                                    quantity_used: "",
                                    area_treated: "",
                                    notes: "",
                                  })
                                  setSelectedAssignment(assignment)
                                  setAddDialog(true)
                                }}
                              >
                                Record Usage
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </TabsContent>

            <TabsContent value="history" className="space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Card className="border-border/60">
                  <CardContent className="p-4">
                    <p className="text-xs text-muted-foreground">Total Usage Entries</p>
                    <p className="mt-1 text-2xl font-semibold">{usageTracking.totalEntries}</p>
                  </CardContent>
                </Card>
                <Card className="border-border/60">
                  <CardContent className="p-4">
                    <p className="text-xs text-muted-foreground">Total Quantity Used</p>
                    <p className="mt-1 text-2xl font-semibold">{usageTracking.totalQuantityUsed.toFixed(2)}</p>
                  </CardContent>
                </Card>
                <Card className="border-border/60">
                  <CardContent className="p-4">
                    <p className="text-xs text-muted-foreground">Total Area Treated (m²)</p>
                    <p className="mt-1 text-2xl font-semibold">{usageTracking.totalAreaTreated.toFixed(2)}</p>
                  </CardContent>
                </Card>
                <Card className="border-border/60">
                  <CardContent className="p-4">
                    <p className="text-xs text-muted-foreground">Last 30 Days Usage</p>
                    <p className="mt-1 text-2xl font-semibold">{usageTracking.last30Quantity.toFixed(2)}</p>
                  </CardContent>
                </Card>
              </div>

              {usageTracking.monthlyRows.length > 0 && (
                <div className="rounded-lg border border-border/60 p-3">
                  <p className="mb-2 text-sm font-medium">Monthly Trend (Last 6 Months)</p>
                  <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {usageTracking.monthlyRows.map((row) => (
                      <div key={row.label} className="rounded-md bg-muted/40 p-2 text-xs">
                        <p className="font-medium">{row.label}</p>
                        <p>Entries: {row.entries}</p>
                        <p>Qty: {row.quantity.toFixed(2)}</p>
                        <p>Area: {row.area.toFixed(2)} m²</p>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {loading ? (
                <div className="flex items-center justify-center py-8">
                  <div className="text-muted-foreground">Loading usage records...</div>
                </div>
              ) : usages.length === 0 ? (
                <div className="text-center py-8">
                  <MapPin className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-medium mb-2">No usage records found</h3>
                  <p className="text-muted-foreground mb-4">
                    Start recording chemical usage to track area treated and effectiveness.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Chemical</TableHead>
                      <TableHead>Qty Used</TableHead>
                      <TableHead>Qty Left</TableHead>
                      <TableHead>Volume Treated (M3)</TableHead>
                      <TableHead>Area / Dimensions</TableHead>
                      <TableHead>Place Used</TableHead>
                      <TableHead>Notes</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {usages.map((usage) => (
                      <TableRow key={usage.id}>
                        <TableCell>
                          <div className="flex items-center gap-2">
                            <Calendar className="h-4 w-4 text-muted-foreground" />
                            {new Date(usage.usage_date).toLocaleDateString()}
                          </div>
                        </TableCell>
                        <TableCell className="font-medium">{usage.chemical_name}</TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {usage.quantity_used || 0} {usage.measurement_unit || "units"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant={Number(usage.remaining_quantity || 0) > 0 ? "outline" : "default"}>
                            {Number(usage.remaining_quantity || 0).toFixed(2)} {usage.measurement_unit || "units"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <Badge variant="secondary">
                            {usage.volume_used} m³
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-1">
                            <MapPin className="h-3 w-3 text-muted-foreground" />
                            {usage.area_treated} m²{usage.site_dimensions ? ` (${usage.site_dimensions})` : ""}
                          </div>
                        </TableCell>
                        <TableCell className="max-w-xs truncate">{usage.usage_location || "Not specified"}</TableCell>
                        <TableCell className="max-w-xs truncate">{usage.free_text_notes || "No notes"}</TableCell>
                        <TableCell className="text-right">
                          <Button variant="ghost" size="sm" onClick={() => handleEditUsage(usage)} title="Edit usage record">
                            <Edit className="h-4 w-4" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Add / Edit Usage Dialog */}
      <Dialog open={addDialog} onOpenChange={(open) => { setAddDialog(open); if (!open) setEditingUsage(null) }}>
        <DialogContent className="sm:max-w-[800px]">
          <DialogHeader>
            <DialogTitle>{editingUsage ? "Edit Usage Record" : "Record Chemical Usage"}</DialogTitle>
            <DialogDescription>
              {editingUsage ? "Correct the details for this usage record." : "Record the area treated and volume used for this chemical application."}
            </DialogDescription>
          </DialogHeader>
          {activeIssuance && (
            <div className="rounded-2xl border border-slate-200 bg-slate-50 p-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-muted-foreground">Chemical</p>
                  <p className="font-semibold text-foreground">{activeIssuance.chemicals?.name || "Loading chemical..."}</p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Assigned Quantity</p>
                  <p className="font-semibold text-foreground">
                    {activeIssuance.number_of_units ?? activeIssuance.quantity_assigned ?? "-"} {activeIssuance.chemicals?.measurement_unit || ""}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Remaining Quantity</p>
                  <p className="font-semibold text-foreground">
                    {typeof activeIssuance.totalUsed === "number"
                      ? `${Math.max(0, (activeIssuance.number_of_units ?? activeIssuance.quantity_assigned ?? 0) - (activeIssuance.totalUsed ?? 0))} ${activeIssuance.chemicals?.measurement_unit || ""}`
                      : "-"}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">Assigned By</p>
                  <p className="font-semibold text-foreground">{activeIssuance.assignee?.full_name || activeIssuance.issued_by_user?.full_name || "Unknown"}</p>
                </div>
              </div>
            </div>
          )}
          <div className="grid gap-4 py-4">
            {!issuanceId && (
              <div className="grid gap-2">
                <Label htmlFor="issuance">Chemical Issuance</Label>
                <Select
                  value={(usageForm.issuance_id || 0).toString()}
                  onValueChange={(value) => {
                    const selectedId = Number.parseInt(value)
                    const matched = availableIssuances.find((issuance) => issuance.id === selectedId) || null
                    setUsageForm({ ...usageForm, issuance_id: selectedId })
                    setSelectedAssignment(matched)
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select issuance" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableIssuances.length === 0 ? (
                      <div className="px-2 py-1.5 text-sm text-muted-foreground">
                        No assigned chemicals found
                      </div>
                    ) : (
                      availableIssuances.map((issuance) => (
                        <SelectItem key={issuance.id} value={issuance.id.toString()}>
                          {issuance.chemicals?.name || "Unknown Chemical"} | Qty Assigned: {issuance.number_of_units ?? issuance.quantity_assigned ?? "N/A"} {issuance.measurement_unit || ""} | Qty Remaining: {issuance.remainingQty ?? "N/A"} {issuance.measurement_unit || ""} | Assigned by: {issuance.issued_by_user?.full_name || issuance.assignee?.full_name || "Unknown"} | Date: {issuance.issuance_date ? new Date(issuance.issuance_date).toLocaleDateString() : "N/A"}
                        </SelectItem>
                      ))
                    )}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid gap-2">
              <Label htmlFor="usage-date">Usage Date</Label>
              <Input
                id="usage-date"
                type="date"
                value={usageForm.usage_date}
                onChange={(e) => setUsageForm({ ...usageForm, usage_date: e.target.value })}
              />
            </div>
            <div className="grid gap-6 grid-cols-1 md:grid-cols-2">
              <div className="grid gap-4">
                <Label htmlFor="volume-used">Volume Treated (M3)</Label>
                <Input
                  id="volume-used"
                  type="number"
                  step="0.01"
                  value={usageForm.volume_used}
                  onChange={(e) => setUsageForm({ ...usageForm, volume_used: e.target.value })}
                  placeholder="Enter volume treated"
                />
              </div>
              <div className="grid gap-4">
                <div className="flex items-center justify-between gap-2">
                  <Label htmlFor="quantity-used">Quantity Used</Label>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 gap-1"
                    onClick={() => setCalculatorDialogOpen(true)}
                  >
                    <Calculator className="h-3.5 w-3.5" />
                    Open Calculator
                  </Button>
                </div>
                <Input
                  id="quantity-used"
                  type="number"
                  step="0.01"
                  value={usageForm.quantity_used || ""}
                  onChange={(e) => setUsageForm({ ...usageForm, quantity_used: e.target.value })}
                  placeholder="Enter quantity used"
                />
              </div>
              <div className="grid gap-4 md:col-span-2">
                <Label htmlFor="area-treated">Area Treated (m²)</Label>
                <Input
                  id="area-treated"
                  type="number"
                  step="0.01"
                  value={usageForm.area_treated}
                  onChange={(e) => setUsageForm({ ...usageForm, area_treated: e.target.value })}
                  placeholder="Enter area in m²"
                />
              </div>
              
              <div className="grid gap-4">
                <Label htmlFor="usage-location">Place/Location Used</Label>
                <Input
                  id="usage-location"
                  value={usageForm.usage_location}
                  onChange={(e) => setUsageForm({ ...usageForm, usage_location: e.target.value })}
                  placeholder="Example: Greenhouse Block A"
                />
              </div>
              <div className="grid gap-4">
                <Label htmlFor="site-dimensions">Site Dimensions</Label>
                <Input
                  id="site-dimensions"
                  value={usageForm.site_dimensions}
                  onChange={(e) => setUsageForm({ ...usageForm, site_dimensions: e.target.value })}
                  placeholder="Example: 120m x 80m"
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="usage-notes">Additional Notes</Label>
              <Textarea
                id="usage-notes"
                value={usageForm.notes}
                onChange={(e) => setUsageForm({ ...usageForm, notes: e.target.value })}
                placeholder="Enter observations from field usage"
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setAddDialog(false); setEditingUsage(null) }}>
              Cancel
            </Button>
            <Button onClick={editingUsage ? handleSaveEditUsage : handleSave}>
              {editingUsage ? "Save Changes" : "Record Usage"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={calculatorDialogOpen} onOpenChange={setCalculatorDialogOpen}>
        <DialogContent className="sm:max-w-[780px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Calculator className="h-4 w-4" />
              Chemical Quantity Calculator
            </DialogTitle>
            <DialogDescription>
              Use this calculator to estimate chemical quantity, then apply the result to Quantity Used.
            </DialogDescription>
          </DialogHeader>

          <ChemicalQuantityCalculator
            showIntegration
            onQuantityCalculated={(quantity, unit) => {
              const rounded = Math.ceil(quantity * 100) / 100
              setUsageForm((prev) => ({ ...prev, quantity_used: String(rounded) }))
              setCalculatorDialogOpen(false)
              toast.success(`Quantity set to ${rounded} ${unit}`)
            }}
          />
        </DialogContent>
      </Dialog>
    </>
  )
}
