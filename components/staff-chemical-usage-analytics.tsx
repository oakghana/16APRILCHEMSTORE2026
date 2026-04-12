'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/lib/auth'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts'
import { Badge } from '@/components/ui/badge'
import { AlertCircle, TrendingUp, Users, Zap, Filter } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'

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
  const [allStaffList, setAllStaffList] = useState<{ id: number; full_name: string }[]>([])
  const [allLocations, setAllLocations] = useState<{ id: number; name: string }[]>([])
  const [selectedStaffFilter, setSelectedStaffFilter] = useState<string>('all')
  const [selectedLocationFilter, setSelectedLocationFilter] = useState<string>('all')
  const [filteredSummaries, setFilteredSummaries] = useState<StaffUsageSummary[]>([])

  useEffect(() => {
    loadStaffUsageAnalytics()
  }, [user])

  useEffect(() => {
    // Apply filters
    let filtered = [...staffSummaries]

    if (selectedStaffFilter !== 'all') {
      filtered = filtered.filter(s => s.staff_id.toString() === selectedStaffFilter)
    }

    setFilteredSummaries(filtered)
    if (filtered.length > 0 && !filtered.find(s => s.staff_id === selectedStaff?.staff_id)) {
      setSelectedStaff(filtered[0])
    } else if (filtered.length === 0) {
      setSelectedStaff(null)
    }

    // Update charts
    const efficiency = filtered.map(s => ({
      name: s.staff_name.substring(0, 10),
      value: s.efficiency_percentage,
      efficiency: s.efficiency_percentage,
    }))
    setEfficiencyData(efficiency)

    const usage = filtered.map(s => ({
      name: s.staff_name.substring(0, 10),
      value: s.total_chemicals_used,
    }))
    setChartData(usage)
  }, [staffSummaries, selectedStaffFilter, selectedLocationFilter])

  const loadStaffUsageAnalytics = async () => {
    if (!user) return

    try {
      setLoading(true)
      const supabase = createClient()

      // Get ALL staff issuances
      const { data: allIssuances, error: issuancesError } = await supabase
        .from('staff_issuances')
        .select(`
          id,
          issued_to_staff_id,
          chemical_id,
          quantity_issued,
          quantity_remaining,
          measurement_unit,
          issue_date
        `)
        .eq('is_deactivated', false)

      if (issuancesError || !allIssuances || allIssuances.length === 0) {
        console.log('[v0] No issuances found or error:', issuancesError?.message)
        setStaffSummaries([])
        setLoading(false)
        return
      }

      // Get unique staff IDs
      const staffIds = [...new Set((allIssuances || []).map(i => i.issued_to_staff_id).filter(Boolean))]

      // Get staff details
      const { data: staffList } = await supabase
        .from('qcc_users')
        .select('id, full_name, email')
        .in('id', staffIds)

      // Store all staff for filter dropdown
      setAllStaffList(staffList || [])

      // Get usage records
      const issuanceIds = (allIssuances || []).map(i => i.id)
      const { data: allUsageRecords } = await supabase
        .from('staff_usage_records')
        .select('staff_issuance_id, quantity_used, usage_date, area_size')
        .in('staff_issuance_id', issuanceIds)

      // Get chemicals
      const chemicalIds = [...new Set((allIssuances || []).map(i => i.chemical_id).filter(Boolean))]
      const { data: chemicals } = await supabase
        .from('chemicals')
        .select('id, name, measurement_unit')
        .in('id', chemicalIds)

      // Get locations for filter
      const { data: locations } = await supabase
        .from('qcc_locations')
        .select('id, name')
        .order('name')

      setAllLocations(locations || [])

      const chemicalsMap = new Map(chemicals?.map(c => [c.id, c]) || [])
      const staffMap = new Map(staffList?.map(s => [s.id, s]) || [])

      // Group data by staff
      const issuancesByStaff = new Map<number, any[]>()
      for (const issuance of allIssuances) {
        if (!issuancesByStaff.has(issuance.issued_to_staff_id)) {
          issuancesByStaff.set(issuance.issued_to_staff_id, [])
        }
        issuancesByStaff.get(issuance.issued_to_staff_id)!.push(issuance)
      }

      const usageByIssuance = new Map<number, any[]>()
      for (const usage of allUsageRecords || []) {
        if (!usageByIssuance.has(usage.staff_issuance_id)) {
          usageByIssuance.set(usage.staff_issuance_id, [])
        }
        usageByIssuance.get(usage.staff_issuance_id)!.push(usage)
      }

      // Build summaries
      const summaries: StaffUsageSummary[] = []

      for (const [staffId, issuances] of issuancesByStaff) {
        const staffUser = staffMap.get(staffId)
        if (!staffUser) continue

        const chemicals: StaffChemicalDetail[] = []
        let totalAssigned = 0
        let totalUsed = 0
        let totalRemaining = 0
        let totalArea = 0
        let lastUsageDate: string | null = null

        for (const issuance of issuances) {
          const usageRecords = usageByIssuance.get(issuance.id) || []
          let usedQty = 0
          let areaSize = 0
          let usageCount = 0

          for (const usage of usageRecords) {
            const qty = typeof usage.quantity_used === 'number' ? usage.quantity_used : parseFloat(usage.quantity_used || '0')
            const area = typeof usage.area_size === 'number' ? usage.area_size : parseFloat(usage.area_size || '0')
            usedQty += qty
            areaSize += area
            usageCount += 1
            if (!lastUsageDate || usage.usage_date > lastUsageDate) {
              lastUsageDate = usage.usage_date
            }
          }

          const assigned = typeof issuance.quantity_issued === 'number' ? issuance.quantity_issued : parseFloat(issuance.quantity_issued || '0')
          const remaining = typeof issuance.quantity_remaining === 'number' ? issuance.quantity_remaining : parseFloat(issuance.quantity_remaining || '0')
          const efficiency = assigned > 0 ? Math.round((usedQty / assigned) * 100) : 0

          chemicals.push({
            chemical_id: issuance.chemical_id,
            chemical_name: chemicalsMap.get(issuance.chemical_id)?.name || 'Unknown',
            quantity_assigned: assigned,
            quantity_used: usedQty,
            quantity_remaining: remaining > 0 ? remaining : Math.max(0, assigned - usedQty),
            efficiency,
            last_usage_date: lastUsageDate,
            usage_count: usageCount,
            total_area_treated: areaSize,
          })

          totalAssigned += assigned
          totalUsed += usedQty
          totalRemaining += remaining > 0 ? remaining : Math.max(0, assigned - usedQty)
          totalArea += areaSize
        }

        const overallEfficiency = totalAssigned > 0 ? Math.round((totalUsed / totalAssigned) * 100) : 0

        summaries.push({
          staff_id: staffId,
          staff_name: staffUser.full_name || 'Unknown',
          staff_email: staffUser.email || '',
          total_chemicals_issued: chemicals.length,
          total_chemicals_used: totalUsed,
          chemicals_remaining: totalRemaining,
          efficiency_percentage: overallEfficiency,
          area_treated_total: totalArea,
          usage_records_count: allUsageRecords?.length || 0,
          chemicals,
        })
      }

      setStaffSummaries(summaries)

      const efficiency = summaries.map(s => ({
        name: s.staff_name.substring(0, 10),
        value: s.efficiency_percentage,
        efficiency: s.efficiency_percentage,
      }))
      setEfficiencyData(efficiency)

      const usage = summaries.map(s => ({
        name: s.staff_name.substring(0, 10),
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
  const avgEfficiency = filteredSummaries.length > 0 
    ? Math.round(filteredSummaries.reduce((sum, s) => sum + s.efficiency_percentage, 0) / filteredSummaries.length)
    : 0
  const totalAreaTreated = Math.round(filteredSummaries.reduce((sum, s) => sum + s.area_treated_total, 0))
  const totalUsed = filteredSummaries.reduce((sum, s) => sum + s.total_chemicals_used, 0)

  return (
    <div className="space-y-6">
      {/* Filter Controls */}
      <div className="flex flex-col gap-4 p-4 border rounded-lg bg-card">
        <div className="flex items-center gap-2 mb-2">
          <Filter className="h-5 w-5 text-muted-foreground" />
          <h3 className="font-semibold">Filters</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-sm font-medium mb-2">Staff Member</label>
            <Select value={selectedStaffFilter} onValueChange={setSelectedStaffFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Select staff" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Staff</SelectItem>
                {allStaffList.map(staff => (
                  <SelectItem key={staff.id} value={staff.id.toString()}>
                    {staff.full_name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-2">Location</label>
            <Select value={selectedLocationFilter} onValueChange={setSelectedLocationFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Select location" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Locations</SelectItem>
                {allLocations.map(location => (
                  <SelectItem key={location.id} value={location.id.toString()}>
                    {location.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
        {(selectedStaffFilter !== 'all' || selectedLocationFilter !== 'all') && (
          <Button 
            variant="outline" 
            size="sm"
            onClick={() => {
              setSelectedStaffFilter('all')
              setSelectedLocationFilter('all')
            }}
          >
            Clear Filters
          </Button>
        )}
      </div>
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Users className="h-4 w-4" />
              Total Staff
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{filteredSummaries.length}</div>
            <p className="text-xs text-gray-500 mt-1">With usage records</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <Zap className="h-4 w-4" />
              Total Used
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalUsed.toFixed(1)}</div>
            <p className="text-xs text-gray-500 mt-1">Total units</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <TrendingUp className="h-4 w-4" />
              Avg Efficiency
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{avgEfficiency}%</div>
            <p className="text-xs text-gray-500 mt-1">Chemical usage rate</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-sm">
              <TrendingUp className="h-4 w-4" />
              Area Treated
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{totalAreaTreated}</div>
            <p className="text-xs text-gray-500 mt-1">m² total</p>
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
                {filteredSummaries.map(summary => (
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
                      <TableCell className="text-right">{chemical.total_area_treated.toFixed(1)}</TableCell>
                      <TableCell>
                        {chemical.last_usage_date
                          ? new Date(chemical.last_usage_date).toLocaleDateString()
                          : 'Never'}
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
