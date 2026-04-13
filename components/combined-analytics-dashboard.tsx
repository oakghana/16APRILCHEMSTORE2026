'use client'

import { useState, useEffect, useCallback } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { LineChart, Line, BarChart, Bar, ScatterChart, Scatter, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, AreaChart, Area, ComposedChart, Cell, LabelList } from 'recharts'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/lib/auth'
import { Button } from '@/components/ui/button'
import { Download, FileText, FileSpreadsheet } from 'lucide-react'
import { Badge } from '@/components/ui/badge'

interface AnalyticsDashboardProps {
  isHeadOfficeKeeper?: boolean
  isExecutive?: boolean
  isAccountHead?: boolean
  isHOD?: boolean
  isRegionalKeeper?: boolean
  isDistrictKeeper?: boolean
  isZonalOfficer?: boolean
  userLocationId?: number
  userRegionId?: number
  userZoneId?: number
}

const COLORS = ['#059669', '#f59e0b', '#dc2626', '#0891b2', '#8b5cf6', '#ec4899', '#06b6d4', '#14b8a6']

const compactLocationLabel = (value: any) => {
  const text = String(value || '').trim()
  if (!text) return ''
  return text.length > 16 ? `${text.slice(0, 14)}...` : text
}

interface StockRecord {
  chemical_name: string
  location_name: string
  current_stock: number
  minimum_stock: number
  maximum_stock: number
  reserved_stock: number
  status: 'Critical' | 'Low' | 'Adequate' | 'Optimal'
  last_updated: string
}

interface AllocationRecord {
  allocation_id: string
  chemical_name: string
  location_name: string
  allocated_qty: number
  allocated_date: string
  status: 'Pending' | 'Confirmed' | 'Used' | 'Cancelled'
  remarks: string
}

interface StockMovement {
  date: string
  opening_stock: number
  receipts: number
  issuances: number
  closing_stock: number
  location_name: string
}

interface ReportData {
  period: string
  location: string
  opening_stock: number
  total_receipts: number
  total_issuances: number
  closing_stock: number
  average_daily_usage: number
  stock_value: number
}

