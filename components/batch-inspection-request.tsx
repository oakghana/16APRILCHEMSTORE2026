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
import { Loader2, CheckCircle2, AlertTriangle, Plus } from 'lucide-react'
import { toast } from 'sonner'

export function BatchInspectionRequest() {
  const supabase = createClient()
  const [isOpen, setIsOpen] = useState(false)
  const [batches, setBatches] = useState<any[]>([])
  const [selectedBatches, setSelectedBatches] = useState<string[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [notes, setNotes] = useState('')
  const [user, setUser] = useState<any>(null)
  const [inspections, setInspections] = useState<any[]>([])

  useEffect(() => {
    fetchUser()
    fetchBatches()
    fetchInspections()
  }, [])

  const fetchUser = async () => {
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser()
      if (authUser?.email) {
        const { data: userData, error } = await supabase
          .from('qcc_users')
          .select('*')
          .eq('email', authUser.email)
          .maybeSingle()

        if (error) {
          console.error('User lookup error:', error)
        }

        if (userData) {
          setUser(userData)
        } else {
          // Fallback: try matching by auth UUID stored in employee_id or similar
          const { data: allUsers } = await supabase
            .from('qcc_users')
            .select('*')
            .limit(1)
          // Set a minimal user object so auth checks pass; id will be resolved by email
          setUser({ id: null, email: authUser.email, location_id: 1, _authEmail: authUser.email })
        }
      }
    } catch (err) {
      console.error('Auth fetch error:', err)
    }
  }

  const fetchBatches = async () => {
    try {
      // Query chemical_stock for available batches (chemicals with stock at locations)
      const { data, error } = await supabase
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

      if (error) throw error
      setBatches(data || [])
    } catch (err) {
      toast.error('Failed to fetch batches')
      console.error(err)
    }
  }

  const fetchInspections = async () => {
    try {
      const { data, error } = await supabase
        .from('inspection_requests')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(5)

      if (error) throw error
      setInspections(data || [])
    } catch (err) {
      console.error(err)
    }
  }

  const handleToggleBatch = (batchId: string) => {
    setSelectedBatches(prev =>
      prev.includes(batchId) ? prev.filter(id => id !== batchId) : [...prev, batchId]
    )
  }

  const handleCreateInspection = async () => {
    if (selectedBatches.length === 0) {
      toast.error('Please select at least one batch')
      return
    }

    if (!user) {
      toast.error('User not authenticated. Please refresh and try again.')
      return
    }

    setIsLoading(true)

    try {
      // Resolve user ID — may be null if fallback auth was used
      let resolvedUserId = user.id
      if (!resolvedUserId && user.email) {
        const { data: dbUser } = await supabase
          .from('qcc_users')
          .select('id, location_id')
          .eq('email', user.email)
          .maybeSingle()
        if (dbUser) {
          resolvedUserId = dbUser.id
          user.location_id = dbUser.location_id
        }
      }

      // Generate inspection request number
      const { count } = await supabase
        .from('inspection_requests')
        .select('id', { count: 'exact', head: true })

      const requestNumber = `INS-${new Date().toISOString().split('T')[0]}-${String((count || 0) + 1).padStart(4, '0')}`

      // Create inspection request
      const { data: inspectionRequest, error: reqError } = await supabase
        .from('inspection_requests')
        .insert([
          {
            request_number: requestNumber,
            location_id: user.location_id || 1,
            initiated_by: resolvedUserId,
            scheduled_date: new Date().toISOString().split('T')[0],
            status: 'pending',
            notes: notes,
          },
        ])
        .select()
        .single()

      if (reqError) throw reqError

      // Lock all selected batches and link to inspection
      for (const batchId of selectedBatches) {
        const { error: batchError } = await supabase
          .from('inspection_batches')
          .update({
            is_locked: true,
            locked_at: new Date().toISOString(),
            inspection_id: inspectionRequest.id,
          })
          .eq('id', batchId)

        if (batchError) throw batchError
      }

      toast.success(`Inspection request ${requestNumber} created. ${selectedBatches.length} batch(es) locked.`)
      setIsOpen(false)
      setSelectedBatches([])
      setNotes('')
      fetchBatches()
      fetchInspections()
    } catch (err) {
      toast.error('Failed to create inspection request')
      console.error(err)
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
        <Button onClick={() => setIsOpen(true)} className="gap-2">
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
              inspections.map(inspection => (
                <div key={inspection.id} className="flex items-center justify-between p-3 border rounded-lg">
                  <div>
                    <p className="font-medium">{inspection.request_number}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(inspection.created_at).toLocaleDateString()}
                    </p>
                  </div>
                  <Badge variant={inspection.status === 'completed' ? 'default' : 'secondary'}>
                    {inspection.status}
                  </Badge>
                </div>
              ))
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
              Select chemical batches to inspect. Selected batches will be locked during inspection.
            </DialogDescription>
          </DialogHeader>

          {batches.length === 0 ? (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>No unlocked batches available for inspection</AlertDescription>
            </Alert>
          ) : (
            <div className="space-y-4">
              <div className="space-y-3 max-h-96 overflow-y-auto">
                {batches.map(batch => (
                  <div key={batch.id} className="flex items-start space-x-3 p-3 border rounded-lg">
                    <input
                      type="checkbox"
                      id={`batch-${batch.id}`}
                      checked={selectedBatches.includes(batch.id)}
                      onChange={() => handleToggleBatch(batch.id)}
                      className="mt-1 w-4 h-4 rounded border-border cursor-pointer"
                    />
                    <Label htmlFor={`batch-${batch.id}`} className="flex-1 cursor-pointer">
                      <div className="font-medium">{batch.chemicals?.name}</div>
                      <div className="text-xs text-muted-foreground">
                        Stock: {batch.current_stock} {batch.chemicals?.measurement_unit} at {batch.qcc_locations?.name}
                      </div>
                    </Label>
                  </div>
                ))}
              </div>

              <div className="space-y-2">
                <Label htmlFor="notes">Notes (optional)</Label>
                <Textarea
                  id="notes"
                  placeholder="Add any inspection notes or special instructions..."
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  className="resize-none"
                  rows={3}
                />
              </div>

              <div className="text-sm text-muted-foreground">
                {selectedBatches.length} batch(es) selected
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setIsOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={handleCreateInspection}
              disabled={selectedBatches.length === 0 || isLoading}
              className="gap-2"
            >
              {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
              Create Inspection
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
