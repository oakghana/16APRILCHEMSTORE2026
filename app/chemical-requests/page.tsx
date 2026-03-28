'use client'

import React from 'react'
import { ChemicalRequestCreation } from '@/components/chemical-request-creation'
import { ChemicalRequestApproval } from '@/components/chemical-request-approval'
import { AlertsCenter } from '@/components/alerts-center'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { usePermissions } from '@/lib/permissions'

export default function ChemicalRequestsPage() {
  const { canCreateDigitalForms, canApproveDigitalForms } = usePermissions()

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Chemical Requests</h1>
          <p className="text-gray-600 mt-1">Multi-level approval workflow for chemical requests</p>
        </div>
        <div className="flex gap-2">
          <AlertsCenter />
          {canCreateDigitalForms() && <ChemicalRequestCreation />}
        </div>
      </div>

      <Tabs defaultValue="approval" className="space-y-4">
        <TabsList>
          {canApproveDigitalForms() && <TabsTrigger value="approval">Approval Queue</TabsTrigger>}
          {canCreateDigitalForms() && <TabsTrigger value="requests">My Requests</TabsTrigger>}
        </TabsList>

        {canApproveDigitalForms() && (
          <TabsContent value="approval">
            <ChemicalRequestApproval />
          </TabsContent>
        )}

        {canCreateDigitalForms() && (
          <TabsContent value="requests">
            <div className="space-y-4">
              <ChemicalRequestApproval />
            </div>
          </TabsContent>
        )}
      </Tabs>
    </div>
  )
}
