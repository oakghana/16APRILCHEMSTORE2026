'use client';

import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card } from '@/components/ui/card';
import { useToast } from '@/hooks/use-toast';
import { createClient } from '@/lib/supabase/client';
import { Plus, Trash2, Printer } from 'lucide-react';

interface RequisitionItem {
  id?: string;
  item_number: number;
  stock_on_hand: string;
  quantity_required_words: string;
  quantity_required_figures: number;
  works_order_number: string;
  description: string;
}

interface StoresRequisitionForm {
  id?: string;
  form_number: string;
  date_created: string;
  to_storekeeper: string;
  department: string;
  requesting_officer_name: string;
  requesting_officer_rank: string;
  items: RequisitionItem[];
  status: 'draft' | 'submitted' | 'approved' | 'rejected';
  created_by: string;
}

export function StoresRequisitionFormComponent() {
  const { toast } = useToast();
  const supabase = createClient();
  const [formData, setFormData] = useState<StoresRequisitionForm>({
    form_number: '',
    date_created: new Date().toISOString().split('T')[0],
    to_storekeeper: '',
    department: '',
    requesting_officer_name: '',
    requesting_officer_rank: '',
    items: [
      {
        item_number: 1,
        stock_on_hand: '',
        quantity_required_words: '',
        quantity_required_figures: 0,
        works_order_number: '',
        description: '',
      },
    ],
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
        .from('stores_requisitions')
        .select('id')
        .order('created_at', { ascending: false })
        .limit(1);

      const nextNumber = (data?.length ? parseInt(data[0].id) + 1 : 1)
        .toString()
        .padStart(6, '0');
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
    const newItemNumber = Math.max(...formData.items.map((i) => i.item_number), 0) + 1;
    setFormData((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          item_number: newItemNumber,
          stock_on_hand: '',
          quantity_required_words: '',
          quantity_required_figures: 0,
          works_order_number: '',
          description: '',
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
        .from('stores_requisitions')
        .insert({
          form_number: formData.form_number,
          date_created: formData.date_created,
          to_storekeeper: formData.to_storekeeper,
          department: formData.department,
          requesting_officer_name: formData.requesting_officer_name,
          requesting_officer_rank: formData.requesting_officer_rank,
          status: formData.status,
          created_by: user.user.id,
        })
        .select();

      if (formError) throw formError;

      if (formData.items.length > 0) {
        const itemsToInsert = formData.items.map((item) => ({
          stores_requisition_id: insertedForm[0].id,
          item_number: item.item_number,
          stock_on_hand: item.stock_on_hand,
          quantity_required_words: item.quantity_required_words,
          quantity_required_figures: item.quantity_required_figures,
          works_order_number: item.works_order_number,
          description: item.description,
        }));

        const { error: itemsError } = await supabase
          .from('stores_requisition_items')
          .insert(itemsToInsert);

        if (itemsError) throw itemsError;
      }

      toast({
        title: 'Success',
        description: `Stores Requisition ${formData.form_number} ${formData.status === 'draft' ? 'saved' : 'submitted'} successfully!`,
      });

      generateFormNumber();
      setFormData({
        form_number: '',
        date_created: new Date().toISOString().split('T')[0],
        to_storekeeper: '',
        department: '',
        requesting_officer_name: '',
        requesting_officer_rank: '',
        items: [
          {
            item_number: 1,
            stock_on_hand: '',
            quantity_required_words: '',
            quantity_required_figures: 0,
            works_order_number: '',
            description: '',
          },
        ],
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
          <h2 className="text-sm font-semibold text-gray-600">QUALITY CONTROL DIVISION (COCOBOD)</h2>
          <h1 className="text-xl font-bold mt-2">REQUISITION</h1>
          <p className="text-xs mt-1 text-gray-600">STORES REQUISITION No. 36</p>
          <p className="text-xs font-semibold text-gray-600">Form Number: {formNumber}</p>
          <p className="text-xs text-gray-600 mt-2">ORIGINAL</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 p-6 print:p-4">
          {/* Header Fields */}
          <div className="space-y-4">
            <div>
              <label className="block text-sm font-medium mb-1">TO THE STOREKEEPER:</label>
              <Input
                value={formData.to_storekeeper}
                onChange={(e) =>
                  setFormData((prev) => ({ ...prev, to_storekeeper: e.target.value }))
                }
                placeholder="Storekeeper name"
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
                <label className="block text-sm font-medium mb-1">Please issue to DEPT:</label>
                <Input
                  value={formData.department}
                  onChange={(e) => setFormData((prev) => ({ ...prev, department: e.target.value }))}
                  placeholder="Department"
                />
              </div>
            </div>

            <p className="text-sm font-semibold pt-2">
              Stock on Hand&nbsp;&nbsp;&nbsp;QUANTITY REQUIRED&nbsp;&nbsp;&nbsp;Works Order No.
            </p>
          </div>

          {/* Items Table */}
          <div className="overflow-x-auto">
            <table className="w-full border-collapse border border-gray-300 text-xs">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border border-gray-300 p-1 text-left">Item<br/>No.</th>
                  <th className="border border-gray-300 p-1 text-left">Stock on<br/>Hand</th>
                  <th className="border border-gray-300 p-1 text-left">QUANTITY REQUIRED<br/><div className="flex gap-1"><span className="flex-1">Words</span><span className="flex-1">Figures</span></div></th>
                  <th className="border border-gray-300 p-1 text-left">Works<br/>Order No.</th>
                  <th className="border border-gray-300 p-1 text-left">Description</th>
                  <th className="border border-gray-300 p-1 text-center print:hidden">Action</th>
                </tr>
              </thead>
              <tbody>
                {formData.items.map((item, index) => (
                  <tr key={index}>
                    <td className="border border-gray-300 p-1">
                      <Input
                        type="number"
                        value={item.item_number}
                        disabled
                        className="text-xs bg-gray-50"
                      />
                    </td>
                    <td className="border border-gray-300 p-1">
                      <Input
                        value={item.stock_on_hand}
                        onChange={(e) => handleItemChange(index, 'stock_on_hand', e.target.value)}
                        className="text-xs"
                        placeholder="Stock"
                      />
                    </td>
                    <td className="border border-gray-300 p-1">
                      <div className="grid grid-cols-2 gap-1">
                        <Input
                          value={item.quantity_required_words}
                          onChange={(e) =>
                            handleItemChange(index, 'quantity_required_words', e.target.value)
                          }
                          className="text-xs"
                          placeholder="Words"
                        />
                        <Input
                          type="number"
                          value={item.quantity_required_figures}
                          onChange={(e) =>
                            handleItemChange(index, 'quantity_required_figures', parseFloat(e.target.value))
                          }
                          className="text-xs"
                          placeholder="Figures"
                        />
                      </div>
                    </td>
                    <td className="border border-gray-300 p-1">
                      <Input
                        value={item.works_order_number}
                        onChange={(e) =>
                          handleItemChange(index, 'works_order_number', e.target.value)
                        }
                        className="text-xs"
                        placeholder="WO#"
                      />
                    </td>
                    <td className="border border-gray-300 p-1">
                      <Textarea
                        value={item.description}
                        onChange={(e) => handleItemChange(index, 'description', e.target.value)}
                        className="text-xs min-h-10"
                        placeholder="Item description"
                      />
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
            The above stores are required for immediate use/another store
          </div>

          {/* Officer Fields */}
          <div className="mt-8 pt-8 border-t space-y-4">
            <p className="text-sm">
              Name of Officer.....................................................
            </p>
            <div className="grid grid-cols-2 gap-8">
              <div>
                <p className="text-sm">
                  Signature and Rank of Officer.........................................
                </p>
              </div>
              <div>
                <p className="text-xs text-gray-600">Stores Form No. 6</p>
              </div>
            </div>
            <p className="text-xs text-gray-600">
              The original copy of this requisition must be presented when stores are required whichever
              does not apply. The officer signing the requisition should strike out whichever does not
              apply.
            </p>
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
