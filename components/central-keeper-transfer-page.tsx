"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { RegionalStockTransfer } from "@/components/regional-stock-transfer"
import { StockTransfer } from "@/components/stock-transfer"
import { InterTransferWorkflow } from "@/components/inter-transfer-workflow"

export function CentralKeeperTransferPage() {
  return (
    <div className="space-y-4">
      <Card>
        <CardHeader className="pb-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-lg">Central Keeper Transfer Desk</CardTitle>
            <Badge variant="secondary" className="text-xs font-semibold">
              Central/Nsawam Transfer Mode
            </Badge>
          </div>
          <CardDescription>
            Special transfer workspace for Head Office Central Store Keeper and Nsawam Stores Keeper.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Tabs defaultValue="approved-transfer-requests" className="space-y-4">
            <TabsList>
              <TabsTrigger value="approved-transfer-requests">Approved Transfer Requests</TabsTrigger>
              <TabsTrigger value="regional-stock">Regional Stocks</TabsTrigger>
              <TabsTrigger value="inter-transfer">Inter-Transfer Workflow</TabsTrigger>
            </TabsList>

            <TabsContent value="approved-transfer-requests" className="space-y-4">
              <StockTransfer />
            </TabsContent>

            <TabsContent value="regional-stock" className="space-y-4">
              <RegionalStockTransfer />
            </TabsContent>

            <TabsContent value="inter-transfer" className="space-y-4">
              <InterTransferWorkflow />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  )
}
