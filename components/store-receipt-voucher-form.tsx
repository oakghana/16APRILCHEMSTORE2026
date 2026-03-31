'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatCurrency } from '@/lib/utils/currency';
import { useToast } from '@/hooks/use-toast';
import { createClient } from '@/lib/supabase/client';
import { Plus, Trash2, Printer, ClipboardCheck, AlertCircle, CheckCircle2 } from 'lucide-react';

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
      { ledger_folio: '', quantity: 0, description: '', rate: 0, amount: 0, credit_to_head: '', credit_to_item: '' },
    ],
    status: 'draft',
    notes: '',
  });

  const [loading, setLoading] = useState(false);
  const [inspectionLoading, setInspectionLoading] = useState(false);
  const [formNumber, setFormNumber] = useState('');
  const [locations, setLocations] = useState<Location[]>([]);
  const [headOfficeLocationId, setHeadOfficeLocationId] = useState<number | null>(null);
  const [savedVoucherId, setSavedVoucherId] = useState<number | null>(null);
  const [inspectionStatus, setInspectionStatus] = useState<string | null>(null);

  useEffect(() => {
    generateFormNumber();
    fetchAllLocations();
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

      // Default to Head Office; fallback to first location
      const headOffice = data.find(
        (l) => l.type === 'Head Office' || l.name.toLowerCase().includes('head office')
      );
      const defaultLocation = headOffice || data[0];
      setHeadOfficeLocationId(defaultLocation.id);
      setFormData((prev) => ({ ...prev, receiving_location_id: defaultLocation.id }));
    } catch (error) {
      console.error('Error fetching locations:', error);
    }
  };

  const generateFormNumber = async () => {
    try {
      const today = new Date().toISOString().split('T')[0].replace(/-/g, '');
      const { data } = await supabase
        .from('store_receipt_vouchers')
        .select('voucher_number')
        .ilike('voucher_number', `AV${today}%`)
        .order('created_at', { ascending: false })
        .limit(1);

      const nextSeq = data?.length ? parseInt(data[0].voucher_number.slice(-4)) + 1 : 1;
      const num = `AV-${today}-${nextSeq.toString().padStart(4, '0')}`;
      setFormNumber(num);
      setFormData((prev) => ({ ...prev, voucher_number: num }));
    } catch {
      const fallback = `AV-${Date.now()}`;
      setFormNumber(fallback);
      setFormData((prev) => ({ ...prev, voucher_number: fallback }));
    }
  };

  const handleAddItem = () => {
    setFormData((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        { ledger_folio: '', quantity: 0, description: '', rate: 0, amount: 0, credit_to_head: '', credit_to_item: '' },
      ],
    }));
  };

  const handleRemoveItem = (index: number) => {
    setFormData((prev) => ({ ...prev, items: prev.items.filter((_, i) => i !== index) }));
  };

  const handleItemChange = (index: number, field: string, value: string | number) => {
    const newItems = [...formData.items];
    const updatedItem = { ...newItems[index], [field]: value };
    if (field === 'rate' || field === 'quantity') {
      updatedItem.amount = (updatedItem.quantity || 0) * (updatedItem.rate || 0);
    }
    newItems[index] = updatedItem;
    setFormData((prev) => ({ ...prev, items: newItems }));
  };

  const calculateTotal = () => formData.items.reduce((sum, item) => sum + (item.amount || 0), 0);

  const isFormValid = () =>
    !!formData.receiving_location_id &&
    !!formData.from_source?.trim() &&
    formData.items.some((item) => item.description?.trim() && item.quantity > 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      if (!formData.receiving_location_id) {
        toast({ title: 'Error', description: 'Please select a receiving location.', variant: 'destructive' });
        return;
      }
      if (!formData.from_source?.trim()) {
        toast({ title: 'Error', description: 'Please enter the supplier / source name.', variant: 'destructive' });
        return;
      }

      const validItems = formData.items.filter((item) => item.description?.trim() && item.quantity > 0);
      if (validItems.length === 0) {
        toast({ title: 'Error', description: 'Add at least one item with a description and quantity.', variant: 'destructive' });
        return;
      }

      const stored = localStorage.getItem('qcc_user');
      const user = stored ? JSON.parse(stored) : null;
      if (!user) throw new Error('User session not found. Please log in again.');

      const totalCedis = calculateTotal();

      const { data: insertedForm, error: formError } = await supabase
        .from('store_receipt_vouchers')
        .insert({
          voucher_number: formData.voucher_number,
          voucher_date: formData.voucher_date,
          from_source: formData.from_source,
          storekeeper_signature: formData.storekeeper_signature || null,
          storekeeper_id: user.id,
          location_id: formData.receiving_location_id,
          status: formData.status,
          notes: formData.notes || null,
          total_amount_cedis: totalCedis,
          total_amount_pesewas: Math.round(totalCedis * 100),
          inspection_status: 'not_inspected',
        })
        .select('id');

      if (formError) throw new Error(`Failed to save receipt: ${formError.message}`);
      if (!insertedForm || insertedForm.length === 0) throw new Error('Failed to retrieve saved receipt ID.');

      const voucherId = insertedForm[0].id;
      setSavedVoucherId(voucherId);
      setInspectionStatus('not_inspected');

      // Insert line items
      const { error: itemsError } = await supabase
        .from('store_receipt_voucher_items')
        .insert(
          validItems.map((item) => ({
            voucher_id: voucherId,
            ledger_folio: item.ledger_folio || null,
            chemical_id: null,
            quantity: item.quantity,
            description: item.description,
            rate: item.rate || 0,
            amount_cedis: item.amount || 0,
            amount_pesewas: Math.round((item.amount || 0) * 100),
            credit_to_head: item.credit_to_head || null,
            credit_to_item: item.credit_to_item || null,
          }))
        );

      if (itemsError) throw new Error(`Failed to save items: ${itemsError.message}`);

      // Update stock for matched chemicals (best-effort)
      let stockUpdatedCount = 0;
      for (const item of validItems) {
        try {
          const { data: chemical } = await supabase
            .from('chemicals')
            .select('id')
            .ilike('name', `%${item.description}%`)
            .maybeSingle();
          if (!chemical) continue;

          const { data: existingStock } = await supabase
            .from('chemical_stock')
            .select('id, current_stock')
            .eq('chemical_id', chemical.id)
            .eq('location_id', formData.receiving_location_id)
            .maybeSingle();

          if (existingStock) {
            await supabase
              .from('chemical_stock')
              .update({ current_stock: existingStock.current_stock + item.quantity })
              .eq('id', existingStock.id);
          } else {
            await supabase.from('chemical_stock').insert({
              chemical_id: chemical.id,
              location_id: formData.receiving_location_id,
              current_stock: item.quantity,
              minimum_stock: 0,
              maximum_stock: 10000,
            });
          }
          stockUpdatedCount++;
        } catch {
          // Non-critical
        }
      }

      // Notify using correct schema: user_id (uuid), type (text), message (text), read (bool)
      try {
        await supabase.from('notifications').insert({
          user_id: user.id,
          type: 'receipt_saved',
          message: `Store Receipt Voucher ${formData.voucher_number} saved.${stockUpdatedCount > 0 ? ` Stock updated for ${stockUpdatedCount} item(s).` : ''}`,
          read: false,
        });
      } catch {
        // Non-critical
      }

      toast({
        title: 'Receipt Saved',
        description: `Voucher ${formData.voucher_number} saved. Use "Start Inspection" to notify the Head Office inspection team.`,
      });

      // Reset form, preserve default location
      generateFormNumber();
      setFormData({
        voucher_number: '',
        voucher_date: new Date().toISOString().split('T')[0],
        from_source: '',
        receiving_location_id: headOfficeLocationId,
        storekeeper_signature: '',
        items: [{ ledger_folio: '', quantity: 0, description: '', rate: 0, amount: 0, credit_to_head: '', credit_to_item: '' }],
        status: 'draft',
        notes: '',
      });
    } catch (error) {
      toast({
        title: 'Save Failed',
        description: error instanceof Error ? error.message : 'Unexpected error. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleStartInspection = async () => {
    if (!savedVoucherId) {
      toast({ title: 'Save First', description: 'Save the receipt voucher before requesting an inspection.', variant: 'destructive' });
      return;
    }

    setInspectionLoading(true);
    try {
      const stored = localStorage.getItem('qcc_user');
      const user = stored ? JSON.parse(stored) : null;
      if (!user) throw new Error('User session not found.');

      const { data: inspReq, error: inspReqError } = await supabase
        .from('inspection_requests')
        .insert({
          initiated_by: user.id,
          location_id: formData.receiving_location_id,
          scheduled_date: new Date().toISOString().split('T')[0],
          status: 'pending',
          notes: `Inspection requested for Store Receipt Voucher #${formData.voucher_number || savedVoucherId}`,
        })
        .select('id')
        .single();

      if (inspReqError) throw new Error(`Failed to create inspection request: ${inspReqError.message}`);

      await supabase
        .from('store_receipt_vouchers')
        .update({ inspection_status: 'pending', inspection_request_id: inspReq.id })
        .eq('id', savedVoucherId);

      setInspectionStatus('pending');

      try {
        await supabase.from('notifications').insert({
          user_id: user.id,
          type: 'inspection_requested',
          message: `Inspection requested for Receipt Voucher ${formData.voucher_number || `#${savedVoucherId}`}. The Head Office inspection team has been notified.`,
          read: false,
        });
      } catch { /* Non-critical */ }

      toast({
        title: 'Inspection Requested',
        description: 'The Head Office inspection team has been notified to inspect this chemical receipt.',
      });
    } catch (error) {
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to start inspection.',
        variant: 'destructive',
      });
    } finally {
      setInspectionLoading(false);
    }
  };

  const getInspectionBadge = () => {
    if (inspectionStatus === 'pending')
      return (
        <Badge variant="outline" className="bg-yellow-50 text-yellow-800 border-yellow-300">
          <AlertCircle className="w-3 h-3 mr-1" />Inspection Pending
        </Badge>
      );
    if (inspectionStatus === 'completed' || inspectionStatus === 'approved')
      return (
        <Badge variant="outline" className="bg-green-50 text-green-800 border-green-300">
          <CheckCircle2 className="w-3 h-3 mr-1" />Inspected
        </Badge>
      );
    return (
      <Badge variant="outline" className="bg-gray-100 text-gray-600 border-gray-300">
        <AlertCircle className="w-3 h-3 mr-1" />Not Yet Inspected
      </Badge>
    );
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-4 print:p-0">
      <Card className="print:border-0 print:shadow-none">
        {/* Header */}
        <div className="p-6 border-b text-center print:p-4">
          <p className="text-sm font-semibold text-gray-700">QUALITY CONTROL COMPANY LTD (COCOBOD)</p>
          <h1 className="text-xl font-bold mt-1">STORE RECEIPT VOUCHER</h1>
          <p className="text-xs text-gray-500 mt-1">Form Number: {formNumber}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 p-6 print:p-4">
          <p className="text-xs text-gray-500">
            This ORIGINAL to be handed to the Officer from whom the Stores are received.
          </p>

          {/* Inspection Status Banner — shown after first save */}
          {savedVoucherId && (
            <div className="flex items-center justify-between rounded-lg border p-3 bg-gray-50">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-4 h-4 text-gray-500 shrink-0" />
                <span className="text-sm font-medium">Head Office Inspection:</span>
                {getInspectionBadge()}
              </div>
              {inspectionStatus === 'not_inspected' && (
                <Button
                  type="button"
                  size="sm"
                  onClick={handleStartInspection}
                  disabled={inspectionLoading}
                  className="bg-blue-600 hover:bg-blue-700 text-white shrink-0"
                >
                  <ClipboardCheck className="w-4 h-4 mr-1" />
                  {inspectionLoading ? 'Requesting...' : 'Start Inspection'}
                </Button>
              )}
            </div>
          )}

          {/* From / Receiving Location */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">
                From (Supplier / Source) <span className="text-red-500">*</span>
              </label>
              <Input
                value={formData.from_source}
                onChange={(e) => setFormData((prev) => ({ ...prev, from_source: e.target.value }))}
                placeholder="Supplier or source name"
                required
              />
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
                <SelectTrigger className={!formData.receiving_location_id ? 'border-red-300' : ''}>
                  <SelectValue placeholder="Select receiving location" />
                </SelectTrigger>
                <SelectContent>
                  {locations.map((loc) => (
                    <SelectItem key={loc.id} value={loc.id.toString()}>
                      {loc.name}{loc.type ? ` — ${loc.type.replace(/_/g, ' ')}` : ''}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {!formData.receiving_location_id && (
                <p className="text-xs text-red-500 mt-1">Please select a receiving location</p>
              )}
            </div>
          </div>

          {/* Receipt Date / Batch fields */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">Receipt Date</label>
              <Input
                value={formData.voucher_date}
                onChange={(e) => setFormData((prev) => ({ ...prev, voucher_date: e.target.value }))}
                type="date"
              />
            </div>
          </div>

          {/* Items Table */}
          <div>
            <p className="text-sm font-semibold mb-2">
              I CERTIFY THAT I HAVE RECEIVED INTO STORE THE FOLLOWING:
            </p>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-gray-300 text-xs">
                <thead>
                  <tr className="bg-gray-100">
                    <th className="border border-gray-300 p-2 text-left">Ledger Folio</th>
                    <th className="border border-gray-300 p-2 text-left">Quantity</th>
                    <th className="border border-gray-300 p-2 text-left">Description of Goods</th>
                    <th className="border border-gray-300 p-2 text-left">Unit</th>
                    <th className="border border-gray-300 p-2 text-left">Rate (GH¢)</th>
                    <th className="border border-gray-300 p-2 text-left">Amt ¢</th>
                    <th className="border border-gray-300 p-2 text-left">Credit To Head</th>
                    <th className="border border-gray-300 p-2 text-left">Item</th>
                    <th className="border border-gray-300 p-2 text-center print:hidden">P</th>
                  </tr>
                </thead>
                <tbody>
                  {formData.items.map((item, index) => (
                    <tr key={index}>
                      <td className="border border-gray-300 p-1">
                        <Input
                          value={item.ledger_folio}
                          onChange={(e) => handleItemChange(index, 'ledger_folio', e.target.value)}
                          className="h-7 text-xs"
                          placeholder="folio"
                        />
                      </td>
                      <td className="border border-gray-300 p-1">
                        <Input
                          type="number"
                          value={item.quantity || ''}
                          onChange={(e) => handleItemChange(index, 'quantity', parseFloat(e.target.value) || 0)}
                          className="h-7 text-xs w-16"
                          placeholder="0"
                          min={0}
                        />
                      </td>
                      <td className="border border-gray-300 p-1 min-w-[160px]">
                        <Input
                          value={item.description}
                          onChange={(e) => handleItemChange(index, 'description', e.target.value)}
                          className="h-7 text-xs"
                          placeholder="Chemical / description"
                        />
                      </td>
                      <td className="border border-gray-300 p-1 text-xs text-gray-500 text-center">unit</td>
                      <td className="border border-gray-300 p-1">
                        <Input
                          type="number"
                          value={item.rate || ''}
                          onChange={(e) => handleItemChange(index, 'rate', parseFloat(e.target.value) || 0)}
                          className="h-7 text-xs w-20"
                          placeholder="0.00"
                          step="0.01"
                          min={0}
                        />
                      </td>
                      <td className="border border-gray-300 p-1">
                        <Input
                          type="number"
                          value={item.amount.toFixed(2)}
                          readOnly
                          className="h-7 text-xs bg-gray-50 w-24"
                        />
                      </td>
                      <td className="border border-gray-300 p-1">
                        <Input
                          value={item.credit_to_head}
                          onChange={(e) => handleItemChange(index, 'credit_to_head', e.target.value)}
                          className="h-7 text-xs"
                          placeholder="Head"
                        />
                      </td>
                      <td className="border border-gray-300 p-1">
                        <Input
                          value={item.credit_to_item}
                          onChange={(e) => handleItemChange(index, 'credit_to_item', e.target.value)}
                          className="h-7 text-xs"
                          placeholder="Item"
                        />
                      </td>
                      <td className="border border-gray-300 p-1 text-center print:hidden">
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 w-7 p-0"
                          onClick={() => handleRemoveItem(index)}
                          disabled={formData.items.length === 1}
                        >
                          <Trash2 className="w-3 h-3 text-red-500" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                  <tr className="font-semibold bg-gray-50">
                    <td colSpan={5} className="border border-gray-300 p-2 text-right text-xs">Total</td>
                    <td className="border border-gray-300 p-2 text-sm font-bold">
                      {formatCurrency(calculateTotal(), false)}
                    </td>
                    <td colSpan={3} className="border border-gray-300 p-2" />
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <Button
            type="button"
            onClick={handleAddItem}
            variant="outline"
            size="sm"
            className="print:hidden"
          >
            <Plus className="w-4 h-4 mr-1" />
            Add row
          </Button>

          {/* Storekeeper Signature */}
          <div className="pt-4 border-t grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
            <div>
              <label className="block text-sm font-medium mb-1">Signature of Storekeeper</label>
              <Input
                value={formData.storekeeper_signature}
                onChange={(e) => setFormData((prev) => ({ ...prev, storekeeper_signature: e.target.value }))}
                placeholder="Name &amp; signature"
              />
            </div>
            <div className="text-right">
              <p className="text-base font-semibold">Total: GH¢ {calculateTotal().toFixed(2)}</p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 flex-wrap print:hidden pt-2">
            <Button
              type="submit"
              disabled={loading || !isFormValid()}
              className="flex-1 min-w-[160px] bg-green-700 hover:bg-green-800 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {loading ? 'Saving...' : 'Save Receipt Voucher'}
            </Button>
            <Button
              type="button"
              onClick={() => window.print()}
              variant="outline"
              className="min-w-[100px]"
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
