'use client'

import React, { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Package, Plus, Trash2 } from 'lucide-react'

interface Chemical {
  id: number
  name: string
  measurement_unit: string
}

interface Supplier {
  id: number
  name: string
}

interface Issuance {
  id: number
  chemical_id: number
  number_of_units: number
  unit_price: number
  issued_to: string
  issued_date: string
  status: string
}

interface Receipt {
  id: number
  chemical_id: number
  batch_number: string
  number_of_units: number
  unit_price: number
  supplier_id: number
  expiry_date: string
  siv_number: string
  created_at: string
}

export function IssuanceTracking() {
  const supabase = createClient()
  const [chemicals, setChemicals] = useState<Chemical[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [issuances, setIssuances] = useState<Issuance[]>([])
  const [receipts, setReceipts] = useState<Receipt[]>([])
  const [loading, setLoading] = useState(false)
  const [showIssuanceDialog, setShowIssuanceDialog] = useState(false)
  const [showReceiptDialog, setShowReceiptDialog] = useState(false)

  const [issuanceForm, setIssuanceForm] = useState({
    chemical_id: '',
    number_of_units: '',
    unit_price: '',
    issued_to: '',
  })

  const [receiptForm, setReceiptForm] = useState({
    chemical_id: '',
    batch_number: '',
    number_of_units: '',
    unit_price: '',
    supplier_id: '',
    expiry_date: '',
    siv_number: '',
    unit_weight: '',
  })

  useEffect(() => {
    loadChemicals()
    loadSuppliers()
    loadIssuances()
    loadReceipts()
  }, [])

  const loadChemicals = async () => {
    const { data } = await supabase.from('chemicals').select('*')
    if (data) setChemicals(data)
  }

  const loadSuppliers = async () => {
    const { data } = await supabase.from('suppliers').select('*')
    if (data) setSuppliers(data)
  }

  const loadIssuances = async () => {
    const { data } = await supabase.from('chemical_issuance').select('*').order('issued_date', { ascending: false })
    if (data) setIssuances(data)
  }

  const loadReceipts = async () => {
    const { data } = await supabase.from('chemical_receipt').select('*').order('created_at', { ascending: false })
    if (data) setReceipts(data)
  }

  const handleCreateIssuance = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      const { error } = await supabase.from('chemical_issuance').insert([
        {
          chemical_id: parseInt(issuanceForm.chemical_id),
          number_of_units: parseFloat(issuanceForm.number_of_units),
          unit_price: parseFloat(issuanceForm.unit_price),
          issued_to: issuanceForm.issued_to,
          issued_date: new Date().toISOString().split('T')[0],
          status: 'completed',
        },
      ])

      if (!error) {
        setIssuanceForm({ chemical_id: '', number_of_units: '', unit_price: '', issued_to: '' })
        setShowIssuanceDialog(false)
        loadIssuances()
      }
    } finally {
      setLoading(false)
    }
  }

  const handleCreateReceipt = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)

    try {
      const { error } = await supabase.from('chemical_receipt').insert([
        {
          chemical_id: parseInt(receiptForm.chemical_id),
          batch_number: receiptForm.batch_number,
          number_of_units: parseFloat(receiptForm.number_of_units),
          unit_price: parseFloat(receiptForm.unit_price),
          supplier_id: parseInt(receiptForm.supplier_id),
          expiry_date: receiptForm.expiry_date,
          siv_number: receiptForm.siv_number,
          unit_weight: parseFloat(receiptForm.unit_weight) || 0,
        },
      ])

      if (!error) {
        setReceiptForm({
          chemical_id: '',
          batch_number: '',
          number_of_units: '',
          unit_price: '',
          supplier_id: '',
          expiry_date: '',
          siv_number: '',
          unit_weight: '',
        })
        setShowReceiptDialog(false)
        loadReceipts()
      }
    } finally {
      setLoading(false)
    }
  }

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(value)
  }

  return (
    <div className="space-y-6">
      {/* Issuance Section */}
      <Card className="border-2">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-5 w-5" />
                Chemical Issuance
              </CardTitle>
              <CardDescription>Track chemicals issued from inventory</CardDescription>
            </div>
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
                  <DialogDescription>Record a chemical issuance from inventory</DialogDescription>
                </DialogHeader>
                <form onSubmit={handleCreateIssuance} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="iss-chemical">Chemical *</Label>
                      <Select value={issuanceForm.chemical_id} onValueChange={(v) => setIssuanceForm({ ...issuanceForm, chemical_id: v })}>
                        <SelectTrigger id="iss-chemical">
                          <SelectValue placeholder="Select chemical" />
                        </SelectTrigger>
                        <SelectContent>
                          {chemicals.map((c) => (
                            <SelectItem key={c.id} value={c.id.toString()}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="iss-qty">Quantity *</Label>
                      <Input id="iss-qty" type="number" value={issuanceForm.number_of_units} onChange={(e) => setIssuanceForm({ ...issuanceForm, number_of_units: e.target.value })} placeholder="0" required />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="iss-price">Unit Price *</Label>
                      <Input id="iss-price" type="number" step="0.01" value={issuanceForm.unit_price} onChange={(e) => setIssuanceForm({ ...issuanceForm, unit_price: e.target.value })} placeholder="0.00" required />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="iss-to">Issued To *</Label>
                      <Input id="iss-to" value={issuanceForm.issued_to} onChange={(e) => setIssuanceForm({ ...issuanceForm, issued_to: e.target.value })} placeholder="Officer name" required />
                    </div>
                  </div>
                  <Button type="submit" disabled={loading} className="w-full">
                    {loading ? 'Creating...' : 'Create Issuance'}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Chemical</TableHead>
                  <TableHead>Quantity</TableHead>
                  <TableHead>Unit Price</TableHead>
                  <TableHead>Total</TableHead>
                  <TableHead>Issued To</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {issuances.map((issuance) => (
                  <TableRow key={issuance.id}>
                    <TableCell>{chemicals.find((c) => c.id === issuance.chemical_id)?.name || 'Unknown'}</TableCell>
                    <TableCell>{issuance.number_of_units}</TableCell>
                    <TableCell>{formatCurrency(issuance.unit_price)}</TableCell>
                    <TableCell>{formatCurrency(issuance.number_of_units * issuance.unit_price)}</TableCell>
                    <TableCell>{issuance.issued_to}</TableCell>
                    <TableCell>{new Date(issuance.issued_date).toLocaleDateString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Receipt Section */}
      <Card className="border-2">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-5 w-5" />
                Chemical Receipt
              </CardTitle>
              <CardDescription>Track chemicals received from suppliers</CardDescription>
            </div>
            <Dialog open={showReceiptDialog} onOpenChange={setShowReceiptDialog}>
              <DialogTrigger asChild>
                <Button className="gap-2">
                  <Plus className="h-4 w-4" />
                  New Receipt
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-2xl">
                <DialogHeader>
                  <DialogTitle>Create Chemical Receipt</DialogTitle>
                  <DialogDescription>Record a chemical receipt from supplier</DialogDescription>
                </DialogHeader>
                <form onSubmit={handleCreateReceipt} className="space-y-4">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="rec-siv">SIV Number *</Label>
                      <Input id="rec-siv" value={receiptForm.siv_number} onChange={(e) => setReceiptForm({ ...receiptForm, siv_number: e.target.value })} placeholder="SIV-001" required />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="rec-batch">Batch Number *</Label>
                      <Input id="rec-batch" value={receiptForm.batch_number} onChange={(e) => setReceiptForm({ ...receiptForm, batch_number: e.target.value })} placeholder="BATCH-001" required />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="rec-chemical">Chemical *</Label>
                      <Select value={receiptForm.chemical_id} onValueChange={(v) => setReceiptForm({ ...receiptForm, chemical_id: v })}>
                        <SelectTrigger id="rec-chemical">
                          <SelectValue placeholder="Select chemical" />
                        </SelectTrigger>
                        <SelectContent>
                          {chemicals.map((c) => (
                            <SelectItem key={c.id} value={c.id.toString()}>
                              {c.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="rec-qty">Quantity *</Label>
                      <Input id="rec-qty" type="number" value={receiptForm.number_of_units} onChange={(e) => setReceiptForm({ ...receiptForm, number_of_units: e.target.value })} placeholder="0" required />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="rec-price">Unit Price *</Label>
                      <Input id="rec-price" type="number" step="0.01" value={receiptForm.unit_price} onChange={(e) => setReceiptForm({ ...receiptForm, unit_price: e.target.value })} placeholder="0.00" required />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="rec-weight">Unit Weight *</Label>
                      <Input id="rec-weight" type="number" step="0.01" value={receiptForm.unit_weight} onChange={(e) => setReceiptForm({ ...receiptForm, unit_weight: e.target.value })} placeholder="0.00" required />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="rec-supplier">Supplier *</Label>
                      <Select value={receiptForm.supplier_id} onValueChange={(v) => setReceiptForm({ ...receiptForm, supplier_id: v })}>
                        <SelectTrigger id="rec-supplier">
                          <SelectValue placeholder="Select supplier" />
                        </SelectTrigger>
                        <SelectContent>
                          {suppliers.map((s) => (
                            <SelectItem key={s.id} value={s.id.toString()}>
                              {s.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="rec-expiry">Expiry Date *</Label>
                      <Input id="rec-expiry" type="date" value={receiptForm.expiry_date} onChange={(e) => setReceiptForm({ ...receiptForm, expiry_date: e.target.value })} required />
                    </div>
                  </div>
                  <Button type="submit" disabled={loading} className="w-full">
                    {loading ? 'Creating...' : 'Create Receipt'}
                  </Button>
                </form>
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Chemical</TableHead>
                  <TableHead>Batch</TableHead>
                  <TableHead>Quantity</TableHead>
                  <TableHead>Supplier</TableHead>
                  <TableHead>Expiry</TableHead>
                  <TableHead>Date</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {receipts.map((receipt) => (
                  <TableRow key={receipt.id}>
                    <TableCell>{chemicals.find((c) => c.id === receipt.chemical_id)?.name || 'Unknown'}</TableCell>
                    <TableCell>{receipt.batch_number}</TableCell>
                    <TableCell>{receipt.number_of_units}</TableCell>
                    <TableCell>{suppliers.find((s) => s.id === receipt.supplier_id)?.name || 'Unknown'}</TableCell>
                    <TableCell>{new Date(receipt.expiry_date).toLocaleDateString()}</TableCell>
                    <TableCell>{new Date(receipt.created_at).toLocaleDateString()}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
