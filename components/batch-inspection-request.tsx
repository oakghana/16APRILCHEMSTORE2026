'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Loader2, CheckCircle2, AlertTriangle, Plus, Phone, Mail, User, ArrowRight, FlaskConical, Calculator } from 'lucide-react'
import { toast } from 'sonner'
import { ResearchBatchInspection } from '@/components/research-batch-inspection'

export function BatchInspectionRequest() {
  const supabase = createClient()
  const [isOpen, setIsOpen] = useState(false)
  const [batches, setBatches] = useState<any[]>([])
  const [selectedBatches, setSelectedBatches] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [notes, setNotes] = useState('')
  const [user, setUser] = useState<any>(null)
  const [inspections, setInspections] = useState<any[]>([])
  
  // Preparation rate state
  const [prepRateDialogOpen, setPrepRateDialogOpen] = useState(false)
  const [selectedInspectionForRate, setSelectedInspectionForRate] = useState<any>(null)
  const [preparationRates, setPreparationRates] = useState<any[]>([])
  const [loadingRates, setLoadingRates] = useState(false)

  useEffect(() => {
    fetchUser()
    fetchBatches()
    fetchInspections()
  }, [])

  const fetchUser = () => {
    // The app uses custom localStorage-based auth (not Supabase Auth)
    try {
      const stored = localStorage.getItem('qcc_user')
      if (stored) {
        setUser(JSON.parse(stored))
      }
    } catch (err) {
      console.error('Auth fetch error:', err)
    }
  }

  const fetchBatches = async () => {
    try {
      // First get the Nsawam Stores location ID (Head Office / Central Store only)
      const { data: nsawamLoc } = await supabase
        .from('qcc_locations')
        .select('id')
        .ilike('name', '%Nsawam%')
        .maybeSingle()

      // Also get any location flagged as head_office or central type
      const { data: hoLocs } = await supabase
        .from('qcc_locations')
        .select('id')
        .in('type', ['head_office', 'central', 'ho'])

      const allowedLocationIds = [
        ...(nsawamLoc ? [nsawamLoc.id] : []),
        ...(hoLocs?.map((l: any) => l.id) || []),
      ]

      // Get all stock records
      let query = supabase
        .from('chemical_stock')
        .select(`
          id,
          chemical_id,
          location_id,
          current_stock,
          chemicals(id, name, measurement_unit),
          qcc_locations(id, name)
        `)
        .gt('current_stock', 0)
        .order('chemical_id', { ascending: true })

      if (allowedLocationIds.length > 0) {
        query = query.in('location_id', allowedLocationIds)
      }

      const { data: allStock, error } = await query
      if (error) throw error

      // Get all batches that have been inspected (unlocked_at is set = inspection completed OR status = 'completed')
      const { data: inspectedBatches, error: inspError } = await supabase
        .from('inspection_batches')
        .select('chemical_id, location_id')
        .or('unlocked_at.not.is.null,status.eq.completed')

      if (inspError) console.warn('Error fetching inspected batches:', inspError)

      // Filter out batches that have already been inspected
      const inspectedKeys = new Set(
        (inspectedBatches || []).map(b => `${b.chemical_id}-${b.location_id}`)
      )

      const uninspectedBatches = (allStock || []).filter(stock => {
        const key = `${stock.chemical_id}-${stock.location_id}`
        return !inspectedKeys.has(key)
      })

      setBatches(uninspectedBatches)
    } catch (err) {
      toast.error('Failed to fetch batches')
      console.error(err)
    }
  }

  const fetchInspections = async () => {
    try {
      // Use API route with service-role key to bypass RLS — HO Central SK must see ALL inspections
      const response = await fetch('/api/inspections/list')
      if (!response.ok) throw new Error('Failed to fetch inspections')
      const data = await response.json()
      setInspections(data || [])
    } catch (err) {
      console.error('[v0] fetchInspections error:', err)
    }
  }

  const handleToggleBatch = (batchId: string) => {
    setSelectedBatches(prev =>
      prev.includes(batchId) ? prev.filter(id => id !== batchId) : [...prev, batchId]
    )
  }

  const fetchPreparationRates = async (inspectionId: string) => {
    setLoadingRates(true)
    try {
      const { data, error } = await supabase
        .from('preparation_rates')
        .select(`
          *,
          chemicals(name, measurement_unit)
        `)
        .eq('inspection_id', inspectionId)
        .order('created_at', { ascending: false })

      if (error) throw error
      setPreparationRates(data || [])
    } catch (err) {
      console.error('[v0] Error fetching preparation rates:', err)
      toast.error('Failed to load preparation rates')
    } finally {
      setLoadingRates(false)
    }
  }

  const handleOpenDialog = () => {
    // Auto-populate all uninspected batches for inspection
    const allBatchIds = batches.map((batch: any) => `${batch.chemical_id}-${batch.location_id}`)
    setSelectedBatches(allBatchIds)
    setIsOpen(true)
    toast.info(`${allBatchIds.length} uninspected batch(es) auto-selected for inspection`)
  }

  const openPrepRateDialog = (inspection: any) => {
    setSelectedInspectionForRate(inspection)
    fetchPreparationRates(inspection.id)
    setPrepRateDialogOpen(true)
  }

  const handleConfirmDepartment = async (inspection: any, department: string) => {
    if (!user) return
    try {
      const response = await fetch('/api/inspections/confirm-department', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inspectionId: inspection.id,
          userId: user.id,
          department,
          remarks: `${department} confirms physical inspection of batches in ${inspection.request_number}`,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(result.error || 'Failed to confirm')
      toast.success(`${department} inspection confirmed for ${inspection.request_number}`)
      fetchInspections()
    } catch (err: any) {
      toast.error(err.message || 'Failed to confirm department inspection')
    }
  }

  const handleCreateInspection = async () => {
    if (selectedBatches.length === 0) {
      toast.error('Please select at least one item')
      return
    }

    if (!user) {
      toast.error('Please refresh the page and try again')
      return
    }

    setIsLoading(true)

    try {
      console.log("[v0] Creating inspection with:", {
        userId: user.id,
        locationId: user.location_id || 1,
        selectedCount: selectedBatches.length,
        hasNotes: !!notes
      })

      const response = await fetch('/api/inspections/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: user.id,
          locationId: user.location_id || 1,
          notes: notes || null,
          selectedStockIds: selectedBatches,
        }),
      })

      console.log("[v0] API response status:", response.status)
      
      const result = await response.json()
      
      console.log("[v0] API result:", result)
      
      if (!response.ok) {
        throw new Error(result.error || `Server error: ${response.status}`)
      }

      toast.success(`Inspection ${result.request_number} started. ${selectedBatches.length} item${selectedBatches.length !== 1 ? 's' : ''} locked.`)
      setIsOpen(false)
      setSelectedBatches([])
      setNotes('')
      fetchBatches()
      fetchInspections()
    } catch (err: any) {
      console.error("[v0] Inspection creation error:", err)
      toast.error(err.message || 'Could not start inspection request')
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Chemical Batch Inspection</h2>
          <p className="text-sm text-muted-foreground">Multi-party joint inspection & batch locking</p>
        </div>
        <Button onClick={handleOpenDialog} className="gap-2">
          <Plus className="h-4 w-4" />
          Create Inspection Request
        </Button>
      </div>

      {/* Recent Inspections */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Inspection Requests</CardTitle>
          <CardDescription>Last 5 inspection sessions</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {inspections.length === 0 ? (
              <p className="text-sm text-muted-foreground">No inspections yet</p>
            ) : (
              inspections.map(inspection => {
                const isMyTurn =
                  inspection.status === 'pending' &&
                  inspection.next_actor &&
                  (inspection.next_actor.id === user?.id ||
                    inspection.next_actor.role === user?.user_roles?.name)

                return (
                  <div
                    key={inspection.id}
                    className={`p-3 border rounded-lg space-y-2 transition-shadow ${
                      isMyTurn ? 'border-green-300 bg-green-50/40 shadow-sm hover:shadow-md cursor-pointer' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div>
                        <p className="font-medium">{inspection.request_number}</p>
                        <p className="text-xs text-muted-foreground">
                          {new Date(inspection.created_at).toLocaleDateString()}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge variant={inspection.status === 'completed' ? 'default' : inspection.status === 'pending' ? 'secondary' : 'outline'}>
                          {inspection.status}
                        </Badge>
                        {isMyTurn && (
                          <Button
                            size="sm"
                            className="bg-green-600 hover:bg-green-700 gap-1"
                            onClick={() => {
                              window.location.href = `/inspection/${inspection.id}`
                            }}
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Begin Inspection
                          </Button>
                        )}
                      </div>
                    </div>

                    {/* Batch info chips — chemical name, qty, lock status */}
                    {inspection.inspection_batches && inspection.inspection_batches.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {inspection.inspection_batches.map((batch: any) => (
                          <span
                            key={batch.id}
                            className="inline-flex items-center gap-1 text-xs bg-blue-50 text-blue-800 border border-blue-200 px-2 py-0.5 rounded-full"
                          >
                            <span className="font-medium">{batch.chemicals?.name ?? `Chemical #${batch.chemical_id}`}</span>
                            {batch.expected_quantity > 0 && (
                              <span className="text-blue-600">— {batch.expected_quantity} {batch.chemicals?.measurement_unit ?? ''}</span>
                            )}
                            {batch.batch_number && (
                              <span className="text-blue-500 font-mono">({batch.batch_number})</span>
                            )}
                            {batch.is_locked && (
                              <span className="ml-0.5 text-orange-500" title="Batch locked for inspection">&#128274;</span>
                            )}
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Next actor info for pending inspections */}
                    {inspection.status === 'pending' && inspection.next_actor && (
                      <div className="bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800 rounded p-2 space-y-1">
                        <div className="flex items-center gap-1.5 text-xs font-medium text-amber-800 dark:text-amber-200">
                          <User className="h-3 w-3" />
                          {inspection.next_actor.role === 'Inspection Team'
                            ? `Awaiting inspection team confirmation`
                            : `Awaiting: ${inspection.next_actor.name} (${inspection.next_actor.role})`}
                        </div>
                        {/* Show pending departments */}
                        {inspection.next_actor.departments_pending?.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {inspection.next_actor.departments_pending.map((dept: string) => (
                              <span key={dept} className="text-xs bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full border border-amber-300">
                                {dept}
                              </span>
                            ))}
                          </div>
                        )}
                        {/* Show confirmed departments */}
                        {inspection.confirmed_departments?.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {inspection.confirmed_departments.map((dept: string) => (
                              <span key={dept} className="text-xs bg-green-100 text-green-800 px-2 py-0.5 rounded-full border border-green-300">
                                {dept} confirmed
                              </span>
                            ))}
                          </div>
                        )}
                        {inspection.next_actor.phone && (
                          <a href={`tel:${inspection.next_actor.phone}`} className="flex items-center gap-1 text-xs text-primary hover:underline mt-1">
                            <Phone className="h-3 w-3" />
                            {inspection.next_actor.phone}
                          </a>
                        )}
                        {inspection.next_actor.email && (
                          <a href={`mailto:${inspection.next_actor.email}`} className="flex items-center gap-1 text-xs text-primary hover:underline">
                            <Mail className="h-3 w-3" />
                            {inspection.next_actor.email}
                          </a>
                        )}
                        {/* Confirm My Department button for inspection team members */}
                        {inspection.next_actor.role === 'Inspection Team' &&
                          inspection.next_actor.departments_pending?.includes(user?.user_roles?.name) && (
                          <Button
                            size="sm"
                            variant="outline"
                            className="mt-2 border-amber-400 text-amber-800 hover:bg-amber-100 gap-1"
                            onClick={() => handleConfirmDepartment(inspection, user?.user_roles?.name)}
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            Confirm {user?.user_roles?.name} Inspection
                          </Button>
                        )}
                      </div>
                    )}

                    {inspection.status === 'pending' && !inspection.next_actor && (
                      <p className="text-xs text-amber-600 dark:text-amber-400">
                        Awaiting HO Central Stores Keeper to initiate inspection
                      </p>
                    )}

                    {/* Research Department Preparation Rate Section */}
                    {(user?.user_roles?.name === "Research Staff" || 
                      user?.user_roles?.name === "Head Office Central Stores Keeper" ||
                      user?.user_roles?.name === "Admin") && (
                      <div className="mt-2 pt-2 border-t border-dashed">
                        <Button
                          size="sm"
                          variant="outline"
                          className="gap-1.5 text-purple-700 border-purple-200 hover:bg-purple-50"
                          onClick={() => openPrepRateDialog(inspection)}
                        >
                          <FlaskConical className="h-3.5 w-3.5" />
                          Research Dept. Prep Rates
                        </Button>
                      </div>
                    )}
                  </div>
                )
              })
            )}
          </div>
        </CardContent>
      </Card>

      {/* Batch Selection Dialog */}
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Create Inspection Request</DialogTitle>
            <DialogDescription>
              Select the chemicals you want to inspect. Once locked, they cannot be re-inspected.
            </DialogDescription>
          </DialogHeader>

          {/* Info banner - shortened and Ghanaian-friendly */}
          <Alert className="bg-amber-50 border-amber-200">
            <AlertTriangle className="h-4 w-4 text-amber-700" />
            <AlertDescription className="text-amber-800 text-sm">
              <strong>Smart Pick:</strong> Already-inspected items are hidden. You can pick and choose which ones to add. The system keeps track so you don't inspect the same thing twice.
            </AlertDescription>
          </Alert>

          {batches.length === 0 ? (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>No unlocked batches available for inspection</AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-4">
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {batches.map(batch => (
                  <div key={batch.id} className="flex items-start space-x-3 p-3 border rounded-lg hover:bg-slate-50/50 transition-colors">
                    <input
                      type="checkbox"
                      id={`batch-${batch.id}`}
                      checked={selectedBatches.includes(batch.id)}
                      onChange={() => handleToggleBatch(batch.id)}
                      className="mt-1 w-4 h-4 rounded border-border cursor-pointer"
                    />
                    <Label htmlFor={`batch-${batch.id}`} className="flex-1 cursor-pointer">
                      <div className="font-medium text-sm">{batch.chemicals?.name}</div>
                      <div className="text-xs text-muted-foreground mt-0.5">
                        {batch.current_stock} {batch.chemicals?.measurement_unit} • {batch.qcc_locations?.name}
                      </div>
                    </Label>
                  </div>
                ))}
              </div>

              <div className="space-y-3">
                <Label htmlFor="notes">Any Special Notes? (Optional)</Label>
                <Textarea
                  id="notes"
                  placeholder="Tell us anything we should know..."
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="resize-none text-sm"
                  rows={2}
                />
              </div>

              <div className="flex items-center justify-between p-3 bg-slate-100 rounded-lg">
                <span className="text-sm font-medium">
                  {selectedBatches.length > 0 ? `Ready: ${selectedBatches.length} item${selectedBatches.length !== 1 ? 's' : ''}` : 'Pick items above to proceed'}
                </span>
                {selectedBatches.length > 0 && <CheckCircle2 className="h-5 w-5 text-green-600" />}
              </div>
            </div>
          )}

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setIsOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleCreateInspection}
              disabled={selectedBatches.length === 0 || isLoading}
              className="gap-2"
            >
              {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              {isLoading ? 'Starting...' : 'Start Inspection'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Preparation Rate View/Input Dialog */}
      <Dialog open={prepRateDialogOpen} onOpenChange={setPrepRateDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <FlaskConical className="h-5 w-5 text-purple-600" />
              Research Department Preparation Rates
            </DialogTitle>
            <DialogDescription>
              {selectedInspectionForRate?.request_number} - View and manage preparation rates provided by Research Staff
            </DialogDescription>
          </DialogHeader>

          {loadingRates ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : preparationRates.length === 0 ? (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                No preparation rates have been submitted for this inspection yet.
                {user?.user_roles?.name === "Research Staff" && (
                  <span className="block mt-1 text-primary">
                    You can submit preparation rates from your Research Staff Dashboard.
                  </span>
                )}
              </AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-4">
              {preparationRates.map((rate: any) => (
                <div
                  key={rate.id}
                  className={`p-4 border rounded-lg space-y-3 ${
                    rate.storekeeper_confirmation
                      ? 'bg-green-50 border-green-200'
                      : 'bg-amber-50 border-amber-200'
                  }`}
                >
                  <div className="flex items-start justify-between">
                    <div>
                      <h4 className="font-semibold">{rate.chemicals?.name || rate.chemical_name || 'Unknown Chemical'}</h4>
                      <p className="text-xs text-muted-foreground">
                        Batch: {rate.batch_number || 'N/A'}
                      </p>
                    </div>
                    <Badge
                      className={
                        rate.storekeeper_confirmation
                          ? 'bg-green-100 text-green-800'
                          : 'bg-amber-100 text-amber-800'
                      }
                    >
                      {rate.storekeeper_confirmation ? 'Confirmed' : 'Pending Confirmation'}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
                    <div className="p-2 bg-background rounded border">
                      <p className="text-xs text-muted-foreground">Preparation Rate</p>
                      <p className="font-semibold text-primary">
                        {rate.preparation_rate} {rate.rate_unit}
                      </p>
                    </div>
                    <div className="p-2 bg-background rounded border">
                      <p className="text-xs text-muted-foreground">Concentration</p>
                      <p className="font-semibold">
                        {rate.concentration_percentage ? `${rate.concentration_percentage}%` : 'N/A'}
                      </p>
                    </div>
                    <div className="p-2 bg-background rounded border">
                      <p className="text-xs text-muted-foreground">Dilution Ratio</p>
                      <p className="font-semibold">{rate.dilution_ratio || 'N/A'}</p>
                    </div>
                    <div className="p-2 bg-background rounded border">
                      <p className="text-xs text-muted-foreground">Vol/Hectare</p>
                      <p className="font-semibold">
                        {rate.recommended_volume_per_hectare ? `${rate.recommended_volume_per_hectare} L` : 'N/A'}
                      </p>
                    </div>
                  </div>

                  {rate.application_method && (
                    <div className="text-sm">
                      <span className="font-medium text-muted-foreground">Application Method:</span>
                      <span className="ml-2">{rate.application_method}</span>
                    </div>
                  )}

                  {rate.research_notes && (
                    <div className="p-2 bg-background rounded border text-sm">
                      <p className="text-xs font-medium text-muted-foreground mb-1">Research Notes:</p>
                      <p>{rate.research_notes}</p>
                    </div>
                  )}

                  <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t">
                    <span>Submitted by: {rate.research_staff_name || 'Research Staff'}</span>
                    <span>{rate.consultation_date ? new Date(rate.consultation_date).toLocaleDateString() : ''}</span>
                  </div>
                </div>
              ))}
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setPrepRateDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
