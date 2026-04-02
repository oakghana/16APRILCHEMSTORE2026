"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TrendingUp, BarChart3 } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export function InventoryManagementCombined() {
  return (
    <Tabs defaultValue="stock" className="w-full">
      <TabsList className="grid w-full grid-cols-2 bg-muted/50">
        <TabsTrigger value="stock" className="text-sm">
          <TrendingUp className="h-4 w-4 mr-2" />
          Stock Levels
        </TabsTrigger>
        <TabsTrigger value="reports" className="text-sm">
          <BarChart3 className="h-4 w-4 mr-2" />
          Reports & Allocations
        </TabsTrigger>
      </TabsList>

      <div className="mt-4">
        <TabsContent value="stock" className="mt-0 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Stock Levels</CardTitle>
              <CardDescription>View and manage inventory stock levels across all locations</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">Stock inventory dashboard coming soon.</p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="reports" className="mt-0 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Reports & Allocations</CardTitle>
              <CardDescription>Generate reports and manage chemical allocations</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">Reports and allocations dashboard coming soon.</p>
            </CardContent>
          </Card>
        </TabsContent>
      </div>
    </Tabs>
  )
}
