'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { AlertCircle, CheckCircle2, Clock, FileText, Package, Users, ArrowRight, Lock, Unlock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'

export default function WorkflowDocumentation() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-slate-50 to-white p-8">
      <div className="max-w-6xl mx-auto space-y-12">
        {/* Header */}
        <div className="space-y-2 text-center mb-12">
          <h1 className="text-4xl font-bold text-slate-900">Chemical Requisition & Issuance Workflow</h1>
          <p className="text-lg text-slate-600">Complete approval process from request to issuance</p>
        </div>

        {/* Main Workflow Diagram */}
        <Card className="border-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-5 w-5" />
              End-to-End Approval Process
            </CardTitle>
            <CardDescription>The complete journey of a chemical requisition</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              {/* Stage 1: Requisition Creation */}
              <div className="flex items-start gap-4">
                <div className="flex flex-col items-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-100 text-blue-700 font-bold">
                    1
                  </div>
                  <div className="h-12 w-1 bg-gray-300 mt-2" />
                </div>
                <div className="flex-1 pt-2">
                  <h3 className="font-bold text-lg text-slate-900">Request Submission</h3>
                  <p className="text-slate-600 mt-1">
                    Staff member submits chemical requisition with details: chemical name, quantity, purpose.
                  </p>
                  <div className="mt-3 space-y-1 text-sm">
                    <p>
                      <strong>Actor:</strong> Any staff member at a location
                    </p>
                    <p>
                      <strong>Gate:</strong> No stock restrictions — can request any chemical
                    </p>
                    <p>
                      <strong>Status:</strong> <Badge variant="outline">Pending HOD Approval</Badge>
                    </p>
                  </div>
                </div>
              </div>

              {/* Stage 2: HOD Approval */}
              <div className="flex items-start gap-4">
                <div className="flex flex-col items-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-purple-100 text-purple-700 font-bold">
                    2
                  </div>
                  <div className="h-12 w-1 bg-gray-300 mt-2" />
                </div>
                <div className="flex-1 pt-2">
                  <h3 className="font-bold text-lg text-slate-900">Head of Department Review</h3>
                  <p className="text-slate-600 mt-1">
                    HOD reviews the requisition to verify it is for legitimate departmental use.
                  </p>
                  <div className="mt-3 space-y-1 text-sm">
                    <p>
                      <strong>Actor:</strong> Head of Department (HOD)
                    </p>
                    <p>
                      <strong>Decision:</strong> Approve / Reject / Request Changes
                    </p>
                    <p>
                      <strong>Status:</strong> <Badge variant="outline">Pending Account Head Approval</Badge>
                    </p>
                  </div>
                </div>
              </div>

              {/* Stage 3: Account Head Approval */}
              <div className="flex items-start gap-4">
                <div className="flex flex-col items-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-green-100 text-green-700 font-bold">
                    3
                  </div>
                  <div className="h-12 w-1 bg-gray-300 mt-2" />
                </div>
                <div className="flex-1 pt-2">
                  <h3 className="font-bold text-lg text-slate-900">Financial Review</h3>
                  <p className="text-slate-600 mt-1">
                    Account Head verifies budget allocation and financial authorization.
                  </p>
                  <div className="mt-3 space-y-1 text-sm">
                    <p>
                      <strong>Actor:</strong> Account Head
                    </p>
                    <p>
                      <strong>Check:</strong> Budget availability, cost allocation
                    </p>
                    <p>
                      <strong>Status:</strong> <Badge variant="outline">Pending Executive Approval</Badge>
                    </p>
                  </div>
                </div>
              </div>

              {/* Stage 4: Executive Approval */}
              <div className="flex items-start gap-4">
                <div className="flex flex-col items-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 font-bold">
                    4
                  </div>
                  <div className="h-12 w-1 bg-gray-300 mt-2" />
                </div>
                <div className="flex-1 pt-2">
                  <h3 className="font-bold text-lg text-slate-900">Management Authorization</h3>
                  <p className="text-slate-600 mt-1">
                    Executive or Regional Manager provides final approval for requisition processing.
                  </p>
                  <div className="mt-3 space-y-1 text-sm">
                    <p>
                      <strong>Actor:</strong> Executive / Regional Manager
                    </p>
                    <p>
                      <strong>Authority:</strong> Final approval to proceed to storekeeper
                    </p>
                    <p>
                      <strong>Status:</strong> <Badge variant="default">Approved — Ready for Issue</Badge>
                    </p>
                  </div>
                </div>
              </div>

              {/* Stage 5: Storekeeper Issuance Gate */}
              <div className="flex items-start gap-4">
                <div className="flex flex-col items-center">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-100 text-red-700 font-bold">
                    ⚠
                  </div>
                  <div className="h-0" />
                </div>
                <div className="flex-1 pt-2 bg-red-50 border-l-4 border-red-400 p-4 rounded">
                  <h3 className="font-bold text-lg text-red-900 flex items-center gap-2">
                    <Lock className="h-5 w-5" />
                    CRITICAL GATE: Batch Inspection Check
                  </h3>
                  <p className="text-red-800 mt-2">
                    <strong>When Storekeeper tries to issue:</strong> The system verifies that the chemical batch has completed batch inspection and been approved by the inspection team.
                  </p>
                  <div className="mt-3 space-y-2 text-sm">
                    <p>
                      <strong>If Batch is Approved:</strong> Issue proceeds → Chemical is issued to requester
                    </p>
                    <p className="font-bold text-red-700">
                      <strong>If Batch is NOT Approved:</strong> ❌ Issuance is BLOCKED — Chemical cannot be issued until batch inspection is completed
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Key Decision Points */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="h-5 w-5" />
              Key Decision & Approval Gates
            </CardTitle>
            <CardDescription>Critical checkpoints in the workflow</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid md:grid-cols-2 gap-6">
              <div className="border rounded-lg p-4">
                <h4 className="font-bold text-slate-900 mb-2">1️⃣ HOD Gate</h4>
                <p className="text-sm text-slate-600 mb-3">
                  Verifies that the requested chemical is for approved departmental use.
                </p>
                <div className="text-xs space-y-1 bg-slate-50 p-2 rounded">
                  <p>✓ Can approve, reject, or request changes</p>
                  <p>✓ Prevents unauthorized requests</p>
                </div>
              </div>

              <div className="border rounded-lg p-4">
                <h4 className="font-bold text-slate-900 mb-2">2️⃣ Financial Gate</h4>
                <p className="text-sm text-slate-600 mb-3">
                  Ensures budget and financial authorization for the chemical purchase/allocation.
                </p>
                <div className="text-xs space-y-1 bg-slate-50 p-2 rounded">
                  <p>✓ Checks budget availability</p>
                  <p>✓ Allocates costs to correct accounts</p>
                </div>
              </div>

              <div className="border rounded-lg p-4">
                <h4 className="font-bold text-slate-900 mb-2">3️⃣ Management Gate</h4>
                <p className="text-sm text-slate-600 mb-3">
                  Final executive decision on whether requisition should proceed to issuance.
                </p>
                <div className="text-xs space-y-1 bg-slate-50 p-2 rounded">
                  <p>✓ Strategic approval at organization level</p>
                  <p>✓ Can override or expedite requests</p>
                </div>
              </div>

              <div className="border rounded-lg p-4 bg-red-50 border-red-200">
                <h4 className="font-bold text-red-900 mb-2 flex items-center gap-2">
                  <Lock className="h-4 w-4" />
                  4️⃣ Batch Inspection Gate
                </h4>
                <p className="text-sm text-red-800 mb-3">
                  <strong>BLOCKING GATE:</strong> At issuance time, storekeeper cannot issue if batch not inspected.
                </p>
                <div className="text-xs space-y-1 bg-white p-2 rounded border border-red-200">
                  <p>🔒 Blocks issuance if inspection incomplete</p>
                  <p>✓ Only allows issue after inspection approval</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Parallel Workflows */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5" />
              Parallel Workflows
            </CardTitle>
            <CardDescription>Independent processes running alongside approval</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="grid md:grid-cols-2 gap-6">
                <div className="border rounded-lg p-4 bg-blue-50">
                  <h4 className="font-bold text-blue-900 mb-2">🔬 Batch Inspection Process</h4>
                  <p className="text-sm text-blue-800 mb-3">
                    While requisition is being approved, the inspection team can independently conduct batch inspections.
                  </p>
                  <ul className="text-xs space-y-1 text-blue-800">
                    <li>✓ Inspect incoming chemical batches</li>
                    <li>✓ Run quality checks</li>
                    <li>✓ Approve batches for use</li>
                    <li>✓ Mark as inspection-complete</li>
                  </ul>
                </div>

                <div className="border rounded-lg p-4 bg-green-50">
                  <h4 className="font-bold text-green-900 mb-2">📋 Requisition Approval Process</h4>
                  <p className="text-sm text-green-800 mb-3">
                    Requisition moves through approval chain independently (HOD → Account → Executive).
                  </p>
                  <ul className="text-xs space-y-1 text-green-800">
                    <li>✓ Verify departmental need</li>
                    <li>✓ Check financial authorization</li>
                    <li>✓ Get management approval</li>
                    <li>✓ Ready for issue</li>
                  </ul>
                </div>
              </div>

              <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                <p className="text-sm text-amber-900">
                  <strong>⚡ Timing:</strong> For fastest issuance, both processes should complete in parallel. If requisition is approved but batch is not inspected, issuance will be blocked. If batch is inspected but requisition not approved, storekeeper cannot issue.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Example Scenarios */}
        <Card>
          <CardHeader>
            <CardTitle>Scenario Examples</CardTitle>
            <CardDescription>Real-world workflow situations</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-6">
              <div className="border-l-4 border-green-400 pl-4">
                <h4 className="font-bold text-green-900">✅ Best Case: Fast Track</h4>
                <p className="text-sm text-slate-700 mt-2">
                  <strong>Scenario:</strong> Requisition approved on Day 1, batch already inspected on Day 1
                </p>
                <div className="mt-2 text-xs space-y-1 bg-green-50 p-2 rounded">
                  <p>1. Staff requests chemical (approved same day)</p>
                  <p>2. Storekeeper checks batch status: ✅ APPROVED</p>
                  <p>3. Issue proceeds immediately → Chemical delivered to requester</p>
                </div>
              </div>

              <div className="border-l-4 border-amber-400 pl-4">
                <h4 className="font-bold text-amber-900">⏳ Medium Case: Inspection Pending</h4>
                <p className="text-sm text-slate-700 mt-2">
                  <strong>Scenario:</strong> Requisition approved on Day 1, but batch inspection scheduled for Day 3
                </p>
                <div className="mt-2 text-xs space-y-1 bg-amber-50 p-2 rounded">
                  <p>1. Staff requests chemical (approved same day)</p>
                  <p>2. Storekeeper checks batch status: ⏳ PENDING INSPECTION</p>
                  <p>3. Issuance is BLOCKED → Wait for inspection team</p>
                  <p>4. After Day 3 inspection approves batch: Issue proceeds</p>
                </div>
              </div>

              <div className="border-l-4 border-red-400 pl-4">
                <h4 className="font-bold text-red-900">❌ Worst Case: Approval + Inspection Both Pending</h4>
                <p className="text-sm text-slate-700 mt-2">
                  <strong>Scenario:</strong> Requisition stuck in approval, batch not inspected yet
                </p>
                <div className="mt-2 text-xs space-y-1 bg-red-50 p-2 rounded">
                  <p>1. Staff requests chemical (stuck at Account Head)</p>
                  <p>2. Batch inspection not yet scheduled</p>
                  <p>3. Even if Account Head approves later: Issuance blocked (no inspection)</p>
                  <p>4. Wait for both: Approval completion + Batch inspection</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Database Tables Reference */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Package className="h-5 w-5" />
              Database References
            </CardTitle>
            <CardDescription>Tables and views used in the workflow</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="grid md:grid-cols-2 gap-4">
                <div className="bg-slate-50 p-3 rounded border">
                  <h4 className="font-mono font-bold text-sm">chemical_requisitions</h4>
                  <p className="text-xs text-slate-600 mt-1">
                    Stores requisition headers with approval status and approver info
                  </p>
                </div>

                <div className="bg-slate-50 p-3 rounded border">
                  <h4 className="font-mono font-bold text-sm">requisition_items</h4>
                  <p className="text-xs text-slate-600 mt-1">
                    Individual chemicals requested in each requisition
                  </p>
                </div>

                <div className="bg-slate-50 p-3 rounded border">
                  <h4 className="font-mono font-bold text-sm">inspection_batches</h4>
                  <p className="text-xs text-slate-600 mt-1">
                    Tracks inspection status per chemical batch
                  </p>
                </div>

                <div className="bg-red-50 p-3 rounded border border-red-200">
                  <h4 className="font-mono font-bold text-sm">chemical_issuance_approval_status</h4>
                  <p className="text-xs text-red-700 mt-1">
                    <strong>CRITICAL:</strong> View with can_be_issued flag
                  </p>
                </div>

                <div className="bg-slate-50 p-3 rounded border">
                  <h4 className="font-mono font-bold text-sm">chemical_issuances</h4>
                  <p className="text-xs text-slate-600 mt-1">
                    Records actual issuances with confirmation status
                  </p>
                </div>

                <div className="bg-slate-50 p-3 rounded border">
                  <h4 className="font-mono font-bold text-sm">store_issue_vouchers_new</h4>
                  <p className="text-xs text-slate-600 mt-1">
                    Voucher records for storekeeper issuance
                  </p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Key Principles */}
        <Card className="bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200">
          <CardHeader>
            <CardTitle>🎯 Key Principles of This Workflow</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="space-y-3">
              <li className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
                <span>
                  <strong>No Stock Restrictions on Request:</strong> Users can request any chemical regardless of availability to support planning and requisition approval workflows.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <CheckCircle2 className="h-5 w-5 text-green-600 mt-0.5 shrink-0" />
                <span>
                  <strong>Multiple Approval Layers:</strong> Requisitions go through HOD, Account, and Executive review for governance and financial control.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Lock className="h-5 w-5 text-red-600 mt-0.5 shrink-0" />
                <span>
                  <strong>Inspection Gate at Issuance:</strong> The storekeeper cannot issue any chemical unless the batch has been inspected and approved — this is the final safety barrier.
                </span>
              </li>
              <li className="flex items-start gap-3">
                <Unlock className="h-5 w-5 text-blue-600 mt-0.5 shrink-0" />
                <span>
                  <strong>Parallel Processes:</strong> Requisition approval and batch inspection run independently; both must complete for issuance to succeed.
                </span>
              </li>
            </ul>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
