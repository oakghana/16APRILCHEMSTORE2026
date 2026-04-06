'use client'

import React, { useState, useEffect, useMemo, useRef } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { 
  AreaChart, Area, BarChart, Bar, 
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import { 
  ArrowUpRight, ArrowDownRight, Package, TrendingUp, 
  Download, RefreshCw, Search, Filter, Printer,
  Calendar, ChevronDown, MoreHorizontal, ArrowRight,
  CheckCircle2, Clock, XCircle, FileSpreadsheet
} from 'lucide-react'
import { toast } from 'sonner'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"

interface Transaction {
  id: string
  type: 'RECEIPT' | 'INSPECTION' | 'ISSUANCE'
  date: string
  chemical?: string
  quantity?: number
  status: string
  description: string
  fromLocation?: string
  toStation?: string
  sivNumber?: string
  [key: string]: any
}

interface Analytics {
  transactions: Transaction[]
  summary: {
    totalReceived: number
    totalIssuances: number
    currentStock: number
    reservedStock: number
    availableStock: number
    uniqueChemicals: number
    transactionCount: number
    receiptCount: number
    inspectionCount: number
    issuanceCount: number
  }
  locations: any[]
  allLocations: any[]
  issuancesByDestination: Record<string, number>
  issuancesBySource: Record<string, number>
}

export function AnalyticsDashboard() {
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [days, setDays] = useState('30')
  const [location, setLocation] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState<string>('all')
  const [statusFilter, setStatusFilter] = useState<string>('all')
  const printRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    fetchAnalytics()
  }, [days, location])

  const fetchAnalytics = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      params.append('days', days)
      if (location) params.append('location', location)

      const res = await fetch(`/api/analytics/transactions?${params}`)
      const data = await res.json()
      
      if (data.success) {
        setAnalytics(data.data)
      } else {
        toast.error(data.error || 'Failed to load analytics')
      }
    } catch (error) {
      console.error('Analytics error:', error)
      toast.error('Failed to load analytics data')
    } finally {
      setLoading(false)
    }
  }

  // Filtered transactions based on search and filters
  const filteredTransactions = useMemo(() => {
    if (!analytics) return []
    
    return analytics.transactions.filter(t => {
      // Search filter
      if (searchQuery) {
        const query = searchQuery.toLowerCase()
        const matchesSearch = 
          (t.chemical?.toLowerCase().includes(query)) ||
          (t.description?.toLowerCase().includes(query)) ||
          (t.fromLocation?.toLowerCase().includes(query)) ||
          (t.toStation?.toLowerCase().includes(query)) ||
          (t.sivNumber?.toLowerCase().includes(query))
        if (!matchesSearch) return false
      }
      
      // Type filter
      if (typeFilter !== 'all' && t.type !== typeFilter) return false
      
      // Status filter
      if (statusFilter !== 'all' && t.status?.toLowerCase() !== statusFilter.toLowerCase()) return false
      
      return true
    })
  }, [analytics, searchQuery, typeFilter, statusFilter])

  const exportCSV = () => {
    if (!analytics) return
    
    const headers = ['Date', 'Type', 'Chemical', 'Quantity', 'From', 'To', 'Status', 'Reference']
    const rows = filteredTransactions.map(t => [
      new Date(t.date).toLocaleDateString(),
      t.type,
      t.chemical || '-',
      t.quantity || 0,
      t.fromLocation || '-',
      t.toStation || '-',
      t.status,
      t.sivNumber || '-'
    ])
    
    const csv = [headers, ...rows].map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `chemstore-analytics-${new Date().toISOString().split('T')[0]}.csv`
    a.click()
    toast.success('CSV exported successfully')
  }

  const handlePrint = () => {
    window.print()
    toast.success('Print dialog opened')
  }

  // Chart data preparation
  const chartData = useMemo(() => {
    if (!analytics) return { daily: [], locationStock: [] }

    const dailyMap = new Map<string, { date: string; received: number; issued: number }>()
    analytics.transactions.forEach(t => {
      const date = new Date(t.date).toISOString().split('T')[0]
      if (!dailyMap.has(date)) {
        dailyMap.set(date, { date, received: 0, issued: 0 })
      }
      const entry = dailyMap.get(date)!
      if (t.type === 'RECEIPT') entry.received += t.quantity || 0
      if (t.type === 'ISSUANCE') entry.issued += t.quantity || 0
    })
    const daily = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-14)

    const locationStock = analytics.locations
      .map(loc => ({
        name: loc.location_name?.split(' ').slice(0, 2).join(' ') || 'Unknown',
        fullName: loc.location_name || 'Unknown',
        stock: loc.current_stock || 0,
      }))
      .filter(l => l.stock > 0)
      .sort((a, b) => b.stock - a.stock)
      .slice(0, 8)

    return { daily, locationStock }
  }, [analytics])

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'RECEIPT': return 'text-emerald-400'
      case 'ISSUANCE': return 'text-amber-400'
      case 'INSPECTION': return 'text-blue-400'
      default: return 'text-slate-400'
    }
  }

  const getStatusBadge = (status: string) => {
    const s = status?.toLowerCase()
    if (s === 'confirmed' || s === 'completed' || s === 'approved') {
      return <Badge className="bg-emerald-500/20 text-emerald-400 border-emerald-500/30 text-xs">Confirmed</Badge>
    }
    if (s === 'pending' || s === 'issued') {
      return <Badge className="bg-amber-500/20 text-amber-400 border-amber-500/30 text-xs">Pending</Badge>
    }
    if (s === 'rejected' || s === 'cancelled') {
      return <Badge className="bg-red-500/20 text-red-400 border-red-500/30 text-xs">Rejected</Badge>
    }
    return <Badge className="bg-slate-500/20 text-slate-400 border-slate-500/30 text-xs">{status}</Badge>
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="text-center">
          <div className="animate-spin rounded-full h-10 w-10 border-2 border-primary border-t-transparent mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading analytics...</p>
        </div>
      </div>
    )
  }

  if (!analytics) {
    return (
      <div className="flex items-center justify-center py-20">
        <Card className="w-full max-w-md">
          <CardHeader>
            <CardTitle>No Data Available</CardTitle>
            <CardDescription>
              No transactions found for the selected period.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  const { summary, allLocations } = analytics
  const netChange = summary.totalReceived - summary.totalIssuances
  const netChangePercent = summary.totalReceived > 0 
    ? ((netChange / summary.totalReceived) * 100).toFixed(1) 
    : '0'

  return (
    <div ref={printRef} className="space-y-6 print:space-y-4">
      {/* Header with Actions */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-2xl font-semibold tracking-tight">Analytics</h2>
          <p className="text-sm text-muted-foreground">
            Stock movements and transaction insights
          </p>
        </div>
        
        <div className="flex items-center gap-2 print:hidden">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm">
                <Download className="h-4 w-4 mr-2" />
                Export
                <ChevronDown className="h-4 w-4 ml-2" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={exportCSV}>
                <FileSpreadsheet className="h-4 w-4 mr-2" />
                Export as CSV
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handlePrint}>
                <Printer className="h-4 w-4 mr-2" />
                Print Report
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          
          <Button variant="outline" size="sm" onClick={fetchAnalytics}>
            <RefreshCw className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {/* Filters Row */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center print:hidden">
        <div className="relative flex-1 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            placeholder="Search transactions..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 bg-background"
          />
        </div>
        
        <div className="flex items-center gap-2 flex-wrap">
          <Select value={days} onValueChange={setDays}>
            <SelectTrigger className="w-[140px]">
              <Calendar className="h-4 w-4 mr-2" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7">Last 7 days</SelectItem>
              <SelectItem value="30">Last 30 days</SelectItem>
              <SelectItem value="60">Last 60 days</SelectItem>
              <SelectItem value="90">Last 90 days</SelectItem>
            </SelectContent>
          </Select>

          <Select value={location} onValueChange={setLocation}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="All Locations" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="">All Locations</SelectItem>
              {allLocations.map(loc => (
                <SelectItem key={loc.id} value={loc.id.toString()}>
                  {loc.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="w-[130px]">
              <Filter className="h-4 w-4 mr-2" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="RECEIPT">Receipts</SelectItem>
              <SelectItem value="ISSUANCE">Issuances</SelectItem>
              <SelectItem value="INSPECTION">Inspections</SelectItem>
            </SelectContent>
          </Select>

          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[130px]">
              <SelectValue placeholder="All Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="confirmed">Confirmed</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="relative overflow-hidden">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Current Stock
                </p>
                <p className="text-2xl font-bold mt-1">
                  {summary.currentStock.toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {summary.uniqueChemicals} chemicals
                </p>
              </div>
              <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center">
                <Package className="h-5 w-5 text-primary" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Received
                </p>
                <p className="text-2xl font-bold mt-1 text-emerald-600">
                  +{summary.totalReceived.toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {summary.receiptCount} receipts
                </p>
              </div>
              <div className="h-10 w-10 rounded-full bg-emerald-500/10 flex items-center justify-center">
                <ArrowUpRight className="h-5 w-5 text-emerald-500" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Issued
                </p>
                <p className="text-2xl font-bold mt-1 text-amber-600">
                  -{summary.totalIssuances.toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {summary.issuanceCount} issuances
                </p>
              </div>
              <div className="h-10 w-10 rounded-full bg-amber-500/10 flex items-center justify-center">
                <ArrowDownRight className="h-5 w-5 text-amber-500" />
              </div>
            </div>
          </CardContent>
        </Card>

        <Card className="relative overflow-hidden">
          <CardContent className="p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                  Net Change
                </p>
                <p className={`text-2xl font-bold mt-1 ${netChange >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                  {netChange >= 0 ? '+' : ''}{netChange.toLocaleString()}
                </p>
                <p className="text-xs text-muted-foreground mt-1">
                  {netChangePercent}% of receipts
                </p>
              </div>
              <div className={`h-10 w-10 rounded-full flex items-center justify-center ${netChange >= 0 ? 'bg-emerald-500/10' : 'bg-red-500/10'}`}>
                <TrendingUp className={`h-5 w-5 ${netChange >= 0 ? 'text-emerald-500' : 'text-red-500'}`} />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Charts Section */}
      <div className="grid lg:grid-cols-3 gap-6">
        {/* Movement Chart */}
        <Card className="lg:col-span-2">
          <CardHeader className="pb-2">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle className="text-base">Stock Movement</CardTitle>
                <CardDescription>Daily receipts and issuances</CardDescription>
              </div>
              <div className="flex items-center gap-4 text-xs">
                <div className="flex items-center gap-1.5">
                  <div className="h-2 w-2 rounded-full bg-emerald-500"></div>
                  <span className="text-muted-foreground">Received</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <div className="h-2 w-2 rounded-full bg-amber-500"></div>
                  <span className="text-muted-foreground">Issued</span>
                </div>
              </div>
            </div>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart data={chartData.daily}>
                <defs>
                  <linearGradient id="gradReceived" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#10b981" stopOpacity={0.2}/>
                    <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                  </linearGradient>
                  <linearGradient id="gradIssued" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.2}/>
                    <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted/30" />
                <XAxis 
                  dataKey="date" 
                  className="text-xs"
                  tickFormatter={(v) => new Date(v).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                  tick={{ fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={{ stroke: 'hsl(var(--border))' }}
                />
                <YAxis 
                  className="text-xs"
                  tick={{ fill: 'hsl(var(--muted-foreground))' }}
                  axisLine={{ stroke: 'hsl(var(--border))' }}
                />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'hsl(var(--card))', 
                    border: '1px solid hsl(var(--border))', 
                    borderRadius: '8px',
                  }} 
                  labelFormatter={(v) => new Date(v).toLocaleDateString()}
                />
                <Area 
                  type="monotone" 
                  dataKey="received" 
                  name="Received"
                  stroke="#10b981" 
                  fill="url(#gradReceived)" 
                  strokeWidth={2}
                />
                <Area 
                  type="monotone" 
                  dataKey="issued" 
                  name="Issued"
                  stroke="#f59e0b" 
                  fill="url(#gradIssued)" 
                  strokeWidth={2}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Location Stock */}
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-base">Stock by Location</CardTitle>
            <CardDescription>Top locations by stock level</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={240}>
              <BarChart data={chartData.locationStock} layout="vertical" margin={{ left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" className="stroke-muted/30" horizontal={false} />
                <XAxis type="number" className="text-xs" tick={{ fill: 'hsl(var(--muted-foreground))' }} />
                <YAxis 
                  type="category" 
                  dataKey="name" 
                  width={80}
                  className="text-xs"
                  tick={{ fill: 'hsl(var(--muted-foreground))' }}
                />
                <Tooltip 
                  contentStyle={{ 
                    backgroundColor: 'hsl(var(--card))', 
                    border: '1px solid hsl(var(--border))', 
                    borderRadius: '8px',
                  }}
                  formatter={(value, name, props) => [value, props.payload.fullName]}
                />
                <Bar dataKey="stock" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Transactions Table */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="text-base">Recent Transactions</CardTitle>
              <CardDescription>
                Showing {filteredTransactions.length} of {analytics.transactions.length} transactions
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b bg-muted/50">
                  <th className="text-left font-medium p-3 text-muted-foreground">Date</th>
                  <th className="text-left font-medium p-3 text-muted-foreground">Type</th>
                  <th className="text-left font-medium p-3 text-muted-foreground">Chemical</th>
                  <th className="text-right font-medium p-3 text-muted-foreground">Qty</th>
                  <th className="text-left font-medium p-3 text-muted-foreground hidden md:table-cell">From</th>
                  <th className="text-left font-medium p-3 text-muted-foreground hidden lg:table-cell">To</th>
                  <th className="text-left font-medium p-3 text-muted-foreground">Status</th>
                  <th className="text-left font-medium p-3 text-muted-foreground hidden xl:table-cell">Reference</th>
                  <th className="p-3"></th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.slice(0, 20).map((t, idx) => (
                  <tr key={t.id || idx} className="border-b hover:bg-muted/30 transition-colors">
                    <td className="p-3 text-muted-foreground">
                      {new Date(t.date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                    </td>
                    <td className="p-3">
                      <span className={`font-medium ${getTypeColor(t.type)}`}>
                        {t.type}
                      </span>
                    </td>
                    <td className="p-3 font-medium max-w-[150px] truncate">
                      {t.chemical || '-'}
                    </td>
                    <td className="p-3 text-right font-mono">
                      {t.quantity?.toLocaleString() || '-'}
                    </td>
                    <td className="p-3 text-muted-foreground hidden md:table-cell max-w-[120px] truncate">
                      {t.fromLocation || '-'}
                    </td>
                    <td className="p-3 text-muted-foreground hidden lg:table-cell max-w-[120px] truncate">
                      {t.toStation || '-'}
                    </td>
                    <td className="p-3">
                      {getStatusBadge(t.status)}
                    </td>
                    <td className="p-3 text-muted-foreground hidden xl:table-cell font-mono text-xs">
                      {t.sivNumber || '-'}
                    </td>
                    <td className="p-3">
                      <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                        <MoreHorizontal className="h-4 w-4" />
                      </Button>
                    </td>
                  </tr>
                ))}
                {filteredTransactions.length === 0 && (
                  <tr>
                    <td colSpan={9} className="p-8 text-center text-muted-foreground">
                      No transactions match your filters
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          
          {filteredTransactions.length > 20 && (
            <div className="p-3 border-t text-center">
              <Button variant="ghost" size="sm" className="text-muted-foreground">
                View all {filteredTransactions.length} transactions
                <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Print Styles */}
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden;
          }
          .print\\:space-y-4, .print\\:space-y-4 * {
            visibility: visible;
          }
          .print\\:hidden {
            display: none !important;
          }
        }
      `}</style>
    </div>
  )
}

export default AnalyticsDashboard
