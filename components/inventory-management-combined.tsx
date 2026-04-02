"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TrendingUp, BarChart3 } from "lucide-react"
import { StaffStockDashboard } from "@/components/staff-stock-dashboard"
import { CustomReports } from "@/components/custom-reports"
import { ModernChemicalAllocation } from "@/components/modern-chemical-allocation"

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
          <StaffStockDashboard />
        </TabsContent>

        <TabsContent value="reports" className="mt-0 space-y-4">
          <div className="space-y-6">
            {/* Reports Section */}
            <div>
              <h3 className="text-lg font-semibold mb-4">Reports</h3>
              <CustomReports />
            </div>
            {/* Chemical Allocations Section */}
            <div>
              <h3 className="text-lg font-semibold mb-4">Chemical Allocations</h3>
              <ModernChemicalAllocation />
            </div>
          </div>
        </TabsContent>
      </div>
    </Tabs>
  )
}
