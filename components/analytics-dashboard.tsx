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

  useEffect(() => {
    loadAnalyticsData()
    loadAIInsights()
  }, [selectedPeriod])

  const loadAnalyticsData = async () => {
    try {
      setLoading(true)
      const supabase = createClient()

      // Load basic analytics data
      const { data: issuances } = await supabase
        .from("chemical_issuances")
        .select(`
          *,
          chemicals(name, measurement_unit),
          qcc_locations(name)
        `)
        .gte("created_at", getDateRange())

      const { data: receipts } = await supabase
        .from("chemical_receipts")
        .select(`
          *,
          chemicals(name, measurement_unit),
          qcc_locations(name)
        `)
        .gte("created_at", getDateRange())

      // Process data for charts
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
      // Simulate AI insights generation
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

    // Simulate AI response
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
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Analytics Dashboard</h2>
          <p className="text-muted-foreground">Comprehensive insights and AI-powered analytics</p>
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
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="ai-insights">AI Insights</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Total Spent</CardTitle>
                <DollarSign className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">GH₵{data.costAnalysis.totalSpent?.toLocaleString() || "0"}</div>
                <p className="text-xs text-muted-foreground">{data.costAnalysis.transactions || 0} transactions</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Avg Cost</CardTitle>
                <TrendingUp className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">GH₵{data.costAnalysis.averageCost?.toFixed(2) || "0.00"}</div>
                <p className="text-xs text-muted-foreground">Per transaction</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Active Locations</CardTitle>
                <Package className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{data.locationActivity.length}</div>
                <p className="text-xs text-muted-foreground">With activity</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-sm font-medium">Top Chemicals</CardTitle>
                <Activity className="h-4 w-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{data.topChemicals.length}</div>
                <p className="text-xs text-muted-foreground">Most issued</p>
              </CardContent>
            </Card>
          </div>

          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Monthly Trends</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={data.monthlyTrends}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="issuances" stroke="#8884d8" />
                    <Line type="monotone" dataKey="receipts" stroke="#82ca9d" />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Chemical Categories</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie
                      data={data.chemicalCategories}
                      cx="50%"
                      cy="50%"
                      labelLine={false}
                      outerRadius={80}
                      fill="#8884d8"
                      dataKey="value"
                    >
                      {data.chemicalCategories.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={`hsl(${index * 45}, 70%, 60%)`} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        <TabsContent value="ai-insights" className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Brain className="h-5 w-5" />
                  AI Insights
                </CardTitle>
                <CardDescription>AI-powered predictions and recommendations</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {aiInsights.map((insight) => (
                  <div key={insight.id} className="border rounded-lg p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <Badge variant={insight.impact === "high" ? "destructive" : "secondary"}>{insight.type}</Badge>
                      <span className="text-sm text-muted-foreground">
                        {Math.round(insight.confidence * 100)}% confidence
                      </span>
                    </div>
                    <h4 className="font-medium">{insight.title}</h4>
                    <p className="text-sm text-muted-foreground">{insight.description}</p>
                  </div>
                ))}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MessageSquare className="h-5 w-5" />
                  AI Assistant
                </CardTitle>
                <CardDescription>Ask questions about your chemical inventory data</CardDescription>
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
