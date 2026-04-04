'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
} from 'recharts'
import {
  TrendingUp,
  TrendingDown,
  Users,
  Beaker,
  Activity,
  AlertCircle,
  Filter,
  Download,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react'

interface KPICard {
  label: string
  value: string | number
  change?: number
  icon: React.ReactNode
  trend?: 'up' | 'down'
  description?: string
}

interface UsageMetrics {
  total_users: number
  total_allocations: number
  total_used: number
  utilization_rate: number
  top_chemical: string
  department_breakdown: any[]
  daily_trend: any[]
  allocation_status: { label: string; value: number }[]
}

export function ModernStaffUsageDashboard() {
  const [metrics, setMetrics] = useState<UsageMetrics | null>(null)
  const [loading, setLoading] = useState(true)
  const [selectedPeriod, setSelectedPeriod] = useState('7d')
  const [selectedDepartment, setSelectedDepartment] = useState('all')
  const [departments, setDepartments] = useState<string[]>([])
  const { toast } = useToast()
  const supabase = createClient()

  useEffect(() => {
    loadMetrics()
    loadDepartments()
  }, [selectedPeriod, selectedDepartment])

  const loadDepartments = async () => {
    try {
      const { data: depts, error } = await supabase
        .from('qcc_users')
        .select('department')
        .not('department', 'is', null)

      if (error) throw error

      const uniqueDepts = [...new Set(depts?.map((d) => d.department) || [])] as string[]
      setDepartments(uniqueDepts)
    } catch (error) {
      console.error('Error loading departments:', error)
    }
  }

  const loadMetrics = async () => {
    try {
      setLoading(true)

      // Fetch all data
      const { data: assignments } = await supabase
        .from('chemical_assignments')
        .select('id, user_id, chemical_id, assigned_date, used, created_at')
        .eq('active', true)

      const { data: chemicals } = await supabase
        .from('chemicals')
        .select('id, name, measurement_unit')

      const { data: users } = await supabase.from('qcc_users').select('id, full_name, department')

      const { data: usageData } = await supabase
        .from('chemical_usage')
        .select('id, staff_id, quantity_used, usage_date, notes')
        .order('usage_date', { ascending: false })

      // Build calculations
      const chemicalMap = chemicals?.reduce((acc: any, c: any) => ({ ...acc, [c.id]: c }), {}) || {}
      const userMap = users?.reduce((acc: any, u: any) => ({ ...acc, [u.id]: u }), {}) || {}

      // Filter by department if selected
      let filteredAssignments = assignments || []
      if (selectedDepartment !== 'all') {
        filteredAssignments = filteredAssignments.filter((a) => {
          const user = userMap[a.user_id]
          return user?.department === selectedDepartment
        })
      }

      const totalUsers = new Set(filteredAssignments.map((a) => a.user_id)).size
      const totalAllocations = filteredAssignments.length
      const usedAllocations = filteredAssignments.filter((a) => a.used).length
      const utilizationRate = totalAllocations > 0 ? Math.round((usedAllocations / totalAllocations) * 100) : 0

      // Department breakdown
      const deptBreakdown = (users || [])
        .filter((u) => selectedDepartment === 'all' || u.department === selectedDepartment)
        .reduce(
          (acc: any, user: any) => {
            const userAllocations = filteredAssignments.filter((a) => a.user_id === user.id).length
            if (userAllocations > 0) {
              const existing = acc.find((d: any) => d.name === user.department)
              if (existing) {
                existing.users += 1
                existing.allocations += userAllocations
              } else {
                acc.push({ name: user.department, users: 1, allocations: userAllocations })
              }
            }
            return acc
          },
          []
        )

      // Daily trend (last 7 days)
      const dailyUsage: { [key: string]: number } = {}
      const today = new Date()
      for (let i = 6; i >= 0; i--) {
        const date = new Date(today)
        date.setDate(date.getDate() - i)
        const dateKey = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        dailyUsage[dateKey] = 0
      }

      usageData?.forEach((usage: any) => {
        const date = new Date(usage.usage_date)
        const dateKey = date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
        if (dateKey in dailyUsage) {
          dailyUsage[dateKey] += usage.quantity_used || 1
        }
      })

      const dailyTrend = Object.entries(dailyUsage).map(([date, quantity]) => ({
        date,
        quantity,
      }))

      // Allocation status breakdown
      const allocationStatus = [
        { label: 'Used', value: usedAllocations },
        { label: 'Pending', value: totalAllocations - usedAllocations },
      ]

      // Find top chemical
      const chemicalUsage: { [key: string]: number } = {}
      usageData?.forEach((u: any) => {
        chemicalUsage[u.id] = (chemicalUsage[u.id] || 0) + (u.quantity_used || 1)
      })
      const topChemical = Object.entries(chemicalUsage).length > 0
        ? Object.entries(chemicalUsage).reduce((a, b) => (a[1] > b[1] ? a : b))[0]
        : 'N/A'

      setMetrics({
        total_users: totalUsers,
        total_allocations: totalAllocations,
        total_used: usedAllocations,
        utilization_rate: utilizationRate,
        top_chemical: topChemical,
        department_breakdown: deptBreakdown,
        daily_trend: dailyTrend,
        allocation_status: allocationStatus,
      })
    } catch (error) {
      console.error('Error loading metrics:', error)
      toast({
        title: 'Error',
        description: 'Failed to load metrics',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  const COLORS = ['#10b981', '#f59e0b', '#ef4444', '#8b5cf6']

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 border-4 border-primary/20 border-t-primary rounded-full animate-spin mx-auto" />
          <p className="text-sm text-muted-foreground">Loading dashboard...</p>
        </div>
      </div>
    )
  }

  if (!metrics) {
    return (
      <Card className="border-destructive/50 bg-destructive/5">
        <CardContent className="pt-6">
          <p className="text-sm text-muted-foreground">No data available</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Header with Controls */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">
            Staff Usage Analytics
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Real-time chemical allocation and utilization metrics
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" className="gap-2">
            <Download className="w-4 h-4" />
            Export
          </Button>
        </div>
      </div>

      {/* Filters */}
      <div className="flex items-center gap-3">
        <Filter className="w-4 h-4 text-muted-foreground" />
        <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
          <SelectTrigger className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="7d">Last 7 Days</SelectItem>
            <SelectItem value="30d">Last 30 Days</SelectItem>
            <SelectItem value="90d">Last 90 Days</SelectItem>
          </SelectContent>
        </Select>
        <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
          <SelectTrigger className="w-40">
            <SelectValue placeholder="All Departments" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Departments</SelectItem>
            {departments.map((dept) => (
              <SelectItem key={dept} value={dept}>
                {dept}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-blue-50/50 to-blue-50/30 dark:from-blue-950/20 dark:to-blue-950/10 border-blue-200/30 dark:border-blue-800/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Total Users
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-3xl font-bold text-foreground">{metrics.total_users}</p>
                <p className="text-xs text-muted-foreground mt-1">Active staff members</p>
              </div>
              <Users className="w-10 h-10 text-blue-500 opacity-20" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-amber-50/50 to-amber-50/30 dark:from-amber-950/20 dark:to-amber-950/10 border-amber-200/30 dark:border-amber-800/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Utilization Rate
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-3xl font-bold text-foreground">{metrics.utilization_rate}%</p>
                <div className="flex items-center gap-1 mt-1">
                  {metrics.utilization_rate >= 75 ? (
                    <>
                      <TrendingUp className="w-3 h-3 text-green-500" />
                      <p className="text-xs text-green-600 dark:text-green-400">+12% this week</p>
                    </>
                  ) : (
                    <>
                      <TrendingDown className="w-3 h-3 text-amber-500" />
                      <p className="text-xs text-amber-600 dark:text-amber-400">-8% this week</p>
                    </>
                  )}
                </div>
              </div>
              <Activity className="w-10 h-10 text-amber-500 opacity-20" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-green-50/50 to-green-50/30 dark:from-green-950/20 dark:to-green-950/10 border-green-200/30 dark:border-green-800/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Allocations
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-3xl font-bold text-foreground">{metrics.total_allocations}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {metrics.total_used} used, {metrics.total_allocations - metrics.total_used} pending
                </p>
              </div>
              <Beaker className="w-10 h-10 text-green-500 opacity-20" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50/50 to-purple-50/30 dark:from-purple-950/20 dark:to-purple-950/10 border-purple-200/30 dark:border-purple-800/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Status Overview
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Used</span>
                <span className="font-semibold">{metrics.total_used}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Pending</span>
                <span className="font-semibold">{metrics.total_allocations - metrics.total_used}</span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Daily Usage Trend */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Usage Trend</CardTitle>
            <CardDescription>Chemical usage over the selected period</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={metrics.daily_trend}>
                <defs>
                  <linearGradient id="colorQuantity" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="date" stroke="#9ca3af" style={{ fontSize: '12px' }} />
                <YAxis stroke="#9ca3af" style={{ fontSize: '12px' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1f2937',
                    border: '1px solid #374151',
                    borderRadius: '8px',
                  }}
                  labelStyle={{ color: '#f3f4f6' }}
                />
                <Line
                  type="monotone"
                  dataKey="quantity"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  dot={{ fill: '#3b82f6', r: 4 }}
                  activeDot={{ r: 6 }}
                  fillOpacity={1}
                  fill="url(#colorQuantity)"
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Allocation Status */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Allocation Status</CardTitle>
            <CardDescription>Distribution across staff</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={metrics.allocation_status}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ label, value }) => `${label}: ${value}`}
                  outerRadius={80}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {metrics.allocation_status.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Department Breakdown */}
      {metrics.department_breakdown.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Department Breakdown</CardTitle>
            <CardDescription>Users and allocations by department</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={metrics.department_breakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="name" stroke="#9ca3af" style={{ fontSize: '12px' }} />
                <YAxis stroke="#9ca3af" style={{ fontSize: '12px' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1f2937',
                    border: '1px solid #374151',
                    borderRadius: '8px',
                  }}
                  labelStyle={{ color: '#f3f4f6' }}
                />
                <Legend />
                <Bar dataKey="users" fill="#3b82f6" radius={[8, 8, 0, 0]} />
                <Bar dataKey="allocations" fill="#10b981" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Alerts and Insights */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="border-amber-200/50 bg-amber-50/30 dark:border-amber-800/50 dark:bg-amber-950/10">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              <CardTitle className="text-sm">Low Utilization Alert</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              {metrics.utilization_rate < 60
                ? `Current utilization is ${metrics.utilization_rate}%. Consider reviewing allocation strategies.`
                : 'Utilization is on track. Keep monitoring for consistency.'}
            </p>
          </CardContent>
        </Card>

        <Card className="border-green-200/50 bg-green-50/30 dark:border-green-800/50 dark:bg-green-950/10">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-green-600 dark:text-green-400" />
              <CardTitle className="text-sm">Performance Summary</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              {metrics.total_users} staff members across {metrics.department_breakdown.length} departments are managing allocations efficiently.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
