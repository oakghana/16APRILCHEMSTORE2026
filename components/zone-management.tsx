"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Alert, AlertDescription } from "@/components/ui/alert"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Plus,
  Edit2,
  Trash2,
  MapPin,
  Building2,
  Users,
  RefreshCw,
  AlertTriangle,
  Save,
} from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { useAuth } from "@/lib/auth"
import { useAuditLogger } from "@/lib/audit-logger"

interface Zone {
  id: number
  name: string
  code: string
  region_id: number | null
  region_name: string | null
  description: string | null
  active: boolean
  created_at: string
  district_count: number
  staff_count: number
}

interface Region {
  id: number
  name: string
}

interface District {
  id: number
  name: string
  zone_id: number | null
}

export function ZoneManagement() {
  const { user } = useAuth()
  const supabase = createClient()
  const auditLogger = useAuditLogger()

  const [loading, setLoading] = useState(true)
  const [zones, setZones] = useState<Zone[]>([])
  const [regions, setRegions] = useState<Region[]>([])
  const [unassignedDistricts, setUnassignedDistricts] = useState<District[]>([])
  const [allDistricts, setAllDistricts] = useState<District[]>([])

  // Dialog states
  const [createDialogOpen, setCreateDialogOpen] = useState(false)
  const [editDialogOpen, setEditDialogOpen] = useState(false)
  const [assignDistrictsDialogOpen, setAssignDistrictsDialogOpen] = useState(false)
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false)
  const [selectedZone, setSelectedZone] = useState<Zone | null>(null)

  // Form states
  const [formData, setFormData] = useState({
    name: "",
    code: "",
    region_id: "",
    description: "",
    active: true,
  })
  // Districts selected to be part of the zone being created or edited
  const [formDistricts, setFormDistricts] = useState<number[]>([])
  const [selectedDistricts, setSelectedDistricts] = useState<number[]>([])

  // Permission check
  const isAdmin = user?.user_roles?.name === "Admin"

  useEffect(() => {
    if (user && isAdmin) {
      loadData()
    }
  }, [user, isAdmin])

  const loadData = async () => {
    setLoading(true)
    try {
      await Promise.all([loadZones(), loadRegions(), loadUnassignedDistricts(), loadAllDistricts()])
    } finally {
      setLoading(false)
    }
  }

  const loadZones = async () => {
    try {
      // Fetch zones first (no FK join to avoid errors)
      const { data: zonesData, error } = await supabase
        .from("zones")
        .select("id, name, code, region_id, description, active, created_at")
        .order("name")

      if (error) throw error

      // Fetch all regions for mapping
      const { data: regionsData } = await supabase
        .from("qcc_regions")
        .select("id, name")
      
      const regionsMap = new Map((regionsData || []).map(r => [r.id, r.name]))

      // Get counts for each zone
      const enrichedZones = await Promise.all(
        (zonesData || []).map(async (zone: any) => {
          // Count districts
          const { count: districtCount } = await supabase
            .from("qcc_locations")
            .select("id", { count: "exact", head: true })
            .eq("zone_id", zone.id)

          // Count staff in zone districts
          const { data: zoneDistricts } = await supabase
            .from("qcc_locations")
            .select("id")
            .eq("zone_id", zone.id)

          let staffCount = 0
          if (zoneDistricts && zoneDistricts.length > 0) {
            const districtIds = zoneDistricts.map(d => d.id)
            const { count } = await supabase
              .from("qcc_users")
              .select("id", { count: "exact", head: true })
              .in("location_id", districtIds)
              .eq("status", "active")
            staffCount = count || 0
          }

          return {
            id: zone.id,
            name: zone.name,
            code: zone.code,
            region_id: zone.region_id,
            region_name: zone.region_id ? regionsMap.get(zone.region_id) || null : null,
            description: zone.description,
            active: zone.active,
            created_at: zone.created_at,
            district_count: districtCount || 0,
            staff_count: staffCount,
          }
        })
      )

      setZones(enrichedZones)
    } catch (error) {
      console.error("Error loading zones:", error)
      toast.error("Failed to load zones")
    }
  }

  const loadRegions = async () => {
    try {
      const { data, error } = await supabase
        .from("qcc_regions")
        .select("id, name")
        .eq("active", true)
        .order("name")

      if (error) throw error
      setRegions(data || [])
    } catch (error) {
      console.error("Error loading regions:", error)
    }
  }

  const loadUnassignedDistricts = async () => {
    try {
      const { data, error } = await supabase
        .from("qcc_locations")
        .select("id, name, zone_id")
        .eq("type", "District")
        .is("zone_id", null)
        .order("name")

      if (error) throw error
      setUnassignedDistricts(data || [])
    } catch (error) {
      console.error("Error loading unassigned districts:", error)
    }
  }

  const loadAllDistricts = async () => {
    try {
      const { data, error } = await supabase
        .from("qcc_locations")
        .select("id, name, zone_id")
        .eq("type", "District")
        .order("name")

      if (error) throw error
      setAllDistricts(data || [])
    } catch (error) {
      console.error("Error loading all districts:", error)
    }
  }

  const handleCreateZone = async () => {
    if (!formData.name || !formData.code) {
      toast.error("Name and code are required")
      return
    }

    try {
      setLoading(true)

      const regionIdValue = formData.region_id && formData.region_id !== "none" ? parseInt(formData.region_id) : null
      const { error } = await supabase.from("zones").insert({
        name: formData.name,
        code: formData.code.toUpperCase(),
        region_id: regionIdValue,
        description: formData.description || null,
        active: formData.active,
      })

      if (error) throw error

      // Assign selected districts to the new zone
      if (formDistricts.length > 0) {
        const { data: newZone } = await supabase
          .from("zones")
          .select("id")
          .eq("code", formData.code.toUpperCase())
          .maybeSingle()

        if (newZone) {
          await supabase
            .from("qcc_locations")
            .update({ zone_id: newZone.id })
            .in("id", formDistricts)
        }
      }

      // Log audit event
      await auditLogger.logDataChange(
        "CREATE",
        "zones",
        formData.code,
        null,
        { name: formData.name, code: formData.code, region_id: formData.region_id, districts: formDistricts },
        { created_by: user?.email }
      )

      toast.success(`Zone created with ${formDistricts.length} district(s) assigned`)
      setCreateDialogOpen(false)
      resetForm()
      setFormDistricts([])
      loadData()
    } catch (error: any) {
      console.error("Error creating zone:", error)
      toast.error("Failed to create zone", { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  const handleUpdateZone = async () => {
    if (!selectedZone || !formData.name || !formData.code) {
      toast.error("Name and code are required")
      return
    }

    try {
      setLoading(true)

      const updateRegionId = formData.region_id && formData.region_id !== "none" ? parseInt(formData.region_id) : null
      const { error } = await supabase
        .from("zones")
        .update({
          name: formData.name,
          code: formData.code.toUpperCase(),
          region_id: updateRegionId,
          description: formData.description || null,
          active: formData.active,
        })
        .eq("id", selectedZone.id)

      if (error) throw error

      // Determine which districts were previously assigned to this zone
      const previouslyAssigned = allDistricts
        .filter(d => d.zone_id === selectedZone.id)
        .map(d => d.id)

      const toAdd = formDistricts.filter(id => !previouslyAssigned.includes(id))
      const toRemove = previouslyAssigned.filter(id => !formDistricts.includes(id))

      if (toAdd.length > 0) {
        await supabase
          .from("qcc_locations")
          .update({ zone_id: selectedZone.id })
          .in("id", toAdd)
      }
      if (toRemove.length > 0) {
        await supabase
          .from("qcc_locations")
          .update({ zone_id: null })
          .in("id", toRemove)
      }

      // Log audit event
      await auditLogger.logDataChange(
        "UPDATE",
        "zones",
        selectedZone.id.toString(),
        { name: selectedZone.name, code: selectedZone.code },
        { name: formData.name, code: formData.code, region_id: formData.region_id, districts: formDistricts },
        { updated_by: user?.email }
      )

      toast.success("Zone updated successfully")
      setEditDialogOpen(false)
      setSelectedZone(null)
      setFormDistricts([])
      resetForm()
      loadData()
    } catch (error: any) {
      console.error("Error updating zone:", error)
      toast.error("Failed to update zone", { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  const handleDeleteZone = async () => {
    if (!selectedZone) return

    try {
      setLoading(true)

      // First, unassign all districts from this zone
      await supabase
        .from("qcc_locations")
        .update({ zone_id: null })
        .eq("zone_id", selectedZone.id)

      // Then delete the zone
      const { error } = await supabase
        .from("zones")
        .delete()
        .eq("id", selectedZone.id)

      if (error) throw error

      // Log audit event
      await auditLogger.logDataChange(
        "DELETE",
        "zones",
        selectedZone.id.toString(),
        { name: selectedZone.name, code: selectedZone.code },
        null,
        { deleted_by: user?.email }
      )

      toast.success("Zone deleted successfully")
      setDeleteDialogOpen(false)
      setSelectedZone(null)
      loadData()
    } catch (error: any) {
      console.error("Error deleting zone:", error)
      toast.error("Failed to delete zone", { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  const handleAssignDistricts = async () => {
    if (!selectedZone || selectedDistricts.length === 0) {
      toast.error("Please select at least one district")
      return
    }

    try {
      setLoading(true)

      // Update districts to assign to this zone
      const { error } = await supabase
        .from("qcc_locations")
        .update({ zone_id: selectedZone.id })
        .in("id", selectedDistricts)

      if (error) throw error

      toast.success(`${selectedDistricts.length} district(s) assigned to ${selectedZone.name}`)
      setAssignDistrictsDialogOpen(false)
      setSelectedZone(null)
      setSelectedDistricts([])
      loadData()
    } catch (error: any) {
      console.error("Error assigning districts:", error)
      toast.error("Failed to assign districts", { description: error.message })
    } finally {
      setLoading(false)
    }
  }

  const openEditDialog = (zone: Zone) => {
    setSelectedZone(zone)
    setFormData({
      name: zone.name,
      code: zone.code,
      region_id: zone.region_id?.toString() || "",
      description: zone.description || "",
      active: zone.active,
    })
    // Pre-select districts currently assigned to this zone
    const currentlyAssigned = allDistricts
      .filter(d => d.zone_id === zone.id)
      .map(d => d.id)
    setFormDistricts(currentlyAssigned)
    setEditDialogOpen(true)
  }

  const openAssignDialog = (zone: Zone) => {
    setSelectedZone(zone)
    setSelectedDistricts([])
    setAssignDistrictsDialogOpen(true)
  }

  const resetForm = () => {
    setFormData({
      name: "",
      code: "",
      region_id: "",
      description: "",
      active: true,
    })
  }

  if (!isAdmin) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <AlertTriangle className="h-12 w-12 mx-auto text-amber-500 mb-4" />
          <p className="text-muted-foreground">
            Zone management is only available to administrators.
          </p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Zone Management</h2>
          <p className="text-muted-foreground">
            Create and manage zones for district grouping and zonal officer oversight
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={loadData} disabled={loading}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </Button>
          <Button onClick={() => setCreateDialogOpen(true)}>
            <Plus className="h-4 w-4 mr-2" />
            Create Zone
          </Button>
        </div>
      </div>

      {/* Zones Table */}
      <Card>
        <CardHeader>
          <CardTitle>Zones</CardTitle>
          <CardDescription>
            {zones.length} zone(s) configured
          </CardDescription>
        </CardHeader>
        <CardContent>
          {zones.length === 0 ? (
            <div className="text-center py-8">
              <MapPin className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
              <p className="text-muted-foreground">No zones created yet</p>
              <Button className="mt-4" onClick={() => setCreateDialogOpen(true)}>
                <Plus className="h-4 w-4 mr-2" />
                Create First Zone
              </Button>
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Zone</TableHead>
                  <TableHead>Code</TableHead>
                  <TableHead>Region</TableHead>
                  <TableHead>Districts</TableHead>
                  <TableHead>Staff</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {zones.map((zone) => (
                  <TableRow key={zone.id}>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-primary" />
                        <span className="font-medium">{zone.name}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{zone.code}</Badge>
                    </TableCell>
                    <TableCell>{zone.region_name || "-"}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Building2 className="h-4 w-4 text-muted-foreground" />
                        {zone.district_count}
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        <Users className="h-4 w-4 text-muted-foreground" />
                        {zone.staff_count}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={zone.active ? "default" : "secondary"}>
                        {zone.active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openAssignDialog(zone)}
                        >
                          <Building2 className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openEditDialog(zone)}
                        >
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-destructive hover:text-destructive"
                          onClick={() => {
                            setSelectedZone(zone)
                            setDeleteDialogOpen(true)
                          }}
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* Unassigned Districts */}
      {unassignedDistricts.length > 0 && (
        <Card className="border-purple-200 bg-purple-50/50">
          <CardHeader>
            <CardTitle className="text-purple-800 flex items-center gap-2">
              <AlertTriangle className="h-5 w-5" />
              Unassigned Districts
            </CardTitle>
            <CardDescription className="text-purple-700">
              {unassignedDistricts.length} district(s) are not assigned to any zone
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {unassignedDistricts.map((district) => (
                <Badge key={district.id} variant="outline" className="bg-white">
                  {district.name}
                </Badge>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Create Zone Dialog */}
      <Dialog open={createDialogOpen} onOpenChange={setCreateDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Create New Zone</DialogTitle>
            <DialogDescription>
              Create a new zone to group districts for zonal officer oversight
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">Zone Name *</Label>
              <Input
                id="name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                placeholder="e.g., Northern Zone"
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="code">Zone Code *</Label>
              <Input
                id="code"
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                placeholder="e.g., NZ"
                maxLength={10}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="region">Region (optional)</Label>
              <Select
                value={formData.region_id || "none"}
                onValueChange={(value) => setFormData({ ...formData, region_id: value === "none" ? "" : value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a region" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {regions.map((region) => (
                    <SelectItem key={region.id} value={region.id.toString()}>
                      {region.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Optional description for this zone"
              />
            </div>

            {/* District Assignment */}
            <div className="space-y-2">
              <Label>
                Assign Districts{" "}
                <span className="text-muted-foreground font-normal text-xs">
                  ({formDistricts.length} selected)
                </span>
              </Label>
              {allDistricts.length === 0 ? (
                <p className="text-sm text-muted-foreground border rounded-lg p-3">
                  No districts available
                </p>
              ) : (
                <ScrollArea className="h-[200px] border rounded-lg p-3">
                  <div className="space-y-1">
                    {allDistricts.map((district) => {
                      const assignedElsewhere = district.zone_id !== null
                      const otherZoneName = assignedElsewhere
                        ? zones.find(z => z.id === district.zone_id)?.name
                        : null
                      return (
                        <label
                          key={district.id}
                          className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer transition-colors ${
                            assignedElsewhere
                              ? "opacity-50 cursor-not-allowed"
                              : "hover:bg-muted/50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={assignedElsewhere}
                            checked={formDistricts.includes(district.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setFormDistricts([...formDistricts, district.id])
                              } else {
                                setFormDistricts(formDistricts.filter(id => id !== district.id))
                              }
                            }}
                            className="rounded border-input"
                          />
                          <div className="flex-1 min-w-0">
                            <span className="text-sm">{district.name}</span>
                            {otherZoneName && (
                              <span className="text-xs text-muted-foreground ml-2">
                                (in {otherZoneName})
                              </span>
                            )}
                          </div>
                        </label>
                      )
                    })}
                  </div>
                </ScrollArea>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => { setCreateDialogOpen(false); setFormDistricts([]) }}>
              Cancel
            </Button>
            <Button onClick={handleCreateZone} disabled={loading}>
              <Save className="h-4 w-4 mr-2" />
              Create Zone
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Zone Dialog */}
      <Dialog open={editDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Zone</DialogTitle>
            <DialogDescription>
              Update zone details
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="edit-name">Zone Name *</Label>
              <Input
                id="edit-name"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-code">Zone Code *</Label>
              <Input
                id="edit-code"
                value={formData.code}
                onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                maxLength={10}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-region">Region</Label>
              <Select
                value={formData.region_id || "none"}
                onValueChange={(value) => setFormData({ ...formData, region_id: value === "none" ? "" : value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select a region" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">None</SelectItem>
                  {regions.map((region) => (
                    <SelectItem key={region.id} value={region.id.toString()}>
                      {region.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-description">Description</Label>
              <Textarea
                id="edit-description"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="edit-active"
                checked={formData.active}
                onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                className="rounded border-input"
              />
              <Label htmlFor="edit-active">Active</Label>
            </div>

            {/* District Assignment */}
            <div className="space-y-2">
              <Label>
                Districts in this Zone{" "}
                <span className="text-muted-foreground font-normal text-xs">
                  ({formDistricts.length} selected)
                </span>
              </Label>
              {allDistricts.length === 0 ? (
                <p className="text-sm text-muted-foreground border rounded-lg p-3">
                  No districts available
                </p>
              ) : (
                <ScrollArea className="h-[200px] border rounded-lg p-3">
                  <div className="space-y-1">
                    {allDistricts.map((district) => {
                      const assignedToOther =
                        district.zone_id !== null &&
                        district.zone_id !== selectedZone?.id
                      const otherZoneName = assignedToOther
                        ? zones.find(z => z.id === district.zone_id)?.name
                        : null
                      return (
                        <label
                          key={district.id}
                          className={`flex items-center gap-3 p-2 rounded-lg cursor-pointer transition-colors ${
                            assignedToOther
                              ? "opacity-50 cursor-not-allowed"
                              : "hover:bg-muted/50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            disabled={assignedToOther}
                            checked={formDistricts.includes(district.id)}
                            onChange={(e) => {
                              if (e.target.checked) {
                                setFormDistricts([...formDistricts, district.id])
                              } else {
                                setFormDistricts(formDistricts.filter(id => id !== district.id))
                              }
                            }}
                            className="rounded border-input"
                          />
                          <div className="flex-1 min-w-0">
                            <span className="text-sm">{district.name}</span>
                            {otherZoneName && (
                              <span className="text-xs text-muted-foreground ml-2">
                                (in {otherZoneName})
                              </span>
                            )}
                          </div>
                        </label>
                      )
                    })}
                  </div>
                </ScrollArea>
              )}
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => { setEditDialogOpen(false); setFormDistricts([]) }}>
              Cancel
            </Button>
            <Button onClick={handleUpdateZone} disabled={loading}>
              <Save className="h-4 w-4 mr-2" />
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Assign Districts Dialog */}
      <Dialog open={assignDistrictsDialogOpen} onOpenChange={setAssignDistrictsDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Assign Districts to {selectedZone?.name}</DialogTitle>
            <DialogDescription>
              Select districts to add to this zone
            </DialogDescription>
          </DialogHeader>

          <ScrollArea className="h-[300px] border rounded-lg p-4">
            {unassignedDistricts.length === 0 ? (
              <p className="text-center text-muted-foreground py-8">
                All districts are already assigned to zones
              </p>
            ) : (
              <div className="space-y-2">
                {unassignedDistricts.map((district) => (
                  <label
                    key={district.id}
                    className="flex items-center gap-3 p-2 rounded-lg hover:bg-muted/50 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedDistricts.includes(district.id)}
                      onChange={(e) => {
                        if (e.target.checked) {
                          setSelectedDistricts([...selectedDistricts, district.id])
                        } else {
                          setSelectedDistricts(selectedDistricts.filter(id => id !== district.id))
                        }
                      }}
                      className="rounded border-input"
                    />
                    <span>{district.name}</span>
                  </label>
                ))}
              </div>
            )}
          </ScrollArea>

          <DialogFooter>
            <Button variant="outline" onClick={() => setAssignDistrictsDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleAssignDistricts}
              disabled={loading || selectedDistricts.length === 0}
            >
              <Building2 className="h-4 w-4 mr-2" />
              Assign {selectedDistricts.length} District(s)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete Zone</DialogTitle>
            <DialogDescription>
              Are you sure you want to delete &quot;{selectedZone?.name}&quot;? 
              All districts will be unassigned from this zone.
              This action cannot be undone.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={handleDeleteZone}
            >
              Delete
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
