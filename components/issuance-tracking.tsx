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
import { Send, Package, Edit, Eye, Trash2 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { toast } from "@/hooks/use-toast"
import { useAuth } from "@/lib/auth"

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
  const { user } = useAuth()

  const [chemicals, setChemicals] = useState<Chemical[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [users, setUsers] = useState<any[]>([])
  const [filteredUsers, setFilteredUsers] = useState<any[]>([])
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
  const [activeTab, setActiveTab] = useState<"inventory" | "analytics" | "ledger">("inventory")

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
    received_by: user?.id?.toString() || "",
    notes: "",
    unit_type: "L",
  })

  useEffect(() => {
    loadInitialData()
    loadIssuances()
    loadReceipts()
  }, [])

  const filterUsersForIssuance = () => {
    if (!user || !users.length) return

    let filtered: any[] = []

    if (user.user_roles.name === "District Store Keeper") {
      // District Store Keeper can only issue to District Staff in their district
      filtered = users.filter((u) => u.user_roles?.name === "District Staff" && u.location_id === user.location_id)
    } else if (user.user_roles.name === "Regional Store Keeper") {
      // Regional Store Keeper can issue to District Store Keepers and Regional Staff in their region
      filtered = users.filter(
        (u) =>
          (u.user_roles?.name === "District Store Keeper" || u.user_roles?.name === "Regional Staff") &&
          u.region_id === user.region_id,
      )
    } else if (user.user_roles.name === "Head Office Central Stores Keeper") {
      // Central Store Keeper can issue to Regional Store Keepers and Head Office Staff only
      filtered = users.filter(
        (u) => u.user_roles?.name === "Regional Store Keeper" || u.user_roles?.name === "Head Office Staff",
      )
    } else {
      // For other roles, show all users (fallback)
      filtered = users
    }

    setFilteredUsers(filtered)
  }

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

      const { data: usersData } = await supabase
        .from("qcc_users")
        .select(`
          id, 
          full_name, 
          location_id, 
          region_id,
          user_roles(name)
        `)
        .eq("status", "active")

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
      console.log("[v0] Loading issuances...")
      const supabase = createClient()

      // First fetch issuances without foreign key joins
      const { data: issuanceData, error: issuanceError } = await supabase
        .from("chemical_issuances")
        .select("*")
        .order("created_at", { ascending: false })

      if (issuanceError) {
        console.error("[v0] Error loading issuances:", issuanceError)
        toast({
          title: "Error",
          description: `Failed to load issuances: ${issuanceError.message}`,
          variant: "destructive",
        })
        return
      }

      // Fetch related data separately
      const chemicalIds = [...new Set(issuanceData?.map((i) => i.chemical_id).filter(Boolean))]
      const userIds = [
        ...new Set([
          ...issuanceData?.map((i) => i.issued_to).filter(Boolean),
          ...issuanceData?.map((i) => i.issued_by).filter(Boolean),
        ]),
      ]
      const locationIds = [
        ...new Set([
          ...issuanceData?.map((i) => i.from_location_id).filter(Boolean),
          ...issuanceData?.map((i) => i.to_location_id).filter(Boolean),
        ]),
      ]

      // Fetch chemicals
      const { data: chemicals } = await supabase
        .from("chemicals")
        .select("id, name, measurement_unit")
        .in("id", chemicalIds)

      // Fetch users
      const { data: users } = await supabase.from("qcc_users").select("id, full_name").in("id", userIds)

      // Fetch locations
      const { data: locations } = await supabase.from("qcc_locations").select("id, name").in("id", locationIds)

      // Create lookup maps
      const chemicalMap = new Map(chemicals?.map((c) => [c.id, c]) || [])
      const userMap = new Map(users?.map((u) => [u.id, u]) || [])
      const locationMap = new Map(locations?.map((l) => [l.id, l]) || [])

      // Combine data
      const enrichedIssuances =
        issuanceData?.map((issuance) => ({
          ...issuance,
          chemicals: chemicalMap.get(issuance.chemical_id),
          issued_to_user: userMap.get(issuance.issued_to),
          issued_by_user: userMap.get(issuance.issued_by),
          from_location: locationMap.get(issuance.from_location_id),
          to_location: locationMap.get(issuance.to_location_id),
        })) || []

      console.log("[v0] Loaded issuances:", enrichedIssuances)
      setIssuances(enrichedIssuances)

      if (enrichedIssuances.length > 0) {
        toast({
          title: "Success",
          description: `Loaded ${enrichedIssuances.length} issuances successfully`,
        })
      }
    } catch (error) {
      console.error("[v0] Error loading issuances:", error)
      toast({
        title: "Error",
        description: "Failed to load issuances. Please try again.",
        variant: "destructive",
      })
    }
  }

  const loadReceipts = async () => {
    try {
      console.log("[v0] Loading receipts...")
      const supabase = createClient()

      // First fetch receipts without foreign key joins
      const { data: receiptData, error: receiptError } = await supabase
        .from("chemical_receipts")
        .select("*")
        .order("created_at", { ascending: false })

      if (receiptError) {
        console.error("[v0] Error loading receipts:", receiptError)
        toast({
          title: "Error",
          description: `Failed to load receipts: ${receiptError.message}`,
          variant: "destructive",
        })
        return
      }

      // Fetch related data separately
      const chemicalIds = [...new Set(receiptData?.map((r) => r.chemical_id).filter(Boolean))]
      const supplierIds = [...new Set(receiptData?.map((r) => r.supplier_id).filter(Boolean))]
      const locationIds = [...new Set(receiptData?.map((r) => r.location_id).filter(Boolean))]
      const userIds = [...new Set(receiptData?.map((r) => r.received_by).filter(Boolean))]

      // Fetch related data
      const [{ data: chemicals }, { data: suppliers }, { data: locations }, { data: users }] = await Promise.all([
        supabase.from("chemicals").select("id, name, measurement_unit").in("id", chemicalIds),
        supabase.from("suppliers").select("id, name").in("id", supplierIds),
        supabase.from("qcc_locations").select("id, name").in("id", locationIds),
        supabase.from("qcc_users").select("id, full_name").in("id", userIds),
      ])

      // Create lookup maps
      const chemicalMap = new Map(chemicals?.map((c) => [c.id, c]) || [])
      const supplierMap = new Map(suppliers?.map((s) => [s.id, s]) || [])
      const locationMap = new Map(locations?.map((l) => [l.id, l]) || [])
      const userMap = new Map(users?.map((u) => [u.id, u]) || [])

      // Combine data
      const enrichedReceipts =
        receiptData?.map((receipt) => ({
          ...receipt,
          chemicals: chemicalMap.get(receipt.chemical_id),
          suppliers: supplierMap.get(receipt.supplier_id),
          qcc_locations: locationMap.get(receipt.location_id),
          received_by_user: userMap.get(receipt.received_by),
        })) || []

      console.log("[v0] Loaded receipts:", enrichedReceipts)
      setReceipts(enrichedReceipts)

      if (enrichedReceipts.length > 0) {
        toast({
          title: "Success",
          description: `Loaded ${enrichedReceipts.length} receipts successfully`,
        })
      }
    } catch (error) {
      console.error("[v0] Error loading receipts:", error)
      toast({
        title: "Error",
        description: "Failed to load receipts. Please try again.",
        variant: "destructive",
      })
    }
  }

  const handleEditIssuance = (issuance: Issuance) => {
    setEditingIssuance(issuance)
    setIssuanceForm({
      requisition_number: issuance.requisition_number,
      chemical_id: issuance.chemical_id.toString(),
      issued_to: issuance.issued_to ? issuance.issued_to.toString() : "",
      from_location_id: issuance.from_location_id.toString(),
      to_location_id: issuance.to_location_id.toString(),
      number_of_units: issuance.number_of_units.toString(),
      unit_weight: issuance.unit_weight ? issuance.unit_weight.toString() : "0",
      unit_price: issuance.unit_price ? issuance.unit_price.toString() : "0",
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
      unit_type: receipt.unit_type || "L",
    })
    setEditReceiptDialog(true)
  }

  const handleView = (item: any, type: "issuance" | "receipt") => {
    setViewingItem(item)
    setViewType(type)
    setViewDialog(true)
  }

  const handleDeleteIssuance = async (id: number) => {
    if (
      !confirm("Are you sure you want to delete this issuance record? This will also delete any related usage records.")
    ) {
      return
    }

    try {
      const supabase = createClient()

      // First check if there are any related chemical_usage records
      const { data: usageRecords, error: checkError } = await supabase
        .from("chemical_usage")
        .select("id")
        .eq("issuance_id", id)

      if (checkError) throw checkError

      // Delete related chemical_usage records first
      if (usageRecords && usageRecords.length > 0) {
        const { error: usageDeleteError } = await supabase.from("chemical_usage").delete().eq("issuance_id", id)

        if (usageDeleteError) throw usageDeleteError
      }

      // Now delete the issuance record
      const { error } = await supabase.from("chemical_issuances").delete().eq("id", id)

      if (error) throw error

      toast({
        title: "Success",
        description: "Issuance record and related usage records deleted successfully.",
      })

      loadIssuances()
    } catch (error) {
      console.error("Error deleting issuance:", error)
      toast({
        title: "Error",
        description: `Failed to delete issuance record: ${error.message}`,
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

  const handleReceiptSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      console.log("[v0] Starting receipt submission with data:", receiptForm)

      const unitQuantity = Number.parseFloat(receiptForm.number_of_units)
      const unitWeight = Number.parseFloat(receiptForm.unit_weight)
      const unitPrice = Number.parseFloat(receiptForm.unit_price)

      // Enhanced validation with specific field feedback
      const validationErrors = []
      if (!receiptForm.chemical_id) validationErrors.push("Chemical selection is required")
      if (!receiptForm.supplier_id) validationErrors.push("Supplier selection is required")
      if (!receiptForm.location_id) validationErrors.push("Location selection is required")
      if (!receiptForm.siv_number) validationErrors.push("SIV Number is required")
      if (!receiptForm.batch_number) validationErrors.push("Batch Number is required")
      if (!unitQuantity || unitQuantity <= 0) validationErrors.push("Valid unit quantity is required")
      if (!unitWeight || unitWeight <= 0) validationErrors.push("Valid unit weight is required")
      if (!unitPrice || unitPrice <= 0) validationErrors.push("Valid unit price is required")
      if (!receiptForm.receipt_date) validationErrors.push("Receipt date is required")
      if (!receiptForm.received_by) validationErrors.push("Received by field is required")

      if (validationErrors.length > 0) {
        toast({
          title: "Validation Error",
          description: `Please correct the following: ${validationErrors.join(", ")}`,
          variant: "destructive",
        })
        return
      }

      const totalWeight = unitQuantity * unitWeight
      const totalCost = unitQuantity * unitPrice

      console.log("[v0] Calculated totals - Weight:", totalWeight, "Cost:", totalCost)

      const supabase = createClient()
      const receiptData = {
        chemical_id: Number.parseInt(receiptForm.chemical_id),
        supplier_id: Number.parseInt(receiptForm.supplier_id),
        location_id: Number.parseInt(receiptForm.location_id),
        siv_number: receiptForm.siv_number.trim(),
        batch_number: receiptForm.batch_number.trim(),
        number_of_units: unitQuantity,
        unit_weight: unitWeight,
        total_weight: totalWeight,
        unit_price: unitPrice,
        total_cost: totalCost,
        expiry_date: receiptForm.expiry_date || null,
        receipt_date: receiptForm.receipt_date,
        received_by: Number.parseInt(receiptForm.received_by),
        notes: receiptForm.notes?.trim() || null,
        unit_type: receiptForm.unit_type || "L", // Default to Liters
      }

      console.log("[v0] Submitting receipt data:", receiptData)

      let result
      if (editingReceipt) {
        result = await supabase.from("chemical_receipts").update(receiptData).eq("id", editingReceipt.id).select()
      } else {
        result = await supabase.from("chemical_receipts").insert([receiptData]).select()
      }

      console.log("[v0] Database result:", result)

      if (result.error) {
        console.error("[v0] Database error:", result.error)
        throw new Error(`Database error: ${result.error.message}`)
      }

      // Update stock levels after successful receipt
      if (result.data && result.data.length > 0) {
        const stockUpdateResult = await supabase.from("chemical_stock").upsert(
          {
            chemical_id: receiptData.chemical_id,
            location_id: receiptData.location_id,
            current_stock: totalWeight,
            minimum_stock: 10, // Default minimum
            maximum_stock: 1000, // Default maximum
          },
          {
            onConflict: "chemical_id,location_id",
          },
        )

        if (stockUpdateResult.error) {
          console.error("[v0] Stock update error:", stockUpdateResult.error)
          // Don't fail the receipt, just warn
          toast({
            title: "Warning",
            description: "Receipt saved but stock levels may not be updated. Please check inventory.",
            variant: "destructive",
          })
        }
      }

      toast({
        title: "Success",
        description: `Receipt ${editingReceipt ? "updated" : "created"} successfully. Stock levels updated.`,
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
        received_by: user?.id?.toString() || "",
        notes: "",
        unit_type: "L",
      })

      setShowReceiptDialog(false)
      setEditReceiptDialog(false)
      setEditingReceipt(null)
      loadReceipts()
    } catch (error) {
      console.error("[v0] Error with receipt:", error)
      toast({
        title: "Error",
        description:
          error instanceof Error
            ? error.message
            : `Failed to ${editingReceipt ? "update" : "create"} receipt. Please check all fields and try again.`,
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleIssuanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      console.log("[v0] Starting issuance submission with data:", issuanceForm)

      const quantity = Number.parseFloat(issuanceForm.number_of_units)

      // Enhanced validation
      const validationErrors = []
      if (!issuanceForm.chemical_id) validationErrors.push("Chemical selection is required")
      if (!issuanceForm.location_id) validationErrors.push("Location selection is required")
      if (!issuanceForm.issued_to) validationErrors.push("Issued to field is required")
      if (!issuanceForm.requisition_number) validationErrors.push("REQ Number is required")
      if (!quantity || quantity <= 0) validationErrors.push("Valid quantity is required")
      if (!issuanceForm.issuance_date) validationErrors.push("Issuance date is required")

      if (validationErrors.length > 0) {
        toast({
          title: "Validation Error",
          description: `Please correct the following: ${validationErrors.join(", ")}`,
          variant: "destructive",
        })
        return
      }

      const supabase = createClient()
      const issuanceData = {
        chemical_id: Number.parseInt(issuanceForm.chemical_id),
        location_id: Number.parseInt(issuanceForm.location_id),
        issued_to: Number.parseInt(issuanceForm.issued_to),
        requisition_number: issuanceForm.requisition_number.trim(),
        number_of_units: quantity,
        issuance_date: issuanceForm.issuance_date,
        issued_by: user?.id || 0,
        notes: issuanceForm.notes?.trim() || null,
        unit_type: issuanceForm.unit_type || "L",
      }

      console.log("[v0] Submitting issuance data:", issuanceData)

      let result
      if (editingIssuance) {
        result = await supabase.from("chemical_issuances").update(issuanceData).eq("id", editingIssuance.id).select()
      } else {
        result = await supabase.from("chemical_issuances").insert([issuanceData]).select()
      }

      console.log("[v0] Database result:", result)

      if (result.error) {
        console.error("[v0] Database error:", result.error)
        throw new Error(`Database error: ${result.error.message}`)
      }

      toast({
        title: "Success",
        description: `Issuance ${editingIssuance ? "updated" : "created"} successfully.`,
      })

      // Reset form
      setIssuanceForm({
        chemical_id: "",
        location_id: "",
        issued_to: "",
        requisition_number: "",
        number_of_units: "",
        issuance_date: new Date().toISOString().split("T")[0],
        notes: "",
        unit_type: "L",
      })

      setShowIssuanceDialog(false)
      setEditIssuanceDialog(false)
      setEditingIssuance(null)
      loadIssuances()
    } catch (error) {
      console.error("[v0] Error with issuance:", error)
      toast({
        title: "Error",
        description:
          error instanceof Error
            ? error.message
            : `Failed to ${editingIssuance ? "update" : "create"} issuance. Please check all fields and try again.`,
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    filterUsersForIssuance()
  }, [user, users])

  useEffect(() => {
    if (user?.id) {
      setReceiptForm((prev) => ({
        ...prev,
        received_by: user.id.toString(),
      }))
    }
  }, [user])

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
              <form onSubmit={handleIssuanceSubmit} className="space-y-4">
                {/* Basic Information Section */}
                <div className="bg-muted/30 p-4 rounded-lg space-y-4">
                  <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
                    Basic Information
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium flex items-center gap-2">
                        <Package className="h-4 w-4 text-muted-foreground" />
                        Requisition Number *
                      </Label>
                      <Input
                        value={issuanceForm.requisition_number}
                        onChange={(e) => setIssuanceForm({ ...issuanceForm, requisition_number: e.target.value })}
                        placeholder="REQ-001"
                        className="h-9"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Chemical *</Label>
                      <Select
                        value={issuanceForm.chemical_id}
                        onValueChange={(value) => setIssuanceForm({ ...issuanceForm, chemical_id: value })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Select chemical" />
                        </SelectTrigger>
                        <SelectContent>
                          {chemicals.map((chemical) => (
                            <SelectItem key={chemical.id} value={chemical.id.toString()}>
                              {chemical.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Issued To *</Label>
                      <Select
                        value={issuanceForm.issued_to}
                        onValueChange={(value) => setIssuanceForm({ ...issuanceForm, issued_to: value })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Select user" />
                        </SelectTrigger>
                        <SelectContent>
                          {filteredUsers.map((user) => (
                            <SelectItem key={user.id} value={user.id.toString()}>
                              {user.full_name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Purpose</Label>
                      <Input
                        value={issuanceForm.purpose}
                        onChange={(e) => setIssuanceForm({ ...issuanceForm, purpose: e.target.value })}
                        placeholder="Research"
                        className="h-9"
                      />
                    </div>
                  </div>
                </div>

                {/* Quantity & Pricing Section */}
                <div className="bg-muted/30 p-4 rounded-lg space-y-4">
                  <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
                    Quantity & Pricing
                  </h3>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Units *</Label>
                      <Input
                        type="number"
                        value={issuanceForm.number_of_units}
                        onChange={(e) => setIssuanceForm({ ...issuanceForm, number_of_units: e.target.value })}
                        placeholder="10"
                        className="h-9"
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
                        className="h-9"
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
                        className="h-9"
                        required
                      />
                    </div>
                  </div>

                  {issuanceForm.number_of_units && issuanceForm.unit_weight && issuanceForm.unit_price && (
                    <div className="grid grid-cols-2 gap-4 p-3 bg-primary/5 rounded-lg border border-primary/20">
                      <div className="text-center">
                        <div className="text-lg font-bold text-primary">
                          {(
                            Number.parseFloat(issuanceForm.number_of_units) *
                            Number.parseFloat(issuanceForm.unit_weight)
                          ).toFixed(2)}{" "}
                          kg
                        </div>
                        <div className="text-xs text-muted-foreground">Total Weight</div>
                      </div>
                      <div className="text-center">
                        <div className="text-lg font-bold text-primary">
                          GH₵{" "}
                          {(
                            Number.parseFloat(issuanceForm.number_of_units) * Number.parseFloat(issuanceForm.unit_price)
                          ).toFixed(2)}
                        </div>
                        <div className="text-xs text-muted-foreground">Total Cost</div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Location & Dates Section */}
                <div className="bg-muted/30 p-4 rounded-lg space-y-4">
                  <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
                    Location & Dates
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">From Location *</Label>
                      <Select
                        value={issuanceForm.from_location_id}
                        onValueChange={(value) => setIssuanceForm({ ...issuanceForm, from_location_id: value })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Select location" />
                        </SelectTrigger>
                        <SelectContent>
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
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Select location" />
                        </SelectTrigger>
                        <SelectContent>
                          {locations.map((location) => (
                            <SelectItem key={location.id} value={location.id.toString()}>
                              {location.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Issuance Date *</Label>
                    <Input
                      type="date"
                      value={issuanceForm.issuance_date}
                      onChange={(e) => setIssuanceForm({ ...issuanceForm, issuance_date: e.target.value })}
                      className="h-9"
                      required
                    />
                  </div>
                </div>

                {/* Action Buttons - Always Visible */}
                <div className="flex justify-end gap-3 pt-4 border-t border-border/50 bg-background/50 -mx-6 -mb-6 px-6 py-4 rounded-b-lg">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowIssuanceDialog(false)}
                    className="min-w-[100px]"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    className="min-w-[120px] bg-primary hover:bg-primary/90"
                    disabled={!issuanceForm.requisition_number || !issuanceForm.chemical_id || !issuanceForm.issued_to}
                  >
                    <Send className="h-4 w-4 mr-2" />
                    Create Issuance
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
          <Dialog open={showReceiptDialog} onOpenChange={setShowReceiptDialog}>
            <DialogTrigger asChild>
              <Button className="gap-2 bg-secondary hover:bg-secondary/90">
                <Package className="h-4 w-4" />
                New Receipt
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
              <DialogHeader className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-secondary/10 flex items-center justify-center">
                    <Package className="h-5 w-5 text-secondary" />
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-semibold">Create Chemical Receipt</DialogTitle>
                    <DialogDescription className="text-sm text-muted-foreground">
                      Record receipt of chemicals from suppliers with proper documentation
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <form onSubmit={handleReceiptSubmit} className="space-y-4">
                {/* Basic Information Section */}
                <div className="bg-muted/30 p-4 rounded-lg space-y-4">
                  <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
                    Basic Information
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium flex items-center gap-2">
                        <Package className="h-4 w-4 text-muted-foreground" />
                        SIV Number *
                      </Label>
                      <Input
                        value={receiptForm.siv_number}
                        onChange={(e) => setReceiptForm({ ...receiptForm, siv_number: e.target.value })}
                        placeholder="SIV-001"
                        className="h-9"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Batch Number</Label>
                      <Input
                        value={receiptForm.batch_number}
                        onChange={(e) => setReceiptForm({ ...receiptForm, batch_number: e.target.value })}
                        placeholder="BATCH-001"
                        className="h-9"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Chemical *</Label>
                      <Select
                        value={receiptForm.chemical_id}
                        onValueChange={(value) => setReceiptForm({ ...receiptForm, chemical_id: value })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Select chemical" />
                        </SelectTrigger>
                        <SelectContent>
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
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Select supplier" />
                        </SelectTrigger>
                        <SelectContent>
                          {suppliers.map((supplier) => (
                            <SelectItem key={supplier.id} value={supplier.id.toString()}>
                              {supplier.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

                {/* Quantity & Pricing Section */}
                <div className="bg-muted/30 p-4 rounded-lg space-y-4">
                  <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
                    Quantity & Pricing
                  </h3>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Units *</Label>
                      <Input
                        type="number"
                        value={receiptForm.number_of_units}
                        onChange={(e) => setReceiptForm({ ...receiptForm, number_of_units: e.target.value })}
                        placeholder="10"
                        className="h-9"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Unit Weight *</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={receiptForm.unit_weight}
                        onChange={(e) => setReceiptForm({ ...receiptForm, unit_weight: e.target.value })}
                        placeholder="1.5"
                        className="h-9"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Unit Price *</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={receiptForm.unit_price}
                        onChange={(e) => setReceiptForm({ ...receiptForm, unit_price: e.target.value })}
                        placeholder="25.00"
                        className="h-9"
                        required
                      />
                    </div>
                  </div>

                  {receiptForm.number_of_units && receiptForm.unit_weight && receiptForm.unit_price && (
                    <div className="grid grid-cols-2 gap-4 p-3 bg-primary/5 rounded-lg border border-primary/20">
                      <div className="text-center">
                        <div className="text-lg font-bold text-primary">
                          {(
                            Number.parseFloat(receiptForm.number_of_units) * Number.parseFloat(receiptForm.unit_weight)
                          ).toFixed(2)}{" "}
                          kg
                        </div>
                        <div className="text-xs text-muted-foreground">Total Weight</div>
                      </div>
                      <div className="text-center">
                        <div className="text-lg font-bold text-primary">
                          GH₵{" "}
                          {(
                            Number.parseFloat(receiptForm.number_of_units) * Number.parseFloat(receiptForm.unit_price)
                          ).toFixed(2)}
                        </div>
                        <div className="text-xs text-muted-foreground">Total Cost</div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Location & Dates Section */}
                <div className="bg-muted/30 p-4 rounded-lg space-y-4">
                  <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
                    Location & Dates
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Location *</Label>
                      <Select
                        value={receiptForm.location_id}
                        onValueChange={(value) => setReceiptForm({ ...receiptForm, location_id: value })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Select location" />
                        </SelectTrigger>
                        <SelectContent>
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
                      <Input value={user?.full_name || ""} disabled className="h-9 bg-muted/50" />
                      <p className="text-xs text-muted-foreground">Auto-populated</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Receipt Date *</Label>
                      <Input
                        type="date"
                        value={receiptForm.receipt_date}
                        onChange={(e) => setReceiptForm({ ...receiptForm, receipt_date: e.target.value })}
                        className="h-9"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Expiry Date</Label>
                      <Input
                        type="date"
                        value={receiptForm.expiry_date}
                        onChange={(e) => setReceiptForm({ ...receiptForm, expiry_date: e.target.value })}
                        className="h-9"
                      />
                    </div>
                  </div>
                </div>

                {/* Notes Section */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Notes</Label>
                  <Textarea
                    value={receiptForm.notes}
                    onChange={(e) => setReceiptForm({ ...receiptForm, notes: e.target.value })}
                    placeholder="Additional notes"
                    rows={2}
                    className="resize-none"
                  />
                </div>

                {/* Action Buttons - Always Visible */}
                <div className="flex justify-end gap-3 pt-4 border-t border-border/50 bg-background/50 -mx-6 -mb-6 px-6 py-4 rounded-b-lg">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setShowReceiptDialog(false)}
                    className="min-w-[100px]"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    className="min-w-[120px] bg-primary hover:bg-primary/90"
                    disabled={!receiptForm.chemical_id || !receiptForm.supplier_id || !receiptForm.siv_number}
                  >
                    <Package className="h-4 w-4 mr-2" />
                    Create Receipt
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
          <Dialog open={editIssuanceDialog} onOpenChange={setEditIssuanceDialog}>
            <DialogTrigger asChild>
              <Button variant="ghost" className="gap-2">
                <Edit className="h-4 w-4" />
                Edit Issuance
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
              <DialogHeader className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Send className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-semibold">Edit Chemical Issuance</DialogTitle>
                    <DialogDescription className="text-sm text-muted-foreground">
                      Update chemical issuance details
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <form onSubmit={handleIssuanceSubmit} className="space-y-4">
                {/* Basic Information Section */}
                <div className="bg-muted/30 p-4 rounded-lg space-y-4">
                  <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
                    Basic Information
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium flex items-center gap-2">
                        <Package className="h-4 w-4 text-muted-foreground" />
                        Requisition Number *
                      </Label>
                      <Input
                        value={issuanceForm.requisition_number}
                        onChange={(e) => setIssuanceForm({ ...issuanceForm, requisition_number: e.target.value })}
                        placeholder="REQ-001"
                        className="h-9"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Chemical *</Label>
                      <Select
                        value={issuanceForm.chemical_id}
                        onChange={(e) => setIssuanceForm({ ...issuanceForm, chemical_id: e.target.value })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Select chemical" />
                        </SelectTrigger>
                        <SelectContent>
                          {chemicals.map((chemical) => (
                            <SelectItem key={chemical.id} value={chemical.id.toString()}>
                              {chemical.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Issued To *</Label>
                      <Select
                        value={issuanceForm.issued_to}
                        onChange={(e) => setIssuanceForm({ ...issuanceForm, issued_to: e.target.value })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Select user" />
                        </SelectTrigger>
                        <SelectContent>
                          {filteredUsers.map((user) => (
                            <SelectItem key={user.id} value={user.id.toString()}>
                              {user.full_name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Purpose</Label>
                      <Input
                        value={issuanceForm.purpose}
                        onChange={(e) => setIssuanceForm({ ...issuanceForm, purpose: e.target.value })}
                        placeholder="Research"
                        className="h-9"
                      />
                    </div>
                  </div>
                </div>

                {/* Quantity & Pricing Section */}
                <div className="bg-muted/30 p-4 rounded-lg space-y-4">
                  <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
                    Quantity & Pricing
                  </h3>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Units *</Label>
                      <Input
                        type="number"
                        value={issuanceForm.number_of_units}
                        onChange={(e) => setIssuanceForm({ ...issuanceForm, number_of_units: e.target.value })}
                        placeholder="10"
                        className="h-9"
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
                        className="h-9"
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
                        className="h-9"
                        required
                      />
                    </div>
                  </div>

                  {issuanceForm.number_of_units && issuanceForm.unit_weight && issuanceForm.unit_price && (
                    <div className="grid grid-cols-2 gap-4 p-3 bg-primary/5 rounded-lg border border-primary/20">
                      <div className="text-center">
                        <div className="text-lg font-bold text-primary">
                          {(
                            Number.parseFloat(issuanceForm.number_of_units) *
                            Number.parseFloat(issuanceForm.unit_weight)
                          ).toFixed(2)}{" "}
                          kg
                        </div>
                        <div className="text-xs text-muted-foreground">Total Weight</div>
                      </div>
                      <div className="text-center">
                        <div className="text-lg font-bold text-primary">
                          GH₵{" "}
                          {(
                            Number.parseFloat(issuanceForm.number_of_units) * Number.parseFloat(issuanceForm.unit_price)
                          ).toFixed(2)}
                        </div>
                        <div className="text-xs text-muted-foreground">Total Cost</div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Location & Dates Section */}
                <div className="bg-muted/30 p-4 rounded-lg space-y-4">
                  <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
                    Location & Dates
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">From Location *</Label>
                      <Select
                        value={issuanceForm.from_location_id}
                        onChange={(e) => setIssuanceForm({ ...issuanceForm, from_location_id: e.target.value })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Select location" />
                        </SelectTrigger>
                        <SelectContent>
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
                        onChange={(e) => setIssuanceForm({ ...issuanceForm, to_location_id: e.target.value })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Select location" />
                        </SelectTrigger>
                        <SelectContent>
                          {locations.map((location) => (
                            <SelectItem key={location.id} value={location.id.toString()}>
                              {location.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Issuance Date *</Label>
                    <Input
                      type="date"
                      value={issuanceForm.issuance_date}
                      onChange={(e) => setIssuanceForm({ ...issuanceForm, issuance_date: e.target.value })}
                      className="h-9"
                      required
                    />
                  </div>
                </div>

                {/* Action Buttons - Always Visible */}
                <div className="flex justify-end gap-3 pt-4 border-t border-border/50 bg-background/50 -mx-6 -mb-6 px-6 py-4 rounded-b-lg">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditIssuanceDialog(false)}
                    className="min-w-[100px]"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    className="min-w-[120px] bg-primary hover:bg-primary/90"
                    disabled={!issuanceForm.requisition_number || !issuanceForm.chemical_id || !issuanceForm.issued_to}
                  >
                    <Send className="h-4 w-4 mr-2" />
                    Update Issuance
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
          <Dialog open={editReceiptDialog} onOpenChange={setEditReceiptDialog}>
            <DialogTrigger asChild>
              <Button variant="ghost" className="gap-2">
                <Edit className="h-4 w-4" />
                Edit Receipt
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-2xl slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
              <DialogHeader className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-secondary/10 flex items-center justify-center">
                    <Package className="h-5 w-5 text-secondary" />
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-semibold">Edit Chemical Receipt</DialogTitle>
                    <DialogDescription className="text-sm text-muted-foreground">
                      Update chemical receipt details
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <form onSubmit={handleReceiptSubmit} className="space-y-4">
                {/* Basic Information Section */}
                <div className="bg-muted/30 p-4 rounded-lg space-y-4">
                  <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
                    Basic Information
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium flex items-center gap-2">
                        <Package className="h-4 w-4 text-muted-foreground" />
                        SIV Number *
                      </Label>
                      <Input
                        value={receiptForm.siv_number}
                        onChange={(e) => setReceiptForm({ ...receiptForm, siv_number: e.target.value })}
                        placeholder="SIV-001"
                        className="h-9"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Batch Number</Label>
                      <Input
                        value={receiptForm.batch_number}
                        onChange={(e) => setReceiptForm({ ...receiptForm, batch_number: e.target.value })}
                        placeholder="BATCH-001"
                        className="h-9"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Chemical *</Label>
                      <Select
                        value={receiptForm.chemical_id}
                        onChange={(e) => setReceiptForm({ ...receiptForm, chemical_id: e.target.value })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Select chemical" />
                        </SelectTrigger>
                        <SelectContent>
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
                        onChange={(e) => setReceiptForm({ ...receiptForm, supplier_id: e.target.value })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Select supplier" />
                        </SelectTrigger>
                        <SelectContent>
                          {suppliers.map((supplier) => (
                            <SelectItem key={supplier.id} value={supplier.id.toString()}>
                              {supplier.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </div>

                {/* Quantity & Pricing Section */}
                <div className="bg-muted/30 p-4 rounded-lg space-y-4">
                  <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
                    Quantity & Pricing
                  </h3>
                  <div className="grid grid-cols-3 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Units *</Label>
                      <Input
                        type="number"
                        value={receiptForm.number_of_units}
                        onChange={(e) => setReceiptForm({ ...receiptForm, number_of_units: e.target.value })}
                        placeholder="10"
                        className="h-9"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Unit Weight *</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={receiptForm.unit_weight}
                        onChange={(e) => setReceiptForm({ ...receiptForm, unit_weight: e.target.value })}
                        placeholder="1.5"
                        className="h-9"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Unit Price *</Label>
                      <Input
                        type="number"
                        step="0.01"
                        value={receiptForm.unit_price}
                        onChange={(e) => setReceiptForm({ ...receiptForm, unit_price: e.target.value })}
                        placeholder="25.00"
                        className="h-9"
                        required
                      />
                    </div>
                  </div>

                  {receiptForm.number_of_units && receiptForm.unit_weight && receiptForm.unit_price && (
                    <div className="grid grid-cols-2 gap-4 p-3 bg-primary/5 rounded-lg border border-primary/20">
                      <div className="text-center">
                        <div className="text-lg font-bold text-primary">
                          {(
                            Number.parseFloat(receiptForm.number_of_units) * Number.parseFloat(receiptForm.unit_weight)
                          ).toFixed(2)}{" "}
                          kg
                        </div>
                        <div className="text-xs text-muted-foreground">Total Weight</div>
                      </div>
                      <div className="text-center">
                        <div className="text-lg font-bold text-primary">
                          GH₵{" "}
                          {(
                            Number.parseFloat(receiptForm.number_of_units) * Number.parseFloat(receiptForm.unit_price)
                          ).toFixed(2)}
                        </div>
                        <div className="text-xs text-muted-foreground">Total Cost</div>
                      </div>
                    </div>
                  )}
                </div>

                {/* Location & Dates Section */}
                <div className="bg-muted/30 p-4 rounded-lg space-y-4">
                  <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
                    Location & Dates
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Location *</Label>
                      <Select
                        value={receiptForm.location_id}
                        onChange={(e) => setReceiptForm({ ...receiptForm, location_id: e.target.value })}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue placeholder="Select location" />
                        </SelectTrigger>
                        <SelectContent>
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
                      <Input value={user?.full_name || ""} disabled className="h-9 bg-muted/50" />
                      <p className="text-xs text-muted-foreground">Auto-populated</p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Receipt Date *</Label>
                      <Input
                        type="date"
                        value={receiptForm.receipt_date}
                        onChange={(e) => setReceiptForm({ ...receiptForm, receipt_date: e.target.value })}
                        className="h-9"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Expiry Date</Label>
                      <Input
                        type="date"
                        value={receiptForm.expiry_date}
                        onChange={(e) => setReceiptForm({ ...receiptForm, expiry_date: e.target.value })}
                        className="h-9"
                      />
                    </div>
                  </div>
                </div>

                {/* Notes Section */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Notes</Label>
                  <Textarea
                    value={receiptForm.notes}
                    onChange={(e) => setReceiptForm({ ...receiptForm, notes: e.target.value })}
                    placeholder="Additional notes"
                    rows={2}
                    className="resize-none"
                  />
                </div>

                {/* Action Buttons - Always Visible */}
                <div className="flex justify-end gap-3 pt-4 border-t border-border/50 bg-background/50 -mx-6 -mb-6 px-6 py-4 rounded-b-lg">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setEditReceiptDialog(false)}
                    className="min-w-[100px]"
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    className="min-w-[120px] bg-primary hover:bg-primary/90"
                    disabled={!receiptForm.chemical_id || !receiptForm.supplier_id || !receiptForm.siv_number}
                  >
                    <Package className="h-4 w-4 mr-2" />
                    Update Receipt
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
          <Dialog open={viewDialog} onOpenChange={setViewDialog}>
            <DialogContent className="max-w-2xl slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
              <DialogHeader className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-muted/10 flex items-center justify-center">
                    {viewType === "issuance" ? (
                      <Send className="h-5 w-5 text-muted-foreground" />
                    ) : (
                      <Package className="h-5 w-5 text-muted-foreground" />
                    )}
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-semibold">
                      View {viewType === "issuance" ? "Issuance" : "Receipt"} Details
                    </DialogTitle>
                    <DialogDescription className="text-sm text-muted-foreground">
                      View detailed information about the selected {viewType === "issuance" ? "issuance" : "receipt"}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <div className="space-y-4">
                {viewType === "issuance" ? (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Requisition Number</Label>
                        <Input value={viewingItem?.requisition_number || ""} disabled className="h-9 bg-muted/50" />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Chemical</Label>
                        <Input value={viewingItem?.chemicals?.name || ""} disabled className="h-9 bg-muted/50" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Issued To</Label>
                        <Input value={viewingItem?.qcc_users?.name || ""} disabled className="h-9 bg-muted/50" />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Purpose</Label>
                        <Input value={viewingItem?.purpose || ""} disabled className="h-9 bg-muted/50" />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Units</Label>
                        <Input value={viewingItem?.number_of_units || ""} disabled className="h-9 bg-muted/50" />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Unit Weight</Label>
                        <Input value={viewingItem?.unit_weight || ""} disabled className="h-9 bg-muted/50" />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Unit Price</Label>
                        <Input value={viewingItem?.unit_price || ""} disabled className="h-9 bg-muted/50" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4 p-3 bg-primary/5 rounded-lg border border-primary/20">
                      <div className="text-center">
                        <div className="text-lg font-bold text-primary">
                          {viewingItem?.total_weight ? viewingItem.total_weight.toFixed(2) : "0.00"} kg
                        </div>
                        <div className="text-xs text-muted-foreground">Total Weight</div>
                      </div>
                      <div className="text-center">
                        <div className="text-lg font-bold text-primary">
                          GH₵ {viewingItem?.total_cost ? viewingItem.total_cost.toFixed(2) : "0.00"}
                        </div>
                        <div className="text-xs text-muted-foreground">Total Cost</div>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">From Location</Label>
                        <Input value={viewingItem?.from_location?.name || ""} disabled className="h-9 bg-muted/50" />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">To Location</Label>
                        <Input value={viewingItem?.to_location?.name || ""} disabled className="h-9 bg-muted/50" />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Issuance Date</Label>
                      <Input value={viewingItem?.issuance_date || ""} disabled className="h-9 bg-muted/50" />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">SIV Number</Label>
                        <Input value={viewingItem?.siv_number || ""} disabled className="h-9 bg-muted/50" />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Batch Number</Label>
                        <Input value={viewingItem?.batch_number || ""} disabled className="h-9 bg-muted/50" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Chemical</Label>
                        <Input value={viewingItem?.chemicals?.name || ""} disabled className="h-9 bg-muted/50" />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Supplier</Label>
                        <Input value={viewingItem?.suppliers?.name || ""} disabled className="h-9 bg-muted/50" />
                      </div>
                    </div>
                    <div className="grid grid-cols-3 gap-3">
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Units</Label>
                        <Input value={viewingItem?.number_of_units || ""} disabled className="h-9 bg-muted/50" />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Unit Weight</Label>
                        <Input value={viewingItem?.unit_weight || ""} disabled className="h-9 bg-muted/50" />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Unit Price</Label>
                        <Input value={viewingItem?.unit_price || ""} disabled className="h-9 bg-muted/50" />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4 p-3 bg-primary/5 rounded-lg border border-primary/20">
                      <div className="text-center">
                        <div className="text-lg font-bold text-primary">
                          {viewingItem?.total_weight ? viewingItem.total_weight.toFixed(2) : "0.00"} kg
                        </div>
                        <div className="text-xs text-muted-foreground">Total Weight</div>
                      </div>
                      <div className="text-center">
                        <div className="text-lg font-bold text-primary">
                          GH₵ {viewingItem?.total_cost ? viewingItem.total_cost.toFixed(2) : "0.00"}
                        </div>
                        <div className="text-xs text-muted-foreground">Total Cost</div>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Location</Label>
                      <Input value={viewingItem?.qcc_locations?.name || ""} disabled className="h-9 bg-muted/50" />
                    </div>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Receipt Date</Label>
                        <Input value={viewingItem?.receipt_date || ""} disabled className="h-9 bg-muted/50" />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Expiry Date</Label>
                        <Input value={viewingItem?.expiry_date || ""} disabled className="h-9 bg-muted/50" />
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Received By</Label>
                      <Input value={viewingItem?.qcc_users?.name || ""} disabled className="h-9 bg-muted/50" />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Notes</Label>
                      <Textarea value={viewingItem?.notes || ""} disabled className="resize-none bg-muted/50" />
                    </div>
                  </>
                )}
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setViewDialog(false)}>
                  Close
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <Tabs defaultValue="issuances" className="space-y-4">
        <TabsList>
          <TabsTrigger
            value="issuances"
            className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-background data-[state=active]:text-foreground"
          >
            Chemical Issuances
          </TabsTrigger>
          <TabsTrigger
            value="receipts"
            className="inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 data-[state=active]:bg-background data-[state=active]:text-foreground"
          >
            Chemical Receipts
          </TabsTrigger>
        </TabsList>
        <TabsContent value="issuances" className="space-y-4">
          <Card>
            <div className="relative w-full overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[100px]">Requisition No.</TableHead>
                    <TableHead>Chemical</TableHead>
                    <TableHead>Issued To</TableHead>
                    <TableHead>From Location</TableHead>
                    <TableHead>To Location</TableHead>
                    <TableHead>Issuance Date</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {issuances.length > 0 ? (
                    issuances.map((issuance) => (
                      <TableRow key={issuance.id}>
                        <TableCell className="font-medium">{issuance.requisition_number}</TableCell>
                        <TableCell>{issuance.chemicals?.name || "N/A"}</TableCell>
                        <TableCell>{issuance.issued_to_user?.full_name || "N/A"}</TableCell>
                        <TableCell>{issuance.from_location?.name || "N/A"}</TableCell>
                        <TableCell>{issuance.to_location?.name || "N/A"}</TableCell>
                        <TableCell>{new Date(issuance.issuance_date).toLocaleDateString()}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button variant="ghost" size="sm" onClick={() => handleView(issuance, "issuance")}>
                              <Eye className="h-4 w-4 mr-2" />
                              View
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => handleEditIssuance(issuance)}>
                              <Edit className="h-4 w-4 mr-2" />
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteIssuance(issuance.id)}
                              className="text-destructive hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Delete
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8">
                        No issuances found. Click "Add Issuance" to create your first record.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </TabsContent>
        <TabsContent value="receipts" className="space-y-4">
          <Card>
            <div className="relative w-full overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-[100px]">SIV Number</TableHead>
                    <TableHead>Chemical</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Receipt Date</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {receipts.length > 0 ? (
                    receipts.map((receipt) => (
                      <TableRow key={receipt.id}>
                        <TableCell className="font-medium">{receipt.siv_number}</TableCell>
                        <TableCell>{receipt.chemicals?.name || "N/A"}</TableCell>
                        <TableCell>{receipt.suppliers?.name || "N/A"}</TableCell>
                        <TableCell>{receipt.qcc_locations?.name || "N/A"}</TableCell>
                        <TableCell>{new Date(receipt.receipt_date).toLocaleDateString()}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button variant="ghost" size="sm" onClick={() => handleView(receipt, "receipt")}>
                              <Eye className="h-4 w-4 mr-2" />
                              View
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => handleEditReceipt(receipt)}>
                              <Edit className="h-4 w-4 mr-2" />
                              Edit
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleDeleteReceipt(receipt.id)}
                              className="text-destructive hover:text-destructive"
                            >
                              <Trash2 className="h-4 w-4 mr-2" />
                              Delete
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  ) : (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center py-8">
                        No receipts found. Click "Add Receipt" to create your first record.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
