"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/lib/auth"
import { isCentralKeeperRole } from "@/lib/role-utils"
import { usePagination } from "@/lib/hooks/use-pagination"
import { PaginationControls } from "@/components/ui/pagination-controls"
import { toast } from "sonner"
import { ClipboardList, Package, Send, ShieldCheck, Edit2, Save, X } from "lucide-react"

interface ChemicalOption {
  id: number
  name: string
  measurement_unit?: string | null
}

interface AuthorizationRow {
  id: number
  quantity: number
  unit_type: string
  status: string
  required_approver_role: string
  notes?: string | null
  created_at: string
  chemical?: { name?: string }
}

interface StorekeeperRow {
  id: number
  quantity: number
  reason: string
  status: string
  created_at: string
  chemical?: { name?: string; measurement_unit?: string | null }
}

export function KeeperRequestCenter() {
  const supabase = createClient()
  const { user } = useAuth()

  const canAccess = useMemo(() => isCentralKeeperRole(user?.user_roles?.name), [user?.user_roles?.name])

  const [chemicals, setChemicals] = useState<ChemicalOption[]>([])
  const [loading, setLoading] = useState(false)

  const [authChemicalId, setAuthChemicalId] = useState<string>("")
  const [authQty, setAuthQty] = useState<string>("")
  const [authUnit, setAuthUnit] = useState<string>("")
  const [authNotes, setAuthNotes] = useState<string>("")

  const [skChemicalId, setSkChemicalId] = useState<string>("")
  const [skQty, setSkQty] = useState<string>("")
  const [skReason, setSkReason] = useState<string>("")

  const [myAuthRequests, setMyAuthRequests] = useState<AuthorizationRow[]>([])
  const [myStorekeeperRequests, setMyStorekeeperRequests] = useState<StorekeeperRow[]>([])
  const [editingStorekeeperRequestId, setEditingStorekeeperRequestId] = useState<number | null>(null)
  const [editStorekeeperQty, setEditStorekeeperQty] = useState<string>("")
  const [editStorekeeperReason, setEditStorekeeperReason] = useState<string>("")

  const selectedAuthChemical = useMemo(
    () => chemicals.find((c) => String(c.id) === authChemicalId),
    [chemicals, authChemicalId],
  )

  const selectedSkChemical = useMemo(
    () => chemicals.find((c) => String(c.id) === skChemicalId),
    [chemicals, skChemicalId],
  )

  const authRequestsPagination = usePagination(myAuthRequests, { defaultPageSize: 10 })
  const storekeeperRequestsPagination = usePagination(myStorekeeperRequests, { defaultPageSize: 10 })

  const parseQuantity = (value: string) => {
    const normalized = value.trim().replace(/,/g, ".")
    const parsed = Number(normalized)
    return Number.isFinite(parsed) ? parsed : NaN
  }

  const authQtyNumber = useMemo(() => parseQuantity(authQty), [authQty])
  const skQtyNumber = useMemo(() => parseQuantity(skQty), [skQty])

  const canSubmitAuthorization = Boolean(authChemicalId) && Number.isFinite(authQtyNumber) && authQtyNumber > 0
  const canSubmitStorekeeper =
    Boolean(skChemicalId) && Number.isFinite(skQtyNumber) && skQtyNumber > 0 && skReason.trim().length > 0

  useEffect(() => {
    if (selectedAuthChemical?.measurement_unit && !authUnit.trim()) {
      setAuthUnit(selectedAuthChemical.measurement_unit)
    }
  }, [selectedAuthChemical, authUnit])

  const loadData = useCallback(async () => {
    if (!user?.id || !canAccess) return

    setLoading(true)
    try {
      const [chemicalsRes, authRes, skRes] = await Promise.all([
        supabase
          .from("chemicals")
          .select("id, name, measurement_unit")
          .eq("is_deactivated", false)
          .order("name", { ascending: true }),
        supabase
          .from("authorization_requests")
          .select("id, quantity, unit_type, status, required_approver_role, notes, created_at, chemical:chemicals(name)")
          .eq("requester_id", user.id)
          .order("created_at", { ascending: false })
          .limit(20),
        supabase
          .from("storekeeper_requests")
          .select("id, quantity, reason, status, created_at, chemical:chemicals(name)")
          .eq("storekeeper_id", user.id)
          .order("created_at", { ascending: false })
          .limit(20),
      ])

      if (chemicalsRes.error) throw chemicalsRes.error
      if (authRes.error) throw authRes.error
      if (skRes.error) throw skRes.error

      setChemicals((chemicalsRes.data || []) as ChemicalOption[])
      setMyAuthRequests((authRes.data || []) as AuthorizationRow[])
      setMyStorekeeperRequests((skRes.data || []) as StorekeeperRow[])
    } catch (error: any) {
      toast.error(error?.message || "Failed to load request center data")
    } finally {
      setLoading(false)
    }
  }, [supabase, user?.id, canAccess])

  useEffect(() => {
    loadData()
  }, [loadData])

  const submitAuthorizationRequest = async () => {
    if (!user?.id || !canAccess) return
    if (!authChemicalId) {
      toast.error("Select a chemical")
      return
    }

    if (!authQty.trim()) {
      toast.error("Enter quantity")
      return
    }

    const qty = authQtyNumber
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error("Quantity must be greater than 0")
      return
    }

    try {
      const { error } = await supabase.from("authorization_requests").insert({
        chemical_id: Number(authChemicalId),
        quantity: qty,
        unit_type: authUnit || selectedAuthChemical?.measurement_unit || "units",
        status: "pending",
        requester_id: user.id,
        requester_role: user.user_roles?.name || "Head Office Central Stores Keeper",
        location_id: user.location_id,
        required_approver_role: "Head Office Executive",
        notes: authNotes || null,
      })

      if (error) throw error

      toast.success("Authorization request submitted to Head Office approvers")
      setAuthChemicalId("")
      setAuthQty("")
      setAuthUnit("")
      setAuthNotes("")
      await loadData()
    } catch (error: any) {
      toast.error(error?.message || "Failed to submit authorization request")
    }
  }

  const submitStorekeeperRequest = async () => {
    if (!user?.id || !canAccess) return
    if (!skChemicalId) {
      toast.error("Select a chemical")
      return
    }

    if (!skQty.trim()) {
      toast.error("Enter quantity")
      return
    }

    if (!skReason.trim()) {
      toast.error("Enter a reason for replenishment")
      return
    }

    const qty = skQtyNumber
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error("Quantity must be greater than 0")
      return
    }

    try {
      const { error } = await supabase.from("storekeeper_requests").insert({
        chemical_id: Number(skChemicalId),
        quantity: qty,
        reason: skReason.trim(),
        status: "pending",
        storekeeper_id: user.id,
      })

      if (error) throw error

      toast.success("Storekeeper replenishment request submitted to Head Office approvers")
      setSkChemicalId("")
      setSkQty("")
      setSkReason("")
      await loadData()
    } catch (error: any) {
      toast.error(error?.message || "Failed to submit storekeeper request")
    }
  }

  const beginEditStorekeeperRequest = (row: StorekeeperRow) => {
    if (row.status !== "pending") return
    setEditingStorekeeperRequestId(row.id)
    setEditStorekeeperQty(String(row.quantity || ""))
    setEditStorekeeperReason(String(row.reason || ""))
  }

  const cancelEditStorekeeperRequest = () => {
    setEditingStorekeeperRequestId(null)
    setEditStorekeeperQty("")
    setEditStorekeeperReason("")
  }

  const saveEditStorekeeperRequest = async (row: StorekeeperRow) => {
    const qty = parseQuantity(editStorekeeperQty)
    const reason = editStorekeeperReason.trim()

    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error("Quantity must be greater than 0")
      return
    }
    if (!reason) {
      toast.error("Enter a reason for replenishment")
      return
    }

    try {
      const { error } = await supabase
        .from("storekeeper_requests")
        .update({ quantity: qty, reason, updated_at: new Date().toISOString() })
        .eq("id", row.id)
        .eq("storekeeper_id", user?.id)
        .eq("status", "pending")

      if (error) throw error

      toast.success("Storekeeper request updated")
      cancelEditStorekeeperRequest()
      await loadData()
    } catch (error: any) {
      toast.error(error?.message || "Failed to update request")
    }
  }

  if (!canAccess) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Request Center</CardTitle>
          <CardDescription>Only Head Office Central/Nsawam Store Keeper can access this section.</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5" />
            Keeper Request Center
          </CardTitle>
          <CardDescription>
            Submit requests that flow directly into the Approval tab queues for Head Office approvers.
          </CardDescription>
        </CardHeader>
      </Card>

      <Tabs defaultValue="authorization" className="space-y-4">
        <TabsList className="grid grid-cols-2 w-full">
          <TabsTrigger value="authorization" className="gap-2">
            <ShieldCheck className="h-4 w-4" /> Authorization Request
          </TabsTrigger>
          <TabsTrigger value="storekeeper" className="gap-2">
            <Package className="h-4 w-4" /> Storekeeper Request
          </TabsTrigger>
        </TabsList>

        <TabsContent value="authorization" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">New Authorization Request</CardTitle>
              <CardDescription>
                Creates a pending record in Authorization queue for Head Office approvers.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Select value={authChemicalId} onValueChange={setAuthChemicalId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select chemical" />
                </SelectTrigger>
                <SelectContent>
                  {chemicals.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input type="number" min="0.01" step="0.01" placeholder="Quantity" value={authQty} onChange={(e) => setAuthQty(e.target.value)} />
              {authQty.trim().length > 0 && (!Number.isFinite(authQtyNumber) || authQtyNumber <= 0) && (
                <p className="text-xs text-destructive md:col-span-2">Quantity must be greater than 0.</p>
              )}
              <Input
                placeholder="Unit type"
                value={authUnit}
                onChange={(e) => setAuthUnit(e.target.value)}
                className="md:col-span-1"
              />
              <Input value="Head Office Executive" readOnly className="bg-muted" />
              <Textarea
                placeholder="Notes (optional)"
                value={authNotes}
                onChange={(e) => setAuthNotes(e.target.value)}
                className="md:col-span-2"
              />
              <div className="md:col-span-2 flex justify-end">
                <Button onClick={submitAuthorizationRequest} disabled={loading || !canSubmitAuthorization}>
                  <Send className="h-4 w-4 mr-2" /> Submit Authorization
                </Button>
              </div>
              {!canSubmitAuthorization && (
                <p className="text-xs text-muted-foreground md:col-span-2 text-right">
                  Select chemical and enter a valid quantity to enable submission.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">My Authorization Requests</CardTitle>
              <CardDescription>
                Showing {authRequestsPagination.totalItems} request{authRequestsPagination.totalItems === 1 ? "" : "s"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {myAuthRequests.length === 0 ? (
                <p className="text-sm text-muted-foreground">No authorization requests submitted yet.</p>
              ) : (
                authRequestsPagination.paginatedItems.map((r) => (
                  <div key={r.id} className="border rounded-md p-3 flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-sm">{r.chemical?.name || "Unknown chemical"}</p>
                      <p className="text-xs text-muted-foreground">{r.quantity} {r.unit_type} • {new Date(r.created_at).toLocaleDateString()}</p>
                      <p className="text-xs text-muted-foreground">Approver: {r.required_approver_role}</p>
                    </div>
                    <Badge variant={r.status === "approved" ? "default" : r.status === "rejected" ? "destructive" : "secondary"}>
                      {r.status}
                    </Badge>
                  </div>
                ))
              )}
              {myAuthRequests.length > 0 && (
                <PaginationControls
                  currentPage={authRequestsPagination.currentPage}
                  pageSize={authRequestsPagination.pageSize}
                  totalItems={authRequestsPagination.totalItems}
                  totalPages={authRequestsPagination.totalPages}
                  startIndex={authRequestsPagination.startIndex}
                  endIndex={authRequestsPagination.endIndex}
                  onPageChange={authRequestsPagination.setCurrentPage}
                  onPageSizeChange={authRequestsPagination.setPageSize}
                  itemLabel="authorization requests"
                  className="mt-3 flex flex-col gap-3 border-t border-border/50 pt-3 sm:flex-row sm:items-center sm:justify-between"
                />
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="storekeeper" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">New Storekeeper Replenishment Request</CardTitle>
              <CardDescription>
                Creates a pending record in Storekeeper Requests queue for Head Office approvers.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Select value={skChemicalId} onValueChange={setSkChemicalId}>
                <SelectTrigger>
                  <SelectValue placeholder="Select chemical" />
                </SelectTrigger>
                <SelectContent>
                  {chemicals.map((c) => (
                    <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input type="number" min="0.01" step="0.01" placeholder="Quantity" value={skQty} onChange={(e) => setSkQty(e.target.value)} />
              {skQty.trim().length > 0 && (!Number.isFinite(skQtyNumber) || skQtyNumber <= 0) && (
                <p className="text-xs text-destructive md:col-span-2">Quantity must be greater than 0.</p>
              )}
              <Input
                value={selectedSkChemical?.measurement_unit || "units"}
                readOnly
                className="md:col-span-1 bg-muted"
              />
              <div className="hidden md:block" />
              <Textarea
                placeholder="Reason for replenishment"
                value={skReason}
                onChange={(e) => setSkReason(e.target.value)}
                className="md:col-span-2"
              />
              <div className="md:col-span-2 flex justify-end">
                <Button onClick={submitStorekeeperRequest} disabled={loading || !canSubmitStorekeeper}>
                  <Send className="h-4 w-4 mr-2" /> Submit Storekeeper Request
                </Button>
              </div>
              {!canSubmitStorekeeper && (
                <p className="text-xs text-muted-foreground md:col-span-2 text-right">
                  Select chemical, enter valid quantity, and provide reason to submit.
                </p>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">My Storekeeper Requests</CardTitle>
              <CardDescription>
                Showing {storekeeperRequestsPagination.totalItems} request{storekeeperRequestsPagination.totalItems === 1 ? "" : "s"}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {myStorekeeperRequests.length === 0 ? (
                <p className="text-sm text-muted-foreground">No storekeeper requests submitted yet.</p>
              ) : (
                storekeeperRequestsPagination.paginatedItems.map((r) => (
                  <div key={r.id} className="border rounded-md p-3 flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-sm">{r.chemical?.name || "Unknown chemical"}</p>
                      {editingStorekeeperRequestId === r.id ? (
                        <div className="space-y-2 mt-2">
                          <Input
                            type="number"
                            min="0.01"
                            step="0.01"
                            value={editStorekeeperQty}
                            onChange={(e) => setEditStorekeeperQty(e.target.value)}
                            className="h-8"
                          />
                          <Textarea
                            value={editStorekeeperReason}
                            onChange={(e) => setEditStorekeeperReason(e.target.value)}
                            rows={2}
                          />
                        </div>
                      ) : (
                        <>
                          <p className="text-xs text-muted-foreground">{r.quantity} {r.chemical?.measurement_unit || "units"} • {new Date(r.created_at).toLocaleDateString()}</p>
                          <p className="text-xs text-muted-foreground line-clamp-2">{r.reason}</p>
                        </>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <Badge variant={r.status === "approved" ? "default" : r.status === "rejected" ? "destructive" : "secondary"}>
                        {r.status}
                      </Badge>
                      {r.status === "pending" && editingStorekeeperRequestId !== r.id && (
                        <Button size="sm" variant="outline" onClick={() => beginEditStorekeeperRequest(r)}>
                          <Edit2 className="h-3.5 w-3.5 mr-1" /> Edit
                        </Button>
                      )}
                      {editingStorekeeperRequestId === r.id && (
                        <>
                          <Button size="sm" onClick={() => saveEditStorekeeperRequest(r)}>
                            <Save className="h-3.5 w-3.5 mr-1" /> Save
                          </Button>
                          <Button size="sm" variant="ghost" onClick={cancelEditStorekeeperRequest}>
                            <X className="h-3.5 w-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                ))
              )}
              {myStorekeeperRequests.length > 0 && (
                <PaginationControls
                  currentPage={storekeeperRequestsPagination.currentPage}
                  pageSize={storekeeperRequestsPagination.pageSize}
                  totalItems={storekeeperRequestsPagination.totalItems}
                  totalPages={storekeeperRequestsPagination.totalPages}
                  startIndex={storekeeperRequestsPagination.startIndex}
                  endIndex={storekeeperRequestsPagination.endIndex}
                  onPageChange={storekeeperRequestsPagination.setCurrentPage}
                  onPageSizeChange={storekeeperRequestsPagination.setPageSize}
                  itemLabel="storekeeper requests"
                  className="mt-3 flex flex-col gap-3 border-t border-border/50 pt-3 sm:flex-row sm:items-center sm:justify-between"
                />
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
