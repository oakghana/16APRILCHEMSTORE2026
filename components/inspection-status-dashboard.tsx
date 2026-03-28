'use client'

import React, { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { CheckCircle, AlertTriangle, Clock, XCircle } from 'lucide-react'

export function InspectionStatusDashboard() {
  const supabase = createClient()
  const [inspections, setInspections] = useState<any[]>([])
  const [isLoading, setIsLoading] = useState(true)

  useEffect(() => {
    fetchInspections()
    const interval = setInterval(fetchInspections, 5000) // Refresh every 5 seconds
    return () => clearInterval(interval)
  }, [])

  const fetchInspections = async () => {
    try {
      const { data, error } = await supabase
        .from('chemical_receipt_inspections')
        .select('*')
        .order('created_at', { ascending: false })

      if (error) throw error
      
      // Enrich with approval data
      const enriched = await Promise.all(
        (data || []).map(async (inspection) => {
          const { data: approvals } = await supabase
            .from('inspection_approvals_new')
            .select('*')
            .eq('inspection_id', inspection.id)
          
          return {
            ...inspection,
            approvals: approvals || []
          }
        })
      )
      
      setInspections(enriched)
    } catch (error) {
      console.error('Error fetching inspections:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved':
        return 'bg-green-100 text-green-800'
      case 'rejected':
        return 'bg-red-100 text-red-800'
      case 'awaiting_inspection':
        return 'bg-yellow-100 text-yellow-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  const getApprovalStatus = (approval: any) => {
    if (approval.approval_status === 'approved') {
      return <CheckCircle className="w-4 h-4 text-green-600" />
    } else if (approval.approval_status === 'rejected') {
      return <XCircle className="w-4 h-4 text-red-600" />
    } else {
      return <Clock className="w-4 h-4 text-gray-600" />
    }
  }

  if (isLoading) {
    return <p className="text-center text-gray-500">Loading...</p>
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>Inspection Status Dashboard</CardTitle>
          <CardDescription>Multi-department inspection workflow status</CardDescription>
        </CardHeader>
        <CardContent>
          {inspections.length === 0 ? (
            <p className="text-center text-gray-500">No inspections yet</p>
          ) : (
            <div className="space-y-4">
              {inspections.map((inspection) => (
                <div
                  key={inspection.id}
                  className="border rounded-lg p-4 space-y-3"
                >
                  <div className="flex justify-between items-start">
                    <div>
                      <p className="font-semibold text-lg">{inspection.supplier_name}</p>
                      <p className="text-sm text-gray-600">{inspection.delivery_date}</p>
                    </div>
                    <Badge className={getStatusColor(inspection.status)}>
                      {inspection.status === 'awaiting_inspection' ? 'In Progress' : inspection.status}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
                    {['User Department', 'Audit Department', 'Security Department', 'Procurement Department'].map(
                      (dept) => {
                        const approval = inspection.approvals.find((a: any) => a.department === dept)
                        return (
                          <div
                            key={dept}
                            className="bg-gray-50 p-2 rounded text-sm flex flex-col items-center gap-1"
                          >
                            <p className="font-medium text-xs text-center">{dept.split(' ')[0]}</p>
                            {approval ? (
                              <div className="flex items-center gap-1">
                                {getApprovalStatus(approval)}
                                <span className="text-xs">
                                  {approval.approval_status === 'approved' ? 'ใOK' : 'ใRejected'}
                                </span>
                              </div>
                            ) : (
                              <Clock className="w-4 h-4 text-gray-400" />
                            )}
                          </div>
                        )
                      }
                    )}
                  </div>

                  {inspection.approvals.length > 0 && (
                    <div className="border-t pt-2 max-h-32 overflow-y-auto">
                      <p className="text-sm font-medium mb-2">Notes & Comments</p>
                      {inspection.approvals.map((approval: any) => (
                        approval.approval_comments && (
                          <p key={approval.id} className="text-xs p-1 bg-gray-100 rounded mb-1">
                            <strong>{approval.department}:</strong> {approval.approval_comments}
                          </p>
                        )
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
