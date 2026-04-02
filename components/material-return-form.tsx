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
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';
import { createClient } from '@/lib/supabase/client';
import { processStockTransaction, transferStock } from '@/lib/stock-transaction-processor';
import { useAuth } from '@/lib/auth';
import { Plus, Trash2, Printer, ClipboardList, CheckCircle2, Clock, XCircle, RefreshCw, Download, Edit2 } from 'lucide-react';
import { toast as sonnerToast } from 'sonner';

interface ReturnItem {
  id?: string;
  chemical_id?: number;
  chemical_name?: string;
  description: string;
  quantity: number;
  folio: string;
  remarks: string;
  reason: string;
  condition?: string;
  current_stock?: number;
  supplier_id?: number;
  supplier_name?: string;
  expiry_date?: string;
  receipt_id?: number;
  batch_number?: string;
  batch_inspection_status?: 'Pending' | 'In Progress' | 'Completed' | 'Rejected' | null;
}

interface Location {
  id: number;
  name: string;
  type: string;
}

interface ChemicalStock {
  id: number;
  chemical_id: number;
  chemical_name: string;
  current_stock: number;
  unit_type: string;
  location_id: number;
}

interface User {
  id: number;
  full_name: string;
  email: string;
  role_id: number;
}

interface MaterialReturnForm {
  id?: string;
  form_number: string;
  from_location_id: number | null;
  from_location_name: string;
  date_created: string;
  receiving_officer: string;
  receiving_officer_id: number | null;
  officer_in_charge: string;
  officer_in_charge_id: number | null;
  items: ReturnItem[];
  status: 'draft' | 'submitted' | 'pending_zonal' | 'pending_regional_manager' | 'approved' | 'rejected';
  created_by: string;
}

