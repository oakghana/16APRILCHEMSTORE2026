'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { BarChart3, Download } from 'lucide-react'
import { toast } from 'sonner'

interface ReportBuilderProps {
  onGenerateReport?: (config: ReportConfig) => Promise<void>
  onExport?: (format: 'csv' | 'excel', data: any[]) => void
  reportData?: any[]
  userRole?: string
  isHeadOfficeUser?: boolean
  locations?: Array<{ id: string; name: string }>
  chemicals?: Array<{ id: string; name: string }>
}

export interface ReportConfig {
  reportType: string
  dateFrom: string
  dateTo: string
  chemical: string
  location: string | string[]
}

export function ReportBuilder({ 
  onGenerateReport, 
  onExport, 
  reportData,
  userRole,
  isHeadOfficeUser,
  locations = [],
  chemicals = []
}: ReportBuilderProps) {
  const [config, setConfig] = useState<ReportConfig>({
    reportType: 'stock-levels',
    dateFrom: '',
    dateTo: '',
    chemical: 'all',
    location: isHeadOfficeUser ? [] : 'all',
  })
  const [isLoading, setIsLoading] = useState(false)
  const [hasGenerated, setHasGenerated] = useState(false)

  const handleGenerateReport = async () => {
    if (!config.dateFrom || !config.dateTo) {
      toast.error('Please select date range')
      return
    }

    setIsLoading(true)
    try {
      if (onGenerateReport) {
        await onGenerateReport(config)
      }
      setHasGenerated(true)
      toast.success('Report generated successfully')
    } catch (error) {
      console.error('[v0] Report generation error:', error)
      toast.error('Failed to generate report')
    } finally {
      setIsLoading(false)
    }
  }

  const handleExport = (format: 'csv' | 'excel') => {
    if (!reportData || reportData.length === 0) {
      toast.error('No data to export')
      return
    }
    if (onExport) {
      onExport(format, reportData)
    }
    toast.success(`Exported to ${format.toUpperCase()}`)
  }

  const handleClearReport = () => {
    setHasGenerated(false)
    setConfig({
      reportType: 'stock-levels',
      dateFrom: '',
      dateTo: '',
      chemical: 'all',
      location: 'all',
    })
  }

  return (
    <div className="space-y-6">
      <Card className="border-0 bg-gradient-to-br from-blue-50 to-blue-50/50 shadow-sm">
        <CardHeader>
          <div className="flex items-start justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-2xl">
                <BarChart3 className="h-6 w-6 text-blue-600" />
                Report Builder
              </CardTitle>
              <CardDescription>Generate and analyze chemical inventory reports with advanced filtering</CardDescription>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {}} // Show Advanced button placeholder
            >
              Show Advanced
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-6">
          {/* Report Configuration */}
          <div className="space-y-4">
            <h3 className="font-semibold text-sm text-gray-700">Report Configuration</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {/* Report Type */}
              <div className="space-y-2">
                <label className="text-sm font-medium">Report Type</label>
                <Select value={config.reportType} onValueChange={(value) => setConfig({ ...config, reportType: value })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="stock-levels">Stock Levels Report</SelectItem>
                    <SelectItem value="issuance">Issuance Report</SelectItem>
                    <SelectItem value="receipt">Receipt Report</SelectItem>
                    <SelectItem value="allocations">Allocations Report</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {/* Date From */}
              <div className="space-y-2">
                <label className="text-sm font-medium">Date From</label>
                <Input
                  type="date"
                  value={config.dateFrom}
                  onChange={(e) => setConfig({ ...config, dateFrom: e.target.value })}
                  placeholder="dd/mm/yyyy"
                />
              </div>

              {/* Date To */}
              <div className="space-y-2">
                <label className="text-sm font-medium">Date To</label>
                <Input
                  type="date"
                  value={config.dateTo}
                  onChange={(e) => setConfig({ ...config, dateTo: e.target.value })}
                  placeholder="dd/mm/yyyy"
                />
              </div>

              {/* Chemical */}
              <div className="space-y-2">
                <label className="text-sm font-medium">Chemical</label>
                <Select value={config.chemical} onValueChange={(value) => setConfig({ ...config, chemical: value })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All Chemicals</SelectItem>
                    {chemicals.map((chem) => (
                      <SelectItem key={chem.id} value={chem.id}>{chem.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          {/* Location Filter */}
          {isHeadOfficeUser && (
            <div className="space-y-4">
              <h3 className="font-semibold text-sm text-gray-700">Location Filter</h3>
              <Select 
                value={Array.isArray(config.location) ? config.location[0] || 'all' : config.location} 
                onValueChange={(value) => setConfig({ ...config, location: value })}
              >
                <SelectTrigger className="w-full md:w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Locations</SelectItem>
                  {locations && locations.length > 0 && locations.map((loc: any) => (
                    <SelectItem key={loc.id} value={loc.id}>
                      {loc.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-wrap items-center gap-3 border-t pt-6">
            <Button onClick={handleGenerateReport} disabled={isLoading} size="lg" className="bg-blue-600 hover:bg-blue-700">
              {isLoading ? 'Generating...' : 'Generate Report'}
            </Button>

            {hasGenerated && reportData && reportData.length > 0 && (
              <>
                <Button
                  variant="outline"
                  onClick={() => handleExport('csv')}
                  className="gap-2"
                >
                  <Download className="h-4 w-4" />
                  CSV ({reportData.length})
                </Button>
                <Button
                  variant="outline"
                  onClick={() => handleExport('excel')}
                  className="gap-2"
                >
                  <Download className="h-4 w-4" />
                  Excel ({reportData.length})
                </Button>
                <Button variant="ghost" onClick={handleClearReport} className="ml-auto text-gray-600">
                  Clear Report
                </Button>
              </>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
