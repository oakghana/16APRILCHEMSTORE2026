"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { Card } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Send, Package, Calendar, Edit, Trash2, Eye } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { toast } from "@/hooks/use-toast"

interface Chemical {
  id: number
  name: string
  measurement_unit: string
}

interface Location {
  id: number
  name: string
  type: string
}

interface Issuance {
  id: number
  requisition_number: string
  chemical_id: number
  chemicals: { name: string }
  issued_to: number
  qcc_users: { name: string }
  from_location_id: number
  to_location_id: number
  from_location: { name: string }
  to_location: { name: string }
  number_of_units: number
  unit_weight: number
  total_weight: number
  unit_price: number
  total_cost: number
  purpose: string
  issuance_date: string
  created_at: string
}

interface Receipt {
  id: number
  chemical_id: number
  chemicals: { name: string }
  supplier_id: number
  suppliers: { name: string }
  location_id: number
  qcc_locations: { name: string }
  siv_number: string
  batch_number: string
  number_of_units: number
  unit_weight: number
  total_weight: number
  unit_price: number
  total_cost: number
  expiry_date: string
  receipt_date: string
  received_by: number
  qcc_users: { name: string }
  notes: string
  created_at: string
}

export function IssuanceTracking() {
  const [chemicals, setChemicals] = useState<Chemical[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [users, setUsers] = useState<any[]>([])
  const [suppliers, setSuppliers] = useState<any[]>([])
  const [issuances, setIssuances] = useState<Issuance[]>([])
  const [receipts, setReceipts] = useState<Receipt[]>([])
  const [showIssuanceDialog, setShowIssuanceDialog] = useState(false)
  const [showReceiptDialog, setShowReceiptDialog] = useState(false)
  const [loading, setLoading] = useState(false)
  const [editIssuanceDialog, setEditIssuanceDialog] = useState(false)
  const [editReceiptDialog, setEditReceiptDialog] = useState(false)
  const [viewDialog, setViewDialog] = useState(false)
  const [editingIssuance, setEditingIssuance] = useState<Issuance | null>(null)
  const [editingReceipt, setEditingReceipt] = useState<Receipt | null>(null)
  const [viewingItem, setViewingItem] = useState<any>(null)
  const [viewType, setViewType] = useState<"issuance" | "receipt">("issuance")

  const [issuanceForm, setIssuanceForm] = useState({
    requisition_number: "",
    chemical_id: "",
    issued_to: "",
    from_location_id: "",
    to_location_id: "",
    number_of_units: "",
    unit_weight: "",
    unit_price: "",
    purpose: "",
    issuance_date: new Date().toISOString().split("T")[0],
  })

  const [receiptForm, setReceiptForm] = useState({
    chemical_id: "",
    supplier_id: "",
    location_id: "",
    siv_number: "",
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
    loadInitialData()
    loadIssuances()
    loadReceipts()
  }, [])

  const loadInitialData = async () => {
    try {
      const supabase = createClient()

      // Load chemicals
      const { data: chemicalsData } = await supabase
        .from("chemicals")
        .select("id, name, measurement_unit")
        .eq("active", true)

      // Load locations
      const { data: locationsData } = await supabase.from("qcc_locations").select("id, name, type").eq("active", true)

      // Load users
      const { data: usersData } = await supabase.from("qcc_users").select("id, name, location_id").eq("active", true)

      // Load suppliers
      const { data: suppliersData } = await supabase.from("suppliers").select("id, name").eq("active", true)

      setChemicals(chemicalsData || [])
      setLocations(locationsData || [])
      setUsers(usersData || [])
      setSuppliers(suppliersData || [])
    } catch (error) {
      console.error("Error loading initial data:", error)
    }
  }

  const loadIssuances = async () => {
    try {
      const supabase = createClient()
      const { data } = await supabase
        .from("chemical_issuances")
        .select(`
          *,
          chemicals(name),
          qcc_users!chemical_issuances_issued_to_fkey(name),
          from_location:qcc_locations!chemical_issuances_from_location_id_fkey(name),
          to_location:qcc_locations!chemical_issuances_to_location_id_fkey(name)
        `)
        .order("created_at", { ascending: false })

      setIssuances(data || [])
    } catch (error) {
      console.error("Error loading issuances:", error)
    }
  }

  const loadReceipts = async () => {
    try {
      const supabase = createClient()
      const { data } = await supabase
        .from("chemical_receipts")
        .select(`
          *,
          chemicals(name),
          suppliers(name),
          qcc_locations(name),
          qcc_users!chemical_receipts_received_by_fkey(name)
        `)
        .order("created_at", { ascending: false })

      setReceipts(data || [])
    } catch (error) {
      console.error("Error loading receipts:", error)
    }
  }

  const handleEditIssuance = (issuance: Issuance) => {
    setEditingIssuance(issuance)
    setIssuanceForm({
      requisition_number: issuance.requisition_number,
      chemical_id: issuance.chemical_id.toString(),
      issued_to: issuance.issued_to.toString(),
      from_location_id: issuance.from_location_id.toString(),
      to_location_id: issuance.to_location_id.toString(),
      number_of_units: issuance.number_of_units.toString(),
      unit_weight: issuance.unit_weight.toString(),
      unit_price: issuance.unit_price.toString(),
      purpose: issuance.purpose || "",
      issuance_date: issuance.issuance_date,
    })
    setEditIssuanceDialog(true)
  }

  const handleEditReceipt = (receipt: Receipt) => {
    setEditingReceipt(receipt)
    setReceiptForm({
      chemical_id: receipt.chemical_id.toString(),
      supplier_id: receipt.supplier_id.toString(),
      location_id: receipt.location_id.toString(),
      siv_number: receipt.siv_number,
      batch_number: receipt.batch_number,
      number_of_units: receipt.number_of_units.toString(),
      unit_weight: receipt.unit_weight.toString(),
      unit_price: receipt.unit_price.toString(),
      expiry_date: receipt.expiry_date || "",
      receipt_date: receipt.receipt_date,
      received_by: receipt.received_by.toString(),
      notes: receipt.notes || "",
    })
    setEditReceiptDialog(true)
  }

  const handleView = (item: any, type: "issuance" | "receipt") => {
    setViewingItem(item)
    setViewType(type)
    setViewDialog(true)
  }

  const handleDeleteIssuance = async (id: number) => {
    if (!confirm("Are you sure you want to delete this issuance record?")) {
      return
    }

    try {
      const supabase = createClient()
      const { error } = await supabase.from("chemical_issuances").delete().eq("id", id)

      if (error) throw error

      toast({
        title: "Success",
        description: "Issuance record deleted successfully.",
      })

      loadIssuances()
    } catch (error) {
      console.error("Error deleting issuance:", error)
      toast({
        title: "Error",
        description: "Failed to delete issuance record. Please try again.",
        variant: "destructive",
      })
    }
  }

  const handleDeleteReceipt = async (id: number) => {
    if (!confirm("Are you sure you want to delete this receipt record?")) {
      return
    }

    try {
      const supabase = createClient()
      const { error } = await supabase.from("chemical_receipts").delete().eq("id", id)

      if (error) throw error

      toast({
        title: "Success",
        description: "Receipt record deleted successfully.",
      })

      loadReceipts()
    } catch (error) {
      console.error("Error deleting receipt:", error)
      toast({
        title: "Error",
        description: "Failed to delete receipt record. Please try again.",
        variant: "destructive",
      })
    }
  }

  const handleIssuanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      const totalWeight = Number.parseFloat(issuanceForm.number_of_units) * Number.parseFloat(issuanceForm.unit_weight)
      const totalCost = Number.parseFloat(issuanceForm.number_of_units) * Number.parseFloat(issuanceForm.unit_price)

      const supabase = createClient()
      const issuanceData = {
        requisition_number: issuanceForm.requisition_number,
        chemical_id: Number.parseInt(issuanceForm.chemical_id),
        issued_to: Number.parseInt(issuanceForm.issued_to),
        from_location_id: Number.parseInt(issuanceForm.from_location_id),
        to_location_id: Number.parseInt(issuanceForm.to_location_id),
        number_of_units: Number.parseInt(issuanceForm.number_of_units),
        unit_weight: Number.parseFloat(issuanceForm.unit_weight),
        total_weight: totalWeight,
        unit_price: Number.parseFloat(issuanceForm.unit_price),
        total_cost: totalCost,
        purpose: issuanceForm.purpose,
        issuance_date: issuanceForm.issuance_date,
        ...(editingIssuance ? {} : { issued_by: 1 }), // TODO: Get from current user
      }

      let error
      if (editingIssuance) {
        const result = await supabase.from("chemical_issuances").update(issuanceData).eq("id", editingIssuance.id)
        error = result.error
      } else {
        const result = await supabase.from("chemical_issuances").insert([issuanceData])
        error = result.error
      }

      if (error) throw error

      toast({
        title: "Success",
        description: `Issuance ${editingIssuance ? "updated" : "created"} successfully.`,
      })

      // Reset form
      setIssuanceForm({
        requisition_number: "",
        chemical_id: "",
        issued_to: "",
        from_location_id: "",
        to_location_id: "",
        number_of_units: "",
        unit_weight: "",
        unit_price: "",
        purpose: "",
        issuance_date: new Date().toISOString().split("T")[0],
      })

      setShowIssuanceDialog(false)
      setEditIssuanceDialog(false)
      setEditingIssuance(null)
      loadIssuances()
    } catch (error) {
      console.error("Error with issuance:", error)
      toast({
        title: "Error",
        description: `Failed to ${editingIssuance ? "update" : "create"} issuance. Please try again.`,
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleReceiptSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      const totalWeight = Number.parseFloat(receiptForm.number_of_units) * Number.parseFloat(receiptForm.unit_weight)
      const totalCost = Number.parseFloat(receiptForm.number_of_units) * Number.parseFloat(receiptForm.unit_price)

      const supabase = createClient()
      const receiptData = {
        chemical_id: Number.parseInt(receiptForm.chemical_id),
        supplier_id: Number.parseInt(receiptForm.supplier_id),
        location_id: Number.parseInt(receiptForm.location_id),
        siv_number: receiptForm.siv_number,
        batch_number: receiptForm.batch_number,
        number_of_units: Number.parseInt(receiptForm.number_of_units),
        unit_weight: Number.parseFloat(receiptForm.unit_weight),
        total_weight: totalWeight,
        unit_price: Number.parseFloat(receiptForm.unit_price),
        total_cost: totalCost,
        expiry_date: receiptForm.expiry_date || null,
        receipt_date: receiptForm.receipt_date,
        received_by: Number.parseInt(receiptForm.received_by),
        notes: receiptForm.notes,
      }

      let error
      if (editingReceipt) {
        const result = await supabase.from("chemical_receipts").update(receiptData).eq("id", editingReceipt.id)
        error = result.error
      } else {
        const result = await supabase.from("chemical_receipts").insert([receiptData])
        error = result.error
      }

      if (error) throw error

      toast({
        title: "Success",
        description: `Receipt ${editingReceipt ? "updated" : "created"} successfully.`,
      })

      // Reset form
      setReceiptForm({
        chemical_id: "",
        supplier_id: "",
        location_id: "",
        siv_number: "",
        batch_number: "",
        number_of_units: "",
        unit_weight: "",
        unit_price: "",
        expiry_date: "",
        receipt_date: new Date().toISOString().split("T")[0],
        received_by: "",
        notes: "",
      })

      setShowReceiptDialog(false)
      setEditReceiptDialog(false)
      setEditingReceipt(null)
      loadReceipts()
    } catch (error) {
      console.error("Error with receipt:", error)
      toast({
        title: "Error",
        description: `Failed to ${editingReceipt ? "update" : "create"} receipt. Please try again.`,
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
            <Send className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground">Issuance & Receipt Tracking</h2>
            <p className="text-sm text-muted-foreground">Track chemical issuance and receipt transactions</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Dialog open={showIssuanceDialog} onOpenChange={setShowIssuanceDialog}>
            <DialogTrigger asChild>
              <Button className="gap-2 bg-primary hover:bg-primary/90">
                <Send className="h-4 w-4" />
                New Issuance
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
              <DialogHeader className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Send className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-semibold">Create Chemical Issuance</DialogTitle>
                    <DialogDescription className="text-sm text-muted-foreground">
                      Issue chemicals to a location or user with proper documentation
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <form onSubmit={handleIssuanceSubmit} className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      REQ No. (Requisition Number) *
                    </Label>
                    <Input
                      value={issuanceForm.requisition_number}
                      onChange={(e) => setIssuanceForm({ ...issuanceForm, requisition_number: e.target.value })}
                      placeholder="REQ-001"
                      className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Chemical *</Label>
                    <Select
                      value={issuanceForm.chemical_id}
                      onValueChange={(value) => setIssuanceForm({ ...issuanceForm, chemical_id: value })}
                    >
                      <SelectTrigger className="bg-background/50 border-border/50 focus:bg-background">
                        <SelectValue placeholder="Select chemical" />
                      </SelectTrigger>
                      <SelectContent className="bg-popover/95 backdrop-blur-sm border-border/50">
                        {chemicals.map((chemical) => (
                          <SelectItem key={chemical.id} value={chemical.id.toString()}>
                            {chemical.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">From Location *</Label>
                    <Select
                      value={issuanceForm.from_location_id}
                      onValueChange={(value) => setIssuanceForm({ ...issuanceForm, from_location_id: value })}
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
                    <Label className="text-sm font-medium">To Location *</Label>
                    <Select
                      value={issuanceForm.to_location_id}
                      onValueChange={(value) => setIssuanceForm({ ...issuanceForm, to_location_id: value })}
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
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Issued To *</Label>
                    <Select
                      value={issuanceForm.issued_to}
                      onValueChange={(value) => setIssuanceForm({ ...issuanceForm, issued_to: value })}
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
                    <Label className="text-sm font-medium flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      Issuance Date *
                    </Label>
                    <Input
                      type="date"
                      value={issuanceForm.issuance_date}
                      onChange={(e) => setIssuanceForm({ ...issuanceForm, issuance_date: e.target.value })}
                      className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Number of Units *</Label>
                    <Input
                      type="number"
                      value={issuanceForm.number_of_units}
                      onChange={(e) => setIssuanceForm({ ...issuanceForm, number_of_units: e.target.value })}
                      placeholder="10"
                      className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Unit Weight *</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={issuanceForm.unit_weight}
                      onChange={(e) => setIssuanceForm({ ...issuanceForm, unit_weight: e.target.value })}
                      placeholder="1.5"
                      className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Unit Price *</Label>
                    <Input
                      type="number"
                      step="0.01"
                      value={issuanceForm.unit_price}
                      onChange={(e) => setIssuanceForm({ ...issuanceForm, unit_price: e.target.value })}
                      placeholder="25.00"
                      className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-sm font-medium">Purpose</Label>
                  <Textarea
                    value={issuanceForm.purpose}
                    onChange={(e) => setIssuanceForm({ ...issuanceForm, purpose: e.target.value })}
                    placeholder="Purpose of issuance"
                    rows={3}
                    className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  />
                </div>

                <DialogFooter className="gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowIssuanceDialog(false)}
                    className="bg-background/50 hover:bg-background border-border/50"
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={loading} className="bg-primary hover:bg-primary/90">
                    {loading ? "Creating..." : "Create Issuance"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={showReceiptDialog} onOpenChange={setShowReceiptDialog}>
            <DialogTrigger asChild>
              <Button variant="outline" className="gap-2 bg-background/50 hover:bg-background border-border/50">
                <Package className="h-4 w-4" />
                New Receipt
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
              <DialogHeader className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Package className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-semibold">Create Chemical Receipt</DialogTitle>
                    <DialogDescription className="text-sm text-muted-foreground">
                      Record receipt of chemicals from suppliers
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <form onSubmit={handleReceiptSubmit} className="space-y-5">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Chemical *</Label>
                    <Select
                      value={receiptForm.chemical_id}
                      onValueChange={(value) => setReceiptForm({ ...receiptForm, chemical_id: value })}
                    >
                      <SelectTrigger className="bg-background/50 border-border/50 focus:bg-background">
                        <SelectValue placeholder="Select chemical" />
                      </SelectTrigger>
                      <SelectContent className="bg-popover/95 backdrop-blur-sm border-border/50">
                        {chemicals.map((chemical) => (
                          <SelectItem key={chemical.id} value={chemical.id.toString()}>
                            {chemical.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Supplier *</Label>
                    <Select
                      value={receiptForm.supplier_id}
                      onValueChange={(value) => setReceiptForm({ ...receiptForm, supplier_id: value })}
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
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Location *</Label>
                    <Select
                      value={receiptForm.location_id}
                      onValueChange={(value) => setReceiptForm({ ...receiptForm, location_id: value })}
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
                    <Label className="text-sm font-medium">Received By *</Label>
                    <Select
                      value={receiptForm.received_by}
                      onValueChange={(value) => setReceiptForm({ ...receiptForm, received_by: value })}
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
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium flex items-center gap-2">
                      <Package className="h-4 w-4 text-muted-foreground" />
                      SIV Number *
                    </Label>
                    <Input
                      value={receiptForm.siv_number}
                      onChange={(e) => setReceiptForm({ ...receiptForm, siv_number: e.target.value })}
                      placeholder="SIV-001"
                      className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Batch Number *</Label>
                    <Input
                      value={receiptForm.batch_number}
                      onChange={(e) => setReceiptForm({ ...receiptForm, batch_number: e.target.value })}
                      placeholder="BATCH-001"
                      className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                      required
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-sm font-medium flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-muted-foreground" />
                      Receipt Date *
                    </Label>
                    <Input
                      type="date"
                      value={receiptForm.receipt_date}
                      onChange={(e) => setReceiptForm({ ...receiptForm, receipt_date: e.target.value })}
                      className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                      required
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-sm font-medium">Expiry Date</Label>
                  <Input
                    type="date"
                    value={receiptForm.expiry_date}
                    onChange={(e) => setReceiptForm({ ...receiptForm, expiry_date: e.target.value })}
                    className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-sm font-medium">Notes</Label>
                  <Textarea
                    value={receiptForm.notes}
                    onChange={(e) => setReceiptForm({ ...receiptForm, notes: e.target.value })}
                    placeholder="Additional notes"
                    rows={3}
                    className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  />
                </div>

                <DialogFooter className="gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowReceiptDialog(false)}
                    className="bg-background/50 hover:bg-background border-border/50"
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={loading} className="bg-primary hover:bg-primary/90">
                    {loading ? "Creating..." : "Create Receipt"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Card className="slack-shadow border-border/50 bg-card/50 backdrop-blur-sm">
        <Tabs defaultValue="issuances" className="w-full">
          <div className="border-b border-border/50 px-6 pt-6">
            <TabsList className="grid w-full grid-cols-2 lg:w-auto bg-muted/50 p-1 h-auto">
              <TabsTrigger
                value="issuances"
                className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2 gap-2"
              >
                <Send className="h-4 w-4" />
                Issuances
              </TabsTrigger>
              <TabsTrigger
                value="receipts"
                className="data-[state=active]:bg-background data-[state=active]:text-foreground text-sm py-2 gap-2"
              >
                <Package className="h-4 w-4" />
                Receipts
              </TabsTrigger>
            </TabsList>
          </div>

          <div className="p-6">
            <TabsContent value="issuances" className="mt-0">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-semibold text-foreground">Chemical Issuances</h3>
                    <p className="text-sm text-muted-foreground">Track all chemical issuance transactions</p>
                  </div>
                  <Badge variant="secondary" className="px-3 py-1">
                    {issuances.length} Total
                  </Badge>
                </div>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>REQ No.</TableHead>
                        <TableHead>Chemical</TableHead>
                        <TableHead>From → To</TableHead>
                        <TableHead>Issued To</TableHead>
                        <TableHead>Quantity</TableHead>
                        <TableHead>Total Cost</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {issuances.map((issuance) => (
                        <TableRow key={issuance.id}>
                          <TableCell className="font-medium">{issuance.requisition_number}</TableCell>
                          <TableCell>{issuance.chemicals?.name}</TableCell>
                          <TableCell>
                            <div className="text-sm">
                              <div>{issuance.from_location?.name}</div>
                              <div className="text-muted-foreground">→ {issuance.to_location?.name}</div>
                            </div>
                          </TableCell>
                          <TableCell>{issuance.qcc_users?.name}</TableCell>
                          <TableCell>
                            <div className="text-sm">
                              <div>{issuance.number_of_units} units</div>
                              <div className="text-muted-foreground">{issuance.total_weight}kg total</div>
                            </div>
                          </TableCell>
                          <TableCell>GH₵ {issuance.total_cost?.toFixed(2)}</TableCell>
                          <TableCell>{new Date(issuance.issuance_date).toLocaleDateString()}</TableCell>
                          <TableCell>
                            <Badge variant="default">Completed</Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleView(issuance, "issuance")}
                                className="h-8 w-8 p-0"
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleEditIssuance(issuance)}
                                className="h-8 w-8 p-0"
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteIssuance(issuance.id)}
                                className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </TabsContent>

            <TabsContent value="receipts" className="mt-0">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-lg font-semibold text-foreground">Chemical Receipts</h3>
                    <p className="text-sm text-muted-foreground">Track all chemical receipt transactions</p>
                  </div>
                  <Badge variant="secondary" className="px-3 py-1">
                    {receipts.length} Total
                  </Badge>
                </div>
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>SIV No.</TableHead>
                        <TableHead>Chemical</TableHead>
                        <TableHead>Supplier</TableHead>
                        <TableHead>Batch No.</TableHead>
                        <TableHead>Location</TableHead>
                        <TableHead>Quantity</TableHead>
                        <TableHead>Total Cost</TableHead>
                        <TableHead>Expiry</TableHead>
                        <TableHead>Received By</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {receipts.map((receipt) => (
                        <TableRow key={receipt.id}>
                          <TableCell className="font-medium">{receipt.siv_number}</TableCell>
                          <TableCell>{receipt.chemicals?.name}</TableCell>
                          <TableCell>{receipt.suppliers?.name}</TableCell>
                          <TableCell>{receipt.batch_number}</TableCell>
                          <TableCell>{receipt.qcc_locations?.name}</TableCell>
                          <TableCell>
                            <div className="text-sm">
                              <div>{receipt.number_of_units} units</div>
                              <div className="text-muted-foreground">{receipt.total_weight}kg total</div>
                            </div>
                          </TableCell>
                          <TableCell>GH₵ {receipt.total_cost?.toFixed(2)}</TableCell>
                          <TableCell>
                            {receipt.expiry_date ? (
                              <Badge variant={new Date(receipt.expiry_date) < new Date() ? "destructive" : "secondary"}>
                                {new Date(receipt.expiry_date).toLocaleDateString()}
                              </Badge>
                            ) : (
                              <span className="text-muted-foreground">N/A</span>
                            )}
                          </TableCell>
                          <TableCell>{receipt.qcc_users?.name}</TableCell>
                          <TableCell>{new Date(receipt.receipt_date).toLocaleDateString()}</TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleView(receipt, "receipt")}
                                className="h-8 w-8 p-0"
                              >
                                <Eye className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleEditReceipt(receipt)}
                                className="h-8 w-8 p-0"
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDeleteReceipt(receipt.id)}
                                className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                              >
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </TabsContent>
          </div>
        </Tabs>
      </Card>

      <Dialog open={editIssuanceDialog} onOpenChange={setEditIssuanceDialog}>
        <DialogContent className="max-w-2xl slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
          <DialogHeader className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Edit className="h-5 w-5 text-primary" />
              </div>
              <div>
                <DialogTitle className="text-lg font-semibold">Edit Chemical Issuance</DialogTitle>
                <DialogDescription className="text-sm text-muted-foreground">
                  Update the issuance information below
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <form onSubmit={handleIssuanceSubmit} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  REQ No. (Requisition Number) *
                </Label>
                <Input
                  value={issuanceForm.requisition_number}
                  onChange={(e) => setIssuanceForm({ ...issuanceForm, requisition_number: e.target.value })}
                  placeholder="REQ-001"
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium">Chemical *</Label>
                <Select
                  value={issuanceForm.chemical_id}
                  onValueChange={(value) => setIssuanceForm({ ...issuanceForm, chemical_id: value })}
                >
                  <SelectTrigger className="bg-background/50 border-border/50 focus:bg-background">
                    <SelectValue placeholder="Select chemical" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover/95 backdrop-blur-sm border-border/50">
                    {chemicals.map((chemical) => (
                      <SelectItem key={chemical.id} value={chemical.id.toString()}>
                        {chemical.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium">From Location *</Label>
                <Select
                  value={issuanceForm.from_location_id}
                  onValueChange={(value) => setIssuanceForm({ ...issuanceForm, from_location_id: value })}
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
                <Label className="text-sm font-medium">To Location *</Label>
                <Select
                  value={issuanceForm.to_location_id}
                  onValueChange={(value) => setIssuanceForm({ ...issuanceForm, to_location_id: value })}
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
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium">Issued To *</Label>
                <Select
                  value={issuanceForm.issued_to}
                  onValueChange={(value) => setIssuanceForm({ ...issuanceForm, issued_to: value })}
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
                <Label className="text-sm font-medium flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  Issuance Date *
                </Label>
                <Input
                  type="date"
                  value={issuanceForm.issuance_date}
                  onChange={(e) => setIssuanceForm({ ...issuanceForm, issuance_date: e.target.value })}
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium">Number of Units *</Label>
                <Input
                  type="number"
                  value={issuanceForm.number_of_units}
                  onChange={(e) => setIssuanceForm({ ...issuanceForm, number_of_units: e.target.value })}
                  placeholder="10"
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium">Unit Weight *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={issuanceForm.unit_weight}
                  onChange={(e) => setIssuanceForm({ ...issuanceForm, unit_weight: e.target.value })}
                  placeholder="1.5"
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium">Unit Price *</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={issuanceForm.unit_price}
                  onChange={(e) => setIssuanceForm({ ...issuanceForm, unit_price: e.target.value })}
                  placeholder="25.00"
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium">Purpose</Label>
              <Textarea
                value={issuanceForm.purpose}
                onChange={(e) => setIssuanceForm({ ...issuanceForm, purpose: e.target.value })}
                placeholder="Purpose of issuance"
                rows={3}
                className="bg-background/50 border-border/50 focus:bg-background transition-colors"
              />
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setEditIssuanceDialog(false)
                  setEditingIssuance(null)
                }}
                className="bg-background/50 hover:bg-background border-border/50"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={loading} className="bg-primary hover:bg-primary/90">
                {loading ? "Updating..." : "Update Issuance"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={editReceiptDialog} onOpenChange={setEditReceiptDialog}>
        <DialogContent className="max-w-2xl slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
          <DialogHeader className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Edit className="h-5 w-5 text-primary" />
              </div>
              <div>
                <DialogTitle className="text-lg font-semibold">Edit Chemical Receipt</DialogTitle>
                <DialogDescription className="text-sm text-muted-foreground">
                  Update the receipt information below
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <form onSubmit={handleReceiptSubmit} className="space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium">Chemical *</Label>
                <Select
                  value={receiptForm.chemical_id}
                  onValueChange={(value) => setReceiptForm({ ...receiptForm, chemical_id: value })}
                >
                  <SelectTrigger className="bg-background/50 border-border/50 focus:bg-background">
                    <SelectValue placeholder="Select chemical" />
                  </SelectTrigger>
                  <SelectContent className="bg-popover/95 backdrop-blur-sm border-border/50">
                    {chemicals.map((chemical) => (
                      <SelectItem key={chemical.id} value={chemical.id.toString()}>
                        {chemical.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium">Supplier *</Label>
                <Select
                  value={receiptForm.supplier_id}
                  onValueChange={(value) => setReceiptForm({ ...receiptForm, supplier_id: value })}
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
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium">Location *</Label>
                <Select
                  value={receiptForm.location_id}
                  onValueChange={(value) => setReceiptForm({ ...receiptForm, location_id: value })}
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
                <Label className="text-sm font-medium">Received By *</Label>
                <Select
                  value={receiptForm.received_by}
                  onValueChange={(value) => setReceiptForm({ ...receiptForm, received_by: value })}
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
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium flex items-center gap-2">
                  <Package className="h-4 w-4 text-muted-foreground" />
                  SIV Number *
                </Label>
                <Input
                  value={receiptForm.siv_number}
                  onChange={(e) => setReceiptForm({ ...receiptForm, siv_number: e.target.value })}
                  placeholder="SIV-001"
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  required
                />
              </div>
              <div className="space-y-2">
                <Label className="text-sm font-medium">Batch Number *</Label>
                <Input
                  value={receiptForm.batch_number}
                  onChange={(e) => setReceiptForm({ ...receiptForm, batch_number: e.target.value })}
                  placeholder="BATCH-001"
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label className="text-sm font-medium flex items-center gap-2">
                  <Calendar className="h-4 w-4 text-muted-foreground" />
                  Receipt Date *
                </Label>
                <Input
                  type="date"
                  value={receiptForm.receipt_date}
                  onChange={(e) => setReceiptForm({ ...receiptForm, receipt_date: e.target.value })}
                  className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  required
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium">Expiry Date</Label>
              <Input
                type="date"
                value={receiptForm.expiry_date}
                onChange={(e) => setReceiptForm({ ...receiptForm, expiry_date: e.target.value })}
                className="bg-background/50 border-border/50 focus:bg-background transition-colors"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium">Notes</Label>
              <Textarea
                value={receiptForm.notes}
                onChange={(e) => setReceiptForm({ ...receiptForm, notes: e.target.value })}
                placeholder="Additional notes"
                rows={3}
                className="bg-background/50 border-border/50 focus:bg-background transition-colors"
              />
            </div>

            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setEditReceiptDialog(false)
                  setEditingReceipt(null)
                }}
                className="bg-background/50 hover:bg-background border-border/50"
              >
                Cancel
              </Button>
              <Button type="submit" disabled={loading} className="bg-primary hover:bg-primary/90">
                {loading ? "Updating..." : "Update Receipt"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={viewDialog} onOpenChange={setViewDialog}>
        <DialogContent className="max-w-2xl slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
          <DialogHeader className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Eye className="h-5 w-5 text-primary" />
              </div>
              <div>
                <DialogTitle className="text-lg font-semibold">
                  {viewType === "issuance" ? "Issuance Details" : "Receipt Details"}
                </DialogTitle>
                <DialogDescription className="text-sm text-muted-foreground">
                  View complete transaction information
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          {viewingItem && (
            <div className="space-y-4">
              {viewType === "issuance" ? (
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <strong>REQ No.:</strong> {viewingItem.requisition_number}
                  </div>
                  <div>
                    <strong>Chemical:</strong> {viewingItem.chemicals?.name}
                  </div>
                  <div>
                    <strong>From:</strong> {viewingItem.from_location?.name}
                  </div>
                  <div>
                    <strong>To:</strong> {viewingItem.to_location?.name}
                  </div>
                  <div>
                    <strong>Issued To:</strong> {viewingItem.qcc_users?.name}
                  </div>
                  <div>
                    <strong>Date:</strong> {new Date(viewingItem.issuance_date).toLocaleDateString()}
                  </div>
                  <div>
                    <strong>Units:</strong> {viewingItem.number_of_units}
                  </div>
                  <div>
                    <strong>Unit Weight:</strong> {viewingItem.unit_weight}kg
                  </div>
                  <div>
                    <strong>Total Weight:</strong> {viewingItem.total_weight}kg
                  </div>
                  <div>
                    <strong>Unit Price:</strong> GH₵ {viewingItem.unit_price}
                  </div>
                  <div>
                    <strong>Total Cost:</strong> GH₵ {viewingItem.total_cost?.toFixed(2)}
                  </div>
                  <div className="col-span-2">
                    <strong>Purpose:</strong> {viewingItem.purpose || "N/A"}
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <strong>SIV No.:</strong> {viewingItem.siv_number}
                  </div>
                  <div>
                    <strong>Batch No.:</strong> {viewingItem.batch_number}
                  </div>
                  <div>
                    <strong>Chemical:</strong> {viewingItem.chemicals?.name}
                  </div>
                  <div>
                    <strong>Supplier:</strong> {viewingItem.suppliers?.name}
                  </div>
                  <div>
                    <strong>Location:</strong> {viewingItem.qcc_locations?.name}
                  </div>
                  <div>
                    <strong>Received By:</strong> {viewingItem.qcc_users?.name}
                  </div>
                  <div>
                    <strong>Receipt Date:</strong> {new Date(viewingItem.receipt_date).toLocaleDateString()}
                  </div>
                  <div>
                    <strong>Expiry Date:</strong>{" "}
                    {viewingItem.expiry_date ? new Date(viewingItem.expiry_date).toLocaleDateString() : "N/A"}
                  </div>
                  <div>
                    <strong>Units:</strong> {viewingItem.number_of_units}
                  </div>
                  <div>
                    <strong>Unit Weight:</strong> {viewingItem.unit_weight}kg
                  </div>
                  <div>
                    <strong>Total Weight:</strong> {viewingItem.total_weight}kg
                  </div>
                  <div>
                    <strong>Unit Price:</strong> GH₵ {viewingItem.unit_price}
                  </div>
                  <div>
                    <strong>Total Cost:</strong> GH₵ {viewingItem.total_cost?.toFixed(2)}
                  </div>
                  <div className="col-span-2">
                    <strong>Notes:</strong> {viewingItem.notes || "N/A"}
                  </div>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setViewDialog(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
