'use client'

import { useState, useEffect, useCallback } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { LineChart, Line, BarChart, Bar, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, AreaChart, Area } from 'recharts'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/lib/auth'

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

interface StockData {
  chemical: string
  current: number
  minimum: number
  maximum: number
  status: 'ok' | 'low' | 'critical'
}

interface AllocationData {
  chemical: string
  allocated: number
  available: number
  pending: number
}

interface TrendData {
  date: string
  stock: number
  issuance: number
  receipt: number
}

interface LocationData {
  location: string
  stock: number
  allocation: number
  usage: number
}

const COLORS = ['#10b981', '#f59e0b', '#ef4444', '#3b82f6', '#8b5cf6', '#ec4899']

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

  const [stockData, setStockData] = useState<StockData[]>([])
  const [allocationData, setAllocationData] = useState<AllocationData[]>([])
  const [trendData, setTrendData] = useState<TrendData[]>([])
  const [locationData, setLocationData] = useState<LocationData[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('stock')

  // Determine data scope based on user role
  const getLocationFilter = useCallback(() => {
    if (isHeadOfficeKeeper || isExecutive || isAccountHead || isHOD) {
      return null // See all locations
    }
    if (isRegionalKeeper) {
      return { region_id: userRegionId }
    }
    if (isDistrictKeeper) {
      return { location_id: userLocationId }
    }
    if (isZonalOfficer) {
      return { zone_id: userZoneId }
    }
    return { location_id: userLocationId }
  }, [isHeadOfficeKeeper, isExecutive, isAccountHead, isHOD, isRegionalKeeper, isDistrictKeeper, isZonalOfficer, userRegionId, userLocationId, userZoneId])

  // Load stock data
  const loadStockData = useCallback(async () => {
    try {
      const locationFilter = getLocationFilter()
      let query = supabase
        .from('chemical_stock')
        .select(`
          current_stock,
          minimum_stock,
          maximum_stock,
          chemical:chemical_id (name),
          location:location_id (name, region_id, type)
        `)
        .limit(20)

      if (locationFilter?.location_id) {
        query = query.eq('location_id', locationFilter.location_id)
      } else if (locationFilter?.region_id) {
        // For regional keeper, join with locations to filter by region
        query = query.filter('location:location_id(region_id).eq', locationFilter.region_id)
      } else if (locationFilter?.zone_id) {
        query = query.filter('location:location_id(zone_id).eq', locationFilter.zone_id)
      }

      const { data, error } = await query

      if (error) throw error

      const processed = (data || []).map((item: any) => {
        const current = item.current_stock || 0
        const minimum = item.minimum_stock || 0
        let status: 'ok' | 'low' | 'critical' = 'ok'
        
        if (current <= 0) status = 'critical'
        else if (current <= minimum) status = 'low'

        return {
          chemical: item.chemical?.name || 'Unknown',
          current,
          minimum,
          maximum: item.maximum_stock || 0,
          status,
        }
      })

      setStockData(processed)
    } catch (err) {
      console.error('Error loading stock data:', err)
    }
  }, [supabase, getLocationFilter])

  // Load allocation data
  const loadAllocationData = useCallback(async () => {
    try {
      const locationFilter = getLocationFilter()
      let query = supabase
        .from('chemical_issuances')
        .select(`
          number_of_units,
          quantity_remaining,
          chemical:chemical_id (name),
          status
        `)
        .limit(20)

      if (locationFilter?.location_id) {
        query = query.eq('to_location_id', locationFilter.location_id)
      }

      const { data, error } = await query

      if (error) throw error

      const processed = (data || []).reduce((acc: AllocationData[], item: any) => {
        const existing = acc.find((d) => d.chemical === item.chemical?.name)
        const issued = item.number_of_units || 0
        const remaining = item.quantity_remaining || 0
        const allocated = issued - remaining

        if (existing) {
          existing.allocated += allocated
          existing.available += remaining
          if (item.status === 'pending') existing.pending += issued
        } else {
          acc.push({
            chemical: item.chemical?.name || 'Unknown',
            allocated,
            available: remaining,
            pending: item.status === 'pending' ? issued : 0,
          })
        }
        return acc
      }, [])

      setAllocationData(processed)
    } catch (err) {
      console.error('Error loading allocation data:', err)
    }
  }, [supabase, getLocationFilter])

  // Load trend data
  const loadTrendData = useCallback(async () => {
    try {
      const { data: receipts } = await supabase
        .from('chemical_receipts')
        .select('receipt_date, total_volume')
        .order('receipt_date', { ascending: false })
        .limit(30)

      const { data: issuances } = await supabase
        .from('chemical_issuances')
        .select('issuance_date, total_volume')
        .order('issuance_date', { ascending: false })
        .limit(30)

      const { data: stock } = await supabase
        .from('chemical_stock')
        .select('last_updated, current_stock')
        .order('last_updated', { ascending: false })
        .limit(30)

      // Group by date
      const dateMap = new Map<string, TrendData>()

      receipts?.forEach((r: any) => {
        const date = r.receipt_date
        if (!dateMap.has(date)) {
          dateMap.set(date, { date, stock: 0, issuance: 0, receipt: 0 })
        }
        const entry = dateMap.get(date)!
        entry.receipt = (entry.receipt || 0) + (r.total_volume || 0)
      })

      issuances?.forEach((i: any) => {
        const date = i.issuance_date
        if (!dateMap.has(date)) {
          dateMap.set(date, { date, stock: 0, issuance: 0, receipt: 0 })
        }
        const entry = dateMap.get(date)!
        entry.issuance = (entry.issuance || 0) + (i.total_volume || 0)
      })

      stock?.forEach((s: any) => {
        const date = new Date(s.last_updated).toISOString().split('T')[0]
        if (!dateMap.has(date)) {
          dateMap.set(date, { date, stock: 0, issuance: 0, receipt: 0 })
        }
        const entry = dateMap.get(date)!
        entry.stock = (s.current_stock || 0)
      })

      const trends = Array.from(dateMap.values())
        .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
        .slice(-30)

      setTrendData(trends)
    } catch (err) {
      console.error('Error loading trend data:', err)
    }
  }, [supabase])

  // Load location data
  const loadLocationData = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('ho_stock_reconciliation')
        .select('*')
        .limit(20)

      if (error) throw error

      const processed = (data || []).map((item: any) => ({
        location: item.location_name || 'Unknown',
        stock: item.available_for_issuance || 0,
        allocation: item.available_for_approval || 0,
        usage: item.issuance_stock || 0,
      }))

      setLocationData(processed)
    } catch (err) {
      console.error('Error loading location data:', err)
    }
  }, [supabase])

  // Load all data
  useEffect(() => {
    const loadAll = async () => {
      setLoading(true)
      await Promise.all([
        loadStockData(),
        loadAllocationData(),
        loadTrendData(),
        loadLocationData(),
      ])
      setLoading(false)
    }

    loadAll()
  }, [loadStockData, loadAllocationData, loadTrendData, loadLocationData])

  if (loading) {
    return (
      <Card>
        <CardContent className="pt-6">
          <p className="text-center text-muted-foreground">Loading analytics...</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="w-full">
      <CardHeader>
        <CardTitle>Analytics & Reports Dashboard</CardTitle>
        <CardDescription>
          {isHeadOfficeKeeper && 'View all nationwide analytics'}
          {isExecutive && 'Executive analytics overview'}
          {isAccountHead && 'Account management analytics'}
          {isHOD && 'Department head analytics'}
          {isRegionalKeeper && 'Regional analytics'}
          {isDistrictKeeper && 'District analytics'}
          {isZonalOfficer && 'Zonal analytics'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="stock">Stock</TabsTrigger>
            <TabsTrigger value="allocation">Allocation</TabsTrigger>
            <TabsTrigger value="reports">Reports</TabsTrigger>
            <TabsTrigger value="analytics">Analytics</TabsTrigger>
          </TabsList>

          {/* STOCK TAB */}
          <TabsContent value="stock" className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Stock Levels</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={stockData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="chemical" angle={-45} textAnchor="end" height={100} />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="current" fill="#10b981" name="Current" />
                      <Bar dataKey="minimum" fill="#f59e0b" name="Minimum" />
                      <Bar dataKey="maximum" fill="#3b82f6" name="Maximum" />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Stock Status Distribution</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={[
                          { name: 'OK', value: stockData.filter((d) => d.status === 'ok').length },
                          { name: 'Low', value: stockData.filter((d) => d.status === 'low').length },
                          { name: 'Critical', value: stockData.filter((d) => d.status === 'critical').length },
                        ]}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ name, value }) => `${name}: ${value}`}
                        outerRadius={100}
                        fill="#8884d8"
                        dataKey="value"
                      >
                        {COLORS.map((color, index) => (
                          <Cell key={`cell-${index}`} fill={color} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Detailed Stock List</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {stockData.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between border-b pb-2">
                      <div>
                        <p className="font-medium">{item.chemical}</p>
                        <p className="text-xs text-muted-foreground">Status: {item.status}</p>
                      </div>
                      <div className="text-right">
                        <p className="font-bold">{item.current}</p>
                        <p className="text-xs text-muted-foreground">Min: {item.minimum}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ALLOCATION TAB */}
          <TabsContent value="allocation" className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Allocation Status</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <BarChart data={allocationData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="chemical" angle={-45} textAnchor="end" height={100} />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Bar dataKey="allocated" fill="#10b981" name="Allocated" />
                      <Bar dataKey="available" fill="#3b82f6" name="Available" />
                      <Bar dataKey="pending" fill="#f59e0b" name="Pending" />
                    </BarChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Allocation Ratio</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <PieChart>
                      <Pie
                        data={[
                          {
                            name: 'Allocated',
                            value: allocationData.reduce((sum, d) => sum + d.allocated, 0),
                          },
                          {
                            name: 'Available',
                            value: allocationData.reduce((sum, d) => sum + d.available, 0),
                          },
                          {
                            name: 'Pending',
                            value: allocationData.reduce((sum, d) => sum + d.pending, 0),
                          },
                        ]}
                        cx="50%"
                        cy="50%"
                        labelLine={false}
                        label={({ name, value }) => `${name}: ${value}`}
                        outerRadius={100}
                        fill="#8884d8"
                        dataKey="value"
                      >
                        {COLORS.map((color, index) => (
                          <Cell key={`cell-${index}`} fill={color} />
                        ))}
                      </Pie>
                      <Tooltip />
                    </PieChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Allocation Details</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-2">
                  {allocationData.map((item, idx) => (
                    <div key={idx} className="flex items-center justify-between border-b pb-2">
                      <p className="font-medium">{item.chemical}</p>
                      <div className="flex gap-4 text-right">
                        <div>
                          <p className="text-xs text-muted-foreground">Allocated</p>
                          <p className="font-bold">{item.allocated}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Available</p>
                          <p className="font-bold">{item.available}</p>
                        </div>
                        <div>
                          <p className="text-xs text-muted-foreground">Pending</p>
                          <p className="font-bold">{item.pending}</p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* REPORTS TAB */}
          <TabsContent value="reports" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Trends Over Time</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={400}>
                  <AreaChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Area type="monotone" dataKey="stock" fill="#10b981" stroke="#059669" name="Stock" />
                    <Area type="monotone" dataKey="issuance" fill="#f59e0b" stroke="#d97706" name="Issuance" />
                    <Area type="monotone" dataKey="receipt" fill="#3b82f6" stroke="#1d4ed8" name="Receipt" />
                  </AreaChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Location-wise Distribution</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={400}>
                  <BarChart data={locationData}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="location" angle={-45} textAnchor="end" height={100} />
                    <YAxis />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="stock" fill="#10b981" name="Stock Level" />
                    <Bar dataKey="allocation" fill="#3b82f6" name="Allocation" />
                    <Bar dataKey="usage" fill="#f59e0b" name="Usage" />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ANALYTICS TAB */}
          <TabsContent value="analytics" className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Daily Stock Movement</CardTitle>
                </CardHeader>
                <CardContent>
                  <ResponsiveContainer width="100%" height={300}>
                    <LineChart data={trendData}>
                      <CartesianGrid strokeDasharray="3 3" />
                      <XAxis dataKey="date" />
                      <YAxis />
                      <Tooltip />
                      <Legend />
                      <Line type="monotone" dataKey="stock" stroke="#10b981" name="Current Stock" />
                      <Line type="monotone" dataKey="issuance" stroke="#f59e0b" name="Issuances" />
                      <Line type="monotone" dataKey="receipt" stroke="#3b82f6" name="Receipts" />
                    </LineChart>
                  </ResponsiveContainer>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Key Metrics</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">Total Chemicals Tracked</p>
                    <p className="text-2xl font-bold">{stockData.length}</p>
                  </div>
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">Total Stock Value</p>
                    <p className="text-2xl font-bold">
                      {stockData.reduce((sum, d) => sum + d.current, 0).toLocaleString()}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">Critical Stock Items</p>
                    <p className="text-2xl font-bold text-red-600">
                      {stockData.filter((d) => d.status === 'critical').length}
                    </p>
                  </div>
                  <div className="space-y-2">
                    <p className="text-sm text-muted-foreground">Low Stock Items</p>
                    <p className="text-2xl font-bold text-yellow-600">
                      {stockData.filter((d) => d.status === 'low').length}
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Summary Report</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="rounded-lg border p-3">
                  <p className="font-semibold">Current Period Summary</p>
                  <p className="text-sm text-muted-foreground mt-1">
                    Total receipts: {trendData.reduce((sum, d) => sum + d.receipt, 0)} units
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Total issuances: {trendData.reduce((sum, d) => sum + d.issuance, 0)} units
                  </p>
                  <p className="text-sm text-muted-foreground">
                    Average stock level: {Math.round(trendData.reduce((sum, d) => sum + d.stock, 0) / (trendData.length || 1))} units
                  </p>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
