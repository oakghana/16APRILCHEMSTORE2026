'use client'

import { useState } from 'react'
import { ChevronDown, ChevronUp, Lock, CheckCircle, AlertCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'

export function BatchApprovalGuide() {
  const [expandedSections, setExpandedSections] = useState<Record<string, boolean>>({
    overview: true,
    workflow: false,
    features: false,
    api: false,
    troubleshoot: false
  })

  const toggle = (section: string) => {
    setExpandedSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }))
  }

  return (
    <div className="space-y-4 max-w-4xl mx-auto p-4">
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h1 className="text-2xl font-bold text-blue-900">Admin Batch Inspection Approval System</h1>
        <p className="text-sm text-blue-800 mt-2">Guide for approving chemical batches and marking chemicals as approved for use</p>
      </div>

      {/* Overview Section */}
      <Card>
        <CardHeader 
          className="cursor-pointer hover:bg-muted/50"
          onClick={() => toggle('overview')}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-green-600" />
              <CardTitle>Overview</CardTitle>
            </div>
            {expandedSections.overview ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
          </div>
          <CardDescription>What is the batch approval system?</CardDescription>
        </CardHeader>
        {expandedSections.overview && (
          <CardContent className="space-y-3">
            <p>The Batch Approval system allows admins to approve pending batch inspections, marking chemicals as ready for issuance.</p>
            <div className="bg-muted p-3 rounded text-sm space-y-2">
              <p><strong>Who:</strong> Admin users only</p>
              <p><strong>Where:</strong> Admin Dashboard → Batch Inspection Workflow → "Approvals" tab</p>
              <p><strong>Why:</strong> To gate chemical issuance - storekeeper cannot issue chemicals until batch is approved</p>
              <p><strong>When:</strong> After all department inspections are confirmed</p>
            </div>
          </CardContent>
        )}
      </Card>

      {/* Workflow Section */}
      <Card>
        <CardHeader 
          className="cursor-pointer hover:bg-muted/50"
          onClick={() => toggle('workflow')}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Lock className="h-5 w-5 text-amber-600" />
              <CardTitle>Approval Workflow</CardTitle>
            </div>
            {expandedSections.workflow ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
          </div>
          <CardDescription>Step-by-step process for approving batches</CardDescription>
        </CardHeader>
        {expandedSections.workflow && (
          <CardContent className="space-y-3">
            <div className="space-y-4">
              <div className="flex gap-3">
                <div className="bg-blue-100 text-blue-700 rounded-full w-8 h-8 flex items-center justify-center font-bold flex-shrink-0">1</div>
                <div>
                  <p className="font-semibold">Department Inspections Complete</p>
                  <p className="text-sm text-muted-foreground">All departments (HO, District, Field) have confirmed the batch inspection</p>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="bg-amber-100 text-amber-700 rounded-full w-8 h-8 flex items-center justify-center font-bold flex-shrink-0">2</div>
                <div>
                  <p className="font-semibold">Batch Shows as "Pending Approval"</p>
                  <p className="text-sm text-muted-foreground">Admin sees batch in the Approvals tab with lock icon</p>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="bg-green-100 text-green-700 rounded-full w-8 h-8 flex items-center justify-center font-bold flex-shrink-0">3</div>
                <div>
                  <p className="font-semibold">Admin Reviews Batch Details</p>
                  <p className="text-sm text-muted-foreground">Chemical name, batch number, location, expected quantity visible</p>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="bg-purple-100 text-purple-700 rounded-full w-8 h-8 flex items-center justify-center font-bold flex-shrink-0">4</div>
                <div>
                  <p className="font-semibold">Click "Approve" Button</p>
                  <p className="text-sm text-muted-foreground">Single click or use "Approve All" for bulk approval</p>
                </div>
              </div>
              <div className="flex gap-3">
                <div className="bg-emerald-100 text-emerald-700 rounded-full w-8 h-8 flex items-center justify-center font-bold flex-shrink-0">5</div>
                <div>
                  <p className="font-semibold">Batch Marked as Approved</p>
                  <p className="text-sm text-muted-foreground">Batch disappears from pending list. Chemical now approved for issuance</p>
                </div>
              </div>
            </div>
          </CardContent>
        )}
      </Card>

      {/* Features Section */}
      <Card>
        <CardHeader 
          className="cursor-pointer hover:bg-muted/50"
          onClick={() => toggle('features')}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <CheckCircle className="h-5 w-5 text-blue-600" />
              <CardTitle>Key Features</CardTitle>
            </div>
            {expandedSections.features ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
          </div>
          <CardDescription>What you can do in the approval tab</CardDescription>
        </CardHeader>
        {expandedSections.features && (
          <CardContent className="space-y-3">
            <div className="grid gap-3">
              <div className="border rounded p-3">
                <p className="font-semibold text-sm">Search & Filter</p>
                <p className="text-xs text-muted-foreground">Find batches by batch number, chemical name, or location</p>
              </div>
              <div className="border rounded p-3">
                <p className="font-semibold text-sm">Individual Approval</p>
                <p className="text-xs text-muted-foreground">Click "Approve" on any batch to approve just that one</p>
              </div>
              <div className="border rounded p-3">
                <p className="font-semibold text-sm">Bulk Approval</p>
                <p className="text-xs text-muted-foreground">Click "Approve All (X)" to approve all pending batches at once</p>
              </div>
              <div className="border rounded p-3">
                <p className="font-semibold text-sm">Real-time Updates</p>
                <p className="text-xs text-muted-foreground">List refreshes automatically after approval</p>
              </div>
              <div className="border rounded p-3">
                <p className="font-semibold text-sm">Audit Trail</p>
                <p className="text-xs text-muted-foreground">All approvals logged with admin user ID and timestamp</p>
              </div>
            </div>
          </CardContent>
        )}
      </Card>

      {/* Database Updates Section */}
      <Card>
        <CardHeader 
          className="cursor-pointer hover:bg-muted/50"
          onClick={() => toggle('api')}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-purple-600" />
              <CardTitle>Database Updates</CardTitle>
            </div>
            {expandedSections.api ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
          </div>
          <CardDescription>What happens when a batch is approved</CardDescription>
        </CardHeader>
        {expandedSections.api && (
          <CardContent className="space-y-3">
            <p className="text-sm">When you approve a batch, these database changes occur:</p>
            <div className="bg-muted p-3 rounded text-xs space-y-2 font-mono">
              <div>
                <p className="font-semibold text-foreground mb-1">inspection_batches table:</p>
                <p className="text-muted-foreground">• research_approval_status = 'approved'</p>
                <p className="text-muted-foreground">• research_approved_by = [admin user ID]</p>
                <p className="text-muted-foreground">• research_approved_at = [current timestamp]</p>
                <p className="text-muted-foreground">• is_locked = false</p>
              </div>
              <div className="border-t pt-2">
                <p className="font-semibold text-foreground mb-1">chemical_issuance_approval_status table:</p>
                <p className="text-muted-foreground">• research_approval_status = 'approved'</p>
                <p className="text-muted-foreground">• can_be_issued = true</p>
              </div>
              <div className="border-t pt-2">
                <p className="font-semibold text-foreground mb-1">audit_logs table:</p>
                <p className="text-muted-foreground">• action = 'batch_approved'</p>
                <p className="text-muted-foreground">• Batch number, chemical ID, admin user logged</p>
              </div>
            </div>
          </CardContent>
        )}
      </Card>

      {/* Troubleshooting Section */}
      <Card>
        <CardHeader 
          className="cursor-pointer hover:bg-muted/50"
          onClick={() => toggle('troubleshoot')}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5 text-red-600" />
              <CardTitle>Troubleshooting</CardTitle>
            </div>
            {expandedSections.troubleshoot ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
          </div>
          <CardDescription>Common issues and solutions</CardDescription>
        </CardHeader>
        {expandedSections.troubleshoot && (
          <CardContent className="space-y-3">
            <div className="space-y-3">
              <div className="border rounded p-3">
                <p className="font-semibold text-sm text-red-600">Don't see the "Approvals" tab?</p>
                <p className="text-xs text-muted-foreground mt-1">You must be logged in as an Admin user. Only Admin role can see and use this tab.</p>
              </div>
              <div className="border rounded p-3">
                <p className="font-semibold text-sm text-red-600">No pending batches showing?</p>
                <p className="text-xs text-muted-foreground mt-1">All batches have been approved! Check the "Inspections" tab to see completed batches.</p>
              </div>
              <div className="border rounded p-3">
                <p className="font-semibold text-sm text-red-600">Approval button not working?</p>
                <p className="text-xs text-muted-foreground mt-1">Check that all department confirmations are complete. Button will show loading state during approval.</p>
              </div>
              <div className="border rounded p-3">
                <p className="font-semibold text-sm text-red-600">Storekeeper still can't issue?</p>
                <p className="text-xs text-muted-foreground mt-1">Refresh page or check that batch shows "approved" status in the database.</p>
              </div>
            </div>
          </CardContent>
        )}
      </Card>

      <div className="bg-green-50 border border-green-200 rounded-lg p-4">
        <p className="text-sm text-green-900"><strong>✓ Ready to use!</strong> The admin batch approval system is now live. Admins can approve batches immediately.</p>
      </div>
    </div>
  )
}
