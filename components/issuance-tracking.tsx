'use client'

import React, { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { AlertCircle, Package, Plus } from 'lucide-react'
import { Alert, AlertDescription } from '@/components/ui/alert'

interface Chemical {
  id: number
  name: string
  measurement_unit: string
}

interface Supplier {
  id: number
  name: string
}

interface IssuanceForm {
  chemical_id: string
  number_of_units: string
  unit_price: string
}

interface ReceiptForm {
  siv_number: string
  batch_number: string
  chemical_id: string
  number_of_units: string
  unit_weight: string
  unit_price: string
  supplier_id: string
  expiry_date: string
  notes: string
}

export function IssuanceTracking() {
  const [chemicals, setChemicals] = useState<Chemical[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [loading, setLoading] = useState(false)
  const [showIssuanceDialog, setShowIssuanceDialog] = useState(false)
  const [showReceiptDialog, setShowReceiptDialog] = useState(false)

  const [issuanceForm, setIssuanceForm] = useState<IssuanceForm>({
    chemical_id: '',
    number_of_units: '',
    unit_price: '',
  })

  const [receiptForm, setReceiptForm] = useState<ReceiptForm>({
    siv_number: '',
    batch_number: '',
    chemical_id: '',
    number_of_units: '',
    unit_weight: '',
    unit_price: '',
    supplier_id: '',
    expiry_date: '',
    notes: '',
  })

  const supabase = createClient()

  useEffect(() => {
    fetchData()
  }, [])

  const fetchData = async () => {
    try {
      const [chemicalsRes, suppliersRes] = await Promise.all([
        supabase.from('chemicals').select('id, name, measurement_unit'),
        supabase.from('suppliers').select('id, name'),
      ])

      if (chemicalsRes.data) setChemicals(chemicalsRes.data)
      if (suppliersRes.data) setSuppliers(suppliersRes.data)
    } catch (error) {
      console.error('Error fetching data:', error)
    }
  }

  const handleIssuanceSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const { error } = await supabase.from('chemical_issuances').insert([
        {
          chemical_id: parseInt(issuanceForm.chemical_id),
          number_of_units: parseFloat(issuanceForm.number_of_units),
          unit_price: parseFloat(issuanceForm.unit_price),
          created_at: new Date().toISOString(),
        },
      ])

      if (error) throw error
      
      setIssuanceForm({ chemical_id: '', number_of_units: '', unit_price: '' })
      setShowIssuanceDialog(false)
      fetchData()
    } catch (error) {
      console.error('Error creating issuance:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleReceiptSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const { error } = await supabase.from('chemical_receipts').insert([
        {
          siv_number: receiptForm.siv_number,
          batch_number: receiptForm.batch_number,
          chemical_id: parseInt(receiptForm.chemical_id),
          number_of_units: parseFloat(receiptForm.number_of_units),
          unit_weight: parseFloat(receiptForm.unit_weight),
          unit_price: parseFloat(receiptForm.unit_price),
          supplier_id: parseInt(receiptForm.supplier_id),
          expiry_date: receiptForm.expiry_date,
          notes: receiptForm.notes,
          created_at: new Date().toISOString(),
        },
      ])

      if (error) throw error
      
      setReceiptForm({
        siv_number: '',
        batch_number: '',
        chemical_id: '',
        number_of_units: '',
        unit_weight: '',
        unit_price: '',
        supplier_id: '',
        expiry_date: '',
        notes: '',
      })
      setShowReceiptDialog(false)
      fetchData()
    } catch (error) {
      console.error('Error creating receipt:', error)
    } finally {
      setLoading(false)
    }
  }

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-GH', {
      style: 'currency',
      currency: 'GHS',
    }).format(value)
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Chemical Issuance & Receipt Tracking</CardTitle>
          <CardDescription>
            Manage chemical issuances and receipts from suppliers
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            <Dialog open={showIssuanceDialog} onOpenChange={setShowIssuanceDialog}>
              <DialogTrigger asChild>
                <Button className="gap-2">
                  <Plus className="h-4 w-4" />
                  New Issuance
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>Create Chemical Issuance</DialogTitle>
                  <DialogDescription>
                    Record a chemical issuance from inventory
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleIssuanceSubmit} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="chem">Chemical *</Label>
                      <Select
                        value={issuanceForm.chemical_id}
                        onValueChange={(value) =>
                          setIssuanceForm({ ...issuanceForm, chemical_id: value })
                        }
                      >
                        <SelectTrigger id="chem">
                          <SelectValue placeholder="Select chemical" />
                        </SelectTrigger>
                        <SelectContent>
                          {chemicals.map((chem) => (
                            <SelectItem key={chem.id} value={chem.id.toString()}>
                              {chem.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="qty">Quantity *</Label>
                      <Input
                        id="qty"
                        type="number"
                        value={issuanceForm.number_of_units}
                        onChange={(e) =>
                          setIssuanceForm({
                            ...issuanceForm,
                            number_of_units: e.target.value,
                          })
                        }
                        placeholder="Enter quantity"
                        required
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="price">Unit Price *</Label>
                    <Input
                      id="price"
                      type="number"
                      step="0.01"
                      value={issuanceForm.unit_price}
                      onChange={(e) =>
                        setIssuanceForm({
                          ...issuanceForm,
                          unit_price: e.target.value,
                        })
                      }
                      placeholder="Enter unit price"
                      required
                    />
                  </div>
                  {issuanceForm.number_of_units && issuanceForm.unit_price && (
                    <Alert>
                      <AlertCircle className="h-4 w-4" />
                      <AlertDescription>
                        Total Cost: {formatCurrency(
                          Number.parseFloat(issuanceForm.number_of_units) *
                            Number.parseFloat(issuanceForm.unit_price)
                        )}
                      </AlertDescription>
                    </Alert>
                  )}
                  <Button type="submit" disabled={loading} className="w-full">
                    {loading ? 'Creating...' : 'Create Issuance'}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>

            <Dialog open={showReceiptDialog} onOpenChange={setShowReceiptDialog}>
              <DialogTrigger asChild>
                <Button variant="outline" className="gap-2">
                  <Package className="h-4 w-4" />
                  New Receipt
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>Create Chemical Receipt</DialogTitle>
                  <DialogDescription>
                    Record chemical receipt from supplier
                  </DialogDescription>
                </DialogHeader>
                <form onSubmit={handleReceiptSubmit} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="siv">SIV Number *</Label>
                      <Input
                        id="siv"
                        value={receiptForm.siv_number}
                        onChange={(e) =>
                          setReceiptForm({
                            ...receiptForm,
                            siv_number: e.target.value,
                          })
                        }
                        placeholder="SIV-001"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="batch">Batch Number *</Label>
                      <Input
                        id="batch"
                        value={receiptForm.batch_number}
                        onChange={(e) =>
                          setReceiptForm({
                            ...receiptForm,
                            batch_number: e.target.value,
                          })
                        }
                        placeholder="BATCH-001"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="rchem">Chemical *</Label>
                      <Select
                        value={receiptForm.chemical_id}
                        onValueChange={(value) =>
                          setReceiptForm({ ...receiptForm, chemical_id: value })
                        }
                      >
                        <SelectTrigger id="rchem">
                          <SelectValue placeholder="Select chemical" />
                        </SelectTrigger>
                        <SelectContent>
                          {chemicals.map((chem) => (
                            <SelectItem key={chem.id} value={chem.id.toString()}>
                              {chem.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="rqty">Quantity *</Label>
                      <Input
                        id="rqty"
                        type="number"
                        value={receiptForm.number_of_units}
                        onChange={(e) =>
                          setReceiptForm({
                            ...receiptForm,
                            number_of_units: e.target.value,
                          })
                        }
                        placeholder="Enter quantity"
                        required
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="weight">Unit Weight *</Label>
                      <Input
                        id="weight"
                        type="number"
                        step="0.01"
                        value={receiptForm.unit_weight}
                        onChange={(e) =>
                          setReceiptForm({
                            ...receiptForm,
                            unit_weight: e.target.value,
                          })
                        }
                        placeholder="Weight"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="rprice">Unit Price *</Label>
                      <Input
                        id="rprice"
                        type="number"
                        step="0.01"
                        value={receiptForm.unit_price}
                        onChange={(e) =>
                          setReceiptForm({
                            ...receiptForm,
                            unit_price: e.target.value,
                          })
                        }
                        placeholder="Price"
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="supplier">Supplier *</Label>
                      <Select
                        value={receiptForm.supplier_id}
                        onValueChange={(value) =>
                          setReceiptForm({ ...receiptForm, supplier_id: value })
                        }
                      >
                        <SelectTrigger id="supplier">
                          <SelectValue placeholder="Select supplier" />
                        </SelectTrigger>
                        <SelectContent>
                          {suppliers.map((supp) => (
                            <SelectItem key={supp.id} value={supp.id.toString()}>
                              {supp.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="expiry">Expiry Date *</Label>
                      <Input
                        id="expiry"
                        type="date"
                        value={receiptForm.expiry_date}
                        onChange={(e) =>
                          setReceiptForm({
                            ...receiptForm,
                            expiry_date: e.target.value,
                          })
                        }
                        required
                      />
                    </div>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="notes">Notes</Label>
                    <Input
                      id="notes"
                      value={receiptForm.notes}
                      onChange={(e) =>
                        setReceiptForm({ ...receiptForm, notes: e.target.value })
                      }
                      placeholder="Additional notes"
                    />
                  </div>

                  {receiptForm.number_of_units &&
                    receiptForm.unit_weight &&
                    receiptForm.unit_price && (
                      <Alert>
                        <AlertCircle className="h-4 w-4" />
                        <AlertDescription>
                          Total Cost: {formatCurrency(
                            Number.parseFloat(receiptForm.number_of_units) *
                              Number.parseFloat(receiptForm.unit_price)
                          )}
                        </AlertDescription>
                      </Alert>
                    )}

                  <Button type="submit" disabled={loading} className="w-full">
                    {loading ? 'Creating...' : 'Create Receipt'}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
