"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { useToast } from "@/hooks/use-toast"
import { 
  FileText, 
  Download, 
  Search,
  Calendar,
  TrendingUp,
  BarChart3,
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2,
  FlaskConical,
  Building2,
  User,
  Printer,
  Filter
} from "lucide-react"
import { format, startOfMonth, endOfMonth, subMonths } from "date-fns"
import { jsPDF } from "jspdf"
import autoTable from "jspdf-autotable"
import { addQCCLogoToPDF } from '@/lib/pdf-generator'

interface PreparationRateReport {
  id: number
  inspection_id: string
  inspection_request_number: string
  inspection_date: string
  batch_number: string
  chemical_name: string
  preparation_rate: number
  rate_unit: string
  concentration_percentage: number
  dilution_ratio: string
  recommended_volume_per_hectare: number
  application_method: string
  research_staff_name: string
  research_staff_email: string
  storekeeper_name: string
  consultation_date: string
  storekeeper_confirmation: boolean
  confirmed_at: string
  status: string
  remarks: string
  research_notes: string
  created_at: string
  location_name: string
}

interface ChemicalSummary {
  chemical_name: string
  total_rates: number
  avg_rate: number
  confirmed_count: number
  pending_count: number
}

interface StaffSummary {
  staff_name: string
  total_submitted: number
  confirmed: number
  pending: number
  rejection_rate: number
}

interface PreparationRateExecutiveReportProps {
  user: {
    id: number
    full_name: string
    user_roles: { name: string }
  }
}

