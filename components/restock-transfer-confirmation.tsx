"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/lib/auth"
import { useToast } from "@/hooks/use-toast"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { AlertTriangle, CheckCircle2, Clock, Truck } from "lucide-react"

interface RestockTransferNotification {
  id: number
  related_request_id: number
  type: string
  title: string
  description: string
  read: boolean
}

interface RestockRequestDetail {
  id: number
  chemical_id: number
  chemical_name: string
  requesting_location_id: number
  requesting_location_name: string
  quantity_requested: number
  unit: string
  status: string
  source_location_id: number
  approved_by_ho_executive_name: string
}

export function RestockTransferConfirmation() {
  const { user } = useAuth()
  const { toast } = useToast()
  const [loading, setLoading] = useState(false)
  const [transfers, setTransfers] = useState<RestockTransferNotification[]>([])
  const [selectedTransfer, setSelectedTransfer] = useState<RestockRequestDetail | null>(null)
  const [confirmDialogOpen, setConfirmDialogOpen] = useState(false)
  const [confirmedQuantity, setConfirmedQuantity] = useState("")

  const getErrorMessage = (error: unknown): string | null => {
    if (!error) return null
    if (typeof error === "string") return error
    if (typeof error === "object") {
      const err = error as Record<string, any>
      const msg = [err.message, err.details, err.hint, err.code].filter(Boolean).join(" | ")
      return msg || null
    }
    return String(error)
  }

  useEffect(() => {
    if (user?.id) {
      loadTransferNotifications()
    } else {
      setTransfers([])
    }
  }, [user?.id])

  const loadTransferNotifications = async () => {
    if (!user?.id) return

    try {
      const supabase = createClient()

      const { data, error } = await supabase
        .from("authorization_notifications")
        .select("*")
        .eq("type", "restock_transfer_instruction")
        .eq("user_id", user?.id)
        .order("created_at", { ascending: false })

      if (error) throw error
      setTransfers(data || [])
    } catch (error: unknown) {
      const message = getErrorMessage(error)
      if (message) {
        console.warn("Error loading transfer notifications:", message)
      }
    }
  }

  const loadTransferDetail = async (requestId: number) => {
    try {
      const supabase = createClient()

      const { data, error } = await supabase
        .from("stock_restock_requests")
        .select(`
          *,
          chemicals(name, measurement_unit),
          requesting_location:qcc_locations(name),
          approved_by_hoe:qcc_users(full_name)
        `)
        .eq("id", requestId)
        .single()

      if (error) throw error

      setSelectedTransfer({
        ...data,
        chemical_name: data.chemicals?.name,
        unit: data.chemicals?.measurement_unit,
        requesting_location_name: data.requesting_location?.name,
        approved_by_ho_executive_name: data.approved_by_hoe?.full_name,
      })
      setConfirmDialogOpen(true)
    } catch (error: any) {
      console.error("Error loading transfer detail:", error)
      toast.error("Failed to load transfer details")
    }
  }

  const handleConfirmTransfer = async () => {
    if (!selectedTransfer || !confirmedQuantity) {
      toast.error("Please enter the confirmed quantity")
      return
    }

    const qty = parseInt(confirmedQuantity)
    if (qty <= 0 || qty > selectedTransfer.quantity_requested) {
      toast.error(`Quantity must be between 1 and ${selectedTransfer.quantity_requested}`)
      return
    }

    try {
      setLoading(true)

      const response = await fetch("/api/restock/confirm-transfer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          restockRequestId: selectedTransfer.id,
          confirmedQuantity: qty,
          confirmedByUserId: user?.id,
        }),
      })

      const result = await response.json()

      if (!response.ok) {
        throw new Error(result.error || "Failed to confirm transfer")
      }

      toast.success("Stock transfer confirmed and adjusted successfully")
      setConfirmDialogOpen(false)
      setSelectedTransfer(null)
      setConfirmedQuantity("")
      await loadTransferNotifications()

      // Mark notification as read
      const supabase = createClient()
      const transfer = transfers.find(t => t.related_request_id === selectedTransfer.id)
      if (transfer) {
        await supabase
          .from("authorization_notifications")
          .update({ read: true })
          .eq("id", transfer.id)
      }
    } catch (error: any) {
      console.error("Error confirming transfer:", error)
      toast.error(error.message || "Failed to confirm transfer")
    } finally {
      setLoading(false)
    }
  }

  if (transfers.length === 0) {
    return (
      <Card>
        <CardContent className="p-8 text-center">
          <Truck className="h-12 w-12 mx-auto text-gray-300 mb-4" />
          <p className="text-muted-foreground">No pending restock transfers to process</p>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="w-full space-y-4">
      <div className="flex items-center gap-2 mb-4">
        <AlertTriangle className="h-5 w-5 text-amber-600" />
        <h3 className="font-semibold text-amber-800">
          {transfers.length} pending restock transfer{transfers.length > 1 ? "s" : ""} to process
        </h3>
      </div>

      <div className="space-y-3">
        {transfers.map((transfer) => (
          <Card key={transfer.id}>
            <CardContent className="p-4">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <p className="font-medium mb-2">{transfer.title}</p>
                  <p className="text-sm text-muted-foreground mb-3">{transfer.description}</p>
                  <Badge variant={transfer.read ? "secondary" : "default"}>
                    <Clock className="h-3 w-3 mr-1" />
                    {transfer.read ? "Acknowledged" : "Pending Action"}
                  </Badge>
                </div>
                <Dialog open={confirmDialogOpen && selectedTransfer?.id === transfer.related_request_id} onOpenChange={setConfirmDialogOpen}>
                  <DialogTrigger asChild>
                    <Button
                      onClick={() => loadTransferDetail(transfer.related_request_id)}
                      disabled={loading}
                    >
                      Confirm Transfer
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Confirm Restock Transfer</DialogTitle>
                      <DialogDescription>
                        Confirm the quantity being transferred. Stock will be deducted from your location and added to the requesting location.
                      </DialogDescription>
                    </DialogHeader>

                    {selectedTransfer && (
                      <div className="space-y-4">
                        <div className="p-4 bg-blue-50 rounded-lg space-y-2">
                          <div className="flex justify-between items-center">
                            <span className="font-medium">{selectedTransfer.chemical_name}</span>
                            <Badge variant="outline">{selectedTransfer.unit}</Badge>
                          </div>
                          <p className="text-sm text-muted-foreground">
                            To: {selectedTransfer.requesting_location_name}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            Approved by: {selectedTransfer.approved_by_ho_executive_name}
                          </p>
                        </div>

                        <div className="space-y-2">
                          <Label htmlFor="confirmed-qty">
                            Confirm Quantity (Requested: {selectedTransfer.quantity_requested} {selectedTransfer.unit}) *
                          </Label>
                          <Input
                            id="confirmed-qty"
                            type="number"
                            value={confirmedQuantity}
                            onChange={(e) => setConfirmedQuantity(e.target.value)}
                            placeholder="Enter quantity to transfer"
                            min="1"
                            max={selectedTransfer.quantity_requested}
                          />
                          <p className="text-xs text-muted-foreground">
                            This amount will be deducted from your stock and transferred to {selectedTransfer.requesting_location_name}
                          </p>
                        </div>
                      </div>
                    )}

                    <DialogFooter>
                      <Button
                        variant="outline"
                        onClick={() => {
                          setConfirmDialogOpen(false)
                          setSelectedTransfer(null)
                          setConfirmedQuantity("")
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        onClick={handleConfirmTransfer}
                        disabled={loading || !confirmedQuantity}
                        className="gap-2"
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        {loading ? "Processing..." : "Confirm & Transfer"}
                      </Button>
                    </DialogFooter>
                  </DialogContent>
                </Dialog>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}