export function CombinedAnalyticsDashboard({
  isHeadOfficeKeeper = false,
  isExecutive = false,
  isAccountHead = false,
  isHOD = false,
  isRegionalKeeper = false,
  isDistrictKeeper = false,
  isZonalOfficer = false,
  userLocationId,
  userRegionId,
  userZoneId,
}: AnalyticsDashboardProps) {
  const { user } = useAuth()
  const supabase = createClient()

  const [stockRecords, setStockRecords] = useState<StockRecord[]>([])
  const [allocationRecords, setAllocationRecords] = useState<AllocationRecord[]>([])
  const [movementData, setMovementData] = useState<StockMovement[]>([])
  const [reportData, setReportData] = useState<ReportData[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('stock')
  const [dateRange, setDateRange] = useState('30d')
  const [selectedLocation, setSelectedLocation] = useState<number | null>(null)
  const [availableLocations, setAvailableLocations] = useState<Array<{ id: number; name: string }>>([])
  const [locationsLoading, setLocationsLoading] = useState(true)

  const isHeadOffice = isHeadOfficeKeeper || isExecutive || isAccountHead || isHOD
  const isSupervisor = isRegionalKeeper || isDistrictKeeper

  // Load available locations based on user role
  useEffect(() => {
    const loadLocations = async () => {
      try {
        setLocationsLoading(true)
        let query = supabase.from('qcc_locations').select('id, name').eq('active', true)

        if (isHeadOffice) {
          // HO roles see all locations
        } else if (isRegionalKeeper && userRegionId) {
          // Regional SK sees only their region locations
          query = query.eq('region_id', userRegionId)
        } else if (isDistrictKeeper && userZoneId) {
          // District SK sees only their zone locations
          query = query.eq('zone_id', userZoneId)
        } else if (isZonalOfficer && userZoneId) {
          // Zonal officer sees only their zone locations
          query = query.eq('zone_id', userZoneId)
        } else if (userLocationId) {
          // Default: see own location
          query = query.eq('id', userLocationId)
        }

        const { data, error } = await query.order('name', { ascending: true })

        if (!error && data) {
          setAvailableLocations(data)
          // Auto-select first location if not HO (HO doesn't have pre-selection)
          if (!isHeadOffice && data.length > 0) {
            setSelectedLocation(data[0].id)
          }
        }
      } catch (err) {
        console.error('[v0] Error loading locations:', err)
      } finally {
        setLocationsLoading(false)
      }
    }

    loadLocations()
  }, [isHeadOffice, isRegionalKeeper, isDistrictKeeper, isZonalOfficer, userRegionId, userZoneId, userLocationId])

  // Get location filter based on role
  const getLocationFilters = useCallback(() => {
    if (isHeadOffice) {
      return null // See all
    }
    if (isRegionalKeeper) {
      return { type: 'region', id: userRegionId }
    }
    if (isDistrictKeeper) {
      return { type: 'location', id: userLocationId }
    }
    if (isZonalOfficer) {
      return { type: 'zone', id: userZoneId }
    }
    return { type: 'location', id: userLocationId }
  }, [isHeadOffice, isRegionalKeeper, isDistrictKeeper, isZonalOfficer, userRegionId, userLocationId, userZoneId])

  // Load detailed stock data (not aggregated)
  const loadStockData = useCallback(async () => {
    try {
      const filters = getLocationFilters()
      let query = supabase
        .from('chemical_stock')
        .select(`
          chemical:chemical_id (name),
          location:location_id (name, region_id, zone_id),
          current_stock,
          minimum_stock,
          maximum_stock,
          reserved_stock,
          last_updated
        `)
        .order('last_updated', { ascending: false })
        .limit(500)

      if (filters?.type === 'location') {
        query = query.eq('location_id', filters.id)
      } else if (filters?.type === 'region') {
        // Regional keeper sees all locations in their region
        const { data: locations } = await supabase
          .from('qcc_locations')
          .select('id')
          .eq('region_id', filters.id)
        const locationIds = (locations || []).map(l => l.id)
        if (locationIds.length > 0) {
          query = query.in('location_id', locationIds)
        }
      }

      const { data, error } = await query

      if (error) throw error

      const processed = (data || []).map((item: any) => {
        const current = item.current_stock || 0
        const minimum = item.minimum_stock || 0
        let status: 'Critical' | 'Low' | 'Adequate' | 'Optimal' = 'Adequate'
        
        if (current === 0) status = 'Critical'
        else if (current <= minimum * 0.5) status = 'Critical'
        else if (current <= minimum) status = 'Low'
        else if (current >= (item.maximum_stock || 0) * 0.9) status = 'Optimal'

        return {
          chemical_name: item.chemical?.name || 'Unknown',
          location_name: item.location?.name || 'Unknown',
          current_stock: current,
          minimum_stock: minimum,
          maximum_stock: item.maximum_stock || 0,
          reserved_stock: item.reserved_stock || 0,
          status,
          last_updated: item.last_updated || new Date().toISOString(),
        }
      })

      setStockRecords(processed)
    } catch (err) {
      console.error('[v0] Error loading stock data:', err)
    }
  }, [supabase, getLocationFilters])

  // Load allocation data with location filter (show what was allocated from store)
  const loadAllocationData = useCallback(async () => {
    try {
      let query = supabase
        .from('chemical_allocations')
        .select(`
          id,
          chemical:chemical_id (name),
          location:location_id (name),
          quantity_allocated,
          allocation_date,
          status,
          remarks
        `)
        .order('allocation_date', { ascending: false })
        .limit(500)

      // Apply location filter
      if (selectedLocation) {
        query = query.eq('location_id', selectedLocation)
      } else if (!isHeadOffice && availableLocations.length > 0) {
        // Non-HO users: filter to their locations
        const locationIds = availableLocations.map(l => l.id)
        query = query.in('location_id', locationIds)
      }

      const { data, error } = await query

      if (error) throw error

      const processed = (data || []).map((item: any) => ({
        allocation_id: item.id,
        chemical_name: item.chemical?.name || 'Unknown',
        location_name: item.location?.name || 'Unknown',
        allocated_qty: item.quantity_allocated || 0,
        allocated_date: item.allocation_date || '',
        status: item.status || 'Pending',
        remarks: item.remarks || '',
      }))

      setAllocationRecords(processed)
    } catch (err) {
      console.error('[v0] Error loading allocation data:', err)
    }
  }, [supabase, selectedLocation, isHeadOffice, availableLocations])

  // Load detailed stock movement with location filter
  const loadMovementData = useCallback(async () => {
    try {
      let query = supabase
        .from('location_stock_logs')
        .select(`
          date: created_at,
          opening_stock,
          quantity_change,
          change_type,
          location:location_id (name)
        `)
        .order('created_at', { ascending: false })
        .limit(1000)

      // Apply location filter
      if (selectedLocation) {
        query = query.eq('location_id', selectedLocation)
      } else if (!isHeadOffice && availableLocations.length > 0) {
        // Non-HO users default to their locations
        const locationIds = availableLocations.map(l => l.id)
        query = query.in('location_id', locationIds)
      }

      const { data, error } = await query

      if (error) throw error

      // Group by day for visualization
      const dailyData: Record<string, StockMovement> = {}
      data?.forEach((log: any) => {
        const dateStr = log.date?.split('T')[0] || new Date().toISOString().split('T')[0]
        if (!dailyData[dateStr]) {
          dailyData[dateStr] = {
            date: dateStr,
            opening_stock: log.opening_stock || 0,
            receipts: 0,
            issuances: 0,
            closing_stock: 0,
            location_name: log.location?.name || 'All',
          }
        }
        
        if (log.change_type === 'receipt') {
          dailyData[dateStr].receipts += Math.max(0, log.quantity_change || 0)
        } else if (log.change_type === 'issuance') {
          dailyData[dateStr].issuances += Math.max(0, Math.abs(log.quantity_change || 0))
        }
        dailyData[dateStr].closing_stock = Math.max(0, (dailyData[dateStr].opening_stock + dailyData[dateStr].receipts - dailyData[dateStr].issuances))
      })

      const sorted = Object.values(dailyData).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      setMovementData(sorted.slice(-60)) // Last 60 days
    } catch (err) {
      console.error('[v0] Error loading movement data:', err)
    }
  }, [supabase, selectedLocation, isHeadOffice, availableLocations])

  // Load detailed report data with location filter
  const loadReportData = useCallback(async () => {
    try {
      // Generate summary reports by location
      const reports: ReportData[] = []
      let locationsToReport: Array<{ id: number; name: string }> = []

      if (selectedLocation) {
        // Single selected location
        const { data: loc } = await supabase
          .from('qcc_locations')
          .select('id, name')
          .eq('id', selectedLocation)
          .single()
        if (loc) locationsToReport = [loc]
      } else if (!isHeadOffice && availableLocations.length > 0) {
        // Non-HO users: show their assigned locations
        locationsToReport = availableLocations
      } else if (isHeadOffice) {
        // HO users: show all active locations
        const { data: allLocs } = await supabase
          .from('qcc_locations')
          .select('id, name')
          .eq('active', true)
        locationsToReport = allLocs || []
      }

      for (const location of locationsToReport) {
        const { data: stock } = await supabase
          .from('chemical_stock')
          .select('current_stock')
          .eq('location_id', location.id)
        
        const totalStock = stock?.reduce((sum, s) => sum + (s.current_stock || 0), 0) || 0
        reports.push({
          period: new Date().toISOString().split('T')[0],
          location: location.name,
          opening_stock: totalStock,
          total_receipts: 0,
          total_issuances: 0,
          closing_stock: totalStock,
          average_daily_usage: 0,
          stock_value: 0,
        })
      }

      setReportData(reports)
    } catch (err) {
      console.error('[v0] Error loading report data:', err)
    }
  }, [supabase, selectedLocation, isHeadOffice, availableLocations])

  useEffect(() => {
    setLoading(true)
    Promise.all([loadStockData(), loadAllocationData(), loadMovementData(), loadReportData()])
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [loadStockData, loadAllocationData, loadMovementData, loadReportData])

  // Export to PDF
  const exportToPDF = () => {
    const content = `
STOCK & ALLOCATION REPORT - ${new Date().toLocaleDateString()}
Location: ${getLocationFilters()?.id || 'All Locations'}

STOCK STATUS:
${stockRecords.map(r => `${r.chemical_name} (${r.location_name}): ${r.current_stock}/${r.maximum_stock} [${r.status}]`).join('\n')}

ALLOCATIONS:
${allocationRecords.map(a => `${a.chemical_name} - ${a.allocated_qty} units (${a.status})`).join('\n')}
    `.trim()
    
    const blob = new Blob([content], { type: 'text/plain' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `stock-report-${new Date().toISOString().split('T')[0]}.txt`
    a.click()
  }

  // Export to Excel/CSV
  const exportToExcel = () => {
    const csv = [
      ['Chemical', 'Location', 'Current Stock', 'Minimum', 'Maximum', 'Reserved', 'Status', 'Last Updated'],
      ...stockRecords.map(r => [r.chemical_name, r.location_name, r.current_stock, r.minimum_stock, r.maximum_stock, r.reserved_stock, r.status, r.last_updated]),
    ]
      .map(row => row.join(','))
      .join('\n')
    
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `stock-report-${new Date().toISOString().split('T')[0]}.csv`
    a.click()
  }

  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Analytics Dashboard</h2>
          <p className="text-sm text-muted-foreground">Real-time stock, allocation, and movement analytics</p>
        </div>
        {isHeadOffice && (
          <div className="flex gap-2">
            <Button onClick={exportToPDF} variant="outline" size="sm">
              <FileText className="h-4 w-4 mr-2" />
              PDF
            </Button>
            <Button onClick={exportToExcel} variant="outline" size="sm">
              <FileSpreadsheet className="h-4 w-4 mr-2" />
              Excel
            </Button>
          </div>
        )}
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="stock">Stock Status</TabsTrigger>
          <TabsTrigger value="allocation">Allocations</TabsTrigger>
          <TabsTrigger value="movement">Movement</TabsTrigger>
          <TabsTrigger value="reports">Reports</TabsTrigger>
        </TabsList>

        {/* Location Filter - for Movement, Allocation, and Reports tabs */}
        {(activeTab === 'movement' || activeTab === 'allocation' || activeTab === 'reports') && (
          <div className="flex items-center gap-3 mb-4 p-3 bg-slate-50 rounded-lg border">
            <label className="text-sm font-medium">Filter by Location:</label>
            <select
              value={selectedLocation || 'all'}
              onChange={(e) => setSelectedLocation(e.target.value === 'all' ? null : parseInt(e.target.value))}
              disabled={locationsLoading}
              className="px-3 py-2 border border-gray-300 rounded-md text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
            >
              {isHeadOffice && <option value="all">All Locations (Nationwide)</option>}
              {availableLocations.map(loc => (
                <option key={loc.id} value={loc.id}>
                  {loc.name}
                </option>
              ))}
            </select>
            {!isHeadOffice && availableLocations.length > 0 && (
              <span className="text-xs text-gray-600">
                Showing {availableLocations.length} location{availableLocations.length !== 1 ? 's' : ''} in your {isDistrictKeeper ? 'district' : isRegionalKeeper ? 'region' : 'zone'}
              </span>
            )}
          </div>
        )}

        {/* STOCK TAB */}
        <TabsContent value="stock" className="space-y-4">
          <div className="grid grid-cols-4 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Critical</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-red-600">{stockRecords.filter(s => s.status === 'Critical').length}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Low</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-yellow-600">{stockRecords.filter(s => s.status === 'Low').length}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Adequate</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-blue-600">{stockRecords.filter(s => s.status === 'Adequate').length}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Optimal</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-600">{stockRecords.filter(s => s.status === 'Optimal').length}</div>
              </CardContent>
            </Card>
          </div>

          {/* Stock Level Scatter Chart - detailed, non-aggregated */}
          <Card>
            <CardHeader>
              <CardTitle>Stock Levels vs Thresholds (Detailed View)</CardTitle>
              <CardDescription>Each point represents a chemical at a location</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={400}>
                <ScatterChart margin={{ top: 20, right: 20, bottom: 20, left: 20 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="minimum_stock" name="Minimum Stock" />
                  <YAxis dataKey="current_stock" name="Current Stock" />
                  <Tooltip 
                    cursor={{ strokeDasharray: '3 3' }}
                    content={({ active, payload }) => {
                      if (active && payload && payload[0]) {
                        const data = payload[0].payload
                        return (
                          <div className="bg-white p-3 border border-gray-200 rounded shadow">
                            <p className="font-semibold">{data.chemical_name}</p>
                            <p className="text-sm">{data.location_name}</p>
                            <p className="text-sm">Current: {data.current_stock}</p>
                            <p className="text-sm">Min: {data.minimum_stock}</p>
                            <p className="text-sm">Max: {data.maximum_stock}</p>
                          </div>
                        )
                      }
                      return null
                    }}
                  />
                  <Scatter name="Critical" data={stockRecords.filter(s => s.status === 'Critical')} fill={COLORS[2]} />
                  <Scatter name="Low" data={stockRecords.filter(s => s.status === 'Low')} fill={COLORS[1]} />
                  <Scatter name="Adequate" data={stockRecords.filter(s => s.status === 'Adequate')} fill={COLORS[3]} />
                  <Scatter name="Optimal" data={stockRecords.filter(s => s.status === 'Optimal')} fill={COLORS[0]} />
                </ScatterChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Detailed Stock Table */}
          <Card>
            <CardHeader>
              <CardTitle>Detailed Stock Inventory</CardTitle>
              <CardDescription>All chemicals and their locations</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b">
                    <tr>
                      <th className="text-left p-2">Chemical</th>
                      <th className="text-left p-2">Location</th>
                      <th className="text-right p-2">Current</th>
                      <th className="text-right p-2">Min</th>
                      <th className="text-right p-2">Max</th>
                      <th className="text-right p-2">Reserved</th>
                      <th className="text-left p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {stockRecords.slice(0, 50).map((record, idx) => (
                      <tr key={idx} className="border-b hover:bg-gray-50">
                        <td className="p-2 font-medium">{record.chemical_name}</td>
                        <td className="p-2">{record.location_name}</td>
                        <td className="text-right p-2 font-semibold">{record.current_stock}</td>
                        <td className="text-right p-2">{record.minimum_stock}</td>
                        <td className="text-right p-2">{record.maximum_stock}</td>
                        <td className="text-right p-2">{record.reserved_stock}</td>
                        <td className="p-2">
                          <Badge variant={record.status === 'Critical' ? 'destructive' : record.status === 'Low' ? 'secondary' : record.status === 'Optimal' ? 'default' : 'outline'}>
                            {record.status}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* ALLOCATION TAB */}
        <TabsContent value="allocation" className="space-y-4">
          <div className="grid grid-cols-3 gap-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Total Allocations</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold">{allocationRecords.length}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Pending</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-yellow-600">{allocationRecords.filter(a => a.status === 'Pending').length}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Used</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-2xl font-bold text-green-600">{allocationRecords.filter(a => a.status === 'Used').length}</div>
              </CardContent>
            </Card>
          </div>

          {/* Allocation Timeline */}
          <Card>
            <CardHeader>
              <CardTitle>Allocation Timeline</CardTitle>
              <CardDescription>Show when allocations were made and their status</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={allocationRecords.slice(0, 30)}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="chemical_name" angle={-45} textAnchor="end" height={80} />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Bar dataKey="allocated_qty" fill={COLORS[0]} radius={[8, 8, 0, 0]}>
                    <LabelList
                      dataKey="location_name"
                      position="top"
                      formatter={compactLocationLabel}
                      style={{ fontSize: 9, fill: '#6b7280' }}
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Detailed Allocations Table */}
          <Card>
            <CardHeader>
              <CardTitle>All Allocations</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b">
                    <tr>
                      <th className="text-left p-2">Chemical</th>
                      <th className="text-left p-2">Location</th>
                      <th className="text-right p-2">Quantity</th>
                      <th className="text-left p-2">Date</th>
                      <th className="text-left p-2">Status</th>
                      <th className="text-left p-2">Remarks</th>
                    </tr>
                  </thead>
                  <tbody>
                    {allocationRecords.slice(0, 50).map((record, idx) => (
                      <tr key={idx} className="border-b hover:bg-gray-50">
                        <td className="p-2 font-medium">{record.chemical_name}</td>
                        <td className="p-2">{record.location_name}</td>
                        <td className="text-right p-2 font-semibold">{record.allocated_qty}</td>
                        <td className="p-2">{record.allocated_date?.split('T')[0]}</td>
                        <td className="p-2">
                          <Badge variant={record.status === 'Used' ? 'default' : 'secondary'}>
                            {record.status}
                          </Badge>
                        </td>
                        <td className="p-2 text-muted-foreground">{record.remarks}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* MOVEMENT TAB */}
        <TabsContent value="movement" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Daily Stock Movement (Last 60 Days)</CardTitle>
              <CardDescription>Opening/Receipts/Issuances/Closing daily balances</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={400}>
                <ComposedChart data={movementData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip />
                  <Legend />
                  <Area type="monotone" dataKey="opening_stock" fill={COLORS[3]} stroke={COLORS[3]} opacity={0.2} />
                  <Bar dataKey="receipts" fill={COLORS[0]} radius={[4, 4, 0, 0]} />
                  <Bar dataKey="issuances" fill={COLORS[2]} radius={[4, 4, 0, 0]} />
                  <Line type="monotone" dataKey="closing_stock" stroke={COLORS[4]} strokeWidth={2} />
                </ComposedChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>

          {/* Detailed Movement Table */}
          <Card>
            <CardHeader>
              <CardTitle>Stock Movement Details</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b">
                    <tr>
                      <th className="text-left p-2">Date</th>
                      <th className="text-left p-2">Location</th>
                      <th className="text-right p-2">Opening</th>
                      <th className="text-right p-2">Receipts</th>
                      <th className="text-right p-2">Issuances</th>
                      <th className="text-right p-2">Closing</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movementData.slice(-30).map((record, idx) => (
                      <tr key={idx} className="border-b hover:bg-gray-50">
                        <td className="p-2">{record.date}</td>
                        <td className="p-2">{record.location_name}</td>
                        <td className="text-right p-2">{record.opening_stock}</td>
                        <td className="text-right p-2 text-green-600">{record.receipts}</td>
                        <td className="text-right p-2 text-red-600">{record.issuances}</td>
                        <td className="text-right p-2 font-semibold">{record.closing_stock}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        {/* REPORTS TAB */}
        <TabsContent value="reports" className="space-y-4">
          <div className="grid grid-cols-4 gap-4">
            {reportData.map((report, idx) => (
              <Card key={idx}>
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm font-medium">{report.location}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-1">
                  <div className="text-xs text-muted-foreground">
                    <p>Opening: {report.opening_stock}</p>
                    <p>Receipts: {report.total_receipts}</p>
                    <p>Issuances: {report.total_issuances}</p>
                    <p className="font-semibold">Closing: {report.closing_stock}</p>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Period Summary Report</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="border-b">
                    <tr>
                      <th className="text-left p-2">Location</th>
                      <th className="text-right p-2">Opening Stock</th>
                      <th className="text-right p-2">Receipts</th>
                      <th className="text-right p-2">Issuances</th>
                      <th className="text-right p-2">Closing Stock</th>
                      <th className="text-right p-2">Avg Daily Usage</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reportData.map((report, idx) => (
                      <tr key={idx} className="border-b hover:bg-gray-50">
                        <td className="p-2 font-medium">{report.location}</td>
                        <td className="text-right p-2">{report.opening_stock}</td>
                        <td className="text-right p-2 text-green-600">{report.total_receipts}</td>
                        <td className="text-right p-2 text-red-600">{report.total_issuances}</td>
                        <td className="text-right p-2 font-semibold">{report.closing_stock}</td>
                        <td className="text-right p-2">{report.average_daily_usage}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
