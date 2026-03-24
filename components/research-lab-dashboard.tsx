"use client"

import { useState } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Beaker,
  Calendar,
  Clock,
  FileText,
  CheckCircle2,
  AlertCircle,
  Eye,
  Download,
  Plus,
  Search,
  Filter,
  TrendingUp,
  Edit,
} from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { getResearchLabAllocations, getChemicalUsageHistory } from "@/lib/crud-operations"
import { usePermissions } from "@/lib/permissions"
import useSWR from "swr"

interface Allocation {
  id: number
  chemical_id: number
  quantity: number
  status: string
  allocated_at: string
  chemicals: {
    name: string
    measurement_unit: string
    safety_notes: string
  }
  qcc_users: {
    full_name: string
  }
}

interface UsageEntry {
  id: number
  quantity_used: number
  usage_purpose: string
  usage_date: string
  approval_status: string
  qcc_users: {
    full_name: string
  }
}

export function ResearchLabDashboard() {
  const { user, canAccessResearchLabDashboard } = usePermissions()
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedAllocation, setSelectedAllocation] = useState<number | null>(null)
  const [activeTab, setActiveTab] = useState("allocated")
  const [logUsageDialog, setLogUsageDialog] = useState(false)
  const [editUsageDialog, setEditUsageDialog] = useState(false)
  const [editingUsageEntry, setEditingUsageEntry] = useState<UsageEntry | null>(null)
  const [logForm, setLogForm] = useState({
    allocation_id: null as number | null,
    quantity_used: "",
    purpose: "",
    date_used: new Date().toISOString().split("T")[0],
    notes: "",
  })
  const [savingLog, setSavingLog] = useState(false)
  const [availableStock, setAvailableStock] = useState(0)

  const { data: allocations = [] } = useSWR(
    user ? ["research-allocations", user.id] : null,
    async () => {
      if (!user) return []
      const result = await getResearchLabAllocations(user.id)
      return result.success ? result.data : []
    },
    { revalidateOnFocus: false, dedupingInterval: 60000 }
  )

  const { data: usageHistory = [], mutate: revalidateUsage } = useSWR(
    selectedAllocation ? ["usage-history", selectedAllocation] : null,
    async () => {
      if (!selectedAllocation) return []
      const result = await getChemicalUsageHistory(selectedAllocation)
      return result.success ? result.data : []
    },
    { revalidateOnFocus: false, dedupingInterval: 30000 }
  )

  const handleLogUsage = async () => {
    if (!logForm.allocation_id || !logForm.quantity_used || !logForm.purpose) {
      toast.error("Please select a chemical, enter quantity used, and specify purpose.")
      return
    }

    const quantityUsed = parseFloat(logForm.quantity_used)
    if (quantityUsed <= 0 || quantityUsed > availableStock) {
      toast.error(`Quantity must be between 0 and ${availableStock}.`)
      return
    }

    setSavingLog(true)
    try {
      const supabase = createClient()
      
      // 1. Log the usage
      const { error: logError } = await supabase.from("chemical_usage_log").insert([{
        chemical_allocation_id: logForm.allocation_id,
        used_by_user_id: user?.id,
        quantity_used: quantityUsed,
        usage_purpose: logForm.purpose,
        usage_date: new Date(logForm.date_used).toISOString(),
        approval_notes: logForm.notes,
        approval_status: "pending_approval",
      }])
      if (logError) throw logError

      // 2. Get the allocation to find the chemical_id and location_id
      const allocation = allocations.find((a: Allocation) => a.id === logForm.allocation_id)
      if (!allocation) throw new Error("Allocation not found")

      // 3. Get current stock for this chemical at this location
      const { data: stockData, error: stockError } = await supabase
        .from("chemical_stock")
        .select("id, current_stock")
        .eq("chemical_id", allocation.chemical_id)
        .eq("location_id", user?.location_id)
        .single()

      if (stockError) throw new Error("Stock record not found for this location")

      // 4. Deduct the quantity from stock
      const newStock = Math.max(0, (stockData.current_stock || 0) - quantityUsed)
      const { error: updateError } = await supabase
        .from("chemical_stock")
        .update({ current_stock: newStock, last_updated: new Date().toISOString() })
        .eq("id", stockData.id)

      if (updateError) throw updateError

      toast.success(`Usage logged successfully. Stock updated: ${stockData.current_stock} → ${newStock}`)
      setLogUsageDialog(false)
      setLogForm({
        allocation_id: null,
        quantity_used: "",
        purpose: "",
        date_used: new Date().toISOString().split("T")[0],
        notes: "",
      })
      setAvailableStock(0)
      revalidateUsage()
    } catch (err: any) {
      console.error("[v0] Error logging usage:", err)
      toast.error(err.message || "Failed to log usage.")
    } finally {
      setSavingLog(false)
    }
  }

  const handleAllocationSelect = async (allocationId: number) => {
    setLogForm({ ...logForm, allocation_id: parseInt(allocationId as any) })
    const allocation = allocations.find((a: Allocation) => a.id === parseInt(allocationId as any))
    if (!allocation) return

    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("chemical_stock")
        .select("current_stock")
        .eq("chemical_id", allocation.chemical_id)
        .eq("location_id", user?.location_id)
        .single()

      if (!error && data) {
        setAvailableStock(data.current_stock || 0)
      } else {
        setAvailableStock(0)
      }
    } catch (err) {
      setAvailableStock(0)
    }
  }

  const handleSaveEditUsage = async () => {
    if (!editingUsageEntry) return
    if (!logForm.quantity_used || !logForm.purpose) {
      toast.error("Please fill in all required fields.")
      return
    }
    setSavingLog(true)
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("chemical_usage_log")
        .update({
          quantity_used: parseFloat(logForm.quantity_used),
          usage_purpose: logForm.purpose,
          usage_date: new Date(logForm.date_used).toISOString(),
          approval_notes: logForm.notes,
        })
        .eq("id", editingUsageEntry.id)
      if (error) throw error
      toast.success("Usage record updated successfully.")
      setEditUsageDialog(false)
      setEditingUsageEntry(null)
      setLogForm({
        allocation_id: null,
        quantity_used: "",
        purpose: "",
        date_used: new Date().toISOString().split("T")[0],
        notes: "",
      })
      revalidateUsage()
    } catch (err: any) {
      toast.error(err.message || "Failed to update usage record.")
    } finally {
      setSavingLog(false)
    }
  }

  // Guard: show access-denied if no user or wrong role
  if (!user || !canAccessResearchLabDashboard()) {
    return (
      <div className="flex items-center justify-center p-8 text-muted-foreground">
        <p>You don&apos;t have permission to access the Research Lab Dashboard.</p>
      </div>
    )
  }

  const filteredAllocations = (allocations as Allocation[]).filter((alloc) =>
    alloc.chemicals?.name?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const pendingAllocations = filteredAllocations.filter((a) => a.status === "pending_approval")
  const approvedAllocations = filteredAllocations.filter((a) => a.status === "approved")

  const totalAllocated = (allocations as Allocation[]).reduce((sum, a) => sum + (a.quantity ?? 0), 0)
  const totalUsed = (usageHistory as UsageEntry[]).reduce((sum, u) => sum + (u.quantity_used ?? 0), 0)

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="border-b pb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-50 rounded-lg">
              <Beaker className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Chemical Tracking</h1>
              <p className="text-sm text-gray-500 mt-1">
                Manage and track your allocated chemicals
              </p>
            </div>
          </div>
          <Button
            className="bg-blue-600 hover:bg-blue-700"
            onClick={() => setLogUsageDialog(true)}
          >
            <Plus className="h-4 w-4 mr-2" />
            Log Usage
          </Button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card className="border border-gray-200">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600 font-medium">Total Allocated</p>
                <p className="text-3xl font-bold text-gray-900 mt-2">{totalAllocated}</p>
              </div>
              <div className="p-3 bg-blue-50 rounded-lg">
                <TrendingUp className="h-6 w-6 text-blue-600" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border border-gray-200">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600 font-medium">Pending Approval</p>
                <p className="text-3xl font-bold text-gray-900 mt-2">{pendingAllocations.length}</p>
              </div>
              <div className="p-3 bg-amber-50 rounded-lg">
                <Clock className="h-6 w-6 text-amber-600" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="border border-gray-200">
          <CardContent className="p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm text-gray-600 font-medium">Total Used</p>
                <p className="text-3xl font-bold text-gray-900 mt-2">{totalUsed}</p>
              </div>
              <div className="p-3 bg-green-50 rounded-lg">
                <CheckCircle2 className="h-6 w-6 text-green-600" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Search and Filter */}
      <div className="flex items-center gap-3">
        <div className="flex-1 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <Input
            placeholder="Search chemicals..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10 border-gray-200"
          />
        </div>
        <Button variant="outline" className="border-gray-200">
          <Filter className="h-4 w-4 mr-2" />
          Filter
        </Button>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="allocated">
            Allocated ({approvedAllocations.length})
          </TabsTrigger>
          <TabsTrigger value="pending">
            Pending ({pendingAllocations.length})
          </TabsTrigger>
          <TabsTrigger value="usage">Usage History</TabsTrigger>
        </TabsList>

        {/* Allocated Chemicals */}
        <TabsContent value="allocated" className="space-y-4 mt-6">
          {approvedAllocations.length === 0 ? (
            <Card className="border border-gray-200">
              <CardContent className="p-12 text-center">
                <Beaker className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-600 font-medium">No allocated chemicals yet</p>
                <p className="text-sm text-gray-500 mt-1">
                  Your supervisor will allocate chemicals here
                </p>
              </CardContent>
            </Card>
          ) : (
            approvedAllocations.map((allocation) => (
              <Card
                key={allocation.id}
                className={`border cursor-pointer transition-all ${
                  selectedAllocation === allocation.id
                    ? "border-blue-200 bg-blue-50"
                    : "border-gray-200 hover:border-gray-300"
                }`}
                onClick={() => setSelectedAllocation(allocation.id)}
              >
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-3">
                        <div className="p-2 bg-blue-100 rounded-lg">
                          <Beaker className="h-5 w-5 text-blue-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-gray-900">
                            {allocation.chemicals?.name}
                          </h3>
                          <p className="text-sm text-gray-500">
                            {allocation.chemicals?.measurement_unit}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-4 mt-4">
                        <div>
                          <p className="text-xs text-gray-500 font-medium">Quantity</p>
                          <p className="text-lg font-semibold text-gray-900 mt-1">
                            {allocation.quantity}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500 font-medium">Allocated</p>
                          <p className="text-sm text-gray-600 mt-1">
                            {new Date(allocation.allocated_at).toLocaleDateString()}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500 font-medium">Status</p>
                          <Badge className="mt-1 bg-green-100 text-green-800 border-green-200">
                            {allocation.status}
                          </Badge>
                        </div>
                      </div>

                      {allocation.chemicals?.safety_notes && (
                        <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-lg">
                          <p className="text-xs font-medium text-amber-900 flex items-center gap-2">
                            <AlertCircle className="h-3.5 w-3.5" />
                            Safety Notes
                          </p>
                          <p className="text-sm text-amber-800 mt-1">
                            {allocation.chemicals.safety_notes}
                          </p>
                        </div>
                      )}
                    </div>

                    <Button variant="ghost" size="sm">
                      <Eye className="h-4 w-4" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* Pending Approvals */}
        <TabsContent value="pending" className="space-y-4 mt-6">
          {pendingAllocations.length === 0 ? (
            <Card className="border border-gray-200">
              <CardContent className="p-12 text-center">
                <CheckCircle2 className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-600 font-medium">All allocations approved!</p>
                <p className="text-sm text-gray-500 mt-1">No pending approvals at this time</p>
              </CardContent>
            </Card>
          ) : (
            pendingAllocations.map((allocation) => (
              <Card key={allocation.id} className="border border-amber-200 bg-amber-50">
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <Clock className="h-5 w-5 text-amber-600" />
                        <h3 className="font-semibold text-gray-900">
                          {allocation.chemicals?.name}
                        </h3>
                      </div>
                      <p className="text-sm text-gray-600 mt-2">
                        Awaiting supervisor approval
                      </p>
                    </div>
                    <Badge className="bg-amber-100 text-amber-800 border-amber-300">Pending</Badge>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* Usage History */}
        <TabsContent value="usage" className="space-y-4 mt-6">
          {!selectedAllocation ? (
            <Card className="border border-gray-200">
              <CardContent className="p-12 text-center">
                <FileText className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-600 font-medium">
                  Select a chemical from the Allocated tab to view its usage history
                </p>
              </CardContent>
            </Card>
          ) : (usageHistory as UsageEntry[]).length === 0 ? (
            <Card className="border border-gray-200">
              <CardContent className="p-12 text-center">
                <FileText className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-600 font-medium">No usage records yet</p>
                <p className="text-sm text-gray-500 mt-1">
                  Click &quot;Log Usage&quot; to record chemical usage
                </p>
              </CardContent>
            </Card>
          ) : (
            (usageHistory as UsageEntry[]).map((entry) => (
              <Card key={entry.id} className="border border-gray-200">
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-3">
                        <div className="p-2 bg-blue-100 rounded-lg">
                          <Beaker className="h-5 w-5 text-blue-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-gray-900">
                            {entry.usage_purpose || "—"}
                          </h3>
                          <p className="text-sm text-gray-600">
                            {new Date(entry.usage_date).toLocaleDateString()}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-4 mt-4">
                        <div>
                          <p className="text-xs text-gray-500 font-medium">Qty Used</p>
                          <p className="text-lg font-semibold text-gray-900 mt-1">
                            {entry.quantity_used}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500 font-medium">Date</p>
                          <p className="text-sm text-gray-600 mt-1">
                            {new Date(entry.usage_date).toLocaleDateString()}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500 font-medium">Logged By</p>
                          <p className="text-sm text-gray-600 mt-1">
                            {entry.qcc_users?.full_name ?? "—"}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-gray-500 font-medium">Status</p>
                          <Badge
                            className={`mt-1 ${
                              entry.approval_status === "approved"
                                ? "bg-green-100 text-green-800 border-green-200"
                                : "bg-amber-100 text-amber-800 border-amber-200"
                            }`}
                          >
                            {entry.approval_status}
                          </Badge>
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-1 ml-4">
                      <Button
                        variant="ghost"
                        size="sm"
                        title="Edit usage record"
                        onClick={() => {
                          setEditingUsageEntry(entry)
                          setLogForm({
                            allocation_id: null,
                            quantity_used: String(entry.quantity_used),
                            purpose: entry.usage_purpose,
                            date_used: entry.usage_date?.split("T")[0] ?? new Date().toISOString().split("T")[0],
                            notes: "",
                          })
                          setEditUsageDialog(true)
                        }}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button variant="ghost" size="sm" title="Download">
                        <Download className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>

      {/* Log Usage Dialog - Professional */}
      <Dialog open={logUsageDialog} onOpenChange={(open) => {
        setLogUsageDialog(open)
        if (!open) {
          setLogForm({ allocation_id: null, quantity_used: "", purpose: "", date_used: new Date().toISOString().split("T")[0], notes: "" })
          setAvailableStock(0)
        }
      }}>
        <DialogContent className="sm:max-w-[600px] bg-gradient-to-br from-slate-50 to-white">
          <DialogHeader className="border-b pb-4">
            <DialogTitle className="text-2xl font-bold text-gray-900">Log Chemical Usage</DialogTitle>
            <DialogDescription className="text-gray-600 mt-2">
              Record how chemicals from your allocation were used in laboratory tasks
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-5 py-6">
            {/* Chemical Allocation Dropdown */}
            <div className="space-y-2">
              <Label htmlFor="allocation" className="font-semibold text-gray-700">Select Chemical *</Label>
              <Select value={logForm.allocation_id?.toString() || ""} onValueChange={handleAllocationSelect}>
                <SelectTrigger id="allocation" className="border-gray-300 bg-white">
                  <SelectValue placeholder="Choose an allocated chemical..." />
                </SelectTrigger>
                <SelectContent>
                  {(allocations as Allocation[]).map((alloc) => (
                    <SelectItem key={alloc.id} value={alloc.id.toString()}>
                      {alloc.chemicals?.name} ({alloc.chemicals?.measurement_unit})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {availableStock > 0 && (
                <p className="text-sm text-blue-600 font-medium">Available stock: {availableStock} {allocations.find((a: Allocation) => a.id === logForm.allocation_id)?.chemicals?.measurement_unit}</p>
              )}
            </div>

            {/* Quantity Used */}
            <div className="space-y-2">
              <Label htmlFor="quantity" className="font-semibold text-gray-700">Quantity Used * <span className="text-red-500">({availableStock > 0 ? `max ${availableStock}` : "N/A"})</span></Label>
              <Input
                id="quantity"
                type="number"
                min="0"
                max={availableStock}
                step="0.01"
                value={logForm.quantity_used}
                onChange={(e) => setLogForm({ ...logForm, quantity_used: e.target.value })}
                placeholder="Enter quantity used"
                className="border-gray-300"
              />
              {logForm.quantity_used && parseFloat(logForm.quantity_used) > availableStock && (
                <p className="text-sm text-red-600">Exceeds available stock</p>
              )}
            </div>

            {/* Purpose */}
            <div className="space-y-2">
              <Label htmlFor="purpose" className="font-semibold text-gray-700">Purpose of Use *</Label>
              <Input
                id="purpose"
                value={logForm.purpose}
                onChange={(e) => setLogForm({ ...logForm, purpose: e.target.value })}
                placeholder="e.g. Calibration, Testing, Analysis"
                className="border-gray-300"
              />
            </div>

            {/* Date Used */}
            <div className="space-y-2">
              <Label htmlFor="date" className="font-semibold text-gray-700">Date Used *</Label>
              <Input
                id="date"
                type="date"
                value={logForm.date_used}
                onChange={(e) => setLogForm({ ...logForm, date_used: e.target.value })}
                className="border-gray-300"
              />
            </div>

            {/* Notes */}
            <div className="space-y-2">
              <Label htmlFor="notes" className="font-semibold text-gray-700">Additional Notes</Label>
              <Textarea
                id="notes"
                value={logForm.notes}
                onChange={(e) => setLogForm({ ...logForm, notes: e.target.value })}
                placeholder="Observations, results, or additional context..."
                rows={3}
                className="border-gray-300 resize-none"
              />
            </div>

            {/* Info Box */}
            <div className="bg-blue-50 border border-blue-200 rounded-lg p-4 text-sm text-blue-800">
              <p className="font-semibold mb-1">How this works:</p>
              <ul className="list-disc list-inside space-y-1">
                <li>Select the chemical from your allocation</li>
                <li>Enter the quantity used (limited to available stock)</li>
                <li>The stock will be automatically updated</li>
                <li>Your supervisor will review and approve the usage</li>
              </ul>
            </div>
          </div>
          <DialogFooter className="border-t pt-4">
            <Button variant="outline" onClick={() => { setLogUsageDialog(false); setAvailableStock(0) }}>
              Cancel
            </Button>
            <Button
              onClick={handleLogUsage}
              disabled={savingLog || !logForm.allocation_id || !logForm.quantity_used || !logForm.purpose || parseFloat(logForm.quantity_used) > availableStock}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {savingLog ? "Logging..." : "Log Usage & Update Stock"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Usage Dialog */}
      <Dialog
        open={editUsageDialog}
        onOpenChange={(open) => {
          setEditUsageDialog(open)
          if (!open) setEditingUsageEntry(null)
        }}
      >
        <DialogContent className="sm:max-w-[600px] bg-gradient-to-br from-slate-50 to-white">
          <DialogHeader className="border-b pb-4">
            <DialogTitle className="text-2xl font-bold text-gray-900">Edit Usage Record</DialogTitle>
            <DialogDescription className="text-gray-600 mt-2">
              Correct the details of this usage entry
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-5 py-6">
            {/* Purpose */}
            <div className="space-y-2">
              <Label htmlFor="edit-purpose" className="font-semibold text-gray-700">Purpose of Use *</Label>
              <Input
                id="edit-purpose"
                value={logForm.purpose}
                onChange={(e) => setLogForm({ ...logForm, purpose: e.target.value })}
                placeholder="e.g. Calibration, Testing, Analysis"
                className="border-gray-300"
              />
            </div>

            {/* Quantity Used */}
            <div className="space-y-2">
              <Label htmlFor="edit-quantity" className="font-semibold text-gray-700">Quantity Used *</Label>
              <Input
                id="edit-quantity"
                type="number"
                step="0.01"
                min="0"
                value={logForm.quantity_used}
                onChange={(e) => setLogForm({ ...logForm, quantity_used: e.target.value })}
                placeholder="0.00"
                className="border-gray-300"
              />
            </div>

            {/* Date Used */}
            <div className="space-y-2">
              <Label htmlFor="edit-date" className="font-semibold text-gray-700">Date Used *</Label>
              <Input
                id="edit-date"
                type="date"
                value={logForm.date_used}
                onChange={(e) => setLogForm({ ...logForm, date_used: e.target.value })}
                className="border-gray-300"
              />
            </div>

            {/* Notes */}
            <div className="space-y-2">
              <Label htmlFor="edit-notes" className="font-semibold text-gray-700">Additional Notes</Label>
              <Textarea
                id="edit-notes"
                value={logForm.notes}
                onChange={(e) => setLogForm({ ...logForm, notes: e.target.value })}
                placeholder="Observations or corrections..."
                rows={3}
                className="border-gray-300 resize-none"
              />
            </div>
          </div>
          <DialogFooter className="border-t pt-4">
            <Button
              variant="outline"
              onClick={() => {
                setEditUsageDialog(false)
                setEditingUsageEntry(null)
                setLogForm({
                  allocation_id: null,
                  quantity_used: "",
                  purpose: "",
                  date_used: new Date().toISOString().split("T")[0],
                  notes: "",
                })
              }}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveEditUsage}
              disabled={savingLog || !logForm.quantity_used || !logForm.purpose}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {savingLog ? "Saving..." : "Save Changes"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
