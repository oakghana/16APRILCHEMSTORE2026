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
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { format } from "date-fns"
import { CalendarIcon, Download, FileText, Settings } from "lucide-react"
import { cn } from "@/lib/utils"
import { useToast } from "@/hooks/use-toast"
import { usePermissions } from "@/lib/permissions"
import { createClient } from "@/lib/supabase/client" // Import createClient

import { Brain, AlertTriangle, Lightbulb, MessageSquare, Zap } from "lucide-react"

interface AIInsight {
  id: string
  type: "prediction" | "anomaly" | "recommendation" | "trend"
  title: string
  description: string
  confidence: number
  impact: "high" | "medium" | "low"
  actionable: boolean
}

interface PredictiveAnalytics {
  demandForecast: Array<{ chemical: string; predictedDemand: number; confidence: number }>
  stockoutRisk: Array<{ chemical: string; riskLevel: number; daysUntilStockout: number }>
  costPrediction: { predictedMonthlyCost: number; variance: number }
}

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

interface ReportFilter {
  dateRange: { from: Date | undefined; to: Date | undefined }
  locations: string[]
  suppliers: string[]
  chemicals: string[]
  categories: string[]
  reportType: string
}

interface ScheduledReport {
  id: string
  name: string
  frequency: "daily" | "weekly" | "monthly"
  recipients: string[]
  filters: ReportFilter
  lastRun: Date
  nextRun: Date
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
  const [showReportBuilder, setShowReportBuilder] = useState(false)
  const [showScheduleDialog, setShowScheduleDialog] = useState(false)
  const [reportFilters, setReportFilters] = useState<ReportFilter>({
    dateRange: { from: undefined, to: undefined },
    locations: [],
    suppliers: [],
    chemicals: [],
    categories: [],
    reportType: "comprehensive",
  })
  const [scheduledReports, setScheduledReports] = useState<ScheduledReport[]>([])
  const [availableLocations, setAvailableLocations] = useState<Array<{ id: string; name: string }>>([])
  const [availableSuppliers, setAvailableSuppliers] = useState<Array<{ id: string; name: string }>>([])
  const [availableChemicals, setAvailableChemicals] = useState<Array<{ id: string; name: string }>>([])
  const [aiInsights, setAiInsights] = useState<AIInsight[]>([])
  const [predictiveData, setPredictiveData] = useState<PredictiveAnalytics>({
    demandForecast: [],
    stockoutRisk: [],
    costPrediction: { predictedMonthlyCost: 0, variance: 0 },
  })
  const [showAIAssistant, setShowAIAssistant] = useState(false)
  const [aiQuery, setAiQuery] = useState("")
  const [aiResponse, setAiResponse] = useState("")
  const [loadingAI, setLoadingAI] = useState(false)
  const { toast } = useToast()
  const { hasPermission } = usePermissions()

  useEffect(() => {
    loadAnalyticsData()
    loadReportingData()
    loadAIInsights()
  }, [timeRange])

  const loadAIInsights = async () => {
    try {
      // Simulate AI-generated insights
      const insights: AIInsight[] = [
        {
          id: "1",
          type: "prediction",
          title: "High Demand Predicted for Sodium Chloride",
          description:
            "Based on historical patterns, demand for Sodium Chloride is expected to increase by 35% next month.",
          confidence: 0.87,
          impact: "high",
          actionable: true,
        },
        {
          id: "2",
          type: "anomaly",
          title: "Unusual Usage Pattern Detected",
          description: "Chemical issuances at Regional Office have increased by 150% compared to normal patterns.",
          confidence: 0.92,
          impact: "medium",
          actionable: true,
        },
        {
          id: "3",
          type: "recommendation",
          title: "Optimize Supplier Selection",
          description:
            "Switching to Supplier B for Hydrochloric Acid could reduce costs by 12% while maintaining quality.",
          confidence: 0.78,
          impact: "medium",
          actionable: true,
        },
        {
          id: "4",
          type: "trend",
          title: "Expiration Rate Trending Down",
          description:
            "Chemical expiration rates have decreased by 23% over the past 3 months due to improved inventory management.",
          confidence: 0.95,
          impact: "low",
          actionable: false,
        },
      ]

      const predictive: PredictiveAnalytics = {
        demandForecast: [
          { chemical: "Sodium Chloride", predictedDemand: 45, confidence: 0.87 },
          { chemical: "Hydrochloric Acid", predictedDemand: 32, confidence: 0.82 },
          { chemical: "Potassium Hydroxide", predictedDemand: 28, confidence: 0.79 },
        ],
        stockoutRisk: [
          { chemical: "Sodium Chloride", riskLevel: 0.85, daysUntilStockout: 12 },
          { chemical: "Sulfuric Acid", riskLevel: 0.62, daysUntilStockout: 25 },
        ],
        costPrediction: { predictedMonthlyCost: 125000, variance: 0.08 },
      }

      setAiInsights(insights)
      setPredictiveData(predictive)
    } catch (error) {
      console.error("Error loading AI insights:", error)
    }
  }

