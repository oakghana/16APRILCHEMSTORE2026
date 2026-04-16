'use client'

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  AreaChart, Area, BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LabelList,
} from 'recharts'
import {
  TrendingUp, TrendingDown, Package, ArrowUpRight, ArrowDownRight,
  Download, RefreshCw, Search, Filter, Printer, Calendar,
  ChevronDown, FileSpreadsheet, Layers, MapPin, Activity,
  CheckCircle2, Clock, AlertTriangle, BarChart3, PieChartIcon, ArrowUpDown,
} from 'lucide-react'
import { toast } from 'sonner'
import { StockReportsTab } from './stock-reports-tab'
import { addQCCLogoToPDF } from '@/lib/pdf-generator'
import { usePagination } from '@/lib/hooks/use-pagination'
import { PaginationControls } from '@/components/ui/pagination-controls'

// ── Types ─────────────────────────────────────────────────────────────────────
interface Transaction {
  id: string
  type: 'RECEIPT' | 'ISSUANCE'
  date: string
  chemical?: string
  quantity?: number
  unit?: string
  rate?: number
  amount?: number
  status: string
  fromLocation?: string
  toStation?: string
  sivNumber?: string
  issuedTo?: string
  issuedBy?: string
  [key: string]: any
}

interface Voucher {
  id: number
  voucherNumber: string
  issuedAt: string
  issueTo: string
  station: string
  department: string
  locationName: string
  totalAmountGhc: number
  issuedBy: string
  stockDeducted: boolean
}

interface Analytics {
  transactions: Transaction[]
  vouchers: Voucher[]
  summary: {
    totalReceived: number
    totalIssuances: number
    totalPendingIssuances?: number
    currentStock: number
    reservedStock: number
    availableStock: number
    currentStockByUnit?: Record<string, number>
    effectiveStockByUnit?: Record<string, number>
    pendingIssuedByUnit?: Record<string, number>
    openingStockByUnit?: Record<string, number>
    receivedByUnit?: Record<string, number>
    issuedByUnit?: Record<string, number>
    closingStockByUnit?: Record<string, number>
    totalVouchers: number
    uniqueChemicals: number
    transactionCount: number
    receiptCount: number
    issuanceCount: number
    deductedIssuanceCount?: number
    pendingIssuanceCount?: number
    voucherCount: number
    dateRange: { from: string; to: string }
  }
  locations: any[]
  allLocations: any[]
  allChemicals: any[]
  allocationsByDest: Record<string, { count: number; total_amount: number; vouchers: any[] }>
  issuancesByDestination: Record<string, number>
}

interface SmartRecommendation {
  priority: 'high' | 'medium' | 'low'
  title: string
  reason: string
  action: string
}

interface SmartIntelligenceReport {
  meta: {
    scope: string
    period: string
    from: string
    to: string
    generatedAt: string
    locationCount: number
    staffCount: number
  }
  kpis: {
    totalUsageQty: number
    totalUsageValue: number
    activeStaff: number
    totalChemicals: number
    lowStockCount: number
    reorderDueCount: number
  }
  staffPerformance: Array<{
    userId: number
    name: string
    department: string
    locationName: string
    issuedActions: number
    receivedActions: number
    chemicalsHandled: number
    quantityUsed: number
    quantityIssued: number
    valueUsed: number
    performanceScore: number
    lastActivity: string | null
  }>
  chemicalUsage: Array<{
    chemicalId: number
    chemicalName: string
    unit: string
    quantityUsed: number
    usageEvents: number
    activeStaff: number
    avgWeeklyUsage: number
    previousPeriodUsage: number
    trendPercent: number
  }>
  stockSignals: Array<{
    chemicalId: number
    chemicalName: string
    unit: string
    locationId: number
    locationName: string
    available: number
    reserved: number
    minimum: number
    maximum: number
    avgWeeklyUsage: number
    weeksOfCover: number | null
    recommendedRequestQty: number
    status: 'critical' | 'warning' | 'healthy'
  }>
  recommendations: SmartRecommendation[]
  weekOverWeek?: {
    usageQtyDelta: number
    usageValueDelta: number
    activeStaffDelta: number
    reorderDelta: number
    baselineWeekStart: string | null
    baselineWeekEnd: string | null
  }
  snapshots?: Array<{
    weekStart: string
    weekEnd: string
    kpis: {
      totalUsageQty?: number
      totalUsageValue?: number
      activeStaff?: number
      reorderDueCount?: number
    }
    capturedAt: string | null
  }>
}

interface ReportColumn {
  key: string
  label: string
  align?: 'left' | 'right'
  format?: 'currency'
}

interface ReportRow {
  [key: string]: string | number
}

// ── Colour palette ─────────────────────────────────────────────────────────────
const COLORS = ['#10b981', '#f59e0b', '#3b82f6', '#8b5cf6', '#ec4899', '#06b6d4']

// ── Helpers ───────────────────────────────────────────────────────────────────
function fmtDate(d: string) {
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: '2-digit' })
}
function fmtShort(d: string) {
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })
}

function fmtCurrency(value: number) {
  return new Intl.NumberFormat('en-GH', {
    style: 'currency',
    currency: 'GHS',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(value || 0))
}

function fmtBatch(value: any) {
  const text = String(value || '').trim()
  return text || 'BATCH-UNTRACKED'
}

function fmtByUnit(map?: Record<string, number>) {
  if (!map) return '0'
  const entries = Object.entries(map).filter(([, value]) => Number(value || 0) !== 0)
  if (entries.length === 0) return '0'
  return entries
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([unit, value]) => `${Number(value).toLocaleString()} ${unit}`)
    .join(' | ')
}

