"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { SortableTable, type SortableColumn } from "@/components/sortable-table"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from "@/components/ui/dialog"
import { Switch } from "@/components/ui/switch"
import { toast } from "sonner"
import { Plus, Search, Pencil, Trash2, Building2, RefreshCw, Users } from "lucide-react"
import { ScrollArea } from "@/components/ui/scroll-area"

interface Department {
  id: number
  name: string
  description: string | null
  is_active: boolean
  created_at: string
  user_count?: number
}

export function DepartmentManagement() {
  const [departments, setDepartments] = useState<Department[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [showAddDialog, setShowAddDialog] = useState(false)
  const [showEditDialog, setShowEditDialog] = useState(false)
  const [selectedDepartment, setSelectedDepartment] = useState<Department | null>(null)
  const [formData, setFormData] = useState({ name: "", description: "", is_active: true })
  const [submitting, setSubmitting] = useState(false)

  const supabase = createClient()

  const fetchDepartments = async () => {
    setLoading(true)
    try {
      // Fetch departments
      const { data: depts, error: deptError } = await supabase
        .from("departments")
        .select("*")
        .order("name", { ascending: true })

      if (deptError) {
        // If table doesn't exist, show helpful message
        if (deptError.code === "42P01") {
          toast.error("Departments table not found. Please run the setup script.")
          setDepartments([])
          return
        }
        throw deptError
      }

      // Get user counts per department
      const { data: userCounts, error: userError } = await supabase
        .from("qcc_users")
        .select("department")
        .not("department", "is", null)

      if (!userError && userCounts) {
        const countMap: Record<string, number> = {}
        userCounts.forEach((u: any) => {
          const dept = u.department?.toUpperCase()
          if (dept) {
            countMap[dept] = (countMap[dept] || 0) + 1
          }
        })

        const deptsWithCounts = (depts || []).map((d: Department) => ({
          ...d,
          user_count: countMap[d.name.toUpperCase()] || 0
        }))
        setDepartments(deptsWithCounts)
      } else {
        setDepartments(depts || [])
      }
    } catch (error) {
      console.error("Error fetching departments:", error)
      toast.error("Failed to load departments")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDepartments()
  }, [])

  const handleAddDepartment = async () => {
    if (!formData.name.trim()) {
      toast.error("Department name is required")
      return
    }

    setSubmitting(true)
    try {
      // Generate code from name: first 3 letters uppercase
      const code = formData.name.trim().substring(0, 3).toUpperCase()
      
      // Insert required fields
      const insertData: Record<string, unknown> = {
        name: formData.name.trim().toUpperCase(),
        code: code,
        is_active: formData.is_active,
      }
      
      // Only add description if provided
      if (formData.description.trim()) {
        insertData.description = formData.description.trim()
      }

      console.log("[v0] Inserting department:", insertData)

      const { data, error } = await supabase
        .from("departments")
        .insert(insertData)
        .select()

      console.log("[v0] Department insert result:", { data, error })

      if (error) {
        console.error("[v0] Department insert error:", error)
        if (error.code === "23505") {
          toast.error("A department with this name already exists")
        } else if (error.code === "42501") {
          toast.error("Permission denied. Please contact admin.")
        } else if (error.code === "23502") {
          toast.error(`Missing required field: ${error.message}`)
        } else {
          toast.error(`Failed to add department: ${error.message}`)
        }
        return
      }

      toast.success("Department added successfully")
      setShowAddDialog(false)
      setFormData({ name: "", description: "", is_active: true })
      fetchDepartments()
    } catch (error: any) {
      console.error("[v0] Error adding department:", error)
      toast.error(error?.message || "Failed to add department")
    } finally {
      setSubmitting(false)
    }
  }

  const handleEditDepartment = async () => {
    if (!selectedDepartment || !formData.name.trim()) return

    setSubmitting(true)
    try {
      const { error } = await supabase
        .from("departments")
        .update({
          name: formData.name.trim().toUpperCase(),
          description: formData.description.trim() || null,
          is_active: formData.is_active
        })
        .eq("id", selectedDepartment.id)

      if (error) throw error

      toast.success("Department updated successfully")
      setShowEditDialog(false)
      setSelectedDepartment(null)
      setFormData({ name: "", description: "", is_active: true })
      fetchDepartments()
    } catch (error) {
      console.error("Error updating department:", error)
      toast.error("Failed to update department")
    } finally {
      setSubmitting(false)
    }
  }

  const handleDeleteDepartment = async (dept: Department) => {
    if (dept.user_count && dept.user_count > 0) {
      toast.error(`Cannot delete department with ${dept.user_count} assigned users`)
      return
    }

    if (!confirm(`Are you sure you want to delete "${dept.name}"?`)) return

    try {
      const { error } = await supabase
        .from("departments")
        .delete()
        .eq("id", dept.id)

      if (error) throw error

      toast.success("Department deleted successfully")
      fetchDepartments()
    } catch (error) {
      console.error("Error deleting department:", error)
      toast.error("Failed to delete department")
    }
  }

  const handleToggleActive = async (dept: Department) => {
    try {
      const { error } = await supabase
        .from("departments")
        .update({ is_active: !dept.is_active })
        .eq("id", dept.id)

      if (error) throw error

      toast.success(`Department ${dept.is_active ? "deactivated" : "activated"} successfully`)
      fetchDepartments()
    } catch (error) {
      console.error("Error toggling department status:", error)
      toast.error("Failed to update department status")
    }
  }

  const openEditDialog = (dept: Department) => {
    setSelectedDepartment(dept)
    setFormData({
      name: dept.name,
      description: dept.description || "",
      is_active: dept.is_active
    })
    setShowEditDialog(true)
  }

  const filteredDepartments = departments.filter(d =>
    d.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    d.description?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const activeDepartments = filteredDepartments.filter(d => d.is_active)
  const inactiveDepartments = filteredDepartments.filter(d => !d.is_active)

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Building2 className="h-6 w-6 text-primary" />
            <div>
              <CardTitle>Department Management</CardTitle>
              <CardDescription>Manage organizational departments used in the app</CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={fetchDepartments} disabled={loading}>
              <RefreshCw className={`h-4 w-4 mr-1 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Dialog open={showAddDialog} onOpenChange={setShowAddDialog}>
              <DialogTrigger asChild>
                <Button size="sm" className="bg-primary">
                  <Plus className="h-4 w-4 mr-1" />
                  Add Department
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Add New Department</DialogTitle>
                  <DialogDescription>Create a new department for the organization</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                  <div className="space-y-2">
                    <Label htmlFor="name">Department Name *</Label>
                    <Input
                      id="name"
                      placeholder="e.g., ACCOUNTS, ITD, OPERATIONS"
                      value={formData.name}
                      onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="description">Description</Label>
                    <Input
                      id="description"
                      placeholder="Brief description of the department"
                      value={formData.description}
                      onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <Label htmlFor="is_active">Active</Label>
                    <Switch
                      id="is_active"
                      checked={formData.is_active}
                      onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setShowAddDialog(false)}>Cancel</Button>
                  <Button onClick={handleAddDepartment} disabled={submitting}>
                    {submitting ? "Adding..." : "Add Department"}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {/* Search */}
        <div className="flex items-center gap-4 mb-4">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search departments..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10"
            />
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="bg-green-50 text-green-700">
              Active: {activeDepartments.length}
            </Badge>
            <Badge variant="outline" className="bg-gray-50 text-gray-600">
              Inactive: {inactiveDepartments.length}
            </Badge>
          </div>
        </div>

        {/* Department Table */}
        <div className="rounded-md border border-border/50 overflow-hidden">
          <SortableTable<Department>
            columns={[
              { key: "name", label: "Department Name", sortable: true, filterable: true },
              { key: "description", label: "Description", sortable: true, render: (v) => v || "—" },
              {
                key: "user_count" as any,
                label: "Users",
                sortable: true,
                render: (v) => (
                  <div className="flex items-center justify-center gap-1">
                    <Users className="h-3 w-3 text-muted-foreground" />
                    <span>{v || 0}</span>
                  </div>
                ),
              },
              {
                key: "is_active",
                label: "Status",
                sortable: true,
                render: (v) => (
                  <Badge variant={v ? "default" : "secondary"} className={v ? "bg-green-100 text-green-700" : "bg-gray-100 text-gray-600"}>
                    {v ? "Active" : "Inactive"}
                  </Badge>
                ),
              },
              {
                key: "id" as any,
                label: "Actions",
                sortable: false,
                render: (_v, row) => (
                  <div className="flex items-center justify-end gap-2">
                    <div
                      role="button"
                      tabIndex={0}
                      className="inline-flex h-9 items-center rounded-md px-2 hover:bg-accent"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleToggleActive(row)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault()
                          e.stopPropagation()
                          handleToggleActive(row)
                        }
                      }}
                      title={row.is_active ? "Deactivate" : "Activate"}
                    >
                      <Switch checked={row.is_active} className="pointer-events-none" />
                    </div>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => { e.stopPropagation(); openEditDialog(row) }}
                    >
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => { e.stopPropagation(); handleDeleteDepartment(row) }}
                      disabled={row.user_count && row.user_count > 0}
                      className="text-destructive hover:text-destructive"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ),
              },
            ]}
            data={filteredDepartments}
            title="Departments"
            showSearch={true}
            searchPlaceholder="Search departments..."
            emptyMessage={searchTerm ? "Try a different search term" : "Add a department to get started"}
            pageSize={10}
            onRowClick={openEditDialog}
          />
        </div>

        {/* Edit Dialog */}
        <Dialog open={showEditDialog} onOpenChange={setShowEditDialog}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Edit Department</DialogTitle>
              <DialogDescription>Update department information</DialogDescription>
            </DialogHeader>
            <div className="space-y-4 py-4">
              <div className="space-y-2">
                <Label htmlFor="edit-name">Department Name *</Label>
                <Input
                  id="edit-name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-description">Description</Label>
                <Input
                  id="edit-description"
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                />
              </div>
              <div className="flex items-center justify-between">
                <Label htmlFor="edit-is_active">Active</Label>
                <Switch
                  id="edit-is_active"
                  checked={formData.is_active}
                  onCheckedChange={(checked) => setFormData({ ...formData, is_active: checked })}
                />
              </div>
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowEditDialog(false)}>Cancel</Button>
              <Button onClick={handleEditDepartment} disabled={submitting}>
                {submitting ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </CardContent>
    </Card>
  )
}
