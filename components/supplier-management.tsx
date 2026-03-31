"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { formatDateToDDMMYYYY } from "@/lib/date-formatter"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Edit, Trash2, Building2, Eye, Plus, RotateCcw } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { usePermissions } from "@/lib/permissions"
import { PermissionGuard } from "@/components/permission-guard"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

interface Supplier {
  id: number
  name: string
  email: string
  phone: string
  contact_person: string
  address: string
  active: boolean
  created_at: string
  updated_at: string
  deactivated_at?: string
}

interface SupplierManagementProps {
  searchTerm: string
}

export function SupplierManagement({ searchTerm }: SupplierManagementProps) {
  const { user, hasPermission } = usePermissions()
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [deactivatedSuppliers, setDeactivatedSuppliers] = useState<Supplier[]>([])
  const [loading, setLoading] = useState(true)
  const [deactivatedLoading, setDeactivatedLoading] = useState(false)
  const [editDialog, setEditDialog] = useState(false)
  const [viewDialog, setViewDialog] = useState(false)
  const [addDialog, setAddDialog] = useState(false)
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null)
  const [viewingSupplier, setViewingSupplier] = useState<Supplier | null>(null)
  const [activeTab, setActiveTab] = useState("active")
  const [supplierForm, setSupplierForm] = useState({
    name: "",
    email: "",
    phone: "",
    contact_person: "",
    address: "",
  })

  useEffect(() => {
    loadSuppliers()
  }, [searchTerm, user])

  useEffect(() => {
    if (activeTab === "deactivated") {
      loadDeactivatedSuppliers()
    }
  }, [activeTab, searchTerm])

  const loadSuppliers = async () => {
    if (!user) return
    try {
      setLoading(true)
      const supabase = createClient()
      let query = supabase.from("suppliers").select("*").eq("active", true).order("name")
      if (searchTerm) {
        query = query.or(`name.ilike.%${searchTerm}%,contact_person.ilike.%${searchTerm}%`)
      }
      const { data, error } = await query
      if (error) {
        toast.error("Failed to load suppliers. Please try again.")
        return
      }
      setSuppliers(data || [])
    } catch (error) {
      toast.error("Failed to load suppliers. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  const loadDeactivatedSuppliers = async () => {
    if (!user) return
    try {
      setDeactivatedLoading(true)
      const supabase = createClient()
      let query = supabase.from("suppliers").select("*").eq("active", false).order("name")
      if (searchTerm) {
        query = query.or(`name.ilike.%${searchTerm}%,contact_person.ilike.%${searchTerm}%`)
      }
      const { data, error } = await query
      if (error) {
        toast.error("Failed to load deactivated suppliers.")
        return
      }
      setDeactivatedSuppliers(data || [])
    } catch (error) {
      toast.error("Failed to load deactivated suppliers.")
    } finally {
      setDeactivatedLoading(false)
    }
  }

  const handleView = (supplier: Supplier) => {
    setViewingSupplier(supplier)
    setViewDialog(true)
  }

  const handleEdit = (supplier: Supplier) => {
    setEditingSupplier(supplier)
    setSupplierForm({
      name: supplier.name,
      email: supplier.email,
      phone: supplier.phone,
      contact_person: supplier.contact_person,
      address: supplier.address,
    })
    setEditDialog(true)
  }

  const handleAdd = () => {
    setSupplierForm({ name: "", email: "", phone: "", contact_person: "", address: "" })
    setAddDialog(true)
  }

  const handleSave = async (isEdit = false) => {
    try {
      const supabase = createClient()
      if (isEdit && editingSupplier) {
        const { error } = await supabase
          .from("suppliers")
          .update({ ...supplierForm, updated_at: new Date().toISOString() })
          .eq("id", editingSupplier.id)
        if (error) { toast.error("Failed to update supplier."); return }
        toast.success("Supplier updated successfully.")
        setEditDialog(false)
        setEditingSupplier(null)
      } else {
        const { error } = await supabase.from("suppliers").insert([{ ...supplierForm, active: true }])
        if (error) { toast.error("Failed to create supplier."); return }
        toast.success("Supplier created successfully.")
        setAddDialog(false)
      }
      loadSuppliers()
    } catch (error) {
      toast.error("Failed to save supplier.")
    }
  }

  const handleDeactivate = async (supplier: Supplier) => {
    if (!confirm("Are you sure you want to deactivate this supplier?")) return
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("suppliers")
        .update({ active: false, deactivated_at: new Date().toISOString() })
        .eq("id", supplier.id)
      if (error) { toast.error("Failed to deactivate supplier."); return }
      toast.success("Supplier deactivated successfully.")
      loadSuppliers()
    } catch (error) {
      toast.error("Failed to deactivate supplier.")
    }
  }

  const handleRestore = async (supplier: Supplier) => {
    if (!confirm(`Restore "${supplier.name}" and make it active again?`)) return
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("suppliers")
        .update({ active: true, deactivated_at: null, updated_at: new Date().toISOString() })
        .eq("id", supplier.id)
      if (error) { toast.error("Failed to restore supplier."); return }
      toast.success(`"${supplier.name}" has been restored successfully.`)
      loadDeactivatedSuppliers()
      loadSuppliers()
    } catch (error) {
      toast.error("Failed to restore supplier.")
    }
  }

  const SupplierTable = ({ data, isDeactivated = false }: { data: Supplier[]; isDeactivated?: boolean }) => (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Name</TableHead>
            <TableHead>Contact Person</TableHead>
            <TableHead>Email</TableHead>
            <TableHead>Phone</TableHead>
            <TableHead>Address</TableHead>
            {isDeactivated && <TableHead>Deactivated On</TableHead>}
            <TableHead className="text-right">Actions</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((supplier) => (
            <TableRow key={supplier.id}>
              <TableCell className="font-medium">{supplier.name}</TableCell>
              <TableCell>{supplier.contact_person}</TableCell>
              <TableCell>{supplier.email}</TableCell>
              <TableCell>{supplier.phone}</TableCell>
              <TableCell className="max-w-xs truncate">{supplier.address}</TableCell>
              {isDeactivated && (
                <TableCell className="text-sm text-muted-foreground">
                  {supplier.deactivated_at ? formatDateToDDMMYYYY(supplier.deactivated_at) : "—"}
                </TableCell>
              )}
              <TableCell className="text-right">
                <div className="flex items-center justify-end gap-2">
                  <Button variant="ghost" size="sm" onClick={() => handleView(supplier)}>
                    <Eye className="h-4 w-4" />
                  </Button>
                  {!isDeactivated && (
                    <>
                      <PermissionGuard module="suppliers" action="update">
                        <Button variant="ghost" size="sm" onClick={() => handleEdit(supplier)}>
                          <Edit className="h-4 w-4" />
                        </Button>
                      </PermissionGuard>
                      <PermissionGuard module="suppliers" action="delete">
                        <Button variant="ghost" size="sm" onClick={() => handleDeactivate(supplier)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </PermissionGuard>
                    </>
                  )}
                  {isDeactivated && (
                    <PermissionGuard module="suppliers" action="update">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleRestore(supplier)}
                        className="text-primary hover:text-primary"
                        title="Restore supplier"
                      >
                        <RotateCcw className="h-4 w-4" />
                      </Button>
                    </PermissionGuard>
                  )}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )

  return (
    <>
      <Card className="backdrop-blur-sm bg-background/95 border-border/50">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <Building2 className="h-5 w-5 text-primary" />
                Supplier Management
              </CardTitle>
              <CardDescription>Manage your chemical suppliers and their contact information</CardDescription>
            </div>
            <PermissionGuard module="suppliers" action="create">
              <Button onClick={handleAdd} className="gap-2 bg-primary hover:bg-primary/90">
                <Plus className="h-4 w-4" />
                Add Supplier
              </Button>
            </PermissionGuard>
          </div>
        </CardHeader>
        <CardContent>
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="mb-4">
              <TabsTrigger value="active">
                Active
                <Badge variant="secondary" className="ml-2 text-xs">{suppliers.length}</Badge>
              </TabsTrigger>
              <TabsTrigger value="deactivated">
                Deactivated
                {deactivatedSuppliers.length > 0 && (
                  <Badge variant="outline" className="ml-2 text-xs">{deactivatedSuppliers.length}</Badge>
                )}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="active">
              {loading ? (
                <div className="flex items-center justify-center py-8 text-muted-foreground">Loading suppliers...</div>
              ) : suppliers.length === 0 ? (
                <div className="text-center py-8">
                  <Building2 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-medium mb-2">No active suppliers found</h3>
                  <p className="text-muted-foreground">{searchTerm ? "No suppliers match your search." : "No active suppliers yet."}</p>
                </div>
              ) : (
                <SupplierTable data={suppliers} />
              )}
            </TabsContent>

            <TabsContent value="deactivated">
              {deactivatedLoading ? (
                <div className="flex items-center justify-center py-8 text-muted-foreground">Loading deactivated suppliers...</div>
              ) : deactivatedSuppliers.length === 0 ? (
                <div className="text-center py-8">
                  <Building2 className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-medium mb-2">No deactivated suppliers</h3>
                  <p className="text-muted-foreground">Deactivated suppliers will appear here and can be restored.</p>
                </div>
              ) : (
                <SupplierTable data={deactivatedSuppliers} isDeactivated />
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* View Dialog */}
      <Dialog open={viewDialog} onOpenChange={setViewDialog}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Supplier Details</DialogTitle>
            <DialogDescription>View supplier information and contact details.</DialogDescription>
          </DialogHeader>
          {viewingSupplier && (
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label className="font-medium">Supplier Name</Label>
                <p className="text-sm text-muted-foreground">{viewingSupplier.name}</p>
              </div>
              <div className="grid gap-2">
                <Label className="font-medium">Contact Person</Label>
                <p className="text-sm text-muted-foreground">{viewingSupplier.contact_person}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label className="font-medium">Email</Label>
                  <p className="text-sm text-muted-foreground">{viewingSupplier.email}</p>
                </div>
                <div className="grid gap-2">
                  <Label className="font-medium">Phone</Label>
                  <p className="text-sm text-muted-foreground">{viewingSupplier.phone}</p>
                </div>
              </div>
              <div className="grid gap-2">
                <Label className="font-medium">Address</Label>
                <p className="text-sm text-muted-foreground">{viewingSupplier.address}</p>
              </div>
              <div className="grid gap-2">
                <Label className="font-medium">Status</Label>
                <Badge variant={viewingSupplier.active ? "default" : "secondary"} className="w-fit">
                  {viewingSupplier.active ? "Active" : "Deactivated"}
                </Badge>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setViewDialog(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Add/Edit Dialog */}
      <Dialog
        open={addDialog || editDialog}
        onOpenChange={(open) => {
          if (!open) { setAddDialog(false); setEditDialog(false); setEditingSupplier(null) }
        }}
      >
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{editingSupplier ? "Edit Supplier" : "Add New Supplier"}</DialogTitle>
            <DialogDescription>
              {editingSupplier ? "Update the supplier information below." : "Enter the supplier information below."}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="supplier-name">Supplier Name</Label>
              <Input id="supplier-name" value={supplierForm.name} onChange={(e) => setSupplierForm({ ...supplierForm, name: e.target.value })} placeholder="Enter supplier name" />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="contact-person">Contact Person</Label>
              <Input id="contact-person" value={supplierForm.contact_person} onChange={(e) => setSupplierForm({ ...supplierForm, contact_person: e.target.value })} placeholder="Enter contact person name" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="supplier-email">Email</Label>
                <Input id="supplier-email" type="email" value={supplierForm.email} onChange={(e) => setSupplierForm({ ...supplierForm, email: e.target.value })} placeholder="Enter email address" />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="supplier-phone">Phone</Label>
                <Input id="supplier-phone" value={supplierForm.phone} onChange={(e) => setSupplierForm({ ...supplierForm, phone: e.target.value })} placeholder="Enter phone number" />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="supplier-address">Address</Label>
              <Textarea id="supplier-address" value={supplierForm.address} onChange={(e) => setSupplierForm({ ...supplierForm, address: e.target.value })} placeholder="Enter supplier address" rows={3} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setAddDialog(false); setEditDialog(false); setEditingSupplier(null) }}>Cancel</Button>
            <Button onClick={() => handleSave(!!editingSupplier)}>{editingSupplier ? "Save Changes" : "Add Supplier"}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
