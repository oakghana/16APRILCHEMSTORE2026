"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Edit, Trash2, Package } from "lucide-react"
import { supabase } from "@/lib/supabase/client"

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
}

interface ChemicalListProps {
  searchTerm: string
  onStatsUpdate: () => void
}

export function ChemicalList({ searchTerm, onStatsUpdate }: ChemicalListProps) {
  const [chemicals, setChemicals] = useState<Chemical[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadChemicals()
  }, [searchTerm])

  const loadChemicals = async () => {
    try {
      setLoading(true)
      let query = supabase.from("chemicals").select("*").eq("active", true).order("name")

      if (searchTerm) {
        query = query.ilike("name", `%${searchTerm}%`)
      }

      const { data, error } = await query

      if (error) {
        console.error("Error loading chemicals:", error)
        return
      }

      setChemicals(data || [])
    } catch (error) {
      console.error("Error loading chemicals:", error)
    } finally {
      setLoading(false)
    }
  }

  const handleDelete = async (id: number) => {
    if (!confirm("Are you sure you want to delete this chemical?")) {
      return
    }

    try {
      const { error } = await supabase.from("chemicals").update({ active: false }).eq("id", id)

      if (error) {
        console.error("Error deleting chemical:", error)
        return
      }

      loadChemicals()
      onStatsUpdate()
    } catch (error) {
      console.error("Error deleting chemical:", error)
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
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Package className="h-5 w-5" />
          Chemical Inventory
        </CardTitle>
        <CardDescription>Manage your chemical inventory with detailed information and safety notes</CardDescription>
      </CardHeader>
      <CardContent>
        {chemicals.length === 0 ? (
          <div className="text-center py-8">
            <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
            <h3 className="text-lg font-medium mb-2">No chemicals found</h3>
            <p className="text-muted-foreground mb-4">
              {searchTerm
                ? "No chemicals match your search criteria."
                : "Start by adding your first chemical to the inventory."}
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
                    <TableCell className="max-w-xs truncate">{chemical.safety_notes}</TableCell>
                    <TableCell>
                      <Badge variant={chemical.active ? "default" : "secondary"}>
                        {chemical.active ? "Active" : "Inactive"}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex items-center justify-end gap-2">
                        <Button variant="ghost" size="sm">
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => handleDelete(chemical.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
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
  )
}
