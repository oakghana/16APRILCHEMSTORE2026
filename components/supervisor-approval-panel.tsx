"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { formatDateToDDMMYYYY } from "@/lib/date-formatter"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  CheckCircle2,
  XCircle,
  Clock,
  Eye,
  CheckCheck,
  AlertCircle,
  User,
  Beaker,
  Calendar,
  FileText,
} from "lucide-react"
import useSWR from "swr"
import { usePermissions } from "@/lib/permissions"
import { StockLevelInfoPanel } from "@/components/stock-level-info-panel"

export function SupervisorApprovalPanel() {
  const { user, isResearchSupervisor } = usePermissions()
  const [activeTab, setActiveTab] = useState("pending_allocations")
  const [selectedAllocation, setSelectedAllocation] = useState<any>(null)
  const [approvalNote, setApprovalNote] = useState("")

  if (!user || !isResearchSupervisor()) {
    return (
      <div className="flex items-center justify-center p-8 text-muted-foreground">
        <p>You don't have permission to access the Supervisor Panel.</p>
      </div>
    )
  }

  // Mock data for demo
  const pendingAllocations = [
    {
      id: 1,
      staff_name: "Dr. Sarah Johnson",
      chemical_name: "Sodium Chloride",
      quantity: 500,
      requested_at: "2024-03-22T10:30:00Z",
      notes: "For calibration experiments",
      status: "pending_approval",
    },
    {
      id: 2,
      staff_name: "Dr. Michael Chen",
      chemical_name: "Sulfuric Acid",
      quantity: 250,
      requested_at: "2024-03-23T14:15:00Z",
      notes: "Monthly stock for lab work",
      status: "pending_approval",
    },
  ]

  const pendingUsageReviews = [
    {
      id: 1,
      staff_name: "Dr. Sarah Johnson",
      chemical_name: "Sodium Chloride",
      quantity_used: 50,
      purpose: "Calibration Test A",
      date_used: "2024-03-23T09:00:00Z",
      status: "pending_approval",
    },
    {
      id: 2,
      staff_name: "Dr. Emily Rodriguez",
      chemical_name: "Potassium Permanganate",
      quantity_used: 100,
      purpose: "Oxidation Study",
      date_used: "2024-03-22T15:30:00Z",
      status: "pending_approval",
    },
  ]

  const approvedAllocations = [
    {
      id: 3,
      staff_name: "Dr. Robert Kim",
      chemical_name: "Ethanol",
      quantity: 1000,
      approved_at: "2024-03-20T11:00:00Z",
      status: "approved",
    },
  ]

  const handleApprove = async (id: number, type: "allocation" | "usage") => {
    console.log(`Approved ${type} ${id}`)
    setApprovalNote("")
    setSelectedAllocation(null)
  }

  const handleReject = async (id: number, type: "allocation" | "usage") => {
    console.log(`Rejected ${type} ${id}`)
    setApprovalNote("")
    setSelectedAllocation(null)
  }

  return (
    <div className="space-y-6 pb-8">
      {/* Header */}
      <div className="border-b pb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-50 rounded-lg">
              <CheckCheck className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <h1 className="text-3xl font-bold text-gray-900">Supervisor Dashboard</h1>
              <p className="text-sm text-gray-500 mt-1">
                Review and approve chemical allocations and usage
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="pending_allocations">
            Pending Allocations ({pendingAllocations.length})
          </TabsTrigger>
          <TabsTrigger value="pending_usage">
            Pending Usage Reviews ({pendingUsageReviews.length})
          </TabsTrigger>
          <TabsTrigger value="approved">Approved ({approvedAllocations.length})</TabsTrigger>
        </TabsList>

        {/* Pending Allocations */}
        <TabsContent value="pending_allocations" className="space-y-4 mt-6">
          {pendingAllocations.length === 0 ? (
            <Card className="border border-gray-200">
              <CardContent className="p-12 text-center">
                <CheckCircle2 className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-600 font-medium">No pending allocations</p>
              </CardContent>
            </Card>
          ) : (
            pendingAllocations.map((alloc) => (
              <Card key={alloc.id} className="border border-amber-200 bg-amber-50/50">
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-4">
                        <div className="p-2 bg-amber-100 rounded-lg">
                          <Clock className="h-5 w-5 text-amber-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-gray-900">{alloc.chemical_name}</h3>
                          <p className="text-sm text-gray-600 flex items-center gap-2 mt-1">
                            <User className="h-3.5 w-3.5" />
                            {alloc.staff_name}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-4 mb-4">
                        <div>
                          <p className="text-xs text-amber-700 font-medium">Quantity Requested</p>
                          <p className="text-lg font-semibold text-gray-900 mt-1">{alloc.quantity}</p>
                        </div>
                        <div>
                          <p className="text-xs text-amber-700 font-medium">Requested</p>
                          <p className="text-sm text-gray-600 mt-1">
                            {formatDateToDDMMYYYY(alloc.requested_at)}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-amber-700 font-medium">Status</p>
                          <Badge className="mt-1 bg-amber-100 text-amber-800 border-amber-300">
                            Pending
                          </Badge>
                        </div>
                      </div>

                      {alloc.notes && (
                        <div className="p-3 bg-white rounded-lg border border-amber-200 mb-4">
                          <p className="text-xs font-medium text-gray-600 flex items-center gap-2">
                            <FileText className="h-3.5 w-3.5" />
                            Request Notes
                          </p>
                          <p className="text-sm text-gray-700 mt-2">{alloc.notes}</p>
                        </div>
                      )}

                      {/* Stock Level Information for Decision Making */}
                      {selectedAllocation?.id === alloc.id && (
                        <div className="p-3 bg-white rounded-lg border border-green-200 mb-4">
                          <p className="text-xs font-semibold text-gray-600 mb-3 uppercase tracking-wide flex items-center gap-2">
                            <Beaker className="h-3.5 w-3.5" />
                            Current Stock & Availability
                          </p>
                          <StockLevelInfoPanel
                            showAggregated={true}
                            compact={true}
                          />
                        </div>
                      )}

                      {/* Approval Note */}
                      {selectedAllocation?.id === alloc.id && (
                        <div className="p-4 bg-white rounded-lg border border-blue-200 mb-4">
                          <label className="text-xs font-medium text-gray-700">
                            Approval Note (Optional)
                          </label>
                          <Textarea
                            placeholder="Add a note for the staff member..."
                            value={approvalNote}
                            onChange={(e) => setApprovalNote(e.target.value)}
                            className="mt-2 text-sm"
                            rows={3}
                          />
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center justify-between pt-4 border-t border-amber-200">
                    {selectedAllocation?.id === alloc.id ? (
                      <div className="flex gap-2 w-full">
                        <Button
                          onClick={() => handleApprove(alloc.id, "allocation")}
                          className="flex-1 bg-green-600 hover:bg-green-700"
                        >
                          <CheckCircle2 className="h-4 w-4 mr-2" />
                          Approve
                        </Button>
                        <Button
                          onClick={() => handleReject(alloc.id, "allocation")}
                          variant="destructive"
                          className="flex-1"
                        >
                          <XCircle className="h-4 w-4 mr-2" />
                          Reject
                        </Button>
                        <Button
                          onClick={() => setSelectedAllocation(null)}
                          variant="outline"
                          className="flex-1"
                        >
                          Cancel
                        </Button>
                      </div>
                    ) : (
                      <Button
                        onClick={() => setSelectedAllocation(alloc)}
                        className="bg-blue-600 hover:bg-blue-700"
                      >
                        <Eye className="h-4 w-4 mr-2" />
                        Review
                      </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* Pending Usage Reviews */}
        <TabsContent value="pending_usage" className="space-y-4 mt-6">
          {pendingUsageReviews.length === 0 ? (
            <Card className="border border-gray-200">
              <CardContent className="p-12 text-center">
                <CheckCircle2 className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-600 font-medium">No pending usage reviews</p>
              </CardContent>
            </Card>
          ) : (
            pendingUsageReviews.map((usage) => (
              <Card key={usage.id} className="border border-blue-200 bg-blue-50/50">
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3 mb-4">
                        <div className="p-2 bg-blue-100 rounded-lg">
                          <Beaker className="h-5 w-5 text-blue-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-gray-900">{usage.chemical_name}</h3>
                          <p className="text-sm text-gray-600 flex items-center gap-2 mt-1">
                            <User className="h-3.5 w-3.5" />
                            {usage.staff_name}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-4 gap-4 mb-4">
                        <div>
                          <p className="text-xs text-blue-700 font-medium">Quantity Used</p>
                          <p className="text-lg font-semibold text-gray-900 mt-1">
                            {usage.quantity_used}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-blue-700 font-medium">Purpose</p>
                          <p className="text-sm text-gray-600 mt-1">{usage.purpose}</p>
                        </div>
                        <div>
                          <p className="text-xs text-blue-700 font-medium">Date Used</p>
                          <p className="text-sm text-gray-600 mt-1">
                            {formatDateToDDMMYYYY(usage.date_used)}
                          </p>
                        </div>
                        <div>
                          <p className="text-xs text-blue-700 font-medium">Status</p>
                          <Badge className="mt-1 bg-blue-100 text-blue-800 border-blue-300">
                            Pending
                          </Badge>
                        </div>
                      </div>

                      {/* Stock Level Information for Usage Review */}
                      <div className="p-3 bg-white rounded-lg border border-blue-200 mb-4">
                        <p className="text-xs font-semibold text-gray-600 mb-3 uppercase tracking-wide flex items-center gap-2">
                          <Beaker className="h-3.5 w-3.5" />
                          Stock Impact & Availability
                        </p>
                        <StockLevelInfoPanel
                          showAggregated={true}
                          compact={true}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Action Buttons */}
                  <div className="flex items-center justify-between pt-4 border-t border-blue-200 gap-2">
                    <Button
                      onClick={() => handleApprove(usage.id, "usage")}
                      className="flex-1 bg-green-600 hover:bg-green-700"
                    >
                      <CheckCircle2 className="h-4 w-4 mr-2" />
                      Approve Usage
                    </Button>
                    <Button
                      onClick={() => handleReject(usage.id, "usage")}
                      variant="destructive"
                      className="flex-1"
                    >
                      <XCircle className="h-4 w-4 mr-2" />
                      Reject
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* Approved */}
        <TabsContent value="approved" className="space-y-4 mt-6">
          {approvedAllocations.length === 0 ? (
            <Card className="border border-gray-200">
              <CardContent className="p-12 text-center">
                <CheckCircle2 className="h-12 w-12 text-gray-300 mx-auto mb-3" />
                <p className="text-gray-600 font-medium">No approved allocations</p>
              </CardContent>
            </Card>
          ) : (
            approvedAllocations.map((alloc) => (
              <Card key={alloc.id} className="border border-green-200 bg-green-50/50">
                <CardContent className="p-6">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3">
                        <div className="p-2 bg-green-100 rounded-lg">
                          <CheckCircle2 className="h-5 w-5 text-green-600" />
                        </div>
                        <div>
                          <h3 className="font-semibold text-gray-900">{alloc.chemical_name}</h3>
                          <p className="text-sm text-gray-600 flex items-center gap-2 mt-1">
                            <User className="h-3.5 w-3.5" />
                            {alloc.staff_name}
                          </p>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-4 mt-4">
                        <div>
                          <p className="text-xs text-green-700 font-medium">Quantity</p>
                          <p className="text-lg font-semibold text-gray-900 mt-1">{alloc.quantity}</p>
                        </div>
                        <div>
                          <p className="text-xs text-green-700 font-medium">Approved</p>
                          <p className="text-sm text-gray-600 mt-1">
                            {formatDateToDDMMYYYY(alloc.approved_at)}
                          </p>
                        </div>
                        <div>
                          <Badge className="bg-green-100 text-green-800 border-green-300">
                            Approved
                          </Badge>
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
