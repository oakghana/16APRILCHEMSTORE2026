"use client"

import { useState, useEffect } from "react"
import { useRouter } from "next/navigation"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { Alert, AlertDescription } from "@/components/ui/alert"
import { Badge } from "@/components/ui/badge"
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Info,
  Loader2,
  ThumbsDown,
  ThumbsUp,
  X,
} from "lucide-react"
import { showSuccessToast, showErrorToast } from "@/lib/toast-notifications"

const REQUIRED_DEPARTMENTS = ["Audit", "Procurement", "Security", "User Department"]

const roleToDepartmentMap: { [key: string]: string } = {
  Audit: "Audit",
  "Audit Inspector": "Audit",
  Procurement: "Procurement",
  "Procurement Inspector": "Procurement",
  Security: "Security",
  "Security Inspector": "Security",
  "Security Manager": "Security",
  "User Department": "User Department",
  "User Department Inspector": "User Department",
}

interface ConfirmationDialogProps {
  inspection: any
  isOpen: boolean
  onClose: () => void
  department: string
  onConfirmed: () => void
}

export function BatchConfirmationDialog({
  inspection,
  isOpen,
  onClose,
  department,
  onConfirmed,
}: ConfirmationDialogProps) {
  const [remarks, setRemarks] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [rejectionReason, setRejectionReason] = useState("")
  const [confirmationMode, setConfirmationMode] = useState<"confirm" | "reject" | null>(null)
  const [error, setError] = useState<string | null>(null)

  const user = typeof window !== "undefined" ? JSON.parse(localStorage.getItem("qcc_user") || "{}") : {}

  const handleConfirm = async () => {
    if (!inspection?.id || !department || !user?.id) {
      setError("Missing required information")
      return
    }

    setError(null)
    setIsSubmitting(true)

    try {
      const payload = {
        inspectionId: inspection.id,
        userId: user.id,
        department,
        remarks: remarks || `${department} confirms batch inspection`,
        confirmationStatus: "confirmed",
      }

      console.log("[v0] Submitting confirmation:", payload)

      const res = await fetch("/api/inspections/confirm-department", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      const result = await res.json()
      console.log("[v0] Confirmation response:", result, "Status:", res.status)

      // Handle 409 Conflict (already submitted) as success since it was saved before
      if (res.status === 409) {
        showSuccessToast.operationSuccess(`${department} confirmation was already submitted for this inspection`)
        setRemarks("")
        setConfirmationMode(null)
        setTimeout(() => {
          onClose()
          onConfirmed()
        }, 500)
        return
      }

      if (!res.ok) {
        throw new Error(result.error || "Failed to confirm inspection")
      }

      showSuccessToast.operationSuccess(`${department} inspection has been confirmed`)
      setRemarks("")
      setConfirmationMode(null)
      setTimeout(() => {
        onClose()
        onConfirmed()
      }, 500)
    } catch (err: any) {
      console.error("[v0] Confirmation error:", err)
      const errorMessage = err.message || "Failed to submit confirmation"
      setError(errorMessage)
      showErrorToast.operationFailed(errorMessage)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleReject = async () => {
    if (!inspection?.id || !department || !user?.id) {
      setError("Missing required information")
      return
    }

    if (!rejectionReason.trim()) {
      setError("Please provide a reason for not confirming")
      return
    }

    setError(null)
    setIsSubmitting(true)

    try {
      const payload = {
        inspectionId: inspection.id,
        userId: user.id,
        department,
        remarks: rejectionReason,
        confirmationStatus: "rejected",
      }

      console.log("[v0] Submitting rejection:", payload)

      const res = await fetch("/api/inspections/confirm-department", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      })

      const result = await res.json()
      console.log("[v0] Rejection response:", result, "Status:", res.status)

      // Handle 409 Conflict (already submitted) as success since it was saved before
      if (res.status === 409) {
        showSuccessToast.operationSuccess(`${department} rejection was already submitted for this inspection`)
        setRejectionReason("")
        setConfirmationMode(null)
        setTimeout(() => {
          onClose()
          onConfirmed()
        }, 500)
        return
      }

      if (!res.ok) {
        throw new Error(result.error || "Failed to submit rejection")
      }

      showSuccessToast.operationSuccess(`${department} rejection recorded: ${rejectionReason}`)
      setRejectionReason("")
      setConfirmationMode(null)
      setTimeout(() => {
        onClose()
        onConfirmed()
      }, 500)
    } catch (err: any) {
      console.error("[v0] Rejection error:", err)
      const errorMessage = err.message || "Failed to submit rejection"
      setError(errorMessage)
      showErrorToast.operationFailed(errorMessage)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleCancel = () => {
    setRemarks("")
    setRejectionReason("")
    setConfirmationMode(null)
    setError(null)
    onClose()
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleCancel}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Batch Inspection Confirmation</DialogTitle>
          <DialogDescription>
            You are confirming as <strong>{department}</strong> Inspector for inspection request{" "}
            <strong>{inspection?.request_number}</strong>
          </DialogDescription>
        </DialogHeader>

        {error && (
          <Alert variant="destructive">
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}

        {!confirmationMode ? (
          <div className="space-y-4 py-4">
            {/* Inspection Details */}
            <div className="grid grid-cols-2 gap-3 bg-slate-50 rounded-lg p-4">
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase">Request #</p>
                <p className="font-semibold text-lg">{inspection?.request_number}</p>
              </div>
              <div>
                <p className="text-xs font-medium text-muted-foreground uppercase">Raised</p>
                <p className="font-semibold">
                  {new Date(inspection?.created_at).toLocaleDateString("en-GB")}
                </p>
              </div>
              <div className="col-span-2">
                <p className="text-xs font-medium text-muted-foreground uppercase">Status</p>
                <Badge variant="outline" className="mt-1">
                  {inspection?.status?.toUpperCase()}
                </Badge>
              </div>
            </div>

            {/* Confirmation Progress */}
            <div className="border rounded-lg p-4">
              <p className="font-semibold text-sm mb-3">Confirmation Progress</p>
              <div className="flex flex-wrap gap-2">
                {REQUIRED_DEPARTMENTS.map((dept) => {
                  const confirmations = inspection?.inspection_confirmations || []
                  const isConfirmed = confirmations.some((c: any) => c.department === dept && c.confirmed_at)
                  const isRejected = confirmations.some((c: any) => c.department === dept && c.rejection_reason)
                  const isCurrent = dept === department

                  return (
                    <div key={dept} className="flex items-center gap-1">
                      <span
                        className={`inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-full border font-medium ${
                          isConfirmed
                            ? "bg-green-100 text-green-800 border-green-300"
                            : isRejected
                              ? "bg-red-100 text-red-800 border-red-300"
                              : isCurrent
                                ? "bg-amber-100 text-amber-800 border-amber-400 animate-pulse"
                                : "bg-muted text-muted-foreground border-border"
                        }`}
                      >
                        {isConfirmed && <CheckCircle2 className="h-3 w-3" />}
                        {isRejected && <X className="h-3 w-3" />}
                        {dept}
                        {isCurrent && !isConfirmed && !isRejected && " (You)"}
                      </span>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Chemical Batches */}
            <div className="border rounded-lg p-4">
              <p className="font-semibold text-sm mb-3">Chemical Batches for Inspection</p>
              {inspection?.inspection_batches && inspection.inspection_batches.length > 0 ? (
                <div className="space-y-2">
                  {inspection.inspection_batches.map((batch: any) => (
                    <div key={batch.id} className="flex items-start justify-between p-3 bg-slate-50 rounded border border-slate-200">
                      <div className="flex-1">
                        <p className="font-medium text-sm">{batch.chemicals?.name || 'Unknown Chemical'}</p>
                        <p className="text-xs text-muted-foreground mt-1">
                          Batch: {batch.batch_number}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Expected Qty: {batch.expected_quantity} {batch.chemicals?.measurement_unit || 'units'}
                        </p>
                      </div>
                      {batch.is_locked && (
                        <Badge variant="outline" className="ml-2 bg-amber-50 text-amber-700 border-amber-300">
                          Locked
                        </Badge>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">No batches in this inspection request</p>
              )}
            </div>

            {/* Notes */}
            {inspection?.notes && (
              <Alert>
                <Info className="h-4 w-4" />
                <AlertDescription>
                  <strong>Inspection Notes:</strong> {inspection.notes}
                </AlertDescription>
              </Alert>
            )}

            {/* Decision Buttons */}
            <DialogFooter className="gap-2 flex-col sm:flex-row">
              <Button variant="outline" onClick={handleCancel} disabled={isSubmitting}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={() => setConfirmationMode("reject")}
                disabled={isSubmitting}
                className="gap-2"
              >
                <ThumbsDown className="h-4 w-4" />
                Do Not Confirm
              </Button>
              <Button
                onClick={() => setConfirmationMode("confirm")}
                disabled={isSubmitting}
                className="bg-green-600 hover:bg-green-700 gap-2"
              >
                <ThumbsUp className="h-4 w-4" />
                Confirm Inspection
              </Button>
            </DialogFooter>
          </div>
        ) : confirmationMode === "confirm" ? (
          <div className="space-y-4 py-4">
            <Alert className="bg-green-50 border-green-200">
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              <AlertDescription className="text-green-800">
                You are confirming that the {department} team has reviewed and approved this batch inspection.
              </AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Label htmlFor="confirm-remarks">Remarks (optional)</Label>
              <Textarea
                id="confirm-remarks"
                placeholder="Add any observations or notes from your inspection..."
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                rows={4}
                className="resize-none"
                disabled={isSubmitting}
              />
            </div>

            <DialogFooter className="gap-2 flex-col sm:flex-row">
              <Button variant="outline" onClick={() => setConfirmationMode(null)} disabled={isSubmitting}>
                Back
              </Button>
              <Button onClick={handleConfirm} disabled={isSubmitting} className="bg-green-600 hover:bg-green-700 gap-2">
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Confirm
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4 py-4">
            <Alert variant="destructive" className="bg-red-50 border-red-200">
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription className="text-red-800">
                By not confirming, you are indicating that the batch does not meet the {department}{" "}
                department&apos;s standards or requirements.
              </AlertDescription>
            </Alert>

            <div className="space-y-2">
              <Label htmlFor="rejection-reason">Reason for Not Confirming *</Label>
              <Textarea
                id="rejection-reason"
                placeholder="Please explain why you cannot confirm this batch inspection..."
                value={rejectionReason}
                onChange={(e) => setRejectionReason(e.target.value)}
                rows={4}
                className="resize-none border-red-200"
                disabled={isSubmitting}
              />
              {!rejectionReason.trim() && (
                <p className="text-xs text-red-600">Required - Please provide a reason</p>
              )}
            </div>

            <DialogFooter className="gap-2 flex-col sm:flex-row">
              <Button variant="outline" onClick={() => setConfirmationMode(null)} disabled={isSubmitting}>
                Back
              </Button>
              <Button
                variant="destructive"
                onClick={handleReject}
                disabled={isSubmitting || !rejectionReason.trim()}
                className="gap-2"
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit Rejection
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
