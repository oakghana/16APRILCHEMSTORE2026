"use client"

import type React from "react"
import { useState, useEffect, useCallback } from "react"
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
import { Plus, Edit, PowerOff, Globe, Search, RotateCcw } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "sonner"

interface Region {
  id: number
  name: string
  code: string
  created_at: string
  updated_at: string
  active?: boolean
}

export function RegionManagement() {
  const [regions, setRegions] = useState<Region[]>([])
  const [deactivatedRegions, setDeactivatedRegions] = useState<Region[]>([])
  const [deactivatedLoading, setDeactivatedLoading] = useState(false)
  const [filteredRegions, setFilteredRegions] = useState<Region[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingRegion, setEditingRegion] = useState<Region | null>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [activeTab, setActiveTab] = useState("active")

  const [formData, setFormData] = useState({
    name: "",
    code: "",
  })

  const loadRegions = useCallback(async () => {
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("qcc_regions")
        .select("*")
        .or("active.is.null,active.eq.true")
        .order("created_at", { ascending: false })
      if (error) throw error
      setRegions(data || [])
    } catch (error) {
      toast.error("Failed to load regions. Please try again.", { position: "bottom-left" })
    } finally {
      setLoading(false)
    }
  }, [])

  const loadDeactivatedRegions = useCallback(async () => {
    try {
      setDeactivatedLoading(true)
      const supabase = createClient()
      const { data, error } = await supabase
        .from("qcc_regions")
        .select("*")
        .eq("active", false)
        .order("name")
      if (error) throw error
      setDeactivatedRegions(data || [])
    } catch (error) {
      toast.error("Failed to load deactivated regions.", { position: "bottom-left" })
    } finally {
      setDeactivatedLoading(false)
    }
  }, [])

  const filterRegions = useCallback(() => {
    let filtered = regions

    if (searchTerm) {
      filtered = filtered.filter(
        (region) =>
          region.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          region.code.toLowerCase().includes(searchTerm.toLowerCase()),
      )
    }

    setFilteredRegions(filtered)
  }, [regions, searchTerm])

  useEffect(() => {
    loadRegions()
  }, [loadRegions])

  useEffect(() => {
    if (activeTab === "deactivated") loadDeactivatedRegions()
  }, [activeTab, loadDeactivatedRegions])

  useEffect(() => {
    filterRegions()
  }, [filterRegions])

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
      toast.success("Region deactivated successfully.", { position: "bottom-left" })
      loadRegions()
    } catch (error) {
      toast.error("Failed to deactivate region. Please try again.", { position: "bottom-left" })
    }
  }

  const handleRestore = async (regionId: number, regionName: string) => {
    if (!confirm(`Restore "${regionName}" and make it active again?`)) return
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("qcc_regions")
        .update({ active: true, updated_at: new Date().toISOString() })
        .eq("id", regionId)
      if (error) throw error
      toast.success(`"${regionName}" has been restored successfully.`, { position: "bottom-left" })
      loadDeactivatedRegions()
      loadRegions()
    } catch (error) {
      toast.error("Failed to restore region.", { position: "bottom-left" })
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
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-2">
            <TabsTrigger value="active">
              Active
              <Badge variant="secondary" className="ml-2 text-xs">{filteredRegions.length}</Badge>
            </TabsTrigger>
            <TabsTrigger value="deactivated">
              Deactivated
              {deactivatedRegions.length > 0 && (
                <Badge variant="outline" className="ml-2 text-xs">{deactivatedRegions.length}</Badge>
              )}
            </TabsTrigger>
          </TabsList>

          <TabsContent value="active" className="space-y-4">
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
          </TabsContent>

          <TabsContent value="deactivated">
            {deactivatedLoading ? (
              <div className="flex items-center justify-center py-8 text-muted-foreground">Loading deactivated regions...</div>
            ) : deactivatedRegions.length === 0 ? (
              <div className="text-center py-8">
                <Globe className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-medium mb-2">No deactivated regions</h3>
                <p className="text-muted-foreground">Deactivated regions will appear here and can be restored.</p>
              </div>
            ) : (
              <div className="overflow-x-auto border border-border/50 rounded-lg">
                <Table>
                  <TableHeader className="bg-muted/50">
                    <TableRow className="border-border/50 hover:bg-transparent">
                      <TableHead className="font-semibold text-foreground">Region Name</TableHead>
                      <TableHead className="font-semibold text-foreground">Code</TableHead>
                      <TableHead className="font-semibold text-foreground">Deactivated</TableHead>
                      <TableHead className="text-right font-semibold text-foreground">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {deactivatedRegions.map((region) => (
                      <TableRow key={region.id} className="border-border/50 hover:bg-muted/50 opacity-75">
                        <TableCell className="font-medium text-foreground">{region.name}</TableCell>
                        <TableCell>
                          <Badge variant="outline" className="font-mono">{region.code}</Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {region.updated_at ? new Date(region.updated_at).toLocaleDateString() : "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleRestore(region.id, region.name)}
                            className="h-8 w-8 p-0 hover:bg-primary/10 text-primary"
                            title="Restore region"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </Button>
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
    </Card>
  )
}
