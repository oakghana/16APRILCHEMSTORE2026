"use client"

import { useMemo } from "react"
import { CheckCircle2, Clock, XCircle, AlertCircle, User, ArrowRight, Building2 } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

// ─── Types ────────────────────────────────────────────────────────────────────

export interface ApprovalStep {
  key: string
  role: string
  label: string
  status: "done" | "current" | "pending" | "rejected" | "skipped"
  actorName?: string | null
  actedAt?: string | null
  remarks?: string | null
}

export interface RequestApprovalFlowProps {
  /** "requisition" = chemical_requisitions | "transfer" = stock_transfer_requests */
  type: "requisition" | "transfer"
  /** The raw record from the database */
  record: Record<string, any>
  /** Compact mode hides remarks and timestamps */
  compact?: boolean
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmt(ts: string | null | undefined): string {
  if (!ts) return ""
  return new Date(ts).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  })
}

function approvalStatus(
  approvalField: string | null | undefined,
  actedAt: string | null | undefined,
  overallStatus: string,
  options: { currentStatuses?: string[]; doneStatuses?: string[] } = {}
): "done" | "current" | "pending" | "rejected" {
  const normalizedApproval = String(approvalField || '').trim().toLowerCase()
  const normalizedStatus = String(overallStatus || '').trim().toLowerCase()
  const currentStatuses = options.currentStatuses || []
  const doneStatuses = options.doneStatuses || []

  if (normalizedApproval === "approved" || normalizedApproval === "issued") return "done"
  if (normalizedApproval === "rejected") return "rejected"
  if (doneStatuses.includes(normalizedStatus) || (!!actedAt && normalizedStatus === 'issued')) return "done"
  if (currentStatuses.includes(normalizedStatus)) return "current"
  if (normalizedStatus === 'rejected') return "rejected"
  return "pending"
}

// ─── Step builders ────────────────────────────────────────────────────────────

