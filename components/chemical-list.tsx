"use client"

import { useState, useEffect, useCallback, memo } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Edit, Trash2, Package, AlertTriangle, Eye, RotateCcw, Settings, TrendingDown, CheckCircle, ShieldAlert } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { createClient } from "@/lib/supabase/client"
import { usePermissions } from "@/lib/permissions"
import { PermissionGuard } from "@/components/permission-guard"
import { toast } from "sonner"
import { showSuccessToast, showErrorToast } from "@/lib/toast-notifications"
import { ChemicalStockLevels } from "@/components/chemical-stock-levels"

interface Chemical {
  id: number
  name: string
  description: string
  measurement_unit: string
  unit_types: any
  safety_notes: string
  active: boolean
  created_at: string
  updated_at: string
  created_by?: number
}

interface ChemicalListProps {
  searchTerm: string
  onStatsUpdate: () => void
  showAddDialog?: boolean
  setShowAddDialog?: (show: boolean) => void
}

const ChemicalListComponent = function ({ searchTerm, onStatsUpdate, showAddDialog, setShowAddDialog }: ChemicalListProps) {
  const { user, dataFilter, hasPermission, canEdit, canDelete } = usePermissions()
  const [assignments, setAssignments] = useState<any[]>([])
  const [chemicals, setChemicals] = useState<Chemical[]>([])
  const [deactivatedChemicals, setDeactivatedChemicals] = useState<Chemical[]>([])
  const [deactivatedLoading, setDeactivatedLoading] = useState(false)
  const [stockLevels, setStockLevels] = useState<any[]>([])
  const [stockLevelsLoading, setStockLevelsLoading] = useState(false)
  const [activeTab, setActiveTab] = useState("active")
  const [loading, setLoading] = useState(true)
  const [editDialog, setEditDialog] = useState(false)
  const [viewDialog, setViewDialog] = useState(false)
  const [editingChemical, setEditingChemical] = useState<Chemical | null>(null)
  const [viewingChemical, setViewingChemical] = useState<Chemical | null>(null)
  const [editForm, setEditForm] = useState({
    name: "",
    description: "",
    measurement_unit: "",
    safety_notes: "",
  })

  useEffect(() => {
    if (user?.user_roles.name.includes("Staff")) {
      loadAssignments()
    } else {
      loadChemicals()
    }
  }, [searchTerm, user])

  useEffect(() => {
    if (activeTab === "deactivated" && !user?.user_roles.name.includes("Staff")) {
      loadDeactivatedChemicals()
    }
    if (activeTab === "stock-levels") {
      loadStockLevels()
    }
  }, [activeTab, searchTerm, user])

  // For staff: fetch assignments with chemical details
  const loadAssignments = async () => {
    if (!user) return
    try {
      setLoading(true)
      const supabase = createClient()
      let query = supabase
        .from("chemical_assignments")
        .select("*")
        .eq("user_id", user.id)
        .eq("active", true)
      const { data: assignmentsRaw, error } = await query
      if (error) {
        console.error("Error loading assignments:", error)
        toast.error("Failed to load assigned chemicals.", { position: "bottom-left" })
        return
      }
      // Fetch chemical details for each assignment
      const chemicalIds = (assignmentsRaw || []).map(a => a.chemical_id)
      let chemicalsMap: Record<number, any> = {}
      if (chemicalIds.length > 0) {
        const { data: chemicalsData } = await supabase
          .from("chemicals")
          .select("*")
          .in("id", chemicalIds)
        chemicalsMap = (chemicalsData || []).reduce((acc, chem) => {
          acc[chem.id] = chem
          return acc
        }, {} as Record<number, any>)
      }
      // Attach chemical details to assignments
      const assignments = (assignmentsRaw || []).map(a => ({
        ...a,
        chemicals: chemicalsMap[a.chemical_id] || null,
      }))
      setAssignments(assignments)
    } catch (error) {
      console.error("Error loading assignments:", error)
      toast.error("Failed to load assigned chemicals.", { position: "bottom-left" })
    } finally {
      setLoading(false)
    }
  }

  // For non-staff: fetch all chemicals with stock assigned to user's location/region
  const loadChemicals = useCallback(async () => {
    if (!user) return
    try {
      setLoading(true)
      const supabase = createClient()
      
      let locationIds: number[] = []
      
      const roleName: string = (user as any).user_roles?.name ?? ""

      // Get location IDs based on user's role and region/location
      if (roleName === "Regional Store Keeper" || roleName === "Regional Manager") {
        // Regional keepers/managers see all chemicals in their region
        const regionId = (user as any).region_id
        if (regionId) {
          const { data: regionLocs } = await supabase
            .from("qcc_locations")
            .select("id")
            .eq("region_id", regionId)
          locationIds = (regionLocs || []).map((l: any) => l.id)
        }
      } else if (
        roleName === "District Store Keeper" ||
        roleName === "District Officer" ||
        roleName === "District Manager"
      ) {
        // District keepers/officers see only their location chemicals
        const locId = (user as any).location_id
        if (locId) locationIds = [locId]
      } else if (
        roleName === "Admin" ||
        roleName === "Head Office Central Stores Keeper" ||
        roleName === "Head Office Executive"
      ) {
        // HO/Admin see all chemicals — no filter
        locationIds = []
      } else {
        // Default to user's location
        const locId = (user as any).location_id
        if (locId) locationIds = [locId]
      }
      
      // Query chemical_stock joined with chemicals — no joined-column ordering/filtering in Supabase
      let stockQuery = supabase
        .from("chemical_stock")
        .select("chemical_id, current_stock, unit_price, location_id, chemicals(id, name, description, measurement_unit, safety_notes, active, created_at, updated_at)")

      // Apply location filter if we have specific locations
      if (locationIds.length > 0) {
        stockQuery = stockQuery.in("location_id", locationIds)
      }

      const { data: stockData, error } = await stockQuery
      
      if (error) {
        console.error("[v0] Error loading chemicals with stock:", error)
        toast.error("Failed to load chemicals. Please try again.", { position: "bottom-left" })
        return
      }
      
      // Extract unique chemicals from stock data, applying client-side search + sort
      const uniqueChemicals = new Map<number, any>()
      ;(stockData || []).forEach(stock => {
        const chem = stock.chemicals as any
        if (!chem) return
        // Client-side search filter
        if (searchTerm && !chem.name?.toLowerCase().includes(searchTerm.toLowerCase())) return
        if (!uniqueChemicals.has(chem.id)) {
          uniqueChemicals.set(chem.id, {
            ...chem,
            current_stock: stock.current_stock,
            unit_price: stock.unit_price,
            location_id: stock.location_id,
          })
        }
      })

      // Sort by name client-side
      const sorted = Array.from(uniqueChemicals.values()).sort((a, b) => a.name.localeCompare(b.name))
      setChemicals(sorted)
    } catch (error) {
      console.error("[v0] Error loading chemicals:", error)
      toast.error("Failed to load chemicals. Please try again.", { position: "bottom-left" })
    } finally {
      setLoading(false)
    }
  }, [user, searchTerm])

  const loadDeactivatedChemicals = useCallback(async () => {
    if (!user) return
    try {
      setDeactivatedLoading(true)
      const supabase = createClient()
      let query = supabase.from("chemicals").select("*").eq("active", false).order("name")
      if (searchTerm) {
        query = query.ilike("name", `%${searchTerm}%`)
      }
      const { data, error } = await query
      if (error) {
        toast.error("Failed to load deactivated chemicals.", { position: "bottom-left" })
        return
      }
      setDeactivatedChemicals(data || [])
    } catch (error) {
      toast.error("Failed to load deactivated chemicals.", { position: "bottom-left" })
    } finally {
      setDeactivatedLoading(false)
    }
  }, [user, searchTerm])

  const loadStockLevels = useCallback(async () => {
    try {
      setStockLevelsLoading(true)
      const supabase = createClient()
      const { data, error } = await supabase
        .from("chemical_stock")
        .select(`
          id,
          current_stock,
          minimum_stock,
          maximum_stock,
          chemicals(name, measurement_unit),
          qcc_locations(name, type)
        `)
        .order("current_stock", { ascending: true })
      if (error) throw error
      const rows = (data || []).map((row: any) => ({
        id: row.id,
        chemical_name: row.chemicals?.name || "Unknown",
        unit: row.chemicals?.measurement_unit || "units",
        location_name: row.qcc_locations?.name || "Unknown",
        location_type: row.qcc_locations?.type || "",
        current_stock: row.current_stock ?? 0,
        minimum_stock: row.minimum_stock ?? 0,
        maximum_stock: row.maximum_stock ?? null,
      }))
      setStockLevels(rows)
    } catch (error) {
      toast.error("Failed to load stock levels.")
    } finally {
      setStockLevelsLoading(false)
    }
  }, [])

  const handleView = useCallback((chemical: Chemical) => {
    setViewingChemical(chemical)
    setViewDialog(true)
  }, [])

  const handleEdit = useCallback((chemical: Chemical) => {
    if (!canEdit(chemical.created_by || 0, "chemicals")) {
      showErrorToast.operationFailed("You don't have permission to edit this chemical.")
      return
    }

    setEditingChemical(chemical)
    setEditForm({
      name: chemical.name,
      description: chemical.description || "",
      measurement_unit: chemical.measurement_unit,
      safety_notes: chemical.safety_notes || "",
    })
    setEditDialog(true)
  }, [canEdit])

  const handleSaveEdit = useCallback(async () => {
    if (!editingChemical) return

    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("chemicals")
        .update({
          name: editForm.name,
          description: editForm.description,
          measurement_unit: editForm.measurement_unit,
          safety_notes: editForm.safety_notes,
          updated_at: new Date().toISOString(),
        })
        .eq("id", editingChemical.id)

      if (error) {
        console.error("Error updating chemical:", error)
        showErrorToast.chemicalUpdateFailed(error.message)
        return
      }

      showSuccessToast.chemicalUpdated(editForm.name)

      setEditDialog(false)
      setEditingChemical(null)
      loadChemicals()
      onStatsUpdate()
    } catch (error) {
      console.error("Error updating chemical:", error)
      showErrorToast.chemicalUpdateFailed()
    }
  }, [editingChemical, editForm, onStatsUpdate, loadChemicals])

  const handleDelete = useCallback(async (chemical: Chemical) => {
    if (!canDelete(chemical.created_by || 0, "chemicals")) {
      showErrorToast.operationFailed("You don't have permission to delete this chemical.")
      return
    }

    if (!confirm("Are you sure you want to deactivate this chemical?")) {
      return
    }

    try {
      const supabase = createClient()
      const { error } = await supabase.from("chemicals").update({ active: false }).eq("id", chemical.id)

      if (error) {
        console.error("Error deactivating chemical:", error)
        showErrorToast.chemicalDeleteFailed(error.message)
        return
      }

      showSuccessToast.chemicalDeleted(chemical.name)

      loadChemicals()
      onStatsUpdate()
    } catch (error) {
      console.error("Error deactivating chemical:", error)
      showErrorToast.chemicalDeleteFailed()
    }
  }, [canDelete, loadChemicals, onStatsUpdate])

  const handleRestore = useCallback(async (chemical: Chemical) => {
    if (!confirm(`Restore "${chemical.name}" and make it active again?`)) return
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("chemicals")
        .update({ active: true, updated_at: new Date().toISOString() })
        .eq("id", chemical.id)
      if (error) {
        toast.error("Failed to restore chemical.", { position: "bottom-left" })
        return
      }
      toast.success(`"${chemical.name}" has been restored successfully.`, { position: "bottom-left" })
      loadDeactivatedChemicals()
      loadChemicals()
      onStatsUpdate()
    } catch (error) {
      toast.error("Failed to restore chemical.", { position: "bottom-left" })
    }
  }, [loadChemicals, loadDeactivatedChemicals, onStatsUpdate])

  const [permanentDeleteDialog, setPermanentDeleteDialog] = useState(false)
  const [chemicalToDelete, setChemicalToDelete] = useState<Chemical | null>(null)
  const [permanentDeleteConfirm, setPermanentDeleteConfirm] = useState("")
  const [permanentDeleteLoading, setPermanentDeleteLoading] = useState(false)

  const handlePermanentDelete = useCallback(async () => {
    if (!chemicalToDelete) return
    if (permanentDeleteConfirm !== chemicalToDelete.name) {
      toast.error("Name does not match. Please type the exact chemical name to confirm.")
      return
    }
    setPermanentDeleteLoading(true)
    try {
      const supabase = createClient()
      const chemId = chemicalToDelete.id

      // Check for related records in ALL chemical-related tables
      // We explicitly check chemical-related tables, NOT user/role/auth tables
      const [receipts, issuances, stock, returns, inspections, inspectionBatches, tallyCards, requisitionItems, issuanceItems] = await Promise.all([
        supabase.from("chemical_receipts").select("id", { count: "exact", head: true }).eq("chemical_id", chemId),
        supabase.from("chemical_issuances").select("id", { count: "exact", head: true }).eq("chemical_id", chemId),
        supabase.from("chemical_stock").select("id", { count: "exact", head: true }).eq("chemical_id", chemId),
        supabase.from("material_return_items").select("id", { count: "exact", head: true }).eq("chemical_id", chemId),
        supabase.from("chemical_inspections").select("id", { count: "exact", head: true }).eq("chemical_id", chemId),
        supabase.from("inspection_batches").select("id", { count: "exact", head: true }).eq("chemical_id", chemId),
        supabase.from("tally_cards").select("id", { count: "exact", head: true }).eq("chemical_id", chemId),
        supabase.from("requisition_items").select("id", { count: "exact", head: true }).eq("chemical_id", chemId),
        supabase.from("issuance_items").select("id", { count: "exact", head: true }).eq("chemical_id", chemId),
      ])

      const relatedCounts = {
        receipts: receipts.count ?? 0,
        issuances: issuances.count ?? 0,
        stock: stock.count ?? 0,
        returns: returns.count ?? 0,
        inspections: inspections.count ?? 0,
        inspection_batches: inspectionBatches.count ?? 0,
        tally_cards: tallyCards.count ?? 0,
        requisitions: requisitionItems.count ?? 0,
        issuance_items: issuanceItems.count ?? 0,
      }
      const totalRelated = Object.values(relatedCounts).reduce((a, b) => a + b, 0)

      if (totalRelated > 0) {
        const details = Object.entries(relatedCounts)
          .filter(([, count]) => count > 0)
          .map(([type, count]) => `${count} ${type}`)
          .join(", ")
        toast.error(`Cannot delete: This chemical has related records (${details}). Deactivate instead.`)
        return
      }

      // Safe to delete - no related chemical transaction records
      const { error } = await supabase.from("chemicals").delete().eq("id", chemId)
      if (error) {
        // Handle foreign key constraint errors gracefully
        if (error.message.includes("violates foreign key constraint")) {
          toast.error("Cannot delete: This chemical is referenced by other records. Please deactivate instead.")
        } else {
          toast.error(`Failed to delete: ${error.message}`)
        }
        return
      }
      toast.success(`"${chemicalToDelete.name}" permanently deleted.`)
      setPermanentDeleteDialog(false)
      setChemicalToDelete(null)
      setPermanentDeleteConfirm("")
      loadChemicals()
      loadDeactivatedChemicals()
      onStatsUpdate()
    } catch (err: any) {
      toast.error(err.message || "Failed to permanently delete chemical.")
    } finally {
      setPermanentDeleteLoading(false)
    }
  }, [chemicalToDelete, permanentDeleteConfirm, loadChemicals, loadDeactivatedChemicals, onStatsUpdate])

  const openPermanentDeleteDialog = (chemical: Chemical) => {
    setChemicalToDelete(chemical)
    setPermanentDeleteConfirm("")
    setPermanentDeleteDialog(true)
  }

  if (loading) {
    return (
      <Card className="border shadow-sm">
        <CardHeader className="pb-3 space-y-1.5">
          <div className="h-5 w-40 rounded-md bg-muted animate-pulse" />
          <div className="h-3 w-64 rounded-md bg-muted animate-pulse" />
        </CardHeader>
        <CardContent className="pt-0">
          <div className="mb-3 h-8 w-56 rounded-md bg-muted animate-pulse" />
          <div className="rounded-md border overflow-hidden">
            <div className="flex gap-4 px-4 py-3 border-b bg-muted/40">
              {["Chemical", "Unit", "Stock", "Actions"].map((h) => (
                <div key={h} className="h-3 flex-1 rounded bg-muted animate-pulse" />
              ))}
            </div>
            {[...Array(8)].map((_, i) => (
              <div key={i} className="flex gap-4 px-4 py-3 border-b last:border-0">
                <div className="h-3 flex-1 rounded bg-muted animate-pulse" style={{ opacity: 1 - i * 0.08 }} />
                <div className="h-3 w-16 rounded bg-muted animate-pulse" style={{ opacity: 1 - i * 0.08 }} />
                <div className="h-3 w-16 rounded bg-muted animate-pulse" style={{ opacity: 1 - i * 0.08 }} />
                <div className="h-3 w-20 rounded bg-muted animate-pulse" style={{ opacity: 1 - i * 0.08 }} />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <Card className="backdrop-blur-sm bg-background/95 border-border/50">
        {user?.user_roles.name.includes("Staff") ? (
          <>
            <div className="p-4 bg-yellow-50 border-l-4 border-yellow-400 mb-4 rounded">
              <span className="font-semibold text-yellow-700">Action Required:</span> Please confirm all assigned chemicals before use.
            </div>
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-foreground">
                    <Package className="h-5 w-5 text-primary" />
                    My Assigned Chemicals
                  </CardTitle>
                  <CardDescription>
                    View, confirm, and use chemicals assigned to you for management.
                  </CardDescription>
                </div>
              </div>
            </CardHeader>
            <CardContent>
              {assignments.length === 0 ? (
                <div className="text-center py-12 bg-gradient-to-br from-background to-muted/20 rounded-lg border border-border/50">
                  <Package className="h-16 w-16 text-muted-foreground mx-auto mb-4 opacity-40" />
                  <h3 className="text-xl font-semibold mb-2">No Chemicals Assigned</h3>
                  <p className="text-muted-foreground mb-6 max-w-md mx-auto">
                    {searchTerm
                      ? "No assigned chemicals match your search criteria."
                      : "No chemicals have been assigned to you for management yet."}
                  </p>
                  <div className="bg-amber-50 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-800 rounded-lg p-4 max-w-md mx-auto">
                    <p className="text-sm text-amber-900 dark:text-amber-100">
                      Please contact your <span className="font-semibold">Store Keeper</span> to request chemical assignments for your role.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {assignments.map((assignment) => (
                    <Card key={assignment.id} className="border shadow-sm flex flex-col">
                      <CardHeader>
                        <div className="flex items-center gap-2">
                          <Package className="h-5 w-5 text-primary" />
                          <span className="font-semibold text-lg">{assignment.chemicals?.name}</span>
                        </div>
                        <CardDescription className="mt-1 text-sm text-muted-foreground">
                          {assignment.chemicals?.description}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="flex-1 flex flex-col gap-2">
                        <div className="flex flex-wrap gap-2">
                          <Badge variant="secondary">{assignment.chemicals?.measurement_unit}</Badge>
                          <Badge variant="secondary">Assigned: {assignment.quantity_assigned || "N/A"}</Badge>
                          <Badge variant={assignment.active ? "default" : "secondary"}>
                            {assignment.active ? "Active" : "Inactive"}
                          </Badge>
                          <Badge variant={assignment.confirmed ? "default" : "secondary"}>
                            {assignment.confirmed ? "Confirmed" : "Not Confirmed"}
                          </Badge>
                          <Badge variant={assignment.chemical_usage?.length > 0 ? "default" : "secondary"}>
                            {assignment.chemical_usage?.length > 0 ? "Used" : "Not Used"}
                          </Badge>
                        </div>
                        <div className="mt-2 flex gap-2">
                          {!assignment.confirmed && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={async () => {
                                const supabase = createClient()
                                const { error } = await supabase
                                  .from("chemical_assignments")
                                  .update({ confirmed: true, confirmed_at: new Date().toISOString() })
                                  .eq("id", assignment.id)
                                if (!error) {
                                  toast.success("Chemical confirmed for use.", { position: "bottom-left" })
                                  loadAssignments()
                                } else {
                                  toast.error("Failed to confirm chemical.", { position: "bottom-left" })
                                }
                              }}
                            >
                              Confirm
                            </Button>
                          )}
                          {assignment.confirmed && (
                            <Button
                              variant="default"
                              size="sm"
                              onClick={async () => {
                                const supabase = createClient()
                                const { error } = await supabase
                                  .from("chemical_usage")
                                  .insert({
                                    user_id: user.id,
                                    chemical_id: assignment.chemical_id,
                                    assignment_id: assignment.id,
                                    used_at: new Date().toISOString(),
                                    keeper_id: assignment.issued_by,
                                  })
                                if (!error) {
                                  toast.success("Chemical usage logged.", { position: "bottom-left" })
                                  loadAssignments()
                                } else {
                                  toast.error("Failed to log usage.", { position: "bottom-left" })
                                }
                              }}
                            >
                              Use
                            </Button>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </CardContent>
          </>
        ) : (
          <>
            <CardHeader className="pb-4">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="flex items-center gap-2 text-foreground">
                    <Package className="h-5 w-5 text-primary" />
                    Chemical Inventory
                    <Badge variant="outline" className="ml-2 text-xs">
                      {user?.user_roles.name === "Admin"
                        ? "Global Access"
                        : user?.user_roles.name.includes("Regional")
                          ? "Regional Access"
                          : user?.user_roles.name.includes("District")
                            ? "District Access"
                            : "Limited Access"}
                    </Badge>
                  </CardTitle>
                  <CardDescription>
                    Manage your chemical inventory with detailed information and safety notes
                  </CardDescription>
                </div>
                <div className="flex gap-2 flex-wrap">
                  {user?.user_roles?.name === "Admin" && (
                    <PermissionGuard module="chemicals" action="manage_stock_levels">
                      <ChemicalStockLevels />
                    </PermissionGuard>
                  )}
                  {user?.user_roles?.name === "Admin" && (
                    <PermissionGuard module="chemicals" action="create">
                      <Button
                        onClick={() => setShowAddDialog && setShowAddDialog(true)}
                        className="gap-2 bg-primary hover:bg-primary/90"
                      >
                        <Package className="h-4 w-4" />
                        Add Chemical
                      </Button>
                    </PermissionGuard>
                  )}
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <Tabs value={activeTab} onValueChange={setActiveTab}>
                <TabsList className="mb-4">
                  <TabsTrigger value="active">
                    Active
                    <Badge variant="secondary" className="ml-2 text-xs">{chemicals.length}</Badge>
                  </TabsTrigger>
                  <TabsTrigger value="deactivated">
                    Deactivated
                    {deactivatedChemicals.length > 0 && (
                      <Badge variant="outline" className="ml-2 text-xs">{deactivatedChemicals.length}</Badge>
                    )}
                  </TabsTrigger>
                  {(user?.user_roles?.name === "Head Office Executive" || user?.user_roles?.name === "Head Office Account Head") && (
                    <TabsTrigger value="stock-levels">
                      Stock Levels
                    </TabsTrigger>
                  )}
                </TabsList>

                <TabsContent value="active">
                  {chemicals.length === 0 ? (
                    <div className="text-center py-12 bg-gradient-to-br from-background to-muted/20 rounded-lg border border-border/50">
                      <Package className="h-16 w-16 text-muted-foreground mx-auto mb-4 opacity-40" />
                      <h3 className="text-xl font-semibold mb-2">No Stock Assigned</h3>
                      <p className="text-muted-foreground mb-6 max-w-md mx-auto">
                        {searchTerm
                          ? "No chemicals match your search criteria for your location."
                          : "No chemical stock has been assigned to your location yet."}
                      </p>
                      <div className="bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800 rounded-lg p-4 max-w-md mx-auto">
                        <p className="text-sm text-blue-900 dark:text-blue-100">
                          Please contact your <span className="font-semibold">Store Keeper</span> or <span className="font-semibold">Location Manager</span> to request chemical stock allocation for your location.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead>Unit</TableHead>
                            <TableHead>Safety Notes</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {chemicals.map((chemical) => (
                            <TableRow key={chemical.id}>
                              <TableCell className="font-medium">{chemical.name}</TableCell>
                              <TableCell className="max-w-xs truncate">{chemical.description}</TableCell>
                              <TableCell>
                                <Badge variant="secondary">{chemical.measurement_unit}</Badge>
                              </TableCell>
                              <TableCell className="max-w-xs truncate">
                                {chemical.safety_notes && (
                                  <div className="flex items-center gap-1">
                                    <AlertTriangle className="h-3 w-3 text-warning" />
                                    <span className="truncate">{chemical.safety_notes}</span>
                                  </div>
                                )}
                              </TableCell>
                              <TableCell>
                                <Badge variant="default">Active</Badge>
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <Button variant="ghost" size="sm" onClick={() => handleView(chemical)}>
                                    <Eye className="h-4 w-4" />
                                  </Button>
                                  <PermissionGuard module="chemicals" action="update" ownerId={chemical.created_by}>
                                    <Button variant="ghost" size="sm" onClick={() => handleEdit(chemical)}>
                                      <Edit className="h-4 w-4" />
                                    </Button>
                                  </PermissionGuard>
                                  <PermissionGuard module="chemicals" action="delete" ownerId={chemical.created_by}>
                                    <Button variant="ghost" size="sm" onClick={() => handleDelete(chemical)} title="Deactivate chemical">
                                      <Trash2 className="h-4 w-4" />
                                    </Button>
                                  </PermissionGuard>
                                  {user?.user_roles?.name === "Admin" && (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                      onClick={() => openPermanentDeleteDialog(chemical)}
                                      title="Permanently delete (Admin only)"
                                    >
                                      <ShieldAlert className="h-4 w-4" />
                                    </Button>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </TabsContent>

                <TabsContent value="deactivated">
                  {deactivatedLoading ? (
                    <div className="flex items-center justify-center py-8 text-muted-foreground">Loading deactivated chemicals...</div>
                  ) : deactivatedChemicals.length === 0 ? (
                    <div className="text-center py-12 bg-gradient-to-br from-background to-muted/20 rounded-lg border border-border/50">
                      <Package className="h-16 w-16 text-muted-foreground mx-auto mb-4 opacity-40" />
                      <h3 className="text-xl font-semibold mb-2">No Deactivated Chemicals</h3>
                      <p className="text-muted-foreground max-w-md mx-auto">Deactivated chemicals will appear here and can be restored.</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Name</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead>Unit</TableHead>
                            <TableHead>Safety Notes</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {deactivatedChemicals.map((chemical) => (
                            <TableRow key={chemical.id} className="opacity-75">
                              <TableCell className="font-medium">{chemical.name}</TableCell>
                              <TableCell className="max-w-xs truncate">{chemical.description}</TableCell>
                              <TableCell>
                                <Badge variant="secondary">{chemical.measurement_unit}</Badge>
                              </TableCell>
                              <TableCell className="max-w-xs truncate">
                                {chemical.safety_notes && (
                                  <div className="flex items-center gap-1">
                                    <AlertTriangle className="h-3 w-3 text-warning" />
                                    <span className="truncate">{chemical.safety_notes}</span>
                                  </div>
                                )}
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="flex items-center justify-end gap-2">
                                  <Button variant="ghost" size="sm" onClick={() => handleView(chemical)}>
                                    <Eye className="h-4 w-4" />
                                  </Button>
                                  <PermissionGuard module="chemicals" action="update" ownerId={chemical.created_by}>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => handleRestore(chemical)}
                                      className="text-primary hover:text-primary"
                                      title="Restore chemical"
                                    >
                                      <RotateCcw className="h-4 w-4" />
                                    </Button>
                                  </PermissionGuard>
                                  {user?.user_roles?.name === "Admin" && (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="text-red-600 hover:text-red-700 hover:bg-red-50"
                                      onClick={() => openPermanentDeleteDialog(chemical)}
                                      title="Permanently delete (Admin only)"
                                    >
                                      <ShieldAlert className="h-4 w-4" />
                                    </Button>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    </div>
                  )}
                </TabsContent>

                {(user?.user_roles?.name === "Head Office Executive" || user?.user_roles?.name === "Head Office Account Head") && (
                  <TabsContent value="stock-levels">
                    {stockLevelsLoading ? (
                      <div className="flex items-center justify-center py-8 text-muted-foreground">Loading stock levels...</div>
                    ) : stockLevels.length === 0 ? (
                      <div className="text-center py-12 bg-gradient-to-br from-background to-muted/20 rounded-lg border border-border/50">
                        <Package className="h-16 w-16 text-muted-foreground mx-auto mb-4 opacity-40" />
                        <h3 className="text-xl font-semibold mb-2">No Stock Data</h3>
                        <p className="text-muted-foreground max-w-md mx-auto">No stock level data is available yet.</p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow>
                              <TableHead>Chemical</TableHead>
                              <TableHead>Location</TableHead>
                              <TableHead>Type</TableHead>
                              <TableHead className="text-right">Current Stock</TableHead>
                              <TableHead className="text-right">Min Stock</TableHead>
                              <TableHead className="text-right">Max Stock</TableHead>
                              <TableHead>Status</TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {stockLevels.map((row) => {
                              const isCritical = row.current_stock === 0
                              const isLow = row.current_stock > 0 && row.minimum_stock > 0 && row.current_stock < row.minimum_stock
                              const isOk = !isCritical && !isLow
                              return (
                                <TableRow key={row.id} className={isCritical ? "bg-red-50/50 dark:bg-red-950/10" : isLow ? "bg-amber-50/50 dark:bg-amber-950/10" : ""}>
                                  <TableCell className="font-medium">{row.chemical_name}</TableCell>
                                  <TableCell className="max-w-[160px] truncate">{row.location_name}</TableCell>
                                  <TableCell>
                                    <Badge variant="outline" className="text-xs">{row.location_type}</Badge>
                                  </TableCell>
                                  <TableCell className="text-right font-semibold">
                                    {row.current_stock.toLocaleString()} {row.unit}
                                  </TableCell>
                                  <TableCell className="text-right text-muted-foreground">
                                    {row.minimum_stock > 0 ? row.minimum_stock.toLocaleString() : "—"}
                                  </TableCell>
                                  <TableCell className="text-right text-muted-foreground">
                                    {row.maximum_stock ? row.maximum_stock.toLocaleString() : "—"}
                                  </TableCell>
                                  <TableCell>
                                    {isCritical ? (
                                      <Badge variant="destructive" className="gap-1 text-xs">
                                        <AlertTriangle className="h-3 w-3" /> Out of Stock
                                      </Badge>
                                    ) : isLow ? (
                                      <Badge variant="outline" className="gap-1 text-xs text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-400 dark:bg-amber-950/30 dark:border-amber-800">
                                        <TrendingDown className="h-3 w-3" /> Low Stock
                                      </Badge>
                                    ) : (
                                      <Badge variant="outline" className="gap-1 text-xs text-green-700 bg-green-50 border-green-200 dark:text-green-400 dark:bg-green-950/30 dark:border-green-800">
                                        <CheckCircle className="h-3 w-3" /> Adequate
                                      </Badge>
                                    )}
                                  </TableCell>
                                </TableRow>
                              )
                            })}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </TabsContent>
                )}
              </Tabs>
            </CardContent>
          </>
        )}
      </Card>

      <Dialog open={viewDialog} onOpenChange={setViewDialog}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Chemical Details</DialogTitle>
            <DialogDescription>View chemical information and safety notes.</DialogDescription>
          </DialogHeader>
          {viewingChemical && (
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label className="font-medium">Chemical Name</Label>
                <p className="text-sm text-muted-foreground">{viewingChemical.name}</p>
              </div>
              <div className="grid gap-2">
                <Label className="font-medium">Description</Label>
                <p className="text-sm text-muted-foreground">{viewingChemical.description || "No description"}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label className="font-medium">Measurement Unit</Label>
                  <Badge variant="secondary">{viewingChemical.measurement_unit}</Badge>
                </div>
                <div className="grid gap-2">
                  <Label className="font-medium">Status</Label>
                  <Badge variant={viewingChemical.active ? "default" : "secondary"}>
                    {viewingChemical.active ? "Active" : "Inactive"}
                  </Badge>
                </div>
              </div>
              <div className="grid gap-2">
                <Label className="font-medium">Safety Notes</Label>
                <p className="text-sm text-muted-foreground">{viewingChemical.safety_notes || "No safety notes"}</p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setViewDialog(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={editDialog} onOpenChange={setEditDialog}>
        <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Edit Chemical</DialogTitle>
            <DialogDescription>Update the chemical information below.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="edit-name">Chemical Name</Label>
              <Input
                id="edit-name"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                placeholder="Enter chemical name"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-description">Description</Label>
              <Textarea
                id="edit-description"
                value={editForm.description}
                onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                placeholder="Enter chemical description"
                rows={3}
              />
            </div>
            <div className="grid grid-cols-1 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="edit-unit">Measurement Unit</Label>
                <Select
                  value={editForm.measurement_unit}
                  onValueChange={(value) => setEditForm({ ...editForm, measurement_unit: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select unit" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Liters">Liters (L)</SelectItem>
                    <SelectItem value="Kilograms">Kilograms (Kg)</SelectItem>
                    <SelectItem value="Cans">Cans</SelectItem>
                    <SelectItem value="Bags">Bags</SelectItem>
                    <SelectItem value="Units">Units</SelectItem>
                    <SelectItem value="Bottles">Bottles</SelectItem>
                    <SelectItem value="Gallons">Gallons</SelectItem>
                    <SelectItem value="Tons">Metric Tons</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-safety">Safety Notes</Label>
              <Textarea
                id="edit-safety"
                value={editForm.safety_notes}
                onChange={(e) => setEditForm({ ...editForm, safety_notes: e.target.value })}
                placeholder="Enter safety notes and precautions"
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveEdit}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Admin Permanent Delete Confirmation Dialog ── */}
      <Dialog open={permanentDeleteDialog} onOpenChange={(v) => { setPermanentDeleteDialog(v); if (!v) { setChemicalToDelete(null); setPermanentDeleteConfirm("") } }}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-600">
              <ShieldAlert className="h-5 w-5" />
              Permanently Delete Chemical
            </DialogTitle>
            <DialogDescription>
              This action <strong>cannot be undone</strong>. The chemical and all its associated records will be permanently removed from the database.
            </DialogDescription>
          </DialogHeader>
          {chemicalToDelete && (
            <div className="space-y-4 py-2">
              <div className="rounded-lg border border-red-200 bg-red-50 p-4 space-y-1">
                <p className="text-sm font-semibold text-red-800">{chemicalToDelete.name}</p>
                <p className="text-xs text-red-700">{chemicalToDelete.description || "No description"}</p>
                <p className="text-xs text-red-600">Unit: {chemicalToDelete.measurement_unit}</p>
              </div>
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 space-y-1">
                <p className="font-semibold">Safety Check:</p>
                <ul className="list-disc list-inside space-y-0.5 text-amber-700">
                  <li>Only the chemical record will be deleted</li>
                  <li>If receipts, issuances, stock, or inspections exist, deletion will be blocked</li>
                  <li>User accounts, roles, sections, and authentication data are <strong>never</strong> affected</li>
                  <li>Consider using <strong>Deactivate</strong> instead to preserve historical data</li>
                </ul>
              </div>
              <div className="space-y-2">
                <Label htmlFor="delete-confirm" className="text-sm font-medium">
                  Type <span className="font-mono font-bold text-red-700">{chemicalToDelete.name}</span> to confirm permanent deletion:
                </Label>
                <Input
                  id="delete-confirm"
                  value={permanentDeleteConfirm}
                  onChange={(e) => setPermanentDeleteConfirm(e.target.value)}
                  placeholder={`Type "${chemicalToDelete.name}" to confirm`}
                  className="border-red-300 focus:border-red-500"
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => { setPermanentDeleteDialog(false); setChemicalToDelete(null); setPermanentDeleteConfirm("") }}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handlePermanentDelete}
              disabled={permanentDeleteLoading || permanentDeleteConfirm !== (chemicalToDelete?.name ?? "")}
            >
              {permanentDeleteLoading ? "Deleting..." : "Permanently Delete"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}

export const ChemicalList = memo(ChemicalListComponent)
