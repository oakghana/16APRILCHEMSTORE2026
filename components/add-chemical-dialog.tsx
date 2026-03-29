"use client"

import type React from "react"
import { useState, useEffect, useCallback } from "react"
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { createClient } from "@/lib/supabase/client"
import { AlertCircle, Package, Maximize2, Minimize2, ChevronDown, ChevronRight, MapPin, Globe } from "lucide-react"
import { toast } from "sonner"
import { showSuccessToast, showErrorToast } from "@/lib/toast-notifications"

interface AddChemicalDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

interface LocationStockConfig {
  location_id: number
  location_name: string
  location_type: string
  region_id: number
  region_name: string
  minimum_stock: string
  maximum_stock: string
}

interface RegionGroup {
  region_id: number
  region_name: string
  expanded: boolean
  locations: LocationStockConfig[]
}

const STEP_DETAILS = 1
const STEP_STOCK = 2

export function AddChemicalDialog({ open, onOpenChange, onSuccess }: AddChemicalDialogProps) {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [expanded, setExpanded] = useState(false)
  const [step, setStep] = useState(STEP_DETAILS)

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    measurement_unit: "",
    safety_notes: "",
  })

  // Global default min/max (applied to all when user clicks "Apply to all")
  const [defaultMin, setDefaultMin] = useState("")
  const [defaultMax, setDefaultMax] = useState("")

  // Per-location stock config grouped by region
  const [regionGroups, setRegionGroups] = useState<RegionGroup[]>([])

  // Reset on close
  useEffect(() => {
    if (!open) {
      setExpanded(false)
      setStep(STEP_DETAILS)
      setFormData({ name: "", description: "", measurement_unit: "", safety_notes: "" })
      setDefaultMin("")
      setDefaultMax("")
      setRegionGroups([])
    }
  }, [open])

  // Load locations grouped by region when moving to step 2
  const loadLocations = useCallback(async () => {
    setLoading(true)
    try {
      const supabase = createClient()
      const [{ data: locations }, { data: regions }] = await Promise.all([
        supabase.from("qcc_locations").select("id, name, type, region_id").eq("active", true).order("name"),
        supabase.from("qcc_regions").select("id, name").eq("active", true).order("name"),
      ])

      const regionMap: Record<number, RegionGroup> = {}

      // Build region map
      ;(regions || []).forEach((r: any) => {
        regionMap[r.id] = {
          region_id: r.id,
          region_name: r.name,
          expanded: true,
          locations: [],
        }
      })

      // Populate locations into regions
      ;(locations || []).forEach((loc: any) => {
        const rg = regionMap[loc.region_id]
        if (rg) {
          rg.locations.push({
            location_id: loc.id,
            location_name: loc.name,
            location_type: loc.type || "Location",
            region_id: loc.region_id,
            region_name: rg.region_name,
            minimum_stock: "",
            maximum_stock: "",
          })
        }
      })

      setRegionGroups(Object.values(regionMap).filter((rg) => rg.locations.length > 0))
    } catch (err) {
      toast.error("Failed to load locations.")
    } finally {
      setLoading(false)
    }
  }, [])

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault()
    if (!formData.name.trim()) return toast.error("Chemical name is required.")
    if (!formData.measurement_unit) return toast.error("Measurement unit is required.")
    setStep(STEP_STOCK)
    loadLocations()
  }

  // Apply default min/max to every location
  const applyDefaultToAll = () => {
    if (!defaultMin && !defaultMax) return toast.error("Enter a default minimum or maximum first.")
    setRegionGroups((prev) =>
      prev.map((rg) => ({
        ...rg,
        locations: rg.locations.map((loc) => ({
          ...loc,
          minimum_stock: defaultMin || loc.minimum_stock,
          maximum_stock: defaultMax || loc.maximum_stock,
        })),
      }))
    )
  }

  // Apply default to all locations in one region
  const applyDefaultToRegion = (regionId: number) => {
    if (!defaultMin && !defaultMax) return toast.error("Enter a default minimum or maximum first.")
    setRegionGroups((prev) =>
      prev.map((rg) =>
        rg.region_id !== regionId
          ? rg
          : {
              ...rg,
              locations: rg.locations.map((loc) => ({
                ...loc,
                minimum_stock: defaultMin || loc.minimum_stock,
                maximum_stock: defaultMax || loc.maximum_stock,
              })),
            }
      )
    )
  }

  const updateLocationStock = (locationId: number, field: "minimum_stock" | "maximum_stock", value: string) => {
    setRegionGroups((prev) =>
      prev.map((rg) => ({
        ...rg,
        locations: rg.locations.map((loc) =>
          loc.location_id === locationId ? { ...loc, [field]: value } : loc
        ),
      }))
    )
  }

  const toggleRegion = (regionId: number) => {
    setRegionGroups((prev) =>
      prev.map((rg) => (rg.region_id === regionId ? { ...rg, expanded: !rg.expanded } : rg))
    )
  }

  const handleSave = async () => {
    // Validate all locations have min/max
    const allLocations = regionGroups.flatMap((rg) => rg.locations)
    const missing = allLocations.filter((loc) => !loc.minimum_stock || !loc.maximum_stock)
    if (missing.length > 0) {
      return toast.error(
        `Please set min/max stock for all locations. Missing: ${missing[0].location_name}${missing.length > 1 ? ` and ${missing.length - 1} more` : ""}.`
      )
    }

    const invalid = allLocations.find((loc) => {
      const mn = parseFloat(loc.minimum_stock)
      const mx = parseFloat(loc.maximum_stock)
      return isNaN(mn) || isNaN(mx) || mn < 0 || mx <= 0 || mx <= mn
    })
    if (invalid) {
      return toast.error(
        `Invalid stock levels for "${invalid.location_name}". Maximum must be greater than minimum.`
      )
    }

    try {
      setSaving(true)
      const supabase = createClient()

      // 1. Insert the chemical
      const { data: chemicalData, error: chemicalError } = await supabase
        .from("chemicals")
        .insert([
          {
            name: formData.name.trim(),
            description: formData.description.trim(),
            measurement_unit: formData.measurement_unit,
            safety_notes: formData.safety_notes.trim(),
            active: true,
          },
        ])
        .select("id")
        .single()

      if (chemicalError || !chemicalData) {
        showErrorToast.chemicalCreationFailed(chemicalError?.message)
        return
      }

      // 2. Build per-location stock rows
      const stockRows = allLocations.map((loc) => ({
        chemical_id: chemicalData.id,
        location_id: loc.location_id,
        current_stock: 0,
        minimum_stock: parseFloat(loc.minimum_stock),
        maximum_stock: parseFloat(loc.maximum_stock),
        unit_price: null,
      }))

      const { error: stockError } = await supabase
        .from("chemical_stock")
        .upsert(stockRows, { onConflict: "chemical_id,location_id" })

      if (stockError) {
        toast.warning(`Chemical added but stock records failed: ${stockError.message}`)
      }

      showSuccessToast.chemicalCreated(formData.name)
      onSuccess()
      onOpenChange(false)
    } catch (error: any) {
      showErrorToast.chemicalCreationFailed(error?.message)
    } finally {
      setSaving(false)
    }
  }

  const totalLocations = regionGroups.flatMap((rg) => rg.locations).length
  const configuredLocations = regionGroups
    .flatMap((rg) => rg.locations)
    .filter((loc) => loc.minimum_stock && loc.maximum_stock).length

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={`transition-all duration-300 max-h-[92vh] overflow-hidden flex flex-col ${
          expanded 
            ? "!fixed !top-1/2 !left-1/2 !-translate-x-1/2 !-translate-y-1/2 !w-[95vw] !h-[90vh] !max-w-[95vw]" 
            : "w-[95vw] max-w-4xl"
        }`}
      >
        {/* Header */}
        <DialogHeader className="shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <Package className="h-5 w-5 text-primary" />
              </div>
              <div>
                <DialogTitle className="text-base font-semibold">Add New Chemical</DialogTitle>
                <DialogDescription className="text-xs text-muted-foreground">
                  {step === STEP_DETAILS
                    ? "Step 1 of 2 — Chemical details"
                    : `Step 2 of 2 — Set stock levels per location (${configuredLocations}/${totalLocations} configured)`}
                </DialogDescription>
              </div>
            </div>
            <div className="flex items-center gap-1">
              {/* Step indicator */}
              <div className="flex gap-1 mr-2">
                <div className={`h-1.5 w-8 rounded-full ${step >= STEP_DETAILS ? "bg-primary" : "bg-muted"}`} />
                <div className={`h-1.5 w-8 rounded-full ${step >= STEP_STOCK ? "bg-primary" : "bg-muted"}`} />
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setExpanded(!expanded)}
                title={expanded ? "Restore size" : "Expand form"}
              >
                {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </DialogHeader>

        {/* Step 1 — Chemical Details */}
        {step === STEP_DETAILS && (
          <form onSubmit={handleNextStep} className="flex flex-col gap-4 overflow-y-auto pt-2">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name" className="text-sm font-medium">
                  Chemical Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Glyphosate 480 SL"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="unit" className="text-sm font-medium">
                  Measurement Unit <span className="text-destructive">*</span>
                </Label>
                <Select
                  value={formData.measurement_unit}
                  onValueChange={(value) => setFormData({ ...formData, measurement_unit: value })}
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

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="description" className="text-sm font-medium">Description</Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Enter chemical description and properties"
                  rows={3}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="safety_notes" className="text-sm font-medium flex items-center gap-2">
                  <AlertCircle className="h-3.5 w-3.5 text-amber-500" />
                  Safety Notes
                </Label>
                <Textarea
                  id="safety_notes"
                  value={formData.safety_notes}
                  onChange={(e) => setFormData({ ...formData, safety_notes: e.target.value })}
                  placeholder="Safety precautions, handling instructions, hazard information"
                  rows={3}
                />
              </div>
            </div>

            <DialogFooter className="gap-2 pt-2 shrink-0">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
              <Button type="submit">Next: Set Stock Levels</Button>
            </DialogFooter>
          </form>
        )}

        {/* Step 2 — Per-Location Stock Levels */}
        {step === STEP_STOCK && (
          <div className="flex flex-col gap-4 overflow-hidden pt-2">
            {/* Global default panel */}
            <div className="rounded-lg border bg-muted/30 p-3 shrink-0">
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex items-center gap-2">
                  <Globe className="h-4 w-4 text-primary shrink-0" />
                  <span className="text-sm font-medium">Apply default to locations:</span>
                </div>
                <div className="flex items-center gap-2">
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Default Min</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={defaultMin}
                      onChange={(e) => setDefaultMin(e.target.value)}
                      placeholder="e.g. 50"
                      className="w-28 h-8 text-sm"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Default Max</Label>
                    <Input
                      type="number"
                      min="1"
                      step="0.01"
                      value={defaultMax}
                      onChange={(e) => setDefaultMax(e.target.value)}
                      placeholder="e.g. 500"
                      className="w-28 h-8 text-sm"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="mt-5"
                    onClick={applyDefaultToAll}
                  >
                    Apply to All
                  </Button>
                </div>
                <div className="ml-auto flex items-center gap-2 mt-auto">
                  <Badge variant={configuredLocations === totalLocations ? "default" : "secondary"} className="text-xs">
                    {configuredLocations}/{totalLocations} locations configured
                  </Badge>
                </div>
              </div>
            </div>

            {/* Per-region accordion */}
            {loading ? (
              <div className="flex items-center justify-center py-8 text-sm text-muted-foreground">
                Loading locations...
              </div>
            ) : (
              <div className="overflow-y-auto flex-1 space-y-2 pr-1">
                {regionGroups.map((rg) => {
                  const regionConfigured = rg.locations.filter((l) => l.minimum_stock && l.maximum_stock).length
                  return (
                    <div key={rg.region_id} className="rounded-lg border">
                      {/* Region header */}
                      <button
                        type="button"
                        onClick={() => toggleRegion(rg.region_id)}
                        className="w-full flex items-center justify-between px-4 py-2.5 hover:bg-muted/50 transition-colors rounded-t-lg"
                      >
                        <div className="flex items-center gap-2">
                          {rg.expanded ? (
                            <ChevronDown className="h-4 w-4 text-muted-foreground" />
                          ) : (
                            <ChevronRight className="h-4 w-4 text-muted-foreground" />
                          )}
                          <MapPin className="h-3.5 w-3.5 text-primary" />
                          <span className="text-sm font-semibold">{rg.region_name}</span>
                          <Badge variant="outline" className="text-xs font-normal">
                            {rg.locations.length} locations
                          </Badge>
                        </div>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={regionConfigured === rg.locations.length ? "default" : "secondary"}
                            className="text-xs"
                          >
                            {regionConfigured}/{rg.locations.length}
                          </Badge>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="text-xs h-7 px-2"
                            onClick={(e) => {
                              e.stopPropagation()
                              applyDefaultToRegion(rg.region_id)
                            }}
                          >
                            Apply default
                          </Button>
                        </div>
                      </button>

                      {/* Location rows */}
                      {rg.expanded && (
                        <div className="border-t">
                          <div className="grid grid-cols-[1fr_120px_120px] gap-0 px-4 py-1.5 bg-muted/20 text-xs text-muted-foreground font-medium">
                            <span>Location</span>
                            <span className="text-center">Min Stock <span className="text-destructive">*</span></span>
                            <span className="text-center">Max Stock <span className="text-destructive">*</span></span>
                          </div>
                          {rg.locations.map((loc, idx) => (
                            <div
                              key={loc.location_id}
                              className={`grid grid-cols-[1fr_120px_120px] gap-2 items-center px-4 py-2 ${
                                idx < rg.locations.length - 1 ? "border-b border-border/50" : ""
                              }`}
                            >
                              <div className="min-w-0">
                                <p className="text-sm font-medium truncate">{loc.location_name}</p>
                                <p className="text-xs text-muted-foreground">{loc.location_type}</p>
                              </div>
                              <Input
                                type="number"
                                min="0"
                                step="0.01"
                                value={loc.minimum_stock}
                                onChange={(e) =>
                                  updateLocationStock(loc.location_id, "minimum_stock", e.target.value)
                                }
                                placeholder="Min"
                                className={`h-8 text-sm text-center ${
                                  !loc.minimum_stock ? "border-amber-400/60 bg-amber-50/30" : ""
                                }`}
                              />
                              <Input
                                type="number"
                                min="1"
                                step="0.01"
                                value={loc.maximum_stock}
                                onChange={(e) =>
                                  updateLocationStock(loc.location_id, "maximum_stock", e.target.value)
                                }
                                placeholder="Max"
                                className={`h-8 text-sm text-center ${
                                  !loc.maximum_stock ? "border-amber-400/60 bg-amber-50/30" : ""
                                }`}
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            <DialogFooter className="gap-2 pt-2 shrink-0 border-t">
              <Button type="button" variant="outline" onClick={() => setStep(STEP_DETAILS)} disabled={saving}>
                Back
              </Button>
              <Button type="button" onClick={handleSave} disabled={saving || loading}>
                {saving ? "Saving..." : "Save Chemical"}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
