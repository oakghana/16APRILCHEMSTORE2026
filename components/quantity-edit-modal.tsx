"use client"

import { useState } from "react"
import React from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "sonner"
import { AlertCircle, Edit2 } from "lucide-react"

export interface QuantityEditItem {
  id: number
  chemical_id: number
  chemical_name: string
  current_quantity: number | string
  current_quantity_words?: string
  unit: string
  item_number: number
}

interface QuantityEditModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  requisition?: any
  onSave: (updatedItems: QuantityEditItem[], remarks: string) => Promise<void>
}

export function QuantityEditModal({
  open,
  onOpenChange,
  requisition,
  onSave,
}: QuantityEditModalProps) {
  // Extract items from requisition
  const initialItems: QuantityEditItem[] = (requisition?.requisition_items || []).map((item: any) => ({
    id: item.id,
    item_number: item.item_number,
    chemical_id: item.chemical_id,
    chemical_name: item.chemical?.name || item.description || "Unknown",
    current_quantity: parseFloat(item.quantity_figures) || 0,
    current_quantity_words: item.quantity_words,
    unit: item.chemical?.measurement_unit || item.unit || "unit",
  }))

  const [editedItems, setEditedItems] = useState<QuantityEditItem[]>(initialItems)
  const [originalItems, setOriginalItems] = useState<QuantityEditItem[]>(initialItems)
  const [remarks, setRemarks] = useState("")
  const [isSaving, setIsSaving] = useState(false)

  // Update initial items when requisition changes
  React.useEffect(() => {
    if (open && requisition) {
      setEditedItems(initialItems)
      setOriginalItems(initialItems)
      setRemarks("")
    }
  }, [open, requisition])

  const handleQuantityChange = (itemId: number, newQuantity: string) => {
    setEditedItems((prev) =>
      prev.map((item) =>
        item.id === itemId
          ? { ...item, current_quantity: parseFloat(newQuantity) || 0 }
          : item
      )
    )
  }

  const hasChanges = editedItems.some(
    (item, idx) => item.current_quantity !== originalItems[idx]?.current_quantity
  )

  const handleSave = async () => {
    if (!hasChanges && !remarks) {
      toast.error("Please make changes or add remarks before saving")
      return
    }

    setIsSaving(true)
    try {
      console.log('[v0] QuantityEditModal - Saving changes:', {
        itemCount: editedItems.length,
        items: editedItems.map(item => ({
          id: item.id,
          quantity: item.current_quantity,
          chemicalName: item.chemical_name,
        })),
        requisitionId: requisition?.id,
      })
      
      await onSave(editedItems, remarks)
      toast.success("Quantities updated successfully")
      onOpenChange(false)
    } catch (error) {
      console.error('[v0] QuantityEditModal - Save error:', error)
      toast.error(
        error instanceof Error ? error.message : "Failed to save changes"
      )
    } finally {
      setIsSaving(false)
    }
  }

  const handleOpenChange = (newOpen: boolean) => {
    if (newOpen === false && hasChanges) {
      const confirmed = window.confirm(
        "You have unsaved changes. Are you sure you want to close?"
      )
      if (!confirmed) return
    }
    onOpenChange(newOpen)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Edit2 className="h-4 w-4" />
            Edit Chemical Quantities
          </DialogTitle>
          <DialogDescription>
            Adjust the quantities in this requisition before approval. 
            Your approved quantities will replace the original requested amounts.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Info Alert */}
          <div className="flex gap-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <AlertCircle className="h-4 w-4 text-blue-600 mt-0.5 flex-shrink-0" />
            <p className="text-sm text-blue-700">
              Modified quantities will replace the original request amounts and be saved to the database. 
              Add remarks to explain your adjustments.
            </p>
          </div>

          {/* Items Table */}
          <div className="border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-100 border-b">
                <tr>
                  <th className="px-4 py-2 text-left font-medium">Item #</th>
                  <th className="px-4 py-2 text-left font-medium">Chemical</th>
                  <th className="px-4 py-2 text-left font-medium">Requested Qty</th>
                  <th className="px-4 py-2 text-left font-medium">Unit</th>
                  <th className="px-4 py-2 text-left font-medium">Approved Qty</th>
                </tr>
              </thead>
              <tbody>
                {editedItems.map((item, idx) => {
                  const originalItem = originalItems[idx]
                  const hasChanged = item.current_quantity !== originalItem?.current_quantity
                  return (
                    <tr
                      key={item.id}
                      className={`border-b ${hasChanged ? "bg-green-50" : ""}`}
                    >
                      <td className="px-4 py-3">{item.item_number}</td>
                      <td className="px-4 py-3 font-medium">
                        {item.chemical_name}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {originalItem?.current_quantity}
                      </td>
                      <td className="px-4 py-3">{item.unit}</td>
                      <td className="px-4 py-3">
                        <Input
                          type="number"
                          step="0.01"
                          value={item.current_quantity || ""}
                          onChange={(e) =>
                            handleQuantityChange(item.id, e.target.value)
                          }
                          className={`w-24 ${hasChanged ? "border-green-500 bg-green-50" : ""}`}
                          min="0"
                        />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Remarks */}
          <div className="space-y-2">
            <Label htmlFor="remarks" className="text-sm font-medium">
              Approval Remarks (Optional)
            </Label>
            <Textarea
              id="remarks"
              placeholder="Explain why you adjusted these quantities. This will be visible in the approval history..."
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="resize-none"
              rows={3}
            />
          </div>

          {/* Summary of Changes */}
          {hasChanges && (
            <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
              <p className="text-sm font-medium text-green-900">
                Quantity Adjustments:
              </p>
              <ul className="text-sm text-green-800 mt-2 space-y-1">
                {editedItems.map((item, idx) => {
                  const originalItem = originalItems[idx]
                  const hasChanged = item.current_quantity !== originalItem?.current_quantity
                  if (!hasChanged) return null
                  return (
                    <li key={item.id}>
                      {item.chemical_name}: {originalItem?.current_quantity} → {item.current_quantity} {item.unit}
                    </li>
                  )
                })}
              </ul>
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={isSaving}
          >
            Cancel
          </Button>
          <Button 
            onClick={handleSave} 
            disabled={isSaving || (!hasChanges && !remarks)}
            className="bg-green-600 hover:bg-green-700"
          >
            {isSaving ? "Saving..." : "Save & Approve"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
