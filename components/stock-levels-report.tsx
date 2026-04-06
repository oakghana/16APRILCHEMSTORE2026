'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

interface StockLevelData {
  id: string
  chemical: string
  location: string
  currentStock: number
  minimumStock: number
  maximumStock: number
  unitPrice?: string
  unit: string
  status: 'Normal' | 'Low' | 'Overstocked' | 'Critical'
}

interface StockLevelsReportProps {
  data?: StockLevelData[]
  isLoading?: boolean
  recordCount?: number
  type?: 'STOCK_LEVELS' | 'ISSUANCE' | 'ALLOCATIONS'
}

export function StockLevelsReport({ data = [], isLoading = false, recordCount = 0, type = 'STOCK_LEVELS' }: StockLevelsReportProps) {
  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case 'Normal':
        return 'default'
      case 'Low':
        return 'secondary'
      case 'Critical':
        return 'destructive'
      case 'Overstocked':
        return 'outline'
      default:
        return 'default'
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Normal':
        return 'text-green-700 bg-green-50'
      case 'Low':
        return 'text-yellow-700 bg-yellow-50'
      case 'Critical':
        return 'text-red-700 bg-red-50'
      case 'Overstocked':
        return 'text-orange-700 bg-orange-50'
      default:
        return 'text-gray-700 bg-gray-50'
    }
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="py-8">
          <div className="text-center text-muted-foreground">Loading report...</div>
        </CardContent>
      </Card>
    )
  }

  if (!data || data.length === 0) {
    return (
      <Card>
        <CardContent className="py-8">
          <div className="text-center text-muted-foreground">Generate a report to see results</div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="border-0 shadow-sm">
      <CardHeader className="border-b">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle>Report Results</CardTitle>
            <CardDescription>{data.length} record{data.length !== 1 ? 's' : ''} found</CardDescription>
          </div>
          <Badge variant="outline" className="uppercase text-xs font-semibold tracking-wide">
            {type.replace(/_/g, ' ')}
          </Badge>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow className="border-b bg-gray-50/50 hover:bg-gray-50/50">
                <TableHead className="font-semibold text-gray-900">Chemical</TableHead>
                <TableHead className="font-semibold text-gray-900">Location</TableHead>
                <TableHead className="text-right font-semibold text-gray-900">Current Stock</TableHead>
                <TableHead className="text-right font-semibold text-gray-900">Minimum Stock</TableHead>
                <TableHead className="text-right font-semibold text-gray-900">Maximum Stock</TableHead>
                <TableHead className="text-center font-semibold text-gray-900">Unit Price</TableHead>
                <TableHead className="text-center font-semibold text-gray-900">Unit</TableHead>
                <TableHead className="text-center font-semibold text-gray-900">Status</TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {data.map((item) => (
                <TableRow key={item.id} className="border-b last:border-0 hover:bg-gray-50">
                  <TableCell className="font-medium text-gray-900">{item.chemical}</TableCell>
                  <TableCell className="text-gray-600">{item.location}</TableCell>
                  <TableCell className="text-right font-semibold text-gray-900">{item.currentStock}</TableCell>
                  <TableCell className="text-right text-gray-600">{item.minimumStock}</TableCell>
                  <TableCell className="text-right text-gray-600">{item.maximumStock}</TableCell>
                  <TableCell className="text-center text-gray-600">{item.unitPrice || '-'}</TableCell>
                  <TableCell className="text-center text-gray-600">{item.unit}</TableCell>
                  <TableCell className="text-center">
                    <Badge 
                      variant={getStatusBadgeVariant(item.status)}
                      className={`${getStatusColor(item.status)} border-0 font-semibold`}
                    >
                      {item.status}
                    </Badge>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        <div className="border-t bg-gray-50/50 px-6 py-3 text-xs text-muted-foreground">
          Showing {data.length} of {recordCount || data.length} records
        </div>
      </CardContent>
    </Card>
  )
}
