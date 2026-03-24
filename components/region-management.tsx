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
import { Plus, Edit, PowerOff, Globe, Search } from "lucide-react"
import { toast } from "sonner"

interface Region {
  id: number
  name: string
  code: string
  created_at: string
  updated_at: string
}

export function RegionManagement() {
  const [regions, setRegions] = useState<Region[]>([])
  const [filteredRegions, setFilteredRegions] = useState<Region[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingRegion, setEditingRegion] = useState<Region | null>(null)
  const [searchTerm, setSearchTerm] = useState("")

  const [formData, setFormData] = useState({
    name: "",
    code: "",
  })

  useEffect(() => {
    loadRegions()
  }, [])

  useEffect(() => {
    filterRegions()
  }, [regions, searchTerm])

  const filterRegions = () => {
    let filtered = regions

    if (searchTerm) {
      filtered = filtered.filter(
        (region) =>
          region.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          region.code.toLowerCase().includes(searchTerm.toLowerCase()),
      )
    }

    setFilteredRegions(filtered)
  }

  const loadRegions = async () => {
    try {
      console.log("[v0] Loading regions...")
      const supabase = createClient()

      const { data, error } = await supabase
        .from("qcc_regions")
        .select("*")
        .order("created_at", { ascending: false })

      if (error) {
        console.error("[v0] Error loading regions:", error)
        throw error
      }

      console.log("[v0] Regions loaded successfully:", data?.length)
      setRegions(data || [])
    } catch (error) {
      console.error("Error loading regions:", error)
      toast.error("Failed to load regions. Please try again.", {
        position: "bottom-left",
      })
    } finally {
      setLoading(false)
    }
  }

  const resetForm = () => {
    setFormData({
      name: "",
      code: "",
    })
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.name.trim() || !formData.code.trim()) {
      toast.error("Please fill in all required fields.", {
        position: "bottom-left",
      })
      return
    }

    try {
      const supabase = createClient()

      if (editingRegion) {
        const { error } = await supabase
          .from("qcc_regions")
          .update({
            name: formData.name,
            code: formData.code,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingRegion.id)

        if (error) throw error

        toast.success("Region updated successfully.", {
          position: "bottom-left",
        })
      } else {
        const { error } = await supabase.from("qcc_regions").insert({
          name: formData.name,
          code: formData.code,
        })

        if (error) throw error

        toast.success("Region created successfully.", {
          position: "bottom-left",
        })
      }

      setDialogOpen(false)
      setEditingRegion(null)
      resetForm()
      loadRegions()
    } catch (error) {
      console.error("Error saving region:", error)
      toast.error("Failed to save region. Please try again.", {
        position: "bottom-left",
      })
    }
  }

  const handleEdit = (region: Region) => {
    setEditingRegion(region)
    setFormData({
      name: region.name,
      code: region.code,
    })
    setDialogOpen(true)
  }

  const handleDeactivate = async (regionId: number) => {
    if (!confirm("Are you sure you want to deactivate this region?")) return

    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("qcc_regions")
        .update({ active: false, updated_at: new Date().toISOString() })
        .eq("id", regionId)

      if (error) throw error

      toast.success("Region deactivated successfully.", {
        position: "bottom-left",
      })

      loadRegions()
    } catch (error) {
      console.error("Error deactivating region:", error)
      toast.error("Failed to deactivate region. Please try again.", {
        position: "bottom-left",
      })
    }
  }

  if (loading) {
    return (
      <Card className="slack-shadow border-border/50 bg-card/50 backdrop-blur-sm">
        <CardContent className="p-6">
          <div className="flex items-center justify-center">
            <div className="text-muted-foreground">Loading regions...</div>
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
              <Globe className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle className="text-lg font-semibold text-foreground">Region Management</CardTitle>
              <CardDescription className="text-sm text-muted-foreground">
                Manage operational regions for the system
              </CardDescription>
            </div>
          </div>
          <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogTrigger asChild>
              <Button
                onClick={() => {
                  setEditingRegion(null)
                  resetForm()
                }}
                className="gap-2 bg-primary hover:bg-primary/90"
              >
                <Plus className="h-4 w-4" />
                Add Region
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-md slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
              <DialogHeader className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Globe className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-semibold">
                      {editingRegion ? "Edit Region" : "Add New Region"}
                    </DialogTitle>
                    <DialogDescription className="text-sm text-muted-foreground">
                      {editingRegion ? "Update region information" : "Create a new operational region"}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="name" className="text-sm font-medium">
                    Region Name *
                  </Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g., Northern Region"
                    className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="code" className="text-sm font-medium">
                    Region Code *
                  </Label>
                  <Input
                    id="code"
                    value={formData.code}
                    onChange={(e) => setFormData({ ...formData, code: e.target.value.toUpperCase() })}
                    placeholder="e.g., NR"
                    maxLength={10}
                    className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                    required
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
                  <Button
                    type="submit"
                    className="bg-primary hover:bg-primary/90"
                  >
                    {editingRegion ? "Update" : "Create"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Search Bar */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search regions by name or code..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 bg-background/50 border-border/50"
          />
        </div>

        {/* Regions Table */}
        <div className="overflow-x-auto border border-border/50 rounded-lg">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow className="border-border/50 hover:bg-transparent">
                <TableHead className="font-semibold text-foreground">Region Name</TableHead>
                <TableHead className="font-semibold text-foreground">Code</TableHead>
                <TableHead className="font-semibold text-foreground">Created</TableHead>
                <TableHead className="text-right font-semibold text-foreground">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredRegions.length === 0 ? (
                <TableRow className="border-border/50 hover:bg-muted/30">
                  <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                    No regions found. Create your first region to get started.
                  </TableCell>
                </TableRow>
              ) : (
                filteredRegions.map((region) => (
                  <TableRow key={region.id} className="border-border/50 hover:bg-muted/50 transition-colors">
                    <TableCell className="font-medium text-foreground">{region.name}</TableCell>
                    <TableCell>
                      <Badge variant="outline" className="font-mono">{region.code}</Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {new Date(region.created_at).toLocaleDateString()}
                    </TableCell>
                    <TableCell className="text-right space-x-2">
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleEdit(region)}
                        className="h-8 w-8 p-0 hover:bg-primary/10"
                      >
                        <Edit className="h-4 w-4 text-primary" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeactivate(region.id)}
                        className="h-8 w-8 p-0 hover:bg-destructive/10"
                        title="Deactivate region"
                      >
                        <PowerOff className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>

        {/* Summary */}
        <div className="pt-4 border-t border-border/50">
          <p className="text-sm text-muted-foreground">
            Total regions: <span className="font-semibold text-foreground">{filteredRegions.length}</span>
          </p>
        </div>
      </CardContent>
    </Card>
  )
}
