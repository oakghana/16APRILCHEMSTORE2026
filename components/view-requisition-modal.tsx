'use client'

import { useState, useEffect } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Download } from 'lucide-react'

interface ViewRequisitionModalProps {
  requisition: any | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onDownloadPDF: (req: any) => void
}

export function ViewRequisitionModal({
  requisition,
  open,
  onOpenChange,
  onDownloadPDF,
}: ViewRequisitionModalProps) {
  if (!requisition) return null

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Requisition Details — {requisition?.requisition_number}</DialogTitle>
          <DialogDescription>
            Review all details for this chemical requisition
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {/* Summary Cards */}
          <div className="grid grid-cols-2 gap-3">
            <Card>
              <CardContent className="pt-4 space-y-1">
                <div className="text-xs text-muted-foreground">Status</div>
                <Badge variant={requisition.status === 'pending' ? 'secondary' : 'default'}>
                  {requisition.status || 'Pending'}
                </Badge>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4 space-y-1">
                <div className="text-xs text-muted-foreground">Department</div>
                <div className="font-semibold text-sm">{requisition.department}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4 space-y-1">
                <div className="text-xs text-muted-foreground">Submitted</div>
                <div className="text-sm">{new Date(requisition.created_at).toLocaleDateString()}</div>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-4 space-y-1">
                <div className="text-xs text-muted-foreground">Purpose</div>
                <div className="text-sm capitalize">{requisition.purpose || 'N/A'}</div>
              </CardContent>
            </Card>
          </div>

          {/* Purpose and Notes */}
          <div className="bg-muted/50 p-3 rounded-lg">
            <div className="text-sm font-medium mb-2">Notes</div>
            <div className="text-sm text-muted-foreground">
              {requisition.notes || 'No additional notes'}
            </div>
          </div>

          {/* Chemical Items */}
          <div>
            <h4 className="font-medium mb-2">Chemical Items ({requisition.requisition_items?.length || 0})</h4>
            <div className="border rounded-lg overflow-hidden">
              <table className="w-full text-sm">
                <thead className="bg-muted">
                  <tr>
                    <th className="px-3 py-2 text-left font-medium">#</th>
                    <th className="px-3 py-2 text-left font-medium">Chemical</th>
                    <th className="px-3 py-2 text-left font-medium">Quantity</th>
                    <th className="px-3 py-2 text-left font-medium">Unit</th>
                  </tr>
                </thead>
                <tbody>
                  {requisition.requisition_items?.map((item: any, idx: number) => (
                    <tr key={item.id} className="border-t">
                      <td className="px-3 py-2">{idx + 1}</td>
                      <td className="px-3 py-2">{item.chemical?.name || item.chemicals?.name || item.chemical_name || 'Unknown'}</td>
                      <td className="px-3 py-2">{item.quantity_figures || item.quantity || item.quantity_required || item.quantity_requested}</td>
                      <td className="px-3 py-2 text-xs text-muted-foreground">
                        {item.unit_type || item.chemical?.measurement_unit || item.chemicals?.measurement_unit}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2 justify-end pt-4">
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
            <Button
              onClick={() => {
                onDownloadPDF(requisition)
                onOpenChange(false)
              }}
              className="gap-2"
            >
              <Download className="h-4 w-4" />
              Download PDF
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
