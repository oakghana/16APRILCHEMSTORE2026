"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Edit, Trash2, Package, AlertTriangle, Eye } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { usePermissions } from "@/lib/permissions"
import { PermissionGuard } from "@/components/permission-guard"
import { toast } from "@/hooks/use-toast"

interface Chemical {
  id: number
  name: string
  description: string
  measurement_unit: string
  unit_types: any
  safety_notes: string
  active: boolean
  created_at: string
  updated_at: string
  created_by?: number
}

interface ChemicalListProps {
  searchTerm: string
  onStatsUpdate: () => void
  showAddDialog?: boolean
  setShowAddDialog?: (show: boolean) => void
}

export function ChemicalList({ searchTerm, onStatsUpdate, showAddDialog, setShowAddDialog }: ChemicalListProps) {
  const { user, dataFilter, hasPermission, canEdit, canDelete } = usePermissions()
  const [chemicals, setChemicals] = useState<Chemical[]>([])
  const [loading, setLoading] = useState(true)
  const [editDialog, setEditDialog] = useState(false)
  const [viewDialog, setViewDialog] = useState(false)
  const [editingChemical, setEditingChemical] = useState<Chemical | null>(null)
  const [viewingChemical, setViewingChemical] = useState<Chemical | null>(null)
  const [editForm, setEditForm] = useState({
    name: "",
    description: "",
    measurement_unit: "",
    container_type: "",
    safety_notes: "",
  })

  useEffect(() => {
    loadChemicals()
  }, [searchTerm, user])

  const loadChemicals = async () => {
    if (!user) return

    try {
      setLoading(true)
      const supabase = createClient()

      let query = supabase.from("chemicals").select("*").eq("active", true).order("name")

      // Apply location-based filtering based on user permissions
      query = dataFilter.applyLocationFilter(query, "id")

      // Apply assignment filtering for staff roles
      if (user.user_roles.name.includes("Staff")) {
        query = dataFilter.applyAssignmentFilter(query)
      }

      if (searchTerm) {
        query = query.ilike("name", `%${searchTerm}%`)
      }

      const { data, error } = await query

      if (error) {
        console.error("Error loading chemicals:", error)
        toast({
          title: "Error",
          description: "Failed to load chemicals. Please try again.",
          variant: "destructive",
        })
        return
      }

      setChemicals(data || [])
    } catch (error) {
      console.error("Error loading chemicals:", error)
      toast({
        title: "Error",
        description: "Failed to load chemicals. Please try again.",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleView = (chemical: Chemical) => {
    setViewingChemical(chemical)
    setViewDialog(true)
  }

  const handleEdit = (chemical: Chemical) => {
    if (!canEdit(chemical.created_by || 0, "chemicals")) {
      toast({
        title: "Access Denied",
        description: "You don't have permission to edit this chemical.",
        variant: "destructive",
      })
      return
    }

    setEditingChemical(chemical)
    setEditForm({
      name: chemical.name,
      description: chemical.description || "",
      measurement_unit: chemical.measurement_unit,
      container_type: chemical.unit_types?.container_type || "",
      safety_notes: chemical.safety_notes || "",
    })
    setEditDialog(true)
  }

  const handleSaveEdit = async () => {
    if (!editingChemical) return

    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("chemicals")
        .update({
          name: editForm.name,
          description: editForm.description,
          measurement_unit: editForm.measurement_unit,
          unit_types: { container_type: editForm.container_type },
          safety_notes: editForm.safety_notes,
          updated_at: new Date().toISOString(),
        })
        .eq("id", editingChemical.id)

      if (error) {
        console.error("Error updating chemical:", error)
        toast({
          title: "Error",
          description: "Failed to update chemical. Please try again.",
          variant: "destructive",
        })
        return
      }

      toast({
        title: "Success",
        description: "Chemical updated successfully.",
      })

      setEditDialog(false)
      setEditingChemical(null)
      loadChemicals()
      onStatsUpdate()
    } catch (error) {
      console.error("Error updating chemical:", error)
      toast({
        title: "Error",
        description: "Failed to update chemical. Please try again.",
        variant: "destructive",
      })
    }
  }

  const handleDelete = async (chemical: Chemical) => {
    if (!canDelete(chemical.created_by || 0, "chemicals")) {
      toast({
        title: "Access Denied",
        description: "You don't have permission to delete this chemical.",
        variant: "destructive",
      })
      return
    }

    if (!confirm("Are you sure you want to delete this chemical?")) {
      return
    }

    try {
      const supabase = createClient()
      const { error } = await supabase.from("chemicals").update({ active: false }).eq("id", chemical.id)

      if (error) {
        console.error("Error deleting chemical:", error)
        toast({
          title: "Error",
          description: "Failed to delete chemical. Please try again.",
          variant: "destructive",
        })
        return
      }

      toast({
        title: "Success",
        description: "Chemical deleted successfully.",
      })

      loadChemicals()
      onStatsUpdate()
    } catch (error) {
      console.error("Error deleting chemical:", error)
      toast({
        title: "Error",
        description: "Failed to delete chemical. Please try again.",
        variant: "destructive",
      })
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-center">
            <div className="text-muted-foreground">Loading chemicals...</div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <Card className="backdrop-blur-sm bg-background/95 border-border/50">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <Package className="h-5 w-5 text-primary" />
                Chemical Inventory
                <Badge variant="outline" className="ml-2 text-xs">
                  {user?.user_roles.name === "Admin"
                    ? "Global Access"
                    : user?.user_roles.name.includes("Staff")
                      ? "Assigned Only"
                      : user?.user_roles.name.includes("Regional")
                        ? "Regional Access"
                        : user?.user_roles.name.includes("District")
                          ? "District Access"
                          : "Limited Access"}
                </Badge>
              </CardTitle>
              <CardDescription>
                Manage your chemical inventory with detailed information and safety notes
              </CardDescription>
            </div>
            <PermissionGuard module="chemicals" action="create">
              <Button
                onClick={() => setShowAddDialog && setShowAddDialog(true)}
                className="gap-2 bg-primary hover:bg-primary/90"
              >
                <Package className="h-4 w-4" />
                Add Chemical
              </Button>
            </PermissionGuard>
          </div>
        </CardHeader>
        <CardContent>
          {chemicals.length === 0 ? (
            <div className="text-center py-8">
              <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium mb-2">No chemicals found</h3>
              <p className="text-muted-foreground mb-4">
                {searchTerm
                  ? "No chemicals match your search criteria."
                  : "No chemicals available for your access level."}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Unit</TableHead>
                    <TableHead>Container</TableHead>
                    <TableHead>Safety Notes</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {chemicals.map((chemical) => (
                    <TableRow key={chemical.id}>
                      <TableCell className="font-medium">{chemical.name}</TableCell>
                      <TableCell className="max-w-xs truncate">{chemical.description}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">{chemical.measurement_unit}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{chemical.unit_types?.container_type || "N/A"}</Badge>
                      </TableCell>
                      <TableCell className="max-w-xs truncate">
                        {chemical.safety_notes && (
                          <div className="flex items-center gap-1">
                            <AlertTriangle className="h-3 w-3 text-warning" />
                            <span className="truncate">{chemical.safety_notes}</span>
                          </div>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge variant={chemical.active ? "default" : "secondary"}>
                          {chemical.active ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button variant="ghost" size="sm" onClick={() => handleView(chemical)}>
                            <Eye className="h-4 w-4" />
                          </Button>

                          <PermissionGuard module="chemicals" action="update" ownerId={chemical.created_by}>
                            <Button variant="ghost" size="sm" onClick={() => handleEdit(chemical)}>
                              <Edit className="h-4 w-4" />
                            </Button>
                          </PermissionGuard>

                          <PermissionGuard module="chemicals" action="delete" ownerId={chemical.created_by}>
                            <Button variant="ghost" size="sm" onClick={() => handleDelete(chemical)}>
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </PermissionGuard>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={viewDialog} onOpenChange={setViewDialog}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Chemical Details</DialogTitle>
            <DialogDescription>View chemical information and safety notes.</DialogDescription>
          </DialogHeader>
          {viewingChemical && (
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label className="font-medium">Chemical Name</Label>
                <p className="text-sm text-muted-foreground">{viewingChemical.name}</p>
              </div>
              <div className="grid gap-2">
                <Label className="font-medium">Description</Label>
                <p className="text-sm text-muted-foreground">{viewingChemical.description || "No description"}</p>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label className="font-medium">Measurement Unit</Label>
                  <Badge variant="secondary">{viewingChemical.measurement_unit}</Badge>
                </div>
                <div className="grid gap-2">
                  <Label className="font-medium">Container Type</Label>
                  <Badge variant="outline">{viewingChemical.unit_types?.container_type || "N/A"}</Badge>
                </div>
              </div>
              <div className="grid gap-2">
                <Label className="font-medium">Safety Notes</Label>
                <p className="text-sm text-muted-foreground">{viewingChemical.safety_notes || "No safety notes"}</p>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button onClick={() => setViewDialog(false)}>Close</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Dialog */}
      <Dialog open={editDialog} onOpenChange={setEditDialog}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Edit Chemical</DialogTitle>
            <DialogDescription>Update the chemical information below.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid gap-2">
              <Label htmlFor="edit-name">Chemical Name</Label>
              <Input
                id="edit-name"
                value={editForm.name}
                onChange={(e) => setEditForm({ ...editForm, name: e.target.value })}
                placeholder="Enter chemical name"
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-description">Description</Label>
              <Textarea
                id="edit-description"
                value={editForm.description}
                onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                placeholder="Enter chemical description"
                rows={3}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="edit-unit">Measurement Unit</Label>
                <Select
                  value={editForm.measurement_unit}
                  onValueChange={(value) => setEditForm({ ...editForm, measurement_unit: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select unit" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ml">ml (Milliliters)</SelectItem>
                    <SelectItem value="l">l (Liters)</SelectItem>
                    <SelectItem value="g">g (Grams)</SelectItem>
                    <SelectItem value="kg">kg (Kilograms)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label htmlFor="edit-container">Container Type</Label>
                <Select
                  value={editForm.container_type}
                  onValueChange={(value) => setEditForm({ ...editForm, container_type: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select container" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="bottles">Bottles</SelectItem>
                    <SelectItem value="canisters">Canisters</SelectItem>
                    <SelectItem value="pcs">Pieces</SelectItem>
                    <SelectItem value="drums">Drums</SelectItem>
                    <SelectItem value="bags">Bags</SelectItem>
                    <SelectItem value="boxes">Boxes</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="edit-safety">Safety Notes</Label>
              <Textarea
                id="edit-safety"
                value={editForm.safety_notes}
                onChange={(e) => setEditForm({ ...editForm, safety_notes: e.target.value })}
                placeholder="Enter safety notes and precautions"
                rows={2}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleSaveEdit}>Save Changes</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
