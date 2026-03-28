'use client'

import { useState, useEffect, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Label } from '@/components/ui/label'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useToast } from '@/hooks/use-toast'
import {
  CheckCircle,
  Search,
  RefreshCw,
  History,
  MapPin,
  Droplet,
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

interface IssuanceHistory {
  id: string
  staff_name: string
  chemical_name: string
  quantity_issued: number
  unit: string
  issuance_date: string
  from_location: string
  to_location: string
  purpose: string
  issued_by: string
}

export function ModernChemicalAllocation() {
  const { user } = useAuth()
  const [allocations, setAllocations] = useState<ChemicalAllocation[]>([])
  const [allIssuanceHistory, setAllIssuanceHistory] = useState<IssuanceHistory[]>([])
  const [loading, setLoading] = useState(true)
  const [searchTerm, setSearchTerm] = useState('')
  const [filterLocation, setFilterLocation] = useState<string>('all')
  const [filterChemical, setFilterChemical] = useState<string>('all')
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [locations, setLocations] = useState<Array<{ id: string; name: string }>>([])
  const [chemicals, setChemicals] = useState<Array<{ id: string; name: string }>>([])
  const [viewingHistory, setViewingHistory] = useState<IssuanceHistory[] | null>(null)
  const [isHistoryDialogOpen, setIsHistoryDialogOpen] = useState(false)
  const { toast } = useToast()
  const supabase = createClient()

  useEffect(() => {
    if (user) {
      loadData()
    }
  }, [user])

  const loadData = async () => {
    try {
      setLoading(true)

      // Fetch locations
      const { data: locData } = await supabase
        .from('qcc_locations')
        .select('id, name')
        .eq('active', true)
        .order('name')

      if (locData) setLocations(locData)

      // Fetch chemicals
      const { data: chemData } = await supabase
        .from('chemicals')
        .select('id, name, measurement_unit')
        .eq('active', true)
        .order('name')

      if (chemData) setChemicals(chemData)

      // Fetch allocations and issuances
      await loadAllocations()
      await loadIssuanceHistory()

    } catch (error) {
      console.error('Error loading data:', error)
      toast({ title: 'Error', description: 'Failed to load allocation data', variant: 'destructive' })
    } finally {
      setLoading(false)
    }
  }

  const loadAllocations = async () => {
    try {
      // Fetch issuances to staff
      const { data: issuances, error } = await supabase
        .from('chemical_issuances')
        .select(`
          id,
          chemical_id,
          issued_to,
          to_location_id,
          number_of_units,
          total_volume,
          total_weight,
          issuance_date,
          purpose,
          is_deactivated,
          chemicals(id, name, measurement_unit),
          qcc_locations!to_location_id(id, name)
        `)
        .not('issued_to', 'is', null)
        .or('is_deactivated.is.null,is_deactivated.eq.false')
        .order('issuance_date', { ascending: false })

      if (error) throw error

      // Fetch users
      const { data: users } = await supabase
        .from('qcc_users')
        .select(`
          id,
          full_name,
          location_id,
          region_id,
          user_roles(name),
          qcc_locations(id, name)
        `)

      const userMap = users?.reduce((acc: any, u: any) => ({
        ...acc,
        [u.id]: u
      }), {}) || {}

      // Format allocations
      const allocData: ChemicalAllocation[] = (issuances || []).map((item: any) => {
        const staff = userMap[item.issued_to]
        const chemical = item.chemicals
        const location = item.qcc_locations

        return {
          id: `issuance-${item.id}`,
          staff_id: item.issued_to,
          staff_name: staff?.full_name || 'Unknown',
          chemical_id: item.chemical_id,
          chemical_name: chemical?.name || 'Unknown',
          allocated_quantity: item.number_of_units || item.total_volume || item.total_weight || 0,
          current_quantity: item.number_of_units || item.total_volume || item.total_weight || 0,
          unit: chemical?.measurement_unit || 'units',
          location_id: item.to_location_id,
          location_name: location?.name || 'Unknown Location',
          region_name: userMap[item.issued_to]?.qcc_locations?.name || 'Unknown Region',
          assigned_by: 'System',
          assigned_by_role: 'Store Keeper',
          last_usage: item.issuance_date,
          allocation_date: item.issuance_date,
          status: 'active' as const,
        }
      })

      // Apply role-based filtering
      const filteredData = applyRoleBasedFiltering(allocData, user, userMap)
      setAllocations(filteredData)

    } catch (error) {
      console.error('Error loading allocations:', error)
    }
  }

  const loadIssuanceHistory = async () => {
    try {
      const { data, error } = await supabase
        .from('chemical_issuances')
        .select(`
          id,
          number_of_units,
          total_volume,
          total_weight,
          issuance_date,
          purpose,
          chemical_id,
          issued_to,
          from_location_id,
          to_location_id,
          chemicals(id, name, measurement_unit),
          qcc_locations!from_location_id(id, name),
          qcc_locations_to:qcc_locations!to_location_id(id, name)
        `)
        .order('issuance_date', { ascending: false })

      if (error) throw error

      const { data: users } = await supabase
        .from('qcc_users')
        .select('id, full_name')

      const userMap = users?.reduce((acc: any, u: any) => ({
        ...acc,
        [u.id]: u
      }), {}) || {}

      const historyData: IssuanceHistory[] = (data || []).map((item: any) => ({
        id: `hist-${item.id}`,
        staff_name: userMap[item.issued_to]?.full_name || 'Unknown',
        chemical_name: item.chemicals?.name || 'Unknown',
        quantity_issued: item.number_of_units || item.total_volume || item.total_weight || 0,
        unit: item.chemicals?.measurement_unit || 'units',
        issuance_date: item.issuance_date,
        from_location: item.qcc_locations?.name || 'Unknown',
        to_location: item.qcc_locations_to?.name || 'Unknown',
        purpose: item.purpose || 'N/A',
        issued_by: 'Store Keeper',
      }))

      setAllIssuanceHistory(historyData)

    } catch (error) {
      console.error('Error loading issuance history:', error)
    }
  }

  const applyRoleBasedFiltering = (
    data: ChemicalAllocation[],
    currentUser: any,
    userMap: any
  ): ChemicalAllocation[] => {
    if (!currentUser) return []

    const userRole = currentUser.user_roles?.name

    if (
      userRole === 'Admin' ||
      userRole === 'Head Office Central Stores Keeper'
    ) {
      return data
    }

    if (userRole === 'Regional Store Keeper') {
      return data.filter((allocation) => {
        const staff = userMap[allocation.staff_id]
        return staff?.region_id === currentUser.region_id
      })
    }

    if (userRole === 'District Store Keeper') {
      return data.filter((allocation) => {
        const staff = userMap[allocation.staff_id]
        return staff?.location_id === currentUser.location_id
      })
    }

    return data.filter((allocation) => allocation.staff_id === currentUser.id)
  }

  // Filter allocations based on selected filters
  const filteredAllocations = useMemo(() => {
    return allocations.filter((alloc) => {
      const matchesSearch =
        alloc.staff_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        alloc.chemical_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        alloc.location_name.toLowerCase().includes(searchTerm.toLowerCase())

      const matchesLocation = filterLocation === 'all' || alloc.location_id === filterLocation
      const matchesChemical = filterChemical === 'all' || alloc.chemical_id === filterChemical
      const matchesStatus = filterStatus === 'all' || alloc.status === filterStatus

      return matchesSearch && matchesLocation && matchesChemical && matchesStatus
    })
  }, [allocations, searchTerm, filterLocation, filterChemical, filterStatus])

  // Get issuance history for selected allocation
  const getHistoryForAllocation = (allocId: string) => {
    const alloc = allocations.find((a) => a.id === allocId)
    if (!alloc) return []

    return allIssuanceHistory.filter(
      (h) =>
        h.staff_name === alloc.staff_name &&
        h.chemical_name === alloc.chemical_name
    )
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-[400px] text-muted-foreground">
        Loading allocation data...
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header with Filters */}
      <Card className="border-border/50">
        <CardHeader className="pb-4">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div>
              <CardTitle className="text-2xl font-bold">Chemical Allocations</CardTitle>
              <CardDescription>Track staff chemical allocations and usage history by location and chemical</CardDescription>
            </div>
            <div className="flex gap-2">
              <Button onClick={loadData} variant="outline" size="sm" className="gap-2">
                <RefreshCw className="h-4 w-4" />
                Refresh
              </Button>
            </div>
          </div>
        </CardHeader>

        <CardContent className="pt-0 space-y-4">
          {/* Search Bar */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search by staff name, chemical, or location..."
              className="pl-10"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>

          {/* Filters Grid */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {/* Location Filter */}
            <div>
              <Label className="text-xs font-semibold mb-2 block">Filter by Location</Label>
              <Select value={filterLocation} onValueChange={setFilterLocation}>
                <SelectTrigger>
                  <MapPin className="h-3 w-3 mr-1" />
                  <SelectValue placeholder="All Locations" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Locations</SelectItem>
                  {locations.map((loc) => (
                    <SelectItem key={loc.id} value={loc.id}>
                      {loc.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Chemical Filter */}
            <div>
              <Label className="text-xs font-semibold mb-2 block">Filter by Chemical</Label>
              <Select value={filterChemical} onValueChange={setFilterChemical}>
                <SelectTrigger>
                  <Droplet className="h-3 w-3 mr-1" />
                  <SelectValue placeholder="All Chemicals" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Chemicals</SelectItem>
                  {chemicals.map((chem) => (
                    <SelectItem key={chem.id} value={chem.id}>
                      {chem.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Status Filter */}
            <div>
              <Label className="text-xs font-semibold mb-2 block">Filter by Status</Label>
              <Select value={filterStatus} onValueChange={setFilterStatus}>
                <SelectTrigger>
                  <CheckCircle className="h-3 w-3 mr-1" />
                  <SelectValue placeholder="All Status" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Status</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="depleted">Depleted</SelectItem>
                  <SelectItem value="expired">Expired</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Results Summary */}
      <div className="text-sm text-muted-foreground">
        Showing <span className="font-semibold text-foreground">{filteredAllocations.length}</span> allocation{filteredAllocations.length !== 1 ? 's' : ''} out of{' '}
        <span className="font-semibold text-foreground">{allocations.length}</span>
      </div>

      {/* Allocations Table */}
      <Card className="border-border/50 overflow-hidden">
        <div className="overflow-x-auto">
          <Table>
            <TableHeader className="bg-muted/50">
              <TableRow>
                <TableHead className="w-[200px]">Staff Member</TableHead>
                <TableHead className="w-[200px]">Chemical</TableHead>
                <TableHead className="w-[150px] text-right">Quantity</TableHead>
                <TableHead className="w-[150px]">Location</TableHead>
                <TableHead className="w-[150px]">Allocation Date</TableHead>
                <TableHead className="w-[100px]">Status</TableHead>
                <TableHead className="w-[100px] text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredAllocations.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-24 text-center text-muted-foreground">
                    No allocations found
                  </TableCell>
                </TableRow>
              ) : (
                filteredAllocations.map((alloc) => (
                  <TableRow key={alloc.id} className="hover:bg-muted/50 transition-colors">
                    <TableCell className="font-medium">{alloc.staff_name}</TableCell>
                    <TableCell>{alloc.chemical_name}</TableCell>
                    <TableCell className="text-right font-semibold">
                      {alloc.current_quantity} <span className="text-xs text-muted-foreground">{alloc.unit}</span>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{alloc.location_name}</TableCell>
                    <TableCell className="text-sm">
                      {new Date(alloc.allocation_date).toLocaleDateString()}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={alloc.status === 'active' ? 'default' : 'secondary'}
                        className={
                          alloc.status === 'active'
                            ? 'bg-green-500/10 text-green-700 border-green-200'
                            : alloc.status === 'depleted'
                              ? 'bg-red-500/10 text-red-700 border-red-200'
                              : 'bg-orange-500/10 text-orange-700 border-orange-200'
                        }
                      >
                        {alloc.status.charAt(0).toUpperCase() + alloc.status.slice(1)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="gap-1"
                        onClick={() => {
                          setViewingHistory(getHistoryForAllocation(alloc.id))
                          setIsHistoryDialogOpen(true)
                        }}
                      >
                        <History className="h-4 w-4" />
                        <span className="sr-only">View history</span>
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </Card>

      {/* Issuance History Dialog */}
      <Dialog open={isHistoryDialogOpen} onOpenChange={setIsHistoryDialogOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <History className="h-5 w-5" />
              Issuance History
            </DialogTitle>
            <DialogDescription>
              Track all chemical issuances and usage for the selected allocation
            </DialogDescription>
          </DialogHeader>

          {viewingHistory && viewingHistory.length > 0 ? (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow>
                    <TableHead className="w-[150px]">Date</TableHead>
                    <TableHead className="w-[150px]">Staff</TableHead>
                    <TableHead className="w-[150px]">Chemical</TableHead>
                    <TableHead className="w-[120px] text-right">Quantity</TableHead>
                    <TableHead className="w-[150px]">From Location</TableHead>
                    <TableHead className="w-[150px]">To Location</TableHead>
                    <TableHead className="flex-1">Purpose</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {viewingHistory.map((hist) => (
                    <TableRow key={hist.id}>
                      <TableCell className="text-sm">
                        {new Date(hist.issuance_date).toLocaleDateString()}
                      </TableCell>
                      <TableCell className="text-sm font-medium">{hist.staff_name}</TableCell>
                      <TableCell className="text-sm">{hist.chemical_name}</TableCell>
                      <TableCell className="text-right font-semibold">
                        {hist.quantity_issued} {hist.unit}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{hist.from_location}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{hist.to_location}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{hist.purpose}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          ) : (
            <div className="flex items-center justify-center h-24 text-muted-foreground">
              No issuance history available
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
