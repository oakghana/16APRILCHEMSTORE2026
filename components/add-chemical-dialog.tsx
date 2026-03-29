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
import { createClient } from "@/lib/supabase/client"
import { AlertCircle, Package } from "lucide-react"
import { toast } from "sonner"
import { showSuccessToast, showErrorToast } from "@/lib/toast-notifications"

interface AddChemicalDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

export function AddChemicalDialog({ open, onOpenChange, onSuccess }: AddChemicalDialogProps) {
  const [saving, setSaving] = useState(false)

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    measurement_unit: "",
    safety_notes: "",
  })

  // Reset on close
  useEffect(() => {
    if (!open) {
      setFormData({ name: "", description: "", measurement_unit: "", safety_notes: "" })
    }
  }, [open])

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    
    const trimmedName = formData.name.trim()
    const trimmedUnit = formData.measurement_unit.trim()
    
    if (!trimmedName) {
      return toast.error("Chemical name is required")
    }
    if (!trimmedUnit) {
      return toast.error("Measurement unit is required")
    }

    try {
      setSaving(true)
      const supabase = createClient()

      // Create the chemical
      const { data: chemicalData, error: chemicalError } = await supabase
        .from("chemicals")
        .insert([
          {
            name: trimmedName,
            description: formData.description.trim() || null,
            measurement_unit: trimmedUnit,
            safety_notes: formData.safety_notes.trim() || null,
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

      showSuccessToast.chemicalCreated(formData.name)
      onSuccess()
      onOpenChange(false)
    } catch (error: any) {
      console.error("[v0] Error during chemical creation:", error)
      const errorMsg = error?.message || "Unknown error occurred"
      
      if (errorMsg.includes("duplicate key")) {
        showErrorToast("A chemical with this name already exists")
      } else {
        showErrorToast.chemicalCreationFailed(errorMsg)
      }
    } finally {
      setSaving(false)
    }
  }

  const totalConfigured = 1

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] max-w-2xl max-h-[92vh] overflow-hidden flex flex-col">
        {/* Header */}
        <DialogHeader className="shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
              <Package className="h-5 w-5 text-primary" />
            </div>
            <div>
              <DialogTitle className="text-base font-semibold">Add New Chemical</DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                Enter chemical details to add it to the inventory
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {/* Form */}
        <form onSubmit={handleSave} className="flex flex-col gap-4 overflow-y-auto pt-2 flex-1">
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
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? "Adding..." : "Add Chemical"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
