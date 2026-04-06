'use client'

import React, { useState, useEffect, useMemo } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { 
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell, 
  XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer,
  ComposedChart, Line
} from 'recharts'
import { 
  ArrowUpRight, ArrowDownLeft, Package, Warehouse, TrendingUp, 
  Download, RefreshCw, CheckCircle, Clock, AlertTriangle,
  MapPin, Activity, FileText, BarChart3, Calendar
} from 'lucide-react'
import { toast } from 'sonner'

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

const COLORS = {
  receipt: '#10b981',
  inspection: '#3b82f6', 
  issuance: '#f59e0b',
  stock: '#8b5cf6',
  reserved: '#ef4444'
}

export function AnalyticsDashboard() {
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [days, setDays] = useState('30')
  const [location, setLocation] = useState('')
  const [activeTab, setActiveTab] = useState('overview')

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
      console.error('[v0] Analytics error:', error)
      toast.error('Failed to load analytics data')
    } finally {
      setLoading(false)
    }
  }

  const exportReport = async (format: 'csv' | 'pdf') => {
    if (!analytics) return
    
    if (format === 'csv') {
      const headers = ['Date', 'Type', 'Chemical', 'Quantity', 'From Location', 'To Station', 'Status', 'Description']
      const rows = analytics.transactions.map(t => [
        new Date(t.date).toLocaleDateString(),
        t.type,
        t.chemical || '-',
        t.quantity || 0,
        t.fromLocation || '-',
        t.toStation || '-',
        t.status,
        t.description
      ])
      
      const csv = [headers, ...rows].map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n')
      const blob = new Blob([csv], { type: 'text/csv' })
      const url = window.URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `analytics-report-${new Date().toISOString().split('T')[0]}.csv`
      a.click()
      toast.success('Report exported successfully')
    }
  }

  // Prepare chart data
  const chartData = useMemo(() => {
    if (!analytics) return { daily: [], locationStock: [], typeDistribution: [], sourceFlow: [] }

    // Daily transaction data
    const dailyMap = new Map<string, { date: string; received: number; issued: number; inspected: number }>()
    analytics.transactions.forEach(t => {
      const date = new Date(t.date).toISOString().split('T')[0]
      if (!dailyMap.has(date)) {
        dailyMap.set(date, { date, received: 0, issued: 0, inspected: 0 })
      }
      const entry = dailyMap.get(date)!
      if (t.type === 'RECEIPT') entry.received += t.quantity || 0
      if (t.type === 'ISSUANCE') entry.issued += t.quantity || 0
      if (t.type === 'INSPECTION') entry.inspected += 1
    })
    const daily = Array.from(dailyMap.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-30)

    // Location stock levels
    const locationStock = analytics.locations.map(loc => ({
      name: loc.location_name || 'Unknown',
      current: loc.current_stock || 0,
      reserved: loc.reserved_stock || 0,
      available: Math.max(0, (loc.current_stock || 0) - (loc.reserved_stock || 0))
    })).filter(l => l.current > 0 || l.reserved > 0)

    // Transaction type distribution
    const typeDistribution = [
      { name: 'Receipts', value: analytics.summary.receiptCount || 0, fill: COLORS.receipt },
      { name: 'Inspections', value: analytics.summary.inspectionCount || 0, fill: COLORS.inspection },
      { name: 'Issuances', value: analytics.summary.issuanceCount || 0, fill: COLORS.issuance }
    ].filter(t => t.value > 0)

    // Source to destination flow
    const sourceFlow = Object.entries(analytics.issuancesBySource || {}).map(([source, qty]) => ({
      source,
      quantity: qty as number
    })).sort((a, b) => b.quantity - a.quantity).slice(0, 10)

    const destFlow = Object.entries(analytics.issuancesByDestination || {}).map(([dest, qty]) => ({
      destination: dest,
      quantity: qty as number
    })).sort((a, b) => b.quantity - a.quantity).slice(0, 10)

    return { daily, locationStock, typeDistribution, sourceFlow, destFlow }
  }, [analytics])

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-16 w-16 border-4 border-emerald-500 border-t-transparent mx-auto mb-6"></div>
          <p className="text-slate-400 text-lg">Loading analytics...</p>
        </div>
      </div>
    )
  }

  if (!analytics) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
        <Card className="w-full max-w-md bg-slate-800/80 border-slate-700">
          <CardHeader>
            <CardTitle className="text-white">No Data Available</CardTitle>
            <CardDescription className="text-slate-400">
              No transactions found for the selected period. Try adjusting your filters.
            </CardDescription>
          </CardHeader>
        </Card>
      </div>
    )
  }

  const { summary, transactions, allLocations } = analytics

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      <div className="max-w-[1600px] mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
        
        {/* Header */}
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <h1 className="text-3xl sm:text-4xl font-bold text-white tracking-tight">
              Stock Analytics
            </h1>
            <p className="text-slate-400 mt-2">
              Complete transaction tracking: Receipt → Inspection → Issuance
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchAnalytics}
              className="bg-slate-800 border-slate-600 text-white hover:bg-slate-700"
            >
              <RefreshCw className="h-4 w-4 mr-2" />
              Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportReport('csv')}
              className="bg-emerald-600 border-emerald-500 text-white hover:bg-emerald-700"
            >
              <Download className="h-4 w-4 mr-2" />
              Export CSV
            </Button>
          </div>
        </div>

        {/* Filters */}
        <Card className="bg-slate-800/50 border-slate-700 backdrop-blur">
          <CardContent className="p-4">
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="flex-1">
                <label className="text-xs font-medium text-slate-400 mb-2 block uppercase tracking-wider">
                  Time Period
                </label>
                <Select value={days} onValueChange={setDays}>
                  <SelectTrigger className="bg-slate-700/50 border-slate-600 text-white">
                    <Calendar className="h-4 w-4 mr-2 text-slate-400" />
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-800 border-slate-700">
                    <SelectItem value="7">Last 7 days</SelectItem>
                    <SelectItem value="30">Last 30 days</SelectItem>
                    <SelectItem value="60">Last 60 days</SelectItem>
                    <SelectItem value="90">Last 90 days</SelectItem>
                    <SelectItem value="365">Last year</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1">
                <label className="text-xs font-medium text-slate-400 mb-2 block uppercase tracking-wider">
                  Location Filter
                </label>
                <Select value={location} onValueChange={setLocation}>
                  <SelectTrigger className="bg-slate-700/50 border-slate-600 text-white">
                    <MapPin className="h-4 w-4 mr-2 text-slate-400" />
                    <SelectValue placeholder="All Locations" />
                  </SelectTrigger>
                  <SelectContent className="bg-slate-800 border-slate-700 max-h-60">
                    <SelectItem value="">All Locations</SelectItem>
                    {allLocations.map(loc => (
                      <SelectItem key={loc.id} value={loc.id.toString()}>
                        {loc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <KPICard
            icon={<Package className="h-5 w-5" />}
            label="Current Stock"
            value={summary.currentStock.toLocaleString()}
            subtitle="Total units in system"
            color="emerald"
            trend={summary.totalReceived > summary.totalIssuances ? 'up' : 'down'}
          />
          <KPICard
            icon={<ArrowUpRight className="h-5 w-5" />}
            label="Total Received"
            value={summary.totalReceived.toLocaleString()}
            subtitle={`${summary.receiptCount} receipts`}
            color="blue"
          />
          <KPICard
            icon={<ArrowDownLeft className="h-5 w-5" />}
            label="Total Issued"
            value={summary.totalIssuances.toLocaleString()}
            subtitle={`${summary.issuanceCount} issuances`}
            color="amber"
          />
          <KPICard
            icon={<Warehouse className="h-5 w-5" />}
            label="Available Stock"
            value={summary.availableStock.toLocaleString()}
            subtitle={`${summary.reservedStock.toLocaleString()} reserved`}
            color="purple"
          />
        </div>

        {/* Main Content Tabs */}
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="bg-slate-800/50 border border-slate-700 p-1 w-full grid grid-cols-4">
            <TabsTrigger 
              value="overview" 
              className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white text-slate-400"
            >
              <Activity className="h-4 w-4 mr-2 hidden sm:inline" />
              Overview
            </TabsTrigger>
            <TabsTrigger 
              value="locations"
              className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white text-slate-400"
            >
              <MapPin className="h-4 w-4 mr-2 hidden sm:inline" />
              Locations
            </TabsTrigger>
            <TabsTrigger 
              value="flow"
              className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white text-slate-400"
            >
              <TrendingUp className="h-4 w-4 mr-2 hidden sm:inline" />
              Stock Flow
            </TabsTrigger>
            <TabsTrigger 
              value="transactions"
              className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white text-slate-400"
            >
              <FileText className="h-4 w-4 mr-2 hidden sm:inline" />
              Transactions
            </TabsTrigger>
          </TabsList>

          {/* Overview Tab */}
          <TabsContent value="overview" className="space-y-6">
            <div className="grid lg:grid-cols-2 gap-6">
              {/* Daily Movement Chart */}
              <Card className="bg-slate-800/50 border-slate-700">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg text-white">Daily Stock Movement</CardTitle>
                  <CardDescription className="text-slate-400">
                    Receipts vs Issuances over time
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <ComposedChart data={chartData.daily}>
                      <defs>
                        <linearGradient id="gradReceived" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={COLORS.receipt} stopOpacity={0.3}/>
                          <stop offset="95%" stopColor={COLORS.receipt} stopOpacity={0}/>
                        </linearGradient>
                        <linearGradient id="gradIssued" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={COLORS.issuance} stopOpacity={0.3}/>
                          <stop offset="95%" stopColor={COLORS.issuance} stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis 
                        dataKey="date" 
                        stroke="#64748b"
                        tickFormatter={(v) => new Date(v).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                        fontSize={11}
                      />
                      <YAxis stroke="#64748b" fontSize={11} />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: '#1e293b', 
                          border: '1px solid #475569', 
                          borderRadius: '8px',
                          color: '#fff'
                        }} 
                        labelFormatter={(v) => new Date(v).toLocaleDateString()}
                      />
                      <Legend />
                      <Area 
                        type="monotone" 
                        dataKey="received" 
                        name="Received"
                        stroke={COLORS.receipt} 
                        fill="url(#gradReceived)" 
                        strokeWidth={2}
                      />
                      <Area 
                        type="monotone" 
                        dataKey="issued" 
                        name="Issued"
                        stroke={COLORS.issuance} 
                        fill="url(#gradIssued)" 
                        strokeWidth={2}
                      />
                      <Line 
                        type="monotone" 
                        dataKey="inspected" 
                        name="Inspections"
                        stroke={COLORS.inspection} 
                        strokeWidth={2}
                        dot={false}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              {/* Transaction Type Distribution */}
              <Card className="bg-slate-800/50 border-slate-700">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg text-white">Transaction Distribution</CardTitle>
                  <CardDescription className="text-slate-400">
                    Breakdown by transaction type
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex items-center justify-center">
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie 
                        data={chartData.typeDistribution} 
                        cx="50%" 
                        cy="50%" 
                        innerRadius={60}
                        outerRadius={100} 
                        paddingAngle={2}
                        dataKey="value"
                        label={({ name, value, percent }) => `${name}: ${value} (${(percent * 100).toFixed(0)}%)`}
                        labelLine={false}
                      >
                        {chartData.typeDistribution.map((entry, index) => (
                          <Cell key={`cell-${index}`} fill={entry.fill} />
                        ))}
                      </Pie>
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: '#1e293b', 
                          border: '1px solid #475569', 
                          borderRadius: '8px' 
                        }} 
                      />
                    </PieChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Locations Tab */}
          <TabsContent value="locations" className="space-y-6">
            <Card className="bg-slate-800/50 border-slate-700">
              <CardHeader className="pb-2">
                <CardTitle className="text-lg text-white">Stock Levels by Location</CardTitle>
                <CardDescription className="text-slate-400">
                  Current stock distribution across all locations
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={400}>
                  <BarChart 
                    data={chartData.locationStock} 
                    layout="vertical"
                    margin={{ left: 120 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis type="number" stroke="#64748b" />
                    <YAxis 
                      type="category" 
                      dataKey="name" 
                      stroke="#64748b" 
                      width={110}
                      tick={{ fontSize: 11 }}
                    />
                    <Tooltip 
                      contentStyle={{ 
                        backgroundColor: '#1e293b', 
                        border: '1px solid #475569', 
                        borderRadius: '8px' 
                      }} 
                    />
                    <Legend />
                    <Bar dataKey="current" name="Current Stock" fill={COLORS.receipt} radius={[0, 4, 4, 0]} />
                    <Bar dataKey="reserved" name="Reserved" fill={COLORS.reserved} radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Location Cards Grid */}
            <div className="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {chartData.locationStock.map((loc, idx) => (
                <Card key={idx} className="bg-slate-800/50 border-slate-700">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between mb-3">
                      <h3 className="font-semibold text-white text-sm truncate pr-2">{loc.name}</h3>
                      <Badge 
                        variant={loc.current > 0 ? 'default' : 'secondary'}
                        className={loc.current > 0 ? 'bg-emerald-600' : 'bg-slate-600'}
                      >
                        {loc.current > 0 ? 'Active' : 'Empty'}
                      </Badge>
                    </div>
                    <div className="space-y-2 text-sm">
                      <div className="flex justify-between">
                        <span className="text-slate-400">Current:</span>
                        <span className="text-white font-medium">{loc.current.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-400">Reserved:</span>
                        <span className="text-amber-400 font-medium">{loc.reserved.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between border-t border-slate-700 pt-2 mt-2">
                        <span className="text-slate-400">Available:</span>
                        <span className="text-emerald-400 font-bold">{loc.available.toLocaleString()}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* Stock Flow Tab */}
          <TabsContent value="flow" className="space-y-6">
            <div className="grid lg:grid-cols-2 gap-6">
              {/* Issuances BY Source */}
              <Card className="bg-slate-800/50 border-slate-700">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg text-white flex items-center gap-2">
                    <ArrowDownLeft className="h-5 w-5 text-amber-500" />
                    Stock Issued FROM (Source Stores)
                  </CardTitle>
                  <CardDescription className="text-slate-400">
                    Where stock is being issued from
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={chartData.sourceFlow} layout="vertical" margin={{ left: 100 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis type="number" stroke="#64748b" />
                      <YAxis 
                        type="category" 
                        dataKey="source" 
                        stroke="#64748b" 
                        width={95}
                        tick={{ fontSize: 10 }}
                      />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: '#1e293b', 
                          border: '1px solid #475569', 
                          borderRadius: '8px' 
                        }} 
                      />
                      <Bar dataKey="quantity" name="Qty Issued" fill={COLORS.issuance} radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              {/* Issuances TO Destination */}
              <Card className="bg-slate-800/50 border-slate-700">
                <CardHeader className="pb-2">
                  <CardTitle className="text-lg text-white flex items-center gap-2">
                    <ArrowUpRight className="h-5 w-5 text-emerald-500" />
                    Stock Issued TO (Destinations)
                  </CardTitle>
                  <CardDescription className="text-slate-400">
                    Where stock is being sent to
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={chartData.destFlow} layout="vertical" margin={{ left: 100 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis type="number" stroke="#64748b" />
                      <YAxis 
                        type="category" 
                        dataKey="destination" 
                        stroke="#64748b" 
                        width={95}
                        tick={{ fontSize: 10 }}
                      />
                      <Tooltip 
                        contentStyle={{ 
                          backgroundColor: '#1e293b', 
                          border: '1px solid #475569', 
                          borderRadius: '8px' 
                        }} 
                      />
                      <Bar dataKey="quantity" name="Qty Received" fill={COLORS.receipt} radius={[0, 4, 4, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>
          </TabsContent>

          {/* Transactions Tab */}
          <TabsContent value="transactions" className="space-y-6">
            <Card className="bg-slate-800/50 border-slate-700">
              <CardHeader className="pb-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <div>
                    <CardTitle className="text-lg text-white">Transaction History</CardTitle>
                    <CardDescription className="text-slate-400">
                      All stock movements linked: Receipt → Inspection → Issuance
                    </CardDescription>
                  </div>
                  <Badge variant="outline" className="border-slate-600 text-slate-300 w-fit">
                    {transactions.length} transactions
                  </Badge>
                </div>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-slate-700">
                        <th className="text-left py-3 px-4 text-slate-400 font-medium">Date</th>
                        <th className="text-left py-3 px-4 text-slate-400 font-medium">Type</th>
                        <th className="text-left py-3 px-4 text-slate-400 font-medium">Chemical</th>
                        <th className="text-right py-3 px-4 text-slate-400 font-medium">Qty</th>
                        <th className="text-left py-3 px-4 text-slate-400 font-medium">From</th>
                        <th className="text-left py-3 px-4 text-slate-400 font-medium">To</th>
                        <th className="text-left py-3 px-4 text-slate-400 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {transactions.slice(0, 50).map(t => (
                        <tr key={t.id} className="border-b border-slate-700/50 hover:bg-slate-700/30 transition-colors">
                          <td className="py-3 px-4 text-slate-300">
                            {new Date(t.date).toLocaleDateString('en-GB', { 
                              day: '2-digit', 
                              month: 'short', 
                              year: '2-digit' 
                            })}
                          </td>
                          <td className="py-3 px-4">
                            <Badge 
                              className={
                                t.type === 'RECEIPT' ? 'bg-emerald-600/20 text-emerald-400 border-emerald-600/30' :
                                t.type === 'INSPECTION' ? 'bg-blue-600/20 text-blue-400 border-blue-600/30' :
                                'bg-amber-600/20 text-amber-400 border-amber-600/30'
                              }
                              variant="outline"
                            >
                              {t.type}
                            </Badge>
                          </td>
                          <td className="py-3 px-4 text-white font-medium max-w-[200px] truncate">
                            {t.chemical || t.department || '-'}
                          </td>
                          <td className="py-3 px-4 text-right text-white font-medium">
                            {t.quantity ? t.quantity.toLocaleString() : '-'}
                          </td>
                          <td className="py-3 px-4 text-slate-400 max-w-[150px] truncate">
                            {t.fromLocation || t.location || '-'}
                          </td>
                          <td className="py-3 px-4 text-slate-400 max-w-[150px] truncate">
                            {t.toStation || t.issuedTo || '-'}
                          </td>
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-2">
                              {t.status === 'COMPLETED' || t.status === 'APPROVED' ? (
                                <CheckCircle className="h-4 w-4 text-emerald-500" />
                              ) : t.status === 'PENDING' ? (
                                <Clock className="h-4 w-4 text-amber-500" />
                              ) : (
                                <AlertTriangle className="h-4 w-4 text-red-500" />
                              )}
                              <span className="text-slate-300 text-xs">{t.status}</span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {transactions.length > 50 && (
                  <p className="text-sm text-slate-500 mt-4 text-center">
                    Showing 50 of {transactions.length} transactions. Export CSV for full data.
                  </p>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}

interface KPICardProps {
  icon: React.ReactNode
  label: string
  value: string | number
  subtitle: string
  color: 'emerald' | 'blue' | 'amber' | 'purple'
  trend?: 'up' | 'down'
}

function KPICard({ icon, label, value, subtitle, color, trend }: KPICardProps) {
  const colorClasses = {
    emerald: 'from-emerald-500/20 via-emerald-500/10 to-transparent border-emerald-500/30 text-emerald-400',
    blue: 'from-blue-500/20 via-blue-500/10 to-transparent border-blue-500/30 text-blue-400',
    amber: 'from-amber-500/20 via-amber-500/10 to-transparent border-amber-500/30 text-amber-400',
    purple: 'from-purple-500/20 via-purple-500/10 to-transparent border-purple-500/30 text-purple-400'
  }

  return (
    <Card className={`bg-gradient-to-br ${colorClasses[color]} border backdrop-blur`}>
      <CardContent className="p-4 sm:p-6">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <p className="text-xs sm:text-sm text-slate-400 font-medium uppercase tracking-wider">{label}</p>
            <p className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white mt-2">{value}</p>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">{subtitle}</p>
          </div>
          <div className={`p-2 sm:p-3 rounded-lg bg-slate-800/50 ${colorClasses[color].split(' ').pop()}`}>
            {icon}
          </div>
        </div>
        {trend && (
          <div className={`mt-3 flex items-center gap-1 text-xs ${trend === 'up' ? 'text-emerald-400' : 'text-amber-400'}`}>
            {trend === 'up' ? <TrendingUp className="h-3 w-3" /> : <ArrowDownLeft className="h-3 w-3" />}
            <span>{trend === 'up' ? 'Stock increasing' : 'Stock decreasing'}</span>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