  const handleAIQuery = async () => {
    if (!aiQuery.trim()) return

    setLoadingAI(true)
    try {
      // Simulate AI response
      await new Promise((resolve) => setTimeout(resolve, 2000))

      const responses = [
        "Based on your inventory data, I recommend increasing the safety stock for Sodium Chloride by 20% to prevent stockouts.",
        "The unusual spike in chemical usage at the Regional Office appears to be related to a new project. Consider temporary stock reallocation.",
        "Your current supplier performance shows that Supplier A has the best delivery times but Supplier B offers better pricing. Consider a hybrid approach.",
        "Chemical expiration rates can be further reduced by implementing a FIFO (First In, First Out) system with automated alerts.",
      ]

      setAiResponse(responses[Math.floor(Math.random() * responses.length)])
    } catch (error) {
      console.error("Error processing AI query:", error)
      setAiResponse("I'm sorry, I encountered an error processing your request. Please try again.")
    } finally {
      setLoadingAI(false)
    }
  }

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

  const loadReportingData = async () => {
    try {
      const supabaseClient = createClient() // Use createClient

      // Load locations
      const { data: locations } = await supabaseClient.from("qcc_locations").select("id, name").eq("active", true)

      // Load suppliers
      const { data: suppliers } = await supabaseClient.from("suppliers").select("id, name").eq("active", true)

      // Load chemicals
      const { data: chemicals } = await supabaseClient.from("chemicals").select("id, name").eq("active", true)

      setAvailableLocations(locations || [])
      setAvailableSuppliers(suppliers || [])
      setAvailableChemicals(chemicals || [])
    } catch (error) {
      console.error("Error loading reporting data:", error)
    }
  }

  const generateCustomReport = async () => {
    try {
      const supabaseClient = createClient() // Use createClient

      // Apply filters and generate report based on selected criteria
      let query = supabaseClient.from("chemical_issuances").select(`
        *,
        chemicals(name, measurement_unit),
        qcc_locations!chemical_issuances_from_location_id_fkey(name),
        to_location:qcc_locations!chemical_issuances_to_location_id_fkey(name),
        qcc_users(full_name)
      `)

      if (reportFilters.dateRange.from) {
        query = query.gte("issuance_date", reportFilters.dateRange.from.toISOString().split("T")[0])
      }

      if (reportFilters.dateRange.to) {
        query = query.lte("issuance_date", reportFilters.dateRange.to.toISOString().split("T")[0])
      }

      if (reportFilters.locations.length > 0) {
        query = query.in("from_location_id", reportFilters.locations)
      }

      const { data: reportData } = await query

      toast({
        title: "Report Generated",
        description: `Custom report generated with ${reportData?.length || 0} records`,
      })

      return reportData
    } catch (error) {
      console.error("Error generating custom report:", error)
      toast({
        title: "Error",
        description: "Failed to generate custom report",
        variant: "destructive",
      })
    }
  }

  const exportReport = async (format: "pdf" | "excel" | "csv") => {
    try {
      const reportData = await generateCustomReport()

      if (format === "csv") {
        // Convert to CSV and download
        const csvContent = convertToCSV(reportData)
        downloadFile(csvContent, `qcc-report-${Date.now()}.csv`, "text/csv")
      } else if (format === "excel") {
        // Generate Excel file (simplified)
        toast({
          title: "Excel Export",
          description: "Excel export functionality will be available soon",
        })
      } else if (format === "pdf") {
        // Generate PDF report (simplified)
        toast({
          title: "PDF Export",
          description: "PDF export functionality will be available soon",
        })
      }
    } catch (error) {
      console.error("Error exporting report:", error)
      toast({
        title: "Export Error",
        description: "Failed to export report",
        variant: "destructive",
      })
    }
  }

