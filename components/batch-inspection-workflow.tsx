'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { CheckCircle2, AlertTriangle, Loader2, Plus, ClipboardList, FileText } from 'lucide-react'
import { toast } from 'sonner'

interface BatchInspection {
  id: string
  batch_number: string
  chemical_id: number
  quantity_expected: number
  inspection_status: 'Pending' | 'In Progress' | 'Completed' | 'Rejected'
  quality_rating: number | null
  remarks: string | null
  inspected_by: number | null
  inspected_at: string | null
  created_at: string
  chemical_name?: string
  supplier_name?: string
  quantity_received?: number
  receipt_date?: string
  expiry_date?: string
}

export function BatchInspectionWorkflow() {
  const supabase = createClient()
  const [batches, setBatches] = useState<BatchInspection[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [selectedBatch, setSelectedBatch] = useState<BatchInspection | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [user, setUser] = useState<any>(null)
  const [formData, setFormData] = useState({
    quality_rating: 5,
    remarks: '',
  })
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    fetchUser()
    fetchBatches()
  }, [])

  const fetchUser = () => {
    // The app uses custom localStorage-based auth (not Supabase Auth)
    try {
      const stored = localStorage.getItem('qcc_user')
      if (stored) {
        setUser(JSON.parse(stored))
      }
    } catch (error) {
      console.error('[v0] Error fetching user:', error)
    }
  }

  const fetchBatches = async () => {
    try {
      setIsLoading(true)
      
      // Fetch uninspected batches with chemical and receipt details
      const { data, error } = await supabase
        .from('chemical_batch_inspections')
        .select(`
          *,
          chemicals (name),
          chemical_receipts (
            number_of_units,
            receipt_date,
            expiry_date,
            suppliers (name)
          )
        `)
        .is('inspection_status', null)
        .order('created_at', { ascending: false })

      if (error) throw error
      
      // Transform the data to flatten nested structures
      const transformedBatches = (data || []).map((batch: any) => ({
        ...batch,
        chemical_name: batch.chemicals?.name || `Chemical #${batch.chemical_id}`,
        supplier_name: batch.chemical_receipts?.[0]?.suppliers?.name || 'Unknown Supplier',
        quantity_received: batch.chemical_receipts?.[0]?.number_of_units || batch.quantity_expected,
        receipt_date: batch.chemical_receipts?.[0]?.receipt_date,
        expiry_date: batch.chemical_receipts?.[0]?.expiry_date,
      }))
      
      setBatches(transformedBatches)
    } catch (error) {
      console.error('[v0] Error fetching batches:', error)
      toast.error('Failed to load batch inspections')
    } finally {
      setIsLoading(false)
    }
  }

  const handleSubmitInspection = async () => {
    if (!selectedBatch) return

    try {
      setIsSubmitting(true)
      const { error } = await supabase
        .from('chemical_batch_inspections')
        .update({
          inspection_status: 'Completed',
          quality_rating: formData.quality_rating,
          remarks: formData.remarks,
          inspected_by: user?.id,
          inspected_at: new Date().toISOString(),
        })
        .eq('id', selectedBatch.id)

      if (error) throw error

      toast.success('Batch inspection completed successfully')
      setIsDialogOpen(false)
      setFormData({ quality_rating: 5, remarks: '' })
      setSelectedBatch(null)
      fetchBatches()
    } catch (error) {
      console.error('Error submitting inspection:', error)
      toast.error('Failed to save inspection')
    } finally {
      setIsSubmitting(false)
    }
  }

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { color: string; icon: any }> = {
      'Pending': { color: 'bg-yellow-100 text-yellow-800', icon: AlertTriangle },
      'In Progress': { color: 'bg-blue-100 text-blue-800', icon: Loader2 },
      'Completed': { color: 'bg-green-100 text-green-800', icon: CheckCircle2 },
      'Rejected': { color: 'bg-red-100 text-red-800', icon: AlertTriangle },
    }
    const config = statusConfig[status] || statusConfig['Pending']
    return <Badge className={config.color}>{status}</Badge>
  }

  const getQualityColor = (rating: number | null) => {
    if (!rating) return 'text-gray-500'
    if (rating >= 4) return 'text-green-600'
    if (rating >= 3) return 'text-yellow-600'
    return 'text-red-600'
  }

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <Card className="border-0 shadow-sm bg-gradient-to-r from-green-50 to-emerald-50">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <ClipboardList className="h-5 w-5" />
                Chemical Batch Inspection Workflow
              </CardTitle>
              <CardDescription>
                Multi-department inspection and quality assurance process
              </CardDescription>
            </div>
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
              <DialogTrigger asChild>
                <Button className="gap-2">
                  <Plus className="h-4 w-4" />
                  New Inspection
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-lg">
                <DialogHeader>
                  <DialogTitle>Create Batch Inspection</DialogTitle>
                  <DialogDescription>
                    Schedule a new batch for inspection
                  </DialogDescription>
                </DialogHeader>
                {/* Future: Add form to create new inspection */}
              </DialogContent>
            </Dialog>
          </div>
        </CardHeader>
      </Card>

      <Tabs defaultValue="pending" className="w-full">
        <TabsList>
          <TabsTrigger value="pending">
            Pending ({batches.filter(b => b.inspection_status === 'Pending').length})
          </TabsTrigger>
          <TabsTrigger value="inprogress">
            In Progress ({batches.filter(b => b.inspection_status === 'In Progress').length})
          </TabsTrigger>
          <TabsTrigger value="completed">
            Completed ({batches.filter(b => b.inspection_status === 'Completed').length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="pending" className="space-y-4">
          {batches.filter(b => b.inspection_status === 'Pending').length === 0 ? (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>No pending batch inspections</AlertDescription>
            </Alert>
          ) : (
            batches.filter(b => b.inspection_status === 'Pending').map((batch) => (
              <Card key={batch.id} className="hover:shadow-md transition-shadow">
                <CardContent className="pt-6">
                  <div className="space-y-4">
                    <div className="flex items-start justify-between">
                      <div className="space-y-3">
                        <div>
                          <h3 className="font-semibold text-lg">{batch.chemical_name}</h3>
                          <p className="text-xs text-muted-foreground">Batch #{batch.batch_number}</p>
                        </div>
                        <div className="grid grid-cols-2 gap-3 text-sm">
                          <div>
                            <span className="font-medium text-muted-foreground">Supplier:</span>
                            <p className="text-base">{batch.supplier_name}</p>
                          </div>
                          <div>
                            <span className="font-medium text-muted-foreground">Qty Received:</span>
                            <p className="text-base"><Badge variant="outline">{batch.quantity_received} units</Badge></p>
                          </div>
                          {batch.receipt_date && (
                            <div>
                              <span className="font-medium text-muted-foreground">Receipt Date:</span>
                              <p className="text-sm">{new Date(batch.receipt_date).toLocaleDateString()}</p>
                            </div>
                          )}
                          {batch.expiry_date && (
                            <div>
                              <span className="font-medium text-muted-foreground">Expiry Date:</span>
                              <p className="text-sm">{new Date(batch.expiry_date).toLocaleDateString()}</p>
                            </div>
                          )}
                        </div>
                      </div>
                      {getStatusBadge(batch.inspection_status)}
                    </div>
                    <Dialog>
                      <DialogTrigger asChild>
                        <Button 
                          onClick={() => setSelectedBatch(batch)}
                          className="w-full"
                        >
                          Start Inspection
                        </Button>
                      </DialogTrigger>
                      <DialogContent className="max-w-lg">
                        <DialogHeader>
                          <DialogTitle>Inspect Batch {batch.batch_number}</DialogTitle>
                          <DialogDescription>
                            Record inspection findings for this batch
                          </DialogDescription>
                        </DialogHeader>
                        <div className="space-y-4">
                          <div className="space-y-2">
                            <Label htmlFor="quality-rating">Quality Rating (1-5)</Label>
                            <Select 
                              value={formData.quality_rating.toString()}
                              onValueChange={(val) => setFormData({ ...formData, quality_rating: parseInt(val) })}
                            >
                              <SelectTrigger>
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="5">5 - Excellent</SelectItem>
                                <SelectItem value="4">4 - Good</SelectItem>
                                <SelectItem value="3">3 - Fair</SelectItem>
                                <SelectItem value="2">2 - Poor</SelectItem>
                                <SelectItem value="1">1 - Damaged</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>
                          <div className="space-y-2">
                            <Label htmlFor="remarks">Inspection Remarks</Label>
                            <Textarea
                              id="remarks"
                              placeholder="Document any observations, issues, or notes..."
                              value={formData.remarks}
                              onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                              className="min-h-24"
                            />
                          </div>
                          <Button 
                            onClick={handleSubmitInspection}
                            disabled={isSubmitting}
                            className="w-full"
                          >
                            {isSubmitting ? 'Saving...' : 'Complete Inspection'}
                          </Button>
                        </div>
                      </DialogContent>
                    </Dialog>
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="inprogress" className="space-y-4">
          {batches.filter(b => b.inspection_status === 'In Progress').length === 0 ? (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>No inspections in progress</AlertDescription>
            </Alert>
          ) : (
            batches.filter(b => b.inspection_status === 'In Progress').map((batch) => (
              <Card key={batch.id} className="border-blue-200 bg-blue-50">
                <CardContent className="pt-6">
                  <div className="flex items-start justify-between">
                    <div>
                      <h3 className="font-semibold">Batch {batch.batch_number}</h3>
                      <p className="text-sm text-muted-foreground mt-1">Started: {new Date(batch.created_at).toLocaleDateString()}</p>
                    </div>
                    {getStatusBadge(batch.inspection_status)}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>

        <TabsContent value="completed" className="space-y-4">
          {batches.filter(b => b.inspection_status === 'Completed').length === 0 ? (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>No completed inspections</AlertDescription>
            </Alert>
          ) : (
            batches.filter(b => b.inspection_status === 'Completed').map((batch) => (
              <Card key={batch.id} className="border-green-200 bg-green-50">
                <CardContent className="pt-6">
                  <div className="space-y-3">
                    <div className="flex items-start justify-between">
                      <div>
                        <h3 className="font-semibold">Batch {batch.batch_number}</h3>
                        <p className="text-sm text-muted-foreground mt-1">Inspected: {batch.inspected_at ? new Date(batch.inspected_at).toLocaleDateString() : 'N/A'}</p>
                      </div>
                      {getStatusBadge(batch.inspection_status)}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-medium">Quality Rating:</span>
                      <Badge className={`${getQualityColor(batch.quality_rating)} border`}>
                        {batch.quality_rating ? `${batch.quality_rating}/5` : 'N/A'}
                      </Badge>
                    </div>
                    {batch.remarks && (
                      <div className="bg-white p-2 rounded text-sm">
                        <p className="font-medium text-xs text-muted-foreground mb-1">Remarks:</p>
                        <p>{batch.remarks}</p>
                      </div>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}
