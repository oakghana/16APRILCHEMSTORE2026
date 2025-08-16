"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { FileText, Download, MapPin } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { usePermissions } from "@/lib/permissions"
import { format } from "date-fns"

interface Location {
  id: number
  name: string
  type: string
  region_name?: string
}

interface LedgerEntry {
  date: string
  chemical_name: string
  qty_received: number
  req_no: string
  siv_no: string
  qty_issued: number
  balance: number
  details: string
  type: "receipt" | "issuance"
}

export function LedgerReport() {
  const { dataFilter } = usePermissions()
  const [locations, setLocations] = useState<Location[]>([])
  const [selectedLocation, setSelectedLocation] = useState<string>("")
  const [ledgerData, setLedgerData] = useState<LedgerEntry[]>([])
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    loadLocations()
  }, [])

  const loadLocations = async () => {
    try {
      const supabase = createClient()

      let query = supabase
        .from("qcc_locations")
        .select(`
          id,
          name,
          type,
          qcc_regions!inner(name)
        `)
        .eq("active", true)
        .order("name")

      query = dataFilter.applyLocationFilter(query, "id")

      const { data, error } = await query

      if (error) throw error

      const formattedLocations =
        data?.map((location) => ({
          id: location.id,
          name: location.name,
          type: location.type,
          region_name: location.qcc_regions?.name,
        })) || []

      setLocations(formattedLocations)
    } catch (error) {
      console.error("Error loading locations:", error)
    }
  }

  const generateLedgerReport = async () => {
    if (!selectedLocation) return

    setLoading(true)
    try {
      const supabase = createClient()

      // Get receipts
      const { data: receipts, error: receiptsError } = await supabase
        .from("chemical_receipts")
        .select(`
          receipt_date,
          number_of_units,
          siv_number,
          notes,
          chemicals!inner(name, measurement_unit)
        `)
        .eq("location_id", selectedLocation)
        .order("receipt_date", { ascending: true })

      if (receiptsError) throw receiptsError

      // Get issuances
      const { data: issuances, error: issuancesError } = await supabase
        .from("chemical_issuances")
        .select(`
          issuance_date,
          number_of_units,
          requisition_number,
          notes,
          chemicals!inner(name, measurement_unit)
        `)
        .eq("from_location_id", selectedLocation)
        .order("issuance_date", { ascending: true })

      if (issuancesError) throw issuancesError

      // Combine and process data
      const ledgerEntries: LedgerEntry[] = []
      const balanceTracker: { [key: string]: number } = {}

      // Process receipts
      receipts?.forEach((receipt) => {
        const chemicalName = receipt.chemicals.name
        if (!balanceTracker[chemicalName]) balanceTracker[chemicalName] = 0
        balanceTracker[chemicalName] += receipt.number_of_units

        ledgerEntries.push({
          date: receipt.receipt_date,
          chemical_name: chemicalName,
          qty_received: receipt.number_of_units,
          req_no: "",
          siv_no: receipt.siv_number || "",
          qty_issued: 0,
          balance: balanceTracker[chemicalName],
          details: receipt.notes || "Stock received",
          type: "receipt",
        })
      })

      // Process issuances
      issuances?.forEach((issuance) => {
        const chemicalName = issuance.chemicals.name
        if (!balanceTracker[chemicalName]) balanceTracker[chemicalName] = 0
        balanceTracker[chemicalName] -= issuance.number_of_units

        ledgerEntries.push({
          date: issuance.issuance_date,
          chemical_name: chemicalName,
          qty_received: 0,
          req_no: issuance.requisition_number || "",
          siv_no: "",
          qty_issued: issuance.number_of_units,
          balance: balanceTracker[chemicalName],
          details: issuance.notes || "Stock issued",
          type: "issuance",
        })
      })

      // Sort by date
      ledgerEntries.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())

      setLedgerData(ledgerEntries)
    } catch (error) {
      console.error("Error generating ledger report:", error)
    } finally {
      setLoading(false)
    }
  }

  const exportLedger = () => {
    if (ledgerData.length === 0) return

    const selectedLocationName = locations.find((loc) => loc.id.toString() === selectedLocation)?.name || "Unknown"

    const csvContent = [
      ["Date", "Chemical", "Qty Rec'd", "Req No.", "SIV No.", "Qty Issued", "Balance", "Details"],
      ...ledgerData.map((entry) => [
        format(new Date(entry.date), "dd/MM/yyyy"),
        entry.chemical_name,
        entry.qty_received.toString(),
        entry.req_no,
        entry.siv_no,
        entry.qty_issued.toString(),
        entry.balance.toString(),
        entry.details,
      ]),
    ]
      .map((row) => row.join(","))
      .join("\n")

    const blob = new Blob([csvContent], { type: "text/csv" })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `ledger-report-${selectedLocationName}-${format(new Date(), "yyyy-MM-dd")}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    window.URL.revokeObjectURL(url)
  }

  return (
    <Card className="shadow-sm border-gray-200 bg-white">
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="h-5 w-5 text-primary" />
          Generate Ledger Report
        </CardTitle>
        <CardDescription>
          Select a location to generate its ledger report showing all chemical transactions.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <div className="flex flex-col sm:flex-row gap-4 items-end">
          <div className="flex-1 space-y-2">
            <label className="text-sm font-medium text-foreground">Location</label>
            <Select value={selectedLocation} onValueChange={setSelectedLocation}>
              <SelectTrigger className="w-full">
                <SelectValue placeholder="Select Location" />
              </SelectTrigger>
              <SelectContent>
                {locations.map((location) => (
                  <SelectItem key={location.id} value={location.id.toString()}>
                    <div className="flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-muted-foreground" />
                      <span>{location.name}</span>
                      <Badge variant="outline" className="text-xs">
                        {location.type}
                      </Badge>
                      {location.region_name && (
                        <span className="text-xs text-muted-foreground">({location.region_name})</span>
                      )}
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="flex gap-2">
            <Button onClick={generateLedgerReport} disabled={!selectedLocation || loading} className="gap-2">
              <FileText className="h-4 w-4" />
              {loading ? "Generating..." : "Generate"}
            </Button>
            <Button
              variant="outline"
              onClick={exportLedger}
              disabled={ledgerData.length === 0}
              className="gap-2 bg-transparent"
            >
              <Download className="h-4 w-4" />
              Export
            </Button>
          </div>
        </div>

        {selectedLocation && ledgerData.length === 0 && !loading && (
          <div className="flex items-center justify-center py-12 bg-muted/20 rounded-lg">
            <div className="text-center space-y-3">
              <div className="w-16 h-16 rounded-full bg-muted/50 flex items-center justify-center mx-auto">
                <FileText className="h-8 w-8 text-muted-foreground" />
              </div>
              <p className="text-muted-foreground">Please select a location to generate the ledger report.</p>
            </div>
          </div>
        )}

        {ledgerData.length > 0 && (
          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/50">
                  <TableHead>Date</TableHead>
                  <TableHead>Chemical</TableHead>
                  <TableHead className="text-right">Qty Rec'd</TableHead>
                  <TableHead>Req No.</TableHead>
                  <TableHead>SIV No.</TableHead>
                  <TableHead className="text-right">Qty Issued</TableHead>
                  <TableHead className="text-right">Balance</TableHead>
                  <TableHead>Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {ledgerData.map((entry, index) => (
                  <TableRow key={index} className={entry.type === "receipt" ? "bg-green-50/50" : "bg-red-50/50"}>
                    <TableCell className="font-medium">{format(new Date(entry.date), "dd/MM/yyyy")}</TableCell>
                    <TableCell>{entry.chemical_name}</TableCell>
                    <TableCell className="text-right">{entry.qty_received > 0 ? entry.qty_received : "-"}</TableCell>
                    <TableCell>{entry.req_no || "-"}</TableCell>
                    <TableCell>{entry.siv_no || "-"}</TableCell>
                    <TableCell className="text-right">{entry.qty_issued > 0 ? entry.qty_issued : "-"}</TableCell>
                    <TableCell className="text-right font-medium">
                      <Badge variant={entry.balance > 0 ? "default" : "destructive"}>{entry.balance}</Badge>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{entry.details}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