function buildRequisitionSteps(r: Record<string, any>): ApprovalStep[] {
  const locationType: string = String(r.location_type || r.location?.type || "").toLowerCase()
  const status: string = String(r.status || "submitted").toLowerCase()
  const requesterRole = String(r.requester?.user_roles?.name || r.requester_role || '').toLowerCase()
  const department = String(r.department || r.requester?.department || '').toLowerCase()
  const isDistrict = locationType.includes("district") || locationType.includes("zonal")
  const isRegional = !isDistrict && (locationType.includes("regional") || locationType === "region")
  const needsHOD = !requesterRole.includes('central store') && !department.includes('account') && !department.includes('finance')
  const steps: ApprovalStep[] = []

  steps.push({
    key: "submitted",
    role: "Requester",
    label: "Request Submitted",
    status: "done",
    actorName: r.officer_name || r.requester?.full_name || null,
    actedAt: r.requested_at || r.created_at,
  })

  if (isDistrict) {
    steps.push({
      key: "district_zonal_approval",
      role: "District Officer / Zonal Officer",
      label: "District / Zonal Approval",
      status: approvalStatus(
        r.district_officer_approval || r.zonal_officer_approval || r.regional_manager_approval,
        r.district_officer_approved_at || r.zonal_officer_approved_at || r.regional_manager_approved_at,
        status,
        { currentStatuses: ["pending"], doneStatuses: ["district_approved", "zonal_approved", "regional_approved", "issued"] }
      ),
      actorName: r.district_officer?.full_name || r.zonal_officer?.full_name || r.regional_manager?.full_name || null,
      actedAt: r.district_officer_approved_at || r.zonal_officer_approved_at || r.regional_manager_approved_at,
      remarks: r.district_officer_remarks || r.zonal_officer_remarks || r.regional_manager_remarks,
    })

    steps.push({
      key: "district_issuance",
      role: "District Officer / Zonal Officer",
      label: "District / Zonal Issuance",
      status: approvalStatus(status === 'issued' ? 'issued' : null, r.updated_at, status, {
        currentStatuses: ["district_approved", "zonal_approved", "regional_approved"],
      }),
      actorName: r.district_officer?.full_name || r.zonal_officer?.full_name || null,
      actedAt: status === 'issued' ? r.updated_at : null,
    })
  } else if (isRegional) {
    steps.push({
      key: "regional_manager",
      role: "Regional Manager",
      label: "Regional Manager Approval",
      status: approvalStatus(r.regional_manager_approval, r.regional_manager_approved_at, status, {
        currentStatuses: ["pending"],
        doneStatuses: ["regional_approved", "issued"],
      }),
      actorName: r.regional_manager?.full_name ?? null,
      actedAt: r.regional_manager_approved_at,
      remarks: r.regional_manager_remarks,
    })
    steps.push({
      key: "regional_sk",
      role: "Regional Store Keeper",
      label: "Regional Store Keeper Issuance",
      status: approvalStatus(r.regional_store_keeper_approval, r.regional_store_keeper_approved_at, status, {
        currentStatuses: ["regional_approved"],
        doneStatuses: ["issued"],
      }),
      actorName: r.regional_sk?.full_name ?? null,
      actedAt: r.regional_store_keeper_approved_at,
      remarks: r.regional_store_keeper_remarks,
    })
  } else {
    if (needsHOD) {
      steps.push({
        key: "hod",
        role: "Head of Department",
        label: "HOD Review",
        status: approvalStatus(r.hod_approval, r.hod_approved_at, status, {
          currentStatuses: ["pending"],
          doneStatuses: ["hod_approved", "ho_approved", "account_approved", "issued"],
        }),
        actorName: r.hod_approver_name || r.hod?.full_name || null,
        actedAt: r.hod_approved_at,
        remarks: r.hod_remarks,
      })
    }

    steps.push({
      key: "executive",
      role: "HO Executive",
      label: "Executive Approval",
      status: approvalStatus(
        r.executive_approval || r.head_office_executive_approval,
        r.executive_approved_at || r.head_office_executive_approved_at,
        status,
        {
          currentStatuses: needsHOD ? ["hod_approved"] : ["pending"],
          doneStatuses: ["ho_approved", "account_approved", "issued"],
        }
      ),
      actorName: r.executive_approver_name || r.executive?.full_name || null,
      actedAt: r.executive_approved_at || r.head_office_executive_approved_at,
      remarks: r.executive_remarks,
    })

    steps.push({
      key: "account_head",
      role: "HO Account Head",
      label: "Account Head Review",
      status: approvalStatus(r.account_head_approval, r.account_head_approved_at, status, {
        currentStatuses: ["ho_approved"],
        doneStatuses: ["account_approved", "issued"],
      }),
      actorName: r.account_head_approver_name || null,
      actedAt: r.account_head_approved_at,
      remarks: r.account_head_remarks,
    })

    steps.push({
      key: "central_store_keeper",
      role: "Head Office Central Stores Keeper",
      label: "Central Store Issuance",
      status: approvalStatus(status === 'issued' ? 'issued' : null, r.updated_at, status, {
        currentStatuses: ["account_approved"],
      }),
      actedAt: status === 'issued' ? r.updated_at : null,
    })
  }

  if (status === "completed" || status === "issued") {
    steps.push({
      key: "completed",
      role: "System",
      label: "Requisition Completed",
      status: "done",
      actedAt: r.updated_at,
    })
  }

  return steps
}

