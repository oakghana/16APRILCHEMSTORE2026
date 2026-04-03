"use client"

import { useState } from "react"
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
import { useToast } from "@/components/ui/use-toast"
import { AlertCircle, Edit2 } from "lucide-react"

export interface QuantityEditItem {
  id: number
  chemical_id: number
  chemical_name: string
  current_quantity: number
  current_quantity_words?: string
  unit: string
  item_number: number
}

interface QuantityEditModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  requisitionId: bigint
  items: QuantityEditItem[]
  onSave: (updatedItems: QuantityEditItem[], remarks: string) => Promise<void>
  approverRole: string
}

export function QuantityEditModal({
  open,
  onOpenChange,
  requisitionId,
  items,
  onSave,
  approverRole,
}: QuantityEditModalProps) {
  const { toast } = useToast()
  const [editedItems, setEditedItems] = useState<QuantityEditItem[]>(items)
  const [remarks, setRemarks] = useState("")
  const [isSaving, setIsSaving] = useState(false)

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
    (item, idx) => item.current_quantity !== items[idx].current_quantity
  )

  const handleSave = async () => {
    if (!hasChanges && !remarks) {
      toast({
        title: "No Changes",
        description: "Please make changes or add remarks before saving.",
        variant: "destructive",
      })
      return
    }

    setIsSaving(true)
    try {
      await onSave(editedItems, remarks)
      toast({
        title: "Success",
        description: "Quantities updated successfully.",
      })
      onOpenChange(false)
    } catch (error) {
      toast({
        title: "Error",
        description:
          error instanceof Error ? error.message : "Failed to save changes",
        variant: "destructive",
      })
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
            As {approverRole}, you can adjust the quantities in this requisition
            before approval. All changes will be tracked.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {/* Info Alert */}
          <div className="flex gap-2 p-3 bg-blue-50 border border-blue-200 rounded-lg">
            <AlertCircle className="h-4 w-4 text-blue-600 mt-0.5 flex-shrink-0" />
            <p className="text-sm text-blue-700">
              Modified quantities will be updated in the database. Add remarks to
              explain your adjustments.
            </p>
          </div>

          {/* Items Table */}
          <div className="border rounded-lg overflow-hidden">
            <table className="w-full text-sm">
              <thead className="bg-slate-100 border-b">
                <tr>
                  <th className="px-4 py-2 text-left font-medium">Item #</th>
                  <th className="px-4 py-2 text-left font-medium">Chemical</th>
                  <th className="px-4 py-2 text-left font-medium">Current Qty</th>
                  <th className="px-4 py-2 text-left font-medium">Unit</th>
                  <th className="px-4 py-2 text-left font-medium">New Qty</th>
                </tr>
              </thead>
              <tbody>
                {editedItems.map((item, idx) => {
                  const hasChanged =
                    item.current_quantity !== items[idx].current_quantity
                  return (
                    <tr
                      key={item.id}
                      className={`border-b ${hasChanged ? "bg-amber-50" : ""}`}
                    >
                      <td className="px-4 py-3">{item.item_number}</td>
                      <td className="px-4 py-3 font-medium">
                        {item.chemical_name}
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {items[idx].current_quantity}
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
                          className={`w-24 ${hasChanged ? "border-amber-500 bg-amber-50" : ""}`}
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
              Remarks (Optional)
            </Label>
            <Textarea
              id="remarks"
              placeholder="Explain why you adjusted these quantities..."
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="resize-none"
              rows={3}
            />
          </div>

          {/* Summary of Changes */}
          {hasChanges && (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
              <p className="text-sm font-medium text-amber-900">
                Changes Summary:
              </p>
              <ul className="text-sm text-amber-800 mt-2 space-y-1">
                {editedItems.map((item, idx) => {
                  const hasChanged =
                    item.current_quantity !== items[idx].current_quantity
                  if (!hasChanged) return null
                  return (
                    <li key={item.id}>
                      {item.chemical_name}: {items[idx].current_quantity} →{" "}
                      {item.current_quantity} {item.unit}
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
          <Button onClick={handleSave} disabled={isSaving || (!hasChanges && !remarks)}>
            {isSaving ? "Saving..." : "Save Changes"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
