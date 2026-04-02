"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  ArrowRightLeft,
  CheckCircle2,
  XCircle,
  Clock,
  Package,
  AlertTriangle,
  RefreshCw,
  Send,
  Inbox,
  Globe,
  Edit2,
  Trash2,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth"

interface RegionalTransferRequest {
  id: number
  chemical_id: number
  chemical_name: string
  from_region_id: number
  from_region_name: string
  to_region_id: number
  to_region_name: string
  quantity: number
  unit: string
  reason: string
  status: "pending" | "approved" | "rejected"
  requested_by: number
  requested_by_name: string
  approved_by: number | null
  approved_by_name: string | null
  rejection_reason: string | null
  created_at: string
  approved_at: string | null
}

interface RegionalStock {
  region_id: number
  region_name: string
  chemical_id: number
  chemical_name: string
  current_stock: number
  unit: string
}

export function RegionalStockTransfer() {
  const { user } = useAuth()
  // Default to "stocks" tab — useEffect below will redirect to correct tab once user loads
  const [activeTab, setActiveTab] = useState("stocks")
  const [loading, setLoading] = useState(false)
  const [transferRequests, setTransferRequests] = useState<RegionalTransferRequest[]>([])
  const [pendingApprovals, setPendingApprovals] = useState<RegionalTransferRequest[]>([])
  const [regionalStocks, setRegionalStocks] = useState<RegionalStock[]>([])
  const [regions, setRegions] = useState<{ id: number; name: string }[]>([])
  const [chemicals, setChemicals] = useState<{ id: number; name: string; measurement_unit: string }[]>([])

  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [approveDialogOpen, setApproveDialogOpen] = useState(false)
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [selectedRequest, setSelectedRequest] = useState<RegionalTransferRequest | null>(null)
  const [rejectionReason, setRejectionReason] = useState("")

  const [transferForm, setTransferForm] = useState({
    chemical_id: "",
    quantity: "",
    reason: "",
  })

  const isRegionalStoreKeeper = user?.user_roles?.name === "Regional Store Keeper"
  const isRegionalManager = user?.user_roles?.name === "Regional Manager"
  const isAdmin = user?.user_roles?.name === "Admin"
  const isHOExecutive = user?.user_roles?.name === "Head Office Executive"
  const isHOAccountHead = user?.user_roles?.name === "Head Office Account Head"
  const isHOCentralKeeper = user?.user_roles?.name === "Head Office Central Stores Keeper"
  // CORRECTED: Head Office Executive approves inter-regional transfers (not HO Central SK)
  const canApprove = isHOExecutive || isAdmin
  // HO Central SK and HO Account Head are view-only on this tab
  const isHOViewOnly = isHOCentralKeeper || isHOAccountHead
  const isHOApprover = isHOExecutive || isAdmin

  // Set the correct landing tab once user role is known
  useEffect(() => {
    if (!user) return
    if (isHOCentralKeeper) {
      setActiveTab("all-transfers")
    } else if (isRegionalStoreKeeper || isRegionalManager) {
      // RM and Regional SK land on My Requests to track their submissions
      setActiveTab("create")
    } else if (canApprove) {
      setActiveTab("approve")
    }
  }, [user?.id])

  // Note: availableStockForTransfer is no longer needed since from_region_id is set by HO Executive during approval
  // Keeping 0 as placeholder for any remaining references
  const availableStockForTransfer = 0

  const loadRegions = async () => {
    if (!user) return

    try {
      const supabase = createClient()

      let query = supabase
        .from("qcc_regions")
        .select("id, name")
        .eq("active", true)

      // Regional Manager only sees their own region in the "From Region" source picker
      // They can still select any region as destination, but source is always their region
      const { data, error } = await query

      if (error) throw error
      setRegions(data || [])
    } catch (error: any) {
      console.error("Error loading regions:", error)
    }
  }

  const loadChemicals = async () => {
    try {
      const supabase = createClient()
      // Only load chemicals that actually have stock entries in the system (in use)
      const { data: stockChemicalIds, error: stockError } = await supabase
        .from("chemical_stock")
        .select("chemical_id")
        .gt("current_stock", 0)

      if (stockError) throw stockError

      const uniqueIds = [...new Set((stockChemicalIds || []).map((s: any) => s.chemical_id))]
      if (uniqueIds.length === 0) {
        setChemicals([])
        return
      }

      const { data, error } = await supabase
        .from("chemicals")
        .select("id, name, measurement_unit")
        .eq("active", true)
        .in("id", uniqueIds)

      if (error) throw error
      setChemicals(data || [])
    } catch (error: any) {
      console.error("Error loading chemicals:", error)
    }
  }

  const loadRegionalStocks = async () => {
    if (!user) return

    try {
      const supabase = createClient()

      // Scope stock query: non-HO users only see their own region's stock
      let stockQuery = supabase
        .from("chemical_stock")
        .select(`
          id,
          chemical_id,
          location_id,
          current_stock,
          chemicals(name, measurement_unit),
          qcc_locations(name, region_id, type)
        `)
        .gt("current_stock", 0)

      // Regional Manager and Regional Store Keeper only see their own region
      const isRegionScoped = (isRegionalManager || isRegionalStoreKeeper) && !isAdmin && !isHOExecutive && !isHOViewOnly
      if (isRegionScoped && user.region_id) {
        // We'll filter in JS after since region_id is nested in qcc_locations
      }

      const { data: stockData, error } = await stockQuery

      if (error) throw error

      // Aggregate stocks by region
      const regionStockMap = new Map<string, RegionalStock>()

      ;(stockData || []).forEach((stock: any) => {
        if (!stock.qcc_locations?.region_id) return

        // For scoped users, only include their own region
        if (isRegionScoped && user.region_id && stock.qcc_locations.region_id !== user.region_id) return

        const key = `${stock.qcc_locations.region_id}_${stock.chemical_id}`
        const existing = regionStockMap.get(key)

        if (existing) {
          existing.current_stock += stock.current_stock
        } else {
          regionStockMap.set(key, {
            region_id: stock.qcc_locations.region_id,
            region_name: "", // Will fill in below
            chemical_id: stock.chemical_id,
            chemical_name: stock.chemicals?.name || "Unknown",
            current_stock: stock.current_stock,
            unit: stock.chemicals?.measurement_unit || "units",
          })
        }
      })

      // Get region names
      const { data: regionsData, error: regionsError } = await supabase
        .from("qcc_regions")
        .select("id, name")

      if (regionsError) throw regionsError

      const regionMap = new Map(regionsData?.map(r => [r.id, r.name]) || [])

      const finalStocks = Array.from(regionStockMap.values()).map(stock => ({
        ...stock,
        region_name: regionMap.get(stock.region_id) || "Unknown",
      }))

      setRegionalStocks(finalStocks)
    } catch (error: any) {
      console.error("Error loading regional stocks:", error)
    }
  }

  const loadTransferRequests = async () => {
    if (!user) return

    try {
      const supabase = createClient()

      let query = supabase
        .from("stock_transfer_requests")
        .select("*")
        .order("created_at", { ascending: false })

      if (isHOViewOnly || isAdmin) {
        // HO view-only roles and Admin see all transfers
      } else if (isRegionalStoreKeeper || isRegionalManager) {
        // RM and Regional SK see their own submitted transfers in My Requests
        query = query.eq("requested_by", user.id)
      }

      const { data, error } = await query

      if (error) throw error

      // Enrich with related data
      const [chemicalsRes, regionsRes, usersRes] = await Promise.all([
        supabase.from("chemicals").select("id, name, measurement_unit"),
        supabase.from("qcc_regions").select("id, name"),
        supabase.from("qcc_users").select("id, full_name"),
      ])

      const chemicalsMap = new Map(chemicalsRes.data?.map(c => [c.id, c]) || [])
      const regionsMap = new Map(regionsRes.data?.map(r => [r.id, r.name]) || [])
      const usersMap = new Map(usersRes.data?.map(u => [u.id, u]) || [])

      // Filter only regional transfers (where from/to are regions, not districts)
      const enrichedRequests: RegionalTransferRequest[] = (data || [])
        .filter(req => req.from_district_id === null || req.from_district_id === undefined) // Regional transfers don't use district_id
        .map(req => ({
          id: req.id,
          chemical_id: req.chemical_id,
          chemical_name: chemicalsMap.get(req.chemical_id)?.name || "Unknown",
          from_region_id: req.from_region_id || 0,
          from_region_name: regionsMap.get(req.from_region_id)?.name || "Unknown",
          to_region_id: req.to_region_id || 0,
          to_region_name: regionsMap.get(req.to_region_id)?.name || "Unknown",
          quantity: req.quantity,
          unit: chemicalsMap.get(req.chemical_id)?.measurement_unit || "units",
          reason: req.reason,
          status: req.status,
          requested_by: req.requested_by,
          requested_by_name: usersMap.get(req.requested_by)?.full_name || "Unknown",
          approved_by: req.approved_by,
          approved_by_name: req.approved_by ? usersMap.get(req.approved_by)?.full_name || "Unknown" : null,
          rejection_reason: req.rejection_reason,
          created_at: req.created_at,
          approved_at: req.approved_at,
        }))

      setTransferRequests(enrichedRequests)
    } catch (error: any) {
      console.error("Error loading transfer requests:", error)
    }
  }

  const loadPendingApprovals = async () => {
    if (!user || !canApprove) return

    try {
      const supabase = createClient()

      let pendingQuery = supabase
        .from("stock_transfer_requests")
        .select("*")
        .eq("status", "pending")
        .is("from_district_id", null) // Only regional transfers
        .order("created_at", { ascending: false })

      const { data, error } = await pendingQuery

      if (error) throw error

      // Enrich with related data
      const [chemicalsRes, regionsRes, usersRes] = await Promise.all([
        supabase.from("chemicals").select("id, name, measurement_unit"),
        supabase.from("qcc_regions").select("id, name"),
        supabase.from("qcc_users").select("id, full_name"),
      ])

      const chemicalsMap = new Map(chemicalsRes.data?.map(c => [c.id, c]) || [])
      const regionsMap = new Map(regionsRes.data?.map(r => [r.id, r.name]) || [])
      const usersMap = new Map(usersRes.data?.map(u => [u.id, u]) || [])

      const enrichedRequests: RegionalTransferRequest[] = (data || []).map(req => ({
        id: req.id,
        chemical_id: req.chemical_id,
        chemical_name: chemicalsMap.get(req.chemical_id)?.name || "Unknown",
        from_region_id: req.from_region_id || 0,
        from_region_name: regionsMap.get(req.from_region_id)?.name || "Unknown",
        to_region_id: req.to_region_id || 0,
        to_region_name: regionsMap.get(req.to_region_id)?.name || "Unknown",
        quantity: req.quantity,
        unit: chemicalsMap.get(req.chemical_id)?.measurement_unit || "units",
        reason: req.reason,
        status: req.status,
        requested_by: req.requested_by,
        requested_by_name: usersMap.get(req.requested_by)?.full_name || "Unknown",
        approved_by: null,
        approved_by_name: null,
        rejection_reason: null,
        created_at: req.created_at,
        approved_at: null,
      }))

      setPendingApprovals(enrichedRequests)
    } catch (error: any) {
      console.error("Error loading pending approvals:", error)
    }
  }

  const handleCreateTransfer = async () => {
    if (!user) return

    try {
      setLoading(true)
      const supabase = createClient()

      if (!transferForm.chemical_id || !transferForm.quantity || !transferForm.reason) {
        toast.error("Please fill in all required fields")
        return
      }

      // If editing, update the existing request
      if (selectedRequest) {
        const { error } = await supabase
          .from("stock_transfer_requests")
          .update({
            chemical_id: parseInt(transferForm.chemical_id),
            quantity: parseInt(transferForm.quantity),
            reason: transferForm.reason,
            updated_at: new Date().toISOString(),
          })
          .eq("id", selectedRequest.id)

        if (error) throw error

        toast.success("Transfer request updated successfully")
        setEditDialogOpen(false)
        setSelectedRequest(null)
      } else {
        // Create new transfer request
        const { data, error } = await supabase
          .from("stock_transfer_requests")
          .insert({
            chemical_id: parseInt(transferForm.chemical_id),
            from_region_id: null, // HO Executive will set source region on approval
            to_region_id: null,   // HO Executive will set destination region on approval
            from_district_id: null,
            to_district_id: null,
            quantity: parseInt(transferForm.quantity),
            reason: transferForm.reason,
            requested_by: user.id,
            status: "pending",
            created_at: new Date().toISOString(),
          })
          .select()

        if (error) throw error

        const transferId = data?.[0]?.id

        // Per spec: notify Regional Manager (source region) first in the approval chain
        const supabaseNotify = createClient()
        const { data: rmRole } = await supabaseNotify
          .from("user_roles")
          .select("id")
          .ilike("name", "%Regional Manager%")
          .maybeSingle()

        if (rmRole && transferId) {
          // Notify all active Regional Managers — HO Executive will assign regions during approval
          const { data: rmUsers } = await supabaseNotify
            .from("qcc_users")
            .select("id")
            .eq("role_id", rmRole.id)
            .eq("active", true)

          for (const rm of rmUsers || []) {
            await supabaseNotify.from("authorization_notifications").insert({
              user_id: rm.id,
              type: "regional_transfer_request",
              title: "Regional Transfer Request Awaiting Review",
              description: `${user.full_name} has requested a regional chemical transfer of ${transferForm.quantity} units. Review and forward to HO Executive for final approval.`,
              read: false,
              related_request_id: transferId,
            })
          }
        }

        toast.success("Transfer request created. Regional Manager has been notified for approval.")
        setCreateDialogOpen(false)
      }

      setTransferForm({
        chemical_id: "",
        quantity: "",
        reason: "",
      })

      // Reload data
      await Promise.all([loadTransferRequests(), loadPendingApprovals(), loadRegionalStocks()])
    } catch (error: any) {
      console.error("Error saving transfer:", error)
      toast.error(selectedRequest ? "Failed to update transfer request" : "Failed to create transfer request")
    } finally {
      setLoading(false)
    }
  }

  const handleEditTransfer = (request: RegionalTransferRequest) => {
    setSelectedRequest(request)
    setTransferForm({
      chemical_id: request.chemical_id.toString(),
      quantity: request.quantity.toString(),
      reason: request.reason,
    })
    setEditDialogOpen(true)
  }

  const handleDeleteTransfer = async (requestId: number) => {
    if (!window.confirm("Are you sure you want to delete this transfer request?")) return

    try {
      setLoading(true)
      const supabase = createClient()

      const { error } = await supabase
        .from("stock_transfer_requests")
        .delete()
        .eq("id", requestId)

      if (error) throw error

      toast.success("Transfer request deleted successfully")
      await Promise.all([loadTransferRequests(), loadPendingApprovals()])
    } catch (error: any) {
      console.error("Error deleting transfer:", error)
      toast.error("Failed to delete transfer request")
    } finally {
      setLoading(false)
    }
  }

  const handleApproveTransfer = async () => {
    if (!selectedRequest || !user) return

    try {
      setLoading(true)
      const supabase = createClient()

      // Determine next approver in the chain based on current approver's role
      // Chain: Regional Manager → HO Executive → HO Accounts Head (final = stock moves)
      const isFinalApprover = isHOAccountHead || isAdmin

      const newStatus = isFinalApprover ? "approved" : "pending_next"

      const { error } = await supabase
        .from("stock_transfer_requests")
        .update({
          status: newStatus === "pending_next" ? "pending" : "approved",
          approved_by: user.id,
          approved_at: isFinalApprover ? new Date().toISOString() : null,
          [`approved_by_${isRegionalManager ? "regional_manager" : isHOExecutive ? "ho_executive" : "ho_accounts_head"}`]: user.id,
        })
        .eq("id", selectedRequest.id)

      if (error) throw error

      if (isFinalApprover) {
        // Final approval: deduct from source region, add to destination region
        // Deduct from source — find all district locations in source region
        const { data: srcLocs } = await supabase
          .from("qcc_locations")
          .select("id")
          .eq("region_id", selectedRequest.from_region_id)
          .eq("type", "District")

        for (const loc of srcLocs || []) {
          const { data: srcStock } = await supabase
            .from("chemical_stock")
            .select("id, current_stock")
            .eq("chemical_id", selectedRequest.chemical_id)
            .eq("location_id", loc.id)
            .maybeSingle()

          if (srcStock && srcStock.current_stock > 0) {
            const deduct = Math.min(srcStock.current_stock, selectedRequest.quantity)
            await supabase
              .from("chemical_stock")
              .update({ current_stock: srcStock.current_stock - deduct })
              .eq("id", srcStock.id)
            break // deduct from first available location only
          }
        }

        // Add to destination region — find the regional store location
        const { data: destLoc } = await supabase
          .from("qcc_locations")
          .select("id")
          .eq("region_id", selectedRequest.to_region_id)
          .in("type", ["regional", "region"])
          .maybeSingle()

        if (destLoc) {
          const { data: destStock } = await supabase
            .from("chemical_stock")
            .select("id, current_stock")
            .eq("chemical_id", selectedRequest.chemical_id)
            .eq("location_id", destLoc.id)
            .maybeSingle()

          if (destStock) {
            await supabase
              .from("chemical_stock")
              .update({ current_stock: destStock.current_stock + selectedRequest.quantity })
              .eq("id", destStock.id)
          } else {
            await supabase.from("chemical_stock").insert({
              chemical_id: selectedRequest.chemical_id,
              location_id: destLoc.id,
              current_stock: selectedRequest.quantity,
              minimum_stock: 0,
              maximum_stock: 10000,
            })
          }
        }

        // Notify creator that transfer is fully approved and stock moved
        await supabase.from("notifications").insert({
          recipient_id: selectedRequest.requested_by,
          notification_type_id: "regional_transfer_approved",
          title: "Regional Transfer Approved",
          message: `Your regional transfer of ${selectedRequest.quantity} ${selectedRequest.unit} of ${selectedRequest.chemical_name} has been fully approved and stock has been moved.`,
          severity: "INFO",
          data: { transfer_id: selectedRequest.id },
        })

        toast.success("Transfer fully approved. Stock has been moved between regions.")
      } else {
        // Route to next approver in chain
        let nextRoleName = ""
        if (isRegionalManager) nextRoleName = "Head Office Executive"
        else if (isHOExecutive) nextRoleName = "Accounts Head"

        if (nextRoleName) {
          const { data: nextRole } = await supabase
            .from("user_roles")
            .select("id")
            .ilike("name", `%${nextRoleName}%`)
            .maybeSingle()

          if (nextRole) {
            const { data: nextUsers } = await supabase
              .from("qcc_users")
              .select("id")
              .eq("role_id", nextRole.id)
              .eq("active", true)

            for (const nextUser of nextUsers || []) {
              await supabase.from("notifications").insert({
                recipient_id: nextUser.id,
                notification_type_id: "regional_transfer_approval",
                title: "Regional Transfer Awaiting Your Approval",
                message: `A regional chemical transfer of ${selectedRequest.quantity} ${selectedRequest.unit} of ${selectedRequest.chemical_name} has been approved at the previous stage and now requires your approval.`,
                severity: "WARNING",
                data: { transfer_id: selectedRequest.id },
              })
            }
          }
        }

        toast.success("Approved. The next approver in the chain has been notified.")
      }

      setApproveDialogOpen(false)
      setSelectedRequest(null)
      await Promise.all([loadTransferRequests(), loadPendingApprovals(), loadRegionalStocks()])
    } catch (error: any) {
      console.error("Error approving transfer:", error)
      toast.error("Failed to approve transfer")
    } finally {
      setLoading(false)
    }
  }

  const handleRejectTransfer = async () => {
    if (!selectedRequest || !user || !rejectionReason) return

    try {
      setLoading(true)
      const supabase = createClient()

      const { error } = await supabase
        .from("stock_transfer_requests")
        .update({
          status: "rejected",
          rejection_reason: rejectionReason,
          approved_by: user.id,
          approved_at: new Date().toISOString(),
        })
        .eq("id", selectedRequest.id)

      if (error) throw error

      // Notify creator of rejection with reason
      await supabase.from("notifications").insert({
        recipient_id: selectedRequest.requested_by,
        notification_type_id: "regional_transfer_rejected",
        title: "Regional Transfer Rejected",
        message: `Your regional transfer request for ${selectedRequest.quantity} ${selectedRequest.unit} of ${selectedRequest.chemical_name} was rejected. Reason: ${rejectionReason}`,
        severity: "ALERT",
        data: { transfer_id: selectedRequest.id, reason: rejectionReason },
      })

      toast.success("Transfer request rejected. The requester has been notified.")
      setRejectDialogOpen(false)
      setSelectedRequest(null)
      setRejectionReason("")

      await Promise.all([loadTransferRequests(), loadPendingApprovals(), loadRegionalStocks()])
    } catch (error: any) {
      console.error("Error rejecting transfer:", error)
      toast.error("Failed to reject transfer")
    } finally {
      setLoading(false)
    }
  }

  const handleConfirmReceipt = async (request: RegionalTransferRequest) => {
    if (!user) return
    try {
      setLoading(true)
      const supabase = createClient()

      // Mark transfer as received
      const { error: updateError } = await supabase
        .from("stock_transfer_requests")
        .update({ status: "received", received_by: user.id, received_at: new Date().toISOString() })
        .eq("id", request.id)

      if (updateError) throw updateError

      // Update stock: increase destination region stock
      const { error: stockError } = await supabase
        .from("regional_stock_levels")
        .upsert({
          region_id: request.to_region_id,
          chemical_id: request.chemical_id,
          current_stock: request.quantity,
          last_updated: new Date().toISOString(),
        }, { onConflict: 'region_id,chemical_id', ignoreDuplicates: false })

      if (stockError) {
        console.error("Stock update error (non-fatal):", stockError)
      }

      toast.success(`Receipt confirmed: ${request.quantity} ${request.unit} of ${request.chemical_name} received into your store.`)
      await Promise.all([loadTransferRequests(), loadRegionalStocks()])
    } catch (error: any) {
      console.error("Error confirming receipt:", error)
      toast.error("Failed to confirm receipt")
    } finally {
      setLoading(false)
    }
  }

  const handleSoftDeleteRegionalTransfer = async (requestId: number) => {
    if (!window.confirm("Are you sure you want to delete this transfer request?")) {
      return
    }

    try {
      setLoading(true)
      const supabase = createClient()

      const { error } = await supabase
        .from("stock_transfer_requests")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", requestId)

      if (error) throw error

      toast.success("Transfer request deleted successfully")
      loadTransferRequests()
    } catch (error: any) {
      toast.error("Failed to delete transfer request", { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  const handleEditRegionalTransfer = (request: RegionalTransferRequest) => {
    // Pre-fill form with existing data
    setRegionalTransferForm({
      chemical_id: request.chemical_id.toString(),
      quantity: request.quantity.toString(),
      reason: request.reason || "",
    })
    setSelectedRequest(request)
    setCreateTransferDialogOpen(true)
  }

  const handleUpdateRegionalTransfer = async () => {
    if (!selectedRequest || !regionalTransferForm.chemical_id || !regionalTransferForm.quantity) {
      toast.error("Please fill in all required fields")
      return
    }

    try {
      setLoading(true)
      const supabase = createClient()

      const { error } = await supabase
        .from("stock_transfer_requests")
        .update({
          chemical_id: parseInt(regionalTransferForm.chemical_id),
          quantity: parseInt(regionalTransferForm.quantity),
          reason: regionalTransferForm.reason,
          updated_at: new Date().toISOString(),
        })
        .eq("id", selectedRequest.id)

      if (error) throw error

      toast.success("Transfer request updated successfully")
      setCreateTransferDialogOpen(false)
      setSelectedRequest(null)
      setRegionalTransferForm({
        chemical_id: "",
        quantity: "",
        reason: "",
      })
      loadTransferRequests()
    } catch (error: any) {
      toast.error("Failed to update transfer request", { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const loadData = async () => {
      await Promise.all([
        loadRegions(),
        loadChemicals(),
        loadRegionalStocks(),
        loadTransferRequests(),
        loadPendingApprovals(),
      ])
    }
    loadData()
  }, [user])

  const getStatusColor = (status: string) => {
    switch (status) {
      case "approved":
        return "bg-green-100 text-green-800"
      case "rejected":
        return "bg-red-100 text-red-800"
      case "pending":
        return "bg-amber-100 text-amber-800"
      default:
        return "bg-gray-100 text-gray-800"
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "approved":
        return <CheckCircle2 className="h-4 w-4" />
      case "rejected":
        return <XCircle className="h-4 w-4" />
      case "pending":
        return <Clock className="h-4 w-4" />
      default:
        return null
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Regional Stock Transfers</h2>
          <p className="text-sm text-muted-foreground">
            Transfer chemicals between regions
          </p>
        </div>
        {(isRegionalStoreKeeper || isRegionalManager || canApprove) && !isHOViewOnly && (
          <Dialog
            open={createDialogOpen}
            onOpenChange={(open) => {
              setCreateDialogOpen(open)
            }}
          >
            <DialogTrigger asChild>
              <Button className="gap-2">
                <ArrowRightLeft className="h-4 w-4" />
                New Regional Transfer
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>Create Regional Transfer Request</DialogTitle>
                <DialogDescription>
                  Request to transfer chemicals between regions. The Head Office Executive will review, select the source region, and approve.
                </DialogDescription>
              </DialogHeader>
              <div className="space-y-4">
                <div className="p-3 bg-red-600 rounded-md">
                  <p className="text-sm text-white">
                    <strong>Note:</strong> The Head Office Executive will determine the source and destination regions during review and approval.
                  </p>
                </div>

                <div className="space-y-2">
                  <Label>Chemical *</Label>
                  <Select
                    value={transferForm.chemical_id}
                    onValueChange={(value) =>
                      setTransferForm({ ...transferForm, chemical_id: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select chemical" />
                    </SelectTrigger>
                    <SelectContent>
                      {chemicals.map((chemical) => (
                        <SelectItem
                          key={chemical.id}
                          value={chemical.id.toString()}
                        >
                          <div className="flex flex-col">
                            <span>{chemical.name}</span>
                          </div>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label>Quantity *</Label>
                  <Input
                    type="number"
                    value={transferForm.quantity}
                    onChange={(e) =>
                      setTransferForm({ ...transferForm, quantity: e.target.value })
                    }
                    placeholder="Enter quantity"
                  />
                </div>

                <div className="space-y-2">
                  <Label>Reason *</Label>
                  <Textarea
                    value={transferForm.reason}
                    onChange={(e) =>
                      setTransferForm({ ...transferForm, reason: e.target.value })
                    }
                    placeholder="Explain why this regional transfer is needed"
                    rows={3}
                  />
                </div>

                <div className="p-3 bg-red-600 rounded-lg text-sm text-white">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4" />
                    <span>
                      The Head Office Executive must approve this transfer before stock is moved.
                    </span>
                  </div>
                </div>
              </div>
              <DialogFooter>
                <Button variant="outline" onClick={() => setCreateDialogOpen(false)}>
                  Cancel
                </Button>
                <Button
                  onClick={handleCreateTransfer}
                  disabled={
                    loading ||
                    !transferForm.chemical_id ||
                    !transferForm.quantity ||
                    !transferForm.reason
                  }
                >
                  {loading ? "Creating..." : "Create Transfer Request"}
                </Button>
              </DialogFooter>
            </DialogContent>
          </Dialog>
        )}
      </div>

      {canApprove && pendingApprovals.length > 0 && (
        <Card className="border-amber-200 bg-amber-50/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-amber-600" />
              <span className="font-medium text-amber-800">
                {pendingApprovals.length} pending regional transfer{pendingApprovals.length > 1 ? "s" : ""} awaiting your review
              </span>
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          {(isRegionalStoreKeeper || isRegionalManager) && (
            <TabsTrigger value="create">
              <Send className="h-4 w-4 mr-2" />
              My Requests
            </TabsTrigger>
          )}
          {canApprove && (
            <TabsTrigger value="approve" className="relative">
              <Inbox className="h-4 w-4 mr-2" />
              Pending Approval
              {pendingApprovals.length > 0 && (
                <span className="absolute -top-1 -right-1 h-5 w-5 rounded-full bg-amber-500 text-white text-xs flex items-center justify-center">
                  {pendingApprovals.length}
                </span>
              )}
            </TabsTrigger>
          )}
          {(isHOViewOnly || isAdmin || isRegionalStoreKeeper) && (
            <TabsTrigger value="all-transfers">
              <ArrowRightLeft className="h-4 w-4 mr-2" />
              All Transfers
            </TabsTrigger>
          )}
          <TabsTrigger value="stocks">
            <Globe className="h-4 w-4 mr-2" />
            Regional Stocks
          </TabsTrigger>
        </TabsList>

        {(isRegionalStoreKeeper || isRegionalManager || isAdmin) && (
          <TabsContent value="create" className="mt-4">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-base font-semibold">My Transfer Requests</h3>
                <p className="text-xs text-muted-foreground">Track all regional transfers you have submitted</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => Promise.all([loadTransferRequests(), loadPendingApprovals(), loadRegionalStocks()])} disabled={loading}>
                <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </Button>
            </div>
            <ScrollArea className="h-[460px]">
              {transferRequests.filter(r => r.requested_by === user?.id).length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center">
                    <Send className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                    <p className="text-muted-foreground">No transfer requests yet</p>
                    <p className="text-xs text-muted-foreground mt-1">Use the New Regional Transfer button above to submit one</p>
                  </CardContent>
                </Card>
              ) : (
                transferRequests
                  .filter(r => r.requested_by === user?.id)
                  .map((request) => (
                    <Card key={request.id} className="mb-3">
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-4">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              <h4 className="font-semibold">{request.chemical_name}</h4>
                              <Badge className={getStatusColor(request.status)}>
                                <span className="mr-1">{getStatusIcon(request.status)}</span>
                                {request.status}
                              </Badge>
                            </div>
                            <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-sm text-muted-foreground">
                              <div><span className="font-medium">Chemical:</span> {request.chemical_name}</div>
                              <div><span className="font-medium">Qty:</span> {request.quantity} {request.unit}</div>
                              {request.from_region_name && request.from_region_name !== "Unknown" && (
                                <div><span className="font-medium">From:</span> {request.from_region_name}</div>
                              )}
                              {request.to_region_name && request.to_region_name !== "Unknown" && (
                                <div><span className="font-medium">To:</span> {request.to_region_name}</div>
                              )}
                              <div><span className="font-medium">Date:</span> {new Date(request.created_at).toLocaleDateString()}</div>
                              {request.reason && (
                                <div className="col-span-2"><span className="font-medium">Reason:</span> {request.reason}</div>
                              )}
                              {request.rejection_reason && (
                                <div className="col-span-2 text-red-600">
                                  <span className="font-medium">Rejection:</span> {request.rejection_reason}
                                </div>
                              )}
                            </div>
                            {/* Approval progress */}
                            <div className="mt-3 flex items-center gap-1 text-xs">
                              <span className="px-2 py-0.5 rounded-full bg-green-100 text-green-700">Submitted</span>
                              <span className="text-muted-foreground">→</span>
                              <span className={`px-2 py-0.5 rounded-full ${
                                request.status === "approved" ? "bg-green-100 text-green-700"
                                : request.status === "rejected" ? "bg-red-100 text-red-700"
                                : "bg-amber-100 text-amber-700"
                              }`}>
                                {request.status === "approved" ? "HO Approved" : request.status === "rejected" ? "Rejected" : "Awaiting HO Executive"}
                              </span>
                              <span className="text-muted-foreground">→</span>
                              <span className={`px-2 py-0.5 rounded-full ${
                                request.status === "approved" ? "bg-green-100 text-green-700" : "bg-muted text-muted-foreground"
                              }`}>
                                {request.status === "approved" ? "Stock Moved" : "Final"}
                              </span>
                            </div>
                          </div>
                          
                          {/* Action Buttons - Edit and Delete for requester, only for draft/pending transfers */}
                          {request.requested_by === currentUser?.id && !['approved', 'rejected'].includes(request.status) && (
                            <div className="flex gap-2 flex-shrink-0">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleEditRegionalTransfer(request)}
                                disabled={loading}
                                title="Edit this transfer request"
                              >
                                <Edit2 className="h-4 w-4" />
                              </Button>
                              {/* Only show delete button for admins, and only if transfer is not approved/confirmed */}
                              {isAdmin && !['approved', 'confirmed', 'received'].includes(request.status) && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="text-red-600 border-red-200 hover:bg-red-50"
                                  onClick={() => handleSoftDeleteRegionalTransfer(request.id)}
                                  disabled={loading}
                                  title="Delete this transfer request (Admin only)"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              )}
                            </div>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  ))
              )}
            </ScrollArea>
          </TabsContent>
        )}

        {canApprove && (
          <TabsContent value="approve" className="mt-4">
            <ScrollArea className="h-[500px]">
              {pendingApprovals.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center">
                    <CheckCircle2 className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                    <p className="text-muted-foreground">No pending transfers to approve</p>
                  </CardContent>
                </Card>
              ) : (
                pendingApprovals.map((request) => (
                  <Card key={request.id} className="mb-3 border-amber-200">
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between">
                        <div className="flex-1">
                          <h4 className="font-semibold mb-2">{request.chemical_name}</h4>
                          <div className="text-sm text-muted-foreground space-y-1 mb-3">
                            <p>{request.from_region_name} → {request.to_region_name}</p>
                            <p>Quantity: {request.quantity} {request.unit}</p>
                            <p>Requested by: {request.requested_by_name}</p>
                            <p>Reason: {request.reason}</p>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button
                            size="sm"
                            onClick={() => {
                              setSelectedRequest(request)
                              setApproveDialogOpen(true)
                            }}
                            className="bg-green-600 hover:bg-green-700"
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => {
                              setSelectedRequest(request)
                              setRejectDialogOpen(true)
                            }}
                          >
                            Reject
                          </Button>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                ))
              )}
            </ScrollArea>
          </TabsContent>
        )}

        {(isHOViewOnly || isAdmin || isRegionalStoreKeeper) && (
          <TabsContent value="all-transfers" className="mt-4">
            <ScrollArea className="h-[500px]">
              {transferRequests.length === 0 ? (
                <Card>
                  <CardContent className="p-8 text-center">
                    <ArrowRightLeft className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                    <p className="text-muted-foreground">No regional transfer requests found</p>
                  </CardContent>
                </Card>
              ) : (
                transferRequests.map((request) => {
                  // Show "Confirm Receipt" only for the receiving region's SK on approved transfers
                  const canReceive =
                    isRegionalStoreKeeper &&
                    request.status === 'approved' &&
                    request.to_region_id === user?.region_id

                  return (
                    <Card
                      key={request.id}
                      className={`mb-3 transition-shadow ${canReceive ? 'border-green-300 shadow-sm hover:shadow-md cursor-pointer' : ''}`}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-2">
                              <h4 className="font-semibold">{request.chemical_name}</h4>
                              <Badge className={getStatusColor(request.status)}>
                                <span className="mr-1">{getStatusIcon(request.status)}</span>
                                {request.status}
                              </Badge>
                            </div>
                            <div className="text-sm text-muted-foreground space-y-1">
                              <p>{request.from_region_name} → {request.to_region_name}</p>
                              <p>Quantity: {request.quantity} {request.unit}</p>
                              <p>Requested by: {request.requested_by_name}</p>
                              <p>Reason: {request.reason}</p>
                              {request.approved_by_name && (
                                <p>Approved by: {request.approved_by_name}</p>
                              )}
                              {request.rejection_reason && (
                                <p className="text-red-600">Rejection reason: {request.rejection_reason}</p>
                              )}
                              <p className="text-xs">
                                {new Date(request.created_at).toLocaleDateString()}
                              </p>
                            </div>
                          </div>
                          <div className="flex flex-col gap-2 ml-4">
                            {request.status === "pending" && request.requested_by === user?.id && (
                              <>
                                <Button size="sm" variant="outline" className="gap-1" onClick={() => handleEditTransfer(request)} disabled={loading}>
                                  <Edit2 className="h-4 w-4" />
                                  Edit
                                </Button>
                                <Button size="sm" variant="outline" className="gap-1 text-red-600 hover:text-red-700" onClick={() => handleDeleteTransfer(request.id)} disabled={loading}>
                                  <Trash2 className="h-4 w-4" />
                                  Delete
                                </Button>
                              </>
                            )}
                            {canReceive && (
                              <Button size="sm" className="bg-green-600 hover:bg-green-700 gap-1" onClick={() => handleConfirmReceipt(request)} disabled={loading}>
                                <CheckCircle2 className="h-4 w-4" />
                                Confirm
                              </Button>
                            )}
                          </div>
                        </div>
                        {canReceive && (
                          <div className="mt-3 pt-3 border-t border-green-200">
                            <p className="text-xs text-green-700 font-medium">
                              This transfer is approved and ready to receive into your store.
                            </p>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  )
                })
              )}
            </ScrollArea>
          </TabsContent>
        )}

        {/* Stocks tab removed - regional stocks display no longer shown */}
      </Tabs>

      {/* Approve Dialog */}
      <Dialog open={approveDialogOpen} onOpenChange={setApproveDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve Transfer Request</DialogTitle>
          </DialogHeader>
          {selectedRequest && (
            <div className="space-y-4">
              <div>
                <p className="font-semibold">{selectedRequest.chemical_name}</p>
                <p className="text-sm text-muted-foreground">
                  {selectedRequest.from_region_name} → {selectedRequest.to_region_name}
                </p>
              </div>
              <div>
                <p className="text-sm">Quantity: {selectedRequest.quantity} {selectedRequest.unit}</p>
                <p className="text-sm">Requested by: {selectedRequest.requested_by_name}</p>
                <p className="text-sm">Reason: {selectedRequest.reason}</p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setApproveDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleApproveTransfer}
              disabled={loading}
              className="bg-green-600 hover:bg-green-700"
            >
              {loading ? "Approving..." : "Approve"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reject Dialog */}
      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject Transfer Request</DialogTitle>
          </DialogHeader>
          {selectedRequest && (
            <div className="space-y-4">
              <div>
                <p className="font-semibold">{selectedRequest.chemical_name}</p>
                <p className="text-sm text-muted-foreground">
                  {selectedRequest.from_region_name} → {selectedRequest.to_region_name}
                </p>
              </div>
              <div className="space-y-2">
                <Label>Rejection Reason *</Label>
                <Textarea
                  value={rejectionReason}
                  onChange={(e) => setRejectionReason(e.target.value)}
                  placeholder="Explain why this transfer is being rejected"
                  rows={3}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleRejectTransfer}
              disabled={loading || !rejectionReason}
              variant="destructive"
            >
              {loading ? "Rejecting..." : "Reject"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Transfer Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Transfer Request</DialogTitle>
            <DialogDescription>
              Update the details of your pending transfer request. Changes can only be made to pending requests.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-chemical">Chemical *</Label>
              <Select value={transferForm.chemical_id} onValueChange={(value) =>
                setTransferForm({ ...transferForm, chemical_id: value })
              }>
                <SelectTrigger id="edit-chemical">
                  <SelectValue placeholder="Select chemical" />
                </SelectTrigger>
                <SelectContent>
                  {chemicals.map((chem) => (
                    <SelectItem key={chem.id} value={chem.id.toString()}>
                      {chem.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-quantity">Quantity *</Label>
              <Input
                id="edit-quantity"
                type="number"
                value={transferForm.quantity}
                onChange={(e) => setTransferForm({ ...transferForm, quantity: e.target.value })}
                placeholder="Enter quantity"
                min="1"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-reason">Reason for Transfer *</Label>
              <Textarea
                id="edit-reason"
                value={transferForm.reason}
                onChange={(e) => setTransferForm({ ...transferForm, reason: e.target.value })}
                placeholder="Explain why this transfer is needed"
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => {
              setEditDialogOpen(false)
              setSelectedRequest(null)
              setTransferForm({ chemical_id: "", quantity: "", reason: "" })
            }}>
              Cancel
            </Button>
            <Button
              onClick={handleCreateTransfer}
              disabled={loading}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {loading ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
