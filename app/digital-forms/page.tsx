'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { useAuth } from '@/lib/auth'
import { usePermissions } from '@/lib/permissions'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { MaterialReturnFormComponent } from '@/components/material-return-form'
import { WaybillFormComponent } from '@/components/waybill-form'
import { StoreReceiptVoucherFormComponent } from '@/components/store-receipt-voucher-form'
import { StoresRequisitionFormComponent } from '@/components/stores-requisition-form'
import { DigitalFormsDashboard } from '@/components/digital-forms-dashboard'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AlertTriangle, FileText, Truck, Receipt, Inbox } from 'lucide-react'

export default function DigitalFormsPage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const { canCreateDigitalForms, canAccessDigitalFormsDashboard } = usePermissions()
  const [mounted, setMounted] = useState(false)
  const [activeTab, setActiveTab] = useState('dashboard')

  useEffect(() => {
    setMounted(true)
  }, [])

  useEffect(() => {
    if (mounted && !loading) {
      if (!user) {
        router.push('/auth/login')
      } else if (!canAccessDigitalFormsDashboard()) {
        router.push('/')
      }
    }
  }, [mounted, loading, user, canAccessDigitalFormsDashboard, router])

  if (!mounted || loading) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-gray-500">Loading forms...</p>
        </div>
      </div>
    )
  }

  if (!user || !canAccessDigitalFormsDashboard()) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Card className="max-w-md w-full">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-500" />
              Access Denied
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-gray-600">
              You don&apos;t have permission to access the Digital Forms module. Please contact your administrator.
            </p>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="w-full space-y-6 p-6">
      <div>
        <h1 className="text-3xl font-bold">Digital Forms Management</h1>
        <p className="text-gray-500 mt-2">
          Create and manage digitized forms for Material Returns, Way-Bills, Store Receipts, and Requisitions
        </p>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-5 lg:w-auto">
          <TabsTrigger value="dashboard" className="flex gap-2">
            <FileText className="w-4 h-4" />
            <span className="hidden sm:inline">Dashboard</span>
          </TabsTrigger>
          {canCreateDigitalForms() && (
            <>
              <TabsTrigger value="material-return" className="flex gap-2">
                <Inbox className="w-4 h-4" />
                <span className="hidden sm:inline">Material Return</span>
              </TabsTrigger>
              <TabsTrigger value="waybill" className="flex gap-2">
                <Truck className="w-4 h-4" />
                <span className="hidden sm:inline">Way-Bill</span>
              </TabsTrigger>
              <TabsTrigger value="receipt" className="flex gap-2">
                <Receipt className="w-4 h-4" />
                <span className="hidden sm:inline">Receipt</span>
              </TabsTrigger>
              <TabsTrigger value="requisition" className="flex gap-2">
                <FileText className="w-4 h-4" />
                <span className="hidden sm:inline">Requisition</span>
              </TabsTrigger>
            </>
          )}
        </TabsList>

        <TabsContent value="dashboard" className="space-y-4 mt-6">
          <DigitalFormsDashboard />
        </TabsContent>

        {canCreateDigitalForms() && (
          <>
            <TabsContent value="material-return" className="space-y-4 mt-6">
              <div className="mb-4">
                <h2 className="text-2xl font-bold">Material Return Book</h2>
                <p className="text-sm text-gray-500">
                  Record materials being returned to the store. This digitizes the traditional Material Return Book form.
                </p>
              </div>
              <MaterialReturnFormComponent />
            </TabsContent>

            <TabsContent value="waybill" className="space-y-4 mt-6">
              <div className="mb-4">
                <h2 className="text-2xl font-bold">Way-Bill</h2>
                <p className="text-sm text-gray-500">
                  Document items dispatched from one location to another. This digitizes the traditional Way-Bill form.
                </p>
              </div>
              <WaybillFormComponent />
            </TabsContent>

            <TabsContent value="receipt" className="space-y-4 mt-6">
              <div className="mb-4">
                <h2 className="text-2xl font-bold">Store Receipt Voucher</h2>
                <p className="text-sm text-gray-500">
                  Record items received into the store with accounting details. This digitizes the traditional Store Receipt Voucher form.
                </p>
              </div>
              <StoreReceiptVoucherFormComponent />
            </TabsContent>

            <TabsContent value="requisition" className="space-y-4 mt-6">
              <div className="mb-4">
                <h2 className="text-2xl font-bold">Stores Requisition</h2>
                <p className="text-sm text-gray-500">
                  Request items from the store for departmental use. This digitizes the traditional Stores Requisition form.
                </p>
              </div>
              <StoresRequisitionFormComponent />
            </TabsContent>
          </>
        )}
      </Tabs>
    </div>
  )
}
