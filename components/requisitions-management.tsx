"use client"

import { useState, useEffect } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Package, FileText } from "lucide-react"
import { StorekeeperIssuanceDashboard } from "@/components/storekeeper-issuance-dashboard"
import { ChemicalRequisitionForm } from "@/components/chemical-requisition-form"

interface RequisitionsManagementProps {
  isHOD?: boolean
  onStartIssuance?: (requisitionId: string) => void
  preselectedRequisitionId?: number
}

export function RequisitionsManagement({ 
  isHOD = false, 
  onStartIssuance,
  preselectedRequisitionId 
}: RequisitionsManagementProps) {
  const [activeTab, setActiveTab] = useState<string>("issue-chemicals")

  // Auto-switch to issue-chemicals tab when preselectedRequisitionId changes
  useEffect(() => {
    if (preselectedRequisitionId) {
      setActiveTab("issue-chemicals")
    }
  }, [preselectedRequisitionId])

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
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
            onStartIssuance={(reqId) => {
              setActiveTab("issue-chemicals")
              onStartIssuance?.(reqId?.toString())
            }}
            isHOD={isHOD}
          />
        </TabsContent>
      </div>
    </Tabs>
  )
}
