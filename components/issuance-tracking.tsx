"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Send, Package, RotateCcw } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth"
import { formatCurrency } from "@/lib/utils/currency"
import { showSuccessToast, showErrorToast } from "@/lib/toast-notifications"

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
  created_by: number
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
  created_by: number
  created_at: string
}

export function IssuanceTracking() {
  const { user, isAdmin } = useAuth()

  // State for central-to-regional issuance popup
  const [pendingCentralIssuance, setPendingCentralIssuance] = useState<any[]>([])
  const [showCentralIssuanceDialog, setShowCentralIssuanceDialog] = useState(false)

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
    batch_number: "",
    receipt_id: "",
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
  const [deactivatedIssuances, setDeactivatedIssuances] = useState<any[]>([])
  const [deactivatedReceipts, setDeactivatedReceipts] = useState<any[]>([])
  const [deactivatedLoading, setDeactivatedLoading] = useState(false)
  const [issuanceTab, setIssuanceTab] = useState("active")
  const [receiptTab, setReceiptTab] = useState("active")
  const [adminAllIssuances, setAdminAllIssuances] = useState<Issuance[]>([])
  const [adminAllLoading, setAdminAllLoading] = useState(false)

  const loadChemicals = async () => {
    try {
      const supabase = createClient()

      // For store keepers and staff, only load chemicals that are in stock at their location
      if (!isAdmin && user?.location_id) {
        const { data: chemicalStockData } = await supabase
          .from("chemical_stock")
          .select("chemical_id")
          .eq("location_id", user.location_id)
          .gt("current_stock", 0)

        const chemicalIds = chemicalStockData?.map((item) => item.chemical_id) || []

        if (chemicalIds.length === 0) {
          setChemicals([])
          return
        }

        const { data: chemicalsData } = await supabase
          .from("chemicals")
          .select("id, name, measurement_unit")
          .eq("active", true)
          .in("id", chemicalIds)

        setChemicals(chemicalsData || [])
      } else {
        // Admin can see all chemicals
        const { data: chemicalsData } = await supabase
          .from("chemicals")
          .select("id, name, measurement_unit")
          .eq("active", true)

        setChemicals(chemicalsData || [])
      }
    } catch (error) {
      console.error("Error loading chemicals:", error)
    }
  }

  const loadLocations = async () => {
    try {
      const supabase = createClient()

      let locationsQuery = supabase.from("qcc_locations").select("id, name, type, region_id").eq("active", true)

      // For admins, load all locations; for Regional/District Store Keepers, include their region's locations
      if (!isAdmin && user?.location_id) {
        // For Regional Store Keepers, load all locations in their region
        if (user?.user_roles?.name?.includes("Regional")) {
          // Get the region_id from current user's location or region_id field
          const userRegionId = user?.region_id || user?.location_id
          locationsQuery = locationsQuery.eq("region_id", userRegionId)
        } else {
          // For District/Staff, only show their assigned location
          locationsQuery = locationsQuery.eq("id", user.location_id)
        }
      }

      const { data: locationsData } = await locationsQuery

      setLocations(locationsData || [])
    } catch (error) {
      console.error("Error loading locations:", error)
    }
  }

  const getLatestBatchForChemical = async (chemicalId: string, locationId?: string) => {
    try {
      const supabase = createClient()
      
      let query = supabase
        .from("chemical_receipts")
        .select("batch_number, chemical_id, location_id")
        .eq("chemical_id", chemicalId)
        .eq("active", true)
        .order("received_date", { ascending: false })
        .limit(1)

      // If location provided, filter by location too
      if (locationId) {
        query = query.eq("location_id", locationId)
      }

      const { data, error } = await query

      if (error) {
        console.error("[v0] Error fetching batch number:", error)
        return ""
      }

      return data?.[0]?.batch_number || ""
    } catch (error) {
      console.error("[v0] Error in getLatestBatchForChemical:", error)
      return ""
    }
  }

  const loadUsers = async () => {
    try {
      const supabase = createClient()

      // Fetch users and their role IDs
      const { data: usersData, error: usersError } = await supabase
        .from("qcc_users")
        .select("id, full_name, location_id, region_id, role_id, is_deactivated")
        .eq("is_deactivated", false)

      if (usersError) {
        console.error("[v0] Error fetching users:", usersError)
        return
      }

      // Fetch all roles
      const { data: rolesData } = await supabase.from("user_roles").select("id, name")

      // Create role map
      const roleMap = new Map((rolesData || []).map((r: any) => [r.id, r]))

      // Enrich users with role data
      const enrichedUsers = (usersData || []).map((u: any) => ({
        ...u,
        user_roles: roleMap.get(u.role_id),
      }))

      console.log("[v0] Loaded all users:", enrichedUsers.length, "total")
      console.log("[v0] Current user:", user?.full_name, "location:", user?.location_id)
      console.log("[v0] User data sample:", enrichedUsers.slice(0, 2).map(u => ({ name: u.full_name, location: u.location_id, role: u.user_roles?.name })))
      
      // Always set ALL enriched users so filterUsersForIssuance can work with the complete list
      setUsers(enrichedUsers)
    } catch (error) {
      console.error("[v0] Error loading users:", error)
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
      const supabase = createClient()
      const userRole = user?.user_roles?.name
      const isCentralOrAdmin = userRole === "Admin" || userRole === "Head Office Central Stores Keeper"

      // Base query
      let issuanceQuery = supabase
        .from("chemical_issuances")
        .select("*")
        .or("is_deactivated.is.null,is_deactivated.eq.false")
        .order("created_at", { ascending: false })

      // Role-based filtering: Regional/District SKs see only their location's issuances
      if (!isCentralOrAdmin && user?.location_id) {
        if (userRole === "Regional Store Keeper" || userRole === "District Store Keeper") {
          issuanceQuery = issuanceQuery.or(
            `from_location_id.eq.${user.location_id},to_location_id.eq.${user.location_id}`
          )
        }
      }

      const { data: issuanceData, error: issuanceError } = await issuanceQuery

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

  const loadAdminAllIssuances = async () => {
    try {
      setAdminAllLoading(true)
      const supabase = createClient()

      // Fetch all issuances regardless of location/role for admins
      const { data: issuanceData, error: issuanceError } = await supabase
        .from("chemical_issuances")
        .select("*")
        .order("created_at", { ascending: false })

      if (issuanceError) {
        console.error("[v0] Error loading all issuances:", issuanceError)
        toast.error("Failed to load all issuances", {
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

      setAdminAllIssuances(enrichedIssuances)
    } catch (error) {
      console.error("[v0] Error loading all issuances:", error)
      toast.error("Failed to load all issuances", {
        description: "Please try again.",
        position: "bottom-left",
      })
    } finally {
      setAdminAllLoading(false)
    }
  }

  const loadReceipts = async () => {
    try {
      const supabase = createClient()

      // Fetch receipts without foreign key joins (excluding deactivated)
      const { data: receiptData, error: receiptError } = await supabase
        .from("chemical_receipts")
        .select("*")
        .or("is_deactivated.is.null,is_deactivated.eq.false")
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
      const supabase = createClient()
      const userRole = user.user_roles?.name
      const isCentralOrAdmin = userRole === "Admin" || userRole === "Head Office Central Stores Keeper"

      const chemicalsRes = await supabase
        .from("chemicals")
        .select("id, name, measurement_unit")
        .eq("active", true)

      if (chemicalsRes.error) {
        toast.error("Failed to load chemicals")
        return
      }

      // For Central/Admin: ALWAYS get stock from Central Store location (type='Central')
      // For Regional/District: get stock from user's location
      let stockQuery = supabase.from("chemical_stock").select("*, qcc_locations(name, type)")
      
      if (isCentralOrAdmin) {
        // Central Store Keepers are at head office (Greater Accra Region).
        // Use the user's own location_id first; if null, find all Central-type locations.
        if (user.location_id) {
          stockQuery = stockQuery.eq("location_id", user.location_id)
        } else {
          // Fetch all Central-type location IDs and query stock across all of them
          const { data: centralLocations } = await supabase
            .from("qcc_locations")
            .select("id")
            .eq("type", "Central")
          const centralIds = (centralLocations || []).map((l: any) => l.id)
          if (centralIds.length > 0) {
            stockQuery = stockQuery.in("location_id", centralIds)
          }
        }
      } else {
        stockQuery = stockQuery.eq("location_id", user.location_id)
      }

      const stockRes = await stockQuery

      const stockMap = new Map(
        (stockRes.data || []).map((s) => [s.chemical_id, s])
      )

      let availableChemicals: any[] = []

      if (isCentralOrAdmin) {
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
        // Regional/District Store Keepers: get chemicals issued TO their location
        // Sum up quantities from issuances minus any issuances FROM their location
        const { data: issuedToLocation } = await supabase
          .from("chemical_issuances")
          .select("chemical_id, number_of_units, total_volume, total_weight")
          .eq("to_location_id", user.location_id)
          .or("is_deactivated.is.null,is_deactivated.eq.false")

        const { data: issuedFromLocation } = await supabase
          .from("chemical_issuances")
          .select("chemical_id, number_of_units, total_volume, total_weight")
          .eq("from_location_id", user.location_id)
          .or("is_deactivated.is.null,is_deactivated.eq.false")

        // Calculate net stock per chemical from issuances
        const issuedStockMap = new Map<number, number>()
        
        // Add received quantities
        for (const issuance of issuedToLocation || []) {
          const qty = issuance.number_of_units || issuance.total_volume || issuance.total_weight || 0
          issuedStockMap.set(issuance.chemical_id, (issuedStockMap.get(issuance.chemical_id) || 0) + qty)
        }
        
        // Subtract issued out quantities
        for (const issuance of issuedFromLocation || []) {
          const qty = issuance.number_of_units || issuance.total_volume || issuance.total_weight || 0
          issuedStockMap.set(issuance.chemical_id, (issuedStockMap.get(issuance.chemical_id) || 0) - qty)
        }

        availableChemicals =
          chemicalsRes.data
            ?.filter((chemical) => {
              // Check chemical_stock first, then fall back to calculated stock from issuances
              const dbStock = stockMap.get(chemical.id)
              const calculatedStock = issuedStockMap.get(chemical.id) || 0
              const effectiveStock = dbStock?.current_stock ?? calculatedStock
              return effectiveStock > 0
            })
            .map((chemical) => {
              const dbStock = stockMap.get(chemical.id)
              const calculatedStock = issuedStockMap.get(chemical.id) || 0
              return {
                chemical_id: chemical.id,
                chemicals: chemical,
                stock: dbStock || { current_stock: calculatedStock, chemical_id: chemical.id },
              }
            }) || []
      }

      setAssignedChemicals(availableChemicals)
    } catch (error) {
      console.error("[v0] Error in loadAssignedChemicals:", error)
      toast.error("Failed to load assigned chemicals")
    }
  }

  const loadInitialData = async () => {
    try {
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
      !confirm("Are you sure you want to deactivate this issuance record? This will also deactivate any related usage records.")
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

      // Soft delete related chemical_usage records first by marking as inactive
      if (usageRecords && usageRecords.length > 0) {
        const { error: usageDeactivateError } = await supabase
          .from("chemical_usage")
          .update({ 
            is_deactivated: true, 
            deactivated_at: new Date().toISOString() 
          })
          .eq("issuance_id", id)

        if (usageDeactivateError) throw usageDeactivateError
      }

      // Soft delete the issuance record by marking as inactive
      const { error } = await supabase
        .from("chemical_issuances")
        .update({ 
          is_deactivated: true, 
          deactivated_at: new Date().toISOString() 
        })
        .eq("id", id)

      if (error) throw error

      toast.success("Issuance record deactivated successfully", {
        position: "bottom-left",
      })

      loadIssuances()
    } catch (error: any) {
      console.error("Error deactivating issuance:", error)
      toast.error("Failed to deactivate issuance record", {
        description: error.message,
        position: "bottom-left",
      })
    }
  }

  const handleDeleteReceipt = async (id: number) => {
    if (!confirm("Are you sure you want to deactivate this receipt record?")) {
      return
    }

    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("chemical_receipts")
        .update({ 
          is_deactivated: true, 
          deactivated_at: new Date().toISOString() 
        })
        .eq("id", id)

      if (error) throw error

      toast.success("Receipt record deactivated successfully", {
        position: "bottom-left",
      })

      loadReceipts()
    } catch (error: any) {
      console.error("Error deactivating receipt:", error)
      toast.error("Failed to deactivate receipt record", {
        description: "Please try again.",
        position: "bottom-left",
      })
    }
  }

  const loadDeactivatedIssuances = async () => {
    try {
      setDeactivatedLoading(true)
      const supabase = createClient()
      const { data, error } = await supabase
        .from("chemical_issuances")
        .select("*, chemicals(name), qcc_locations_from:from_location_id(name), qcc_locations_to:to_location_id(name)")
        .eq("is_deactivated", true)
        .order("deactivated_at", { ascending: false })
      if (error) throw error
      setDeactivatedIssuances(data || [])
    } catch {
      toast.error("Failed to load deactivated issuances.", { position: "bottom-left" })
    } finally {
      setDeactivatedLoading(false)
    }
  }

  const loadDeactivatedReceipts = async () => {
    try {
      setDeactivatedLoading(true)
      const supabase = createClient()
      const { data, error } = await supabase
        .from("chemical_receipts")
        .select("*, chemicals(name), suppliers(name), qcc_locations(name)")
        .eq("is_deactivated", true)
        .order("deactivated_at", { ascending: false })
      if (error) throw error
      setDeactivatedReceipts(data || [])
    } catch {
      toast.error("Failed to load deactivated receipts.", { position: "bottom-left" })
    } finally {
      setDeactivatedLoading(false)
    }
  }

  const handleRestoreIssuance = async (id: number, label: string) => {
    if (!confirm(`Restore issuance "${label}" and make it active again?`)) return
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("chemical_issuances")
        .update({ is_deactivated: false, deactivated_at: null })
        .eq("id", id)
      if (error) throw error
      toast.success("Issuance restored successfully.", { position: "bottom-left" })
      loadDeactivatedIssuances()
      loadIssuances()
    } catch {
      toast.error("Failed to restore issuance.", { position: "bottom-left" })
    }
  }

  const handleRestoreReceipt = async (id: number, label: string) => {
    if (!confirm(`Restore receipt "${label}" and make it active again?`)) return
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("chemical_receipts")
        .update({ is_deactivated: false, deactivated_at: null })
        .eq("id", id)
      if (error) throw error
      toast.success("Receipt restored successfully.", { position: "bottom-left" })
      loadDeactivatedReceipts()
      loadReceipts()
    } catch {
      toast.error("Failed to restore receipt.", { position: "bottom-left" })
    }
  }

  // Cascade updates for when issuance quantities change
  const handleCascadeIssuanceUpdate = async (
    supabase: any,
    issuanceId: number,
    chemicalId: number,
    toLocationId: number,
    newQuantity: number,
    oldQuantity: number,
  ) => {
    try {
      const quantityDifference = newQuantity - oldQuantity

      // Update stock at the "to" location
      const { data: existingStock } = await supabase
        .from("chemical_stock")
        .select("*")
        .eq("chemical_id", chemicalId)
        .eq("location_id", toLocationId)
        .single()

      if (existingStock) {
        const newStock = Math.max(0, (existingStock.current_stock || 0) + quantityDifference)
        await supabase
          .from("chemical_stock")
          .update({ current_stock: newStock })
          .eq("id", existingStock.id)
      } else if (quantityDifference > 0) {
        // Create new stock record if it doesn't exist
        await supabase.from("chemical_stock").insert([
          {
            chemical_id: chemicalId,
            location_id: toLocationId,
            current_stock: quantityDifference,
            minimum_stock: 0,
            maximum_stock: 1000,
          },
        ])
      }
    } catch (error) {
      console.error("[v0] Error in cascade update:", error)
    }
  }

  // Cascade updates for when receipt quantities change
  const handleCascadeReceiptUpdate = async (
    supabase: any,
    chemicalId: number,
    locationId: number,
    newQuantity: number,
    oldQuantity: number,
  ) => {
    try {
      const quantityDifference = newQuantity - oldQuantity

      // Update stock at the receipt location
      const { data: existingStock } = await supabase
        .from("chemical_stock")
        .select("*")
        .eq("chemical_id", chemicalId)
        .eq("location_id", locationId)
        .single()

      if (existingStock) {
        const newStock = Math.max(0, (existingStock.current_stock || 0) + quantityDifference)
        await supabase
          .from("chemical_stock")
          .update({ current_stock: newStock })
          .eq("id", existingStock.id)
      } else if (quantityDifference > 0) {
        // Create new stock record if it doesn't exist
        await supabase.from("chemical_stock").insert([
          {
            chemical_id: chemicalId,
            location_id: locationId,
            current_stock: quantityDifference,
            minimum_stock: 0,
            maximum_stock: 1000,
          },
        ])
      }
    } catch (error) {
      console.error("[v0] Error in cascade update:", error)
    }
  }

  const handleIssuanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      const supabase = createClient()

      // Ensure non-admin users can only issue from their location
      const fromLocationId = Number.parseInt(issuanceForm.from_location_id)
      if (!isAdmin && user?.location_id && fromLocationId !== user.location_id) {
        toast.error("Unauthorized", {
          description: "You can only issue chemicals from your assigned location.",
          position: "bottom-left",
        })
        setLoading(false)
        return
      }

      const selectedChemical = assignedChemicals.find(
        (item) => item.chemicals?.id.toString() === issuanceForm.chemical_id,
      )

      const unitWeight = selectedChemical?.stock?.unit_weight || Number.parseFloat(issuanceForm.unit_weight)
      const unitPrice = selectedChemical?.stock?.unit_price || Number.parseFloat(issuanceForm.unit_price)

      const totalWeight = Number.parseFloat(issuanceForm.number_of_units) * unitWeight
      const totalCost = Number.parseFloat(issuanceForm.number_of_units) * unitPrice

      // Prevent issuance above current stock
      const selectedChemicalStock = assignedChemicals.find(
        (item) => item.chemicals?.id.toString() === issuanceForm.chemical_id
      )?.stock?.current_stock || 0;

      if (Number.parseInt(issuanceForm.number_of_units) > selectedChemicalStock) {
        toast.error("Cannot issue more than available stock.", {
          position: "bottom-left",
        });
        setLoading(false);
        return;
      }

      // Check for pending confirmations - block issuance if recipient has unconfirmed chemicals
      if (!editingIssuance) {
        const { data: pendingIssuances, error: pendingError } = await supabase
          .from("chemical_issuances")
          .select("id")
          .eq("issued_to", Number.parseInt(issuanceForm.issued_to))
          .eq("confirmed", false)
          .or("is_deactivated.is.null,is_deactivated.eq.false")
          .limit(1)

        if (pendingError) {
          console.error("Error checking pending issuances:", pendingError)
        } else if (pendingIssuances && pendingIssuances.length > 0) {
          toast.error("Cannot issue chemicals to this recipient", {
            description: "They have pending issuances that need to be confirmed first.",
            position: "bottom-left",
          });
          setLoading(false);
          return;
        }
      }

      if (editingIssuance) {
        // Check edit restriction - only allow edits within 1 week unless admin
        const issuanceDate = new Date(editingIssuance.created_at)
        const oneWeekAgo = new Date()
        oneWeekAgo.setDate(oneWeekAgo.getDate() - 7)
        
        if (issuanceDate < oneWeekAgo && user?.user_roles?.name !== "Admin") {
          toast.error("Cannot edit this issuance", {
            description: "Issuances can only be edited within 7 days of creation. Contact admin for changes.",
            position: "bottom-left",
          });
          setLoading(false);
          return;
        }
        const { data, error } = await supabase
          .from("chemical_issuances")
          .update({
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
            requisition_number: issuanceForm.requisition_number,
            purpose: issuanceForm.purpose,
            notes: issuanceForm.notes,
            unit_type: issuanceForm.unit_type,
            batch_number: issuanceForm.batch_number,
            issuance_date: issuanceForm.issuance_date,
          })
          .eq("id", editingIssuance.id)

        if (error) throw error

        // Cascade update: adjust stock if quantity changed
        const quantityDifference =
          Number.parseInt(issuanceForm.number_of_units) - editingIssuance.number_of_units
        if (quantityDifference !== 0) {
          await handleCascadeIssuanceUpdate(
            supabase,
            editingIssuance.id,
            Number.parseInt(issuanceForm.chemical_id),
            Number.parseInt(issuanceForm.to_location_id),
            Number.parseInt(issuanceForm.number_of_units),
            editingIssuance.number_of_units,
          )
        }

        toast.success("Issuance updated successfully!", {
          description: `REQ No: ${issuanceForm.requisition_number}`,
          position: "bottom-left",
        })
      } else {
        const newIssuance: any = {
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
          confirmed: false, // New issuances must be confirmed by recipient
          requisition_number: issuanceForm.requisition_number,
          purpose: issuanceForm.purpose,
          notes: issuanceForm.notes,
          unit_type: issuanceForm.unit_type,
          batch_number: issuanceForm.batch_number,
          issuance_date: issuanceForm.issuance_date,
        }
        
        let insertedIssuance: any = null
        try {
          const { data, error } = await supabase.from("chemical_issuances").insert([newIssuance]).select().single()

          if (error) throw error
          insertedIssuance = data
        } catch (err: any) {
          throw err
        }

        // Send notification to recipient about pending confirmation
        if (insertedIssuance?.id) {
          const issuedToUserId = Number.parseInt(issuanceForm.issued_to)
          const chemicalName = selectedChemical?.chemicals?.name || "Chemical"
          
          await supabase.from("notifications").insert({
            recipient_id: issuedToUserId,
            notification_type_id: "issuance_pending",
            title: "Chemical Issuance - Confirmation Required",
            message: `${user?.full_name} has issued ${issuanceForm.number_of_units} units of ${chemicalName} to you. Please confirm receipt in the Confirmations tab.`,
            severity: "WARNING",
            data: { issuance_id: insertedIssuance.id },
          }).then(res => {
            if (res.error) console.error("Failed to send notification:", res.error)
          }).catch(() => {}) // Ignore notification errors
        }

        // Note: Stock is NOT deducted here anymore - it will be deducted when the recipient confirms
        // This ensures stock only moves when confirmation is received

        toast.success("Issuance created successfully!", {
          description: `REQ No: ${issuanceForm.requisition_number}. Recipient must confirm to complete the transfer.`,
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
        batch_number: "",
        receipt_id: "",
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

      // Ensure non-admin users can only receive at their location
      const locationId = Number.parseInt(receiptForm.location_id)
      if (!isAdmin && user?.location_id && locationId !== user.location_id) {
        toast.error("Unauthorized", {
          description: "You can only receive chemicals at your assigned location.",
          position: "bottom-left",
        })
        setLoading(false)
        return
      }

      const totalWeight = Number.parseFloat(receiptForm.number_of_units) * Number.parseFloat(receiptForm.unit_weight)
      const totalCost = Number.parseFloat(receiptForm.number_of_units) * Number.parseFloat(receiptForm.unit_price)

      if (editingReceipt) {
        // Check edit restriction - only allow edits within 1 week unless admin
        const receiptDate = new Date(editingReceipt.created_at)
        const oneWeekAgo = new Date()
        oneWeekAgo.setDate(oneWeekAgo.getDate() - 7)
        
        if (receiptDate < oneWeekAgo && user?.user_roles?.name !== "Admin") {
          toast.error("Cannot edit this receipt", {
            description: "Receipts can only be edited within 7 days of creation. Contact admin for changes.",
            position: "bottom-left",
          });
          setLoading(false);
          return;
        }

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

        // Cascade update: adjust stock if quantity changed
        const quantityDifference =
          Number.parseInt(receiptForm.number_of_units) - editingReceipt.number_of_units
        if (quantityDifference !== 0) {
          await handleCascadeReceiptUpdate(
            supabase,
            Number.parseInt(receiptForm.chemical_id),
            Number.parseInt(receiptForm.location_id),
            Number.parseInt(receiptForm.number_of_units),
            editingReceipt.number_of_units,
          )
        }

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
    console.log("[v0] ====== filterUsersForIssuance START ======")
    console.log("[v0] users.length:", users.length)
    console.log("[v0] user.full_name:", user?.full_name)
    console.log("[v0] user.user_roles?.name:", user?.user_roles?.name)
    console.log("[v0] user.location_id:", user?.location_id)
    console.log("[v0] user.region_id:", user?.region_id)
    
    if (!users || users.length === 0) {
      console.log("[v0] No users available to filter")
      setFilteredUsers([])
      return
    }

    const userRole = user?.user_roles?.name
    const myLocationId = String(user?.location_id || "")
    const myRegionId = String(user?.region_id || "")

    // For all Store Keeper roles, show all users at the same location (excluding self)
    if (userRole?.includes("Store Keeper") || userRole?.includes("Stores Keeper")) {
      const filtered = users.filter((u) => {
        // Exclude self
        if (u.id === user?.id) {
          return false
        }
        
        // Include users at same location (string comparison)
        const userLocationStr = String(u.location_id || "")
        
        if (userLocationStr === myLocationId) {
          console.log("[v0] ✓ Including", u.full_name, "- same location")
          return true
        }
        
        // For Regional SK, also include users from districts/locations in their region
        if (userRole?.includes("Regional")) {
          // Get the region ID for this Regional SK
          const skRegionId = myRegionId || myLocationId
          
          console.log("[v0] Regional SK checking user:", u.full_name, "- userLocationStr:", userLocationStr, "userRegionId:", String(u.region_id || ""))
          
          // Check if user's direct region_id matches (for other Regional SKs)
          const userRegionStr = String(u.region_id || "")
          if (userRegionStr && userRegionStr === skRegionId) {
            console.log("[v0] ✓ Including", u.full_name, "- same region (direct)")
            return true
          }
          
          // Check if user's location has a region_id that matches our region
          const userLocData = locations.find((l: any) => String(l.id || "") === userLocationStr)
          if (userLocData?.region_id && String(userLocData.region_id) === skRegionId) {
            console.log("[v0] ✓ Including", u.full_name, "- location's region:", userLocData.region_id, "matches our region:", skRegionId)
            return true
          }
          
          console.log("[v0] ✗ Excluding", u.full_name, "- location data:", userLocData, "doesn't match region")
        }
        
        // For Central SK, include all Regional Store Keepers
        if (userRole?.includes("Central") || userRole?.includes("Head Office")) {
          const roleName = u.user_roles?.name || ""
          if (roleName.includes("Regional") && !roleName.includes("Staff")) {
            console.log("[v0] ✓ Including", u.full_name, "- Regional SK for Central")
            return true
          }
        }
        
        return false
      })
      
      console.log("[v0] Filtered result:", filtered.length, "users from", users.length)
      console.log("[v0] Filtered users:", filtered.map(u => ({ name: u.full_name, role: u.user_roles?.name, location: u.location_id, region: u.region_id })))
      setFilteredUsers(filtered)
      console.log("[v0] ====== filterUsersForIssuance END ======")
      return
    }

    // Admin sees all users
    if (userRole === "Admin" || isAdmin) {
      const filtered = users.filter((u) => u.id !== user?.id)
      console.log("[v0] Admin - showing", filtered.length, "users")
      setFilteredUsers(filtered)
      console.log("[v0] ====== filterUsersForIssuance END ======")
      return
    }

    // Default: show users at same location
    const filtered = users.filter((u) => {
      if (u.id === user?.id) return false
      return String(u.location_id || "") === myLocationId
    })
    console.log("[v0] Default filter - showing", filtered.length, "users")
    setFilteredUsers(filtered)
    console.log("[v0] ====== filterUsersForIssuance END ======")
  }

  useEffect(() => {
    loadInitialData()
  }, [])

  // Check for pending central-to-regional issuances for regional keepers
  useEffect(() => {
    const checkCentralToRegionalIssuance = async () => {
      if (!user || user.user_roles?.name !== "Regional Store Keeper") return

      const supabase = createClient()
      // Find central store location id
      const { data: centralStores } = await supabase
        .from("qcc_locations")
        .select("id")
        .eq("type", "Central Store")
        .eq("active", true)
      const centralStoreIds = (centralStores || []).map((loc) => loc.id)

      // Find pending issuances from central to this region
      const { data: issuances } = await supabase
        .from("chemical_issuances")
        .select("*")
        .eq("to_location_id", user.location_id)
        .in("from_location_id", centralStoreIds)
        .order("created_at", { ascending: false })

      if (issuances && issuances.length > 0) {
        setPendingCentralIssuance(issuances)
        setShowCentralIssuanceDialog(true)
      }
    }
    checkCentralToRegionalIssuance()
  }, [user])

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
  }, [user, users, locations])

  // Ensure users are filtered when dialog opens
  useEffect(() => {
    if (showIssuanceDialog && users.length > 0) {
      console.log("[v0] Dialog opened, calling filterUsersForIssuance")
      filterUsersForIssuance()
    }
  }, [showIssuanceDialog])

  return (
    <div className="space-y-6">
      {/* Central-to-Regional Issuance Dialog */}
      {showCentralIssuanceDialog && (
        <Dialog open={showCentralIssuanceDialog} onOpenChange={setShowCentralIssuanceDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Pending Central Store Issuance</DialogTitle>
              <DialogDescription>
                There are chemicals issued from the Central Store to your region. Please record the regional issuance.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-2">
              {pendingCentralIssuance.map((item) => (
                <div key={item.id} className="p-2 border rounded">
                  <div>
                    <strong>Chemical ID:</strong> {item.chemical_id}
                  </div>
                  <div>
                    <strong>Quantity:</strong> {item.number_of_units}
                  </div>
                  <div>
                    <strong>Issued On:</strong> {item.issuance_date}
                  </div>
                  {/* Add more details as needed */}
                </div>
              ))}
            </div>
            <Button onClick={() => setShowCentralIssuanceDialog(false)}>Close</Button>
          </DialogContent>
        </Dialog>
      )}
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
            <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
              <DialogHeader className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Send className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-semibold">
                      {editingIssuance ? "Edit Chemical Issuance" : "Create Chemical Issuance"}
                    </DialogTitle>
                    <DialogDescription className="text-sm text-muted-foreground">
                      {editingIssuance
                        ? "Update chemical issuance details"
                        : "Issue chemicals to a location or user with proper documentation"}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>

              <div className="flex justify-end pb-4 border-b">
                {editingIssuance && (() => {
                  const issuanceDate = new Date(editingIssuance.issuance_date || new Date())
                  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
                  const isLessThanSevenDays = issuanceDate > sevenDaysAgo
                  const isOwner = editingIssuance.created_by === user?.id
                  const userRole = user?.user_roles?.name
                  const isUserAdmin = isAdmin || userRole === "Admin"
                  
                  // Determine if editing is allowed
                  const canEditTransaction = isUserAdmin || (isLessThanSevenDays && isOwner)
                  const isDisabled = !canEditTransaction
                  const disableReason = !isLessThanSevenDays && !isUserAdmin ? "Transaction is older than 7 days" : !isOwner && !isUserAdmin ? "You can only edit your own transactions" : undefined
                  
                  return (
                    <>
                      <div className="flex-1">
                        {isDisabled && disableReason && (
                          <p className="text-sm text-amber-600 font-medium">{disableReason}</p>
                        )}
                      </div>
                      <Button 
                        type="submit" 
                        form="issuance-form" 
                        disabled={loading || isDisabled} 
                        className="gap-2"
                        title={disableReason}
                      >
                        <Send className="h-4 w-4" />
                        {loading ? "Updating..." : "Update Issuance"}
                      </Button>
                    </>
                  )
                })()}
                {!editingIssuance && (
                  <Button type="submit" form="issuance-form" disabled={loading} className="gap-2">
                    <Send className="h-4 w-4" />
                    {loading ? "Creating..." : "Create Issuance"}
                  </Button>
                )}
              </div>

              <form
                id="issuance-form"
                onSubmit={handleIssuanceSubmit}
                className="space-y-6 bg-white rounded-xl shadow-lg p-6 border border-primary/10"
              >
                {editingIssuance && (() => {
                  const issuanceDate = new Date(editingIssuance.issuance_date || new Date())
                  const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
                  const isLessThanSevenDays = issuanceDate > sevenDaysAgo
                  const isOwner = editingIssuance.created_by === user?.id
                  const userRole = user?.user_roles?.name
                  const isUserAdmin = isAdmin || userRole === "Admin"
                  const canEditTransaction = isUserAdmin || (isLessThanSevenDays && isOwner)
                  
                  return (
                    <div className={canEditTransaction ? "" : "opacity-60 pointer-events-none"}>
                      <div className={!canEditTransaction ? "p-3 bg-amber-50 border border-amber-200 rounded-lg mb-4" : ""}>
                        {!canEditTransaction && (
                          <p className="text-sm text-amber-800 font-medium">
                            This transaction cannot be edited. You can only edit your own transactions within 7 days of creation.
                          </p>
                        )}
                      </div>
                  <div className="flex flex-col md:flex-row gap-6">
                    <div className="flex-1 space-y-4">
                      <Label className="text-base font-semibold text-primary">Issuance Details</Label>
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Requisition/SIV Number *</Label>
                        <Input
                          className="rounded-lg border-2 border-primary/30 shadow-sm focus:ring-2 focus:ring-primary/40"
                          value={issuanceForm.requisition_number}
                          onChange={(e) => setIssuanceForm({ ...issuanceForm, requisition_number: e.target.value })}
                          placeholder="REQ-001"
                          required
                        />
                      </div>
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Purpose *</Label>
                        <Input
                          className="rounded-lg border-2 border-primary/30 shadow-sm focus:ring-2 focus:ring-primary/40"
                          value={issuanceForm.purpose}
                          onChange={(e) => setIssuanceForm({ ...issuanceForm, purpose: e.target.value })}
                          placeholder="Purpose of issuance"
                          required
                        />
                      </div>
                      <div className="flex gap-4">
                        <div className="flex-1 space-y-2">
                          <Label className="text-sm font-medium">Chemical *</Label>
                          <Select
                            value={issuanceForm.chemical_id}
                            onValueChange={async (value) => {
                              setIssuanceForm({ ...issuanceForm, chemical_id: value })
                              const selectedChemical = assignedChemicals.find(
                                (item) => item.chemicals?.id.toString() === value,
                              )
                              if (selectedChemical) {
                                setIssuanceForm((prev) => ({
                                  ...prev,
                                  unit_type: selectedChemical.chemicals.measurement_unit,
                                  unit_weight: selectedChemical.stock?.unit_weight?.toString() || "",
                                  unit_price: selectedChemical.stock?.unit_price?.toString() || "",
                                }))
                                
                                // Auto-populate batch number from latest receipt
                                const batchNumber = await getLatestBatchForChemical(value, user?.location_id?.toString())
                                setIssuanceForm((prev) => ({
                                  ...prev,
                                  batch_number: batchNumber,
                                }))
                              }
                            }}
                          >
                            <SelectTrigger className="rounded-lg border-2 border-primary/30 shadow-sm focus:ring-2 focus:ring-primary/40">
                              <SelectValue placeholder="Select chemical" />
                            </SelectTrigger>
                            <SelectContent>
                              {assignedChemicals.length === 0 ? (
                                <SelectItem value="no-chemicals" disabled>
                                  No chemicals available
                                </SelectItem>
                              ) : (
                                assignedChemicals.map((item) => {
                                  // Stock was already filtered by location in the query
                                  const currentStock = item.stock?.current_stock || 0;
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
                                        <span className={`text-xs ${stockStatus}`}>
                                          Stock: {currentStock} {item.chemicals?.measurement_unit} (at your location)
                                        </span>
                                      </div>
                                    </SelectItem>
                                  )
                                })
                              )}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="w-40 space-y-2">
                          <Label className="text-sm font-medium">Quantity *</Label>
                          <Input
                            type="number"
                            className="rounded-lg border-2 border-primary/30 shadow-sm focus:ring-2 focus:ring-primary/40"
                            value={issuanceForm.number_of_units}
                            onChange={(e) => setIssuanceForm({ ...issuanceForm, number_of_units: e.target.value })}
                            placeholder="Enter quantity"
                            required
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Issued To *</Label>
                        <Select
                          value={issuanceForm.issued_to}
                          onValueChange={(value) => {
                            setIssuanceForm({ ...issuanceForm, issued_to: value })
                            const selectedUser = filteredUsers.find((u) => u.id.toString() === value)
                            if (selectedUser?.location_id) {
                              setIssuanceForm((prev) => ({
                                ...prev,
                                to_location_id: selectedUser.location_id.toString(),
                              }))
                            }
                          }}
                        >
                          <SelectTrigger className="rounded-lg border-2 border-primary/30 shadow-sm focus:ring-2 focus:ring-primary/40">
                            <SelectValue placeholder="Select user" />
                          </SelectTrigger>
                          <SelectContent>
                            {filteredUsers.map((user) => {
                              // Find location name - convert both to strings for reliable matching
                              const location = locations.find((loc) => String(loc.id) === String(user.location_id));
                              // Find stock for selected chemical at this user's location
                              const stock = stockLevels.find(
                                (s) =>
                                  s.chemical_id?.toString() === issuanceForm.chemical_id &&
                                  s.location_id === user.location_id
                              );
                              return (
                                <SelectItem key={user.id} value={user.id.toString()}>
                                  <div className="flex flex-col">
                                    <span className="font-medium">{user.full_name}</span>
                                    <span className="text-xs text-muted-foreground">
                                      {user.user_roles?.name
                                        ? user.user_roles.name
                                        : "Unknown Role"}
                                      {" | "}
                                      {location ? location.name : "Unknown Location"}
                                      {" | Stock: "}
                                      {stock ? stock.current_stock : 0}
                                    </span>
                                  </div>
                                </SelectItem>
                              );
                            })}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>

                  {issuanceForm.number_of_units && issuanceForm.unit_weight && issuanceForm.unit_price && (
                    <div className="bg-muted/30 p-4 rounded-xl border border-primary/10 mt-4">
                      <div className="grid grid-cols-2 gap-4 text-sm">
                        <div>
                          <span className="text-muted-foreground">Total Weight:</span>
                          <span className="ml-2 font-medium">
                            {(
                              Number.parseFloat(issuanceForm.number_of_units) *
                              Number.parseFloat(issuanceForm.unit_weight)
                            ).toFixed(2)}{" "}
                            kg
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground">Total Cost:</span>
                          <span className="ml-2 font-medium">
                            {formatCurrency(
                              Number.parseFloat(issuanceForm.number_of_units) *
                              Number.parseFloat(issuanceForm.unit_price)
                            )}
                          </span>
                        </div>
                      </div>
                    </div>
                  )}
                </form>
                </DialogContent>
              </Dialog>

              <Dialog open={showReceiptDialog} onOpenChange={setShowReceiptDialog}>
                <DialogTrigger asChild>
                  <Button
                    variant="outline"
                    className="gap-2 bg-transparent"
                    disabled={
                      user?.user_roles?.name !== "Admin" &&
                      user?.user_roles?.name !== "Head Office Central Stores Keeper"
                    }
                    title={
                      user?.user_roles?.name !== "Admin" &&
                      user?.user_roles?.name !== "Head Office Central Stores Keeper"
                        ? "Only Central Store Keepers can record receipts"
                        : undefined
                    }
                  >
                    <Package className="h-4 w-4" />
                    New Receipt
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
                  <DialogHeader className="space-y-3">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                        <Package className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <DialogTitle className="text-lg font-semibold">
                          {editingReceipt ? "Edit Chemical Receipt" : "Create Chemical Receipt"}
                        </DialogTitle>
                        <DialogDescription className="text-sm text-muted-foreground">
                          {editingReceipt
                            ? "Update chemical receipt details"
                            : "Record chemical receipt from supplier with proper documentation"}
                        </DialogDescription>
                      </div>
                    </div>
                  </DialogHeader>

                  <div className="flex justify-end pb-4 border-b">
                    <Button type="submit" form="receipt-form" disabled={loading} className="gap-2">
                      <Package className="h-4 w-4" />
                      {loading
                        ? editingReceipt
                          ? "Updating..."
                          : "Creating..."
                        : editingReceipt
                          ? "Update Receipt"
                          : "Create Receipt"}
                    </Button>
                  </div>

                  <form id="receipt-form" onSubmit={handleReceiptSubmit} className="space-y-4">
                    <div className="space-y-4">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label className="text-sm font-medium">SIV Number/SWB. No. *</Label>
                          <Input
                            value={receiptForm.siv_number}
                            onChange={(e) => setReceiptForm({ ...receiptForm, siv_number: e.target.value })}
                            placeholder="SIV/Supplier Way Bill No-001"
                            required
                          />
                        </div>
                        <div className="space-y-2">
                          <Label className="text-sm font-medium">Batch Number *</Label>
                          <Input
                            value={receiptForm.batch_number}
                            onChange={(e) => setReceiptForm({ ...receiptForm, batch_number: e.target.value })}
                            placeholder="BATCH-001"
                            required
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label className="text-sm font-medium">Chemical *</Label>
                          <Select
                            value={receiptForm.chemical_id}
                            onValueChange={(value) => setReceiptForm({ ...receiptForm, chemical_id: value })}
                          >
                            <SelectTrigger className="rounded-lg border-2 border-primary/30 shadow-sm focus:ring-2 focus:ring-primary/40">
                              <SelectValue placeholder="Select or search chemical" />
                            </SelectTrigger>
                            <SelectContent>
                              {chemicals.map((chemical) => (
                                <SelectItem key={chemical.id} value={chemical.id.toString()}>
                                  {chemical.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {receiptForm.chemical_id && (
                            <div className="flex gap-4 mt-2 text-sm">
                              <span className="text-muted-foreground">
                                Unit:{" "}
                                <span className="font-semibold">
                                  {chemicals.find((c) => c.id.toString() === receiptForm.chemical_id)
                                    ?.measurement_unit || "-"}
                                </span>
                              </span>
                              <span className="text-muted-foreground">
                                Container:{" "}
                                <span className="font-semibold">
                                  {/* Placeholder for container, replace with actual field if available */}
                                  Bottle
                                </span>
                              </span>
                            </div>
                          )}
                        </div>
                        <div className="space-y-2">
                          <Label className="text-sm font-medium">Quantity of unit received *</Label>
                          <Input
                            type="number"
                            value={receiptForm.number_of_units}
                            onChange={(e) => setReceiptForm({ ...receiptForm, number_of_units: e.target.value })}
                            placeholder="Enter quantity"
                            required
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-4">
                        <div className="space-y-2">
                          <Label className="text-sm font-medium">Unit Weight *</Label>
                          <Input
                            type="number"
                            step="0.01"
                            value={receiptForm.unit_weight}
                            onChange={(e) => setReceiptForm({ ...receiptForm, unit_weight: e.target.value })}
                            placeholder="Weight per unit"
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
                            placeholder="Price per unit"
                            required
                          />
                        </div>
                      </div>

                      {receiptForm.number_of_units && receiptForm.unit_weight && receiptForm.unit_price && (
                        <div className="bg-muted/30 p-3 rounded-lg">
                          <div className="grid grid-cols-2 gap-4 text-sm">
                            <div>
                              <span className="text-muted-foreground">Total Weight:</span>
                              <span className="ml-2 font-medium">
                                {(
                                  Number.parseFloat(receiptForm.number_of_units) *
                                  Number.parseFloat(receiptForm.unit_weight)
                                ).toFixed(2)}{" "}
                                kg
                              </span>
                            </div>
                            <div>
                              <span className="text-muted-foreground">Total Cost:</span>
                              <span className="ml-2 font-medium">
                                {formatCurrency(
                                  Number.parseFloat(receiptForm.number_of_units) * Number.parseFloat(receiptForm.unit_price)
                                )}
                              </span>
                            </div>
                          </div>
                        </div>
                      )}

                      <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label className="text-sm font-medium">Supplier *</Label>
                          <Select
                            value={receiptForm.supplier_id}
                            onValueChange={(value) => setReceiptForm({ ...receiptForm, supplier_id: value })}
                          >
                            <SelectTrigger>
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
                        <div className="space-y-2">
                          <Label className="text-sm font-medium">Expiry Date *</Label>
                          <Input
                            type="date"
                            value={receiptForm.expiry_date}
                            onChange={(e) => setReceiptForm({ ...receiptForm, expiry_date: e.target.value })}
                            required
                          />
                        </div>
                      </div>
                      <div className="space-y-2">
                        <Label className="text-sm font-medium">Notes</Label>
                        <Input
                          value={receiptForm.notes}
                          onChange={(e) => setReceiptForm({ ...receiptForm, notes: e.target.value })}
                          placeholder="Additional notes (optional)"
                        />
                      </div>
                    </div>
                  </form>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Issuances Table */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-foreground">Chemical Issuances</h3>
            <p className="text-sm text-muted-foreground">View and manage all chemical issuance records</p>
          </div>
        </div>

        <div className="flex gap-2 mb-4 border-b border-border">
          <button
            onClick={() => { setIssuanceTab("active") }}
            className={`pb-2 px-1 text-sm font-medium border-b-2 transition-colors ${issuanceTab === "active" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            Active <span className="ml-1 text-xs bg-muted px-1.5 py-0.5 rounded-full">{issuances.length}</span>
          </button>
          <button
            onClick={() => { setIssuanceTab("deactivated"); loadDeactivatedIssuances() }}
            className={`pb-2 px-1 text-sm font-medium border-b-2 transition-colors ${issuanceTab === "deactivated" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            Deactivated {deactivatedIssuances.length > 0 && <span className="ml-1 text-xs bg-muted px-1.5 py-0.5 rounded-full">{deactivatedIssuances.length}</span>}
          </button>
          {user?.user_roles?.name === "Admin" && (
            <button
              onClick={() => { setIssuanceTab("admin"); loadAdminAllIssuances() }}
              className={`pb-2 px-1 text-sm font-medium border-b-2 transition-colors ${issuanceTab === "admin" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
            >
              All Issuances <span className="ml-1 text-xs bg-muted px-1.5 py-0.5 rounded-full">{adminAllIssuances.length}</span>
            </button>
          )}
        </div>

        {issuanceTab === "active" ? (
          issuances.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">No issuances found. Click "New Issuance" to create one.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 border-b">
                  <tr>
                    <th className="text-left p-3 font-semibold">Requisition</th>
                    <th className="text-left p-3 font-semibold">Chemical</th>
                    <th className="text-left p-3 font-semibold hidden">Batch Number</th>
                    <th className="text-left p-3 font-semibold">From Location</th>
                    <th className="text-left p-3 font-semibold">To Location</th>
                    <th className="text-left p-3 font-semibold">Units</th>
                    <th className="text-left p-3 font-semibold">Date</th>
                    <th className="text-center p-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {issuances.map((issuance) => (
                    <tr key={issuance.id} className="border-b hover:bg-muted/30 transition-colors">
                      <td className="p-3 text-foreground">{issuance.requisition_number}</td>
                      <td className="p-3 text-foreground">{issuance.chemicals?.name || "N/A"}</td>
                      <td className="p-3 text-foreground font-mono text-sm hidden">{issuance.batch_number || "N/A"}</td>
                      <td className="p-3 text-foreground">{issuance.qcc_locations_from?.name || "N/A"}</td>
                      <td className="p-3 text-foreground">{issuance.qcc_locations_to?.name || "N/A"}</td>
                      <td className="p-3 text-foreground">{issuance.number_of_units}</td>
                      <td className="p-3 text-foreground">{new Date(issuance.issuance_date).toLocaleDateString()}</td>
                      <td className="p-3 text-center">
                        {(() => {
                          const roleName = user?.user_roles?.name || ""
                          
                          const isCentralAdmin = roleName === "Admin" || roleName === "Head Office Central Stores Keeper"
                          const isRegionalOrDistrict = roleName.includes("Store Keeper") && !roleName.includes("Central")
                          const isOwner = issuance.created_by === user?.id || issuance.issued_by === user?.id
                          const isUserAdmin = roleName === "Admin"
                          
                          // Check if transaction is less than 7 days old
                          const issuanceDate = new Date(issuance.created_at || issuance.issuance_date)
                          const sevenDaysAgo = new Date()
                          sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
                          const isLessThanSevenDays = issuanceDate > sevenDaysAgo
                          
                          // Determine permissions
                          const canEdit = isUserAdmin || (isRegionalOrDistrict && isOwner && isLessThanSevenDays)
                          const canDelete = isUserAdmin
                          const editTooltip = !canEdit ? (
                            isUserAdmin ? undefined : 
                            !isOwner ? "You can only edit your own transactions" :
                            !isLessThanSevenDays ? "Can only edit transactions less than 7 days old" :
                            "Edit denied"
                          ) : undefined

                          if (isCentralAdmin) {
                            return (
                              <div className="flex justify-center gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={!isUserAdmin && !isLessThanSevenDays}
                                  title={!isUserAdmin && !isLessThanSevenDays ? "Can only edit transactions less than 7 days old" : undefined}
                                  onClick={() => {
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
                                      notes: issuance.notes || "",
                                      unit_type: "L",
                                    })
                                    setShowIssuanceDialog(true)
                                  }}
                                >
                                  Edit
                                </Button>
                                {isUserAdmin && (
                                  <Button
                                    variant="destructive"
                                    size="sm"
                                    onClick={() => handleDeleteIssuance(issuance.id)}
                                  >
                                    Delete
                                  </Button>
                                )}
                              </div>
                            )
                          }

                          // Show edit button for Regional/District Store Keepers if they own it and it's within 7 days
                          if (isRegionalOrDistrict) {
                            return (
                              <Button
                                variant={canEdit ? "outline" : "ghost"}
                                size="sm"
                                disabled={!canEdit}
                                title={editTooltip}
                                onClick={() => {
                                  if (!canEdit) return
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
                                    notes: issuance.notes || "",
                                    unit_type: "L",
                                  })
                                  setShowIssuanceDialog(true)
                                }}
                              >
                                Edit
                              </Button>
                            )
                          }

                          return null
                        })()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : issuanceTab === "admin" ? (
          adminAllLoading ? (
            <div className="text-center py-8 text-muted-foreground">Loading all issuances...</div>
          ) : adminAllIssuances.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">No issuances found in the database.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 border-b">
                  <tr>
                    <th className="text-left p-3 font-semibold">Requisition</th>
                    <th className="text-left p-3 font-semibold">Chemical</th>
                    <th className="text-left p-3 font-semibold hidden">Batch Number</th>
                    <th className="text-left p-3 font-semibold">From Location</th>
                    <th className="text-left p-3 font-semibold">To Location</th>
                    <th className="text-left p-3 font-semibold">Units</th>
                    <th className="text-left p-3 font-semibold">Date</th>
                    <th className="text-left p-3 font-semibold">Status</th>
                    <th className="text-center p-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {adminAllIssuances.map((issuance) => (
                    <tr key={issuance.id} className="border-b hover:bg-muted/30 transition-colors">
                      <td className="p-3 text-foreground">{issuance.requisition_number}</td>
                      <td className="p-3 text-foreground">{issuance.chemicals?.name || "N/A"}</td>
                      <td className="p-3 text-foreground font-mono text-sm hidden">{issuance.batch_number || "N/A"}</td>
                      <td className="p-3 text-foreground">{issuance.qcc_locations_from?.name || "N/A"}</td>
                      <td className="p-3 text-foreground">{issuance.qcc_locations_to?.name || "N/A"}</td>
                      <td className="p-3 text-foreground">{issuance.number_of_units}</td>
                      <td className="p-3 text-foreground">{new Date(issuance.issuance_date).toLocaleDateString()}</td>
                      <td className="p-3">
                        <span className={`text-xs px-2 py-1 rounded-full font-medium ${
                          issuance.is_deactivated ? "bg-red-100 text-red-700" : "bg-green-100 text-green-700"
                        }`}>
                          {issuance.is_deactivated ? "Deactivated" : "Active"}
                        </span>
                      </td>
                      <td className="p-3 text-center">
                        {(() => {
                          const roleName = user?.user_roles?.name || ""
                          const isUserAdmin = roleName === "Admin"
                          
                          if (!isUserAdmin) {
                            return <span className="text-xs text-muted-foreground">Admin only</span>
                          }
                          
                          return (
                            <div className="flex justify-center gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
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
                                    notes: issuance.notes || "",
                                    unit_type: "L",
                                  })
                                  setShowIssuanceDialog(true)
                                }}
                              >
                                Edit
                              </Button>
                              <Button
                                variant="destructive"
                                size="sm"
                                onClick={() => handleDeleteIssuance(issuance.id)}
                              >
                                Delete
                              </Button>
                            </div>
                          )
                        })()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : null}
      </div>

      {/* Receipts Table */}
      <div className="bg-white rounded-lg border border-gray-200 shadow-sm p-6">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-lg font-semibold text-foreground">Chemical Receipts</h3>
            <p className="text-sm text-muted-foreground">View and manage all chemical receipt records</p>
          </div>
        </div>

        <div className="flex gap-2 mb-4 border-b border-border">
          <button
            onClick={() => setReceiptTab("active")}
            className={`pb-2 px-1 text-sm font-medium border-b-2 transition-colors ${receiptTab === "active" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            Active <span className="ml-1 text-xs bg-muted px-1.5 py-0.5 rounded-full">{receipts.length}</span>
          </button>
          <button
            onClick={() => { setReceiptTab("deactivated"); loadDeactivatedReceipts() }}
            className={`pb-2 px-1 text-sm font-medium border-b-2 transition-colors ${receiptTab === "deactivated" ? "border-primary text-primary" : "border-transparent text-muted-foreground hover:text-foreground"}`}
          >
            Deactivated {deactivatedReceipts.length > 0 && <span className="ml-1 text-xs bg-muted px-1.5 py-0.5 rounded-full">{deactivatedReceipts.length}</span>}
          </button>
        </div>

        {receiptTab === "active" ? (
          receipts.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">No receipts found. Click "New Receipt" to create one.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 border-b">
                  <tr>
                    <th className="text-left p-3 font-semibold">SIV Number</th>
                    <th className="text-left p-3 font-semibold">Chemical</th>
                    <th className="text-left p-3 font-semibold">Supplier</th>
                    <th className="text-left p-3 font-semibold">Location</th>
                    <th className="text-left p-3 font-semibold">Units</th>
                    <th className="text-left p-3 font-semibold">Expiry Date</th>
                    <th className="text-center p-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {receipts.map((receipt) => (
                    <tr key={receipt.id} className="border-b hover:bg-muted/30 transition-colors">
                      <td className="p-3 text-foreground">{receipt.siv_number}</td>
                      <td className="p-3 text-foreground">{receipt.chemicals?.name || "N/A"}</td>
                      <td className="p-3 text-foreground">{receipt.suppliers?.name || "N/A"}</td>
                      <td className="p-3 text-foreground">{receipt.qcc_locations?.name || "N/A"}</td>
                      <td className="p-3 text-foreground">{receipt.number_of_units}</td>
                      <td className="p-3 text-foreground">{receipt.expiry_date ? new Date(receipt.expiry_date).toLocaleDateString() : "N/A"}</td>
                      <td className="p-3 text-center">
                        {(() => {
                          const roleName = user?.user_roles?.name
                          const isCentralAdmin = roleName === "Admin" || roleName === "Head Office Central Stores Keeper"
                          const isRegionalOrDistrict = roleName === "Regional Store Keeper" || roleName === "District Store Keeper"
                          const isOwner = receipt.created_by === user?.id
                          const isUserAdmin = roleName === "Admin"
                          
                          // Check if transaction is less than 7 days old
                          const receiptDate = new Date(receipt.created_at)
                          const sevenDaysAgo = new Date()
                          sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7)
                          const isLessThanSevenDays = receiptDate > sevenDaysAgo
                          
                          // Determine permissions
                          const canEdit = isUserAdmin || (isLessThanSevenDays && isOwner)
                          const canDelete = isUserAdmin
                          const editTooltip = !isUserAdmin && !isLessThanSevenDays ? "Can only edit receipts less than 7 days old" : undefined

                          if (isCentralAdmin) {
                            return (
                              <div className="flex justify-center gap-2">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  disabled={!isUserAdmin && !isLessThanSevenDays}
                                  title={!isUserAdmin && !isLessThanSevenDays ? "Can only edit receipts less than 7 days old" : undefined}
                                  onClick={() => {
                                    setEditingReceipt(receipt)
                                    setReceiptForm({
                                      chemical_id: receipt.chemical_id.toString(),
                                      supplier_id: receipt.supplier_id.toString(),
                                      location_id: receipt.location_id.toString(),
                                      siv_number: receipt.siv_number,
                                      batch_number: receipt.batch_number || "",
                                      number_of_units: receipt.number_of_units.toString(),
                                      unit_weight: receipt.unit_weight.toString(),
                                      unit_price: receipt.unit_price.toString(),
                                      expiry_date: receipt.expiry_date,
                                      receipt_date: receipt.receipt_date,
                                      received_by: receipt.received_by.toString(),
                                      notes: receipt.notes || "",
                                      unit_type: "L",
                                    })
                                    setShowReceiptDialog(true)
                                  }}
                                >
                                  Edit
                                </Button>
                                {isUserAdmin && (
                                  <Button
                                    variant="destructive"
                                    size="sm"
                                    onClick={() => handleDeleteReceipt(receipt.id)}
                                  >
                                    Delete
                                  </Button>
                                )}
                              </div>
                            )
                          }

                          if (isRegionalOrDistrict && isOwner && isLessThanSevenDays) {
                            return (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => {
                                  setEditingReceipt(receipt)
                                  setReceiptForm({
                                    chemical_id: receipt.chemical_id.toString(),
                                    supplier_id: receipt.supplier_id.toString(),
                                    location_id: receipt.location_id.toString(),
                                    siv_number: receipt.siv_number,
                                    batch_number: receipt.batch_number || "",
                                    number_of_units: receipt.number_of_units.toString(),
                                    unit_weight: receipt.unit_weight.toString(),
                                    unit_price: receipt.unit_price.toString(),
                                    expiry_date: receipt.expiry_date,
                                    receipt_date: receipt.receipt_date,
                                    received_by: receipt.received_by.toString(),
                                    notes: receipt.notes || "",
                                    unit_type: "L",
                                  })
                                  setShowReceiptDialog(true)
                                }}
                              >
                                Edit
                              </Button>
                            )
                          }

                          return null
                        })()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : (
          deactivatedLoading ? (
            <div className="text-center py-8 text-muted-foreground">Loading deactivated receipts...</div>
          ) : deactivatedReceipts.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">No deactivated receipts found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-muted/50 border-b">
                  <tr>
                    <th className="text-left p-3 font-semibold">SIV Number</th>
                    <th className="text-left p-3 font-semibold">Chemical</th>
                    <th className="text-left p-3 font-semibold">Supplier</th>
                    <th className="text-left p-3 font-semibold">Units</th>
                    <th className="text-left p-3 font-semibold">Expiry Date</th>
                    <th className="text-center p-3 font-semibold">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {deactivatedReceipts.map((receipt) => (
                    <tr key={receipt.id} className="border-b hover:bg-muted/30 opacity-75 transition-colors">
                      <td className="p-3 text-foreground">{receipt.siv_number}</td>
                      <td className="p-3 text-foreground">{receipt.chemicals?.name || "N/A"}</td>
                      <td className="p-3 text-foreground">{receipt.suppliers?.name || "N/A"}</td>
                      <td className="p-3 text-foreground">{receipt.number_of_units}</td>
                      <td className="p-3 text-foreground">{receipt.expiry_date ? new Date(receipt.expiry_date).toLocaleDateString() : "N/A"}</td>
                      <td className="p-3 text-center">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleRestoreReceipt(receipt.id, receipt.siv_number)}
                          className="gap-1 text-primary border-primary/30 hover:bg-primary/10"
                        >
                          <RotateCcw className="h-3 w-3" />
                          Restore
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>

      {/* Issuance & Receipt Dialogs - Rendered at line 1462 */}
    </div>
  )
}
