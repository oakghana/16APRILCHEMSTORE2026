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

interface LocationTypeDefaults {
  location_type: "Central" | "Regional" | "District"
  minimum_stock: string
  maximum_stock: string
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

  // Location type defaults (Central, Regional, District)
  const [locationDefaults, setLocationDefaults] = useState<Record<string, LocationTypeDefaults>>({
    Central: { location_type: "Central", minimum_stock: "", maximum_stock: "" },
    Regional: { location_type: "Regional", minimum_stock: "", maximum_stock: "" },
    District: { location_type: "District", minimum_stock: "", maximum_stock: "" },
  })

  // Reset on close
  useEffect(() => {
    if (!open) {
      setExpanded(false)
      setStep(STEP_DETAILS)
      setFormData({ name: "", description: "", measurement_unit: "", safety_notes: "" })
      setLocationDefaults({
        Central: { location_type: "Central", minimum_stock: "", maximum_stock: "" },
        Regional: { location_type: "Regional", minimum_stock: "", maximum_stock: "" },
        District: { location_type: "District", minimum_stock: "", maximum_stock: "" },
      })
    }
  }, [open])

  // Simplified - no location loading needed since we use location-type defaults
  const moveToStep2 = () => {
    // Trim and check name
    const trimmedName = formData.name.trim()
    if (!trimmedName) {
      showErrorToast("Please enter chemical name")
      return
    }

    // Check measurement unit is selected and not empty
    const trimmedUnit = formData.measurement_unit.trim()
    if (!trimmedUnit) {
      showErrorToast("Please select a measurement unit")
      return
    }

    console.log("[v0] Validated chemical details:", { name: trimmedName, unit: trimmedUnit })
    setStep(STEP_STOCK)
  }

  const handleNextStep = (e: React.FormEvent) => {
    e.preventDefault()
    moveToStep2()
  }

  // Update a location type's defaults
  const updateLocationDefault = (locationType: string, field: "minimum_stock" | "maximum_stock", value: string) => {
    setLocationDefaults((prev) => ({
      ...prev,
      [locationType]: {
        ...prev[locationType],
        [field]: value,
      },
    }))
  }

  const handleSave = async () => {
    // Double-check all required fields before saving
    const trimmedName = formData.name.trim()
    const trimmedUnit = formData.measurement_unit.trim()
    
    if (!trimmedName) {
      return toast.error("Chemical name is required")
    }
    if (!trimmedUnit) {
      return toast.error("Measurement unit is required - please go back and select one")
    }

    // Validate all location types have min/max
    const missing = Object.values(locationDefaults).filter((ld) => !ld.minimum_stock || !ld.maximum_stock)
    if (missing.length > 0) {
      return toast.error(
        `Please set min/max stock for all location types: ${missing.map((m) => m.location_type).join(", ")}`
      )
    }

    // Validate ranges
    const invalid = Object.values(locationDefaults).find((ld) => {
      const mn = parseFloat(ld.minimum_stock)
      const mx = parseFloat(ld.maximum_stock)
      return isNaN(mn) || isNaN(mx) || mn < 0 || mx <= 0 || mx <= mn
    })
    if (invalid) {
      return toast.error(
        `Invalid stock levels for "${invalid.location_type}". Maximum must be greater than minimum.`
      )
    }

    try {
      setSaving(true)
      const supabase = createClient()

      // Log values for debugging
      console.log("[v0] Creating chemical with:", {
        name: trimmedName,
        measurement_unit: trimmedUnit,
        description: formData.description.trim(),
        safety_notes: formData.safety_notes.trim(),
      })

      // 1. Insert the chemical
      const { data: chemicalData, error: chemicalError } = await supabase
        .from("chemicals")
        .insert([
          {
            name: trimmedName,
            description: formData.description.trim(),
            measurement_unit: trimmedUnit,
            safety_notes: formData.safety_notes.trim(),
            active: true,
          },
        ])
        .select("id")
        .single()

      if (chemicalError || !chemicalData) {
        console.error("[v0] Chemical insertion error:", chemicalError)
        showErrorToast.chemicalCreationFailed(chemicalError?.message || "Failed to create chemical")
        return
      }

      console.log("[v0] Chemical created with ID:", chemicalData.id)

      // 2. Get all locations and group by type
      const { data: locations, error: locError } = await supabase
        .from("qcc_locations")
        .select("id, type")
        .eq("active", true)

      if (locError || !locations) throw new Error("Failed to load locations")

      // Group locations by type and build stock rows
      const stockRows: any[] = []
      locations.forEach((loc: any) => {
        const type = loc.type || "Regional"
        const defaults = locationDefaults[type]
        if (defaults && defaults.minimum_stock && defaults.maximum_stock) {
          stockRows.push({
            chemical_id: chemicalData.id,
            location_id: loc.id,
            current_stock: 0,
            minimum_stock: parseFloat(defaults.minimum_stock),
            maximum_stock: parseFloat(defaults.maximum_stock),
            unit_price: null,
          })
        }
      })

      if (stockRows.length > 0) {
        const { error: stockError } = await supabase
          .from("chemical_stock")
          .upsert(stockRows, { onConflict: "chemical_id,location_id" })

        if (stockError) {
          toast.warning(`Chemical added but stock records failed: ${stockError.message}`)
        }
      }

      showSuccessToast.chemicalCreated(formData.name)
      onSuccess()
      onOpenChange(false)
    } catch (error: any) {
      console.error("[v0] Error during chemical creation:", error)
      const errorMsg = error?.message || "Unknown error occurred"
      
      // Check for specific constraint violation
      if (errorMsg.includes("chemicals_measurement_unit_check")) {
        showErrorToast("Measurement unit is required. Please go back and select a unit.")
      } else if (errorMsg.includes("duplicate key")) {
        showErrorToast("A chemical with this name already exists")
      } else {
        showErrorToast.chemicalCreationFailed(errorMsg)
      }
    } finally {
      setSaving(false)
    }
  }

