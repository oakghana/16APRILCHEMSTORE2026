"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from "@/components/ui/select"
import {
  TrendingUp,
  TrendingDown,
  Package,
  Beaker,
  MapPin,
  Activity,
  ArrowUpRight,
  ArrowDownRight,
  RefreshCw,
  AlertTriangle,
  BarChart2,
  Layers,
  Filter,
} from "lucide-react"
import {
  ResponsiveContainer,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  Legend,
  BarChart,
  Bar,
  LineChart,
  Line,
  Cell,
  RadialBarChart,
  RadialBar,
  PieChart,
  Pie,
} from "recharts"
import { useToast } from "@/hooks/use-toast"
import { createClient } from "@/lib/supabase/client"
import { usePermissions } from "@/lib/permissions"
import { cn } from "@/lib/utils"

// ─── Types ────────────────────────────────────────────────────────────────────

interface ChemicalLocationRow {
  chemical: string
  unit: string
  locations: Array<{ name: string; stock: number; pct: number }>
  total: number
}

interface RegionalEntry {
  name: string
  chemicals: Array<{ chemical: string; quantity: number; unit: string; location: string }>
  totalStock: number
}

interface LowStockAlert {
  chemical: string
  location: string
  locationType: string
  current: number
  minimum: number
  unit: string
  shortfall: number
}

interface MonthlyTrend {
  month: string
  issuances: number
  receipts: number
}

interface AnalyticsData {
  monthlyTrends: MonthlyTrend[]
  perChemicalByLocation: ChemicalLocationRow[]
  topChemicals: Array<{ name: string; count: number; pct: number }>
  regionalKeeperChart: RegionalEntry[]
  districtKeeperChart: RegionalEntry[]
  totalIssuances: number
  totalReceipts: number
  totalStock: number
  lowStockCount: number
  issuanceChange: number
  receiptChange: number
  lowStockAlerts: LowStockAlert[]
  chemicalDistribution: Array<{ name: string; value: number; unit: string }>
  stockHealthScore: number
}

// ─── Colors ───────────────────────────────────────────────────────────────────

const PALETTE = [
  "#16a34a", "#2563eb", "#d97706", "#dc2626", "#0891b2",
  "#7c3aed", "#db2777", "#059669", "#ea580c", "#6366f1",
]

