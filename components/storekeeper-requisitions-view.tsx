'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { ChevronLeft, ChevronRight, Eye, AlertCircle, Package, MapPin, Calendar, User } from 'lucide-react'
import { useAuth } from '@/lib/auth'

const ITEMS_PER_PAGE_OPTIONS = [10, 100, 500, 1000]

export function StorekeeperRequisitionsView() {
  const supabase = createClient()
  const { user } = useAuth()
  
  const [requisitions, setRequisitions] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)
  const [selectedRequisition, setSelectedRequisition] = useState<any>(null)
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false)
  const [userLocation, setUserLocation] = useState<number | null>(null)
  const [isHeadOfficeStorekeeper, setIsHeadOfficeStorekeeper] = useState(false)
  const [statusFilter, setStatusFilter] = useState('all')

  // Fetch user location and determine store keeper type
  useEffect(() => {
    const fetchUserInfo = async () => {
      try {
        if (!user?.id) return
        
        const { data: qccUser, error } = await supabase
          .from('qcc_users')
          .select('location_id, role_id')
          .eq('id', user.id)
          .single()

        if (error) throw error
        
        setUserLocation(qccUser?.location_id || null)
        
        // Check if user is head office store keeper
        const { data: userRole } = await supabase
          .from('user_roles')
          .select('name')
          .eq('id', qccUser?.role_id)
          .single()
        
        if (userRole?.name?.toLowerCase().includes('head office') && userRole?.name?.toLowerCase().includes('store')) {
          setIsHeadOfficeStorekeeper(true)
        }
      } catch (error) {
        console.error('[v0] Error fetching user info:', error)
      }
    }
    
    fetchUserInfo()
  }, [user?.id])

  // Fetch requisitions based on user type and location
  const fetchRequisitions = useCallback(async () => {
    try {
      setLoading(true)
      
      if (!userLocation && !isHeadOfficeStorekeeper) {
        setRequisitions([])
        return
      }

      let query = supabase
        .from('chemical_requisitions')
        .select('*')
        .order('created_at', { ascending: false })

      // Filter by location if not head office store keeper
      if (!isHeadOfficeStorekeeper && userLocation) {
        query = query.eq('location_id', userLocation)
      }

      // Apply status filter
      if (statusFilter !== 'all') {
        query = query.eq('status', statusFilter)
      }

      const { data, error } = await query

      if (error) throw error
      setRequisitions(data || [])
    } catch (error) {
      console.error('[v0] Error fetching requisitions:', error)
    } finally {
      setLoading(false)
    }
  }, [userLocation, isHeadOfficeStorekeeper, statusFilter])

  useEffect(() => {
    fetchRequisitions()
  }, [fetchRequisitions])

  // Filter and paginate data
  const filteredRequisitions = requisitions.filter(req =>
    req.requisition_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    req.department?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    req.purpose?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  const totalPages = Math.ceil(filteredRequisitions.length / itemsPerPage)
  const startIdx = (currentPage - 1) * itemsPerPage
  const endIdx = startIdx + itemsPerPage
  const paginatedRequisitions = filteredRequisitions.slice(startIdx, endIdx)

  const getStatusBadge = (status: string) => {
    const statusMap: Record<string, string> = {
      'submitted': 'bg-blue-100 text-blue-800',
      'pending': 'bg-yellow-100 text-yellow-800',
      'approved': 'bg-green-100 text-green-800',
      'rejected': 'bg-red-100 text-red-800',
    }
    return statusMap[status?.toLowerCase()] || 'bg-gray-100 text-gray-800'
  }

  const formatDate = (date: string | null) => {
    if (!date) return '-'
    return new Date(date).toLocaleDateString()
  }

  const getApprovalStatus = (req: any) => {
    const approvals = []
    if (req.hod_approval) approvals.push('HOD')
    if (req.regional_manager_approval) approvals.push('RM')
    if (req.district_officer_approval) approvals.push('DO')
    if (req.executive_approval) approvals.push('Exec')
    if (req.account_head_approval) approvals.push('Account Head')
    return approvals.length > 0 ? approvals.join(', ') : 'Pending'
  }

  return (
    <div className="w-full space-y-4">
      {/* Header */}
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Package className="h-5 w-5" />
                Chemical Requisitions {isHeadOfficeStorekeeper ? '- All Locations' : '- Your Location'}
              </CardTitle>
              <CardDescription>
                {isHeadOfficeStorekeeper
                  ? 'View all chemical requisitions across all locations in read-only mode'
                  : 'View all chemical requisitions at your location, including pending approvals'}
              </CardDescription>
            </div>
            <div className="text-right">
              <p className="text-sm font-medium text-muted-foreground">Total Requisitions</p>
              <p className="text-2xl font-bold">{filteredRequisitions.length}</p>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Search and Filters */}
      <Card>
        <CardContent className="pt-6 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <Input
              placeholder="Search by requisition #, department, or purpose..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value)
                setCurrentPage(1)
              }}
              className="md:col-span-2"
            />
            <Select value={statusFilter} onValueChange={(value) => {
              setStatusFilter(value)
              setCurrentPage(1)
            }}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="submitted">Submitted</SelectItem>
                <SelectItem value="pending">Pending</SelectItem>
                <SelectItem value="approved">Approved</SelectItem>
                <SelectItem value="rejected">Rejected</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Pagination Controls */}
          <div className="flex items-center justify-between flex-wrap gap-4">
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Show</span>
              <Select value={itemsPerPage.toString()} onValueChange={(value) => {
                setItemsPerPage(parseInt(value))
                setCurrentPage(1)
              }}>
                <SelectTrigger className="w-20">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ITEMS_PER_PAGE_OPTIONS.map(opt => (
                    <SelectItem key={opt} value={opt.toString()}>{opt}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="text-sm text-muted-foreground">entries per page</span>
            </div>

            <div className="text-sm text-muted-foreground">
              Showing {startIdx + 1} to {Math.min(endIdx, filteredRequisitions.length)} of {filteredRequisitions.length}
            </div>

            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                disabled={currentPage === 1}
              >
                <ChevronLeft className="h-4 w-4" />
                Previous
              </Button>
              <div className="flex items-center gap-1">
                {Array.from({ length: totalPages }, (_, i) => i + 1)
                  .filter(page => {
                    const diff = Math.abs(page - currentPage)
                    return diff <= 2 || page === 1 || page === totalPages
                  })
                  .map((page, idx, arr) => (
                    <div key={page}>
                      {idx > 0 && arr[idx - 1] !== page - 1 && <span className="px-2">...</span>}
                      <Button
                        variant={currentPage === page ? 'default' : 'outline'}
                        size="sm"
                        onClick={() => setCurrentPage(page)}
                        className="min-w-9"
                      >
                        {page}
                      </Button>
                    </div>
                  ))}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                disabled={currentPage === totalPages}
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Table */}
      <Card>
        <CardContent className="pt-6">
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <p className="text-muted-foreground">Loading requisitions...</p>
            </div>
          ) : filteredRequisitions.length === 0 ? (
            <Alert>
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>
                No requisitions found {searchTerm ? 'matching your search' : ''}
              </AlertDescription>
            </Alert>
          ) : (
            <ScrollArea className="w-full">
              <Table className="min-w-full">
                <TableHeader>
                  <TableRow>
                    <TableHead>Requisition #</TableHead>
                    <TableHead>Department</TableHead>
                    <TableHead>Purpose</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Approvals</TableHead>
                    <TableHead>Date</TableHead>
                    <TableHead>Action</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedRequisitions.map(req => (
                    <TableRow key={req.id}>
                      <TableCell className="font-medium">{req.requisition_number}</TableCell>
                      <TableCell>{req.department}</TableCell>
                      <TableCell className="max-w-xs truncate">{req.purpose}</TableCell>
                      <TableCell>
                        <Badge className={getStatusBadge(req.status)}>
                          {req.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm">{getApprovalStatus(req)}</TableCell>
                      <TableCell className="text-sm">{formatDate(req.created_at)}</TableCell>
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => {
                            setSelectedRequisition(req)
                            setIsViewDialogOpen(true)
                          }}
                        >
                          <Eye className="h-4 w-4" />
                          View
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </ScrollArea>
          )}
        </CardContent>
      </Card>

      {/* View Dialog */}
      <Dialog open={isViewDialogOpen} onOpenChange={setIsViewDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Requisition Details</DialogTitle>
            <DialogDescription>
              {selectedRequisition?.requisition_number}
            </DialogDescription>
          </DialogHeader>

          {selectedRequisition && (
            <div className="space-y-6">
              {/* Basic Info */}
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Requisition Number</p>
                  <p className="font-medium">{selectedRequisition.requisition_number}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Status</p>
                  <Badge className={getStatusBadge(selectedRequisition.status)}>
                    {selectedRequisition.status}
                  </Badge>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Department</p>
                  <p className="font-medium">{selectedRequisition.department}</p>
                </div>
                <div>
                  <p className="text-sm font-medium text-muted-foreground">Created Date</p>
                  <p className="font-medium">{formatDate(selectedRequisition.created_at)}</p>
                </div>
              </div>

              {/* Purpose */}
              <div>
                <p className="text-sm font-medium text-muted-foreground mb-2">Purpose</p>
                <p className="text-sm">{selectedRequisition.purpose}</p>
              </div>

              {/* Approvals Status */}
              <div>
                <p className="text-sm font-medium text-muted-foreground mb-3">Approval Trail</p>
                <div className="space-y-2">
                  {selectedRequisition.hod_approval && (
                    <div className="flex items-center justify-between text-sm p-2 bg-green-50 rounded">
                      <span>HOD Approval</span>
                      <span className="text-green-700">✓ {formatDate(selectedRequisition.hod_approved_at)}</span>
                    </div>
                  )}
                  {selectedRequisition.regional_manager_approval && (
                    <div className="flex items-center justify-between text-sm p-2 bg-green-50 rounded">
                      <span>Regional Manager Approval</span>
                      <span className="text-green-700">✓ {formatDate(selectedRequisition.regional_manager_approved_at)}</span>
                    </div>
                  )}
                  {selectedRequisition.executive_approval && (
                    <div className="flex items-center justify-between text-sm p-2 bg-green-50 rounded">
                      <span>Executive Approval</span>
                      <span className="text-green-700">✓ {formatDate(selectedRequisition.executive_approved_at)}</span>
                    </div>
                  )}
                  {selectedRequisition.account_head_approval && (
                    <div className="flex items-center justify-between text-sm p-2 bg-green-50 rounded">
                      <span>Account Head Approval</span>
                      <span className="text-green-700">✓ {formatDate(selectedRequisition.account_head_approved_at)}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Notes */}
              {selectedRequisition.notes && (
                <div>
                  <p className="text-sm font-medium text-muted-foreground mb-2">Notes</p>
                  <p className="text-sm">{selectedRequisition.notes}</p>
                </div>
              )}

              {isHeadOfficeStorekeeper && (
                <Alert>
                  <AlertCircle className="h-4 w-4" />
                  <AlertDescription>
                    This is a read-only view. As Head Office Storekeeper, you can view all requisitions across locations but cannot make changes.
                  </AlertDescription>
                </Alert>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
