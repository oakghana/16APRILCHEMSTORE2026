"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { usePermissions } from "@/lib/permissions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"
import { Edit2, Save, X, Loader2, Settings, AlertCircle } from "lucide-react"

interface ChemicalStock {
  id: number
  chemical_id: number
  chemical_name: string
  location_id: number
  location_name: string
  location_type: string
  current_stock: number
  minimum_stock: number | null
  maximum_stock: number | null
  unit_price: number | null
  measurement_unit: string
}

interface LocationTypeDefaults {
  location_type: "Central" | "Regional" | "District"
  minimum_stock: number | null
  maximum_stock: number | null
}

const LOCATION_TYPES = ["Central", "Regional", "District"] as const

export function ChemicalStockLevels() {
  const { user } = usePermissions()
  const [open, setOpen] = useState(false)
  const [activeTab, setActiveTab] = useState("individual")
  
  // Individual tab state - ALL hooks must be called before any early returns
  const [stocks, setStocks] = useState<ChemicalStock[]>([])
  const [editing, setEditing] = useState<number | null>(null)
  const [editValues, setEditValues] = useState<{ min: string; max: string }>({ min: "", max: "" })
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(false)

  // Default tab state
  const [locationTypeDefaults, setLocationTypeDefaults] = useState<LocationTypeDefaults[]>([
    { location_type: "Central", minimum_stock: null, maximum_stock: null },
    { location_type: "Regional", minimum_stock: null, maximum_stock: null },
    { location_type: "District", minimum_stock: null, maximum_stock: null },
  ])
  const [editingDefault, setEditingDefault] = useState<string | null>(null)
  const [editDefaultValues, setEditDefaultValues] = useState<{ min: string; max: string }>({ min: "", max: "" })
  const [savingDefault, setSavingDefault] = useState(false)
  const [loadingDefaults, setLoadingDefaults] = useState(false)
  
  // Check permission - only Admin can access this (must be AFTER all hooks)
  const isAdmin = user?.user_roles?.name === "Admin"

  useEffect(() => {
    if (open) {
      loadStockLevels()
      loadLocationTypeDefaults()
    }
  }, [open])

  // ========== INDIVIDUAL TAB ==========

  const loadStockLevels = async () => {
    setLoading(true)
    try {
      const supabase = createClient()

      const { data: stockRows, error: stockErr } = await supabase
        .from("chemical_stock")
        .select("id, chemical_id, location_id, current_stock, minimum_stock, maximum_stock, unit_price")
        .order("id", { ascending: true })

      if (stockErr) throw stockErr
      if (!stockRows || stockRows.length === 0) {
        setStocks([])
        return
      }

      const chemIds = [...new Set(stockRows.map((r) => r.chemical_id))]
      const { data: chemicals } = await supabase
        .from("chemicals")
        .select("id, name, measurement_unit")
        .in("id", chemIds)

      const locIds = [...new Set(stockRows.map((r) => r.location_id))]
      const { data: locations } = await supabase
        .from("qcc_locations")
        .select("id, name, type")
        .in("id", locIds)

      const chemMap: Record<number, any> = {}
      ;(chemicals || []).forEach((c) => (chemMap[c.id] = c))
      const locMap: Record<number, any> = {}
      ;(locations || []).forEach((l) => (locMap[l.id] = l))

      const formatted: ChemicalStock[] = stockRows.map((s) => ({
        id: s.id,
        chemical_id: s.chemical_id,
        chemical_name: chemMap[s.chemical_id]?.name ?? "Unknown",
        location_id: s.location_id,
        location_name: locMap[s.location_id]?.name ?? "Unknown",
        location_type: locMap[s.location_id]?.type ?? "Regional",
        current_stock: s.current_stock ?? 0,
        minimum_stock: s.minimum_stock,
        maximum_stock: s.maximum_stock,
        unit_price: s.unit_price,
        measurement_unit: chemMap[s.chemical_id]?.measurement_unit ?? "",
      }))

      setStocks(formatted)
    } catch (err: any) {
      toast.error(err.message || "Failed to load stock levels")
    } finally {
      setLoading(false)
    }
  }

  const startEdit = (stock: ChemicalStock) => {
    setEditing(stock.id)
    setEditValues({
      min: stock.minimum_stock != null ? String(stock.minimum_stock) : "",
      max: stock.maximum_stock != null ? String(stock.maximum_stock) : "",
    })
  }

  const cancelEdit = () => {
    setEditing(null)
    setEditValues({ min: "", max: "" })
  }

  const handleSave = async (stockId: number) => {
    setSaving(true)
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("chemical_stock")
        .update({
          minimum_stock: editValues.min !== "" ? Number(editValues.min) : null,
          maximum_stock: editValues.max !== "" ? Number(editValues.max) : null,
        })
        .eq("id", stockId)

      if (error) throw error

      toast.success("Stock levels updated")
      setEditing(null)
      setStocks((prev) =>
        prev.map((s) =>
          s.id === stockId
            ? {
                ...s,
                minimum_stock: editValues.min !== "" ? Number(editValues.min) : null,
                maximum_stock: editValues.max !== "" ? Number(editValues.max) : null,
              }
            : s,
        ),
      )
    } catch (err: any) {
      toast.error(err.message || "Failed to save stock levels")
    } finally {
      setSaving(false)
    }
  }

  const getStatus = (stock: ChemicalStock) => {
    if (stock.minimum_stock != null && stock.current_stock <= stock.minimum_stock) {
      return <Badge className="bg-red-100 text-red-700 text-xs">Low Stock</Badge>
    }
    if (stock.maximum_stock != null && stock.current_stock >= stock.maximum_stock) {
      return <Badge className="bg-amber-100 text-amber-700 text-xs">Max Reached</Badge>
    }
    return <Badge className="bg-green-100 text-green-700 text-xs">Normal</Badge>
  }

  // ========== DEFAULT TAB ==========

  const loadLocationTypeDefaults = async () => {
    setLoadingDefaults(true)
    try {
      const supabase = createClient()

      // Try to load stored defaults from a metadata table or use defaults
      // For now, we'll show the form empty and let admins set values
      // In a real scenario, you might store these in a table like `location_type_stock_defaults`

      // You could implement this by creating a migration to store defaults
      // For now, we'll just initialize empty values
    } catch (err: any) {
      console.error(err)
    } finally {
      setLoadingDefaults(false)
    }
  }

  const startEditDefault = (locationType: string) => {
    const defaults = locationTypeDefaults.find((d) => d.location_type === locationType)
    if (!defaults) return

    setEditingDefault(locationType)
    setEditDefaultValues({
      min: defaults.minimum_stock != null ? String(defaults.minimum_stock) : "",
      max: defaults.maximum_stock != null ? String(defaults.maximum_stock) : "",
    })
  }

  const cancelEditDefault = () => {
    setEditingDefault(null)
    setEditDefaultValues({ min: "", max: "" })
  }

  const handleSaveDefault = async (locationType: string) => {
    setSavingDefault(true)
    try {
      // Update local state - in a real app, you'd store this in the database
      setLocationTypeDefaults((prev) =>
        prev.map((d) =>
          d.location_type === locationType
            ? {
                ...d,
                minimum_stock: editDefaultValues.min !== "" ? Number(editDefaultValues.min) : null,
                maximum_stock: editDefaultValues.max !== "" ? Number(editDefaultValues.max) : null,
              }
            : d,
        ),
      )

      // Optional: Apply these defaults to all locations of this type
      const shouldApply = await new Promise((resolve) => {
        const result = confirm(
          `Apply these defaults to all ${locationType} locations? This will update all existing stock records for locations of type "${locationType}".`,
        )
        resolve(result)
      })

      if (shouldApply) {
        const supabase = createClient()

        // Get all locations of this type
        const { data: locations, error: locErr } = await supabase
          .from("qcc_locations")
          .select("id")
          .eq("type", locationType)
          .eq("active", true)

        if (locErr) throw locErr

        if (locations && locations.length > 0) {
          const locIds = locations.map((l) => l.id)

          // Update all chemical_stock records for these locations
          const { error: updateErr } = await supabase
            .from("chemical_stock")
            .update({
              minimum_stock: editDefaultValues.min !== "" ? Number(editDefaultValues.min) : null,
              maximum_stock: editDefaultValues.max !== "" ? Number(editDefaultValues.max) : null,
            })
            .in("location_id", locIds)

          if (updateErr) throw updateErr
          toast.success(`Updated ${locIds.length} location(s) with new defaults`)

          // Reload individual tab data
          loadStockLevels()
        }
      }

      setEditingDefault(null)
      toast.success(`Default stock levels for ${locationType} updated`)
    } catch (err: any) {
      toast.error(err.message || "Failed to save defaults")
    } finally {
      setSavingDefault(false)
    }
  }

  // Permission check - only Admin can access this (after all hooks)
  if (!isAdmin) {
    return (
      <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm">
        <AlertCircle className="h-4 w-4" />
        <span>Insufficient permissions</span>
      </div>
    )
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2">
          <Settings className="h-4 w-4" />
          Manage Stock Levels
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-5xl w-full max-h-[90vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <DialogTitle>Set Minimum &amp; Maximum Stock Levels</DialogTitle>
        </DialogHeader>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="flex-1 flex flex-col overflow-hidden">
          <TabsList className="grid w-full grid-cols-2">
            <TabsTrigger value="individual">Individual Per Location</TabsTrigger>
            <TabsTrigger value="default">Default By Location Type</TabsTrigger>
          </TabsList>

          {/* ========== INDIVIDUAL TAB ========== */}
          <TabsContent value="individual" className="flex-1 overflow-y-auto">
            {loading ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground mr-2" />
                <span className="text-muted-foreground">Loading stock levels...</span>
              </div>
            ) : stocks.length === 0 ? (
              <div className="text-center py-16 text-muted-foreground">
                <p className="font-medium">No chemical stock records found.</p>
                <p className="text-sm mt-1">Add chemicals and assign them to locations first.</p>
              </div>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Chemical</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead className="text-right">Current Stock</TableHead>
                    <TableHead className="text-right">Unit</TableHead>
                    <TableHead className="text-right">Min Level</TableHead>
                    <TableHead className="text-right">Max Level</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-center">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {stocks.map((stock) => (
                    <TableRow key={stock.id}>
                      <TableCell className="font-medium">{stock.chemical_name}</TableCell>
                      <TableCell className="text-muted-foreground text-sm">{stock.location_name}</TableCell>
                      <TableCell className="text-right font-mono">{stock.current_stock.toLocaleString()}</TableCell>
                      <TableCell className="text-right text-muted-foreground text-sm">{stock.measurement_unit}</TableCell>
                      <TableCell className="text-right">
                        {editing === stock.id ? (
                          <Input
                            type="number"
                            min="0"
                            value={editValues.min}
                            onChange={(e) => setEditValues((v) => ({ ...v, min: e.target.value }))}
                            className="h-8 w-24 text-right ml-auto"
                            placeholder="Min"
                          />
                        ) : (
                          <span className="font-mono">{stock.minimum_stock ?? "-"}</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        {editing === stock.id ? (
                          <Input
                            type="number"
                            min="0"
                            value={editValues.max}
                            onChange={(e) => setEditValues((v) => ({ ...v, max: e.target.value }))}
                            className="h-8 w-24 text-right ml-auto"
                            placeholder="Max"
                          />
                        ) : (
                          <span className="font-mono">{stock.maximum_stock ?? "-"}</span>
                        )}
                      </TableCell>
                      <TableCell>{getStatus(stock)}</TableCell>
                      <TableCell className="text-center">
                        {editing === stock.id ? (
                          <div className="flex gap-1 justify-center">
                            <Button
                              size="sm"
                              onClick={() => handleSave(stock.id)}
                              disabled={saving}
                              className="h-7 px-2"
                            >
                              {saving ? <Loader2 className="h-3 w-3 animate-spin" /> : <Save className="h-3 w-3" />}
                            </Button>
                            <Button size="sm" variant="ghost" onClick={cancelEdit} className="h-7 px-2">
                              <X className="h-3 w-3" />
                            </Button>
                          </div>
                        ) : (
                          <Button size="sm" variant="ghost" onClick={() => startEdit(stock)} className="h-7 px-2">
                            <Edit2 className="h-3 w-3" />
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </TabsContent>

          {/* ========== DEFAULT TAB ========== */}
          <TabsContent value="default" className="flex-1 overflow-y-auto">
            {loadingDefaults ? (
              <div className="flex items-center justify-center py-16">
                <Loader2 className="h-6 w-6 animate-spin text-muted-foreground mr-2" />
                <span className="text-muted-foreground">Loading defaults...</span>
              </div>
            ) : (
              <div className="space-y-4 p-4">
                <p className="text-sm text-muted-foreground mb-6">
                  Set default minimum and maximum stock levels for each location type. These can be applied across all locations of that type to prevent delays.
                </p>

                {locationTypeDefaults.map((defaults) => (
                  <div key={defaults.location_type} className="border rounded-lg p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div>
                        <h4 className="font-semibold">{defaults.location_type} Locations</h4>
                        <p className="text-xs text-muted-foreground">
                          Applied to all {defaults.location_type.toLowerCase()} store locations
                        </p>
                      </div>
                      <Badge variant="outline">{defaults.location_type}</Badge>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <label className="text-sm font-medium">Minimum Stock Level</label>
                        {editingDefault === defaults.location_type ? (
                          <Input
                            type="number"
                            min="0"
                            value={editDefaultValues.min}
                            onChange={(e) =>
                              setEditDefaultValues((v) => ({ ...v, min: e.target.value }))
                            }
                            placeholder="e.g. 100"
                            className="h-9"
                          />
                        ) : (
                          <div className="p-2 bg-muted rounded text-sm font-mono">
                            {defaults.minimum_stock ?? "Not set"}
                          </div>
                        )}
                      </div>

                      <div className="space-y-2">
                        <label className="text-sm font-medium">Maximum Stock Level</label>
                        {editingDefault === defaults.location_type ? (
                          <Input
                            type="number"
                            min="0"
                            value={editDefaultValues.max}
                            onChange={(e) =>
                              setEditDefaultValues((v) => ({ ...v, max: e.target.value }))
                            }
                            placeholder="e.g. 1000"
                            className="h-9"
                          />
                        ) : (
                          <div className="p-2 bg-muted rounded text-sm font-mono">
                            {defaults.maximum_stock ?? "Not set"}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex gap-2 pt-2">
                      {editingDefault === defaults.location_type ? (
                        <>
                          <Button
                            size="sm"
                            onClick={() => handleSaveDefault(defaults.location_type)}
                            disabled={savingDefault}
                          >
                            {savingDefault ? (
                              <>
                                <Loader2 className="h-3 w-3 animate-spin mr-1" />
                                Saving...
                              </>
                            ) : (
                              <>
                                <Save className="h-3 w-3 mr-1" />
                                Save & Apply
                              </>
                            )}
                          </Button>
                          <Button size="sm" variant="outline" onClick={cancelEditDefault}>
                            Cancel
                          </Button>
                        </>
                      ) : (
                        <Button size="sm" variant="ghost" onClick={() => startEditDefault(defaults.location_type)}>
                          <Edit2 className="h-3 w-3 mr-1" />
                          Edit Defaults
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </DialogContent>
    </Dialog>
  )
}
