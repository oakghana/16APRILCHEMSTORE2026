// Modern Analytics Dashboard with clean data visualization

"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { TrendingUp, TrendingDown, Package, Beaker, MapPin, Activity, ArrowUpRight, ArrowDownRight, RefreshCw } from "lucide-react"
import { ResponsiveContainer, AreaChart, Area, CartesianGrid, XAxis, YAxis, Tooltip, Legend, PieChart, Pie, Cell, BarChart, Bar } from "recharts"
import { useToast } from "@/hooks/use-toast"
import { createClient } from "@/lib/supabase/client"
import { usePermissions } from "@/lib/permissions"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface AnalyticsData {
  monthlyTrends: any[]
  chemicalCategories: any[]
  topChemicals: any[]
  regionalKeeperChart: Array<{ name: string; chemicals: any[]; totalStock: number }>
  districtKeeperChart: Array<{ name: string; chemicals: any[]; totalStock: number }>
  totalIssuances: number
  totalReceipts: number
  totalStock: number
  lowStockCount: number
  issuanceChange: number
  receiptChange: number
}

const COLORS = ["#10b981", "#3b82f6", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316"]

export function AnalyticsDashboard() {
  const [data, setData] = useState<AnalyticsData>({
    monthlyTrends: [],
    chemicalCategories: [],
    topChemicals: [],
    regionalKeeperChart: [],
    districtKeeperChart: [],
    totalIssuances: 0,
    totalReceipts: 0,
    totalStock: 0,
    lowStockCount: 0,
    issuanceChange: 0,
    receiptChange: 0,
  })
  const [loading, setLoading] = useState(true)
  const [selectedPeriod, setSelectedPeriod] = useState("6months")
  const [selectedLocation, setSelectedLocation] = useState<string | null>(null)
  const [availableLocations, setAvailableLocations] = useState<Array<{ id: string; name: string }>>([])
  const { toast } = useToast()
  const { user, isAdmin, isKeeper, dataFilter } = usePermissions()

  useEffect(() => {
    loadLocations()
  }, [])

  useEffect(() => {
    loadAnalyticsData()
  }, [selectedPeriod, selectedLocation])

  const loadLocations = async () => {
    try {
      const supabase = createClient()
      let locationsQuery = supabase.from("qcc_locations").select("id, name, type, region_id").eq("active", true)

      if (!isAdmin() && user?.location_id) {
        // For Regional Store Keepers: get their region and all districts in that region
        const { data: userLoc } = await supabase
          .from("qcc_locations")
          .select("id, name, type, region_id")
          .eq("id", user.location_id)
          .single()

        if (userLoc?.type === "Regional") {
          // Regional SK - show all districts in their region
          locationsQuery = supabase
            .from("qcc_locations")
            .select("id, name, type, region_id")
            .eq("active", true)
            .eq("region_id", userLoc.id)
        } else if (userLoc?.type === "District") {
          // District SK - show their district and any sub-locations
          locationsQuery = supabase
            .from("qcc_locations")
            .select("id, name, type, region_id")
            .eq("active", true)
            .or(`id.eq.${user.location_id},region_id.eq.${user.location_id}`)
        } else {
          // Central SK - show only their location
          locationsQuery = locationsQuery.eq("id", user.location_id)
        }
      }

      const { data: locations } = await locationsQuery

      if (locations) {
        setAvailableLocations(locations as Array<{ id: string; name: string }>)
      }
    } catch (error) {
      console.error("[v0] Error loading locations:", error)
    }
  }

  const loadAnalyticsData = async () => {
    try {
      setLoading(true)
      const supabase = createClient()

      // Fetch locations - if not admin, filter to user's accessible locations
      let locationsQuery = supabase.from("qcc_locations").select("id, name, type, region_id")
      
      if (!isAdmin() && user?.location_id) {
        // For non-admins, only get their location and related locations
        locationsQuery = locationsQuery.eq("id", user.location_id)
      }

      const { data: locations } = await locationsQuery

      // Fetch chemical stock records - if not admin, filter to user's location
      let stockQuery = supabase.from("chemical_stock").select("location_id, current_stock, minimum_stock")
      
      if (selectedLocation) {
        // If a location is selected, filter by that location
        stockQuery = stockQuery.eq("location_id", selectedLocation)
      } else if (!isAdmin() && user?.location_id) {
        stockQuery = stockQuery.eq("location_id", user.location_id)
      }

      const { data: stockRows } = await stockQuery

      // Calculate totals
      let totalStock = 0
      let lowStockCount = 0
      const stockByLocation: Record<string, number> = {}
      ;(stockRows || []).forEach((row) => {
        totalStock += row.current_stock || 0
        if (row.current_stock <= (row.minimum_stock || 0)) lowStockCount++
        if (row.location_id) {
          stockByLocation[row.location_id] = (stockByLocation[row.location_id] || 0) + (row.current_stock || 0)
        }
      })

      // Get individual chemical stock records with full details (NOT aggregated)
      let detailedStockQuery = supabase
        .from("chemical_stock")
        .select(`
          id,
          location_id,
          chemical_id,
          current_stock,
          minimum_stock,
          maximum_stock,
          unit_type,
          qcc_locations!inner(
            id,
            name,
            type,
            region_id,
            qcc_regions!inner(id, name)
          ),
          chemicals!inner(
            id,
            name,
            measurement_unit
          )
        `)
        .gt("current_stock", 0)

      // Apply location filtering based on user permissions
      if (!isAdmin() && user?.location_id) {
        detailedStockQuery = dataFilter.applyLocationFilter(detailedStockQuery, "location_id")
      }

      const { data: detailedStock } = await detailedStockQuery

      // Build detailed charts by district and region with individual chemicals
      const districtChemicalMap: Record<string, Array<any>> = {}
      const regionChemicalMap: Record<string, Array<any>> = {}

      ;(detailedStock || []).forEach((item: any) => {
        const districtName = item.qcc_locations.type === "District" 
          ? item.qcc_locations.name.replace("QCC ", "").replace(" District Office", "")
          : "Other"
        
        const regionName = item.qcc_locations.qcc_regions?.name?.replace("QCC ", "").replace(" Regional Office", "") || "Unknown"
        
        const chemicalEntry = {
          chemical: item.chemicals.name,
          quantity: item.current_stock,
          unit: item.chemicals.measurement_unit || "units",
          location: item.qcc_locations.name,
        }

        // District data - organized by district, showing each chemical
        if (!districtChemicalMap[districtName]) {
          districtChemicalMap[districtName] = []
        }
        districtChemicalMap[districtName].push(chemicalEntry)

        // Region data - organized by region, showing each chemical
        if (!regionChemicalMap[regionName]) {
          regionChemicalMap[regionName] = []
        }
        regionChemicalMap[regionName].push(chemicalEntry)
      })

      // Format for charts
      const districtData = Object.entries(districtChemicalMap)
        .map(([district, chemicals]) => ({
          name: district,
          chemicals: chemicals,
          totalStock: chemicals.reduce((sum, c) => sum + c.quantity, 0),
        }))
        .filter(d => d.totalStock > 0)

      const regionalData = Object.entries(regionChemicalMap)
        .map(([region, chemicals]) => ({
          name: region,
          chemicals: chemicals,
          totalStock: chemicals.reduce((sum, c) => sum + c.quantity, 0),
        }))
        .filter(r => r.totalStock > 0)

      // Fetch issuances and receipts
      let issuancesQuery = supabase
        .from("chemical_issuances")
        .select("*,chemicals(name,measurement_unit)")
        .gte("created_at", getDateRange())
        .or("is_deactivated.is.null,is_deactivated.eq.false")

      let receiptsQuery = supabase
        .from("chemical_receipts")
        .select("*,chemicals(name,measurement_unit)")
        .gte("created_at", getDateRange())

      // Previous period for comparison
      const prevPeriodStart = getPrevDateRange()
      let prevIssuancesQuery = supabase
        .from("chemical_issuances")
        .select("id")
        .gte("created_at", prevPeriodStart)
        .lt("created_at", getDateRange())
        .or("is_deactivated.is.null,is_deactivated.eq.false")

      let prevReceiptsQuery = supabase
        .from("chemical_receipts")
        .select("id")
        .gte("created_at", prevPeriodStart)
        .lt("created_at", getDateRange())

      const { data: allChemicals } = await supabase
        .from("chemicals")
        .select("id,name,measurement_unit")

      if (!isAdmin() && user) {
        if (isKeeper() && user.location_id && !selectedLocation) {
          issuancesQuery = issuancesQuery.eq("from_location_id", user.location_id)
        } else if (selectedLocation) {
          issuancesQuery = issuancesQuery.eq("from_location_id", selectedLocation)
        } else {
          issuancesQuery = dataFilter.applyLocationFilter(issuancesQuery, "from_location_id")
        }
        if (selectedLocation) {
          receiptsQuery = receiptsQuery.eq("location_id", selectedLocation)
        } else {
          receiptsQuery = dataFilter.applyLocationFilter(receiptsQuery, "location_id")
        }
      } else if (selectedLocation) {
        // Admin with location filter selected
        issuancesQuery = issuancesQuery.eq("from_location_id", selectedLocation)
        receiptsQuery = receiptsQuery.eq("location_id", selectedLocation)
      }

      const [{ data: issuances }, { data: receipts }, { data: prevIssuances }, { data: prevReceipts }] = await Promise.all([
        issuancesQuery,
        receiptsQuery,
        prevIssuancesQuery,
        prevReceiptsQuery,
      ])

      // Calculate changes
      const currentIssuances = issuances?.length || 0
      const currentReceipts = receipts?.length || 0
      const prevIssuanceCount = prevIssuances?.length || 1
      const prevReceiptCount = prevReceipts?.length || 1
      const issuanceChange = Math.round(((currentIssuances - prevIssuanceCount) / prevIssuanceCount) * 100)
      const receiptChange = Math.round(((currentReceipts - prevReceiptCount) / prevReceiptCount) * 100)

      // Chemical categories
      const chemicalCategories = (allChemicals || []).reduce((acc: any, chem) => {
        const unit = chem.measurement_unit || "Unknown"
        if (!acc[unit]) acc[unit] = { name: unit, value: 0 }
        acc[unit].value += 1
        return acc
      }, {})
      const chemicalCategoriesArr = Object.values(chemicalCategories)

      // Top chemicals by issuance
      const chemicalIssuanceCounts: Record<string, number> = {}
      ;(issuances || []).forEach((iss: any) => {
        const name = iss.chemicals?.name || "Unknown"
        chemicalIssuanceCounts[name] = (chemicalIssuanceCounts[name] || 0) + (iss.number_of_units || 1)
      })
      const topChemicals = Object.entries(chemicalIssuanceCounts)
        .map(([name, count]) => ({ name, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 5)

      setData({
        monthlyTrends: processMonthlyTrends(issuances || [], receipts || []),
        chemicalCategories: chemicalCategoriesArr,
        topChemicals,
        regionalKeeperChart: regionalData,
        districtKeeperChart: districtData,
        totalIssuances: currentIssuances,
        totalReceipts: currentReceipts,
        totalStock,
        lowStockCount,
        issuanceChange,
        receiptChange,
      })
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to load analytics data",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const getDateRange = () => {
    const now = new Date()
    const months = selectedPeriod === "3months" ? 3 : selectedPeriod === "6months" ? 6 : 12
    return new Date(now.getFullYear(), now.getMonth() - months, now.getDate()).toISOString()
  }

  const getPrevDateRange = () => {
    const now = new Date()
    const months = selectedPeriod === "3months" ? 6 : selectedPeriod === "6months" ? 12 : 24
    return new Date(now.getFullYear(), now.getMonth() - months, now.getDate()).toISOString()
  }

  const processMonthlyTrends = (issuances: any[], receipts: any[]) => {
    const monthCount = selectedPeriod === "3months" ? 3 : selectedPeriod === "6months" ? 6 : 12
    const months = Array.from({ length: monthCount }, (_, i) => {
      const date = new Date()
      date.setMonth(date.getMonth() - i)
      const year = date.getFullYear()
      const month = date.getMonth()
      return {
        month: date.toLocaleDateString("en-US", { month: "short" }),
        issuances: issuances.filter((item) => {
          const d = new Date(item.created_at)
          return d.getFullYear() === year && d.getMonth() === month
        }).length,
        receipts: receipts.filter((item) => {
          const d = new Date(item.created_at)
          return d.getFullYear() === year && d.getMonth() === month
        }).length,
      }
    }).reverse()
    return months
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="flex flex-col items-center gap-4">
          <RefreshCw className="h-8 w-8 animate-spin text-primary" />
          <p className="text-muted-foreground">Loading analytics...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">
            Analytics Overview
          </h2>
          <p className="text-muted-foreground text-sm mt-1">
            {selectedLocation
              ? "Location-specific insights"
              : isAdmin() || user?.user_roles?.name === "Head Office Central Stores Keeper"
                ? "Comprehensive insights across all locations"
                : "Analytics for your assigned locations"}
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {(isAdmin() || isKeeper()) && availableLocations.length > 1 && (
            <Select value={selectedLocation || ""} onValueChange={(val) => setSelectedLocation(val || null)}>
              <SelectTrigger className="w-[200px] h-9 text-sm">
                <MapPin className="h-4 w-4 mr-2" />
                <SelectValue placeholder={isAdmin() ? "All Locations" : "Select Location"} />
              </SelectTrigger>
              <SelectContent>
                {isAdmin() && <SelectItem value="">All Locations</SelectItem>}
                {availableLocations.map((loc) => (
                  <SelectItem key={loc.id} value={loc.id}>
                    {loc.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
            <SelectTrigger className="w-[140px] h-9 text-sm">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="3months">Last 3 Months</SelectItem>
              <SelectItem value="6months">Last 6 Months</SelectItem>
              <SelectItem value="12months">Last 12 Months</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={loadAnalyticsData} className="h-9">
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          title="Total Issuances"
          value={data.totalIssuances.toLocaleString()}
          change={data.issuanceChange}
          icon={<Package className="h-4 w-4" />}
          color="emerald"
        />
        <MetricCard
          title="Total Receipts"
          value={data.totalReceipts.toLocaleString()}
          change={data.receiptChange}
          icon={<TrendingUp className="h-4 w-4" />}
          color="blue"
        />
        <MetricCard
          title="Total Stock"
          value={data.totalStock.toLocaleString()}
          subtitle="units"
          icon={<Beaker className="h-4 w-4" />}
          color="amber"
        />
        <MetricCard
          title="Low Stock Items"
          value={data.lowStockCount.toString()}
          subtitle="need attention"
          icon={<Activity className="h-4 w-4" />}
          color="red"
        />
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Issuances vs Receipts Trend */}
        <Card className="border-border/50 shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold">Transactions Over Time</CardTitle>
              <Badge variant="secondary" className="text-xs">Trend</Badge>
            </div>
          </CardHeader>
          <CardContent className="pt-2">
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={data.monthlyTrends} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorIssuances" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="colorReceipts" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis 
                  dataKey="month" 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                />
                <YAxis 
                  axisLine={false} 
                  tickLine={false} 
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
                />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'hsl(var(--background))', 
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '8px',
                    boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                  }}
                />
                <Legend wrapperStyle={{ paddingTop: '16px' }} />
                <Area 
                  type="monotone" 
                  dataKey="issuances" 
                  stroke="#10b981" 
                  strokeWidth={2}
                  fillOpacity={1} 
                  fill="url(#colorIssuances)" 
                  name="Issuances"
                />
                <Area 
                  type="monotone" 
                  dataKey="receipts" 
                  stroke="#3b82f6" 
                  strokeWidth={2}
                  fillOpacity={1} 
                  fill="url(#colorReceipts)" 
                  name="Receipts"
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Chemical Categories Distribution */}
        <Card className="border-border/50 shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold">Chemical Categories</CardTitle>
              <Badge variant="secondary" className="text-xs">Distribution</Badge>
            </div>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="flex items-center gap-4">
              <ResponsiveContainer width="50%" height={220}>
                <PieChart>
                  <Pie
                    data={data.chemicalCategories}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={2}
                    dataKey="value"
                  >
                    {data.chemicalCategories.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--background))', 
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px'
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex-1 space-y-2">
                {data.chemicalCategories.map((cat: any, index) => (
                  <div key={cat.name} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <div 
                        className="w-3 h-3 rounded-full" 
                        style={{ backgroundColor: COLORS[index % COLORS.length] }}
                      />
                      <span className="text-muted-foreground">{cat.name}</span>
                    </div>
                    <span className="font-medium">{cat.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Chemicals */}
        <Card className="border-border/50 shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold">Top Chemicals Issued</CardTitle>
              <Badge variant="secondary" className="text-xs">Top 5</Badge>
            </div>
          </CardHeader>
          <CardContent className="pt-2">
            {data.topChemicals.length > 0 ? (
              <div className="space-y-4">
                {data.topChemicals.map((chem, index) => {
                  const maxCount = data.topChemicals[0]?.count || 1
                  const percentage = (chem.count / maxCount) * 100
                  return (
                    <div key={chem.name} className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-primary/10 text-primary text-xs font-medium flex items-center justify-center">
                            {index + 1}
                          </span>
                          <span className="font-medium truncate max-w-[180px]">{chem.name}</span>
                        </div>
                        <span className="text-muted-foreground">{chem.count.toLocaleString()} units</span>
                      </div>
                      <div className="h-2 bg-muted rounded-full overflow-hidden">
                        <div 
                          className="h-full rounded-full transition-all duration-500"
                          style={{ 
                            width: `${percentage}%`,
                            backgroundColor: COLORS[index % COLORS.length]
                          }}
                        />
                      </div>
                    </div>
                  )
                })}
              </div>
            ) : (
              <div className="flex items-center justify-center h-[220px] text-muted-foreground text-sm">
                No issuance data available
              </div>
            )}
          </CardContent>
        </Card>

        {/* Chemical Categories Distribution */}
        <Card className="border-border/50 shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold">Chemical Categories</CardTitle>
              <Badge variant="secondary" className="text-xs">By Unit</Badge>
            </div>
          </CardHeader>
          <CardContent className="pt-2">
            <div className="flex items-center gap-4">
              <ResponsiveContainer width="50%" height={220}>
                <PieChart>
                  <Pie
                    data={data.chemicalCategories}
                    cx="50%"
                    cy="50%"
                    innerRadius={50}
                    outerRadius={80}
                    paddingAngle={2}
                    dataKey="value"
                  >
                    {data.chemicalCategories.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip 
                    contentStyle={{ 
                      backgroundColor: 'hsl(var(--background))', 
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '8px'
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="flex-1 space-y-2">
                {data.chemicalCategories.map((cat: any, index) => (
                  <div key={cat.name} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <div 
                        className="w-3 h-3 rounded-full" 
                        style={{ backgroundColor: COLORS[index % COLORS.length] }}
                      />
                      <span className="text-muted-foreground">{cat.name}</span>
                    </div>
                    <span className="font-medium">{cat.value}</span>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* District Stock Distribution - Individual Chemicals */}
      {data.districtKeeperChart.length > 0 && (
        <Card className="border-border/50 shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold">District Stock Distribution</CardTitle>
              <Badge variant="secondary" className="text-xs">{data.districtKeeperChart.length} Districts</Badge>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="space-y-6">
              {data.districtKeeperChart.map((district) => (
                <div key={district.name} className="border rounded-lg p-4 bg-muted/30">
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="font-semibold text-sm">{district.name}</h4>
                    <Badge variant="outline" className="text-xs">{district.totalStock} total</Badge>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {district.chemicals.map((chem, idx) => (
                      <div key={`${district.name}-${chem.chemical}-${idx}`} className="bg-background rounded p-3 border border-border/50">
                        <p className="text-sm font-medium text-foreground truncate">{chem.chemical}</p>
                        <div className="flex items-baseline gap-1 mt-2">
                          <span className="text-lg font-bold text-primary">{chem.quantity}</span>
                          <span className="text-xs text-muted-foreground">{chem.unit}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Regional Stock Distribution - Individual Chemicals */}
      {data.regionalKeeperChart.length > 0 && (
        <Card className="border-border/50 shadow-sm">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-semibold">Regional Stock Distribution</CardTitle>
              <Badge variant="secondary" className="text-xs">{data.regionalKeeperChart.length} Regions</Badge>
            </div>
          </CardHeader>
          <CardContent className="pt-4">
            <div className="space-y-6">
              {data.regionalKeeperChart.map((region) => (
                <div key={region.name} className="border rounded-lg p-4 bg-muted/30">
                  <div className="flex items-center justify-between mb-4">
                    <h4 className="font-semibold text-sm">{region.name}</h4>
                    <Badge variant="outline" className="text-xs">{region.totalStock} total</Badge>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    {region.chemicals.map((chem, idx) => (
                      <div key={`${region.name}-${chem.chemical}-${idx}`} className="bg-background rounded p-3 border border-border/50">
                        <p className="text-sm font-medium text-foreground truncate">{chem.chemical}</p>
                        <p className="text-xs text-muted-foreground mt-1 truncate">{chem.location}</p>
                        <div className="flex items-baseline gap-1 mt-2">
                          <span className="text-lg font-bold text-primary">{chem.quantity}</span>
                          <span className="text-xs text-muted-foreground">{chem.unit}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

// Metric Card Component
function MetricCard({ 
  title, 
  value, 
  change, 
  subtitle, 
  icon,
  color = "emerald"
}: { 
  title: string
  value: string
  change?: number
  subtitle?: string
  icon: React.ReactNode
  color?: "emerald" | "blue" | "amber" | "red"
}) {
  const colorClasses = {
    emerald: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
    blue: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
    amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
    red: "bg-red-500/10 text-red-600 dark:text-red-400",
  }

  return (
    <Card className="border-border/50 shadow-sm">
      <CardContent className="p-4">
        <div className="flex items-center justify-between">
          <div className={cn("p-2 rounded-lg", colorClasses[color])}>
            {icon}
          </div>
          {typeof change === "number" && (
            <div className={cn(
              "flex items-center gap-1 text-xs font-medium",
              change >= 0 ? "text-emerald-600" : "text-red-600"
            )}>
              {change >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
              {Math.abs(change)}%
            </div>
          )}
        </div>
        <div className="mt-3">
          <p className="text-2xl font-bold tracking-tight">{value}</p>
          <p className="text-xs text-muted-foreground mt-1">{subtitle || title}</p>
        </div>
      </CardContent>
    </Card>
  )
}
