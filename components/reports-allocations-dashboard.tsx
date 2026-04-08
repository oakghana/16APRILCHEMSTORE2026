'use client'

import { useState, useEffect } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ReportBuilder, type ReportConfig } from '@/components/report-builder'
import { StockLevelsReport } from '@/components/stock-levels-report'
import { ReceiptReport } from '@/components/receipt-report'
import { ChemicalAllocationsTable } from '@/components/chemical-allocations-table'
import { BarChart3, Database } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/lib/auth'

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
  const [locations, setLocations] = useState<any[]>([])
  const [isLoadingLocations, setIsLoadingLocations] = useState(false)
  
  const { user } = useAuth()

  // Determine if user is head office user
  const isHeadOfficeUser = user?.user_roles?.name && 
    ['Admin', 'Head Office Central Stores Keeper'].includes(user.user_roles.name)

  // Fetch locations for filter dropdown
  useEffect(() => {
    if (isHeadOfficeUser) {
      fetchLocations()
    }
  }, [isHeadOfficeUser])

  const fetchLocations = async () => {
    setIsLoadingLocations(true)
    try {
      const params = new URLSearchParams()
      const fallbackUserId = user?.id || userId
      const fallbackRole = user?.user_roles?.name || userRole
      const fallbackLocationId = user?.location_id || locationId

      if (fallbackUserId) params.append('userId', String(fallbackUserId))
      if (fallbackRole) params.append('userRole', String(fallbackRole))
      if (fallbackLocationId) params.append('locationId', String(fallbackLocationId))

      const response = await fetch(`/api/locations/list?${params}`)
      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}))
        setLocations([])
        toast.error(errorBody?.error || 'Unable to load location filters')
        return
      }

      const data = await response.json()
      setLocations(data.locations || [])
    } catch (error) {
      setLocations([])
      toast.error('Unable to load location filters')
    } finally {
      setIsLoadingLocations(false)
    }
  }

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
      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}))
        setAllocationData([])
        toast.error(errorBody?.error || 'Failed to load allocations')
        return
      }

      const data = await response.json()
      setAllocationData(data.allocations || [])
    } catch (error) {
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
      
      // Handle location filter - can be string or array
      if (config.location !== 'all') {
        if (Array.isArray(config.location)) {
          config.location.forEach(loc => params.append('location', loc))
        } else {
          params.append('location', config.location)
        }
      }
      
      if (userId) params.append('userId', userId)

      const response = await fetch(`/api/reports/generate?${params}`)
      if (!response.ok) {
        const errorBody = await response.json().catch(() => ({}))
        throw new Error(errorBody?.error || errorBody?.details || 'Failed to generate report')
      }

      const data = await response.json()
      setReportData(data.records || [])
      toast.success(`Report generated with ${(data.records || []).length} records`)
    } catch (error) {
      console.error('[v0] Generate report error:', error)
      toast.error(error instanceof Error ? error.message : 'Failed to generate report')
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
            value="reports"
            className="rounded-full data-[state=active]:bg-white data-[state=active]:shadow-sm flex items-center gap-2"
          >
            <Database className="h-4 w-4" />
            <span className="hidden sm:inline">Reports</span>
          </TabsTrigger>
          <TabsTrigger
            value="allocations"
            className="rounded-full data-[state=active]:bg-white data-[state=active]:shadow-sm flex items-center gap-2"
          >
            <BarChart3 className="h-4 w-4" />
            <span className="hidden sm:inline">Allocations</span>
          </TabsTrigger>
        </TabsList>

        {/* Reports Tab */}
        <TabsContent value="reports" className="space-y-6 mt-6">
          <ReportBuilder
            reportData={reportData}
            onGenerateReport={handleGenerateReport}
            onExport={handleExport}
            userRole={user?.user_roles?.name}
            isHeadOfficeUser={isHeadOfficeUser}
            locations={locations}
          />

          {reportData.length > 0 && (
            <>
              {/* Stock Levels Report */}
              {(reportData[0]?.current_stock !== undefined || reportData[0]?.status) && (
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

              {/* Receipt Report */}
              {(reportData[0]?.supplier || reportData[0]?.batch_number) && (
                <ReceiptReport
                  data={reportData.map((item) => ({
                    id: item.id,
                    chemical: item.chemical_name || item.chemical,
                    supplier: item.supplier_name || item.supplier,
                    location: item.location_name || item.location,
                    batchNumber: item.batch_number || '',
                    quantity: item.number_of_units || item.quantity || 0,
                    unit: item.unit || 'units',
                    unitPrice: item.unit_price || 0,
                    totalCost: item.total_cost || 0,
                    receiptDate: item.receipt_date || item.date || '',
                  }))}
                  recordCount={reportData.length}
                  type="RECEIPT"
                />
              )}

              {/* Issuance Report */}
              {(reportData[0]?.fromLocation) && (
                <div className="bg-white rounded-lg border border-gray-200 p-6">
                  <h3 className="text-lg font-semibold mb-4">Issuance Report</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-b">
                        <tr>
                          <th className="text-left p-3 font-semibold">Chemical</th>
                          <th className="text-left p-3 font-semibold">From Location</th>
                          <th className="text-left p-3 font-semibold">To Location</th>
                          <th className="text-right p-3 font-semibold">Quantity</th>
                          <th className="text-left p-3 font-semibold">Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportData.map((item) => (
                          <tr key={item.id} className="border-b hover:bg-gray-50">
                            <td className="p-3">{item.chemical_name || item.chemical}</td>
                            <td className="p-3">{item.fromLocation}</td>
                            <td className="p-3">{item.toLocation}</td>
                            <td className="text-right p-3 font-semibold">{item.quantity} {item.unit}</td>
                            <td className="p-3">{item.date}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Allocations Report */}
              {(reportData[0]?.staff) && (
                <div className="bg-white rounded-lg border border-gray-200 p-6">
                  <h3 className="text-lg font-semibold mb-4">Allocations Report</h3>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-gray-50 border-b">
                        <tr>
                          <th className="text-left p-3 font-semibold">Staff</th>
                          <th className="text-left p-3 font-semibold">Chemical</th>
                          <th className="text-left p-3 font-semibold">Location</th>
                          <th className="text-right p-3 font-semibold">Quantity</th>
                          <th className="text-left p-3 font-semibold">Status</th>
                          <th className="text-left p-3 font-semibold">Date</th>
                        </tr>
                      </thead>
                      <tbody>
                        {reportData.map((item) => (
                          <tr key={item.id} className="border-b hover:bg-gray-50">
                            <td className="p-3">{item.staff}</td>
                            <td className="p-3">{item.chemical_name || item.chemical}</td>
                            <td className="p-3">{item.location}</td>
                            <td className="text-right p-3 font-semibold">{item.quantity} {item.unit}</td>
                            <td className="p-3">
                              <span className={`px-2 py-1 rounded text-xs font-semibold ${item.status === 'Active' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}`}>
                                {item.status}
                              </span>
                            </td>
                            <td className="p-3">{item.date}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </>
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
