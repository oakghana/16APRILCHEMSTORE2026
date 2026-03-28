'use client'

import { useState, useEffect } from 'react'
import { useAuth } from '@/lib/auth'
import { usePermissions } from '@/lib/permissions'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { UserDepartmentInspection } from '@/components/user-department-inspection'
import { AuditDepartmentInspection } from '@/components/audit-department-inspection'
import { SecurityDepartmentInspection } from '@/components/security-department-inspection'
import { ProcurementDepartmentInspection } from '@/components/procurement-department-inspection'
import { InspectionStatusDashboard } from '@/components/inspection-status-dashboard'
import { StorekeeperReceiptCompletion } from '@/components/storekeeper-receipt-completion'

export default function ChemicalReceiptInspectionPage() {
  const { user } = useAuth()
  const permissions = usePermissions()
  const supabase = createClient()
  const [inspections, setInspections] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (user) {
      loadInspections()
    }
  }, [user])

  const loadInspections = async () => {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from('chemical_receipt_inspections')
        .select('*')
        .order('created_at', { ascending: false })

      if (error) throw error
      setInspections(data || [])
    } catch (error) {
      console.error('Error loading inspections:', error)
    } finally {
      setLoading(false)
    }
  }

  if (!user) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Card>
          <CardContent className="pt-6">
            <p>Please log in to access the inspection system.</p>
          </CardContent>
        </Card>
      </div>
    )
  }

  const userRole = user.user_roles?.name

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold tracking-tight">Chemical Receipt Inspection Workflow</h1>
        <p className="text-gray-600">Multi-department inspection and approval system</p>
      </div>

      <Tabs defaultValue="dashboard" className="w-full">
        <TabsList className="grid w-full grid-cols-6">
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          {userRole === 'User Department' && <TabsTrigger value="user-dept">Your Department</TabsTrigger>}
          {userRole === 'Audit Department' && <TabsTrigger value="audit">Audit Review</TabsTrigger>}
          {userRole === 'Security Department' && <TabsTrigger value="security">Security Review</TabsTrigger>}
          {userRole === 'Procurement Department' && <TabsTrigger value="procurement">Procurement Review</TabsTrigger>}
          {userRole === 'Head Office Central Stores Keeper' && <TabsTrigger value="storekeeper">Receipt Completion</TabsTrigger>}
        </TabsList>

        <TabsContent value="dashboard" className="space-y-4">
          <InspectionStatusDashboard inspections={inspections} />
        </TabsContent>

        {userRole === 'User Department' && (
          <TabsContent value="user-dept" className="space-y-4">
            <UserDepartmentInspection onUpdate={loadInspections} />
          </TabsContent>
        )}

        {userRole === 'Audit Department' && (
          <TabsContent value="audit" className="space-y-4">
            <AuditDepartmentInspection onUpdate={loadInspections} />
          </TabsContent>
        )}

        {userRole === 'Security Department' && (
          <TabsContent value="security" className="space-y-4">
            <SecurityDepartmentInspection onUpdate={loadInspections} />
          </TabsContent>
        )}

        {userRole === 'Procurement Department' && (
          <TabsContent value="procurement" className="space-y-4">
            <ProcurementDepartmentInspection onUpdate={loadInspections} />
          </TabsContent>
        )}

        {userRole === 'Head Office Central Stores Keeper' && (
          <TabsContent value="storekeeper" className="space-y-4">
            <StorekeeperReceiptCompletion onUpdate={loadInspections} />
          </TabsContent>
        )}
      </Tabs>
    </div>
  )
}
