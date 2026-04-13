"use client"

import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Button } from "@/components/ui/button"
import { Package, TrendingUp, AlertTriangle, CheckCircle, Search, RefreshCw, MapPin, Building, Globe } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/lib/auth"
import { isCentralKeeperRole } from "@/lib/role-utils"
import { usePagination } from "@/lib/hooks/use-pagination"
import { PaginationControls } from "@/components/ui/pagination-controls"

interface StockLevelCard {
  chemical_name: string
  current_stock: number
  minimum_stock: number
  maximum_stock: number
  measurement_unit: string
  status: "critical" | "low" | "normal" | "overstocked"
  location_name?: string
  location_id?: number
}

interface LocationOption {
  id: number
  name: string
  type: string
}

export function StaffStockDashboard() {
  const { user } = useAuth()
  const [stockLevels, setStockLevels] = useState<StockLevelCard[]>([])
  const [filteredStockLevels, setFilteredStockLevels] = useState<StockLevelCard[]>([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState<string>("all")
  const [locationFilter, setLocationFilter] = useState<string>("all")
  const [locations, setLocations] = useState<LocationOption[]>([])
  const [stats, setStats] = useState({
    totalChemicals: 0,
    criticalStock: 0,
    lowStock: 0,
    normalStock: 0,
  })

  // Determine user scope based on role
  const userRole = user?.user_roles?.name || ""
  const isAnyStaffRole = userRole === "Head Office Staff" || userRole === "Regional Staff" || userRole === "District Staff"
  const isRegionalManager = userRole === "Regional Manager"
  const isDistrictOfficer = userRole === "District Officer"
  const isZonalOfficer = userRole === "Zonal Officer"
  const isHeadOfficeUser =
    userRole === "Admin" ||
    userRole === "Head Office Executive" ||
    userRole === "Head Office Account Head" ||
    isCentralKeeperRole(userRole)

  // Determine the scope description
  const getScopeDescription = () => {
    if (isAnyStaffRole) return "Your personal issued stock card"
    if (isHeadOfficeUser) return "All locations nationwide"
    if (isRegionalManager) return "All district stocks in your region"
    if (isZonalOfficer) return "All district stocks in your zone"
    if (isDistrictOfficer && user?.location_id) return "Your district location"
    if (user?.location_id) return "Your assigned location"
    return "Your assigned location"
  }

  const loadLocationsForScope = useCallback(async () => {
    if (!user) return
    const supabase = createClient()
    try {
      if (isAnyStaffRole) {
        const { data: myLocation } = await supabase
          .from("qcc_locations")
          .select("id, name, type")
          .eq("id", user.location_id)
          .maybeSingle()

        setLocations(myLocation ? [myLocation] : [])
        return
      }

      let query = supabase.from("qcc_locations").select("id, name, type").eq("active", true)

      if (isHeadOfficeUser) {
        // HO users see all locations
      } else if (isRegionalManager) {
        // Derive region_id from location if not directly set
        let regionId = user.region_id
        if (!regionId && user.location_id) {
          const { data: locData } = await supabase
            .from("qcc_locations").select("region_id").eq("id", user.location_id).maybeSingle()
          regionId = locData?.region_id ?? null
        }
        if (regionId) query = query.eq("region_id", regionId)
        else if (user.location_id) query = query.eq("id", user.location_id)
      } else if (isZonalOfficer) {
        // Derive zone_id from location if not directly set
        let zoneId = (user as any).zone_id
        if (!zoneId && user.location_id) {
          const { data: locData } = await supabase
            .from("qcc_locations").select("zone_id").eq("id", user.location_id).maybeSingle()
          zoneId = locData?.zone_id ?? null
        }
        if (zoneId) query = query.eq("zone_id", zoneId)
        else if (user.location_id) query = query.eq("id", user.location_id)
      } else if (user.location_id) {
        query = query.eq("id", user.location_id)
      }

      const { data, error } = await query.order("name")
      if (!error && data) {
        setLocations(data)
      }
    } catch (error) {
      console.error("Error loading locations:", error)
    }
  }, [user, isAnyStaffRole, isHeadOfficeUser, isRegionalManager, isZonalOfficer, isDistrictOfficer])

  const loadStockLevels = useCallback(async () => {
    if (!user) return

    try {
      const supabase = createClient()

      if (isAnyStaffRole) {
        const { data: issuedRows, error: issuedError } = await supabase
          .from("chemical_issuances")
          .select("id, chemical_id, issued_to, to_location_id, number_of_units, unit_type, issuance_date")
          .eq("issued_to", user.id)
          .order("issuance_date", { ascending: false })

        if (issuedError) {
          console.error("Error loading staff issuances:", issuedError)
          setStockLevels([])
          setFilteredStockLevels([])
          setLoading(false)
          return
        }

        const issuanceIds = (issuedRows || []).map((row: any) => row.id)
        const chemicalIds = [...new Set((issuedRows || []).map((row: any) => row.chemical_id).filter(Boolean))]
        const locationIds = [...new Set((issuedRows || []).map((row: any) => row.to_location_id).filter(Boolean))]

        const [chemicalsRes, locationsRes, usageRes] = await Promise.all([
          chemicalIds.length > 0
            ? supabase.from("chemicals").select("id, name, measurement_unit").in("id", chemicalIds)
            : Promise.resolve({ data: [], error: null } as any),
          locationIds.length > 0
            ? supabase.from("qcc_locations").select("id, name, type").in("id", locationIds)
            : Promise.resolve({ data: [], error: null } as any),
          issuanceIds.length > 0
            ? supabase.from("chemical_usage").select("issuance_id, quantity_used").in("issuance_id", issuanceIds)
            : Promise.resolve({ data: [], error: null } as any),
        ])

        const chemicalsMap = new Map((chemicalsRes.data || []).map((c: any) => [c.id, c]))
        const locationsMap = new Map((locationsRes.data || []).map((l: any) => [l.id, l]))

        const usageTotals = (usageRes.data || []).reduce((acc: Record<number, number>, row: any) => {
          const key = Number(row.issuance_id)
          acc[key] = (acc[key] || 0) + Number(row.quantity_used || 0)
          return acc
        }, {})

        const processedStock: StockLevelCard[] = (issuedRows || []).map((item: any) => {
          const assignedQty = Number(item.number_of_units || 0)
          const usedQty = usageTotals[Number(item.id)] || 0
          const remaining = Math.max(0, assignedQty - usedQty)
          const chemical = chemicalsMap.get(item.chemical_id)
          const location = locationsMap.get(item.to_location_id)
          const lowThreshold = assignedQty > 0 ? assignedQty * 0.25 : 0

          let status: "critical" | "low" | "normal" | "overstocked" = "normal"
          if (remaining <= 0) status = "critical"
          else if (remaining <= lowThreshold) status = "low"

          return {
            chemical_name: chemical?.name || "Unknown Chemical",
            current_stock: Number(remaining.toFixed(2)),
            minimum_stock: Number(lowThreshold.toFixed(2)),
            maximum_stock: Number(assignedQty.toFixed(2)),
            measurement_unit: chemical?.measurement_unit || item.unit_type || "units",
            status,
            location_name: location?.name || "Assigned Stock",
            location_id: item.to_location_id || user.location_id,
          }
        })

        setStockLevels(processedStock)
        setFilteredStockLevels(processedStock)
        setStats({
          totalChemicals: processedStock.length,
          criticalStock: processedStock.filter((s) => s.status === "critical").length,
          lowStock: processedStock.filter((s) => s.status === "low").length,
          normalStock: processedStock.filter((s) => s.status === "normal" || s.status === "overstocked").length,
        })

        return
      }

      // Build the query based on user role scope
      let stockQuery = supabase.from("chemical_stock").select("*")

      if (isHeadOfficeUser) {
        // HO users see all stock nationwide
      } else if (isRegionalManager) {
        // Regional managers see stock for all locations in their region.
        // region_id may be directly on the user or must be derived from their location.
        let regionId = user.region_id
        if (!regionId && user.location_id) {
          const { data: locData } = await supabase
            .from("qcc_locations")
            .select("region_id")
            .eq("id", user.location_id)
            .maybeSingle()
          regionId = locData?.region_id ?? null
        }

        if (regionId) {
          const { data: regionLocations } = await supabase
            .from("qcc_locations")
            .select("id")
            .eq("region_id", regionId)
            .eq("active", true)

          const locationIds = regionLocations?.map((l: any) => l.id) || []
          if (locationIds.length > 0) {
            stockQuery = stockQuery.in("location_id", locationIds)
          } else {
            setStockLevels([])
            setFilteredStockLevels([])
            setLoading(false)
            return
          }
        } else if (user.location_id) {
          stockQuery = stockQuery.eq("location_id", user.location_id)
        }
      } else if (isZonalOfficer) {
        // Zonal officers see stock for all locations in their zone.
        // zone_id may be directly on the user or derived from their location.
        let zoneId = (user as any).zone_id
        if (!zoneId && user.location_id) {
          const { data: locData } = await supabase
            .from("qcc_locations")
            .select("zone_id")
            .eq("id", user.location_id)
            .maybeSingle()
          zoneId = locData?.zone_id ?? null
        }

        if (zoneId) {
          const { data: zoneLocations } = await supabase
            .from("qcc_locations")
            .select("id")
            .eq("zone_id", zoneId)
            .eq("active", true)

          const locationIds = zoneLocations?.map((l: any) => l.id) || []
          if (locationIds.length > 0) {
            stockQuery = stockQuery.in("location_id", locationIds)
          } else {
            setStockLevels([])
            setFilteredStockLevels([])
            setLoading(false)
            return
          }
        } else if (user.location_id) {
          stockQuery = stockQuery.eq("location_id", user.location_id)
        }
      } else if (user.location_id) {
        // District officers and staff see only their location
        stockQuery = stockQuery.eq("location_id", user.location_id)
      } else {
        setStockLevels([])
        setFilteredStockLevels([])
        setLoading(false)
        return
      }

      const { data: stockData, error: stockError } = await stockQuery

      if (stockError) {
        console.error("Error loading stock levels:", stockError)
        setLoading(false)
        return
      }

      // Fetch chemicals and locations
      const [chemicalsRes, locationsRes] = await Promise.all([
        supabase.from("chemicals").select("id, name, measurement_unit").eq("active", true),
        supabase.from("qcc_locations").select("id, name, type").eq("active", true)
      ])

      const chemicalsMap = new Map(chemicalsRes.data?.map(c => [c.id, c]) || [])
      const locationsMap = new Map(locationsRes.data?.map(l => [l.id, l]) || [])

      // Process stock levels with status
      const processedStock: StockLevelCard[] = stockData?.map((stock) => {
        const chemical = chemicalsMap.get(stock.chemical_id)
        const location = locationsMap.get(stock.location_id)
        let status: "critical" | "low" | "normal" | "overstocked" = "normal"

        if (stock.current_stock <= 0) {
          status = "critical"
        } else if (stock.current_stock < stock.minimum_stock) {
          status = "low"
        } else if (stock.current_stock > stock.maximum_stock) {
          status = "overstocked"
        }

        return {
          chemical_name: chemical?.name || "Unknown Chemical",
          current_stock: stock.current_stock,
          minimum_stock: stock.minimum_stock,
          maximum_stock: stock.maximum_stock,
          measurement_unit: chemical?.measurement_unit || "L",
          status,
          location_name: location?.name || "Unknown Location",
          location_id: stock.location_id,
        }
      }) || []

      setStockLevels(processedStock)
      setFilteredStockLevels(processedStock)

      // Calculate stats
      const statsData = {
        totalChemicals: processedStock.length,
        criticalStock: processedStock.filter((s) => s.status === "critical").length,
        lowStock: processedStock.filter((s) => s.status === "low").length,
        normalStock: processedStock.filter((s) => s.status === "normal" || s.status === "overstocked").length,
      }

      setStats(statsData)
    } catch (error) {
      console.error("Error loading stock levels:", error)
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [user, isAnyStaffRole, isHeadOfficeUser, isRegionalManager, isZonalOfficer])

  useEffect(() => {
    if (user) {
      loadStockLevels()
      loadLocationsForScope()
    }
  }, [user, loadStockLevels, loadLocationsForScope])

  // Apply filters
  useEffect(() => {
    let filtered = [...stockLevels]

    // Search filter
    if (searchTerm) {
      filtered = filtered.filter(stock =>
        stock.chemical_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        stock.location_name?.toLowerCase().includes(searchTerm.toLowerCase())
      )
    }

    // Status filter
    if (statusFilter !== "all") {
      filtered = filtered.filter(stock => stock.status === statusFilter)
    }

    // Location filter
    if (locationFilter !== "all") {
      filtered = filtered.filter(stock => stock.location_id?.toString() === locationFilter)
    }

    setFilteredStockLevels(filtered)
  }, [searchTerm, statusFilter, locationFilter, stockLevels])

  const handleRefresh = async () => {
    setRefreshing(true)
    await loadStockLevels()
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "critical":
        return <Badge variant="destructive">Critical</Badge>
      case "low":
        return (
          <Badge variant="secondary" className="bg-yellow-100 text-yellow-800">
            Low
          </Badge>
        )
      case "overstocked":
        return (
          <Badge variant="secondary" className="bg-blue-100 text-blue-800">
            Overstocked
          </Badge>
        )
      default:
        return (
          <Badge variant="secondary" className="bg-green-100 text-green-800">
            Normal
          </Badge>
        )
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "critical":
        return <AlertTriangle className="h-4 w-4 text-destructive" />
      case "low":
        return <TrendingUp className="h-4 w-4 text-yellow-600" />
      default:
        return <CheckCircle className="h-4 w-4 text-green-600" />
    }
  }

  const getScopeIcon = () => {
    if (isHeadOfficeUser) return <Globe className="h-4 w-4" />
    if (isRegionalManager) return <Building className="h-4 w-4" />
    return <MapPin className="h-4 w-4" />
  }

  const stockPagination = usePagination(filteredStockLevels, { defaultPageSize: 9 })

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center space-y-3">
          <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mx-auto animate-pulse">
            <Package className="h-8 w-8 text-muted-foreground" />
          </div>
          <p className="text-muted-foreground">Loading stock levels...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header with Scope */}
      <div className="bg-gradient-to-r from-blue-50 to-cyan-50 border border-blue-200 rounded-lg p-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-xl font-bold text-blue-900 flex items-center gap-2">
              {getScopeIcon()}
              Stock Levels Dashboard
            </h2>
            <p className="text-sm text-blue-700 mt-1">{getScopeDescription()}</p>
          </div>
          <Button variant="outline" size="sm" onClick={handleRefresh} disabled={refreshing}>
            <RefreshCw className={`h-4 w-4 mr-2 ${refreshing ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="shadow-sm hover:shadow-lg transition-all duration-200">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Chemicals</CardTitle>
            <Package className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-2xl font-bold text-foreground">{stats.totalChemicals}</div>
            <p className="text-xs text-muted-foreground">Stock entries</p>
          </CardContent>
        </Card>

        <Card className="shadow-sm hover:shadow-lg transition-all duration-200">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Critical Stock</CardTitle>
            <AlertTriangle className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-2xl font-bold text-destructive">{stats.criticalStock}</div>
            <p className="text-xs text-muted-foreground">Requires immediate attention</p>
          </CardContent>
        </Card>

        <Card className="shadow-sm hover:shadow-lg transition-all duration-200">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Low Stock</CardTitle>
            <TrendingUp className="h-4 w-4 text-yellow-600" />
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-2xl font-bold text-yellow-600">{stats.lowStock}</div>
            <p className="text-xs text-muted-foreground">Below minimum levels</p>
          </CardContent>
        </Card>

        <Card className="shadow-sm hover:shadow-lg transition-all duration-200">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Normal Stock</CardTitle>
            <CheckCircle className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-2xl font-bold text-green-600">{stats.normalStock}</div>
            <p className="text-xs text-muted-foreground">Within acceptable range</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Filters</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search chemicals..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="critical">Critical</SelectItem>
                <SelectItem value="low">Low</SelectItem>
                <SelectItem value="normal">Normal</SelectItem>
                <SelectItem value="overstocked">Overstocked</SelectItem>
              </SelectContent>
            </Select>
            {(isRegionalManager || isZonalOfficer || isHeadOfficeUser) && locations.length > 1 && (
              <Select value={locationFilter} onValueChange={setLocationFilter}>
                <SelectTrigger>
                  <SelectValue placeholder="Location" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Locations</SelectItem>
                  {locations.map(loc => (
                    <SelectItem key={loc.id} value={loc.id.toString()}>
                      {loc.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Stock Levels List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5 text-primary" />
            Chemical Stock Levels
          </CardTitle>
          <CardDescription>
            {filteredStockLevels.length === 0
              ? `Showing 0 of ${stockLevels.length} stock entries`
              : `Showing ${stockPagination.startIndex + 1}-${stockPagination.endIndex} of ${filteredStockLevels.length} filtered entries (${stockLevels.length} total)`}
          </CardDescription>
        </CardHeader>
        <CardContent>
          {filteredStockLevels.length === 0 ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-center space-y-3">
                <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mx-auto">
                  <Package className="h-8 w-8 text-muted-foreground" />
                </div>
                <p className="text-muted-foreground">No stock data available</p>
                <p className="text-xs text-muted-foreground">
                  {searchTerm || statusFilter !== "all" || locationFilter !== "all"
                    ? "Try adjusting your filters"
                    : "Contact your store keeper for stock information"}
                </p>
              </div>
            </div>
          ) : (
            <>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {stockPagination.paginatedItems.map((stock, index) => (
                <Card key={index} className="shadow-sm hover:shadow-md transition-all duration-200">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm font-medium truncate">{stock.chemical_name}</CardTitle>
                      {getStatusIcon(stock.status)}
                    </div>
                    {(isRegionalManager || isZonalOfficer || isHeadOfficeUser) && (
                      <div className="flex items-center gap-1 text-xs text-muted-foreground">
                        <MapPin className="h-3 w-3" />
                        {stock.location_name}
                      </div>
                    )}
                  </CardHeader>
                  <CardContent className="pt-0 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Current Stock</span>
                      <span className="font-semibold">
                        {stock.current_stock} {stock.measurement_unit}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Min/Max</span>
                      <span className="text-sm">
                        {stock.minimum_stock}/{stock.maximum_stock} {stock.measurement_unit}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">Status</span>
                      {getStatusBadge(stock.status)}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
            <PaginationControls
              className="mt-4"
              currentPage={stockPagination.currentPage}
              pageSize={stockPagination.pageSize}
              totalItems={stockPagination.totalItems}
              totalPages={stockPagination.totalPages}
              startIndex={stockPagination.startIndex}
              endIndex={stockPagination.endIndex}
              onPageChange={stockPagination.setCurrentPage}
              onPageSizeChange={stockPagination.setPageSize}
              pageSizeOptions={[6, 9, 12, 18]}
              itemLabel="stock entries"
            />
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
