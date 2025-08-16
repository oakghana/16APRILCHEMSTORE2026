"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Package, TrendingUp, AlertTriangle, CheckCircle } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/lib/auth"

interface StockLevelCard {
  chemical_name: string
  current_stock: number
  minimum_stock: number
  maximum_stock: number
  measurement_unit: string
  status: "critical" | "low" | "normal" | "overstocked"
}

export function StaffStockDashboard() {
  const { user } = useAuth()
  const [stockLevels, setStockLevels] = useState<StockLevelCard[]>([])
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({
    totalChemicals: 0,
    criticalStock: 0,
    lowStock: 0,
    normalStock: 0,
  })

  useEffect(() => {
    if (user) {
      loadStockLevels()
    }
  }, [user])

  const loadStockLevels = async () => {
    if (!user?.location_id) return

    try {
      const supabase = createClient()

      // Fetch stock data for user's location
      const { data: stockData, error: stockError } = await supabase
        .from("chemical_stock")
        .select("*")
        .eq("location_id", user.location_id)

      if (stockError) {
        console.error("Error loading stock levels:", stockError)
        return
      }

      // Fetch chemical names
      const { data: chemicalData, error: chemicalError } = await supabase
        .from("chemicals")
        .select("id, name, measurement_unit")
        .eq("active", true)

      if (chemicalError) {
        console.error("Error loading chemicals:", chemicalError)
        return
      }

      // Create lookup map for chemicals
      const chemicalsMap = new Map(chemicalData?.map((c) => [c.id, c]) || [])

      // Process stock levels with status
      const processedStock =
        stockData?.map((stock) => {
          const chemical = chemicalsMap.get(stock.chemical_id)
          let status: "critical" | "low" | "normal" | "overstocked" = "normal"

          if (stock.current_stock <= 0) {
            status = "critical"
          } else if (stock.current_stock < stock.minimum_stock) {
            status = "low"
          } else if (stock.current_stock > stock.maximum_stock) {
            status = "overstocked"
          }

          return {
            chemical_name: chemical?.name || "Unknown Chemical",
            current_stock: stock.current_stock,
            minimum_stock: stock.minimum_stock,
            maximum_stock: stock.maximum_stock,
            measurement_unit: chemical?.measurement_unit || "L",
            status,
          }
        }) || []

      setStockLevels(processedStock)

      // Calculate stats
      const stats = {
        totalChemicals: processedStock.length,
        criticalStock: processedStock.filter((s) => s.status === "critical").length,
        lowStock: processedStock.filter((s) => s.status === "low").length,
        normalStock: processedStock.filter((s) => s.status === "normal" || s.status === "overstocked").length,
      }

      setStats(stats)
    } catch (error) {
      console.error("Error loading stock levels:", error)
    } finally {
      setLoading(false)
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "critical":
        return <Badge variant="destructive">Critical</Badge>
      case "low":
        return (
          <Badge variant="secondary" className="bg-yellow-100 text-yellow-800">
            Low
          </Badge>
        )
      case "overstocked":
        return (
          <Badge variant="secondary" className="bg-blue-100 text-blue-800">
            Overstocked
          </Badge>
        )
      default:
        return (
          <Badge variant="secondary" className="bg-green-100 text-green-800">
            Normal
          </Badge>
        )
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "critical":
        return <AlertTriangle className="h-4 w-4 text-destructive" />
      case "low":
        return <TrendingUp className="h-4 w-4 text-yellow-600" />
      default:
        return <CheckCircle className="h-4 w-4 text-green-600" />
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <div className="text-center space-y-3">
          <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mx-auto animate-pulse">
            <Package className="h-8 w-8 text-muted-foreground" />
          </div>
          <p className="text-muted-foreground">Loading stock levels...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <Card className="shadow-sm hover:shadow-lg transition-all duration-200">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Chemicals</CardTitle>
            <Package className="h-4 w-4 text-primary" />
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-2xl font-bold text-foreground">{stats.totalChemicals}</div>
            <p className="text-xs text-muted-foreground">In your location</p>
          </CardContent>
        </Card>

        <Card className="shadow-sm hover:shadow-lg transition-all duration-200">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Critical Stock</CardTitle>
            <AlertTriangle className="h-4 w-4 text-destructive" />
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-2xl font-bold text-destructive">{stats.criticalStock}</div>
            <p className="text-xs text-muted-foreground">Requires immediate attention</p>
          </CardContent>
        </Card>

        <Card className="shadow-sm hover:shadow-lg transition-all duration-200">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Low Stock</CardTitle>
            <TrendingUp className="h-4 w-4 text-yellow-600" />
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-2xl font-bold text-yellow-600">{stats.lowStock}</div>
            <p className="text-xs text-muted-foreground">Below minimum levels</p>
          </CardContent>
        </Card>

        <Card className="shadow-sm hover:shadow-lg transition-all duration-200">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
            <CardTitle className="text-sm font-medium text-muted-foreground">Normal Stock</CardTitle>
            <CheckCircle className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent className="pt-0">
            <div className="text-2xl font-bold text-green-600">{stats.normalStock}</div>
            <p className="text-xs text-muted-foreground">Within acceptable range</p>
          </CardContent>
        </Card>
      </div>

      {/* Stock Levels List */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5 text-primary" />
            Chemical Stock Levels
          </CardTitle>
          <CardDescription>Current stock levels at your location - {user?.qcc_locations?.name}</CardDescription>
        </CardHeader>
        <CardContent>
          {stockLevels.length === 0 ? (
            <div className="flex items-center justify-center py-12">
              <div className="text-center space-y-3">
                <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mx-auto">
                  <Package className="h-8 w-8 text-muted-foreground" />
                </div>
                <p className="text-muted-foreground">No stock data available</p>
                <p className="text-xs text-muted-foreground">Contact your store keeper for stock information</p>
              </div>
            </div>
          ) : (
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {stockLevels.map((stock, index) => (
                <Card key={index} className="shadow-sm hover:shadow-md transition-all duration-200">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm font-medium truncate">{stock.chemical_name}</CardTitle>
                      {getStatusIcon(stock.status)}
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Current Stock</span>
                      <span className="font-semibold">
                        {stock.current_stock} {stock.measurement_unit}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm text-muted-foreground">Min/Max</span>
                      <span className="text-sm">
                        {stock.minimum_stock}/{stock.maximum_stock} {stock.measurement_unit}
                      </span>
                    </div>
                    <div className="flex justify-between items-center">
                      <span className="text-sm text-muted-foreground">Status</span>
                      {getStatusBadge(stock.status)}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
