// Modern Slack-inspired Analytics Dashboard

"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import { Table, TableHeader, TableRow, TableHead, TableBody, TableCell } from "@/components/ui/table"
import { TrendingUp, BarChart3, Activity, Package } from "lucide-react"
import { ResponsiveContainer, LineChart, Line, CartesianGrid, XAxis, YAxis, Tooltip, Legend, PieChart, Pie, Cell, BarChart, Bar } from "recharts"
import { useToast } from "@/hooks/use-toast"
import { createClient } from "@/lib/supabase/client"
import { usePermissions } from "@/lib/permissions"

interface AnalyticsData {
  monthlyTrends: any[]
  supplierPerformance: any[]
  locationActivity: any[]
  chemicalCategories: any[]
  costAnalysis: any
  topChemicals: any[]
  expirationTrends: any[]
  usageConfirmationMetrics?: {
    location: string
    issued: number
    confirmed: number
    percent: number
  }[]
  regionalKeeperChart?: { region: string; chemicalCount: number }[]
  districtKeeperChart?: { district: string; value: number }[]
}

export function AnalyticsDashboard() {
  const [data, setData] = useState<AnalyticsData>({
    monthlyTrends: [],
    supplierPerformance: [],
    locationActivity: [],
    chemicalCategories: [],
    costAnalysis: {},
    topChemicals: [],
    expirationTrends: [],
  })
  const [loading, setLoading] = useState(true)
  const [selectedPeriod, setSelectedPeriod] = useState("6months")
  const { toast } = useToast()
  const { user, isAdmin, isKeeper, dataFilter } = usePermissions()

  useEffect(() => {
    loadAnalyticsData()
  }, [selectedPeriod])

  const loadAnalyticsData = async () => {
    try {
      setLoading(true)
      const supabase = createClient()

      // Fetch all locations with type and region_id
      const { data: locations } = await supabase
        .from("qcc_locations")
        .select("id, name, type, region_id")

      // Fetch all chemical stock records
      const { data: stockRows } = await supabase
        .from("chemical_stock")
        .select("location_id, current_stock")

      // Group current stock by location
      const stockByLocation: Record<string, number> = {}
      ;(stockRows || []).forEach((row) => {
        if (row.location_id) {
          stockByLocation[row.location_id] = (stockByLocation[row.location_id] || 0) + (row.current_stock || 0)
        }
      })

      // Aggregate stock by region
      const regionMap: Record<number, string> = {};
      (locations || []).forEach(loc => {
        if (loc.type === "Regional") regionMap[loc.id] = loc.name;
      });

      // Regional bar chart: sum all stock for districts under each region
      const regionalTotals: Record<string, number> = {};
      (locations || []).forEach(loc => {
        if (loc.type === "District" && loc.region_id && regionMap[loc.region_id]) {
          regionalTotals[regionMap[loc.region_id]] = (regionalTotals[regionMap[loc.region_id]] || 0) + (stockByLocation[loc.id] || 0);
        }
        if (loc.type === "Regional") {
          regionalTotals[loc.name] = (regionalTotals[loc.name] || 0) + (stockByLocation[loc.id] || 0);
        }
      });
      const regionalData = Object.entries(regionalTotals).map(([region, chemicalCount]) => ({
        region,
        chemicalCount,
      }));

      // District pie chart: show all districts with their stock
      const districtData = (locations || [])
        .filter((loc) => loc.type === "District")
        .map((loc) => ({
          district: loc.name,
          value: stockByLocation[loc.id] || 0,
        }))

      // Existing analytics
      let issuancesQuery = supabase
        .from("chemical_issuances")
        .select("*,chemicals(name,measurement_unit),qcc_locations(name)")
        .gte("created_at", getDateRange())

      let receiptsQuery = supabase
        .from("chemical_receipts")
        .select("*,chemicals(name,measurement_unit),qcc_locations(name)")
        .gte("created_at", getDateRange())

      const { data: allChemicals } = await supabase
        .from("chemicals")
        .select("id,measurement_unit")

      if (!isAdmin() && user) {
        if (isKeeper() && user.location_id) {
          issuancesQuery = issuancesQuery.eq("location_id", user.location_id)
        } else {
          issuancesQuery = dataFilter.applyLocationFilter(issuancesQuery, "location_id")
        }
        receiptsQuery = dataFilter.applyLocationFilter(receiptsQuery, "location_id")
      }

      const { data: issuances } = await issuancesQuery
      const { data: receipts } = await receiptsQuery

      const chemicalCategories = (allChemicals || []).reduce((acc: any, chem) => {
        const unit = chem.measurement_unit || "Unknown"
        if (!acc[unit]) acc[unit] = { name: unit, value: 0 }
        acc[unit].value += 1
        return acc
      }, {})
      const chemicalCategoriesArr = Object.values(chemicalCategories)

      // Debug: log processed data for troubleshooting
      console.log("locations", locations)
      console.log("stockByLocation", stockByLocation)
      console.log("regionalData", regionalData)
      console.log("districtData", districtData)

      setData({
        monthlyTrends: processMonthlyTrends(issuances || [], receipts || []),
        supplierPerformance: [],
        locationActivity: [],
        chemicalCategories: chemicalCategoriesArr,
        costAnalysis: {},
        topChemicals: [],
        expirationTrends: [],
        usageConfirmationMetrics: [],
        // Add chart data for regional and district keepers
        regionalKeeperChart: regionalData,
        districtKeeperChart: districtData,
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

  const processMonthlyTrends = (issuances: any[], receipts: any[]) => {
    const months = Array.from({ length: 6 }, (_, i) => {
      const date = new Date()
      date.setMonth(date.getMonth() - i)
      const year = date.getFullYear()
      const month = date.getMonth()
      return {
        month: date.toLocaleDateString("en-US", { month: "short", year: "2-digit" }),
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
      <Card className="shadow-lg border-0 bg-gradient-to-br from-[#f8fafc] to-[#e7eaf3]">
        <CardContent className="p-8 flex flex-col items-center">
          <div className="text-muted-foreground text-lg">Loading analytics...</div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-8 bg-white/70 rounded-2xl p-8 shadow-xl border border-[#e7eaf3]">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-3xl font-extrabold text-[#1a1d21] tracking-tight mb-1">
            {isAdmin() || user?.user_roles?.name === "Head Office Central Stores Keeper"
              ? "Global Analytics Dashboard"
              : `${user?.user_roles?.name} Analytics Dashboard`}
          </h2>
          <p className="text-[#6b7280] text-base">
            {isAdmin() || user?.user_roles?.name === "Head Office Central Stores Keeper"
              ? "Comprehensive insights across all locations"
              : "Analytics for your assigned locations and stock"}
          </p>
        </div>
        <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
          <SelectTrigger className="w-44 bg-white border border-[#e7eaf3] rounded-lg shadow-sm">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="3months">Last 3 Months</SelectItem>
            <SelectItem value="6months">Last 6 Months</SelectItem>
            <SelectItem value="12months">Last 12 Months</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="flex gap-2 bg-[#f4f6fa] rounded-lg p-2 mb-6">
          <TabsTrigger value="overview" className="flex-1 data-[state=active]:bg-[#611f69] data-[state=active]:text-white rounded-lg px-4 py-2 font-semibold transition">
            Overview
          </TabsTrigger>
          <TabsTrigger value="reports" className="flex-1 data-[state=active]:bg-[#611f69] data-[state=active]:text-white rounded-lg px-4 py-2 font-semibold transition">
            Reports
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
            <Card className="bg-gradient-to-br from-[#f8fafc] to-[#e7eaf3] border-0 shadow-md">
              <CardHeader className="flex flex-row items-center gap-3 pb-2">
                <div className="p-3 bg-[#e7eaf3] rounded-full">
                  <TrendingUp className="h-6 w-6 text-[#611f69]" />
                </div>
                <div>
                  <CardTitle className="text-lg font-bold text-[#611f69]">Monthly Trends</CardTitle>
                  <CardDescription className="text-[#6b7280]">Issuances vs Receipts</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <ResponsiveContainer width="100%" height={220}>
                  <LineChart data={data.monthlyTrends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e7eaf3" />
                    <XAxis dataKey="month" stroke="#6b7280" />
                    <YAxis stroke="#6b7280" />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="issuances" stroke="#611f69" strokeWidth={3} dot={{ fill: "#611f69", r: 4 }} />
                    <Line type="monotone" dataKey="receipts" stroke="#36c5f0" strokeWidth={3} dot={{ fill: "#36c5f0", r: 4 }} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card className="bg-gradient-to-br from-[#f8fafc] to-[#e7eaf3] border-0 shadow-md">
              <CardHeader className="flex flex-row items-center gap-3 pb-2">
                <div className="p-3 bg-[#e7eaf3] rounded-full">
                  <BarChart3 className="h-6 w-6 text-[#611f69]" />
                </div>
                <div>
                  <CardTitle className="text-lg font-bold text-[#611f69]">Chemical Categories</CardTitle>
                  <CardDescription className="text-[#6b7280]">By Measurement Unit</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <ResponsiveContainer width="100%" height={220}>
                  <PieChart>
                    <Pie
                      data={data.chemicalCategories}
                      cx="50%"
                      cy="50%"
                      outerRadius={80}
                      fill="#611f69"
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    >
                      {data.chemicalCategories.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={`hsl(${index * 60 + 200}, 70%, 60%)`} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
          {/* Add more cards and widgets here for a modern Slack look */}
          <div className="flex flex-col gap-6">
            <Card className="bg-gradient-to-br from-[#f8fafc] to-[#e7eaf3] border-0 shadow-md w-full">
              <CardHeader className="flex flex-row items-center gap-3 pb-2">
                <div className="p-3 bg-[#e7eaf3] rounded-full">
                  <BarChart3 className="h-6 w-6 text-[#611f69]" />
                </div>
                <div>
                  <CardTitle className="text-lg font-bold text-[#611f69]">Regional Keepers Activity</CardTitle>
                  <CardDescription className="text-[#6b7280]">By Region</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <ResponsiveContainer width="100%" minWidth={350} height={280} minHeight={220}>
                  <BarChart data={data.regionalKeeperChart || []} margin={{ left: 10, right: 10, top: 10, bottom: 10 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e7eaf3" />
                    <XAxis dataKey="region" stroke="#6b7280" tick={{ fontSize: 12 }} interval={0} angle={-20} textAnchor="end" />
                    <YAxis stroke="#6b7280" tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: 12 }} />
                    <Bar dataKey="chemicalCount" fill="#611f69" name="Chemicals Managed" barSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
            <Card className="bg-gradient-to-br from-[#f8fafc] to-[#e7eaf3] border-0 shadow-md w-full">
              <CardHeader className="flex flex-row items-center gap-3 pb-2">
                <div className="p-3 bg-[#e7eaf3] rounded-full">
                  <Activity className="h-6 w-6 text-[#36c5f0]" />
                </div>
                <div>
                  <CardTitle className="text-lg font-bold text-[#611f69]">District Keepers Activity</CardTitle>
                  <CardDescription className="text-[#6b7280]">By District</CardDescription>
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                <ResponsiveContainer width="100%" minWidth={350} height={280} minHeight={220}>
                  <PieChart>
                    <Pie
                      data={data.districtKeeperChart || []}
                      cx="50%"
                      cy="50%"
                      outerRadius={60}
                      fill="#36c5f0"
                      dataKey="value"
                      label={({ district, value }) => `${district}: ${value}`}
                      labelLine={false}
                      stroke="#fff"
                    >
                      {(data.districtKeeperChart || []).map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={["#36c5f0", "#611f69", "#2eb67d", "#f4b400", "#ff7043"][index % 5]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="reports">
          <Card className="bg-gradient-to-br from-[#f8fafc] to-[#e7eaf3] border-0 shadow-md">
            <CardHeader>
              <CardTitle className="text-lg font-bold text-[#611f69]">Custom Reports</CardTitle>
              <CardDescription className="text-[#6b7280]">Generate and export custom reports</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="flex flex-col md:flex-row gap-4">
                <button
                  className="bg-[#611f69] text-white px-6 py-3 rounded-lg font-semibold shadow hover:bg-[#4a154b] transition"
                  onClick={() => {
                    const csv = [
                      ["Region", "Chemicals Managed"],
                      ...(data.regionalKeeperChart || []).map(row => [row.region, row.chemicalCount])
                    ].map(e => e.join(",")).join("\n")
                    const blob = new Blob([csv], { type: "text/csv" })
                    const url = URL.createObjectURL(blob)
                    const a = document.createElement("a")
                    a.href = url
                    a.download = "inventory_report.csv"
                    a.click()
                    URL.revokeObjectURL(url)
                    toast({ title: "Inventory Report", description: "CSV downloaded.", variant: "default" })
                  }}
                >
                  Inventory Report
                </button>
                <button
                  className="bg-[#36c5f0] text-white px-6 py-3 rounded-lg font-semibold shadow hover:bg-[#1d9bd1] transition"
                  onClick={() => {
                    const csv = [
                      ["District", "Stock Balance"],
                      ...(data.districtKeeperChart || []).map(row => [row.district, row.value])
                    ].map(e => e.join(",")).join("\n")
                    const blob = new Blob([csv], { type: "text/csv" })
                    const url = URL.createObjectURL(blob)
                    const a = document.createElement("a")
                    a.href = url
                    a.download = "usage_analysis.csv"
                    a.click()
                    URL.revokeObjectURL(url)
                    toast({ title: "Usage Analysis", description: "CSV downloaded.", variant: "default" })
                  }}
                >
                  Usage Analysis
                </button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
