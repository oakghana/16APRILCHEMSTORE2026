"use client"

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Card, CardContent } from "@/components/ui/card"
import { useEffect, useState, useCallback, memo, useMemo } from "react"
import { Input } from "@/components/ui/input"
import { Search, ArrowUpDown, ArrowUp, ArrowDown } from "lucide-react"

interface ResponsiveTableProps {
  columns: Array<{
    key: string
    label: string
    render?: (value: any, row: any) => React.ReactNode
    sortable?: boolean
  }>
  data: any[]
  onRowClick?: (row: any) => void
  searchable?: boolean
  searchFields?: string[]
}

const ResponsiveTableComponent = memo(function ({
  columns,
  data,
  onRowClick,
  searchable = false,
  searchFields = [],
}: ResponsiveTableProps) {
  const [isMobile, setIsMobile] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const [sortConfig, setSortConfig] = useState<{
    key: string
    direction: "asc" | "desc"
  } | null>(null)

  const checkMobile = useCallback(() => setIsMobile(window.innerWidth < 768), [])

  useEffect(() => {
    checkMobile()
    const resizeHandler = () => checkMobile()
    window.addEventListener("resize", resizeHandler)
    return () => window.removeEventListener("resize", resizeHandler)
  }, [checkMobile])

  // Filter data with memoization
  const filteredData = useMemo(() => {
    if (!searchTerm || !searchable || searchFields.length === 0) return data

    const lowerSearch = searchTerm.toLowerCase()
    return data.filter((row) =>
      searchFields.some((field) =>
        String(row[field] || "").toLowerCase().includes(lowerSearch)
      )
    )
  }, [data, searchTerm, searchable, searchFields])

  // Sort data with memoization
  const sortedData = useMemo(() => {
    if (!sortConfig) return filteredData

    const sorted = [...filteredData]
    sorted.sort((a, b) => {
      const aVal = a[sortConfig.key]
      const bVal = b[sortConfig.key]

      if (aVal == null && bVal == null) return 0
      if (aVal == null) return 1
      if (bVal == null) return -1

      if (typeof aVal === "number" && typeof bVal === "number") {
        return sortConfig.direction === "asc" ? aVal - bVal : bVal - aVal
      }

      const aStr = String(aVal).toLowerCase()
      const bStr = String(bVal).toLowerCase()
      return sortConfig.direction === "asc"
        ? aStr.localeCompare(bStr)
        : bStr.localeCompare(aStr)
    })

    return sorted
  }, [filteredData, sortConfig])

  const handleSort = useCallback((key: string) => {
    setSortConfig((prev) => {
      if (prev?.key === key) {
        return { key, direction: prev.direction === "asc" ? "desc" : "asc" }
      }
      return { key, direction: "asc" }
    })
  }, [])

  const getSortIcon = (key: string) => {
    if (sortConfig?.key !== key) {
      return <ArrowUpDown className="h-4 w-4 text-gray-400" />
    }
    return sortConfig.direction === "asc" ? (
      <ArrowUp className="h-4 w-4" />
    ) : (
      <ArrowDown className="h-4 w-4" />
    )
  }

  if (isMobile) {
    return (
      <div className="space-y-3">
        {searchable && (
          <div className="relative mb-4">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
            <Input
              placeholder="Search..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8"
            />
          </div>
        )}
        {sortedData.map((row, idx) => (
          <Card
            key={idx}
            className="cursor-pointer hover:bg-muted transition-colors"
            onClick={() => onRowClick?.(row)}
          >
            <CardContent className="pt-4">
              <div className="space-y-2">
                {columns.map((col) => (
                  <div key={col.key} className="flex justify-between items-start">
                    <span className="text-sm font-medium text-muted-foreground">
                      {col.label}
                    </span>
                    <span className="text-sm text-foreground text-right">
                      {col.render ? col.render(row[col.key], row) : row[col.key]}
                    </span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {searchable && (
        <div className="relative">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <Input
            placeholder="Search..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-8 h-9 sm:h-10"
          />
        </div>
      )}
      <div className="border border-border rounded-lg overflow-hidden">
        <div className="overflow-x-auto scrollbar-hide">
          <Table className="min-w-[600px]">
          <TableHeader className="bg-muted">
            <TableRow>
              {columns.map((col) => (
                <TableHead
                  key={col.key}
                  className={`font-semibold text-foreground ${
                    col.sortable ? "cursor-pointer hover:bg-gray-100 transition-colors" : ""
                  }`}
                  onClick={() => col.sortable && handleSort(col.key)}
                >
                  <div className="flex items-center gap-2">
                    {col.label}
                    {col.sortable && getSortIcon(col.key)}
                  </div>
                </TableHead>
              ))}
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedData.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="text-center py-8 text-gray-500">
                  No data found
                </TableCell>
              </TableRow>
            ) : (
              sortedData.map((row, idx) => (
                <TableRow
                  key={idx}
                  className="hover:bg-muted transition-colors cursor-pointer"
                  onClick={() => onRowClick?.(row)}
                >
                  {columns.map((col) => (
                    <TableCell key={col.key} className="text-sm">
                      {col.render ? col.render(row[col.key], row) : row[col.key]}
                    </TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
        </div>
      </div>
    </div>
  )
})

ResponsiveTableComponent.displayName = "ResponsiveTable"

export const ResponsiveTable = ResponsiveTableComponent

