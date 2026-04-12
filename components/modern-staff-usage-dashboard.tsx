'use client'

import { useEffect, useMemo, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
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
  MapPin,
  FlaskConical,
} from 'lucide-react'

type PeriodKey = '7d' | '30d' | '90d'

type DepartmentPoint = {
  name: string
  users: number
  allocations: number
}

type TrendPoint = {
  date: string
  quantity: number
}

type AllocationPoint = {
  label: string
  value: number
}

type LocationPoint = {
  name: string
  quantity: number
  records: number
}

type ChemicalPoint = {
  name: string
  quantity: number
}

interface UsageMetrics {
  total_users: number
  total_allocations: number
  total_used: number
  utilization_rate: number
  total_quantity_used: number
  total_quantity_assigned: number
  location_count: number
  expiring_soon_count: number
  expired_unused_count: number
  top_chemical: string
  top_location: string
  department_breakdown: DepartmentPoint[]
  daily_trend: TrendPoint[]
  allocation_status: AllocationPoint[]
  location_breakdown: LocationPoint[]
  chemical_quantity_breakdown: ChemicalPoint[]
}

const PERIOD_DAYS: Record<PeriodKey, number> = {
  '7d': 7,
  '30d': 30,
  '90d': 90,
}

const CHART_COLORS = ['#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#3b82f6', '#06b6d4']

