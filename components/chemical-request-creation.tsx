'use client'

import React, { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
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
  const [chemicals, setChemicals] = useState<Chemical[]>([])
  const [isOpen, setIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitStatus, setSubmitStatus] = useState<'idle' | 'success' | 'error'>('idle')
  const { canCreateDigitalForms } = usePermissions()
  const supabase = createClient()

  const [formData, setFormData] = useState({
    chemical_id: '',
    quantity: '',
    request_type: 'district',
    notes: '',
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
      console.error('[v0] Error fetching chemicals:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!formData.chemical_id || !formData.quantity) {
      setSubmitStatus('error')
      return
    }

    try {
      setIsSubmitting(true)
      setSubmitStatus('idle')

      const { error } = await supabase.from('chemical_requests').insert({
        requester_id: 1, // Would be replaced with actual user ID
        requester_role: 'Staff', // Would be replaced with actual role
        requester_location_id: 1, // Would be replaced with actual location
        chemical_id: parseInt(formData.chemical_id),
        quantity: parseFloat(formData.quantity),
        status: 'pending_rm',
        request_type: formData.request_type,
        notes: formData.notes,
      })

      if (error) throw error

      setSubmitStatus('success')
      setFormData({ chemical_id: '', quantity: '', request_type: 'district', notes: '' })

      setTimeout(() => {
        setIsOpen(false)
        setSubmitStatus('idle')
      }, 2000)
    } catch (error) {
      console.error('[v0] Error creating request:', error)
      setSubmitStatus('error')
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!canCreateDigitalForms()) {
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
          <DialogDescription>
            Submit a request for chemical approval through multi-level workflow
          </DialogDescription>
        </DialogHeader>

        {submitStatus === 'success' ? (
          <div className="flex flex-col items-center justify-center py-8 text-center">
            <CheckCircle className="h-12 w-12 text-green-500 mb-3" />
            <p className="font-medium">Request submitted successfully!</p>
            <p className="text-sm text-gray-600">It will be reviewed by Regional Manager</p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="chemical">Chemical</Label>
              <Select value={formData.chemical_id} onValueChange={(value) => setFormData({ ...formData, chemical_id: value })}>
                <SelectTrigger>
                  <SelectValue placeholder="Select chemical" />
                </SelectTrigger>
                <SelectContent>
                  {isLoading ? (
                    <SelectItem value="" disabled>
                      Loading...
                    </SelectItem>
                  ) : (
                    chemicals.map((chemical) => (
                      <SelectItem key={chemical.id} value={chemical.id.toString()}>
                        {chemical.name}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="quantity">Quantity</Label>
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
              <Label htmlFor="request_type">Request Type</Label>
              <Select value={formData.request_type} onValueChange={(value) => setFormData({ ...formData, request_type: value })}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="district">District</SelectItem>
                  <SelectItem value="regional">Regional</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="notes">Notes (Optional)</Label>
              <Textarea
                id="notes"
                placeholder="Add any additional notes..."
                value={formData.notes}
                onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                className="min-h-20"
              />
            </div>

            {submitStatus === 'error' && (
              <div className="flex gap-2 text-sm text-red-600 bg-red-50 p-3 rounded">
                <AlertCircle className="h-4 w-4 mt-0.5 flex-shrink-0" />
                <p>Please fill in all required fields</p>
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
