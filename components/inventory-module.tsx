"use client"

import { useState, useEffect, useMemo } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Search, Package, TrendingUp, AlertTriangle, ChevronLeft, ChevronRight } from "lucide-react"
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

const ITEMS_PER_PAGE = 15

export function InventoryModule() {
  const { dataFilter } = usePermissions()
  const [inventoryData, setInventoryData] = useState<InventoryItem[]>([])
  const [searchTerm, setSearchTerm] = useState("")
  const [loading, setLoading] = useState(true)
  const [currentPage, setCurrentPage] = useState(1)

  useEffect(() => {
    loadInventoryData()
  }, [])

  const loadInventoryData = async () => {
    try {
      const supabase = createClient()

      let query = supabase
        .from("chemical_stock")
        .select(`
          id,
          current_stock,
          minimum_stock,
          maximum_stock,
          location_id,
          qcc_locations!inner(
            id,
            name,
            type,
            region_id,
            qcc_regions!inner(id, name)
          ),
          chemicals!inner(
            id,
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

  // Memoized filtering for performance
  const filteredData = useMemo(() => {
    if (!searchTerm) return inventoryData
    const term = searchTerm.toLowerCase()
    return inventoryData.filter(
      (item) =>
        item.location_name.toLowerCase().includes(term) ||
        item.chemical_name.toLowerCase().includes(term) ||
        item.region_name.toLowerCase().includes(term) ||
        item.location_type.toLowerCase().includes(term)
    )
  }, [searchTerm, inventoryData])

  // Pagination
  const totalPages = Math.ceil(filteredData.length / ITEMS_PER_PAGE)
  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE
    return filteredData.slice(start, start + ITEMS_PER_PAGE)
  }, [filteredData, currentPage])

  // Reset page when filter changes
  useEffect(() => {
    setCurrentPage(1)
  }, [searchTerm])

  // Status counts
  const totals = useMemo(() => ({
    total: filteredData.length,
    critical: filteredData.filter((item) => item.status === "critical").length,
    low: filteredData.filter((item) => item.status === "low").length,
  }), [filteredData])

  const getStatusColor = (status: string) => {
    switch (status) {
      case "critical": return "bg-red-100 text-red-700"
      case "low": return "bg-amber-100 text-amber-700"
      case "overstocked": return "bg-blue-100 text-blue-700"
      default: return "bg-green-100 text-green-700"
    }
  }

  return (
    <Card className="border-0 shadow-sm bg-white">
      <CardHeader className="pb-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <CardTitle className="text-lg font-semibold text-gray-900">Stock Levels</CardTitle>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-gray-500">{totals.total} items</span>
            {totals.critical > 0 && (
              <span className="flex items-center gap-1 text-red-600">
                <AlertTriangle className="h-3.5 w-3.5" />
                {totals.critical} critical
              </span>
            )}
            {totals.low > 0 && (
              <span className="flex items-center gap-1 text-amber-600">
                <TrendingUp className="h-3.5 w-3.5" />
                {totals.low} low
              </span>
            )}
          </div>
        </div>
        <div className="relative mt-3">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <Input
            placeholder="Search..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 h-9 bg-gray-50 border-gray-200 focus:bg-white"
          />
        </div>
      </CardHeader>
      <CardContent className="p-0">
        {loading ? (
          <div className="divide-y divide-gray-100">
            {[...Array(8)].map((_, i) => (
              <div key={i} className="px-6 py-3 flex items-center gap-4">
                <div className="h-4 bg-gray-100 rounded w-32 animate-pulse" />
                <div className="h-4 bg-gray-100 rounded w-20 animate-pulse" />
                <div className="h-4 bg-gray-100 rounded w-24 animate-pulse" />
                <div className="ml-auto h-4 bg-gray-100 rounded w-16 animate-pulse" />
              </div>
            ))}
          </div>
        ) : paginatedData.length === 0 ? (
          <div className="py-12 text-center text-gray-500">
            <Package className="h-8 w-8 mx-auto mb-2 text-gray-300" />
            <p>{searchTerm ? "No results found" : "No inventory data"}</p>
          </div>
        ) : (
          <>
            {/* Table Header */}
            <div className="hidden sm:grid grid-cols-[1.5fr_1fr_1fr_1fr_100px_80px] gap-4 px-6 py-2 bg-gray-50 border-y border-gray-100 text-xs font-medium text-gray-500 uppercase tracking-wide">
              <span>Location</span>
              <span>Type</span>
              <span>Region</span>
              <span>Chemical</span>
              <span className="text-right">Stock</span>
              <span className="text-center">Status</span>
            </div>
            {/* Table Rows */}
            <div className="divide-y divide-gray-50">
              {paginatedData.map((item, index) => (
                <div
                  key={index}
                  className="grid sm:grid-cols-[1.5fr_1fr_1fr_1fr_100px_80px] gap-2 sm:gap-4 px-6 py-3 hover:bg-gray-50 transition-colors"
                >
                  <div className="font-medium text-gray-900 truncate">{item.location_name}</div>
                  <div className="text-gray-600 text-sm">{item.location_type}</div>
                  <div className="text-gray-500 text-sm truncate">{item.region_name}</div>
                  <div className="text-gray-700 truncate">{item.chemical_name}</div>
                  <div className="text-right">
                    <span className="font-semibold text-gray-900">{item.current_stock.toLocaleString()}</span>
                    <span className="text-xs text-gray-400 ml-1">{item.measurement_unit}</span>
                  </div>
                  <div className="text-center">
                    <span className={`inline-flex px-2 py-0.5 text-xs font-medium rounded-full ${getStatusColor(item.status)}`}>
                      {item.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between px-6 py-3 border-t border-gray-100 bg-gray-50">
                <span className="text-sm text-gray-500">
                  Page {currentPage} of {totalPages}
                </span>
                <div className="flex gap-1">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                    disabled={currentPage === 1}
                    className="h-8 w-8 p-0"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                    disabled={currentPage === totalPages}
                    className="h-8 w-8 p-0"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  )
}
