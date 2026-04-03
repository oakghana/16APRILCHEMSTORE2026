'use client'

import React, { useState, useEffect } from 'react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { createClient } from '@/lib/supabase/client'
import { formatCurrency } from '@/lib/utils/currency'
import { toast } from 'sonner'
import { Download, AlertCircle } from 'lucide-react'
import { generateStoreIssueVoucherPDF, downloadPDF } from '@/lib/pdf-generator'

interface ChemicalData {
  id: number
  name: string
  unit?: string
  measurement_unit?: string
  unit_price?: number
  rate?: number
  supplier_name?: string
  supplier_id?: number
  expiry_date?: string
  batch_number?: string
  current_stock?: number
  safety_notes?: string
}

interface StoreIssueVoucherModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  chemical?: ChemicalData | null
  requisition?: any
  onIssuanceComplete?: () => void
}

export function StoreIssueVoucherModal({
  open,
  onOpenChange,
  chemical,
  requisition,
  onIssuanceComplete
}: StoreIssueVoucherModalProps) {
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [enrichedChemical, setEnrichedChemical] = useState<ChemicalData | null>(chemical)
  const [formData, setFormData] = useState({
    batch_number: requisition?.requisition_number || '',
    quantity: 0,
    purpose: '',
    notes: '',
    itemRates: {} as Record<number, number>,
  })

  // Enrich chemical data when it changes
  useEffect(() => {
    if (chemical && open) {
      enrichChemicalData()
    }
  }, [chemical, open])

  // Function to fetch enriched chemical data from database
  const enrichChemicalData = async () => {
    if (!chemical?.id) return

    try {
      setLoading(true)

      // Fetch chemical details with latest receipt info
      const { data: chemicalData, error: chemError } = await supabase
        .from('chemicals')
        .select(
          `
          id,
          name,
          measurement_unit,
          safety_notes,
          chemical_stock (
            unit_price,
            current_stock
          ),
          chemical_receipts (
            id,
            batch_number,
            expiry_date,
            unit_price,
            suppliers (name)
          )
        `
        )
        .eq('id', chemical.id)
        .single()

      if (chemError) {
        console.error('Error fetching chemical:', chemError)
        setEnrichedChemical(chemical)
        return
      }

      if (chemicalData) {
        // Get latest receipt info
        const latestReceipt = chemicalData.chemical_receipts?.[0]
        const stockInfo = chemicalData.chemical_stock?.[0]

        const enriched: ChemicalData = {
          id: chemicalData.id,
          name: chemicalData.name,
          measurement_unit: chemicalData.measurement_unit,
          safety_notes: chemicalData.safety_notes,
          unit_price: latestReceipt?.unit_price || stockInfo?.unit_price || chemical.rate || 0,
          supplier_name: latestReceipt?.suppliers?.name || chemical.supplier_name,
          batch_number: latestReceipt?.batch_number || chemical.batch_number,
          expiry_date: latestReceipt?.expiry_date || chemical.expiry_date,
          current_stock: stockInfo?.current_stock || chemical.current_stock || 0,
        }

        setEnrichedChemical(enriched)
        setFormData(prev => ({
          ...prev,
          batch_number: enriched.batch_number || '',
        }))
      }
    } catch (error) {
      console.error('Error enriching chemical data:', error)
      setEnrichedChemical(chemical)
    } finally {
      setLoading(false)
    }
  }

  // Handle generate and issue voucher
  const handleGenerateVoucher = async () => {
    if (!enrichedChemical || !formData.batch_number) {
      toast.error('Please fill in batch number')
      return
    }

    if (formData.quantity <= 0) {
      toast.error('Please enter quantity')
      return
    }

    try {
      setLoading(true)

      // Create issuance record
      const { error: issueError } = await supabase.from('chemical_issuances').insert([
        {
          chemical_id: enrichedChemical.id,
          issued_to: (await supabase.auth.getUser()).data.user?.id,
          issued_by: (await supabase.auth.getUser()).data.user?.id,
          number_of_units: formData.quantity,
          unit_type: enrichedChemical.measurement_unit,
          unit_price: enrichedChemical.unit_price,
          total_cost: formData.quantity * (enrichedChemical.unit_price || 0),
          purpose: formData.purpose,
          batch_number: formData.batch_number,
          issuance_date: new Date().toISOString().split('T')[0],
          notes: formData.notes,
          status: 'issued',
        },
      ])

      if (issueError) {
        console.error('Error creating issuance:', issueError)
        toast.error('Failed to create issuance')
        return
      }

      // Generate PDF
      const pdfData = {
        voucher_number: formData.batch_number,
        department: 'Issuance',
        issue_to: 'Staff',
        requisition_number: formData.batch_number,
        items: [
          {
            quantity: formData.quantity,
            unit: enrichedChemical.measurement_unit,
            description: enrichedChemical.name,
            article: enrichedChemical.name,
            rate: enrichedChemical.unit_price,
            unit_price: enrichedChemical.unit_price,
            current_stock: enrichedChemical.current_stock,
          },
        ],
      }

      const pdf = generateStoreIssueVoucherPDF(pdfData)
      downloadPDF(pdf, `Store-Issue-${formData.batch_number}.pdf`)

      toast.success('Chemical issuance completed and PDF generated')
      onOpenChange(false)
      onIssuanceComplete?.()

      // Reset form
      setFormData({
        batch_number: '',
        quantity: 0,
        purpose: '',
        notes: '',
        itemRates: {},
      })
    } catch (error) {
      console.error('Error in issuance:', error)
      toast.error('Error completing issuance')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Store Issue Voucher</DialogTitle>
          <DialogDescription>Complete chemical issuance and generate voucher</DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Chemical Details */}
          {enrichedChemical && (
            <div className="bg-muted/50 p-4 rounded-lg space-y-2">
              <h3 className="font-semibold">{enrichedChemical.name}</h3>

              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <span className="text-muted-foreground">Unit:</span>
                  <p>{enrichedChemical.measurement_unit || 'units'}</p>
                </div>
                <div>
                  <span className="text-muted-foreground">Current Stock:</span>
                  <p>{enrichedChemical.current_stock || 0}</p>
                </div>
                {enrichedChemical.unit_price ? (
                  <div>
                    <span className="text-muted-foreground">Unit Rate:</span>
                    <p className="font-mono">{formatCurrency(enrichedChemical.unit_price)}</p>
                  </div>
                ) : null}
                {enrichedChemical.supplier_name && (
                  <div>
                    <span className="text-muted-foreground">Supplier:</span>
                    <p>{enrichedChemical.supplier_name}</p>
                  </div>
                )}
                {enrichedChemical.expiry_date && (
                  <div>
                    <span className="text-muted-foreground">Expiry Date:</span>
                    <p>{enrichedChemical.expiry_date}</p>
                  </div>
                )}
                {enrichedChemical.batch_number && (
                  <div>
                    <span className="text-muted-foreground">Batch Number:</span>
                    <p>{enrichedChemical.batch_number}</p>
                  </div>
                )}
              </div>

              {enrichedChemical.safety_notes && (
                <div className="mt-3 pt-3 border-t">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-4 w-4 mt-0.5 text-yellow-600 flex-shrink-0" />
                    <div>
                      <p className="text-xs font-semibold text-yellow-800">Safety Notes:</p>
                      <p className="text-xs text-yellow-700">{enrichedChemical.safety_notes}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Form Fields */}
          <div className="space-y-4">
            <div>
              <Label htmlFor="batch_number">Batch Number *</Label>
              <Input
                id="batch_number"
                value={formData.batch_number}
                onChange={(e) => setFormData({ ...formData, batch_number: e.target.value })}
                placeholder="e.g., REC-01"
              />
            </div>

            <div>
              <Label htmlFor="quantity">Quantity *</Label>
              <Input
                id="quantity"
                type="number"
                min="1"
                value={formData.quantity}
                onChange={(e) => setFormData({ ...formData, quantity: parseInt(e.target.value) || 0 })}
                placeholder="0"
              />
            </div>

            <div>
              <Label htmlFor="purpose">Purpose</Label>
              <Input
                id="purpose"
                value={formData.purpose}
                onChange={(e) => setFormData({ ...formData, purpose: e.target.value })}
                placeholder="Purpose of issuance"
              />
            </div>

            <div>
              <Label htmlFor="notes">Additional Notes</Label>
              <Textarea
                id="notes"
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                placeholder="Any additional notes"
                rows={3}
              />
            </div>

            {enrichedChemical && formData.quantity > 0 && (
              <div className="p-3 bg-blue-50 rounded text-sm">
                <p className="text-blue-900">
                  <span className="font-semibold">Total Cost:</span>{' '}
                  {formatCurrency(formData.quantity * (enrichedChemical.unit_price || 0))}
                </p>
              </div>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancel
          </Button>
          <Button onClick={handleGenerateVoucher} disabled={loading} className="gap-2">
            <Download className="h-4 w-4" />
            Generate & Issue Voucher
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
