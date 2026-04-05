'use client'

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { CheckCircle2, AlertCircle, Clock, Users, Database, ArrowRight, Lock, CheckSquare } from 'lucide-react'

export default function ComprehensiveWorkflowsPage() {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="mb-12">
          <h1 className="text-4xl font-bold text-slate-900 mb-3">Chemical Management Workflows</h1>
          <p className="text-lg text-slate-600">Complete documentation of all chemical requisition, issuance, and management processes</p>
        </div>

        {/* Tabs for different workflows */}
        <Tabs defaultValue="requisition" className="w-full">
          <TabsList className="grid w-full grid-cols-4 mb-8">
            <TabsTrigger value="requisition">Requisition</TabsTrigger>
            <TabsTrigger value="issuance">Issuance</TabsTrigger>
            <TabsTrigger value="transfer">Transfer</TabsTrigger>
            <TabsTrigger value="return">Return</TabsTrigger>
          </TabsList>

          {/* ===== REQUISITION WORKFLOW ===== */}
          <TabsContent value="requisition" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-blue-600" />
                  Chemical Requisition Workflow
                </CardTitle>
                <CardDescription>
                  Multi-stage approval process from request submission to final executive approval
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Overview */}
                <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
                  <h3 className="font-semibold text-blue-900 mb-2">Process Overview</h3>
                  <p className="text-sm text-blue-800 mb-3">
                    Any staff member can request ANY chemical regardless of stock availability. The request flows through multiple approval layers for governance.
                  </p>
                  <div className="flex items-center gap-2 text-sm text-blue-800">
                    <CheckCircle2 className="h-4 w-4" />
                    No stock restrictions on requests — storekeeper makes final issuance decision
                  </div>
                </div>

                {/* Stage-by-stage breakdown */}
                <div className="space-y-4">
                  <h3 className="font-semibold text-slate-900">5 Approval Stages:</h3>

                  {/* Stage 1 */}
                  <div className="border-l-4 border-blue-500 pl-4 py-2">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-semibold text-slate-900">Stage 1: HOD Review</h4>
                      <Badge variant="outline">Head of Department</Badge>
                    </div>
                    <p className="text-sm text-slate-600 mb-2">
                      HOD validates departmental need and relevance of chemical request. Can approve or reject with remarks.
                    </p>
                    <div className="bg-slate-50 rounded p-2 text-xs text-slate-600 font-mono">
                      Status: hod_approval → hod_id → hod_approved_at → hod_remarks
                    </div>
                  </div>

                  {/* Stage 2 */}
                  <div className="border-l-4 border-purple-500 pl-4 py-2">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-semibold text-slate-900">Stage 2: Financial Review</h4>
                      <Badge variant="outline">Account Head</Badge>
                    </div>
                    <p className="text-sm text-slate-600 mb-2">
                      Account Head verifies budget allocation and financial feasibility. Ensures funds are available for purchase/allocation.
                    </p>
                    <div className="bg-slate-50 rounded p-2 text-xs text-slate-600 font-mono">
                      Status: account_head_approval → account_head_id → account_head_approved_at → account_head_remarks
                    </div>
                  </div>

                  {/* Stage 3 */}
                  <div className="border-l-4 border-green-500 pl-4 py-2">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-semibold text-slate-900">Stage 3: Regional Manager Review</h4>
                      <Badge variant="outline">Regional Manager</Badge>
                    </div>
                    <p className="text-sm text-slate-600 mb-2">
                      Regional Manager validates compliance with regional policies and stock strategy.
                    </p>
                    <div className="bg-slate-50 rounded p-2 text-xs text-slate-600 font-mono">
                      Status: regional_manager_approval → regional_manager_id → regional_manager_approved_at
                    </div>
                  </div>

                  {/* Stage 4 */}
                  <div className="border-l-4 border-amber-500 pl-4 py-2">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-semibold text-slate-900">Stage 4: Executive Approval</h4>
                      <Badge variant="outline">Executive Officer</Badge>
                    </div>
                    <p className="text-sm text-slate-600 mb-2">
                      Final approval from executive. This is the last governance check before requisition can proceed to storekeeper.
                    </p>
                    <div className="bg-slate-50 rounded p-2 text-xs text-slate-600 font-mono">
                      Status: executive_approval → executive_id → executive_approved_at → executive_remarks
                    </div>
                  </div>

                  {/* Stage 5 - BLOCKING GATE */}
                  <div className="border-l-4 border-red-500 pl-4 py-2 bg-red-50 rounded">
                    <div className="flex items-center justify-between mb-2">
                      <h4 className="font-semibold text-red-900 flex items-center gap-2">
                        <Lock className="h-4 w-4" />
                        Stage 5: BATCH INSPECTION (Blocking Gate)
                      </h4>
                      <Badge className="bg-red-600">CRITICAL</Badge>
                    </div>
                    <p className="text-sm text-red-800 mb-2">
                      After all approvals, requisition reaches storekeeper BUT issuance is blocked until inspection team completes batch inspection.
                    </p>
                    <ul className="text-xs text-red-800 space-y-1 ml-4">
                      <li>✗ Requisition approved ≠ Chemical can be issued</li>
                      <li>✓ Only after batch inspection marked APPROVED can storekeeper issue</li>
                      <li>→ Check: chemical_issuance_approval_status.can_be_issued = true</li>
                    </ul>
                  </div>
                </div>

                {/* Database References */}
                <div className="bg-slate-50 rounded-lg p-4">
                  <h3 className="font-semibold text-slate-900 mb-3 flex items-center gap-2">
                    <Database className="h-4 w-4" />
                    Database Tables & Views
                  </h3>
                  <div className="space-y-2 text-sm font-mono">
                    <div className="text-slate-600">Primary: <span className="text-blue-600">chemical_requisitions</span></div>
                    <div className="text-slate-600">Approval Queue: <span className="text-blue-600">approval_queue</span></div>
                    <div className="text-slate-600">History: <span className="text-blue-600">approval_logs</span></div>
                    <div className="text-slate-600">Items: <span className="text-blue-600">requisition_items</span></div>
                    <div className="text-slate-600">Blocking Gate: <span className="text-blue-600">chemical_issuance_approval_status</span></div>
                  </div>
                </div>

                {/* Decision Tree */}
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-4">
                  <h3 className="font-semibold text-amber-900 mb-3">Possible Outcomes:</h3>
                  <div className="space-y-2 text-sm text-amber-900">
                    <div className="flex items-start gap-2">
                      <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
                      <span><strong>Full Approval:</strong> All 4 stages approved + batch inspection complete → Ready to issue</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                      <span><strong>Pending Inspection:</strong> All approvals complete but batch still uninspected → Blocked from issuance</span>
                    </div>
                    <div className="flex items-start gap-2">
                      <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                      <span><strong>Rejected:</strong> Any stage rejects → Request stopped, requestor notified</span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ===== ISSUANCE WORKFLOW ===== */}
          <TabsContent value="issuance" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <CheckSquare className="h-5 w-5 text-green-600" />
                  Chemical Issuance Workflow
                </CardTitle>
                <CardDescription>
                  Storekeeper issues approved chemicals to staff/departments with inspection verification
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Overview */}
                <div className="bg-green-50 border border-green-200 rounded-lg p-4">
                  <h3 className="font-semibold text-green-900 mb-2">Issuance Gate - BLOCKING MECHANISM</h3>
                  <p className="text-sm text-green-800 mb-3">
                    When storekeeper attempts to issue chemicals, system verifies:
                  </p>
                  <div className="space-y-1 text-sm text-green-800">
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4" />
                      Requisition is approved by all 4 approval stages
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4" />
                      <strong>Batch inspection is COMPLETE and APPROVED</strong>
                    </div>
                    <div className="flex items-center gap-2">
                      <CheckCircle2 className="h-4 w-4" />
                      Stock is available at location
                    </div>
                  </div>
                </div>

                {/* Issuance Process */}
                <div className="space-y-4">
                  <h3 className="font-semibold text-slate-900">Issuance Process Steps:</h3>

                  <div className="border-l-4 border-green-500 pl-4 py-2">
                    <h4 className="font-semibold text-slate-900 mb-1">1. Storekeeper Reviews Approved Requisition</h4>
                    <p className="text-sm text-slate-600">
                      Storekeeper opens approved requisition and prepares to issue chemicals.
                    </p>
                  </div>

                  <div className="border-l-4 border-green-500 pl-4 py-2">
                    <h4 className="font-semibold text-slate-900 mb-1">2. System Checks Inspection Status</h4>
                    <p className="text-sm text-slate-600">
                      Queries <code className="bg-slate-100 px-1 rounded text-xs">chemical_issuance_approval_status</code> view for each chemical:
                    </p>
                    <div className="bg-slate-50 rounded p-2 mt-2 text-xs text-slate-600 font-mono space-y-1">
                      <div>SELECT can_be_issued, research_approval_status</div>
                      <div>FROM chemical_issuance_approval_status</div>
                      <div>WHERE chemical_id = ? AND location_id = ?</div>
                    </div>
                  </div>

                  <div className="border-l-4 border-green-500 pl-4 py-2">
                    <h4 className="font-semibold text-slate-900 mb-1">3. Approval Decision</h4>
                    <div className="text-sm text-slate-600 space-y-2 mt-2">
                      <div className="flex items-start gap-2">
                        <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0 text-green-600" />
                        <span><strong>If can_be_issued = true:</strong> Proceed to issue chemical</span>
                      </div>
                      <div className="flex items-start gap-2">
                        <AlertCircle className="h-4 w-4 mt-0.5 shrink-0 text-red-600" />
                        <span><strong>If can_be_issued = false:</strong> BLOCK ISSUANCE with error message</span>
                      </div>
                    </div>
                  </div>

                  <div className="border-l-4 border-green-500 pl-4 py-2">
                    <h4 className="font-semibold text-slate-900 mb-1">4. Generate Issue Voucher</h4>
                    <p className="text-sm text-slate-600">
                      Upon successful issue, creates store issue voucher with all details:
                    </p>
                    <ul className="text-sm text-slate-600 ml-4 mt-1 space-y-1">
                      <li>• Voucher Number (unique)</li>
                      <li>• Chemical details & quantity issued</li>
                      <li>• Recipient signature</li>
                      <li>• Storekeeper confirmation</li>
                      <li>• Stock deduction from location</li>
                    </ul>
                  </div>

                  <div className="border-l-4 border-green-500 pl-4 py-2">
                    <h4 className="font-semibold text-slate-900 mb-1">5. Confirm Receipt</h4>
                    <p className="text-sm text-slate-600">
                      Recipient confirms receipt of chemical, creating audit trail.
                    </p>
                  </div>
                </div>

                {/* Error Scenario */}
                <Alert className="border-red-200 bg-red-50">
                  <AlertCircle className="h-4 w-4 text-red-600" />
                  <AlertDescription className="text-red-800">
                    <strong>If Batch Inspection Not Complete:</strong> Storekeeper sees error: 
                    "Cannot issue: Batch inspection not complete. Contact inspection team."
                  </AlertDescription>
                </Alert>

                {/* Database References */}
                <div className="bg-slate-50 rounded-lg p-4">
                  <h3 className="font-semibold text-slate-900 mb-3 flex items-center gap-2">
                    <Database className="h-4 w-4" />
                    Database Tables & Views
                  </h3>
                  <div className="space-y-2 text-sm font-mono">
                    <div className="text-slate-600">Blocking Gate: <span className="text-red-600 font-bold">chemical_issuance_approval_status</span> (VIEW)</div>
                    <div className="text-slate-600">Issuances: <span className="text-blue-600">chemical_issuances</span></div>
                    <div className="text-slate-600">Vouchers: <span className="text-blue-600">store_issue_vouchers_new</span></div>
                    <div className="text-slate-600">Confirmations: <span className="text-blue-600">issuance_confirmations</span></div>
                    <div className="text-slate-600">Stock: <span className="text-blue-600">chemical_stock</span></div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ===== INTER-TRANSFER WORKFLOW ===== */}
          <TabsContent value="transfer" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ArrowRight className="h-5 w-5 text-purple-600" />
                  Inter-Transfer Request Workflow
                </CardTitle>
                <CardDescription>
                  Transfer chemicals between districts/locations (e.g., Head Office → Regional Office)
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Overview */}
                <div className="bg-purple-50 border border-purple-200 rounded-lg p-4">
                  <h3 className="font-semibold text-purple-900 mb-2">Transfer Types:</h3>
                  <div className="space-y-2 text-sm text-purple-800">
                    <div>
                      <strong>District-to-District Transfer:</strong> Move chemicals between district offices
                    </div>
                    <div>
                      <strong>Regional Transfer:</strong> Move between regional and district offices
                    </div>
                    <div>
                      <strong>Head Office Distribution:</strong> Allocate chemicals from Head Office to regions
                    </div>
                  </div>
                </div>

                {/* Transfer Process */}
                <div className="space-y-4">
                  <h3 className="font-semibold text-slate-900">Transfer Process:</h3>

                  <div className="border-l-4 border-purple-500 pl-4 py-2">
                    <h4 className="font-semibold text-slate-900 mb-1">1. Initiate Transfer Request</h4>
                    <p className="text-sm text-slate-600">
                      Officer from source location requests transfer of chemical quantity to destination location.
                    </p>
                    <div className="bg-slate-50 rounded p-2 mt-2 text-xs text-slate-600">
                      From Location → To Location | Chemical | Quantity | Reason
                    </div>
                  </div>

                  <div className="border-l-4 border-purple-500 pl-4 py-2">
                    <h4 className="font-semibold text-slate-900 mb-1">2. Zonal Officer Approval</h4>
                    <p className="text-sm text-slate-600">
                      Zonal Officer validates the transfer request (ensures proper routing and approval).
                    </p>
                  </div>

                  <div className="border-l-4 border-purple-500 pl-4 py-2">
                    <h4 className="font-semibold text-slate-900 mb-1">3. Regional Manager Verification</h4>
                    <p className="text-sm text-slate-600">
                      Regional Manager confirms stock availability and transfer appropriateness.
                    </p>
                  </div>

                  <div className="border-l-4 border-purple-500 pl-4 py-2">
                    <h4 className="font-semibold text-slate-900 mb-1">4. Generate Waybill</h4>
                    <p className="text-sm text-slate-600">
                      Approved transfer creates waybill with:
                    </p>
                    <ul className="text-sm text-slate-600 ml-4 mt-1 space-y-1">
                      <li>• Source & destination locations</li>
                      <li>• Driver information & vehicle registration</li>
                      <li>• Chemical details & quantity</li>
                      <li>• Dispatch date & signatures</li>
                    </ul>
                  </div>

                  <div className="border-l-4 border-purple-500 pl-4 py-2">
                    <h4 className="font-semibold text-slate-900 mb-1">5. Transport & Receipt</h4>
                    <p className="text-sm text-slate-600">
                      Driver transports chemicals; receiving location confirms receipt on waybill and updates stock records.
                    </p>
                  </div>
                </div>

                {/* Database References */}
                <div className="bg-slate-50 rounded-lg p-4">
                  <h3 className="font-semibold text-slate-900 mb-3 flex items-center gap-2">
                    <Database className="h-4 w-4" />
                    Database Tables & Views
                  </h3>
                  <div className="space-y-2 text-sm font-mono">
                    <div className="text-slate-600">Transfer Requests: <span className="text-blue-600">stock_transfer_requests</span></div>
                    <div className="text-slate-600">Waybills: <span className="text-blue-600">waybills</span></div>
                    <div className="text-slate-600">Waybill Items: <span className="text-blue-600">waybill_items</span></div>
                    <div className="text-slate-600">Stock Updates: <span className="text-blue-600">chemical_stock</span></div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          {/* ===== MATERIAL RETURN WORKFLOW ===== */}
          <TabsContent value="return" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <ArrowRight className="h-5 w-5 text-orange-600 rotate-180" />
                  Material Return Workflow
                </CardTitle>
                <CardDescription>
                  Process for returning unused or excess chemicals back to store
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                {/* Overview */}
                <div className="bg-orange-50 border border-orange-200 rounded-lg p-4">
                  <h3 className="font-semibold text-orange-900 mb-2">Return Scenarios:</h3>
                  <div className="space-y-2 text-sm text-orange-800">
                    <div>
                      <strong>Unused Stock:</strong> Staff returns unused chemicals from their allocation
                    </div>
                    <div>
                      <strong>Damaged/Expired:</strong> Return of deteriorated or expired chemicals
                    </div>
                    <div>
                      <strong>Inter-location Return:</strong> Regional office returns excess stock to Head Office
                    </div>
                  </div>
                </div>

                {/* Return Process */}
                <div className="space-y-4">
                  <h3 className="font-semibold text-slate-900">Return Process:</h3>

                  <div className="border-l-4 border-orange-500 pl-4 py-2">
                    <h4 className="font-semibold text-slate-900 mb-1">1. Initiate Return Request</h4>
                    <p className="text-sm text-slate-600">
                      Staff member completes material return form with:
                    </p>
                    <ul className="text-sm text-slate-600 ml-4 mt-1 space-y-1">
                      <li>• Chemical name & batch number</li>
                      <li>• Quantity to return</li>
                      <li>• Condition (used, unused, damaged, expired)</li>
                      <li>• Reason for return</li>
                      <li>• From/To locations</li>
                    </ul>
                  </div>

                  <div className="border-l-4 border-orange-500 pl-4 py-2">
                    <h4 className="font-semibold text-slate-900 mb-1">2. Return Request Approval</h4>
                    <p className="text-sm text-slate-600">
                      Officer in Charge validates the return request and accepts the chemicals.
                    </p>
                  </div>

                  <div className="border-l-4 border-orange-500 pl-4 py-2">
                    <h4 className="font-semibold text-slate-900 mb-1">3. Physical Verification</h4>
                    <p className="text-sm text-slate-600">
                      Storekeeper verifies:
                    </p>
                    <ul className="text-sm text-slate-600 ml-4 mt-1 space-y-1">
                      <li>• Quantity matches request</li>
                      <li>• Chemical condition (intact containers, no leaks)</li>
                      <li>• Batch numbers & expiry dates</li>
                      <li>• Labels & identification intact</li>
                    </ul>
                  </div>

                  <div className="border-l-4 border-orange-500 pl-4 py-2">
                    <h4 className="font-semibold text-slate-900 mb-1">4. Generate Return Voucher</h4>
                    <p className="text-sm text-slate-600">
                      Creates material return voucher documenting the acceptance and quantities returned.
                    </p>
                  </div>

                  <div className="border-l-4 border-orange-500 pl-4 py-2">
                    <h4 className="font-semibold text-slate-900 mb-1">5. Update Stock Records</h4>
                    <p className="text-sm text-slate-600">
                      Stock at receiving location is updated (added back to inventory or written off if damaged).
                    </p>
                  </div>
                </div>

                {/* Goods Return Alternative */}
                <Alert className="border-orange-200 bg-orange-50">
                  <AlertCircle className="h-4 w-4 text-orange-600" />
                  <AlertDescription className="text-orange-800">
                    <strong>Goods Return Workflow:</strong> Alternative process for formal goods returns through approval workflow with dedicated approvers and rejection reasons.
                  </AlertDescription>
                </Alert>

                {/* Database References */}
                <div className="bg-slate-50 rounded-lg p-4">
                  <h3 className="font-semibold text-slate-900 mb-3 flex items-center gap-2">
                    <Database className="h-4 w-4" />
                    Database Tables & Views
                  </h3>
                  <div className="space-y-2 text-sm font-mono">
                    <div className="text-slate-600">Returns: <span className="text-blue-600">material_returns</span></div>
                    <div className="text-slate-600">Return Items: <span className="text-blue-600">material_return_items</span></div>
                    <div className="text-slate-600">Return Logs: <span className="text-blue-600">goods_return_logs</span></div>
                    <div className="text-slate-600">Goods Returns: <span className="text-blue-600">goods_return_requests</span></div>
                    <div className="text-slate-600">Approvals: <span className="text-blue-600">goods_return_approvals</span></div>
                  </div>
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Key Principles Section */}
        <Card className="mt-12 border-slate-200 bg-gradient-to-br from-slate-50 to-slate-100">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-green-600" />
              Key Principles Across All Workflows
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <h4 className="font-semibold text-slate-900 flex items-center gap-2">
                  <Lock className="h-4 w-4 text-red-600" />
                  Batch Inspection Gate
                </h4>
                <p className="text-sm text-slate-600">
                  No chemical can be issued until batch inspection team completes and approves the batch — this is the critical safety barrier.
                </p>
              </div>

              <div className="space-y-2">
                <h4 className="font-semibold text-slate-900 flex items-center gap-2">
                  <Users className="h-4 w-4 text-blue-600" />
                  Multi-Layer Approvals
                </h4>
                <p className="text-sm text-slate-600">
                  Multiple stakeholders (HOD, Finance, Regional, Executive) review each requisition for governance and accountability.
                </p>
              </div>

              <div className="space-y-2">
                <h4 className="font-semibold text-slate-900 flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                  Audit Trail
                </h4>
                <p className="text-sm text-slate-600">
                  Every action is logged with timestamps, user IDs, approver roles, and decisions for full traceability and accountability.
                </p>
              </div>

              <div className="space-y-2">
                <h4 className="font-semibold text-slate-900 flex items-center gap-2">
                  <Database className="h-4 w-4 text-purple-600" />
                  Real-time Stock Management
                </h4>
                <p className="text-sm text-slate-600">
                  Stock levels updated in real-time; accurate inventory tracking prevents over-issuance and ensures visibility.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Summary Table */}
        <Card className="mt-8 border-slate-200">
          <CardHeader>
            <CardTitle>Workflow Summary</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-200">
                    <th className="text-left py-2 px-2 font-semibold text-slate-900">Workflow</th>
                    <th className="text-left py-2 px-2 font-semibold text-slate-900">Initiator</th>
                    <th className="text-left py-2 px-2 font-semibold text-slate-900">Approvers</th>
                    <th className="text-left py-2 px-2 font-semibold text-slate-900">Key Gate</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-3 px-2">Requisition</td>
                    <td className="py-3 px-2">Any Staff</td>
                    <td className="py-3 px-2">HOD → Finance → Regional → Executive</td>
                    <td className="py-3 px-2"><Badge className="bg-red-600">Batch Inspection</Badge></td>
                  </tr>
                  <tr className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-3 px-2">Issuance</td>
                    <td className="py-3 px-2">Storekeeper</td>
                    <td className="py-3 px-2">Approved Requisition</td>
                    <td className="py-3 px-2"><Badge className="bg-red-600">Inspection Approval</Badge></td>
                  </tr>
                  <tr className="border-b border-slate-100 hover:bg-slate-50">
                    <td className="py-3 px-2">Transfer</td>
                    <td className="py-3 px-2">Source Location</td>
                    <td className="py-3 px-2">Zonal Officer → Regional Manager</td>
                    <td className="py-3 px-2"><Badge>Stock Availability</Badge></td>
                  </tr>
                  <tr className="hover:bg-slate-50">
                    <td className="py-3 px-2">Return</td>
                    <td className="py-3 px-2">Staff Member</td>
                    <td className="py-3 px-2">Officer in Charge</td>
                    <td className="py-3 px-2"><Badge>Condition Check</Badge></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
