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
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Plus, Edit, Trash2, MapPin } from "lucide-react"
import { useToast } from "@/hooks/use-toast"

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
  qcc_regions?: {
    name: string
  }
}

interface Region {
  id: number
  name: string
  code: string
}

export function LocationManagement() {
  const [locations, setLocations] = useState<Location[]>([])
  const [regions, setRegions] = useState<Region[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingLocation, setEditingLocation] = useState<Location | null>(null)
  const { toast } = useToast()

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

  const loadLocations = async () => {
    const supabase = createClient()
    const { data, error } = await supabase
      .from("qcc_locations")
      .select(`
        *,
        qcc_regions (name)
      `)
      .order("created_at", { ascending: false })

    if (error) {
      toast({
        title: "Error",
        description: "Failed to load locations",
        variant: "destructive",
      })
    } else {
      setLocations(data || [])
    }
    setLoading(false)
  }

  const loadRegions = async () => {
    const supabase = createClient()
    const { data } = await supabase.from("qcc_regions").select("*").order("name")
    setRegions(data || [])
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    const supabase = createClient()

    try {
      if (editingLocation) {
        // Update location
        const { error } = await supabase
          .from("qcc_locations")
          .update({
            name: formData.name,
            type: formData.type,
            address: formData.address,
            phone: formData.phone,
            email: formData.email,
            contact_person: formData.contact_person,
            region_id: Number.parseInt(formData.region_id),
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingLocation.id)

        if (error) throw error
        toast({
          title: "Success",
          description: "Location updated successfully",
        })
      } else {
        // Create new location
        const { error } = await supabase.from("qcc_locations").insert({
          name: formData.name,
          type: formData.type,
          address: formData.address,
          phone: formData.phone,
          email: formData.email,
          contact_person: formData.contact_person,
          region_id: Number.parseInt(formData.region_id),
          active: true,
        })

        if (error) throw error
        toast({
          title: "Success",
          description: "Location created successfully",
        })
      }

      setDialogOpen(false)
      setEditingLocation(null)
      setFormData({
        name: "",
        type: "",
        address: "",
        phone: "",
        email: "",
        contact_person: "",
        region_id: "",
      })
      loadLocations()
    } catch (error) {
      toast({
        title: "Error",
        description: "Failed to save location",
        variant: "destructive",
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
      region_id: location.region_id?.toString() || "",
    })
    setDialogOpen(true)
  }

  const handleDelete = async (locationId: number) => {
    if (!confirm("Are you sure you want to delete this location?")) return

    const supabase = createClient()
    const { error } = await supabase.from("qcc_locations").update({ active: false }).eq("id", locationId)

    if (error) {
      toast({
        title: "Error",
        description: "Failed to delete location",
        variant: "destructive",
      })
    } else {
      toast({
        title: "Success",
        description: "Location deleted successfully",
      })
      loadLocations()
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <MapPin className="h-5 w-5" />
              Location Management
            </CardTitle>
            <CardDescription>Manage QCC locations and facilities</CardDescription>
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button
                onClick={() => {
                  setEditingLocation(null)
                  setFormData({
                    name: "",
                    type: "",
                    address: "",
                    phone: "",
                    email: "",
                    contact_person: "",
                    region_id: "",
                  })
                }}
              >
                <Plus className="h-4 w-4 mr-2" />
                Add Location
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md">
              <DialogHeader>
                <DialogTitle>{editingLocation ? "Edit Location" : "Add New Location"}</DialogTitle>
                <DialogDescription>
                  {editingLocation ? "Update location information" : "Create a new QCC location"}
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Location Name</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="type">Type</Label>
                  <Select value={formData.type} onValueChange={(value) => setFormData({ ...formData, type: value })}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Head Office">Head Office</SelectItem>
                      <SelectItem value="Regional Office">Regional Office</SelectItem>
                      <SelectItem value="District Office">District Office</SelectItem>
                      <SelectItem value="Store">Store</SelectItem>
                      <SelectItem value="Warehouse">Warehouse</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="region">Region</Label>
                  <Select
                    value={formData.region_id}
                    onValueChange={(value) => setFormData({ ...formData, region_id: value })}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Select region" />
                    </SelectTrigger>
                    <SelectContent>
                      {regions.map((region) => (
                        <SelectItem key={region.id} value={region.id.toString()}>
                          {region.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="address">Address</Label>
                  <Input
                    id="address"
                    value={formData.address}
                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone</Label>
                  <Input
                    id="phone"
                    value={formData.phone}
                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Email</Label>
                  <Input
                    id="email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="contact_person">Contact Person</Label>
                  <Input
                    id="contact_person"
                    value={formData.contact_person}
                    onChange={(e) => setFormData({ ...formData, contact_person: e.target.value })}
                  />
                </div>
                <Button type="submit" className="w-full">
                  {editingLocation ? "Update Location" : "Create Location"}
                </Button>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Region</TableHead>
                <TableHead>Contact Person</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {locations.map((location) => (
                <TableRow key={location.id}>
                  <TableCell className="font-medium">{location.name}</TableCell>
                  <TableCell>
                    <Badge variant="outline">{location.type}</Badge>
                  </TableCell>
                  <TableCell>{location.qcc_regions?.name}</TableCell>
                  <TableCell>{location.contact_person}</TableCell>
                  <TableCell>{location.phone}</TableCell>
                  <TableCell>
                    <Badge variant={location.active ? "default" : "secondary"}>
                      {location.active ? "Active" : "Inactive"}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" size="sm" onClick={() => handleEdit(location)}>
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => handleDelete(location.id)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </CardContent>
    </Card>
  )
}
