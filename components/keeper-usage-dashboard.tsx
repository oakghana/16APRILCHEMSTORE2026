// components/keeper-usage-dashboard.tsx

"use client"

import { useEffect, useState } from "react"
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { createClient } from "@/lib/supabase/client"
import { usePermissions } from "@/lib/permissions"

interface UsageRecord {
  id: number
  staff_id: number
  staff_name: string
  chemical_name: string
  usage_date: string
  area_treated: number
  volume_used: number
  confirmed: boolean
  issuance_id: number
  quantity_used?: number
  quantity_assigned?: number
  amount_left?: number
}

export default function KeeperUsageDashboard() {
  const { user } = usePermissions()
  const [records, setRecords] = useState<UsageRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [staffList, setStaffList] = useState<string[]>([])
  const [selectedStaff, setSelectedStaff] = useState<string>("all")
  const [stockLevels, setStockLevels] = useState<any[]>([])
  const [stockLoading, setStockLoading] = useState(false)

  useEffect(() => {
    loadUsageRecords()
    loadStockLevels()
  }, [user])

  const loadStockLevels = async () => {
    if (!user?.location_id) return
    setStockLoading(true)
    const supabase = createClient()
    const { data, error } = await supabase
      .from("chemical_stock")
      .select("chemical_id, current_stock, chemicals(name, measurement_unit)")
      .eq("location_id", user.location_id)
    if (!error && data) {
      setStockLevels(data)
    } else {
      setStockLevels([])
    }
    setStockLoading(false)
  }

  const loadUsageRecords = async () => {
    if (!user) return
    setLoading(true)
    const supabase = createClient()

    // Get keeper's location(s) from user object
    let locationIds: number[] = []
    if (user.location_id) {
      locationIds = [user.location_id]
    }
    console.log("Keeper user ID:", user.id)
    console.log("Keeper's location IDs:", locationIds)
    // If no locations, try to fetch usage for the keeper as staff
    let staffIds: number[] = []
    let staffData: any[] = []
    if (locationIds.length === 0) {
      // Fallback: check if keeper is a staff with usage records
      staffIds = [user.id]
      staffData = [{ id: user.id, full_name: user.full_name || "You", location_id: null }]
      console.log("No keeper locations found. Using keeper as staff:", staffIds)
    } else {
      // Get staff assigned to those locations
      const { data: staffDataRaw, error: staffErr } = await supabase
        .from("qcc_users")
        .select("id, full_name, location_id")
        .in("location_id", locationIds)
      staffData = staffDataRaw || []
      staffIds = staffData.map(s => s.id)
      if (staffErr) {
        console.error("Error fetching staff for keeper locations:", staffErr)
      }
      if (staffIds.length === 0) {
        setRecords([])
        setStaffList([])
        setLoading(false)
        return
      }
    }

    // Get chemical usage records for those staff, joining with chemical and issuance info
    if (staffIds.length === 0) {
      setRecords([])
      setStaffList([])
      setLoading(false)
      return
    }
    const { data: usageData, error: usageErr } = await supabase
      .from("chemical_usage")
      .select(`
        id,
        staff_id,
        usage_date,
        area_treated,
        volume_used,
        quantity_used,
        issuance_id,
        qcc_users:staff_id (full_name),
        chemical_issuances:issuance_id (
          confirmed,
          chemical_id,
          number_of_units,
          chemicals:chemical_id (name)
        )
      `)
      .in("staff_id", staffIds)
      .order("usage_date", { ascending: false })
    if (usageErr) {
      console.error("Error fetching usage records:", usageErr)
    }
    console.log("Usage records for staff IDs:", usageData)

    // Aggregate usage by staff, chemical, and issuance
    const usageMap = new Map<string, { quantity_used: number; quantity_assigned: number }>()
    ;(usageData || []).forEach((u: any) => {
      const key = `${u.staff_id}-${u.chemical_issuances?.chemical_id || ""}-${u.issuance_id || ""}`
      const prev = usageMap.get(key) || { quantity_used: 0, quantity_assigned: u.chemical_issuances?.number_of_units || 0 }
      usageMap.set(key, {
        quantity_used: prev.quantity_used + (parseFloat(u.quantity_used) || 0),
        quantity_assigned: u.chemical_issuances?.number_of_units || 0,
      })
    })

    // Flatten and map records
    const mapped: UsageRecord[] = (usageData || []).map((u: any) => {
      const key = `${u.staff_id}-${u.chemical_issuances?.chemical_id || ""}-${u.issuance_id || ""}`
      const agg = usageMap.get(key) || { quantity_used: 0, quantity_assigned: u.chemical_issuances?.number_of_units || 0 }
      return {
        id: u.id,
        staff_id: u.staff_id,
        staff_name: u.qcc_users?.full_name || staffData.find(s => s.id === u.staff_id)?.full_name || "Unknown",
        chemical_name: u.chemical_issuances?.chemicals?.name || "Unknown",
        usage_date: u.usage_date,
        area_treated: u.area_treated,
        volume_used: u.volume_used,
        confirmed: !!u.chemical_issuances?.confirmed,
        issuance_id: u.issuance_id,
        quantity_used: agg.quantity_used,
        quantity_assigned: agg.quantity_assigned,
        amount_left: Math.max(0, agg.quantity_assigned - agg.quantity_used),
      }
    })

    // Auto-confirm status if staff usage is completed
    for (const record of mapped) {
      if (!record.confirmed && record.volume_used > 0 && record.issuance_id) {
        const supabase = createClient();
        await supabase
          .from("chemical_issuances")
          .update({ confirmed: true })
          .eq("id", record.issuance_id);
      }
    }
    setRecords(mapped)
    setStaffList(
      Array.from(
        new Set(mapped.map(r => r.staff_name).filter(name => typeof name === "string" && name.trim() !== ""))
      )
    )
    setLoading(false)
  }

  const filteredRecords =
    selectedStaff !== "all"
      ? records.filter(r => r.staff_name === selectedStaff)
      : records

  return (
    <div className="flex flex-col gap-4">
      {/* Current Stock Levels Card */}
      <Card>
        <CardHeader>
          <CardTitle>Chemical Stock Levels</CardTitle>
        </CardHeader>
        <CardContent>
          {stockLoading ? (
            <div>Loading stock levels...</div>
          ) : stockLevels.length === 0 ? (
            <div>No stock data found for your location.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full border text-sm">
                <thead>
                  <tr className="bg-muted">
                    <th className="px-2 py-1 border">Chemical</th>
                    <th className="px-2 py-1 border">Current Stock</th>
                    <th className="px-2 py-1 border">Unit</th>
                  </tr>
                </thead>
                <tbody>
                  {stockLevels.map((s, idx) => (
                    <tr key={idx}>
                      <td className="px-2 py-1 border">{s.chemicals?.name || "Unknown"}</td>
                      <td className="px-2 py-1 border">{Math.max(0, s.current_stock)}</td>
                      <td className="px-2 py-1 border">{s.chemicals?.measurement_unit || ""}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>Staff Chemical Usage Dashboard</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="mb-4 max-w-xs">
            {/* Typeahead Staff Dropdown */}
            <div>
              <input
                type="text"
                className="border rounded px-2 py-1 w-full mb-2"
                placeholder="Search staff..."
                value={selectedStaff === "all" ? "" : selectedStaff}
                onChange={e => {
                  const val = e.target.value;
                  if (!val) setSelectedStaff("all");
                  else setSelectedStaff(val);
                }}
                list="staff-typeahead"
              />
              <datalist id="staff-typeahead">
                <option value="all">All Staff</option>
                {staffList.map(name => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </datalist>
              <button
                className="mt-1 px-2 py-1 border rounded bg-muted"
                onClick={() => setSelectedStaff("all")}
                type="button"
              >
                Show All
              </button>
            </div>
          </div>
          {loading ? (
            <div>Loading...</div>
          ) : filteredRecords.length === 0 ? (
            <div>No usage records found for your locations.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="min-w-full border text-sm">
                <thead>
                  <tr className="bg-muted">
                    <th className="px-2 py-1 border">Staff</th>
                    <th className="px-2 py-1 border">Chemical</th>
                    <th className="px-2 py-1 border">Date</th>
                    <th className="px-2 py-1 border">Area (m²)</th>
<th className="px-2 py-1 border">VOLUME OF AREA TREATED (M3)</th>
                    <th className="px-2 py-1 border">Quantity Used</th>
                    <th className="px-2 py-1 border">Amount Left</th>
                    <th className="px-2 py-1 border">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecords.map(r => (
                    <tr key={r.id}>
                      <td className="px-2 py-1 border">{r.staff_name}</td>
                      <td className="px-2 py-1 border">{r.chemical_name}</td>
                      <td className="px-2 py-1 border">{r.usage_date ? new Date(r.usage_date).toLocaleDateString() : "N/A"}</td>
                      <td className="px-2 py-1 border">{r.area_treated}</td>
                      <td className="px-2 py-1 border">{r.volume_used}</td>
                      <td className="px-2 py-1 border">{r.quantity_used ?? "-"}</td>
                      <td className="px-2 py-1 border">{r.amount_left ?? "-"}</td>
                      <td className="px-2 py-1 border">
                        <Badge variant={r.confirmed ? "default" : "secondary"}>
                          {r.confirmed ? "Confirmed" : "Unconfirmed"}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
