"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase-client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { useToast } from "@/hooks/use-toast"
import { Edit2, Save, X } from "lucide-react"

interface ChemicalStock {
  id: number
  chemical_id: number
  chemical_name: string
  location_id: number
  location_name: string
  current_stock: number
  minimum_stock: number | null
  maximum_stock: number | null
  unit_price: number
}

export function ChemicalStockLevels() {
  const [stocks, setStocks] = useState<ChemicalStock[]>([])
  const [editing, setEditing] = useState<number | null>(null)
  const [editValues, setEditValues] = useState<{ min: number | null; max: number | null }>({})
  const [loading, setLoading] = useState(true)
  const { toast } = useToast()

  useEffect(() => {
    loadStockLevels()
  }, [])

  const loadStockLevels = async () => {
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("chemical_stock")
        .select(`
          id,
          chemical_id,
          location_id,
          current_stock,
          minimum_stock,
          maximum_stock,
          unit_price,
          chemicals(name),
          qcc_locations(name)
        `)
        .order("created_at", { ascending: false })

      if (error) throw error

      const formatted = data?.map((s: any) => ({
        id: s.id,
        chemical_id: s.chemical_id,
        chemical_name: s.chemicals?.name || "Unknown",
        location_id: s.location_id,
        location_name: s.qcc_locations?.name || "Unknown",
        current_stock: s.current_stock,
        minimum_stock: s.minimum_stock,
        maximum_stock: s.maximum_stock,
        unit_price: s.unit_price,
      })) || []

      setStocks(formatted)
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" })
    } finally {
      setLoading(false)
    }
  }

  const handleEditClick = (stock: ChemicalStock) => {
    setEditing(stock.id)
    setEditValues({ min: stock.minimum_stock, max: stock.maximum_stock })
  }

  const handleSave = async (stockId: number) => {
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("chemical_stock")
        .update({
          minimum_stock: editValues.min,
          maximum_stock: editValues.max,
          updated_at: new Date().toISOString(),
        })
        .eq("id", stockId)

      if (error) throw error

      toast({ title: "Success", description: "Stock levels updated successfully" })
      setEditing(null)
      loadStockLevels()
    } catch (err: any) {
      toast({ title: "Error", description: err.message, variant: "destructive" })
    }
  }

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="outline" size="sm">Manage Stock Levels</Button>
      </DialogTrigger>
      <DialogContent className="max-w-4xl max-h-[95vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Set Minimum & Maximum Stock Levels</DialogTitle>
        </DialogHeader>

        {loading ? (
          <div className="text-center py-8">Loading stock levels...</div>
        ) : stocks.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">No chemical stock found</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Chemical</TableHead>
                <TableHead>Location</TableHead>
                <TableHead className="text-right">Current Stock</TableHead>
                <TableHead className="text-right">Min Level</TableHead>
                <TableHead className="text-right">Max Level</TableHead>
                <TableHead className="text-center">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {stocks.map((stock) => (
                <TableRow key={stock.id}>
                  <TableCell className="font-medium">{stock.chemical_name}</TableCell>
                  <TableCell>{stock.location_name}</TableCell>
                  <TableCell className="text-right">{stock.current_stock}</TableCell>
                  <TableCell className="text-right">
                    {editing === stock.id ? (
                      <Input
                        type="number"
                        min="0"
                        value={editValues.min || ""}
                        onChange={(e) =>
                          setEditValues({
                            ...editValues,
                            min: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="h-8 w-20 text-right"
                        placeholder="Min"
                      />
                    ) : (
                      stock.minimum_stock || "-"
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    {editing === stock.id ? (
                      <Input
                        type="number"
                        min="0"
                        value={editValues.max || ""}
                        onChange={(e) =>
                          setEditValues({
                            ...editValues,
                            max: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="h-8 w-20 text-right"
                        placeholder="Max"
                      />
                    ) : (
                      stock.maximum_stock || "-"
                    )}
                  </TableCell>
                  <TableCell className="text-center">
                    {editing === stock.id ? (
                      <div className="flex gap-2 justify-center">
                        <Button
                          size="sm"
                          variant="default"
                          onClick={() => handleSave(stock.id)}
                          className="h-8 px-2"
                        >
                          <Save className="h-4 w-4" />
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditing(null)}
                          className="h-8 px-2"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    ) : (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => handleEditClick(stock)}
                        className="h-8 px-2"
                      >
                        <Edit2 className="h-4 w-4" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </DialogContent>
    </Dialog>
  )
}
