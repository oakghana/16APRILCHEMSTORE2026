'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Search, Loader2, Eye } from 'lucide-react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { toast } from 'sonner'

interface AllRequisitionsViewProps {
  user: any
  isHeadOfficeKeeper?: boolean
  isRegionalKeeper?: boolean
}

export function AllRequisitionsView({ user, isHeadOfficeKeeper = false, isRegionalKeeper = false }: AllRequisitionsViewProps) {
  const supabase = createClient()
  const [requisitions, setRequisitions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [selectedRequisition, setSelectedRequisition] = useState<any>(null)
  const [showDetails, setShowDetails] = useState(false)

  // Load all requisitions based on user role
  const loadAllRequisitions = useCallback(async () => {
    try {
      setLoading(true)
      
      let query = supabase
        .from('chemical_requisitions')
        .select(`
          id,
          requisition_number,
          status,
          created_at,
          updated_at,
          department,
          officer_name,
          location_id,
          requested_by,
          target_store_id,
          purpose,
          notes,
          qcc_locations!chemical_requisitions_location_id_fkey(name, type),
          qcc_users!chemical_requisitions_requested_by_fkey(full_name, email),
          requisition_items (
            id,
            chemical_id,
            quantity_figures,
            stock_on_hand,
            unit_rate,
            amount_ghc,
            chemical:chemical_id (
              id,
              name,
              measurement_unit
            )
          )
        `)
        .order('created_at', { ascending: false })
        .limit(500)

      // Head Office Central Stores Keeper sees all requisitions across all locations nationwide
      if (isHeadOfficeKeeper) {
        // No location filter — see everything nationwide
      }
      // Regional Store Keeper sees only requisitions from their own location
      else if (isRegionalKeeper && user?.location_id) {
        query = query.eq('location_id', user.location_id)
      }

      const { data, error } = await query

      if (error) {
        throw error
      }
      
      setRequisitions(data || [])
    } catch (err) {
      console.error('Error loading requisitions:', err)
      toast.error('Failed to load requisitions')
    } finally {
      setLoading(false)
    }
  }, [supabase, isHeadOfficeKeeper, isRegionalKeeper, user?.location_id])

  useEffect(() => {
    loadAllRequisitions()
  }, [loadAllRequisitions])

  // Filter requisitions based on search and status
  const filtered = requisitions.filter(req => {
    const requisitionNumber = String(req.requisition_number || '').toLowerCase()
    const department = String(req.department || '').toLowerCase()
    const officerName = String(req.officer_name || '').toLowerCase()
    const locationName = String(req.qcc_locations?.name || '').toLowerCase()
    const requesterName = String(req.qcc_users?.full_name || '').toLowerCase()
    const chemicalsText = (req.requisition_items || [])
      .map((item: any) => String(item.chemical?.name || '').toLowerCase())
      .join(' ')

    const matchesSearch = 
      requisitionNumber.includes(searchTerm.toLowerCase()) ||
      department.includes(searchTerm.toLowerCase()) ||
      officerName.includes(searchTerm.toLowerCase()) ||
      locationName.includes(searchTerm.toLowerCase()) ||
      requesterName.includes(searchTerm.toLowerCase()) ||
      chemicalsText.includes(searchTerm.toLowerCase())
    
    const matchesStatus = statusFilter === 'all' || req.status === statusFilter
    
    return matchesSearch && matchesStatus
  })

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'pending': return 'secondary'
      case 'approved': case 'account_approved': case 'ho_approved': return 'default'
      case 'rejected': return 'destructive'
      case 'issued': return 'outline'
      case 'confirmed': case 'completed': return 'success'
      default: return 'secondary'
    }
  }

  const getStatusLabel = (status: string) => {
    const labels: Record<string, string> = {
      pending: 'Pending',
      approved: 'Approved',
      account_approved: 'Approved (Account)',
      ho_approved: 'Approved (HO)',
      rejected: 'Rejected',
      issued: 'Issued',
      confirmed: 'Confirmed',
      completed: 'Completed'
    }
    return labels[status] || status
  }

  return (
    <div className="space-y-4">
      {/* Search and Filter Bar */}
      <Card className="border shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg">
            {isHeadOfficeKeeper ? 'All Nationwide Requisitions' : 'Location Requisitions'}
          </CardTitle>
          <CardDescription>
            {isHeadOfficeKeeper 
              ? 'View all requisitions across all locations nationwide' 
              : 'View all requisitions in your assigned location'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Search */}
          <div className="relative">
            <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by requisition #, department, officer, or location..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8"
            />
          </div>

          {/* Status Filter */}
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full md:w-48">
              <SelectValue placeholder="Filter by status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Statuses</SelectItem>
              <SelectItem value="pending">Pending</SelectItem>
              <SelectItem value="approved">Approved</SelectItem>
              <SelectItem value="account_approved">Approved (Account)</SelectItem>
              <SelectItem value="ho_approved">Approved (HO)</SelectItem>
              <SelectItem value="rejected">Rejected</SelectItem>
              <SelectItem value="issued">Issued</SelectItem>
              <SelectItem value="confirmed">Confirmed</SelectItem>
              <SelectItem value="completed">Completed</SelectItem>
            </SelectContent>
          </Select>
        </CardContent>
      </Card>

      {/* Requisitions Table */}
      <Card className="border shadow-sm">
        <CardContent className="pt-6">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : filtered.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <p className="text-sm">No requisitions found</p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="text-left py-3 px-4 font-semibold">Requisition #</th>
                    <th className="text-left py-3 px-4 font-semibold">Requester</th>
                    <th className="text-left py-3 px-4 font-semibold">Department</th>
                    <th className="text-left py-3 px-4 font-semibold">Officer</th>
                    <th className="text-left py-3 px-4 font-semibold">Chemicals</th>
                    <th className="text-left py-3 px-4 font-semibold">Location</th>
                    <th className="text-left py-3 px-4 font-semibold">Status</th>
                    <th className="text-left py-3 px-4 font-semibold">Created</th>
                    <th className="text-center py-3 px-4 font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((req) => (
                    <tr key={req.id} className="border-b hover:bg-muted/30 transition-colors">
                      <td className="py-3 px-4 font-mono text-xs font-semibold text-primary">
                        {req.requisition_number}
                      </td>
                      <td className="py-3 px-4 text-sm">
                        {req.qcc_users?.full_name || "Unknown"}
                      </td>
                      <td className="py-3 px-4 text-muted-foreground">{req.department}</td>
                      <td className="py-3 px-4">{req.officer_name}</td>
                      <td className="py-3 px-4 text-xs text-muted-foreground max-w-[220px]">
                        {(req.requisition_items || []).slice(0, 2).map((item: any) => item.chemical?.name).filter(Boolean).join(', ') || 'No items'}
                        {(req.requisition_items || []).length > 2 ? ` +${(req.requisition_items || []).length - 2} more` : ''}
                      </td>
                      <td className="py-3 px-4 text-xs text-muted-foreground">
                        {req.qcc_locations?.name}
                      </td>
                      <td className="py-3 px-4">
                        <Badge variant={getStatusColor(req.status) as any} className="text-xs">
                          {getStatusLabel(req.status)}
                        </Badge>
                      </td>
                      <td className="py-3 px-4 text-xs text-muted-foreground">
                        {new Date(req.created_at).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-center">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            setSelectedRequisition(req)
                            setShowDetails(true)
                          }}
                          title="View details"
                        >
                          <Eye className="h-4 w-4" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Details Dialog */}
      <Dialog open={showDetails} onOpenChange={setShowDetails}>
        <DialogContent className="max-w-2xl max-h-96 overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Requisition Details</DialogTitle>
            <DialogDescription>
              {selectedRequisition?.requisition_number}
            </DialogDescription>
          </DialogHeader>

          {selectedRequisition && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-xs font-semibold text-muted-foreground">Department</p>
                  <p className="text-sm">{selectedRequisition.department}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-muted-foreground">Officer</p>
                  <p className="text-sm">{selectedRequisition.officer_name}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-muted-foreground">Location</p>
                  <p className="text-sm">{selectedRequisition.qcc_locations?.name}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-muted-foreground">Status</p>
                  <Badge variant={getStatusColor(selectedRequisition.status) as any}>
                    {getStatusLabel(selectedRequisition.status)}
                  </Badge>
                </div>
                <div>
                  <p className="text-xs font-semibold text-muted-foreground">Created</p>
                  <p className="text-sm">{new Date(selectedRequisition.created_at).toLocaleString()}</p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-muted-foreground">Purpose</p>
                  <p className="text-sm capitalize">{selectedRequisition.purpose?.replace('_', ' ')}</p>
                </div>
              </div>

              {selectedRequisition.notes && (
                <div>
                  <p className="text-xs font-semibold text-muted-foreground mb-1">Notes</p>
                  <p className="text-sm text-muted-foreground">{selectedRequisition.notes}</p>
                </div>
              )}

              {/* Items List */}
              <div>
                <p className="text-xs font-semibold text-muted-foreground mb-2">Items</p>
                <div className="space-y-1 max-h-48 overflow-y-auto">
                  {selectedRequisition.requisition_items?.length > 0 ? (
                    selectedRequisition.requisition_items.map((item: any) => (
                      <div key={item.id} className="text-xs py-1 px-2 bg-muted/50 rounded flex justify-between">
                        <span>{item.chemical?.name}</span>
                        <span className="text-muted-foreground">
                          {item.quantity_figures} {item.chemical?.measurement_unit}
                        </span>
                      </div>
                    ))
                  ) : (
                    <p className="text-xs text-muted-foreground">No items</p>
                  )}
                </div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
