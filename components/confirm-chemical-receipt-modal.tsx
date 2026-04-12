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
      if (!requisition?.id) {
        toast.error('Invalid requisition selected')
        return
      }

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
      const nowIso = new Date().toISOString()

      // Idempotency guard: if requisition/voucher already confirmed, close gracefully.
      if (['confirmed', 'completed', 'received'].includes(String(requisition?.status || '').toLowerCase())) {
        toast.info('Receipt has already been confirmed for this requisition')
        onOpenChange(false)
        onConfirmationComplete?.()
        return
      }

      const { data: existingVoucher } = await supabase
        .from('store_issue_vouchers_new')
        .select('id, received_at')
        .eq('requisition_id', requisition.id)
        .not('received_at', 'is', null)
        .limit(1)
        .maybeSingle()

      if (existingVoucher?.id) {
        toast.info('Receipt has already been confirmed for this requisition')
        onOpenChange(false)
        onConfirmationComplete?.()
        return
      }

      // 1) Confirm all issuance records tied to this requisition (idempotent API)
      const { data: issuances, error: issuanceQueryError } = await supabase
        .from('chemical_issuances')
        .select('id, confirmed, to_location_id')
        .eq('requisition_id', requisition.id)

      if (issuanceQueryError) {
        // Some environments may not expose chemical_issuances to anon clients.
        // Continue with requisition/voucher confirmation path.
        console.warn('Issuance lookup unavailable for confirmation flow')
      }

      const unconfirmedIssuances = (issuances || []).filter((iss: any) => !iss.confirmed)
      const confirmationErrors: string[] = []

      for (const issuance of unconfirmedIssuances) {
        try {
          const confirmRes = await fetch('/api/issuance/confirm', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              issuanceId: issuance.id,
              receivingLocationId: issuance.to_location_id || requisition.location_id || null,
              confirmedBy: currentUser?.id || null,
              confirmedByRole: currentUser?.user_roles?.name || currentUser?.role_name || '',
            }),
          })

          const confirmJson = await confirmRes.json().catch(() => ({}))
          if (!confirmRes.ok) {
            confirmationErrors.push(confirmJson?.error || `Failed to confirm issuance ${issuance.id}`)
          }
        } catch (err: any) {
          confirmationErrors.push(err?.message || `Failed to confirm issuance ${issuance.id}`)
        }
      }

      if (confirmationErrors.length > 0) {
        console.error('Issuance confirmation errors:', confirmationErrors)
        toast.error(confirmationErrors[0] || 'Failed to confirm receipt')
        return
      }

      // 2) Mark requisition as complete with status fallback for mixed DB constraints
      let requisitionStatusUpdated = false
      const statusCandidates = ['completed', 'received']

      for (const status of statusCandidates) {
        const { error: statusError } = await supabase
          .from('chemical_requisitions')
          .update({
            status,
            updated_at: nowIso,
          })
          .eq('id', requisition.id)

        if (!statusError) {
          requisitionStatusUpdated = true
          break
        }
      }

      if (!requisitionStatusUpdated) {
        console.warn('Could not update requisition status to completed/received; continuing with voucher confirmation')
      }

      // For transfer-to-another-store requisitions, move stock into destination at receipt confirmation.
      // Immediate-use requisitions should not increase destination stock.
      if (requisition?.purpose === 'another_store' && Array.isArray(items) && items.length > 0) {
        const { data: voucherRows } = await supabase
          .from('store_issue_vouchers_new')
          .select('id, location_id, received_at')
          .eq('requisition_id', requisition.id)

        const pendingReceiptVoucher = (voucherRows || []).find((v: any) => !v.received_at)

        if (pendingReceiptVoucher?.location_id) {
          const destinationLocationId = Number(pendingReceiptVoucher.location_id)
          for (const item of items) {
            const chemicalId = Number(item.chemical_id || item.chemical?.id || item.chemicals?.id)
            const quantity = Number(item.quantity_issued ?? item.quantity_figures ?? item.quantity ?? 0)
            if (!chemicalId || quantity <= 0) continue

            const { data: existingStock, error: stockFetchError } = await supabase
              .from('chemical_stock')
              .select('id, current_stock')
              .eq('chemical_id', chemicalId)
              .eq('location_id', destinationLocationId)
              .maybeSingle()

            if (stockFetchError) {
              console.error('Error fetching destination stock row:', stockFetchError)
              continue
            }

            if (existingStock?.id) {
              await supabase
                .from('chemical_stock')
                .update({
                  current_stock: Number(existingStock.current_stock || 0) + quantity,
                  last_updated: nowIso,
                })
                .eq('id', existingStock.id)
            } else {
              await supabase
                .from('chemical_stock')
                .insert({
                  chemical_id: chemicalId,
                  location_id: destinationLocationId,
                  current_stock: quantity,
                  reserved_stock: 0,
                  minimum_stock: 0,
                  maximum_stock: 0,
                  unit_price: 0,
                  last_updated: nowIso,
                } as any)
            }
          }
        }
      }

      // 3) Update associated store issue voucher receiver fields
      const { error: voucherUpdateError } = await supabase
        .from('store_issue_vouchers_new')
        .update({
          received_at: nowIso,
          received_by: currentUser?.id,
        })
        .eq('requisition_id', requisition.id)

      if (voucherUpdateError) {
        console.warn('Voucher receipt fields update warning:', voucherUpdateError)
      }

      // Create a notification for the storekeeper who issued the chemicals
      // Get the storekeeper from the store_issue_vouchers_new table
      const { data: voucherData } = await supabase
        .from('store_issue_vouchers_new')
        .select('issued_by')
        .eq('requisition_id', requisition.id)
        .maybeSingle()
      
      if (voucherData?.issued_by) {
        const { error: notificationError } = await supabase
          .from('authorization_notifications')
          .insert({
            user_id: voucherData.issued_by,
            title: `Requisition ${requisition.requisition_number} - Receipt Confirmed`,
            description: `The requester has confirmed receipt of all chemicals for requisition ${requisition.requisition_number}. Issuance process completed.`,
            type: 'receipt_confirmed',
            related_request_id: requisition.id,
            read: false,
          })

        if (notificationError) {
          console.warn('Receipt notification warning:', notificationError)
        }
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
