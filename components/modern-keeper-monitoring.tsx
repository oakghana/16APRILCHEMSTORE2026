'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { useToast } from '@/hooks/use-toast'
import { useAllocationNotifications } from '@/hooks/use-allocation-notifications'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'
import {
  AlertTriangle,
  Bell,
  TrendingDown,
  CheckCircle,
  Clock,
  MapPin,
  User,
  AlertCircle,
  Eye,
  RefreshCw,
} from 'lucide-react'

interface StaffAllocation {
  id: string
  staff_id: string
  staff_name: string
  staff_location: string
  chemical_name: string
  allocated_quantity: number
  current_quantity: number
  unit: string
  status: 'normal' | 'low' | 'critical' | 'depleted'
  last_usage: string | null
}

interface AlertLog {
  id: string
  staff_name: string
  chemical_name: string
  alert_type: 'low' | 'critical' | 'depleted'
  timestamp: string
  acknowledged: boolean
}

export function ModernKeeperMonitoringDashboard({
  userId,
  userRole,
}: {
  userId: string
  userRole: string
}) {
  const [allocations, setAllocations] = useState<StaffAllocation[]>([])
  const [alertLogs, setAlertLogs] = useState<AlertLog[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('overview')
  const { toast } = useToast()
  const supabase = createClient()

  // Use allocation notifications hook
  const { notifications, unreadCount, markAsRead, markAllAsRead } =
    useAllocationNotifications(userId, userRole, true)

  useEffect(() => {
    loadAllocations()
    const interval = setInterval(loadAllocations, 30000) // Refresh every 30 seconds
    return () => clearInterval(interval)
  }, [])

  // Show toast for new notifications
  useEffect(() => {
    notifications.forEach((notification) => {
      if (!notification.read) {
        const alertType = notification.notification_type
        const icon =
          alertType === 'depleted'
            ? '⛔'
            : alertType === 'critical'
              ? '⚠️'
              : '📉'

        const bgColor =
          alertType === 'depleted' || alertType === 'critical'
            ? 'bg-red-500/10'
            : 'bg-orange-500/10'

        markAsRead(notification.id)
      }
    })
  }, [notifications, markAsRead])

  const loadAllocations = async () => {
    try {
      // Fetch chemical assignments
      const { data: assignments, error: assignmentError } = await supabase
        .from('chemical_assignments')
        .select('id, user_id, chemical_id, assigned_date, used, used_at, active')
        .eq('active', true)
        .order('assigned_date', { ascending: false })

      if (assignmentError) throw assignmentError

      // Fetch chemicals
      const { data: chemicals, error: chemicalError } = await supabase
        .from('chemicals')
        .select('id, name, measurement_unit')

      if (chemicalError) throw chemicalError

      // Fetch users
      const { data: users, error: userError } = await supabase
        .from('qcc_users')
        .select('id, full_name, location_id')

      if (userError) throw userError

      // Fetch locations
      const { data: locations, error: locationError } = await supabase
        .from('qcc_locations')
        .select('id, name')

      if (locationError) throw locationError

      // Build lookup maps
      const chemicalMap = chemicals?.reduce(
        (acc: any, c: any) => ({ ...acc, [c.id]: c }),
        {}
      ) || {}
      const userMap = users?.reduce(
        (acc: any, u: any) => ({ ...acc, [u.id]: u }),
        {}
      ) || {}
      const locationMap = locations?.reduce(
        (acc: any, l: any) => ({ ...acc, [l.id]: l }),
        {}
      ) || {}

      // Format data
      const formattedData = (assignments || []).map((item: any) => {
        const user = userMap[item.user_id]
        const chemical = chemicalMap[item.chemical_id]
        const location = locationMap[user?.location_id]

        const isUsed = item.used
        let status: 'normal' | 'low' | 'critical' | 'depleted' = 'normal'

        if (isUsed) status = 'depleted'
        else status = 'normal'

        return {
          id: item.id,
          staff_id: item.user_id,
          staff_name: user?.full_name || 'Unknown',
          staff_location: location?.name || 'Unknown',
          chemical_name: chemical?.name || 'Unknown',
          allocated_quantity: 1,
          current_quantity: isUsed ? 0 : 1,
          unit: chemical?.measurement_unit || 'units',
          status,
          last_usage: item.used_at || null,
        }
      })

      setAllocations(formattedData)

      // Generate alert logs
      const alerts = formattedData
        .filter((a) => a.status !== 'normal')
        .map((a) => ({
          id: `${a.id}-${Date.now()}`,
          staff_name: a.staff_name,
          chemical_name: a.chemical_name,
          alert_type: a.status as 'low' | 'critical' | 'depleted',
          timestamp: new Date().toISOString(),
          acknowledged: false,
        }))

      setAlertLogs(alerts)
    } catch (error) {
      console.error('[v0] Error loading allocations:', error)
      toast({
        title: 'Error',
        description: 'Failed to load allocations',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'depleted':
        return 'text-red-600 bg-red-50'
      case 'critical':
        return 'text-orange-600 bg-orange-50'
      case 'low':
        return 'text-yellow-600 bg-yellow-50'
      default:
        return 'text-green-600 bg-green-50'
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'depleted':
        return <AlertTriangle className="w-4 h-4" />
      case 'critical':
        return <AlertCircle className="w-4 h-4" />
      case 'low':
        return <TrendingDown className="w-4 h-4" />
      default:
        return <CheckCircle className="w-4 h-4" />
    }
  }

  const criticalCount = allocations.filter(
    (a) => a.status === 'critical' || a.status === 'depleted'
  ).length
  const lowCount = allocations.filter((a) => a.status === 'low').length
  const normalCount = allocations.filter((a) => a.status === 'normal').length

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading monitoring data...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header with Notifications */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">
            Staff Allocations Monitoring
          </h2>
          <p className="text-sm text-muted-foreground mt-1">
            Real-time tracking of chemical allocations
          </p>
        </div>
        <div className="flex gap-2">
          {unreadCount > 0 && (
            <Button
              variant="outline"
              size="sm"
              className="gap-2"
              onClick={markAllAsRead}
            >
              <Bell className="w-4 h-4" />
              <Badge variant="destructive" className="ml-1">
                {unreadCount}
              </Badge>
              Mark All Read
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={loadAllocations}
            className="gap-2"
          >
            <RefreshCw className="w-4 h-4" />
            Refresh
          </Button>
        </div>
      </div>

      {/* Alert Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <SummaryCard
          title="Critical / Depleted"
          value={criticalCount}
          bgColor="bg-red-500/10"
          textColor="text-red-600"
          icon={<AlertTriangle className="w-5 h-5" />}
        />
        <SummaryCard
          title="Low Level"
          value={lowCount}
          bgColor="bg-yellow-500/10"
          textColor="text-yellow-600"
          icon={<TrendingDown className="w-5 h-5" />}
        />
        <SummaryCard
          title="Normal"
          value={normalCount}
          bgColor="bg-green-500/10"
          textColor="text-green-600"
          icon={<CheckCircle className="w-5 h-5" />}
        />
      </div>

      {/* Main Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="overview" className="gap-2">
            <Eye className="w-4 h-4" />
            <span className="hidden sm:inline">Overview</span>
          </TabsTrigger>
          <TabsTrigger value="alerts" className="gap-2">
            <Bell className="w-4 h-4" />
            <span className="hidden sm:inline">Alerts</span>
            {unreadCount > 0 && (
              <Badge variant="destructive" className="ml-1">
                {unreadCount}
              </Badge>
            )}
          </TabsTrigger>
          <TabsTrigger value="history" className="gap-2">
            <Clock className="w-4 h-4" />
            <span className="hidden sm:inline">History</span>
          </TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="space-y-4 mt-6">
          {allocations.length === 0 ? (
            <Card className="border-dashed">
              <CardContent className="flex flex-col items-center justify-center py-12">
                <AlertCircle className="w-12 h-12 text-muted-foreground mb-4 opacity-50" />
                <p className="text-muted-foreground">
                  No allocations to monitor
                </p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {allocations.map((alloc) => (
                <AllocationMonitorCard
                  key={alloc.id}
                  allocation={alloc}
                  getStatusColor={getStatusColor}
                  getStatusIcon={getStatusIcon}
                />
              ))}
            </div>
          )}
        </TabsContent>

        {/* Alerts Tab */}
        <TabsContent value="alerts" className="space-y-4 mt-6">
          <AlertsList
            alerts={alertLogs}
            allocations={allocations}
          />
        </TabsContent>

        {/* History Tab */}
        <TabsContent value="history" className="space-y-4 mt-6">
          <AllocationHistoryTable allocations={allocations} />
        </TabsContent>
      </Tabs>
    </div>
  )
}

function SummaryCard({
  title,
  value,
  bgColor,
  textColor,
  icon,
}: {
  title: string
  value: number
  bgColor: string
  textColor: string
  icon: React.ReactNode
}) {
  return (
    <Card>
      <CardContent className={`pt-6 ${bgColor} rounded-lg`}>
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">{title}</p>
            <p className={`text-3xl font-bold mt-1 ${textColor}`}>{value}</p>
          </div>
          <div className={`${textColor} opacity-50`}>{icon}</div>
        </div>
      </CardContent>
    </Card>
  )
}

function AllocationMonitorCard({
  allocation,
  getStatusColor,
  getStatusIcon,
}: {
  allocation: StaffAllocation
  getStatusColor: (status: string) => string
  getStatusIcon: (status: string) => React.ReactNode
}) {
  const remainingPercent = (allocation.current_quantity / allocation.allocated_quantity) * 100

  return (
    <Card className={`border-l-4 ${
      allocation.status === 'depleted'
        ? 'border-l-red-500'
        : allocation.status === 'critical'
          ? 'border-l-orange-500'
          : allocation.status === 'low'
            ? 'border-l-yellow-500'
            : 'border-l-green-500'
    }`}>
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div className="flex-1 min-w-0">
            <CardTitle className="text-base">{allocation.chemical_name}</CardTitle>
            <CardDescription className="text-xs mt-1">
              {allocation.staff_name}
            </CardDescription>
          </div>
          <Badge
            variant="outline"
            className={`ml-2 whitespace-nowrap ${getStatusColor(
              allocation.status
            )}`}
          >
            <span className="inline-flex items-center gap-1">
              {getStatusIcon(allocation.status)}
              {allocation.status.charAt(0).toUpperCase() +
                allocation.status.slice(1)}
            </span>
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground inline-flex items-center gap-1">
            <MapPin className="w-3 h-3" />
            Location
          </span>
          <span className="font-medium">{allocation.staff_location}</span>
        </div>

        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground">Remaining</span>
            <span className="text-sm font-semibold">
              {allocation.current_quantity} / {allocation.allocated_quantity}{' '}
              {allocation.unit}
            </span>
          </div>
          <Progress
            value={remainingPercent}
            className="h-2"
            indicatorClassName={
              allocation.status === 'depleted'
                ? 'bg-red-500'
                : allocation.status === 'critical'
                  ? 'bg-orange-500'
                  : allocation.status === 'low'
                    ? 'bg-yellow-500'
                    : 'bg-green-500'
            }
          />
        </div>

        {allocation.last_usage && (
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              Last used
            </span>
            <span>{new Date(allocation.last_usage).toLocaleDateString()}</span>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function AlertsList({
  alerts,
  allocations,
}: {
  alerts: AlertLog[]
  allocations: StaffAllocation[]
}) {
  const criticalAlerts = alerts.filter((a) => a.alert_type === 'critical' || a.alert_type === 'depleted')
  const lowAlerts = alerts.filter((a) => a.alert_type === 'low')

  return (
    <div className="space-y-4">
      {criticalAlerts.length > 0 && (
        <div>
          <h3 className="font-semibold text-red-600 mb-2 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4" />
            Critical Alerts ({criticalAlerts.length})
          </h3>
          <div className="space-y-2">
            {criticalAlerts.map((alert) => (
              <div
                key={alert.id}
                className="p-3 rounded-lg border border-red-200 bg-red-50"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-medium text-sm text-red-900">
                      {alert.chemical_name}
                    </p>
                    <p className="text-xs text-red-700">
                      Staff: {alert.staff_name}
                    </p>
                  </div>
                  <Badge
                    variant="destructive"
                    className="capitalize"
                  >
                    {alert.alert_type}
                  </Badge>
                </div>
                <p className="text-xs text-red-600 mt-2">
                  {new Date(alert.timestamp).toLocaleString()}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {lowAlerts.length > 0 && (
        <div>
          <h3 className="font-semibold text-yellow-600 mb-2 flex items-center gap-2">
            <TrendingDown className="w-4 h-4" />
            Low Level Alerts ({lowAlerts.length})
          </h3>
          <div className="space-y-2">
            {lowAlerts.map((alert) => (
              <div
                key={alert.id}
                className="p-3 rounded-lg border border-yellow-200 bg-yellow-50"
              >
                <div className="flex items-start justify-between">
                  <div>
                    <p className="font-medium text-sm text-yellow-900">
                      {alert.chemical_name}
                    </p>
                    <p className="text-xs text-yellow-700">
                      Staff: {alert.staff_name}
                    </p>
                  </div>
                  <Badge
                    variant="secondary"
                    className="capitalize"
                  >
                    {alert.alert_type}
                  </Badge>
                </div>
                <p className="text-xs text-yellow-600 mt-2">
                  {new Date(alert.timestamp).toLocaleString()}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {alerts.length === 0 && (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12">
            <CheckCircle className="w-12 h-12 text-green-500 mb-4 opacity-50" />
            <p className="text-muted-foreground">All allocations are normal</p>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

function AllocationHistoryTable({
  allocations,
}: {
  allocations: StaffAllocation[]
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">All Allocations</CardTitle>
        <CardDescription>Complete list of staff allocations</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b">
                <th className="text-left py-2 px-2">Staff</th>
                <th className="text-left py-2 px-2">Chemical</th>
                <th className="text-left py-2 px-2">Allocated</th>
                <th className="text-left py-2 px-2">Remaining</th>
                <th className="text-left py-2 px-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {allocations.map((alloc) => (
                <tr key={alloc.id} className="border-b hover:bg-muted/50">
                  <td className="py-2 px-2 text-foreground">{alloc.staff_name}</td>
                  <td className="py-2 px-2 text-foreground">{alloc.chemical_name}</td>
                  <td className="py-2 px-2 text-foreground">
                    {alloc.allocated_quantity} {alloc.unit}
                  </td>
                  <td className="py-2 px-2 text-foreground">
                    {alloc.current_quantity} {alloc.unit}
                  </td>
                  <td className="py-2 px-2">
                    <Badge
                      variant={
                        alloc.status === 'normal'
                          ? 'success'
                          : alloc.status === 'low'
                            ? 'secondary'
                            : 'destructive'
                      }
                      className="capitalize"
                    >
                      {alloc.status}
                    </Badge>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  )
}
