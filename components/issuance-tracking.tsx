"use client"

import React, { useState, useEffect, useCallback } from "react"
import { createClient } from "@/lib/supabase/client"
import { useAuth } from "@/lib/auth"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Package,
  Plus,
  ArrowDownToLine,
  RotateCcw,
  Printer,
  Eye,
  Building2,
  Hash,
  MapPin,
  User,
  FileText,
  Trash2,
  CheckCircle2,
  Clock,
  AlertTriangle,
} from "lucide-react"

// ─── Types ────────────────────────────────────────────────────────────────────

interface Chemical {
  id: number
  name: string
  measurement_unit: string
  unit_types?: any
}

interface ChemicalStock {
  chemical_id: number
  unit_price: number
  current_stock: number
  container_type?: string
}

interface Supplier {
  id: number
  name: string
}

interface QCCUser {
  id: number
  full_name: string
  role_id: number
  user_roles?: { name: string }
}

interface Location {
  id: number
  name: string
  type: string
}

interface Issuance {
  id: number
  chemical_id: number
  number_of_units: number
  unit_weight: number
  unit_price: number
  total_cost: number
  total_weight: number
  issued_to: number
  issuance_date: string
  requisition_number: string
  waybill_number: string
  batch_number: string
  purpose: string
  notes: string
  status: string
  created_at: string
  chemicals?: { name: string; measurement_unit: string }
  issued_to_user?: { full_name: string }
}

interface Receipt {
  id: number
  chemical_id: number
  batch_number: string
  number_of_units: number
  unit_price: number
  unit_weight: number
  total_cost: number
  total_weight: number
  supplier_id: number
  expiry_date: string
  siv_number: string
  receipt_date: string
  notes: string
  created_at: string
  chemicals?: { name: string; measurement_unit: string }
  suppliers?: { name: string }
}

interface MaterialReturn {
  id: number
  return_number: string
  return_date: string
  from_user_id: number
  status: string
  notes: string
  created_at: string
  from_user?: { full_name: string }
  material_return_items?: MaterialReturnItem[]
}

interface MaterialReturnItem {
  id: number
  chemical_id: number
  quantity: number
  ledger_folio: string
  description: string
  remarks: string
  condition: string
  chemicals?: { name: string; measurement_unit: string }
}

// ─── Issue Voucher Line Item ───────────────────────────────────────────────────
interface IssueLineItem {
  chemical_id: string
  quantity: string
  unit: string
  ledger_folio: string
  rate: string
  amount_ghs: string
  amount_gp: string
}

const emptyIssueLine = (): IssueLineItem => ({
  chemical_id: "",
  quantity: "",
  unit: "",
  ledger_folio: "",
  rate: "",
  amount_ghs: "",
  amount_gp: "",
})

// ─── Receipt Voucher Line Item ─────────────────────────────────────────────────
interface ReceiptLineItem {
  chemical_id: string
  quantity: string
  description: string
  rate: string
  amount_cedis: string
  amount_pesewas: string
  ledger_folio: string
  credit_to_head: string
  credit_to_item: string
}

const emptyReceiptLine = (): ReceiptLineItem => ({
  chemical_id: "",
  quantity: "",
  description: "",
  rate: "",
  amount_cedis: "",
  amount_pesewas: "",
  ledger_folio: "",
  credit_to_head: "",
  credit_to_item: "",
})

// ─── Return Line Item ─────────────────────────────────────────────────────────
interface ReturnLineItem {
  date: string
  chemical_id: string
  quantity: string
  description: string
  ledger_folio: string
  remarks: string
}

const emptyReturnLine = (): ReturnLineItem => ({
  date: new Date().toISOString().split("T")[0],
  chemical_id: "",
  quantity: "",
  description: "",
  ledger_folio: "",
  remarks: "",
})

// ─── Helpers ──────────────────────────────────────────────────────────────────
function formatGHS(value: number) {
  return new Intl.NumberFormat("en-GH", { style: "currency", currency: "GHS" }).format(value || 0)
}

function statusBadge(status: string) {
  const map: Record<string, string> = {
    completed: "bg-green-100 text-green-800 border-green-200",
    pending: "bg-yellow-100 text-yellow-800 border-yellow-200",
    cancelled: "bg-red-100 text-red-800 border-red-200",
    approved: "bg-blue-100 text-blue-800 border-blue-200",
  }
  return map[status] || "bg-gray-100 text-gray-800 border-gray-200"
}

