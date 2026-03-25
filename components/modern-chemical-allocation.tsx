'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import {
  ChevronRight,
  Plus,
  AlertTriangle,
  TrendingDown,
  CheckCircle,
  Search,
  Filter,
  Clock,
  Zap,
  Edit,
} from 'lucide-react'

import { useAuth } from '@/lib/auth'

interface ChemicalAllocation {
  id: string
  staff_id: string
  staff_name: string
  chemical_id: string
  chemical_name: string
  allocated_quantity: number
  current_quantity: number
  unit: string
  location_id: string
  location_name: string
  region_name: string
  assigned_by: string
  assigned_by_role: string
  last_usage: string | null
  allocation_date: string
  status: 'active' | 'depleted' | 'expired'
}

export function ModernChemicalAllocation() {
  const { user } = useAuth()
  const [allocations, setAllocations] = useState<ChemicalAllocation[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [editingAllocation, setEditingAllocation] = useState<ChemicalAllocation | null>(null)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [viewingAllocation, setViewingAllocation] = useState<ChemicalAllocation | null>(null)
  const [isViewDialogOpen, setIsViewDialogOpen] = useState(false)
  const { toast } = useToast()
  const supabase = createClient()

  useEffect(() => {
    if (user) {
      loadAllocations()
    }
  }, [user])

  // Apply role-based filtering
  const applyRoleBasedFiltering = (
    data: ChemicalAllocation[],
    currentUser: any,
    userMap: any,
    locationMap: any
  ): ChemicalAllocation[] => {
    if (!currentUser) return []

    const userRole = currentUser.user_roles?.name

    // Central store keepers see all allocations
    if (
      userRole === 'admin' ||
      userRole === 'Head Office Central Stores Keeper'
    ) {
      return data
    }

    // Regional store keepers see their region's allocations
    // Match by region_id OR by location if region_id is null on the staff
    if (userRole === 'Regional Store Keeper') {
      return data.filter((allocation) => {
        const staff = userMap[allocation.staff_id]
        const staffRegion = staff?.region_id || locationMap[staff?.location_id]?.region_id
        const myRegion = currentUser.region_id || locationMap[currentUser.location_id]?.region_id
        if (myRegion && staffRegion && staffRegion === myRegion) return true
        // Fallback: same location
        return staff?.location_id === currentUser.location_id
      })
    }

    // District store heads see their district/location allocations
    if (userRole === 'District Store Keeper') {
      return data.filter((allocation) => {
        const staff = userMap[allocation.staff_id]
        return staff?.location_id === currentUser.location_id
      })
    }

    // Staff see only their own allocations
    return data.filter((allocation) => allocation.staff_id === currentUser.id)
  }

  const loadAllocations = async () => {
    try {
      // Fetch chemical assignments (original allocations)
      const { data: assignments, error: assignError } = await supabase
        .from('chemical_assignments')
        .select('id, user_id, chemical_id, assigned_date, assigned_by, used, active')
        .eq('active', true)
        .order('assigned_date', { ascending: false })

      if (assignError) throw assignError

      // Fetch issuances to users (chemicals issued to staff by store keepers)
      const { data: issuances, error: issuanceError } = await supabase
        .from('chemical_issuances')
        .select('id, chemical_id, issued_to, to_location_id, from_location_id, number_of_units, total_volume, total_weight, issuance_date, is_deactivated')
        .not('issued_to', 'is', null)
        .or('is_deactivated.is.null,is_deactivated.eq.false')
        .order('issuance_date', { ascending: false })

      if (issuanceError) throw issuanceError

      // Fetch chemicals
      const { data: chemicals, error: chemError } = await supabase
        .from('chemicals')
        .select('id, name, measurement_unit')

      if (chemError) throw chemError

      // Fetch users
      const { data: users, error: userError } = await supabase
        .from('qcc_users')
        .select(`
          id, 
          full_name, 
          location_id, 
          region_id,
          user_roles(name)
        `)

      if (userError) throw userError

      // Fetch locations
      const { data: locations, error: locError } = await supabase
        .from('qcc_locations')
        .select('id, name, region_id')

      if (locError) throw locError

      // Build lookup maps
      const chemicalMap = chemicals?.reduce(
        (acc: any, c: any) => ({ ...acc, [c.id]: c }),
        {}
      ) || {}
      const userMap = users?.reduce(
        (acc: any, u: any) => ({ ...acc, [u.id]: u }),
        {}
      ) || {}
      const locationMap = locations?.reduce(
        (acc: any, l: any) => ({ ...acc, [l.id]: l }),
        {}
      ) || {}

      // Format assignment data
      const assignmentData: ChemicalAllocation[] = (assignments || []).map((item: any) => {
        const staff = userMap[item.user_id]
        const chemical = chemicalMap[item.chemical_id]
        const location = locationMap[staff?.location_id]
        const assignedByUser = userMap[item.assigned_by]

        const isUsed = item.used
        let status: 'active' | 'depleted' | 'expired' = 'active'
        if (isUsed) status = 'depleted'

        return {
          id: `assign-${item.id}`,
          staff_id: item.user_id,
          staff_name: staff?.full_name || 'Unknown',
          chemical_id: item.chemical_id,
          chemical_name: chemical?.name || 'Unknown',
          allocated_quantity: 1,
          current_quantity: isUsed ? 0 : 1,
          unit: chemical?.measurement_unit || 'units',
          location_id: staff?.location_id,
          location_name: location?.name || 'Unknown',
          region_name: location?.region_id ? (locations?.find((l: any) => l.id === location.region_id)?.name || 'Unknown') : 'Unknown',
          assigned_by: assignedByUser?.full_name || 'Unknown',
          assigned_by_role: assignedByUser?.user_roles?.name || 'Unknown',
          last_usage: null,
          allocation_date: item.assigned_date,
          status,
        }
      })

      // Format issuance data (chemicals issued to staff by store keepers)
      const issuanceData: ChemicalAllocation[] = (issuances || []).map((item: any) => {
        const staff = userMap[item.issued_to]
        const chemical = chemicalMap[item.chemical_id]
        const toLocation = locationMap[item.to_location_id]
        const fromLocation = locationMap[item.from_location_id]
        
        const quantity = item.number_of_units || item.total_volume || item.total_weight || 0
        
        return {
          id: `issuance-${item.id}`,
          staff_id: item.issued_to,
          staff_name: staff?.full_name || 'Unknown',
          chemical_id: item.chemical_id,
          chemical_name: chemical?.name || 'Unknown',
          allocated_quantity: quantity,
          current_quantity: quantity, // Assume active until usage is recorded
          unit: chemical?.measurement_unit || 'units',
          location_id: item.to_location_id || staff?.location_id,
          location_name: toLocation?.name || fromLocation?.name || 'Unknown',
          last_usage: null,
          allocation_date: item.issuance_date,
          status: 'active' as const,
        }
      })

      // Combine both data sources
      let formattedData: ChemicalAllocation[] = [...assignmentData, ...issuanceData]
        .sort((a, b) => new Date(b.allocation_date).getTime() - new Date(a.allocation_date).getTime())

      // Apply role-based filtering
      formattedData = applyRoleBasedFiltering(formattedData, user, userMap, locationMap)

      setAllocations(formattedData)
    } catch (error) {
      console.error('Error loading allocations:', error)
      toast({
        title: 'Error',
        description: 'Failed to load chemical allocations',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  const getStatus = (current: number, allocated: number) => {
    if (current === 0) return 'depleted'
    if (current <= allocated * 0.05) return 'critical'
    return 'active'
  }

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'depleted':
        return 'bg-red-500/10 text-red-700 border-red-200'
      case 'critical':
        return 'bg-orange-500/10 text-orange-700 border-orange-200'
      default:
        return 'bg-green-500/10 text-green-700 border-green-200'
    }
  }

  const getUsagePercentage = (current: number, allocated: number) => {
    return Math.round(((allocated - current) / allocated) * 100)
  }

  const filteredAllocations = allocations.filter((alloc) => {
    const matchesSearch =
      alloc.staff_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      alloc.chemical_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      alloc.location_name.toLowerCase().includes(searchTerm.toLowerCase())

    const matchesFilter =
      filterStatus === 'all' || alloc.status === filterStatus

    return matchesSearch && matchesFilter
  })

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading allocations...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Chemical Allocations</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Manage and track staff chemical allocations
          </p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="w-4 h-4" />
              New Allocation
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-lg">
            <DialogHeader>
              <DialogTitle>Create New Allocation</DialogTitle>
              <DialogDescription>
                Allocate chemicals to staff members
              </DialogDescription>
            </DialogHeader>
            <AllocationForm 
              onSuccess={() => {
                setIsDialogOpen(false)
                loadAllocations()
              }} 
            />
          </DialogContent>
        </Dialog>
      </div>

      {/* Search and Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-3 w-4 h-4 text-muted-foreground" />
          <Input
            placeholder="Search by staff, chemical, or location..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>
        <div className="flex gap-2">
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="w-40">
              <Filter className="w-4 h-4 mr-2" />
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Status</SelectItem>
              <SelectItem value="active">Active</SelectItem>
              <SelectItem value="critical">Critical</SelectItem>
              <SelectItem value="depleted">Depleted</SelectItem>
            </SelectContent>
          </Select>
          <Button variant="outline" onClick={loadAllocations}>
            Refresh
          </Button>
        </div>
      </div>

      {/* Allocations Grid */}
      {filteredAllocations.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="flex flex-col items-center justify-center py-12">
            <Zap className="w-12 h-12 text-muted-foreground mb-4 opacity-50" />
            <p className="text-muted-foreground">No allocations found</p>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredAllocations.map((alloc) => (
            <AllocationCard
              key={alloc.id}
              allocation={alloc}
              getStatusColor={getStatusColor}
              getUsagePercentage={getUsagePercentage}
              onEdit={(a) => { setEditingAllocation(a); setIsEditDialogOpen(true) }}
              onViewDetails={(a) => { setViewingAllocation(a); setIsViewDialogOpen(true) }}
            />
          ))}
        </div>
      )}

      {/* Edit Allocation Dialog */}
      <Dialog open={isEditDialogOpen} onOpenChange={(open) => { setIsEditDialogOpen(open); if (!open) setEditingAllocation(null) }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Edit Allocation</DialogTitle>
            <DialogDescription>Update the details of this chemical allocation.</DialogDescription>
          </DialogHeader>
          {editingAllocation && (
            <EditAllocationForm
              allocation={editingAllocation}
              onSuccess={() => { setIsEditDialogOpen(false); setEditingAllocation(null); loadAllocations() }}
            />
          )}
        </DialogContent>
      </Dialog>

      {/* View Details Dialog */}
      <Dialog open={isViewDialogOpen} onOpenChange={(open) => { setIsViewDialogOpen(open); if (!open) setViewingAllocation(null) }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Allocation Details</DialogTitle>
            <DialogDescription>View complete details of this chemical allocation.</DialogDescription>
          </DialogHeader>
          {viewingAllocation && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Chemical</p>
                  <p className="font-medium">{viewingAllocation.chemical_name}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Staff Member</p>
                  <p className="font-medium">{viewingAllocation.staff_name}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Location</p>
                  <p className="font-medium">{viewingAllocation.location_name}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Region</p>
                  <p className="font-medium">{viewingAllocation.region_name}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Assigned By</p>
                  <p className="font-medium">{viewingAllocation.assigned_by}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Assigner Role</p>
                  <p className="font-medium text-xs">{viewingAllocation.assigned_by_role}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Status</p>
                  <Badge className={getStatusColor(viewingAllocation.status)}>
                    {viewingAllocation.status}
                  </Badge>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Allocated Quantity</p>
                  <p className="font-medium">{viewingAllocation.allocated_quantity} {viewingAllocation.unit}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Remaining Quantity</p>
                  <p className="font-medium">{viewingAllocation.current_quantity} {viewingAllocation.unit}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Allocation Date</p>
                  <p className="font-medium">{viewingAllocation.allocation_date ? new Date(viewingAllocation.allocation_date).toLocaleDateString() : 'N/A'}</p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">Last Usage</p>
                  <p className="font-medium">{viewingAllocation.last_usage ? new Date(viewingAllocation.last_usage).toLocaleDateString() : 'No usage recorded'}</p>
                </div>
              </div>
              <div className="space-y-2">
                <p className="text-sm text-muted-foreground">Usage Progress</p>
                <Progress value={getUsagePercentage(viewingAllocation.current_quantity, viewingAllocation.allocated_quantity)} className="h-2" />
                <p className="text-xs text-muted-foreground text-right">
                  {(100 - getUsagePercentage(viewingAllocation.current_quantity, viewingAllocation.allocated_quantity)).toFixed(0)}% used
                </p>
              </div>
              <div className="flex gap-2 pt-4">
                <Button 
                  variant="outline" 
                  className="flex-1"
                  onClick={() => { setIsViewDialogOpen(false); setViewingAllocation(null) }}
                >
                  Close
                </Button>
                <Button 
                  className="flex-1 gap-2"
                  onClick={() => { 
                    setIsViewDialogOpen(false); 
                    setEditingAllocation(viewingAllocation); 
                    setViewingAllocation(null);
                    setIsEditDialogOpen(true); 
                  }}
                >
                  <Edit className="w-4 h-4" />
                  Edit Allocation
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Summary Stats */}
      <SummaryStats allocations={filteredAllocations} />
    </div>
  )
}

function AllocationCard({
  allocation,
  getStatusColor,
  getUsagePercentage,
  onEdit,
  onViewDetails,
}: {
  allocation: ChemicalAllocation
  getStatusColor: (status: string) => string
  getUsagePercentage: (current: number, allocated: number) => number
  onEdit: (allocation: ChemicalAllocation) => void
  onViewDetails: (allocation: ChemicalAllocation) => void
}) {
  const usagePercentage = getUsagePercentage(
    allocation.current_quantity,
    allocation.allocated_quantity
  )
  const remainingPercentage = 100 - usagePercentage

  const getStatusIcon = () => {
    if (allocation.status === 'depleted') {
      return <AlertTriangle className="w-4 h-4" />
    } else if (allocation.status === 'critical') {
      return <TrendingDown className="w-4 h-4" />
    }
    return <CheckCircle className="w-4 h-4" />
  }

  const getStatusLabel = () => {
    if (allocation.status === 'depleted') return 'Depleted'
    if (allocation.status === 'critical') return 'Critical'
    return 'Active'
  }

  return (
    <Card className="relative overflow-hidden group hover:shadow-lg transition-shadow">
      <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between">
          <div className="flex-1 min-w-0">
            <CardTitle className="text-base truncate">
              {allocation.chemical_name}
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              {allocation.staff_name}
            </CardDescription>
          </div>
          <Badge
            variant="outline"
            className={`ml-2 whitespace-nowrap ${getStatusColor(
              allocation.status
            )}`}
          >
            <span className="inline-flex items-center gap-1">
              {getStatusIcon()}
              {getStatusLabel()}
            </span>
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Location */}
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">Location</span>
          <span className="font-medium">{allocation.location_name}</span>
        </div>

        {/* Quantity Progress */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs text-muted-foreground">Remaining</span>
            <span className="text-sm font-semibold">
              {allocation.current_quantity} / {allocation.allocated_quantity}{' '}
              {allocation.unit}
            </span>
          </div>
          <Progress
            value={remainingPercentage}
            className="h-2"
            indicatorClassName={
              allocation.status === 'depleted'
                ? 'bg-red-500'
                : allocation.status === 'critical'
                  ? 'bg-orange-500'
                  : 'bg-green-500'
            }
          />
          <p className="text-xs text-muted-foreground mt-2">
            {usagePercentage}% used
          </p>
        </div>

        {/* Last Usage */}
        {allocation.last_usage && (
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3 h-3" />
              Last used
            </span>
            <span>{new Date(allocation.last_usage).toLocaleDateString()}</span>
          </div>
        )}

        {/* Action Buttons */}
        <div className="flex gap-2 mt-2">
          <Button variant="outline" className="flex-1 gap-2" size="sm" onClick={() => onViewDetails(allocation)}>
            View Details
            <ChevronRight className="w-3 h-3" />
          </Button>
          <Button variant="ghost" size="sm" className="gap-1" onClick={() => onEdit(allocation)} title="Edit allocation">
            <Edit className="w-4 h-4" />
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}

function SummaryStats({
  allocations,
}: {
  allocations: ChemicalAllocation[]
}) {
  const totalActive = allocations.filter((a) => a.status === 'active').length
  const totalCritical = allocations.filter((a) => a.status === 'critical').length
  const totalDepleted = allocations.filter((a) => a.status === 'depleted').length

  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      <Card>
        <CardContent className="pt-6">
          <div className="text-center">
            <p className="text-3xl font-bold text-green-600">{totalActive}</p>
            <p className="text-sm text-muted-foreground mt-1">Active</p>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="pt-6">
          <div className="text-center">
            <p className="text-3xl font-bold text-orange-600">{totalCritical}</p>
            <p className="text-sm text-muted-foreground mt-1">Critical Level</p>
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardContent className="pt-6">
          <div className="text-center">
            <p className="text-3xl font-bold text-red-600">{totalDepleted}</p>
            <p className="text-sm text-muted-foreground mt-1">Depleted</p>
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

interface EditAllocationFormProps {
  allocation: ChemicalAllocation
  onSuccess?: () => void
}

function EditAllocationForm({ allocation, onSuccess }: EditAllocationFormProps) {
  const supabase = createClient()
  const { toast } = useToast()
  const [loading, setLoading] = useState(false)
  const [chemicals, setChemicals] = useState<any[]>([])
  const [staff, setStaff] = useState<any[]>([])
  const [selectedStaff, setSelectedStaff] = useState(allocation.staff_id.toString())
  const [selectedChemical, setSelectedChemical] = useState(allocation.chemical_id.toString())

  useEffect(() => {
    const load = async () => {
      const [staffData, chemData] = await Promise.all([
        supabase.from('qcc_users').select('id, full_name, department').eq('status', 'active'),
        supabase.from('chemicals').select('id, name, measurement_unit').eq('active', true),
      ])
      setStaff(staffData.data || [])
      setChemicals(chemData.data || [])
    }
    load()
  }, [])

  const handleSave = async () => {
    if (!selectedStaff || !selectedChemical) {
      toast({ title: 'Validation Error', description: 'Please select staff and chemical.', variant: 'destructive' })
      return
    }
    setLoading(true)
    try {
      const { error } = await supabase
        .from('chemical_assignments')
        .update({ user_id: parseInt(selectedStaff), chemical_id: parseInt(selectedChemical) })
        .eq('id', allocation.id)
      if (error) throw error
      toast({ title: 'Success', description: 'Allocation updated successfully.' })
      onSuccess?.()
    } catch (err: any) {
      toast({ title: 'Error', description: err.message || 'Failed to update allocation.', variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Staff Member</Label>
        <Select value={selectedStaff} onValueChange={setSelectedStaff}>
          <SelectTrigger><SelectValue placeholder="Select staff" /></SelectTrigger>
          <SelectContent>
            {staff.map((s) => <SelectItem key={s.id} value={s.id.toString()}>{s.full_name} ({s.department})</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-2">
        <Label>Chemical</Label>
        <Select value={selectedChemical} onValueChange={setSelectedChemical}>
          <SelectTrigger><SelectValue placeholder="Select chemical" /></SelectTrigger>
          <SelectContent>
            {chemicals.map((c) => <SelectItem key={c.id} value={c.id.toString()}>{c.name} ({c.measurement_unit})</SelectItem>)}
          </SelectContent>
        </Select>
      </div>
      <Button onClick={handleSave} disabled={loading} className="w-full">
        {loading ? 'Saving...' : 'Save Changes'}
      </Button>
    </div>
  )
}

interface AllocationFormProps {
  onSuccess?: () => void
}

function AllocationForm({ onSuccess }: AllocationFormProps) {
  const { user } = useAuth()
  const supabase = createClient()
  const { toast } = useToast()
  const [loading, setLoading] = useState(false)
  const [staff, setStaff] = useState<any[]>([])
  const [chemicals, setChemicals] = useState<any[]>([])
  const [selectedStaff, setSelectedStaff] = useState('')
  const [selectedChemical, setSelectedChemical] = useState('')
  const [quantity, setQuantity] = useState('1')

  useEffect(() => {
    if (user !== undefined) loadFormData()
  }, [user])

  const loadFormData = async () => {
    try {
      const roleName = user?.user_roles?.name
      const isRegionalSK = roleName === 'Regional Store Keeper'
      const isDistrictSK = roleName === 'District Store Keeper'

      // ── Staff query ──────────────────────────────────────────────────
      // Fetch all non-deactivated users with their roles, then filter client-side
      // to handle NULL region_id fields correctly
      const staffQuery = supabase
        .from('qcc_users')
        .select('id, full_name, email, department, region_id, location_id, role_id, user_roles(name), qcc_locations(region_id)')
        .eq('is_deactivated', false)
        .neq('id', user?.id) // exclude self

      // ── Chemical query ───────────────────────────────────────────────
      // For Regional/District SK: only chemicals issued TO their location
      // For Admin/Central: all active chemicals
      let chemicalPromise: Promise<any>

      if (isRegionalSK || isDistrictSK) {
        chemicalPromise = supabase
          .from('chemical_issuances')
          .select('chemical_id, chemicals(id, name, measurement_unit)')
          .eq('to_location_id', user?.location_id)
          .or('is_deactivated.is.null,is_deactivated.eq.false')
          .not('chemicals', 'is', null)
      } else {
        chemicalPromise = supabase
          .from('chemicals')
          .select('id, name, measurement_unit')
          .eq('active', true)
          .eq('is_deactivated', false)
      }

      const [staffData, chemicalData] = await Promise.all([staffQuery, chemicalPromise])

      // ── Post-filter staff by allowed roles AND region/location ───────
      const allowedRolesForRegional = ['District Store Keeper', 'Head Office Staff', 'Regional Staff', 'District Staff', 'Staff']
      const allowedRolesForDistrict = ['Head Office Staff', 'Regional Staff', 'District Staff', 'Staff']

      // Normalize each staff member's effective region_id
      const allStaff = (staffData.data || []).map((s: any) => ({
        ...s,
        effective_region_id: s.region_id || s.qcc_locations?.region_id,
      }))

      let filteredStaff = allStaff
      if (isRegionalSK) {
        const myRegionId = user?.region_id || (user as any)?.qcc_locations?.region_id
        filteredStaff = allStaff.filter((s: any) =>
          allowedRolesForRegional.includes(s.user_roles?.name) &&
          (
            (myRegionId && s.effective_region_id === myRegionId) ||
            (user?.location_id && s.location_id === user?.location_id)
          )
        )
      } else if (isDistrictSK) {
        filteredStaff = allStaff.filter((s: any) =>
          allowedRolesForDistrict.includes(s.user_roles?.name) &&
          s.location_id === user?.location_id
        )
      }

      setStaff(filteredStaff)

      // ── De-duplicate chemicals ────────────────────────────────────────
      if (isRegionalSK || isDistrictSK) {
        const seen = new Set<number>()
        const unique = (chemicalData.data || [])
          .map((row: any) => row.chemicals)
          .filter((c: any) => {
            if (!c || seen.has(c.id)) return false
            seen.add(c.id)
            return true
          })
        setChemicals(unique)
      } else {
        setChemicals(chemicalData.data || [])
      }
    } catch (error) {
      console.error('Error loading form data:', error)
      toast({
        title: 'Error',
        description: 'Failed to load form data',
        variant: 'destructive',
      })
    }
  }

  const handleSubmit = async () => {
    if (!selectedStaff || !selectedChemical) {
      toast({
        title: 'Validation Error',
        description: 'Please select both staff member and chemical',
        variant: 'destructive',
      })
      return
    }

    setLoading(true)
    try {
      const { error } = await supabase
        .from('chemical_assignments')
        .insert({
          user_id: parseInt(selectedStaff),
          chemical_id: parseInt(selectedChemical),
          assigned_date: new Date().toISOString().split('T')[0],
          assigned_by: user?.id,
          active: true,
          used: false,
        })

      if (error) throw error

      toast({
        title: 'Success',
        description: 'Chemical allocation created successfully',
      })

      onSuccess?.()
    } catch (error: any) {
      console.error('Error creating allocation:', error)
      toast({
        title: 'Error',
        description: error.message || 'Failed to create allocation',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="staff">Staff Member</Label>
        <Select value={selectedStaff} onValueChange={setSelectedStaff}>
          <SelectTrigger id="staff">
            <SelectValue placeholder="Select staff member" />
          </SelectTrigger>
          <SelectContent>
            {staff.map((s) => (
              <SelectItem key={s.id} value={s.id.toString()}>
                {s.full_name} ({s.user_roles?.name || s.department})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="space-y-2">
        <Label htmlFor="chemical">Chemical</Label>
        <Select value={selectedChemical} onValueChange={setSelectedChemical}>
          <SelectTrigger id="chemical">
            <SelectValue placeholder="Select chemical" />
          </SelectTrigger>
          <SelectContent>
            {chemicals.map((c) => (
              <SelectItem key={c.id} value={c.id.toString()}>
                {c.name} ({c.measurement_unit})
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Button 
        onClick={handleSubmit} 
        disabled={loading} 
        className="w-full"
      >
        {loading ? 'Creating...' : 'Create Allocation'}
      </Button>
    </div>
  )
}
