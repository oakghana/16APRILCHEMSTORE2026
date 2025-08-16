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
import { AlertCircle, Package } from "lucide-react"
import { toast } from "sonner"

interface AddChemicalDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

interface Category {
  id: string
  name: string
}

export function AddChemicalDialog({ open, onOpenChange, onSuccess }: AddChemicalDialogProps) {
  const [loading, setLoading] = useState(false)
  const [categories, setCategories] = useState<Category[]>([])

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    measurement_unit: "",
    container_type: "",
    category_id: "",
    safety_notes: "",
    recommended_min_stock: "",
    recommended_max_stock: "",
    unit_weight: "",
  })

  useEffect(() => {
    loadCategories()
  }, [])

  const loadCategories = async () => {
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("chemical_categories")
        .select("id, name")
        .eq("active", true)
        .order("name")

      if (error) {
        console.error("Error loading categories:", error)
        return
      }

      setCategories(data || [])
    } catch (error) {
      console.error("Error loading categories:", error)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.name || !formData.measurement_unit || !formData.container_type) {
      toast.error("Please fill in all required fields", {
        position: "bottom-left",
      })
      return
    }

    try {
      setLoading(true)
      const supabase = createClient()

      const { data: chemicalData, error: chemicalError } = await supabase
        .from("chemicals")
        .insert([
          {
            name: formData.name,
            description: formData.description,
            measurement_unit: formData.measurement_unit,
            container_type: formData.container_type,
            category_id: formData.category_id || null,
            safety_notes: formData.safety_notes,
            recommended_min_stock: formData.recommended_min_stock
              ? Number.parseInt(formData.recommended_min_stock)
              : null,
            recommended_max_stock: formData.recommended_max_stock
              ? Number.parseInt(formData.recommended_max_stock)
              : null,
            unit_weight: formData.unit_weight ? Number.parseFloat(formData.unit_weight) : null,
            active: true,
            created_at: new Date().toISOString(),
          },
        ])
        .select()

      if (chemicalError) {
        console.error("Error adding chemical:", chemicalError)
        toast.error("Error adding chemical", {
          description: "Please try again.",
          position: "bottom-left",
        })
        return
      }

      toast.success("Chemical added successfully!", {
        description: `${formData.name} has been added to the catalog`,
        position: "bottom-left",
      })

      // Reset form
      setFormData({
        name: "",
        description: "",
        measurement_unit: "",
        container_type: "",
        category_id: "",
        safety_notes: "",
        recommended_min_stock: "",
        recommended_max_stock: "",
        unit_weight: "",
      })

      onSuccess()
      onOpenChange(false)
    } catch (error) {
      console.error("Error adding chemical:", error)
      toast.error("Error adding chemical", {
        description: "Please try again.",
        position: "bottom-left",
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[500px] max-h-[90vh] overflow-y-auto">
        <DialogHeader className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <Package className="h-5 w-5 text-primary" />
            </div>
            <div>
              <DialogTitle className="text-lg font-semibold text-foreground">Add New Chemical</DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground">
                Add a new chemical to the catalog with recommended stock levels.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4">
              <div className="space-y-2">
                <Label htmlFor="name" className="text-sm font-medium text-foreground">
                  Chemical Name *
                </Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Enter chemical name"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="unit" className="text-sm font-medium text-foreground">
                    Measurement Unit *
                  </Label>
                  <Select
                    value={formData.measurement_unit}
                    onValueChange={(value) => setFormData({ ...formData, measurement_unit: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select unit" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Milliliters">Milliliters</SelectItem>
                      <SelectItem value="Liters">Liters</SelectItem>
                      <SelectItem value="Grams">Grams</SelectItem>
                      <SelectItem value="Kg">Kg</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="container" className="text-sm font-medium text-foreground">
                    Container Type *
                  </Label>
                  <Select
                    value={formData.container_type}
                    onValueChange={(value) => setFormData({ ...formData, container_type: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select container" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="bottles">Bottles</SelectItem>
                      <SelectItem value="canisters">Canisters</SelectItem>
                      <SelectItem value="pcs">Pieces (pcs)</SelectItem>
                      <SelectItem value="drums">Drums</SelectItem>
                      <SelectItem value="bags">Bags</SelectItem>
                      <SelectItem value="boxes">Boxes</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="min_stock" className="text-sm font-medium text-foreground">
                    Min Stock Level
                  </Label>
                  <Input
                    id="min_stock"
                    type="number"
                    value={formData.recommended_min_stock}
                    onChange={(e) => setFormData({ ...formData, recommended_min_stock: e.target.value })}
                    placeholder="Min units"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="max_stock" className="text-sm font-medium text-foreground">
                    Max Stock Level
                  </Label>
                  <Input
                    id="max_stock"
                    type="number"
                    value={formData.recommended_max_stock}
                    onChange={(e) => setFormData({ ...formData, recommended_max_stock: e.target.value })}
                    placeholder="Max units"
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="unit_weight" className="text-sm font-medium text-foreground">
                    Unit Weight (kg)
                  </Label>
                  <Input
                    id="unit_weight"
                    type="number"
                    step="0.01"
                    value={formData.unit_weight}
                    onChange={(e) => setFormData({ ...formData, unit_weight: e.target.value })}
                    placeholder="Weight per unit"
                  />
                </div>
              </div>

              {categories.length > 0 && (
                <div className="space-y-2">
                  <Label htmlFor="category" className="text-sm font-medium text-foreground">
                    Category
                  </Label>
                  <Select
                    value={formData.category_id}
                    onValueChange={(value) => setFormData({ ...formData, category_id: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select category (optional)" />
                    </SelectTrigger>
                    <SelectContent>
                      {categories.map((category) => (
                        <SelectItem key={category.id} value={category.id}>
                          {category.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="description" className="text-sm font-medium text-foreground">
                  Description
                </Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Enter chemical description and properties"
                  rows={2}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="safety_notes" className="text-sm font-medium text-foreground flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-warning" />
                  Safety Notes
                </Label>
                <Textarea
                  id="safety_notes"
                  value={formData.safety_notes}
                  onChange={(e) => setFormData({ ...formData, safety_notes: e.target.value })}
                  placeholder="Enter safety precautions, handling instructions, and hazard information"
                  rows={2}
                />
              </div>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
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
