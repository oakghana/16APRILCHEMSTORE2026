'use client'

import React, { useState, useEffect } from 'react'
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
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, AreaChart, Area } from 'recharts'
import { ArrowUpRight, ArrowDownLeft, AlertCircle, CheckCircle, Clock, Package, Warehouse, TrendingUp, Download, Filter, RefreshCw } from 'lucide-react'
import { toast } from 'sonner'

interface Transaction {
  id: string
  type: 'RECEIPT' | 'INSPECTION' | 'ISSUANCE'
  date: string
  chemical?: string
  quantity?: number
  status: string
  description: string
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
  }
  locations: any[]
}

export function AnalyticsDashboard() {
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [days, setDays] = useState('30')
  const [location, setLocation] = useState('')
  const [locations, setLocations] = useState<any[]>([])

  useEffect(() => {
    fetchLocations()
  }, [])

  useEffect(() => {
    fetchAnalytics()
  }, [days, location])

  const fetchLocations = async () => {
    try {
      const res = await fetch('/api/locations')
      const data = await res.json()
      setLocations(data.locations || [])
    } catch (error) {
      console.error('[v0] Failed to fetch locations:', error)
    }
  }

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
    try {
      if (!analytics) return
      
      if (format === 'csv') {
        const headers = ['Date', 'Type', 'Chemical', 'Quantity', 'Status', 'Description']
        const rows = analytics.transactions.map(t => [
          t.date,
          t.type,
          t.chemical || t.chemicalId || '',
          t.quantity || '',
          t.status,
          t.description
        ])
        
        const csv = [headers, ...rows].map(row => row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n')
        const blob = new Blob([csv], { type: 'text/csv' })
        const url = window.URL.createObjectURL(blob)
        const a = document.createElement('a')
        a.href = url
        a.download = `analytics-${new Date().toISOString().split('T')[0]}.csv`
        a.click()
        toast.success('Report exported as CSV')
      }
    } catch (error) {
      console.error('[v0] Export error:', error)
      toast.error('Failed to export report')
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-emerald-500 mx-auto mb-4"></div>
          <p className="text-foreground/60">Loading analytics...</p>
        </div>
      </div>
    )
  }

  if (!analytics) {
    return (
      <div className="flex items-center justify-center h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
        <Card className="w-full max-w-md bg-slate-800/50 border-slate-700">
          <CardHeader>
            <CardTitle>No Data Available</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-foreground/60">No transactions found for the selected period.</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  const { summary, transactions, locations: locationsData } = analytics

  // Prepare chart data
  const dailyData = transactions.reduce((acc: any[], t: any) => {
    const date = t.date.split('T')[0]
    const existing = acc.find(d => d.date === date)
    if (existing) {
      if (t.type === 'RECEIPT') existing.received += t.quantity || 0
      if (t.type === 'ISSUANCE') existing.issued += t.quantity || 0
    } else {
      acc.push({
        date,
        received: t.type === 'RECEIPT' ? t.quantity || 0 : 0,
        issued: t.type === 'ISSUANCE' ? t.quantity || 0 : 0
      })
    }
    return acc
  }, []).reverse().slice(-30)

  const stockByLocation = locationsData.map(loc => ({
    name: loc.locations?.name || 'Unknown',
    current: loc.current_stock || 0,
    reserved: loc.reserved_stock || 0,
    available: Math.max(0, (loc.current_stock || 0) - (loc.reserved_stock || 0))
  })).filter(l => l.current > 0)

  const transactionTypes = [
    { name: 'Receipts', value: transactions.filter(t => t.type === 'RECEIPT').length, fill: '#10b981' },
    { name: 'Inspections', value: transactions.filter(t => t.type === 'INSPECTION').length, fill: '#3b82f6' },
    { name: 'Issuances', value: transactions.filter(t => t.type === 'ISSUANCE').length, fill: '#f59e0b' }
  ].filter(t => t.value > 0)

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900">
      <div className="max-w-7xl mx-auto p-4 sm:p-6 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white">Analytics Dashboard</h1>
            <p className="text-foreground/60 mt-1">Track all stock movements and transactions across locations</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button
              variant="outline"
              size="sm"
              onClick={fetchAnalytics}
              className="gap-2"
            >
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => exportReport('csv')}
              className="gap-2"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </Button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-col sm:flex-row gap-3 bg-slate-800/50 backdrop-blur p-4 rounded-lg border border-slate-700">
          <div className="flex-1">
            <label className="text-sm font-medium text-foreground/70 mb-2 block">Time Period</label>
            <Select value={days} onValueChange={setDays}>
              <SelectTrigger className="bg-slate-700 border-slate-600 text-white">
                <Filter className="h-4 w-4 mr-2 text-foreground/50" />
                <SelectValue />
              </SelectTrigger>
              <SelectContent className="bg-slate-700 border-slate-600">
                <SelectItem value="7">Last 7 days</SelectItem>
                <SelectItem value="30">Last 30 days</SelectItem>
                <SelectItem value="90">Last 90 days</SelectItem>
                <SelectItem value="365">Last year</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="flex-1">
            <label className="text-sm font-medium text-foreground/70 mb-2 block">Location</label>
            <Select value={location} onValueChange={setLocation}>
              <SelectTrigger className="bg-slate-700 border-slate-600 text-white">
                <Warehouse className="h-4 w-4 mr-2 text-foreground/50" />
                <SelectValue placeholder="All locations" />
              </SelectTrigger>
              <SelectContent className="bg-slate-700 border-slate-600">
                <SelectItem value="">All locations</SelectItem>
                {locations.map(loc => (
                  <SelectItem key={loc.id} value={loc.id.toString()}>
                    {loc.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
          <KPICard
            icon={<Package className="h-5 w-5" />}
            label="Current Stock"
            value={summary.currentStock.toFixed(0)}
            unit="units"
            color="emerald"
          />
          <KPICard
            icon={<ArrowUpRight className="h-5 w-5" />}
            label="Total Received"
            value={summary.totalReceived.toFixed(0)}
            unit="units"
            color="blue"
          />
          <KPICard
            icon={<ArrowDownLeft className="h-5 w-5" />}
            label="Total Issued"
            value={summary.totalIssuances.toFixed(0)}
            unit="units"
            color="amber"
          />
          <KPICard
            icon={<Warehouse className="h-5 w-5" />}
            label="Available Stock"
            value={summary.availableStock.toFixed(0)}
            unit="units"
            color="purple"
          />
        </div>

        {/* Charts Section */}
        <Tabs defaultValue="timeline" className="space-y-4">
          <TabsList className="grid w-full grid-cols-3 bg-slate-800/50 border border-slate-700">
            <TabsTrigger value="timeline" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white">Timeline</TabsTrigger>
            <TabsTrigger value="locations" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white">By Location</TabsTrigger>
            <TabsTrigger value="types" className="data-[state=active]:bg-emerald-600 data-[state=active]:text-white">Transaction Types</TabsTrigger>
          </TabsList>

          <TabsContent value="timeline" className="space-y-4">
            <Card className="bg-slate-800/50 border-slate-700">
              <CardHeader>
                <CardTitle className="text-lg">Stock Movement Timeline</CardTitle>
                <CardDescription>Daily receipt and issuance trends</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <AreaChart data={dailyData}>
                    <defs>
                      <linearGradient id="colorReceived" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.8}/>
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0}/>
                      </linearGradient>
                      <linearGradient id="colorIssued" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.8}/>
                        <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="date" stroke="#94a3b8" />
                    <YAxis stroke="#94a3b8" />
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: '8px' }} />
                    <Legend />
                    <Area type="monotone" dataKey="received" stroke="#10b981" fillOpacity={1} fill="url(#colorReceived)" />
                    <Area type="monotone" dataKey="issued" stroke="#f59e0b" fillOpacity={1} fill="url(#colorIssued)" />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="locations" className="space-y-4">
            <Card className="bg-slate-800/50 border-slate-700">
              <CardHeader>
                <CardTitle className="text-lg">Stock Levels by Location</CardTitle>
                <CardDescription>Current and reserved stock distribution</CardDescription>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={stockByLocation}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                    <XAxis dataKey="name" stroke="#94a3b8" angle={-45} textAnchor="end" height={80} />
                    <YAxis stroke="#94a3b8" />
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: '8px' }} />
                    <Legend />
                    <Bar dataKey="current" name="Current" fill="#10b981" />
                    <Bar dataKey="reserved" name="Reserved" fill="#f59e0b" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="types" className="space-y-4">
            <Card className="bg-slate-800/50 border-slate-700">
              <CardHeader>
                <CardTitle className="text-lg">Transaction Distribution</CardTitle>
                <CardDescription>Breakdown by transaction type</CardDescription>
              </CardHeader>
              <CardContent className="flex justify-center">
                <ResponsiveContainer width="100%" height={300}>
                  <PieChart>
                    <Pie data={transactionTypes} cx="50%" cy="50%" labelLine={false} label={({ name, value }) => `${name}: ${value}`} outerRadius={100} fill="#8884d8" dataKey="value">
                      {transactionTypes.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={entry.fill} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ backgroundColor: '#1e293b', border: '1px solid #475569', borderRadius: '8px' }} />
                  </PieChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Transactions Table */}
        <Card className="bg-slate-800/50 border-slate-700">
          <CardHeader>
            <CardTitle className="text-lg">Transaction History</CardTitle>
            <CardDescription>All stock movements: Receipt → Inspection → Issuance (linked and tracked)</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-700">
                    <th className="text-left py-3 px-4 text-foreground/70 font-medium">Date</th>
                    <th className="text-left py-3 px-4 text-foreground/70 font-medium">Type</th>
                    <th className="text-left py-3 px-4 text-foreground/70 font-medium">Chemical</th>
                    <th className="text-right py-3 px-4 text-foreground/70 font-medium">Quantity</th>
                    <th className="text-left py-3 px-4 text-foreground/70 font-medium">Status</th>
                    <th className="text-left py-3 px-4 text-foreground/70 font-medium">Details</th>
                  </tr>
                </thead>
                <tbody>
                  {transactions.slice(0, 25).map(transaction => (
                    <tr key={transaction.id} className="border-b border-slate-700 hover:bg-slate-700/30 transition">
                      <td className="py-3 px-4 text-foreground/80">{new Date(transaction.date).toLocaleDateString()}</td>
                      <td className="py-3 px-4">
                        <Badge variant={
                          transaction.type === 'RECEIPT' ? 'default' :
                          transaction.type === 'INSPECTION' ? 'secondary' :
                          'destructive'
                        }>
                          {transaction.type}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-foreground/80 font-medium">{transaction.chemical || transaction.chemicalId || '-'}</td>
                      <td className="py-3 px-4 text-right">{(transaction.quantity || 0).toFixed(2)}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          {transaction.status === 'COMPLETED' || transaction.status === 'APPROVED' ? (
                            <CheckCircle className="h-4 w-4 text-emerald-500" />
                          ) : (
                            <Clock className="h-4 w-4 text-amber-500" />
                          )}
                          <span className="text-sm text-foreground/80">{transaction.status}</span>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-foreground/60 truncate max-w-xs">{transaction.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {transactions.length > 25 && (
              <p className="text-sm text-foreground/50 mt-4 text-center">Showing 25 of {transactions.length} transactions</p>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}

interface KPICardProps {
  icon: React.ReactNode
  label: string
  value: string | number
  unit: string
  color: string
}

function KPICard({ icon, label, value, unit, color }: KPICardProps) {
  const colorMap = {
    emerald: 'from-emerald-500/20 to-emerald-500/5 border-emerald-500/30',
    blue: 'from-blue-500/20 to-blue-500/5 border-blue-500/30',
    amber: 'from-amber-500/20 to-amber-500/5 border-amber-500/30',
    purple: 'from-purple-500/20 to-purple-500/5 border-purple-500/30'
  }

  const iconColorMap = {
    emerald: 'text-emerald-400',
    blue: 'text-blue-400',
    amber: 'text-amber-400',
    purple: 'text-purple-400'
  }

  return (
    <Card className={`bg-gradient-to-br ${colorMap[color as keyof typeof colorMap]} border`}>
      <CardContent className="p-6">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-sm text-foreground/60 font-medium">{label}</p>
            <p className="text-3xl font-bold text-white mt-3">{value}</p>
            <p className="text-xs text-foreground/50 mt-2">{unit}</p>
          </div>
          <div className={`p-3 rounded-lg bg-slate-700/50 ${iconColorMap[color as keyof typeof iconColorMap]}`}>
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}