  const totalConfigured = Object.values(locationDefaults).filter((ld) => ld.minimum_stock && ld.maximum_stock).length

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
                    : `Step 2 of 2 — Set stock level defaults by location type (${totalConfigured}/3 configured)`}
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
                    <SelectItem value="Kg">Kilograms (Kg)</SelectItem>
                    <SelectItem value="Grams">Grams (g)</SelectItem>
                    <SelectItem value="Milliliters">Milliliters (mL)</SelectItem>
                    <SelectItem value="Gallons">Gallons</SelectItem>
                    <SelectItem value="Tonnes">Metric Tonnes</SelectItem>
                    <SelectItem value="Units">Units</SelectItem>
                    <SelectItem value="Pieces">Pieces</SelectItem>
                    <SelectItem value="Bottles">Bottles</SelectItem>
                    <SelectItem value="Cans">Cans</SelectItem>
                    <SelectItem value="Drums">Drums</SelectItem>
                    <SelectItem value="Bags">Bags</SelectItem>
                    <SelectItem value="Boxes">Boxes</SelectItem>
                    <SelectItem value="Packs">Packs</SelectItem>
                    <SelectItem value="Sachets">Sachets</SelectItem>
                    <SelectItem value="Cartons">Cartons</SelectItem>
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

        {/* Step 2 — Location Type Stock Level Defaults */}
        {step === STEP_STOCK && (
          <div className="flex flex-col gap-4 overflow-hidden pt-2">
            {/* Header */}
            <div className="rounded-lg border bg-gradient-to-r from-green-50 to-emerald-50 p-4 shrink-0">
              <div className="flex items-center gap-3 mb-2">
                <Globe className="h-5 w-5 text-green-600" />
                <h3 className="font-semibold text-green-900">Set Stock Level Defaults by Location Type</h3>
              </div>
              <p className="text-sm text-green-800">
                Define minimum and maximum stock levels for each location type. These defaults will be applied to all locations of that type.
              </p>
              <div className="mt-3 flex items-center gap-2">
                <Badge variant={totalConfigured === 3 ? "default" : "secondary"} className="text-xs">
                  {totalConfigured}/3 location types configured
                </Badge>
              </div>
            </div>

            {/* Stock level defaults by location type */}
            <div className="space-y-4 overflow-y-auto flex-1 pr-1">
              <div className="rounded-lg border bg-white p-4 space-y-3 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <Label className="text-sm font-semibold">Central (Head Office)</Label>
                    <p className="text-xs text-muted-foreground">Applied to all Central/HO locations</p>
                  </div>
                  <Badge variant="outline" className="text-xs bg-green-50 text-green-700 border-green-200">Central</Badge>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="central-min" className="text-xs font-medium">Minimum Stock <span className="text-destructive">*</span></Label>
                    <Input
                      id="central-min"
                      type="number"
                      min="0"
                      step="0.01"
                      value={locationDefaults.Central.minimum_stock}
                      onChange={(e) => updateLocationDefault("Central", "minimum_stock", e.target.value)}
                      placeholder="e.g. 100"
                      className="h-8 text-sm"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="central-max" className="text-xs font-medium">Maximum Stock <span className="text-destructive">*</span></Label>
                    <Input
                      id="central-max"
                      type="number"
                      min="1"
                      step="0.01"
                      value={locationDefaults.Central.maximum_stock}
                      onChange={(e) => updateLocationDefault("Central", "maximum_stock", e.target.value)}
                      placeholder="e.g. 1000"
                      className="h-8 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-lg border bg-white p-4 space-y-3 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <Label className="text-sm font-semibold">Regional</Label>
                    <p className="text-xs text-muted-foreground">Applied to all Regional store locations</p>
                  </div>
                  <Badge variant="outline" className="text-xs bg-blue-50 text-blue-700 border-blue-200">Regional</Badge>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="regional-min" className="text-xs font-medium">Minimum Stock <span className="text-destructive">*</span></Label>
                    <Input
                      id="regional-min"
                      type="number"
                      min="0"
                      step="0.01"
                      value={locationDefaults.Regional.minimum_stock}
                      onChange={(e) => updateLocationDefault("Regional", "minimum_stock", e.target.value)}
                      placeholder="e.g. 50"
                      className="h-8 text-sm"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="regional-max" className="text-xs font-medium">Maximum Stock <span className="text-destructive">*</span></Label>
                    <Input
                      id="regional-max"
                      type="number"
                      min="1"
                      step="0.01"
                      value={locationDefaults.Regional.maximum_stock}
                      onChange={(e) => updateLocationDefault("Regional", "maximum_stock", e.target.value)}
                      placeholder="e.g. 500"
                      className="h-8 text-sm"
                    />
                  </div>
                </div>
              </div>

              <div className="rounded-lg border bg-white p-4 space-y-3 shadow-sm">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <Label className="text-sm font-semibold">District</Label>
                    <p className="text-xs text-muted-foreground">Applied to all District office locations</p>
                  </div>
                  <Badge variant="outline" className="text-xs bg-amber-50 text-amber-700 border-amber-200">District</Badge>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-2">
                    <Label htmlFor="district-min" className="text-xs font-medium">Minimum Stock <span className="text-destructive">*</span></Label>
                    <Input
                      id="district-min"
                      type="number"
                      min="0"
                      step="0.01"
                      value={locationDefaults.District.minimum_stock}
                      onChange={(e) => updateLocationDefault("District", "minimum_stock", e.target.value)}
                      placeholder="e.g. 25"
                      className="h-8 text-sm"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="district-max" className="text-xs font-medium">Maximum Stock <span className="text-destructive">*</span></Label>
                    <Input
                      id="district-max"
                      type="number"
                      min="1"
                      step="0.01"
                      value={locationDefaults.District.maximum_stock}
                      onChange={(e) => updateLocationDefault("District", "maximum_stock", e.target.value)}
                      placeholder="e.g. 250"
                      className="h-8 text-sm"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Buttons */}
            <DialogFooter className="gap-2 pt-4 shrink-0 border-t">
              <Button 
                type="button" 
                variant="outline" 
                onClick={() => setStep(STEP_DETAILS)}
              >
                Back: Edit Details
              </Button>
              <Button 
                onClick={handleSave} 
                disabled={saving || totalConfigured < 3}
                className="gap-2"
              >
                {saving && <div className="h-4 w-4 animate-spin rounded-full border-2 border-background border-t-foreground" />}
                {saving ? "Creating Chemical..." : "Create Chemical"}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
