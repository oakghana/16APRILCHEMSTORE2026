"use client"

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Card, CardContent } from "@/components/ui/card"
import { useEffect, useState, useCallback, memo } from "react"

interface ResponsiveTableProps {
  columns: Array<{
    key: string
    label: string
    render?: (value: any, row: any) => React.ReactNode
  }>
  data: any[]
  onRowClick?: (row: any) => void
}

const ResponsiveTableComponent = memo(function ({ columns, data, onRowClick }: ResponsiveTableProps) {
  const [isMobile, setIsMobile] = useState(false)

  const checkMobile = useCallback(() => setIsMobile(window.innerWidth < 768), [])

  useEffect(() => {
    checkMobile()
    window.addEventListener("resize", checkMobile)
    return () => window.removeEventListener("resize", checkMobile)
  }, [checkMobile])

  if (isMobile) {
    return (
      <div className="space-y-3">
        {data.map((row, idx) => (
          <Card
            key={idx}
            className="cursor-pointer hover:bg-muted transition-colors"
            onClick={() => onRowClick?.(row)}
          >
            <CardContent className="pt-4">
              <div className="space-y-2">
                {columns.map((col) => (
                  <div key={col.key} className="flex justify-between items-start">
                    <span className="text-sm font-medium text-muted-foreground">{col.label}</span>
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
    <div className="border border-border rounded-lg overflow-hidden">
      <Table>
        <TableHeader className="bg-muted">
          <TableRow>
            {columns.map((col) => (
              <TableHead key={col.key} className="font-semibold text-foreground">
                {col.label}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {data.map((row, idx) => (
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
          ))}
        </TableBody>
      </Table>
    </div>
  )
})

export const ResponsiveTable = ResponsiveTableComponent
