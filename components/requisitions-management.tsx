"use client"

import { useState, useEffect } from "react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Package, FileText, CheckCircle2, Eye } from "lucide-react"
import { StorekeeperIssuanceDashboard } from "@/components/storekeeper-issuance-dashboard"
import { ChemicalRequisitionForm } from "@/components/chemical-requisition-form"
import { HODApprovals } from "@/components/hod-approvals"
import { AllRequisitionsView } from "@/components/all-requisitions-view"

interface RequisitionsManagementProps {
  isHOD?: boolean
  onStartIssuance?: (requisitionId: string) => void
  preselectedRequisitionId?: number
  user?: any
  department?: string
}

export function RequisitionsManagement({ 
  isHOD = false, 
  onStartIssuance,
  preselectedRequisitionId,
  user,
  department,
  isHOCentralKeeper = false,
  isRegionalKeeper = false
}: RequisitionsManagementProps & { isHOCentralKeeper?: boolean; isRegionalKeeper?: boolean }) {
  const [activeTab, setActiveTab] = useState<string>("issue-chemicals")

  // Auto-switch to issue-chemicals tab when preselectedRequisitionId changes
  useEffect(() => {
    if (preselectedRequisitionId) {
      setActiveTab("issue-chemicals")
    }
  }, [preselectedRequisitionId])

  return (
    <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
      <TabsList className={`grid w-full ${isHOD ? "grid-cols-3" : isHOCentralKeeper || isRegionalKeeper ? "grid-cols-3" : "grid-cols-2"} bg-muted/50`}>
        {isHOD && (
          <TabsTrigger value="approvals" className="text-sm">
            <CheckCircle2 className="h-4 w-4 mr-2" />
            Approvals
          </TabsTrigger>
        )}
        <TabsTrigger value="issue-chemicals" className="text-sm">
          <Package className="h-4 w-4 mr-2" />
          Issue Chemicals
        </TabsTrigger>
        <TabsTrigger value="requisitions" className="text-sm">
          <FileText className="h-4 w-4 mr-2" />
          Requisitions
        </TabsTrigger>
        {(isHOCentralKeeper || isRegionalKeeper) && (
          <TabsTrigger value="all-requisitions" className="text-sm">
            <Eye className="h-4 w-4 mr-2" />
            All Requisitions
          </TabsTrigger>
        )}
      </TabsList>

      <div className="mt-4">
        {isHOD && (
          <TabsContent value="approvals" className="mt-0">
            <HODApprovals user={user} department={department || ""} />
          </TabsContent>
        )}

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

        {(isHOCentralKeeper || isRegionalKeeper) && (
          <TabsContent value="all-requisitions" className="mt-0">
            <AllRequisitionsView
              user={user}
              isHeadOfficeKeeper={isHOCentralKeeper}
              isRegionalKeeper={isRegionalKeeper}
            />
          </TabsContent>
        )}
      </div>
    </Tabs>
  )
}
