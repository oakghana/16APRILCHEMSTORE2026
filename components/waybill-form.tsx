'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { createClient } from '@/lib/supabase/client';
import { Plus, Trash2, Printer, Download } from 'lucide-react';
import { generateWaybillPDF, downloadPDF } from '@/lib/pdf-generator';

interface WaybillItem {
  id?: string;
  quantity: number;
  description: string;
  remarks: string;
}

interface WaybillForm {
  id?: string;
  form_number: string;
  date_created: string;
  recipient: string;
  vehicle: string;
  dispatched_by: string;
  driver_name: string;
  received_by: string;
  transported_by: string;
  items: WaybillItem[];
  status: 'draft' | 'submitted' | 'approved' | 'rejected';
  created_by: string;
}

export function WaybillFormComponent() {
  const { toast } = useToast();
  const supabase = createClient();
  const [formData, setFormData] = useState<WaybillForm>({
    form_number: '',
    date_created: new Date().toISOString().split('T')[0],
    recipient: '',
    vehicle: '',
    dispatched_by: '',
    driver_name: '',
    received_by: '',
    transported_by: '',
    items: [{ quantity: 0, description: '', remarks: '' }],
    status: 'draft',
    created_by: '',
  });

  const [loading, setLoading] = useState(false);
  const [formNumber, setFormNumber] = useState('');

  useEffect(() => {
    generateFormNumber();
  }, []);

  const generateFormNumber = async () => {
    try {
      const { data } = await supabase
        .from('waybills')
        .select('id')
        .order('created_at', { ascending: false })
        .limit(1);

      const nextNumber = (data?.length ? parseInt(data[0].id) + 1 : 1)
        .toString()
        .padStart(7, '0');
      const num = `QC-${nextNumber}`;
      setFormNumber(num);
      setFormData((prev) => ({ ...prev, form_number: num }));
    } catch (error) {
      console.error('Error generating form number:', error);
      toast({
        title: 'Error',
        description: 'Failed to generate form number',
        variant: 'destructive',
      });
    }
  };

  const handleAddItem = () => {
    setFormData((prev) => ({
      ...prev,
      items: [...prev.items, { quantity: 0, description: '', remarks: '' }],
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
    newItems[index] = { ...newItems[index], [field]: value };
    setFormData((prev) => ({ ...prev, items: newItems }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);

    try {
      const stored = localStorage.getItem('qcc_user')
      const user = stored ? JSON.parse(stored) : null
      if (!user) throw new Error('User not found');

      const { data: insertedForm, error: formError } = await supabase
        .from('waybills')
        .insert({
          form_number: formData.form_number,
          date_created: formData.date_created,
          recipient: formData.recipient,
          vehicle: formData.vehicle,
          dispatched_by: formData.dispatched_by,
          driver_name: formData.driver_name,
          received_by: formData.received_by,
          transported_by: formData.transported_by,
          status: formData.status,
          created_by: user.user.id,
        })
        .select();

      if (formError) throw formError;

      if (formData.items.length > 0) {
        const itemsToInsert = formData.items.map((item) => ({
          waybill_id: insertedForm[0].id,
          quantity: item.quantity,
          description: item.description,
          remarks: item.remarks,
        }));

        const { error: itemsError } = await supabase
          .from('waybill_items')
          .insert(itemsToInsert);

        if (itemsError) throw itemsError;
      }

      toast({
        title: 'Success',
        description: `Way-Bill ${formData.form_number} ${formData.status === 'draft' ? 'saved' : 'submitted'} successfully!`,
      });

      generateFormNumber();
      setFormData({
        form_number: '',
        date_created: new Date().toISOString().split('T')[0],
        recipient: '',
        vehicle: '',
        dispatched_by: '',
        driver_name: '',
        received_by: '',
        transported_by: '',
        items: [{ quantity: 0, description: '', remarks: '' }],
        status: 'draft',
        created_by: user.user.id,
      });
    } catch (error) {
      console.error('Error submitting form:', error);
      toast({
        title: 'Error',
        description: 'Failed to submit form. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadWaybill = () => {
    try {
      const waybillData = {
        form_number: formData.form_number,
        date_created: formData.date_created,
        dispatched_by: formData.dispatched_by,
        driver_name: formData.driver_name,
        vehicle: formData.vehicle,
        recipient: formData.recipient,
        items: formData.items,
      };
      const pdf = generateWaybillPDF(waybillData);
      downloadPDF(pdf, `Waybill-${formData.form_number}.pdf`);
      toast({
        title: 'Success',
        description: `Waybill ${formData.form_number} downloaded successfully!`,
      });
    } catch (error) {
      console.error('PDF generation error:', error);
      toast({
        title: 'Error',
        description: 'Failed to generate waybill PDF',
        variant: 'destructive',
      });
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-4 print:p-0">
      <Card className="print:border-0 print:shadow-none">
        {/* Print Header */}
        <div className="p-6 border-b text-center print:p-4">
          <h2 className="text-sm font-semibold text-gray-600">QUALITY CONTROL DIVISION</h2>
          <h2 className="text-sm font-semibold text-gray-600">(COCOBOD)</h2>
          <h2 className="text-xs font-semibold text-gray-600">P.O. BOX M 54, Accra</h2>
          <h1 className="text-xl font-bold mt-2">WAY - BILL</h1>
          <p className="text-xs mt-1 text-gray-600">Form Number: {formNumber}</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 p-6 print:p-4">
          {/* Header Fields */}
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">To:</label>
              <Input
                value={formData.recipient}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, recipient: e.target.value }))
                }
                placeholder="Recipient name and address"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium mb-1">Date:</label>
                <Input
                  type="date"
                  value={formData.date_created}
                  onChange={(e) =>
                    setFormData((prev) => ({ ...prev, date_created: e.target.value }))
                  }
                  required
                />
              </div>
              <div>
                <label className="block text-sm font-medium mb-1">Vehicle:</label>
                <Input
                  value={formData.vehicle}
                  onChange={(e) => setFormData((prev) => ({ ...prev, vehicle: e.target.value }))}
                  placeholder="Vehicle registration"
                />
              </div>
            </div>

            <div className="p-3 bg-gray-50 text-sm border rounded">
              Please receive the following Items / Spares Per:
            </div>
          </div>

          {/* Items Table */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-gray-300 text-sm">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border border-gray-300 p-2 text-left">Quantity</th>
                  <th className="border border-gray-300 p-2 text-left">Description</th>
                  <th className="border border-gray-300 p-2 text-left">Remarks</th>
                  <th className="border border-gray-300 p-2 text-center print:hidden">Action</th>
                </tr>
              </thead>
              <tbody>
                {formData.items.map((item, index) => (
                  <tr key={index}>
                    <td className="border border-gray-300 p-2">
                      <Input
                        type="number"
                        value={item.quantity}
                        onChange={(e) => handleItemChange(index, 'quantity', e.target.value)}
                        className="text-xs"
                        placeholder="0"
                      />
                    </td>
                    <td className="border border-gray-300 p-2">
                      <Textarea
                        value={item.description}
                        onChange={(e) => handleItemChange(index, 'description', e.target.value)}
                        className="text-xs min-h-12"
                        placeholder="Item description"
                      />
                    </td>
                    <td className="border border-gray-300 p-2">
                      <Input
                        value={item.remarks}
                        onChange={(e) => handleItemChange(index, 'remarks', e.target.value)}
                        className="text-xs"
                        placeholder="Remarks"
                      />
                    </td>
                    <td className="border border-gray-300 p-2 text-center print:hidden">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRemoveItem(index)}
                      >
                        <Trash2 className="w-4 h-4 text-red-500" />
                      </Button>
                    </td>
                  </tr>
                ))}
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

          {/* Officer Fields */}
          <div className="grid grid-cols-2 gap-8 mt-8 pt-8 border-t space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">Dispatched by:</label>
              <Input
                value={formData.dispatched_by}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, dispatched_by: e.target.value }))
                }
                placeholder="Name"
                className="text-xs"
              />
              <p className="text-sm mt-4 mb-6">Received by................................................</p>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Driver's Name:</label>
              <Input
                value={formData.driver_name}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, driver_name: e.target.value }))
                }
                placeholder="Name"
                className="text-xs"
              />
              <p className="text-sm mt-4 mb-6">Transported by................................................</p>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-3 print:hidden">
            <Button
              type="submit"
              disabled={loading}
              className="flex-1 bg-blue-600 hover:bg-blue-700"
            >
              {loading ? 'Saving...' : 'Save as Draft'}
            </Button>
            <Button
              type="button"
              onClick={() => {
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
              onClick={handleDownloadWaybill}
              variant="outline"
              className="flex-1"
            >
              <Download className="w-4 h-4 mr-2" />
              Download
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
