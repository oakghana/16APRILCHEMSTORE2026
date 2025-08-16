"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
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
import { TrendingUp, DollarSign, Package, BarChart3, Activity } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Download, FileText } from "lucide-react"
import { useToast } from "@/hooks/use-toast"
import { createClient } from "@/lib/supabase/client"
import { usePermissions } from "@/lib/permissions"

import { Brain, MessageSquare } from "lucide-react"

interface AIInsight {
  id: string
  type: "prediction" | "anomaly" | "recommendation" | "trend"
  title: string
  description: string
  confidence: number
  impact: "low" | "medium" | "high"
  actionable: boolean
  data?: any
}

interface AnalyticsData {
  monthlyTrends: any[]
  supplierPerformance: any[]
  locationActivity: any[]
  chemicalCategories: any[]
  costAnalysis: any
  topChemicals: any[]
  expirationTrends: any[]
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
  const [aiInsights, setAiInsights] = useState<AIInsight[]>([])
  const [aiLoading, setAiLoading] = useState(false)
  const [chatMessages, setChatMessages] = useState<Array<{ role: string; content: string }>>([])
  const [chatInput, setChatInput] = useState("")
  const { toast } = useToast()
  const { user, permissionChecker, dataFilter, isAdmin, isKeeper } = usePermissions()

  useEffect(() => {
    loadAnalyticsData()
    loadAIInsights()
  }, [selectedPeriod])

