'use client'

import { useEffect, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { AlertTriangle, Search } from 'lucide-react'

interface StockTabProps {
  locationId?: number
  userRole?: string
}

export function StockTab({ locationId, userRole }: StockTabProps) {
  const supabase = createClient()
  const [chemicals, setChemicals] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [sortBy, setSortBy] = useState<'name' | 'stock' | 'minimum'>('name')

  useEffect(() => {
    fetchStockLevels()
  }, [locationId])

  const fetchStockLevels = async () => {
    try {
      setLoading(true)
      const query = supabase
        .from('chemical_stock_levels')
        .select(`
          id,
          chemical_id,
          quantity_on_hand,
          minimum_stock_level,
          maximum_stock_level,
          reorder_point,
          chemicals(id, name, measurement_unit, unit_of_issue),
          locations(id, location_name)
        `)
        .order('chemicals(name)', { ascending: true })

      if (locationId) {
        query.eq('location_id', locationId)
      }

      const { data, error } = await query

      if (error) {
        console.error('Error fetching stock:', error)
        setChemicals([])
      } else {
        setChemicals(data || [])
      }
    } catch (err) {
      console.error('Error:', err)
      setChemicals([])
    } finally {
      setLoading(false)
    }
  }

  const filteredChemicals = chemicals
    .filter(item => 
      item.chemicals?.name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.chemicals?.unit_of_issue?.toLowerCase().includes(searchTerm.toLowerCase())
    )
    .sort((a, b) => {
      switch (sortBy) {
        case 'stock':
          return (b.quantity_on_hand || 0) - (a.quantity_on_hand || 0)
        case 'minimum':
          return (a.quantity_on_hand || 0) - (a.minimum_stock_level || 0)
        default:
          return (a.chemicals?.name || '').localeCompare(b.chemicals?.name || '')
      }
    })

  const lowStockCount = chemicals.filter(c => (c.quantity_on_hand || 0) < (c.minimum_stock_level || 0)).length
  const totalChemicals = chemicals.length
  const totalValue = chemicals.reduce((sum, c) => sum + (c.quantity_on_hand || 0), 0)

  if (loading) {
    return (
      <div className="flex justify-center items-center py-8">
        <p className="text-muted-foreground">Loading stock levels...</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="text-center">
              <div className="text-3xl font-bold">{totalChemicals}</div>
              <div className="text-sm text-muted-foreground">Total Chemicals</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-center">
              <div className="text-3xl font-bold text-orange-600">{lowStockCount}</div>
              <div className="text-sm text-muted-foreground">Low Stock Items</div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-center">
              <div className="text-3xl font-bold">{totalValue}</div>
              <div className="text-sm text-muted-foreground">Units on Hand</div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Low Stock Alert */}
      {lowStockCount > 0 && (
        <Alert variant="destructive">
          <AlertTriangle className="h-4 w-4" />
          <AlertTitle>Low Stock Alert</AlertTitle>
          <AlertDescription>
            {lowStockCount} chemical{lowStockCount !== 1 ? 's' : ''} below minimum stock level. Consider reordering.
          </AlertDescription>
        </Alert>
      )}

      {/* Search and Sort */}
      <div className="flex gap-2">
        <div className="flex-1">
          <Input
            placeholder="Search chemicals..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full"
          />
        </div>
        <select
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as any)}
          className="px-3 py-2 border rounded-md text-sm"
        >
          <option value="name">Sort by Name</option>
          <option value="stock">Sort by Stock (High to Low)</option>
          <option value="minimum">Sort by Low Stock</option>
        </select>
      </div>

      {/* Stock Table */}
      <Card>
        <CardHeader>
          <CardTitle>Chemical Stock Levels</CardTitle>
          <CardDescription>Current inventory status and stock alerts</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="border rounded-lg overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Chemical Name</th>
                  <th className="px-4 py-3 text-center font-medium">Stock</th>
                  <th className="px-4 py-3 text-center font-medium">Minimum</th>
                  <th className="px-4 py-3 text-center font-medium">Maximum</th>
                  <th className="px-4 py-3 text-center font-medium">Reorder Point</th>
                  <th className="px-4 py-3 text-center font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {filteredChemicals.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-muted-foreground">
                      No chemicals found
                    </td>
                  </tr>
                ) : (
                  filteredChemicals.map((item) => {
                    const stock = item.quantity_on_hand || 0
                    const minimum = item.minimum_stock_level || 0
                    const maximum = item.maximum_stock_level || 0
                    const reorder = item.reorder_point || 0

                    let statusBadge = 'default'
                    let statusText = 'Normal'
                    if (stock < minimum) {
                      statusBadge = 'destructive'
                      statusText = 'Low Stock'
                    } else if (stock > maximum) {
                      statusBadge = 'secondary'
                      statusText = 'Overstocked'
                    } else if (stock <= reorder) {
                      statusBadge = 'outline'
                      statusText = 'Reorder Soon'
                    }

                    return (
                      <tr key={item.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 font-medium">
                          <div>{item.chemicals?.name}</div>
                          <div className="text-xs text-muted-foreground">{item.chemicals?.unit_of_issue}</div>
                        </td>
                        <td className="px-4 py-3 text-center font-semibold">{stock}</td>
                        <td className="px-4 py-3 text-center">{minimum}</td>
                        <td className="px-4 py-3 text-center">{maximum}</td>
                        <td className="px-4 py-3 text-center">{reorder}</td>
                        <td className="px-4 py-3 text-center">
                          <Badge variant={statusBadge as any}>{statusText}</Badge>
                        </td>
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
