"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { Search, Package, TrendingUp, AlertTriangle } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { usePermissions } from "@/lib/permissions"

interface InventoryItem {
  location_name: string
  location_type: string
  region_name: string
  chemical_name: string
  current_stock: number
  measurement_unit: string
  minimum_stock: number
  maximum_stock: number
  status: "normal" | "low" | "critical" | "overstocked"
}

export function InventoryModule() {
  const { dataFilter, isAdmin, isKeeper } = usePermissions()
  const [inventoryData, setInventoryData] = useState<InventoryItem[]>([])
  const [filteredData, setFilteredData] = useState<InventoryItem[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadInventoryData()
  }, [])

  useEffect(() => {
    filterInventoryData()
  }, [searchTerm, inventoryData])

  const loadInventoryData = async () => {
    try {
      const supabase = createClient()

      let query = supabase
        .from("chemical_stock")
        .select(`
          current_stock,
          minimum_stock,
          maximum_stock,
          qcc_locations!inner(
            name,
            type,
            qcc_regions!inner(name)
          ),
          chemicals!inner(
            name,
            measurement_unit
          )
        `)
        .gt("current_stock", 0)
        .order("current_stock", { ascending: false })

      // Apply location filtering based on user permissions
      query = dataFilter.applyLocationFilter(query, "location_id")

      const { data, error } = await query

      if (error) throw error

      const formattedData: InventoryItem[] =
        data?.map((item) => {
          const currentStock = item.current_stock || 0
          const minStock = item.minimum_stock || 0
          const maxStock = item.maximum_stock || 0

          let status: "normal" | "low" | "critical" | "overstocked" = "normal"
          if (currentStock === 0) status = "critical"
          else if (currentStock <= minStock * 0.5) status = "critical"
          else if (currentStock <= minStock) status = "low"
          else if (maxStock > 0 && currentStock >= maxStock) status = "overstocked"

          return {
            location_name: item.qcc_locations.name,
            location_type: item.qcc_locations.type,
            region_name: item.qcc_locations.qcc_regions?.name || "Unknown",
            chemical_name: item.chemicals.name,
            current_stock: currentStock,
            measurement_unit: item.chemicals.measurement_unit || "L",
            minimum_stock: minStock,
            maximum_stock: maxStock,
            status,
          }
        }) || []

      setInventoryData(formattedData)
    } catch (error) {
      console.error("Error loading inventory data:", error)
    } finally {
      setLoading(false)
    }
  }

  const filterInventoryData = () => {
    if (!searchTerm) {
      setFilteredData(inventoryData)
      return
    }

    const filtered = inventoryData.filter(
      (item) =>
        item.location_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.chemical_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.region_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.location_type.toLowerCase().includes(searchTerm.toLowerCase()),
    )

    setFilteredData(filtered)
  }

  const getStatusBadge = (status: string, stock: number) => {
    switch (status) {
      case "critical":
        return (
          <Badge variant="destructive" className="gap-1">
            <AlertTriangle className="h-3 w-3" />
            Critical
          </Badge>
        )
      case "low":
        return (
          <Badge variant="secondary" className="gap-1">
            <TrendingUp className="h-3 w-3" />
            Low
          </Badge>
        )
      case "overstocked":
        return (
          <Badge variant="outline" className="gap-1">
            <Package className="h-3 w-3" />
            Overstocked
          </Badge>
        )
      default:
        return (
          <Badge variant="default" className="gap-1">
            <Package className="h-3 w-3" />
            Normal
          </Badge>
        )
    }
  }

  const getTotalsByStatus = () => {
    const totals = {
      total: filteredData.length,
      critical: filteredData.filter((item) => item.status === "critical").length,
      low: filteredData.filter((item) => item.status === "low").length,
      normal: filteredData.filter((item) => item.status === "normal").length,
      overstocked: filteredData.filter((item) => item.status === "overstocked").length,
    }
    return totals
  }

  const totals = getTotalsByStatus()

  return (
    <Card className="shadow-sm border-gray-200 bg-white">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Package className="h-5 w-5 text-primary" />
          Chemical Stock Levels
        </CardTitle>
        <CardDescription>Current chemical stock levels at all locations across Ghana.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex flex-col sm:flex-row gap-4 items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search locations, chemicals, or regions..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-9"
            />
          </div>

          <div className="flex gap-2 flex-wrap">
            <Badge variant="outline" className="gap-1">
              <Package className="h-3 w-3" />
              Total: {totals.total}
            </Badge>
            {totals.critical > 0 && (
              <Badge variant="destructive" className="gap-1">
                <AlertTriangle className="h-3 w-3" />
                Critical: {totals.critical}
              </Badge>
            )}
            {totals.low > 0 && (
              <Badge variant="secondary" className="gap-1">
                <TrendingUp className="h-3 w-3" />
                Low: {totals.low}
              </Badge>
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mx-auto animate-pulse">
                <Package className="h-8 w-8 text-muted-foreground" />
              </div>
              <p className="text-muted-foreground">Loading inventory data...</p>
            </div>
          </div>
        ) : filteredData.length === 0 ? (
          <div className="flex items-center justify-center py-12 bg-muted/20 rounded-lg">
            <div className="text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mx-auto">
                <Package className="h-8 w-8 text-muted-foreground" />
              </div>
              <p className="text-muted-foreground">
                {searchTerm ? "No inventory items match your search." : "No inventory data available."}
              </p>
            </div>
          </div>
        ) : (
          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead>Location Name</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Region</TableHead>
                  <TableHead>Chemical</TableHead>
                  <TableHead className="text-right">Current Stock</TableHead>
                  <TableHead className="text-center">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredData.map((item, index) => (
                  <TableRow key={index} className="hover:bg-muted/30">
                    <TableCell className="font-medium">{item.location_name}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">
                        {item.location_type}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-muted-foreground">{item.region_name}</TableCell>
                    <TableCell>{item.chemical_name}</TableCell>
                    <TableCell className="text-right font-medium">
                      <div className="flex flex-col items-end">
                        <span className="text-lg">{item.current_stock.toLocaleString()}</span>
                        <span className="text-xs text-muted-foreground">{item.measurement_unit}</span>
                      </div>
                    </TableCell>
                    <TableCell className="text-center">{getStatusBadge(item.status, item.current_stock)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
