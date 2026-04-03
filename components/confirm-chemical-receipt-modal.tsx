'use client'

import { useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { AlertCircle, Loader2, CheckCircle } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'

interface ConfirmChemicalReceiptModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  requisition: any | null
  onConfirmationComplete?: () => void
}

export function ConfirmChemicalReceiptModal({
  open,
  onOpenChange,
  requisition,
  onConfirmationComplete
}: ConfirmChemicalReceiptModalProps) {
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [confirmedItems, setConfirmedItems] = useState<Record<number, boolean>>({})
  const [receiptNotes, setReceiptNotes] = useState('')
  const [allConfirmed, setAllConfirmed] = useState(false)

  const items = requisition?.requisition_items || []

  const handleItemToggle = (index: number) => {
    const newConfirmed = { ...confirmedItems, [index]: !confirmedItems[index] }
    setConfirmedItems(newConfirmed)
    
    // Check if all items are confirmed
    const allChecked = items.every((_, i) => newConfirmed[i])
    setAllConfirmed(allChecked)
  }

  const handleConfirmReceipt = async () => {
    try {
      if (!allConfirmed) {
        toast.error('Please confirm receipt of all chemicals')
        return
      }

      if (!receiptNotes.trim()) {
        toast.error('Please provide receipt notes or remarks')
        return
      }

      setLoading(true)
      
      // Get current user from localStorage (custom auth)
      const stored = localStorage.getItem('qcc_user')
      const currentUser = stored ? JSON.parse(stored) : null

      // Update requisition status to 'confirmed'
      const { error: updateError } = await supabase
        .from('chemical_requisitions')
        .update({
          status: 'confirmed',
          updated_at: new Date().toISOString(),
        })
        .eq('id', requisition.id)

      if (updateError) {
        console.error('Error updating requisition status:', updateError)
        toast.error('Failed to update requisition status')
        return
      }

      // Update associated store issue voucher to 'confirmed' if exists
      await supabase
        .from('store_issue_vouchers_new')
        .update({
          received_at: new Date().toISOString(),
          received_by: currentUser?.id,
        })
        .eq('requisition_id', requisition.id)
        .catch(() => null) // Non-blocking

      // Create a notification for the storekeeper who issued the chemicals
      // Get the storekeeper from the store_issue_vouchers_new table
      const { data: voucherData } = await supabase
        .from('store_issue_vouchers_new')
        .select('issued_by')
        .eq('requisition_id', requisition.id)
        .single()
      
      if (voucherData?.issued_by) {
        await supabase
          .from('authorization_notifications')
          .insert({
            user_id: voucherData.issued_by,
            title: `Requisition ${requisition.requisition_number} - Receipt Confirmed`,
            description: `The requester has confirmed receipt of all chemicals for requisition ${requisition.requisition_number}. Issuance process completed.`,
            type: 'receipt_confirmed',
            related_request_id: requisition.id,
            read: false,
          })
          .catch(() => null)
      }

      toast.success('Chemical receipt confirmed successfully')
      onOpenChange(false)
      onConfirmationComplete?.()

      // Reset state
      setConfirmedItems({})
      setReceiptNotes('')
      setAllConfirmed(false)
    } catch (error) {
      console.error('Error confirming receipt:', error)
      toast.error('Failed to confirm receipt')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-green-700">
            <CheckCircle className="h-5 w-5" />
            Confirm Chemical Receipt
          </DialogTitle>
          <DialogDescription>
            Please confirm that you have received all chemicals for requisition {requisition?.requisition_number}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Chemicals List */}
          <div className="space-y-3">
            <Label className="text-sm font-semibold">Confirm Receipt of Each Chemical</Label>
            <div className="border rounded-lg p-4 space-y-2 bg-muted/30">
              {items.length === 0 ? (
                <p className="text-sm text-muted-foreground">No chemicals in this requisition</p>
              ) : (
                items.map((item: any, index: number) => {
                  const chemical = item.chemical || item.chemicals || {}
                  return (
                    <div
                      key={index}
                      className="flex items-center gap-3 p-3 border rounded bg-background hover:bg-muted/20 transition-colors"
                    >
                      <input
                        type="checkbox"
                        id={`chemical-${index}`}
                        checked={confirmedItems[index] || false}
                        onChange={() => handleItemToggle(index)}
                        disabled={loading}
                        className="h-4 w-4 rounded border-gray-300 cursor-pointer"
                      />
                      <label
                        htmlFor={`chemical-${index}`}
                        className="flex-1 cursor-pointer text-sm"
                      >
                        <p className="font-medium">{chemical.name || 'Unknown Chemical'}</p>
                        <p className="text-xs text-muted-foreground">
                          Quantity: {item.quantity_figures || item.quantity || 0} {chemical.measurement_unit || 'units'}
                        </p>
                      </label>
                    </div>
                  )
                })
              )}
            </div>
          </div>

          {/* Receipt Notes */}
          <div className="space-y-2">
            <Label htmlFor="receipt-notes" className="text-sm font-semibold">
              Receipt Notes / Remarks <span className="text-destructive">*</span>
            </Label>
            <p className="text-xs text-muted-foreground">
              Please note any issues, discrepancies, or additional remarks about the received chemicals
            </p>
            <Textarea
              id="receipt-notes"
              value={receiptNotes}
              onChange={(e) => setReceiptNotes(e.target.value)}
              placeholder="e.g., All chemicals received in good condition, or Any issues encountered..."
              rows={4}
              disabled={loading}
              className="resize-none"
            />
          </div>

          {/* Info Banner */}
          <div className="flex items-start gap-2 p-3 bg-blue-50 border border-blue-200 rounded">
            <AlertCircle className="h-4 w-4 mt-0.5 text-blue-600 flex-shrink-0" />
            <p className="text-xs text-blue-700">
              Once you confirm receipt, the issuance process will be marked as complete. Make sure all chemicals have been physically received before confirming.
            </p>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
              size="sm"
            >
              Cancel
            </Button>
            <Button
              onClick={handleConfirmReceipt}
              disabled={loading || !allConfirmed || !receiptNotes.trim()}
              className="gap-2 bg-green-600 hover:bg-green-700"
              size="sm"
            >
              {loading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle className="h-4 w-4" />
              )}
              Confirm Receipt
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
