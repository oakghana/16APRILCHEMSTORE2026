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
import { Trash2, Plus, Loader2, CheckCircle2 } from 'lucide-react'
import { toast } from 'sonner'

export function ChemicalRequisitionForm() {
  const supabase = createClient()
  const [user, setUser] = useState<any>(null)
  const [chemicals, setChemicals] = useState<any[]>([])
  const [locations, setLocations] = useState<any[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [requisitions, setRequisitions] = useState<any[]>([])

  const [formData, setFormData] = useState({
    department: '',
    purpose: 'immediate_use',
    target_store_id: '',
    officer_name: '',
    officer_rank: '',
    notes: '',
  })

  const [items, setItems] = useState<any[]>([
    { chemical_id: '', quantity: '', works_order_no: '' },
  ])

  useEffect(() => {
    fetchUser()
    fetchChemicals()
    fetchLocations()
    fetchRequisitions()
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
          setFormData(prev => ({ ...prev, department: userData.department || '' }))
        } else {
          // Fallback: store auth email so we can re-query at submit time
          setUser({ id: null, email: authUser.email, location_id: 1, department: '' })
        }
      }
    } catch (err) {
      console.error('Auth error:', err)
    }
  }

  const fetchChemicals = async () => {
    try {
      const { data, error } = await supabase
        .from('chemicals')
        .select('*')
        .eq('active', true)
        .order('name')

      if (error) throw error
      setChemicals(data || [])
    } catch (err) {
      console.error(err)
    }
  }

  const fetchLocations = async () => {
    try {
      const { data, error } = await supabase
        .from('qcc_locations')
        .select('*')
        .eq('active', true)
        .order('name')

      if (error) throw error
      setLocations(data || [])
    } catch (err) {
      console.error(err)
    }
  }

  const fetchRequisitions = async () => {
    try {
      const { data, error } = await supabase
        .from('chemical_requisitions')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(5)

      if (error) throw error
      setRequisitions(data || [])
    } catch (err) {
      console.error(err)
    }
  }

  const handleAddItem = () => {
    setItems([...items, { chemical_id: '', quantity: '', works_order_no: '' }])
  }

  const handleRemoveItem = (index: number) => {
    setItems(items.filter((_, i) => i !== index))
  }

  const handleItemChange = (index: number, field: string, value: any) => {
    const newItems = [...items]
    newItems[index][field] = value
    setItems(newItems)
  }

  const handleSubmitRequisition = async () => {
    // Validation
    if (!formData.department || !formData.officer_name || items.length === 0) {
      toast.error('Please fill in all required fields')
      return
    }

    if (items.some(item => !item.chemical_id || !item.quantity)) {
      toast.error('Please complete all items')
      return
    }

    if (!user) {
      toast.error('User not authenticated. Please refresh and try again.')
      return
    }

    setIsSubmitting(true)

    try {
      // Resolve user ID at submit time in case fetchUser used fallback
      let resolvedUser = { ...user }
      if (!resolvedUser.id && resolvedUser.email) {
        const { data: dbUser } = await supabase
          .from('qcc_users')
          .select('id, location_id, department')
          .eq('email', resolvedUser.email)
          .maybeSingle()
        if (dbUser) {
          resolvedUser = { ...resolvedUser, ...dbUser }
        } else {
          toast.error('Your user account was not found in the system. Please contact the administrator.')
          setIsSubmitting(false)
          return
        }
      }

      // Generate requisition number
      const { count } = await supabase
        .from('chemical_requisitions')
        .select('id', { count: 'exact', head: true })

      const requisitionNumber = `QC-REQ-${String((count || 0) + 1).padStart(5, '0')}`

      // Create requisition
      const { data: requisition, error: reqError } = await supabase
        .from('chemical_requisitions')
        .insert([
          {
            requisition_number: requisitionNumber,
            location_id: resolvedUser.location_id || 1,
            department: formData.department,
            requested_by: resolvedUser.id,
            purpose: formData.purpose,
            target_store_id: formData.purpose === 'another_store' ? formData.target_store_id : null,
            officer_name: formData.officer_name,
            officer_rank: formData.officer_rank,
            notes: formData.notes,
            status: 'pending',
          },
        ])
        .select()
        .single()

      if (reqError) throw reqError

      // Add requisition items
      for (let i = 0; i < items.length; i++) {
        const { error: itemError } = await supabase
          .from('requisition_items')
          .insert([
            {
              requisition_id: requisition.id,
              item_number: i + 1,
              chemical_id: parseInt(items[i].chemical_id),
              quantity_figures: parseFloat(items[i].quantity),
              works_order_no: items[i].works_order_no,
            },
          ])

        if (itemError) throw itemError
      }

      // Create approval queue entries
      // Determine approvers based on location type
      const { data: locData } = await supabase
        .from('qcc_locations')
        .select('type')
        .eq('id', resolvedUser.location_id)
        .maybeSingle()

      if (locData?.type === 'region' || locData?.type === 'district') {
        // Route to regional manager
        const { data: regionalManager } = await supabase
          .from('qcc_users')
          .select('id')
          .eq('role', 'Regional Manager')
          .eq('location_id', resolvedUser.location_id)
          .maybeSingle()

        if (regionalManager) {
          await supabase
            .from('approval_queue')
            .insert([
              {
                requisition_id: requisition.id,
                approver_id: regionalManager.id,
                approval_type: 'regional_manager',
                status: 'pending',
              },
            ])
        }
      } else if (locData?.type === 'head_office') {
        // Route to executive then account head
        const { data: executive } = await supabase
          .from('qcc_users')
          .select('id')
          .eq('role', 'HO Executive')
          .maybeSingle()

        if (executive) {
          await supabase
            .from('approval_queue')
            .insert([
              {
                requisition_id: requisition.id,
                approver_id: executive.id,
                approval_type: 'executive',
                status: 'pending',
              },
            ])
        }
      }

      toast.success(`Requisition ${requisitionNumber} submitted successfully!`)
      setFormData({
        department: resolvedUser.department || '',
        purpose: 'immediate_use',
        target_store_id: '',
        officer_name: '',
        officer_rank: '',
        notes: '',
      })
      setItems([{ chemical_id: '', quantity: '', works_order_no: '' }])
      fetchRequisitions()
    } catch (err) {
      toast.error('Failed to submit requisition')
      console.error(err)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Chemical Requisition Form</h2>
          <p className="text-sm text-muted-foreground">Request chemicals from inventory</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Form */}
        <div className="lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle>New Chemical Requisition</CardTitle>
              <CardDescription>Digital form (Stores Form No. 36)</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              {/* Officer Details */}
              <div className="space-y-4">
                <h3 className="font-semibold">Officer Information</h3>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="officer_name">Officer Name *</Label>
                    <Input
                      id="officer_name"
                      value={formData.officer_name}
                      onChange={e => setFormData({ ...formData, officer_name: e.target.value })}
                      placeholder="Enter your name"
                    />
                  </div>
                  <div>
                    <Label htmlFor="officer_rank">Officer Rank/Title *</Label>
                    <Input
                      id="officer_rank"
                      value={formData.officer_rank}
                      onChange={e => setFormData({ ...formData, officer_rank: e.target.value })}
                      placeholder="Enter your rank"
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="department">Department *</Label>
                  <Input
                    id="department"
                    value={formData.department}
                    onChange={e => setFormData({ ...formData, department: e.target.value })}
                    placeholder="Enter department"
                  />
                </div>
              </div>

              {/* Purpose */}
              <div className="space-y-4">
                <h3 className="font-semibold">Purpose</h3>
                <Select value={formData.purpose} onValueChange={v => setFormData({ ...formData, purpose: v })}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="immediate_use">For immediate use</SelectItem>
                    <SelectItem value="another_store">Transfer to another store</SelectItem>
                  </SelectContent>
                </Select>

                {formData.purpose === 'another_store' && (
                  <Select value={formData.target_store_id} onValueChange={v => setFormData({ ...formData, target_store_id: v })}>
                    <SelectTrigger>
                      <SelectValue placeholder="Select target store..." />
                    </SelectTrigger>
                    <SelectContent>
                      {locations.map(loc => (
                        <SelectItem key={loc.id} value={loc.id.toString()}>
                          {loc.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>

              {/* Items */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-semibold">Chemical Items *</h3>
                  <Button onClick={handleAddItem} size="sm" variant="outline" className="gap-2">
                    <Plus className="h-4 w-4" />
                    Add Item
                  </Button>
                </div>

                <div className="space-y-3">
                  {items.map((item, index) => (
                    <div key={index} className="p-4 border rounded-lg space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-sm">Item {index + 1}</span>
                        {items.length > 1 && (
                          <Button
                            onClick={() => handleRemoveItem(index)}
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:bg-red-50"
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        )}
                      </div>

                      <Select
                        value={item.chemical_id}
                        onValueChange={v => handleItemChange(index, 'chemical_id', v)}
                      >
                        <SelectTrigger>
                          <SelectValue placeholder="Select chemical..." />
                        </SelectTrigger>
                        <SelectContent className="max-h-60">
                          {chemicals.map(chem => (
                              <SelectItem key={chem.id} value={chem.id.toString()}>
                                {chem.name}
                              </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>

                      <div className="grid grid-cols-2 gap-2">
                        <Input
                          type="number"
                          step="0.01"
                          placeholder="Quantity"
                          value={item.quantity}
                          onChange={e => handleItemChange(index, 'quantity', e.target.value)}
                        />
                        <Input
                          placeholder="Works Order No."
                          value={item.works_order_no}
                          onChange={e => handleItemChange(index, 'works_order_no', e.target.value)}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Notes */}
              <div>
                <Label htmlFor="notes">Additional Notes</Label>
                <Textarea
                  id="notes"
                  placeholder="Any special instructions or comments..."
                  value={formData.notes}
                  onChange={e => setFormData({ ...formData, notes: e.target.value })}
                  rows={3}
                  className="resize-none"
                />
              </div>

              <Button
                onClick={handleSubmitRequisition}
                disabled={isSubmitting}
                size="lg"
                className="w-full gap-2"
              >
                {isSubmitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit Requisition
              </Button>
            </CardContent>
          </Card>
        </div>

        {/* Recent Requisitions */}
        <Card>
          <CardHeader>
            <CardTitle>Recent Requisitions</CardTitle>
            <CardDescription>Your submitted requisitions</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              {requisitions.length === 0 ? (
                <p className="text-sm text-muted-foreground">No requisitions yet</p>
              ) : (
                requisitions.map(req => (
                  <div key={req.id} className="p-3 border rounded-lg space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="font-mono text-xs font-semibold">{req.requisition_number}</p>
                      <Badge variant={req.status === 'pending' ? 'secondary' : 'default'} className="text-xs">
                        {req.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {new Date(req.created_at).toLocaleDateString()}
                    </p>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
