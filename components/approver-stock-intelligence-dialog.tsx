"use client"

import { useEffect, useMemo, useState } from "react"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { AlertTriangle, Loader2, RefreshCw } from "lucide-react"

type StockIntelligenceRow = {
  requisitionId: number
  requisitionNumber: string
  approvalStatus: string
  department: string
  requester: string
  locationId: number
  locationName?: string
  chemicalId: number
  chemicalName: string
  unit: string
  requestedQty: number
  currentStock: number
  reservedStock: number
  approvedNotIssuedQty: number
  projectedRemaining: number
  shortage: boolean
}

type StockIntelligenceResponse = {
  rows: StockIntelligenceRow[]
  summary?: {
    role?: string
    queueCount?: number
    atRiskCount?: number
  }
  error?: string
}

interface ApproverStockIntelligenceDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  userId?: string
}

export function ApproverStockIntelligenceDialog({ open, onOpenChange, userId }: ApproverStockIntelligenceDialogProps) {
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [data, setData] = useState<StockIntelligenceResponse>({ rows: [] })

  const loadData = async () => {
    if (!open) return
    setLoading(true)
    setError(null)

    try {
      const params = new URLSearchParams()
      if (userId) params.append("userId", userId)

      const response = await fetch(`/api/approvals/stock-intelligence?${params.toString()}`)
      const result = (await response.json()) as StockIntelligenceResponse

      if (!response.ok) {
        throw new Error(result.error || "Failed to load stock intelligence")
      }

      setData({ rows: result.rows || [], summary: result.summary })
    } catch (err: any) {
      setError(err?.message || "Failed to load stock intelligence")
      setData({ rows: [] })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (open) {
      void loadData()
    }
  }, [open, userId])

  const sortedRows = useMemo(() => {
    return [...(data.rows || [])].sort((a, b) => {
      if (a.shortage !== b.shortage) return a.shortage ? -1 : 1
      return a.projectedRemaining - b.projectedRemaining
    })
  }, [data.rows])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl max-h-[85vh] overflow-hidden flex flex-col">
        <DialogHeader>
          <div className="flex items-start justify-between gap-2">
            <div>
              <DialogTitle>Approver Stock Intelligence</DialogTitle>
              <DialogDescription>
                Live stock view before storekeeper deduction: physical stock vs approved-not-issued vs requested quantity.
              </DialogDescription>
            </div>
            <Button variant="outline" size="sm" onClick={() => void loadData()} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 mr-1 animate-spin" /> : <RefreshCw className="h-4 w-4 mr-1" />}
              Refresh
            </Button>
          </div>
        </DialogHeader>

        <div className="flex items-center gap-2 text-xs mb-2">
          <Badge variant="secondary">Queue: {data.summary?.queueCount || 0}</Badge>
          <Badge variant={((data.summary?.atRiskCount || 0) > 0) ? "destructive" : "secondary"}>
            At Risk: {data.summary?.atRiskCount || 0}
          </Badge>
          <Badge variant="outline">Role: {data.summary?.role || "Unknown"}</Badge>
        </div>

        {error && (
          <div className="rounded border border-red-200 bg-red-50 p-3 text-sm text-red-700 mb-2">
            {error}
          </div>
        )}

        <div className="overflow-auto border rounded">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 sticky top-0">
              <tr>
                <th className="text-left p-2">Req No.</th>
                <th className="text-left p-2">Store</th>
                <th className="text-left p-2">Chemical</th>
                <th className="text-right p-2">Requested</th>
                <th className="text-right p-2">Current Stock</th>
                <th className="text-right p-2">Yet to Issue</th>
                <th className="text-right p-2">Approved Not Issued</th>
                <th className="text-right p-2">Projected Remaining</th>
                <th className="text-left p-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td className="p-6 text-center text-muted-foreground" colSpan={9}>
                    <div className="flex items-center justify-center gap-2">
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Loading intelligence...
                    </div>
                  </td>
                </tr>
              ) : sortedRows.length === 0 ? (
                <tr>
                  <td className="p-6 text-center text-muted-foreground" colSpan={9}>
                    No approval-queue items found for your scope.
                  </td>
                </tr>
              ) : (
                sortedRows.map((row) => (
                  <tr key={`${row.requisitionId}-${row.chemicalId}`} className="border-t">
                    <td className="p-2">{row.requisitionNumber || `REQ-${row.requisitionId}`}</td>
                    <td className="p-2">{row.locationName || `Location #${row.locationId}`}</td>
                    <td className="p-2">
                      <div className="font-medium">{row.chemicalName}</div>
                      <div className="text-xs text-muted-foreground">{row.department || "-"}</div>
                    </td>
                    <td className="p-2 text-right">{row.requestedQty} {row.unit}</td>
                    <td className="p-2 text-right">{row.currentStock} {row.unit}</td>
                    <td className="p-2 text-right">{row.reservedStock} {row.unit}</td>
                    <td className="p-2 text-right">{row.approvedNotIssuedQty} {row.unit}</td>
                    <td className={`p-2 text-right font-semibold ${row.projectedRemaining < 0 ? "text-red-600" : "text-green-700"}`}>
                      {row.projectedRemaining} {row.unit}
                    </td>
                    <td className="p-2">
                      {row.shortage ? (
                        <Badge variant="destructive" className="inline-flex items-center gap-1">
                          <AlertTriangle className="h-3 w-3" />
                          Shortage Risk
                        </Badge>
                      ) : (
                        <Badge variant="secondary">Sufficient</Badge>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </DialogContent>
    </Dialog>
  )
}
