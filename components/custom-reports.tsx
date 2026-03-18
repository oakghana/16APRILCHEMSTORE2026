"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Download, FileText, BarChart3 } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/lib/auth"
import { toast } from "sonner"
import { formatCurrency } from "@/lib/utils/currency"
import { exportToCSV, exportToExcel, fetchAllRecords } from "@/lib/export-utils"

interface ReportData {
  [key: string]: any
}

export function CustomReports() {
  const { user } = useAuth()
  const [reportType, setReportType] = useState("stock_levels")
  const [dateFrom, setDateFrom] = useState("")
  const [dateTo, setDateTo] = useState("")
  const [location, setLocation] = useState("all")
  const [chemical, setChemical] = useState("all")
  const [reportData, setReportData] = useState<ReportData[]>([])
  const [loading, setLoading] = useState(false)
  const [locations, setLocations] = useState<any[]>([])
  const [chemicals, setChemicals] = useState<any[]>([])

  useEffect(() => {
    loadDropdownData()
  }, [])

  const loadDropdownData = async () => {
    try {
      const supabase = createClient()

      const [locationsData, chemicalsData] = await Promise.all([
        supabase.from("qcc_locations").select("id, name").eq("active", true),
        supabase.from("chemicals").select("id, name").eq("active", true),
      ])

      setLocations(locationsData.data || [])
      setChemicals(chemicalsData.data || [])
    } catch (error) {
      console.error("Error loading dropdown data:", error)
    }
  }

  const generateReport = async () => {
    if (!reportType) {
      toast.error("Please select a report type")
      return
    }

    setLoading(true)
    try {
      const supabase = createClient()
      let allRecords: any[] = []

      // Build filters array for fetchAllRecords
      const filters: any[] = []
      if (dateFrom) filters.push({ column: "issuance_date", value: dateFrom, operator: "gte" })
      if (dateTo) filters.push({ column: "issuance_date", value: dateTo, operator: "lte" })
      if (location !== "all") filters.push({ column: "location_id", value: location, operator: "eq" })
      if (chemical !== "all") filters.push({ column: "chemical_id", value: chemical, operator: "eq" })

      switch (reportType) {
        case "stock_levels":
          // Fetch all chemical stock records
          allRecords = await fetchAllRecords(supabase, "chemical_stock", "*", 1000, [
            ...(location !== "all" ? [{ column: "location_id", value: location }] : []),
            ...(chemical !== "all" ? [{ column: "chemical_id", value: chemical }] : []),
          ])

          const data = allRecords
            .map((item) => ({
              chemical: item.chemicals?.name || "Unknown",
              location: item.qcc_locations?.name || "Unknown",
              current_stock: item.current_stock,
              minimum_stock: item.minimum_stock,
              maximum_stock: item.maximum_stock,
              unit_price: item.unit_price,
              status:
                item.current_stock <= item.minimum_stock
                  ? "Low Stock"
                  : item.current_stock >= item.maximum_stock
                    ? "Overstocked"
                    : "Normal",
            }))
            .sort((a, b) => a.chemical.localeCompare(b.chemical))

          setReportData(data)
          toast.success(`Report generated successfully - ${data.length} records loaded`)
          break

        case "issuance_summary":
          // Fetch all issuance records
          allRecords = await fetchAllRecords(supabase, "chemical_issuances", "*", 1000, filters)

          // Get related data for issuances
          const [chemicalsData, locationsData, usersData] = await Promise.all([
            supabase.from("chemicals").select("id, name"),
            supabase.from("qcc_locations").select("id, name"),
            supabase.from("qcc_users").select("id, full_name"),
          ])

          const chemicalsMap = new Map(chemicalsData.data?.map((c) => [c.id, c]) || [])
          const locationsMap = new Map(locationsData.data?.map((l) => [l.id, l]) || [])
          const usersMap = new Map(usersData.data?.map((u) => [u.id, u]) || [])

          const issuanceData = allRecords
            .map((item) => ({
              date: item.issuance_date,
              chemical: chemicalsMap.get(item.chemical_id)?.name || "Unknown",
              from_location: locationsMap.get(item.from_location_id)?.name || "Unknown",
              to_location: locationsMap.get(item.to_location_id)?.name || "Unknown",
              issued_to: usersMap.get(item.issued_to)?.full_name || "Unknown",
              quantity: item.number_of_units,
              total_cost: item.total_cost,
              requisition_number: item.requisition_number,
            }))
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

          setReportData(issuanceData)
          toast.success(`Report generated successfully - ${issuanceData.length} records loaded`)
          break

        case "receipt_summary":
          // Fetch all receipt records
          allRecords = await fetchAllRecords(supabase, "chemical_receipts", "*", 1000, filters)

          // Get related data for receipts
          const [chemicalsData2, locationsData2, suppliersData, usersData2] = await Promise.all([
            supabase.from("chemicals").select("id, name"),
            supabase.from("qcc_locations").select("id, name"),
            supabase.from("suppliers").select("id, name"),
            supabase.from("qcc_users").select("id, full_name"),
          ])

          const chemicalsMap2 = new Map(chemicalsData2.data?.map((c) => [c.id, c]) || [])
          const locationsMap2 = new Map(locationsData2.data?.map((l) => [l.id, l]) || [])
          const suppliersMap = new Map(suppliersData.data?.map((s) => [s.id, s]) || [])
          const usersMap2 = new Map(usersData2.data?.map((u) => [u.id, u]) || [])

          const receiptData = allRecords
            .map((item) => ({
              siv_number: item.siv_number,
              date: item.receipt_date,
              chemical: chemicalsMap2.get(item.chemical_id)?.name || "Unknown",
              supplier: suppliersMap.get(item.supplier_id)?.name || "Unknown",
              location: locationsMap2.get(item.location_id)?.name || "Unknown",
              batch_number: item.batch_number,
              quantity: item.number_of_units,
              unit_price: item.unit_price,
              total_cost: item.total_cost,
              received_by: usersMap2.get(item.received_by)?.full_name || "Unknown",
              expiry_date: item.expiry_date,
            }))
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

          setReportData(receiptData)
          toast.success(`Report generated successfully - ${receiptData.length} records loaded`)
          break

        case "usage_summary":
          // Fetch all usage records
          allRecords = await fetchAllRecords(supabase, "chemical_usage", "*", 1000)

          // Get related data
          const [issuancesData, chemicalsData3, usersData3] = await Promise.all([
            supabase.from("chemical_issuances").select("id, chemical_id"),
            supabase.from("chemicals").select("id, name"),
            supabase.from("qcc_users").select("id, full_name"),
          ])

          const issuancesMap = new Map(issuancesData.data?.map((i) => [i.id, i]) || [])
          const chemicalsMap3 = new Map(chemicalsData3.data?.map((c) => [c.id, c]) || [])
          const usersMap3 = new Map(usersData3.data?.map((u) => [u.id, u]) || [])

          const usageData = allRecords
            .map((item) => {
              const issuance = issuancesMap.get(item.issuance_id)
              const chemical = chemicalsMap3.get(issuance?.chemical_id)
              return {
                date: item.usage_date,
                chemical: chemical?.name || "Unknown",
                staff: usersMap3.get(item.staff_id)?.full_name || "Unknown",
                area_treated: item.area_treated,
                volume_used: item.volume_used,
                effectiveness_rating: item.effectiveness_rating,
                notes: item.notes,
              }
            })
            .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())

          setReportData(usageData)
          toast.success(`Report generated successfully - ${usageData.length} records loaded`)
          break

        default:
          setReportData([])
      }

      console.log(`[v0] Report generated with ${allRecords.length} records`)
    } catch (error) {
      console.error("Error generating report:", error)
      toast.error("Failed to generate report")
    } finally {
      setLoading(false)
    }
  }
            receiptData?.map((item) => ({
              date: item.receipt_date,
              chemical: chemicalsMap2.get(item.chemical_id)?.name || "Unknown",
              location: locationsMap2.get(item.location_id)?.name || "Unknown",
              supplier: suppliersMap.get(item.supplier_id)?.name || "Unknown",
              received_by: usersMap2.get(item.received_by)?.full_name || "Unknown",
              quantity: item.number_of_units,
              total_cost: item.total_cost,
              batch_number: item.batch_number,
              expiry_date: item.expiry_date,
            })) || []
          break

        case "usage_analytics":
          query = supabase.from("chemical_usage").select("*")

          if (dateFrom) query = query.gte("usage_date", dateFrom)
          if (dateTo) query = query.lte("usage_date", dateTo)

          const { data: usageData } = await query

          // Get related data for usage
          const [issuancesData, chemicalsData3, usersData3] = await Promise.all([
            supabase.from("chemical_issuances").select("id, chemical_id"),
            supabase.from("chemicals").select("id, name"),
            supabase.from("qcc_users").select("id, full_name"),
          ])

          const issuancesMap = new Map(issuancesData.data?.map((i) => [i.id, i]) || [])
          const chemicalsMap3 = new Map(chemicalsData3.data?.map((c) => [c.id, c]) || [])
          const usersMap3 = new Map(usersData3.data?.map((u) => [u.id, u]) || [])

          data =
            usageData?.map((item) => {
              const issuance = issuancesMap.get(item.issuance_id)
              const chemical = chemicalsMap3.get(issuance?.chemical_id)
              return {
                date: item.usage_date,
                chemical: chemical?.name || "Unknown",
                staff: usersMap3.get(item.staff_id)?.full_name || "Unknown",
                area_treated: item.area_treated,
                volume_used: item.volume_used,
                effectiveness_rating: item.effectiveness_rating,
                notes: item.notes,
              }
            }) || []
          break

        default:
          data = []
      }

      setReportData(data)
      toast.success("Report generated successfully")
    } catch (error) {
      console.error("Error generating report:", error)
      toast.error("Failed to generate report")
    } finally {
      setLoading(false)
    }
  }

  const exportReport = (format: 'csv' | 'excel') => {
    if (reportData.length === 0) {
      toast.error("No data to export. Generate a report first.")
      return
    }

    try {
      const headers = Object.keys(reportData[0])
      const timestamp = new Date().toISOString().split('T')[0]
      const filename = `${reportType}_report_${timestamp}`

      if (format === 'csv') {
        exportToCSV(reportData, headers, `${filename}.csv`)
      } else {
        exportToExcel(reportData, headers, `${filename}.xlsx`)
      }

      toast.success(`Exported ${reportData.length} records to ${format.toUpperCase()}`)
      console.log(`[v0] Exported ${reportData.length} records to ${format}`)
    } catch (error) {
      console.error("Error exporting report:", error)
      toast.error("Failed to export report")
    }
  }
    a.click()
    window.URL.revokeObjectURL(url)

    toast.success("Report exported successfully")
  }

  const getReportColumns = () => {
    if (reportData.length === 0) return []
    return Object.keys(reportData[0])
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5" />
            Custom Reports
          </CardTitle>
          <CardDescription>Generate and export custom reports for chemical management</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <Label htmlFor="reportType">Report Type</Label>
              <Select value={reportType} onValueChange={setReportType}>
                <SelectTrigger>
                  <SelectValue placeholder="Select report type" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="stock_levels">Stock Levels Report</SelectItem>
                  <SelectItem value="issuance_summary">Issuance Summary</SelectItem>
                  <SelectItem value="receipt_summary">Receipt Summary</SelectItem>
                  <SelectItem value="usage_analytics">Usage Analytics</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="dateFrom">Date From</Label>
              <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
            </div>

            <div>
              <Label htmlFor="dateTo">Date To</Label>
              <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
            </div>

            <div>
              <Label htmlFor="location">Location (Optional)</Label>
              <Select value={location} onValueChange={setLocation}>
                <SelectTrigger>
                  <SelectValue placeholder="All locations" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Locations</SelectItem>
                  {locations.map((loc) => (
                    <SelectItem key={loc.id} value={loc.id.toString()}>
                      {loc.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label htmlFor="chemical">Chemical (Optional)</Label>
              <Select value={chemical} onValueChange={setChemical}>
                <SelectTrigger>
                  <SelectValue placeholder="All chemicals" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Chemicals</SelectItem>
                  {chemicals.map((chem) => (
                    <SelectItem key={chem.id} value={chem.id.toString()}>
                      {chem.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex gap-2">
            <Button onClick={generateReport} disabled={loading}>
              <FileText className="h-4 w-4 mr-2" />
              {loading ? "Generating..." : "Generate Report"}
            </Button>

            {reportData.length > 0 && (
              <>
                <Button onClick={() => exportReport('csv')} variant="outline">
                  <Download className="h-4 w-4 mr-2" />
                  Export CSV ({reportData.length} records)
                </Button>
                <Button onClick={() => exportReport('excel')} variant="outline">
                  <Download className="h-4 w-4 mr-2" />
                  Export Excel ({reportData.length} records)
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>

      {reportData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Report Results</CardTitle>
            <CardDescription>{reportData.length} records found</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    {getReportColumns().map((column) => (
                      <TableHead key={column} className="capitalize">
                        {column.replace(/_/g, " ")}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reportData.map((row, index) => (
                    <TableRow key={index}>
                      {getReportColumns().map((column) => (
                        <TableCell key={column}>
                          {column === "total_cost" && row[column] != null
                            ? formatCurrency(row[column])
                            : row[column] ?? "-"}
                        </TableCell>
                      ))}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
