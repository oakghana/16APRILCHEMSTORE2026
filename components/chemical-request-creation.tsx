'use client'

import React, { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/lib/auth'
import { usePermissions } from '@/lib/permissions'
import { Plus, AlertCircle, CheckCircle } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'

interface Chemical {
  id: number
  name: string
}

export function ChemicalRequestCreation() {
  const { user } = useAuth()
  const permissions = usePermissions()
  const supabase = createClient()
  
  const [chemicals, setChemicals] = useState<Chemical[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle')
  const [errorMessage, setErrorMessage] = useState('')

  const [formData, setFormData] = useState({
    chemical_name: '',
    quantity: '',
    unit: 'ml',
    reason: '',
  })

  useEffect(() => {
    fetchChemicals()
  }, [])

  const fetchChemicals = async () => {
    try {
      setIsLoading(true)
      const { data, error } = await supabase
        .from('chemicals')
        .select('id, name')
        .eq('active', true)

      if (error) throw error
      setChemicals(data || [])
    } catch (error) {
      console.error('Error fetching chemicals:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.chemical_name || !formData.quantity || !formData.reason) {
      setErrorMessage('Please fill in all required fields')
      setSubmitStatus('error')
      return
    }

    if (!user) {
      setErrorMessage('User not authenticated')
      setSubmitStatus('error')
      return
    }

    try {
      setIsSubmitting(true)
      setSubmitStatus('idle')
      setErrorMessage('')

      // Create request - starts with pending_rm (pending Regional Manager)
      const { data: newRequest, error } = await supabase
        .from('chemical_requests')
        .insert({
          requester_id: user.id,
          chemical_name: formData.chemical_name,
          quantity: parseFloat(formData.quantity),
          unit: formData.unit,
          reason: formData.reason,
          requester_location_id: user.location_id || 1,
          status: 'pending_rm',
          requested_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        })
        .select()

      if (error) throw error

      // Send notification to requester's profile
      await supabase.from('notifications').insert({
        user_id: user.id,
        title: 'Request Submitted',
        message: `Your chemical request for ${formData.chemical_name} (${formData.quantity} ${formData.unit}) has been submitted for approval.`,
        type: 'info',
        request_id: newRequest?.[0]?.id,
        read: false,
        created_at: new Date().toISOString(),
      })

      setSubmitStatus('success')
      setFormData({ chemical_name: '', quantity: '', unit: 'ml', reason: '' })

      setTimeout(() => {
        setIsOpen(false)
        setSubmitStatus('idle')
      }, 2000)
    } catch (error) {
      console.error('Error creating request:', error)
      setErrorMessage('Failed to submit request')
      setSubmitStatus('error')
    } finally {
      setIsSubmitting(false)
    }
  }

  // Check if user can create requests
  const canCreate = permissions.canCreateRequests()

  if (!canCreate) {
    return null
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button className="gap-2">
          <Plus className="h-4 w-4" />
          New Chemical Request
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Create Chemical Request</DialogTitle>
          <CardDescription>
            Submit a request for chemical approval through the multi-level workflow
          </CardDescription>
        </DialogHeader>

        {submitStatus === 'success' ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <CheckCircle className="h-12 w-12 text-green-500 mb-3" />
            <p className="font-medium">Request submitted successfully!</p>
            <p className="text-sm text-gray-600">It will be reviewed by your Regional Manager</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="chemical_name">Chemical Name *</Label>
              <Input
                id="chemical_name"
                placeholder="Enter chemical name"
                value={formData.chemical_name}
                onChange={(e) => setFormData({ ...formData, chemical_name: e.target.value })}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="quantity">Quantity *</Label>
                <Input
                  id="quantity"
                  type="number"
                  placeholder="Enter quantity"
                  value={formData.quantity}
                  onChange={(e) => setFormData({ ...formData, quantity: e.target.value })}
                  min="0"
                  step="0.01"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="unit">Unit</Label>
                <Select value={formData.unit} onValueChange={(value) => setFormData({ ...formData, unit: value })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ml">ml</SelectItem>
                    <SelectItem value="l">Liters</SelectItem>
                    <SelectItem value="g">Grams</SelectItem>
                    <SelectItem value="kg">Kg</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="reason">Reason for Request *</Label>
              <Textarea
                id="reason"
                placeholder="Explain why you need this chemical..."
                value={formData.reason}
                onChange={(e) => setFormData({ ...formData, reason: e.target.value })}
                className="min-h-20"
              />
            </div>

            {submitStatus === 'error' && (
              <div className="flex gap-2 text-sm text-red-600 bg-red-50 p-3 rounded">
                <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                <p>{errorMessage}</p>
              </div>
            )}

            <Button type="submit" disabled={isSubmitting} className="w-full">
              {isSubmitting ? 'Submitting...' : 'Submit Request'}
            </Button>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
