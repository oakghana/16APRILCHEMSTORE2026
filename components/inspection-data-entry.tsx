'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Loader2, Upload, AlertTriangle, CheckCircle2 } from 'lucide-react'
import { toast } from 'sonner'

const DEPARTMENTS = ['audit', 'procurement', 'security', 'user_department', 'ho_storekeeper']
const CONDITIONS = ['excellent', 'good', 'fair', 'poor', 'damaged']
const EXPIRY_STATUS = ['valid', 'near_expiry', 'expired']

export function InspectionDataEntry({ inspectionId }: { inspectionId: string }) {
  const supabase = createClient()
  const [inspection, setInspection] = useState<any>(null)
  const [batches, setBatches] = useState<any[]>([])
  const [user, setUser] = useState<any>(null)
  const [userDepartment, setUserDepartment] = useState<string>('')
  const [isLoading, setIsLoading] = useState(false)
  const [selectedBatch, setSelectedBatch] = useState<string>('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [hasExistingEntry, setHasExistingEntry] = useState(false)

  const [formData, setFormData] = useState({
    physical_count: '',
    condition_rating: '',
    expiry_status: '',
    storage_compliance: 'true',
    remarks: '',
  })

  useEffect(() => {
    fetchUser()
    fetchInspection()
  }, [inspectionId])

  const fetchUser = async () => {
    const stored = localStorage.getItem('qcc_user')
    if (stored) {
      const userData = JSON.parse(stored)
      setUser(userData)
      // Also fetch full user with role join
      const { data: fullUser } = await supabase
        .from('qcc_users')
        .select('*, user_roles(name)')
        .eq('id', userData.id)
        .single()
      if (fullUser) setUser(fullUser)
      // Determine department from role
      const roleMap: Record<string, string> = {
        'Audit': 'audit',
        'Procurement': 'procurement',
        'Security': 'security',
        'User Department': 'user_department',
        'HO Storekeeper': 'ho_storekeeper',
      }
      const roleName = fullUser?.user_roles?.name || userData?.user_roles?.name
      if (roleName) {
        setUserDepartment(roleMap[roleName] || '')
      }
    }
  }

  const fetchInspection = async () => {
    try {
      const { data: inspectionData, error: inspError } = await supabase
        .from('inspection_requests')
        .select('*')
        .eq('id', inspectionId)
        .single()

      if (inspError) throw inspError
      setInspection(inspectionData)

      // Fetch batches for this inspection
      const { data: batchData, error: batchError } = await supabase
        .from('inspection_batches')
        .select(`
          *,
          chemicals(id, chemical_name, measurement_unit),
          chemical_stock(minimum_stock, maximum_stock)
        `)
        .eq('inspection_id', inspectionId)

      if (batchError) throw batchError
      setBatches(batchData || [])

      // Check if user already submitted entry
      if (user && userDepartment) {
        const { data: existingEntry } = await supabase
          .from('inspection_entries')
          .select('id')
          .eq('inspection_id', inspectionId)
          .eq('department', userDepartment)
          .single()

        setHasExistingEntry(!!existingEntry)
      }
    } catch (err) {
      toast.error('Failed to fetch inspection details')
      console.error(err)
    }
  }

  const handleSubmitEntry = async () => {
    if (!selectedBatch || !formData.physical_count || !formData.condition_rating) {
      toast.error('Please fill in all required fields')
      return
    }

    if (!user || !userDepartment) {
      toast.error('User department not identified')
      return
    }

    setIsSubmitting(true)

    try {
      const { error } = await supabase
        .from('inspection_entries')
        .insert([
          {
            inspection_id: inspectionId,
            batch_id: selectedBatch,
            department: userDepartment,
            inspector_id: user.id,
            physical_count: parseFloat(formData.physical_count),
            condition_rating: formData.condition_rating,
            expiry_status: formData.expiry_status,
            storage_compliance: formData.storage_compliance === 'true',
            remarks: formData.remarks,
            submitted_at: new Date().toISOString(),
          },
        ])

      if (error) throw error

      toast.success('Inspection entry submitted successfully')
      setFormData({
        physical_count: '',
        condition_rating: '',
        expiry_status: '',
        storage_compliance: 'true',
        remarks: '',
      })
      setSelectedBatch('')
      setHasExistingEntry(true)
      fetchInspection()
    } catch (err) {
      toast.error('Failed to submit inspection entry')
      console.error(err)
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!inspection || !user) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    )
  }

  if (!inspection.ho_storekeeper_present) {
    return (
      <Alert>
        <AlertTriangle className="h-4 w-4" />
        <AlertDescription>
          Storekeeper has not yet confirmed physical presence. Inspection data entry is not available.
        </AlertDescription>
      </Alert>
    )
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between">
            <div>
              <CardTitle>Chemical Inspection Data Entry</CardTitle>
              <CardDescription>
                Department: <span className="font-semibold capitalize">{userDepartment?.replace('_', ' ')}</span>
              </CardDescription>
            </div>
            {hasExistingEntry && <CheckCircle2 className="h-6 w-6 text-green-600" />}
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          {hasExistingEntry && (
            <Alert className="border-green-200 bg-green-50">
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              <AlertDescription className="text-green-800">
                You have already submitted inspection data for this request. Other departments are still submitting their findings.
              </AlertDescription>
            </Alert>
          )}

          {!hasExistingEntry && (
            <>
              <div className="space-y-4">
                <div>
                  <Label htmlFor="batch">Select Chemical Batch</Label>
                  <Select value={selectedBatch} onValueChange={setSelectedBatch}>
                    <SelectTrigger id="batch">
                      <SelectValue placeholder="Choose a batch to inspect..." />
                    </SelectTrigger>
                    <SelectContent>
                      {batches.map(batch => (
                        <SelectItem key={batch.id} value={batch.id}>
                          {batch.chemicals?.chemical_name} - {batch.expected_quantity}{' '}
                          {batch.chemicals?.measurement_unit}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="physical_count">Physical Count *</Label>
                    <Input
                      id="physical_count"
                      type="number"
                      step="0.01"
                      placeholder="Enter physical count"
                      value={formData.physical_count}
                      onChange={e => setFormData({ ...formData, physical_count: e.target.value })}
                    />
                  </div>

                  <div>
                    <Label htmlFor="condition">Condition Rating *</Label>
                    <Select value={formData.condition_rating} onValueChange={v => setFormData({ ...formData, condition_rating: v })}>
                      <SelectTrigger id="condition">
                        <SelectValue placeholder="Select condition..." />
                      </SelectTrigger>
                      <SelectContent>
                        {CONDITIONS.map(c => (
                          <SelectItem key={c} value={c}>
                            {c.charAt(0).toUpperCase() + c.slice(1)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="expiry">Expiry Status</Label>
                    <Select value={formData.expiry_status} onValueChange={v => setFormData({ ...formData, expiry_status: v })}>
                      <SelectTrigger id="expiry">
                        <SelectValue placeholder="Select expiry status..." />
                      </SelectTrigger>
                      <SelectContent>
                        {EXPIRY_STATUS.map(e => (
                          <SelectItem key={e} value={e}>
                            {e.charAt(0).toUpperCase() + e.slice(1)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div>
                    <Label htmlFor="storage">Storage Compliance</Label>
                    <Select value={formData.storage_compliance} onValueChange={v => setFormData({ ...formData, storage_compliance: v })}>
                      <SelectTrigger id="storage">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="true">Compliant</SelectItem>
                        <SelectItem value="false">Not Compliant</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </div>

                <div>
                  <Label htmlFor="remarks">Remarks / Findings</Label>
                  <Textarea
                    id="remarks"
                    placeholder="Enter any observations or discrepancies..."
                    value={formData.remarks}
                    onChange={e => setFormData({ ...formData, remarks: e.target.value })}
                    rows={4}
                    className="resize-none"
                  />
                </div>
              </div>

              <Button
                onClick={handleSubmitEntry}
                disabled={isSubmitting || !selectedBatch}
                size="lg"
                className="w-full gap-2"
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit Inspection Entry
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
