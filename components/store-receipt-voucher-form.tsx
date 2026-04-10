'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatCurrency } from '@/lib/utils/currency';
import { useToast } from '@/hooks/use-toast';
import { createClient } from '@/lib/supabase/client';
import { Plus, Trash2, Printer } from 'lucide-react';
import { recordReceiptInTally } from '@/lib/tally-card-helper';
import { formatDocumentNumber, formatTemporaryDocumentNumber } from '@/lib/document-identifiers';

interface Location {
  id: number;
  name: string;
  type: string;
}

interface StoreReceiptItem {
  id?: string;
  ledger_folio: string;
  quantity: number;
  description: string;
  rate: number;
  amount: number;
  credit_to_head: string;
  credit_to_item: string;
}

interface StoreReceiptVoucherForm {
  id?: string;
  voucher_number: string;
  voucher_date: string;
  from_source: string;
  receiving_location_id: number | null;
  storekeeper_signature: string;
  items: StoreReceiptItem[];
  status: 'draft' | 'submitted' | 'approved' | 'rejected';
  notes?: string;
}

export function StoreReceiptVoucherFormComponent() {
  const { toast } = useToast();
  const supabase = createClient();
  const [formData, setFormData] = useState<StoreReceiptVoucherForm>({
    voucher_number: '',
    voucher_date: new Date().toISOString().split('T')[0],
    from_source: '',
    receiving_location_id: null,
    storekeeper_signature: '',
    items: [
      {
        ledger_folio: '',
        quantity: 0,
        description: '',
        rate: 0,
        amount: 0,
        credit_to_head: '',
        credit_to_item: '',
      },
    ],
    status: 'draft',
    notes: '',
  });

  const [loading, setLoading] = useState(false);
  const [formNumber, setFormNumber] = useState('');
  const [locations, setLocations] = useState<Location[]>([]);
  const [suppliers, setSuppliers] = useState<Array<{ id: number; name: string }>>([]);
  const [headOfficeLocationId, setHeadOfficeLocationId] = useState<number | null>(null);

  useEffect(() => {
    generateFormNumber();
    fetchAllLocations();
    fetchSuppliers();
  }, []);

  const fetchAllLocations = async () => {
    try {
      const { data, error } = await supabase
        .from('qcc_locations')
        .select('id, name, type')
        .eq('active', true)
        .order('name', { ascending: true });

      if (error || !data || data.length === 0) {
        console.error('Error fetching locations:', error);
        return;
      }

      setLocations(data);

      // Set Head Office-Nsawam Stores as default receiving location
      const headOffice = data.find(
        (l) => l.name && (l.name.toLowerCase().includes('head office') && l.name.toLowerCase().includes('nsawam'))
      );
      const defaultLocation = headOffice || data.find((l) => l.type === 'Head Office') || data[0];

      setHeadOfficeLocationId(defaultLocation.id);
      setFormData((prev) => ({ ...prev, receiving_location_id: defaultLocation.id }));
    } catch (error) {
      console.error('Error fetching locations:', error);
    }
  };

  const fetchSuppliers = async () => {
    try {
      const { data, error } = await supabase
        .from('suppliers')
        .select('id, name')
        .eq('active', true)
        .order('name', { ascending: true });

      if (error) {
        console.error('Error fetching suppliers:', error);
        return;
      }

      if (data) {
        setSuppliers(data);
      }
    } catch (error) {
      console.error('Error fetching suppliers:', error);
    }
  };

  const generateFormNumber = async () => {
    try {
      const { data } = await supabase
        .from('store_receipt_vouchers')
        .select('voucher_number')
        .ilike('voucher_number', 'QCC-SRV-%')
        .order('created_at', { ascending: false })
        .limit(1);

      const latestVoucher = data?.[0]?.voucher_number || '';
      const parsed = parseInt((latestVoucher.match(/QCC-SRV-(\d+)$/)?.[1] || '0'), 10);
      const nextSeq = Number.isFinite(parsed) ? parsed + 1 : 1;
      const num = formatDocumentNumber('SRV', nextSeq);
      setFormNumber(num);
      setFormData((prev) => ({ ...prev, voucher_number: num }));
    } catch (error) {
      console.error('Error generating form number:', error);
      const fallbackNum = `QCC-SRV-${String(Date.now()).slice(-5)}`;
      setFormNumber(fallbackNum);
      setFormData((prev) => ({ ...prev, voucher_number: fallbackNum }));
    }
  };

  const handleAddItem = () => {
    setFormData((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          ledger_folio: '',
          quantity: 0,
          description: '',
          rate: 0,
          amount: 0,
          credit_to_head: '',
          credit_to_item: '',
        },
      ],
    }));
  };

  const handleRemoveItem = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      items: prev.items.filter((_, i) => i !== index),
    }));
  };

  const handleItemChange = (index: number, field: string, value: string | number) => {
    const newItems = [...formData.items];
    const updatedItem = { ...newItems[index], [field]: value };

    // Auto-calculate amount
    if (field === 'rate' || field === 'quantity') {
      updatedItem.amount = (updatedItem.quantity || 0) * (updatedItem.rate || 0);
    }

    newItems[index] = updatedItem;
    setFormData((prev) => ({ ...prev, items: newItems }));
  };

  const calculateTotal = () => {
    return formData.items.reduce((sum, item) => sum + (item.amount || 0), 0);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      // Validate receiving location
      if (!formData.receiving_location_id) {
        toast({
          title: 'Error',
          description: 'Please select a receiving location',
          variant: 'destructive',
        });
        setLoading(false);
        return;
      }

      // Validate from source
      if (!formData.from_source?.trim()) {
        toast({
          title: 'Error',
          description: 'Please enter the source of materials',
          variant: 'destructive',
        });
        setLoading(false);
        return;
      }

      // Validate items - at least one item with valid data
      const validItems = formData.items.filter(
        (item) => item.description?.trim() && item.quantity > 0
      );

      if (validItems.length === 0) {
        toast({
          title: 'Error',
          description: 'Please add at least one item with description and quantity',
          variant: 'destructive',
        });
        setLoading(false);
        return;
      }

      // Validate all items have rates - prevent saving blank PDFs
      const itemsWithoutRate = validItems.filter(item => (!item.rate || item.rate === 0));
      if (itemsWithoutRate.length > 0) {
        toast({
          title: 'Missing Rates',
          description: `Please add rates for all items (${itemsWithoutRate.length} missing). Rates are required to generate valid PDF documents.`,
          variant: 'destructive',
        });
        setLoading(false);
        return;
      }

      const stored = localStorage.getItem('qcc_user');
      const user = stored ? JSON.parse(stored) : null;
      if (!user) throw new Error('User not found');

      const transactionDate = new Date().toISOString().split('T')[0];
      const storekeeperName = String(user.full_name || user.name || '').trim();
      const provisionalVoucher = formatTemporaryDocumentNumber('SRV');

      const totalCedis = calculateTotal();

      const { data: insertedForm, error: formError } = await supabase
        .from('store_receipt_vouchers')
        .insert({
          voucher_number: provisionalVoucher,
          voucher_date: transactionDate,
          from_source: formData.from_source,
          storekeeper_signature: storekeeperName || null,
          storekeeper_id: user.id,
          location_id: formData.receiving_location_id,
          status: formData.status,
          notes: formData.notes || null,
          total_amount_cedis: totalCedis,
          total_amount_pesewas: Math.round(totalCedis * 100),
        })
        .select();

      if (formError) {
        console.error('Form insert error:', formError);
        throw new Error(`Failed to save receipt: ${formError.message}`);
      }

      if (!insertedForm || insertedForm.length === 0) {
        throw new Error('Failed to retrieve saved receipt');
      }

      const voucherId = insertedForm[0].id;
      const finalVoucherNumber = formatDocumentNumber('SRV', voucherId);

      const { error: voucherNoUpdateError } = await supabase
        .from('store_receipt_vouchers')
        .update({ voucher_number: finalVoucherNumber })
        .eq('id', voucherId);

      if (voucherNoUpdateError) {
        throw new Error(`Failed to finalize voucher number: ${voucherNoUpdateError.message}`);
      }

      // Insert only valid items
      if (validItems.length > 0) {
        const itemsToInsert = validItems.map((item) => ({
          voucher_id: voucherId,
          ledger_folio: item.ledger_folio || null,
          chemical_id: null, // Will be populated if chemical can be matched
          quantity: item.quantity,
          description: item.description,
          rate: item.rate || 0,
          amount_cedis: item.amount || 0,
          amount_pesewas: Math.round((item.amount || 0) * 100),
          credit_to_head: item.credit_to_head || null,
          credit_to_item: item.credit_to_item || null,
        }));

        const { error: itemsError } = await supabase
          .from('store_receipt_voucher_items')
          .insert(itemsToInsert);

        if (itemsError) {
          console.error('Items insert error:', itemsError);
          throw new Error(`Failed to save receipt items: ${itemsError.message}`);
        }
      }

      // Update stock for each item - with better error handling
      let stockUpdatedCount = 0;
      let stockUpdateErrors = [];

      for (const item of validItems) {
        if (!item.description?.trim() || item.quantity <= 0) continue;

        try {
          // Try to find a matching chemical by description name
          const { data: chemical, error: chemicalError } = await supabase
            .from('chemicals')
            .select('id')
            .ilike('name', `%${item.description}%`)
            .maybeSingle();

          if (chemicalError) {
            console.warn(`Error searching for chemical "${item.description}":`, chemicalError);
            stockUpdateErrors.push(`Could not find chemical: ${item.description}`);
            continue;
          }

          if (!chemical) {
            console.warn(`Chemical not found: ${item.description}`);
            stockUpdateErrors.push(`Chemical not found: ${item.description}`);
            continue;
          }

          // Update or create stock entry
          const { data: existingStock, error: stockSelectError } = await supabase
            .from('chemical_stock')
            .select('id, current_stock')
            .eq('chemical_id', chemical.id)
            .eq('location_id', formData.receiving_location_id)
            .maybeSingle();

          if (stockSelectError && stockSelectError.code !== 'PGRST116') {
            console.warn(`Error fetching stock for chemical ${chemical.id}:`, stockSelectError);
            stockUpdateErrors.push(`Error updating stock for ${item.description}`);
            continue;
          }

          if (existingStock) {
            const { error: updateError } = await supabase
              .from('chemical_stock')
              .update({ current_stock: existingStock.current_stock + item.quantity })
              .eq('id', existingStock.id);

            if (updateError) {
              console.warn(`Error updating stock:`, updateError);
              stockUpdateErrors.push(`Failed to update stock for ${item.description}`);
              continue;
            }

            stockUpdatedCount++;
          } else {
            const { error: insertError } = await supabase
              .from('chemical_stock')
              .insert({
                chemical_id: chemical.id,
                location_id: formData.receiving_location_id,
                current_stock: item.quantity,
                minimum_stock: 0,
                maximum_stock: 10000,
              });

            if (insertError) {
              console.warn(`Error inserting stock:`, insertError);
              stockUpdateErrors.push(`Failed to create stock entry for ${item.description}`);
              continue;
            }

            stockUpdatedCount++;
          }
          
          // AUTO-CREATE TALLY ENTRY: Record the receipt in the tally card system
          // This ADDS to the receiving location's tally balance
          console.log('[v0] Creating tally entry for receipt - ADDITION to location:', formData.receiving_location_id);
          const tallyResult = await recordReceiptInTally(
            chemical.id,
            formData.receiving_location_id!,
            item.quantity,
            finalVoucherNumber,
            user.id,
            `Receipt from ${formData.from_source} - ${item.description}`
          );
          
          if (tallyResult.success) {
            console.log('[v0] Tally entry created:', tallyResult.message);
          } else {
            console.warn('[v0] Failed to create tally entry:', tallyResult.error);
          }
        } catch (error) {
          console.error(`Unexpected error updating stock for ${item.description}:`, error);
          stockUpdateErrors.push(`Unexpected error: ${item.description}`);
        }
      }

      // Send notification to storekeeper
      try {
        await supabase.from('notifications').insert({
          recipient_id: user.id,
          notification_type_id: 'receipt_saved',
          title: 'Receipt Voucher Saved',
          message: `Store Receipt Voucher ${finalVoucherNumber} has been saved successfully${stockUpdatedCount > 0 ? ` and stock updated for ${stockUpdatedCount} item(s)` : ''}.`,
          severity: 'INFO',
          data: { voucher_id: voucherId, voucher_number: finalVoucherNumber },
        });
      } catch (notifError) {
        console.warn('Could not send notification:', notifError);
        // Don't fail the entire operation if notification fails
      }

      // Show success message with stock update status
      let successMessage = `Store Receipt Voucher ${finalVoucherNumber} saved successfully.`;
      if (stockUpdateErrors.length > 0) {
        successMessage += ` Warning: Could not update stock for ${stockUpdateErrors.length} item(s).`;
      }

      toast({
        title: 'Success',
        description: successMessage,
      });

      // Reset form
      generateFormNumber();
      setFormData({
        voucher_number: '',
        voucher_date: new Date().toISOString().split('T')[0],
        from_source: '',
        receiving_location_id: headOfficeLocationId,
        storekeeper_signature: '',
        items: [
          {
            ledger_folio: '',
            quantity: 0,
            description: '',
            rate: 0,
            amount: 0,
            credit_to_head: '',
            credit_to_item: '',
          },
        ],
        status: 'draft',
        notes: '',
      });
    } catch (error) {
      console.error('Error submitting form:', error);
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to submit form. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  // Helper function to check if form is valid
  const isFormValid = () => {
    return (
      formData.receiving_location_id &&
      formData.from_source?.trim() &&
      formData.items.some((item) => item.description?.trim() && item.quantity > 0)
    );
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-4 print:p-0">
      <Card className="print:border-0 print:shadow-none">
        {/* Print-friendly version of header info */}
        <div className="hidden print:block">
          <div className="p-4 text-center border-b">
            <h2 className="text-sm font-semibold">QUALITY CONTROL COMPANY LTD</h2>
            <h2 className="text-sm font-semibold">(COCOBOD)</h2>
            <h1 className="text-lg font-bold mt-2">STORE RECEIPT VOUCHER</h1>
            <p className="text-xs font-semibold mt-2">Voucher No: {formData.voucher_number}</p>
            <p className="text-xs">Issue Date: {formData.voucher_date}</p>
          </div>

          <div className="p-4">
            <p className="text-xs mb-3">
              This ORIGINAL to be handed to the Officer from whom the Stores are received
            </p>

            <p className="text-sm font-semibold mb-2">
              CERTIFY that I have received into Store the following:-
            </p>

            <div className="grid grid-cols-2 gap-4 mb-4 text-xs">
              <div>
                <p className="font-semibold">From (Supplier):</p>
                <p>{formData.from_source || 'N/A'}</p>
              </div>
              <div>
                <p className="font-semibold">On a/c of (Location):</p>
                <p>
                  {locations.find(l => l.id === formData.receiving_location_id)?.name || 'N/A'}
                </p>
              </div>
            </div>

            {/* Items Table for print */}
            <table className="w-full border-collapse border border-gray-400 text-xs mb-4">
              <thead>
                <tr className="bg-gray-200">
                  <th className="border border-gray-400 p-1 text-left">Qty</th>
                  <th className="border border-gray-400 p-1 text-left">Description of Goods</th>
                  <th className="border border-gray-400 p-1 text-left">Rate (GHC)</th>
                  <th className="border border-gray-400 p-1 text-left">Amount (GHC)</th>
                  <th className="border border-gray-400 p-1 text-left">Head</th>
                  <th className="border border-gray-400 p-1 text-left">Item</th>
                </tr>
              </thead>
              <tbody>
                {formData.items.map((item, index) => (
                  item.description && item.quantity > 0 && (
                    <tr key={index}>
                      <td className="border border-gray-400 p-1">{item.quantity}</td>
                      <td className="border border-gray-400 p-1">{item.description}</td>
                      <td className="border border-gray-400 p-1">{item.rate}</td>
                      <td className="border border-gray-400 p-1">{item.amount}</td>
                      <td className="border border-gray-400 p-1">{item.credit_to_head}</td>
                      <td className="border border-gray-400 p-1">{item.credit_to_item}</td>
                    </tr>
                  )
                ))}
              </tbody>
            </table>

            <div className="text-right mb-8">
              <p className="font-semibold">Total: GHS {calculateTotal().toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
            </div>

            <div className="mt-8 pt-8 border-t">
              <p className="text-xs mb-6">20........&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Signature of Storekeeper............................................</p>
            </div>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 p-6 print:p-4">
          {/* Certification and header fields */}
          <div className="space-y-4">
            <p className="text-xs">
              This ORIGINAL to be handed to the Officer from whom the Stores are received
            </p>

            <p className="text-sm font-semibold">
              CERTIFY that I have received into Store the following:-
            </p>

            <div>
              <label className="block text-sm font-medium mb-1">From (Supplier) <span className="text-red-500">*</span></label>
              <Select
                value={formData.from_source}
                onValueChange={(val) =>
                  setFormData((prev) => ({ ...prev, from_source: val }))
                }
              >
                <SelectTrigger className={!formData.from_source ? 'border-red-300' : ''}>
                  <SelectValue placeholder="Select supplier" />
                </SelectTrigger>
                <SelectContent>
                  {suppliers.map((supplier) => (
                    <SelectItem key={supplier.id} value={supplier.name}>
                      {supplier.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!formData.from_source && (
                <p className="text-xs text-red-500 mt-1">Please select a supplier</p>
              )}
            </div>

            <div>
              <label className="block text-sm font-medium mb-1">
                Receiving Location <span className="text-red-500">*</span>
              </label>
              <Select
                value={formData.receiving_location_id ? formData.receiving_location_id.toString() : ''}
                onValueChange={(val) =>
                  setFormData((prev) => ({ ...prev, receiving_location_id: parseInt(val, 10) }))
                }
              >
                <SelectTrigger className={!formData.receiving_location_id ? 'border-red-300' : ''} disabled>
                  <SelectValue placeholder="Select receiving location" />
                </SelectTrigger>
                <SelectContent>
                  {locations.map((loc) => (
                    <SelectItem key={loc.id} value={loc.id.toString()}>
                      {loc.name}
                      {loc.type ? ` (${loc.type.replace(/_/g, ' ')})` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!formData.receiving_location_id && (
                <p className="text-xs text-red-500 mt-1">Please select a receiving location</p>
              )}
              <p className="text-xs text-gray-500 mt-1">Always set to Head Office-Nsawam Stores</p>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Voucher Date:</label>
                <Input
                  value={formData.voucher_date}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, voucher_date: e.target.value }))
                  }
                  type="date"
                />
              </div>
            </div>
          </div>

          {/* Items Table - Ledger Folio column hidden */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-gray-300 text-xs">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border border-gray-300 p-1 text-left">Qty</th>
                  <th className="border border-gray-300 p-1 text-left">Description of Goods</th>
                  <th className="border border-gray-300 p-1 text-left">Rate (GHC)</th>
                  <th className="border border-gray-300 p-1 text-left">Amount (GHC)</th>
                  <th className="border border-gray-300 p-1 text-left">Credit To<br/>Head&nbsp;&nbsp;Item</th>
                  <th className="border border-gray-300 p-1 text-center print:hidden">Action</th>
                </tr>
              </thead>
              <tbody>
                {formData.items.map((item, index) => (
                  <tr key={index}>
                    <td className="border border-gray-300 p-1">
                      <Input
                        type="number"
                        value={item.quantity}
                        onChange={(e) => handleItemChange(index, 'quantity', parseFloat(e.target.value))}
                        className="text-xs"
                        placeholder="0"
                      />
                    </td>
                    <td className="border border-gray-300 p-1">
                      <Textarea
                        value={item.description}
                        onChange={(e) => handleItemChange(index, 'description', e.target.value)}
                        className="text-xs min-h-10"
                        placeholder="Description"
                      />
                    </td>
                    <td className="border border-gray-300 p-1">
                      <Input
                        type="number"
                        value={item.rate}
                        onChange={(e) => handleItemChange(index, 'rate', parseFloat(e.target.value))}
                        className="text-xs"
                        placeholder="0.00"
                        step="0.01"
                      />
                    </td>
                    <td className="border border-gray-300 p-1">
                      <Input
                        type="number"
                        value={item.amount}
                        readOnly
                        className="text-xs bg-gray-50"
                        placeholder="0.00"
                        step="0.01"
                      />
                    </td>
                    <td className="border border-gray-300 p-1">
                      <div className="grid grid-cols-2 gap-1">
                        <Input
                          value={item.credit_to_head}
                          onChange={(e) =>
                            handleItemChange(index, 'credit_to_head', e.target.value)
                          }
                          className="text-xs"
                          placeholder="Head"
                        />
                        <Input
                          value={item.credit_to_item}
                          onChange={(e) =>
                            handleItemChange(index, 'credit_to_item', e.target.value)
                          }
                          className="text-xs"
                          placeholder="Item"
                        />
                      </div>
                    </td>
                    <td className="border border-gray-300 p-1 text-center print:hidden">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRemoveItem(index)}
                      >
                        <Trash2 className="w-3 h-3 text-red-500" />
                      </Button>
                    </td>
                  </tr>
                ))}
                <tr className="font-semibold bg-gray-50">
                  <td colSpan={3} className="border border-gray-300 p-2 text-right">Total:</td>
                  <td className="border border-gray-300 p-2">GHS {calculateTotal().toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td colSpan={2} className="border border-gray-300 p-2"></td>
                </tr>
              </tbody>
            </table>
          </div>

          <Button
            type="button"
            onClick={handleAddItem}
            variant="outline"
            className="w-full print:hidden"
          >
            <Plus className="w-4 h-4 mr-2" />
            Add Item
          </Button>

          {/* Notes */}
          <div className="p-3 bg-gray-50 text-xs border rounded">
            In case of returns to store the C.R.I.V.S.I.V. OR T.I.V. on which the stores were
            issued should be noted hereon.
          </div>

          {/* Officer Fields */}
          <div className="mt-8 pt-8 border-t">
            <p className="text-sm mb-6">20........&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;Signature of Storekeeper............................................</p>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 print:hidden">
            <Button
              type="submit"
              disabled={loading || !isFormValid()}
              className="flex-1 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Saving...' : 'Save as Draft'}
            </Button>
            <Button
              type="button"
              onClick={() => {
                if (!isFormValid()) {
                  toast({
                    title: 'Validation Error',
                    description: 'Please fill in all required fields',
                    variant: 'destructive',
                  });
                  return;
                }
                setFormData((prev) => ({ ...prev, status: 'submitted' }));
                handleSubmit({ preventDefault: () => {} } as React.FormEvent);
              }}
              disabled={loading}
              className="flex-1 bg-green-600 hover:bg-green-700"
            >
              {loading ? 'Submitting...' : 'Submit'}
            </Button>
            <Button
              type="button"
              onClick={handlePrint}
              variant="outline"
              className="flex-1"
            >
              <Printer className="w-4 h-4 mr-2" />
              Print
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
