"use client"

import { useState, useMemo } from "react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { ChevronLeft, ChevronRight, Search, ArrowUpDown } from "lucide-react"
import { cn } from "@/lib/utils"

interface Column<T> {
  key: keyof T
  label: string
  sortable?: boolean
  render?: (value: any, row: T, index: number) => React.ReactNode
  width?: string
  className?: string
}

interface DataTableProps<T extends Record<string, any>> {
  columns: Column<T>[]
  data: T[]
  title?: string
  description?: string
  loading?: boolean
  searchable?: boolean
  searchFields?: (keyof T)[]
  sortBy?: keyof T
  sortOrder?: "asc" | "desc"
  onRowClick?: (row: T, index: number) => void
  rowClassName?: (row: T, index: number) => string
  pageSize?: number
  pageSizeOptions?: number[]
  compact?: boolean
  striped?: boolean
  hover?: boolean
  onExport?: () => void
}

export function DataTable<T extends Record<string, any>>({
  columns,
  data,
  title,
  description,
  loading = false,
  searchable = true,
  searchFields,
  sortBy,
  sortOrder = "asc",
  onRowClick,
  rowClassName,
  pageSize = 10,
  pageSizeOptions,
  compact = false,
  striped = true,
  hover,
  onExport,
}: DataTableProps<T>) {
  // Skeleton rows shown while data is loading
  if (loading) {
    return (
      <Card className="border shadow-sm">
        {title && (
          <CardHeader className="pb-3 space-y-1.5">
            <div className="h-5 w-40 rounded-md bg-muted animate-pulse" />
            <div className="h-3 w-64 rounded-md bg-muted animate-pulse" />
          </CardHeader>
        )}
        <CardContent className="pt-0">
          <div className="mb-3 h-8 w-56 rounded-md bg-muted animate-pulse" />
          <div className="rounded-md border overflow-hidden">
            <div className="flex gap-4 px-4 py-3 border-b bg-muted/40">
              {columns.map((_, i) => (
                <div key={i} className="h-3 flex-1 rounded bg-muted animate-pulse" />
              ))}
            </div>
            {[...Array(8)].map((_, r) => (
              <div key={r} className="flex gap-4 px-4 py-3 border-b last:border-0">
                {columns.map((_, i) => (
                  <div
                    key={i}
                    className="h-3 flex-1 rounded bg-muted animate-pulse"
                    style={{ opacity: 1 - r * 0.08 }}
                  />
                ))}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    )
  }
  const [searchTerm, setSearchTerm] = useState("")
  const [currentSort, setCurrentSort] = useState<{ key: keyof T; order: "asc" | "desc" } | null>(
    sortBy ? { key: sortBy, order: sortOrder } : null
  )
  const [currentPage, setCurrentPage] = useState(1)

  // Filter data
  const filteredData = useMemo(() => {
    if (!searchTerm || !searchable) return data

    const fields = searchFields || columns.map((c) => c.key)
    return data.filter((row) =>
      fields.some((field) => {
        const value = row[field]
        return value?.toString().toLowerCase().includes(searchTerm.toLowerCase())
      })
    )
  }, [data, searchTerm, searchable, searchFields, columns])

  // Sort data
  const sortedData = useMemo(() => {
    if (!currentSort) return filteredData

    const sorted = [...filteredData]
    sorted.sort((a, b) => {
      const aVal = a[currentSort.key]
      const bVal = b[currentSort.key]

      if (aVal < bVal) return currentSort.order === "asc" ? -1 : 1
      if (aVal > bVal) return currentSort.order === "asc" ? 1 : -1
      return 0
    })
    return sorted
  }, [filteredData, currentSort])

  // Paginate data
  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return sortedData.slice(start, start + pageSize)
  }, [sortedData, currentPage, pageSize])

  const totalPages = Math.ceil(sortedData.length / pageSize)

  const handleSort = (key: keyof T) => {
    setCurrentSort((prev) => {
      if (prev?.key === key) {
        return { key, order: prev.order === "asc" ? "desc" : "asc" }
      }
      return { key, order: "asc" }
    })
    setCurrentPage(1)
  }

  return (
    <Card className="border-border">
      {(title || searchable) && (
        <CardHeader className={cn("pb-3 md:pb-4", searchable && "space-y-4")}>
          {title && <CardTitle className="text-base md:text-lg">{title}</CardTitle>}
          {searchable && (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search..."
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value)
                  setCurrentPage(1)
                }}
                className="pl-9 h-9 md:h-10 text-sm"
              />
            </div>
          )}
        </CardHeader>
      )}

      <CardContent className="p-0">
        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted">
              <TableRow>
                {columns.map((col) => (
                  <TableHead
                    key={String(col.key)}
                    className={cn("font-semibold text-foreground", col.width, col.className)}
                  >
                    <button
                      onClick={() => col.sortable && handleSort(col.key)}
                      className={cn(
                        "flex items-center gap-2 hover:text-primary transition-colors",
                        !col.sortable && "cursor-default"
                      )}
                    >
                      {col.label}
                      {col.sortable && (
                        <ArrowUpDown
                          className={cn(
                            "h-4 w-4 opacity-50",
                            currentSort?.key === col.key && "opacity-100"
                          )}
                        />
                      )}
                    </button>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedData.map((row, idx) => (
                <TableRow
                  key={idx}
                  onClick={() => onRowClick?.(row, idx)}
                  className={cn(
                    "hover:bg-muted transition-colors",
                    onRowClick && "cursor-pointer",
                    striped && idx % 2 === 0 && "bg-muted/30",
                    rowClassName?.(row, idx)
                  )}
                >
                  {columns.map((col) => (
                    <TableCell key={String(col.key)} className={cn("text-sm", col.className)}>
                      {col.render ? col.render(row[col.key], row, idx) : row[col.key]}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>

        {/* Mobile Card View */}
        <div className="md:hidden space-y-2 p-3 md:p-4">
          {paginatedData.map((row, idx) => (
            <button
              key={idx}
              onClick={() => onRowClick?.(row, idx)}
              className={cn(
                "w-full p-3 rounded-lg border border-border hover:bg-muted transition-all text-left",
                onRowClick && "cursor-pointer"
              )}
            >
              <div className="space-y-2">
                {columns.map((col) => (
                  <div key={String(col.key)} className="flex justify-between items-start gap-2">
                    <span className="text-xs font-medium text-muted-foreground">{col.label}</span>
                    <span className="text-xs md:text-sm text-foreground font-medium">
                      {col.render ? col.render(row[col.key], row, idx) : row[col.key]}
                    </span>
                  </div>
                ))}
              </div>
            </button>
          ))}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between p-3 md:p-4 border-t border-border bg-muted/30">
            <div className="text-xs md:text-sm text-muted-foreground">
              Page {currentPage} of {totalPages} ({sortedData.length} results)
            </div>
            <div className="flex gap-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="h-8 w-8 p-0"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="h-8 w-8 p-0"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        )}

        {paginatedData.length === 0 && (
          <div className="text-center py-8 md:py-12">
            <p className="text-sm text-muted-foreground">No data found</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
