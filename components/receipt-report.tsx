'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Package } from 'lucide-react'

interface ReceiptItem {
  id: string
  chemical: string
  supplier: string
  location: string
  batchNumber: string
  quantity: number
  unit: string
  unitPrice: number
  totalCost: number
  receiptDate: string
}

interface ReceiptReportProps {
  data: ReceiptItem[]
  recordCount: number
  type?: string
}

export function ReceiptReport({ data, recordCount, type }: ReceiptReportProps) {
  // Calculate summary statistics
  const totalCost = data.reduce((sum, item) => sum + (item.totalCost || 0), 0)
  const totalQuantity = data.reduce((sum, item) => sum + (item.quantity || 0), 0)
  const uniqueSuppliers = new Set(data.map((item) => item.supplier)).size
  const uniqueChemicals = new Set(data.map((item) => item.chemical)).size

  return (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card className="bg-gradient-to-br from-green-50 to-green-50/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-gray-600">Total Receipts</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{recordCount}</div>
            <p className="text-xs text-gray-500 mt-1">Receipt records</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-blue-50 to-blue-50/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-gray-600">Total Quantity</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-blue-600">{totalQuantity}</div>
            <p className="text-xs text-gray-500 mt-1">Units received</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-purple-50 to-purple-50/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-gray-600">Total Cost</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-600">GHS {totalCost.toFixed(2)}</div>
            <p className="text-xs text-gray-500 mt-1">Total receipt value</p>
          </CardContent>
        </Card>

        <Card className="bg-gradient-to-br from-orange-50 to-orange-50/50">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium text-gray-600">Suppliers</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-orange-600">{uniqueSuppliers}</div>
            <p className="text-xs text-gray-500 mt-1">{uniqueChemicals} chemicals</p>
          </CardContent>
        </Card>
      </div>

      {/* Receipt Details Table */}
      <Card className="border-0 shadow-sm">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Package className="h-5 w-5 text-blue-600" />
            <div>
              <CardTitle>Receipt Details</CardTitle>
              <CardDescription>Chemical receipts from suppliers with batch and cost information</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-gray-50 hover:bg-gray-50">
                  <TableHead className="font-semibold text-gray-700">Chemical</TableHead>
                  <TableHead className="font-semibold text-gray-700">Supplier</TableHead>
                  <TableHead className="font-semibold text-gray-700">Location</TableHead>
                  <TableHead className="font-semibold text-gray-700">Batch #</TableHead>
                  <TableHead className="text-right font-semibold text-gray-700">Quantity</TableHead>
                  <TableHead className="text-right font-semibold text-gray-700">Unit Price (GHS)</TableHead>
                  <TableHead className="text-right font-semibold text-gray-700">Total Cost (GHS)</TableHead>
                  <TableHead className="font-semibold text-gray-700">Receipt Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data && data.length > 0 ? (
                  data.map((item, index) => (
                    <TableRow key={item.id || index} className="hover:bg-gray-50">
                      <TableCell className="font-medium text-gray-800">{item.chemical}</TableCell>
                      <TableCell className="text-gray-700">{item.supplier}</TableCell>
                      <TableCell className="text-gray-700">{item.location}</TableCell>
                      <TableCell className="text-gray-600 font-mono">{item.batchNumber}</TableCell>
                      <TableCell className="text-right text-gray-700 font-semibold">
                        {item.quantity} {item.unit}
                      </TableCell>
                      <TableCell className="text-right text-gray-700">
                        {item.unitPrice.toFixed(2)}
                      </TableCell>
                      <TableCell className="text-right font-semibold text-gray-800">
                        {item.totalCost.toFixed(2)}
                      </TableCell>
                      <TableCell className="text-gray-600">{item.receiptDate}</TableCell>
                    </TableRow>
                  ))
                ) : (
                  <TableRow>
                    <TableCell colSpan={8} className="text-center text-gray-500 py-8">
                      No receipt data available for the selected period
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
