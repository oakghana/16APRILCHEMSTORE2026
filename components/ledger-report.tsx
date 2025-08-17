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
  from_location?: string
  to_location?: string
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

      // Get receipts for this location
      const { data: receipts, error: receiptsError } = await supabase
        .from("chemical_receipts")
        .select(`
          receipt_date,
          number_of_units,
          siv_number,
          notes,
          location_id,
          chemical_id,
          chemicals!inner(name, measurement_unit)
        `)
        .eq("location_id", selectedLocation)
        .order("receipt_date", { ascending: true })

      if (receiptsError) throw receiptsError

      // Get all issuances where this location is either the issuer or recipient
      const { data: issuances, error: issuancesError } = await supabase
        .from("chemical_issuances")
        .select(`
          issuance_date,
          number_of_units,
          requisition_number,
          notes,
          from_location_id,
          to_location_id,
          chemical_id,
          chemicals!inner(name, measurement_unit)
        `)
        .or(`from_location_id.eq.${selectedLocation},to_location_id.eq.${selectedLocation}`)
        .order("issuance_date", { ascending: true })

      if (issuancesError) throw issuancesError

      // Get all chemical usage where the related issuance involves this location
      const { data: usageRecords, error: usageError } = await supabase
        .from("chemical_usage")
        .select(`
          id,
          issuance_id,
          staff_id,
          usage_date,
          volume_used,
          quantity_used,
          area_treated,
          notes,
          chemical_issuances:issuance_id (
            id,
            chemical_id,
            from_location_id,
            to_location_id,
            chemicals!inner(name, measurement_unit)
          )
        `)

      if (usageError) throw usageError

      // Get all receipts and issuances for this location and all chemicals
      // Compute per-chemical balances
      const allChemicals = new Set([
        ...(receipts?.map(r => r.chemical_id) || []),
        ...(issuances?.map(i => i.chemical_id) || []),
        ...(usageRecords?.map(u => u.chemical_issuances?.chemical_id) || [])
      ]);

      // Fetch all locations for mapping
      const { data: allLocations } = await supabase
        .from("qcc_locations")
        .select("id, name")

      const locationMap = new Map((allLocations || []).map((loc) => [loc.id, loc.name]))

      // Combine and process data per chemical
      const ledgerEntries: LedgerEntry[] = []
      const mirroredReceipts: LedgerEntry[] = []
      const balanceTracker: { [key: string]: number } = {}

      for (const chemicalId of allChemicals) {
        const chemicalReceipts = receipts?.filter(r => r.chemical_id === chemicalId) || [];
        const chemicalIssuances = issuances?.filter(i => i.chemical_id === chemicalId) || [];
        // Fix usageRecords relation: chemical_issuances is an array, use first element if present
        const fixedUsageRecords = (usageRecords || []).map(u => {
          let issuance = u.chemical_issuances;
          if (Array.isArray(issuance)) issuance = issuance[0];
          if (issuance && Array.isArray(issuance.chemicals)) issuance.chemicals = issuance.chemicals[0];
          return { ...u, chemical_issuances: issuance };
        });

        // Fix chemicals field for receipts/issuances if array
        const safeChemicals = (obj: any) => {
          if (!obj) return undefined;
          if (Array.isArray(obj.chemicals)) return obj.chemicals[0];
          return obj.chemicals;
        };
        const safeField = (obj: any, field: string) => {
          if (!obj) return undefined;
          if (Array.isArray(obj[field])) return obj[field][0];
          return obj[field];
        };

        const chemicalUsages = fixedUsageRecords.filter(
          u =>
            u.chemical_issuances &&
            safeField(u.chemical_issuances, "chemical_id") === chemicalId &&
            (safeField(u.chemical_issuances, "from_location_id")?.toString() === selectedLocation ||
             safeField(u.chemical_issuances, "to_location_id")?.toString() === selectedLocation)
        );
        let chemicalName = "Unknown";
        if (
          chemicalReceipts[0] &&
          safeChemicals(chemicalReceipts[0]) &&
          typeof safeChemicals(chemicalReceipts[0]) === "object" &&
          "name" in safeChemicals(chemicalReceipts[0])
        ) {
          chemicalName = safeChemicals(chemicalReceipts[0]).name;
        } else if (
          chemicalIssuances[0] &&
          safeChemicals(chemicalIssuances[0]) &&
          typeof safeChemicals(chemicalIssuances[0]) === "object" &&
          "name" in safeChemicals(chemicalIssuances[0])
        ) {
          chemicalName = safeChemicals(chemicalIssuances[0]).name;
        } else if (
          chemicalUsages[0] &&
          chemicalUsages[0].chemical_issuances &&
          safeChemicals(chemicalUsages[0].chemical_issuances) &&
          typeof safeChemicals(chemicalUsages[0].chemical_issuances) === "object" &&
          "name" in safeChemicals(chemicalUsages[0].chemical_issuances)
        ) {
          chemicalName = safeChemicals(chemicalUsages[0].chemical_issuances).name;
        }

        // Track running balance for this chemical
        let balance = 0;

        // Merge and sort all transactions for this chemical
        const transactions = [
          ...chemicalReceipts.map(r => ({
            type: "receipt" as const,
            date: r.receipt_date,
            qty: r.number_of_units,
            req_no: "",
            siv_no: r.siv_number || "",
            notes: r.notes || "Stock received",
            from_location: "-",
            to_location: locationMap.get(r.location_id) || "-",
          })),
          ...chemicalIssuances.map(i => ({
            type: "issuance" as const,
            date: i.issuance_date,
            qty: i.number_of_units,
            req_no: i.requisition_number || "",
            siv_no: "",
            notes: i.notes || "Stock issued",
            from_location: locationMap.get(safeField(i, "from_location_id")) || "-",
            to_location: locationMap.get(safeField(i, "to_location_id")) || "-",
            chemical_id: safeField(i, "chemical_id"),
            from_location_id: safeField(i, "from_location_id"),
            to_location_id: safeField(i, "to_location_id"),
            same_location: (
              locationMap.get(safeField(i, "from_location_id")) &&
              locationMap.get(safeField(i, "to_location_id")) &&
              locationMap.get(safeField(i, "from_location_id")) === locationMap.get(safeField(i, "to_location_id"))
            )
          })),
          ...chemicalUsages.map(u => ({
            type: "usage" as const,
            date: u.usage_date,
            qty: u.quantity_used,
            req_no: "",
            siv_no: "",
            notes: u.notes || "Chemical used",
            from_location: locationMap.get(safeField(u.chemical_issuances, "from_location_id")) || "-",
            to_location: locationMap.get(safeField(u.chemical_issuances, "to_location_id")) || "-",
          })),
        ].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

        for (const tx of transactions) {
          if (tx.type === "receipt") {
            balance += tx.qty;
            ledgerEntries.push({
              date: tx.date,
              chemical_name: chemicalName,
              qty_received: tx.qty,
              req_no: tx.req_no,
              siv_no: tx.siv_no,
              qty_issued: 0,
              balance,
              details: tx.notes,
              type: "receipt",
              from_location: tx.from_location,
              to_location: tx.to_location,
            });
          } else if (tx.type === "issuance") {
            // If from_location and to_location names are the same, always treat as issuance and deduct
            if (tx.same_location) {
              balance -= tx.qty;
              ledgerEntries.push({
                date: tx.date,
                chemical_name: chemicalName,
                qty_received: 0,
                req_no: tx.req_no,
                siv_no: tx.siv_no,
                qty_issued: tx.qty,
                balance,
                details: `Issuance (same location: ${tx.from_location})`,
                type: "issuance",
                from_location: tx.from_location,
                to_location: tx.to_location,
              });
            } else if (tx.to_location_id && tx.to_location_id.toString() === selectedLocation) {
              balance += tx.qty;
              ledgerEntries.push({
                date: tx.date,
                chemical_name: chemicalName,
                qty_received: tx.qty,
                req_no: tx.req_no,
                siv_no: tx.siv_no,
                qty_issued: 0,
                balance,
                details: `Receipt from ${tx.from_location}`,
                type: "receipt",
                from_location: tx.from_location,
                to_location: tx.to_location,
              });
            } else if (tx.from_location_id && tx.from_location_id.toString() === selectedLocation) {
              balance -= tx.qty;
              ledgerEntries.push({
                date: tx.date,
                chemical_name: chemicalName,
                qty_received: 0,
                req_no: tx.req_no,
                siv_no: tx.siv_no,
                qty_issued: tx.qty,
                balance,
                details: tx.notes,
                type: "issuance",
                from_location: tx.from_location,
                to_location: tx.to_location,
              });
            }
            // No mirrored receipts needed with this logic
          } else if (tx.type === "usage") {
            balance -= parseFloat(tx.qty || 0);
            ledgerEntries.push({
              date: tx.date,
              chemical_name: chemicalName,
              qty_received: 0,
              req_no: tx.req_no,
              siv_no: tx.siv_no,
              qty_issued: parseFloat(tx.qty || 0),
              balance,
              details: tx.notes,
              type: "issuance",
              from_location: tx.from_location,
              to_location: tx.to_location,
            });
          }
        }
      }

      // Add mirrored receipts for this location
      const selectedLocationName = locationMap.get(Number(selectedLocation));
      for (const entry of mirroredReceipts) {
        if (entry.to_location === selectedLocationName) {
          ledgerEntries.push(entry);
        }
      }

      // Sort all ledger entries by date
      ledgerEntries.sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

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
                  <TableHead>From Location</TableHead>
                  <TableHead>To Location</TableHead>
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
                    <TableCell>{entry.from_location || "-"}</TableCell>
                    <TableCell>{entry.to_location || "-"}</TableCell>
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