export function PreparationRateExecutiveReport({ user }: PreparationRateExecutiveReportProps) {
  const [reports, setReports] = useState<PreparationRateReport[]>([])
  const [chemicalSummary, setChemicalSummary] = useState<ChemicalSummary[]>([])
  const [staffSummary, setStaffSummary] = useState<StaffSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState("")
  const [dateFilter, setDateFilter] = useState("all")
  const [statusFilter, setStatusFilter] = useState("all")
  const [activeTab, setActiveTab] = useState("overview")
  const { toast } = useToast()
  const supabase = createClient()

  // Stats
  const [stats, setStats] = useState({
    totalRates: 0,
    confirmedRates: 0,
    pendingRates: 0,
    avgPreparationRate: 0,
    totalInspections: 0,
    uniqueChemicals: 0
  })

  useEffect(() => {
    loadReports()
  }, [dateFilter, statusFilter])

  const loadReports = async () => {
    setLoading(true)
    try {
      let query = supabase
        .from("preparation_rates_executive_report")
        .select("*")
        .order("created_at", { ascending: false })

      // Apply date filter
      if (dateFilter !== "all") {
        const now = new Date()
        let startDate: Date
        
        switch (dateFilter) {
          case "this_month":
            startDate = startOfMonth(now)
            break
          case "last_month":
            startDate = startOfMonth(subMonths(now, 1))
            query = query.lte("created_at", endOfMonth(subMonths(now, 1)).toISOString())
            break
          case "last_3_months":
            startDate = startOfMonth(subMonths(now, 3))
            break
          case "last_6_months":
            startDate = startOfMonth(subMonths(now, 6))
            break
          default:
            startDate = new Date(0)
        }
        
        query = query.gte("created_at", startDate.toISOString())
      }

      // Apply status filter
      if (statusFilter !== "all") {
        if (statusFilter === "confirmed") {
          query = query.eq("storekeeper_confirmation", true)
        } else if (statusFilter === "pending") {
          query = query.eq("storekeeper_confirmation", false)
        }
      }

      const { data, error } = await query

      if (error) throw error
      
      setReports(data || [])
      calculateStats(data || [])
      calculateChemicalSummary(data || [])
      calculateStaffSummary(data || [])
    } catch (error) {
      console.error("Error loading reports:", error)
      toast({
        title: "Error",
        description: "Failed to load executive reports",
        variant: "destructive"
      })
    } finally {
      setLoading(false)
    }
  }

  const calculateStats = (data: PreparationRateReport[]) => {
    const confirmed = data.filter(r => r.storekeeper_confirmation).length
    const pending = data.filter(r => !r.storekeeper_confirmation).length
    const avgRate = data.length > 0 
      ? data.reduce((sum, r) => sum + (r.preparation_rate || 0), 0) / data.length 
      : 0
    const uniqueInspections = new Set(data.map(r => r.inspection_id)).size
    const uniqueChemicals = new Set(data.map(r => r.chemical_name)).size

    setStats({
      totalRates: data.length,
      confirmedRates: confirmed,
      pendingRates: pending,
      avgPreparationRate: Math.round(avgRate * 100) / 100,
      totalInspections: uniqueInspections,
      uniqueChemicals: uniqueChemicals
    })
  }

  const calculateChemicalSummary = (data: PreparationRateReport[]) => {
    const chemicalMap = new Map<string, { rates: number[], confirmed: number, pending: number }>()
    
    data.forEach(r => {
      const existing = chemicalMap.get(r.chemical_name) || { rates: [], confirmed: 0, pending: 0 }
      existing.rates.push(r.preparation_rate)
      if (r.storekeeper_confirmation) {
        existing.confirmed++
      } else {
        existing.pending++
      }
      chemicalMap.set(r.chemical_name, existing)
    })

    const summary: ChemicalSummary[] = []
    chemicalMap.forEach((value, key) => {
      summary.push({
        chemical_name: key,
        total_rates: value.rates.length,
        avg_rate: value.rates.reduce((a, b) => a + b, 0) / value.rates.length,
        confirmed_count: value.confirmed,
        pending_count: value.pending
      })
    })

    setChemicalSummary(summary.sort((a, b) => b.total_rates - a.total_rates))
  }

  const calculateStaffSummary = (data: PreparationRateReport[]) => {
    const staffMap = new Map<string, { confirmed: number, pending: number, rejected: number }>()
    
    data.forEach(r => {
      const existing = staffMap.get(r.research_staff_name) || { confirmed: 0, pending: 0, rejected: 0 }
      if (r.storekeeper_confirmation) {
        existing.confirmed++
      } else if (r.status === "rejected") {
        existing.rejected++
      } else {
        existing.pending++
      }
      staffMap.set(r.research_staff_name, existing)
    })

    const summary: StaffSummary[] = []
    staffMap.forEach((value, key) => {
      const total = value.confirmed + value.pending + value.rejected
      summary.push({
        staff_name: key,
        total_submitted: total,
        confirmed: value.confirmed,
        pending: value.pending,
        rejection_rate: total > 0 ? Math.round((value.rejected / total) * 100) : 0
      })
    })

    setStaffSummary(summary.sort((a, b) => b.total_submitted - a.total_submitted))
  }

  const exportToPDF = () => {
    const doc = new jsPDF()
    const pageWidth = doc.internal.pageSize.getWidth()
    const brandedStartY = addQCCLogoToPDF(doc as any, 12, 18, pageWidth)
    
    // Header
    doc.setFontSize(16)
    doc.setFont("helvetica", "bold")
    doc.text("QUALITY CONTROL COMPANY LTD", pageWidth / 2, brandedStartY + 2, { align: "center" })
    doc.setFontSize(12)
    doc.text("(COCOBOD)", pageWidth / 2, brandedStartY + 9, { align: "center" })
    doc.setFontSize(14)
    doc.text("PREPARATION RATE EXECUTIVE REPORT", pageWidth / 2, brandedStartY + 19, { align: "center" })
    
    // Date
    doc.setFontSize(10)
    doc.setFont("helvetica", "normal")
    doc.text(`Report Generated: ${format(new Date(), "PPP")}`, 14, brandedStartY + 29)
    doc.text(`Period: ${dateFilter === "all" ? "All Time" : dateFilter.replace("_", " ")}`, 14, brandedStartY + 35)

    // Summary Stats
    doc.setFontSize(12)
    doc.setFont("helvetica", "bold")
    doc.text("SUMMARY", 14, brandedStartY + 45)
    
    doc.setFontSize(10)
    doc.setFont("helvetica", "normal")
    const summaryData = [
      ["Total Rates Provided", stats.totalRates.toString()],
      ["Confirmed by Storekeeper", stats.confirmedRates.toString()],
      ["Pending Confirmation", stats.pendingRates.toString()],
      ["Average Preparation Rate", `${stats.avgPreparationRate}`],
      ["Total Inspections", stats.totalInspections.toString()],
      ["Unique Chemicals", stats.uniqueChemicals.toString()]
    ]

    autoTable(doc, {
      startY: brandedStartY + 49,
      head: [["Metric", "Value"]],
      body: summaryData,
      theme: "grid",
      headStyles: { fillColor: [59, 130, 246] },
      margin: { left: 14, right: 14 }
    })

    // Chemical Summary
    const chemY = (doc as any).lastAutoTable.finalY + 10
    doc.setFontSize(12)
    doc.setFont("helvetica", "bold")
    doc.text("CHEMICAL SUMMARY", 14, chemY)

    const chemData = chemicalSummary.slice(0, 10).map(c => [
      c.chemical_name,
      c.total_rates.toString(),
      c.avg_rate.toFixed(2),
      c.confirmed_count.toString(),
      c.pending_count.toString()
    ])

    autoTable(doc, {
      startY: chemY + 4,
      head: [["Chemical", "Total Rates", "Avg Rate", "Confirmed", "Pending"]],
      body: chemData,
      theme: "grid",
      headStyles: { fillColor: [59, 130, 246] },
      margin: { left: 14, right: 14 }
    })

    // Staff Summary
    const staffY = (doc as any).lastAutoTable.finalY + 10
    doc.setFontSize(12)
    doc.setFont("helvetica", "bold")
    doc.text("RESEARCH STAFF PERFORMANCE", 14, staffY)

    const staffData = staffSummary.map(s => [
      s.staff_name,
      s.total_submitted.toString(),
      s.confirmed.toString(),
      s.pending.toString(),
      `${s.rejection_rate}%`
    ])

    autoTable(doc, {
      startY: staffY + 4,
      head: [["Staff Name", "Total Submitted", "Confirmed", "Pending", "Rejection Rate"]],
      body: staffData,
      theme: "grid",
      headStyles: { fillColor: [59, 130, 246] },
      margin: { left: 14, right: 14 }
    })

    // Footer
    const pageCount = doc.internal.pages.length - 1
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i)
      doc.setFontSize(8)
      doc.text(
        `Page ${i} of ${pageCount} - CHEMSTORE Executive Report`,
        pageWidth / 2,
        doc.internal.pageSize.getHeight() - 10,
        { align: "center" }
      )
    }

    doc.save(`preparation-rate-executive-report-${format(new Date(), "yyyy-MM-dd")}.pdf`)
    
    toast({
      title: "Report Exported",
      description: "Executive report has been downloaded as PDF"
    })
  }

  const exportToCSV = () => {
    const headers = [
      "Inspection Number",
      "Chemical",
      "Batch Number",
      "Preparation Rate",
      "Unit",
      "Concentration %",
      "Dilution Ratio",
      "Volume/Ha",
      "Method",
      "Research Staff",
      "Storekeeper",
      "Consultation Date",
      "Status",
      "Location"
    ]

    const rows = reports.map(r => [
      r.inspection_request_number || "",
      r.chemical_name || "",
      r.batch_number || "",
      r.preparation_rate?.toString() || "",
      r.rate_unit || "",
      r.concentration_percentage?.toString() || "",
      r.dilution_ratio || "",
      r.recommended_volume_per_hectare?.toString() || "",
      r.application_method || "",
      r.research_staff_name || "",
      r.storekeeper_name || "",
      r.consultation_date ? format(new Date(r.consultation_date), "yyyy-MM-dd") : "",
      r.storekeeper_confirmation ? "Confirmed" : "Pending",
      r.location_name || ""
    ])

    const csvContent = [
      headers.join(","),
      ...rows.map(row => row.map(cell => `"${cell}"`).join(","))
    ].join("\n")

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" })
    const link = document.createElement("a")
    link.href = URL.createObjectURL(blob)
    link.download = `preparation-rates-${format(new Date(), "yyyy-MM-dd")}.csv`
    link.click()

    toast({
      title: "Data Exported",
      description: "Preparation rates exported to CSV"
    })
  }

  const filteredReports = reports.filter(r =>
    r.chemical_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.batch_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.research_staff_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    r.inspection_request_number?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Preparation Rate Executive Report</h1>
          <p className="text-muted-foreground">
            Comprehensive overview of Research Department preparation rates during batch inspections
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={exportToCSV}>
            <Download className="h-4 w-4 mr-2" />
            Export CSV
          </Button>
          <Button onClick={exportToPDF}>
            <Printer className="h-4 w-4 mr-2" />
            Export PDF
          </Button>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <Filter className="h-4 w-4 text-muted-foreground" />
              <span className="text-sm font-medium">Filters:</span>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="date-filter" className="text-sm">Period:</Label>
              <Select value={dateFilter} onValueChange={setDateFilter}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Time</SelectItem>
                  <SelectItem value="this_month">This Month</SelectItem>
                  <SelectItem value="last_month">Last Month</SelectItem>
                  <SelectItem value="last_3_months">Last 3 Months</SelectItem>
                  <SelectItem value="last_6_months">Last 6 Months</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="status-filter" className="text-sm">Status:</Label>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="confirmed">Confirmed</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex-1" />
            <div className="relative w-64">
              <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-8"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-6">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Total Rates</CardTitle>
            <BarChart3 className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalRates}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Confirmed</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{stats.confirmedRates}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pending</CardTitle>
            <Clock className="h-4 w-4 text-yellow-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-600">{stats.pendingRates}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Avg Rate</CardTitle>
            <TrendingUp className="h-4 w-4 text-blue-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.avgPreparationRate}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Inspections</CardTitle>
            <FileText className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.totalInspections}</div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Chemicals</CardTitle>
            <FlaskConical className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.uniqueChemicals}</div>
          </CardContent>
        </Card>
      </div>

      {/* Tabs */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="overview">Overview</TabsTrigger>
          <TabsTrigger value="by-chemical">By Chemical</TabsTrigger>
          <TabsTrigger value="by-staff">By Staff</TabsTrigger>
          <TabsTrigger value="detailed">Detailed Data</TabsTrigger>
        </TabsList>

        {/* Overview Tab */}
        <TabsContent value="overview" className="mt-4">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Top Chemicals by Rate Count</CardTitle>
                <CardDescription>Most frequently rated chemicals</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {chemicalSummary.slice(0, 8).map((chem, index) => (
                    <div key={chem.chemical_name} className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-medium text-muted-foreground w-6">{index + 1}.</span>
                        <span className="text-sm">{chem.chemical_name}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{chem.total_rates} rates</Badge>
                        <Badge className="bg-green-100 text-green-800">{chem.confirmed_count} confirmed</Badge>
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Research Staff Performance</CardTitle>
                <CardDescription>Staff contribution summary</CardDescription>
              </CardHeader>
              <CardContent>
                <div className="space-y-3">
                  {staffSummary.slice(0, 8).map((staff, index) => (
                    <div key={staff.staff_name} className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <span className="text-sm font-medium text-muted-foreground w-6">{index + 1}.</span>
                        <span className="text-sm">{staff.staff_name}</span>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant="outline">{staff.total_submitted}</Badge>
                        <Badge className="bg-green-100 text-green-800">{staff.confirmed}</Badge>
                        {staff.pending > 0 && (
                          <Badge className="bg-yellow-100 text-yellow-800">{staff.pending}</Badge>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        </TabsContent>

        {/* By Chemical Tab */}
        <TabsContent value="by-chemical" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Preparation Rates by Chemical</CardTitle>
              <CardDescription>Complete breakdown of rates per chemical</CardDescription>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[500px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Chemical Name</TableHead>
                      <TableHead className="text-right">Total Rates</TableHead>
                      <TableHead className="text-right">Avg Rate</TableHead>
                      <TableHead className="text-right">Confirmed</TableHead>
                      <TableHead className="text-right">Pending</TableHead>
                      <TableHead className="text-right">Confirmation %</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {chemicalSummary.map((chem) => (
                      <TableRow key={chem.chemical_name}>
                        <TableCell className="font-medium">{chem.chemical_name}</TableCell>
                        <TableCell className="text-right">{chem.total_rates}</TableCell>
                        <TableCell className="text-right">{chem.avg_rate.toFixed(2)}</TableCell>
                        <TableCell className="text-right text-green-600">{chem.confirmed_count}</TableCell>
                        <TableCell className="text-right text-yellow-600">{chem.pending_count}</TableCell>
                        <TableCell className="text-right">
                          {chem.total_rates > 0 
                            ? `${Math.round((chem.confirmed_count / chem.total_rates) * 100)}%`
                            : "0%"
                          }
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* By Staff Tab */}
        <TabsContent value="by-staff" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Research Staff Performance</CardTitle>
              <CardDescription>Detailed staff contribution metrics</CardDescription>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[500px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Staff Name</TableHead>
                      <TableHead className="text-right">Total Submitted</TableHead>
                      <TableHead className="text-right">Confirmed</TableHead>
                      <TableHead className="text-right">Pending</TableHead>
                      <TableHead className="text-right">Confirmation Rate</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {staffSummary.map((staff) => (
                      <TableRow key={staff.staff_name}>
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-2">
                            <User className="h-4 w-4 text-muted-foreground" />
                            {staff.staff_name}
                          </div>
                        </TableCell>
                        <TableCell className="text-right">{staff.total_submitted}</TableCell>
                        <TableCell className="text-right text-green-600">{staff.confirmed}</TableCell>
                        <TableCell className="text-right text-yellow-600">{staff.pending}</TableCell>
                        <TableCell className="text-right">
                          {staff.total_submitted > 0 
                            ? `${Math.round((staff.confirmed / staff.total_submitted) * 100)}%`
                            : "0%"
                          }
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Detailed Data Tab */}
        <TabsContent value="detailed" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Detailed Preparation Rates</CardTitle>
              <CardDescription>Complete list of all preparation rate submissions</CardDescription>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[500px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Inspection</TableHead>
                      <TableHead>Chemical</TableHead>
                      <TableHead>Batch</TableHead>
                      <TableHead>Rate</TableHead>
                      <TableHead>Conc. %</TableHead>
                      <TableHead>Method</TableHead>
                      <TableHead>Research Staff</TableHead>
                      <TableHead>Storekeeper</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredReports.map((report) => (
                      <TableRow key={report.id}>
                        <TableCell className="font-medium">
                          {report.inspection_request_number || "N/A"}
                        </TableCell>
                        <TableCell>{report.chemical_name}</TableCell>
                        <TableCell>{report.batch_number || "-"}</TableCell>
                        <TableCell>
                          {report.preparation_rate} {report.rate_unit}
                        </TableCell>
                        <TableCell>
                          {report.concentration_percentage ? `${report.concentration_percentage}%` : "-"}
                        </TableCell>
                        <TableCell>{report.application_method || "-"}</TableCell>
                        <TableCell>{report.research_staff_name || "-"}</TableCell>
                        <TableCell>{report.storekeeper_name || "-"}</TableCell>
                        <TableCell>
                          {report.consultation_date 
                            ? format(new Date(report.consultation_date), "PP") 
                            : "-"
                          }
                        </TableCell>
                        <TableCell>
                          {report.storekeeper_confirmation ? (
                            <Badge className="bg-green-100 text-green-800">Confirmed</Badge>
                          ) : (
                            <Badge className="bg-yellow-100 text-yellow-800">Pending</Badge>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