  const loadAnalyticsData = async () => {
    try {
      setLoading(true)
      const supabase = createClient()

      let issuancesQuery = supabase
        .from("chemical_issuances")
        .select(`
          *,
          chemicals(name, measurement_unit),
          qcc_locations(name)
        `)
        .gte("created_at", getDateRange())

      let receiptsQuery = supabase
        .from("chemical_receipts")
        .select(`
          *,
          chemicals(name, measurement_unit),
          qcc_locations(name)
        `)
        .gte("created_at", getDateRange())

      if (!isAdmin() && user) {
        issuancesQuery = dataFilter.applyLocationFilter(issuancesQuery, "location_id")
        receiptsQuery = dataFilter.applyLocationFilter(receiptsQuery, "location_id")
      }

      const { data: issuances } = await issuancesQuery
      const { data: receipts } = await receiptsQuery

      setData({
        monthlyTrends: processMonthlyTrends(issuances || [], receipts || []),
        supplierPerformance: processSupplierData(receipts || []),
        locationActivity: processLocationData(issuances || [], receipts || []),
        chemicalCategories: processChemicalCategories(issuances || []),
        costAnalysis: processCostAnalysis(receipts || []),
        topChemicals: processTopChemicals(issuances || []),
        expirationTrends: processExpirationTrends(receipts || []),
      })
    } catch (error) {
      console.error("Error loading analytics:", error)
      toast({
        title: "Error",
        description: "Failed to load analytics data",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const loadAIInsights = async () => {
    try {
      setAiLoading(true)
      const insights: AIInsight[] = [
        {
          id: "1",
          type: "prediction",
          title: "Stock Depletion Forecast",
          description: "Paracetamol tablets are predicted to run out in 15 days based on current usage patterns.",
          confidence: 0.87,
          impact: "high",
          actionable: true,
        },
        {
          id: "2",
          type: "anomaly",
          title: "Unusual Usage Pattern",
          description: "Antiseptic solution usage increased by 340% at Kumasi Regional Office last week.",
          confidence: 0.92,
          impact: "medium",
          actionable: true,
        },
        {
          id: "3",
          type: "recommendation",
          title: "Supplier Optimization",
          description: "Consider switching to Supplier B for bandages - 23% cost savings with same quality.",
          confidence: 0.78,
          impact: "medium",
          actionable: true,
        },
      ]
      setAiInsights(insights)
    } catch (error) {
      console.error("Error loading AI insights:", error)
    } finally {
      setAiLoading(false)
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
      return {
        month: date.toLocaleDateString("en-US", { month: "short" }),
        issuances: issuances.filter((item) => new Date(item.created_at).getMonth() === date.getMonth()).length,
        receipts: receipts.filter((item) => new Date(item.created_at).getMonth() === date.getMonth()).length,
      }
    }).reverse()
    return months
  }

  const processSupplierData = (receipts: any[]) => {
    const suppliers = receipts.reduce((acc: any, receipt) => {
      const supplier = receipt.supplier_name || "Unknown"
      if (!acc[supplier]) {
        acc[supplier] = { name: supplier, transactions: 0, value: 0 }
      }
      acc[supplier].transactions += 1
      acc[supplier].value += receipt.unit_cost * receipt.quantity_received
      return acc
    }, {})
    return Object.values(suppliers).slice(0, 5)
  }

  const processLocationData = (issuances: any[], receipts: any[]) => {
    const locations = [...issuances, ...receipts].reduce((acc: any, item) => {
      const location = item.qcc_locations?.name || "Unknown"
      if (!acc[location]) {
        acc[location] = { name: location, activity: 0 }
      }
      acc[location].activity += 1
      return acc
    }, {})
    return Object.values(locations).slice(0, 5)
  }

  const processChemicalCategories = (issuances: any[]) => {
    const categories = issuances.reduce((acc: any, issuance) => {
      const unit = issuance.chemicals?.measurement_unit || "Unknown"
      if (!acc[unit]) {
        acc[unit] = { name: unit, value: 0 }
      }
      acc[unit].value += issuance.quantity_issued
      return acc
    }, {})
    return Object.values(categories)
  }

  const processCostAnalysis = (receipts: any[]) => {
    const totalSpent = receipts.reduce((sum, receipt) => sum + receipt.unit_cost * receipt.quantity_received, 0)
    return {
      totalSpent,
      averageCost: receipts.length > 0 ? totalSpent / receipts.length : 0,
      transactions: receipts.length,
    }
  }

  const processTopChemicals = (issuances: any[]) => {
    const chemicals = issuances.reduce((acc: any, issuance) => {
      const name = issuance.chemicals?.name || "Unknown"
      if (!acc[name]) {
        acc[name] = { name, issued: 0 }
      }
      acc[name].issued += issuance.quantity_issued
      return acc
    }, {})
    return Object.values(chemicals).slice(0, 5)
  }

  const processExpirationTrends = (receipts: any[]) => {
    return receipts.filter((receipt) => receipt.expiry_date).slice(0, 10)
  }

  const handleAIChat = async (message: string) => {
    if (!message.trim()) return

    setChatMessages((prev) => [...prev, { role: "user", content: message }])
    setChatInput("")

    setTimeout(() => {
      const responses = [
        "Based on current data, I recommend increasing safety stock levels for high-usage items.",
        "The unusual pattern in antiseptic usage might indicate a local health issue requiring attention.",
        "Cost optimization opportunities exist with 3 suppliers showing 15-20% price differences.",
        "Expiration monitoring shows 12 items expiring within 30 days across 4 locations.",
      ]
      const randomResponse = responses[Math.floor(Math.random() * responses.length)]
      setChatMessages((prev) => [...prev, { role: "assistant", content: randomResponse }])
    }, 1000)
  }

  if (loading) {
    return (
      <Card className="slack-shadow border-border/50 bg-card/50 backdrop-blur-sm">
        <CardContent className="p-6">
          <div className="flex items-center justify-center">
            <div className="text-muted-foreground">Loading analytics...</div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6 bg-white/50 backdrop-blur-sm rounded-lg p-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground">
            {isAdmin() || user?.user_roles?.name === "Head Office Central Stores Keeper"
              ? "Global Analytics Dashboard"
              : `${user?.user_roles?.name} Analytics Dashboard`}
          </h2>
          <p className="text-muted-foreground">
            {isAdmin() || user?.user_roles?.name === "Head Office Central Stores Keeper"
              ? "Comprehensive insights across all locations"
              : "Analytics for your assigned locations and stock"}
          </p>
        </div>
        <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="3months">Last 3 Months</SelectItem>
            <SelectItem value="6months">Last 6 Months</SelectItem>
            <SelectItem value="12months">Last 12 Months</SelectItem>
          </SelectContent>
        </Select>
      </div>

      <Tabs defaultValue="overview" className="space-y-6">
        <TabsList className="grid w-full grid-cols-3 bg-white/80">
          <TabsTrigger
            value="overview"
            className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
          >
            Overview
          </TabsTrigger>
          <TabsTrigger
            value="ai-insights"
            className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
          >
            AI Insights
          </TabsTrigger>
          <TabsTrigger
            value="reports"
            className="data-[state=active]:bg-primary data-[state=active]:text-primary-foreground"
          >
            Reports
          </TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
            <Card className="bg-gradient-to-br from-blue-50 to-blue-100 border-blue-200 shadow-lg hover:shadow-xl transition-shadow">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-blue-800">Total Spent</CardTitle>
                <div className="p-2 bg-blue-200 rounded-full">
                  <DollarSign className="h-4 w-4 text-blue-600" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-blue-900">
                  GH₵{data.costAnalysis.totalSpent?.toLocaleString() || "0"}
                </div>
                <p className="text-xs text-blue-600 mt-1">{data.costAnalysis.transactions || 0} transactions</p>
                <div className="mt-2 h-1 bg-blue-200 rounded-full">
                  <div className="h-1 bg-blue-500 rounded-full" style={{ width: "75%" }}></div>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-green-50 to-green-100 border-green-200 shadow-lg hover:shadow-xl transition-shadow">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-green-800">Avg Cost</CardTitle>
                <div className="p-2 bg-green-200 rounded-full">
                  <TrendingUp className="h-4 w-4 text-green-600" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-900">
                  GH₵{data.costAnalysis.averageCost?.toFixed(2) || "0.00"}
                </div>
                <p className="text-xs text-green-600 mt-1">Per transaction</p>
                <div className="mt-2 h-1 bg-green-200 rounded-full">
                  <div className="h-1 bg-green-500 rounded-full" style={{ width: "60%" }}></div>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-orange-50 to-orange-100 border-orange-200 shadow-lg hover:shadow-xl transition-shadow">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-orange-800">Active Locations</CardTitle>
                <div className="p-2 bg-orange-200 rounded-full">
                  <Package className="h-4 w-4 text-orange-600" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-orange-900">{data.locationActivity.length}</div>
                <p className="text-xs text-orange-600 mt-1">With activity</p>
                <div className="mt-2 h-1 bg-orange-200 rounded-full">
                  <div className="h-1 bg-orange-500 rounded-full" style={{ width: "85%" }}></div>
                </div>
              </CardContent>
            </Card>

            <Card className="bg-gradient-to-br from-purple-50 to-purple-100 border-purple-200 shadow-lg hover:shadow-xl transition-shadow">
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium text-purple-800">Top Chemicals</CardTitle>
                <div className="p-2 bg-purple-200 rounded-full">
                  <Activity className="h-4 w-4 text-purple-600" />
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-purple-900">{data.topChemicals.length}</div>
                <p className="text-xs text-purple-600 mt-1">Most issued</p>
                <div className="mt-2 h-1 bg-purple-200 rounded-full">
                  <div className="h-1 bg-purple-500 rounded-full" style={{ width: "90%" }}></div>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-6 md:grid-cols-2">
            <Card className="bg-white/80 backdrop-blur-sm shadow-lg border-0">
              <CardHeader className="bg-gradient-to-r from-blue-500 to-blue-600 text-white rounded-t-lg">
                <CardTitle className="flex items-center gap-2">
                  <TrendingUp className="h-5 w-5" />
                  Monthly Trends
                </CardTitle>
                <CardDescription className="text-blue-100">Issuances vs Receipts over time</CardDescription>
              </CardHeader>
              <CardContent className="p-6">
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={data.monthlyTrends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e0e7ff" />
                    <XAxis dataKey="month" stroke="#6b7280" />
                    <YAxis stroke="#6b7280" />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "white",
                        border: "1px solid #e5e7eb",
                        borderRadius: "8px",
                        boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
                      }}
                    />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="issuances"
                      stroke="#3b82f6"
                      strokeWidth={3}
                      dot={{ fill: "#3b82f6", strokeWidth: 2, r: 4 }}
                    />
                    <Line
                      type="monotone"
                      dataKey="receipts"
                      stroke="#10b981"
                      strokeWidth={3}
                      dot={{ fill: "#10b981", strokeWidth: 2, r: 4 }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card className="bg-white/80 backdrop-blur-sm shadow-lg border-0">
              <CardHeader className="bg-gradient-to-r from-green-500 to-green-600 text-white rounded-t-lg">
                <CardTitle className="flex items-center gap-2">
                  <BarChart3 className="h-5 w-5" />
                  Chemical Categories
                </CardTitle>
                <CardDescription className="text-green-100">Distribution by measurement unit</CardDescription>
              </CardHeader>
              <CardContent className="p-6">
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={data.chemicalCategories}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      outerRadius={100}
                      fill="#8884d8"
                      dataKey="value"
                      label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    >
                      {data.chemicalCategories.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={`hsl(${index * 60 + 200}, 70%, 60%)`} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "white",
                        border: "1px solid #e5e7eb",
                        borderRadius: "8px",
                        boxShadow: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          {isKeeper() && (
            <Card className="bg-gradient-to-r from-indigo-50 to-purple-50 border-indigo-200 shadow-lg">
              <CardHeader>
                <CardTitle className="text-indigo-800">Your Location Insights</CardTitle>
                <CardDescription className="text-indigo-600">Key metrics for your assigned locations</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 md:grid-cols-3">
                  <div className="text-center p-4 bg-white rounded-lg shadow">
                    <div className="text-2xl font-bold text-indigo-600">{data.locationActivity.length}</div>
                    <div className="text-sm text-gray-600">Active Locations</div>
                  </div>
                  <div className="text-center p-4 bg-white rounded-lg shadow">
                    <div className="text-2xl font-bold text-green-600">
                      {data.monthlyTrends.reduce((sum, month) => sum + month.receipts, 0)}
                    </div>
                    <div className="text-sm text-gray-600">Total Receipts</div>
                  </div>
                  <div className="text-center p-4 bg-white rounded-lg shadow">
                    <div className="text-2xl font-bold text-orange-600">
                      {data.monthlyTrends.reduce((sum, month) => sum + month.issuances, 0)}
                    </div>
                    <div className="text-sm text-gray-600">Total Issuances</div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}
        </TabsContent>

        <TabsContent value="ai-insights" className="space-y-6">
          <div className="grid gap-6 md:grid-cols-2">
            <Card className="bg-white/80 backdrop-blur-sm shadow-lg border-0">
              <CardHeader className="bg-gradient-to-r from-purple-500 to-purple-600 text-white rounded-t-lg">
                <CardTitle className="flex items-center gap-2">
                  <Brain className="h-5 w-5" />
                  AI Insights
                </CardTitle>
                <CardDescription className="text-purple-100">
                  AI-powered predictions and recommendations
                </CardDescription>
              </CardHeader>
              <CardContent className="p-6 space-y-4">
                {aiInsights.map((insight) => (
                  <div
                    key={insight.id}
                    className="border rounded-lg p-4 space-y-2 bg-gradient-to-r from-gray-50 to-gray-100"
                  >
                    <div className="flex items-center justify-between">
                      <Badge
                        variant={
                          insight.impact === "high"
                            ? "destructive"
                            : insight.impact === "medium"
                              ? "default"
                              : "secondary"
                        }
                      >
                        {insight.type}
                      </Badge>
                      <div className="flex items-center gap-2">
                        <div className="h-2 w-16 bg-gray-200 rounded-full">
                          <div
                            className="h-2 bg-blue-500 rounded-full"
                            style={{ width: `${insight.confidence * 100}%` }}
                          ></div>
                        </div>
                        <span className="text-sm text-muted-foreground">{Math.round(insight.confidence * 100)}%</span>
                      </div>
                    </div>
                    <h4 className="font-medium text-gray-800">{insight.title}</h4>
                    <p className="text-sm text-muted-foreground">{insight.description}</p>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">AI Assistant</CardTitle>
                <MessageSquare className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  <div className="h-64 border rounded-lg p-4 overflow-y-auto space-y-2">
                    {chatMessages.map((msg, index) => (
                      <div
                        key={index}
                        className={`p-2 rounded-lg ${
                          msg.role === "user" ? "bg-primary text-primary-foreground ml-8" : "bg-muted mr-8"
                        }`}
                      >
                        {msg.content}
                      </div>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Input
                      placeholder="Ask about your inventory..."
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyPress={(e) => e.key === "Enter" && handleAIChat(chatInput)}
                    />
                    <Button onClick={() => handleAIChat(chatInput)}>Send</Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="reports" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Custom Reports</CardTitle>
              <CardDescription>Generate and export custom reports</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                <div className="grid gap-4 md:grid-cols-3">
                  <Button variant="outline" className="h-20 flex-col gap-2 bg-transparent">
                    <FileText className="h-6 w-6" />
                    Inventory Report
                  </Button>
                  <Button variant="outline" className="h-20 flex-col gap-2 bg-transparent">
                    <BarChart3 className="h-6 w-6" />
                    Usage Analysis
                  </Button>
                  <Button variant="outline" className="h-20 flex-col gap-2 bg-transparent">
                    <Download className="h-6 w-6" />
                    Export Data
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
