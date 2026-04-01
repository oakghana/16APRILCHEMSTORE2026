'use client';

import React, { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { createClient } from '@/lib/supabase/client';
import { Eye, FileText, CheckCircle, Clock, XCircle, Download } from 'lucide-react';

interface FormRecord {
  id: string;
  form_number: string;
  form_type: 'material_return' | 'waybill' | 'receipt_voucher' | 'requisition';
  date_created: string;
  status: 'draft' | 'submitted' | 'approved' | 'rejected';
  created_by_name?: string;
  recipient?: string;
  from_location?: string;
}

const statusColors = {
  draft: 'bg-gray-100 text-gray-800',
  submitted: 'bg-blue-100 text-blue-800',
  approved: 'bg-green-100 text-green-800',
  rejected: 'bg-red-100 text-red-800',
};

const statusIcons = {
  draft: <Clock className="w-4 h-4" />,
  submitted: <FileText className="w-4 h-4" />,
  approved: <CheckCircle className="w-4 h-4" />,
  rejected: <XCircle className="w-4 h-4" />,
};

export function DigitalFormsDashboard() {
  const { toast } = useToast();
  const supabase = createClient();
  const [forms, setForms] = useState<FormRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [userRole, setUserRole] = useState<string>('');

  useEffect(() => {
    fetchUserAndForms();
  }, []);

  const fetchUserAndForms = async () => {
    try {
      setLoading(true);

      // Get current user from localStorage (custom auth)
      const stored = localStorage.getItem('qcc_user')
      const currentUser = stored ? JSON.parse(stored) : null
      if (!currentUser) {
        toast({
          title: 'Error',
          description: 'User not found',
          variant: 'destructive',
        });
        return;
      }

      // Get user role from qcc_users
      const { data: userData } = await supabase
        .from('qcc_users')
        .select('role_id, user_roles(name)')
        .eq('id', currentUser.id)
        .single();

      if (userData) {
        setUserRole(userData.role);
      }

      // Fetch all forms from different tables
      const [materialReturns, waybills, receipts, requisitions] = await Promise.all([
        supabase.from('material_returns').select('id, form_number, date_created, status, created_by').order('created_at', { ascending: false }),
        supabase.from('waybills').select('id, form_number, date_created, status, created_by').order('created_at', { ascending: false }),
        supabase.from('store_receipt_vouchers').select('id, form_number, date_created, status, created_by').order('created_at', { ascending: false }),
        supabase.from('stores_requisitions').select('id, form_number, date_created, status, created_by').order('created_at', { ascending: false }),
      ]);

      const allForms: FormRecord[] = [];

      // Process Material Returns
      if (materialReturns.data) {
        materialReturns.data.forEach((form) => {
          allForms.push({
            id: form.id,
            form_number: form.form_number,
            form_type: 'material_return',
            date_created: form.date_created,
            status: form.status,
            created_by_name: form.created_by,
          });
        });
      }

      // Process Waybills
      if (waybills.data) {
        waybills.data.forEach((form) => {
          allForms.push({
            id: form.id,
            form_number: form.form_number,
            form_type: 'waybill',
            date_created: form.date_created,
            status: form.status,
            created_by_name: form.created_by,
          });
        });
      }

      // Process Receipt Vouchers
      if (receipts.data) {
        receipts.data.forEach((form) => {
          allForms.push({
            id: form.id,
            form_number: form.form_number,
            form_type: 'receipt_voucher',
            date_created: form.date_created,
            status: form.status,
            created_by_name: form.created_by,
          });
        });
      }

      // Process Requisitions
      if (requisitions.data) {
        requisitions.data.forEach((form) => {
          allForms.push({
            id: form.id,
            form_number: form.form_number,
            form_type: 'requisition',
            date_created: form.date_created,
            status: form.status,
            created_by_name: form.created_by,
          });
        });
      }

      setForms(allForms.sort((a, b) => new Date(b.date_created).getTime() - new Date(a.date_created).getTime()));
    } catch (error) {
      console.error('Error fetching forms:', error);
      toast({
        title: 'Error',
        description: 'Failed to fetch forms',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const filteredForms = forms.filter((form) => {
    const typeMatch = filterType === 'all' || form.form_type === filterType;
    const statusMatch = filterStatus === 'all' || form.status === filterStatus;
    return typeMatch && statusMatch;
  });

  const getFormTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      material_return: 'Material Return',
      waybill: 'Way-Bill',
      receipt_voucher: 'Receipt Voucher',
      requisition: 'Requisition',
    };
    return labels[type] || type;
  };

  const canApprove = ['Store Keeper', 'Supervisor', 'Admin', 'Officer in Charge'].includes(userRole);
  const canEdit = userRole === 'Staff' || userRole === 'Admin';

  const handleDownloadForm = async (form: FormRecord) => {
    try {
      // Import PDF generator based on form type
      const { generateChemicalReceiptPDF, generateMaterialGoodsReturnPDF, generateWaybillPDF, generateRequisitionPDF } = await import('@/lib/pdf-generator')
      
      let pdf: any
      switch (form.form_type) {
        case 'receipt_voucher':
          pdf = generateChemicalReceiptPDF(form)
          break
        case 'material_return':
          pdf = generateMaterialGoodsReturnPDF(form)
          break
        case 'waybill':
          pdf = generateWaybillPDF(form)
          break
        case 'requisition':
          pdf = generateRequisitionPDF(form)
          break
        default:
          throw new Error('Unknown form type')
      }
      
      pdf.save(`${form.form_number}.pdf`)
      toast({
        title: 'Success',
        description: `${form.form_number} downloaded successfully`
      })
    } catch (error) {
      console.error('[v0] Download error:', error)
      toast({
        title: 'Error',
        description: 'Failed to download form',
        variant: 'destructive'
      })
    }
  }

  return (
    <div className="w-full space-y-6">
      <div className="flex justify-between items-center">
        <h2 className="text-2xl font-bold">Digital Forms Dashboard</h2>
        <Button onClick={fetchUserAndForms} variant="outline">
          Refresh
        </Button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <div>
          <label className="block text-sm font-medium mb-2">Form Type</label>
          <Select value={filterType} onValueChange={setFilterType}>
            <SelectTrigger>
              <SelectValue placeholder="All types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Types</SelectItem>
              <SelectItem value="material_return">Material Return</SelectItem>
              <SelectItem value="waybill">Way-Bill</SelectItem>
              <SelectItem value="receipt_voucher">Receipt Voucher</SelectItem>
              <SelectItem value="requisition">Requisition</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div>
          <label className="block text-sm font-medium mb-2">Status</label>
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger>
              <SelectValue placeholder="All status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="draft">Draft</SelectItem>
              <SelectItem value="submitted">Submitted</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="md:col-span-2">
          <div className="p-3 bg-blue-50 rounded border border-blue-200">
            <p className="text-sm font-medium text-blue-900">Your Role: {userRole || 'Loading...'}</p>
            <p className="text-xs text-blue-700 mt-1">
              {canApprove ? 'You can approve forms' : canEdit ? 'You can create and edit forms' : 'View only'}
            </p>
          </div>
        </div>
      </div>

      {/* Forms List */}
      {loading ? (
        <div className="text-center py-8">
          <p className="text-gray-500">Loading forms...</p>
        </div>
      ) : filteredForms.length === 0 ? (
        <Card>
          <CardContent className="py-8 text-center">
            <p className="text-gray-500">No forms found</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4">
          {filteredForms.map((form) => (
            <Card key={`${form.form_type}-${form.id}`} className="hover:shadow-lg transition-shadow">
              <CardContent className="p-6">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <FileText className="w-5 h-5 text-blue-600" />
                      <h3 className="font-semibold text-lg">{form.form_number}</h3>
                      <Badge className={statusColors[form.status as keyof typeof statusColors]}>
                        {form.status.charAt(0).toUpperCase() + form.status.slice(1)}
                      </Badge>
                    </div>
                    <p className="text-sm text-gray-600 mb-2">
                      {getFormTypeLabel(form.form_type)} · Created{' '}
                      {new Date(form.date_created).toLocaleDateString()}
                    </p>
                    {form.from_location && (
                      <p className="text-xs text-gray-500">From: {form.from_location}</p>
                    )}
                    {form.recipient && (
                      <p className="text-xs text-gray-500">To: {form.recipient}</p>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <Button variant="outline" size="sm" onClick={() => handleDownloadForm(form)}>
                      <Download className="w-4 h-4 mr-1" />
                      Download
                    </Button>
                    <Button variant="outline" size="sm">
                      <Eye className="w-4 h-4 mr-1" />
                      View
                    </Button>
                    {canEdit && form.status === 'draft' && (
                      <Button variant="outline" size="sm">
                        Edit
                      </Button>
                    )}
                    {canApprove && form.status === 'submitted' && (
                      <>
                        <Button
                          size="sm"
                          className="bg-green-600 hover:bg-green-700"
                          onClick={() =>
                            toast({
                              title: 'Success',
                              description: 'Form approved',
                            })
                          }
                        >
                          Approve
                        </Button>
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() =>
                            toast({
                              title: 'Form rejected',
                              description: 'Form has been rejected',
                            })
                          }
                        >
                          Reject
                        </Button>
                      </>
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-gray-600">Draft Forms</p>
            <p className="text-2xl font-bold">
              {forms.filter((f) => f.status === 'draft').length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-gray-600">Pending Review</p>
            <p className="text-2xl font-bold">
              {forms.filter((f) => f.status === 'submitted').length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-gray-600">Approved</p>
            <p className="text-2xl font-bold">
              {forms.filter((f) => f.status === 'approved').length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-sm text-gray-600">Rejected</p>
            <p className="text-2xl font-bold">
              {forms.filter((f) => f.status === 'rejected').length}
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
