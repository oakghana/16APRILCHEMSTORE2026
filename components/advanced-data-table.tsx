'use client'

import { useState, useMemo, useCallback, memo, ReactNode } from 'react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  ChevronLeft,
  ChevronRight,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Download,
  Eye,
  EyeOff,
} from 'lucide-react'
import { cn } from '@/lib/utils'

/**
 * Advanced Data Table Column Definition
 */
export interface Column<T> {
  key: keyof T
  label: string
  sortable?: boolean
  filterable?: boolean
  render?: (value: any, row: T, index: number) => ReactNode
  width?: string
  className?: string
  type?: 'string' | 'number' | 'date' | 'boolean'
}

/**
 * Advanced Data Table Props with sorting, filtering, pagination
 */
export interface AdvancedDataTableProps<T extends Record<string, any>> {
  columns: Column<T>[]
  data: T[]
  title?: string
  description?: string
  loading?: boolean
  searchable?: boolean
  searchFields?: (keyof T)[]
  sortBy?: keyof T
  sortOrder?: 'asc' | 'desc'
  onRowClick?: (row: T, index: number) => void
  rowClassName?: (row: T, index: number) => string
  pageSize?: number
  pageSizeOptions?: number[]
  compact?: boolean
  striped?: boolean
  hover?: boolean
  selectable?: boolean
  onSelectionChange?: (selected: T[]) => void
  actions?: {
    label: string
    icon?: ReactNode
    onClick: (row: T) => void
    variant?: 'default' | 'destructive' | 'outline' | 'secondary'
  }[]
  onExport?: (data: T[]) => void
  columnVisibility?: Record<string, boolean>
  onColumnVisibilityChange?: (visibility: Record<string, boolean>) => void
  virtualized?: boolean
  virtualHeight?: number
}

/**
 * Skeleton loader for table rows while data is loading
 */
function TableRowSkeleton({ columnCount }: { columnCount: number }) {
  return (
    <TableRow>
      {Array.from({ length: columnCount }).map((_, i) => (
        <TableCell key={i}>
          <div className="h-4 bg-gray-200 rounded animate-pulse" />
        </TableCell>
      ))}
    </TableRow>
  )
}

/**
 * Advanced Data Table Component with sorting, filtering, pagination
 * Optimized with React.memo and useMemo for performance
 */
