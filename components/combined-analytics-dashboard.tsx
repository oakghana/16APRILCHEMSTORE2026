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

const fmtBatch = (value: any) => {
  const text = String(value || '').trim()
  return text || 'BATCH-UNTRACKED'
}

interface StockRecord {
  chemical_name: string
  location_name: string
  batch_number: string
  supplier_name: string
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
  batch_number: string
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
  batch_number: string
}

interface ReportData {
  period: string
  location: string
  opening_stock: number
  total_receipts: number
  total_issuances: number
  closing_stock: number
  pending_commitments: number
  average_daily_usage: number
  stock_value: number
}

interface SmartSummary {
  currentStockByUnit?: Record<string, number>
  effectiveStockByUnit?: Record<string, number>
  pendingIssuedByUnit?: Record<string, number>
  openingStockByUnit?: Record<string, number>
  receivedByUnit?: Record<string, number>
  issuedByUnit?: Record<string, number>
  closingStockByUnit?: Record<string, number>
  receiptCount?: number
  deductedIssuanceCount?: number
  pendingIssuanceCount?: number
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
  const [smartSummary, setSmartSummary] = useState<SmartSummary | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('stock')
  const [dateRange, setDateRange] = useState('30d')
  const [selectedLocation, setSelectedLocation] = useState<number | null>(null)
  const [availableLocations, setAvailableLocations] = useState<Array<{ id: number; name: string }>>([])
  const [locationsLoading, setLocationsLoading] = useState(true)

  const isHeadOffice = isHeadOfficeKeeper || isExecutive || isAccountHead || isHOD

