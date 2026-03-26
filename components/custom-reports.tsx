"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Download, FileText, BarChart3, Filter, X } from "lucide-react"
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
  const [staffUser, setStaffUser] = useState("all")
  const [districtLocation, setDistrictLocation] = useState("all")
  const [reportData, setReportData] = useState<ReportData[]>([])
  const [loading, setLoading] = useState(false)
  const [locations, setLocations] = useState<any[]>([])
  const [chemicals, setChemicals] = useState<any[]>([])
  const [staffMembers, setStaffMembers] = useState<any[]>([])
  const [userRole, setUserRole] = useState("")
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false)

  useEffect(() => {
    loadDropdownData()
    identifyUserRole()
  }, [user])

  const identifyUserRole = () => {
    if (user?.user_roles?.name) {
      setUserRole(user.user_roles.name)
      // Auto-show advanced filters for Regional/District Store Keepers
      if (user.user_roles.name.includes("Regional") || user.user_roles.name.includes("District")) {
        setShowAdvancedFilters(true)
      }
    }
  }

  const loadDropdownData = async () => {
    try {
      const supabase = createClient()

      const [locationsData, chemicalsData, staffData] = await Promise.all([
        supabase.from("qcc_locations").select("id, name").eq("active", true),
        supabase.from("chemicals").select("id, name").eq("active", true),
        supabase.from("qcc_users").select("id, full_name, user_roles(name), location_id").eq("active", true),
      ])

      setLocations(locationsData.data || [])
      setChemicals(chemicalsData.data || [])
      setStaffMembers(staffData.data || [])
    } catch (error) {
      console.error("Error loading dropdown data:", error)
    }
  }

  const getFilteredLocations = () => {
    // If user is Regional/District Store Keeper, only show their locations
    if (userRole?.includes("Regional") || userRole?.includes("District")) {
      return locations.filter(l => l.id === user?.location_id)
    }
    return locations
  }

  const getFilteredStaff = () => {
    // For Regional/District Store Keepers, show staff from their location
    if (userRole?.includes("Regional") || userRole?.includes("District")) {
      return staffMembers.filter(s => s.location_id === user?.location_id)
    }
    return staffMembers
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
      if (staffUser !== "all") filters.push({ column: "issued_to", value: staffUser, operator: "eq" })

      if (reportType === "stock_levels") {
        // Fetch chemical stock with proper joins for chemical and location names
        let stockQuery = supabase
          .from("chemical_stock")
          .select(`
            *,
            chemicals(id, name, measurement_unit),
            qcc_locations(id, name)
          `)
        
        // Apply role-based filtering
        if (userRole?.includes("Regional") || userRole?.includes("District")) {
          stockQuery = stockQuery.in("location_id", [user?.location_id])
        } else {
          if (location !== "all") {
            stockQuery = stockQuery.eq("location_id", location)
          }
        }
        
        if (chemical !== "all") {
          stockQuery = stockQuery.eq("chemical_id", chemical)
        }

        const { data: stockData, error: stockError } = await stockQuery

        if (stockError) throw stockError

        const data = (stockData || [])
          .map((item) => ({
            chemical: item.chemicals?.name || "Unknown",
            location: item.qcc_locations?.name || "Unknown",
            current_stock: item.current_stock,
            minimum_stock: item.minimum_stock || 0,
            maximum_stock: item.maximum_stock || 0,
            unit_price: item.unit_price,
            unit: item.chemicals?.measurement_unit || "units",
            status:
              item.current_stock <= (item.minimum_stock || 0)
                ? "Low Stock"
                : item.current_stock >= (item.maximum_stock || 999999)
                  ? "Overstocked"
                  : "Normal",
          }))
          .sort((a, b) => a.chemical.localeCompare(b.chemical))

        setReportData(data)
        allRecords = data
        toast.success(`Report generated successfully - ${data.length} records loaded`)
      } else if (reportType === "issuance_summary") {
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
      } else if (reportType === "receipt_summary") {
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
      } else if (reportType === "usage_summary" || reportType === "usage_analytics") {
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
      } else {
        setReportData([])
      }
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
    } catch (error) {
      console.error("Error exporting report:", error)
      toast.error("Failed to export report")
    }
  }

  const resetFilters = () => {
    setDateFrom("")
    setDateTo("")
    setLocation("all")
    setChemical("all")
    setStaffUser("all")
    setDistrictLocation("all")
    setReportData([])
  }

  const getReportColumns = () => {
    if (reportData.length === 0) return []
    return Object.keys(reportData[0])
  }

  return (
    <div className="space-y-6">
      {/* Modern Filter Header Card */}
      <Card className="bg-gradient-to-br from-slate-50 to-slate-100 border-slate-200">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-500/10 rounded-lg">
                <BarChart3 className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <CardTitle className="text-xl">Report Builder</CardTitle>
                <CardDescription>Generate and analyze chemical inventory reports with advanced filtering</CardDescription>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className="gap-2"
            >
              <Filter className="h-4 w-4" />
              {showAdvancedFilters ? "Hide" : "Show"} Advanced
            </Button>
          </div>
        </CardHeader>
        
        <CardContent className="space-y-4">
          {/* Primary Filters */}
          <div className="bg-white rounded-lg p-4 border border-slate-200">
            <h3 className="text-sm font-semibold text-slate-700 mb-3">Report Configuration</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <Label htmlFor="reportType" className="text-sm font-medium">Report Type</Label>
                <Select value={reportType} onValueChange={setReportType}>
                  <SelectTrigger className="mt-1.5">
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
                <Label htmlFor="dateFrom" className="text-sm font-medium">Date From</Label>
                <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="mt-1.5" />
              </div>

              <div>
                <Label htmlFor="dateTo" className="text-sm font-medium">Date To</Label>
                <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="mt-1.5" />
              </div>

              <div>
                <Label htmlFor="chemical" className="text-sm font-medium">Chemical</Label>
                <Select value={chemical} onValueChange={setChemical}>
                  <SelectTrigger className="mt-1.5">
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
          </div>

          {/* Advanced Filters for Regional/District Store Keepers */}
          {showAdvancedFilters && (userRole?.includes("Regional") || userRole?.includes("District")) && (
            <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
              <h3 className="text-sm font-semibold text-blue-900 mb-3">Advanced Filters - Your Locations & Staff</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="districtLocation" className="text-sm font-medium text-blue-900">Your Location</Label>
                  <Select value={districtLocation} onValueChange={setDistrictLocation}>
                    <SelectTrigger className="mt-1.5 bg-white border-blue-200">
                      <SelectValue placeholder="Select location" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All My Locations</SelectItem>
                      {getFilteredLocations().map((loc) => (
                        <SelectItem key={loc.id} value={loc.id.toString()}>
                          {loc.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="staffUser" className="text-sm font-medium text-blue-900">Staff Member</Label>
                  <Select value={staffUser} onValueChange={setStaffUser}>
                    <SelectTrigger className="mt-1.5 bg-white border-blue-200">
                      <SelectValue placeholder="Select staff" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Staff</SelectItem>
                      {getFilteredStaff().map((staff) => (
                        <SelectItem key={staff.id} value={staff.id.toString()}>
                          {staff.full_name} - {staff.user_roles?.name || "Staff"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          )}

          {/* Alternative Location Filter for Admin/Central Staff */}
          {!showAdvancedFilters && !userRole?.includes("Regional") && !userRole?.includes("District") && (
            <div className="bg-white rounded-lg p-4 border border-slate-200">
              <h3 className="text-sm font-semibold text-slate-700 mb-3">Location Filter</h3>
              <div>
                <Label htmlFor="location" className="text-sm font-medium">Location</Label>
                <Select value={location} onValueChange={setLocation}>
                  <SelectTrigger className="mt-1.5">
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
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-2">
            <Button onClick={generateReport} disabled={loading} className="gap-2 bg-blue-600 hover:bg-blue-700">
              <FileText className="h-4 w-4" />
              {loading ? "Generating..." : "Generate Report"}
            </Button>

            {reportData.length > 0 && (
              <>
                <Button onClick={() => exportReport('csv')} variant="outline" className="gap-2">
                  <Download className="h-4 w-4" />
                  CSV ({reportData.length})
                </Button>
                <Button onClick={() => exportReport('excel')} variant="outline" className="gap-2">
                  <Download className="h-4 w-4" />
                  Excel ({reportData.length})
                </Button>
              </>
            )}

            {reportData.length > 0 && (
              <Button onClick={resetFilters} variant="ghost" className="gap-2 ml-auto">
                <X className="h-4 w-4" />
                Clear Report
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Results Card */}
      {reportData.length > 0 && (
        <Card>
          <CardHeader className="bg-gradient-to-r from-slate-50 to-slate-100 border-b">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Report Results</CardTitle>
                <CardDescription>{reportData.length} records found</CardDescription>
              </div>
              <div className="text-sm text-slate-600 bg-white px-3 py-1 rounded-full border">
                {reportType.replace(/_/g, " ").toUpperCase()}
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    {getReportColumns().map((column) => (
                      <TableHead key={column} className="capitalize font-semibold text-slate-700">
                        {column.replace(/_/g, " ")}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reportData.map((row, index) => (
                    <TableRow key={index} className="hover:bg-slate-50">
                      {getReportColumns().map((column) => (
                        <TableCell key={column} className="text-sm">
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

      if (reportType === "stock_levels") {
        // Fetch chemical stock with proper joins for chemical and location names
        let stockQuery = supabase
          .from("chemical_stock")
          .select(`
            *,
            chemicals(id, name, measurement_unit),
            qcc_locations(id, name)
          `)
        
        if (location !== "all") {
          stockQuery = stockQuery.eq("location_id", location)
        }
        if (chemical !== "all") {
          stockQuery = stockQuery.eq("chemical_id", chemical)
        }

        const { data: stockData, error: stockError } = await stockQuery

        if (stockError) throw stockError

        const data = (stockData || [])
          .map((item) => ({
            chemical: item.chemicals?.name || "Unknown",
            location: item.qcc_locations?.name || "Unknown",
            current_stock: item.current_stock,
            minimum_stock: item.minimum_stock || 0,
            maximum_stock: item.maximum_stock || 0,
            unit_price: item.unit_price,
            unit: item.chemicals?.measurement_unit || "units",
            status:
              item.current_stock <= (item.minimum_stock || 0)
                ? "Low Stock"
                : item.current_stock >= (item.maximum_stock || 999999)
                  ? "Overstocked"
                  : "Normal",
          }))
          .sort((a, b) => a.chemical.localeCompare(b.chemical))

        setReportData(data)
        allRecords = data
        toast.success(`Report generated successfully - ${data.length} records loaded`)
      } else if (reportType === "issuance_summary") {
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
      } else if (reportType === "receipt_summary") {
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
      } else if (reportType === "usage_summary" || reportType === "usage_analytics") {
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
      } else {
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

  const getReportColumns = () => {
    if (reportData.length === 0) return []
    return Object.keys(reportData[0])
  }

  return (
    <div className="space-y-6">
      {/* Modern Filter Header Card */}
      <Card className="bg-gradient-to-br from-slate-50 to-slate-100 border-slate-200">
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-500/10 rounded-lg">
                <BarChart3 className="h-5 w-5 text-blue-600" />
              </div>
              <div>
                <CardTitle className="text-xl">Report Builder</CardTitle>
                <CardDescription>Generate and analyze chemical inventory reports with advanced filtering</CardDescription>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              className="gap-2"
            >
              <Filter className="h-4 w-4" />
              {showAdvancedFilters ? "Hide" : "Show"} Advanced
            </Button>
          </div>
        </CardHeader>
        
        <CardContent className="space-y-4">
          {/* Primary Filters */}
          <div className="bg-white rounded-lg p-4 border border-slate-200">
            <h3 className="text-sm font-semibold text-slate-700 mb-3">Report Configuration</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <Label htmlFor="reportType" className="text-sm font-medium">Report Type</Label>
                <Select value={reportType} onValueChange={setReportType}>
                  <SelectTrigger className="mt-1.5">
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
                <Label htmlFor="dateFrom" className="text-sm font-medium">Date From</Label>
                <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} className="mt-1.5" />
              </div>

              <div>
                <Label htmlFor="dateTo" className="text-sm font-medium">Date To</Label>
                <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} className="mt-1.5" />
              </div>

              <div>
                <Label htmlFor="chemical" className="text-sm font-medium">Chemical</Label>
                <Select value={chemical} onValueChange={setChemical}>
                  <SelectTrigger className="mt-1.5">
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
          </div>

          {/* Advanced Filters for Regional/District Store Keepers */}
          {showAdvancedFilters && (userRole?.includes("Regional") || userRole?.includes("District")) && (
            <div className="bg-blue-50 rounded-lg p-4 border border-blue-200">
              <h3 className="text-sm font-semibold text-blue-900 mb-3">Advanced Filters - Your Locations & Staff</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <Label htmlFor="districtLocation" className="text-sm font-medium text-blue-900">Your Location</Label>
                  <Select value={districtLocation} onValueChange={setDistrictLocation}>
                    <SelectTrigger className="mt-1.5 bg-white border-blue-200">
                      <SelectValue placeholder="Select location" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All My Locations</SelectItem>
                      {getFilteredLocations().map((loc) => (
                        <SelectItem key={loc.id} value={loc.id.toString()}>
                          {loc.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div>
                  <Label htmlFor="staffUser" className="text-sm font-medium text-blue-900">Staff Member</Label>
                  <Select value={staffUser} onValueChange={setStaffUser}>
                    <SelectTrigger className="mt-1.5 bg-white border-blue-200">
                      <SelectValue placeholder="Select staff" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">All Staff</SelectItem>
                      {getFilteredStaff().map((staff) => (
                        <SelectItem key={staff.id} value={staff.id.toString()}>
                          {staff.full_name} - {staff.user_roles?.name || "Staff"}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            </div>
          )}

          {/* Alternative Location Filter for Admin/Central Staff */}
          {!showAdvancedFilters && !userRole?.includes("Regional") && !userRole?.includes("District") && (
            <div className="bg-white rounded-lg p-4 border border-slate-200">
              <h3 className="text-sm font-semibold text-slate-700 mb-3">Location Filter</h3>
              <div>
                <Label htmlFor="location" className="text-sm font-medium">Location</Label>
                <Select value={location} onValueChange={setLocation}>
                  <SelectTrigger className="mt-1.5">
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
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap gap-2">
            <Button onClick={generateReport} disabled={loading} className="gap-2 bg-blue-600 hover:bg-blue-700">
              <FileText className="h-4 w-4" />
              {loading ? "Generating..." : "Generate Report"}
            </Button>

            {reportData.length > 0 && (
              <>
                <Button onClick={() => exportReport('csv')} variant="outline" className="gap-2">
                  <Download className="h-4 w-4" />
                  CSV ({reportData.length})
                </Button>
                <Button onClick={() => exportReport('excel')} variant="outline" className="gap-2">
                  <Download className="h-4 w-4" />
                  Excel ({reportData.length})
                </Button>
              </>
            )}

            {reportData.length > 0 && (
              <Button onClick={resetFilters} variant="ghost" className="gap-2 ml-auto">
                <X className="h-4 w-4" />
                Clear Report
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Results Card */}
      {reportData.length > 0 && (
        <Card>
          <CardHeader className="bg-gradient-to-r from-slate-50 to-slate-100 border-b">
            <div className="flex items-center justify-between">
              <div>
                <CardTitle>Report Results</CardTitle>
                <CardDescription>{reportData.length} records found</CardDescription>
              </div>
              <div className="text-sm text-slate-600 bg-white px-3 py-1 rounded-full border">
                {reportType.replace(/_/g, " ").toUpperCase()}
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-6">
            <div className="overflow-x-auto rounded-lg border border-slate-200">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    {getReportColumns().map((column) => (
                      <TableHead key={column} className="capitalize font-semibold text-slate-700">
                        {column.replace(/_/g, " ")}
                      </TableHead>
                    ))}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reportData.map((row, index) => (
                    <TableRow key={index} className="hover:bg-slate-50">
                      {getReportColumns().map((column) => (
                        <TableCell key={column} className="text-sm">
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

