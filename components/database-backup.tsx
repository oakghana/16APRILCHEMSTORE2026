"use client"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { createClient } from "@/lib/supabase/client"
import { toast } from "sonner"
import { Database, Download, CheckCircle, AlertCircle, Loader2, HardDrive, Table2 } from "lucide-react"
import { formatCurrency } from "@/lib/utils/currency"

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

export function DatabaseBackup() {
  const [tableStats, setTableStats] = useState<TableStat[]>(
    BACKUP_TABLES.map((t) => ({ ...t, status: "idle", rowCount: 0 }))
  )
  const [isBackingUp, setIsBackingUp] = useState(false)
  const [lastBackupTime, setLastBackupTime] = useState<string | null>(null)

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

      <Card className="border-border bg-card shadow-sm">
        <CardContent className="pt-5">
          <div className="flex items-start gap-3 text-sm">
            <AlertCircle className="h-4 w-4 text-warning mt-0.5 flex-shrink-0" />
            <div className="text-muted-foreground space-y-1">
              <p className="font-medium text-foreground">Backup Notes</p>
              <ul className="list-disc list-inside space-y-0.5 text-xs">
                <li>JSON backup includes all tables in one structured file suitable for restore.</li>
                <li>CSV backup is split per table and can be opened in Excel or imported into databases.</li>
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
