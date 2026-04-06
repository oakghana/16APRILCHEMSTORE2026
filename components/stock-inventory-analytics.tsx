'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Loader2, AlertTriangle, TrendingDown, Package, Lock } from 'lucide-react'
import { DataTable } from '@/components/data-table'

interface StockData {
  chemical_id: number
  chemical_name: string
  location_id: number
  location_name: string
  current_stock: number
  approval_stock: number
  reserved_stock: number
  available_stock: number
  minimum_stock: number
  maximum_stock: number
  measurement_unit: string
  stock_status: 'critical' | 'low' | 'adequate' | 'optimal'
}

interface StockAnalyticsProps {
  isHeadOfficeKeeper?: boolean
  isRegionalKeeper?: boolean
  isHeadOfficeExecutive?: boolean
  isAccountHead?: boolean
  userRegion?: string
  userLocation?: number
}

export function StockInventoryAnalytics({
  isHeadOfficeKeeper = false,
  isRegionalKeeper = false,
  isHeadOfficeExecutive = false,
  isAccountHead = false,
  userRegion,
  userLocation,
}: StockAnalyticsProps) {
  const [stockData, setStockData] = useState<StockData[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeView, setActiveView] = useState<'all' | 'critical' | 'low' | 'summary'>('all')
  const [supabase] = useState(() => createClient())

  useEffect(() => {
    fetchStockData()
  }, [])

  const fetchStockData = async () => {
    setLoading(true)
    setError(null)
    try {
      let query = supabase
        .from('chemical_stock')
        .select(`
          id,
          chemical_id,
          location_id,
          current_stock,
          approval_stock,
          reserved_stock,
          minimum_stock,
          maximum_stock,
          measurement_unit,
          chemicals(id, name),
          qcc_locations(id, name, region_id, qcc_regions(id, name))
        `)

      // Apply location-based filtering
      if (isRegionalKeeper && userLocation) {
        query = query.eq('location_id', userLocation)
      } else if (!isHeadOfficeKeeper && !isHeadOfficeExecutive && !isAccountHead) {
        // Restrict to user's location if not HO role
        query = query.eq('location_id', userLocation)
      }

      const { data, error: fetchError } = await query

      if (fetchError) throw fetchError

      // Transform and enrich data
      const enrichedData: StockData[] = (data || []).map((item: any) => {
        const currentStock = item.current_stock || 0
        const approvalStock = item.approval_stock || 0
        const reservedStock = item.reserved_stock || 0
        const availableStock = currentStock - approvalStock - reservedStock
        const minimumStock = item.minimum_stock || 0

        let status: 'critical' | 'low' | 'adequate' | 'optimal'
        if (currentStock === 0) {
          status = 'critical'
        } else if (currentStock <= minimumStock) {
          status = 'low'
        } else if (currentStock >= (item.maximum_stock || minimumStock * 2)) {
          status = 'optimal'
        } else {
          status = 'adequate'
        }

        return {
          chemical_id: item.chemical_id,
          chemical_name: item.chemicals?.name || 'Unknown',
          location_id: item.location_id,
          location_name: item.qcc_locations?.name || 'Unknown Location',
          current_stock: currentStock,
          approval_stock: approvalStock,
          reserved_stock: reservedStock,
          available_stock: Math.max(0, availableStock),
          minimum_stock: minimumStock,
          maximum_stock: item.maximum_stock || 0,
          measurement_unit: item.measurement_unit || 'units',
          stock_status: status,
        }
      })

      setStockData(enrichedData)
    } catch (err: any) {
      console.error('[v0] Stock analytics error:', err)
      setError(err?.message || 'Failed to fetch stock data')
    } finally {
      setLoading(false)
    }
  }

  const filterData = () => {
    switch (activeView) {
      case 'critical':
        return stockData.filter(item => item.stock_status === 'critical' || item.stock_status === 'low')
      case 'low':
        return stockData.filter(item => item.stock_status === 'low')
      case 'summary':
        return stockData
      default:
        return stockData
    }
  }

  const filteredData = filterData()

  const criticalCount = stockData.filter(item => item.stock_status === 'critical').length
  const lowCount = stockData.filter(item => item.stock_status === 'low').length
  const totalApprovalStock = stockData.reduce((sum, item) => sum + item.approval_stock, 0)

  const columns = [
    {
      key: 'chemical_name' as const,
      label: 'Chemical',
      render: (value: string) => <span className="font-medium">{value}</span>,
    },
    {
      key: 'location_name' as const,
      label: 'Location',
      render: (value: string) => <span className="text-sm text-muted-foreground">{value}</span>,
    },
    {
      key: 'current_stock' as const,
      label: 'Stock at Hand',
      render: (_: any, row: StockData) => (
        <div className="text-right font-semibold">
          {row.current_stock} {row.measurement_unit}
        </div>
      ),
    },
    {
      key: 'approval_stock' as const,
      label: 'Stock While Approving',
      render: (_: any, row: StockData) => (
        <div className="flex items-center gap-2 justify-end">
          <Lock className="h-4 w-4 text-amber-600" />
          <span className="font-semibold text-amber-600">{row.approval_stock} {row.measurement_unit}</span>
        </div>
      ),
    },
    {
      key: 'available_stock' as const,
      label: 'Available for Use',
      render: (_: any, row: StockData) => (
        <div className="text-right font-medium text-green-600">
          {row.available_stock} {row.measurement_unit}
        </div>
      ),
    },
    {
      key: 'stock_status' as const,
      label: 'Status',
      render: (_: any, row: StockData) => (
        <Badge
          variant={
            row.stock_status === 'critical'
              ? 'destructive'
              : row.stock_status === 'low'
                ? 'outline'
                : row.stock_status === 'optimal'
                  ? 'default'
                  : 'secondary'
          }
          className={
            row.stock_status === 'low' ? 'border-amber-600 text-amber-600 bg-amber-50' : ''
          }
        >
          {row.stock_status.toUpperCase()}
        </Badge>
      ),
    },
  ]

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center space-y-3">
          <Loader2 className="h-8 w-8 animate-spin mx-auto text-primary" />
          <p className="text-sm text-muted-foreground">Loading stock analytics...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    )
  }

  return (
    <div className="space-y-6">
      {/* Key Metrics Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Stock at Hand</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold">
              {stockData.reduce((sum, item) => sum + item.current_stock, 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Physical inventory</p>
          </CardContent>
        </Card>

        <Card className="border-amber-200 bg-amber-50">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-amber-900">Stock While Approving</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-amber-700">{totalApprovalStock}</div>
            <p className="text-xs text-amber-700/70 mt-1">Reserved for approvals</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Available for Use</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-3xl font-bold text-green-600">
              {stockData.reduce((sum, item) => sum + item.available_stock, 0)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Ready for issuance</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Critical Items</CardTitle>
          </CardHeader>
          <CardContent>
            <div className={`text-3xl font-bold ${criticalCount > 0 ? 'text-red-600' : 'text-green-600'}`}>
              {criticalCount}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {lowCount} low stock
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Important Alert for Approval Decisions */}
      {totalApprovalStock > 0 && (
        <Alert className="border-amber-200 bg-amber-50">
          <Lock className="h-4 w-4 text-amber-600" />
          <AlertDescription className="text-amber-900">
            <strong>{totalApprovalStock} units</strong> are currently reserved for pending requisition approvals.
            This stock is temporarily unavailable for use until approvals are completed.
          </AlertDescription>
        </Alert>
      )}

      {/* Stock Details Table */}
      <Card>
        <CardHeader>
          <CardTitle>Stock Inventory Details</CardTitle>
          <CardDescription>
            Real-time view of stock at hand and stock reserved for approvals. Use this information to make informed
            approval decisions.
          </CardDescription>
        </CardHeader>
        <CardContent>
            <Tabs value={activeView} onValueChange={setActiveView} className="w-full">
            <TabsList className="grid w-full grid-cols-4 bg-muted">
              <TabsTrigger value="all" className="text-xs">
                All Items
              </TabsTrigger>
              <TabsTrigger value="critical" className="text-xs">
                <AlertTriangle className="h-3 w-3 mr-1" />
                Critical/Low
              </TabsTrigger>
              <TabsTrigger value="low" className="text-xs">
                <TrendingDown className="h-3 w-3 mr-1" />
                Low Stock
              </TabsTrigger>
              <TabsTrigger value="summary" className="text-xs">
                <Package className="h-3 w-3 mr-1" />
                Summary
              </TabsTrigger>
            </TabsList>

            <TabsContent value="all" className="mt-4">
              <DataTable columns={columns} data={filteredData} />
            </TabsContent>

            <TabsContent value="critical" className="mt-4">
              <div className="space-y-3">
                {filteredData.length > 0 ? (
                  <DataTable columns={columns} data={filteredData} />
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    No critical or low stock items
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="low" className="mt-4">
              <div className="space-y-3">
                {filteredData.length > 0 ? (
                  <DataTable columns={columns} data={filteredData} />
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    No low stock items
                  </div>
                )}
              </div>
            </TabsContent>

            <TabsContent value="summary" className="mt-4">
              <div className="space-y-4">
                {stockData.length > 0 ? (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {stockData.map(item => (
                      <Card key={`${item.chemical_id}-${item.location_id}`} className="p-4">
                        <div className="space-y-3">
                          <div className="flex items-start justify-between">
                            <div>
                              <p className="font-semibold text-sm">{item.chemical_name}</p>
                              <p className="text-xs text-muted-foreground">{item.location_name}</p>
                            </div>
                            <Badge
                              variant={
                                item.stock_status === 'critical'
                                  ? 'destructive'
                                  : item.stock_status === 'low'
                                    ? 'outline'
                                    : 'default'
                              }
                            >
                              {item.stock_status}
                            </Badge>
                          </div>
                          <div className="grid grid-cols-3 gap-2 text-xs">
                            <div>
                              <p className="text-muted-foreground">At Hand</p>
                              <p className="font-semibold text-lg">{item.current_stock}</p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">Approving</p>
                              <p className="font-semibold text-lg text-amber-600">{item.approval_stock}</p>
                            </div>
                            <div>
                              <p className="text-muted-foreground">Available</p>
                              <p className="font-semibold text-lg text-green-600">{item.available_stock}</p>
                            </div>
                          </div>
                          <div className="border-t pt-2 text-xs">
                            <p className="text-muted-foreground">Minimum: {item.minimum_stock} • Maximum: {item.maximum_stock}</p>
                          </div>
                        </div>
                      </Card>
                    ))}
                  </div>
                ) : (
                  <div className="text-center py-8 text-muted-foreground">
                    No stock data available
                  </div>
                )}
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Information Panel */}
      <Card className="bg-blue-50 border-blue-200">
        <CardHeader>
          <CardTitle className="text-base text-blue-900">Understanding the Stock View</CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-blue-800 space-y-2">
          <p>
            <strong>Stock at Hand:</strong> Physical inventory currently in storage
          </p>
          <p>
            <strong>Stock While Approving:</strong> Quantity locked/reserved for pending requisition approvals (appears in `approval_stock` column)
          </p>
          <p>
            <strong>Available for Use:</strong> Stock at Hand - (Approval Stock + Reserved Stock)
          </p>
          <p>
            This information helps you make approval decisions while ensuring accurate stock tracking across concurrent operations.
          </p>
        </CardContent>
      </Card>
    </div>
  )
}