const ALERT_PALETTE = {
  critical: { bg: "bg-red-50 dark:bg-red-950/20", text: "text-red-700 dark:text-red-400", border: "border-red-200 dark:border-red-800", badge: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400" },
  low:      { bg: "bg-amber-50 dark:bg-amber-950/20", text: "text-amber-700 dark:text-amber-400", border: "border-amber-200 dark:border-amber-800", badge: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-400" },
  ok:       { bg: "bg-emerald-50 dark:bg-emerald-950/20", text: "text-emerald-700 dark:text-emerald-400", border: "border-emerald-200 dark:border-emerald-800", badge: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-400" },
}

// ─── Tooltip customisation ────────────────────────────────────────────────────

const ChartTooltip = ({ active, payload, label }: any) => {
  if (!active || !payload?.length) return null
  return (
    <div className="bg-background border border-border rounded-lg shadow-lg p-3 text-sm">
      {label && <p className="font-semibold mb-2 text-foreground">{label}</p>}
      {payload.map((entry: any, i: number) => (
        <div key={i} className="flex items-center gap-2">
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: entry.color }} />
          <span className="text-muted-foreground">{entry.name}:</span>
          <span className="font-medium text-foreground">{entry.value?.toLocaleString()}</span>
        </div>
      ))}
    </div>
  )
}

// ─── Main Component ───────────────────────────────────────────────────────────

export function AnalyticsDashboard() {
  const EMPTY: AnalyticsData = {
    monthlyTrends: [],
    perChemicalByLocation: [],
    topChemicals: [],
    regionalKeeperChart: [],
    districtKeeperChart: [],
    totalIssuances: 0,
    totalReceipts: 0,
    totalStock: 0,
    lowStockCount: 0,
    issuanceChange: 0,
    receiptChange: 0,
    lowStockAlerts: [],
    chemicalDistribution: [],
    stockHealthScore: 100,
  }

  const [data, setData] = useState<AnalyticsData>(EMPTY)
  const [loading, setLoading] = useState(true)
  const [selectedPeriod, setSelectedPeriod] = useState("6months")
  const [selectedLocation, setSelectedLocation] = useState<string | null>(null)
  const [availableLocations, setAvailableLocations] = useState<Array<{ id: string; name: string }>>([])
  const [activeSection, setActiveSection] = useState<"overview" | "chemicals" | "regions" | "alerts">("overview")
  const { toast } = useToast()
  const { user, isAdmin, isKeeper, dataFilter } = usePermissions()

  useEffect(() => { loadLocations() }, [])
  useEffect(() => { loadAnalyticsData() }, [selectedPeriod, selectedLocation])

  // ── Helpers ────────────────────────────────────────────────────────────────

  const getDateRange = () => {
    const now = new Date()
    const months = selectedPeriod === "3months" ? 3 : selectedPeriod === "6months" ? 6 : 12
    return new Date(now.getFullYear(), now.getMonth() - months, now.getDate()).toISOString()
  }

  const getPrevDateRange = () => {
    const now = new Date()
    const months = selectedPeriod === "3months" ? 6 : selectedPeriod === "6months" ? 12 : 24
    return new Date(now.getFullYear(), now.getMonth() - months, now.getDate()).toISOString()
  }

  const processMonthlyTrends = (issuances: any[], receipts: any[]): MonthlyTrend[] => {
    const monthCount = selectedPeriod === "3months" ? 3 : selectedPeriod === "6months" ? 6 : 12
    return Array.from({ length: monthCount }, (_, i) => {
      const date = new Date()
      date.setMonth(date.getMonth() - (monthCount - 1 - i))
      const year = date.getFullYear()
      const month = date.getMonth()
      return {
        month: date.toLocaleDateString("en-US", { month: "short", year: "2-digit" }),
        issuances: issuances.filter((r) => { const d = new Date(r.created_at); return d.getFullYear() === year && d.getMonth() === month }).length,
        receipts: receipts.filter((r) => { const d = new Date(r.created_at); return d.getFullYear() === year && d.getMonth() === month }).length,
      }
    })
  }

  // ── Data Loading ───────────────────────────────────────────────────────────

  const loadLocations = async () => {
    try {
      const supabase = createClient()
      const { data: locs } = await supabase.from("qcc_locations").select("id, name, type").eq("active", true).order("name")
      if (locs) setAvailableLocations(locs as any)
    } catch {}
  }

  const loadAnalyticsData = async () => {
    try {
      setLoading(true)
      const supabase = createClient()

      // ── Stock detail (per chemical, per location) ──
      let stockQ = supabase.from("chemical_stock").select(`
        id, location_id, chemical_id, current_stock, minimum_stock, maximum_stock,
        qcc_locations!inner(id, name, type, region_id, qcc_regions(id, name)),
        chemicals!inner(id, name, measurement_unit)
      `).gte("current_stock", 0)

      if (selectedLocation) {
        stockQ = stockQ.eq("location_id", selectedLocation)
      } else if (!isAdmin() && user?.location_id) {
        stockQ = dataFilter.applyLocationFilter(stockQ, "location_id")
      }

      const { data: stockRows } = await stockQ

      // ── Issuances + Receipts ──
      let issQ = supabase.from("chemical_issuances").select("id, number_of_units, from_location_id, created_at, chemicals(name, measurement_unit)").gte("created_at", getDateRange()).or("is_deactivated.is.null,is_deactivated.eq.false")
      let recQ = supabase.from("chemical_receipts").select("id, number_of_units, location_id, created_at, chemicals(name, measurement_unit)").gte("created_at", getDateRange())
      let prevIssQ = supabase.from("chemical_issuances").select("id").gte("created_at", getPrevDateRange()).lt("created_at", getDateRange()).or("is_deactivated.is.null,is_deactivated.eq.false")
      let prevRecQ = supabase.from("chemical_receipts").select("id").gte("created_at", getPrevDateRange()).lt("created_at", getDateRange())

      if (selectedLocation) {
        issQ = issQ.eq("from_location_id", selectedLocation)
        recQ = recQ.eq("location_id", selectedLocation)
      } else if (!isAdmin() && user) {
        if (isKeeper() && user.location_id) {
          issQ = issQ.eq("from_location_id", user.location_id)
        } else {
          issQ = dataFilter.applyLocationFilter(issQ, "from_location_id")
        }
        recQ = dataFilter.applyLocationFilter(recQ, "location_id")
      }

      const [{ data: issuances }, { data: receipts }, { data: prevIss }, { data: prevRec }] = await Promise.all([issQ, recQ, prevIssQ, prevRecQ])

      // ── Compute KPIs ──
      const totalIss = issuances?.length ?? 0
      const totalRec = receipts?.length ?? 0
      const prevIssCount = Math.max(prevIss?.length ?? 0, 1)
      const prevRecCount = Math.max(prevRec?.length ?? 0, 1)
      const issuanceChange = Math.round(((totalIss - prevIssCount) / prevIssCount) * 100)
      const receiptChange  = Math.round(((totalRec - prevRecCount) / prevRecCount) * 100)

      let totalStock = 0
      let lowStockCount = 0
      const lowStockAlerts: LowStockAlert[] = []
      const chemLocationMap: Record<string, { unit: string; locations: Record<string, number> }> = {}
      const regionChemMap: Record<string, RegionalEntry> = {}
      const districtChemMap: Record<string, RegionalEntry> = {}
      const chemTotalStock: Record<string, number> = {}

      ;(stockRows ?? []).forEach((row: any) => {
        const stock = row.current_stock ?? 0
        const min   = row.minimum_stock ?? 0
        const chemName = row.chemicals?.name ?? "Unknown"
        const unit  = row.chemicals?.measurement_unit ?? "units"
        const locName = (row.qcc_locations?.name ?? "Unknown").replace(/^QCC /, "").replace(/ District Office$/, "").replace(/ Regional Office$/, "")
        const locType = row.qcc_locations?.type ?? ""
        const regionName = (row.qcc_locations?.qcc_regions?.name ?? "Unknown").replace(/^QCC /, "").replace(/ Regional Office$/, "")

        totalStock += stock
        if (stock < min) lowStockCount++

        if (stock < min) {
          lowStockAlerts.push({ chemical: chemName, location: locName, locationType: locType, current: stock, minimum: min, unit, shortfall: min - stock })
        }

        // Chemical × location map
        if (!chemLocationMap[chemName]) chemLocationMap[chemName] = { unit, locations: {} }
        chemLocationMap[chemName].locations[locName] = (chemLocationMap[chemName].locations[locName] ?? 0) + stock

        // Chemical total
        chemTotalStock[chemName] = (chemTotalStock[chemName] ?? 0) + stock

        // Region grouping
        if (!regionChemMap[regionName]) regionChemMap[regionName] = { name: regionName, chemicals: [], totalStock: 0 }
        regionChemMap[regionName].chemicals.push({ chemical: chemName, quantity: stock, unit, location: locName })
        regionChemMap[regionName].totalStock += stock

        // District grouping
        if (locType === "District" || locType === "Regional") {
          const dk = locName
          if (!districtChemMap[dk]) districtChemMap[dk] = { name: dk, chemicals: [], totalStock: 0 }
          districtChemMap[dk].chemicals.push({ chemical: chemName, quantity: stock, unit, location: locName })
          districtChemMap[dk].totalStock += stock
        }
      })

      // Per-chemical-by-location sorted
      const perChemicalByLocation: ChemicalLocationRow[] = Object.entries(chemLocationMap)
        .map(([chemical, { unit, locations }]) => {
          const sorted = Object.entries(locations).map(([name, stock]) => ({ name, stock, pct: 0 })).sort((a, b) => b.stock - a.stock)
          const max = sorted[0]?.stock ?? 1
          sorted.forEach(l => { l.pct = Math.max(4, (l.stock / max) * 100) })
          return { chemical, unit, locations: sorted, total: sorted.reduce((s, l) => s + l.stock, 0) }
        })
        .sort((a, b) => b.total - a.total)

      // Chemical distribution for pie
      const chemDistribution = Object.entries(chemTotalStock)
        .map(([name, value]) => ({ name, value, unit: chemLocationMap[name]?.unit ?? "units" }))
        .sort((a, b) => b.value - a.value)
        .slice(0, 8)

      // Top chemicals by issuance
      const issCountMap: Record<string, number> = {}
      ;(issuances ?? []).forEach((r: any) => {
        const name = r.chemicals?.name ?? "Unknown"
        issCountMap[name] = (issCountMap[name] ?? 0) + (r.number_of_units ?? 1)
      })
      const topMax = Math.max(...Object.values(issCountMap), 1)
      const topChemicals = Object.entries(issCountMap)
        .map(([name, count]) => ({ name, count, pct: (count / topMax) * 100 }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 8)

      // Health score (% of chemicals above minimum)
      const totalRecs = stockRows?.length ?? 0
      const stockHealthScore = totalRecs > 0 ? Math.round(((totalRecs - lowStockCount) / totalRecs) * 100) : 100

      setData({
        monthlyTrends: processMonthlyTrends(issuances ?? [], receipts ?? []),
        perChemicalByLocation,
        topChemicals,
        regionalKeeperChart: Object.values(regionChemMap).sort((a, b) => b.totalStock - a.totalStock),
        districtKeeperChart: Object.values(districtChemMap).sort((a, b) => b.totalStock - a.totalStock),
        totalIssuances: totalIss,
        totalReceipts: totalRec,
        totalStock,
        lowStockCount,
        issuanceChange,
        receiptChange,
        lowStockAlerts: lowStockAlerts.sort((a, b) => a.current - b.current),
        chemicalDistribution: chemDistribution,
        stockHealthScore,
      })
    } catch (err) {
      toast({ title: "Analytics error", description: "Failed to load analytics data", variant: "destructive" })
    } finally {
      setLoading(false)
    }
  }

  // ── Loading ────────────────────────────────────────────────────────────────

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[500px]">
        <div className="flex flex-col items-center gap-3">
          <RefreshCw className="h-7 w-7 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground font-medium">Loading analytics...</p>
        </div>
      </div>
    )
  }

  // ── Render ─────────────────────────────────────────────────────────────────

  const isExecutive = user?.user_roles?.name === "Head Office Executive" || user?.user_roles?.name === "Head Office Account Head" || isAdmin()
  const periodLabel = selectedPeriod === "3months" ? "3 months" : selectedPeriod === "6months" ? "6 months" : "12 months"

  return (
    <div className="space-y-6">

      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-2 border-b border-border">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-foreground">Chemical Analytics</h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            {selectedLocation
              ? `Filtered to ${availableLocations.find(l => l.id === selectedLocation)?.name ?? "selected location"}`
              : isExecutive ? `Enterprise-wide overview — last ${periodLabel}` : `Your location overview — last ${periodLabel}`}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {(isAdmin() || isExecutive) && availableLocations.length > 1 && (
            <Select value={selectedLocation ?? "all"} onValueChange={(v) => setSelectedLocation(v === "all" ? null : v)}>
              <SelectTrigger className="h-8 w-[180px] text-xs">
                <MapPin className="h-3 w-3 mr-1.5 text-muted-foreground" />
                <SelectValue placeholder="All Locations" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Locations</SelectItem>
                {availableLocations.map((l) => (
                  <SelectItem key={l.id} value={l.id} className="text-xs">{l.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
          <Select value={selectedPeriod} onValueChange={setSelectedPeriod}>
            <SelectTrigger className="h-8 w-[130px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="3months">Last 3 Months</SelectItem>
              <SelectItem value="6months">Last 6 Months</SelectItem>
              <SelectItem value="12months">Last 12 Months</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" size="sm" onClick={loadAnalyticsData} className="h-8 w-8 p-0">
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* ── Section Nav ── */}
      <div className="flex gap-1 border-b border-border">
        {(["overview", "chemicals", "regions", "alerts"] as const).map((s) => (
          <button
            key={s}
            onClick={() => setActiveSection(s)}
            className={cn(
              "px-4 py-2 text-sm font-medium capitalize transition-colors border-b-2 -mb-px",
              activeSection === s
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {s === "alerts"
              ? `Alerts${data.lowStockAlerts.length > 0 ? ` (${data.lowStockAlerts.length})` : ""}`
              : s.charAt(0).toUpperCase() + s.slice(1)}
          </button>
        ))}
      </div>

      {/* ════════════════════════════════════════════════
          OVERVIEW
          ════════════════════════════════════════════ */}
      {activeSection === "overview" && (
        <div className="space-y-6">

          {/* KPI Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard
              label="Total Issuances"
              value={data.totalIssuances.toLocaleString()}
              change={data.issuanceChange}
              icon={<Package className="h-4 w-4" />}
              accent="#16a34a"
              sub={`vs prev ${periodLabel}`}
            />
            <KpiCard
              label="Total Receipts"
              value={data.totalReceipts.toLocaleString()}
              change={data.receiptChange}
              icon={<TrendingUp className="h-4 w-4" />}
              accent="#2563eb"
              sub={`vs prev ${periodLabel}`}
            />
            <KpiCard
              label="Total Stock"
              value={data.totalStock.toLocaleString()}
              icon={<Beaker className="h-4 w-4" />}
              accent="#d97706"
              sub="units on hand"
            />
            <KpiCard
              label="Stock Health"
              value={`${data.stockHealthScore}%`}
              icon={<Activity className="h-4 w-4" />}
              accent={data.stockHealthScore >= 80 ? "#16a34a" : data.stockHealthScore >= 60 ? "#d97706" : "#dc2626"}
              sub={`${data.lowStockCount} below minimum`}
              alert={data.lowStockCount > 0}
            />
          </div>

          {/* Trend + Pie Row */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Monthly Trend */}
            <Card className="lg:col-span-2 border-border/60">
              <CardHeader className="pb-0 pt-4 px-5">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-sm font-semibold text-foreground">Transaction Trend</CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">Monthly issuances vs receipts</p>
                  </div>
                  <Badge variant="secondary" className="text-xs">{periodLabel}</Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-3 px-2 pb-4">
                <ResponsiveContainer width="100%" height={240}>
                  <LineChart data={data.monthlyTrends} margin={{ top: 8, right: 16, left: -8, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                    <XAxis dataKey="month" axisLine={false} tickLine={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                    <YAxis axisLine={false} tickLine={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} width={32} />
                    <Tooltip content={<ChartTooltip />} />
                    <Legend iconType="circle" iconSize={8} wrapperStyle={{ paddingTop: 12, fontSize: 12 }} />
                    <Line type="monotone" dataKey="issuances" name="Issuances" stroke="#16a34a" strokeWidth={2} dot={{ r: 3, fill: "#16a34a" }} activeDot={{ r: 5 }} />
                    <Line type="monotone" dataKey="receipts" name="Receipts" stroke="#2563eb" strokeWidth={2} dot={{ r: 3, fill: "#2563eb" }} activeDot={{ r: 5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            {/* Chemical Distribution */}
            <Card className="border-border/60">
              <CardHeader className="pb-0 pt-4 px-5">
                <CardTitle className="text-sm font-semibold text-foreground">Stock Distribution</CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">By chemical</p>
              </CardHeader>
              <CardContent className="pt-3 px-3 pb-4">
                {data.chemicalDistribution.length === 0 ? (
                  <div className="flex items-center justify-center h-[240px] text-muted-foreground text-xs">No data</div>
                ) : (
                  <div className="space-y-2 pt-1">
                    {data.chemicalDistribution.map((item, i) => {
                      const max = data.chemicalDistribution[0]?.value ?? 1
                      const pct = (item.value / max) * 100
                      return (
                        <div key={item.name}>
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="text-foreground font-medium truncate max-w-[140px]">{item.name}</span>
                            <span className="text-muted-foreground ml-2 shrink-0">{item.value.toLocaleString()}</span>
                          </div>
                          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                            <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: PALETTE[i % PALETTE.length] }} />
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Top Chemicals Issued */}
          <Card className="border-border/60">
            <CardHeader className="pb-0 pt-4 px-5">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-sm font-semibold">Top Chemicals Issued</CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">By volume issued in selected period</p>
                </div>
                <Badge variant="outline" className="text-xs">Top {data.topChemicals.length}</Badge>
              </div>
            </CardHeader>
            <CardContent className="pt-4 px-5 pb-4">
              {data.topChemicals.length === 0 ? (
                <div className="flex items-center justify-center h-[160px] text-muted-foreground text-xs">No issuance data</div>
              ) : (
                <ResponsiveContainer width="100%" height={Math.max(160, data.topChemicals.length * 36)}>
                  <BarChart layout="vertical" data={data.topChemicals} margin={{ top: 0, right: 40, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                    <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "hsl(var(--foreground))", fontSize: 11 }} width={120} />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar dataKey="count" name="Units Issued" radius={[0, 4, 4, 0]} maxBarSize={22}>
                      {data.topChemicals.map((_, i) => (
                        <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

        </div>
      )}

      {/* ════════════════════════════════════════════════
          CHEMICALS — per-chemical by location
          ════════════════════════════════════════════ */}
      {activeSection === "chemicals" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <Beaker className="h-4 w-4 text-muted-foreground" />
            <span className="text-sm font-medium text-foreground">{data.perChemicalByLocation.length} chemicals in inventory</span>
            <span className="text-xs text-muted-foreground">— current stock by storage location</span>
          </div>

          {data.perChemicalByLocation.length === 0 ? (
            <Card className="border-border/60">
              <CardContent className="flex items-center justify-center h-40 text-muted-foreground text-sm">No stock data available</CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {data.perChemicalByLocation.map((item, ci) => (
                <Card key={item.chemical} className="border-border/60">
                  <CardHeader className="pb-2 pt-4 px-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: PALETTE[ci % PALETTE.length] }} />
                        <CardTitle className="text-sm font-semibold truncate max-w-[200px]">{item.chemical}</CardTitle>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs text-muted-foreground">{item.unit}</span>
                        <Badge variant="secondary" className="text-xs">{item.total.toLocaleString()} total</Badge>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="px-4 pb-4 pt-0">
                    <div className="space-y-2">
                      {item.locations.map((loc, li) => (
                        <div key={loc.name} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground truncate max-w-[160px]">{loc.name}</span>
                            <span className="font-semibold text-foreground ml-2 shrink-0">{loc.stock.toLocaleString()}</span>
                          </div>
                          <div className="h-1.5 bg-muted rounded-full overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all duration-700"
                              style={{ width: `${loc.pct}%`, backgroundColor: PALETTE[(ci + li) % PALETTE.length] }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════
          REGIONS — regional & district breakdown
          ════════════════════════════════════════════ */}
      {activeSection === "regions" && (
        <div className="space-y-6">

          {/* Regional Bar Chart */}
          {data.regionalKeeperChart.length > 0 && (
            <Card className="border-border/60">
              <CardHeader className="pb-0 pt-4 px-5">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-sm font-semibold">Total Stock by Region</CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">Comparative stock volume across all regions</p>
                  </div>
                  <Badge variant="secondary" className="text-xs">{data.regionalKeeperChart.length} regions</Badge>
                </div>
              </CardHeader>
              <CardContent className="pt-4 px-2 pb-4">
                <ResponsiveContainer width="100%" height={Math.max(200, data.regionalKeeperChart.length * 44)}>
                  <BarChart layout="vertical" data={data.regionalKeeperChart} margin={{ top: 0, right: 48, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                    <XAxis type="number" axisLine={false} tickLine={false} tick={{ fill: "hsl(var(--muted-foreground))", fontSize: 11 }} />
                    <YAxis type="category" dataKey="name" axisLine={false} tickLine={false} tick={{ fill: "hsl(var(--foreground))", fontSize: 11 }} width={110} />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar dataKey="totalStock" name="Total Stock" radius={[0, 4, 4, 0]} maxBarSize={28}>
                      {data.regionalKeeperChart.map((_, i) => <Cell key={i} fill={PALETTE[i % PALETTE.length]} />)}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          )}

          {/* Regional detail cards */}
          {data.regionalKeeperChart.length > 0 && (
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <Layers className="h-4 w-4 text-muted-foreground" />
                Chemical Breakdown by Region
              </h3>
              {data.regionalKeeperChart.map((region, ri) => (
                <Card key={region.name} className="border-border/60">
                  <CardHeader className="pb-2 pt-4 px-5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: PALETTE[ri % PALETTE.length] }} />
                        <CardTitle className="text-sm font-semibold">{region.name}</CardTitle>
                      </div>
                      <Badge variant="outline" className="text-xs">{region.totalStock.toLocaleString()} units total</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="px-5 pb-4 pt-0">
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                      {region.chemicals.slice(0, 12).map((chem, ci) => (
                        <div key={`${region.name}-${chem.chemical}-${ci}`} className="bg-muted/40 rounded-lg p-3 border border-border/40">
                          <p className="text-xs font-medium text-foreground truncate">{chem.chemical}</p>
                          <p className="text-xs text-muted-foreground truncate mt-0.5">{chem.location}</p>
                          <div className="flex items-baseline gap-1 mt-2">
                            <span className="text-base font-bold text-foreground">{chem.quantity.toLocaleString()}</span>
                            <span className="text-xs text-muted-foreground">{chem.unit}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                    {region.chemicals.length > 12 && (
                      <p className="text-xs text-muted-foreground mt-2">+{region.chemicals.length - 12} more entries</p>
                    )}
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* District breakdown */}
          {data.districtKeeperChart.length > 0 && (
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                <MapPin className="h-4 w-4 text-muted-foreground" />
                Chemical Breakdown by District / Location
              </h3>
              {data.districtKeeperChart.map((district, di) => (
                <Card key={district.name} className="border-border/60">
                  <CardHeader className="pb-2 pt-4 px-5">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-sm font-semibold">{district.name}</CardTitle>
                      <Badge variant="outline" className="text-xs">{district.totalStock.toLocaleString()} units</Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="px-5 pb-4 pt-0">
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
                      {district.chemicals.map((chem, ci) => (
                        <div key={`${district.name}-${chem.chemical}-${ci}`} className="bg-muted/40 rounded-lg p-3 border border-border/40">
                          <p className="text-xs font-medium text-foreground truncate">{chem.chemical}</p>
                          <div className="flex items-baseline gap-1 mt-2">
                            <span className="text-base font-bold" style={{ color: PALETTE[di % PALETTE.length] }}>
                              {chem.quantity.toLocaleString()}
                            </span>
                            <span className="text-xs text-muted-foreground">{chem.unit}</span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {data.regionalKeeperChart.length === 0 && data.districtKeeperChart.length === 0 && (
            <Card className="border-border/60">
              <CardContent className="flex items-center justify-center h-40 text-muted-foreground text-sm">No regional data available</CardContent>
            </Card>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════
          ALERTS — low stock
          ════════════════════════════════════════════ */}
      {activeSection === "alerts" && (
        <div className="space-y-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-amber-500" />
            <span className="text-sm font-medium text-foreground">
              {data.lowStockAlerts.length === 0
                ? "No low-stock alerts — all chemicals above minimum levels"
                : `${data.lowStockAlerts.length} chemical${data.lowStockAlerts.length > 1 ? "s" : ""} below minimum stock level`}
            </span>
          </div>

          {data.lowStockAlerts.length === 0 ? (
            <Card className="border-border/60">
              <CardContent className="flex flex-col items-center justify-center h-40 gap-2">
                <Activity className="h-8 w-8 text-emerald-500" />
                <p className="text-sm text-muted-foreground">All stock levels are healthy</p>
              </CardContent>
            </Card>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {data.lowStockAlerts.map((alert, i) => {
                const isCritical = alert.current === 0
                const level = isCritical ? ALERT_PALETTE.critical : ALERT_PALETTE.low
                const fillPct = alert.minimum > 0 ? Math.max(2, (alert.current / alert.minimum) * 100) : 0
                return (
                  <div key={i} className={cn("rounded-lg border p-4", level.bg, level.border)}>
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div>
                        <p className={cn("text-sm font-semibold leading-tight", level.text)}>{alert.chemical}</p>
                        <p className="text-xs text-muted-foreground mt-0.5 truncate max-w-[160px]">{alert.location}</p>
                      </div>
                      <span className={cn("text-xs font-medium px-2 py-0.5 rounded-full shrink-0", level.badge)}>
                        {isCritical ? "OUT OF STOCK" : "LOW STOCK"}
                      </span>
                    </div>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-muted-foreground">Current</span>
                        <span className={cn("font-bold", level.text)}>{alert.current.toLocaleString()} {alert.unit}</span>
                      </div>
                      <div className="h-1.5 bg-white/60 dark:bg-black/20 rounded-full overflow-hidden">
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${Math.min(fillPct, 100)}%`, backgroundColor: isCritical ? "#dc2626" : "#d97706" }}
                        />
                      </div>
                      <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>Minimum: {alert.minimum.toLocaleString()} {alert.unit}</span>
                        <span>Shortfall: <strong className={level.text}>{alert.shortfall.toLocaleString()}</strong></span>
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ─── KPI Card ─────────────────────────────────────────────────────────────────

function KpiCard({
  label, value, change, icon, accent, sub, alert
}: {
  label: string
  value: string
  change?: number
  icon: React.ReactNode
  accent: string
  sub?: string
  alert?: boolean
}) {
  return (
    <Card className="border-border/60">
      <CardContent className="p-4">
        <div className="flex items-center justify-between mb-3">
          <div className="p-2 rounded-lg" style={{ backgroundColor: `${accent}18` }}>
            <div style={{ color: accent }}>{icon}</div>
          </div>
          {typeof change === "number" && (
            <div className={cn("flex items-center gap-0.5 text-xs font-medium", change >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400")}>
              {change >= 0 ? <ArrowUpRight className="h-3 w-3" /> : <ArrowDownRight className="h-3 w-3" />}
              {Math.abs(change)}%
            </div>
          )}
          {alert && !change && (
            <AlertTriangle className="h-4 w-4 text-amber-500" />
          )}
        </div>
        <p className="text-2xl font-bold text-foreground tracking-tight">{value}</p>
        <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
        {sub && <p className="text-xs text-muted-foreground/70 mt-0.5">{sub}</p>}
      </CardContent>
    </Card>
  )
}
