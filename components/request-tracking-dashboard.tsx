'use client'

import React, { useEffect, useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { RequestWorkflowStatus } from '@/components/request-workflow-status'
import { createClient } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { Search, Filter, RefreshCw, ChevronDown } from 'lucide-react'

interface RequestItem {
  id: number
  requisition_number?: string
  request_number?: string
  status: string
  created_at: string
  department?: string
  purpose?: string
  location_type?: string
  next_approver?: string
  approvals_count?: number
  total_approvals?: number
}

export function RequestTrackingDashboard() {
  const [requests, setRequests] = useState<RequestItem[]>([])
  const [filteredRequests, setFilteredRequests] = useState<RequestItem[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [selectedRequest, setSelectedRequest] = useState<RequestItem | null>(null)
  const [expandedId, setExpandedId] = useState<number | null>(null)

  const supabase = createClient()

  useEffect(() => {
    fetchRequests()
  }, [])

  useEffect(() => {
    filterRequests()
  }, [requests, searchTerm, statusFilter])

  const fetchRequests = async () => {
    try {
      setLoading(true)
      const { data: { user } } = await supabase.auth.getUser()

      if (!user) return

      // Fetch chemical requisitions
      const { data: chemReqs } = await supabase
        .from('chemical_requisitions')
        .select('*')
        .eq('requested_by', user.id)
        .order('created_at', { ascending: false })

      // Fetch restock requests
      const { data: restockReqs } = await supabase
        .from('stock_restock_requests')
        .select('*')
        .eq('requesting_officer_id', user.id)
        .order('created_at', { ascending: false })

      // Transform and combine
      const combined: RequestItem[] = [
        ...(chemReqs || []).map((req: any) => ({
          id: req.id,
          requisition_number: req.requisition_number,
          status: req.status,
          created_at: req.created_at,
          department: req.department,
          purpose: req.purpose,
          location_type: req.location_type,
          type: 'chemical_requisition',
        })),
        ...(restockReqs || []).map((req: any) => ({
          id: req.id,
          request_number: `RESTOCK-${req.id}`,
          status: req.status,
          created_at: req.created_at,
          type: 'restock_request',
        })),
      ].sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())

      setRequests(combined)
    } catch (err) {
      console.error('[v0] Error fetching requests:', err)
      toast.error('Failed to load requests')
    } finally {
      setLoading(false)
    }
  }

  const filterRequests = () => {
    let filtered = requests

    // Search by ID or number
    if (searchTerm) {
      filtered = filtered.filter(
        req =>
          req.requisition_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          req.request_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
          req.id.toString().includes(searchTerm)
      )
    }

    // Filter by status
    if (statusFilter !== 'all') {
      filtered = filtered.filter(req => req.status === statusFilter)
    }

    setFilteredRequests(filtered)
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'approved':
      case 'completed':
        return 'bg-green-100 text-green-800'
      case 'rejected':
        return 'bg-red-100 text-red-800'
      case 'pending':
        return 'bg-yellow-100 text-yellow-800'
      default:
        return 'bg-gray-100 text-gray-800'
    }
  }

  const getNextApproverText = (req: any): string => {
    // Chemical requisition
    if ('location_type' in req) {
      if (!req.hod_approval && req.location_type !== 'Head Office') return 'HOD Approval'
      if (!req.district_officer_approval && req.location_type === 'District') return 'District Officer'
      if (!req.zonal_officer_approval) return 'Zonal Officer'
      if (!req.regional_store_keeper_approval) return 'Regional Store Keeper'
      if (!req.account_head_approval) return 'Account Head'
      if (!req.executive_approval) return 'Executive Approval'
      return 'Complete'
    }

    // Restock request
    if (!req.regional_status) return 'Regional Manager Approval'
    if (!req.zonal_status) return 'Zonal Officer Approval'
    if (!req.ho_status) return 'Head Office Approval'
    return 'Complete'
  }

  const stats = {
    pending: requests.filter(r => r.status === 'pending').length,
    approved: requests.filter(r => r.status === 'approved').length,
    rejected: requests.filter(r => r.status === 'rejected').length,
    total: requests.length,
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Request Tracking</h1>
          <p className="text-muted-foreground">Monitor the status of your requests and approvals</p>
        </div>
        <Button onClick={fetchRequests} variant="outline" size="sm" className="gap-2">
          <RefreshCw className="h-4 w-4" />
          Refresh
        </Button>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold">{stats.total}</div>
            <p className="text-xs text-muted-foreground">Total Requests</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold text-yellow-600">{stats.pending}</div>
            <p className="text-xs text-muted-foreground">Pending</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold text-green-600">{stats.approved}</div>
            <p className="text-xs text-muted-foreground">Approved</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <div className="text-2xl font-bold text-red-600">{stats.rejected}</div>
            <p className="text-xs text-muted-foreground">Rejected</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search by request number..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue placeholder="Filter by status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Statuses</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Requests List */}
      <div className="space-y-3">
        {loading ? (
          <Card>
            <CardContent className="pt-6 text-center text-muted-foreground">
              Loading requests...
            </CardContent>
          </Card>
        ) : filteredRequests.length === 0 ? (
          <Card>
            <CardContent className="pt-6 text-center text-muted-foreground">
              {searchTerm || statusFilter !== 'all'
                ? 'No requests found matching your filters'
                : 'You have no requests yet'}
            </CardContent>
          </Card>
        ) : (
          filteredRequests.map((req, idx) => (
            <Card key={`${req.type}-${req.id}`} className="cursor-pointer hover:bg-muted/50 transition-colors">
              <CardContent className="pt-6">
                <button
                  onClick={() => setExpandedId(expandedId === req.id ? null : req.id)}
                  className="w-full text-left"
                >
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-3">
                        <h3 className="font-semibold">
                          {req.requisition_number || req.request_number || `Request #${req.id}`}
                        </h3>
                        <Badge className={getStatusColor(req.status)}>
                          {req.status.charAt(0).toUpperCase() + req.status.slice(1)}
                        </Badge>
                        <Badge variant="outline" className="text-xs">
                          {req.status === 'pending' ? '⏳ ' : ''}{getNextApproverText(req)}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap gap-4 mt-2 text-sm text-muted-foreground">
                        {req.department && (
                          <span>📋 {req.department}</span>
                        )}
                        {req.purpose && (
                          <span>🎯 {req.purpose.substring(0, 30)}...</span>
                        )}
                        <span>📅 {new Date(req.created_at).toLocaleDateString()}</span>
                      </div>
                    </div>

                    <ChevronDown
                      className={`h-5 w-5 text-muted-foreground transition-transform ${
                        expandedId === req.id ? 'rotate-180' : ''
                      }`}
                    />
                  </div>
                </button>

                {/* Expanded Workflow View */}
                {expandedId === req.id && (
                  <div className="mt-6 pt-6 border-t">
                    <RequestWorkflowStatus
                      requisitionId={req.id}
                      requestType={req.type as 'chemical_requisition' | 'restock_request'}
                    />
                  </div>
                )}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  )
}
