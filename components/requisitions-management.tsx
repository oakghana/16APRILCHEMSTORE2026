"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Package, FileText } from "lucide-react"
import { StorekeeperIssuanceDashboard } from "@/components/storekeeper-issuance-dashboard"
import { ChemicalRequisitionForm } from "@/components/chemical-requisition-form"

interface RequisitionsManagementProps {
  isHOD?: boolean
  onStartIssuance?: (requisitionId: string) => void
  preselectedRequisitionId?: string
}

export function RequisitionsManagement({ 
  isHOD = false, 
  onStartIssuance,
  preselectedRequisitionId 
}: RequisitionsManagementProps) {
  return (
    <Tabs defaultValue="issue-chemicals" className="w-full">
      <TabsList className="grid w-full grid-cols-2 bg-muted/50">
        <TabsTrigger value="issue-chemicals" className="text-sm">
          <Package className="h-4 w-4 mr-2" />
          Issue Chemicals
        </TabsTrigger>
        <TabsTrigger value="requisitions" className="text-sm">
          <FileText className="h-4 w-4 mr-2" />
          Requisitions
        </TabsTrigger>
      </TabsList>

      <div className="mt-4">
        <TabsContent value="issue-chemicals" className="mt-0">
          <StorekeeperIssuanceDashboard 
            preselectedRequisitionId={preselectedRequisitionId}
            onStartIssuance={onStartIssuance || (() => {})}
          />
        </TabsContent>

        <TabsContent value="requisitions" className="mt-0">
          <ChemicalRequisitionForm
            onStartIssuance={onStartIssuance || (() => {})}
            isHOD={isHOD}
          />
        </TabsContent>
      </div>
    </Tabs>
  )
}