function buildTransferSteps(r: Record<string, any>): ApprovalStep[] {
  const status = String(r.status || "pending").toLowerCase()
  const steps: ApprovalStep[] = []
  const rmDoneStatuses = ["pending_ho_approval", "ho_approved", "issued_to_region", "approved", "completed", "received"]
  const hoEscalationStatuses = ["pending_ho_approval", "ho_approved", "issued_to_region", "received"]

  steps.push({
    key: "submitted",
    role: "Requester",
    label: "Transfer Request Submitted",
    status: "done",
    actorName: r.requester_name || null,
    actedAt: r.created_at,
  })

  if (r.zonal_officer_id || r.zonal_status) {
    steps.push({
      key: "zonal",
      role: "Zonal Officer",
      label: "Zonal Officer Review",
      status:
        r.zonal_status === "approved"
          ? "done"
          : r.zonal_status === "rejected"
          ? "rejected"
          : status === "pending"
          ? "current"
          : "pending",
      actorName: null,
      actedAt: r.zonal_approved_at,
    })
  }

  steps.push({
    key: "regional_manager",
    role: "Regional Manager",
    label: "Regional Manager Approval",
    status: rmDoneStatuses.includes(status)
      ? "done"
      : status === "rejected"
      ? "rejected"
      : (r.zonal_status === "approved" || status === "pending")
      ? "current"
      : "pending",
    actorName: ["pending_ho_approval", "approved", "completed"].includes(status) ? r.approved_by_name || null : null,
    actedAt: ["pending_ho_approval", "approved", "completed"].includes(status) ? r.approved_at || r.updated_at : null,
    remarks: r.rejection_reason || null,
  })

  if (hoEscalationStatuses.includes(status)) {
    steps.push({
      key: "ho_executive",
      role: "Head Office Executive",
      label: "Head Office Executive Approval",
      status:
        ["ho_approved", "issued_to_region", "received"].includes(status)
          ? "done"
          : status === "pending_ho_approval"
          ? "current"
          : status === "rejected"
          ? "rejected"
          : "pending",
      actorName: ["ho_approved", "issued_to_region", "received"].includes(status) ? r.approved_by_name || null : null,
      actedAt: ["ho_approved", "issued_to_region", "received"].includes(status) ? r.approved_at || null : null,
    })

    steps.push({
      key: "central_store_keeper",
      role: "Head Office Central Stores Keeper",
      label: "Issue Approved Quantity",
      status:
        ["issued_to_region", "received"].includes(status)
          ? "done"
          : status === "ho_approved"
          ? "current"
          : "pending",
      actorName: r.issued_by_name || null,
      actedAt: r.issued_at || null,
    })

    steps.push({
      key: "regional_store_keeper",
      role: "Regional Store Keeper",
      label: "Regional Store Receipt",
      status:
        status === "received"
          ? "done"
          : status === "issued_to_region"
          ? "current"
          : "pending",
      actedAt: r.received_at || null,
    })
  }

  if (["approved", "completed", "received"].includes(status)) {
    steps.push({
      key: "completed",
      role: "System",
      label: status === "received" ? "Transfer Completed" : "Stock Transferred",
      status: "done",
      actedAt: r.completed_at || r.received_at || r.approved_at,
    })
  }

  return steps
}

// ─── Step Icon ────────────────────────────────────────────────────────────────

function StepIcon({ status }: { status: ApprovalStep["status"] }) {
  if (status === "done") return <CheckCircle2 className="h-5 w-5 text-green-600" />
  if (status === "current") return <Clock className="h-5 w-5 text-blue-600 animate-pulse" />
  if (status === "rejected") return <XCircle className="h-5 w-5 text-red-500" />
  return <Clock className="h-5 w-5 text-muted-foreground" />
}

function stepRingClass(status: ApprovalStep["status"]) {
  if (status === "done") return "bg-green-50 border-green-400"
  if (status === "current") return "bg-blue-50 border-blue-400"
  if (status === "rejected") return "bg-red-50 border-red-400"
  return "bg-muted/30 border-muted-foreground/30"
}

