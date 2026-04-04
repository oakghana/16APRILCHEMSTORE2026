import { AlertCircle, CheckCircle2, Clock, User, FileText } from "lucide-react"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

interface RestockRequestWorkflowProps {
  request: {
    id: number
    status: string
    regional_status?: string
    ho_status?: string
    zonal_status?: string
    source_location_id?: number
    requesting_officer_id: number
    regional_manager_id?: number
    ho_executive_id?: number
    zonal_officer_id?: number
    created_at: string
    regional_approved_at?: string
    zonal_approved_at?: string
    completed_at?: string
    regional_notes?: string
    ho_notes?: string
    zonal_notes?: string
    rejection_reason?: string
    requesting_officer_role: string
  }
  requestingOfficerName?: string
  regionalManagerName?: string
  hoExecutiveName?: string
  zonalOfficerName?: string
  requestingLocationName?: string
}

export function RestockRequestWorkflowTimeline({
  request,
  requestingOfficerName,
  regionalManagerName,
  hoExecutiveName,
  zonalOfficerName,
  requestingLocationName,
}: RestockRequestWorkflowProps) {
  // Define the workflow steps for restock requests
  const workflowSteps = [
    {
      step: 1,
      title: "Request Submitted",
      role: "District Officer / Zonal Head",
      status: request.status === "pending" ? "active" : "completed",
      date: request.created_at,
      person: requestingOfficerName || "Unknown",
      notes: `${requestingLocationName} • Restock request for unavailable chemical`,
    },
    {
      step: 2,
      title: "Regional Manager Review",
      role: "Regional Manager",
      status: request.regional_status || "pending",
      date: request.regional_approved_at,
      person: regionalManagerName || "Pending",
      notes: request.regional_notes || "Required approver - manages regional stock distribution",
      isWaiting: request.regional_status === "pending" && request.status !== "rejected",
    },
    {
      step: 3,
      title: "Head Office Executive Review",
      role: "HO Executive",
      status: request.ho_status || "pending",
      date: null,
      person: hoExecutiveName || "Pending",
      notes: request.ho_notes,
      isWaiting: request.ho_status === "pending" && request.regional_status === "approved",
    },
    {
      step: 4,
      title: "Central Store Assignment",
      role: "Central Store",
      status: request.source_location_id ? "completed" : "pending",
      date: request.source_location_id ? new Date().toISOString() : null,
      person: "Head Office Store",
      notes: request.source_location_id ? "Source location assigned" : "Awaiting assignment",
      isWaiting: !request.source_location_id && request.ho_status === "approved",
    },
    {
      step: 5,
      title: "Regional SK Issuance",
      role: "Regional Store Keeper",
      status: request.completed_at ? "completed" : "pending",
      date: request.completed_at,
      person: "Regional SK",
      notes: request.completed_at ? "Issuance completed" : "Awaiting issuance",
      isWaiting: !request.completed_at && request.source_location_id,
    },
  ]

  // Determine the next approver
  const getNextApprover = () => {
    if (request.status === "rejected") {
      return { step: "Rejected", approver: "Request was rejected", color: "destructive" }
    }
    if (!request.regional_status || request.regional_status === "pending") {
      return { step: "2", approver: `Regional Manager (${regionalManagerName || "Pending assignment"})`, color: "warning" }
    }
    if (!request.ho_status || request.ho_status === "pending") {
      return { step: "3", approver: `HO Executive (${hoExecutiveName || "Pending assignment"})`, color: "warning" }
    }
    if (!request.source_location_id) {
      return { step: "4", approver: "Central Store - Assign source location", color: "info" }
    }
    if (!request.completed_at) {
      return { step: "5", approver: "Regional SK - Ready for issuance", color: "info" }
    }
    return { step: "Complete", approver: "Request processing complete", color: "success" }
  }

  const nextApprover = getNextApprover()

  const getStatusBadgeVariant = (status: string) => {
    switch (status) {
      case "approved":
        return "default"
      case "pending":
        return "secondary"
      case "rejected":
        return "destructive"
      case "completed":
        return "default"
      case "active":
        return "outline"
      default:
        return "secondary"
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case "approved":
      case "completed":
        return <CheckCircle2 className="h-5 w-5 text-green-600" />
      case "rejected":
        return <AlertCircle className="h-5 w-5 text-red-600" />
      case "pending":
      case "active":
        return <Clock className="h-5 w-5 text-amber-600" />
      default:
        return <Clock className="h-5 w-5" />
    }
  }

  const formatDate = (dateString?: string) => {
    if (!dateString) return null
    return new Date(dateString).toLocaleDateString("en-US", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    })
  }

  return (
    <div className="space-y-4 w-full">
      {/* Next Approver Alert */}
      {nextApprover.step !== "Complete" && (
        <Alert className={`border-l-4 ${nextApprover.color === "warning" ? "border-l-amber-500 bg-amber-50" : nextApprover.color === "destructive" ? "border-l-red-500 bg-red-50" : "border-l-blue-500 bg-blue-50"}`}>
          <AlertCircle className="h-4 w-4" />
          <AlertDescription className={nextApprover.color === "destructive" ? "text-red-800" : nextApprover.color === "warning" ? "text-amber-800" : "text-blue-800"}>
            <strong>Next Action Required:</strong> {nextApprover.approver}
          </AlertDescription>
        </Alert>
      )}

      {/* Workflow Timeline */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5" />
            Approval Workflow
          </CardTitle>
          <CardDescription>
            Restock Request #{request.id} - Status: <Badge variant={getStatusBadgeVariant(request.status)}>{request.status}</Badge>
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {workflowSteps.map((step, index) => (
              <div key={step.step} className="flex gap-4">
                {/* Timeline Line */}
                <div className="flex flex-col items-center">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gray-100 text-sm font-semibold">
                    {getStatusIcon(step.status)}
                  </div>
                  {index < workflowSteps.length - 1 && (
                    <div
                      className={`w-0.5 h-16 mt-2 ${
                        step.status === "completed" || step.status === "approved"
                          ? "bg-green-300"
                          : step.status === "rejected"
                            ? "bg-red-300"
                            : "bg-gray-200"
                      }`}
                    />
                  )}
                </div>

                {/* Step Content */}
                <div className="flex-1 pt-2 pb-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="font-semibold text-sm">{step.title}</h4>
                      <p className="text-xs text-gray-600">{step.role}</p>
                      {step.step === 2 && (
                        <p className="text-xs text-amber-600 font-medium mt-1">
                          District stock unavailable • Requires regional coordination
                        </p>
                      )}
                    </div>
                    <Badge variant={getStatusBadgeVariant(step.status)} className="ml-2">
                      {step.status === "pending" && step.isWaiting ? "⏳ WAITING" : step.status}
                    </Badge>
                  </div>

                  {/* Step Details */}
                  <div className="mt-2 space-y-1 text-sm">
                    <div className="flex items-center gap-2 text-gray-700">
                      <User className="h-4 w-4" />
                      <span>{step.person}</span>
                    </div>
                    {step.date && (
                      <div className="text-xs text-gray-500">
                        {formatDate(step.date)}
                      </div>
                    )}
                    {step.notes && (
                      <div className="text-xs text-gray-600 italic bg-gray-50 p-2 rounded mt-1">
                        {step.notes}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Rejection Info */}
          {request.status === "rejected" && request.rejection_reason && (
            <Alert variant="destructive" className="mt-4">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                <strong>Rejection Reason:</strong> {request.rejection_reason}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
