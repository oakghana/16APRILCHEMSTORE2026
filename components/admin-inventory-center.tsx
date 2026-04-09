"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { AddChemicalDialog } from "@/components/add-chemical-dialog"
import { ChemicalList } from "@/components/chemical-list"
import { Search, Package } from "lucide-react"

export function AdminInventoryCenter() {
  const [searchTerm, setSearchTerm] = useState("")
  const [showAddDialog, setShowAddDialog] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)

  const refreshInventory = () => {
    setReloadKey((prev) => prev + 1)
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2">
            <Package className="h-5 w-5" />
            Inventory Management
          </CardTitle>
          <CardDescription>
            Manage chemical stock thresholds (min/max), activate/deactivate chemicals, and maintain inventory records.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search chemicals..."
              className="pl-9"
            />
          </div>
        </CardContent>
      </Card>

      <ChemicalList
        key={reloadKey}
        searchTerm={searchTerm}
        onStatsUpdate={refreshInventory}
        showAddDialog={showAddDialog}
        setShowAddDialog={setShowAddDialog}
      />

      <AddChemicalDialog
        open={showAddDialog}
        onOpenChange={setShowAddDialog}
        onSuccess={refreshInventory}
      />
    </div>
  )
}
