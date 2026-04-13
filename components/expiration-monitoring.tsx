"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { AlertTriangle, Calendar, Clock, Search, Filter, Download, Package, Edit2, Loader2 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { formatCurrency } from "@/lib/utils/currency"
import { usePermissions } from "@/lib/permissions"
import { useAuth } from "@/lib/auth"
import { usePagination } from "@/lib/hooks/use-pagination"
import { PaginationControls } from "@/components/ui/pagination-controls"
import { showErrorToast, showSuccessToast } from "@/lib/toast-notifications"

interface ExpiringChemical {
  id: number
  chemical_id: number
  chemicals: { name: string; measurement_unit: string }
  suppliers: { name: string }
  qcc_locations: { name: string }
  batch_number: string
  number_of_units: number
  unit_weight: number
  total_weight: number
  unit_price: number
  total_cost: number
  expiry_date: string
  receipt_date: string
  received_by: number
  qcc_users: { full_name: string }
  notes: string
  days_until_expiry: number
  is_expired: boolean
  remaining_units: number
  remaining_value: number
}

interface ExpirationStats {
  expiredCount: number
  expiring7Days: number
  expiring30Days: number
  expiring90Days: number
  totalValue: number
}

export function ExpirationMonitoring() {
  const { dataFilter } = usePermissions()
  const { user } = useAuth()
  const [expiringChemicals, setExpiringChemicals] = useState<ExpiringChemical[]>([])
  const [filteredChemicals, setFilteredChemicals] = useState<ExpiringChemical[]>([])
  const [stats, setStats] = useState<ExpirationStats>({
    expiredCount: 0,
    expiring7Days: 0,
    expiring30Days: 0,
    expiring90Days: 0,
    totalValue: 0,
  })
  const [searchTerm, setSearchTerm] = useState("")
  const [filterPeriod, setFilterPeriod] = useState("all")
  const [loading, setLoading] = useState(true)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [editData, setEditData] = useState<Partial<ExpiringChemical> | null>(null)
  const [savingEdit, setSavingEdit] = useState(false)

  const expiryPagination = usePagination(filteredChemicals, { defaultPageSize: 10 })

  const isHOCentralKeeper = user?.user_roles?.name === "Head Office Central Stores Keeper"

  useEffect(() => {
    loadExpiringChemicals()
  }, [])

  useEffect(() => {
    filterChemicals()
  }, [expiringChemicals, searchTerm, filterPeriod])

  const loadExpiringChemicals = async () => {
    try {
      setLoading(true)

      const supabaseClient = createClient()

      // Fetch chemical receipts without foreign key joins
      let query = supabaseClient
        .from("chemical_receipts")
        .select("*")
        .not("expiry_date", "is", null)
        .order("expiry_date", { ascending: true })
      
      // Apply location filtering based on user permissions
      query = dataFilter.applyLocationFilter(query, "location_id")
      
      const { data: receiptsData, error: receiptsError } = await query

      if (receiptsError) {
        console.error("Error loading chemical receipts:", receiptsError)
        showErrorToast.operationFailed("Failed to load expiring chemicals. Please try again.")
        return
      }

      // Fetch live stock balances so expiry risk reflects remaining stock, not original receipt quantities.
      let stockQuery = supabaseClient
        .from("chemical_stock")
        .select("chemical_id, location_id, current_stock")

      stockQuery = dataFilter.applyLocationFilter(stockQuery, "location_id")

      const { data: stockData, error: stockError } = await stockQuery

      if (stockError) {
        console.error("Error loading stock balances for expiration monitoring:", stockError)
      }

      // Fetch related data separately
      const [chemicalsResult, suppliersResult, locationsResult, usersResult] = await Promise.all([
        supabaseClient.from("chemicals").select("id, name, measurement_unit"),
        supabaseClient.from("suppliers").select("id, name"),
        supabaseClient.from("qcc_locations").select("id, name"),
        supabaseClient.from("qcc_users").select("id, full_name"),
      ])

      // Create lookup maps
      const chemicalsMap = new Map(chemicalsResult.data?.map((c) => [c.id, c]) || [])
      const suppliersMap = new Map(suppliersResult.data?.map((s) => [s.id, s]) || [])
      const locationsMap = new Map(locationsResult.data?.map((l) => [l.id, l]) || [])
      const usersMap = new Map(usersResult.data?.map((u) => [u.id, u]) || [])

      const liveStockByKey = new Map<string, number>()
      for (const stock of stockData || []) {
        const key = `${stock.location_id}:${stock.chemical_id}`
        liveStockByKey.set(key, Number(stock.current_stock || 0))
      }

      const allocatedRemainingByReceiptId = new Map<number, number>()
      const receiptsByChemicalLocation = new Map<string, any[]>()

      for (const receipt of receiptsData || []) {
        const key = `${receipt.location_id}:${receipt.chemical_id}`
        if (!receiptsByChemicalLocation.has(key)) {
          receiptsByChemicalLocation.set(key, [])
        }
        receiptsByChemicalLocation.get(key)!.push(receipt)
      }

      for (const [key, receiptRows] of receiptsByChemicalLocation.entries()) {
        const sortedRows = [...receiptRows].sort((a, b) => {
          const expiryA = new Date(a.expiry_date).getTime()
          const expiryB = new Date(b.expiry_date).getTime()
          if (expiryA !== expiryB) return expiryA - expiryB
          const receiptA = new Date(a.receipt_date || a.created_at || 0).getTime()
          const receiptB = new Date(b.receipt_date || b.created_at || 0).getTime()
          return receiptA - receiptB
        })

        let availableStock = Number(liveStockByKey.get(key) || 0)

        for (const row of sortedRows) {
          const rowQty = Math.max(0, Number(row.number_of_units || 0))
          const remainingUnits = Math.max(0, Math.min(rowQty, availableStock))
          allocatedRemainingByReceiptId.set(Number(row.id), remainingUnits)
          availableStock = Math.max(0, availableStock - remainingUnits)
        }
      }

      // Calculate days until expiry and categorize
      const today = new Date()
      const processedData = (receiptsData || []).map((item) => {
        const expiryDate = new Date(item.expiry_date)
        const timeDiff = expiryDate.getTime() - today.getTime()
        const daysDiff = Math.ceil(timeDiff / (1000 * 3600 * 24))

        // Compute value: prefer stored total_cost if non-zero, otherwise calculate from unit_price * number_of_units
        const computedValue =
          item.total_cost && item.total_cost > 0
            ? item.total_cost
            : (item.unit_price || 0) * (item.number_of_units || 0)

        const rowQty = Math.max(0, Number(item.number_of_units || 0))
        const remainingUnits = Math.max(0, Number(allocatedRemainingByReceiptId.get(Number(item.id)) || 0))
        const effectiveUnitPrice =
          Number(item.unit_price || 0) > 0
            ? Number(item.unit_price)
            : rowQty > 0
              ? Number(computedValue || 0) / rowQty
              : 0
        const remainingValue = remainingUnits * effectiveUnitPrice

        return {
          ...item,
          total_cost: computedValue,
          remaining_units: remainingUnits,
          remaining_value: remainingValue,
          chemicals: chemicalsMap.get(item.chemical_id) || { name: "Unknown Chemical", measurement_unit: "" },
          suppliers: suppliersMap.get(item.supplier_id) || { name: "Unknown Supplier" },
          qcc_locations: locationsMap.get(item.location_id) || { name: "Unknown Location" },
          qcc_users: usersMap.get(item.received_by) || { full_name: "Unknown User" },
          days_until_expiry: daysDiff,
          is_expired: daysDiff < 0,
        }
      })

      setExpiringChemicals(processedData)

      // Calculate stats
      const expired = processedData.filter((item) => item.is_expired)
      const expiring7 = processedData.filter((item) => item.days_until_expiry >= 0 && item.days_until_expiry <= 7)
      const expiring30 = processedData.filter((item) => item.days_until_expiry >= 0 && item.days_until_expiry <= 30)
      const expiring90 = processedData.filter((item) => item.days_until_expiry >= 0 && item.days_until_expiry <= 90)

      // At-risk value = sum of all items expiring within 90 days OR already expired
      const totalValue = processedData
        .filter((item) => item.days_until_expiry <= 90 && item.remaining_units > 0)
        .reduce((sum, item) => sum + (item.remaining_value || 0), 0)

      setStats({
        expiredCount: expired.length,
        expiring7Days: expiring7.length,
        expiring30Days: expiring30.length,
        expiring90Days: expiring90.length,
        totalValue,
      })
    } catch (error) {
      console.error("Error loading expiring chemicals:", error)
    } finally {
      setLoading(false)
    }
  }

  const openEditModal = (chemical: ExpiringChemical) => {
    setEditingId(chemical.id)
    setEditData({
      ...chemical,
    })
  }

  const saveEdit = async () => {
    if (!editData || !editingId) return

    try {
      setSavingEdit(true)
      const supabase = createClient()

      const updateData: any = {
        expiry_date: editData.expiry_date,
        number_of_units: editData.number_of_units,
        unit_weight: editData.unit_weight,
        total_weight: editData.total_weight,
        unit_price: editData.unit_price,
        total_cost: editData.total_cost,
        batch_number: editData.batch_number,
        notes: editData.notes,
      }

      const { error } = await supabase
        .from("chemical_receipts")
        .update(updateData)
        .eq("id", editingId)

      if (error) throw error

      // Update local state
      setExpiringChemicals(expiringChemicals.map(item => 
        item.id === editingId ? { ...item, ...editData } : item
      ))

      setEditingId(null)
      setEditData(null)
      showSuccessToast.operationSuccessful("Receipt updated successfully")
    } catch (error) {
      console.error("Error updating receipt:", error)
      showErrorToast.operationFailed("Failed to update receipt")
    } finally {
      setSavingEdit(false)
    }
  }

  const filterChemicals = () => {
    let filtered = expiringChemicals
    if (searchTerm) {
      filtered = filtered.filter(
        (item) =>
          item.chemicals?.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          item.batch_number.toLowerCase().includes(searchTerm.toLowerCase()) ||
          item.suppliers?.name.toLowerCase().includes(searchTerm.toLowerCase()),
      )
    }

    // Apply period filter
    switch (filterPeriod) {
      case "expired":
        filtered = filtered.filter((item) => item.is_expired)
        break
      case "7days":
        filtered = filtered.filter((item) => item.days_until_expiry >= 0 && item.days_until_expiry <= 7)
        break
      case "30days":
        filtered = filtered.filter((item) => item.days_until_expiry >= 0 && item.days_until_expiry <= 30)
        break
      case "90days":
        filtered = filtered.filter((item) => item.days_until_expiry >= 0 && item.days_until_expiry <= 90)
        break
      default:
        // Show all
        break
    }

    setFilteredChemicals(filtered)
  }

  const getExpiryBadge = (daysUntilExpiry: number, isExpired: boolean) => {
    if (isExpired) {
      return <Badge className="status-error">Expired</Badge>
    } else if (daysUntilExpiry <= 7) {
      return <Badge className="status-error">Critical ({daysUntilExpiry}d)</Badge>
    } else if (daysUntilExpiry <= 30) {
      return <Badge className="status-warning">Warning ({daysUntilExpiry}d)</Badge>
    } else if (daysUntilExpiry <= 90) {
      return <Badge className="status-info">Monitor ({daysUntilExpiry}d)</Badge>
    } else {
      return <Badge className="status-success">Good ({daysUntilExpiry}d)</Badge>
    }
  }

  const exportToCSV = () => {
    const headers = [
      "Chemical Name",
      "Batch Number",
      "Supplier",
      "Location",
      "Quantity",
      "Total Weight",
      "Total Cost",
      "Expiry Date",
      "Days Until Expiry",
      "Status",
      "Received By",
      "Receipt Date",
    ]

    const csvData = filteredChemicals.map((item) => [
      item.chemicals?.name || "",
      item.batch_number,
      item.suppliers?.name || "",
      item.qcc_locations?.name || "",
      `${item.remaining_units} units`,
      `${item.total_weight}kg`,
      formatCurrency(item.remaining_value),
      item.expiry_date,
      item.days_until_expiry,
      item.is_expired
        ? "Expired"
        : item.days_until_expiry <= 7
          ? "Critical"
          : item.days_until_expiry <= 30
            ? "Warning"
            : "Good",
      item.qcc_users?.full_name || "",
      item.receipt_date,
    ])

    const csvContent = [headers, ...csvData].map((row) => row.map((cell) => `"${cell}"`).join(",")).join("\n")

    const blob = new Blob([csvContent], { type: "text/csv" })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `chemical-expiry-report-${new Date().toISOString().split("T")[0]}.csv`
    a.click()
    window.URL.revokeObjectURL(url)
  }

  if (loading) {
    return (
      <Card className="slack-shadow border-border/50 bg-card/50 backdrop-blur-sm">
        <CardContent className="p-12">
          <div className="flex flex-col items-center justify-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center animate-pulse">
              <Package className="h-6 w-6 text-primary" />
            </div>
            <div className="text-center space-y-2">
              <h3 className="font-medium text-foreground">Loading expiration data...</h3>
              <p className="text-sm text-muted-foreground">Analyzing chemical expiry dates</p>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center">
            <AlertTriangle className="h-5 w-5 text-warning" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-foreground">Expiration Monitoring</h2>
            <p className="text-sm text-muted-foreground">Monitor chemical expiry dates and ensure safety compliance</p>
          </div>
        </div>
        <Button
          onClick={exportToCSV}
          variant="outline"
          className="gap-2 bg-background/50 hover:bg-background border-border/50"
        >
          <Download className="h-4 w-4" />
          Export Report
        </Button>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="slack-shadow hover:slack-shadow-lg transition-all duration-200 border-border/50 bg-card/50 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Expired Items</CardTitle>
            <div className="w-8 h-8 rounded-lg bg-destructive/10 flex items-center justify-center">
              <AlertTriangle className="h-4 w-4 text-destructive" />
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-2xl font-bold text-destructive mb-1">{stats.expiredCount}</div>
            <p className="text-xs text-muted-foreground">Immediate action required</p>
          </CardContent>
        </Card>

        <Card className="slack-shadow hover:slack-shadow-lg transition-all duration-200 border-border/50 bg-card/50 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Expiring (7 Days)</CardTitle>
            <div className="w-8 h-8 rounded-lg bg-destructive/10 flex items-center justify-center">
              <Clock className="h-4 w-4 text-destructive" />
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-2xl font-bold text-destructive mb-1">{stats.expiring7Days}</div>
            <p className="text-xs text-muted-foreground">Critical attention needed</p>
          </CardContent>
        </Card>

        <Card className="slack-shadow hover:slack-shadow-lg transition-all duration-200 border-border/50 bg-card/50 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Expiring (30 Days)</CardTitle>
            <div className="w-8 h-8 rounded-lg bg-warning/10 flex items-center justify-center">
              <Calendar className="h-4 w-4 text-warning" />
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-2xl font-bold text-warning mb-1">{stats.expiring30Days}</div>
            <p className="text-xs text-muted-foreground">Plan usage or disposal</p>
          </CardContent>
        </Card>

        <Card className="slack-shadow hover:slack-shadow-lg transition-all duration-200 border-border/50 bg-card/50 backdrop-blur-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">At Risk Value</CardTitle>
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
              <AlertTriangle className="h-4 w-4 text-primary" />
            </div>
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-2xl font-bold text-primary mb-1">{formatCurrency(stats.totalValue)}</div>
            <p className="text-xs text-muted-foreground">Total value at risk</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card className="slack-shadow border-border/50 bg-card/50 backdrop-blur-sm">
        <CardHeader className="pb-4">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
              <Filter className="h-4 w-4 text-primary" />
            </div>
            <CardTitle className="text-lg font-semibold">Filter & Search</CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col gap-4 md:flex-row md:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by chemical name, batch number, or supplier..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 bg-background/50 border-border/50 focus:bg-background transition-colors"
              />
            </div>
            <div className="flex items-center gap-2">
              <Select value={filterPeriod} onValueChange={setFilterPeriod}>
                <SelectTrigger className="w-48 bg-background/50 border-border/50 focus:bg-background">
                  <SelectValue placeholder="Filter by period" />
                </SelectTrigger>
                <SelectContent className="bg-popover/95 backdrop-blur-sm border-border/50">
                  <SelectItem value="all">All Items</SelectItem>
                  <SelectItem value="expired">Expired</SelectItem>
                  <SelectItem value="7days">Expiring in 7 Days</SelectItem>
                  <SelectItem value="30days">Expiring in 30 Days</SelectItem>
                  <SelectItem value="90days">Expiring in 90 Days</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Expiring Chemicals Table */}
      <Card className="slack-shadow border-border/50 bg-card/50 backdrop-blur-sm">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                <Package className="h-4 w-4 text-primary" />
              </div>
              <div>
                <CardTitle className="text-lg font-semibold">Chemical Expiry Details</CardTitle>
                <CardDescription className="text-sm text-muted-foreground">
                  Detailed view of all chemicals with expiry information
                </CardDescription>
              </div>
            </div>
            <Badge variant="secondary" className="px-3 py-1">
              {filteredChemicals.length} Items
            </Badge>
          </div>
        </CardHeader>
        <CardContent>
          {filteredChemicals.length === 0 ? (
            <div className="text-center py-12">
              <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mx-auto mb-4">
                <Calendar className="h-8 w-8 text-muted-foreground" />
              </div>
              <h3 className="text-lg font-medium mb-2 text-foreground">No items found</h3>
              <p className="text-muted-foreground max-w-sm mx-auto">
                {searchTerm || filterPeriod !== "all"
                  ? "No chemicals match your search criteria. Try adjusting your filters."
                  : "No chemicals with expiry dates found in the system."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Chemical</TableHead>
                    <TableHead>Batch No.</TableHead>
                    <TableHead>Supplier</TableHead>
                    <TableHead>Location</TableHead>
                    <TableHead>Quantity</TableHead>
                    <TableHead>Value</TableHead>
                    <TableHead>Expiry Date</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Received By</TableHead>
                    {isHOCentralKeeper && <TableHead>Actions</TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {expiryPagination.paginatedItems.map((item) => (
                    <TableRow
                      key={item.id}
                      className={
                        item.is_expired
                          ? "bg-destructive/5 hover:bg-destructive/10"
                          : item.days_until_expiry <= 7
                            ? "bg-destructive/5 hover:bg-destructive/10"
                            : item.days_until_expiry <= 30
                              ? "bg-warning/5 hover:bg-warning/10"
                              : "hover:bg-muted/50"
                      }
                    >
                      <TableCell className="font-medium">
                        <div>
                          <div className="font-medium text-foreground">{item.chemicals?.name}</div>
                          <div className="text-sm text-muted-foreground">{item.chemicals?.measurement_unit}</div>
                        </div>
                      </TableCell>
                      <TableCell className="font-mono text-sm">{item.batch_number}</TableCell>
                      <TableCell>{item.suppliers?.name}</TableCell>
                      <TableCell>{item.qcc_locations?.name}</TableCell>
                      <TableCell>
                        <div className="text-sm">
                          <div className="font-medium">{item.remaining_units} units</div>
                          <div className="text-muted-foreground">{item.total_weight}kg</div>
                        </div>
                      </TableCell>
                      <TableCell className="font-medium">{formatCurrency(item.remaining_value)}</TableCell>
                      <TableCell>
                        <div className="text-sm">
                          <div className="font-medium">{new Date(item.expiry_date).toLocaleDateString()}</div>
                          <div className="text-muted-foreground">
                            {item.is_expired
                              ? `${Math.abs(item.days_until_expiry)} days ago`
                              : `in ${item.days_until_expiry} days`}
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>{getExpiryBadge(item.days_until_expiry, item.is_expired)}</TableCell>
                      <TableCell>{item.qcc_users?.full_name}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          {filteredChemicals.length > 0 && (
            <PaginationControls
              currentPage={expiryPagination.currentPage}
              pageSize={expiryPagination.pageSize}
              totalItems={expiryPagination.totalItems}
              totalPages={expiryPagination.totalPages}
              startIndex={expiryPagination.startIndex}
              endIndex={expiryPagination.endIndex}
              onPageChange={expiryPagination.setCurrentPage}
              onPageSizeChange={expiryPagination.setPageSize}
              itemLabel="expiry records"
              className="mt-4 flex flex-col gap-3 border-t border-border/50 pt-4 sm:flex-row sm:items-center sm:justify-between"
            />
          )}
        </CardContent>
      </Card>

      {/* Critical Alerts */}
      {(stats.expiredCount > 0 || stats.expiring7Days > 0) && (
        <Card className="slack-shadow border-destructive/50 bg-destructive/5 backdrop-blur-sm">
          <CardHeader className="pb-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-destructive/10 flex items-center justify-center">
                <AlertTriangle className="h-5 w-5 text-destructive" />
              </div>
              <div>
                <CardTitle className="text-lg font-semibold text-destructive">Critical Alerts</CardTitle>
                <CardDescription className="text-sm text-destructive/80">
                  Immediate attention required for these items
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {stats.expiredCount > 0 && (
                <div className="flex items-center gap-3 p-4 bg-destructive/10 rounded-lg border border-destructive/20">
                  <div className="w-8 h-8 rounded-full bg-destructive/20 flex items-center justify-center flex-shrink-0">
                    <AlertTriangle className="h-4 w-4 text-destructive" />
                  </div>
                  <div>
                    <p className="font-medium text-destructive">
                      {stats.expiredCount} chemical{stats.expiredCount > 1 ? "s have" : " has"} already expired
                    </p>
                    <p className="text-sm text-destructive/80">Remove from inventory immediately</p>
                  </div>
                </div>
              )}
              {stats.expiring7Days > 0 && (
                <div className="flex items-center gap-3 p-4 bg-warning/10 rounded-lg border border-warning/20">
                  <div className="w-8 h-8 rounded-full bg-warning/20 flex items-center justify-center flex-shrink-0">
                    <Clock className="h-4 w-4 text-warning" />
                  </div>
                  <div>
                    <p className="font-medium text-warning">
                      {stats.expiring7Days} chemical{stats.expiring7Days > 1 ? "s will" : " will"} expire within 7 days
                    </p>
                    <p className="text-sm text-warning/80">Plan immediate usage or disposal</p>
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
