"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { TrendingUp, BarChart3 } from "lucide-react"
import dynamic from "next/dynamic"
import { ModuleLoadingFallback } from "@/components/module-loading-fallback"

const LoadingFallback = () => <ModuleLoadingFallback />

const StockLevelDisplay = dynamic(
  () => import("@/components/stock-level-display").then(mod => ({ default: mod.StockLevelDisplay })),
  { loading: LoadingFallback, ssr: false }
)

const CustomReports = dynamic(
  () => import("@/components/custom-reports").then(mod => ({ default: mod.CustomReports })),
  { loading: LoadingFallback, ssr: false }
)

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
          <StockLevelDisplay />
        </TabsContent>

        <TabsContent value="reports" className="mt-0 space-y-4">
          <CustomReports />
        </TabsContent>
      </div>
    </Tabs>
  )
}
