"use client"

import type React from "react"
import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { createClient } from "@/lib/supabase/client"
import { AlertCircle, Package, Maximize2, Minimize2 } from "lucide-react"
import { toast } from "sonner"
import { showSuccessToast, showErrorToast } from "@/lib/toast-notifications"

interface AddChemicalDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

export function AddChemicalDialog({ open, onOpenChange, onSuccess }: AddChemicalDialogProps) {
  const [loading, setLoading] = useState(false)
  const [expanded, setExpanded] = useState(false)

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    measurement_unit: "",
    safety_notes: "",
    minimum_stock: "",
    maximum_stock: "",
  })

  // Reset expanded state when dialog closes
  useEffect(() => {
    if (!open) {
      setExpanded(false)
    }
  }, [open])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.name || !formData.measurement_unit) {
      toast.error("Chemical name and measurement unit are required.")
      return
    }

    const minStock = parseFloat(formData.minimum_stock)
    const maxStock = parseFloat(formData.maximum_stock)

    if (!formData.minimum_stock || isNaN(minStock) || minStock < 0) {
      toast.error("Minimum stock level is required and must be a non-negative number.")
      return
    }
    if (!formData.maximum_stock || isNaN(maxStock) || maxStock <= 0) {
      toast.error("Maximum stock level is required and must be greater than zero.")
      return
    }
    if (maxStock <= minStock) {
      toast.error("Maximum stock must be greater than minimum stock.")
      return
    }

    try {
      setLoading(true)
      const supabase = createClient()

      // 1. Insert the chemical
      const { data: chemicalData, error: chemicalError } = await supabase
        .from("chemicals")
        .insert([
          {
            name: formData.name,
            description: formData.description,
            measurement_unit: formData.measurement_unit,
            safety_notes: formData.safety_notes,
            active: true,
          },
        ])
        .select("id")
        .single()

      if (chemicalError || !chemicalData) {
        showErrorToast.chemicalCreationFailed(chemicalError?.message)
        return
      }

      // 2. Get all active locations so we create a stock record per location
      const { data: locations } = await supabase
        .from("qcc_locations")
        .select("id")
        .eq("active", true)

      if (locations && locations.length > 0) {
        const stockRows = locations.map((loc: { id: number }) => ({
          chemical_id: chemicalData.id,
          location_id: loc.id,
          current_stock: 0,
          minimum_stock: minStock,
          maximum_stock: maxStock,
          unit_price: null,
        }))

        const { error: stockError } = await supabase
          .from("chemical_stock")
          .upsert(stockRows, { onConflict: "chemical_id,location_id" })

        if (stockError) {
          // Chemical was created — warn but don't block success
          toast.warning(`Chemical added, but stock records failed: ${stockError.message}`)
        }
      }

      showSuccessToast.chemicalCreated(formData.name)

      setFormData({
        name: "",
        description: "",
        measurement_unit: "",
        safety_notes: "",
        minimum_stock: "",
        maximum_stock: "",
      })

      onSuccess()
      onOpenChange(false)
    } catch (error: any) {
      showErrorToast.chemicalCreationFailed(error?.message)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={`transition-all duration-300 max-h-[95vh] overflow-y-auto ${
          expanded
            ? "fixed inset-4 max-w-none w-auto"
            : "w-[95vw] max-w-3xl"
        }`}
      >
        <DialogHeader className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
                <Package className="h-5 w-5 text-primary" />
              </div>
              <div>
                <DialogTitle className="text-lg font-semibold text-foreground">Add New Chemical</DialogTitle>
                <DialogDescription className="text-sm text-muted-foreground">
                  Add a new chemical to the catalog. Minimum and maximum stock levels are required.
                </DialogDescription>
              </div>
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => setExpanded(!expanded)}
              className="shrink-0 ml-2"
              title={expanded ? "Restore size" : "Expand form"}
            >
              {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
            </Button>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6 pt-2">
          {/* Row 1 — Name + Unit */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="name" className="text-sm font-medium">
                Chemical Name <span className="text-destructive">*</span>
              </Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="Enter chemical name"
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
                  <SelectItem value="Liters">Liters</SelectItem>
                  <SelectItem value="Kg">Kilograms (Kg)</SelectItem>
                  <SelectItem value="Can">Can</SelectItem>
                  <SelectItem value="Bags">Bags</SelectItem>
                  <SelectItem value="Units">Units</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          {/* Row 2 — Min Stock + Max Stock (MANDATORY) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 p-4 rounded-lg bg-muted/40 border border-border">
            <div className="space-y-2">
              <Label htmlFor="minimum_stock" className="text-sm font-medium">
                Minimum Stock Level <span className="text-destructive">*</span>
              </Label>
              <Input
                id="minimum_stock"
                type="number"
                min="0"
                step="0.01"
                value={formData.minimum_stock}
                onChange={(e) => setFormData({ ...formData, minimum_stock: e.target.value })}
                placeholder="e.g. 50"
                required
              />
              <p className="text-xs text-muted-foreground">Alert threshold — reorder point</p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="maximum_stock" className="text-sm font-medium">
                Maximum Stock Level <span className="text-destructive">*</span>
              </Label>
              <Input
                id="maximum_stock"
                type="number"
                min="1"
                step="0.01"
                value={formData.maximum_stock}
                onChange={(e) => setFormData({ ...formData, maximum_stock: e.target.value })}
                placeholder="e.g. 500"
                required
              />
              <p className="text-xs text-muted-foreground">Maximum allowed stock per location</p>
            </div>
          </div>

          {/* Row 3 — Description + Safety Notes */}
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
                <AlertCircle className="h-4 w-4 text-amber-500" />
                Safety Notes
              </Label>
              <Textarea
                id="safety_notes"
                value={formData.safety_notes}
                onChange={(e) => setFormData({ ...formData, safety_notes: e.target.value })}
                placeholder="Enter safety precautions, handling instructions, and hazard information"
                rows={3}
              />
            </div>
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
              Cancel
            </Button>
            <Button type="submit" disabled={loading}>
              {loading ? "Adding..." : "Add Chemical"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