  const fmtByUnit = (map?: Record<string, number>) => {
    if (!map) return '0'
    const entries = Object.entries(map).filter(([, value]) => Number(value || 0) !== 0)
    if (entries.length === 0) return '0'
    return entries
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([unit, value]) => `${Number(value).toLocaleString()} ${unit}`)
      .join(' | ')
  }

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
        } else if (isRegionalKeeper && userLocationId) {
          // Fallback: derive region from assigned location when region id is not in context.
          const { data: locationRow } = await supabase
            .from('qcc_locations')
            .select('region_id')
            .eq('id', userLocationId)
            .single()
          const resolvedRegionId = (locationRow as any)?.region_id
          if (resolvedRegionId) {
            query = query.eq('region_id', resolvedRegionId)
          } else {
            query = query.eq('id', userLocationId)
          }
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

  const loadCombinedAnalytics = useCallback(async () => {
    try {
      const days = parseInt(dateRange.replace(/[^0-9]/g, ''), 10) || 30
      const params = new URLSearchParams({ days: String(days) })
      if (selectedLocation) params.append('location', String(selectedLocation))
      if (user?.id) params.append('userId', String(user.id))

      const response = await fetch(`/api/analytics/transactions?${params.toString()}`, { cache: 'no-store' })
      const json = await response.json()
      if (!response.ok || !json?.success) {
        throw new Error(json?.error || 'Failed to load analytics payload')
      }

      const payload = json.data || {}
      const transactions = Array.isArray(payload.transactions) ? payload.transactions : []
      const locations = Array.isArray(payload.locations) ? payload.locations : []
      const summary = (payload.summary || {}) as SmartSummary

      const mappedStock: StockRecord[] = locations.flatMap((locationRow: any) => {
        const locationName = locationRow.location_name || 'Unknown'
        return (locationRow.chemicals || []).map((chemical: any) => {
          const current = Number(chemical.current_stock || 0)
          const minimum = Number(chemical.minimum_stock || 0)
          const maximum = Number(chemical.maximum_stock || 0)
          let status: 'Critical' | 'Low' | 'Adequate' | 'Optimal' = 'Adequate'
          if (current <= 0) status = 'Critical'
          else if (minimum > 0 && current <= minimum * 0.5) status = 'Critical'
          else if (minimum > 0 && current <= minimum) status = 'Low'
          else if (maximum > 0 && current >= maximum * 0.9) status = 'Optimal'

          return {
            chemical_name: chemical.chemical_name || 'Unknown',
            location_name: locationName,
            batch_number: fmtBatch(chemical.latest_batch_number),
            supplier_name: chemical.supplier_name || '-',
            current_stock: current,
            minimum_stock: minimum,
            maximum_stock: maximum,
            reserved_stock: Number(chemical.reserved_stock || 0),
            status,
            last_updated: new Date().toISOString(),
          }
        })
      })

      const issuanceRows = transactions
        .filter((row: any) => row.type === 'ISSUANCE')
        .map((row: any) => ({
          allocation_id: String(row.id || ''),
          chemical_name: row.chemical || 'Unknown',
          location_name: row.fromLocation || 'Unknown',
          batch_number: fmtBatch(row.batch_number || row.batchNumber),
          allocated_qty: Number(row.quantity || 0),
          allocated_date: String(row.date || ''),
          status: row.impactsStock === false ? 'Pending' : 'Used',
          remarks: row.sivNumber ? `Ref ${row.sivNumber}` : '-',
        })) as AllocationRecord[]

      const movementByDate = new Map<string, StockMovement>()
      for (const row of transactions) {
        const date = String(row.date || '').split('T')[0]
        if (!date) continue
        if (!movementByDate.has(date)) {
          movementByDate.set(date, {
            date,
            opening_stock: 0,
            receipts: 0,
            issuances: 0,
            closing_stock: 0,
            location_name: row.location || row.fromLocation || row.toStation || 'Scoped',
            batch_number: fmtBatch(row.batch_number || row.batchNumber),
          })
        }
        const bucket = movementByDate.get(date)!
        if (row.type === 'RECEIPT') bucket.receipts += Number(row.quantity || 0)
        if (row.type === 'ISSUANCE' && row.impactsStock !== false) bucket.issuances += Number(row.quantity || 0)
        if (bucket.batch_number === 'BATCH-UNTRACKED' && (row.batch_number || row.batchNumber)) {
          bucket.batch_number = fmtBatch(row.batch_number || row.batchNumber)
        }
      }

      const movement = Array.from(movementByDate.values())
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
        .map((entry, index, arr) => {
          const opening = index === 0 ? 0 : Number(arr[index - 1].closing_stock || 0)
          const closing = Number((opening + entry.receipts - entry.issuances).toFixed(2))
          return { ...entry, opening_stock: opening, closing_stock: closing }
        })
        .slice(-60)

      const reports = locations.map((locationRow: any) => {
        const locationName = locationRow.location_name || 'Unknown'
        const chemicals = Array.isArray(locationRow.chemicals) ? locationRow.chemicals : []
        const closingStock = chemicals.reduce((sum: number, c: any) => sum + Number(c.current_stock || 0), 0)
        const pendingCommitment = transactions
          .filter((row: any) => row.type === 'ISSUANCE' && row.impactsStock === false && row.fromLocation === locationName)
          .reduce((sum: number, row: any) => sum + Number(row.quantity || 0), 0)
        const receipts = transactions
          .filter((row: any) => row.type === 'RECEIPT' && (row.location === locationName || row.toStation === locationName))
          .reduce((sum: number, row: any) => sum + Number(row.quantity || 0), 0)
        const issuances = transactions
          .filter((row: any) => row.type === 'ISSUANCE' && row.impactsStock !== false && row.fromLocation === locationName)
          .reduce((sum: number, row: any) => sum + Number(row.quantity || 0), 0)

        return {
          period: new Date().toISOString().split('T')[0],
          location: locationName,
          opening_stock: Number((closingStock + issuances - receipts).toFixed(2)),
          total_receipts: Number(receipts.toFixed(2)),
          total_issuances: Number(issuances.toFixed(2)),
          closing_stock: Number(closingStock.toFixed(2)),
          pending_commitments: Number(pendingCommitment.toFixed(2)),
          average_daily_usage: Number((issuances / Math.max(1, days)).toFixed(2)),
          stock_value: chemicals.reduce((sum: number, c: any) => sum + Number(c.stock_value || 0), 0),
        }
      })

      setSmartSummary(summary)
      setStockRecords(mappedStock)
      setAllocationRecords(issuanceRows.slice(0, 500))
      setMovementData(movement)
      setReportData(reports)
    } catch (err) {
      console.error('[v0] Error loading combined analytics:', err)
    }
  }, [dateRange, selectedLocation, user?.id])

  useEffect(() => {
    setLoading(true)
    loadCombinedAnalytics()
      .catch(console.error)
      .finally(() => setLoading(false))
  }, [loadCombinedAnalytics])

  // Export to PDF
  const exportToPDF = () => {
    const content = `
STOCK & ALLOCATION REPORT - ${new Date().toLocaleDateString()}
Location: ${getLocationFilters()?.id || 'All Locations'}

STOCK STATUS:
${stockRecords.map(r => `${r.chemical_name} [Batch ${r.batch_number}] (${r.location_name}): ${r.current_stock}/${r.maximum_stock} [${r.status}]`).join('\n')}

ALLOCATIONS:
${allocationRecords.map(a => `${a.chemical_name} [Batch ${a.batch_number}] - ${a.allocated_qty} units (${a.status})`).join('\n')}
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
      ['Chemical', 'Batch', 'Location', 'Current Stock', 'Minimum', 'Maximum', 'Reserved', 'Status', 'Last Updated'],
      ...stockRecords.map(r => [r.chemical_name, r.batch_number, r.location_name, r.current_stock, r.minimum_stock, r.maximum_stock, r.reserved_stock, r.status, r.last_updated]),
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

        {smartSummary && (
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 mb-2">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Effective Stock</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm font-semibold">{fmtByUnit(smartSummary.effectiveStockByUnit)}</p>
                <p className="text-xs text-muted-foreground mt-1">Ledger: {fmtByUnit(smartSummary.currentStockByUnit)}</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Received (Scoped)</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm font-semibold text-emerald-600">+ {fmtByUnit(smartSummary.receivedByUnit)}</p>
                <p className="text-xs text-muted-foreground mt-1">{Number(smartSummary.receiptCount || 0)} receipts</p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Issued (Deducted)</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm font-semibold text-amber-600">- {fmtByUnit(smartSummary.issuedByUnit)}</p>
                <p className="text-xs text-muted-foreground mt-1">
                  {Number(smartSummary.deductedIssuanceCount || 0)} deducted
                  {Number(smartSummary.pendingIssuanceCount || 0) > 0 ? ` | ${Number(smartSummary.pendingIssuanceCount || 0)} pending` : ''}
                </p>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Pending Commitments</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm font-semibold text-amber-600">- {fmtByUnit(smartSummary.pendingIssuedByUnit)}</p>
                <p className="text-xs text-muted-foreground mt-1">Not yet deducted from ledger</p>
              </CardContent>
            </Card>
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
                      <th className="text-left p-2">Batch</th>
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
                        <td className="p-2 font-mono text-xs">{record.batch_number || '-'}</td>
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
                      <th className="text-left p-2">Batch</th>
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
                        <td className="p-2 font-mono text-xs">{record.batch_number || '-'}</td>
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
                      <th className="text-left p-2">Batch</th>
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
                        <td className="p-2 font-mono text-xs">{record.batch_number || '-'}</td>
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
                    <p>Pending: {report.pending_commitments}</p>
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
                      <th className="text-right p-2">Pending</th>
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
                        <td className="text-right p-2 text-amber-600">{report.pending_commitments}</td>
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