export function MaterialReturnFormComponent() {
  const { toast } = useToast();
  const { user } = useAuth();
  const supabase = createClient();
  
  const [formData, setFormData] = useState<MaterialReturnForm>({
    form_number: '',
    from_location_id: null,
    from_location_name: '',
    date_created: new Date().toISOString().split('T')[0],
    receiving_officer: '',
    receiving_officer_id: null,
    officer_in_charge: '',
    officer_in_charge_id: null,
    items: [{ description: '', quantity: 0, folio: '', remarks: '' }],
    status: 'draft',
    created_by: '',
  });

  const [loading, setLoading] = useState(false);
  const [formNumber, setFormNumber] = useState('');
  const [returnsList, setReturnsList] = useState<any[]>([]);
  const [activeTab, setActiveTab] = useState('list');
  const [locations, setLocations] = useState<Location[]>([]);
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [accountsHead, setAccountsHead] = useState<User | null>(null);
  const [locationChemicalStock, setLocationChemicalStock] = useState<ChemicalStock[]>([]);
  const [approvalDialogOpen, setApprovalDialogOpen] = useState(false);
  const [approvalRemarks, setApprovalRemarks] = useState('');
  const [approvalAction, setApprovalAction] = useState<'approve' | 'reject'>('approve');
  const [selectedReturn, setSelectedReturn] = useState<any>(null);

  const roleName = user?.user_roles?.name || '';
  const isZonalOfficer = roleName === 'Zonal Officer';
  const isRegionalManager = roleName === 'Regional Manager';
  const isHOStorKeeper = roleName === 'Head Office Central Stores Keeper';

  useEffect(() => {
    loadLocations();
    loadCurrentUser();
    generateFormNumber();
    loadReturns();
  }, []);

  const loadLocations = async () => {
    try {
      const { data, error } = await supabase
        .from('qcc_locations')
        .select('id, name, type')
        .eq('active', true)
        .order('name', { ascending: true });
      
      if (error) throw error;
      setLocations(data || []);
    } catch (error) {
      console.error('Error loading locations:', error);
      toast({ title: 'Error', description: 'Failed to load locations', variant: 'destructive' });
    }
  };

  const loadCurrentUser = async () => {
    try {
      const stored = localStorage.getItem('qcc_user');
      if (stored) {
        const user = JSON.parse(stored);
        const { data, error } = await supabase
          .from('qcc_users')
          .select('id, full_name, email, role_id')
          .eq('id', user.user.id)
          .single();
        
        if (error) throw error;
        if (data) {
          setCurrentUser(data);
          // Auto-populate receiving officer with current user
          setFormData((prev) => ({
            ...prev,
            receiving_officer: data.full_name,
            receiving_officer_id: data.id,
            created_by: data.full_name,
          }));
          // Load Accounts Head
          loadAccountsHead();
        }
      }
    } catch (error) {
      console.error('Error loading current user:', error);
    }
  };

  const loadAccountsHead = async () => {
    try {
      // Get the role_id for "Accounts Head" role
      const { data: roleData, error: roleError } = await supabase
        .from('user_roles')
        .select('id')
        .ilike('name', '%account%head%')
        .single();
      
      if (roleError && roleError.code !== 'PGRST116') throw roleError;
      
      const roleId = roleData?.id;
      
      // Get the first user with that role
      const { data: userData, error: userError } = await supabase
        .from('qcc_users')
        .select('id, full_name, email, role_id')
        .eq('role_id', roleId)
        .eq('status', 'active')
        .limit(1)
        .single();
      
      if (userError && userError.code !== 'PGRST116') throw userError;
      
      if (userData) {
        setAccountsHead(userData);
        setFormData((prev) => ({
          ...prev,
          officer_in_charge: userData.full_name,
          officer_in_charge_id: userData.id,
        }));
      }
    } catch (error) {
      console.error('Error loading Accounts Head:', error);
      // Fallback: set a default message if role not found
      setFormData((prev) => ({
        ...prev,
        officer_in_charge: 'Accounts Head (TBD)',
      }));
    }
  };

  const loadLocationChemicals = async (locationId: number) => {
    try {
      // Query chemical_stock table for the selected location
      const { data, error } = await supabase
        .from('chemical_stock')
        .select(`
          id,
          chemical_id,
          current_stock,
          location_id,
          chemicals (id, name)
        `)
        .eq('location_id', locationId)
        .gt('current_stock', 0)
        .order('chemicals.name', { ascending: true });

      if (error) throw error;

      // Transform data to flatten structure
      const transformedData = (data || []).map((stock: any) => ({
        id: stock.id,
        chemical_id: stock.chemical_id,
        chemical_name: stock.chemicals?.name || `Chemical #${stock.chemical_id}`,
        current_stock: stock.current_stock,
        unit_type: stock.unit_type || 'units',
        location_id: stock.location_id,
      }));

      setLocationChemicalStock(transformedData);
    } catch (error) {
      toast({ title: 'Error', description: 'Failed to load chemicals for location', variant: 'destructive' });
    }
  };

  const loadReturns = async () => {
    try {
      const { data, error } = await supabase
        .from('material_returns')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);
      if (error) throw error;
      setReturnsList(data || []);
    } catch (error) {
      console.error('Error loading material returns:', error);
    }
  };

  const handleProcessReturn = async (returnRecord: any) => {
    try {
      setLoading(true);
      const stored = localStorage.getItem('qcc_user');
      const user = stored ? JSON.parse(stored) : null;
      const { error } = await supabase
        .from('material_returns')
        .update({ status: 'processed', processed_by: user?.id, processed_at: new Date().toISOString() })
        .eq('id', returnRecord.id);
      if (error) throw error;
      toast({ title: 'Success', description: `Return ${returnRecord.return_number} has been processed.` });
      loadReturns();
    } catch (error: any) {
      toast({ title: 'Error', description: 'Failed to process return.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return <Badge className="bg-green-100 text-green-800 gap-1"><CheckCircle2 className="h-3 w-3" />Approved</Badge>;
      case 'submitted':
        return <Badge className="bg-blue-100 text-blue-800 gap-1"><Clock className="h-3 w-3" />Submitted</Badge>;
      case 'pending_zonal':
        return <Badge className="bg-yellow-100 text-yellow-800 gap-1"><Clock className="h-3 w-3" />Pending Zonal</Badge>;
      case 'pending_regional_manager':
        return <Badge className="bg-orange-100 text-orange-800 gap-1"><Clock className="h-3 w-3" />Pending Reg. Manager</Badge>;
      case 'zonal_approved':
        return <Badge className="bg-teal-100 text-teal-800 gap-1"><CheckCircle2 className="h-3 w-3" />Zonal Approved</Badge>;
      case 'processed':
        return <Badge className="bg-purple-100 text-purple-800 gap-1"><CheckCircle2 className="h-3 w-3" />Processed</Badge>;
      case 'rejected':
        return <Badge className="bg-red-100 text-red-800 gap-1"><XCircle className="h-3 w-3" />Rejected</Badge>;
      case 'draft':
        return <Badge variant="outline" className="gap-1"><Clock className="h-3 w-3" />Draft</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  const openApprovalDialog = (ret: any, action: 'approve' | 'reject') => {
    setSelectedReturn(ret);
    setApprovalAction(action);
    setApprovalRemarks('');
    setApprovalDialogOpen(true);
  };

  const handleApprovalAction = async () => {
    if (!selectedReturn) return;
    setLoading(true);
    try {
      const userId = user?.id;
      const approving = approvalAction === 'approve';

      // Determine next status
      let nextStatus: string;
      if (!approving) {
        nextStatus = 'rejected';
      } else if (selectedReturn.status === 'pending_zonal') {
        // Zonal Officer approves → goes to Regional Manager
        nextStatus = 'pending_regional_manager';
      } else if (selectedReturn.status === 'pending_regional_manager') {
        // Regional Manager approves → approved (RSK will receive/process)
        nextStatus = 'approved';
      } else if (selectedReturn.status === 'approved') {
        // HO Storekeeper processes (confirms receipt + transfers stock)
        nextStatus = 'processed';
      } else {
        nextStatus = approving ? 'approved' : 'rejected';
      }

      // Update the material_returns status
      const { error: updateError } = await supabase
        .from('material_returns')
        .update({ status: nextStatus, updated_at: new Date().toISOString() })
        .eq('id', selectedReturn.id);

      if (updateError) throw updateError;

      // Log in goods_return_approvals
      await supabase.from('goods_return_approvals').insert({
        return_request_id: selectedReturn.id,
        approver_id: userId,
        approver_role: roleName,
        status: approving ? 'approved' : 'rejected',
        comments: approvalRemarks || null,
        created_at: new Date().toISOString(),
      });

      // If final approval (approved → processed), transfer stock
      if (approving && (selectedReturn.status === 'approved' || nextStatus === 'processed')) {
        const { data: items } = await supabase
          .from('material_return_items')
          .select('chemical_id, quantity')
          .eq('return_id', selectedReturn.id);

        if (items && items.length > 0) {
          const headOffice = locations.find((l) => l.type === 'head_office' || l.name.toLowerCase().includes('head office'));
          if (headOffice) {
            for (const item of items) {
              await transferStock(
                item.chemical_id.toString(),
                selectedReturn.from_location_id.toString(),
                headOffice.id.toString(),
                item.quantity,
                userId,
                selectedReturn.id.toString()
              );
            }
          }
        }
      }

      const actionLabel = approving ? 'approved' : 'rejected';
      toast({
        title: 'Success',
        description: `Return ${selectedReturn.return_number} has been ${actionLabel}.`,
      });

      setApprovalDialogOpen(false);
      setSelectedReturn(null);
      loadReturns();
    } catch (error: any) {
      toast({ title: 'Error', description: error.message || 'Action failed.', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  };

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
      items: [...prev.items, { description: '', quantity: 0, folio: '', remarks: '', reason: '', condition: 'good', chemical_id: undefined, chemical_name: '' }],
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

  const handleChemicalSelect = (index: number, chemicalId: number) => {
    const selectedChemical = locationChemicalStock.find((c) => c.chemical_id === chemicalId);
    if (selectedChemical) {
      const newItems = [...formData.items];
      newItems[index] = {
        ...newItems[index],
        chemical_id: chemicalId,
        chemical_name: selectedChemical.chemical_name,
        current_stock: selectedChemical.current_stock,
      };
      setFormData((prev) => ({ ...prev, items: newItems }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    
    // Validation
    if (!formData.from_location_id) {
      toast({ title: 'Error', description: 'Please select a location', variant: 'destructive' });
      return;
    }
    if (formData.items.filter(i => i.chemical_id).length === 0) {
      toast({ title: 'Error', description: 'Please add at least one chemical item', variant: 'destructive' });
      return;
    }

    setLoading(true);

    try {
      const stored = localStorage.getItem('qcc_user')
      const user = stored ? JSON.parse(stored) : null
      if (!user) throw new Error('User not found');

      // Determine initial status based on submitter role and whether it's a draft
      let submitStatus: string = formData.status;
      if (formData.status !== 'draft') {
        const submitterRole = user?.user_roles?.name || '';
        if (submitterRole === 'District Officer') {
          submitStatus = 'pending_zonal';
        } else if (submitterRole === 'Regional Store Keeper') {
          submitStatus = 'pending_regional_manager';
        } else {
          submitStatus = 'submitted';
        }
      }

      // Insert main form
      const { data: insertedForm, error: formError } = await supabase
        .from('material_returns')
        .insert({
          return_number: formData.form_number,
          from_location_id: formData.from_location_id,
          return_date: formData.date_created,
          receiving_officer_id: formData.receiving_officer_id,
          officer_in_charge_id: formData.officer_in_charge_id,
          receiving_officer_signature: formData.receiving_officer,
          officer_in_charge_signature: formData.officer_in_charge,
          status: submitStatus,
          from_user_id: user.user.id,
          created_at: new Date().toISOString(),
        })
        .select();

      if (formError) throw formError;
      if (!insertedForm || insertedForm.length === 0) throw new Error('Failed to create material return');

      const returnId = insertedForm[0].id;

      // Insert items
      const validItems = formData.items.filter((item) => item.chemical_id);
      
      if (validItems.length > 0) {
        const itemsToInsert = validItems.map((item) => ({
          return_id: returnId,
          chemical_id: item.chemical_id,
          description: item.description || item.chemical_name,
          quantity: item.quantity,
          ledger_folio: item.folio,
          remarks: item.remarks,
          condition: item.condition || 'good',
          measurement_unit: 'units',
          created_at: new Date().toISOString(),
        }));

        const { error: itemsError } = await supabase
          .from('material_return_items')
          .insert(itemsToInsert);

        if (itemsError) throw itemsError;
      }

      // NOTE: Stock transfer happens only when the receiving storekeeper approves (not on submit)

      toast({
        title: 'Success',
        description: `Material Return ${formData.form_number} ${submitStatus === 'draft' ? 'saved as draft' : 'submitted for approval'} successfully!`,
      });

      // Reset form
      generateFormNumber();
      setFormData({
        form_number: '',
        from_location_id: null,
        from_location_name: '',
        date_created: new Date().toISOString().split('T')[0],
        receiving_officer: currentUser?.full_name || '',
        receiving_officer_id: currentUser?.id || null,
        officer_in_charge: accountsHead?.full_name || '',
        officer_in_charge_id: accountsHead?.id || null,
        items: [{ description: '', quantity: 0, folio: '', remarks: '', reason: '', condition: 'good', chemical_id: undefined, chemical_name: '' }],
        status: 'draft',
        created_by: currentUser?.full_name || '',
      });
      setLocationChemicalStock([]);
      setActiveTab('list');
      loadReturns();
    } catch (error) {
      console.error('[v0] Error submitting form:', error);
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to submit form. Please try again.',
        variant: 'destructive',
      });
    } finally {
      setLoading(false);
    }
  };

  const handleDownloadReturn = async (returnId: string, returnNumber: string) => {
    try {
      const { data: returnData, error: fetchError } = await supabase
        .from('material_returns')
        .select('*')
        .eq('id', returnId)
        .single();

      if (fetchError) throw fetchError;

      const { data: itemsData, error: itemsError } = await supabase
        .from('material_return_items')
        .select('*')
        .eq('return_id', returnId);

      if (itemsError) throw itemsError;

      // Create HTML for PDF
      const htmlContent = `
        <!DOCTYPE html>
        <html>
        <head>
          <style>
            body { font-family: Arial, sans-serif; padding: 20px; }
            .header { text-align: center; margin-bottom: 20px; }
            .header h2 { margin: 5px 0; font-size: 14px; }
            .header h1 { margin: 10px 0; font-size: 18px; font-weight: bold; }
            .info { margin-bottom: 20px; font-size: 12px; }
            .info p { margin: 5px 0; }
            table { width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 12px; }
            th, td { border: 1px solid #333; padding: 8px; text-align: left; }
            th { background-color: #f0f0f0; font-weight: bold; }
            .footer { margin-top: 40px; display: flex; justify-content: space-between; }
            .signature { margin-top: 40px; }
          </style>
        </head>
        <body>
          <div class="header">
            <h2>QUALITY CONTROL DIVISION</h2>
            <h2>(GHANA COCOA BOARD)</h2>
            <h1>MATERIAL RETURN BOOK</h1>
            <p style="font-size: 11px; color: #666;">Original</p>
          </div>
          
          <div class="info">
            <p><strong>Return Number:</strong> ${returnData.return_number}</p>
            <p><strong>Date:</strong> ${new Date(returnData.return_date).toLocaleDateString()}</p>
            <p><strong>From Location:</strong> ${returnData.from_location_id}</p>
            <p><strong>Receiving Officer:</strong> ${returnData.receiving_officer_signature || '—'}</p>
            <p><strong>Status:</strong> ${returnData.status}</p>
          </div>

          <table>
            <thead>
              <tr>
                <th>Chemical</th>
                <th>Quantity</th>
                <th>Condition</th>
                <th>Remarks</th>
              </tr>
            </thead>
            <tbody>
              ${itemsData.map((item: any) => `
                <tr>
                  <td>${item.description || '—'}</td>
                  <td>${item.quantity}</td>
                  <td>${item.condition || '—'}</td>
                  <td>${item.remarks || '—'}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>

          <div class="footer">
            <div class="signature">
              <p><strong>Receiving Officer:</strong></p>
              <p>Signature: ________________________</p>
              <p>Date: ________________________</p>
            </div>
            <div class="signature">
              <p><strong>Officer in Charge:</strong></p>
              <p>Signature: ________________________</p>
              <p>Date: ________________________</p>
            </div>
          </div>
        </body>
        </html>
      `;

      // Create and download PDF
      const printWindow = window.open('', '', 'height=600,width=800');
      if (printWindow) {
        printWindow.document.write(htmlContent);
        printWindow.document.close();
        printWindow.print();
      }

      sonnerToast.success(`Downloaded Material Return ${returnNumber}`)
    } catch (error) {
      sonnerToast.error('Failed to download return document')
    }
  };

  const handleEditReturn = (ret: any) => {
    // Pre-fill form with existing data
    setFormData({
      id: ret.id,
      form_number: ret.return_number,
      from_location_id: ret.from_location_id,
      from_location_name: '',
      date_created: ret.return_date ? ret.return_date.split('T')[0] : '',
      receiving_officer: ret.receiving_officer_signature || '',
      receiving_officer_id: ret.receiving_officer_id,
      officer_in_charge: ret.officer_in_charge_signature || '',
      officer_in_charge_id: ret.officer_in_charge_id,
      items: [],
      status: ret.status,
      created_by: '',
    });
    
    // Load items for this return
    loadReturnItems(ret.id);
    setActiveTab('new');
    sonnerToast.info(`Editing Material Return ${ret.return_number}`)
  };

  const handlePrint = () => {
    window.print();
  };

  const loadReturnItems = async (returnId: string) => {
    try {
      const { data, error } = await supabase
        .from('material_return_items')
        .select('*')
        .eq('return_id', returnId);

      if (error) throw error;

      const items = data.map((item: any) => ({
        id: item.id,
        chemical_id: item.chemical_id,
        description: item.description,
        quantity: item.quantity,
        folio: item.ledger_folio || '',
        remarks: item.remarks || '',
        condition: item.condition || 'good',
        reason: '',
      }));

      setFormData((prev) => ({ ...prev, items: items.length > 0 ? items : [{ description: '', quantity: 0, folio: '', remarks: '', reason: '', condition: 'good' }] }));
    } catch (error) {
      console.error('[v0] Error loading return items:', error);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto p-4 print:p-0">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="print:hidden mb-4">
        <TabsList>
          <TabsTrigger value="list">
            <ClipboardList className="h-4 w-4 mr-2" />
            Returns List
          </TabsTrigger>
          <TabsTrigger value="new">
            <Plus className="h-4 w-4 mr-2" />
            New Return
          </TabsTrigger>
        </TabsList>

        <TabsContent value="list" className="mt-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold">Material Returns</h3>
            <Button variant="outline" size="sm" onClick={loadReturns} disabled={loading}>
              <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
          <ScrollArea className="h-[500px]">
            {returnsList.length === 0 ? (
              <Card>
                <CardContent className="p-8 text-center">
                  <ClipboardList className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No material returns found</p>
                </CardContent>
              </Card>
            ) : (
              returnsList.map((ret) => {
                const canProcess = ret.status === 'approved' && isHOStorKeeper;
                const canApproveZonal = ret.status === 'pending_zonal' && isZonalOfficer;
                const canApproveRegional = ret.status === 'pending_regional_manager' && isRegionalManager;
                const isEditable = !['approved', 'processed', 'rejected'].includes(ret.status);
                return (
                  <Card
                    key={ret.id}
                    className={`mb-3 transition-shadow ${canProcess ? 'border-green-300 shadow-sm hover:shadow-md' : canApproveZonal || canApproveRegional ? 'border-yellow-300 shadow-sm' : ''}`}
                  >
                    <CardContent className="p-4">
                      <div className="flex items-start justify-between gap-4">
                        <div className="flex-1">
                          <div className="flex items-center gap-2 mb-1">
                            <span className="font-semibold text-sm">{ret.return_number}</span>
                            {getStatusBadge(ret.status)}
                          </div>
                          <div className="text-sm text-muted-foreground space-y-0.5">
                            <p>From Location ID: {ret.from_location_id || '—'}</p>
                            <p>Date: {ret.return_date ? new Date(ret.return_date).toLocaleDateString() : '—'}</p>
                            {ret.receiving_officer_signature && <p>Receiving Officer: {ret.receiving_officer_signature}</p>}
                          </div>
                        </div>
                        <div className="flex flex-wrap gap-2 shrink-0 justify-end">
                          {/* Edit Button */}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleEditReturn(ret)}
                            disabled={loading || !isEditable}
                            title={!isEditable ? 'Cannot edit this return' : 'Edit this return'}
                          >
                            <Edit2 className="h-4 w-4 mr-1" />
                            Edit
                          </Button>
                          
                          {/* Download Button */}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => handleDownloadReturn(ret.id, ret.return_number)}
                            disabled={loading}
                            title="Download as PDF"
                          >
                            <Download className="h-4 w-4 mr-1" />
                            Download
                          </Button>
                          
                          {/* Approval Buttons for Zonal Officer */}
                          {canApproveZonal && (
                            <>
                              <Button
                                size="sm"
                                className="bg-green-600 hover:bg-green-700 gap-1"
                                onClick={() => openApprovalDialog(ret, 'approve')}
                                disabled={loading}
                              >
                                <CheckCircle2 className="h-4 w-4" />
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-red-300 text-red-600 hover:bg-red-50 gap-1"
                                onClick={() => openApprovalDialog(ret, 'reject')}
                                disabled={loading}
                              >
                                <XCircle className="h-4 w-4" />
                                Reject
                              </Button>
                            </>
                          )}

                          {/* Approval Buttons for Regional Manager */}
                          {canApproveRegional && (
                            <>
                              <Button
                                size="sm"
                                className="bg-green-600 hover:bg-green-700 gap-1"
                                onClick={() => openApprovalDialog(ret, 'approve')}
                                disabled={loading}
                              >
                                <CheckCircle2 className="h-4 w-4" />
                                Approve
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-red-300 text-red-600 hover:bg-red-50 gap-1"
                                onClick={() => openApprovalDialog(ret, 'reject')}
                                disabled={loading}
                              >
                                <XCircle className="h-4 w-4" />
                                Reject
                              </Button>
                            </>
                          )}

                          {/* Process Button for HO Storekeeper — triggers stock transfer */}
                          {canProcess && (
                            <Button
                              size="sm"
                              className="bg-green-600 hover:bg-green-700 gap-1"
                              onClick={() => openApprovalDialog(ret, 'approve')}
                              disabled={loading}
                            >
                              <CheckCircle2 className="h-4 w-4" />
                              Confirm Receipt
                            </Button>
                          )}
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })
            )}
          </ScrollArea>
        </TabsContent>

        <TabsContent value="new" className="mt-0">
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
              <label className="block text-sm font-medium mb-1">From Location: *</label>
              <Select 
                value={formData.from_location_id?.toString() || ''} 
                onValueChange={(value) => {
                  const locationId = parseInt(value);
                  const location = locations.find(l => l.id === locationId);
                  setFormData((prev) => ({ 
                    ...prev, 
                    from_location_id: locationId,
                    from_location_name: location?.name || ''
                  }))
                  loadLocationChemicals(locationId);
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select location" />
                </SelectTrigger>
                <SelectContent>
                  {locations.map((location) => (
                    <SelectItem key={location.id} value={location.id.toString()}>
                      {location.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <label className="block text-sm font-medium mb-1">Return Date: *</label>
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
                  <th className="border border-gray-300 p-2 text-left">Chemical</th>
                  <th className="border border-gray-300 p-2 text-left">Supplier</th>
                  <th className="border border-gray-300 p-2 text-left">Expiry Date</th>
                  <th className="border border-gray-300 p-2 text-left">Qty (Current Stock)</th>
                  <th className="border border-gray-300 p-2 text-left">Return Qty</th>
                  <th className="border border-gray-300 p-2 text-left">Condition</th>
                  <th className="border border-gray-300 p-2 text-left">Reason for Return</th>
                  <th className="border border-gray-300 p-2 text-left">Remarks</th>
                  <th className="border border-gray-300 p-2 text-left">Inspection Status</th>
                  <th className="border border-gray-300 p-2 text-center print:hidden">Action</th>
                </tr>
              </thead>
              <tbody>
                {formData.items.map((item, index) => (
                  <tr key={index}>
                    {/* Chemical Dropdown */}
                    <td className="border border-gray-300 p-2">
                      {!formData.from_location_id ? (
                        <span className="text-xs text-gray-500 italic">Select location first</span>
                      ) : (
                        <Select 
                          value={item.chemical_id?.toString() || ''} 
                          onValueChange={(value) => handleChemicalSelect(index, parseInt(value))}
                        >
                          <SelectTrigger className="text-xs">
                            <SelectValue placeholder="Select chemical" />
                          </SelectTrigger>
                          <SelectContent>
                            {locationChemicalStock.length === 0 ? (
                              <SelectItem value="" disabled>
                                No chemicals in stock
                              </SelectItem>
                            ) : (
                              locationChemicalStock.map((chemical) => (
                                <SelectItem key={chemical.chemical_id} value={chemical.chemical_id.toString()}>
                                  {chemical.chemical_name} ({chemical.current_stock} {chemical.unit_type})
                                </SelectItem>
                              ))
                            )}
                          </SelectContent>
                        </Select>
                      )}
                    </td>
                    {/* Supplier Name */}
                    <td className="border border-gray-300 p-2">
                      <Input
                        type="text"
                        value={item.supplier_name || ''}
                        onChange={(e) => handleItemChange(index, 'supplier_name', e.target.value)}
                        className="text-xs"
                        placeholder="Supplier name"
                      />
                    </td>
                    {/* Expiry Date */}
                    <td className="border border-gray-300 p-2">
                      <Input
                        type="date"
                        value={item.expiry_date || ''}
                        onChange={(e) => handleItemChange(index, 'expiry_date', e.target.value)}
                        className="text-xs"
                        placeholder="DD/MM/YYYY"
                      />
                    </td>
                    {/* Current Stock */}
                    <td className="border border-gray-300 p-2">
                      <Input
                        type="number"
                        value={item.current_stock || 0}
                        disabled
                        className="text-xs bg-gray-50"
                      />
                    </td>
                    {/* Return Quantity */}
                    <td className="border border-gray-300 p-2">
                      <Input
                        type="number"
                        value={item.quantity}
                        onChange={(e) => handleItemChange(index, 'quantity', parseInt(e.target.value) || 0)}
                        className="text-xs"
                        placeholder="0"
                      />
                    </td>
                    {/* Condition */}
                    <td className="border border-gray-300 p-2">
                      <Select 
                        value={item.condition || 'good'} 
                        onValueChange={(value) => handleItemChange(index, 'condition', value)}
                      >
                        <SelectTrigger className="text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="good">Good</SelectItem>
                          <SelectItem value="damaged">Damaged</SelectItem>
                          <SelectItem value="expired">Expired</SelectItem>
                          <SelectItem value="contaminated">Contaminated</SelectItem>
                          <SelectItem value="other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    </td>
                    {/* Reason for Return */}
                    <td className="border border-gray-300 p-2">
                      <Select 
                        value={item.reason} 
                        onValueChange={(value) => handleItemChange(index, 'reason', value)}
                      >
                        <SelectTrigger className="text-xs">
                          <SelectValue placeholder="Select reason" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="quality-issue">Quality Issue</SelectItem>
                          <SelectItem value="excess-stock">Excess Stock</SelectItem>
                          <SelectItem value="not-used">Not Used</SelectItem>
                          <SelectItem value="damage">Damage in Transit</SelectItem>
                          <SelectItem value="expiry">Approaching Expiry</SelectItem>
                          <SelectItem value="storage-issue">Storage Issue</SelectItem>
                          <SelectItem value="other">Other</SelectItem>
                        </SelectContent>
                      </Select>
                    </td>
                    {/* Remarks */}
                    <td className="border border-gray-300 p-2">
                      <Input
                        value={item.remarks}
                        onChange={(e) => handleItemChange(index, 'remarks', e.target.value)}
                        className="text-xs"
                        placeholder="Additional details"
                      />
                    </td>
                    {/* Batch Inspection Status */}
                    <td className="border border-gray-300 p-2">
                      <div className="flex items-center gap-1">
                        <span className={`text-xs px-2 py-1 rounded font-medium ${
                          item.batch_inspection_status === 'Completed' 
                            ? 'bg-green-100 text-green-900'
                            : item.batch_inspection_status === 'In Progress'
                            ? 'bg-blue-100 text-blue-900'
                            : 'bg-gray-100 text-gray-900'
                        }`}>
                          {item.batch_inspection_status || 'Pending'}
                        </span>
                        {item.batch_number && formData.from_location_id === 1 && (
                          <a 
                            href={`/batch-inspection?batch=${item.batch_number}`} 
                            className="text-xs text-blue-600 hover:underline"
                            title="Initiate batch inspection"
                          >
                            →
                          </a>
                        )}
                      </div>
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
              <p className="text-sm mb-2">Receiving Officer: <span className="font-semibold">{formData.receiving_officer}</span></p>
              <p className="text-sm mb-8">Signature....................................................</p>
              <p className="text-xs text-gray-600">Date..................................20........</p>
            </div>
            <div>
              <p className="text-sm mb-2">Officer in Charge: <span className="font-semibold">{formData.officer_in_charge}</span></p>
              <p className="text-sm mb-8">Signature....................................................</p>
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
        </TabsContent>
      </Tabs>

      {/* Approval / Rejection Dialog */}
      <Dialog open={approvalDialogOpen} onOpenChange={setApprovalDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {approvalAction === 'approve'
                ? selectedReturn?.status === 'approved'
                  ? 'Confirm Receipt'
                  : 'Approve Material Return'
                : 'Reject Material Return'}
            </DialogTitle>
            <DialogDescription>
              {selectedReturn?.return_number} — {approvalAction === 'approve'
                ? selectedReturn?.status === 'approved'
                  ? 'Confirm receipt and transfer stock to this location.'
                  : 'Approve this material return to proceed to the next stage.'
                : 'Reject this material return and notify the submitter.'}
            </DialogDescription>
          </DialogHeader>

          <div className="py-2">
            <Label htmlFor="approval-remarks" className="text-sm font-medium">
              Remarks {approvalAction === 'reject' && <span className="text-red-500">*</span>}
            </Label>
            <Textarea
              id="approval-remarks"
              className="mt-1"
              placeholder={approvalAction === 'approve' ? 'Optional remarks...' : 'Reason for rejection (required)'}
              value={approvalRemarks}
              onChange={(e) => setApprovalRemarks(e.target.value)}
              rows={3}
            />
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setApprovalDialogOpen(false)} disabled={loading}>
              Cancel
            </Button>
            <Button
              onClick={handleApprovalAction}
              disabled={loading || (approvalAction === 'reject' && !approvalRemarks.trim())}
              className={approvalAction === 'approve' ? 'bg-green-600 hover:bg-green-700' : 'bg-red-600 hover:bg-red-700'}
            >
              {loading ? 'Processing...' : approvalAction === 'approve' ? 'Confirm Approval' : 'Confirm Rejection'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
