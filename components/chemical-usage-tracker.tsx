"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { MapPin, Calendar, Star, Plus, Edit } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { usePermissions } from "@/lib/permissions"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

interface ChemicalUsage {
  id: number
  issuance_id: number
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
  const [calculatorResult, setCalculatorResult] = useState<number | null>(null)

  const activeIssuance =
    selectedAssignment ||
    availableIssuances.find((issuance) => issuance.id === usageForm.issuance_id)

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

  const calculateQuantityNeeded = () => {
    const volume = Number.parseFloat(usageForm.volume_used) || 0
    const area = Number.parseFloat(usageForm.area_treated) || 0
    const prepRate = activeIssuance?.preparation_rate?.preparation_rate ? Number.parseFloat(activeIssuance.preparation_rate.preparation_rate) : 0
    
    if (volume > 0 && area > 0 && prepRate > 0) {
      const result = volume * area * prepRate
      setCalculatorResult(result)
      return result
    }
    setCalculatorResult(null)
    return null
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
      availableIssuances.find((issuance) => issuance.id === issuanceId) ||
      allocations.find((assignment) => assignment.id === issuanceId)

    if (match) {
      setSelectedAssignment(match)
      setUsageForm((prev) => ({
        ...prev,
        issuance_id: issuanceId,
      }))
    }
  }, [issuanceId, availableIssuances, allocations])

  const loadUsages = async () => {
    if (!user) return

    try {
      setLoading(true)
      const supabase = createClient()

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
    } catch (error) {
      console.error("[v0] Error loading chemical usage:", error)
      toast.error("Failed to load usage records.")
    } finally {
      setLoading(false)
    }
  }

  const loadAvailableIssuances = async () => {
    if (!user) return

    try {
      const supabase = createClient()
      const selectColumns = "id, requisition_number, issuance_date, chemical_id, confirmed, number_of_units, issued_by, issued_to, issued_to_staff_id"

      const [issuedToResult, issuedToStaffResult] = await Promise.all([
        supabase.from("chemical_issuances").select(selectColumns).eq("issued_to", user.id).order("issuance_date", { ascending: false }),
        supabase.from("chemical_issuances").select(selectColumns).eq("issued_to_staff_id", user.id).order("issuance_date", { ascending: false }),
      ])

      if (issuedToResult.error || issuedToStaffResult.error) {
        console.error("[v0] Error loading issuances:", issuedToResult.error || issuedToStaffResult.error)
        return
      }

      const issuanceData = [
        ...(issuedToResult.data || []),
        ...(issuedToStaffResult.data || []),
      ].reduce((acc: any[], item) => {
        if (!acc.some((existing) => existing.id === item.id)) acc.push(item)
        return acc
      }, [])

      const { data: chemicalsData } = await supabase.from("chemicals").select("id, name, measurement_unit")
      const { data: usersData } = await supabase.from("qcc_users").select("id, full_name")

      const chemicalsMap = new Map(chemicalsData?.map((c) => [c.id, c]) || [])
      const usersMap = new Map(usersData?.map((u) => [u.id, u]) || [])

      // Get all usage records for these issuances
      const issuanceIds = issuanceData.map((i) => i.id)
      let usageData: any[] = []
      if (issuanceIds.length > 0) {
        const usageResult = await supabase
          .from("chemical_usage")
          .select("issuance_id, quantity_used")
          .in("issuance_id", issuanceIds)

        if (usageResult.error) {
          console.error("[v0] Error loading issuance usage totals:", usageResult.error)
        } else {
          usageData = usageResult.data || []
        }
      }

      const usageTotals: Record<number, number> = {}
      usageData.forEach((u) => {
        if (!usageTotals[u.issuance_id]) usageTotals[u.issuance_id] = 0
        usageTotals[u.issuance_id] += parseFloat(u.quantity_used || 0)
      })

      const enrichedIssuances = issuanceData
        .map((issuance) => {
          const totalUsed = usageTotals[issuance.id] || 0
          return {
            ...issuance,
            chemicals: chemicalsMap.get(issuance.chemical_id),
            assignee: usersMap.get(issuance.issued_by),
            totalUsed,
          }
        })
        .filter((issuance) => (issuance.number_of_units ?? 0) > (issuance.totalUsed ?? 0))

      setAvailableIssuances(enrichedIssuances)
    } catch (error) {
      console.error("[v0] Error loading issuances:", error)
    }
  }

  // New: Load all allocations for staff (with assigner info)
  const loadAllocations = async () => {
    if (!user) return
    try {
      const supabase = createClient()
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
      let preparationRatesMap: Record<number, any> = {}
      
      if (chemicalIds.length > 0) {
        const { data: chemicalsData } = await supabase
          .from("chemicals")
          .select("id, name, measurement_unit")
          .in("id", chemicalIds)
        chemicalsMap = (chemicalsData || []).reduce((acc, chem) => {
          acc[chem.id] = chem
          return acc
        }, {} as Record<number, any>)
        
        // Fetch preparation rates for each chemical
        const { data: prepRatesData } = await supabase
          .from("preparation_rates")
          .select("chemical_id, preparation_rate, rate_unit, application_method")
          .in("chemical_id", chemicalIds)
          .order("created_at", { ascending: false })
        
        // Create a map with the latest preparation rate for each chemical
        if (prepRatesData) {
          prepRatesData.forEach((rate) => {
            if (!preparationRatesMap[rate.chemical_id]) {
              preparationRatesMap[rate.chemical_id] = rate
            }
          })
        }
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
          acc[u.issuance_id] = (acc[u.issuance_id] || 0) + parseFloat(u.quantity_used || 0)
          return acc
        }, {} as Record<number, number>)
      }
      if (chemicalIds.length === 0) chemicalsMap = {}
      if (assignerIds.length === 0) assignersMap = {}
      const allocations = (issuancesRaw || []).map(a => {
        const totalUsed = usageTotals[a.id] || 0
        const remainingQty = (a.number_of_units ?? 0) - totalUsed
        return {
          ...a,
          chemicals: chemicalsMap[a.chemical_id] || null,
          issued_by_user: assignersMap[a.issued_by] || null,
          quantity_assigned: a.number_of_units,
          assigned_date: a.issuance_date,
          confirmed: !!a.confirmed,
          used: !!a.used,
          totalUsed,
          remainingQty,
          preparation_rate: preparationRatesMap[a.chemical_id] || null,
        }
      })
      setAllocations(allocations)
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
      const { error } = await supabase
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

    // Initialize supabase client at the beginning
    const supabase = createClient()

    // Find the selected issuance to get assigned quantity
    let selectedIssuance =
      availableIssuances.find((i) => i.id === usageForm.issuance_id) ||
      selectedAssignment

    if (!selectedIssuance && usageForm.issuance_id) {
      const { data: issuanceData, error: issuanceError } = await supabase
        .from("chemical_issuances")
        .select("id, chemical_id, number_of_units, issued_by")
        .eq("id", usageForm.issuance_id)
        .single()

      if (issuanceError || !issuanceData) {
        toast.error("Selected issuance not found. Please choose a valid chemical issuance.")
        return
      }

      const [{ data: chemicalData }, { data: assignerData }] = await Promise.all([
        supabase
          .from("chemicals")
          .select("id, name, measurement_unit")
          .eq("id", issuanceData.chemical_id)
          .single(),
        supabase
          .from("qcc_users")
          .select("id, full_name")
          .eq("id", issuanceData.issued_by)
          .single(),
      ])

      selectedIssuance = {
        ...issuanceData,
        chemicals: chemicalData || null,
        assignee: { full_name: assignerData?.full_name || "Unknown" },
        totalUsed: 0,
      }
      setSelectedAssignment(selectedIssuance)
    }

    if (!selectedIssuance) {
      toast.error("Selected issuance not found. Please choose a valid chemical issuance.")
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

      toast.success("Chemical usage recorded successfully.")

      // After saving, check if all quantity is used and update allocation
      const { data: allUsage } = await supabase
        .from("chemical_usage")
        .select("quantity_used")
        .eq("issuance_id", usageForm.issuance_id)
      const sumUsed = (allUsage || []).reduce((sum, u) => sum + parseFloat(u.quantity_used || 0), 0)
      if (sumUsed >= assignedQty && selectedAssignment) {
        await supabase
          .from("chemical_issuances")
          .update({ used: true, confirmed: true, used_at: new Date().toISOString(), confirmed_at: new Date().toISOString() })
          .eq("id", selectedAssignment.id)
      }
      setSelectedAssignment(null)

      setAddDialog(false)
      setUsageForm({
        issuance_id: issuanceId || 0,
        usage_date: new Date().toISOString().split("T")[0],
        volume_used: "",
        quantity_used: "",
        area_treated: "",
        usage_location: "",
        site_dimensions: "",
        notes: "",
      })
      loadUsages()
      loadAllocations()
      onUsageRecorded?.()
    } catch (error) {
      console.error("[v0] Error recording usage:", error)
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
          {/* Allocated chemicals for staff */}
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
                      <TableHead>Preparation Rate</TableHead>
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
                          {assignment.preparation_rate ? (
                            <div className="text-sm">
                              <p className="font-medium">{assignment.preparation_rate.preparation_rate} {assignment.preparation_rate.rate_unit || ""}</p>
                              <p className="text-xs text-muted-foreground">{assignment.preparation_rate.application_method || "N/A"}</p>
                            </div>
                          ) : (
                            <span className="text-muted-foreground">Not set</span>
                          )}
                        </TableCell>
                        <TableCell>
                          {assignment.assigned_date
                            ? new Date(assignment.assigned_date).toLocaleDateString()
                            : "N/A"}
                        </TableCell>
                        <TableCell>
                          {assignment.issued_by_user?.full_name || "Unknown"}
                        </TableCell>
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
                          <div className="flex gap-2">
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
    });
    setSelectedAssignment(assignment);
    setAddDialog(true);
  }}
