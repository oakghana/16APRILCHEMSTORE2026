'use client'

import { useState, useEffect } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ReportBuilder, type ReportConfig } from '@/components/report-builder'
import { StockLevelsReport } from '@/components/stock-levels-report'
import { ChemicalAllocationsTable } from '@/components/chemical-allocations-table'
import { BarChart3, Database } from 'lucide-react'
import { toast } from 'sonner'

interface ReportsAllocationsDashboardProps {
  userId?: string
  userRole?: string
  locationId?: string
}

export function ReportsAllocationsDashboard({
  userId,
  userRole,
  locationId,
}: ReportsAllocationsDashboardProps) {
  const [activeTab, setActiveTab] = useState('stock-levels')
  const [reportData, setReportData] = useState<any[]>([])
  const [isLoadingReport, setIsLoadingReport] = useState(false)
  const [allocationData, setAllocationData] = useState<any[]>([])
  const [isLoadingAllocations, setIsLoadingAllocations] = useState(false)

  // Fetch allocations on component mount
  useEffect(() => {
    fetchAllocations()
  }, [userId, locationId])

  const fetchAllocations = async () => {
    if (!userId) return

    setIsLoadingAllocations(true)
    try {
      const params = new URLSearchParams()
      if (userId) params.append('userId', userId)
      if (locationId) params.append('locationId', locationId)

      const response = await fetch(`/api/allocations/list?${params}`)
      if (!response.ok) throw new Error('Failed to fetch allocations')

      const data = await response.json()
      setAllocationData(data.allocations || [])
    } catch (error) {
      console.error('[v0] Fetch allocations error:', error)
      toast.error('Failed to load allocations')
    } finally {
      setIsLoadingAllocations(false)
    }
  }

  const handleGenerateReport = async (config: ReportConfig) => {
    setIsLoadingReport(true)
    try {
      const params = new URLSearchParams()
      params.append('reportType', config.reportType)
      params.append('dateFrom', config.dateFrom)
      params.append('dateTo', config.dateTo)
      if (config.chemical !== 'all') params.append('chemical', config.chemical)
      if (config.location !== 'all') params.append('location', config.location)
      if (userId) params.append('userId', userId)

      const response = await fetch(`/api/reports/generate?${params}`)
      if (!response.ok) throw new Error('Failed to generate report')

      const data = await response.json()
      setReportData(data.records || [])
      toast.success(`Report generated with ${(data.records || []).length} records`)
    } catch (error) {
      console.error('[v0] Generate report error:', error)
      toast.error('Failed to generate report')
      throw error
    } finally {
      setIsLoadingReport(false)
    }
  }

  const handleExport = (format: 'csv' | 'excel', data: any[]) => {
    if (!data || data.length === 0) {
      toast.error('No data to export')
      return
    }

    try {
      if (format === 'csv') {
        exportToCSV(data)
      } else {
        exportToExcel(data)
      }
      toast.success(`Exported to ${format.toUpperCase()}`)
    } catch (error) {
      console.error('[v0] Export error:', error)
      toast.error(`Failed to export to ${format.toUpperCase()}`)
    }
  }

  const exportToCSV = (data: any[]) => {
    if (!data || data.length === 0) return

    const headers = Object.keys(data[0])
    const csv = [
      headers.join(','),
      ...data.map((row) =>
        headers
          .map((header) => {
            const value = row[header]
            return typeof value === 'string' && value.includes(',') ? `"${value}"` : value
          })
          .join(',')
      ),
    ].join('\n')

    const blob = new Blob([csv], { type: 'text/csv' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `report-${Date.now()}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  const exportToExcel = (data: any[]) => {
    // Using CSV export as placeholder for Excel
    // In production, use a library like xlsx
    exportToCSV(data)
  }

  return (
    <div className="space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full max-w-md grid-cols-2 rounded-full border border-gray-200 bg-gray-50 p-1">
          <TabsTrigger
            value="stock-levels"
            className="rounded-full data-[state=active]:bg-white data-[state=active]:shadow-sm flex items-center gap-2"
          >
            <Database className="h-4 w-4" />
            <span className="hidden sm:inline">Stock Levels</span>
          </TabsTrigger>
          <TabsTrigger
            value="allocations"
            className="rounded-full data-[state=active]:bg-white data-[state=active]:shadow-sm flex items-center gap-2"
          >
            <BarChart3 className="h-4 w-4" />
            <span className="hidden sm:inline">Allocations</span>
          </TabsTrigger>
        </TabsList>

        {/* Stock Levels Tab */}
        <TabsContent value="stock-levels" className="space-y-6 mt-6">
          <ReportBuilder
            reportData={reportData}
            onGenerateReport={handleGenerateReport}
            onExport={handleExport}
          />

          {reportData.length > 0 && (
            <StockLevelsReport
              data={reportData.map((item) => ({
                id: item.id,
                chemical: item.chemical_name || item.chemical,
                location: item.location_name || item.location,
                currentStock: item.current_stock || 0,
                minimumStock: item.minimum_stock || 0,
                maximumStock: item.maximum_stock || 0,
                unitPrice: item.unit_price || '-',
                unit: item.unit || 'units',
                status: item.status || 'Normal',
              }))}
              recordCount={reportData.length}
              type="STOCK_LEVELS"
            />
          )}
        </TabsContent>

        {/* Allocations Tab */}
        <TabsContent value="allocations" className="mt-6">
          <ChemicalAllocationsTable
            data={allocationData.map((item) => ({
              id: item.id,
              staffName: item.staff_name || item.user?.full_name || 'Unknown',
              chemical: item.chemical_name || item.chemical || 'Unknown',
              quantity: `${item.quantity} ${item.unit || 'units'}`,
              location: item.location_name || item.location || 'Unknown',
              allocationDate: new Date(item.allocation_date || item.created_at).toLocaleDateString('en-GB'),
              status: item.status || 'Active',
            }))}
            isLoading={isLoadingAllocations}
            onRefresh={fetchAllocations}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
