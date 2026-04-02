"use client"

import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Package, FileText } from "lucide-react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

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
          <Card>
            <CardHeader>
              <CardTitle>Issue Chemicals</CardTitle>
              <CardDescription>Issue chemicals from inventory to requesters</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">Chemical issuance dashboard coming soon.</p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="requisitions" className="mt-0">
          <Card>
            <CardHeader>
              <CardTitle>Requisitions</CardTitle>
              <CardDescription>Submit and manage chemical requisitions</CardDescription>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground">Requisitions management dashboard coming soon.</p>
            </CardContent>
          </Card>
        </TabsContent>
      </div>
    </Tabs>
  )
}
