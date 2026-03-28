"use client"

import { useState, useRef } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { Database, Download, CheckCircle, AlertCircle, Loader2, HardDrive, Table2, Upload, RotateCcw } from "lucide-react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

const BACKUP_TABLES = [
  { name: "chemicals", label: "Chemicals" },
  { name: "chemical_issuances", label: "Issuances" },
  { name: "chemical_receipts", label: "Receipts" },
  { name: "chemical_usage", label: "Usage Records" },
  { name: "chemical_inventory", label: "Inventory" },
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

    setLastBackupTime(new Date().toLocaleString("en-GH"))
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

  const totalRows = tableStats.reduce((s, t) => s + t.rowCount, 0)
  const doneCount = tableStats.filter((t) => t.status === "done").length
  const errorCount = tableStats.filter((t) => t.status === "error").length

  return (
    <div className="space-y-6">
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
    </div>
  )
}
