import React, { useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { getStockWithForecast, validateIssuanceAgainstStock } from '@/lib/stock-adjustment-handler'
import { AlertTriangle, TrendingDown, Package } from 'lucide-react'

interface StockLevelIndicatorProps {
  chemicalId: number
  chemicalName: string
  requestedQuantity?: number
  locationId: number
  minimumThreshold?: number
  showForecast?: boolean
  compact?: boolean
}

/**
 * Real-time stock level indicator for managers
 * Shows current, pending, and forecasted stock to inform approval decisions
 */
export function StockLevelIndicator({
  chemicalId,
  chemicalName,
  requestedQuantity = 0,
  locationId,
  minimumThreshold = 10,
  showForecast = true,
  compact = false,
}: StockLevelIndicatorProps) {
  const [stockData, setStockData] = useState<any>(null)
  const [validation, setValidation] = useState<any>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadStockData()
  }, [chemicalId, locationId, requestedQuantity])

  const loadStockData = async () => {
    setLoading(true)
    try {
      const forecast = await getStockWithForecast(chemicalId, locationId)
      setStockData(forecast)

      if (requestedQuantity > 0) {
        const valid = await validateIssuanceAgainstStock(
          chemicalId,
          requestedQuantity,
          locationId,
          minimumThreshold
        )
        setValidation(valid)
      }
    } catch (err) {
      console.error('Error loading stock data:', err)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <Card className="border-amber-200 bg-amber-50">
        <CardContent className="pt-6">
          <div className="animate-pulse flex space-x-4">
            <div className="flex-1 space-y-2">
              <div className="h-4 bg-amber-200 rounded w-3/4"></div>
              <div className="h-3 bg-amber-100 rounded"></div>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  if (!stockData) {
    return (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription>Could not load stock information for {chemicalName}</AlertDescription>
      </Alert>
    )
  }

  const stockStatus = stockData.currentStock <= minimumThreshold ? 'critical' : 'normal'
  const canFulfill = validation?.canFulfill ?? true
  const hasWarnings = validation?.warnings && validation.warnings.length > 0

  if (compact) {
    return (
      <div className="flex items-center justify-between gap-4 p-3 bg-slate-50 rounded-lg border border-slate-200">
        <div className="flex items-center gap-2">
          <Package className="h-4 w-4 text-slate-600" />
          <span className="text-sm font-medium">Current Stock:</span>
          <Badge variant={stockStatus === 'critical' ? 'destructive' : 'default'}>
            {stockData.currentStock} units
          </Badge>
        </div>
        {requestedQuantity > 0 && (
          <span className={`text-sm font-medium ${canFulfill ? 'text-green-600' : 'text-red-600'}`}>
            {canFulfill ? '✓ Can fulfill' : '✗ Insufficient stock'}
          </span>
        )}
      </div>
    )
  }

  return (
    <Card className={`border-2 ${stockStatus === 'critical' ? 'border-red-300 bg-red-50' : 'border-green-200 bg-green-50'}`}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base">{chemicalName}</CardTitle>
          <Badge variant={stockStatus === 'critical' ? 'destructive' : 'default'}>
            {stockStatus === 'critical' ? 'Low Stock' : 'Normal'}
          </Badge>
        </div>
        <CardDescription>Stock Level Information</CardDescription>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Current Stock */}
        <div className="grid grid-cols-2 gap-4">
          <div className="p-3 bg-white rounded-lg border border-slate-200">
            <div className="text-xs text-slate-600 font-semibold mb-1">Current Stock</div>
            <div className="text-2xl font-bold text-slate-900">{stockData.currentStock}</div>
            <div className="text-xs text-slate-500 mt-1">Units on hand</div>
          </div>

          <div className="p-3 bg-white rounded-lg border border-slate-200">
            <div className="text-xs text-slate-600 font-semibold mb-1">Pending Issuances</div>
            <div className="text-2xl font-bold text-amber-600">{stockData.pendingIssuances}</div>
            <div className="text-xs text-slate-500 mt-1">Units pending</div>
          </div>
        </div>

        {/* Forecasted Stock */}
        {showForecast && (
          <div className="p-3 bg-white rounded-lg border border-blue-200">
            <div className="flex items-center justify-between mb-1">
              <div className="text-xs text-slate-600 font-semibold">Forecasted Stock</div>
              <TrendingDown className="h-4 w-4 text-blue-600" />
            </div>
            <div className="text-2xl font-bold text-blue-600">{stockData.forecastedStock}</div>
            <div className="text-xs text-slate-500 mt-1">After pending issuances</div>
          </div>
        )}

        {/* Requested Quantity Check */}
        {requestedQuantity > 0 && validation && (
          <div
            className={`p-3 rounded-lg border ${canFulfill ? 'bg-green-50 border-green-200' : 'bg-red-50 border-red-200'}`}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="text-sm font-semibold">Request Validation</div>
              <Badge variant={canFulfill ? 'default' : 'destructive'}>
                {canFulfill ? 'Valid' : 'Cannot Fulfill'}
              </Badge>
            </div>
            <div className="text-xs space-y-1">
              <div>Requesting: <span className="font-semibold">{requestedQuantity} units</span></div>
              <div>Stock after issue: <span className="font-semibold">{stockData.currentStock - requestedQuantity}</span></div>
            </div>

            {hasWarnings && (
              <div className="mt-2 pt-2 border-t border-current/20">
                <div className="text-xs font-semibold mb-1">Warnings:</div>
                {validation.warnings.map((warning: string, idx: number) => (
                  <div key={idx} className="text-xs text-red-700 mb-1">
                    • {warning}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Refresh Info */}
        <div className="text-xs text-slate-500 text-center pt-2">
          Data updated {stockData.recentActivity?.length ? 'with recent activity' : 'now'}
        </div>
      </CardContent>
    </Card>
  )
}

/**
 * Stock level summary for dashboard widgets
 * Shows quick overview of total inventory across locations
 */
export function StockSummaryWidget({
  allChemicals?: Array<{ id: number; name: string }>,
  locationId: number,
}: {
  allChemicals?: Array<{ id: number; name: string }>
  locationId: number
}) {
  const [summary, setSummary] = useState<any>(null)

  useEffect(() => {
    // This would fetch all chemicals and aggregate stock data
    // Implementation depends on your data structure
  }, [locationId])

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Stock Summary</CardTitle>
        <CardDescription>Location: {locationId}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="text-sm text-slate-600">
          {summary ? (
            <div className="space-y-2">
              <div>Total Chemicals: {summary.totalChemicals}</div>
              <div>Low Stock Items: {summary.lowStockCount}</div>
              <div>Total Units: {summary.totalUnits}</div>
            </div>
          ) : (
            'Loading stock summary...'
          )}
        </div>
      </CardContent>
    </Card>
  )
}
