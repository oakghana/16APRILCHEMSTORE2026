"use client"

import React, { useState, useMemo, useCallback } from "react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { ArrowUp, ArrowDown, ArrowUpDown, Search, Filter, X } from "lucide-react"
import { cn } from "@/lib/utils"

export interface SortableColumn<T> {
  key: keyof T
  label: string
  sortable?: boolean
  filterable?: boolean
  render?: (value: any, row: T) => React.ReactNode
  width?: string
  className?: string
}

interface SortableTableProps<T extends Record<string, any>> {
  columns: SortableColumn<T>[]
  data: T[]
  title?: string
  pageSize?: number
  onRowClick?: (row: T) => void
  rowClassName?: (row: T) => string
  showSearch?: boolean
  searchPlaceholder?: string
  emptyMessage?: string
  striped?: boolean
}

type SortState = {
  column: string | null
  direction: "asc" | "desc"
}

export function SortableTable<T extends Record<string, any>>({
  columns,
  data,
  title,
  pageSize = 10,
  onRowClick,
  rowClassName,
  showSearch = true,
  searchPlaceholder = "Search...",
  emptyMessage = "No data found",
  striped = true,
}: SortableTableProps<T>) {
  const [sort, setSort] = useState<SortState>({ column: null, direction: "asc" })
  const [searchTerm, setSearchTerm] = useState("")
  const [currentPage, setCurrentPage] = useState(1)
  const [columnFilters, setColumnFilters] = useState<Record<string, string>>({})

  // Handle sort toggle
  const handleSort = useCallback((columnKey: string) => {
    setSort((prev) => ({
      column: columnKey,
      direction: prev.column === columnKey && prev.direction === "asc" ? "desc" : "asc",
    }))
    setCurrentPage(1)
  }, [])

  // Filter data by search term
  const searchFilteredData = useMemo(() => {
    if (!searchTerm) return data

    return data.filter((row) =>
      columns.some((col) => {
        const value = row[col.key]
        return value?.toString().toLowerCase().includes(searchTerm.toLowerCase())
      })
    )
  }, [data, searchTerm, columns])

  // Filter data by column filters
  const filteredData = useMemo(() => {
    return searchFilteredData.filter((row) => {
      return Object.entries(columnFilters).every(([key, value]) => {
        if (!value) return true
        const rowValue = row[key as keyof T]
        return rowValue?.toString().toLowerCase().includes(value.toLowerCase())
      })
    })
  }, [searchFilteredData, columnFilters])

  // Sort data
  const sortedData = useMemo(() => {
    if (!sort.column) return filteredData

    return [...filteredData].sort((a, b) => {
      const aVal = a[sort.column as keyof T]
      const bVal = b[sort.column as keyof T]

      if (aVal == null && bVal == null) return 0
      if (aVal == null) return sort.direction === "asc" ? 1 : -1
      if (bVal == null) return sort.direction === "asc" ? -1 : 1

      if (typeof aVal === "string" && typeof bVal === "string") {
        return sort.direction === "asc" ? aVal.localeCompare(bVal) : bVal.localeCompare(aVal)
      }

      if (aVal < bVal) return sort.direction === "asc" ? -1 : 1
      if (aVal > bVal) return sort.direction === "asc" ? 1 : -1
      return 0
    })
  }, [filteredData, sort])

  // Paginate
  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return sortedData.slice(start, start + pageSize)
  }, [sortedData, currentPage, pageSize])

  const totalPages = Math.ceil(sortedData.length / pageSize)

  const getSortIcon = (columnKey: string) => {
    if (sort.column !== columnKey) {
      return <ArrowUpDown className="h-4 w-4 opacity-30" />
    }
    return sort.direction === "asc" ? (
      <ArrowUp className="h-4 w-4 opacity-100" />
    ) : (
      <ArrowDown className="h-4 w-4 opacity-100" />
    )
  }

  return (
    <Card className="border-border">
      {(title || showSearch) && (
        <CardHeader className={cn("pb-3 md:pb-4", showSearch && "space-y-4")}>
          {title && <CardTitle className="text-base md:text-lg">{title}</CardTitle>}
          {showSearch && (
            <div className="relative flex gap-2">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder={searchPlaceholder}
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value)
                  setCurrentPage(1)
                }}
                className="pl-9 h-9 md:h-10 text-sm flex-1"
              />
              {searchTerm && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setSearchTerm("")
                    setCurrentPage(1)
                  }}
                  className="h-9 w-9 p-0"
                >
                  <X className="h-4 w-4" />
                </Button>
              )}
            </div>
          )}
        </CardHeader>
      )}

      <CardContent className="p-0">
        <div className="hidden md:block overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted">
              <TableRow>
                {columns.map((col) => (
                  <TableHead
                    key={String(col.key)}
                    className={cn("font-semibold text-foreground h-10 px-2", col.width, col.className)}
                  >
                    <button
                      onClick={() => col.sortable && handleSort(String(col.key))}
                      className={cn(
                        "flex items-center gap-1.5 hover:text-primary transition-colors w-full",
                        !col.sortable && "cursor-default"
                      )}
                    >
                      <span>{col.label}</span>
                      {col.sortable && getSortIcon(String(col.key))}
                    </button>
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedData.map((row, idx) => (
                <TableRow
                  key={idx}
                  onClick={() => onRowClick?.(row)}
                  className={cn(
                    "hover:bg-muted transition-colors",
                    onRowClick && "cursor-pointer",
                    striped && idx % 2 === 0 && "bg-muted/30",
                    rowClassName?.(row)
                  )}
                >
                  {columns.map((col) => (
                    <TableCell key={String(col.key)} className={cn("text-sm p-2", col.className)}>
                      {col.render ? col.render(row[col.key], row) : String(row[col.key] ?? "")}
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
            <div
              key={idx}
              onClick={() => onRowClick?.(row)}
              className={cn(
                "p-3 rounded-lg border border-border hover:bg-muted transition-all text-left",
                onRowClick && "cursor-pointer"
              )}
            >
              <div className="space-y-2">
                {columns.map((col) => (
                  <div key={String(col.key)} className="flex justify-between items-start gap-2">
                    <span className="text-xs font-medium text-muted-foreground">{col.label}</span>
                    <span className="text-xs md:text-sm text-foreground font-medium">
                      {col.render ? col.render(row[col.key], row) : String(row[col.key] ?? "")}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-3 md:p-4 border-t border-border bg-muted/30">
            <div className="text-xs md:text-sm text-muted-foreground">
              Showing {paginatedData.length > 0 ? (currentPage - 1) * pageSize + 1 : 0} to {Math.min(currentPage * pageSize, sortedData.length)} of {sortedData.length} results
            </div>
            <div className="flex gap-1">
              <Button
                size="sm"
                variant="outline"
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="h-8 px-3"
              >
                Previous
              </Button>
              <div className="flex items-center gap-2 px-2">
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                  const page = Math.max(1, currentPage - 2) + i
                  if (page > totalPages) return null
                  return (
                    <Button
                      key={page}
                      size="sm"
                      variant={currentPage === page ? "default" : "outline"}
                      onClick={() => setCurrentPage(page)}
                      className="h-8 w-8 p-0"
                    >
                      {page}
                    </Button>
                  )
                })}
              </div>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="h-8 px-3"
              >
                Next
              </Button>
            </div>
          </div>
        )}

        {paginatedData.length === 0 && (
          <div className="text-center py-8 md:py-12">
            <p className="text-sm text-muted-foreground">{emptyMessage}</p>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
