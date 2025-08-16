"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Progress } from "@/components/ui/progress"
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts"
import {
  Activity,
  AlertTriangle,
  CheckCircle,
  Clock,
  Database,
  Globe,
  Server,
  Shield,
  Users,
  Zap,
  RefreshCw,
  Bell,
  Eye,
  AlertCircle,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useToast } from "@/hooks/use-toast"
import { usePermissions } from "@/lib/permissions"

interface SystemMetrics {
  uptime: number
  responseTime: number
  errorRate: number
  activeUsers: number
  databaseConnections: number
  memoryUsage: number
  cpuUsage: number
  diskUsage: number
}

interface SecurityEvent {
  id: string
  type: "login_attempt" | "permission_violation" | "suspicious_activity" | "data_access"
  severity: "low" | "medium" | "high" | "critical"
  description: string
  user: string
  timestamp: Date
  resolved: boolean
}

interface BusinessAlert {
  id: string
  type: "stock_low" | "expiration_warning" | "compliance_issue" | "system_error"
  priority: "low" | "medium" | "high" | "critical"
  title: string
  description: string
  timestamp: Date
  acknowledged: boolean
}

interface PerformanceData {
  timestamp: string
  responseTime: number
  throughput: number
  errorRate: number
  activeUsers: number
}

