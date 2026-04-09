"use client"

import { useEffect, useMemo, useState } from "react"
import Image from "next/image"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Button } from "@/components/ui/button"
import { createClient } from "@/lib/supabase/client"
import { ShoppingCart, CalendarDays, User2, Building2, Package } from "lucide-react"

interface QueueItem {
  id: number
  source: "authorization" | "storekeeper" | "requisition"
  chemical_name: string
  quantity: number
  unit: string
  requester_name: string
  location_name: string
  reason?: string
  approved_at?: string
  created_at: string
}

interface ChemicalProcurementQueueProps {
  currentUserName?: string
}

export function ChemicalProcurementQueue({ currentUserName }: ChemicalProcurementQueueProps) {
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [queue, setQueue] = useState<QueueItem[]>([])
  const [activeTab, setActiveTab] = useState<"all" | "authorization" | "storekeeper" | "requisition">("all")

  useEffect(() => {
    void loadQueue()
  }, [])

  const loadQueue = async () => {
    setLoading(true)
    try {
      const [authRes, skRes, requisitionRes] = await Promise.all([
        supabase
          .from("authorization_requests")
          .select(`
            id,
            quantity,
            unit_type,
            created_at,
            approved_at,
            notes,
            chemical:chemicals(name),
            requester:qcc_users!authorization_requests_requester_id_fkey(full_name),
            location:qcc_locations(name)
          `)
          .eq("status", "approved")
          .order("approved_at", { ascending: false })
          .limit(300),
        supabase
          .from("storekeeper_requests")
          .select(`
            id,
            quantity,
            created_at,
            updated_at,
            reason,
            chemical:chemicals(name, measurement_unit),
            storekeeper:qcc_users!storekeeper_requests_storekeeper_id_fkey(full_name, qcc_locations(name))
          `)
          .eq("status", "approved")
          .order("updated_at", { ascending: false })
          .limit(300),
        supabase
          .from("chemical_requisitions")
          .select(`
            id,
            requisition_number,
            status,
            updated_at,
            account_head_approved_at,
            location:qcc_locations(name),
            requester:qcc_users!chemical_requisitions_requested_by_fkey(full_name),
            requisition_items(
              quantity_figures,
              chemical:chemical_id(name, measurement_unit)
            )
          `)
          .eq("status", "account_approved")
          .order("updated_at", { ascending: false })
          .limit(300),
      ])

      if (authRes.error) throw authRes.error
      if (skRes.error) throw skRes.error
      if (requisitionRes.error) throw requisitionRes.error

      const authQueue: QueueItem[] = (authRes.data || []).map((item: any) => ({
        id: item.id,
        source: "authorization",
        chemical_name: item.chemical?.name || "Unknown chemical",
        quantity: Number(item.quantity || 0),
        unit: item.unit_type || "units",
        requester_name: item.requester?.full_name || "Unknown requester",
        location_name: item.location?.name || "Unknown location",
        reason: item.notes || undefined,
        approved_at: item.approved_at || undefined,
        created_at: item.created_at,
      }))

      const skQueue: QueueItem[] = (skRes.data || []).map((item: any) => ({
        id: item.id,
        source: "storekeeper",
        chemical_name: item.chemical?.name || "Unknown chemical",
        quantity: Number(item.quantity || 0),
        unit: item.chemical?.measurement_unit || "units",
        requester_name: item.storekeeper?.full_name || "Unknown requester",
        location_name: item.storekeeper?.qcc_locations?.name || "Unknown location",
        reason: item.reason || undefined,
        approved_at: item.updated_at || undefined,
        created_at: item.created_at,
      }))

      const requisitionQueue: QueueItem[] = (requisitionRes.data || []).flatMap((req: any) => {
        const approvedAt = req.account_head_approved_at || req.updated_at || req.created_at
        const requesterName = req.requester?.full_name || "Unknown requester"
        const locationName = req.location?.name || "Unknown location"

        return (req.requisition_items || []).map((it: any) => ({
          id: Number(req.id),
          source: "requisition" as const,
          chemical_name: it.chemical?.name || "Unknown chemical",
          quantity: Number(it.quantity_figures || 0),
          unit: it.chemical?.measurement_unit || "units",
          requester_name: requesterName,
          location_name: locationName,
          reason: `Requisition ${req.requisition_number} approved by Executive + Account Head`,
          approved_at: approvedAt,
          created_at: req.updated_at || req.created_at,
        }))
      })

      const merged = [...authQueue, ...skQueue, ...requisitionQueue].sort((a, b) => {
        const aDate = new Date(a.approved_at || a.created_at).getTime()
        const bDate = new Date(b.approved_at || b.created_at).getTime()
        return bDate - aDate
      })

      setQueue(merged)
    } finally {
      setLoading(false)
    }
  }

  const filteredQueue = useMemo(() => {
    if (activeTab === "all") return queue
    return queue.filter((item) => item.source === activeTab)
  }, [queue, activeTab])

  const totalItems = filteredQueue.length
  const totalQuantity = filteredQueue.reduce((sum, item) => sum + item.quantity, 0)

  const handlePrint = () => {
    const printable = document.getElementById("procurement-print-sheet")
    if (!printable) return

    const popup = window.open("", "_blank", "width=980,height=760")
    if (!popup) return

    popup.document.write(`
      <html>
        <head>
          <title>Chemical Request / Need To Buy</title>
          <style>
            body { font-family: Georgia, serif; margin: 24px; color: #1f2937; }
            .head { display: flex; align-items: center; gap: 14px; border-bottom: 2px solid #111827; padding-bottom: 10px; margin-bottom: 14px; }
            .meta { font-size: 12px; color: #4b5563; margin-bottom: 14px; }
            table { width: 100%; border-collapse: collapse; font-size: 12px; }
            th, td { border: 1px solid #d1d5db; padding: 8px; text-align: left; vertical-align: top; }
            th { background: #f3f4f6; }
            .badge { display: inline-block; padding: 2px 6px; border-radius: 4px; border: 1px solid #cbd5e1; font-size: 11px; }
          </style>
        </head>
        <body>${printable.innerHTML}</body>
      </html>
    `)
    popup.document.close()
    popup.focus()
    popup.print()
  }

  return (
    <div className="space-y-4">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShoppingCart className="h-5 w-5" />
            Chemical Request / Need To Buy
          </CardTitle>
          <CardDescription>
            Approved executive and keeper requests awaiting procurement planning.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Badge variant="secondary">Items: {totalItems}</Badge>
          <Badge variant="outline">Total quantity: {totalQuantity.toLocaleString()}</Badge>
          <Button variant="outline" size="sm" onClick={loadQueue} disabled={loading}>
            Refresh
          </Button>
          <Button size="sm" onClick={handlePrint}>Print Branded Sheet</Button>
        </CardContent>
      </Card>

      <Tabs value={activeTab} onValueChange={(v) => setActiveTab(v as any)}>
        <TabsList className="grid w-full grid-cols-4">
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="requisition">Requisition</TabsTrigger>
          <TabsTrigger value="authorization">Authorization</TabsTrigger>
          <TabsTrigger value="storekeeper">Storekeeper</TabsTrigger>
        </TabsList>

        <TabsContent value={activeTab} className="space-y-3">
          {loading ? (
            <Card>
              <CardContent className="py-8 text-sm text-muted-foreground">Loading procurement queue...</CardContent>
            </Card>
          ) : filteredQueue.length === 0 ? (
            <Card>
              <CardContent className="py-8 text-sm text-muted-foreground">No approved requests awaiting procurement.</CardContent>
            </Card>
          ) : (
            filteredQueue.map((item) => (
              <Card key={`${item.source}-${item.id}`}>
                <CardContent className="pt-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-2">
                      <p className="font-semibold">{item.chemical_name}</p>
                      <div className="flex flex-wrap gap-2 text-xs text-muted-foreground">
                        <span className="inline-flex items-center gap-1"><Package className="h-3 w-3" /> {item.quantity} {item.unit}</span>
                        <span className="inline-flex items-center gap-1"><User2 className="h-3 w-3" /> {item.requester_name}</span>
                        <span className="inline-flex items-center gap-1"><Building2 className="h-3 w-3" /> {item.location_name}</span>
                        <span className="inline-flex items-center gap-1"><CalendarDays className="h-3 w-3" /> {new Date(item.approved_at || item.created_at).toLocaleString()}</span>
                      </div>
                      {item.reason && <p className="text-sm text-muted-foreground">{item.reason}</p>}
                    </div>
                    <Badge variant="outline">
                      {item.source === "authorization" ? "Authorization" : item.source === "storekeeper" ? "Storekeeper" : "Requisition"}
                    </Badge>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>

      <div id="procurement-print-sheet" className="hidden">
        <div className="head">
          <img src="/logo.png" alt="QCC" width="44" height="44" />
          <div>
            <h2 style={{ margin: 0 }}>QCC CHEMSTORE - Chemical Request / Need To Buy</h2>
            <p style={{ margin: "4px 0 0", fontSize: "12px", color: "#4b5563" }}>
              Approved requests pending procurement action
            </p>
          </div>
        </div>
        <div className="meta">
          Generated by: {currentUserName || "System"} | Date/Time: {new Date().toLocaleString()} | Rows: {filteredQueue.length}
        </div>
        <table>
          <thead>
            <tr>
              <th>Source</th>
              <th>Chemical</th>
              <th>Qty</th>
              <th>Requester</th>
              <th>Location</th>
              <th>Reason/Notes</th>
              <th>Approved At</th>
            </tr>
          </thead>
          <tbody>
            {filteredQueue.map((item) => (
              <tr key={`print-${item.source}-${item.id}`}>
                <td><span className="badge">{item.source === "authorization" ? "Authorization" : item.source === "storekeeper" ? "Storekeeper" : "Requisition"}</span></td>
                <td>{item.chemical_name}</td>
                <td>{item.quantity} {item.unit}</td>
                <td>{item.requester_name}</td>
                <td>{item.location_name}</td>
                <td>{item.reason || "-"}</td>
                <td>{new Date(item.approved_at || item.created_at).toLocaleString()}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