// ── Stat Card ─────────────────────────────────────────────────────────────────
function StatCard({
  label, value, sub, icon: Icon, color = 'primary', trend,
}: {
  label: string
  value: string | number
  sub?: string
  icon: React.ElementType
  color?: 'primary' | 'emerald' | 'amber' | 'red' | 'blue'
  trend?: 'up' | 'down'
}) {
  const iconBg = {
    primary: 'bg-primary/10 text-primary',
    emerald: 'bg-emerald-500/10 text-emerald-500',
    amber: 'bg-amber-500/10 text-amber-500',
    red: 'bg-red-500/10 text-red-500',
    blue: 'bg-blue-500/10 text-blue-500',
  }[color]

  const valColor = {
    primary: 'text-foreground',
    emerald: 'text-emerald-600',
    amber: 'text-amber-600',
    red: 'text-red-600',
    blue: 'text-blue-600',
  }[color]

  return (
    <Card className="border bg-card hover:shadow-md transition-shadow">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider truncate">
              {label}
            </p>
            <p className={`text-2xl font-bold mt-1.5 ${valColor}`}>{value}</p>
            {sub && <p className="text-xs text-muted-foreground mt-1">{sub}</p>}
          </div>
          <div className={`shrink-0 h-10 w-10 rounded-xl flex items-center justify-center ${iconBg}`}>
            <Icon className="h-5 w-5" />
          </div>
        </div>
        {trend && (
          <div className={`flex items-center gap-1 mt-3 text-xs font-medium ${trend === 'up' ? 'text-emerald-600' : 'text-red-500'}`}>
            {trend === 'up' ? <TrendingUp className="h-3.5 w-3.5" /> : <TrendingDown className="h-3.5 w-3.5" />}
            <span>{trend === 'up' ? 'Increase' : 'Decrease'} in period</span>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

// ── Section Header ─────────────────────────────────────────────────────────────
function SectionHeader({ title, sub }: { title: string; sub?: string }) {
  return (
    <div className="flex items-center gap-3 mb-4">
      <div className="h-px flex-1 bg-border" />
      <div className="text-center">
        <h3 className="text-sm font-semibold text-foreground tracking-wide uppercase">{title}</h3>
        {sub && <p className="text-xs text-muted-foreground">{sub}</p>}
      </div>
      <div className="h-px flex-1 bg-border" />
    </div>
  )
}

// ── Tooltip styles ─────────────────────────────────────────────────────────────
const tooltipStyle = {
  contentStyle: {
    backgroundColor: 'hsl(var(--card))',
    border: '1px solid hsl(var(--border))',
    borderRadius: '8px',
    fontSize: '12px',
  },
  labelStyle: { color: 'hsl(var(--foreground))', fontWeight: 600 },
}

const compactLocationLabel = (value: any) => {
  const text = String(value || '').trim()
  if (!text) return ''
  return text.length > 18 ? `${text.slice(0, 16)}...` : text
}

// ── Main Component ─────────────────────────────────────────────────��──────────
export function AnalyticsDashboard({ fixedLocationId }: { fixedLocationId?: number | null } = {}) {
  const ALL_LOCATIONS = 'all_locations'
  const ALL_CHEMICALS = 'all_chemicals'
  const [analytics, setAnalytics] = useState<Analytics | null>(null)
  const [loading, setLoading] = useState(true)
  const [days, setDays] = useState('30')
  const [locationFilter, setLocationFilter] = useState(ALL_LOCATIONS)
  const [chemicalFilter, setChemicalFilter] = useState(ALL_CHEMICALS)
  const [searchQuery, setSearchQuery] = useState('')
  const [typeFilter, setTypeFilter] = useState('all')
  const [activeView, setActiveView] = useState<'overview' | 'allocations' | 'movement' | 'reports' | 'stock-reports'>('overview')
  const [reportType, setReportType] = useState<'stock' | 'issuance' | 'receipt' | 'usage' | 'allocation' | 'user-activity' | 'staff-intelligence'>('stock')
  const [reportPeriod, setReportPeriod] = useState<'daily' | 'weekly' | 'monthly'>('daily')
  const [reportSearch, setReportSearch] = useState('')
  const [reportSortKey, setReportSortKey] = useState('')
  const [reportSortDirection, setReportSortDirection] = useState<'asc' | 'desc'>('desc')
  const [currentUser, setCurrentUser] = useState<any>(null)
  const [smartReport, setSmartReport] = useState<SmartIntelligenceReport | null>(null)
  const [smartReportLoading, setSmartReportLoading] = useState(false)
  const [requestingKey, setRequestingKey] = useState<string | null>(null)
  const printRef = useRef<HTMLDivElement>(null)
  const hasFixedLocationScope = fixedLocationId != null

  // Load current user from localStorage
  useEffect(() => {
    try {
      // Try 'qcc_user' first (standard user context), then fall back to 'currentUser'
      let user = localStorage.getItem('qcc_user')
      if (!user) user = localStorage.getItem('currentUser')
      if (user) setCurrentUser(JSON.parse(user))
    } catch { /* ignore */ }
  }, [])

  useEffect(() => {
    if (fixedLocationId != null) {
      setLocationFilter(String(fixedLocationId))
    }
  }, [fixedLocationId])

  const fetchAnalytics = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ days })
      if (locationFilter !== ALL_LOCATIONS) params.append('location', locationFilter)
      if (chemicalFilter !== ALL_CHEMICALS) params.append('chemical', chemicalFilter)
      if (currentUser?.id) params.append('userId', String(currentUser.id))

      const res = await fetch(`/api/analytics/transactions?${params}`)
      const data = await res.json()
      if (data.success) {
        setAnalytics(data.data)
      } else {
        toast.error(data.error || 'Failed to load analytics')
      }
    } catch (err) {
      toast.error('Failed to load analytics data')
    } finally {
      setLoading(false)
    }
  }, [days, locationFilter, chemicalFilter, currentUser])

  const fetchSmartReport = useCallback(async () => {
    if (!currentUser?.id) return
    setSmartReportLoading(true)
    try {
      const params = new URLSearchParams({
        userId: String(currentUser.id),
        period: reportPeriod,
      })
      const res = await fetch(`/api/reports/staff-intelligence?${params}`)
      const json = await res.json()
      if (!res.ok || !json?.success) {
        throw new Error(json?.error || 'Failed to load staff intelligence report')
      }
      setSmartReport(json.data as SmartIntelligenceReport)
    } catch (error: any) {
      toast.error(error?.message || 'Failed to load smart report')
      setSmartReport(null)
    } finally {
      setSmartReportLoading(false)
    }
  }, [currentUser, reportPeriod])

  const handleGenerateRequestFromSignal = useCallback(async (row: SmartIntelligenceReport['stockSignals'][number]) => {
    if (!currentUser?.id) {
      toast.error('User context not available')
      return
    }

    const key = `${row.chemicalId}-${row.locationId}`
    setRequestingKey(key)
    try {
      const qty = Math.max(1, Number(row.recommendedRequestQty || 0))
      const payload = {
        userId: Number(currentUser.id),
        header: {
          location_id: Number(row.locationId),
          department: currentUser.department || 'Operations',
          officer_name: currentUser.full_name || currentUser.name || '',
          purpose: 'stock_replenish',
          notes: `Auto-generated from Smart Intelligence report (${reportPeriod}).`,
        },
        items: [
          {
            chemical_id: Number(row.chemicalId),
            quantity: qty,
            stock_on_hand: Number(row.available || 0),
            works_order_no: `AUTO-${new Date().toISOString().slice(0, 10)}`,
          },
        ],
      }

      const res = await fetch('/api/requisitions/submit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const json = await res.json()
      if (!res.ok) throw new Error(json?.error || 'Failed to create request')

      toast.success(`Request ${json?.requisition_number || ''} created for ${row.chemicalName}`)
      await fetchSmartReport()
    } catch (error: any) {
      toast.error(error?.message || 'Failed to generate request')
    } finally {
      setRequestingKey(null)
    }
  }, [currentUser, fetchSmartReport, reportPeriod])

  useEffect(() => {
    if (currentUser !== null) fetchAnalytics()
  }, [fetchAnalytics, currentUser])

  useEffect(() => {
    if (activeView === 'reports' && reportType === 'staff-intelligence') {
      fetchSmartReport()
    }
  }, [activeView, reportType, fetchSmartReport])

  // ── Filtered transactions ────────────────────────────────────────────────
  const filteredTransactions = useMemo(() => {
    if (!analytics) return []
    return analytics.transactions.filter(t => {
      if (searchQuery) {
        const q = searchQuery.toLowerCase()
        if (
          !t.chemical?.toLowerCase().includes(q) &&
          !t.fromLocation?.toLowerCase().includes(q) &&
          !t.toStation?.toLowerCase().includes(q) &&
          !t.recipientName?.toLowerCase().includes(q) &&
          !t.sivNumber?.toLowerCase().includes(q)
        ) return false
      }
      if (typeFilter !== 'all' && t.type !== typeFilter) return false
      return true
    })
  }, [analytics, searchQuery, typeFilter])

  // ── Chart data ───────────────────────────────────────────────────────────
  const chartData = useMemo(() => {
    if (!analytics) return { daily: [], locationStock: [], allocationPie: [], destinationBar: [] }

    // Daily stock movement
    const dailyMap = new Map<string, { date: string; received: number; issued: number }>()
    analytics.transactions.forEach(t => {
      const date = new Date(t.date).toISOString().split('T')[0]
      if (!dailyMap.has(date)) dailyMap.set(date, { date, received: 0, issued: 0 })
      const e = dailyMap.get(date)!
      if (t.type === 'RECEIPT') e.received += t.quantity || 0
      if (t.type === 'ISSUANCE') e.issued += t.quantity || 0
    })
    const daily = Array.from(dailyMap.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-parseInt(days) > 60 ? -30 : -parseInt(days))

    const locationChemicalRows = (analytics.locations || [])
      .flatMap((loc: any) =>
        (loc.chemicals || []).map((chemical: any, index: number) => {
          const current = Number(chemical.current_stock || 0)
          const reserved = Number(chemical.reserved_stock || 0)
          const available = Math.max(0, current - reserved)
          const locationName = loc.location_name || 'Unknown'
          const chemicalName = chemical.chemical_name || 'Unknown chemical'

          return {
            id: `${loc.location_id || locationName}-${chemical.chemical_id || chemicalName}-${index}`,
            name: `${chemicalName.length > 18 ? chemicalName.slice(0, 16) + '…' : chemicalName}`,
            fullName: `${locationName} - ${chemicalName}`,
            locationName,
            chemicalName,
            stock: parseFloat(available.toFixed(1)),
            reserved: parseFloat(reserved.toFixed(1)),
            current: parseFloat(current.toFixed(1)),
            supplierName: chemical.supplier_name || '-',
            expiryDate: chemical.expiry_date || null,
            latestBatchNumber: fmtBatch(chemical.latest_batch_number),
            unit: chemical.measurement_unit || '',
          }
        })
      )
      .filter(row => row.current > 0)

    // Location stock bar chart
    const locationStock = locationChemicalRows
      .sort((a, b) => b.stock - a.stock)
      .slice(0, 10)

    // Allocation pie chart from SIV vouchers
    const allocationPie = Object.entries(analytics.allocationsByDest)
      .map(([dest, data]) => ({ name: dest, value: data.count, amount: data.total_amount }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 6)

    // Destination bar for top recipients
    const destinationBar = Object.entries(analytics.issuancesByDestination)
      .map(([dest, qty]) => ({
        name: dest.length > 20 ? dest.slice(0, 18) + '…' : dest,
        fullName: dest,
        qty: parseFloat((qty || 0).toFixed(1)),
      }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 8)

    return { daily, locationStock, locationChemicalRows, allocationPie, destinationBar }
  }, [analytics, days])

  const reportColumns = useMemo<Record<string, ReportColumn[]>>(() => ({
    stock: [
      { key: 'location', label: 'Location' },
      { key: 'chemical', label: 'Chemical' },
      { key: 'batchNumber', label: 'Batch / Ref' },
      { key: 'supplierName', label: 'Supplier' },
      { key: 'expiryDate', label: 'Expiry Date' },
      { key: 'currentStock', label: 'Current', align: 'right' },
      { key: 'reservedStock', label: 'Yet to Issue', align: 'right' },
      { key: 'availableStock', label: 'Available', align: 'right' },
      { key: 'unitPrice', label: 'Unit Price', align: 'right', format: 'currency' },
      { key: 'stockValue', label: 'Stock Value', align: 'right', format: 'currency' },
      { key: 'minimumStock', label: 'Minimum', align: 'right' },
      { key: 'maximumStock', label: 'Maximum', align: 'right' },
    ],
    issuance: [
      { key: 'date', label: 'Date' },
      { key: 'chemical', label: 'Chemical' },
      { key: 'supplier', label: 'Supplier' },
      { key: 'batchNumber', label: 'Batch / Ref' },
      { key: 'expiryDate', label: 'Expiry Date' },
      { key: 'fromLocation', label: 'From' },
      { key: 'toStation', label: 'To' },
      { key: 'quantity', label: 'Quantity', align: 'right' },
      { key: 'unitPrice', label: 'Unit Price', align: 'right', format: 'currency' },
      { key: 'preparationRate', label: 'Prep Rate', align: 'right' },
      { key: 'amount', label: 'Amount (GHS)', align: 'right', format: 'currency' },
      { key: 'status', label: 'Status' },
      { key: 'reference', label: 'Reference' },
    ],
    receipt: [
      { key: 'date', label: 'Date' },
      { key: 'chemical', label: 'Chemical' },
      { key: 'batchNumber', label: 'Batch' },
      { key: 'supplier', label: 'Supplier' },
      { key: 'toStation', label: 'To Location' },
      { key: 'quantity', label: 'Quantity', align: 'right' },
      { key: 'amount', label: 'Amount (GHS)', align: 'right', format: 'currency' },
      { key: 'reference', label: 'Reference' },
    ],
    usage: [
      { key: 'chemical', label: 'Chemical' },
      { key: 'issuedQty', label: 'Issued Qty', align: 'right' },
      { key: 'issuanceCount', label: 'Transactions', align: 'right' },
      { key: 'destinationCount', label: 'Destinations', align: 'right' },
      { key: 'lastIssued', label: 'Last Issued' },
    ],
    allocation: [
      { key: 'voucherNumber', label: 'Voucher' },
      { key: 'issuedAt', label: 'Date' },
      { key: 'issueTo', label: 'Issued To' },
      { key: 'department', label: 'Department' },
      { key: 'locationName', label: 'Location' },
      { key: 'totalAmountGhc', label: 'Amount (GHS)', align: 'right', format: 'currency' },
      { key: 'status', label: 'Status' },
    ],
    'user-activity': [
      { key: 'period', label: 'Period' },
      { key: 'user', label: 'User' },
      { key: 'actions', label: 'Actions', align: 'right' },
      { key: 'receipts', label: 'Receipts', align: 'right' },
      { key: 'issuances', label: 'Issuances', align: 'right' },
      { key: 'vouchers', label: 'Vouchers', align: 'right' },
      { key: 'quantityMoved', label: 'Qty Moved', align: 'right' },
      { key: 'amount', label: 'Amount (GHS)', align: 'right', format: 'currency' },
      { key: 'lastActivity', label: 'Last Activity' },
    ],
  }), [])

  const reportRows = useMemo<ReportRow[]>(() => {
    if (!analytics) return []

    if (reportType === 'stock') {
      return (analytics.locations || []).flatMap((loc: any) =>
        (loc.chemicals || []).map((chemical: any) => {
          const current = chemical.current_stock || 0
          const reserved = chemical.reserved_stock || 0
          return {
            location: loc.location_name || '-',
            chemical: chemical.chemical_name || '-',
            batchNumber: fmtBatch(chemical.latest_batch_number),
            supplierName: chemical.supplier_name || '-',
            expiryDate: chemical.expiry_date ? fmtDate(chemical.expiry_date) : '-',
            currentStock: current,
            reservedStock: reserved,
            availableStock: Math.max(0, current - reserved),
            unitPrice: Number((chemical.unit_price || 0).toFixed(2)),
            stockValue: Number((chemical.stock_value || current * Number(chemical.unit_price || 0)).toFixed(2)),
            minimumStock: chemical.minimum_stock || 0,
            maximumStock: chemical.maximum_stock || 0,
          }
        })
      )
    }

    if (reportType === 'issuance') {
      return (analytics.transactions || [])
        .filter(t => t.type === 'ISSUANCE')
        .map((t: any) => ({
          date: fmtDate(t.date),
          chemical: t.chemical || '-',
          supplier: t.supplier_name || '-',
          batchNumber: fmtBatch(t.batch_number),
          expiryDate: t.expiry_date ? fmtDate(t.expiry_date) : '-',
          fromLocation: t.fromLocation || '-',
          toStation: t.toStation || '-',
          quantity: t.quantity || 0,
          unitPrice: Number((t.unit_price || t.rate || 0).toFixed(2)),
          preparationRate: t.preparation_rate ? `${t.preparation_rate} ${t.rate_unit || ''}`.trim() : '-',
          amount: Number((t.amount || 0).toFixed(2)),
          status: t.status || '-',
          reference: t.sivNumber || '-',
        }))
    }

    if (reportType === 'receipt') {
      return (analytics.transactions || [])
        .filter(t => t.type === 'RECEIPT')
        .map((t: any) => ({
          date: fmtDate(t.date),
          chemical: t.chemical || '-',
          batchNumber: fmtBatch(t.batch_number || t.batchNumber),
          supplier: t.fromLocation || '-',
          toStation: t.toStation || '-',
          quantity: t.quantity || 0,
          amount: Number((t.amount || 0).toFixed(2)),
          reference: t.sivNumber || '-',
        }))
    }

    if (reportType === 'usage') {
      const grouped = new Map<string, { chemical: string; issuedQty: number; issuanceCount: number; destinations: Set<string>; lastIssuedAt: string }>()
      ;(analytics.transactions || [])
        .filter(t => t.type === 'ISSUANCE')
        .forEach((t: any) => {
          const key = t.chemical || 'Unknown'
          if (!grouped.has(key)) {
            grouped.set(key, {
              chemical: key,
              issuedQty: 0,
              issuanceCount: 0,
              destinations: new Set<string>(),
              lastIssuedAt: t.date,
            })
          }
          const item = grouped.get(key)!
          item.issuedQty += t.quantity || 0
          item.issuanceCount += 1
          if (t.toStation) item.destinations.add(t.toStation)
          if (new Date(t.date).getTime() > new Date(item.lastIssuedAt).getTime()) item.lastIssuedAt = t.date
        })

      return Array.from(grouped.values()).map(item => ({
        chemical: item.chemical,
        issuedQty: Number(item.issuedQty.toFixed(2)),
        issuanceCount: item.issuanceCount,
        destinationCount: item.destinations.size,
        lastIssued: fmtDate(item.lastIssuedAt),
      }))
    }

    if (reportType === 'user-activity') {
      const sourceRows = Array.isArray((analytics as any)?.userActivities?.[reportPeriod])
        ? (analytics as any).userActivities[reportPeriod]
        : []

      return sourceRows.map((row: any) => ({
        period: row.period || '-',
        user: row.user || 'Unknown User',
        actions: Number(row.actions || 0),
        receipts: Number(row.receipts || 0),
        issuances: Number(row.issuances || 0),
        vouchers: Number(row.vouchers || 0),
        quantityMoved: Number(row.quantityMoved || 0),
        amount: Number((row.amount || 0).toFixed(2)),
        lastActivity: row.lastActivity ? fmtDate(row.lastActivity) : '-',
      }))
    }

    return (analytics.vouchers || []).map((v: any) => ({
      voucherNumber: v.voucherNumber || `SIV-${v.id}`,
      issuedAt: fmtDate(v.issuedAt),
      issueTo: v.issueTo || v.station || '-',
      department: v.department || '-',
      locationName: v.locationName || '-',
      totalAmountGhc: Number((v.totalAmountGhc || 0).toFixed(2)),
      status: v.stockDeducted ? 'Confirmed' : 'Issued',
    }))
  }, [analytics, reportType, reportPeriod])

  const filteredAndSortedReportRows = useMemo(() => {
    const normalizedSearch = reportSearch.trim().toLowerCase()
    const filtered = normalizedSearch
      ? reportRows.filter(row =>
          Object.values(row).some(value => String(value).toLowerCase().includes(normalizedSearch))
        )
      : reportRows

    if (!reportSortKey) return filtered

    return [...filtered].sort((a, b) => {
      const left = a[reportSortKey]
      const right = b[reportSortKey]

      if (typeof left === 'number' && typeof right === 'number') {
        return reportSortDirection === 'asc' ? left - right : right - left
      }

      const leftStr = String(left ?? '').toLowerCase()
      const rightStr = String(right ?? '').toLowerCase()
      if (leftStr < rightStr) return reportSortDirection === 'asc' ? -1 : 1
      if (leftStr > rightStr) return reportSortDirection === 'asc' ? 1 : -1
      return 0
    })
  }, [reportRows, reportSearch, reportSortDirection, reportSortKey])

  const recentTransactionsPagination = usePagination(filteredTransactions, { defaultPageSize: 10 })
  const vouchersPagination = usePagination(analytics?.vouchers || [], { defaultPageSize: 10 })
  const reportRowsPagination = usePagination(filteredAndSortedReportRows, { defaultPageSize: 10 })

  const handleReportSort = (columnKey: string) => {
    if (reportSortKey === columnKey) {
      setReportSortDirection(prev => (prev === 'asc' ? 'desc' : 'asc'))
      return
    }
    setReportSortKey(columnKey)
    setReportSortDirection('desc')
  }

  const exportReportPDF = async () => {
    if (!filteredAndSortedReportRows.length) {
      toast.error('No report rows to export')
      return
    }

    try {
      const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([
        import('jspdf'),
        import('jspdf-autotable'),
      ])

      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' })
      const pageWidth = doc.internal.pageSize.getWidth()
      const brandedStartY = addQCCLogoToPDF(doc as any, 18, 40, pageWidth)
      const titleMap: Record<string, string> = {
        stock: 'Location Stock Report',
        issuance: 'Issuance Report',
        receipt: 'Receipt Report',
        usage: 'Usage Summary Report',
        allocation: 'Allocation Report',
        'user-activity': `User Activity Report (${reportPeriod})`,
      }

      const cols = reportColumns[reportType] || []
      const head = [cols.map((c) => c.label)]
      const body = filteredAndSortedReportRows.map((row) =>
        cols.map((c) => {
          const value = row[c.key]
          if (c.format === 'currency') return fmtCurrency(Number(value || 0))
          return String(value ?? '-')
        })
      )

      doc.setFontSize(14)
      doc.text('QCC CHEMSTORE - Smart Report Export', 40, brandedStartY + 6)
      doc.setFontSize(10)
      doc.text(titleMap[reportType] || 'Report', 40, brandedStartY + 22)
      doc.text(`Generated: ${new Date().toLocaleString()}`, 40, brandedStartY + 36)
      doc.text(`Rows: ${filteredAndSortedReportRows.length}`, 40, brandedStartY + 50)
      if (reportSearch.trim()) {
        doc.text(`Search Filter: ${reportSearch.trim()}`, 40, brandedStartY + 64)
      }

      autoTable(doc as any, {
        startY: reportSearch.trim() ? brandedStartY + 76 : brandedStartY + 66,
        head,
        body,
        styles: { fontSize: 8, cellPadding: 4 },
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
        theme: 'grid',
        margin: { left: 24, right: 24 },
      })

      const stamp = new Date().toISOString().split('T')[0]
      doc.save(`chemstore-${reportType}-${stamp}.pdf`)
      toast.success('Smart PDF report exported')
    } catch (error) {
      console.error('[analytics] PDF export failed:', error)
      toast.error('Failed to export PDF report')
    }
  }

  // ── CSV Export ───────────────────────────────────────────────────────────
  const exportCSV = () => {
    if (!analytics) return
    const headers = ['Date', 'Type', 'Chemical', 'Quantity', 'Unit', 'From', 'To', 'Amount (GHS)', 'Status', 'Reference']
    const rows = filteredTransactions.map(t => [
      fmtDate(t.date),
      t.type,
      t.chemical || '-',
      t.quantity ?? 0,
      t.unit || '-',
      t.fromLocation || '-',
      t.toStation || '-',
      t.amount?.toFixed(2) ?? '0.00',
      t.status,
      t.sivNumber || '-',
    ])
    const voucherRows = (analytics.vouchers || []).map(v => [
      fmtDate(v.issuedAt),
      'SIV',
      '-',
      '-',
      '-',
      v.locationName || '-',
      v.issueTo || v.station || '-',
      (v.totalAmountGhc || 0).toFixed(2),
      v.stockDeducted ? 'Confirmed' : 'Issued',
      v.voucherNumber || '-',
    ])
    const csv = [headers, ...rows, ...voucherRows]
      .map(row => row.map(c => `"${String(c).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `chemstore-analytics-${new Date().toISOString().split('T')[0]}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success('CSV exported successfully')
  }

  const handlePrint = () => { window.print(); toast.success('Print dialog opened') }

  // ── Status badge ─────────────────────────────────────────────────────────
  const StatusBadge = ({ status }: { status: string }) => {
    const s = status?.toLowerCase()
    if (s === 'confirmed' || s === 'completed' || s === 'approved')
      return <Badge className="bg-emerald-500/15 text-emerald-600 border-emerald-500/20 text-xs font-medium">Confirmed</Badge>
    if (s === 'pending' || s === 'issued')
      return <Badge className="bg-amber-500/15 text-amber-600 border-amber-500/20 text-xs font-medium">Pending</Badge>
    if (s === 'rejected' || s === 'cancelled')
      return <Badge className="bg-red-500/15 text-red-600 border-red-500/20 text-xs font-medium">Rejected</Badge>
    return <Badge variant="outline" className="text-xs">{status || 'N/A'}</Badge>
  }

  // ── Loading ───────────────────────────────────────────────────────────────
  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="text-center space-y-3">
          <div className="h-10 w-10 rounded-full border-2 border-primary border-t-transparent animate-spin mx-auto" />
          <p className="text-sm text-muted-foreground">Loading analytics&hellip;</p>
        </div>
      </div>
    )
  }

  if (!analytics) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="text-center space-y-3">
          <BarChart3 className="h-12 w-12 text-muted-foreground/40 mx-auto" />
          <p className="text-muted-foreground">No data available for the selected period.</p>
          <Button size="sm" variant="outline" onClick={fetchAnalytics}>
            <RefreshCw className="h-4 w-4 mr-2" /> Retry
          </Button>
        </div>
      </div>
    )
  }

  const { summary } = analytics
  const netChange = summary.totalReceived - summary.totalIssuances
  const currentStockByUnitText = fmtByUnit(summary.currentStockByUnit)
  const effectiveStockByUnitText = fmtByUnit(summary.effectiveStockByUnit)
  const pendingByUnitText = fmtByUnit(summary.pendingIssuedByUnit)
  const openingByUnitText = fmtByUnit(summary.openingStockByUnit)
  const receivedByUnitText = fmtByUnit(summary.receivedByUnit)
  const issuedByUnitText = fmtByUnit(summary.issuedByUnit)
  const closingByUnitText = fmtByUnit(summary.closingStockByUnit)
  const pendingIssuanceCount = Number(summary.pendingIssuanceCount || 0)
  const deductedIssuanceCount = Number(summary.deductedIssuanceCount || summary.issuanceCount || 0)
  const hasPendingCommitments = pendingIssuanceCount > 0 || Number(summary.totalPendingIssuances || 0) > 0

  return (
    <div ref={printRef} className="space-y-6 print:space-y-4">

      {/* ── Header ──────────────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between print:hidden">
        <div>
          <h2 className="text-xl font-semibold tracking-tight text-foreground">Analytics</h2>
          <p className="text-sm text-muted-foreground mt-0.5">
            {summary.dateRange.from} &mdash; {summary.dateRange.to}
            {currentUser && <span className="ml-2 text-xs text-muted-foreground/70">({currentUser.full_name || currentUser.name})</span>}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {/* Date range */}
          <Select value={days} onValueChange={setDays}>
            <SelectTrigger className="w-[130px] h-9 text-sm">
              <Calendar className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7">Last 7 days</SelectItem>
              <SelectItem value="30">Last 30 days</SelectItem>
              <SelectItem value="60">Last 60 days</SelectItem>
              <SelectItem value="90">Last 3 months</SelectItem>
              <SelectItem value="180">Last 6 months</SelectItem>
            </SelectContent>
          </Select>

          {/* Export */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-9">
                <Download className="h-3.5 w-3.5 mr-1.5" />
                Export
                <ChevronDown className="h-3.5 w-3.5 ml-1" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={exportCSV}>
                <FileSpreadsheet className="h-4 w-4 mr-2" /> Export CSV
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem onClick={handlePrint}>
                <Printer className="h-4 w-4 mr-2" /> Print Report
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Refresh */}
          <Button variant="outline" size="sm" className="h-9 w-9 p-0" onClick={fetchAnalytics}>
            <RefreshCw className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>

      {/* ── Filter Bar ──────────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center print:hidden">
        <div className="relative flex-1 max-w-xs">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
          <Input
            placeholder="Search transactions…"
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="pl-9 h-9 text-sm bg-background"
          />
        </div>

        <Select value={locationFilter} onValueChange={setLocationFilter} disabled={hasFixedLocationScope}>
          <SelectTrigger className="h-9 w-[170px] text-sm">
            <MapPin className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
            <SelectValue placeholder="All Locations" />
          </SelectTrigger>
          <SelectContent>
            {!hasFixedLocationScope && <SelectItem value={ALL_LOCATIONS}>All Locations</SelectItem>}
            {(analytics.allLocations || []).map((loc: any) => (
              <SelectItem key={loc.id} value={String(loc.id)}>{loc.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={chemicalFilter} onValueChange={setChemicalFilter}>
          <SelectTrigger className="h-9 w-[160px] text-sm">
            <Layers className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
            <SelectValue placeholder="All Chemicals" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_CHEMICALS}>All Chemicals</SelectItem>
            {(analytics.allChemicals || []).map((c: any) => (
              <SelectItem key={c.id} value={String(c.id)}>{c.name}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Select value={typeFilter} onValueChange={setTypeFilter}>
          <SelectTrigger className="h-9 w-[140px] text-sm">
            <Filter className="h-3.5 w-3.5 mr-1.5 text-muted-foreground" />
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Types</SelectItem>
            <SelectItem value="RECEIPT">Receipts</SelectItem>
            <SelectItem value="ISSUANCE">Issuances</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {/* ── KPI Cards ───────────────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Effective Stock (By Unit)"
          value={effectiveStockByUnitText}
          sub={`Ledger: ${currentStockByUnitText} | Pending issues: ${pendingByUnitText}`}
          icon={Package}
          color={hasPendingCommitments ? 'amber' : 'primary'}
        />
        <StatCard
          label="Total Received (Period)"
          value={`+ ${receivedByUnitText}`}
          sub={`${summary.receiptCount} receipt${summary.receiptCount !== 1 ? 's' : ''}`}
          icon={ArrowUpRight}
          color="emerald"
          trend="up"
        />
        <StatCard
          label="Total Issued (Deducted)"
          value={`- ${issuedByUnitText}`}
          sub={`${deductedIssuanceCount} deducted${pendingIssuanceCount > 0 ? ` | ${pendingIssuanceCount} pending` : ''}`}
          icon={ArrowDownRight}
          color="amber"
        />
        <StatCard
          label="SIV Vouchers"
          value={summary.voucherCount}
          sub={hasPendingCommitments
            ? `Pending commitment: ${pendingByUnitText}`
            : `Net: ${netChange >= 0 ? '+' : ''}${netChange.toLocaleString()}`}
          icon={Activity}
          color={hasPendingCommitments ? 'amber' : netChange >= 0 ? 'emerald' : 'red'}
          trend={hasPendingCommitments ? undefined : netChange >= 0 ? 'up' : 'down'}
        />
      </div>

      <Card className="border">
        <CardHeader className="pb-2 pt-4 px-5">
          <CardTitle className="text-sm font-semibold">Stock Reconciliation (Unit-Based)</CardTitle>
          <p className="text-xs text-muted-foreground mt-0.5">Opening + Received - Deducted Issued = Closing. Pending commitments are shown separately.</p>
        </CardHeader>
        <CardContent className="grid grid-cols-1 md:grid-cols-5 gap-3 text-sm">
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Opening</p>
            <p className="font-medium mt-1">{openingByUnitText}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Received</p>
            <p className="font-medium mt-1 text-emerald-600">+ {receivedByUnitText}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Issued</p>
            <p className="font-medium mt-1 text-amber-600">- {issuedByUnitText}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Closing</p>
            <p className="font-medium mt-1">{closingByUnitText}</p>
          </div>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted-foreground">Pending Commitments</p>
            <p className="font-medium mt-1 text-amber-600">- {pendingByUnitText}</p>
          </div>
        </CardContent>
      </Card>

      {/* ── View Tabs ───────────────────────────────────────────────────────── */}
      <div className="flex gap-1 p-1 bg-muted/50 rounded-lg w-fit print:hidden overflow-x-auto">
        {(['overview', 'allocations', 'movement', 'reports', 'stock-reports'] as const).map(v => (
          <button
            key={v}
            onClick={() => setActiveView(v)}
            className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors capitalize whitespace-nowrap ${
              activeView === v
                ? 'bg-background text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            {v === 'overview' ? 'Overview' : v === 'allocations' ? 'SIV Allocations' : v === 'movement' ? 'Stock Movement' : v === 'reports' ? 'Report Center' : 'Stock Reports'}
          </button>
        ))}
      </div>

      {/* ══ OVERVIEW TAB ═══════════════════════════════════════════════════════ */}
      {activeView === 'overview' && (
        <div className="space-y-6">

          {/* Charts row */}
          <div className="grid lg:grid-cols-3 gap-5">

            {/* Stock Movement Area Chart */}
            <Card className="lg:col-span-2 border">
              <CardHeader className="pb-2 pt-4 px-5">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-sm font-semibold">Stock Movement</CardTitle>
                    <p className="text-xs text-muted-foreground mt-0.5">Daily receipts vs issuances</p>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-emerald-500 inline-block" />Received</span>
                    <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-amber-500 inline-block" />Issued</span>
                  </div>
                </div>
              </CardHeader>
              <CardContent className="px-2 pb-4">
                {chartData.daily.length > 0 ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <AreaChart data={chartData.daily} margin={{ left: -10, right: 10 }}>
                      <defs>
                        <linearGradient id="gRec" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="gIss" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.25} />
                          <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" strokeOpacity={0.5} />
                      <XAxis dataKey="date" tickFormatter={fmtShort} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                      <Tooltip {...tooltipStyle} labelFormatter={v => fmtDate(v as string)} />
                      <Area type="monotone" dataKey="received" name="Received" stroke="#10b981" fill="url(#gRec)" strokeWidth={2} dot={false} />
                      <Area type="monotone" dataKey="issued" name="Issued" stroke="#f59e0b" fill="url(#gIss)" strokeWidth={2} dot={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center h-[220px] text-muted-foreground text-sm">
                    No movement data in this period
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Stock by Location */}
            <Card className="border">
              <CardHeader className="pb-2 pt-4 px-5">
                <CardTitle className="text-sm font-semibold">Stock by Location</CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">Top locations by current stock</p>
              </CardHeader>
              <CardContent className="px-2 pb-4">
                {chartData.locationStock.length > 0 ? (
                  <ResponsiveContainer width="100%" height={220}>
                    <BarChart data={chartData.locationStock} layout="vertical" margin={{ left: 4, right: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" strokeOpacity={0.5} />
                      <XAxis type="number" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                      <YAxis type="category" dataKey="name" width={70} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                      <Tooltip {...tooltipStyle} formatter={(v, _, p) => [v, p.payload.fullName]} />
                      <Bar dataKey="stock" name="Stock" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]}>
                        <LabelList
                          dataKey="fullName"
                          position="right"
                          formatter={compactLocationLabel}
                          style={{ fontSize: 9, fill: 'hsl(var(--muted-foreground))' }}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center h-[220px] text-muted-foreground text-sm">
                    No stock data available
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Recent Transactions Table */}
          <Card className="border">
            <CardHeader className="pb-3 px-5 pt-4">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-sm font-semibold">Recent Transactions</CardTitle>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {filteredTransactions.length === 0
                      ? 'Showing 0 of 0'
                      : `Showing ${recentTransactionsPagination.startIndex + 1}-${recentTransactionsPagination.endIndex} of ${filteredTransactions.length}`}
                  </p>
                </div>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40">
                      <th className="text-left text-xs font-medium text-muted-foreground p-3">Date</th>
                      <th className="text-left text-xs font-medium text-muted-foreground p-3">Type</th>
                      <th className="text-left text-xs font-medium text-muted-foreground p-3">Chemical</th>
                      <th className="text-left text-xs font-medium text-muted-foreground p-3">Batch / Ref</th>
                      <th className="text-right text-xs font-medium text-muted-foreground p-3">Qty</th>
                      <th className="text-left text-xs font-medium text-muted-foreground p-3 hidden md:table-cell">From</th>
                      <th className="text-left text-xs font-medium text-muted-foreground p-3 hidden lg:table-cell">To</th>
                      <th className="text-left text-xs font-medium text-muted-foreground p-3">Status</th>
                      <th className="text-left text-xs font-medium text-muted-foreground p-3 hidden xl:table-cell">Reference</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentTransactionsPagination.paginatedItems.map((t, i) => (
                      <tr key={t.id || i} className="border-b hover:bg-muted/30 transition-colors">
                        <td className="p-3 text-xs text-muted-foreground whitespace-nowrap">{fmtDate(t.date)}</td>
                        <td className="p-3">
                          <Badge
                            variant="outline"
                            className={`text-xs font-medium ${
                              t.type === 'RECEIPT'
                                ? 'bg-emerald-500/10 text-emerald-600 border-emerald-500/20'
                                : 'bg-amber-500/10 text-amber-600 border-amber-500/20'
                            }`}
                          >
                            {t.type}
                          </Badge>
                        </td>
                        <td className="p-3 font-medium max-w-[140px] truncate">{t.chemical || '-'}</td>
                        <td className="p-3 text-xs font-mono text-muted-foreground">{fmtBatch(t.batch_number || t.batchNumber)}</td>
                        <td className="p-3 text-right font-mono text-xs">{t.quantity?.toLocaleString() ?? '-'} <span className="text-muted-foreground">{t.unit || ''}</span></td>
                        <td className="p-3 text-xs text-muted-foreground hidden md:table-cell max-w-[120px] truncate">{t.fromLocation || '-'}</td>
                        <td className="p-3 text-xs text-muted-foreground hidden lg:table-cell max-w-[120px] truncate">{t.recipientName || t.toStation || '-'}</td>
                        <td className="p-3"><StatusBadge status={t.status} /></td>
                        <td className="p-3 text-xs text-muted-foreground hidden xl:table-cell font-mono">{t.sivNumber || '-'}</td>
                      </tr>
                    ))}
                    {filteredTransactions.length === 0 && (
                      <tr>
                        <td colSpan={9} className="p-10 text-center text-sm text-muted-foreground">
                          No transactions match your filters
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {filteredTransactions.length > 0 && (
                <div className="px-5 pb-4">
                  <PaginationControls
                    currentPage={recentTransactionsPagination.currentPage}
                    pageSize={recentTransactionsPagination.pageSize}
                    totalItems={recentTransactionsPagination.totalItems}
                    totalPages={recentTransactionsPagination.totalPages}
                    startIndex={recentTransactionsPagination.startIndex}
                    endIndex={recentTransactionsPagination.endIndex}
                    onPageChange={recentTransactionsPagination.setCurrentPage}
                    onPageSizeChange={recentTransactionsPagination.setPageSize}
                    pageSizeOptions={[10, 15, 25, 50]}
                    itemLabel="transactions"
                  />
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ══ SIV ALLOCATIONS TAB ════════════════════════════════════════════════ */}
      {activeView === 'allocations' && (
        <div className="space-y-6">

          {/* Allocation KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Total Vouchers" value={analytics.vouchers.length} sub="Store Issue Vouchers" icon={FileSpreadsheet} color="primary" />
            <StatCard
              label="Confirmed"
              value={analytics.vouchers.filter(v => v.stockDeducted).length}
              sub="Stock deducted"
              icon={CheckCircle2}
              color="emerald"
            />
            <StatCard
              label="Pending"
              value={analytics.vouchers.filter(v => !v.stockDeducted).length}
              sub="Awaiting confirmation"
              icon={Clock}
              color="amber"
            />
            <StatCard
              label="Destinations"
              value={Object.keys(analytics.allocationsByDest).length}
              sub="Unique recipients"
              icon={MapPin}
              color="blue"
            />
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            {/* Allocation Pie */}
            <Card className="border">
              <CardHeader className="pb-2 pt-4 px-5">
                <CardTitle className="text-sm font-semibold">Allocations by Destination</CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">Share of SIV vouchers per recipient</p>
              </CardHeader>
              <CardContent className="px-2 pb-4">
                {chartData.allocationPie.length > 0 ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <PieChart>
                      <Pie
                        data={chartData.allocationPie}
                        cx="50%"
                        cy="45%"
                        innerRadius={60}
                        outerRadius={100}
                        paddingAngle={3}
                        dataKey="value"
                        label={({ name, percent }) => `${name.length > 14 ? name.slice(0, 12) + '…' : name} (${(percent * 100).toFixed(0)}%)`}
                        labelLine={false}
                      >
                        {chartData.allocationPie.map((_, idx) => (
                          <Cell key={idx} fill={COLORS[idx % COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip {...tooltipStyle} formatter={(v, n, p) => [`${v} voucher(s) | GHS ${(p.payload.amount || 0).toFixed(2)}`, n]} />
                    </PieChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex flex-col items-center justify-center h-[260px] gap-3 text-muted-foreground">
                    <PieChartIcon className="h-10 w-10 text-muted-foreground/30" />
                    <p className="text-sm">No SIV allocation data in this period</p>
                    <p className="text-xs text-center max-w-[240px]">
                      SIV vouchers issued to Ashanti and Head Office will appear here once created within the selected date range.
                    </p>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Top Recipients Bar */}
            <Card className="border">
              <CardHeader className="pb-2 pt-4 px-5">
                <CardTitle className="text-sm font-semibold">Top Issue Recipients</CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">Quantity issued by destination</p>
              </CardHeader>
              <CardContent className="px-2 pb-4">
                {chartData.destinationBar.length > 0 ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart data={chartData.destinationBar} layout="vertical" margin={{ left: 4, right: 16 }}>
                      <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" strokeOpacity={0.5} />
                      <XAxis type="number" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                      <YAxis type="category" dataKey="name" width={85} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                      <Tooltip {...tooltipStyle} formatter={(v, _, p) => [v, p.payload.fullName]} />
                      <Bar dataKey="qty" name="Qty Issued" fill="#f59e0b" radius={[0, 4, 4, 0]}>
                        <LabelList
                          dataKey="fullName"
                          position="right"
                          formatter={compactLocationLabel}
                          style={{ fontSize: 9, fill: 'hsl(var(--muted-foreground))' }}
                        />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center h-[260px] text-muted-foreground text-sm">
                    No issuance data available
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* SIV Vouchers Table */}
          <Card className="border">
            <CardHeader className="pb-3 px-5 pt-4">
              <CardTitle className="text-sm font-semibold">Store Issue Vouchers (SIV)</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                {analytics.vouchers.length === 0
                  ? '0 voucher(s) in period'
                  : `Showing ${vouchersPagination.startIndex + 1}-${vouchersPagination.endIndex} of ${analytics.vouchers.length} voucher(s) in period`}
              </p>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40">
                      <th className="text-left text-xs font-medium text-muted-foreground p-3">Voucher #</th>
                      <th className="text-left text-xs font-medium text-muted-foreground p-3">Date</th>
                      <th className="text-left text-xs font-medium text-muted-foreground p-3">Issued To</th>
                      <th className="text-left text-xs font-medium text-muted-foreground p-3 hidden md:table-cell">Department</th>
                      <th className="text-left text-xs font-medium text-muted-foreground p-3 hidden lg:table-cell">From Location</th>
                      <th className="text-right text-xs font-medium text-muted-foreground p-3">Amount (GHS)</th>
                      <th className="text-left text-xs font-medium text-muted-foreground p-3">Status</th>
                      <th className="text-left text-xs font-medium text-muted-foreground p-3 hidden xl:table-cell">Issued By</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analytics.vouchers.length === 0 && (
                      <tr>
                        <td colSpan={8} className="p-10 text-center text-sm text-muted-foreground">
                          <div className="flex flex-col items-center gap-2">
                            <AlertTriangle className="h-8 w-8 text-muted-foreground/30" />
                            <p>No SIV vouchers found in this period.</p>
                            <p className="text-xs text-muted-foreground/70">Try widening the date range (e.g. Last 60 days).</p>
                          </div>
                        </td>
                      </tr>
                    )}
                    {vouchersPagination.paginatedItems.map((v, i) => (
                      <tr key={v.id || i} className="border-b hover:bg-muted/30 transition-colors">
                        <td className="p-3 font-mono text-xs font-medium text-primary">{v.voucherNumber || `SIV-${v.id}`}</td>
                        <td className="p-3 text-xs text-muted-foreground whitespace-nowrap">{fmtDate(v.issuedAt)}</td>
                        <td className="p-3 font-medium text-xs max-w-[140px] truncate">{v.issueTo || v.station || 'N/A'}</td>
                        <td className="p-3 text-xs text-muted-foreground hidden md:table-cell">{v.department || '-'}</td>
                        <td className="p-3 text-xs text-muted-foreground hidden lg:table-cell">{v.locationName || '-'}</td>
                        <td className="p-3 text-right font-mono text-xs">
                          {v.totalAmountGhc ? `GHS ${v.totalAmountGhc.toFixed(2)}` : '-'}
                        </td>
                        <td className="p-3">
                          <Badge
                            className={`text-xs font-medium ${
                              v.stockDeducted
                                ? 'bg-emerald-500/15 text-emerald-600 border-emerald-500/20'
                                : 'bg-amber-500/15 text-amber-600 border-amber-500/20'
                            }`}
                          >
                            {v.stockDeducted ? 'Confirmed' : 'Issued'}
                          </Badge>
                        </td>
                        <td className="p-3 text-xs text-muted-foreground hidden xl:table-cell">{v.issuedBy || '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {analytics.vouchers.length > 0 && (
                <div className="px-5 pb-4">
                  <PaginationControls
                    currentPage={vouchersPagination.currentPage}
                    pageSize={vouchersPagination.pageSize}
                    totalItems={vouchersPagination.totalItems}
                    totalPages={vouchersPagination.totalPages}
                    startIndex={vouchersPagination.startIndex}
                    endIndex={vouchersPagination.endIndex}
                    onPageChange={vouchersPagination.setCurrentPage}
                    onPageSizeChange={vouchersPagination.setPageSize}
                    pageSizeOptions={[10, 15, 25, 50]}
                    itemLabel="vouchers"
                  />
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ══ STOCK MOVEMENT TAB ═════════════════════════════════════════════════ */}
      {activeView === 'movement' && (
        <div className="space-y-6">

          {/* Chemical stock breakdown */}
          <div className="grid lg:grid-cols-2 gap-5">

            {/* Stock levels per location */}
            <Card className="border">
              <CardHeader className="pb-2 pt-4 px-5">
                <CardTitle className="text-sm font-semibold">Stock Levels by Location and Chemical</CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">Top available chemical stock lines across locations</p>
              </CardHeader>
              <CardContent className="px-2 pb-4">
                {chartData.locationStock.length > 0 ? (
                  <ResponsiveContainer width="100%" height={280}>
                    <BarChart data={chartData.locationStock} margin={{ left: -10, right: 10 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" strokeOpacity={0.5} />
                      <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                      <Tooltip
                        {...tooltipStyle}
                        formatter={(v, n, p) => [
                          `${v} ${p.payload.unit || ''}`.trim(),
                          n === 'stock' ? p.payload.fullName + ' - Available' : p.payload.fullName + ' - Yet to Issue'
                        ]}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar dataKey="stock" name="Available" fill="#10b981" radius={[4, 4, 0, 0]}>
                        <LabelList
                          dataKey="fullName"
                          position="top"
                          formatter={compactLocationLabel}
                          style={{ fontSize: 9, fill: 'hsl(var(--muted-foreground))' }}
                        />
                      </Bar>
                      <Bar dataKey="reserved" name="Yet to Issue" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center h-[280px] text-muted-foreground text-sm">
                    No stock data available
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Movement timeline area */}
            <Card className="border">
              <CardHeader className="pb-2 pt-4 px-5">
                <CardTitle className="text-sm font-semibold">Movement Timeline</CardTitle>
                <p className="text-xs text-muted-foreground mt-0.5">Daily volume flow over period</p>
              </CardHeader>
              <CardContent className="px-2 pb-4">
                {chartData.daily.length > 0 ? (
                  <ResponsiveContainer width="100%" height={280}>
                    <AreaChart data={chartData.daily} margin={{ left: -10, right: 10 }}>
                      <defs>
                        <linearGradient id="gRecM" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#10b981" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="gIssM" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.3} />
                          <stop offset="95%" stopColor="#f59e0b" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" strokeOpacity={0.5} />
                      <XAxis dataKey="date" tickFormatter={fmtShort} tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }} axisLine={false} tickLine={false} />
                      <Tooltip {...tooltipStyle} labelFormatter={v => fmtDate(v as string)} />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Area type="monotone" dataKey="received" name="Received" stroke="#10b981" fill="url(#gRecM)" strokeWidth={2} dot={false} />
                      <Area type="monotone" dataKey="issued" name="Issued" stroke="#f59e0b" fill="url(#gIssM)" strokeWidth={2} dot={false} />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="flex items-center justify-center h-[280px] text-muted-foreground text-sm">
                    No movement data in this period
                  </div>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Location stock detail table */}
          <Card className="border">
            <CardHeader className="pb-3 px-5 pt-4">
              <CardTitle className="text-sm font-semibold">Stock Detail by Location</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">{chartData.locationChemicalRows.length} chemical stock row(s) across {analytics.locations.length} location(s)</p>
            </CardHeader>
            <CardContent className="p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40">
                      <th className="text-left text-xs font-medium text-muted-foreground p-3">Location</th>
                      <th className="text-left text-xs font-medium text-muted-foreground p-3">Chemical</th>
                      <th className="text-left text-xs font-medium text-muted-foreground p-3">Batch / Ref</th>
                      <th className="text-right text-xs font-medium text-muted-foreground p-3">Current Stock</th>
                      <th className="text-right text-xs font-medium text-muted-foreground p-3">Yet to Issue</th>
                      <th className="text-right text-xs font-medium text-muted-foreground p-3">Available</th>
                      <th className="text-left text-xs font-medium text-muted-foreground p-3 hidden md:table-cell">Supplier / Expiry</th>
                    </tr>
                  </thead>
                  <tbody>
                    {chartData.locationChemicalRows.length === 0 && (
                      <tr>
                        <td colSpan={7} className="p-10 text-center text-sm text-muted-foreground">
                          No stock records found
                        </td>
                      </tr>
                    )}
                    {chartData.locationChemicalRows
                      .slice()
                      .sort((a, b) => {
                        const byLocation = a.locationName.localeCompare(b.locationName)
                        if (byLocation !== 0) return byLocation
                        return b.stock - a.stock
                      })
                      .map((row) => (
                      <tr key={row.id} className="border-b hover:bg-muted/30 transition-colors">
                        <td className="p-3 font-medium text-sm">{row.locationName}</td>
                        <td className="p-3 text-sm">{row.chemicalName}</td>
                        <td className="p-3 text-xs font-mono text-muted-foreground">{fmtBatch(row.latestBatchNumber)}</td>
                        <td className="p-3 text-right font-mono text-sm">{row.current.toLocaleString()} {row.unit}</td>
                        <td className="p-3 text-right font-mono text-sm text-amber-600">{row.reserved.toLocaleString()} {row.unit}</td>
                        <td className="p-3 text-right font-mono text-sm text-emerald-600">
                          {row.stock.toLocaleString()} {row.unit}
                        </td>
                        <td className="p-3 hidden md:table-cell">
                          <div className="space-y-1">
                            <div className="text-sm">{row.supplierName}</div>
                            <div className="text-xs text-muted-foreground">
                              {row.expiryDate ? `Expiry: ${fmtDate(row.expiryDate)}` : 'Expiry: -'}
                            </div>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* ══ REPORT CENTER TAB ═════════════════════════════════════════════════ */}
      {activeView === 'reports' && (
        <div className="space-y-4">
          <Card className="border">
            <CardHeader className="pb-3 px-5 pt-4">
              <CardTitle className="text-sm font-semibold">Store Keeper Report Center</CardTitle>
              <p className="text-xs text-muted-foreground mt-0.5">
                Filter and sort location stock, issuance, receipt, usage, and allocation reports.
              </p>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex flex-col md:flex-row gap-2 md:items-center">
                <Select
                  value={reportType}
                  onValueChange={(value: 'stock' | 'issuance' | 'receipt' | 'usage' | 'allocation' | 'user-activity' | 'staff-intelligence') => {
                    setReportType(value)
                    if (value === 'staff-intelligence' && reportPeriod === 'daily') {
                      setReportPeriod('weekly')
                    }
                    setReportSortKey('')
                    setReportSortDirection('desc')
                  }}
                >
                  <SelectTrigger className="h-9 w-full md:w-[260px] text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="stock">Location Stock Report</SelectItem>
                    <SelectItem value="issuance">Issuance Report</SelectItem>
                    <SelectItem value="receipt">Receipt Report</SelectItem>
                    <SelectItem value="usage">Usage Summary Report</SelectItem>
                    <SelectItem value="allocation">Allocation Report</SelectItem>
                    <SelectItem value="user-activity">User Activity Report</SelectItem>
                    <SelectItem value="staff-intelligence">RM/HOD Smart Intelligence</SelectItem>
                  </SelectContent>
                </Select>

                {(reportType === 'user-activity' || reportType === 'staff-intelligence') && (
                  <Select value={reportPeriod} onValueChange={(value: 'daily' | 'weekly' | 'monthly') => setReportPeriod(value)}>
                    <SelectTrigger className="h-9 w-full md:w-[180px] text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {reportType === 'staff-intelligence' ? (
                        <>
                          <SelectItem value="weekly">Weekly Intelligence</SelectItem>
                          <SelectItem value="monthly">Monthly Intelligence</SelectItem>
                        </>
                      ) : (
                        <>
                          <SelectItem value="daily">Daily Activity</SelectItem>
                          <SelectItem value="weekly">Weekly Activity</SelectItem>
                          <SelectItem value="monthly">Monthly Activity</SelectItem>
                        </>
                      )}
                    </SelectContent>
                  </Select>
                )}

                {reportType !== 'staff-intelligence' && (
                  <div className="relative w-full md:max-w-sm">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      placeholder="Search report rows..."
                      value={reportSearch}
                      onChange={e => setReportSearch(e.target.value)}
                      className="pl-9 h-9 text-sm"
                    />
                  </div>
                )}

                <Badge variant="outline" className="h-9 px-3 flex items-center justify-center">
                  {reportType === 'staff-intelligence'
                    ? `${smartReport?.recommendations?.length || 0} recommendation(s)`
                    : `${filteredAndSortedReportRows.length} row(s)`}
                </Badge>

                {reportType === 'staff-intelligence' ? (
                  <Button variant="outline" size="sm" className="h-9" onClick={fetchSmartReport} disabled={smartReportLoading}>
                    <RefreshCw className={`h-3.5 w-3.5 mr-1.5 ${smartReportLoading ? 'animate-spin' : ''}`} /> Refresh Intelligence
                  </Button>
                ) : (
                  <Button variant="outline" size="sm" className="h-9" onClick={exportReportPDF}>
                    <Printer className="h-3.5 w-3.5 mr-1.5" /> Smart PDF
                  </Button>
                )}
              </div>

              {reportType === 'staff-intelligence' ? (
                <div className="space-y-4">
                  {smartReportLoading ? (
                    <div className="rounded-md border p-8 text-center text-sm text-muted-foreground">
                      <RefreshCw className="h-4 w-4 animate-spin inline-block mr-2" />
                      Building smart intelligence report...
                    </div>
                  ) : !smartReport ? (
                    <div className="rounded-md border p-8 text-center text-sm text-muted-foreground">
                      Intelligence report not available for the selected user scope.
                    </div>
                  ) : (
                    <>
                      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-3">
                        <StatCard label="Scope" value={smartReport.meta.scope.toUpperCase()} icon={MapPin} color="blue" sub={`${smartReport.meta.locationCount} location(s)`} />
                        <StatCard label="Active Staff" value={smartReport.kpis.activeStaff} icon={Activity} color="primary" sub={`${smartReport.meta.staffCount} in scope`} />
                        <StatCard label="Chemicals Used" value={smartReport.kpis.totalChemicals} icon={Layers} color="emerald" sub={`${reportPeriod} analysis`} />
                        <StatCard label="Usage Quantity" value={smartReport.kpis.totalUsageQty.toLocaleString()} icon={ArrowDownRight} color="amber" sub="Issued to staff" />
                        <StatCard label="Usage Value" value={fmtCurrency(smartReport.kpis.totalUsageValue)} icon={FileSpreadsheet} color="blue" sub="Estimated spend" />
                        <StatCard label="Reorder Signals" value={smartReport.kpis.reorderDueCount} icon={AlertTriangle} color={smartReport.kpis.reorderDueCount > 0 ? 'red' : 'emerald'} sub={`${smartReport.kpis.lowStockCount} critical`} />
                      </div>

                      {smartReport.weekOverWeek && (
                        <Card className="border">
                          <CardHeader className="pb-2 pt-4 px-5">
                            <CardTitle className="text-sm font-semibold">Week-over-Week Change</CardTitle>
                            <p className="text-xs text-muted-foreground">
                              Baseline: {smartReport.weekOverWeek.baselineWeekStart || '-'} to {smartReport.weekOverWeek.baselineWeekEnd || '-'}
                            </p>
                          </CardHeader>
                          <CardContent className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                            <div className="rounded-md border p-3">
                              <p className="text-xs text-muted-foreground">Usage Qty Delta</p>
                              <p className={`font-semibold ${smartReport.weekOverWeek.usageQtyDelta >= 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                                {smartReport.weekOverWeek.usageQtyDelta >= 0 ? '+' : ''}{smartReport.weekOverWeek.usageQtyDelta.toLocaleString()}
                              </p>
                            </div>
                            <div className="rounded-md border p-3">
                              <p className="text-xs text-muted-foreground">Usage Value Delta</p>
                              <p className={`font-semibold ${smartReport.weekOverWeek.usageValueDelta >= 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                                {smartReport.weekOverWeek.usageValueDelta >= 0 ? '+' : ''}{fmtCurrency(smartReport.weekOverWeek.usageValueDelta)}
                              </p>
                            </div>
                            <div className="rounded-md border p-3">
                              <p className="text-xs text-muted-foreground">Active Staff Delta</p>
                              <p className={`font-semibold ${smartReport.weekOverWeek.activeStaffDelta >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                                {smartReport.weekOverWeek.activeStaffDelta >= 0 ? '+' : ''}{smartReport.weekOverWeek.activeStaffDelta}
                              </p>
                            </div>
                            <div className="rounded-md border p-3">
                              <p className="text-xs text-muted-foreground">Reorder Signals Delta</p>
                              <p className={`font-semibold ${smartReport.weekOverWeek.reorderDelta <= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                                {smartReport.weekOverWeek.reorderDelta >= 0 ? '+' : ''}{smartReport.weekOverWeek.reorderDelta}
                              </p>
                            </div>
                          </CardContent>
                        </Card>
                      )}

                      <div className="grid xl:grid-cols-2 gap-4">
                        <Card className="border">
                          <CardHeader className="pb-2 pt-4 px-5">
                            <CardTitle className="text-sm font-semibold">Top Staff Performance</CardTitle>
                            <p className="text-xs text-muted-foreground">Ranked by actions, chemical breadth, and usage impact</p>
                          </CardHeader>
                          <CardContent className="p-0">
                            <div className="overflow-x-auto">
                              <table className="w-full text-sm">
                                <thead>
                                  <tr className="border-b bg-muted/40">
                                    <th className="p-3 text-left text-xs text-muted-foreground">Staff</th>
                                    <th className="p-3 text-right text-xs text-muted-foreground">Score</th>
                                    <th className="p-3 text-right text-xs text-muted-foreground">Actions</th>
                                    <th className="p-3 text-right text-xs text-muted-foreground">Qty Used</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {smartReport.staffPerformance.slice(0, 8).map((row) => (
                                    <tr key={row.userId} className="border-b hover:bg-muted/30 transition-colors">
                                      <td className="p-3">
                                        <div className="font-medium text-sm">{row.name}</div>
                                        <div className="text-xs text-muted-foreground">{row.department} • {row.locationName}</div>
                                      </td>
                                      <td className="p-3 text-right font-semibold">{row.performanceScore}</td>
                                      <td className="p-3 text-right font-mono">{row.issuedActions + row.receivedActions}</td>
                                      <td className="p-3 text-right font-mono">{row.quantityUsed.toLocaleString()}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </CardContent>
                        </Card>

                        <Card className="border">
                          <CardHeader className="pb-2 pt-4 px-5">
                            <CardTitle className="text-sm font-semibold">Chemical Usage Intelligence</CardTitle>
                            <p className="text-xs text-muted-foreground">Trend and demand pressure by chemical</p>
                          </CardHeader>
                          <CardContent className="p-0">
                            <div className="overflow-x-auto">
                              <table className="w-full text-sm">
                                <thead>
                                  <tr className="border-b bg-muted/40">
                                    <th className="p-3 text-left text-xs text-muted-foreground">Chemical</th>
                                    <th className="p-3 text-right text-xs text-muted-foreground">Usage</th>
                                    <th className="p-3 text-right text-xs text-muted-foreground">Trend</th>
                                    <th className="p-3 text-right text-xs text-muted-foreground">Staff</th>
                                  </tr>
                                </thead>
                                <tbody>
                                  {smartReport.chemicalUsage.slice(0, 8).map((row) => (
                                    <tr key={row.chemicalId} className="border-b hover:bg-muted/30 transition-colors">
                                      <td className="p-3">
                                        <div className="font-medium text-sm">{row.chemicalName}</div>
                                        <div className="text-xs text-muted-foreground">Avg/week: {row.avgWeeklyUsage.toLocaleString()} {row.unit}</div>
                                      </td>
                                      <td className="p-3 text-right font-mono">{row.quantityUsed.toLocaleString()} {row.unit}</td>
                                      <td className={`p-3 text-right font-semibold ${row.trendPercent >= 0 ? 'text-amber-600' : 'text-emerald-600'}`}>
                                        {row.trendPercent >= 0 ? '+' : ''}{row.trendPercent}%
                                      </td>
                                      <td className="p-3 text-right font-mono">{row.activeStaff}</td>
                                    </tr>
                                  ))}
                                </tbody>
                              </table>
                            </div>
                          </CardContent>
                        </Card>
                      </div>

                      <Card className="border">
                        <CardHeader className="pb-2 pt-4 px-5">
                          <CardTitle className="text-sm font-semibold">Reorder and Stock Risk Signals</CardTitle>
                          <p className="text-xs text-muted-foreground">Priority chemicals to request based on stock cover and usage velocity</p>
                        </CardHeader>
                        <CardContent className="p-0">
                          <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                              <thead>
                                <tr className="border-b bg-muted/40">
                                  <th className="p-3 text-left text-xs text-muted-foreground">Chemical / Location</th>
                                  <th className="p-3 text-right text-xs text-muted-foreground">Available</th>
                                  <th className="p-3 text-right text-xs text-muted-foreground">Min</th>
                                  <th className="p-3 text-right text-xs text-muted-foreground">Cover</th>
                                  <th className="p-3 text-right text-xs text-muted-foreground">Suggested Request</th>
                                  <th className="p-3 text-right text-xs text-muted-foreground">Action</th>
                                  <th className="p-3 text-left text-xs text-muted-foreground">Status</th>
                                </tr>
                              </thead>
                              <tbody>
                                {smartReport.stockSignals.slice(0, 10).map((row, idx) => (
                                  <tr key={`${row.chemicalId}-${row.locationId}-${idx}`} className="border-b hover:bg-muted/30 transition-colors">
                                    <td className="p-3">
                                      <div className="font-medium text-sm">{row.chemicalName}</div>
                                      <div className="text-xs text-muted-foreground">{row.locationName}</div>
                                    </td>
                                    <td className="p-3 text-right font-mono">{row.available.toLocaleString()} {row.unit}</td>
                                    <td className="p-3 text-right font-mono">{row.minimum.toLocaleString()} {row.unit}</td>
                                    <td className="p-3 text-right font-mono">{row.weeksOfCover == null ? '-' : `${row.weeksOfCover} wk`}</td>
                                    <td className="p-3 text-right font-mono">{row.recommendedRequestQty.toLocaleString()} {row.unit}</td>
                                    <td className="p-3 text-right">
                                      <Button
                                        size="sm"
                                        variant="outline"
                                        className="h-8"
                                        disabled={row.recommendedRequestQty <= 0 || requestingKey === `${row.chemicalId}-${row.locationId}`}
                                        onClick={() => handleGenerateRequestFromSignal(row)}
                                      >
                                        {requestingKey === `${row.chemicalId}-${row.locationId}` ? 'Generating...' : 'Generate Request'}
                                      </Button>
                                    </td>
                                    <td className="p-3">
                                      <Badge
                                        variant="outline"
                                        className={
                                          row.status === 'critical'
                                            ? 'border-red-300 text-red-700 bg-red-50'
                                            : row.status === 'warning'
                                              ? 'border-amber-300 text-amber-700 bg-amber-50'
                                              : 'border-emerald-300 text-emerald-700 bg-emerald-50'
                                        }
                                      >
                                        {row.status}
                                      </Badge>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </CardContent>
                      </Card>

                      <Card className="border">
                        <CardHeader className="pb-2 pt-4 px-5">
                          <CardTitle className="text-sm font-semibold">Weekly Snapshot History</CardTitle>
                          <p className="text-xs text-muted-foreground">Auto-captured report snapshots for week-over-week comparison</p>
                        </CardHeader>
                        <CardContent className="p-0">
                          <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                              <thead>
                                <tr className="border-b bg-muted/40">
                                  <th className="p-3 text-left text-xs text-muted-foreground">Week</th>
                                  <th className="p-3 text-right text-xs text-muted-foreground">Usage Qty</th>
                                  <th className="p-3 text-right text-xs text-muted-foreground">Usage Value</th>
                                  <th className="p-3 text-right text-xs text-muted-foreground">Active Staff</th>
                                  <th className="p-3 text-right text-xs text-muted-foreground">Reorders</th>
                                </tr>
                              </thead>
                              <tbody>
                                {(smartReport.snapshots || []).length === 0 && (
                                  <tr>
                                    <td colSpan={5} className="p-6 text-center text-sm text-muted-foreground">No snapshots available yet.</td>
                                  </tr>
                                )}
                                {(smartReport.snapshots || []).map((snap, index) => (
                                  <tr key={`${snap.weekStart}-${index}`} className="border-b hover:bg-muted/30 transition-colors">
                                    <td className="p-3">{snap.weekStart} to {snap.weekEnd}</td>
                                    <td className="p-3 text-right font-mono">{Number(snap.kpis.totalUsageQty || 0).toLocaleString()}</td>
                                    <td className="p-3 text-right font-mono">{fmtCurrency(Number(snap.kpis.totalUsageValue || 0))}</td>
                                    <td className="p-3 text-right font-mono">{Number(snap.kpis.activeStaff || 0)}</td>
                                    <td className="p-3 text-right font-mono">{Number(snap.kpis.reorderDueCount || 0)}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        </CardContent>
                      </Card>

                      <Card className="border">
                        <CardHeader className="pb-2 pt-4 px-5">
                          <CardTitle className="text-sm font-semibold">Smart Recommendations</CardTitle>
                          <p className="text-xs text-muted-foreground">Actionable guidance for weekly planning and request timing</p>
                        </CardHeader>
                        <CardContent className="space-y-2">
                          {smartReport.recommendations.length === 0 && (
                            <div className="rounded-md border p-3 text-sm text-muted-foreground">No urgent recommendations for this period.</div>
                          )}
                          {smartReport.recommendations.map((item, idx) => (
                            <div key={`rec-${idx}`} className="rounded-md border p-3 bg-muted/20">
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-medium text-sm">{item.title}</p>
                                <Badge
                                  variant="outline"
                                  className={
                                    item.priority === 'high'
                                      ? 'border-red-300 text-red-700 bg-red-50'
                                      : item.priority === 'medium'
                                        ? 'border-amber-300 text-amber-700 bg-amber-50'
                                        : 'border-blue-300 text-blue-700 bg-blue-50'
                                  }
                                >
                                  {item.priority}
                                </Badge>
                              </div>
                              <p className="text-xs text-muted-foreground mt-1">{item.reason}</p>
                              <p className="text-sm mt-1">{item.action}</p>
                            </div>
                          ))}
                        </CardContent>
                      </Card>
                    </>
                  )}
                </div>
              ) : (
              <>
              <div className="overflow-x-auto rounded-md border">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b bg-muted/40">
                      {(reportColumns[reportType] || []).map(column => (
                        <th
                          key={column.key}
                          className={`p-3 text-xs font-medium text-muted-foreground ${column.align === 'right' ? 'text-right' : 'text-left'}`}
                        >
                          <button
                            type="button"
                            onClick={() => handleReportSort(column.key)}
                            className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
                          >
                            {column.label}
                            <ArrowUpDown className="h-3.5 w-3.5" />
                          </button>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredAndSortedReportRows.length === 0 && (
                      <tr>
                        <td colSpan={(reportColumns[reportType] || []).length} className="p-10 text-center text-sm text-muted-foreground">
                          No report rows match your filters.
                        </td>
                      </tr>
                    )}
                    {reportRowsPagination.paginatedItems.map((row, idx) => (
                      <tr key={`${reportType}-${idx}`} className="border-b hover:bg-muted/30 transition-colors">
                        {(reportColumns[reportType] || []).map(column => (
                          <td
                            key={column.key}
                            className={`p-3 ${column.align === 'right' ? 'text-right font-mono' : ''}`}
                          >
                            {column.format === 'currency'
                              ? fmtCurrency(Number(row[column.key] || 0))
                              : String(row[column.key] ?? '-')}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {filteredAndSortedReportRows.length > 0 && (
                <div className="px-5 pb-4">
                  <PaginationControls
                    currentPage={reportRowsPagination.currentPage}
                    pageSize={reportRowsPagination.pageSize}
                    totalItems={reportRowsPagination.totalItems}
                    totalPages={reportRowsPagination.totalPages}
                    startIndex={reportRowsPagination.startIndex}
                    endIndex={reportRowsPagination.endIndex}
                    onPageChange={reportRowsPagination.setCurrentPage}
                    onPageSizeChange={reportRowsPagination.setPageSize}
                    pageSizeOptions={[10, 20, 50, 100]}
                    itemLabel="report rows"
                  />
                </div>
              )}
              </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      {/* ══ STOCK REPORTS TAB ══════════════════════════════════════════════ */}
      {activeView === 'stock-reports' && (
        <StockReportsTab currentUser={currentUser} />
      )}

      {/* Print styles */}
      <style jsx global>{`
        @media print {
          body > *:not(#__next) { visibility: hidden; }
          .print\\:hidden { display: none !important; }
        }
      `}</style>
    </div>
  )
}

export default AnalyticsDashboard