export function MonitoringDashboard() {
  const [systemMetrics, setSystemMetrics] = useState<SystemMetrics>({
    uptime: 99.8,
    responseTime: 245,
    errorRate: 0.02,
    activeUsers: 24,
    databaseConnections: 12,
    memoryUsage: 68,
    cpuUsage: 42,
    diskUsage: 35,
  })

  const [securityEvents, setSecurityEvents] = useState<SecurityEvent[]>([])
  const [businessAlerts, setBusinessAlerts] = useState<BusinessAlert[]>([])
  const [performanceData, setPerformanceData] = useState<PerformanceData[]>([])
  const [loading, setLoading] = useState(true)
  const [lastRefresh, setLastRefresh] = useState(new Date())
  const { toast } = useToast()
  const { hasPermission } = usePermissions()

  useEffect(() => {
    loadMonitoringData()
    const interval = setInterval(loadMonitoringData, 30000) // Refresh every 30 seconds
    return () => clearInterval(interval)
  }, [])

  const loadMonitoringData = async () => {
    try {
      setLoading(true)

      // Simulate loading real monitoring data
      await loadSecurityEvents()
      await loadBusinessAlerts()
      await loadPerformanceData()
      await updateSystemMetrics()

      setLastRefresh(new Date())
    } catch (error) {
      console.error("Error loading monitoring data:", error)
      toast({
        title: "Monitoring Error",
        description: "Failed to load monitoring data",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const loadSecurityEvents = async () => {
    // Simulate security events data
    const events: SecurityEvent[] = [
      {
        id: "1",
        type: "login_attempt",
        severity: "medium",
        description: "Multiple failed login attempts from IP 192.168.1.100",
        user: "unknown",
        timestamp: new Date(Date.now() - 15 * 60 * 1000),
        resolved: false,
      },
      {
        id: "2",
        type: "permission_violation",
        severity: "high",
        description: "User attempted to access restricted chemical data",
        user: "john.doe@qcc.com",
        timestamp: new Date(Date.now() - 45 * 60 * 1000),
        resolved: true,
      },
      {
        id: "3",
        type: "suspicious_activity",
        severity: "low",
        description: "Unusual data export pattern detected",
        user: "jane.smith@qcc.com",
        timestamp: new Date(Date.now() - 2 * 60 * 60 * 1000),
        resolved: false,
      },
    ]
    setSecurityEvents(events)
  }

  const loadBusinessAlerts = async () => {
    try {
      const supabase = createClient()

      // Load low stock alerts
      const { data: lowStockChemicals } = await supabase
        .from("chemicals")
        .select("name, current_stock, minimum_stock_level")
        .lt("current_stock", 10)
        .eq("active", true)

      // Load expiring chemicals
      const { data: expiringChemicals } = await supabase
        .from("chemical_receipts")
        .select("chemicals(name), expiry_date")
        .gte("expiry_date", new Date().toISOString().split("T")[0])
        .lte("expiry_date", new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().split("T")[0])

      const alerts: BusinessAlert[] = []

      // Add stock alerts
      lowStockChemicals?.forEach((chemical, index) => {
        alerts.push({
          id: `stock-${index}`,
          type: "stock_low",
          priority: chemical.current_stock < 5 ? "critical" : "high",
          title: `Low Stock Alert: ${chemical.name}`,
          description: `Current stock: ${chemical.current_stock} units (Minimum: ${chemical.minimum_stock_level})`,
          timestamp: new Date(),
          acknowledged: false,
        })
      })

      // Add expiration alerts
      expiringChemicals?.forEach((item, index) => {
        alerts.push({
          id: `expiry-${index}`,
          type: "expiration_warning",
          priority: "medium",
          title: `Expiration Warning: ${item.chemicals?.name}`,
          description: `Chemical expires on ${item.expiry_date}`,
          timestamp: new Date(),
          acknowledged: false,
        })
      })

      setBusinessAlerts(alerts)
    } catch (error) {
      console.error("Error loading business alerts:", error)
    }
  }

  const loadPerformanceData = async () => {
    // Simulate performance data for the last 24 hours
    const data: PerformanceData[] = []
    const now = new Date()

    for (let i = 23; i >= 0; i--) {
      const timestamp = new Date(now.getTime() - i * 60 * 60 * 1000)
      data.push({
        timestamp: timestamp.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        responseTime: Math.floor(Math.random() * 100) + 200,
        throughput: Math.floor(Math.random() * 50) + 100,
        errorRate: Math.random() * 0.1,
        activeUsers: Math.floor(Math.random() * 20) + 15,
      })
    }

    setPerformanceData(data)
  }

  const updateSystemMetrics = async () => {
    // Simulate real-time system metrics updates
    setSystemMetrics((prev) => ({
      ...prev,
      responseTime: Math.floor(Math.random() * 100) + 200,
      activeUsers: Math.floor(Math.random() * 10) + 20,
      memoryUsage: Math.floor(Math.random() * 20) + 60,
      cpuUsage: Math.floor(Math.random() * 30) + 30,
    }))
  }

  const acknowledgeAlert = (alertId: string) => {
    setBusinessAlerts((prev) => prev.map((alert) => (alert.id === alertId ? { ...alert, acknowledged: true } : alert)))
    toast({
      title: "Alert Acknowledged",
      description: "Alert has been marked as acknowledged",
    })
  }

  const resolveSecurityEvent = (eventId: string) => {
    setSecurityEvents((prev) => prev.map((event) => (event.id === eventId ? { ...event, resolved: true } : event)))
    toast({
      title: "Security Event Resolved",
      description: "Security event has been marked as resolved",
    })
  }

  const getStatusColor = (value: number, thresholds: { good: number; warning: number }) => {
    if (value <= thresholds.good) return "text-green-600"
    if (value <= thresholds.warning) return "text-yellow-600"
    return "text-red-600"
  }

  const getStatusBadge = (value: number, thresholds: { good: number; warning: number }) => {
    if (value <= thresholds.good) return <Badge className="bg-green-100 text-green-800">Good</Badge>
    if (value <= thresholds.warning) return <Badge className="bg-yellow-100 text-yellow-800">Warning</Badge>
    return <Badge className="bg-red-100 text-red-800">Critical</Badge>
  }

  if (!hasPermission("system_monitoring", "read")) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="text-center text-muted-foreground">
            You don't have permission to view system monitoring data.
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold">System Monitoring</h2>
          <p className="text-muted-foreground">Real-time system health, security, and performance monitoring</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="text-sm text-muted-foreground">Last updated: {lastRefresh.toLocaleTimeString()}</div>
          <Button
            variant="outline"
            size="sm"
            onClick={loadMonitoringData}
            disabled={loading}
            className="gap-2 bg-transparent"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
        </div>
      </div>

      {/* System Health Overview */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="border-green-200 bg-gradient-to-br from-green-50 to-emerald-50">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">System Uptime</CardTitle>
            <CheckCircle className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-700">{systemMetrics.uptime}%</div>
            <p className="text-xs text-muted-foreground">Last 30 days</p>
          </CardContent>
        </Card>

        <Card className="border-blue-200 bg-gradient-to-br from-blue-50 to-cyan-50">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Response Time</CardTitle>
            <Clock className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div
              className={`text-2xl font-bold ${getStatusColor(systemMetrics.responseTime, { good: 300, warning: 500 })}`}
            >
              {systemMetrics.responseTime}ms
            </div>
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">Average</p>
              {getStatusBadge(systemMetrics.responseTime, { good: 300, warning: 500 })}
            </div>
          </CardContent>
        </Card>

        <Card className="border-orange-200 bg-gradient-to-br from-orange-50 to-amber-50">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Active Users</CardTitle>
            <Users className="h-4 w-4 text-orange-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-700">{systemMetrics.activeUsers}</div>
            <p className="text-xs text-muted-foreground">Currently online</p>
          </CardContent>
        </Card>

        <Card className="border-purple-200 bg-gradient-to-br from-purple-50 to-pink-50">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Error Rate</CardTitle>
            <AlertTriangle className="h-4 w-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div
              className={`text-2xl font-bold ${getStatusColor(systemMetrics.errorRate * 100, { good: 1, warning: 5 })}`}
            >
              {(systemMetrics.errorRate * 100).toFixed(2)}%
            </div>
            <div className="flex items-center justify-between">
              <p className="text-xs text-muted-foreground">Last hour</p>
              {getStatusBadge(systemMetrics.errorRate * 100, { good: 1, warning: 5 })}
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="performance" className="space-y-4">
        <TabsList>
          <TabsTrigger value="performance" className="gap-2">
            <Activity className="h-4 w-4" />
            Performance
          </TabsTrigger>
          <TabsTrigger value="security" className="gap-2">
            <Shield className="h-4 w-4" />
            Security
          </TabsTrigger>
          <TabsTrigger value="alerts" className="gap-2">
            <Bell className="h-4 w-4" />
            Business Alerts
          </TabsTrigger>
          <TabsTrigger value="resources" className="gap-2">
            <Server className="h-4 w-4" />
            Resources
          </TabsTrigger>
        </TabsList>

        <TabsContent value="performance" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Response Time Trends</CardTitle>
                <CardDescription>API response times over the last 24 hours</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <LineChart data={performanceData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="timestamp" />
                    <YAxis />
                    <Tooltip formatter={(value) => [`${value}ms`, "Response Time"]} />
                    <Line type="monotone" dataKey="responseTime" stroke="#f97316" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>System Throughput</CardTitle>
                <CardDescription>Requests per minute over time</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <AreaChart data={performanceData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="timestamp" />
                    <YAxis />
                    <Tooltip formatter={(value) => [`${value} req/min`, "Throughput"]} />
                    <Area type="monotone" dataKey="throughput" stroke="#16a34a" fill="#16a34a" fillOpacity={0.3} />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Active Users & Error Rate</CardTitle>
              <CardDescription>User activity and system errors correlation</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={performanceData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="timestamp" />
                  <YAxis yAxisId="left" />
                  <YAxis yAxisId="right" orientation="right" />
                  <Tooltip />
                  <Legend />
                  <Line
                    yAxisId="left"
                    type="monotone"
                    dataKey="activeUsers"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    name="Active Users"
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="errorRate"
                    stroke="#dc2626"
                    strokeWidth={2}
                    name="Error Rate %"
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="security" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Security Events</CardTitle>
              <CardDescription>Recent security events and incidents</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {securityEvents.map((event) => (
                  <div
                    key={event.id}
                    className={`flex items-start gap-4 p-4 rounded-lg border ${
                      event.resolved ? "bg-gray-50 border-gray-200" : "bg-red-50 border-red-200"
                    }`}
                  >
                    <div className="flex-shrink-0 mt-1">
                      {event.severity === "critical" && <AlertCircle className="h-5 w-5 text-red-600" />}
                      {event.severity === "high" && <AlertTriangle className="h-5 w-5 text-orange-600" />}
                      {event.severity === "medium" && <Eye className="h-5 w-5 text-yellow-600" />}
                      {event.severity === "low" && <Activity className="h-5 w-5 text-blue-600" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="text-sm font-medium text-gray-900">{event.description}</h4>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={event.severity === "critical" ? "destructive" : "secondary"}
                            className="text-xs"
                          >
                            {event.severity.toUpperCase()}
                          </Badge>
                          {event.resolved && <Badge className="bg-green-100 text-green-800 text-xs">Resolved</Badge>}
                        </div>
                      </div>
                      <div className="flex items-center justify-between text-sm text-gray-600">
                        <span>User: {event.user}</span>
                        <span>{event.timestamp.toLocaleString()}</span>
                      </div>
                      {!event.resolved && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => resolveSecurityEvent(event.id)}
                          className="mt-2"
                        >
                          Mark as Resolved
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="alerts" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Business Alerts</CardTitle>
              <CardDescription>Critical business operations alerts</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {businessAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className={`flex items-start gap-4 p-4 rounded-lg border ${
                      alert.acknowledged ? "bg-gray-50 border-gray-200" : "bg-yellow-50 border-yellow-200"
                    }`}
                  >
                    <div className="flex-shrink-0 mt-1">
                      {alert.priority === "critical" && <AlertCircle className="h-5 w-5 text-red-600" />}
                      {alert.priority === "high" && <AlertTriangle className="h-5 w-5 text-orange-600" />}
                      {alert.priority === "medium" && <Bell className="h-5 w-5 text-yellow-600" />}
                      {alert.priority === "low" && <Activity className="h-5 w-5 text-blue-600" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between mb-2">
                        <h4 className="text-sm font-medium text-gray-900">{alert.title}</h4>
                        <div className="flex items-center gap-2">
                          <Badge
                            variant={alert.priority === "critical" ? "destructive" : "secondary"}
                            className="text-xs"
                          >
                            {alert.priority.toUpperCase()}
                          </Badge>
                          {alert.acknowledged && (
                            <Badge className="bg-green-100 text-green-800 text-xs">Acknowledged</Badge>
                          )}
                        </div>
                      </div>
                      <p className="text-sm text-gray-600 mb-2">{alert.description}</p>
                      <div className="flex items-center justify-between text-sm text-gray-600">
                        <span>Type: {alert.type.replace("_", " ").toUpperCase()}</span>
                        <span>{alert.timestamp.toLocaleString()}</span>
                      </div>
                      {!alert.acknowledged && (
                        <Button size="sm" variant="outline" onClick={() => acknowledgeAlert(alert.id)} className="mt-2">
                          Acknowledge
                        </Button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="resources" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>System Resources</CardTitle>
                <CardDescription>Current system resource utilization</CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium">Memory Usage</span>
                    <span className="text-sm text-muted-foreground">{systemMetrics.memoryUsage}%</span>
                  </div>
                  <Progress value={systemMetrics.memoryUsage} className="h-2" />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium">CPU Usage</span>
                    <span className="text-sm text-muted-foreground">{systemMetrics.cpuUsage}%</span>
                  </div>
                  <Progress value={systemMetrics.cpuUsage} className="h-2" />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-sm font-medium">Disk Usage</span>
                    <span className="text-sm text-muted-foreground">{systemMetrics.diskUsage}%</span>
                  </div>
                  <Progress value={systemMetrics.diskUsage} className="h-2" />
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Database Metrics</CardTitle>
                <CardDescription>Database performance and connections</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="flex items-center justify-between p-3 rounded-lg bg-blue-50">
                  <div className="flex items-center gap-2">
                    <Database className="h-4 w-4 text-blue-600" />
                    <span className="text-sm font-medium">Active Connections</span>
                  </div>
                  <span className="text-lg font-bold text-blue-700">{systemMetrics.databaseConnections}</span>
                </div>

                <div className="flex items-center justify-between p-3 rounded-lg bg-green-50">
                  <div className="flex items-center gap-2">
                    <Zap className="h-4 w-4 text-green-600" />
                    <span className="text-sm font-medium">Query Performance</span>
                  </div>
                  <Badge className="bg-green-100 text-green-800">Optimal</Badge>
                </div>

                <div className="flex items-center justify-between p-3 rounded-lg bg-orange-50">
                  <div className="flex items-center gap-2">
                    <Globe className="h-4 w-4 text-orange-600" />
                    <span className="text-sm font-medium">Cache Hit Rate</span>
                  </div>
                  <span className="text-lg font-bold text-orange-700">94.2%</span>
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>
      </Tabs>
    </div>
  )
}
