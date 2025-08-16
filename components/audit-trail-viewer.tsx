"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { format } from "date-fns"
import { CalendarIcon, Search, Eye, Download, Filter, Shield, Activity, AlertTriangle } from "lucide-react"
import { cn } from "@/lib/utils"
import { useAuditLogger } from "@/lib/audit-logger"
import { usePermissions } from "@/lib/permissions"
import { useToast } from "@/hooks/use-toast"

interface AuditLog {
  id: string
  user_id: string
  action: string
  table_name?: string
  record_id?: string
  old_values?: any
  new_values?: any
  module: string
  description: string
  severity: string
  created_at: string
  qcc_users?: {
    full_name: string
    email: string
  }
  ip_address?: string
  user_agent?: string
  metadata?: any
}

interface AuditFilters {
  startDate?: Date
  endDate?: Date
  userId?: string
  action?: string
  module?: string
  severity?: string
  searchTerm?: string
}

export function AuditTrailViewer() {
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize] = useState(50)
  const [filters, setFilters] = useState<AuditFilters>({ module: "all", severity: "all" })
  const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null)
  const [showFilters, setShowFilters] = useState(false)

  const auditLogger = useAuditLogger()
  const { hasPermission } = usePermissions()
  const { toast } = useToast()

  useEffect(() => {
    if (hasPermission("audit_trail", "read")) {
      loadAuditLogs()
    }
  }, [currentPage, filters])

  const loadAuditLogs = async () => {
    try {
      setLoading(true)

      const searchFilters = {
        ...filters,
        limit: pageSize,
        offset: (currentPage - 1) * pageSize,
      }

      const { data, count } = await auditLogger.searchAuditLogs(searchFilters)

      setAuditLogs(data)
      setTotalCount(count)
    } catch (error) {
      console.error("Error loading audit logs:", error)
      toast({
        title: "Error",
        description: "Failed to load audit logs",
        variant: "destructive",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleFilterChange = (key: keyof AuditFilters, value: any) => {
    setFilters((prev) => ({ ...prev, [key]: value }))
    setCurrentPage(1) // Reset to first page when filters change
  }

  const clearFilters = () => {
    setFilters({ module: "all", severity: "all" })
    setCurrentPage(1)
  }

  const exportAuditLogs = async () => {
    try {
      const { data } = await auditLogger.searchAuditLogs({
        ...filters,
        limit: 10000, // Export more records
      })

      const csvContent = convertAuditLogsToCSV(data)
      downloadFile(csvContent, `audit-logs-${Date.now()}.csv`, "text/csv")

      toast({
        title: "Export Successful",
        description: `Exported ${data.length} audit log entries`,
      })
    } catch (error) {
      console.error("Error exporting audit logs:", error)
      toast({
        title: "Export Error",
        description: "Failed to export audit logs",
        variant: "destructive",
      })
    }
  }

  const convertAuditLogsToCSV = (logs: AuditLog[]) => {
    const headers = [
      "Date/Time",
      "User",
      "Action",
      "Module",
      "Table",
      "Record ID",
      "Description",
      "Severity",
      "IP Address",
    ]

    const rows = logs.map((log) => [
      format(new Date(log.created_at), "yyyy-MM-dd HH:mm:ss"),
      log.qcc_users?.full_name || "System",
      log.action,
      log.module,
      log.table_name || "",
      log.record_id || "",
      log.description,
      log.severity,
      log.ip_address || "",
    ])

    return [headers, ...rows].map((row) => row.map((cell) => `"${cell}"`).join(",")).join("\n")
  }

  const downloadFile = (content: string, filename: string, contentType: string) => {
    const blob = new Blob([content], { type: contentType })
    const url = window.URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = filename
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.URL.revokeObjectURL(url)
  }

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case "CRITICAL":
        return "destructive"
      case "ERROR":
        return "destructive"
      case "WARNING":
        return "secondary"
      case "INFO":
        return "outline"
      default:
        return "outline"
    }
  }

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case "CRITICAL":
        return <AlertTriangle className="h-3 w-3" />
      case "ERROR":
        return <AlertTriangle className="h-3 w-3" />
      case "WARNING":
        return <AlertTriangle className="h-3 w-3" />
      default:
        return <Activity className="h-3 w-3" />
    }
  }

  if (!hasPermission("audit_trail", "read")) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-center">
            <div className="text-center space-y-3">
              <Shield className="h-12 w-12 text-muted-foreground mx-auto" />
              <p className="text-muted-foreground">You don't have permission to view audit logs</p>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h2 className="text-2xl font-bold flex items-center gap-2">
            <Shield className="h-6 w-6 text-primary" />
            Audit Trail
          </h2>
          <p className="text-muted-foreground">Complete audit log of all system activities</p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setShowFilters(!showFilters)} className="gap-2">
            <Filter className="h-4 w-4" />
            Filters
          </Button>

          {hasPermission("audit_trail", "export") && (
            <Button onClick={exportAuditLogs} variant="outline" className="gap-2 bg-transparent">
              <Download className="h-4 w-4" />
              Export
            </Button>
          )}
        </div>
      </div>

      {showFilters && (
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Filter Audit Logs</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
              <div className="space-y-2">
                <Label>Start Date</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn(
                        "justify-start text-left font-normal",
                        !filters.startDate && "text-muted-foreground",
                      )}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {filters.startDate ? format(filters.startDate, "PPP") : "Select date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={filters.startDate}
                      onSelect={(date) => handleFilterChange("startDate", date)}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-2">
                <Label>End Date</Label>
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      className={cn("justify-start text-left font-normal", !filters.endDate && "text-muted-foreground")}
                    >
                      <CalendarIcon className="mr-2 h-4 w-4" />
                      {filters.endDate ? format(filters.endDate, "PPP") : "Select date"}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0">
                    <Calendar
                      mode="single"
                      selected={filters.endDate}
                      onSelect={(date) => handleFilterChange("endDate", date)}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
              </div>

              <div className="space-y-2">
                <Label>Module</Label>
                <Select
                  value={filters.module || "all"}
                  onValueChange={(value) => handleFilterChange("module", value || "all")}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All modules" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All modules</SelectItem>
                    <SelectItem value="auth">Authentication</SelectItem>
                    <SelectItem value="chemicals">Chemicals</SelectItem>
                    <SelectItem value="users">Users</SelectItem>
                    <SelectItem value="locations">Locations</SelectItem>
                    <SelectItem value="system">System</SelectItem>
                    <SelectItem value="security">Security</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label>Severity</Label>
                <Select
                  value={filters.severity || "all"}
                  onValueChange={(value) => handleFilterChange("severity", value || "all")}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="All severities" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All severities</SelectItem>
                    <SelectItem value="INFO">Info</SelectItem>
                    <SelectItem value="WARNING">Warning</SelectItem>
                    <SelectItem value="ERROR">Error</SelectItem>
                    <SelectItem value="CRITICAL">Critical</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="flex justify-between items-center pt-4 border-t">
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search descriptions..."
                  value={filters.searchTerm || ""}
                  onChange={(e) => handleFilterChange("searchTerm", e.target.value)}
                  className="w-64"
                />
              </div>

              <div className="flex gap-2">
                <Button variant="outline" onClick={clearFilters}>
                  Clear Filters
                </Button>
                <Button onClick={loadAuditLogs}>Apply Filters</Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Audit Log Entries</CardTitle>
          <CardDescription>
            Showing {auditLogs.length} of {totalCount} entries
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <div className="text-muted-foreground">Loading audit logs...</div>
            </div>
          ) : auditLogs.length === 0 ? (
            <div className="flex items-center justify-center py-8">
              <div className="text-center space-y-3">
                <Activity className="h-12 w-12 text-muted-foreground mx-auto" />
                <p className="text-muted-foreground">No audit logs found</p>
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date/Time</TableHead>
                    <TableHead>User</TableHead>
                    <TableHead>Action</TableHead>
                    <TableHead>Module</TableHead>
                    <TableHead>Description</TableHead>
                    <TableHead>Severity</TableHead>
                    <TableHead>Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {auditLogs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="font-mono text-sm">
                        {format(new Date(log.created_at), "MMM dd, yyyy HH:mm:ss")}
                      </TableCell>
                      <TableCell>
                        <div>
                          <div className="font-medium">{log.qcc_users?.full_name || "System"}</div>
                          {log.qcc_users?.email && (
                            <div className="text-sm text-muted-foreground">{log.qcc_users.email}</div>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{log.action}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{log.module}</Badge>
                      </TableCell>
                      <TableCell className="max-w-md truncate">{log.description}</TableCell>
                      <TableCell>
                        <Badge variant={getSeverityColor(log.severity)} className="gap-1">
                          {getSeverityIcon(log.severity)}
                          {log.severity}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Dialog>
                          <DialogTrigger asChild>
                            <Button variant="ghost" size="sm" onClick={() => setSelectedLog(log)}>
                              <Eye className="h-4 w-4" />
                            </Button>
                          </DialogTrigger>
                          <DialogContent className="max-w-4xl max-h-[80vh] overflow-y-auto">
                            <DialogHeader>
                              <DialogTitle>Audit Log Details</DialogTitle>
                              <DialogDescription>Complete details for audit log entry</DialogDescription>
                            </DialogHeader>

                            {selectedLog && (
                              <div className="space-y-6">
                                <div className="grid gap-4 md:grid-cols-2">
                                  <div>
                                    <Label className="text-sm font-medium">Timestamp</Label>
                                    <p className="font-mono text-sm">
                                      {format(new Date(selectedLog.created_at), "PPP pp")}
                                    </p>
                                  </div>
                                  <div>
                                    <Label className="text-sm font-medium">User</Label>
                                    <p>{selectedLog.qcc_users?.full_name || "System"}</p>
                                  </div>
                                  <div>
                                    <Label className="text-sm font-medium">Action</Label>
                                    <Badge variant="outline">{selectedLog.action}</Badge>
                                  </div>
                                  <div>
                                    <Label className="text-sm font-medium">Module</Label>
                                    <Badge variant="secondary">{selectedLog.module}</Badge>
                                  </div>
                                  <div>
                                    <Label className="text-sm font-medium">Severity</Label>
                                    <Badge variant={getSeverityColor(selectedLog.severity)} className="gap-1">
                                      {getSeverityIcon(selectedLog.severity)}
                                      {selectedLog.severity}
                                    </Badge>
                                  </div>
                                  {selectedLog.ip_address && (
                                    <div>
                                      <Label className="text-sm font-medium">IP Address</Label>
                                      <p className="font-mono text-sm">{selectedLog.ip_address}</p>
                                    </div>
                                  )}
                                </div>

                                <div>
                                  <Label className="text-sm font-medium">Description</Label>
                                  <p className="mt-1">{selectedLog.description}</p>
                                </div>

                                {selectedLog.old_values && (
                                  <div>
                                    <Label className="text-sm font-medium">Previous Values</Label>
                                    <pre className="mt-1 p-3 bg-muted rounded-md text-sm overflow-x-auto">
                                      {JSON.stringify(selectedLog.old_values, null, 2)}
                                    </pre>
                                  </div>
                                )}

                                {selectedLog.new_values && (
                                  <div>
                                    <Label className="text-sm font-medium">New Values</Label>
                                    <pre className="mt-1 p-3 bg-muted rounded-md text-sm overflow-x-auto">
                                      {JSON.stringify(selectedLog.new_values, null, 2)}
                                    </pre>
                                  </div>
                                )}

                                {selectedLog.metadata && (
                                  <div>
                                    <Label className="text-sm font-medium">Additional Metadata</Label>
                                    <pre className="mt-1 p-3 bg-muted rounded-md text-sm overflow-x-auto">
                                      {JSON.stringify(selectedLog.metadata, null, 2)}
                                    </pre>
                                  </div>
                                )}
                              </div>
                            )}
                          </DialogContent>
                        </Dialog>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {totalCount > pageSize && (
                <div className="flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">
                    Page {currentPage} of {Math.ceil(totalCount / pageSize)}
                  </p>
                  <div className="flex gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage((prev) => Math.max(1, prev - 1))}
                      disabled={currentPage === 1}
                    >
                      Previous
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCurrentPage((prev) => prev + 1)}
                      disabled={currentPage >= Math.ceil(totalCount / pageSize)}
                    >
                      Next
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