>
  Record Usage
</Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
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
                  value={usageForm.issuance_id.toString()}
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
                    {availableIssuances.map((issuance) => (
                      <SelectItem key={issuance.id} value={issuance.id.toString()}>
                        {issuance.chemicals?.name || "Unknown"} | Qty: {issuance.number_of_units ?? "N/A"} | Assigned by: {issuance.assignee?.full_name || "Unknown"} | Date: {issuance.issuance_date ? new Date(issuance.issuance_date).toLocaleDateString() : "N/A"}
                      </SelectItem>
                    ))}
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
                  onChange={(e) => {
                    setUsageForm({ ...usageForm, volume_used: e.target.value })
                    setCalculatorResult(null)
                  }}
                  placeholder="Enter volume treated"
                />
              </div>
              <div className="grid gap-4">
                <Label htmlFor="quantity-used">Quantity Used</Label>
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
                  onChange={(e) => {
                    setUsageForm({ ...usageForm, area_treated: e.target.value })
                    setCalculatorResult(null)
                  }}
                  placeholder="Enter area in m²"
                />
              </div>
              
              {/* Reference Calculator */}
              {activeIssuance?.preparation_rate && (
                <div className="md:col-span-2 bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="font-semibold text-sm text-blue-900">Quantity Calculator</h4>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={calculateQuantityNeeded}
                        className="text-xs"
                      >
                        Calculate
                      </Button>
                    </div>
                    
                    <div className="grid grid-cols-3 gap-2 text-xs">
                      <div>
                        <p className="text-muted-foreground">Volume</p>
                        <p className="font-medium">{usageForm.volume_used || "0"} m³</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Area</p>
                        <p className="font-medium">{usageForm.area_treated || "0"} m²</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Prep Rate</p>
                        <p className="font-medium">{activeIssuance.preparation_rate.preparation_rate} {activeIssuance.preparation_rate.rate_unit || ""}</p>
                      </div>
                    </div>
                    
                    {calculatorResult !== null && (
                      <div className="bg-white rounded border border-blue-300 p-2">
                        <p className="text-xs text-muted-foreground mb-1">Calculated Quantity Needed:</p>
                        <p className="text-lg font-bold text-blue-600">{calculatorResult.toFixed(2)} {activeIssuance.chemicals?.measurement_unit || "units"}</p>
                      </div>
                    )}
                    
                    {activeIssuance.preparation_rate.application_method && (
                      <p className="text-xs text-muted-foreground italic">
                        <strong>Method:</strong> {activeIssuance.preparation_rate.application_method}
                      </p>
                    )}
                  </div>
                </div>
              )}
              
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
    </>
  )
}
