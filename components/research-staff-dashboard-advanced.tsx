'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Loader2, Download, Filter, Plus, Edit2, Trash2, FileText, BarChart3, TrendingUp, Eye, AlertTriangle } from 'lucide-react'
import { toast } from 'sonner'
import jsPDF from 'jspdf'
import * as XLSX from 'xlsx'
import { format } from 'date-fns'

interface ResearchRecord {
  id: number
  batch_id: string
  batch_number: string
  chemical_id: number
  chemical_name: string
  preparation_rate: number
  rate_unit: string
  concentration_percentage: number
  dilution_ratio: string
  recommended_volume_per_hectare: number
  application_method: string
  research_notes: string
  remarks: string
  consultation_date: string
  storekeeper_confirmation: boolean
  status: string
  provided_by_user_id: number
  created_at: string
  updated_at: string
}

interface ChemicalRateStats {
  chemical_id: number
  chemical_name: string
  total_records: number
  average_rate: number
  min_rate: number
  max_rate: number
  last_updated: string
  rate_trend: 'stable' | 'increasing' | 'decreasing'
}

export function ResearchStaffDashboardAdvanced() {
  const supabase = createClient()
  const [records, setRecords] = useState<ResearchRecord[]>([])
  const [rateStats, setRateStats] = useState<ChemicalRateStats[]>([])
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('all-batches')
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingRecord, setEditingRecord] = useState<ResearchRecord | null>(null)
  const [currentUser, setCurrentUser] = useState<any>(null)
  const [searchTerm, setSearchTerm] = useState('')
  const [filterStatus, setFilterStatus] = useState('all')
  const [isGeneratingReport, setIsGeneratingReport] = useState(false)

  const [formData, setFormData] = useState({
    batch_number: '',
    chemical_id: '',
    chemical_name: '',
    preparation_rate: '',
    rate_unit: 'g/L',
    concentration_percentage: '',
    dilution_ratio: '',
    recommended_volume_per_hectare: '',
    application_method: '',
    research_notes: '',
    remarks: '',
  })

  useEffect(() => {
    const init = async () => {
      await fetchUserData()
      await fetchRecords()
    }
    init()
  }, [])

  const fetchUserData = async () => {
    try {
      const { data: { user } } = await supabase.auth.getUser()
      if (user) {
        const { data: profile } = await supabase
          .from('qcc_users')
          .select('*')
          .eq('email', user.email)
          .single()
        setCurrentUser(profile)
      }
    } catch (err) {
      console.warn('[v0] Error fetching user:', err)
    }
  }

  const fetchRecords = async () => {
    try {
      setLoading(true)
      const { data, error } = await supabase
        .from('preparation_rates')
        .select('*')
        .order('created_at', { ascending: false })

      if (error) throw error

      setRecords(data || [])
      calculateStats(data || [])
      setLoading(false)
    } catch (err) {
      console.error('[v0] Error fetching records:', err)
      toast.error('Failed to load records')
      setLoading(false)
    }
  }

  const calculateStats = (data: ResearchRecord[]) => {
    const grouped: Record<number, ResearchRecord[]> = {}
    
    data.forEach((record) => {
      if (!grouped[record.chemical_id]) {
        grouped[record.chemical_id] = []
      }
      grouped[record.chemical_id].push(record)
    })

    const stats: ChemicalRateStats[] = Object.entries(grouped).map(([chemId, records]) => {
      const rates = records.map((r) => r.preparation_rate)
      const avg = rates.reduce((a, b) => a + b, 0) / rates.length
      const recent = records.slice(0, 3)
      let trend: 'stable' | 'increasing' | 'decreasing' = 'stable'
      
      if (recent.length >= 2) {
        const recentAvg = recent.reduce((a, b) => a + b.preparation_rate, 0) / recent.length
        if (recentAvg > avg * 1.05) trend = 'increasing'
        else if (recentAvg < avg * 0.95) trend = 'decreasing'
      }

      return {
        chemical_id: parseInt(chemId),
        chemical_name: records[0].chemical_name || `Chemical ${chemId}`,
        total_records: records.length,
        average_rate: parseFloat(avg.toFixed(4)),
        min_rate: Math.min(...rates),
        max_rate: Math.max(...rates),
        last_updated: records[0].updated_at,
        rate_trend: trend,
      }
    })

    setRateStats(stats)
  }

  const handleSaveRecord = async () => {
    if (!formData.batch_number || !formData.chemical_name || !formData.preparation_rate) {
      toast.error('Please fill in all required fields')
      return
    }

    try {
      if (editingRecord) {
        const { error } = await supabase
          .from('preparation_rates')
          .update({
            batch_number: formData.batch_number,
            chemical_name: formData.chemical_name,
            preparation_rate: parseFloat(formData.preparation_rate),
            rate_unit: formData.rate_unit,
            concentration_percentage: formData.concentration_percentage ? parseFloat(formData.concentration_percentage) : null,
            dilution_ratio: formData.dilution_ratio || null,
            recommended_volume_per_hectare: formData.recommended_volume_per_hectare ? parseFloat(formData.recommended_volume_per_hectare) : null,
            application_method: formData.application_method || null,
            research_notes: formData.research_notes || null,
            remarks: formData.remarks || null,
            updated_at: new Date().toISOString(),
          })
          .eq('id', editingRecord.id)

        if (error) throw error
        toast.success('Record updated successfully')
      } else {
        const { error } = await supabase
          .from('preparation_rates')
          .insert({
            batch_number: formData.batch_number,
            chemical_id: parseInt(formData.chemical_id) || 1,
            chemical_name: formData.chemical_name,
            preparation_rate: parseFloat(formData.preparation_rate),
            rate_unit: formData.rate_unit,
            concentration_percentage: formData.concentration_percentage ? parseFloat(formData.concentration_percentage) : null,
            dilution_ratio: formData.dilution_ratio || null,
            recommended_volume_per_hectare: formData.recommended_volume_per_hectare ? parseFloat(formData.recommended_volume_per_hectare) : null,
            application_method: formData.application_method || null,
            research_notes: formData.research_notes || null,
            remarks: formData.remarks || null,
            consultation_date: new Date().toISOString(),
            status: 'pending',
            provided_by_user_id: currentUser?.id || 1,
            storekeeper_confirmation: false,
          })

        if (error) throw error
        toast.success('Record created successfully')
      }

      resetForm()
      setIsDialogOpen(false)
      await fetchRecords()
    } catch (err) {
      console.error('[v0] Error saving record:', err)
      toast.error('Failed to save record')
    }
  }

  const handleDeleteRecord = async (id: number) => {
    if (!confirm('Are you sure you want to delete this record?')) return

    try {
      const { error } = await supabase
        .from('preparation_rates')
        .delete()
        .eq('id', id)

      if (error) throw error
      toast.success('Record deleted successfully')
      await fetchRecords()
    } catch (err) {
      console.error('[v0] Error deleting record:', err)
      toast.error('Failed to delete record')
    }
  }

  const handleEditRecord = (record: ResearchRecord) => {
    setEditingRecord(record)
    setFormData({
      batch_number: record.batch_number,
      chemical_id: record.chemical_id.toString(),
      chemical_name: record.chemical_name,
      preparation_rate: record.preparation_rate.toString(),
      rate_unit: record.rate_unit,
      concentration_percentage: record.concentration_percentage?.toString() || '',
      dilution_ratio: record.dilution_ratio || '',
      recommended_volume_per_hectare: record.recommended_volume_per_hectare?.toString() || '',
      application_method: record.application_method || '',
      research_notes: record.research_notes || '',
      remarks: record.remarks || '',
    })
    setIsDialogOpen(true)
  }

  const resetForm = () => {
    setEditingRecord(null)
    setFormData({
      batch_number: '',
      chemical_id: '',
      chemical_name: '',
      preparation_rate: '',
      rate_unit: 'g/L',
      concentration_percentage: '',
      dilution_ratio: '',
      recommended_volume_per_hectare: '',
      application_method: '',
      research_notes: '',
      remarks: '',
    })
  }

  const generateScientificPDFReport = () => {
    try {
      setIsGeneratingReport(true)
      const pdf = new jsPDF()
      const pageWidth = pdf.internal.pageSize.getWidth()
      const pageHeight = pdf.internal.pageSize.getHeight()
      let yPos = 20

      // Header
      pdf.setFontSize(18)
      pdf.text('RESEARCH DEPARTMENT SCIENTIFIC REPORT', pageWidth / 2, yPos, { align: 'center' })
      yPos += 10

      pdf.setFontSize(10)
      pdf.text(`Chemical Batch Inspection & Preparation Rate Documentation`, pageWidth / 2, yPos, { align: 'center' })
      yPos += 8

      pdf.setDrawColor(150, 150, 150)
      pdf.line(20, yPos, pageWidth - 20, yPos)
      yPos += 8

      // Report Metadata
      pdf.setFontSize(9)
      pdf.text(`Report Generated: ${format(new Date(), 'PPpp')}`, 20, yPos)
      pdf.text(`Prepared by: Research Department`, 20, yPos + 5)
      pdf.text(`Total Records Analyzed: ${records.length}`, 20, yPos + 10)
      pdf.text(`Unique Chemicals: ${rateStats.length}`, 20, yPos + 15)
      yPos += 25

      // Executive Summary
      pdf.setFontSize(12)
      pdf.text('EXECUTIVE SUMMARY', 20, yPos)
      yPos += 6

      pdf.setFontSize(9)
      const avgConfirmation = (records.filter((r) => r.storekeeper_confirmation).length / records.length * 100).toFixed(1)
      pdf.text(`Storekeeper Confirmation Rate: ${avgConfirmation}%`, 25, yPos)
      pdf.text(`Records Status Distribution: ${records.filter((r) => r.status === 'pending').length} Pending, ${records.filter((r) => r.status === 'approved').length} Approved`, 25, yPos + 5)
      yPos += 15

      // Chemical Rate Statistics Section
      pdf.setFontSize(12)
      pdf.text('CHEMICAL PREPARATION RATE ANALYSIS', 20, yPos)
      yPos += 6

      pdf.setFontSize(8)
      rateStats.forEach((stat, idx) => {
        if (yPos > pageHeight - 40) {
          pdf.addPage()
          yPos = 20
        }

        pdf.text(`${idx + 1}. ${stat.chemical_name}`, 25, yPos)
        pdf.text(`   Average Rate: ${stat.average_rate} ${stat.rate_unit} | Min: ${stat.min_rate} | Max: ${stat.max_rate}`, 25, yPos + 4)
        pdf.text(`   Records: ${stat.total_records} | Trend: ${stat.rate_trend} | Last Updated: ${format(new Date(stat.last_updated), 'PPP')}`, 25, yPos + 8)
        yPos += 13
      })

      // Detailed Records Section
      yPos += 5
      pdf.addPage()
      yPos = 20

      pdf.setFontSize(12)
      pdf.text('DETAILED INSPECTION RECORDS', 20, yPos)
      yPos += 8

      // Table Header
      pdf.setFontSize(8)
      pdf.setFillColor(200, 200, 200)
      const headers = ['Batch', 'Chemical', 'Rate', 'Conc%', 'Dil.Ratio', 'Vol/Ha', 'App.Method', 'Status']
      const colWidths = [20, 25, 15, 12, 15, 15, 20, 15]
      let xPos = 15
      
      headers.forEach((header, idx) => {
        pdf.text(header, xPos, yPos, { maxWidth: colWidths[idx] })
        xPos += colWidths[idx]
      })
      yPos += 5

      pdf.setFillColor(240, 240, 240)
      const filteredRecords = records.filter((r) => {
        if (filterStatus !== 'all' && r.status !== filterStatus) return false
        if (searchTerm && !r.batch_number.includes(searchTerm) && !r.chemical_name.includes(searchTerm)) return false
        return true
      })

      filteredRecords.forEach((record) => {
        if (yPos > pageHeight - 15) {
          pdf.addPage()
          yPos = 20
        }

        xPos = 15
        const values = [
          record.batch_number,
          record.chemical_name.substring(0, 15),
          record.preparation_rate.toString(),
          record.concentration_percentage?.toString() || '-',
          record.dilution_ratio || '-',
          record.recommended_volume_per_hectare?.toString() || '-',
          record.application_method?.substring(0, 12) || '-',
          record.status,
        ]

        values.forEach((value, idx) => {
          pdf.text(value, xPos, yPos, { maxWidth: colWidths[idx] - 2 })
          xPos += colWidths[idx]
        })
        yPos += 5
      })

      // Methodology Section
      pdf.addPage()
      yPos = 20
      pdf.setFontSize(12)
      pdf.text('METHODOLOGY & DOCUMENTATION', 20, yPos)
      yPos += 8

      pdf.setFontSize(9)
      pdf.text('This report documents the systematic collection and analysis of chemical preparation rates as determined by the Research Department.', 20, yPos, { maxWidth: pageWidth - 40 })
      yPos += 10
      pdf.text('Key Metrics Tracked:', 20, yPos)
      yPos += 5

      pdf.setFontSize(8)
      const metrics = [
        '• Preparation Rate (g/L or unit as specified)',
        '• Concentration Percentage (%)',
        '• Dilution Ratio (volume ratios)',
        '• Recommended Volume per Hectare (L)',
        '• Application Method (Spray, Drench, etc.)',
        '• Storekeeper Confirmation Status',
      ]
      metrics.forEach((metric) => {
        pdf.text(metric, 25, yPos)
        yPos += 4
      })

      pdf.save(`Research-Scientific-Report-${format(new Date(), 'yyyy-MM-dd')}.pdf`)
      toast.success('PDF report generated successfully')
    } catch (err) {
      console.error('[v0] Error generating PDF:', err)
      toast.error('Failed to generate PDF report')
    } finally {
      setIsGeneratingReport(false)
    }
  }

  const generateScientificExcelReport = () => {
    try {
      setIsGeneratingReport(true)
      const ws1Data = [
        ['RESEARCH DEPARTMENT SCIENTIFIC REPORT - CHEMICAL BATCH INSPECTION'],
        ['Report Generated:', format(new Date(), 'PPpp')],
        ['Prepared by: Research Department'],
        [],
        ['SUMMARY STATISTICS'],
        ['Total Records:', records.length],
        ['Unique Chemicals:', rateStats.length],
        ['Confirmed Records:', records.filter((r) => r.storekeeper_confirmation).length],
        ['Pending Approval:', records.filter((r) => r.status === 'pending').length],
        [],
        ['CHEMICAL RATE STATISTICS'],
        ['Chemical Name', 'Total Records', 'Average Rate', 'Min Rate', 'Max Rate', 'Rate Trend', 'Last Updated'],
        ...rateStats.map((stat) => [
          stat.chemical_name,
          stat.total_records,
          stat.average_rate,
          stat.min_rate,
          stat.max_rate,
          stat.rate_trend,
          format(new Date(stat.last_updated), 'PPP'),
        ]),
      ]

      const ws2Data = [
        ['DETAILED INSPECTION RECORDS'],
        ['Batch Number', 'Chemical Name', 'Preparation Rate', 'Rate Unit', 'Concentration %', 'Dilution Ratio', 'Vol/Hectare', 'Application Method', 'Research Notes', 'Status', 'Date'],
        ...records.map((record) => [
          record.batch_number,
          record.chemical_name,
          record.preparation_rate,
          record.rate_unit,
          record.concentration_percentage || '',
          record.dilution_ratio || '',
          record.recommended_volume_per_hectare || '',
          record.application_method || '',
          record.research_notes || '',
          record.status,
          format(new Date(record.created_at), 'PPP'),
        ]),
      ]

      const wb = XLSX.utils.book_new()
      const ws1 = XLSX.utils.aoa_to_sheet(ws1Data)
      const ws2 = XLSX.utils.aoa_to_sheet(ws2Data)

      ws1.['!cols'] = [{ wch: 20 }, { wch: 15 }, { wch: 15 }, { wch: 12 }, { wch: 12 }, { wch: 15 }, { wch: 15 }]
      ws2.['!cols'] = [{ wch: 18 }, { wch: 18 }, { wch: 15 }, { wch: 12 }, { wch: 13 }, { wch: 13 }, { wch: 12 }, { wch: 15 }, { wch: 20 }, { wch: 12 }, { wch: 12 }]

      XLSX.utils.book_append_sheet(wb, ws1, 'Summary')
      XLSX.utils.book_append_sheet(wb, ws2, 'Detailed Records')

      XLSX.writeFile(wb, `Research-Scientific-Report-${format(new Date(), 'yyyy-MM-dd')}.xlsx`)
      toast.success('Excel report generated successfully')
    } catch (err) {
      console.error('[v0] Error generating Excel:', err)
      toast.error('Failed to generate Excel report')
    } finally {
      setIsGeneratingReport(false)
    }
  }

  const filteredRecords = records.filter((record) => {
    if (filterStatus !== 'all' && record.status !== filterStatus) return false
    if (searchTerm && !record.batch_number.toLowerCase().includes(searchTerm.toLowerCase()) && 
        !record.chemical_name.toLowerCase().includes(searchTerm.toLowerCase())) return false
    return true
  })

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold">Research Department Dashboard</h1>
          <p className="text-muted-foreground mt-2">Chemical Batch Inspection & Scientific Rate Documentation</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={generateScientificPDFReport} disabled={isGeneratingReport} variant="outline" className="gap-2">
            <FileText className="h-4 w-4" />
            Export PDF Report
          </Button>
          <Button onClick={generateScientificExcelReport} disabled={isGeneratingReport} variant="outline" className="gap-2">
            <BarChart3 className="h-4 w-4" />
            Export Excel Report
          </Button>
          <Button onClick={() => {
            resetForm()
            setIsDialogOpen(true)
          }} className="gap-2">
            <Plus className="h-4 w-4" />
            New Record
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
        <TabsList className="grid w-full grid-cols-3">
          <TabsTrigger value="all-batches">All Batches</TabsTrigger>
          <TabsTrigger value="rate-history">Rate History & Trends</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
        </TabsList>

        {/* All Batches Tab */}
        <TabsContent value="all-batches" className="space-y-4">
          <div className="flex gap-4 items-end">
            <div className="flex-1">
              <Label htmlFor="search">Search Batches</Label>
              <Input
                id="search"
                placeholder="Search by batch number or chemical name..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="w-40">
              <Label htmlFor="status-filter">Filter by Status</Label>
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger id="status-filter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-3">
            {filteredRecords.length === 0 ? (
              <Card>
                <CardContent className="pt-6 text-center text-muted-foreground">
                  No records found matching your criteria
                </CardContent>
              </Card>
            ) : (
              filteredRecords.map((record) => (
                <Card key={record.id}>
                  <CardHeader>
                    <div className="flex items-start justify-between">
                      <div>
                        <CardTitle>{record.batch_number}</CardTitle>
                        <CardDescription>
                          {record.chemical_name} • {format(new Date(record.created_at), 'PPP')}
                        </CardDescription>
                      </div>
                      <div className="flex gap-2 items-center">
                        <Badge variant={record.status === 'approved' ? 'default' : record.status === 'pending' ? 'secondary' : 'destructive'}>
                          {record.status}
                        </Badge>
                        {record.storekeeper_confirmation && (
                          <Badge className="bg-green-100 text-green-800">Confirmed</Badge>
                        )}
                        <Button size="sm" variant="ghost" onClick={() => handleEditRecord(record)}>
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button size="sm" variant="ghost" onClick={() => handleDeleteRecord(record.id)}>
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
                      <div>
                        <p className="text-muted-foreground">Preparation Rate</p>
                        <p className="font-semibold">{record.preparation_rate} {record.rate_unit}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Concentration</p>
                        <p className="font-semibold">{record.concentration_percentage || '-'}%</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Dilution Ratio</p>
                        <p className="font-semibold">{record.dilution_ratio || '-'}</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Volume/Hectare</p>
                        <p className="font-semibold">{record.recommended_volume_per_hectare || '-'} L</p>
                      </div>
                      <div>
                        <p className="text-muted-foreground">Application</p>
                        <p className="font-semibold">{record.application_method || '-'}</p>
                      </div>
                    </div>
                    {record.research_notes && (
                      <div className="mt-3">
                        <p className="text-xs text-muted-foreground">Research Notes</p>
                        <p className="text-sm">{record.research_notes}</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              ))
            )}
          </div>
        </TabsContent>

        {/* Rate History Tab */}
        <TabsContent value="rate-history" className="space-y-4">
          {rateStats.length === 0 ? (
            <Card>
              <CardContent className="pt-6 text-center text-muted-foreground">
                No rate history data available
              </CardContent>
            </Card>
          ) : (
            rateStats.map((stat) => (
              <Card key={stat.chemical_id}>
                <CardHeader>
                  <div className="flex items-center justify-between">
                    <div>
                      <CardTitle className="flex items-center gap-2">
                        {stat.chemical_name}
                        <Badge variant={stat.rate_trend === 'stable' ? 'secondary' : stat.rate_trend === 'increasing' ? 'default' : 'destructive'}>
                          {stat.rate_trend === 'increasing' ? <TrendingUp className="h-3 w-3" /> : null}
                          {stat.rate_trend}
                        </Badge>
                      </CardTitle>
                      <CardDescription>Rate history and trends</CardDescription>
                    </div>
                  </div>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-5 gap-4">
                    <div className="p-3 bg-blue-50 rounded">
                      <p className="text-xs text-muted-foreground">Total Records</p>
                      <p className="text-2xl font-bold text-blue-600">{stat.total_records}</p>
                    </div>
                    <div className="p-3 bg-green-50 rounded">
                      <p className="text-xs text-muted-foreground">Average Rate</p>
                      <p className="text-2xl font-bold text-green-600">{stat.average_rate}</p>
                    </div>
                    <div className="p-3 bg-orange-50 rounded">
                      <p className="text-xs text-muted-foreground">Min Rate</p>
                      <p className="text-2xl font-bold text-orange-600">{stat.min_rate}</p>
                    </div>
                    <div className="p-3 bg-red-50 rounded">
                      <p className="text-xs text-muted-foreground">Max Rate</p>
                      <p className="text-2xl font-bold text-red-600">{stat.max_rate}</p>
                    </div>
                    <div className="p-3 bg-purple-50 rounded">
                      <p className="text-xs text-muted-foreground">Last Updated</p>
                      <p className="text-sm font-semibold text-purple-600">{format(new Date(stat.last_updated), 'MMM dd')}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        {/* Analytics Tab */}
        <TabsContent value="analytics" className="space-y-4">
          <div className="grid gap-4 md:grid-cols-3">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Total Records</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{records.length}</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Confirmation Rate</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{records.length > 0 ? (records.filter((r) => r.storekeeper_confirmation).length / records.length * 100).toFixed(1) : 0}%</div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm font-medium">Unique Chemicals</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-3xl font-bold">{rateStats.length}</div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Status Distribution</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span>Pending Approval</span>
                    <span className="font-semibold">{records.filter((r) => r.status === 'pending').length}</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded h-2">
                    <div
                      className="bg-yellow-500 h-2 rounded"
                      style={{ width: `${records.length > 0 ? (records.filter((r) => r.status === 'pending').length / records.length * 100) : 0}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span>Approved</span>
                    <span className="font-semibold">{records.filter((r) => r.status === 'approved').length}</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded h-2">
                    <div
                      className="bg-green-500 h-2 rounded"
                      style={{ width: `${records.length > 0 ? (records.filter((r) => r.status === 'approved').length / records.length * 100) : 0}%` }}
                    />
                  </div>
                </div>
                <div>
                  <div className="flex justify-between text-sm mb-1">
                    <span>Rejected</span>
                    <span className="font-semibold">{records.filter((r) => r.status === 'rejected').length}</span>
                  </div>
                  <div className="w-full bg-gray-200 rounded h-2">
                    <div
                      className="bg-red-500 h-2 rounded"
                      style={{ width: `${records.length > 0 ? (records.filter((r) => r.status === 'rejected').length / records.length * 100) : 0}%` }}
                    />
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Alert>
            <AlertTriangle className="h-4 w-4" />
            <AlertDescription>
              All research department inspection records are permanently stored for regulatory compliance and scientific documentation purposes.
            </AlertDescription>
          </Alert>
        </TabsContent>
      </Tabs>

      {/* CRUD Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingRecord ? 'Edit Inspection Record' : 'Create New Inspection Record'}</DialogTitle>
            <DialogDescription>
              Document chemical batch inspection and preparation rate information
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="batch_number">Batch Number *</Label>
                <Input
                  id="batch_number"
                  value={formData.batch_number}
                  onChange={(e) => setFormData({ ...formData, batch_number: e.target.value })}
                  placeholder="e.g., BATCH-2026-001"
                />
              </div>
              <div>
                <Label htmlFor="chemical_name">Chemical Name *</Label>
                <Input
                  id="chemical_name"
                  value={formData.chemical_name}
                  onChange={(e) => setFormData({ ...formData, chemical_name: e.target.value })}
                  placeholder="Enter chemical name"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-4">
              <div>
                <Label htmlFor="preparation_rate">Preparation Rate *</Label>
                <Input
                  id="preparation_rate"
                  type="number"
                  step="0.0001"
                  value={formData.preparation_rate}
                  onChange={(e) => setFormData({ ...formData, preparation_rate: e.target.value })}
                  placeholder="0.00"
                />
              </div>
              <div>
                <Label htmlFor="rate_unit">Unit</Label>
                <Select value={formData.rate_unit} onValueChange={(value) => setFormData({ ...formData, rate_unit: value })}>
                  <SelectTrigger id="rate_unit">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="g/L">g/L</SelectItem>
                    <SelectItem value="ml/L">ml/L</SelectItem>
                    <SelectItem value="ppm">ppm</SelectItem>
                    <SelectItem value="mg/L">mg/L</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label htmlFor="concentration">Concentration (%)</Label>
                <Input
                  id="concentration"
                  type="number"
                  step="0.1"
                  value={formData.concentration_percentage}
                  onChange={(e) => setFormData({ ...formData, concentration_percentage: e.target.value })}
                  placeholder="0.0"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label htmlFor="dilution_ratio">Dilution Ratio</Label>
                <Input
                  id="dilution_ratio"
                  value={formData.dilution_ratio}
                  onChange={(e) => setFormData({ ...formData, dilution_ratio: e.target.value })}
                  placeholder="e.g., 1:10"
                />
              </div>
              <div>
                <Label htmlFor="volume_hectare">Recommended Volume per Hectare (L)</Label>
                <Input
                  id="volume_hectare"
                  type="number"
                  step="0.1"
                  value={formData.recommended_volume_per_hectare}
                  onChange={(e) => setFormData({ ...formData, recommended_volume_per_hectare: e.target.value })}
                  placeholder="0.0"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="application">Application Method</Label>
              <Input
                id="application"
                value={formData.application_method}
                onChange={(e) => setFormData({ ...formData, application_method: e.target.value })}
                placeholder="e.g., Spray, Drench, Injection"
              />
            </div>

            <div>
              <Label htmlFor="research_notes">Research Notes</Label>
              <Textarea
                id="research_notes"
                value={formData.research_notes}
                onChange={(e) => setFormData({ ...formData, research_notes: e.target.value })}
                placeholder="Add detailed research observations and notes..."
                rows={3}
              />
            </div>

            <div>
              <Label htmlFor="remarks">Remarks</Label>
              <Textarea
                id="remarks"
                value={formData.remarks}
                onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                placeholder="Additional remarks or comments..."
                rows={2}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
            <Button onClick={handleSaveRecord}>
              {editingRecord ? 'Update Record' : 'Create Record'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
