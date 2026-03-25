"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Plus, Edit, Trash2, MapPin, Eye, Search, Phone, Mail, User, RotateCcw } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "sonner"

interface Location {
  id: number
  name: string
  type: string
  address: string
  phone: string
  email: string
  contact_person: string
  region_id: number
  active: boolean
  created_at: string
  updated_at: string
  qcc_regions?: {
    name: string
    code: string
  }
}

interface Region {
  id: number
  name: string
  code: string
}

export function LocationManagement() {
  const [locations, setLocations] = useState<Location[]>([])
  const [deactivatedLocations, setDeactivatedLocations] = useState<Location[]>([])
  const [deactivatedLoading, setDeactivatedLoading] = useState(false)
  const [filteredLocations, setFilteredLocations] = useState<Location[]>([])
  const [regions, setRegions] = useState<Region[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [viewDialogOpen, setViewDialogOpen] = useState(false)
  const [editingLocation, setEditingLocation] = useState<Location | null>(null)
  const [viewingLocation, setViewingLocation] = useState<Location | null>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [typeFilter, setTypeFilter] = useState("all")
  const [statusFilter, setStatusFilter] = useState("all")
  const [activeTab, setActiveTab] = useState("active")

  const [formData, setFormData] = useState({
    name: "",
    type: "",
    address: "",
    phone: "",
    email: "",
    contact_person: "",
    region_id: "",
  })

  useEffect(() => {
    loadLocations()
    loadRegions()
  }, [])

  useEffect(() => {
    if (activeTab === "deactivated") loadDeactivatedLocations()
  }, [activeTab, searchTerm])

  useEffect(() => {
    filterLocations()
  }, [locations, searchTerm, typeFilter, statusFilter])

  const filterLocations = () => {
    let filtered = locations

    if (searchTerm) {
      filtered = filtered.filter(
        (location) =>
          location.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          location.type.toLowerCase().includes(searchTerm.toLowerCase()) ||
          location.contact_person?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          location.qcc_regions?.name.toLowerCase().includes(searchTerm.toLowerCase()),
      )
    }

    if (typeFilter !== "all") {
      filtered = filtered.filter((location) => location.type === typeFilter)
    }

    if (statusFilter !== "all") {
      filtered = filtered.filter((location) => location.active.toString() === statusFilter)
    }

    setFilteredLocations(filtered)
  }

  const loadLocations = async () => {
    try {
      const supabase = createClient()

      const { data: locationsData, error: locationsError } = await supabase
        .from("qcc_locations")
        .select("*")
        .order("created_at", { ascending: false })

      if (locationsError) {
        console.error("Error loading locations:", locationsError)
        throw locationsError
      }

      const { data: regionsData, error: regionsError } = await supabase.from("qcc_regions").select("*")
      if (regionsError) console.error("Error loading regions for locations:", regionsError)

      // Create regions lookup map
      const regionsMap = new Map()
      if (regionsData) {
        regionsData.forEach((region) => {
          regionsMap.set(region.id, region)
        })
      }

      // Enrich locations with region data
      const enrichedLocations = (locationsData || []).map((location) => ({
        ...location,
        qcc_regions: regionsMap.get(location.region_id) || null,
      }))

      setLocations(enrichedLocations)
    } catch (error) {
      console.error("Error loading locations:", error)
      toast.error("Failed to load locations. Please try again.", {
        position: "bottom-left",
      })
    } finally {
      setLoading(false)
    }
  }

  const loadRegions = async () => {
    try {
      const supabase = createClient()
      const { data, error } = await supabase.from("qcc_regions").select("*")
      if (error) throw error
      setRegions(data || [])
    } catch (error) {
      console.error("Error loading regions:", error)
    }
  }

  // Add missing resetForm function
  const resetForm = () => {
    setFormData({
      name: "",
      type: "",
      address: "",
      phone: "",
      email: "",
      contact_person: "",
      region_id: "",
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    try {
      const supabase = createClient()

      if (editingLocation) {
        const { error } = await supabase
          .from("qcc_locations")
          .update({
            name: formData.name,
            type: formData.type,
            address: formData.address,
            phone: formData.phone,
            email: formData.email,
            contact_person: formData.contact_person,
            region_id: formData.region_id ? Number.parseInt(formData.region_id) : null,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingLocation.id)

        if (error) throw error

        toast.success("Location updated successfully.", {
          position: "bottom-left",
        })
      } else {
        const { error } = await supabase.from("qcc_locations").insert({
          name: formData.name,
          type: formData.type,
          address: formData.address,
          phone: formData.phone,
          email: formData.email,
          contact_person: formData.contact_person,
          region_id: formData.region_id ? Number.parseInt(formData.region_id) : null,
          active: true,
        })

        if (error) {
          toast.error("Failed to create location: " + error.message, { position: "bottom-left" })
          throw error
        }

        toast.success("Location created successfully.", {
          position: "bottom-left",
        })
      }

      setDialogOpen(false)
      setEditingLocation(null)
      resetForm()
      loadLocations()
    } catch (error) {
      console.error("Error saving location:", error)
      toast.error("Failed to save location. Please try again.", {
        position: "bottom-left",
      })
    }
  }

  const handleEdit = (location: Location) => {
    setEditingLocation(location)
    setFormData({
      name: location.name,
      type: location.type,
      address: location.address || "",
      phone: location.phone || "",
      email: location.email || "",
      contact_person: location.contact_person || "",
      region_id: location.region_id ? location.region_id.toString() : "",
    })
    setDialogOpen(true)
  }

  const handleView = (location: Location) => {
    setViewingLocation(location)
    setViewDialogOpen(true)
  }

  const handleDelete = async (locationId: number) => {
    if (!confirm("Are you sure you want to deactivate this location?")) return

    try {
      const supabase = createClient()
      const { error } = await supabase.from("qcc_locations").update({ active: false }).eq("id", locationId)

      if (error) throw error

      toast.success("Location deactivated successfully.", { position: "bottom-left" })
      loadLocations()
    } catch (error) {
      console.error("Error deactivating location:", error)
      toast.error("Failed to deactivate location. Please try again.", { position: "bottom-left" })
    }
  }

  const loadDeactivatedLocations = async () => {
    try {
      setDeactivatedLoading(true)
      const supabase = createClient()
      const { data: locationsData, error } = await supabase
        .from("qcc_locations")
        .select("*")
        .eq("active", false)
        .order("name")

      if (error) throw error

      const { data: regionsData } = await supabase.from("qcc_regions").select("*")
      const regionsMap = new Map((regionsData || []).map((r) => [r.id, r]))
      const enriched = (locationsData || []).map((l) => ({ ...l, qcc_regions: regionsMap.get(l.region_id) || null }))
      setDeactivatedLocations(enriched)
    } catch (error) {
      toast.error("Failed to load deactivated locations.", { position: "bottom-left" })
    } finally {
      setDeactivatedLoading(false)
    }
  }

  const handleRestore = async (locationId: number, locationName: string) => {
    if (!confirm(`Restore "${locationName}" and make it active again?`)) return
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("qcc_locations")
        .update({ active: true, updated_at: new Date().toISOString() })
        .eq("id", locationId)
      if (error) throw error
      toast.success(`"${locationName}" has been restored successfully.`, { position: "bottom-left" })
      loadDeactivatedLocations()
      loadLocations()
    } catch (error) {
      toast.error("Failed to restore location.", { position: "bottom-left" })
    }
  }

  if (loading) {
    return (
      <Card className="slack-shadow border-border/50 bg-card/50 backdrop-blur-sm">
        <CardContent className="p-6">
          <div className="flex items-center justify-center">
            <div className="text-muted-foreground">Loading locations...</div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="slack-shadow border-border/50 bg-card/50 backdrop-blur-sm">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <MapPin className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle className="text-lg font-semibold text-foreground">Location Management</CardTitle>
              <CardDescription className="text-sm text-muted-foreground">
                Manage QCC locations and facilities
              </CardDescription>
              <div className="flex gap-2 mt-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const supabase = createClient();
                    const { data, error } = await supabase.from("qcc_locations").select("*");
                    if (error) {
                      alert("Error exporting locations: " + error.message);
                      return;
                    }
                    const csvRows = [
                      ["id", "name", "type", "address", "phone", "email", "contact_person", "region_id", "active", "created_at", "updated_at"],
                      ...(data || []).map((l) => [
                        l.id,
                        l.name,
                        l.type,
                        l.address,
                        l.phone,
                        l.email,
                        l.contact_person,
                        l.region_id,
                        l.active,
                        l.created_at,
                        l.updated_at,
                      ]),
                    ];
                    const csvContent = csvRows.map((row) => row.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(",")).join("\n");
                    const blob = new Blob([csvContent], { type: "text/csv" });
                    const url = window.URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = "locations.csv";
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                    window.URL.revokeObjectURL(url);
                  }}
                >
                  Export CSV
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  asChild
                >
                  <label>
                    Import CSV
                    <input
                      type="file"
                      accept=".csv"
                      style={{ display: "none" }}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const text = await file.text();
                        const lines = text.split("\n").filter(Boolean);
                        const [header, ...rows] = lines;
                        const columns = header.split(",").map((h) => h.replace(/"/g, "").trim());
                        const locations = rows.map((row) => {
                          const values = row.split(",").map((v) => v.replace(/"/g, "").trim());
                          const obj = {};
                          columns.forEach((col, idx) => {
                            obj[col] = values[idx];
                          });
                          return obj;
                        });
                        const supabase = createClient();
                        const { error } = await supabase.from("qcc_locations").insert(locations);
                        if (error) {
                          alert("Error importing locations: " + error.message);
                        } else {
                          alert("Locations imported successfully!");
                          loadLocations();
                        }
                      }}
                    />
                  </label>
                </Button>
              </div>
            </div>
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button
                onClick={() => {
                  setEditingLocation(null)
                  resetForm()
                }}
                className="gap-2 bg-primary hover:bg-primary/90"
              >
                <Plus className="h-4 w-4" />
                Add Location
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
              <DialogHeader className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <MapPin className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-semibold">
                      {editingLocation ? "Edit Location" : "Add New Location"}
                    </DialogTitle>
                    <DialogDescription className="text-sm text-muted-foreground">
                      {editingLocation ? "Update location information" : "Create a new QCC location"}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name" className="text-sm font-medium flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    Location Name *
                  </Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="type" className="text-sm font-medium">
                    Type *
                  </Label>
                  <Select value={formData.type} onValueChange={(value) => setFormData({ ...formData, type: value })}>
                    <SelectTrigger className="bg-background/50 border-border/50 focus:bg-background">
                      <SelectValue placeholder="Select type" />
                    </SelectTrigger>
                    <SelectContent className="bg-popover/95 backdrop-blur-sm border-border/50">
                      <SelectItem value="Central">Central</SelectItem>
                      <SelectItem value="Regional">Regional</SelectItem>
                      <SelectItem value="District">District</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="region" className="text-sm font-medium">
                    Region
                  </Label>
                  <Select
                    value={formData.region_id}
                    onValueChange={(value) => setFormData({ ...formData, region_id: value })}
                  >
                    <SelectTrigger className="bg-background/50 border-border/50 focus:bg-background">
                      <SelectValue placeholder="Select region" />
                    </SelectTrigger>
                    <SelectContent className="bg-popover/95 backdrop-blur-sm border-border/50">
                      {regions.map((region) => (
                        <SelectItem key={region.id} value={region.id.toString()}>
                          {region.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="address" className="text-sm font-medium">
                    Address
                  </Label>
                  <Textarea
                    id="address"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                    className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                    rows={2}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label htmlFor="phone" className="text-sm font-medium flex items-center gap-2">
                      <Phone className="h-4 w-4 text-muted-foreground" />
                      Phone
                    </Label>
                    <Input
                      id="phone"
                      value={formData.phone}
                      onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                      className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email" className="text-sm font-medium flex items-center gap-2">
                      <Mail className="h-4 w-4 text-muted-foreground" />
                      Email
                    </Label>
                    <Input
                      id="email"
                      type="email"
                      value={formData.email}
                      onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                      className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                    />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="contact_person" className="text-sm font-medium flex items-center gap-2">
                    <User className="h-4 w-4 text-muted-foreground" />
                    Contact Person
                  </Label>
                  <Input
                    id="contact_person"
                    value={formData.contact_person}
                    onChange={(e) => setFormData({ ...formData, contact_person: e.target.value })}
                    className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                  />
                </div>
                <DialogFooter className="gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDialogOpen(false)}
                    className="bg-background/50 hover:bg-background border-border/50"
                  >
                    Cancel
                  </Button>
                  <Button type="submit" className="bg-primary hover:bg-primary/90">
                    {editingLocation ? "Update Location" : "Create Location"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-2">
            <TabsTrigger value="active">
              Active
              <Badge variant="secondary" className="ml-2 text-xs">{filteredLocations.length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="deactivated">
              Deactivated
              {deactivatedLocations.length > 0 && (
                <Badge variant="outline" className="ml-2 text-xs">{deactivatedLocations.length}</Badge>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="active" className="space-y-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2 flex-1 max-w-sm">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search locations..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-background/50 border-border/50 focus:bg-background transition-colors"
            />
          </div>
          <div className="flex items-center gap-2">
            <Select value={typeFilter} onValueChange={setTypeFilter}>
              <SelectTrigger className="w-40 bg-background/50 border-border/50">
                <SelectValue placeholder="Type" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Types</SelectItem>
                <SelectItem value="Central">Central</SelectItem>
                <SelectItem value="Regional">Regional</SelectItem>
                <SelectItem value="District">District</SelectItem>
              </SelectContent>
            </Select>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-32 bg-background/50 border-border/50">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="true">Active</SelectItem>
                <SelectItem value="false">Inactive</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="rounded-md border border-border/50 overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Region</TableHead>
                <TableHead>Contact Person</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredLocations.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-center py-8">
                    <MapPin className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                    <h3 className="text-lg font-medium mb-2">No locations found</h3>
                    <p className="text-muted-foreground mb-4">
                      {searchTerm || typeFilter !== "all" || statusFilter !== "all"
                        ? "No locations match your search criteria."
                        : "Start by adding your first location to the system."}
                    </p>
                  </TableCell>
                </TableRow>
              ) : (
                filteredLocations.map((location) => (
                  <TableRow key={location.id}>
                    <TableCell className="font-medium">{location.name}</TableCell>
                    <TableCell>
                      <Badge variant="outline">{location.type}</Badge>
                    </TableCell>
                    <TableCell>{location.qcc_regions?.name || "N/A"}</TableCell>
                    <TableCell>{location.contact_person || "N/A"}</TableCell>
                    <TableCell>{location.phone || "N/A"}</TableCell>
                    <TableCell>
                      <Badge variant={location.active ? "default" : "secondary"}>
                        {location.active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-1">
                        <Button variant="ghost" size="sm" onClick={() => handleView(location)} className="h-8 w-8 p-0">
                          <Eye className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleEdit(location)} className="h-8 w-8 p-0">
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(location.id)}
                          className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
          </TabsContent>

          <TabsContent value="deactivated">
            {deactivatedLoading ? (
              <div className="flex items-center justify-center py-8 text-muted-foreground">Loading deactivated locations...</div>
            ) : deactivatedLocations.length === 0 ? (
              <div className="text-center py-8">
                <MapPin className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-medium mb-2">No deactivated locations</h3>
                <p className="text-muted-foreground">Deactivated locations will appear here and can be restored.</p>
              </div>
            ) : (
              <div className="rounded-md border border-border/50 overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Type</TableHead>
                      <TableHead>Region</TableHead>
                      <TableHead>Contact Person</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {deactivatedLocations.map((location) => (
                      <TableRow key={location.id} className="opacity-75">
                        <TableCell className="font-medium">{location.name}</TableCell>
                        <TableCell><Badge variant="outline">{location.type}</Badge></TableCell>
                        <TableCell>{location.qcc_regions?.name || "N/A"}</TableCell>
                        <TableCell>{location.contact_person || "N/A"}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="ghost" size="sm" onClick={() => handleView(location)} className="h-8 w-8 p-0">
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRestore(location.id, location.name)}
                              className="h-8 w-8 p-0 text-primary hover:text-primary"
                              title="Restore location"
                            >
                              <RotateCcw className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </TabsContent>
        </Tabs>
      </CardContent>

      <Dialog open={viewDialogOpen} onOpenChange={setViewDialogOpen}>
        <DialogContent className="max-w-md slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
          <DialogHeader className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Eye className="h-5 w-5 text-primary" />
              </div>
              <div>
                <DialogTitle className="text-lg font-semibold">Location Details</DialogTitle>
                <DialogDescription className="text-sm text-muted-foreground">
                  Complete location information
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          {viewingLocation && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <strong>Name:</strong>
                  <div className="text-muted-foreground">{viewingLocation.name}</div>
                </div>
                <div>
                  <strong>Type:</strong>
                  <div className="text-muted-foreground">{viewingLocation.type}</div>
                </div>
                <div>
                  <strong>Region:</strong>
                  <div className="text-muted-foreground">{viewingLocation.qcc_regions?.name || "N/A"}</div>
                </div>
                <div>
                  <strong>Status:</strong>
                  <Badge variant={viewingLocation.active ? "default" : "secondary"}>
                    {viewingLocation.active ? "Active" : "Inactive"}
                  </Badge>
                </div>
                <div>
                  <strong>Contact Person:</strong>
                  <div className="text-muted-foreground">{viewingLocation.contact_person || "N/A"}</div>
                </div>
                <div>
                  <strong>Phone:</strong>
                  <div className="text-muted-foreground">{viewingLocation.phone || "N/A"}</div>
                </div>
                <div className="col-span-2">
                  <strong>Email:</strong>
                  <div className="text-muted-foreground">{viewingLocation.email || "N/A"}</div>
                </div>
                <div className="col-span-2">
                  <strong>Address:</strong>
                  <div className="text-muted-foreground">{viewingLocation.address || "N/A"}</div>
                </div>
                <div>
                  <strong>Created:</strong>
                  <div className="text-muted-foreground">
                    {new Date(viewingLocation.created_at).toLocaleDateString()}
                  </div>
                </div>
                <div>
                  <strong>Updated:</strong>
                  <div className="text-muted-foreground">
                    {viewingLocation.updated_at ? new Date(viewingLocation.updated_at).toLocaleDateString() : "N/A"}
                  </div>
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setViewDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