  const convertToCSV = (data: any[]) => {
    if (!data || data.length === 0) return ""

    const headers = Object.keys(data[0])
    const csvRows = [
      headers.join(","),
      ...data.map((row) =>
        headers
          .map((header) => {
            const value = row[header]
            return typeof value === "string" ? `"${value}"` : value
          })
          .join(","),
      ),
    ]

    return csvRows.join("\n")
  }

  const downloadFile = (content: string, filename: string, contentType: string) => {
    const blob = new Blob([content], { type: contentType })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(url)
  }

  const scheduleReport = async (reportConfig: Omit<ScheduledReport, "id" | "lastRun" | "nextRun">) => {
    try {
      const newReport: ScheduledReport = {
        ...reportConfig,
        id: Date.now().toString(),
        lastRun: new Date(),
        nextRun: calculateNextRun(reportConfig.frequency),
      }

      setScheduledReports((prev) => [...prev, newReport])

      toast({
        title: "Report Scheduled",
        description: `Report "${reportConfig.name}" has been scheduled to run ${reportConfig.frequency}`,
      })

      setShowScheduleDialog(false)
    } catch (error) {
      console.error("Error scheduling report:", error)
      toast({
        title: "Scheduling Error",
        description: "Failed to schedule report",
        variant: "destructive",
      })
    }
  }

