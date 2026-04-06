'use client'

import { useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { AlertTriangle, TrendingDown, TrendingUp, Package } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { formatCurrencyNumber } from '@/lib/chemical-rate-lookup'

interface StockItem {
  chemical_id: number
  chemical_name: string
  unit: string
  location: string
  current: number
  minimum: number
  maximum: number
  reserved: number
  available: number
  status: 'low' | 'optimal' | 'excess'
  lastUpdated: string
}

interface MovementTrend {
  chemical_id: number
  chemical_name: string
  transactions: Array<{
    type: string
    quantity: number
    date: string
  }>
  netChange: number
}

interface AnalyticsData {
  stock_overview: StockItem[]
  movement_trends: MovementTrend[]
  summary: {
    total_chemicals: number
    low_stock_count: number
    excess_stock_count: number
  }
}

export function StockInventoryAnalytics() {
  const supabase = createClient()
  const [data, setData] = useState<AnalyticsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [user, setUser] = useState<any>(null)

  useEffect(() => {
    loadAnalytics()
  }, [])

  const loadAnalytics = async () => {
    try {
      // Get current user
      const stored = localStorage.getItem('qcc_user')
      if (stored) {
        const u = JSON.parse(stored)
        setUser(u)

        const res = await fetch(`/api/analytics/stock?user_id=${u.id}`)
        if (res.ok) {
          const json = await res.json()
          setData(json)
        }
      }
    } catch (err) {
      console.error('[v0] Analytics load error:', err)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return <div className="p-4 text-center text-muted-foreground">Loading analytics...</div>
  }

  if (!data) {
    return <div className="p-4 text-center text-muted-foreground">No analytics data available</div>
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'low':
        return 'bg-red-100 text-red-800'
      case 'excess':
        return 'bg-yellow-100 text-yellow-800'
      case 'optimal':
        return 'bg-green-100 text-green-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  return (
    <div className="w-full space-y-6 p-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Chemicals</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">{data.summary.total_chemicals}</div>
            <p className="text-xs text-muted-foreground mt-1">In inventory</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-red-500" />
              Low Stock
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-red-600">{data.summary.low_stock_count}</div>
            <p className="text-xs text-muted-foreground mt-1">Below minimum level</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-yellow-500" />
              Excess Stock
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-yellow-600">{data.summary.excess_stock_count}</div>
            <p className="text-xs text-muted-foreground mt-1">Above maximum level</p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="overview" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="overview">Stock Overview</TabsTrigger>
          <TabsTrigger value="trends">Movement Trends</TabsTrigger>
        </TabsList>

        <TabsContent value="overview" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Current Stock Levels</CardTitle>
              <CardDescription>All chemicals and their current inventory status</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Chemical</TableHead>
                      <TableHead>Location</TableHead>
                      <TableHead className="text-right">Current</TableHead>
                      <TableHead className="text-right">Available</TableHead>
                      <TableHead className="text-right">Min</TableHead>
                      <TableHead className="text-right">Max</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.stock_overview.map((item) => (
                      <TableRow key={`${item.chemical_id}-${item.location}`}>
                        <TableCell className="font-medium">{item.chemical_name}</TableCell>
                        <TableCell>{item.location}</TableCell>
                        <TableCell className="text-right">
                          {formatCurrencyNumber(item.current)} {item.unit}
                        </TableCell>
                        <TableCell className="text-right">
                          {formatCurrencyNumber(item.available)} {item.unit}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">
                          {formatCurrencyNumber(item.minimum)}
                        </TableCell>
                        <TableCell className="text-right text-muted-foreground">
                          {formatCurrencyNumber(item.maximum)}
                        </TableCell>
                        <TableCell>
                          <Badge className={getStatusColor(item.status)}>
                            {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="trends" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Recent Movement Trends</CardTitle>
              <CardDescription>Net stock changes from recent transactions</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {data.movement_trends.slice(0, 10).map((trend) => (
                  <div key={trend.chemical_id} className="flex items-center justify-between p-3 border rounded-lg">
                    <div className="flex-1">
                      <p className="font-medium">{trend.chemical_name}</p>
                      <p className="text-sm text-muted-foreground">
                        {trend.transactions.length} transactions
                      </p>
                    </div>
                    <div className="text-right">
                      {trend.netChange > 0 ? (
                        <div className="flex items-center gap-2 text-green-600">
                          <TrendingUp className="h-4 w-4" />
                          <span>+{formatCurrencyNumber(trend.netChange)}</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-red-600">
                          <TrendingDown className="h-4 w-4" />
                          <span>{formatCurrencyNumber(trend.netChange)}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
