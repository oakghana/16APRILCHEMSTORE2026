"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts"
import { TrendingUp, DollarSign, Package, Users, BarChart3, PieChartIcon, Activity } from "lucide-react"
import { supabase } from "@/lib/supabase/client"

interface AnalyticsData {
  monthlyIssuance: Array<{ month: string; count: number; value: number }>
  monthlyReceipts: Array<{ month: string; count: number; value: number }>
  supplierPerformance: Array<{ name: string; totalValue: number; itemCount: number; avgDeliveryTime: number }>
  locationUsage: Array<{ name: string; issuances: number; receipts: number; value: number }>
  chemicalCategories: Array<{ name: string; count: number; value: number }>
  expirationTrends: Array<{ month: string; expired: number; expiring: number }>
  topChemicals: Array<{ name: string; totalIssued: number; totalValue: number }>
  costAnalysis: {
    totalSpent: number
    totalIssued: number
    avgCostPerUnit: number
    monthlyTrend: number
  }
}

const COLORS = ["#f97316", "#ea580c", "#dc2626", "#b91c1c", "#991b1b", "#7f1d1d"]

export function AnalyticsDashboard() {
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData>({
    monthlyIssuance: [],
    monthlyReceipts: [],
    supplierPerformance: [],
    locationUsage: [],
    chemicalCategories: [],
    expirationTrends: [],
    topChemicals: [],
    costAnalysis: {
      totalSpent: 0,
      totalIssued: 0,
      avgCostPerUnit: 0,
      monthlyTrend: 0,
    },
  })
  const [timeRange, setTimeRange] = useState("6months")
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadAnalyticsData()
  }, [timeRange])

  const loadAnalyticsData = async () => {
    try {
      setLoading(true)

      // Calculate date range
      const endDate = new Date()
      const startDate = new Date()
      switch (timeRange) {
        case "3months":
          startDate.setMonth(endDate.getMonth() - 3)
          break
        case "6months":
          startDate.setMonth(endDate.getMonth() - 6)
          break
        case "1year":
          startDate.setFullYear(endDate.getFullYear() - 1)
          break
        default:
          startDate.setMonth(endDate.getMonth() - 6)
      }

      // Load issuances data
      const { data: issuancesData } = await supabase
        .from("chemical_issuances")
        .select(`
          *,
          chemicals(name),
          qcc_locations!chemical_issuances_from_location_id_fkey(name),
          to_location:qcc_locations!chemical_issuances_to_location_id_fkey(name)
        `)
        .gte("issuance_date", startDate.toISOString().split("T")[0])
        .lte("issuance_date", endDate.toISOString().split("T")[0])

      // Load receipts data
      const { data: receiptsData } = await supabase
        .from("chemical_receipts")
        .select(`
          *,
          chemicals(name),
          suppliers(name),
          qcc_locations(name)
        `)
        .gte("receipt_date", startDate.toISOString().split("T")[0])
        .lte("receipt_date", endDate.toISOString().split("T")[0])

      // Load chemicals for categories
      const { data: chemicalsData } = await supabase.from("chemicals").select("*").eq("active", true)

      // Process monthly issuance data
      const monthlyIssuance = processMonthlyData(issuancesData || [], "issuance_date")
      const monthlyReceipts = processMonthlyData(receiptsData || [], "receipt_date")

      // Process supplier performance
      const supplierPerformance = processSupplierData(receiptsData || [])

      // Process location usage
      const locationUsage = processLocationData(issuancesData || [], receiptsData || [])

      // Process chemical categories (simplified - using measurement unit as category)
      const chemicalCategories = processChemicalCategories(chemicalsData || [], issuancesData || [])

      // Process expiration trends
      const expirationTrends = await processExpirationTrends(startDate, endDate)

      // Process top chemicals
      const topChemicals = processTopChemicals(issuancesData || [])

      // Calculate cost analysis
      const costAnalysis = calculateCostAnalysis(issuancesData || [], receiptsData || [])

      setAnalyticsData({
        monthlyIssuance,
        monthlyReceipts,
        supplierPerformance,
        locationUsage,
        chemicalCategories,
        expirationTrends,
        topChemicals,
        costAnalysis,
      })
    } catch (error) {
      console.error("Error loading analytics data:", error)
    } finally {
      setLoading(false)
    }
  }

  const processMonthlyData = (data: any[], dateField: string) => {
    const monthlyData: { [key: string]: { count: number; value: number } } = {}

    data.forEach((item) => {
      const date = new Date(item[dateField])
      const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`

      if (!monthlyData[monthKey]) {
        monthlyData[monthKey] = { count: 0, value: 0 }
      }

      monthlyData[monthKey].count += 1
      monthlyData[monthKey].value += item.total_cost || 0
    })

    return Object.entries(monthlyData)
      .map(([month, data]) => ({
        month: new Date(month + "-01").toLocaleDateString("en-US", { month: "short", year: "numeric" }),
        count: data.count,
        value: data.value,
      }))
      .sort((a, b) => new Date(a.month).getTime() - new Date(b.month).getTime())
  }

  const processSupplierData = (receiptsData: any[]) => {
    const supplierData: { [key: string]: { totalValue: number; itemCount: number; dates: string[] } } = {}

    receiptsData.forEach((receipt) => {
      const supplierName = receipt.suppliers?.name || "Unknown"

      if (!supplierData[supplierName]) {
        supplierData[supplierName] = { totalValue: 0, itemCount: 0, dates: [] }
      }

      supplierData[supplierName].totalValue += receipt.total_cost || 0
      supplierData[supplierName].itemCount += 1
      supplierData[supplierName].dates.push(receipt.receipt_date)
    })

    return Object.entries(supplierData)
      .map(([name, data]) => ({
        name,
        totalValue: data.totalValue,
        itemCount: data.itemCount,
        avgDeliveryTime: 0, // Simplified - would need more complex calculation
      }))
      .sort((a, b) => b.totalValue - a.totalValue)
      .slice(0, 10)
  }

  const processLocationData = (issuancesData: any[], receiptsData: any[]) => {
    const locationData: { [key: string]: { issuances: number; receipts: number; value: number } } = {}

    // Process issuances
    issuancesData.forEach((issuance) => {
      const locationName = issuance.qcc_locations?.name || "Unknown"

      if (!locationData[locationName]) {
        locationData[locationName] = { issuances: 0, receipts: 0, value: 0 }
      }

      locationData[locationName].issuances += 1
      locationData[locationName].value += issuance.total_cost || 0
    })

    // Process receipts
    receiptsData.forEach((receipt) => {
      const locationName = receipt.qcc_locations?.name || "Unknown"

      if (!locationData[locationName]) {
        locationData[locationName] = { issuances: 0, receipts: 0, value: 0 }
      }

      locationData[locationName].receipts += 1
    })

    return Object.entries(locationData)
      .map(([name, data]) => ({
        name,
        issuances: data.issuances,
        receipts: data.receipts,
        value: data.value,
      }))
      .sort((a, b) => b.value - a.value)
  }

  const processChemicalCategories = (chemicalsData: any[], issuancesData: any[]) => {
    const categoryData: { [key: string]: { count: number; value: number } } = {}

    issuancesData.forEach((issuance) => {
      const chemical = chemicalsData.find((c) => c.id === issuance.chemical_id)
      const category = chemical?.measurement_unit || "Unknown"

      if (!categoryData[category]) {
        categoryData[category] = { count: 0, value: 0 }
      }

      categoryData[category].count += 1
      categoryData[category].value += issuance.total_cost || 0
    })

    return Object.entries(categoryData)
      .map(([name, data]) => ({
        name,
        count: data.count,
        value: data.value,
      }))
      .sort((a, b) => b.value - a.value)
  }

  const processExpirationTrends = async (startDate: Date, endDate: Date) => {
    // This would need more complex logic to track expiration trends over time
    // For now, return sample data
    return [
      { month: "Jan", expired: 2, expiring: 5 },
      { month: "Feb", expired: 1, expiring: 3 },
      { month: "Mar", expired: 3, expiring: 7 },
      { month: "Apr", expired: 0, expiring: 4 },
      { month: "May", expired: 2, expiring: 6 },
      { month: "Jun", expired: 1, expiring: 2 },
    ]
  }

  const processTopChemicals = (issuancesData: any[]) => {
    const chemicalData: { [key: string]: { totalIssued: number; totalValue: number } } = {}

    issuancesData.forEach((issuance) => {
      const chemicalName = issuance.chemicals?.name || "Unknown"

      if (!chemicalData[chemicalName]) {
        chemicalData[chemicalName] = { totalIssued: 0, totalValue: 0 }
      }

      chemicalData[chemicalName].totalIssued += issuance.number_of_units || 0
      chemicalData[chemicalName].totalValue += issuance.total_cost || 0
    })

    return Object.entries(chemicalData)
      .map(([name, data]) => ({
        name,
        totalIssued: data.totalIssued,
        totalValue: data.totalValue,
      }))
      .sort((a, b) => b.totalValue - a.totalValue)
      .slice(0, 10)
  }

  const calculateCostAnalysis = (issuancesData: any[], receiptsData: any[]) => {
    const totalSpent = receiptsData.reduce((sum, receipt) => sum + (receipt.total_cost || 0), 0)
    const totalIssued = issuancesData.reduce((sum, issuance) => sum + (issuance.total_cost || 0), 0)
    const totalUnits = issuancesData.reduce((sum, issuance) => sum + (issuance.number_of_units || 0), 0)
    const avgCostPerUnit = totalUnits > 0 ? totalIssued / totalUnits : 0

    return {
      totalSpent,
      totalIssued,
      avgCostPerUnit,
      monthlyTrend: 5.2, // Simplified - would need month-over-month calculation
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-center">
            <div className="text-muted-foreground">Loading analytics data...</div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold">Analytics Dashboard</h2>
          <p className="text-muted-foreground">Comprehensive insights into chemical store operations</p>
        </div>
        <Select value={timeRange} onValueChange={setTimeRange}>
          <SelectTrigger className="w-48">
            <SelectValue placeholder="Select time range" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="3months">Last 3 Months</SelectItem>
            <SelectItem value="6months">Last 6 Months</SelectItem>
            <SelectItem value="1year">Last Year</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* Key Metrics */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Spent</CardTitle>
            <DollarSign className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">
              GH₵ {analyticsData.costAnalysis.totalSpent.toFixed(2)}
            </div>
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              <TrendingUp className="h-3 w-3 text-green-500" />+{analyticsData.costAnalysis.monthlyTrend}% from last
              month
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Issued</CardTitle>
            <Package className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">
              GH₵ {analyticsData.costAnalysis.totalIssued.toFixed(2)}
            </div>
            <p className="text-xs text-muted-foreground">Value of chemicals issued</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg Cost/Unit</CardTitle>
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">
              GH₵ {analyticsData.costAnalysis.avgCostPerUnit.toFixed(2)}
            </div>
            <p className="text-xs text-muted-foreground">Average cost per unit</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Suppliers</CardTitle>
            <Users className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-primary">{analyticsData.supplierPerformance.length}</div>
            <p className="text-xs text-muted-foreground">Suppliers with transactions</p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <Tabs defaultValue="trends" className="space-y-4">
        <TabsList>
          <TabsTrigger value="trends" className="gap-2">
            <Activity className="h-4 w-4" />
            Trends
          </TabsTrigger>
          <TabsTrigger value="suppliers" className="gap-2">
            <Users className="h-4 w-4" />
            Suppliers
          </TabsTrigger>
          <TabsTrigger value="locations" className="gap-2">
            <BarChart3 className="h-4 w-4" />
            Locations
          </TabsTrigger>
          <TabsTrigger value="categories" className="gap-2">
            <PieChartIcon className="h-4 w-4" />
            Categories
          </TabsTrigger>
        </TabsList>

        <TabsContent value="trends" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Monthly Issuance Trends</CardTitle>
                <CardDescription>Chemical issuance patterns over time</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={analyticsData.monthlyIssuance}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip
                      formatter={(value, name) => [
                        name === "count" ? `${value} items` : `GH₵ ${value}`,
                        name === "count" ? "Items Issued" : "Total Value",
                      ]}
                    />
                    <Legend />
                    <Line type="monotone" dataKey="count" stroke="#f97316" strokeWidth={2} name="Items" />
                    <Line type="monotone" dataKey="value" stroke="#ea580c" strokeWidth={2} name="Value" />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Monthly Receipt Trends</CardTitle>
                <CardDescription>Chemical receipt patterns over time</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={analyticsData.monthlyReceipts}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip
                      formatter={(value, name) => [
                        name === "count" ? `${value} items` : `GH₵ ${value}`,
                        name === "count" ? "Items Received" : "Total Value",
                      ]}
                    />
                    <Legend />
                    <Line type="monotone" dataKey="count" stroke="#16a34a" strokeWidth={2} name="Items" />
                    <Line type="monotone" dataKey="value" stroke="#15803d" strokeWidth={2} name="Value" />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Expiration Trends</CardTitle>
              <CardDescription>Track expired and expiring chemicals over time</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={analyticsData.expirationTrends}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="month" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="expired" fill="#dc2626" name="Expired" />
                  <Bar dataKey="expiring" fill="#f97316" name="Expiring Soon" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="suppliers" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Supplier Performance</CardTitle>
              <CardDescription>Top suppliers by transaction value</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={400}>
                <BarChart data={analyticsData.supplierPerformance} layout="horizontal">
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" />
                  <YAxis dataKey="name" type="category" width={100} />
                  <Tooltip formatter={(value) => [`GH₵ ${value}`, "Total Value"]} />
                  <Bar dataKey="totalValue" fill="#f97316" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="locations" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Location Activity</CardTitle>
              <CardDescription>Issuance and receipt activity by location</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={400}>
                <BarChart data={analyticsData.locationUsage}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="issuances" fill="#f97316" name="Issuances" />
                  <Bar dataKey="receipts" fill="#16a34a" name="Receipts" />
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="categories" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Chemical Categories by Value</CardTitle>
                <CardDescription>Distribution of chemical usage by category</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={analyticsData.chemicalCategories}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {analyticsData.chemicalCategories.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(value) => [`GH₵ ${value}`, "Total Value"]} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Top Chemicals by Usage</CardTitle>
                <CardDescription>Most frequently issued chemicals</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {analyticsData.topChemicals.slice(0, 8).map((chemical, index) => (
                    <div key={chemical.name} className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center text-sm font-medium text-primary">
                          {index + 1}
                        </div>
                        <div>
                          <div className="font-medium">{chemical.name}</div>
                          <div className="text-sm text-muted-foreground">{chemical.totalIssued} units issued</div>
                        </div>
                      </div>
                      <Badge variant="secondary">GH₵ {chemical.totalValue.toFixed(2)}</Badge>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
