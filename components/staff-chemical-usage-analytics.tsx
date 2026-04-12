'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/lib/auth'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import { Badge } from '@/components/ui/badge'
import { AlertCircle, TrendingUp, Users, Zap } from 'lucide-react'

interface StaffUsageSummary {
  staff_id: number
  staff_name: string
  staff_email: string
  total_chemicals_issued: number
  total_chemicals_used: number
  chemicals_remaining: number
  efficiency_percentage: number
  area_treated_total: number
  usage_records_count: number
  chemicals: StaffChemicalDetail[]
}

interface StaffChemicalDetail {
  chemical_id: number
  chemical_name: string
  quantity_assigned: number
  quantity_used: number
  quantity_remaining: number
  efficiency: number
  last_usage_date: string | null
  usage_count: number
  total_area_treated: number
}

interface ChartData {
  name: string
  value: number
  efficiency?: number
}

export default function StaffChemicalUsageAnalytics() {
  const { user } = useAuth()
  const [staffSummaries, setStaffSummaries] = useState<StaffUsageSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedStaff, setSelectedStaff] = useState<StaffUsageSummary | null>(null)
  const [chartData, setChartData] = useState<ChartData[]>([])
  const [efficiencyData, setEfficiencyData] = useState<ChartData[]>([])

  useEffect(() => {
    loadStaffUsageAnalytics()
  }, [user])

  const loadStaffUsageAnalytics = async () => {
    if (!user) return

    try {
      setLoading(true)
      const supabase = createClient()

      // Get current user's role
      const userRole = user.user_roles?.name || ''
      const userRoleLower = userRole.toLowerCase()
      console.log('[v0] User role:', userRole)

      // Get all staff under this executive based on their role
      let staffQuery = supabase.from('qcc_users').select('id, full_name, email, department_id, region_id, zone_id')

      // Filter based on role to get subordinates
      if (userRoleLower.includes('head') && userRoleLower.includes('department')) {
        // HOD sees all staff in their department
        console.log('[v0] HOD filtering - department_id:', user.department_id)
        staffQuery = staffQuery.eq('department_id', user.department_id)
      } else if (userRoleLower.includes('regional') || userRoleLower.includes('rm')) {
        // Regional Manager sees all staff in their region
        console.log('[v0] RM filtering - region_id:', user.region_id)
        staffQuery = staffQuery.eq('region_id', user.region_id)
      } else if (userRoleLower.includes('district') || userRoleLower.includes('do')) {
        // District Officer sees all staff in their zone
        console.log('[v0] DO filtering - zone_id:', user.zone_id)
        staffQuery = staffQuery.eq('zone_id', user.zone_id)
      } else {
        // Head Office Executive sees all staff
        console.log('[v0] Executive - fetching all staff')
      }

      const { data: staffList, error: staffError } = await staffQuery

      if (staffError) {
        console.error('[v0] Error loading staff:', staffError)
        setStaffSummaries([])
        setLoading(false)
        return
      }

      console.log('[v0] Found staff:', staffList?.length || 0)

      // For each staff member, get their chemical usage summary
      const summaries: StaffUsageSummary[] = []

      for (const staff of staffList || []) {
        // Get staff issuances
        const { data: issuances } = await supabase
          .from('staff_issuances')
          .select('id, chemical_id, quantity_issued, quantity_remaining, measurement_unit')
          .eq('issued_to_staff_id', staff.id)
          .eq('is_deactivated', false)

        if (!issuances || issuances.length === 0) {
          console.log('[v0] No issuances for staff:', staff.id)
          continue
        }

        console.log('[v0] Staff', staff.full_name, 'has', issuances.length, 'issuances')

        const issuanceIds = issuances.map(i => i.id)
        const chemicalIds = [...new Set(issuances.map(i => i.chemical_id))]

        // Get usage records for these issuances
        const { data: usageRecords } = await supabase
          .from('staff_usage_records')
          .select('staff_issuance_id, quantity_used, usage_date, area_size')
          .in('staff_issuance_id', issuanceIds)

        console.log('[v0] Usage records for staff:', usageRecords?.length || 0)

        // Get chemical details
        const { data: chemicals } = await supabase
          .from('chemicals')
          .select('id, name, measurement_unit')
          .in('id', chemicalIds)

        const chemicalsMap = new Map(chemicals?.map(c => [c.id, c]) || [])

        // Calculate usage per chemical
        const usageByIssuance = new Map<number, { qty: number; area: number; count: number; lastDate: string | null }>()
        for (const usage of usageRecords || []) {
          const key = usage.staff_issuance_id
          const existing = usageByIssuance.get(key) || { qty: 0, area: 0, count: 0, lastDate: null }
          const usedQty = typeof usage.quantity_used === 'number' ? usage.quantity_used : parseFloat(usage.quantity_used || '0')
          const areaSize = typeof usage.area_size === 'number' ? usage.area_size : parseFloat(usage.area_size || '0')
          existing.qty += usedQty
          existing.area += areaSize
          existing.count += 1
          existing.lastDate = usage.usage_date > (existing.lastDate || '') ? usage.usage_date : existing.lastDate
          usageByIssuance.set(key, existing)
        }

        // Build chemical details
        const chemicalDetails: StaffChemicalDetail[] = issuances.map(issuance => {
          const usage = usageByIssuance.get(issuance.id) || { qty: 0, area: 0, count: 0, lastDate: null }
          const assigned = typeof issuance.quantity_issued === 'number' ? issuance.quantity_issued : parseFloat(issuance.quantity_issued || '0')
          const used = usage.qty
          const efficiency = assigned > 0 ? Math.round((used / assigned) * 100) : 0
          const remaining = typeof issuance.quantity_remaining === 'number' ? issuance.quantity_remaining : parseFloat(issuance.quantity_remaining || '0')

          return {
            chemical_id: issuance.chemical_id,
            chemical_name: chemicalsMap.get(issuance.chemical_id)?.name || 'Unknown',
            quantity_assigned: assigned,
            quantity_used: used,
            quantity_remaining: remaining > 0 ? remaining : Math.max(0, assigned - used),
            efficiency,
            last_usage_date: usage.lastDate,
            usage_count: usage.count,
            total_area_treated: usage.area,
          }
        })

        const totalAssigned = chemicalDetails.reduce((sum, c) => sum + c.quantity_assigned, 0)
        const totalUsed = chemicalDetails.reduce((sum, c) => sum + c.quantity_used, 0)
        const totalRemaining = chemicalDetails.reduce((sum, c) => sum + c.quantity_remaining, 0)
        const overallEfficiency = totalAssigned > 0 ? Math.round((totalUsed / totalAssigned) * 100) : 0
        const totalAreaTreated = chemicalDetails.reduce((sum, c) => sum + c.total_area_treated, 0)

        summaries.push({
          staff_id: staff.id,
          staff_name: staff.full_name || 'Unknown',
          staff_email: staff.email || '',
          total_chemicals_issued: chemicalDetails.length,
          total_chemicals_used: totalUsed,
          chemicals_remaining: totalRemaining,
          efficiency_percentage: overallEfficiency,
          area_treated_total: totalAreaTreated,
          usage_records_count: (usageRecords || []).length,
          chemicals: chemicalDetails,
        })
      }

      console.log('[v0] Final summaries:', summaries.length)
      setStaffSummaries(summaries)

      // Prepare chart data
      const chart = summaries.map(s => ({
        name: s.staff_name.substring(0, 12),
        value: s.efficiency_percentage,
        efficiency: s.efficiency_percentage,
      }))
      setEfficiencyData(chart)

      // Usage distribution chart
      const usage = summaries.map(s => ({
        name: s.staff_name.substring(0, 12),
        value: s.total_chemicals_used,
      }))
      setChartData(usage)

      if (summaries.length > 0) {
        setSelectedStaff(summaries[0])
      }
    } catch (error) {
      console.error('[v0] Error loading analytics:', error)
      setStaffSummaries([])
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <p className="text-gray-500">Loading analytics...</p>
      </div>
    )
  }

  if (staffSummaries.length === 0) {
    return (
      <div className="flex items-center justify-center h-96 border rounded-lg bg-gray-50">
        <div className="text-center">
          <AlertCircle className="mx-auto h-12 w-12 text-gray-400 mb-2" />
          <p className="text-gray-600">No staff chemical usage data available</p>
        </div>
      </div>
    )
  }

  const colors = ['#059669', '#10b981', '#34d399', '#6ee7b7', '#a7f3d0']

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Users className="h-4 w-4" />
              Total Staff
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{staffSummaries.length}</div>
            <p className="text-xs text-gray-500 mt-1">Under your supervision</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Zap className="h-4 w-4" />
              Avg Efficiency
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {Math.round(staffSummaries.reduce((sum, s) => sum + s.efficiency_percentage, 0) / staffSummaries.length)}%
            </div>
            <p className="text-xs text-gray-500 mt-1">Chemical usage rate</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <TrendingUp className="h-4 w-4" />
              Total Area Treated
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">
              {Math.round(staffSummaries.reduce((sum, s) => sum + s.area_treated_total, 0))}
            </div>
            <p className="text-xs text-gray-500 mt-1">m² across all staff</p>
          </CardContent>
        </Card>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Staff Efficiency Rate</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={efficiencyData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" angle={-45} textAnchor="end" height={80} />
                <YAxis />
                <Tooltip />
                <Bar dataKey="efficiency" fill="#059669" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Chemical Usage Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={chartData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, value }) => `${name}: ${value.toFixed(1)}`}
                  outerRadius={100}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={colors[index % colors.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Staff Summary Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Staff Chemical Usage Summary</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Staff Member</TableHead>
                  <TableHead className="text-right">Chemicals Issued</TableHead>
                  <TableHead className="text-right">Chemicals Used</TableHead>
                  <TableHead className="text-right">Remaining</TableHead>
                  <TableHead className="text-right">Efficiency %</TableHead>
                  <TableHead className="text-right">Area Treated (m²)</TableHead>
                  <TableHead className="text-right">Usage Records</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {staffSummaries.map(summary => (
                  <TableRow
                    key={summary.staff_id}
                    className="cursor-pointer hover:bg-gray-50"
                    onClick={() => setSelectedStaff(summary)}
                  >
                    <TableCell>
                      <div>
                        <p className="font-medium">{summary.staff_name}</p>
                        <p className="text-xs text-gray-500">{summary.staff_email}</p>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">{summary.total_chemicals_issued}</TableCell>
                    <TableCell className="text-right font-medium">{summary.total_chemicals_used.toFixed(2)}</TableCell>
                    <TableCell className="text-right">{summary.chemicals_remaining.toFixed(2)}</TableCell>
                    <TableCell className="text-right">
                      <Badge variant={summary.efficiency_percentage >= 80 ? 'default' : 'secondary'}>
                        {summary.efficiency_percentage}%
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">{Math.round(summary.area_treated_total)}</TableCell>
                    <TableCell className="text-right">{summary.usage_records_count}</TableCell>
                    <TableCell>
                      <Badge variant={summary.efficiency_percentage > 0 ? 'default' : 'outline'}>
                        {summary.efficiency_percentage > 0 ? 'Active' : 'Inactive'}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Selected Staff Detailed View */}
      {selectedStaff && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Detailed Chemical Usage - {selectedStaff.staff_name}
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Chemical</TableHead>
                    <TableHead className="text-right">Assigned</TableHead>
                    <TableHead className="text-right">Used</TableHead>
                    <TableHead className="text-right">Remaining</TableHead>
                    <TableHead className="text-right">Efficiency %</TableHead>
                    <TableHead className="text-right">Usage Times</TableHead>
                    <TableHead className="text-right">Area Treated (m²)</TableHead>
                    <TableHead>Last Used</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {selectedStaff.chemicals.map(chemical => (
                    <TableRow key={chemical.chemical_id}>
                      <TableCell className="font-medium">{chemical.chemical_name}</TableCell>
                      <TableCell className="text-right">{chemical.quantity_assigned.toFixed(2)}</TableCell>
                      <TableCell className="text-right">{chemical.quantity_used.toFixed(2)}</TableCell>
                      <TableCell className="text-right">{chemical.quantity_remaining.toFixed(2)}</TableCell>
                      <TableCell className="text-right">
                        <Badge variant={chemical.efficiency >= 80 ? 'default' : 'secondary'}>
                          {chemical.efficiency}%
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">{chemical.usage_count}</TableCell>
                      <TableCell className="text-right">{Math.round(chemical.total_area_treated)}</TableCell>
                      <TableCell className="text-sm">
                        {chemical.last_usage_date ? new Date(chemical.last_usage_date).toLocaleDateString() : 'Never'}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