function formatDayLabel(date: Date) {
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function normalizeString(value: string | null | undefined) {
  return (value || '').trim() || 'Unassigned'
}

export function ModernStaffUsageDashboard({ fixedLocationId }: { fixedLocationId?: number | null } = {}) {
  const { toast } = useToast()
  const supabase = createClient()

  const [loading, setLoading] = useState(true)
  const [metrics, setMetrics] = useState<UsageMetrics | null>(null)

  const [selectedPeriod, setSelectedPeriod] = useState<PeriodKey>('7d')
  const [selectedDepartment, setSelectedDepartment] = useState('all')
  const [selectedLocation, setSelectedLocation] = useState('all')
  const hasFixedLocationScope = fixedLocationId != null

  const [departments, setDepartments] = useState<string[]>([])
  const [locations, setLocations] = useState<Array<{ id: number; name: string }>>([])

  const selectedLocationName = useMemo(() => {
    if (selectedLocation === 'all') return 'All Locations'
    const found = locations.find((loc) => String(loc.id) === selectedLocation)
    return found?.name || 'Selected Location'
  }, [selectedLocation, locations])

  useEffect(() => {
    if (fixedLocationId != null) {
      setSelectedLocation(String(fixedLocationId))
    }
  }, [fixedLocationId])

  useEffect(() => {
    const loadFilters = async () => {
      try {
        const [{ data: userRows, error: userErr }, { data: locationRows, error: locationErr }] = await Promise.all([
          supabase.from('qcc_users').select('department').not('department', 'is', null),
          supabase.from('qcc_locations').select('id, name').eq('active', true).order('name', { ascending: true }),
        ])

        if (userErr) throw userErr
        if (locationErr) throw locationErr

        const deptList = ([...new Set(((userRows || []) as any[]).map((row: any) => normalizeString(row.department)))] as string[])
          .filter((dept) => Boolean(dept))
          .sort((a, b) => a.localeCompare(b))

        const scopedLocations = fixedLocationId != null
          ? (locationRows || []).filter((loc: any) => Number(loc.id) === Number(fixedLocationId))
          : (locationRows || [])

        setDepartments(deptList)
        setLocations(scopedLocations)
      } catch (error) {
        console.error('Error loading analytics filters:', error)
      }
    }

    void loadFilters()
  }, [supabase, fixedLocationId])

  useEffect(() => {
    const loadMetrics = async () => {
      try {
        setLoading(true)

        const loadStaffIssuances = async () => {
          // Some deployments may not have expiry_date or issuance_date on chemical_issuances.
          const primary = await supabase
            .from('chemical_issuances')
            .select('id, issued_to, number_of_units, expiry_date, to_location_id, issuance_date')

          if (!primary.error) {
            return primary
          }

          const fallback = await supabase
            .from('chemical_issuances')
            .select('id, issued_to, number_of_units, to_location_id, created_at')

          if (fallback.error) {
            throw fallback.error
          }

          const normalized = (fallback.data || []).map((row: any) => ({
            ...row,
            expiry_date: null,
            issuance_date: row.created_at || null,
          }))

          return { data: normalized, error: null }
        }

        const cutoffDate = new Date()
        cutoffDate.setHours(0, 0, 0, 0)
        cutoffDate.setDate(cutoffDate.getDate() - (PERIOD_DAYS[selectedPeriod] - 1))

        const staffIssuancesRes = await loadStaffIssuances()

        const [
          { data: assignments, error: assignmentsError },
          { data: chemicals, error: chemicalsError },
          { data: users, error: usersError },
          { data: usages, error: usagesError },
          { data: issuances, error: issuancesError },
          { data: locationRows, error: locationsError },
          { data: staffIssuanceRecords, error: staffIssuancesError },
          { data: staffUsageRecords, error: staffUsagesError },
        ] = await Promise.all([
          supabase
            .from('chemical_assignments')
            .select('id, user_id, chemical_id, assigned_date, used, created_at')
            .eq('active', true),
          supabase.from('chemicals').select('id, name'),
          supabase.from('qcc_users').select('id, department, location_id, full_name, region_id, zone_id, department_id'),
          supabase
            .from('chemical_usage')
            .select('id, staff_id, issuance_id, quantity_used, usage_date')
            .order('usage_date', { ascending: false }),
          supabase.from('chemical_issuances').select('id, chemical_id, number_of_units, from_location_id, to_location_id'),
          supabase.from('qcc_locations').select('id, name'),
          supabase
            .from('staff_issuances')
            .select('id, chemical_id, issued_to_staff_id, quantity_issued, quantity_remaining, issue_date, is_deactivated')
            .eq('is_deactivated', false),
          supabase
            .from('staff_usage_records')
            .select('id, staff_issuance_id, quantity_used, usage_date')
            .order('usage_date', { ascending: false }),
        ])

        const staffIssuances = staffIssuancesRes.data || []

        if (assignmentsError) throw assignmentsError
        if (chemicalsError) throw chemicalsError
        if (usersError) throw usersError
        if (usagesError) throw usagesError
        if (issuancesError) throw issuancesError
        if (locationsError) throw locationsError
        if (staffIssuancesError) throw staffIssuancesError
        if (staffUsagesError) throw staffUsagesError

        const userMap = new Map<number, any>(((users || []) as any[]).map((u: any) => [Number(u.id), u]))
        const issuanceMap = new Map<number, any>(((issuances || []) as any[]).map((i: any) => [Number(i.id), i]))
        const chemicalMap = new Map<number, string>(((chemicals || []) as any[]).map((c: any) => [Number(c.id), String(c.name || 'Unknown Chemical')]))
        const locationMap = new Map<number, string>(((locationRows || []) as any[]).map((loc: any) => [Number(loc.id), String(loc.name || 'Unknown Location')]))

        const matchDepartment = (userId: number) => {
          if (selectedDepartment === 'all') return true
          const user = userMap.get(userId)
          return normalizeString(user?.department) === selectedDepartment
        }

        const matchLocation = (userId: number, issuanceId?: number | null) => {
          if (selectedLocation === 'all') return true
          const wanted = Number(selectedLocation)
          const user = userMap.get(userId)
          if (user?.location_id === wanted) return true

          const issuance = issuanceId ? issuanceMap.get(issuanceId) : null
          if (!issuance) return false
          return issuance.to_location_id === wanted || issuance.from_location_id === wanted
        }

        const matchDate = (dateValue?: string | null) => {
          if (!dateValue) return false
          const d = new Date(dateValue)
          if (Number.isNaN(d.getTime())) return false
          return d >= cutoffDate
        }

        const filteredAssignments = (assignments || []).filter((a: any) => {
          if (!matchDepartment(a.user_id)) return false
          if (!matchLocation(a.user_id)) return false
          return matchDate(a.assigned_date || a.created_at)
        })

        const filteredUsages = (usages || []).filter((u: any) => {
          if (!matchDepartment(u.staff_id)) return false
          if (!matchLocation(u.staff_id, u.issuance_id)) return false
          return matchDate(u.usage_date)
        })

        // Build staff issuance map
        const staffIssuanceMap = new Map<number, any>(((staffIssuanceRecords || []) as any[]).map((i: any) => [Number(i.id), i]))

        // Process staff usage records
        const filteredStaffUsages = (staffUsageRecords || []).filter((u: any) => {
          if (!matchDate(u.usage_date)) return false
          const issuance = staffIssuanceMap.get(u.staff_issuance_id)
          if (!issuance) return false
          const staffUser = userMap.get(issuance.issued_to_staff_id)
          if (!matchDepartment(issuance.issued_to_staff_id)) return false
          if (!matchLocation(issuance.issued_to_staff_id)) return false
          return true
        })

        const usedAllocations = filteredAssignments.filter((a: any) => Boolean(a.used)).length
        const totalAllocations = filteredAssignments.length
        const utilizationRate = totalAllocations > 0 ? Math.round((usedAllocations / totalAllocations) * 100) : 0

        const uniqueUsers = new Set<number>()
        const dailyMap = new Map<string, number>()
        const locationQuantityMap = new Map<string, { quantity: number; records: number }>()
        const chemicalQuantityMap = new Map<string, number>()

        let totalQuantityUsed = 0
        const issuanceIdsUsed = new Set<number>()

        filteredUsages.forEach((usage: any) => {
          const quantity = Number(usage.quantity_used || 0)
          const usageDate = new Date(usage.usage_date)
          const dayKey = formatDayLabel(usageDate)

          uniqueUsers.add(usage.staff_id)
          dailyMap.set(dayKey, (dailyMap.get(dayKey) || 0) + quantity)
          totalQuantityUsed += quantity

          if (usage.issuance_id) issuanceIdsUsed.add(usage.issuance_id)

          const user = userMap.get(usage.staff_id)
          const issuance = usage.issuance_id ? issuanceMap.get(usage.issuance_id) : null
          const locationId = user?.location_id || issuance?.to_location_id || issuance?.from_location_id
          const locationName = locationMap.get(locationId) || 'Unknown Location'

          const locationAgg = locationQuantityMap.get(locationName) || { quantity: 0, records: 0 }
          locationAgg.quantity += quantity
          locationAgg.records += 1
          locationQuantityMap.set(locationName, locationAgg)

          const chemId = issuance?.chemical_id
          const chemicalName = chemicalMap.get(chemId) || 'Unknown Chemical'
          chemicalQuantityMap.set(chemicalName, (chemicalQuantityMap.get(chemicalName) || 0) + quantity)
        })

        // Process staff usage records
        filteredStaffUsages.forEach((usage: any) => {
          const quantity = Number(usage.quantity_used || 0)
          const usageDate = new Date(usage.usage_date)
          const dayKey = formatDayLabel(usageDate)

          const issuance = staffIssuanceMap.get(usage.staff_issuance_id)
          if (issuance) {
            uniqueUsers.add(issuance.issued_to_staff_id)
            dailyMap.set(dayKey, (dailyMap.get(dayKey) || 0) + quantity)
            totalQuantityUsed += quantity

            const user = userMap.get(issuance.issued_to_staff_id)
            const locationId = user?.location_id
            const locationName = locationMap.get(locationId) || 'Unknown Location'

            const locationAgg = locationQuantityMap.get(locationName) || { quantity: 0, records: 0 }
            locationAgg.quantity += quantity
            locationAgg.records += 1
            locationQuantityMap.set(locationName, locationAgg)

            const chemicalName = chemicalMap.get(issuance.chemical_id) || 'Unknown Chemical'
            chemicalQuantityMap.set(chemicalName, (chemicalQuantityMap.get(chemicalName) || 0) + quantity)
          }
        })

        let totalQuantityAssigned = 0
        issuanceIdsUsed.forEach((id) => {
          const issuance = issuanceMap.get(id)
          totalQuantityAssigned += Number(issuance?.number_of_units || 0)
        })

        // Add staff issuances that have usage
        filteredStaffUsages.forEach((usage: any) => {
          const issuance = staffIssuanceMap.get(usage.staff_issuance_id)
          if (issuance) {
            totalQuantityAssigned += Number(issuance.quantity_issued || 0)
          }
        })

        const windowDays = PERIOD_DAYS[selectedPeriod]
        const dailyTrend: TrendPoint[] = []
        for (let i = windowDays - 1; i >= 0; i--) {
          const d = new Date()
          d.setHours(0, 0, 0, 0)
          d.setDate(d.getDate() - i)
          const label = formatDayLabel(d)
          dailyTrend.push({ date: label, quantity: Number((dailyMap.get(label) || 0).toFixed(2)) })
        }

        const departmentBreakdown = (users || []).reduce((acc: DepartmentPoint[], user: any) => {
          if (selectedDepartment !== 'all' && normalizeString(user.department) !== selectedDepartment) return acc
          if (selectedLocation !== 'all' && Number(user.location_id) !== Number(selectedLocation)) return acc

          const allocationsForUser = filteredAssignments.filter((a: any) => a.user_id === user.id).length
          if (!allocationsForUser) return acc

          const deptName = normalizeString(user.department)
          const existing = acc.find((item) => item.name === deptName)
          if (existing) {
            existing.users += 1
            existing.allocations += allocationsForUser
          } else {
            acc.push({ name: deptName, users: 1, allocations: allocationsForUser })
          }
          return acc
        }, [])

        const locationBreakdown: LocationPoint[] = Array.from(locationQuantityMap.entries())
          .map(([name, value]) => ({
            name,
            quantity: Number(value.quantity.toFixed(2)),
            records: value.records,
          }))
          .sort((a, b) => b.quantity - a.quantity)

        const chemicalBreakdown: ChemicalPoint[] = Array.from(chemicalQuantityMap.entries())
          .map(([name, quantity]) => ({ name, quantity: Number(quantity.toFixed(2)) }))
          .sort((a, b) => b.quantity - a.quantity)
          .slice(0, 10)

        const topChemical = chemicalBreakdown[0]?.name || 'N/A'
        const topLocation = locationBreakdown[0]?.name || 'N/A'

        const usageTotalsByIssuance = (usages || []).reduce((acc: Record<number, number>, row: any) => {
          const key = Number(row.issuance_id)
          acc[key] = (acc[key] || 0) + Number(row.quantity_used || 0)
          return acc
        }, {})

        const today = new Date()
        today.setHours(0, 0, 0, 0)

        const scopedOutstanding = (staffIssuances || []).filter((item: any) => {
          const staffId = Number(item.issued_to || 0)
          if (!staffId) return false
          if (!matchDepartment(staffId)) return false
          if (!matchLocation(staffId, Number(item.id))) return false

          const assignedQty = Number(item.number_of_units || 0)
          const usedQty = Number(usageTotalsByIssuance[Number(item.id)] || 0)
          return Math.max(0, assignedQty - usedQty) > 0
        })

        let expiringSoonCount = 0
        let expiredUnusedCount = 0

        for (const issuance of scopedOutstanding) {
          if (!issuance.expiry_date) continue
          const expiry = new Date(issuance.expiry_date)
          if (Number.isNaN(expiry.getTime())) continue
          expiry.setHours(0, 0, 0, 0)

          const daysToExpiry = Math.ceil((expiry.getTime() - today.getTime()) / (1000 * 60 * 60 * 24))
          if (daysToExpiry < 0) {
            expiredUnusedCount += 1
          } else if (daysToExpiry <= 30) {
            expiringSoonCount += 1
          }
        }

        setMetrics({
          total_users: uniqueUsers.size,
          total_allocations: totalAllocations,
          total_used: usedAllocations,
          utilization_rate: utilizationRate,
          total_quantity_used: Number(totalQuantityUsed.toFixed(2)),
          total_quantity_assigned: Number(totalQuantityAssigned.toFixed(2)),
          location_count: locationBreakdown.length,
          expiring_soon_count: expiringSoonCount,
          expired_unused_count: expiredUnusedCount,
          top_chemical: topChemical,
          top_location: topLocation,
          department_breakdown: departmentBreakdown,
          daily_trend: dailyTrend,
          allocation_status: [
            { label: 'Used', value: usedAllocations },
            { label: 'Pending', value: Math.max(0, totalAllocations - usedAllocations) },
          ],
          location_breakdown: locationBreakdown,
          chemical_quantity_breakdown: chemicalBreakdown,
        })
      } catch (error) {
        console.error('Error loading metrics:', error)
        toast({
          title: 'Error',
          description: 'Failed to load analytics metrics',
          variant: 'destructive',
        })
      } finally {
        setLoading(false)
      }
    }

    void loadMetrics()
  }, [selectedPeriod, selectedDepartment, selectedLocation, supabase, toast])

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
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground">Staff Usage Analytics</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Location-based chemical usage and quantity analytics
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button variant="outline" size="sm" className="gap-2">
            <Download className="w-4 h-4" />
            Export
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Filter className="w-4 h-4 text-muted-foreground" />
        <Select value={selectedPeriod} onValueChange={(v: PeriodKey) => setSelectedPeriod(v)}>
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
          <SelectTrigger className="w-44">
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

        <Select value={selectedLocation} onValueChange={setSelectedLocation} disabled={hasFixedLocationScope}>
          <SelectTrigger className="w-56">
            <SelectValue placeholder="All Locations" />
          </SelectTrigger>
          <SelectContent>
            {!hasFixedLocationScope && <SelectItem value="all">All Locations</SelectItem>}
            {locations.map((loc) => (
              <SelectItem key={loc.id} value={String(loc.id)}>
                {loc.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-6 gap-4">
        <Card className="bg-gradient-to-br from-blue-50/50 to-blue-50/30 dark:from-blue-950/20 dark:to-blue-950/10 border-blue-200/30 dark:border-blue-800/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active Users</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-3xl font-bold text-foreground">{metrics.total_users}</p>
                <p className="text-xs text-muted-foreground mt-1">With usage records</p>
              </div>
              <Users className="w-10 h-10 text-blue-500 opacity-20" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-emerald-50/50 to-emerald-50/30 dark:from-emerald-950/20 dark:to-emerald-950/10 border-emerald-200/30 dark:border-emerald-800/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Quantity Used</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-3xl font-bold text-foreground">{metrics.total_quantity_used}</p>
                <p className="text-xs text-muted-foreground mt-1">Total units consumed</p>
              </div>
              <FlaskConical className="w-10 h-10 text-emerald-500 opacity-20" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-amber-50/50 to-amber-50/30 dark:from-amber-950/20 dark:to-amber-950/10 border-amber-200/30 dark:border-amber-800/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Assigned Quantity</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-3xl font-bold text-foreground">{metrics.total_quantity_assigned}</p>
                <p className="text-xs text-muted-foreground mt-1">Allocated units</p>
              </div>
              <Beaker className="w-10 h-10 text-amber-500 opacity-20" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50/50 to-purple-50/30 dark:from-purple-950/20 dark:to-purple-950/10 border-purple-200/30 dark:border-purple-800/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Utilization Rate</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-3xl font-bold text-foreground">{metrics.utilization_rate}%</p>
                <div className="flex items-center gap-1 mt-1">
                  {metrics.utilization_rate >= 75 ? (
                    <>
                      <TrendingUp className="w-3 h-3 text-green-500" />
                      <p className="text-xs text-green-600 dark:text-green-400">Strong usage</p>
                    </>
                  ) : (
                    <>
                      <TrendingDown className="w-3 h-3 text-amber-500" />
                      <p className="text-xs text-amber-600 dark:text-amber-400">Needs attention</p>
                    </>
                  )}
                </div>
              </div>
              <Activity className="w-10 h-10 text-purple-500 opacity-20" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-sky-50/50 to-sky-50/30 dark:from-sky-950/20 dark:to-sky-950/10 border-sky-200/30 dark:border-sky-800/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Locations Active</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-3xl font-bold text-foreground">{metrics.location_count}</p>
                <p className="text-xs text-muted-foreground mt-1">{selectedLocationName}</p>
              </div>
              <MapPin className="w-10 h-10 text-sky-500 opacity-20" />
            </div>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-orange-50/50 to-orange-50/30 dark:from-orange-950/20 dark:to-orange-950/10 border-orange-200/30 dark:border-orange-800/30">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Expiring Soon</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-3xl font-bold text-foreground">{metrics.expiring_soon_count}</p>
                <p className="text-xs text-muted-foreground mt-1">Outstanding issues in 30 days</p>
              </div>
              <AlertCircle className="w-10 h-10 text-orange-500 opacity-20" />
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">Usage Trend</CardTitle>
            <CardDescription>Daily quantity used for selected filters</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={metrics.daily_trend}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="date" stroke="#9ca3af" style={{ fontSize: '12px' }} />
                <YAxis stroke="#9ca3af" style={{ fontSize: '12px' }} />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="quantity"
                  stroke="#3b82f6"
                  strokeWidth={2}
                  dot={{ fill: '#3b82f6', r: 3 }}
                  activeDot={{ r: 5 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Allocation Status</CardTitle>
            <CardDescription>Used vs pending allocations</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={metrics.allocation_status}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ label, value }: any) => `${label}: ${value}`}
                  outerRadius={80}
                  dataKey="value"
                >
                  {metrics.allocation_status.map((entry, index) => (
                    <Cell key={`${entry.label}-${index}`} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Usage by Location</CardTitle>
            <CardDescription>Quantity consumed per location</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={320}>
              <BarChart data={metrics.location_breakdown.slice(0, 10)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="name" stroke="#9ca3af" style={{ fontSize: '12px' }} />
                <YAxis stroke="#9ca3af" style={{ fontSize: '12px' }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="quantity" fill="#10b981" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Top Chemicals by Quantity</CardTitle>
            <CardDescription>Most consumed chemicals in selected scope</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={320}>
              <BarChart data={metrics.chemical_quantity_breakdown.slice(0, 10)}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" vertical={false} />
                <XAxis dataKey="name" stroke="#9ca3af" style={{ fontSize: '12px' }} />
                <YAxis stroke="#9ca3af" style={{ fontSize: '12px' }} />
                <Tooltip />
                <Legend />
                <Bar dataKey="quantity" fill="#3b82f6" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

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
                <Tooltip />
                <Legend />
                <Bar dataKey="users" fill="#8b5cf6" radius={[8, 8, 0, 0]} />
                <Bar dataKey="allocations" fill="#f59e0b" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card className="border-amber-200/50 bg-amber-50/30 dark:border-amber-800/50 dark:bg-amber-950/10">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400" />
              <CardTitle className="text-sm">Location Insight</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Highest usage location: <span className="font-medium text-foreground">{metrics.top_location}</span>. Apply the location filter to inspect each site independently.
            </p>
          </CardContent>
        </Card>

        <Card className="border-green-200/50 bg-green-50/30 dark:border-green-800/50 dark:bg-green-950/10">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-5 h-5 text-green-600 dark:text-green-400" />
              <CardTitle className="text-sm">Chemical Quantity Insight</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Top chemical by consumed quantity: <span className="font-medium text-foreground">{metrics.top_chemical}</span>. Total used is <span className="font-medium text-foreground">{metrics.total_quantity_used}</span> units in the selected period.
            </p>
          </CardContent>
        </Card>

        <Card className="border-red-200/50 bg-red-50/30 dark:border-red-900/40 dark:bg-red-950/10">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400" />
              <CardTitle className="text-sm">Expiry Risk</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Expired but still outstanding staff issuances: <span className="font-medium text-foreground">{metrics.expired_unused_count}</span>. Use this to verify field usage and trigger follow-up checks.
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
