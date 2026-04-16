"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Badge } from "@/components/ui/badge"
import { Progress } from "@/components/ui/progress"
import { AlertCircle, Package, TrendingUp, TrendingDown, BarChart3, Loader2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { buildApprovalStockSummary, type ApprovalStockSummary } from "@/utils/approval-stock-guard"

interface ChemicalStockInfo {
  chemical_id: number
  chemical_name: string
  measurement_unit: string
  current_stock: number
  reserved_stock: number  // Approved but not yet issued
  minimum_stock: number | null
  maximum_stock: number | null
  pending_requisitions: number
  pending_transfers: number
  available_stock: number  // current_stock - reserved_stock
  available_for_approval: number  // What can still be approved
  stock_status: "critical" | "low" | "adequate" | "high"
}

interface StockLevelInfoPanelProps {
  chemicalIds?: number[]
  locationId?: number
  showAggregated?: boolean
  className?: string
  compact?: boolean
  onSummaryChange?: (summary: ApprovalStockSummary) => void
}

export function StockLevelInfoPanel({
  chemicalIds,
  locationId,
  showAggregated = false,
  className,
  compact = false,
  onSummaryChange,
}: StockLevelInfoPanelProps) {
  const [stockInfo, setStockInfo] = useState<ChemicalStockInfo[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    loadStockInfo()
  }, [chemicalIds, locationId])

  useEffect(() => {
    if (onSummaryChange) {
      onSummaryChange(buildApprovalStockSummary(stockInfo))
    }
  }, [stockInfo, onSummaryChange])

  const loadStockInfo = async () => {
    if (!chemicalIds || chemicalIds.length === 0) {
      setLoading(false)
      return
    }

    setLoading(true)
    setError(null)

    try {
      const supabase = createClient()

      // Fetch stock levels for specified chemicals (including reserved_stock)
      let stockQuery = supabase
        .from("chemical_stock")
        .select(`
          chemical_id,
          current_stock,
          reserved_stock,
          minimum_stock,
          maximum_stock,
          chemicals(id, name, measurement_unit)
        `)
        .in("chemical_id", chemicalIds)

      if (locationId) {
        stockQuery = stockQuery.eq("location_id", locationId)
      }

      const { data: stockData, error: stockError } = await stockQuery

      if (stockError) throw stockError

      // Fetch pending requisitions for these chemicals
      let pendingReqsQuery = supabase
        .from("requisition_items")
        .select(`
          chemical_id,
          quantity_figures,
          chemical_requisitions!inner(status, location_id)
        `)
        .in("chemical_id", chemicalIds)
        .in("chemical_requisitions.status", ["pending", "ho_executive_approved", "account_head_approved"])

      if (locationId) {
        pendingReqsQuery = pendingReqsQuery.eq("chemical_requisitions.location_id", Number(locationId))
      }

      const { data: pendingReqs } = await pendingReqsQuery

      // Fetch pending transfers
      const { data: pendingTransfers } = await supabase
        .from("goods_return_items")
        .select(`
          chemical_id,
          quantity,
          goods_return_requests!inner(status)
        `)
        .in("chemical_id", chemicalIds)
        .eq("goods_return_requests.status", "approved")

      // Calculate stock info for each chemical
      const stockInfoMap = new Map<number, ChemicalStockInfo>()

      // Aggregate stock data (including reserved_stock for approved but not issued)
      stockData?.forEach((stock: any) => {
        const chemId = stock.chemical_id
        const existing = stockInfoMap.get(chemId)
        
        if (existing) {
          existing.current_stock += stock.current_stock || 0
          existing.reserved_stock += stock.reserved_stock || 0
        } else {
          stockInfoMap.set(chemId, {
            chemical_id: chemId,
            chemical_name: stock.chemicals?.name || `Chemical #${chemId}`,
            measurement_unit: stock.chemicals?.measurement_unit || "units",
            current_stock: stock.current_stock || 0,
            reserved_stock: stock.reserved_stock || 0,
            minimum_stock: stock.minimum_stock,
            maximum_stock: stock.maximum_stock,
            pending_requisitions: 0,
            pending_transfers: 0,
            available_stock: 0,
            available_for_approval: 0,
            stock_status: "adequate",
          })
        }
      })

      // Add pending requisitions
      pendingReqs?.forEach((req: any) => {
        const info = stockInfoMap.get(req.chemical_id)
        if (info) {
          info.pending_requisitions += req.quantity_figures || 0
        }
      })

      // Add pending transfers
      pendingTransfers?.forEach((transfer: any) => {
        const info = stockInfoMap.get(transfer.chemical_id)
        if (info) {
          info.pending_transfers += transfer.quantity || 0
        }
      })

      // Calculate available stock and status
      // available_stock = current_stock - reserved_stock (what SK can actually issue)
      // available_for_approval = current_stock - reserved_stock - pending_requisitions (what approvers can approve)
      stockInfoMap.forEach((info) => {
        // Reserved stock is already approved - subtract from current
        info.available_stock = Math.max(0, info.current_stock - info.reserved_stock)
        
        // For approvers: also subtract pending requisitions (not yet approved)
        info.available_for_approval = Math.max(0, info.available_stock - info.pending_requisitions - info.pending_transfers)
        
        // Determine status based on what's truly available
        const minStock = info.minimum_stock || 0
        if (info.available_stock <= 0) {
          info.stock_status = "critical"
        } else if (info.available_stock <= minStock) {
          info.stock_status = "low"
        } else if (info.maximum_stock && info.available_stock >= info.maximum_stock * 0.9) {
          info.stock_status = "high"
        } else {
          info.stock_status = "adequate"
        }
      })

      // Add chemicals that weren't found in stock (zero stock)
      chemicalIds.forEach(chemId => {
        if (!stockInfoMap.has(chemId)) {
          stockInfoMap.set(chemId, {
            chemical_id: chemId,
            chemical_name: `Chemical #${chemId}`,
            measurement_unit: "units",
            current_stock: 0,
            reserved_stock: 0,
            minimum_stock: null,
            maximum_stock: null,
            pending_requisitions: 0,
            pending_transfers: 0,
            available_stock: 0,
            available_for_approval: 0,
            stock_status: "critical",
          })
        }
      })

      setStockInfo(Array.from(stockInfoMap.values()))
    } catch (err: any) {
      console.error("[v0] Error loading stock info:", err)
      setError(err.message || "Failed to load stock information")
    } finally {
      setLoading(false)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case "critical": return "bg-red-100 text-red-800 border-red-200"
      case "low": return "bg-amber-100 text-amber-800 border-amber-200"
      case "adequate": return "bg-green-100 text-green-800 border-green-200"
      case "high": return "bg-blue-100 text-blue-800 border-blue-200"
      default: return "bg-gray-100 text-gray-800 border-gray-200"
    }
  }

  const getProgressColor = (status: string) => {
    switch (status) {
      case "critical": return "bg-red-500"
      case "low": return "bg-amber-500"
      case "adequate": return "bg-green-500"
      case "high": return "bg-blue-500"
      default: return "bg-gray-500"
    }
  }

  if (loading) {
    return (
      <div className={cn("flex items-center gap-2 text-sm text-muted-foreground p-3 bg-muted/30 rounded-lg", className)}>
        <Loader2 className="h-4 w-4 animate-spin" />
        Loading stock levels...
      </div>
    )
  }

  if (error) {
    return (
      <div className={cn("flex items-center gap-2 text-sm text-red-600 p-3 bg-red-50 rounded-lg border border-red-200", className)}>
        <AlertCircle className="h-4 w-4" />
        {error}
      </div>
    )
  }

  if (stockInfo.length === 0) {
    return null
  }

  // Aggregated view
  if (showAggregated) {
    const stockSummary = buildApprovalStockSummary(stockInfo)
    const totalStock = stockSummary.totalStock
    const totalReserved = stockSummary.totalReserved
    const totalPending = stockSummary.totalPending
    const totalAvailable = stockSummary.totalAvailableStock
    const totalForApproval = stockSummary.totalAvailableForApproval
    const criticalCount = stockInfo.filter(s => s.stock_status === "critical").length
    const lowCount = stockInfo.filter(s => s.stock_status === "low").length

    return (
      <div className={cn("p-3 bg-muted/30 rounded-lg border space-y-2", className)}>
        <div className="flex items-center gap-2 text-sm font-medium">
          <BarChart3 className="h-4 w-4 text-primary" />
          Stock Overview (For Decision Making)
        </div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 text-xs">
          <div className="p-2 bg-background rounded border">
            <p className="text-muted-foreground">Physical Stock</p>
            <p className="font-semibold text-base">{totalStock.toLocaleString()}</p>
          </div>
          <div className="p-2 bg-background rounded border border-orange-200 bg-orange-50">
            <p className="text-muted-foreground">Approved (Not Issued)</p>
            <p className="font-semibold text-base text-orange-600">{totalReserved.toLocaleString()}</p>
          </div>
          <div className="p-2 bg-background rounded border border-amber-200 bg-amber-50">
            <p className="text-muted-foreground">Pending Approval</p>
            <p className="font-semibold text-base text-amber-600">{totalPending.toLocaleString()}</p>
          </div>
          <div className="p-2 bg-background rounded border border-green-200 bg-green-50">
            <p className="text-muted-foreground">Available for Approval</p>
            <p className={cn("font-semibold text-base", totalForApproval <= 0 ? "text-red-600" : "text-green-600")}>
              {totalForApproval.toLocaleString()}
            </p>
          </div>
        </div>
        <div className="text-[10px] text-muted-foreground bg-blue-50 p-2 rounded border border-blue-100">
          <strong>Note:</strong> Available for Approval = Physical Stock - Approved (Not Issued) - Pending Approval
        </div>
        {(criticalCount > 0 || lowCount > 0) && (
          <div className="flex gap-2">
            {criticalCount > 0 && (
              <Badge variant="destructive" className="text-xs">
                {criticalCount} critical
              </Badge>
            )}
            {lowCount > 0 && (
              <Badge className="bg-amber-100 text-amber-800 text-xs">
                {lowCount} low
              </Badge>
            )}
          </div>
        )}
        {stockSummary.approvalBlocked && (
          <div className="rounded border border-red-200 bg-red-50 p-2 text-[11px] text-red-700">
            <strong>Approval lock:</strong> {stockSummary.blockReason}
          </div>
        )}
      </div>
    )
  }

  // Compact view for inline display
  if (compact) {
    return (
      <div className={cn("space-y-1", className)}>
        {stockInfo.map((info) => (
          <div key={info.chemical_id} className="flex items-center justify-between text-xs p-1.5 bg-muted/30 rounded">
            <span className="font-medium truncate max-w-[120px]">{info.chemical_name}</span>
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">
                Stock: {info.current_stock} | Avail: {info.available_stock}
              </span>
              <Badge className={cn("text-[10px] px-1.5 py-0", getStatusColor(info.stock_status))}>
                {info.stock_status}
              </Badge>
            </div>
          </div>
        ))}
      </div>
    )
  }

  // Full detailed view
  return (
    <div className={cn("space-y-2 p-3 bg-muted/30 rounded-lg border", className)}>
      <div className="flex items-center gap-2 text-sm font-semibold">
        <Package className="h-4 w-4 text-primary" />
        Stock Levels
      </div>
      <div className="space-y-3">
        {stockInfo.map((info) => {
          const maxForProgress = info.maximum_stock || info.current_stock * 1.5 || 100
          const progressPercent = Math.min((info.current_stock / maxForProgress) * 100, 100)

          return (
            <div key={info.chemical_id} className="p-2 bg-background rounded-lg border space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-medium text-sm">{info.chemical_name}</span>
                <Badge className={cn("text-xs", getStatusColor(info.stock_status))}>
                  {info.stock_status === "critical" && <TrendingDown className="h-3 w-3 mr-1" />}
                  {info.stock_status === "high" && <TrendingUp className="h-3 w-3 mr-1" />}
                  {info.stock_status}
                </Badge>
              </div>
              
              <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                <div 
                  className={cn("h-full rounded-full transition-all", getProgressColor(info.stock_status))}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              <div className="grid grid-cols-3 md:grid-cols-5 gap-1 text-xs">
                <div>
                  <p className="text-muted-foreground">Physical</p>
                  <p className="font-semibold">{info.current_stock} {info.measurement_unit}</p>
                </div>
                <div>
                  <p className="text-muted-foreground">Reserved</p>
                  <p className="font-semibold text-orange-600" title="Approved but not yet issued">
                    {info.reserved_stock}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">Pending</p>
                  <p className="font-semibold text-amber-600" title="Awaiting approval">
                    {info.pending_requisitions}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">For Issuance</p>
                  <p className={cn("font-semibold", info.available_stock <= 0 ? "text-red-600" : "text-green-600")}
                     title="Physical - Reserved">
                    {info.available_stock}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">For Approval</p>
                  <p className={cn("font-semibold", info.available_for_approval <= 0 ? "text-red-600" : "text-green-600")}
                     title="Physical - Reserved - Pending">
                    {info.available_for_approval}
                  </p>
                </div>
              </div>

              {info.minimum_stock !== null && (
                <p className="text-[10px] text-muted-foreground">
                  Min: {info.minimum_stock} | Max: {info.maximum_stock || "N/A"}
                </p>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}

// Helper hook to get stock info for specific chemicals (includes reserved_stock)
export function useStockLevels(chemicalIds: number[], locationId?: number) {
  const [stockInfo, setStockInfo] = useState<Map<number, ChemicalStockInfo>>(new Map())
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const loadStock = async () => {
      if (!chemicalIds || chemicalIds.length === 0) {
        setLoading(false)
        return
      }

      try {
        const supabase = createClient()
        
        let query = supabase
          .from("chemical_stock")
          .select(`
            chemical_id,
            current_stock,
            reserved_stock,
            minimum_stock,
            maximum_stock,
            chemicals(id, name, measurement_unit)
          `)
          .in("chemical_id", chemicalIds)

        if (locationId) {
          query = query.eq("location_id", locationId)
        }

        const { data } = await query

        const map = new Map<number, ChemicalStockInfo>()
        data?.forEach((stock: any) => {
          const chemId = stock.chemical_id
          const existing = map.get(chemId)
          const currentStock = stock.current_stock || 0
          const reservedStock = stock.reserved_stock || 0
          const availableStock = Math.max(0, currentStock - reservedStock)
          
          if (existing) {
            existing.current_stock += currentStock
            existing.reserved_stock += reservedStock
            existing.available_stock = Math.max(0, existing.current_stock - existing.reserved_stock)
            existing.available_for_approval = existing.available_stock
          } else {
            map.set(chemId, {
              chemical_id: chemId,
              chemical_name: stock.chemicals?.name || `Chemical #${chemId}`,
              measurement_unit: stock.chemicals?.measurement_unit || "units",
              current_stock: currentStock,
              reserved_stock: reservedStock,
              minimum_stock: stock.minimum_stock,
              maximum_stock: stock.maximum_stock,
              pending_requisitions: 0,
              pending_transfers: 0,
              available_stock: availableStock,
              available_for_approval: availableStock,
              stock_status: availableStock <= 0 ? "critical" : "adequate",
            })
          }
        })

        setStockInfo(map)
      } catch (err) {
        console.error("[v0] useStockLevels error:", err)
      } finally {
        setLoading(false)
      }
    }

    loadStock()
  }, [chemicalIds, locationId])

  return { stockInfo, loading }
}
