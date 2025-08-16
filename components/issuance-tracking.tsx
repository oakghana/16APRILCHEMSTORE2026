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
import { Send, Package, Calendar } from "lucide-react"
import { createClient } from "@/lib/supabase/client"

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

  const handleIssuanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      const totalWeight = Number.parseFloat(issuanceForm.number_of_units) * Number.parseFloat(issuanceForm.unit_weight)
      const totalCost = Number.parseFloat(issuanceForm.number_of_units) * Number.parseFloat(issuanceForm.unit_price)

      const supabase = createClient()
      const { error } = await supabase.from("chemical_issuances").insert([
        {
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
          issued_by: 1, // TODO: Get from current user
        },
      ])

      if (error) throw error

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
      loadIssuances()
    } catch (error) {
      console.error("Error creating issuance:", error)
      alert("Error creating issuance. Please try again.")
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
      const { error } = await supabase.from("chemical_receipts").insert([
        {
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
          expiry_date: receiptForm.expiry_date,
          receipt_date: receiptForm.receipt_date,
          received_by: Number.parseInt(receiptForm.received_by),
          notes: receiptForm.notes,
        },
      ])

      if (error) throw error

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
      loadReceipts()
    } catch (error) {
      console.error("Error creating receipt:", error)
      alert("Error creating receipt. Please try again.")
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
                        <TableHead>Chemical</TableHead>
                        <TableHead>Supplier</TableHead>
                        <TableHead>Batch No.</TableHead>
                        <TableHead>Location</TableHead>
                        <TableHead>Quantity</TableHead>
                        <TableHead>Total Cost</TableHead>
                        <TableHead>Expiry</TableHead>
                        <TableHead>Received By</TableHead>
                        <TableHead>Date</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {receipts.map((receipt) => (
                        <TableRow key={receipt.id}>
                          <TableCell className="font-medium">{receipt.chemicals?.name}</TableCell>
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
    </div>
  )
}
