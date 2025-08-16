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
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Send, Package, Edit, Eye, Trash2 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Check, ChevronsUpDown } from "lucide-react"
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"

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
  issued_to_user: { full_name: string }
  issued_by_user: { full_name: string }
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
  received_by_user: { full_name: string }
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

  const [issuedToOpen, setIssuedToOpen] = useState(false)
  const [issuedToSearch, setIssuedToSearch] = useState("")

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
    notes: "",
    unit_type: "L",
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

  const [stockLevels, setStockLevels] = useState<any[]>([])
  const [assignedChemicals, setAssignedChemicals] = useState<any[]>([])
  const [editingIssuance, setEditingIssuance] = useState<any>(null)
  const [editingReceipt, setEditingReceipt] = useState<any>(null)

  const loadChemicals = async () => {
    try {
      const supabase = createClient()

      // Load chemicals
      const { data: chemicalsData } = await supabase
        .from("chemicals")
        .select("id, name, measurement_unit")
        .eq("active", true)

      setChemicals(chemicalsData || [])
    } catch (error) {
      console.error("Error loading chemicals:", error)
    }
  }

  const loadLocations = async () => {
    try {
      const supabase = createClient()

      // Load locations
      const { data: locationsData } = await supabase.from("qcc_locations").select("id, name, type").eq("active", true)

      setLocations(locationsData || [])
    } catch (error) {
      console.error("Error loading locations:", error)
    }
  }

  const loadUsers = async () => {
    try {
      const supabase = createClient()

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

      setUsers(usersData || [])
    } catch (error) {
      console.error("Error loading users:", error)
    }
  }

  const loadSuppliers = async () => {
    try {
      const supabase = createClient()

      // Load suppliers
      const { data: suppliersData } = await supabase.from("suppliers").select("id, name").eq("active", true)

      setSuppliers(suppliersData || [])
    } catch (error) {
      console.error("Error loading suppliers:", error)
    }
  }

  const loadIssuances = async () => {
    try {
      console.log("[v0] Loading issuances...")
      const supabase = createClient()

      // Fetch issuances without foreign key joins
      const { data: issuanceData, error: issuanceError } = await supabase
        .from("chemical_issuances")
        .select("*")
        .order("created_at", { ascending: false })

      if (issuanceError) {
        console.error("[v0] Error loading issuances:", issuanceError)
        toast.error("Failed to load issuances", {
          description: issuanceError.message,
          position: "bottom-left",
        })
        return
      }

      // Fetch related data separately
      const [chemicalsRes, usersRes, locationsRes] = await Promise.all([
        supabase.from("chemicals").select("id, name, measurement_unit"),
        supabase.from("qcc_users").select("id, full_name, location_id"),
        supabase.from("qcc_locations").select("id, name, region_id"),
      ])

      // Create lookup maps
      const chemicalsMap = new Map(chemicalsRes.data?.map((c) => [c.id, c]) || [])
      const usersMap = new Map(usersRes.data?.map((u) => [u.id, u]) || [])
      const locationsMap = new Map(locationsRes.data?.map((l) => [l.id, l]) || [])

      // Enrich issuance data
      const enrichedIssuances =
        issuanceData?.map((issuance) => ({
          ...issuance,
          chemicals: chemicalsMap.get(issuance.chemical_id),
          qcc_users_issued_to: usersMap.get(issuance.issued_to),
          qcc_users_issued_by: usersMap.get(issuance.issued_by),
          qcc_locations_from: locationsMap.get(issuance.from_location_id),
          qcc_locations_to: locationsMap.get(issuance.to_location_id),
        })) || []

      setIssuances(enrichedIssuances)

      if (enrichedIssuances.length > 0) {
        toast.success(`Loaded ${enrichedIssuances.length} issuances successfully`, {
          position: "bottom-left",
        })
      }
    } catch (error) {
      console.error("[v0] Error loading issuances:", error)
      toast.error("Failed to load issuances", {
        description: "Please try again.",
        position: "bottom-left",
      })
    }
  }

  const loadReceipts = async () => {
    try {
      console.log("[v0] Loading receipts...")
      const supabase = createClient()

      // Fetch receipts without foreign key joins
      const { data: receiptData, error: receiptError } = await supabase
        .from("chemical_receipts")
        .select("*")
        .order("created_at", { ascending: false })

      if (receiptError) {
        console.error("[v0] Error loading receipts:", receiptError)
        toast.error("Failed to load receipts", {
          description: receiptError.message,
          position: "bottom-left",
        })
        return
      }

      // Fetch related data separately
      const [chemicalsRes, suppliersRes, locationsRes, usersRes] = await Promise.all([
        supabase.from("chemicals").select("id, name, measurement_unit"),
        supabase.from("suppliers").select("id, name"),
        supabase.from("qcc_locations").select("id, name, region_id"),
        supabase.from("qcc_users").select("id, full_name"),
      ])

      // Create lookup maps
      const chemicalsMap = new Map(chemicalsRes.data?.map((c) => [c.id, c]) || [])
      const suppliersMap = new Map(suppliersRes.data?.map((s) => [s.id, s]) || [])
      const locationsMap = new Map(locationsRes.data?.map((l) => [l.id, l]) || [])
      const usersMap = new Map(usersRes.data?.map((u) => [u.id, u]) || [])

      // Enrich receipt data
      const enrichedReceipts =
        receiptData?.map((receipt) => ({
          ...receipt,
          chemicals: chemicalsMap.get(receipt.chemical_id),
          suppliers: suppliersMap.get(receipt.supplier_id),
          qcc_locations: locationsMap.get(receipt.location_id),
          qcc_users: usersMap.get(receipt.received_by),
        })) || []

      setReceipts(enrichedReceipts)

      if (enrichedReceipts.length > 0) {
        toast.success(`Loaded ${enrichedReceipts.length} receipts successfully`, {
          position: "bottom-left",
        })
      }
    } catch (error) {
      console.error("[v0] Error loading receipts:", error)
      toast.error("Failed to load receipts", {
        description: "Please try again.",
        position: "bottom-left",
      })
    }
  }

  const loadStockLevels = async () => {
    try {
      const supabase = createClient()

      // Fetch stock data without the non-existent 'active' column
      const { data: stockData, error: stockError } = await supabase
        .from("chemical_stock")
        .select("*")
        .gt("current_stock", 0) // Only show chemicals with stock > 0

      if (stockError) {
        console.error("[v0] Error loading stock levels:", stockError)
        return
      }

      // Fetch related data separately
      const [chemicalsRes, locationsRes] = await Promise.all([
        supabase.from("chemicals").select("id, name, measurement_unit"),
        supabase.from("qcc_locations").select("id, name"),
      ])

      // Create lookup maps
      const chemicalsMap = new Map(chemicalsRes.data?.map((c) => [c.id, c]) || [])
      const locationsMap = new Map(locationsRes.data?.map((l) => [l.id, l]) || [])

      // Enrich stock data
      const enrichedStock =
        stockData?.map((stock) => ({
          ...stock,
          chemicals: chemicalsMap.get(stock.chemical_id),
          qcc_locations: locationsMap.get(stock.location_id),
        })) || []

      setStockLevels(enrichedStock)
    } catch (error) {
      console.error("[v0] Error loading stock levels:", error)
    }
  }

  const loadAssignedChemicals = async () => {
    if (!user) return

    try {
      console.log("[v0] Loading assigned chemicals for user:", user.id)
      const supabase = createClient()

      const { data: assignmentData, error: assignmentError } = await supabase
        .from("chemical_assignments")
        .select("*")
        .eq("user_id", user.id)
        .eq("active", true)

      console.log("[v0] Assignment data:", assignmentData, "Error:", assignmentError)

      const [chemicalsRes, stockRes] = await Promise.all([
        supabase.from("chemicals").select("id, name, measurement_unit"),
        supabase.from("chemical_stock").select("*").eq("location_id", user.location_id),
      ])

      console.log("[v0] Chemicals data:", chemicalsRes.data)
      console.log("[v0] Stock data:", stockRes.data)

      if (chemicalsRes.error) {
        console.error("[v0] Error loading chemicals:", chemicalsRes.error)
        toast.error("Failed to load chemicals")
        return
      }

      // Create lookup maps
      const chemicalsMap = new Map(chemicalsRes.data?.map((c) => [c.id, c]) || [])
      const stockMap = new Map(stockRes.data?.map((s) => [s.chemical_id, s]) || [])

      let availableChemicals = []

      if (assignmentError || !assignmentData || assignmentData.length === 0) {
        console.log("[v0] No assignments found, showing all chemicals with stock")
        availableChemicals =
          chemicalsRes.data
            ?.filter((chemical) => {
              const stock = stockMap.get(chemical.id)
              return stock && stock.current_stock > 0
            })
            .map((chemical) => ({
              chemical_id: chemical.id,
              chemicals: chemical,
              stock: stockMap.get(chemical.id),
            })) || []
      } else {
        availableChemicals =
          assignmentData
            ?.map((assignment) => {
              const chemical = chemicalsMap.get(assignment.chemical_id)
              const stock = stockMap.get(assignment.chemical_id)
              return {
                ...assignment,
                chemicals: chemical,
                stock: stock,
              }
            })
            .filter((item) => item.chemicals && item.stock && item.stock.current_stock > 0) || []
      }

      console.log("[v0] Available chemicals:", availableChemicals)
      setAssignedChemicals(availableChemicals)

      if (availableChemicals.length === 0) {
        toast.error("No chemicals with stock available for issuance")
      } else {
        toast.success(`Loaded ${availableChemicals.length} chemicals available for issuance`)
      }
    } catch (error) {
      console.error("[v0] Error in loadAssignedChemicals:", error)
      toast.error("Failed to load assigned chemicals")
    }
  }

  const loadInitialData = async () => {
    try {
      console.log("[v0] Loading initial data...")
      await Promise.all([
        loadChemicals(),
        loadSuppliers(),
        loadLocations(),
        loadUsers(),
        loadIssuances(),
        loadReceipts(),
        loadStockLevels(),
        loadAssignedChemicals(),
      ])
    } catch (error) {
      console.error("[v0] Error loading initial data:", error)
    }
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

      toast.success("Issuance record deleted successfully", {
        position: "bottom-left",
      })

      loadIssuances()
    } catch (error: any) {
      console.error("Error deleting issuance:", error)
      toast.error("Failed to delete issuance record", {
        description: error.message,
        position: "bottom-left",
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

      toast.success("Receipt record deleted successfully", {
        position: "bottom-left",
      })

      loadReceipts()
    } catch (error: any) {
      console.error("Error deleting receipt:", error)
      toast.error("Failed to delete receipt record", {
        description: "Please try again.",
        position: "bottom-left",
      })
    }
  }

  const handleIssuanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      const supabase = createClient()

      const selectedChemical = assignedChemicals.find(
        (item) => item.chemicals?.id.toString() === issuanceForm.chemical_id,
      )

      const unitWeight = selectedChemical?.stock?.unit_weight || Number.parseFloat(issuanceForm.unit_weight)
      const unitPrice = selectedChemical?.stock?.unit_price || Number.parseFloat(issuanceForm.unit_price)

      const totalWeight = Number.parseFloat(issuanceForm.number_of_units) * unitWeight
      const totalCost = Number.parseFloat(issuanceForm.number_of_units) * unitPrice

      if (editingIssuance) {
        const { data, error } = await supabase
          .from("chemical_issuances")
          .update({
            ...issuanceForm,
            chemical_id: Number.parseInt(issuanceForm.chemical_id),
            issued_to: Number.parseInt(issuanceForm.issued_to),
            issued_by: user?.id,
            from_location_id: user?.location_id || Number.parseInt(issuanceForm.from_location_id),
            to_location_id: Number.parseInt(issuanceForm.to_location_id),
            number_of_units: Number.parseInt(issuanceForm.number_of_units),
            unit_weight: unitWeight,
            unit_price: unitPrice,
            total_weight: totalWeight,
            total_cost: totalCost,
          })
          .eq("id", editingIssuance.id)

        if (error) throw error

        toast.success("Issuance updated successfully!", {
          description: `REQ No: ${issuanceForm.requisition_number}`,
          position: "bottom-left",
        })
      } else {
        const { data, error } = await supabase.from("chemical_issuances").insert([
          {
            ...issuanceForm,
            chemical_id: Number.parseInt(issuanceForm.chemical_id),
            issued_to: Number.parseInt(issuanceForm.issued_to),
            issued_by: user?.id,
            from_location_id: user?.location_id || Number.parseInt(issuanceForm.from_location_id),
            to_location_id: Number.parseInt(issuanceForm.to_location_id),
            number_of_units: Number.parseInt(issuanceForm.number_of_units),
            unit_weight: unitWeight,
            unit_price: unitPrice,
            total_weight: totalWeight,
            total_cost: totalCost,
          },
        ])

        if (error) throw error

        toast.success("Issuance created successfully!", {
          description: `REQ No: ${issuanceForm.requisition_number}`,
          position: "bottom-left",
        })
      }

      setShowIssuanceDialog(false)
      setEditingIssuance(null)
      setIssuanceForm({
        requisition_number: "",
        chemical_id: "",
        issued_to: "",
        from_location_id: "",
        to_location_id: "",
        number_of_units: "",
        unit_type: "",
        unit_weight: "",
        unit_price: "",
        purpose: "",
        notes: "",
        issuance_date: new Date().toISOString().split("T")[0],
      })
      loadIssuances()
    } catch (error: any) {
      console.error("[v0] Error with issuance:", error)
      toast.error(editingIssuance ? "Failed to update issuance" : "Failed to create issuance", {
        description: error.message || "Please check all required fields and try again.",
        position: "bottom-left",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleReceiptSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      const supabase = createClient()

      const totalWeight = Number.parseFloat(receiptForm.number_of_units) * Number.parseFloat(receiptForm.unit_weight)
      const totalCost = Number.parseFloat(receiptForm.number_of_units) * Number.parseFloat(receiptForm.unit_price)

      if (editingReceipt) {
        const { data, error } = await supabase
          .from("chemical_receipts")
          .update({
            ...receiptForm,
            chemical_id: Number.parseInt(receiptForm.chemical_id),
            supplier_id: Number.parseInt(receiptForm.supplier_id),
            location_id: Number.parseInt(receiptForm.location_id),
            received_by: Number.parseInt(receiptForm.received_by),
            number_of_units: Number.parseInt(receiptForm.number_of_units),
            unit_weight: Number.parseFloat(receiptForm.unit_weight),
            unit_price: Number.parseFloat(receiptForm.unit_price),
            total_weight: totalWeight,
            total_cost: totalCost,
          })
          .eq("id", editingReceipt.id)

        if (error) throw error

        toast.success("Receipt updated successfully!", {
          description: `SIV No: ${receiptForm.siv_number}`,
          position: "bottom-left",
        })
      } else {
        const { data, error } = await supabase.from("chemical_receipts").insert([
          {
            ...receiptForm,
            chemical_id: Number.parseInt(receiptForm.chemical_id),
            supplier_id: Number.parseInt(receiptForm.supplier_id),
            location_id: Number.parseInt(receiptForm.location_id),
            received_by: Number.parseInt(receiptForm.received_by),
            number_of_units: Number.parseInt(receiptForm.number_of_units),
            unit_weight: Number.parseFloat(receiptForm.unit_weight),
            unit_price: Number.parseFloat(receiptForm.unit_price),
            total_weight: totalWeight,
            total_cost: totalCost,
          },
        ])

        if (error) throw error

        toast.success("Receipt created successfully!", {
          description: `SIV No: ${receiptForm.siv_number}`,
          position: "bottom-left",
        })
      }

      setShowReceiptDialog(false)
      setEditingReceipt(null)
      setReceiptForm({
        siv_number: "",
        chemical_id: "",
        supplier_id: "",
        location_id: "",
        received_by: user?.id?.toString() || "",
        number_of_units: "",
        unit_type: "L",
        unit_weight: "",
        unit_price: "",
        receipt_date: new Date().toISOString().split("T")[0],
        batch_number: "",
        expiry_date: "",
        notes: "",
      })
      loadReceipts()
    } catch (error: any) {
      console.error("[v0] Error with receipt:", error)
      toast.error(editingReceipt ? "Failed to update receipt" : "Failed to create receipt", {
        description: error.message || "Please check all required fields and try again.",
        position: "bottom-left",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleIssuedToChange = (userId: string) => {
    setIssuanceForm({ ...issuanceForm, issued_to: userId })

    const selectedUser = filteredUsers.find((user) => user.id.toString() === userId)
    if (selectedUser?.location_id) {
      setIssuanceForm((prev) => ({
        ...prev,
        issued_to: userId,
        to_location_id: selectedUser.location_id.toString(),
      }))
    }
  }

  const filterDataByUserRole = (data: any[], type: "issuance" | "receipt") => {
    if (!user) return data

    const userRole = user.user_roles?.name

    if (userRole === "Admin" || userRole === "Head Office Central Stores Keeper") {
      return data // Admin and Central Keeper see all
    }

    if (userRole === "Regional Store Keeper") {
      // Regional keepers see data from their region
      return data.filter((item) => {
        if (type === "issuance") {
          return item.from_location_id === user.location_id || item.qcc_locations_from?.region_id === user.region_id
        } else {
          return item.location_id === user.location_id || item.qcc_locations?.region_id === user.region_id
        }
      })
    }

    if (userRole === "District Store Keeper") {
      // District keepers see only their location data
      return data.filter((item) => {
        if (type === "issuance") {
          return item.from_location_id === user.location_id
        } else {
          return item.location_id === user.location_id
        }
      })
    }

    return data
  }

  const handleViewIssuance = (issuance: any) => {
    // Set form data for viewing
    setIssuanceForm({
      requisition_number: issuance.requisition_number || "",
      chemical_id: issuance.chemical_id?.toString() || "",
      issued_to: issuance.issued_to?.toString() || "",
      from_location_id: issuance.from_location_id?.toString() || "",
      to_location_id: issuance.to_location_id?.toString() || "",
      number_of_units: issuance.number_of_units?.toString() || "",
      unit_type: issuance.unit_type || "",
      unit_weight: issuance.unit_weight?.toString() || "",
      unit_price: issuance.unit_price?.toString() || "",
      purpose: issuance.purpose || "",
      notes: issuance.notes || "",
      issuance_date: issuance.issuance_date || new Date().toISOString().split("T")[0],
    })
    setEditingIssuance(issuance)
    setShowIssuanceDialog(true)
  }

  const handleViewReceipt = (receipt: any) => {
    setReceiptForm({
      siv_number: receipt.siv_number || "",
      chemical_id: receipt.chemical_id?.toString() || "",
      supplier_id: receipt.supplier_id?.toString() || "",
      location_id: receipt.location_id?.toString() || "",
      received_by: receipt.received_by?.toString() || "",
      number_of_units: receipt.number_of_units?.toString() || "",
      unit_type: receipt.unit_type || "L",
      unit_weight: receipt.unit_weight?.toString() || "",
      unit_price: receipt.unit_price?.toString() || "",
      receipt_date: receipt.receipt_date || new Date().toISOString().split("T")[0],
      batch_number: receipt.batch_number || "",
      expiry_date: receipt.expiry_date || "",
      notes: receipt.notes || "",
    })
    setEditingReceipt(receipt)
    setShowReceiptDialog(true)
  }

  const filterUsersForIssuance = () => {
    if (!user) return

    const userRole = user.user_roles?.name

    if (userRole === "Admin" || userRole === "Head Office Central Stores Keeper") {
      setFilteredUsers(users) // Admin and Central Keeper see all
      return
    }

    if (userRole === "Regional Store Keeper") {
      // Regional keepers see users from their region
      const regionalUsers = users.filter((u) => u.location_id === user.location_id || u.region_id === user.region_id)
      setFilteredUsers(regionalUsers)
      return
    }

    if (userRole === "District Store Keeper") {
      // District keepers see only users from their location
      const districtUsers = users.filter((u) => u.location_id === user.location_id)
      setFilteredUsers(districtUsers)
      return
    }

    setFilteredUsers(users)
  }

  useEffect(() => {
    loadInitialData()
  }, [])

  useEffect(() => {
    if (user) {
      filterUsersForIssuance()
      loadAssignedChemicals()
      setIssuanceForm((prev) => ({
        ...prev,
        from_location_id: user.location_id?.toString() || "",
      }))
      setReceiptForm((prev) => ({
        ...prev,
        location_id: user.location_id?.toString() || "",
        received_by: user.id?.toString() || "",
      }))
    }
  }, [user, users])

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center overflow-hidden">
            <img src="/images/cocoa-pods.png" alt="Cocoa Pods" className="w-6 h-6 object-contain" />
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
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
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

              <div className="flex justify-end pb-4 border-b">
                <Button type="submit" form="issuance-form" disabled={loading} className="gap-2">
                  <Send className="h-4 w-4" />
                  {loading ? "Creating..." : "Create Issuance"}
                </Button>
              </div>

              <form id="issuance-form" onSubmit={handleIssuanceSubmit} className="space-y-4">
                {/* Basic Information Section */}
                <div className="bg-muted/30 p-4 rounded-lg space-y-4">
                  <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
                    Basic Information
                  </h3>
                  <div className="grid grid-cols-3 gap-3">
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
                        onValueChange={(value) => {
                          setIssuanceForm({ ...issuanceForm, chemical_id: value })
                          const selectedChemical = assignedChemicals.find(
                            (item) => item.chemicals?.id.toString() === value,
                          )
                          if (selectedChemical?.chemicals?.measurement_unit) {
                            setIssuanceForm((prev) => ({
                              ...prev,
                              unit_type: selectedChemical.chemicals.measurement_unit,
                            }))
                          }
                        }}
                      >
                        <SelectTrigger className="h-12">
                          <SelectValue placeholder="Select chemical" />
                        </SelectTrigger>
                        <SelectContent>
                          {assignedChemicals.length === 0 ? (
                            <SelectItem value="no-chemicals" disabled>
                              No chemicals available
                            </SelectItem>
                          ) : (
                            assignedChemicals.map((item) => {
                              const currentStock = item.stock?.current_stock || 0
                              const expiryDate = item.stock?.expiry_date
                                ? new Date(item.stock.expiry_date).toLocaleDateString()
                                : "No expiry date"

                              const stockStatus =
                                currentStock > 100
                                  ? "text-green-600"
                                  : currentStock > 50
                                    ? "text-yellow-600"
                                    : "text-red-600"

                              return (
                                <SelectItem key={item.chemicals?.id} value={item.chemicals?.id.toString()}>
                                  <div className="flex flex-col py-1">
                                    <span className="font-medium">{item.chemicals?.name}</span>
                                    <div className="flex justify-between text-xs text-muted-foreground">
                                      <span className={stockStatus}>
                                        Stock: {currentStock} {item.chemicals?.measurement_unit}
                                      </span>
                                      <span>Expires: {expiryDate}</span>
                                    </div>
                                  </div>
                                </SelectItem>
                              )
                            })
                          )}
                        </SelectContent>
                      </Select>
                      {issuanceForm.chemical_id && (
                        <div className="p-2 bg-muted rounded-md text-sm">
                          {(() => {
                            const selectedChemical = assignedChemicals.find(
                              (item) => item.chemicals?.id.toString() === issuanceForm.chemical_id,
                            )
                            if (selectedChemical) {
                              const currentStock = selectedChemical.stock?.current_stock || 0
                              const expiryDate = selectedChemical.stock?.expiry_date
                                ? new Date(selectedChemical.stock.expiry_date).toLocaleDateString()
                                : "No expiry date"
                              return (
                                <div>
                                  <p>
                                    <strong>Available Stock:</strong> {currentStock}{" "}
                                    {selectedChemical.chemicals?.measurement_unit}
                                  </p>
                                  <p>
                                    <strong>Expiry Date:</strong> {expiryDate}
                                  </p>
                                </div>
                              )
                            }
                            return null
                          })()}
                        </div>
                      )}
                    </div>

                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Purpose *</Label>
                      <Input
                        value={issuanceForm.purpose}
                        onChange={(e) => setIssuanceForm({ ...issuanceForm, purpose: e.target.value })}
                        placeholder="Purpose of issuance"
                        className="h-9"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Issued To *</Label>
                      <Popover open={issuedToOpen} onOpenChange={setIssuedToOpen}>
                        <PopoverTrigger asChild>
                          <Button
                            variant="outline"
                            role="combobox"
                            aria-expanded={issuedToOpen}
                            className="h-9 w-full justify-between bg-transparent"
                          >
                            {issuanceForm.issued_to
                              ? filteredUsers.find((user) => user.id.toString() === issuanceForm.issued_to)?.full_name
                              : "Select user..."}
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                          </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-full p-0">
                          <Command>
                            <CommandInput
                              placeholder="Search users..."
                              value={issuedToSearch}
                              onValueChange={setIssuedToSearch}
                            />
                            <CommandList>
                              <CommandEmpty>No user found.</CommandEmpty>
                              <CommandGroup>
                                {filteredUsers
                                  .filter((user) => user.full_name.toLowerCase().includes(issuedToSearch.toLowerCase()))
                                  .map((user) => (
                                    <CommandItem
                                      key={user.id}
                                      value={user.id.toString()}
                                      onSelect={(currentValue) => {
                                        handleIssuedToChange(currentValue)
                                        setIssuedToOpen(false)
                                        setIssuedToSearch("")
                                      }}
                                    >
                                      <Check
                                        className={cn(
                                          "mr-2 h-4 w-4",
                                          issuanceForm.issued_to === user.id.toString() ? "opacity-100" : "opacity-0",
                                        )}
                                      />
                                      {user.full_name}
                                    </CommandItem>
                                  ))}
                              </CommandGroup>
                            </CommandList>
                          </Command>
                        </PopoverContent>
                      </Popover>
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
                </div>

                <div className="bg-muted/30 p-4 rounded-lg space-y-4">
                  <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">Quantity</h3>
                  <div className="grid grid-cols-1 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">Number of Units *</Label>
                      <Input
                        type="number"
                        value={issuanceForm.number_of_units}
                        onChange={(e) => setIssuanceForm({ ...issuanceForm, number_of_units: e.target.value })}
                        placeholder="10"
                        className="h-9"
                        required
                      />
                      <p className="text-xs text-muted-foreground">
                        Unit weight and price will be automatically set from chemical database
                      </p>
                    </div>
                  </div>
                </div>

                <div className="bg-muted/30 p-4 rounded-lg space-y-4">
                  <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
                    Locations (Auto-populated)
                  </h3>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">From Location</Label>
                      <Input value={user?.qcc_locations?.name || "Your Location"} disabled className="h-9 bg-muted" />
                    </div>
                    <div className="space-y-2">
                      <Label className="text-sm font-medium">To Location</Label>
                      <Input
                        value={
                          issuanceForm.to_location_id
                            ? locations.find((loc) => loc.id.toString() === issuanceForm.to_location_id)?.name ||
                              "Auto-selected"
                            : "Will be set based on issued to user"
                        }
                        disabled
                        className="h-9 bg-muted"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-sm font-medium">Notes</Label>
                  <Textarea
                    placeholder="Notes"
                    value={issuanceForm.notes}
                    onChange={(e) => setIssuanceForm({ ...issuanceForm, notes: e.target.value })}
                    className="h-24 resize-none"
                  />
                </div>

                <div className="bg-primary/5 p-4 rounded-lg">
                  <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide mb-3">
                    Calculated Totals
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="text-center p-3 bg-background rounded-lg">
                      <p className="text-sm text-muted-foreground">Total Weight</p>
                      <p className="text-lg font-semibold text-primary">
                        {(() => {
                          const selectedChemical = assignedChemicals.find(
                            (item) => item.chemicals?.id.toString() === issuanceForm.chemical_id,
                          )
                          const unitWeight =
                            selectedChemical?.stock?.unit_weight || Number.parseFloat(issuanceForm.unit_weight || "0")
                          const totalWeight = (
                            Number.parseFloat(issuanceForm.number_of_units || "0") * unitWeight
                          ).toFixed(2)
                          return `${totalWeight} kg`
                        })()}
                      </p>
                    </div>
                    <div className="text-center p-3 bg-background rounded-lg">
                      <p className="text-sm text-muted-foreground">Total Cost</p>
                      <p className="text-lg font-semibold text-primary">
                        {(() => {
                          const selectedChemical = assignedChemicals.find(
                            (item) => item.chemicals?.id.toString() === issuanceForm.chemical_id,
                          )
                          const unitPrice =
                            selectedChemical?.stock?.unit_price || Number.parseFloat(issuanceForm.unit_price || "0")
                          const totalCost = (
                            (Number.parseFloat(issuanceForm.number_of_units) || 0) * unitPrice
                          ).toFixed(2)
                          return `GH₵ ${totalCost}`
                        })()}
                      </p>
                    </div>
                  </div>
                </div>
              </form>
            </DialogContent>
          </Dialog>

          <Dialog open={showReceiptDialog} onOpenChange={setShowReceiptDialog}>
            <DialogTrigger asChild>
              <Button variant="outline" className="gap-2 bg-transparent">
                <Package className="h-4 w-4" />
                New Receipt
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
              <DialogHeader className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Package className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-semibold">Create Chemical Receipt</DialogTitle>
                    <DialogDescription className="text-sm text-muted-foreground">
                      Record chemical receipt from supplier with proper documentation
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="flex justify-end pb-4 border-b">
                <Button type="submit" form="receipt-form" disabled={loading} className="gap-2">
                  <Package className="h-4 w-4" />
                  {loading ? "Creating..." : "Create Receipt"}
                </Button>
              </div>

              <form id="receipt-form" onSubmit={handleReceiptSubmit} className="space-y-4">
                {/* Basic Information Section */}
                <div className="bg-muted/30 p-4 rounded-lg space-y-4">
                  <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide">
                    Basic Information
                  </h3>
                  <div className="grid grid-cols-3 gap-3">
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

                  <div className="space-y-2">
                    <Label className="text-sm font-medium">Received By</Label>
                    <Input value={user?.full_name || ""} disabled className="h-9 bg-muted/50" />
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
                      <Label className="text-sm font-medium">Receipt Date *</Label>
                      <Input
                        type="date"
                        value={receiptForm.receipt_date}
                        onChange={(e) => setReceiptForm({ ...receiptForm, receipt_date: e.target.value })}
                        className="h-9"
                        required
                      />
                    </div>
                  </div>
                </div>

                {/* Notes Section */}
                <div className="space-y-2">
                  <Label className="text-sm font-medium">Notes</Label>
                  <Textarea
                    placeholder="Notes"
                    value={receiptForm.notes}
                    onChange={(e) => setReceiptForm({ ...receiptForm, notes: e.target.value })}
                    className="h-24 resize-none"
                  />
                </div>

                <div className="bg-primary/5 p-4 rounded-lg">
                  <h3 className="font-medium text-sm text-muted-foreground uppercase tracking-wide mb-3">
                    Calculated Totals
                  </h3>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="text-center p-3 bg-background rounded-lg">
                      <p className="text-sm text-muted-foreground">Total Weight</p>
                      <p className="text-lg font-semibold text-primary">
                        {(
                          Number.parseFloat(receiptForm.number_of_units || "0") *
                          Number.parseFloat(receiptForm.unit_weight || "0")
                        ).toFixed(2)}{" "}
                        kg
                      </p>
                    </div>
                    <div className="text-center p-3 bg-background rounded-lg">
                      <p className="text-sm text-muted-foreground">Total Cost</p>
                      <p className="text-lg font-semibold text-primary">
                        GH₵{" "}
                        {(
                          (Number.parseFloat(receiptForm.number_of_units) || 0) *
                          (Number.parseFloat(receiptForm.unit_price) || 0)
                        ).toFixed(2)}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="stock_level_indicator">Stock Level Status</Label>
                  <div className="flex gap-2">
                    <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
                      Normal Stock
                    </Badge>
                    <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">
                      Low Stock
                    </Badge>
                    <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
                      Critical Stock
                    </Badge>
                  </div>
                </div>
              </form>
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
                {/* Update table to show filtered data and fix action buttons */}
                <TableBody>
                  {filterDataByUserRole(issuances, "issuance").length > 0 ? (
                    filterDataByUserRole(issuances, "issuance").map((issuance) => (
                      <TableRow key={issuance.id}>
                        <TableCell className="font-medium">{issuance.requisition_number}</TableCell>
                        <TableCell>{issuance.chemicals?.name || "N/A"}</TableCell>
                        <TableCell>{issuance.issued_by_user?.full_name || "N/A"}</TableCell>
                        <TableCell>{issuance.issued_to_user?.full_name || "N/A"}</TableCell>
                        <TableCell>{new Date(issuance.issuance_date).toLocaleDateString()}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button variant="ghost" size="sm" onClick={() => handleViewIssuance(issuance)}>
                              <Eye className="h-4 w-4 mr-2" />
                              View
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => handleViewIssuance(issuance)}>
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
                        No issuances found. Click "New Issuance" to create your first record.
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
                {/* Update receipts table with filtered data and working action buttons */}
                <TableBody>
                  {filterDataByUserRole(receipts, "receipt").length > 0 ? (
                    filterDataByUserRole(receipts, "receipt").map((receipt) => (
                      <TableRow key={receipt.id}>
                        <TableCell className="font-medium">{receipt.siv_number}</TableCell>
                        <TableCell>{receipt.chemicals?.name || "N/A"}</TableCell>
                        <TableCell>{receipt.suppliers?.name || "N/A"}</TableCell>
                        <TableCell>{receipt.qcc_locations?.name || "N/A"}</TableCell>
                        <TableCell>{new Date(receipt.receipt_date).toLocaleDateString()}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button variant="ghost" size="sm" onClick={() => handleViewReceipt(receipt)}>
                              <Eye className="h-4 w-4 mr-2" />
                              View
                            </Button>
                            <Button variant="ghost" size="sm" onClick={() => handleViewReceipt(receipt)}>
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
                        No receipts found. Click "New Receipt" to create your first record.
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
