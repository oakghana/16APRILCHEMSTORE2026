'use client'

import React, { useState, useEffect, useMemo, useCallback } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Download, RefreshCw, Filter, Package, TrendingUp, AlertCircle, Calendar,
} from 'lucide-react'
import { toast } from 'sonner'
import { exportToExcel, exportToCSV } from '@/lib/export-utils'
import { generateStockReportPDF } from '@/lib/pdf-generator'

interface StockReport {
  id: string
  location: string
  chemical: string
  batchNumber?: string
  unit: string
  currentStock: number
  minimumStock: number
  maximumStock: number
  reservedStock: number
  availableStock: number
  lastUpdated: string
}

interface TransactionReport {
  id: string
  date: string
  type: 'RECEIPT' | 'ISSUANCE' | 'USAGE'
  chemical: string
  batchNumber?: string
  location: string
  quantity: number
  unit: string
  reference: string
  notes?: string
}

interface SummaryMetrics {
  totalChemicals: number
  totalLocations: number
  lowStockItems: number
  totalStockValue: number
  recentTransactions: number
}

export function StockReportsTab({ currentUser }: { currentUser?: any }) {
  const [reportType, setReportType] = useState<'balance' | 'receipt' | 'issuance' | 'usage'>('balance')
  const [locations, setLocations] = useState<any[]>([])
  const [chemicals, setChemicals] = useState<any[]>([])
  const [selectedLocation, setSelectedLocation] = useState<string>('all')
  const [selectedChemical, setSelectedChemical] = useState<string>('all')
  const [dateFrom, setDateFrom] = useState<string>('')
  const [dateTo, setDateTo] = useState<string>('')
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<(StockReport | TransactionReport)[]>([])
  const [summary, setSummary] = useState<SummaryMetrics | null>(null)
  const [sortKey, setSortKey] = useState<string>('date')
  const [sortDirection, setSortDirection] = useState<'asc' | 'desc'>('desc')

  // Initialize date filters to last 30 days
  useEffect(() => {
    const today = new Date()
    const thirtyDaysAgo = new Date(today.getTime() - 30 * 24 * 60 * 60 * 1000)
    setDateTo(today.toISOString().split('T')[0])
    setDateFrom(thirtyDaysAgo.toISOString().split('T')[0])
  }, [])

  // Fetch locations and chemicals on mount
  useEffect(() => {
    const fetchMetadata = async () => {
      try {
        const [locRes, chemRes] = await Promise.all([
          fetch('/api/analytics/locations'),
          fetch('/api/analytics/chemicals'),
        ])

        if (locRes.ok) {
          const locData = await locRes.json()
          setLocations(locData.data || [])
        }
        if (chemRes.ok) {
          const chemData = await chemRes.json()
          setChemicals(chemData.data || [])
        }
      } catch (err) {
        console.error('[v0] Error fetching metadata:', err)
      }
    }

    fetchMetadata()
  }, [])

  const fetchReportData = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        reportType,
        dateFrom: dateFrom || '',
        dateTo: dateTo || '',
        location: selectedLocation,
        chemical: selectedChemical,
      })
      if (currentUser?.id) params.append('userId', String(currentUser.id))

      const res = await fetch(`/api/reports/stock-data?${params}`)
      const result = await res.json()

      if (result.success) {
        setData(result.data || [])
        setSummary(result.summary || null)
      } else {
        toast.error(result.error || 'Failed to fetch report data')
      }
    } catch (err) {
      console.error('[v0] Error fetching report:', err)
      toast.error('Failed to load report data')
    } finally {
      setLoading(false)
    }
  }, [reportType, dateFrom, dateTo, selectedLocation, selectedChemical, currentUser])

  // Fetch data when filters change
  useEffect(() => {
    fetchReportData()
  }, [fetchReportData])

  // Sorted data
  const sortedData = useMemo(() => {
    const sorted = [...data].sort((a, b) => {
      let aVal = (a as any)[sortKey] || ''
      let bVal = (b as any)[sortKey] || ''

      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return sortDirection === 'asc' ? aVal - bVal : bVal - aVal
      }

      return sortDirection === 'asc'
        ? String(aVal).localeCompare(String(bVal))
        : String(bVal).localeCompare(String(aVal))
    })
    return sorted
  }, [data, sortKey, sortDirection])

  const handleExportExcel = () => {
    if (data.length === 0) {
      toast.error('No data to export')
      return
    }

    const columns = reportType === 'balance'
      ? ['location', 'chemical', 'batchNumber', 'currentStock', 'minimumStock', 'maximumStock', 'reservedStock', 'availableStock', 'unit', 'lastUpdated']
      : ['date', 'type', 'chemical', 'batchNumber', 'location', 'quantity', 'unit', 'reference', 'notes']

    const fileName = `stock-${reportType}-report-${new Date().toISOString().split('T')[0]}.xlsx`
    exportToExcel(data, columns, fileName)
    toast.success('Report exported to Excel')
  }

  const handleExportPDF = () => {
    if (data.length === 0) {
      toast.error('No data to export')
      return
    }

    try {
      generateStockReportPDF({
        reportType,
        data: sortedData,
        summary,
        dateFrom,
        dateTo,
        location: selectedLocation,
        chemical: selectedChemical,
      })
      toast.success('Report exported to PDF')
    } catch (err) {
      console.error('[v0] PDF export error:', err)
      toast.error('Failed to export PDF')
    }
  }

  const toggleSort = (key: string) => {
    if (sortKey === key) {
      setSortDirection(sortDirection === 'asc' ? 'desc' : 'asc')
    } else {
      setSortKey(key)
      setSortDirection('asc')
    }
  }

  return (
    <div className="space-y-6">
      {/* Report Type Selector */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg">Report Type</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            {[
              { id: 'balance', label: 'Stock Balance', icon: Package },
              { id: 'receipt', label: 'Receipt History', icon: TrendingUp },
              { id: 'issuance', label: 'Issuance History', icon: TrendingUp },
              { id: 'usage', label: 'Usage Tracking', icon: AlertCircle },
            ].map(({ id, label }) => (
              <Button
                key={id}
                onClick={() => setReportType(id as any)}
                variant={reportType === id ? 'default' : 'outline'}
                className="w-full"
              >
                {label}
              </Button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Filters */}
      <Card>
        <CardHeader>
          <CardTitle className="text-lg flex items-center gap-2">
            <Filter className="h-5 w-5" />
            Filters
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {/* Location Filter */}
            <div>
              <label className="text-sm font-medium mb-2 block">Location</label>
              <Select value={selectedLocation} onValueChange={setSelectedLocation}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Locations</SelectItem>
                  {locations.map(loc => (
                    <SelectItem key={loc.id} value={String(loc.id)}>
                      {loc.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Chemical Filter */}
            <div>
              <label className="text-sm font-medium mb-2 block">Chemical</label>
              <Select value={selectedChemical} onValueChange={setSelectedChemical}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Chemicals</SelectItem>
                  {chemicals.map(chem => (
                    <SelectItem key={chem.id} value={String(chem.id)}>
                      {chem.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Date From */}
            <div>
              <label className="text-sm font-medium mb-2 block flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                From Date
              </label>
              <Input
                type="date"
                value={dateFrom}
                onChange={e => setDateFrom(e.target.value)}
              />
            </div>

            {/* Date To */}
            <div>
              <label className="text-sm font-medium mb-2 block flex items-center gap-2">
                <Calendar className="h-4 w-4" />
                To Date
              </label>
              <Input
                type="date"
                value={dateTo}
                onChange={e => setDateTo(e.target.value)}
              />
            </div>
          </div>

          <div className="flex gap-2 mt-4 justify-end">
            <Button
              onClick={fetchReportData}
              disabled={loading}
              className="gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Apply Filters
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Summary Metrics */}
      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold text-primary">{summary.totalChemicals}</div>
              <p className="text-xs text-muted-foreground mt-1">Total Chemicals</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold text-blue-600">{summary.totalLocations}</div>
              <p className="text-xs text-muted-foreground mt-1">Total Locations</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold text-red-600">{summary.lowStockItems}</div>
              <p className="text-xs text-muted-foreground mt-1">Low Stock Items</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold text-green-600">GHS {summary.totalStockValue?.toLocaleString()}</div>
              <p className="text-xs text-muted-foreground mt-1">Total Stock Value</p>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold text-amber-600">{summary.recentTransactions}</div>
              <p className="text-xs text-muted-foreground mt-1">Recent Transactions</p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Data Table */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="text-lg">
            {reportType === 'balance' ? 'Stock Balance Report'
              : reportType === 'receipt' ? 'Receipt Report'
                : reportType === 'issuance' ? 'Issuance Report'
                  : 'Usage Report'}
          </CardTitle>
          <div className="flex gap-2">
            <Button
              onClick={handleExportExcel}
              disabled={loading || data.length === 0}
              variant="outline"
              size="sm"
              className="gap-2"
            >
              <Download className="h-4 w-4" />
              Export Excel
            </Button>
            <Button
              onClick={handleExportPDF}
              disabled={loading || data.length === 0}
              variant="outline"
              size="sm"
              className="gap-2"
            >
              <Download className="h-4 w-4" />
              Export PDF
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="text-center py-8 text-muted-foreground">Loading report data...</div>
          ) : data.length === 0 ? (
            <div className="text-center py-8 text-muted-foreground">No data available for the selected filters</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b">
                    {reportType === 'balance' ? (
                      <>
                        <th className="text-left p-3 cursor-pointer hover:bg-muted" onClick={() => toggleSort('location')}>
                          Location {sortKey === 'location' && (sortDirection === 'asc' ? '↑' : '↓')}
                        </th>
                        <th className="text-left p-3 cursor-pointer hover:bg-muted" onClick={() => toggleSort('chemical')}>
                          Chemical {sortKey === 'chemical' && (sortDirection === 'asc' ? '↑' : '↓')}
                        </th>
                        <th className="text-left p-3 cursor-pointer hover:bg-muted" onClick={() => toggleSort('batchNumber')}>
                          Batch / Ref {sortKey === 'batchNumber' && (sortDirection === 'asc' ? '↑' : '↓')}
                        </th>
                        <th className="text-right p-3 cursor-pointer hover:bg-muted" onClick={() => toggleSort('currentStock')}>
                          Current Stock {sortKey === 'currentStock' && (sortDirection === 'asc' ? '↑' : '↓')}
                        </th>
                        <th className="text-right p-3">Min</th>
                        <th className="text-right p-3">Max</th>
                        <th className="text-right p-3">Yet to Issue</th>
                        <th className="text-right p-3">Available</th>
                        <th className="text-left p-3">Unit</th>
                        <th className="text-left p-3">Last Updated</th>
                      </>
                    ) : (
                      <>
                        <th className="text-left p-3 cursor-pointer hover:bg-muted" onClick={() => toggleSort('date')}>
                          Date {sortKey === 'date' && (sortDirection === 'asc' ? '↑' : '↓')}
                        </th>
                        <th className="text-left p-3 cursor-pointer hover:bg-muted" onClick={() => toggleSort('type')}>
                          Type {sortKey === 'type' && (sortDirection === 'asc' ? '↑' : '↓')}
                        </th>
                        <th className="text-left p-3 cursor-pointer hover:bg-muted" onClick={() => toggleSort('chemical')}>
                          Chemical {sortKey === 'chemical' && (sortDirection === 'asc' ? '↑' : '↓')}
                        </th>
                        <th className="text-left p-3 cursor-pointer hover:bg-muted" onClick={() => toggleSort('batchNumber')}>
                          Batch / Ref {sortKey === 'batchNumber' && (sortDirection === 'asc' ? '↑' : '↓')}
                        </th>
                        <th className="text-left p-3 cursor-pointer hover:bg-muted" onClick={() => toggleSort('location')}>
                          Location {sortKey === 'location' && (sortDirection === 'asc' ? '↑' : '↓')}
                        </th>
                        <th className="text-right p-3 cursor-pointer hover:bg-muted" onClick={() => toggleSort('quantity')}>
                          Quantity {sortKey === 'quantity' && (sortDirection === 'asc' ? '↑' : '↓')}
                        </th>
                        <th className="text-left p-3">Unit</th>
                        <th className="text-left p-3">Reference</th>
                        <th className="text-left p-3">Notes</th>
                      </>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {sortedData.map((row: any, idx) => (
                    <tr key={row.id || idx} className="border-b hover:bg-muted/50">
                      {reportType === 'balance' ? (
                        <>
                          <td className="p-3">{row.location}</td>
                          <td className="p-3">{row.chemical}</td>
                          <td className="p-3 text-xs font-mono text-muted-foreground">{row.batchNumber || '-'}</td>
                          <td className="p-3 text-right font-semibold">{(row.currentStock || 0).toLocaleString()}</td>
                          <td className="p-3 text-right text-muted-foreground">{(row.minimumStock || 0).toLocaleString()}</td>
                          <td className="p-3 text-right text-muted-foreground">{(row.maximumStock || 0).toLocaleString()}</td>
                          <td className="p-3 text-right text-amber-600">{(row.reservedStock || 0).toLocaleString()}</td>
                          <td className="p-3 text-right text-green-600">{(row.availableStock || 0).toLocaleString()}</td>
                          <td className="p-3">{row.unit}</td>
                          <td className="p-3 text-xs text-muted-foreground">{new Date(row.lastUpdated).toLocaleDateString()}</td>
                        </>
                      ) : (
                        <>
                          <td className="p-3">{new Date(row.date).toLocaleDateString()}</td>
                          <td className="p-3">
                            <span className={`px-2 py-1 rounded-full text-xs font-semibold ${
                              row.type === 'RECEIPT' ? 'bg-green-100 text-green-800'
                                : row.type === 'ISSUANCE' ? 'bg-blue-100 text-blue-800'
                                  : 'bg-purple-100 text-purple-800'
                            }`}>
                              {row.type}
                            </span>
                          </td>
                          <td className="p-3">{row.chemical}</td>
                          <td className="p-3 text-xs font-mono text-muted-foreground">{row.batchNumber || '-'}</td>
                          <td className="p-3">{row.location}</td>
                          <td className="p-3 text-right font-semibold">{(row.quantity || 0).toLocaleString()}</td>
                          <td className="p-3">{row.unit}</td>
                          <td className="p-3 text-xs">{row.reference}</td>
                          <td className="p-3 text-xs text-muted-foreground">{row.notes || '—'}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {data.length > 0 && (
            <div className="mt-4 text-xs text-muted-foreground text-right">
              Showing {sortedData.length} of {data.length} records
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
