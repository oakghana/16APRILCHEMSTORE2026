'use client'

import React, { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { CheckCircle, AlertTriangle, BookOpen } from 'lucide-react'
import { ChemicalPreparationModal } from '@/components/chemical-preparation-modal'

export function StorekeeperReceiptCompletion() {
  const supabase = createClient()
  const [approvedReceipts, setApprovedReceipts] = useState<any[]>([])
  const [selectedReceipt, setSelectedReceipt] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [user, setUser] = useState<any>(null)
  const [isHeadOffice, setIsHeadOffice] = useState(false)
  const [voucherData, setVoucherData] = useState({
    voucherNumber: '',
    signature: '',
    notes: ''
  })
  const [notification, setNotification] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [isPrepModalOpen, setIsPrepModalOpen] = useState(false)
  const [selectedChemicalForPrep, setSelectedChemicalForPrep] = useState<any>(null)

  useEffect(() => {
    fetchUser()
    fetchApprovedReceipts()
  }, [])

  const fetchUser = () => {
    try {
      const stored = localStorage.getItem('qcc_user')
      if (stored) {
        const userData = JSON.parse(stored)
        setUser(userData)
        // Check if user is at Head Office (location_id = 1 is typically HO)
        const atHO = userData.location_id === 1 || userData.qcc_locations?.name?.toLowerCase().includes('head office')
        setIsHeadOffice(atHO)
      }
    } catch (error) {
      console.error('Error fetching user:', error)
    }
  }

  const fetchApprovedReceipts = async () => {
    try {
      setIsLoading(true)
      const { data, error } = await supabase
        .from('chemical_receipt_inspections')
        .select('*')
        .eq('status', 'approved')
        .eq('all_approvals_complete', true)
        .order('created_at', { ascending: false })

      if (error) throw error
      setApprovedReceipts(data || [])
    } catch (error) {
      console.error('Error fetching receipts:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleSelectReceipt = (receipt: any) => {
    setSelectedReceipt(receipt)
    setVoucherData({ voucherNumber: '', signature: '', notes: '' })
  }

  const handleCompleteReceipt = async () => {
    if (!selectedReceipt || !voucherData.voucherNumber || !voucherData.signature) {
      setNotification({
        type: 'error',
        message: 'Please fill in all required fields'
      })
      return
    }

    try {
      setIsSubmitting(true)

      // Update inspection to mark as completed by storekeeper
      const { error: updateError } = await supabase
        .from('chemical_receipt_inspections')
        .update({
          status: 'receipt_completed',
          updated_at: new Date().toISOString()
        })
        .eq('id', selectedReceipt.id)

      if (updateError) throw updateError

      // Record storekeeper signature and voucher
      const { error: voucherError } = await supabase
        .from('store_receipt_vouchers')
        .insert({
          receipt_id: selectedReceipt.id,
          voucher_number: voucherData.voucherNumber,
          storekeeper_signature: voucherData.signature,
          notes: voucherData.notes,
          voucher_date: new Date().toISOString().split('T')[0],
          status: 'completed'
        })

      if (voucherError) throw voucherError

      setNotification({
        type: 'success',
        message: 'Receipt completed and filed successfully!'
      })

      setSelectedReceipt(null)
      setVoucherData({ voucherNumber: '', signature: '', notes: '' })
      fetchApprovedReceipts()
    } catch (error) {
      console.error('Error completing receipt:', error)
      setNotification({
        type: 'error',
        message: 'Failed to complete receipt'
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      {!isHeadOffice && (
        <Alert className="bg-red-50 border-red-300">
          <AlertTriangle className="h-4 w-4 text-red-600" />
          <AlertDescription className="text-red-900">
            <strong>Access Restricted:</strong> Chemical receipt operations are only available at the Head Office location. 
            Please contact your Head Office administrator.
          </AlertDescription>
        </Alert>
      )}

      <Alert className={`${isHeadOffice ? 'bg-green-50 border-green-200' : 'bg-gray-50 border-gray-200'}`}>
        <CheckCircle className={`h-4 w-4 ${isHeadOffice ? 'text-green-600' : 'text-gray-400'}`} />
        <AlertDescription className={isHeadOffice ? 'text-green-800' : 'text-gray-600'}>
          {isHeadOffice 
            ? 'All four departments have completed their inspections. You can now file the receipt.'
            : 'Chemical receipt operations are restricted to Head Office staff only.'}
        </AlertDescription>
      </Alert>

      {isHeadOffice && (
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Central Storekeeper</CardTitle>
            <CardDescription>File approved receipts in the system</CardDescription>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-center text-gray-500">Loading...</p>
            ) : approvedReceipts.length === 0 ? (
              <p className="text-center text-gray-500">No receipts awaiting filing</p>
            ) : (
              <div className="space-y-2 max-h-96 overflow-y-auto">
                {approvedReceipts.map((receipt) => (
                  <div
                    key={receipt.id}
                    onClick={() => handleSelectReceipt(receipt)}
                    className={`p-3 border rounded-lg cursor-pointer transition-colors ${
                      selectedReceipt?.id === receipt.id
                        ? 'bg-green-50 border-green-300'
                        : 'hover:bg-gray-50'
                    }`}
                  >
                    <p className="font-medium">{receipt.supplier_name}</p>
                    <p className="text-sm text-gray-600">{receipt.delivery_date}</p>
                    <Badge className="bg-green-100 text-green-800 mt-1">Ready to File</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>File Receipt</CardTitle>
          </CardHeader>
          <CardContent>
            {selectedReceipt ? (
              <div className="space-y-4">
                <div className="bg-gray-50 p-3 rounded space-y-2">
                  <div>
                    <p className="text-sm text-gray-600">Supplier</p>
                    <p className="font-medium">{selectedReceipt.supplier_name}</p>
                  </div>
                  <div>
                    <p className="text-sm text-gray-600">Delivery Date</p>
                    <p className="font-medium">{selectedReceipt.delivery_date}</p>
                  </div>
                  <div className="pt-2 border-t">
                    <Badge className="bg-green-100 text-green-800">
                      All Approvals Complete
                    </Badge>
                  </div>
                </div>

                {notification && (
                  <Alert variant={notification.type === 'success' ? 'default' : 'destructive'}>
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>{notification.message}</AlertDescription>
                  </Alert>
                )}

                {/* Display received chemicals from receipt */}
                {selectedReceipt?.receipt_items && selectedReceipt.receipt_items.length > 0 && (
                  <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                    <h4 className="font-semibold text-blue-900 mb-3 flex items-center gap-2">
                      <BookOpen className="h-4 w-4" />
                      Received Chemicals - Add Preparation Information
                    </h4>
                    <div className="space-y-2">
                      {selectedReceipt.receipt_items.map((item: any) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between bg-white p-3 rounded border border-blue-100"
                        >
                          <div>
                            <p className="font-medium text-sm">{item.chemical?.name || item.chemical_name}</p>
                            <p className="text-xs text-gray-600">
                              Batch: {item.batch_number} • Qty: {item.quantity} {item.unit}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-blue-600 border-blue-300 hover:bg-blue-100"
                            onClick={() => {
                              setSelectedChemicalForPrep({
                                chemical_id: item.chemical_id,
                                chemical_name: item.chemical?.name || item.chemical_name,
                                batch_number: item.batch_number,
                                receipt_id: selectedReceipt.id,
                              })
                              setIsPrepModalOpen(true)
                            }}
                          >
                            <BookOpen className="h-3 w-3 mr-1" />
                            Add Prep Info
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div>
                  <label className="text-sm font-medium">Voucher Number</label>
                  <Input
                    value={voucherData.voucherNumber}
                    onChange={(e) => setVoucherData({ ...voucherData, voucherNumber: e.target.value })}
                    placeholder="e.g., SRV-2024-001"
                    className="mt-1"
                  />
                </div>

                <div>
                  <label className="text-sm font-medium">Your Signature</label>
                  <Input
                    value={voucherData.signature}
                    onChange={(e) => setVoucherData({ ...voucherData, signature: e.target.value })}
                    placeholder="Enter your signature"
                    className="mt-1"
                  />
                </div>

                <div>
                  <label className="text-sm font-medium">Additional Notes</label>
                  <Textarea
                    value={voucherData.notes}
                    onChange={(e) => setVoucherData({ ...voucherData, notes: e.target.value })}
                    placeholder="Any additional notes for the file..."
                    className="mt-1 min-h-20"
                  />
                </div>

                <Button
                  onClick={handleCompleteReceipt}
                  disabled={isSubmitting}
                  className="w-full bg-green-600 hover:bg-green-700"
                >
                  {isSubmitting ? 'Filing...' : 'File Receipt'}
                </Button>
              </div>
            ) : (
              <p className="text-center text-gray-500">Select a receipt to file</p>
            )}
          </CardContent>
        </Card>
      </div>
    )}
    
    {/* Chemical Preparation Modal */}
    <ChemicalPreparationModal
      open={isPrepModalOpen}
      onOpenChange={(open) => {
        setIsPrepModalOpen(open)
        if (!open) setSelectedChemicalForPrep(null)
      }}
      chemical={selectedChemicalForPrep}
      onSave={() => {
        setIsPrepModalOpen(false)
        setSelectedChemicalForPrep(null)
      }}
    />
    </div>
  )
}