// ─── Main Component ───────────────────────────────────────────────────────────
export function IssuanceTracking() {
  const supabase = createClient()
  const { user } = useAuth()

  const [chemicals, setChemicals] = useState<Chemical[]>([])
  const [chemicalStock, setChemicalStock] = useState<ChemicalStock[]>([])
  const [suppliers, setSuppliers] = useState<Supplier[]>([])
  const [users, setUsers] = useState<QCCUser[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [issuances, setIssuances] = useState<Issuance[]>([])
  const [receipts, setReceipts] = useState<Receipt[]>([])
  const [materialReturns, setMaterialReturns] = useState<MaterialReturn[]>([])
  const [loading, setLoading] = useState(false)
  const [dataLoading, setDataLoading] = useState(true)

  // Dialog states
  const [showIssueDialog, setShowIssueDialog] = useState(false)
  const [showReceiptDialog, setShowReceiptDialog] = useState(false)
  const [showReturnDialog, setShowReturnDialog] = useState(false)

  // Store Issue Voucher form
  const [issueForm, setIssueForm] = useState({
    siv_number: "",
    department: "",
    station: "",
    issue_to: "",
    requisition_number: "",
    issue_date: new Date().toISOString().split("T")[0],
    storekeeper_id: "",
    supervising_officer: "",
    received_by: "",
    received_date: "",
    lines: [emptyIssueLine(), emptyIssueLine(), emptyIssueLine(), emptyIssueLine(), emptyIssueLine()],
  })

  // Store Receipt Voucher form
  const [receiptForm, setReceiptForm] = useState({
    voucher_number: "",
    person_id: "",
    from_source: "",
    account_reference: "",
    voucher_date: new Date().toISOString().split("T")[0],
    storekeeper_id: "",
    supplier_id: "",
    batch_number: "",
    expiry_date: "",
    notes: "",
    lines: [emptyReceiptLine(), emptyReceiptLine(), emptyReceiptLine(), emptyReceiptLine(), emptyReceiptLine()],
  })

  // Material Return form
  const [returnForm, setReturnForm] = useState({
    return_number: "",
    from_user_id: "",
    receiving_officer_id: "",
    officer_in_charge_id: "",
    return_date: new Date().toISOString().split("T")[0],
    notes: "",
    lines: [emptyReturnLine(), emptyReturnLine(), emptyReturnLine(), emptyReturnLine(), emptyReturnLine()],
  })

  // ─── Load Data ─────────────────────────────────────────────────────────────
  const loadAll = useCallback(async () => {
    setDataLoading(true)
    try {
      const [
        chemRes,
        stockRes,
        supRes,
        usersRes,
        locRes,
        issRes,
        recRes,
        matRetRes,
      ] = await Promise.all([
        supabase.from("chemicals").select("id, name, measurement_unit, unit_types").eq("is_deactivated", false).order("name"),
        supabase.from("chemical_stock").select("chemical_id, unit_price, current_stock, container_type"),
        supabase.from("suppliers").select("id, name").eq("is_deactivated", false).order("name"),
        supabase.from("qcc_users").select("id, full_name, role_id, user_roles(name)").eq("status", "active"),
        supabase.from("qcc_locations").select("id, name, type").eq("active", true).order("name"),
        supabase
          .from("staff_issuances")
          .select("id, chemical_id, quantity_issued, rate, amount_ghs, issued_to_staff_id, issue_date, requisition_number, siv_number, waybill_number, notes, status, created_at, chemicals(name, measurement_unit)")
          .eq("is_deactivated", false)
          .order("created_at", { ascending: false })
          .limit(50),
        supabase
          .from("store_receipt_vouchers")
          .select("id, voucher_number, person_id, from_source, account_reference, voucher_date, status, notes, created_at, storekeeper_id, store_receipt_voucher_items(id, chemical_id, quantity, rate, amount_cedis, amount_pesewas, ledger_folio, credit_to_head, credit_to_item, description, chemicals(name, measurement_unit))")
          .order("created_at", { ascending: false })
          .limit(50),
        supabase
          .from("material_returns")
          .select("id, return_number, return_date, from_user_id, status, notes, created_at, material_return_items(id, chemical_id, quantity, ledger_folio, description, remarks, condition, chemicals(name, measurement_unit))")
          .order("created_at", { ascending: false })
          .limit(50),
      ])

      if (chemRes.data) setChemicals(chemRes.data)
      if (stockRes.data) setChemicalStock(stockRes.data)
      if (supRes.data) setSuppliers(supRes.data)
      if (usersRes.data) setUsers(usersRes.data as any)
      if (locRes.data) setLocations(locRes.data)
      if (issRes.data) setIssuances(issRes.data as any)
      if (recRes.data) setReceipts(recRes.data as any)
      if (matRetRes.data) setMaterialReturns(matRetRes.data as any)
    } finally {
      setDataLoading(false)
    }
  }, [supabase])

  useEffect(() => {
    loadAll()
  }, [loadAll])

  // ─── Auto-populate price/unit from stock when chemical selected ─────────────
  const handleIssueChemicalSelect = (lineIdx: number, chemicalId: string) => {
    const stock = chemicalStock.find((s) => s.chemical_id === parseInt(chemicalId))
    const chem = chemicals.find((c) => c.id === parseInt(chemicalId))
    const newLines = [...issueForm.lines]
    newLines[lineIdx] = {
      ...newLines[lineIdx],
      chemical_id: chemicalId,
      rate: stock ? stock.unit_price.toString() : "",
      unit: chem?.measurement_unit || "",
    }
    setIssueForm({ ...issueForm, lines: newLines })
  }

  const handleReceiptChemicalSelect = (lineIdx: number, chemicalId: string) => {
    const stock = chemicalStock.find((s) => s.chemical_id === parseInt(chemicalId))
    const chem = chemicals.find((c) => c.id === parseInt(chemicalId))
    const newLines = [...receiptForm.lines]
    newLines[lineIdx] = {
      ...newLines[lineIdx],
      chemical_id: chemicalId,
      rate: stock ? stock.unit_price.toString() : "",
      description: chem?.name || "",
    }
    setReceiptForm({ ...receiptForm, lines: newLines })
  }

  // Auto-compute amounts when qty or rate changes
  const handleIssueLineChange = (lineIdx: number, field: keyof IssueLineItem, value: string) => {
    const newLines = [...issueForm.lines]
    newLines[lineIdx] = { ...newLines[lineIdx], [field]: value }
    // Auto-compute amount
    const qty = parseFloat(field === "quantity" ? value : newLines[lineIdx].quantity) || 0
    const rate = parseFloat(field === "rate" ? value : newLines[lineIdx].rate) || 0
    const total = qty * rate
    newLines[lineIdx].amount_ghs = Math.floor(total).toString()
    newLines[lineIdx].amount_gp = Math.round((total % 1) * 100).toString()
    setIssueForm({ ...issueForm, lines: newLines })
  }

  const handleReceiptLineChange = (lineIdx: number, field: keyof ReceiptLineItem, value: string) => {
    const newLines = [...receiptForm.lines]
    newLines[lineIdx] = { ...newLines[lineIdx], [field]: value }
    const qty = parseFloat(field === "quantity" ? value : newLines[lineIdx].quantity) || 0
    const rate = parseFloat(field === "rate" ? value : newLines[lineIdx].rate) || 0
    const total = qty * rate
    newLines[lineIdx].amount_cedis = Math.floor(total).toString()
    newLines[lineIdx].amount_pesewas = Math.round((total % 1) * 100).toString()
    setReceiptForm({ ...receiptForm, lines: newLines })
  }

  // ─── Submit Issue Voucher ───────────────────────────────────────────────────
  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const validLines = issueForm.lines.filter((l) => l.chemical_id && l.quantity)
      if (validLines.length === 0) return

      for (const line of validLines) {
        const issueTo = issueForm.issue_to ? parseInt(issueForm.issue_to) : null
        await supabase.from("staff_issuances").insert({
          chemical_id: parseInt(line.chemical_id),
          quantity_issued: parseFloat(line.quantity),
          rate: parseFloat(line.rate) || 0,
          amount_ghs: parseFloat(line.amount_ghs) || 0,
          measurement_unit: line.unit,
          ledger_folio: line.ledger_folio,
          siv_number: issueForm.siv_number,
          requisition_number: issueForm.requisition_number,
          issue_to_department: issueForm.department,
          issue_to_station: issueForm.station,
          issued_to_staff_id: issueTo,
          issue_date: issueForm.issue_date,
          storekeeper_signature: issueForm.storekeeper_id,
          supervising_officer_signature: issueForm.supervising_officer,
          received_by_name: issueForm.received_by,
          status: "completed",
          issued_by_user_id: user?.id || null,
          from_location_id: user?.location_id || null,
        })
      }
      resetIssueForm()
      setShowIssueDialog(false)
      loadAll()
    } finally {
      setLoading(false)
    }
  }

  // ─── Submit Receipt Voucher ─────────────────────────────────────────────────
  const handleReceiptSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const validLines = receiptForm.lines.filter((l) => l.chemical_id && l.quantity)
      if (validLines.length === 0) return

      const { data: voucher, error: vErr } = await supabase
        .from("store_receipt_vouchers")
        .insert({
          voucher_number: receiptForm.voucher_number,
          person_id: receiptForm.person_id,
          from_source: receiptForm.from_source,
          account_reference: receiptForm.account_reference,
          voucher_date: receiptForm.voucher_date,
          storekeeper_id: receiptForm.storekeeper_id ? parseInt(receiptForm.storekeeper_id) : null,
          notes: receiptForm.notes,
          status: "approved",
          location_id: user?.location_id || null,
          total_amount_cedis: validLines.reduce((sum, l) => sum + (parseFloat(l.amount_cedis) || 0), 0),
          total_amount_pesewas: validLines.reduce((sum, l) => sum + (parseFloat(l.amount_pesewas) || 0), 0),
        })
        .select()
        .single()

      if (vErr || !voucher) return

      for (const line of validLines) {
        await supabase.from("store_receipt_voucher_items").insert({
          voucher_id: voucher.id,
          chemical_id: parseInt(line.chemical_id),
          quantity: parseFloat(line.quantity),
          description: line.description,
          rate: parseFloat(line.rate) || 0,
          amount_cedis: parseFloat(line.amount_cedis) || 0,
          amount_pesewas: parseFloat(line.amount_pesewas) || 0,
          ledger_folio: line.ledger_folio,
          credit_to_head: line.credit_to_head,
          credit_to_item: line.credit_to_item,
        })
      }
      resetReceiptForm()
      setShowReceiptDialog(false)
      loadAll()
    } finally {
      setLoading(false)
    }
  }

  // ─── Submit Material Return ─────────────────────────────────────────────────
  const handleReturnSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    try {
      const validLines = returnForm.lines.filter((l) => l.chemical_id && l.quantity)
      if (validLines.length === 0) return

      const { data: ret, error: rErr } = await supabase
        .from("material_returns")
        .insert({
          return_number: returnForm.return_number,
          from_user_id: returnForm.from_user_id ? parseInt(returnForm.from_user_id) : null,
          receiving_officer_id: returnForm.receiving_officer_id ? parseInt(returnForm.receiving_officer_id) : null,
          officer_in_charge_id: returnForm.officer_in_charge_id ? parseInt(returnForm.officer_in_charge_id) : null,
          return_date: returnForm.return_date,
          notes: returnForm.notes,
          status: "pending",
          copy_type: "Original",
        })
        .select()
        .single()

      if (rErr || !ret) return

      for (const line of validLines) {
        await supabase.from("material_return_items").insert({
          return_id: ret.id,
          chemical_id: parseInt(line.chemical_id),
          quantity: parseFloat(line.quantity),
          description: line.description,
          ledger_folio: line.ledger_folio,
          remarks: line.remarks,
          condition: "good",
          measurement_unit: chemicals.find((c) => c.id === parseInt(line.chemical_id))?.measurement_unit || "",
        })
      }
      resetReturnForm()
      setShowReturnDialog(false)
      loadAll()
    } finally {
      setLoading(false)
    }
  }

  const resetIssueForm = () =>
    setIssueForm({
      siv_number: "",
      department: "",
      station: "",
      issue_to: "",
      requisition_number: "",
      issue_date: new Date().toISOString().split("T")[0],
      storekeeper_id: "",
      supervising_officer: "",
      received_by: "",
      received_date: "",
      lines: Array(5).fill(null).map(emptyIssueLine),
    })

  const resetReceiptForm = () =>
    setReceiptForm({
      voucher_number: "",
      person_id: "",
      from_source: "",
      account_reference: "",
      voucher_date: new Date().toISOString().split("T")[0],
      storekeeper_id: "",
      supplier_id: "",
      batch_number: "",
      expiry_date: "",
      notes: "",
      lines: Array(5).fill(null).map(emptyReceiptLine),
    })

  const resetReturnForm = () =>
    setReturnForm({
      return_number: "",
      from_user_id: "",
      receiving_officer_id: "",
      officer_in_charge_id: "",
      return_date: new Date().toISOString().split("T")[0],
      notes: "",
      lines: Array(5).fill(null).map(emptyReturnLine),
    })

  const isKeeper =
    user?.user_roles?.name === "Head Office Central Stores Keeper" ||
    user?.user_roles?.name === "Admin"

  // ─── Summary totals ─────────────────────────────────────────────────────────
  const issueTotals = issueForm.lines.reduce(
    (acc, l) => ({
      ghs: acc.ghs + (parseFloat(l.amount_ghs) || 0),
      gp: acc.gp + (parseFloat(l.amount_gp) || 0),
    }),
    { ghs: 0, gp: 0 }
  )

  const receiptTotals = receiptForm.lines.reduce(
    (acc, l) => ({
      cedis: acc.cedis + (parseFloat(l.amount_cedis) || 0),
      pesewas: acc.pesewas + (parseFloat(l.amount_pesewas) || 0),
    }),
    { cedis: 0, pesewas: 0 }
  )

  // ─── Render ──────────────────────────────────────────────────────────────────
  return (
    <div className="space-y-4">
      {/* Action Bar */}
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <div>
          <h2 className="text-lg font-semibold text-foreground">Store Documents</h2>
          <p className="text-xs text-muted-foreground">QCC CHEMSTORE — Issuance, Receipts & Material Returns</p>
        </div>
        <div className="flex gap-2 flex-wrap">
          {/* New Issue Voucher */}
          <Dialog open={showIssueDialog} onOpenChange={setShowIssueDialog}>
            <DialogTrigger asChild>
              <Button size="sm" className="gap-1.5 text-xs">
                <ArrowDownToLine className="h-3.5 w-3.5" />
                New Issue Voucher
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-5xl max-h-[95vh] overflow-hidden flex flex-col p-0">
              <DialogHeader className="px-6 pt-5 pb-3 border-b bg-muted/30">
                <div className="text-center">
                  <div className="text-base font-bold uppercase tracking-wide">Quality Control Company Ltd (COCOBOD)</div>
                  <div className="text-xs text-muted-foreground uppercase tracking-widest mt-0.5">Store Issue Voucher (Allocated Store)</div>
                </div>
              </DialogHeader>
              <ScrollArea className="flex-1 px-6 py-4">
                <form id="issue-form" onSubmit={handleIssueSubmit}>
                  {/* Header fields */}
                  <div className="grid grid-cols-2 gap-x-8 gap-y-3 mb-4">
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">QCC SL No. (SIV Number)</Label>
                      <Input
                        className="h-8 text-sm font-mono"
                        placeholder="e.g. 0011001"
                        value={issueForm.siv_number}
                        onChange={(e) => setIssueForm({ ...issueForm, siv_number: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">Issue Date</Label>
                      <Input
                        type="date"
                        className="h-8 text-sm"
                        value={issueForm.issue_date}
                        onChange={(e) => setIssueForm({ ...issueForm, issue_date: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">Department</Label>
                      <Input
                        className="h-8 text-sm"
                        placeholder="Department name"
                        value={issueForm.department}
                        onChange={(e) => setIssueForm({ ...issueForm, department: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">Station</Label>
                      <Input
                        className="h-8 text-sm"
                        placeholder="Station"
                        value={issueForm.station}
                        onChange={(e) => setIssueForm({ ...issueForm, station: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">Issue To</Label>
                      <Select
                        value={issueForm.issue_to}
                        onValueChange={(v) => setIssueForm({ ...issueForm, issue_to: v })}
                      >
                        <SelectTrigger className="h-8 text-sm">
                          <SelectValue placeholder="Select officer" />
                        </SelectTrigger>
                        <SelectContent>
                          {users.map((u) => (
                            <SelectItem key={u.id} value={u.id.toString()}>
                              {u.full_name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">Requisition No.</Label>
                      <Input
                        className="h-8 text-sm"
                        placeholder="Requisition number"
                        value={issueForm.requisition_number}
                        onChange={(e) => setIssueForm({ ...issueForm, requisition_number: e.target.value })}
                      />
                    </div>
                  </div>

                  <Separator className="my-3" />

                  {/* Items Table */}
                  <div className="text-xs font-medium text-muted-foreground mb-2">The following articles:</div>
                  <div className="border rounded-lg overflow-hidden">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-muted/50 border-b">
                          <th className="py-2 px-2 text-left font-semibold w-[22%]">Article (Chemical)</th>
                          <th className="py-2 px-2 text-left font-semibold w-[12%]">Quantity</th>
                          <th className="py-2 px-2 text-left font-semibold w-[10%]">Unit</th>
                          <th className="py-2 px-2 text-left font-semibold w-[13%]">Ledger Folio</th>
                          <th className="py-2 px-2 text-right font-semibold w-[13%]">Rate (GH¢)</th>
                          <th className="py-2 px-2 text-right font-semibold w-[10%]">Amt GH¢</th>
                          <th className="py-2 px-2 text-right font-semibold w-[10%]">Gp</th>
                        </tr>
                      </thead>
                      <tbody>
                        {issueForm.lines.map((line, i) => (
                          <tr key={i} className="border-b last:border-0 hover:bg-muted/20">
                            <td className="p-1">
                              <Select
                                value={line.chemical_id}
                                onValueChange={(v) => handleIssueChemicalSelect(i, v)}
                              >
                                <SelectTrigger className="h-7 text-xs border-0 shadow-none bg-transparent focus:bg-background focus:border focus:border-input">
                                  <SelectValue placeholder="Select..." />
                                </SelectTrigger>
                                <SelectContent>
                                  {chemicals.map((c) => (
                                    <SelectItem key={c.id} value={c.id.toString()} className="text-xs">
                                      {c.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </td>
                            <td className="p-1">
                              <Input
                                className="h-7 text-xs border-0 shadow-none bg-transparent focus:bg-background focus:border focus:border-input text-right"
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="0"
                                value={line.quantity}
                                onChange={(e) => handleIssueLineChange(i, "quantity", e.target.value)}
                              />
                            </td>
                            <td className="p-1">
                              <Input
                                className="h-7 text-xs border-0 shadow-none bg-transparent focus:bg-background focus:border focus:border-input"
                                placeholder="unit"
                                value={line.unit}
                                onChange={(e) => handleIssueLineChange(i, "unit", e.target.value)}
                              />
                            </td>
                            <td className="p-1">
                              <Input
                                className="h-7 text-xs border-0 shadow-none bg-transparent focus:bg-background focus:border focus:border-input"
                                placeholder="folio"
                                value={line.ledger_folio}
                                onChange={(e) => handleIssueLineChange(i, "ledger_folio", e.target.value)}
                              />
                            </td>
                            <td className="p-1">
                              <Input
                                className="h-7 text-xs border-0 shadow-none bg-transparent focus:bg-background focus:border focus:border-input text-right font-mono"
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="0.00"
                                value={line.rate}
                                onChange={(e) => handleIssueLineChange(i, "rate", e.target.value)}
                              />
                            </td>
                            <td className="p-1">
                              <Input
                                className="h-7 text-xs border-0 shadow-none bg-muted/30 text-right font-mono"
                                readOnly
                                value={line.amount_ghs}
                                placeholder="0"
                              />
                            </td>
                            <td className="p-1">
                              <Input
                                className="h-7 text-xs border-0 shadow-none bg-muted/30 text-right font-mono"
                                readOnly
                                value={line.amount_gp}
                                placeholder="00"
                              />
                            </td>
                          </tr>
                        ))}
                        {/* Totals row */}
                        <tr className="bg-muted/40 border-t font-semibold">
                          <td colSpan={5} className="px-3 py-1.5 text-xs text-right">Total</td>
                          <td className="px-2 py-1.5 text-xs text-right font-mono">{issueTotals.ghs.toFixed(0)}</td>
                          <td className="px-2 py-1.5 text-xs text-right font-mono">{issueTotals.gp.toFixed(0)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  {/* Add more rows */}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="mt-2 text-xs h-7"
                    onClick={() => setIssueForm({ ...issueForm, lines: [...issueForm.lines, emptyIssueLine()] })}
                  >
                    <Plus className="h-3 w-3 mr-1" />
                    Add row
                  </Button>

                  <Separator className="my-4" />

                  {/* Signatures */}
                  <div className="grid grid-cols-3 gap-4">
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">Storekeeper</Label>
                      <Select
                        value={issueForm.storekeeper_id}
                        onValueChange={(v) => setIssueForm({ ...issueForm, storekeeper_id: v })}
                      >
                        <SelectTrigger className="h-8 text-sm">
                          <SelectValue placeholder="Select storekeeper" />
                        </SelectTrigger>
                        <SelectContent>
                          {users.map((u) => (
                            <SelectItem key={u.id} value={u.id.toString()}>
                              {u.full_name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-[10px] text-muted-foreground border-t pt-1">Storekeeper</p>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">Supervising Officer</Label>
                      <Input
                        className="h-8 text-sm"
                        placeholder="Name & title"
                        value={issueForm.supervising_officer}
                        onChange={(e) => setIssueForm({ ...issueForm, supervising_officer: e.target.value })}
                      />
                      <p className="text-[10px] text-muted-foreground border-t pt-1">Countersignature of Supervising Officer</p>
                    </div>
                    <div className="space-y-2">
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Received By</Label>
                        <Input
                          className="h-8 text-sm"
                          placeholder="Name & title"
                          value={issueForm.received_by}
                          onChange={(e) => setIssueForm({ ...issueForm, received_by: e.target.value })}
                        />
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Date Received</Label>
                        <Input
                          type="date"
                          className="h-8 text-sm"
                          value={issueForm.received_date}
                          onChange={(e) => setIssueForm({ ...issueForm, received_date: e.target.value })}
                        />
                      </div>
                      <p className="text-[10px] text-muted-foreground border-t pt-1">Signature and Title — Store Form 4</p>
                    </div>
                  </div>
                </form>
              </ScrollArea>
              <div className="px-6 py-3 border-t bg-muted/20 flex justify-between items-center gap-3">
                <div className="text-xs text-muted-foreground">
                  Total: <span className="font-semibold font-mono">GH¢ {issueTotals.ghs.toFixed(2)}</span>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setShowIssueDialog(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" form="issue-form" size="sm" disabled={loading}>
                    {loading ? "Saving..." : "Save Issue Voucher"}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          {/* New Receipt Voucher */}
          <Dialog open={showReceiptDialog} onOpenChange={setShowReceiptDialog}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline" className="gap-1.5 text-xs">
                <Package className="h-3.5 w-3.5" />
                New Receipt Voucher
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-5xl max-h-[95vh] overflow-hidden flex flex-col p-0">
              <DialogHeader className="px-6 pt-5 pb-3 border-b bg-muted/30">
                <div className="text-center">
                  <div className="text-base font-bold uppercase tracking-wide">Quality Control Company Ltd (COCOBOD)</div>
                  <div className="text-sm font-semibold uppercase tracking-wide mt-0.5">Store Receipt Voucher</div>
                </div>
              </DialogHeader>
              <ScrollArea className="flex-1 px-6 py-4">
                <form id="receipt-form" onSubmit={handleReceiptSubmit}>
                  {/* Header */}
                  <div className="grid grid-cols-2 gap-x-8 gap-y-3 mb-4">
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">Voucher No. (AV Number)</Label>
                      <Input
                        className="h-8 text-sm font-mono"
                        placeholder="e.g. AV0009901"
                        value={receiptForm.voucher_number}
                        onChange={(e) => setReceiptForm({ ...receiptForm, voucher_number: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">Voucher Date</Label>
                      <Input
                        type="date"
                        className="h-8 text-sm"
                        value={receiptForm.voucher_date}
                        onChange={(e) => setReceiptForm({ ...receiptForm, voucher_date: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">P.I.D (Person/Officer ID)</Label>
                      <Input
                        className="h-8 text-sm"
                        placeholder="Officer PID"
                        value={receiptForm.person_id}
                        onChange={(e) => setReceiptForm({ ...receiptForm, person_id: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">Account Reference</Label>
                      <Input
                        className="h-8 text-sm"
                        placeholder="a/c reference"
                        value={receiptForm.account_reference}
                        onChange={(e) => setReceiptForm({ ...receiptForm, account_reference: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1 col-span-2">
                      <Label className="text-xs font-medium">From (Source / Supplier)</Label>
                      <div className="flex gap-2">
                        <Input
                          className="h-8 text-sm flex-1"
                          placeholder="Received from..."
                          value={receiptForm.from_source}
                          onChange={(e) => setReceiptForm({ ...receiptForm, from_source: e.target.value })}
                        />
                        <Select
                          value={receiptForm.supplier_id}
                          onValueChange={(v) => {
                            const sup = suppliers.find((s) => s.id === parseInt(v))
                            setReceiptForm({
                              ...receiptForm,
                              supplier_id: v,
                              from_source: sup?.name || receiptForm.from_source,
                            })
                          }}
                        >
                          <SelectTrigger className="h-8 text-xs w-48">
                            <SelectValue placeholder="Or pick supplier" />
                          </SelectTrigger>
                          <SelectContent>
                            {suppliers.map((s) => (
                              <SelectItem key={s.id} value={s.id.toString()} className="text-xs">
                                {s.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                  </div>

                  <p className="text-xs text-muted-foreground mb-2 italic">
                    I CERTIFY that I have received into Store the following:
                  </p>

                  <Separator className="mb-3" />

                  {/* Items Table */}
                  <div className="border rounded-lg overflow-hidden">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-muted/50 border-b">
                          <th className="py-2 px-2 text-left font-semibold w-[12%]">Ledger Folio</th>
                          <th className="py-2 px-2 text-left font-semibold w-[10%]">Qty</th>
                          <th className="py-2 px-2 text-left font-semibold w-[22%]">Description of Goods</th>
                          <th className="py-2 px-2 text-right font-semibold w-[12%]">Rate</th>
                          <th className="py-2 px-2 text-right font-semibold w-[10%]">Amt GH¢</th>
                          <th className="py-2 px-2 text-right font-semibold w-[10%]">P</th>
                          <th className="py-2 px-2 text-left font-semibold w-[12%]">Credit Head</th>
                          <th className="py-2 px-2 text-left font-semibold w-[12%]">Credit Item</th>
                        </tr>
                      </thead>
                      <tbody>
                        {receiptForm.lines.map((line, i) => (
                          <tr key={i} className="border-b last:border-0 hover:bg-muted/20">
                            <td className="p-1">
                              <Input
                                className="h-7 text-xs border-0 shadow-none bg-transparent focus:bg-background focus:border focus:border-input"
                                placeholder="folio"
                                value={line.ledger_folio}
                                onChange={(e) => handleReceiptLineChange(i, "ledger_folio", e.target.value)}
                              />
                            </td>
                            <td className="p-1">
                              <Input
                                className="h-7 text-xs border-0 shadow-none bg-transparent focus:bg-background focus:border focus:border-input text-right"
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="0"
                                value={line.quantity}
                                onChange={(e) => handleReceiptLineChange(i, "quantity", e.target.value)}
                              />
                            </td>
                            <td className="p-1">
                              <div className="flex gap-1">
                                <Select
                                  value={line.chemical_id}
                                  onValueChange={(v) => handleReceiptChemicalSelect(i, v)}
                                >
                                  <SelectTrigger className="h-7 text-xs border-0 shadow-none bg-transparent focus:bg-background focus:border focus:border-input flex-1">
                                    <SelectValue placeholder="Select..." />
                                  </SelectTrigger>
                                  <SelectContent>
                                    {chemicals.map((c) => (
                                      <SelectItem key={c.id} value={c.id.toString()} className="text-xs">
                                        {c.name}
                                      </SelectItem>
                                    ))}
                                  </SelectContent>
                                </Select>
                              </div>
                            </td>
                            <td className="p-1">
                              <Input
                                className="h-7 text-xs border-0 shadow-none bg-transparent focus:bg-background focus:border focus:border-input text-right font-mono"
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="0.00"
                                value={line.rate}
                                onChange={(e) => handleReceiptLineChange(i, "rate", e.target.value)}
                              />
                            </td>
                            <td className="p-1">
                              <Input
                                className="h-7 text-xs border-0 shadow-none bg-muted/30 text-right font-mono"
                                readOnly
                                value={line.amount_cedis}
                                placeholder="0"
                              />
                            </td>
                            <td className="p-1">
                              <Input
                                className="h-7 text-xs border-0 shadow-none bg-muted/30 text-right font-mono"
                                readOnly
                                value={line.amount_pesewas}
                                placeholder="00"
                              />
                            </td>
                            <td className="p-1">
                              <Input
                                className="h-7 text-xs border-0 shadow-none bg-transparent focus:bg-background focus:border focus:border-input"
                                placeholder="head"
                                value={line.credit_to_head}
                                onChange={(e) => handleReceiptLineChange(i, "credit_to_head", e.target.value)}
                              />
                            </td>
                            <td className="p-1">
                              <Input
                                className="h-7 text-xs border-0 shadow-none bg-transparent focus:bg-background focus:border focus:border-input"
                                placeholder="item"
                                value={line.credit_to_item}
                                onChange={(e) => handleReceiptLineChange(i, "credit_to_item", e.target.value)}
                              />
                            </td>
                          </tr>
                        ))}
                        <tr className="bg-muted/40 border-t font-semibold">
                          <td colSpan={4} className="px-3 py-1.5 text-xs text-right">Total</td>
                          <td className="px-2 py-1.5 text-xs text-right font-mono">{receiptTotals.cedis.toFixed(0)}</td>
                          <td className="px-2 py-1.5 text-xs text-right font-mono">{receiptTotals.pesewas.toFixed(0)}</td>
                          <td colSpan={2} />
                        </tr>
                      </tbody>
                    </table>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="mt-2 text-xs h-7"
                    onClick={() => setReceiptForm({ ...receiptForm, lines: [...receiptForm.lines, emptyReceiptLine()] })}
                  >
                    <Plus className="h-3 w-3 mr-1" />
                    Add row
                  </Button>

                  <Separator className="my-4" />

                  {/* Storekeeper + Notes */}
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">Storekeeper</Label>
                      <Select
                        value={receiptForm.storekeeper_id}
                        onValueChange={(v) => setReceiptForm({ ...receiptForm, storekeeper_id: v })}
                      >
                        <SelectTrigger className="h-8 text-sm">
                          <SelectValue placeholder="Select storekeeper" />
                        </SelectTrigger>
                        <SelectContent>
                          {users.map((u) => (
                            <SelectItem key={u.id} value={u.id.toString()}>
                              {u.full_name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <p className="text-[10px] text-muted-foreground border-t pt-1">Signature of Storekeeper</p>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">Notes</Label>
                      <Textarea
                        className="text-sm resize-none"
                        rows={2}
                        placeholder="Any additional notes (In case of returns, the C.R.I.V.S.I.V. OR T.I.V. should be attached)"
                        value={receiptForm.notes}
                        onChange={(e) => setReceiptForm({ ...receiptForm, notes: e.target.value })}
                      />
                    </div>
                  </div>
                </form>
              </ScrollArea>
              <div className="px-6 py-3 border-t bg-muted/20 flex justify-between items-center gap-3">
                <div className="text-xs text-muted-foreground">
                  Total: <span className="font-semibold font-mono">GH¢ {receiptTotals.cedis.toFixed(2)}</span>
                </div>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => setShowReceiptDialog(false)}>
                    Cancel
                  </Button>
                  <Button type="submit" form="receipt-form" size="sm" disabled={loading}>
                    {loading ? "Saving..." : "Save Receipt Voucher"}
                  </Button>
                </div>
              </div>
            </DialogContent>
          </Dialog>

          {/* Material Return */}
          <Dialog open={showReturnDialog} onOpenChange={setShowReturnDialog}>
            <DialogTrigger asChild>
              <Button size="sm" variant="outline" className="gap-1.5 text-xs">
                <RotateCcw className="h-3.5 w-3.5" />
                Material Return
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-4xl max-h-[95vh] overflow-hidden flex flex-col p-0">
              <DialogHeader className="px-6 pt-5 pb-3 border-b bg-muted/30">
                <div className="text-center">
                  <div className="text-base font-bold uppercase tracking-wide">Quality Control Division (Ghana Cocoa Board)</div>
                  <div className="text-sm font-bold uppercase tracking-wide underline mt-0.5">Material Return Book</div>
                  <div className="text-xs text-muted-foreground mt-1 italic">
                    I CERTIFY that I have returned into Store the following:
                  </div>
                </div>
              </DialogHeader>
              <ScrollArea className="flex-1 px-6 py-4">
                <form id="return-form" onSubmit={handleReturnSubmit}>
                  {/* Header */}
                  <div className="grid grid-cols-3 gap-3 mb-4">
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">Return Number</Label>
                      <Input
                        className="h-8 text-sm font-mono"
                        placeholder="e.g. 042451"
                        value={returnForm.return_number}
                        onChange={(e) => setReturnForm({ ...returnForm, return_number: e.target.value })}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">Return Date</Label>
                      <Input
                        type="date"
                        className="h-8 text-sm"
                        value={returnForm.return_date}
                        onChange={(e) => setReturnForm({ ...returnForm, return_date: e.target.value })}
                        required
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs font-medium">From (Officer)</Label>
                      <Select
                        value={returnForm.from_user_id}
                        onValueChange={(v) => setReturnForm({ ...returnForm, from_user_id: v })}
                      >
                        <SelectTrigger className="h-8 text-sm">
                          <SelectValue placeholder="Select officer" />
                        </SelectTrigger>
                        <SelectContent>
                          {users.map((u) => (
                            <SelectItem key={u.id} value={u.id.toString()}>
                              {u.full_name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>

                  <Separator className="my-3" />

                  {/* Items Table */}
                  <div className="border rounded-lg overflow-hidden">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="bg-muted/50 border-b">
                          <th className="py-2 px-2 text-left font-semibold w-[14%]">Date</th>
                          <th className="py-2 px-2 text-left font-semibold w-[12%]">Quantity</th>
                          <th className="py-2 px-2 text-left font-semibold w-[28%]">Description of Goods</th>
                          <th className="py-2 px-2 text-left font-semibold w-[14%]">Folio</th>
                          <th className="py-2 px-2 text-left font-semibold w-[32%]">Remarks</th>
                        </tr>
                      </thead>
                      <tbody>
                        {returnForm.lines.map((line, i) => (
                          <tr key={i} className="border-b last:border-0 hover:bg-muted/20">
                            <td className="p-1">
                              <Input
                                className="h-7 text-xs border-0 shadow-none bg-transparent focus:bg-background focus:border focus:border-input"
                                type="date"
                                value={line.date}
                                onChange={(e) => {
                                  const newLines = [...returnForm.lines]
                                  newLines[i] = { ...newLines[i], date: e.target.value }
                                  setReturnForm({ ...returnForm, lines: newLines })
                                }}
                              />
                            </td>
                            <td className="p-1">
                              <Input
                                className="h-7 text-xs border-0 shadow-none bg-transparent focus:bg-background focus:border focus:border-input text-right"
                                type="number"
                                min="0"
                                step="0.01"
                                placeholder="0"
                                value={line.quantity}
                                onChange={(e) => {
                                  const newLines = [...returnForm.lines]
                                  newLines[i] = { ...newLines[i], quantity: e.target.value }
                                  setReturnForm({ ...returnForm, lines: newLines })
                                }}
                              />
                            </td>
                            <td className="p-1">
                              <Select
                                value={line.chemical_id}
                                onValueChange={(v) => {
                                  const chem = chemicals.find((c) => c.id === parseInt(v))
                                  const newLines = [...returnForm.lines]
                                  newLines[i] = { ...newLines[i], chemical_id: v, description: chem?.name || "" }
                                  setReturnForm({ ...returnForm, lines: newLines })
                                }}
                              >
                                <SelectTrigger className="h-7 text-xs border-0 shadow-none bg-transparent focus:bg-background focus:border focus:border-input">
                                  <SelectValue placeholder="Select chemical..." />
                                </SelectTrigger>
                                <SelectContent>
                                  {chemicals.map((c) => (
                                    <SelectItem key={c.id} value={c.id.toString()} className="text-xs">
                                      {c.name}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </td>
                            <td className="p-1">
                              <Input
                                className="h-7 text-xs border-0 shadow-none bg-transparent focus:bg-background focus:border focus:border-input"
                                placeholder="folio"
                                value={line.ledger_folio}
                                onChange={(e) => {
                                  const newLines = [...returnForm.lines]
                                  newLines[i] = { ...newLines[i], ledger_folio: e.target.value }
                                  setReturnForm({ ...returnForm, lines: newLines })
                                }}
                              />
                            </td>
                            <td className="p-1">
                              <Input
                                className="h-7 text-xs border-0 shadow-none bg-transparent focus:bg-background focus:border focus:border-input"
                                placeholder="remarks"
                                value={line.remarks}
                                onChange={(e) => {
                                  const newLines = [...returnForm.lines]
                                  newLines[i] = { ...newLines[i], remarks: e.target.value }
                                  setReturnForm({ ...returnForm, lines: newLines })
                                }}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="mt-2 text-xs h-7"
                    onClick={() => setReturnForm({ ...returnForm, lines: [...returnForm.lines, emptyReturnLine()] })}
                  >
                    <Plus className="h-3 w-3 mr-1" />
                    Add row
                  </Button>

                  <Separator className="my-4" />

                  {/* Signatures */}
                  <div className="grid grid-cols-2 gap-6">
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Receiving Officer</Label>
                        <Select
                          value={returnForm.receiving_officer_id}
                          onValueChange={(v) => setReturnForm({ ...returnForm, receiving_officer_id: v })}
                        >
                          <SelectTrigger className="h-8 text-sm">
                            <SelectValue placeholder="Select officer" />
                          </SelectTrigger>
                          <SelectContent>
                            {users.map((u) => (
                              <SelectItem key={u.id} value={u.id.toString()}>
                                {u.full_name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p className="text-[10px] text-muted-foreground border-t pt-1">Receiving Officer</p>
                      </div>
                    </div>
                    <div className="space-y-3">
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Officer in Charge</Label>
                        <Select
                          value={returnForm.officer_in_charge_id}
                          onValueChange={(v) => setReturnForm({ ...returnForm, officer_in_charge_id: v })}
                        >
                          <SelectTrigger className="h-8 text-sm">
                            <SelectValue placeholder="Select officer" />
                          </SelectTrigger>
                          <SelectContent>
                            {users.map((u) => (
                              <SelectItem key={u.id} value={u.id.toString()}>
                                {u.full_name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <p className="text-[10px] text-muted-foreground border-t pt-1">Officer in Charge</p>
                      </div>
                      <div className="space-y-1">
                        <Label className="text-xs font-medium">Notes</Label>
                        <Textarea
                          className="text-sm resize-none"
                          rows={2}
                          placeholder="Additional notes"
                          value={returnForm.notes}
                          onChange={(e) => setReturnForm({ ...returnForm, notes: e.target.value })}
                        />
                      </div>
                    </div>
                  </div>
                </form>
              </ScrollArea>
              <div className="px-6 py-3 border-t bg-muted/20 flex justify-end gap-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setShowReturnDialog(false)}>
                  Cancel
                </Button>
                <Button type="submit" form="return-form" size="sm" disabled={loading}>
                  {loading ? "Saving..." : "Save Material Return"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {/* Data Tabs */}
      <Tabs defaultValue="issuances" className="w-full">
        <TabsList className="w-full justify-start bg-muted/50 h-9 p-1">
          <TabsTrigger value="issuances" className="text-xs h-7">
            <ArrowDownToLine className="h-3 w-3 mr-1.5" />
            Issuances
          </TabsTrigger>
          <TabsTrigger value="receipts" className="text-xs h-7">
            <Package className="h-3 w-3 mr-1.5" />
            Receipts
          </TabsTrigger>
          <TabsTrigger value="returns" className="text-xs h-7">
            <RotateCcw className="h-3 w-3 mr-1.5" />
            Material Returns
          </TabsTrigger>
        </TabsList>

        {/* ── Issuances Tab ── */}
        <TabsContent value="issuances" className="mt-3">
          <Card className="border-border">
            <CardHeader className="py-3 px-4 border-b">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <ArrowDownToLine className="h-4 w-4 text-primary" />
                Store Issue Vouchers (QCC SL No.)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {dataLoading ? (
                <div className="flex items-center justify-center h-32 text-sm text-muted-foreground">
                  <Clock className="h-4 w-4 mr-2 animate-spin" />
                  Loading...
                </div>
              ) : issuances.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-32 text-sm text-muted-foreground">
                  <FileText className="h-8 w-8 mb-2 opacity-30" />
                  No issue vouchers found
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/30 hover:bg-muted/30">
                        <TableHead className="text-xs font-semibold">SIV No.</TableHead>
                        <TableHead className="text-xs font-semibold">Chemical</TableHead>
                        <TableHead className="text-xs font-semibold text-right">Qty</TableHead>
                        <TableHead className="text-xs font-semibold text-right">Rate</TableHead>
                        <TableHead className="text-xs font-semibold text-right">Amount</TableHead>
                        <TableHead className="text-xs font-semibold">Issued To</TableHead>
                        <TableHead className="text-xs font-semibold">Date</TableHead>
                        <TableHead className="text-xs font-semibold">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {issuances.map((iss) => (
                        <TableRow key={iss.id} className="text-xs hover:bg-muted/20">
                          <TableCell className="font-mono font-medium">{(iss as any).siv_number || `SIV-${iss.id}`}</TableCell>
                          <TableCell>{(iss as any).chemicals?.name || `Chemical #${iss.chemical_id}`}</TableCell>
                          <TableCell className="text-right">{(iss as any).quantity_issued || iss.number_of_units}</TableCell>
                          <TableCell className="text-right font-mono">{formatGHS((iss as any).rate || iss.unit_price)}</TableCell>
                          <TableCell className="text-right font-mono font-semibold">{formatGHS((iss as any).amount_ghs || iss.total_cost)}</TableCell>
                          <TableCell>{(iss as any).issued_to_user?.full_name || `Officer #${iss.issued_to}`}</TableCell>
                          <TableCell>{new Date((iss as any).issue_date || iss.issuance_date || iss.created_at).toLocaleDateString("en-GB")}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${statusBadge(iss.status || "completed")}`}>
                              {iss.status || "completed"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Receipts Tab ── */}
        <TabsContent value="receipts" className="mt-3">
          <Card className="border-border">
            <CardHeader className="py-3 px-4 border-b">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <Package className="h-4 w-4 text-primary" />
                Store Receipt Vouchers (AV No.)
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {dataLoading ? (
                <div className="flex items-center justify-center h-32 text-sm text-muted-foreground">
                  <Clock className="h-4 w-4 mr-2 animate-spin" />
                  Loading...
                </div>
              ) : receipts.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-32 text-sm text-muted-foreground">
                  <FileText className="h-8 w-8 mb-2 opacity-30" />
                  No receipt vouchers found
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/30 hover:bg-muted/30">
                        <TableHead className="text-xs font-semibold">Voucher No.</TableHead>
                        <TableHead className="text-xs font-semibold">From Source</TableHead>
                        <TableHead className="text-xs font-semibold">Account Ref</TableHead>
                        <TableHead className="text-xs font-semibold text-right">Total (GH¢)</TableHead>
                        <TableHead className="text-xs font-semibold">Date</TableHead>
                        <TableHead className="text-xs font-semibold">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {receipts.map((rec) => (
                        <TableRow key={rec.id} className="text-xs hover:bg-muted/20">
                          <TableCell className="font-mono font-medium">{(rec as any).voucher_number || `AV-${rec.id}`}</TableCell>
                          <TableCell>{(rec as any).from_source || (rec as any).suppliers?.name || "-"}</TableCell>
                          <TableCell className="font-mono">{(rec as any).account_reference || "-"}</TableCell>
                          <TableCell className="text-right font-mono font-semibold">
                            {formatGHS((rec as any).total_amount_cedis || rec.total_cost || 0)}
                          </TableCell>
                          <TableCell>
                            {new Date((rec as any).voucher_date || rec.receipt_date || rec.created_at).toLocaleDateString("en-GB")}
                          </TableCell>
                          <TableCell>
                            <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${statusBadge((rec as any).status || "approved")}`}>
                              {(rec as any).status || "approved"}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* ── Material Returns Tab ── */}
        <TabsContent value="returns" className="mt-3">
          <Card className="border-border">
            <CardHeader className="py-3 px-4 border-b">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <RotateCcw className="h-4 w-4 text-primary" />
                Material Return Book
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {dataLoading ? (
                <div className="flex items-center justify-center h-32 text-sm text-muted-foreground">
                  <Clock className="h-4 w-4 mr-2 animate-spin" />
                  Loading...
                </div>
              ) : materialReturns.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-32 text-sm text-muted-foreground">
                  <FileText className="h-8 w-8 mb-2 opacity-30" />
                  No material returns found
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-muted/30 hover:bg-muted/30">
                        <TableHead className="text-xs font-semibold">Return No.</TableHead>
                        <TableHead className="text-xs font-semibold">From</TableHead>
                        <TableHead className="text-xs font-semibold">Items</TableHead>
                        <TableHead className="text-xs font-semibold">Date</TableHead>
                        <TableHead className="text-xs font-semibold">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {materialReturns.map((ret) => (
                        <TableRow key={ret.id} className="text-xs hover:bg-muted/20">
                          <TableCell className="font-mono font-medium">{ret.return_number || `MRB-${ret.id}`}</TableCell>
                          <TableCell>{ret.from_user?.full_name || `User #${ret.from_user_id}`}</TableCell>
                          <TableCell>
                            <div className="flex flex-wrap gap-1">
                              {ret.material_return_items?.slice(0, 2).map((item) => (
                                <Badge key={item.id} variant="secondary" className="text-[10px] px-1.5 py-0">
                                  {item.chemicals?.name || `Chem #${item.chemical_id}`} ({item.quantity})
                                </Badge>
                              ))}
                              {(ret.material_return_items?.length || 0) > 2 && (
                                <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                                  +{(ret.material_return_items?.length || 0) - 2} more
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell>{new Date(ret.return_date || ret.created_at).toLocaleDateString("en-GB")}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className={`text-[10px] px-1.5 py-0 ${statusBadge(ret.status)}`}>
                              {ret.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