  const calculateNextRun = (frequency: "daily" | "weekly" | "monthly"): Date => {
    const now = new Date()
    switch (frequency) {
      case "daily":
        return new Date(now.getTime() + 24 * 60 * 60 * 1000)
      case "weekly":
        return new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
      case "monthly":
        const nextMonth = new Date(now)
        nextMonth.setMonth(nextMonth.getMonth() + 1)
        return nextMonth
      default:
        return new Date(now.getTime() + 24 * 60 * 60 * 1000)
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
        <div className="flex items-center gap-2">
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

          {hasPermission("audit_trail", "create") && (
            <>
              <Dialog open={showReportBuilder} onOpenChange={setShowReportBuilder}>
                <DialogTrigger asChild>
                  <Button variant="outline" className="gap-2 bg-transparent">
                    <BarChart3 className="h-4 w-4" />
                    Custom Report
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>Custom Report Builder</DialogTitle>
                    <DialogDescription>
                      Create custom reports with advanced filters and export options
                    </DialogDescription>
                  </DialogHeader>

                  <div className="grid gap-6 py-4">
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <Label>Date Range</Label>
                        <div className="flex gap-2">
                          <Popover>
                            <PopoverTrigger asChild>
                              <Button
                                variant="outline"
                                className={cn(
                                  "justify-start text-left font-normal",
                                  !reportFilters.dateRange.from && "text-muted-foreground",
                                )}
                              >
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {reportFilters.dateRange.from ? (
                                  format(reportFilters.dateRange.from, "PPP")
                                ) : (
                                  <span>From date</span>
                                )}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0">
                              <Calendar
                                mode="single"
                                selected={reportFilters.dateRange.from}
                                onSelect={(date) =>
                                  setReportFilters((prev) => ({
                                    ...prev,
                                    dateRange: { ...prev.dateRange, from: date },
                                  }))
                                }
                                initialFocus
                              />
                            </PopoverContent>
                          </Popover>

                          <Popover>
                            <PopoverTrigger asChild>
                              <Button
                                variant="outline"
                                className={cn(
                                  "justify-start text-left font-normal",
                                  !reportFilters.dateRange.to && "text-muted-foreground",
                                )}
                              >
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {reportFilters.dateRange.to ? (
                                  format(reportFilters.dateRange.to, "PPP")
                                ) : (
                                  <span>To date</span>
                                )}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0">
                              <Calendar
                                mode="single"
                                selected={reportFilters.dateRange.to}
                                onSelect={(date) =>
                                  setReportFilters((prev) => ({
                                    ...prev,
                                    dateRange: { ...prev.dateRange, to: date },
                                  }))
                                }
                                initialFocus
                              />
                            </PopoverContent>
                          </Popover>
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label>Report Type</Label>
                        <Select
                          value={reportFilters.reportType}
                          onValueChange={(value) => setReportFilters((prev) => ({ ...prev, reportType: value }))}
                        >
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="comprehensive">Comprehensive Report</SelectItem>
                            <SelectItem value="financial">Financial Analysis</SelectItem>
                            <SelectItem value="inventory">Inventory Status</SelectItem>
                            <SelectItem value="compliance">Compliance Report</SelectItem>
                            <SelectItem value="usage">Usage Analytics</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>

                    <div className="grid gap-4 md:grid-cols-3">
                      <div className="space-y-2">
                        <Label>Locations</Label>
                        <div className="border rounded-md p-3 max-h-32 overflow-y-auto space-y-2">
                          {availableLocations.map((location) => (
                            <div key={location.id} className="flex items-center space-x-2">
                              <Checkbox
                                id={`location-${location.id}`}
                                checked={reportFilters.locations.includes(location.id)}
                                onCheckedChange={(checked) => {
                                  if (checked) {
                                    setReportFilters((prev) => ({
                                      ...prev,
                                      locations: [...prev.locations, location.id],
                                    }))
                                  } else {
                                    setReportFilters((prev) => ({
                                      ...prev,
                                      locations: prev.locations.filter((id) => id !== location.id),
                                    }))
                                  }
                                }}
                              />
                              <Label htmlFor={`location-${location.id}`} className="text-sm">
                                {location.name}
                              </Label>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label>Suppliers</Label>
                        <div className="border rounded-md p-3 max-h-32 overflow-y-auto space-y-2">
                          {availableSuppliers.map((supplier) => (
                            <div key={supplier.id} className="flex items-center space-x-2">
                              <Checkbox
                                id={`supplier-${supplier.id}`}
                                checked={reportFilters.suppliers.includes(supplier.id)}
                                onCheckedChange={(checked) => {
                                  if (checked) {
                                    setReportFilters((prev) => ({
                                      ...prev,
                                      suppliers: [...prev.suppliers, supplier.id],
                                    }))
                                  } else {
                                    setReportFilters((prev) => ({
                                      ...prev,
                                      suppliers: prev.suppliers.filter((id) => id !== supplier.id),
                                    }))
                                  }
                                }}
                              />
                              <Label htmlFor={`supplier-${supplier.id}`} className="text-sm">
                                {supplier.name}
                              </Label>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label>Chemicals</Label>
                        <div className="border rounded-md p-3 max-h-32 overflow-y-auto space-y-2">
                          {availableChemicals.slice(0, 10).map((chemical) => (
                            <div key={chemical.id} className="flex items-center space-x-2">
                              <Checkbox
                                id={`chemical-${chemical.id}`}
                                checked={reportFilters.chemicals.includes(chemical.id)}
                                onCheckedChange={(checked) => {
                                  if (checked) {
                                    setReportFilters((prev) => ({
                                      ...prev,
                                      chemicals: [...prev.chemicals, chemical.id],
                                    }))
                                  } else {
                                    setReportFilters((prev) => ({
                                      ...prev,
                                      chemicals: prev.chemicals.filter((id) => id !== chemical.id),
                                    }))
                                  }
                                }}
                              />
                              <Label htmlFor={`chemical-${chemical.id}`} className="text-sm">
                                {chemical.name}
                              </Label>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-between pt-4 border-t">
                      <div className="flex gap-2">
                        <Button onClick={() => exportReport("csv")} variant="outline" className="gap-2">
                          <Download className="h-4 w-4" />
                          Export CSV
                        </Button>
                        <Button onClick={() => exportReport("excel")} variant="outline" className="gap-2">
                          <FileText className="h-4 w-4" />
                          Export Excel
                        </Button>
                        <Button onClick={() => exportReport("pdf")} variant="outline" className="gap-2">
                          <FileText className="h-4 w-4" />
                          Export PDF
                        </Button>
                      </div>

                      <div className="flex gap-2">
                        <Button onClick={generateCustomReport} className="gap-2">
                          <BarChart3 className="h-4 w-4" />
                          Generate Report
                        </Button>
                        <Button onClick={() => setShowScheduleDialog(true)} variant="outline" className="gap-2">
                          <Settings className="h-4 w-4" />
                          Schedule
                        </Button>
                      </div>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>

              <Dialog open={showScheduleDialog} onOpenChange={setShowScheduleDialog}>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Schedule Report</DialogTitle>
                    <DialogDescription>Set up automated report generation and delivery</DialogDescription>
                  </DialogHeader>

                  <div className="grid gap-4 py-4">
                    <div className="space-y-2">
                      <Label htmlFor="report-name">Report Name</Label>
                      <Input id="report-name" placeholder="Enter report name" />
                    </div>

                    <div className="space-y-2">
                      <Label>Frequency</Label>
                      <Select defaultValue="weekly">
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="daily">Daily</SelectItem>
                          <SelectItem value="weekly">Weekly</SelectItem>
                          <SelectItem value="monthly">Monthly</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label htmlFor="recipients">Email Recipients</Label>
                      <Input id="recipients" placeholder="Enter email addresses separated by commas" />
                    </div>

                    <div className="flex justify-end gap-2 pt-4">
                      <Button variant="outline" onClick={() => setShowScheduleDialog(false)}>
                        Cancel
                      </Button>
                      <Button
                        onClick={() =>
                          scheduleReport({
                            name: "Custom Report",
                            frequency: "weekly",
                            recipients: [],
                            filters: reportFilters,
                          })
                        }
                      >
                        Schedule Report
                      </Button>
                    </div>
                  </div>
                </DialogContent>
              </Dialog>
            </>
          )}
        </div>
      </div>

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

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="border-orange-200 bg-gradient-to-br from-orange-50 to-amber-50">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <Brain className="h-5 w-5 text-orange-600" />
              AI Insights
            </CardTitle>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setShowAIAssistant(!showAIAssistant)}
              className="border-orange-200 hover:bg-orange-100"
            >
              <MessageSquare className="h-4 w-4 mr-2" />
              AI Assistant
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {aiInsights.slice(0, 3).map((insight) => (
              <div key={insight.id} className="flex items-start gap-3 p-3 rounded-lg bg-white/60 backdrop-blur-sm">
                <div className="flex-shrink-0 mt-1">
                  {insight.type === "prediction" && <TrendingUp className="h-4 w-4 text-blue-600" />}
                  {insight.type === "anomaly" && <AlertTriangle className="h-4 w-4 text-red-600" />}
                  {insight.type === "recommendation" && <Lightbulb className="h-4 w-4 text-yellow-600" />}
                  {insight.type === "trend" && <Zap className="h-4 w-4 text-green-600" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between mb-1">
                    <h4 className="text-sm font-medium text-gray-900 truncate">{insight.title}</h4>
                    <span className="text-xs text-gray-500">{Math.round(insight.confidence * 100)}%</span>
                  </div>
                  <p className="text-xs text-gray-600 leading-relaxed">{insight.description}</p>
                  {insight.actionable && (
                    <Button variant="ghost" size="sm" className="mt-2 h-6 px-2 text-xs">
                      Take Action
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card className="border-blue-200 bg-gradient-to-br from-blue-50 to-indigo-50">
          <CardHeader>
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <TrendingUp className="h-5 w-5 text-blue-600" />
              Predictive Analytics
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <h4 className="text-sm font-medium mb-2">Demand Forecast (Next 30 Days)</h4>
              <div className="space-y-2">
                {predictiveData.demandForecast.map((forecast, index) => (
                  <div key={index} className="flex items-center justify-between p-2 rounded bg-white/60">
                    <span className="text-sm text-gray-700">{forecast.chemical}</span>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">{forecast.predictedDemand} units</span>
                      <span className="text-xs text-gray-500">({Math.round(forecast.confidence * 100)}%)</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="text-sm font-medium mb-2">Stockout Risk</h4>
              <div className="space-y-2">
                {predictiveData.stockoutRisk.map((risk, index) => (
                  <div key={index} className="flex items-center justify-between p-2 rounded bg-white/60">
                    <span className="text-sm text-gray-700">{risk.chemical}</span>
                    <div className="flex items-center gap-2">
                      <div
                        className={`w-2 h-2 rounded-full ${risk.riskLevel > 0.7 ? "bg-red-500" : risk.riskLevel > 0.4 ? "bg-yellow-500" : "bg-green-500"}`}
                      />
                      <span className="text-xs text-gray-500">{risk.daysUntilStockout} days</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {showAIAssistant && (
        <Card className="border-purple-200 bg-gradient-to-br from-purple-50 to-pink-50">
          <CardHeader>
            <CardTitle className="text-lg font-semibold flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-purple-600" />
              AI Assistant
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-2">
              <Input
                placeholder="Ask me anything about your chemical inventory..."
                value={aiQuery}
                onChange={(e) => setAiQuery(e.target.value)}
                onKeyPress={(e) => e.key === "Enter" && handleAIQuery()}
                className="flex-1"
              />
              <Button onClick={handleAIQuery} disabled={loadingAI}>
                {loadingAI ? "Thinking..." : "Ask"}
              </Button>
            </div>
            {aiResponse && (
              <div className="p-4 rounded-lg bg-white/60 backdrop-blur-sm">
                <p className="text-sm text-gray-700 leading-relaxed">{aiResponse}</p>
              </div>
            )}
          </CardContent>
        </Card>
      )}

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
