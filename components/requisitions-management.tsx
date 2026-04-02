"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Package, FileText } from "lucide-react"
import dynamic from "next/dynamic"
import { ModuleLoadingFallback } from "@/components/module-loading-fallback"

const LoadingFallback = () => <ModuleLoadingFallback />

const StorekeeperIssuanceDashboard = dynamic(
  () => import("@/components/storekeeper-issuance-dashboard").then(mod => ({ default: mod.StorekeeperIssuanceDashboard })),
  { loading: LoadingFallback, ssr: false }
)

const ChemicalRequisitionForm = dynamic(
  () => import("@/components/chemical-requisition-form").then(mod => ({ default: mod.ChemicalRequisitionForm })),
  { loading: LoadingFallback, ssr: false }
)

interface RequisitionsManagementProps {
  isHOD?: boolean
  onStartIssuance?: () => void
}

export function RequisitionsManagement({ isHOD = false, onStartIssuance }: RequisitionsManagementProps) {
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
          <StorekeeperIssuanceDashboard />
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
