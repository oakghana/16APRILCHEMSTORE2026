'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { createClient } from '@/lib/supabase/client';
import { Plus, Trash2, Printer } from 'lucide-react';

interface ReturnItem {
  id?: string;
  description: string;
  quantity: number;
  folio: string;
  remarks: string;
}

interface MaterialReturnForm {
  id?: string;
  form_number: string;
  from_location: string;
  date_created: string;
  receiving_officer: string;
  officer_in_charge: string;
  items: ReturnItem[];
  status: 'draft' | 'submitted' | 'approved' | 'rejected';
  created_by: string;
}

export function MaterialReturnFormComponent() {
  const { toast } = useToast();
  const supabase = createClient();
  const [formData, setFormData] = useState<MaterialReturnForm>({
    form_number: '',
    from_location: '',
    date_created: new Date().toISOString().split('T')[0],
    receiving_officer: '',
    officer_in_charge: '',
    items: [{ description: '', quantity: 0, folio: '', remarks: '' }],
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
        .from('material_returns')
        .select('id')
        .order('created_at', { ascending: false })
        .limit(1);

      const nextNumber = (data?.length ? parseInt(data[0].id) + 1 : 1)
        .toString()
        .padStart(6, '0');
      const num = `MRB-${nextNumber}`;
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
      items: [...prev.items, { description: '', quantity: 0, folio: '', remarks: '' }],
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

      // Insert main form
      const { data: insertedForm, error: formError } = await supabase
        .from('material_returns')
        .insert({
          form_number: formData.form_number,
          from_location: formData.from_location,
          date_created: formData.date_created,
          receiving_officer: formData.receiving_officer,
          officer_in_charge: formData.officer_in_charge,
          status: formData.status,
          created_by: user.user.id,
        })
        .select();

      if (formError) throw formError;

      // Insert items
      if (formData.items.length > 0) {
        const itemsToInsert = formData.items.map((item) => ({
          material_return_id: insertedForm[0].id,
          description: item.description,
          quantity: item.quantity,
          folio: item.folio,
          remarks: item.remarks,
        }));

        const { error: itemsError } = await supabase
          .from('material_return_items')
          .insert(itemsToInsert);

        if (itemsError) throw itemsError;
      }

      toast({
        title: 'Success',
        description: `Material Return Form ${formData.form_number} ${formData.status === 'draft' ? 'saved' : 'submitted'} successfully!`,
      });

      // Reset form
      generateFormNumber();
      setFormData({
        form_number: '',
        from_location: '',
        date_created: new Date().toISOString().split('T')[0],
        receiving_officer: '',
        officer_in_charge: '',
        items: [{ description: '', quantity: 0, folio: '', remarks: '' }],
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

  return (
    <div className="w-full max-w-4xl mx-auto p-4 print:p-0">
      <Card className="print:border-0 print:shadow-none">
        {/* Print Header */}
        <div className="p-6 border-b text-center print:p-4">
          <h2 className="text-sm font-semibold text-gray-600">QUALITY CONTROL DIVISION</h2>
          <h2 className="text-sm font-semibold text-gray-600">(GHANA COCOA BOARD)</h2>
          <h1 className="text-xl font-bold mt-2">MATERIAL RETURN BOOK</h1>
          <p className="text-xs mt-1 text-gray-600">Original</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 p-6 print:p-4">
          {/* Form Number */}
          <div className="text-center mb-4">
            <p className="text-xs font-semibold text-gray-700">Form Number: {formNumber}</p>
          </div>

          {/* Header Fields */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium mb-1">From Location:</label>
              <Input
                value={formData.from_location}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, from_location: e.target.value }))
                }
                placeholder="Enter location"
                required
              />
            </div>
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
          </div>

          {/* Certification Text */}
          <div className="p-3 bg-gray-50 text-sm border rounded">
            I CERTIFY that I have returned into Store the following:-
          </div>

          {/* Items Table */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-gray-300 text-sm">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border border-gray-300 p-2 text-left">Date</th>
                  <th className="border border-gray-300 p-2 text-left">Quantity</th>
                  <th className="border border-gray-300 p-2 text-left">Description of Goods</th>
                  <th className="border border-gray-300 p-2 text-left">Folio</th>
                  <th className="border border-gray-300 p-2 text-left">Remarks</th>
                  <th className="border border-gray-300 p-2 text-center print:hidden">Action</th>
                </tr>
              </thead>
              <tbody>
                {formData.items.map((item, index) => (
                  <tr key={index}>
                    <td className="border border-gray-300 p-2">
                      <Input
                        type="date"
                        value={item.folio}
                        onChange={(e) => handleItemChange(index, 'folio', e.target.value)}
                        className="text-xs"
                      />
                    </td>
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
                        placeholder="Description"
                      />
                    </td>
                    <td className="border border-gray-300 p-2">
                      <Input
                        value={item.folio}
                        onChange={(e) => handleItemChange(index, 'folio', e.target.value)}
                        className="text-xs"
                        placeholder="Folio"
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

          {/* Add Item Button */}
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
          <div className="grid grid-cols-2 gap-8 mt-8 pt-8 border-t">
            <div>
              <p className="text-sm mb-8">Receiving Officer................................................</p>
              <p className="text-xs text-gray-600">Date..................................20........</p>
            </div>
            <div>
              <p className="text-sm mb-8">Officer in Charge................................................</p>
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
