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

interface AddChemicalDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSuccess: () => void
}

interface Category {
  id: string
  name: string
}

interface Location {
  id: number
  name: string
}

interface Supplier {
  id: number
  name: string
}

interface User {
  id: number
  name: string
}

export function AddChemicalDialog({ open, onOpenChange, onSuccess }: AddChemicalDialogProps) {
  const [loading, setLoading] = useState(false)
  const [categories, setCategories] = useState<Category[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [users, setUsers] = useState<User[]>([])

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    measurement_unit: "",
    container_type: "",
    category_id: "",
    safety_notes: "",
    siv_number: "",
    supplier_id: "",
    location_id: "",
    batch_number: "",
    number_of_units: "",
    unit_weight: "",
    unit_price: "",
    expiry_date: "",
    receipt_date: new Date().toISOString().split("T")[0],
    received_by: "",
    notes: "",
  })

  useEffect(() => {
    loadCategories()
    loadLocations()
    loadSuppliers()
    loadUsers()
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

  const loadLocations = async () => {
    try {
      const supabase = createClient()
      const { data } = await supabase.from("qcc_locations").select("id, name").eq("active", true)
      setLocations(data || [])
    } catch (error) {
      console.error("Error loading locations:", error)
    }
  }

  const loadSuppliers = async () => {
    try {
      const supabase = createClient()
      const { data } = await supabase.from("suppliers").select("id, name").eq("active", true)
      setSuppliers(data || [])
    } catch (error) {
      console.error("Error loading suppliers:", error)
    }
  }

  const loadUsers = async () => {
    try {
      const supabase = createClient()
      const { data } = await supabase.from("qcc_users").select("id, name").eq("active", true)
      setUsers(data || [])
    } catch (error) {
      console.error("Error loading users:", error)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.name || !formData.measurement_unit || !formData.container_type) {
      alert("Please fill in all required chemical fields")
      return
    }

    if (
      !formData.siv_number ||
      !formData.supplier_id ||
      !formData.location_id ||
      !formData.batch_number ||
      !formData.number_of_units ||
      !formData.unit_weight ||
      !formData.unit_price ||
      !formData.received_by
    ) {
      alert("Please fill in all required receipt fields")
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
            active: true,
            created_at: new Date().toISOString(),
          },
        ])
        .select()

      if (chemicalError) {
        console.error("Error adding chemical:", chemicalError)
        alert("Error adding chemical. Please try again.")
        return
      }

      const totalWeight = Number.parseFloat(formData.number_of_units) * Number.parseFloat(formData.unit_weight)
      const totalCost = Number.parseFloat(formData.number_of_units) * Number.parseFloat(formData.unit_price)

      const { error: receiptError } = await supabase.from("chemical_receipts").insert([
        {
          chemical_id: chemicalData[0].id,
          supplier_id: Number.parseInt(formData.supplier_id),
          location_id: Number.parseInt(formData.location_id),
          siv_number: formData.siv_number,
          batch_number: formData.batch_number,
          number_of_units: Number.parseInt(formData.number_of_units),
          unit_weight: Number.parseFloat(formData.unit_weight),
          total_weight: totalWeight,
          unit_price: Number.parseFloat(formData.unit_price),
          total_cost: totalCost,
          expiry_date: formData.expiry_date || null,
          receipt_date: formData.receipt_date,
          received_by: Number.parseInt(formData.received_by),
          notes: formData.notes,
        },
      ])

      if (receiptError) {
        console.error("Error creating receipt:", receiptError)
        alert("Chemical added but receipt creation failed. Please create receipt manually.")
      }

      // Reset form
      setFormData({
        name: "",
        description: "",
        measurement_unit: "",
        container_type: "",
        category_id: "",
        safety_notes: "",
        siv_number: "",
        supplier_id: "",
        location_id: "",
        batch_number: "",
        number_of_units: "",
        unit_weight: "",
        unit_price: "",
        expiry_date: "",
        receipt_date: new Date().toISOString().split("T")[0],
        received_by: "",
        notes: "",
      })

      onSuccess()
      onOpenChange(false)
    } catch (error) {
      console.error("Error adding chemical:", error)
      alert("Error adding chemical. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
        <DialogHeader className="space-y-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <Package className="h-5 w-5 text-primary" />
            </div>
            <div>
              <DialogTitle className="text-lg font-semibold text-foreground">Add New Chemical & Receipt</DialogTitle>
              <DialogDescription className="text-sm text-muted-foreground">
                Add a new chemical to inventory and create its initial receipt record from supplier.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-6">
          <div className="space-y-4">
            <h3 className="text-md font-semibold text-foreground border-b border-border/50 pb-2">
              Chemical Information
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="name" className="text-sm font-medium text-foreground">
                  Chemical Name *
                </Label>
                <Input
                  id="name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="Enter chemical name"
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="unit" className="text-sm font-medium text-foreground">
                  Measurement Unit *
                </Label>
                <Select
                  value={formData.measurement_unit}
                  onValueChange={(value) => setFormData({ ...formData, measurement_unit: value })}
                >
                  <SelectTrigger className="bg-background/50 border-border/50 focus:bg-background">
                    <SelectValue placeholder="Select unit" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover/95 backdrop-blur-sm border-border/50">
                    <SelectItem value="ml">Milliliters (ml)</SelectItem>
                    <SelectItem value="l">Liters (l)</SelectItem>
                    <SelectItem value="kg">Kilograms (kg)</SelectItem>
                    <SelectItem value="g">Grams (g)</SelectItem>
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
                  <SelectTrigger className="bg-background/50 border-border/50 focus:bg-background">
                    <SelectValue placeholder="Select container" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover/95 backdrop-blur-sm border-border/50">
                    <SelectItem value="bottles">Bottles</SelectItem>
                    <SelectItem value="canisters">Canisters</SelectItem>
                    <SelectItem value="pcs">Pieces (pcs)</SelectItem>
                    <SelectItem value="drums">Drums</SelectItem>
                    <SelectItem value="bags">Bags</SelectItem>
                    <SelectItem value="boxes">Boxes</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {categories.length > 0 && (
                <div className="space-y-2 md:col-span-2">
                  <Label htmlFor="category" className="text-sm font-medium text-foreground">
                    Category
                  </Label>
                  <Select
                    value={formData.category_id}
                    onValueChange={(value) => setFormData({ ...formData, category_id: value })}
                  >
                    <SelectTrigger className="bg-background/50 border-border/50 focus:bg-background">
                      <SelectValue placeholder="Select category (optional)" />
                    </SelectTrigger>
                    <SelectContent className="bg-popover/95 backdrop-blur-sm border-border/50">
                      {categories.map((category) => (
                        <SelectItem key={category.id} value={category.id}>
                          {category.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="description" className="text-sm font-medium text-foreground">
                  Description
                </Label>
                <Textarea
                  id="description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  placeholder="Enter chemical description and properties"
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors resize-none"
                  rows={2}
                />
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label htmlFor="safety_notes" className="text-sm font-medium text-foreground flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 text-warning" />
                  Safety Notes
                </Label>
                <Textarea
                  id="safety_notes"
                  value={formData.safety_notes}
                  onChange={(e) => setFormData({ ...formData, safety_notes: e.target.value })}
                  placeholder="Enter safety precautions, handling instructions, and hazard information"
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors resize-none"
                  rows={2}
                />
              </div>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-md font-semibold text-foreground border-b border-border/50 pb-2">
              Receipt Information
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium text-foreground">SIV Number *</Label>
                <Input
                  value={formData.siv_number}
                  onChange={(e) => setFormData({ ...formData, siv_number: e.target.value })}
                  placeholder="SIV-001"
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium text-foreground">Batch Number *</Label>
                <Input
                  value={formData.batch_number}
                  onChange={(e) => setFormData({ ...formData, batch_number: e.target.value })}
                  placeholder="BATCH-001"
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium text-foreground">Supplier *</Label>
                <Select
                  value={formData.supplier_id}
                  onValueChange={(value) => setFormData({ ...formData, supplier_id: value })}
                >
                  <SelectTrigger className="bg-background/50 border-border/50 focus:bg-background">
                    <SelectValue placeholder="Select supplier" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover/95 backdrop-blur-sm border-border/50">
                    {suppliers.map((supplier) => (
                      <SelectItem key={supplier.id} value={supplier.id.toString()}>
                        {supplier.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium text-foreground">Location *</Label>
                <Select
                  value={formData.location_id}
                  onValueChange={(value) => setFormData({ ...formData, location_id: value })}
                >
                  <SelectTrigger className="bg-background/50 border-border/50 focus:bg-background">
                    <SelectValue placeholder="Select location" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover/95 backdrop-blur-sm border-border/50">
                    {locations.map((location) => (
                      <SelectItem key={location.id} value={location.id.toString()}>
                        {location.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium text-foreground">Number of Units *</Label>
                <Input
                  type="number"
                  value={formData.number_of_units}
                  onChange={(e) => setFormData({ ...formData, number_of_units: e.target.value })}
                  placeholder="10"
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium text-foreground">Unit Weight *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={formData.unit_weight}
                  onChange={(e) => setFormData({ ...formData, unit_weight: e.target.value })}
                  placeholder="1.5"
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium text-foreground">Unit Price *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={formData.unit_price}
                  onChange={(e) => setFormData({ ...formData, unit_price: e.target.value })}
                  placeholder="25.00"
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium text-foreground">Received By *</Label>
                <Select
                  value={formData.received_by}
                  onValueChange={(value) => setFormData({ ...formData, received_by: value })}
                >
                  <SelectTrigger className="bg-background/50 border-border/50 focus:bg-background">
                    <SelectValue placeholder="Select user" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover/95 backdrop-blur-sm border-border/50">
                    {users.map((user) => (
                      <SelectItem key={user.id} value={user.id.toString()}>
                        {user.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium text-foreground">Receipt Date *</Label>
                <Input
                  type="date"
                  value={formData.receipt_date}
                  onChange={(e) => setFormData({ ...formData, receipt_date: e.target.value })}
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  required
                />
              </div>

              <div className="space-y-2">
                <Label className="text-sm font-medium text-foreground">Expiry Date</Label>
                <Input
                  type="date"
                  value={formData.expiry_date}
                  onChange={(e) => setFormData({ ...formData, expiry_date: e.target.value })}
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                />
              </div>

              <div className="space-y-2 md:col-span-2">
                <Label className="text-sm font-medium text-foreground">Notes</Label>
                <Textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="Additional receipt notes"
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors resize-none"
                  rows={2}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 p-3 rounded-lg bg-info/5 border border-info/20">
            <AlertCircle className="h-4 w-4 text-info flex-shrink-0" />
            <p className="text-xs text-info">
              This will create both a chemical record and its initial receipt record. Ensure all information is accurate
              for proper inventory tracking.
            </p>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              className="bg-background/50 hover:bg-background border-border/50"
            >
              Cancel
            </Button>
            <Button type="submit" disabled={loading} className="bg-primary hover:bg-primary/90 text-primary-foreground">
              {loading ? "Adding..." : "Add Chemical & Receipt"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