export const AdvancedDataTable = memo(function <T extends Record<string, any>>(
  {
    columns,
    data,
    title,
    description,
    loading = false,
    searchable = true,
    searchFields,
    sortBy,
    sortOrder = 'asc',
    onRowClick,
    rowClassName,
    pageSize = 10,
    pageSizeOptions = [5, 10, 25, 50, 100],
    compact = false,
    striped = true,
    hover = true,
    selectable = false,
    onSelectionChange,
    actions = [],
    onExport,
    columnVisibility: initialColumnVisibility,
    onColumnVisibilityChange,
    virtualized = false,
    virtualHeight = 400,
  }: AdvancedDataTableProps<T>
) {
  // State management
  const [searchTerm, setSearchTerm] = useState('')
  const [currentSort, setCurrentSort] = useState<{
    key: keyof T
    order: 'asc' | 'desc'
  } | null>(sortBy ? { key: sortBy, order: sortOrder } : null)
  const [currentPage, setCurrentPage] = useState(1)
  const [selectedRows, setSelectedRows] = useState<Set<number>>(new Set())
  const [currentPageSize, setCurrentPageSize] = useState(pageSize)
  const [columnVisibility, setColumnVisibility] = useState(
    initialColumnVisibility || {}
  )

  // Filtered data with search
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

  // Sorted data
  const sortedData = useMemo(() => {
    if (!currentSort) return filteredData

    const sorted = [...filteredData]
    sorted.sort((a, b) => {
      const aVal = a[currentSort.key]
      const bVal = b[currentSort.key]

      // Handle null/undefined
      if (aVal == null && bVal == null) return 0
      if (aVal == null) return 1
      if (bVal == null) return -1

      // Type-aware sorting
      if (typeof aVal === 'number' && typeof bVal === 'number') {
        return currentSort.order === 'asc' ? aVal - bVal : bVal - aVal
      }

      // String comparison
      const aStr = String(aVal).toLowerCase()
      const bStr = String(bVal).toLowerCase()
      return currentSort.order === 'asc'
        ? aStr.localeCompare(bStr)
        : bStr.localeCompare(aStr)
    })
    return sorted
  }, [filteredData, currentSort])

  // Paginated data
  const paginatedData = useMemo(() => {
    const start = (currentPage - 1) * currentPageSize
    return sortedData.slice(start, start + currentPageSize)
  }, [sortedData, currentPage, currentPageSize])

  const totalPages = Math.ceil(sortedData.length / currentPageSize)
  const startIndex = (currentPage - 1) * currentPageSize + 1
  const endIndex = Math.min(currentPage * currentPageSize, sortedData.length)

  // Handlers
  const handleSort = useCallback((key: keyof T) => {
    setCurrentSort((prev) => {
      if (prev?.key === key) {
        return { key, order: prev.order === 'asc' ? 'desc' : 'asc' }
      }
      return { key, order: 'asc' }
    })
    setCurrentPage(1)
  }, [])

  const handleSelectAll = useCallback(() => {
    if (selectedRows.size === paginatedData.length) {
      setSelectedRows(new Set())
      onSelectionChange?.([])
    } else {
      const newSelected = new Set(
        paginatedData.map((_, i) =>
          (currentPage - 1) * currentPageSize + i
        )
      )
      setSelectedRows(newSelected)
      const selected = paginatedData.filter((_, i) =>
        newSelected.has((currentPage - 1) * currentPageSize + i)
      )
      onSelectionChange?.(selected)
    }
  }, [paginatedData, selectedRows, onSelectionChange, currentPage, currentPageSize])

  const handleSelectRow = useCallback(
    (index: number) => {
      const newSelected = new Set(selectedRows)
      const globalIndex = (currentPage - 1) * currentPageSize + index
      if (newSelected.has(globalIndex)) {
        newSelected.delete(globalIndex)
      } else {
        newSelected.add(globalIndex)
      }
      setSelectedRows(newSelected)

      // Get selected data
      const selected = sortedData.filter((_, i) => newSelected.has(i))
      onSelectionChange?.(selected)
    },
    [selectedRows, onSelectionChange, currentPage, currentPageSize, sortedData]
  )

  const handleExport = useCallback(() => {
    const dataToExport = selectedRows.size > 0
      ? sortedData.filter((_, i) => selectedRows.has(i))
      : sortedData

    if (onExport) {
      onExport(dataToExport)
    } else {
      // Default CSV export
      const csv = [
        columns.map((c) => c.label).join(','),
        ...dataToExport.map((row) =>
          columns
            .map((c) => {
              const val = row[c.key]
              return typeof val === 'string' && val.includes(',')
                ? `"${val}"`
                : val
            })
            .join(',')
        ),
      ].join('\n')

      const blob = new Blob([csv], { type: 'text/csv' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = 'export.csv'
      a.click()
    }
  }, [sortedData, selectedRows, columns, onExport])

  const handleColumnVisibilityChange = useCallback(
    (key: keyof T) => {
      const newVisibility = {
        ...columnVisibility,
        [String(key)]: !columnVisibility[String(key)],
      }
      setColumnVisibility(newVisibility)
      onColumnVisibilityChange?.(newVisibility)
    },
    [columnVisibility, onColumnVisibilityChange]
  )

  const visibleColumns = columns.filter(
    (c) => columnVisibility[String(c.key)] !== false
  )

  return (
    <Card className="w-full">
      {(title || description) && (
        <CardHeader>
          {title && <CardTitle>{title}</CardTitle>}
          {description && <p className="text-sm text-gray-600 mt-1">{description}</p>}
        </CardHeader>
      )}
      <CardContent className="p-0">
        <div className="space-y-4 p-4">
          {/* Search and Controls */}
          {searchable && (
            <div className="flex items-center gap-2">
              <div className="flex-1 relative">
                <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value)
                    setCurrentPage(1)
                  }}
                  className="pl-8"
                />
              </div>
              {onExport && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={handleExport}
                  className="flex items-center gap-1"
                >
                  <Download className="h-4 w-4" />
                  Export
                </Button>
              )}
            </div>
          )}

          {/* Table */}
          <div className="border border-gray-200 rounded-lg overflow-x-auto">
            <Table>
              <TableHeader className={striped ? 'bg-gray-50' : ''}>
                <TableRow>
                  {selectable && (
                    <TableHead className="w-12">
                      <input
                        type="checkbox"
                        checked={selectedRows.size === paginatedData.length && paginatedData.length > 0}
                        onChange={handleSelectAll}
                        className="rounded"
                      />
                    </TableHead>
                  )}
                  {visibleColumns.map((col) => (
                    <TableHead
                      key={String(col.key)}
                      className={cn(
                        col.className,
                        col.sortable && 'cursor-pointer hover:bg-gray-100'
                      )}
                      onClick={() => col.sortable && handleSort(col.key)}
                    >
                      <div className="flex items-center gap-1">
                        {col.label}
                        {col.sortable &&
                          (currentSort?.key === col.key ? (
                            currentSort.order === 'asc' ? (
                              <ArrowUp className="h-4 w-4" />
                            ) : (
                              <ArrowDown className="h-4 w-4" />
                            )
                          ) : (
                            <ArrowUpDown className="h-4 w-4 text-gray-400" />
                          ))}
                      </div>
                    </TableHead>
                  ))}
                  {actions.length > 0 && (
                    <TableHead className="w-12 text-right">Actions</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  Array.from({ length: currentPageSize }).map((_, i) => (
                    <TableRowSkeleton
                      key={i}
                      columnCount={
                        visibleColumns.length + (selectable ? 1 : 0) + (actions.length > 0 ? 1 : 0)
                      }
                    />
                  ))
                ) : paginatedData.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={
                        visibleColumns.length + (selectable ? 1 : 0) + (actions.length > 0 ? 1 : 0)
                      }
                      className="text-center py-8 text-gray-500"
                    >
                      No data found
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedData.map((row, idx) => {
                    const globalIndex = (currentPage - 1) * currentPageSize + idx
                    const isSelected = selectedRows.has(globalIndex)

                    return (
                      <TableRow
                        key={idx}
                        className={cn(
                          rowClassName?.(row, idx),
                          striped && idx % 2 === 1 && 'bg-gray-50',
                          hover && 'hover:bg-gray-100 transition-colors',
                          isSelected && 'bg-blue-50',
                          onRowClick && 'cursor-pointer'
                        )}
                        onClick={() => onRowClick?.(row, idx)}
                      >
                        {selectable && (
                          <TableCell>
                            <input
                              type="checkbox"
                              checked={isSelected}
                              onChange={() => handleSelectRow(idx)}
                              onClick={(e) => e.stopPropagation()}
                              className="rounded"
                            />
                          </TableCell>
                        )}
                        {visibleColumns.map((col) => (
                          <TableCell key={String(col.key)} className={col.className}>
                            {col.render ? col.render(row[col.key], row, idx) : row[col.key]}
                          </TableCell>
                        ))}
                        {actions.length > 0 && (
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1">
                              {actions.map((action, i) => (
                                <Button
                                  key={i}
                                  size="sm"
                                  variant="ghost"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    action.onClick(row)
                                  }}
                                  title={action.label}
                                >
                                  {action.icon || action.label}
                                </Button>
                              ))}
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>

          {/* Pagination and Info */}
          <div className="flex items-center justify-between gap-4">
            <div className="text-sm text-gray-600">
              {loading
                ? 'Loading...'
                : sortedData.length === 0
                  ? 'No results'
                  : `Showing ${startIndex} to ${endIndex} of ${sortedData.length} results`}
            </div>

            <div className="flex items-center gap-2">
              {/* Page size selector */}
              <select
                value={currentPageSize}
                onChange={(e) => {
                  setCurrentPageSize(Number(e.target.value))
                  setCurrentPage(1)
                }}
                className="px-2 py-1 border border-gray-300 rounded text-sm"
              >
                {pageSizeOptions.map((size) => (
                  <option key={size} value={size}>
                    {size} per page
                  </option>
                ))}
              </select>

              {/* Pagination buttons */}
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setCurrentPage(1)}
                  disabled={currentPage === 1}
                >
                  {'<<'}
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <span className="px-2 text-sm">
                  Page {currentPage} of {totalPages || 1}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setCurrentPage(totalPages)}
                  disabled={currentPage === totalPages}
                >
                  {'>>'}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  )
})

AdvancedDataTable.displayName = 'AdvancedDataTable'
