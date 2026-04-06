'use client'

import { useState, useEffect } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { RotateCw, Search } from 'lucide-react'
import { toast } from 'sonner'

interface AllocationRecord {
  id: string
  staffName: string
  chemical: string
  quantity: string
  location: string
  allocationDate: string
  status: 'Active' | 'Inactive' | 'Completed'
}

interface ChemicalAllocationsTableProps {
  data?: AllocationRecord[]
  isLoading?: boolean
  onRefresh?: () => Promise<void>
}

export function ChemicalAllocationsTable({ data = [], isLoading = false, onRefresh }: ChemicalAllocationsTableProps) {
  const [searchTerm, setSearchTerm] = useState('')
  const [filterLocation, setFilterLocation] = useState('all')
  const [filterChemical, setFilterChemical] = useState('all')
  const [filterStatus, setFilterStatus] = useState('all')
  const [isRefreshing, setIsRefreshing] = useState(false)

  // Filter data based on search and filters
  const filteredData = data.filter((record) => {
    const matchesSearch =
      record.staffName.toLowerCase().includes(searchTerm.toLowerCase()) ||
      record.chemical.toLowerCase().includes(searchTerm.toLowerCase()) ||
      record.location.toLowerCase().includes(searchTerm.toLowerCase())

    const matchesLocation = filterLocation === 'all' || record.location.toLowerCase().includes(filterLocation.toLowerCase())
    const matchesChemical = filterChemical === 'all' || record.chemical.toLowerCase().includes(filterChemical.toLowerCase())
    const matchesStatus = filterStatus === 'all' || record.status === filterStatus

    return matchesSearch && matchesLocation && matchesChemical && matchesStatus
  })

  const handleRefresh = async () => {
    if (!onRefresh) return

    setIsRefreshing(true)
    try {
      await onRefresh()
      toast.success('Data refreshed')
    } catch (error) {
      console.error('[v0] Refresh error:', error)
      toast.error('Failed to refresh data')
    } finally {
      setIsRefreshing(false)
    }
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Active':
        return <Badge className="bg-green-100 text-green-900 hover:bg-green-200">Active</Badge>
      case 'Inactive':
        return <Badge variant="outline">Inactive</Badge>
      case 'Completed':
        return <Badge className="bg-blue-100 text-blue-900 hover:bg-blue-200">Completed</Badge>
      default:
        return <Badge>{status}</Badge>
    }
  }

  const uniqueLocations = [...new Set(data.map((r) => r.location))].sort()
  const uniqueChemicals = [...new Set(data.map((r) => r.chemical))].sort()

  return (
    <Card className="border-0 shadow-sm">
      <CardHeader className="border-b space-y-4">
        <div className="flex items-start justify-between">
          <div>
            <CardTitle className="text-2xl">Chemical Allocations</CardTitle>
            <CardDescription>Track staff chemical allocations and usage history by location and chemical</CardDescription>
          </div>
          <Button
            variant="ghost"
            size="sm"
            onClick={handleRefresh}
            disabled={isRefreshing}
            className="gap-2"
          >
            <RotateCw className={`h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
        </div>

        {/* Search Bar */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by staff name, chemical, or location..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-10"
          />
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="text-sm font-medium mb-2 block">Filter by Location</label>
            <Select value={filterLocation} onValueChange={setFilterLocation}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Locations</SelectItem>
                {uniqueLocations.map((location) => (
                  <SelectItem key={location} value={location}>
                    {location}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="text-sm font-medium mb-2 block">Filter by Chemical</label>
            <Select value={filterChemical} onValueChange={setFilterChemical}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Chemicals</SelectItem>
                {uniqueChemicals.map((chemical) => (
                  <SelectItem key={chemical} value={chemical}>
                    {chemical}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <label className="text-sm font-medium mb-2 block">Filter by Status</label>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="Active">Active</SelectItem>
                <SelectItem value="Inactive">Inactive</SelectItem>
                <SelectItem value="Completed">Completed</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {isLoading ? (
          <div className="py-8 text-center text-muted-foreground">Loading allocations...</div>
        ) : filteredData.length === 0 ? (
          <div className="py-8 text-center text-muted-foreground">
            {data.length === 0 ? 'No allocations found' : 'No allocations match your filters'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-b bg-gray-50/50 hover:bg-gray-50/50">
                  <TableHead className="font-semibold text-gray-900">Staff Member</TableHead>
                  <TableHead className="font-semibold text-gray-900">Chemical</TableHead>
                  <TableHead className="font-semibold text-gray-900">Quantity</TableHead>
                  <TableHead className="font-semibold text-gray-900">Location</TableHead>
                  <TableHead className="font-semibold text-gray-900">Allocation Date</TableHead>
                  <TableHead className="text-center font-semibold text-gray-900">Status</TableHead>
                  <TableHead className="text-center font-semibold text-gray-900">Actions</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {filteredData.map((record) => (
                  <TableRow key={record.id} className="border-b last:border-0 hover:bg-gray-50">
                    <TableCell className="font-medium text-gray-900">{record.staffName}</TableCell>
                    <TableCell className="text-gray-600">{record.chemical}</TableCell>
                    <TableCell className="font-semibold text-gray-900">{record.quantity}</TableCell>
                    <TableCell className="text-gray-600">{record.location}</TableCell>
                    <TableCell className="text-gray-600">{record.allocationDate}</TableCell>
                    <TableCell className="text-center">{getStatusBadge(record.status)}</TableCell>
                    <TableCell className="text-center">
                      <Button variant="ghost" size="sm" className="text-gray-500 hover:text-gray-900">
                        <RotateCw className="h-4 w-4" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {filteredData.length > 0 && (
          <div className="border-t bg-gray-50/50 px-6 py-3 text-xs text-muted-foreground">
            Showing {filteredData.length} of {data.length} allocations
          </div>
        )}
      </CardContent>
    </Card>
  )
}