function connectorClass(status: ApprovalStep["status"]) {
  return status === "done" ? "bg-green-300" : "bg-border"
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function RequestApprovalFlow({ type, record, compact = false }: RequestApprovalFlowProps) {
  const steps = useMemo(
    () => (type === "requisition" ? buildRequisitionSteps(record) : buildTransferSteps(record)),
    [type, record]
  )

  const currentStep = useMemo(() => steps.find(s => s.status === "current"), [steps])
  const rejectedStep = useMemo(() => steps.find(s => s.status === "rejected"), [steps])
  // Only "Fully Approved" if there are at least 2 steps (submitted + at least one approver)
  // AND every step (excluding the submitted step itself) is explicitly "done" or "skipped"
  const nonSubmittedSteps = steps.filter(s => s.key !== "submitted")
  const allDone =
    nonSubmittedSteps.length > 0 &&
    nonSubmittedSteps.every(s => s.status === "done" || s.status === "skipped") &&
    (record.status === "approved" || record.status === "issued" || record.status === "completed")
  const overallStatus = record.status || "pending"

  return (
    <div className="space-y-4">
      {/* Next Action Banner */}
      {!allDone && !rejectedStep && currentStep && (
        <div className="flex items-start gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3">
          <AlertCircle className="h-4 w-4 text-blue-600 mt-0.5 shrink-0" />
          <div className="text-sm space-y-0.5">
            <p className="font-semibold text-blue-800">Awaiting Action</p>
            <p className="text-blue-700">
              <span className="font-medium">{currentStep.role}</span>
              {" — "}
              {currentStep.label}
            </p>
          </div>
        </div>
      )}
      {rejectedStep && (
        <div className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3">
          <XCircle className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />
          <div className="text-sm space-y-0.5">
            <p className="font-semibold text-red-800">Request Rejected</p>
            <p className="text-red-700">
              Rejected at <span className="font-medium">{rejectedStep.label}</span>
              {rejectedStep.remarks ? `: ${rejectedStep.remarks}` : ""}
            </p>
          </div>
        </div>
      )}
      {allDone && (
        <div className="flex items-start gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3">
          <CheckCircle2 className="h-4 w-4 text-green-600 mt-0.5 shrink-0" />
          <div className="text-sm">
            <p className="font-semibold text-green-800">Fully Approved &amp; Completed</p>
          </div>
        </div>
      )}

      {/* Timeline */}
      <div className="relative space-y-0">
        {steps.map((step, idx) => {
          const isLast = idx === steps.length - 1
          return (
            <div key={step.key} className="flex gap-3">
              {/* Spine */}
              <div className="flex flex-col items-center">
                <div className={cn(
                  "flex items-center justify-center w-9 h-9 rounded-full border-2 shrink-0",
                  stepRingClass(step.status)
                )}>
                  <StepIcon status={step.status} />
                </div>
                {!isLast && (
                  <div className={cn("w-0.5 flex-1 min-h-[24px]", connectorClass(step.status))} />
                )}
              </div>

              {/* Content */}
              <div className={cn("flex-1 pb-5", isLast && "pb-1")}>
                <div className="flex items-start justify-between gap-2 mt-1">
                  <div>
                    <p className={cn(
                      "text-sm font-semibold leading-tight",
                      step.status === "current" && "text-blue-700",
                      step.status === "done" && "text-foreground",
                      step.status === "pending" && "text-muted-foreground",
                      step.status === "rejected" && "text-red-700",
                    )}>
                      {step.label}
                    </p>
                    <p className="text-xs text-muted-foreground">{step.role}</p>
                  </div>
                  <Badge
                    variant="outline"
                    className={cn(
                      "text-xs shrink-0",
                      step.status === "done" && "border-green-300 text-green-700 bg-green-50",
                      step.status === "current" && "border-blue-300 text-blue-700 bg-blue-50",
                      step.status === "rejected" && "border-red-300 text-red-700 bg-red-50",
                      step.status === "pending" && "border-border text-muted-foreground",
                    )}
                  >
                    {step.status === "done" && "Approved"}
                    {step.status === "current" && "Pending"}
                    {step.status === "rejected" && "Rejected"}
                    {step.status === "pending" && "Waiting"}
                    {step.status === "skipped" && "Skipped"}
                  </Badge>
                </div>

                {!compact && (step.actorName || step.actedAt || step.remarks) && (
                  <div className="mt-1.5 space-y-1">
                    {step.actorName && (
                      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <User className="h-3 w-3" />
                        <span>{step.actorName}</span>
                      </div>
                    )}
                    {step.actedAt && (
                      <p className="text-xs text-muted-foreground">{fmt(step.actedAt)}</p>
                    )}
                    {step.remarks && (
                      <div className="rounded border border-muted bg-muted/30 px-2 py-1 text-xs text-foreground">
                        {step.remarks}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
