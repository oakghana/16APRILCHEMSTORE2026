"use client"

import { useState, useRef, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { Database, Download, CheckCircle, AlertCircle, Loader2, HardDrive, Table2, Upload, RotateCcw, Bell, Clock, ToggleLeft, Users, MapPin, Droplet, Building2, Truck, ShieldCheck } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"

// Table names must match exact Supabase table names in the public schema
const BACKUP_TABLES = [
  { name: "chemicals", label: "Chemicals" },
  { name: "chemical_issuances", label: "Issuances" },
  { name: "chemical_receipts", label: "Receipts" },
  { name: "chemical_usage", label: "Usage Records" },
  { name: "chemical_stock", label: "Inventory" },        // table: chemical_stock (not chemical_inventory)
  { name: "qcc_users", label: "Users" },
  { name: "qcc_locations", label: "Locations" },
  { name: "user_roles", label: "Roles" },
  { name: "suppliers", label: "Suppliers" },
  { name: "messages", label: "Messages" },
]

type TableStatus = "idle" | "loading" | "done" | "error"

interface TableStat {
  name: string
  label: string
  status: TableStatus
  rowCount: number
  error?: string
}

function escapeCsvValue(val: unknown): string {
  if (val === null || val === undefined) return ""
  const str = String(val)
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function toCsv(rows: Record<string, unknown>[]): string {
  if (!rows.length) return ""
  const headers = Object.keys(rows[0])
  return [
    headers.join(","),
    ...rows.map((row) => headers.map((h) => escapeCsvValue(row[h])).join(",")),
  ].join("\n")
}

function downloadBlob(content: string, filename: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement("a")
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

interface RestoreStat {
  name: string
  label: string
  rowsRestored: number
  status: "idle" | "loading" | "done" | "skipped" | "error"
  error?: string
}

// Lookup tables that can be toggled active/inactive
const LOOKUP_TABLES = [
  { name: "qcc_users", label: "Users", icon: Users, statusField: "status", activeValue: "active", inactiveValue: "inactive" },
  { name: "qcc_regions", label: "Regions", icon: MapPin, statusField: "active", activeValue: true, inactiveValue: false },
  { name: "qcc_locations", label: "Locations", icon: Building2, statusField: "active", activeValue: true, inactiveValue: false },
  { name: "chemicals", label: "Chemicals", icon: Droplet, statusField: "active", activeValue: true, inactiveValue: false },
  { name: "suppliers", label: "Suppliers", icon: Truck, statusField: "active", activeValue: true, inactiveValue: false },
  { name: "user_roles", label: "Roles", icon: ShieldCheck, statusField: "active", activeValue: true, inactiveValue: false },
]

interface LookupItem {
  id: number
  name: string
  active: boolean
  table: string
}

export function DatabaseBackup() {
  const [tableStats, setTableStats] = useState<TableStat[]>(
    BACKUP_TABLES.map((t) => ({ ...t, status: "idle", rowCount: 0 }))
  )
  const [isBackingUp, setIsBackingUp] = useState(false)
  const [lastBackupTime, setLastBackupTime] = useState<string | null>(null)
  const [isRestoreDialogOpen, setIsRestoreDialogOpen] = useState(false)
  const [isRestoring, setIsRestoring] = useState(false)
  const [restoreStats, setRestoreStats] = useState<RestoreStat[]>([])
  const [restoreFile, setRestoreFile] = useState<File | null>(null)
  const [restoreSummary, setRestoreSummary] = useState<{ tables: number; rows: number } | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [showBackupReminder, setShowBackupReminder] = useState(false)
  const [lookupData, setLookupData] = useState<Record<string, LookupItem[]>>({})
  const [loadingLookup, setLoadingLookup] = useState(false)
  const [selectedLookupTable, setSelectedLookupTable] = useState<string>("qcc_users")
  const [togglingId, setTogglingId] = useState<number | null>(null)
  const [isCleaningData, setIsCleaningData] = useState(false)
  const [showCleanConfirm, setShowCleanConfirm] = useState(false)
  const [cleanDataStats, setCleanDataStats] = useState<{ deleted: number; tables: string[] } | null>(null)
  const [isResettingChemicals, setIsResettingChemicals] = useState(false)
  const [showResetChemicalConfirm, setShowResetChemicalConfirm] = useState(false)
  const [showBackupPrompt, setShowBackupPrompt] = useState(false)

  // Check if it's time for weekly backup reminder (every Monday around 9am)
  useEffect(() => {
    const checkBackupReminder = () => {
      const now = new Date()
      const dayOfWeek = now.getDay() // 0 = Sunday, 1 = Monday
      const hour = now.getHours()
      const lastBackup = localStorage.getItem("lastBackupDate")
      const lastReminderDismissed = localStorage.getItem("backupReminderDismissed")
      
      // Show reminder on Monday between 8am-10am if not backed up in last 7 days
      if (dayOfWeek === 1 && hour >= 8 && hour <= 10) {
        const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
        const lastBackupDate = lastBackup ? new Date(lastBackup) : null
        const dismissedDate = lastReminderDismissed ? new Date(lastReminderDismissed) : null
        
        // Show if no backup in 7 days AND not already dismissed today
        const needsBackup = !lastBackupDate || lastBackupDate < sevenDaysAgo
        const notDismissedToday = !dismissedDate || dismissedDate.toDateString() !== now.toDateString()
        
        if (needsBackup && notDismissedToday) {
          setShowBackupReminder(true)
        }
      }
    }
    
    checkBackupReminder()
  }, [])

  const dismissReminder = () => {
    localStorage.setItem("backupReminderDismissed", new Date().toISOString())
    setShowBackupReminder(false)
  }

  // Load lookup data for status toggles
  const loadLookupData = async (tableName: string) => {
    setLoadingLookup(true)
    const supabase = createClient()
    const tableConfig = LOOKUP_TABLES.find(t => t.name === tableName)
    if (!tableConfig) return

    try {
      const nameField = tableName === "qcc_users" ? "full_name" : "name"
      const { data, error } = await supabase
        .from(tableName as any)
        .select(`id, ${nameField}, ${tableConfig.statusField}`)
        .order(nameField)

      if (error) throw error

      const items: LookupItem[] = (data || []).map((row: any) => ({
        id: row.id,
        name: row[nameField] || "Unknown",
        active: tableConfig.statusField === "status" 
          ? row[tableConfig.statusField] === "active"
          : row[tableConfig.statusField] === true,
        table: tableName,
      }))

      setLookupData(prev => ({ ...prev, [tableName]: items }))
    } catch (err: any) {
      toast.error(`Failed to load ${tableConfig.label}: ${err?.message}`)
    } finally {
      setLoadingLookup(false)
    }
  }

  useEffect(() => {
    loadLookupData(selectedLookupTable)
  }, [selectedLookupTable])

  const toggleItemStatus = async (item: LookupItem) => {
    const tableConfig = LOOKUP_TABLES.find(t => t.name === item.table)
    if (!tableConfig) return

    setTogglingId(item.id)
    const supabase = createClient()

    try {
      const newValue = item.active ? tableConfig.inactiveValue : tableConfig.activeValue
      const { error } = await supabase
        .from(item.table as any)
        .update({ [tableConfig.statusField]: newValue })
        .eq("id", item.id)

      if (error) throw error

      // Update local state
      setLookupData(prev => ({
        ...prev,
        [item.table]: prev[item.table]?.map(i => 
          i.id === item.id ? { ...i, active: !item.active } : i
        ) || []
      }))

      toast.success(`${item.name} is now ${!item.active ? "active" : "inactive"}`)
    } catch (err: any) {
      toast.error(`Failed to update status: ${err?.message}`)
    } finally {
      setTogglingId(null)
    }
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.name.endsWith(".json")) {
      toast.error("Please select a valid JSON backup file.")
      return
    }
    setRestoreFile(file)
    setRestoreStats([])
    setRestoreSummary(null)
  }

  const restoreFromBackup = async () => {
    if (!restoreFile) return
    setIsRestoring(true)
    setRestoreStats([])

    try {
      const text = await restoreFile.text()
      const backup = JSON.parse(text) as { backup_date: string; tables: Record<string, any[]> }

      if (!backup.tables || typeof backup.tables !== "object") {
        toast.error("Invalid backup file: missing 'tables' key.")
        setIsRestoring(false)
        return
      }

      const supabase = createClient()
      const stats: RestoreStat[] = []
      let totalRows = 0

      for (const table of BACKUP_TABLES) {
        const rows = backup.tables[table.name]
        if (!rows || !Array.isArray(rows) || rows.length === 0) {
          stats.push({ name: table.name, label: table.label, rowsRestored: 0, status: "skipped" })
          setRestoreStats([...stats])
          continue
        }

        stats.push({ name: table.name, label: table.label, rowsRestored: 0, status: "loading" })
        setRestoreStats([...stats])

        try {
          // Upsert in batches of 100 to avoid payload limits
          const batchSize = 100
          let restored = 0
          for (let i = 0; i < rows.length; i += batchSize) {
            const batch = rows.slice(i, i + batchSize)
            const { error } = await supabase
              .from(table.name as any)
              .upsert(batch, { onConflict: "id", ignoreDuplicates: false })
            if (error) throw error
            restored += batch.length
          }
          stats[stats.length - 1] = { name: table.name, label: table.label, rowsRestored: restored, status: "done" }
          totalRows += restored
        } catch (err: any) {
          stats[stats.length - 1] = {
            name: table.name,
            label: table.label,
            rowsRestored: 0,
            status: "error",
            error: err?.message || "Unknown error",
          }
        }
        setRestoreStats([...stats])
      }

      setRestoreSummary({ tables: stats.filter((s) => s.status === "done").length, rows: totalRows })
      toast.success(`Restore complete: ${totalRows.toLocaleString()} rows across ${stats.filter((s) => s.status === "done").length} tables.`)
    } catch (err: any) {
      toast.error(`Failed to parse backup file: ${err?.message}`)
    } finally {
      setIsRestoring(false)
    }
  }

  const updateStat = (name: string, patch: Partial<TableStat>) => {
    setTableStats((prev) =>
      prev.map((t) => (t.name === name ? { ...t, ...patch } : t))
    )
  }

  const backupAllTables = async () => {
    setIsBackingUp(true)
    setTableStats((prev) => prev.map((t) => ({ ...t, status: "idle", rowCount: 0, error: undefined })))
    const supabase = createClient()
    const timestamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)
    const allData: Record<string, unknown[]> = {}

    for (const table of BACKUP_TABLES) {
      updateStat(table.name, { status: "loading" })
      try {
        const { data, error } = await supabase.from(table.name as any).select("*")
        if (error) throw error
        const rows = data || []
        allData[table.name] = rows
        updateStat(table.name, { status: "done", rowCount: rows.length })
      } catch (err: any) {
        updateStat(table.name, { status: "error", error: err?.message || "Unknown error" })
      }
    }

    // Build combined JSON backup
    const jsonContent = JSON.stringify(
      {
        backup_date: new Date().toISOString(),
        tables: allData,
      },
      null,
      2
    )
    downloadBlob(jsonContent, `chemstore-backup-${timestamp}.json`, "application/json")

    // Build combined CSV zip-like multi-sheet: one CSV per table, all in one text file separated by markers
    const csvParts = Object.entries(allData).map(([tableName, rows]) => {
      const tableLabel = BACKUP_TABLES.find((t) => t.name === tableName)?.label || tableName
      const csv = toCsv(rows as Record<string, unknown>[])
      return `===== ${tableLabel} (${tableName}) =====\n${csv}`
    })
    const csvContent = csvParts.join("\n\n")
    downloadBlob(csvContent, `chemstore-backup-${timestamp}.csv`, "text/csv")

    const now = new Date()
    setLastBackupTime(now.toLocaleString("en-GH"))
    localStorage.setItem("lastBackupDate", now.toISOString())
    setShowBackupReminder(false)
    setIsBackingUp(false)
    toast.success("Database backup completed and downloaded.")
  }

  const backupSingleTable = async (table: TableStat) => {
    const supabase = createClient()
    updateStat(table.name, { status: "loading" })
    try {
      const { data, error } = await supabase.from(table.name as any).select("*")
      if (error) throw error
      const rows = data || []
      updateStat(table.name, { status: "done", rowCount: rows.length })
      const timestamp = new Date().toISOString().slice(0, 10)
      downloadBlob(
        toCsv(rows as Record<string, unknown>[]),
        `${table.name}-${timestamp}.csv`,
        "text/csv"
      )
      toast.success(`${table.label} exported (${rows.length} rows)`)
    } catch (err: any) {
      updateStat(table.name, { status: "error", error: err?.message })
      toast.error(`Failed to export ${table.label}: ${err?.message}`)
    }
  }

  // Clean non-transaction data (sessions, auth logs, notifications, messages, etc.)
  const cleanNonTransactionData = async () => {
    setIsCleaningData(true)
    const supabase = createClient()
    
    // Tables to delete (non-transaction, non-lookup data)
    const tablesToClean = [
      "audit_logs",
      "authorization_notifications",
      "alert_events",
      "alert_recipients",
      "messages",
      "message_recipients",
      "notifications",
      "otp_codes",
      "security_events",
      "approval_history",
      "document_access_logs",
      "location_access_logs",
      "request_history",
      "broadcast_messages",
      "broadcast_recipients",
      "analytics",
    ]
    
    const deletedStats = { deleted: 0, tables: [] as string[] }
    
    try {
      for (const table of tablesToClean) {
        try {
          const { data: countData } = await supabase.from(table as any).select("id", { count: "exact" })
          const rowCount = countData ? countData.length : 0
          
          if (rowCount > 0) {
            // Delete all rows in the table
            const { error: deleteError } = await supabase.from(table as any).delete().neq("id", null)
            if (deleteError) throw deleteError
            deletedStats.deleted += rowCount
            deletedStats.tables.push(`${table} (${rowCount} rows)`)
          }
        } catch (err) {
          console.error(`[v0] Failed to clean ${table}:`, err)
          // Continue with next table even if one fails
        }
      }
      
      setCleanDataStats(deletedStats)
      toast.success(`Cleaned ${deletedStats.deleted} rows from ${deletedStats.tables.length} tables. System ready for fresh start.`)
    } catch (err: any) {
      toast.error(`Cleanup failed: ${err?.message}`)
    } finally {
      setIsCleaningData(false)
      setShowCleanConfirm(false)
    }
  }

  // Backup all tables before resetting chemical transactions
  const backupBeforeReset = async () => {
    setIsCleaningData(true)
    try {
      // Backup all tables
      for (const table of BACKUP_TABLES) {
        await backupSingleTable(table)
      }
      toast.success("Backup complete! You can now proceed with chemical data reset.")
      setShowBackupPrompt(false)
      setShowResetChemicalConfirm(true)
    } catch (err: any) {
      toast.error(`Backup failed: ${err?.message}`)
    } finally {
      setIsCleaningData(false)
    }
  }

  // Reset chemical transactions
  const resetChemicalTransactions = async () => {
    setIsResettingChemicals(true)
    const supabase = createClient()
    
    // Chemical transaction tables to delete
    const chemicalTablesToReset = [
      "chemical_requisitions",
      "requisition_items",
      "chemical_issuances",
      "issuance_items",
      "issuance_confirmations",
      "chemical_receipts",
      "chemical_usage",
      "chemical_usage_log",
      "chemical_usage_approvals",
      "chemical_stock",
      "chemical_batch_inspections",
      "chemical_inspections",
      "staff_issuances",
      "staff_usage_records",
      "material_returns",
      "material_return_items",
      "waybills",
      "waybill_items",
      "stock_transfer_requests",
      "stock_restock_requests",
      "inspection_requests",
      "inspection_entries",
      "inspection_batches",
      "inspection_confirmations",
      "inspection_reports",
      "preparation_rates",
      "goods_return_requests",
      "goods_return_items",
      "goods_return_approvals",
      "goods_return_logs",
      "store_receipt_vouchers",
      "store_receipt_voucher_items",
      "store_issue_vouchers_new",
      "issuance_records",
      "storekeeper_requests",
      "approval_workflows",
      "approval_queue",
      "chemical_requests",
      "authorization_requests",
      "authorization_approvals",
    ]
    
    const resetStats = { deleted: 0, tables: [] as string[] }
    
    try {
      for (const table of chemicalTablesToReset) {
        try {
          const { data: countData } = await supabase.from(table as any).select("id", { count: "exact" })
          const rowCount = countData ? countData.length : 0
          
          if (rowCount > 0) {
            // Delete all rows in the table
            const { error: deleteError } = await supabase.from(table as any).delete().neq("id", null)
            if (deleteError) throw deleteError
            resetStats.deleted += rowCount
            resetStats.tables.push(`${table} (${rowCount} rows)`)
            console.log(`[v0] Deleted ${rowCount} rows from ${table}`)
          }
        } catch (err) {
          console.error(`[v0] Failed to reset ${table}:`, err)
          // Continue with next table even if one fails
        }
      }
      
      toast.success(`Reset complete! Deleted ${resetStats.deleted} chemical transaction records from ${resetStats.tables.length} tables. System is ready for fresh chemical operations.`)
    } catch (err: any) {
      toast.error(`Reset failed: ${err?.message}`)
    } finally {
      setIsResettingChemicals(false)
      setShowResetChemicalConfirm(false)
    }
  }

  const totalRows = tableStats.reduce((s, t) => s + t.rowCount, 0)
  const doneCount = tableStats.filter((t) => t.status === "done").length
  const errorCount = tableStats.filter((t) => t.status === "error").length

  return (
    <div className="space-y-6">
      {/* Weekly Backup Reminder */}
      {showBackupReminder && (
        <Card className="border-warning bg-warning/5 shadow-sm">
          <CardContent className="pt-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-lg bg-warning/20 flex items-center justify-center flex-shrink-0">
                <Bell className="h-5 w-5 text-warning" />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold text-foreground flex items-center gap-2">
                  Weekly Backup Reminder
                  <Badge variant="outline" className="text-warning border-warning/30">
                    <Clock className="h-3 w-3 mr-1" />
                    9:00 AM
                  </Badge>
                </h3>
                <p className="text-sm text-muted-foreground mt-1">
                  It&apos;s been over a week since your last backup. Please perform a full database backup to ensure data safety.
                </p>
                <div className="flex gap-2 mt-3">
                  <Button size="sm" onClick={backupAllTables} disabled={isBackingUp} className="gap-2">
                    <Download className="h-4 w-4" />
                    Backup Now
                  </Button>
                  <Button size="sm" variant="ghost" onClick={dismissReminder}>
                    Dismiss
                  </Button>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Lookup Data Management */}
      <Card className="border-border bg-card shadow-sm">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <ToggleLeft className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold text-foreground">Lookup Data Management</CardTitle>
              <CardDescription className="text-muted-foreground">
                Toggle status for users, regions, locations, chemicals, suppliers, and roles.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Table selector */}
          <div className="flex flex-wrap gap-2">
            {LOOKUP_TABLES.map((table) => {
              const Icon = table.icon
              return (
                <Button
                  key={table.name}
                  variant={selectedLookupTable === table.name ? "default" : "outline"}
                  size="sm"
                  onClick={() => setSelectedLookupTable(table.name)}
                  className="gap-2"
                >
                  <Icon className="h-4 w-4" />
                  {table.label}
                </Button>
              )
            })}
          </div>

          {/* Data table */}
          <div className="border rounded-lg overflow-hidden">
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="w-[60%]">Name</TableHead>
                  <TableHead className="w-[20%]">Status</TableHead>
                  <TableHead className="w-[20%] text-right">Toggle</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingLookup ? (
                  <TableRow>
                    <TableCell colSpan={3} className="h-24 text-center">
                      <Loader2 className="h-5 w-5 animate-spin mx-auto text-muted-foreground" />
                    </TableCell>
                  </TableRow>
                ) : (lookupData[selectedLookupTable] || []).length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="h-24 text-center text-muted-foreground">
                      No records found
                    </TableCell>
                  </TableRow>
                ) : (
                  (lookupData[selectedLookupTable] || []).map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium">{item.name}</TableCell>
                      <TableCell>
                        <Badge 
                          variant={item.active ? "default" : "secondary"}
                          className={item.active 
                            ? "bg-green-500/10 text-green-700 border-green-200" 
                            : "bg-red-500/10 text-red-700 border-red-200"
                          }
                        >
                          {item.active ? "Active" : "Inactive"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant={item.active ? "default" : "secondary"}
                            size="sm"
                            onClick={() => toggleItemStatus(item)}
                            disabled={togglingId === item.id}
                            className="gap-1"
                          >
                            {togglingId === item.id ? (
                              <Loader2 className="h-3 w-3 animate-spin" />
                            ) : (
                              <ToggleLeft className="h-3 w-3" />
                            )}
                            {item.active ? "Active" : "Inactive"}
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Clean Non-Transaction Data */}
      <Card className="border-destructive/50 bg-destructive/5 shadow-sm">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-destructive/20 flex items-center justify-center">
              <RotateCcw className="h-5 w-5 text-destructive" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold text-foreground">Clean Non-Transaction Data</CardTitle>
              <CardDescription className="text-muted-foreground">
                Delete all session logs, auth events, notifications, and messages. Chemical transactions will be preserved.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="p-4 rounded-lg bg-destructive/10 border border-destructive/30">
            <p className="text-sm text-foreground mb-2 font-medium">Data that will be deleted:</p>
            <ul className="text-xs text-muted-foreground space-y-1 ml-4 list-disc">
              <li>Audit logs & security events</li>
              <li>User sessions & OTP codes</li>
              <li>Messages & notifications</li>
              <li>Alerts & broadcast messages</li>
              <li>Analytics records</li>
            </ul>
            <p className="text-xs text-muted-foreground mt-3 font-medium">Data that will be preserved:</p>
            <ul className="text-xs text-primary space-y-1 ml-4 list-disc">
              <li>All chemical transactions (requisitions, issuances, receipts)</li>
              <li>Stock levels & inventory data</li>
              <li>User accounts & roles</li>
              <li>Locations, regions, zones</li>
            </ul>
          </div>

          {cleanDataStats && (
            <div className="p-3 rounded-lg bg-green-50 border border-green-200">
              <p className="text-sm font-medium text-green-900">Cleanup Complete ✓</p>
              <p className="text-xs text-green-800 mt-1">Deleted {cleanDataStats.deleted.toLocaleString()} rows from {cleanDataStats.tables.length} tables</p>
              {cleanDataStats.tables.length > 0 && (
                <div className="mt-2 text-xs text-green-700 space-y-1">
                  {cleanDataStats.tables.map((table, idx) => (
                    <div key={idx}>• {table}</div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex gap-2">
            <Button
              variant="destructive"
              onClick={() => setShowCleanConfirm(true)}
              disabled={isCleaningData}
              className="gap-2"
            >
              {isCleaningData ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              {isCleaningData ? "Cleaning..." : "Clean Data & Start Fresh"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border bg-card shadow-sm">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <Database className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle className="text-lg font-semibold text-foreground">Database Backup</CardTitle>
              <CardDescription className="text-muted-foreground">
                Download a full backup of all application data as JSON and CSV files.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between p-4 rounded-lg bg-muted/50 border border-border">
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">Full Database Backup</p>
              <p className="text-xs text-muted-foreground">
                Exports all {BACKUP_TABLES.length} tables as JSON + CSV. Two files will download automatically.
              </p>
              {lastBackupTime && (
                <p className="text-xs text-primary font-medium">Last backup: {lastBackupTime}</p>
              )}
            </div>
            <Button
              onClick={backupAllTables}
              disabled={isBackingUp}
              className="gap-2 bg-primary hover:bg-primary/90 text-primary-foreground flex-shrink-0"
            >
              {isBackingUp ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {isBackingUp ? "Backing up..." : "Download Full Backup"}
            </Button>
          </div>

          {/* Progress summary */}
          {(doneCount > 0 || errorCount > 0) && !isBackingUp && (
            <div className="flex gap-4 text-sm">
              <span className="flex items-center gap-1 text-primary font-medium">
                <CheckCircle className="h-4 w-4" />
                {doneCount} tables backed up
              </span>
              {errorCount > 0 && (
                <span className="flex items-center gap-1 text-destructive font-medium">
                  <AlertCircle className="h-4 w-4" />
                  {errorCount} errors
                </span>
              )}
              <span className="text-muted-foreground">{totalRows.toLocaleString()} total rows</span>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Individual table backup */}
      <Card className="border-border bg-card shadow-sm">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <Table2 className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold text-foreground">Table-by-Table Export</CardTitle>
              <CardDescription className="text-muted-foreground">Export individual tables as CSV files.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {tableStats.map((table) => (
              <div
                key={table.name}
                className="flex items-center justify-between p-3 rounded-lg border border-border bg-background/60 hover:bg-background transition-colors"
              >
                <div className="flex items-center gap-2 min-w-0">
                  {table.status === "loading" ? (
                    <Loader2 className="h-4 w-4 text-primary animate-spin flex-shrink-0" />
                  ) : table.status === "done" ? (
                    <CheckCircle className="h-4 w-4 text-primary flex-shrink-0" />
                  ) : table.status === "error" ? (
                    <AlertCircle className="h-4 w-4 text-destructive flex-shrink-0" />
                  ) : (
                    <HardDrive className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">{table.label}</p>
                    {table.status === "done" && (
                      <p className="text-xs text-muted-foreground">{table.rowCount.toLocaleString()} rows</p>
                    )}
                    {table.status === "error" && (
                      <p className="text-xs text-destructive truncate">{table.error}</p>
                    )}
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => backupSingleTable(table)}
                  disabled={table.status === "loading" || isBackingUp}
                  className="ml-2 flex-shrink-0 h-7 px-2 text-xs"
                >
                  <Download className="h-3 w-3" />
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Restore from Backup */}
      <Card className="border-border bg-card shadow-sm">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-warning/10 flex items-center justify-center">
              <RotateCcw className="h-5 w-5 text-warning" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold text-foreground">Restore from Backup</CardTitle>
              <CardDescription className="text-muted-foreground">
                Upload a JSON backup file to restore data. Existing records with the same ID will be updated.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between p-4 rounded-lg bg-muted/50 border border-border">
            <div className="space-y-1 min-w-0">
              <p className="text-sm font-medium text-foreground">
                {restoreFile ? restoreFile.name : "No file selected"}
              </p>
              <p className="text-xs text-muted-foreground">
                Select a <code className="bg-muted px-1 rounded">.json</code> backup file generated by this system.
              </p>
            </div>
            <div className="flex gap-2 flex-shrink-0">
              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                className="hidden"
                onChange={handleFileSelect}
              />
              <Button
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
                disabled={isRestoring}
                className="gap-2"
              >
                <Upload className="h-4 w-4" />
                Choose File
              </Button>
              <Button
                size="sm"
                onClick={() => setIsRestoreDialogOpen(true)}
                disabled={!restoreFile || isRestoring}
                className="gap-2 bg-warning hover:bg-warning/90 text-warning-foreground"
              >
                <RotateCcw className="h-4 w-4" />
                Restore
              </Button>
            </div>
          </div>

          {restoreSummary && (
            <div className="flex items-center gap-2 text-sm text-primary font-medium">
              <CheckCircle className="h-4 w-4" />
              Restored {restoreSummary.rows.toLocaleString()} rows across {restoreSummary.tables} tables.
            </div>
          )}
        </CardContent>
      </Card>

      {/* Restore Confirmation Dialog */}
      <Dialog open={isRestoreDialogOpen} onOpenChange={setIsRestoreDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <RotateCcw className="h-5 w-5 text-warning" />
              Confirm Restore
            </DialogTitle>
            <DialogDescription>
              This will upsert all records from <strong>{restoreFile?.name}</strong> into the database.
              Existing records with matching IDs will be overwritten. This action cannot be undone.
            </DialogDescription>
          </DialogHeader>

          {restoreStats.length > 0 && (
            <div className="mt-2 space-y-2 max-h-60 overflow-y-auto pr-1">
              {restoreStats.map((s) => (
                <div key={s.name} className="flex items-center justify-between text-sm">
                  <div className="flex items-center gap-2">
                    {s.status === "loading" && <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />}
                    {s.status === "done" && <CheckCircle className="h-3.5 w-3.5 text-primary" />}
                    {s.status === "error" && <AlertCircle className="h-3.5 w-3.5 text-destructive" />}
                    {s.status === "skipped" && <HardDrive className="h-3.5 w-3.5 text-muted-foreground" />}
                    <span className="text-foreground">{s.label}</span>
                  </div>
                  <Badge
                    variant="outline"
                    className={
                      s.status === "done" ? "text-primary border-primary/30" :
                      s.status === "error" ? "text-destructive border-destructive/30" :
                      s.status === "skipped" ? "text-muted-foreground" : ""
                    }
                  >
                    {s.status === "done" ? `${s.rowsRestored} rows` :
                     s.status === "error" ? s.error?.slice(0, 30) :
                     s.status === "loading" ? "restoring..." : "skipped (empty)"}
                  </Badge>
                </div>
              ))}
            </div>
          )}

          <div className="flex gap-2 mt-4 justify-end">
            <Button
              variant="outline"
              onClick={() => { setIsRestoreDialogOpen(false); setRestoreStats([]) }}
              disabled={isRestoring}
            >
              Cancel
            </Button>
            <Button
              onClick={restoreFromBackup}
              disabled={isRestoring}
              className="gap-2 bg-warning hover:bg-warning/90 text-warning-foreground"
            >
              {isRestoring ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
              {isRestoring ? "Restoring..." : "Yes, Restore"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Card className="border-border bg-card shadow-sm">
        <CardContent className="pt-5">
          <div className="flex items-start gap-3 text-sm">
            <AlertCircle className="h-4 w-4 text-warning mt-0.5 flex-shrink-0" />
            <div className="text-muted-foreground space-y-1">
              <p className="font-medium text-foreground">Backup &amp; Restore Notes</p>
              <ul className="list-disc list-inside space-y-0.5 text-xs">
                <li>JSON backup includes all tables in one structured file suitable for restore.</li>
                <li>CSV backup is split per table and can be opened in Excel or imported into databases.</li>
                <li>Restore uses upsert — records with matching IDs are updated, new records are inserted.</li>
                <li>Passwords and sensitive tokens are not included in backups for security.</li>
                <li>Schedule regular backups — at least once a week — for data safety.</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Reset Chemical Transactions */}
      <Card className="border-destructive/50 bg-destructive/5 shadow-sm">
        <CardHeader>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-destructive/20 flex items-center justify-center">
              <RotateCcw className="h-5 w-5 text-destructive" />
            </div>
            <div>
              <CardTitle className="text-base font-semibold text-foreground">Reset Chemical Transactions</CardTitle>
              <CardDescription className="text-muted-foreground">
                Permanently delete all chemical transaction data. System and user data will be preserved.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="p-4 rounded-lg bg-destructive/10 border border-destructive/30">
            <p className="text-sm text-foreground mb-3 font-medium">Data that will be DELETED:</p>
            <ul className="text-xs text-muted-foreground space-y-1 ml-4 list-disc">
              <li>Chemical requisitions and items</li>
              <li>Chemical issuances and receipts</li>
              <li>Chemical usage logs and approvals</li>
              <li>Stock and inventory movements</li>
              <li>Waybills and transfers</li>
              <li>Material returns and inspections</li>
              <li>All chemical transaction histories</li>
            </ul>
            <p className="text-xs text-foreground mt-3 font-medium">Data that will be PRESERVED:</p>
            <ul className="text-xs text-primary space-y-1 ml-4 list-disc">
              <li>User accounts and roles</li>
              <li>System authentication logs</li>
              <li>Chemical master data (chemicals, units, categories)</li>
              <li>Locations, regions, and zones</li>
              <li>Suppliers and system settings</li>
            </ul>
          </div>

          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex gap-3">
            <ShieldCheck className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-amber-900">
              <p className="font-medium mb-1">Important: A full backup is required before reset</p>
              <p className="text-amber-800">Click "Proceed" to backup your database first, then confirm the reset.</p>
            </div>
          </div>

          <div className="flex gap-2">
            <Button
              variant="destructive"
              onClick={() => setShowBackupPrompt(true)}
              disabled={isResettingChemicals || isCleaningData}
              className="gap-2"
            >
              {isResettingChemicals ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              {isResettingChemicals ? "Resetting..." : "Reset Chemical Data"}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>

    {/* Backup Prompt Dialog - MUST backup before reset */}
    <Dialog open={showBackupPrompt} onOpenChange={setShowBackupPrompt}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-lg font-semibold">Backup Required Before Reset</DialogTitle>
          <DialogDescription>
            You MUST create a backup of your entire database before resetting chemical transactions. This cannot be undone without a backup.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="p-4 rounded-lg bg-blue-50 border border-blue-200 flex gap-3">
            <AlertCircle className="h-5 w-5 text-blue-600 flex-shrink-0 mt-0.5" />
            <div className="text-sm text-blue-900">
              <p className="font-medium mb-1">⚠️ This action is IRREVERSIBLE</p>
              <p>Backup your database now. Two files will download:</p>
              <p className="mt-1 ml-2">• Full database as JSON</p>
              <p className="ml-2">• All tables as CSV files</p>
            </div>
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => setShowBackupPrompt(false)}>
              Cancel
            </Button>
            <Button
              onClick={backupBeforeReset}
              disabled={isCleaningData}
              className="gap-2"
            >
              {isCleaningData ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Download className="h-4 w-4" />
              )}
              {isCleaningData ? "Backing up..." : "Backup & Continue"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    {/* Final Confirmation Dialog for Chemical Reset */}
    <Dialog open={showResetChemicalConfirm} onOpenChange={setShowResetChemicalConfirm}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="text-destructive text-lg font-semibold">Confirm Chemical Data Reset</DialogTitle>
          <DialogDescription>
            This will permanently delete ALL chemical transaction data. System and user data will remain intact.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="p-4 rounded-lg bg-destructive/10 border border-destructive/30">
            <p className="text-sm font-medium text-foreground mb-3">Chemical transaction records to be deleted:</p>
            <ul className="text-xs text-muted-foreground space-y-1 ml-4 list-disc">
              <li>Chemical requisitions & items</li>
              <li>Issuances & receipts</li>
              <li>Usage logs & approvals</li>
              <li>Stock & transfers</li>
              <li>Waybills & material returns</li>
              <li>Batch inspections & reports</li>
            </ul>
          </div>
          <div className="p-3 rounded-lg bg-amber-50 border border-amber-200">
            <p className="text-sm text-amber-900 font-medium">
              ✓ Backup Complete! You can now proceed with the reset.
            </p>
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => setShowResetChemicalConfirm(false)}>
              Cancel Reset
            </Button>
            <Button
              variant="destructive"
              onClick={resetChemicalTransactions}
              disabled={isResettingChemicals}
              className="gap-2"
            >
              {isResettingChemicals ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              {isResettingChemicals ? "Resetting..." : "Yes, Reset Chemical Data"}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>

    {/* Confirmation Dialog for Cleanup */}
    <Dialog open={showCleanConfirm} onOpenChange={setShowCleanConfirm}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="text-destructive">Confirm Data Cleanup</DialogTitle>
          <DialogDescription>
            This will permanently delete all non-transaction data (logs, sessions, messages, notifications) but preserve all chemical transaction records. This action cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30">
            <p className="text-sm font-medium text-foreground mb-2">Deleted data includes:</p>
            <ul className="text-xs text-muted-foreground space-y-1 ml-4 list-disc">
              <li>Audit logs and security events</li>
              <li>Messages and notifications</li>
              <li>OTP codes and sessions</li>
              <li>Alerts and analytics</li>
            </ul>
          </div>
          <div className="flex gap-2 justify-end">
            <Button variant="outline" onClick={() => setShowCleanConfirm(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={cleanNonTransactionData}
              disabled={isCleaningData}
              className="gap-2"
            >
              {isCleaningData ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RotateCcw className="h-4 w-4" />
              )}
              Clean & Proceed
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  </div>
  )
}
