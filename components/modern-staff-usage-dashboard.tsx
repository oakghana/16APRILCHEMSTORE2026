'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  BarChart,
  Bar,
} from 'recharts'
import {
  Minus,
  Plus,
  TrendingDown,
  TrendingUp,
  Calendar,
  User,
  Beaker,
} from 'lucide-react'

interface UsageRecord {
  id: string
  staff_name: string
  chemical_name: string
  quantity_used: number
  unit: string
  date: string
  reason: string
}

interface AllocationStats {
  staff_name: string
  chemical_name: string
  allocated: number
  used: number
  remaining: number
  unit: string
  usage_trend: { date: string; used: number }[]
}

export function ModernStaffUsageDashboard() {
  const [allocations, setAllocations] = useState<AllocationStats[]>([])
  const [usageRecords, setUsageRecords] = useState<UsageRecord[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedAllocation, setSelectedAllocation] = useState<AllocationStats | null>(null)
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [usageQuantity, setUsageQuantity] = useState<string>('')
  const [usageReason, setUsageReason] = useState<string>('testing')
  const { toast } = useToast()
  const supabase = createClient()

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    try {
      // Fetch chemical assignments
      const { data: assignments, error: assignError } = await supabase
        .from('chemical_assignments')
        .select('id, user_id, chemical_id, assigned_date, used, created_at')
        .eq('active', true)

      if (assignError) throw assignError

      // Fetch chemicals
      const { data: chemicals, error: chemError } = await supabase
        .from('chemicals')
        .select('id, name, measurement_unit')

      if (chemError) throw chemError

      // Fetch users
      const { data: users, error: userError } = await supabase
        .from('qcc_users')
        .select('id, full_name')

      if (userError) throw userError

      // Fetch chemical usage records
      const { data: usageData, error: usageError } = await supabase
        .from('chemical_usage')
        .select('id, staff_id, issuance_id, quantity_used, usage_date, notes')
        .order('usage_date', { ascending: false })
        .limit(100)

      if (usageError) throw usageError

      // Build lookup maps
      const chemicalMap = chemicals?.reduce(
        (acc: any, c: any) => ({ ...acc, [c.id]: c }),
        {}
      ) || {}
      const userMap = users?.reduce(
        (acc: any, u: any) => ({ ...acc, [u.id]: u }),
        {}
      ) || {}

      // Format usage records
      const formattedUsage: UsageRecord[] = (usageData || []).map((item: any) => ({
        id: item.id,
        staff_name: userMap[item.staff_id]?.full_name || 'Unknown',
        chemical_name: 'Chemical',
        quantity_used: item.quantity_used,
        unit: 'units',
        date: item.usage_date,
        reason: item.notes || 'General usage',
      }))

      setUsageRecords(formattedUsage)

      // Format allocation stats
      const formattedAllocations: AllocationStats[] = (assignments || []).map((item: any) => {
        const chemical = chemicalMap[item.chemical_id]
        const user = userMap[item.user_id]

        return {
          staff_name: user?.full_name || 'Unknown',
          chemical_name: chemical?.name || 'Unknown',
          allocated: 1,
          used: item.used ? 1 : 0,
          remaining: item.used ? 0 : 1,
          unit: chemical?.measurement_unit || 'units',
          usage_trend: [
            { date: new Date().toLocaleDateString(), used: item.used ? 1 : 0 },
          ],
        }
      })

      setAllocations(formattedAllocations)
      const stats = allocData?.map((item: any) => ({
        staff_name: item.qcc_users?.full_name || 'Unknown',
        chemical_name: item.qcc_chemicals?.name || 'Unknown',
        allocated: item.allocated_quantity,
        used: item.allocated_quantity - item.current_quantity,
        remaining: item.current_quantity,
        unit: item.qcc_chemicals?.unit || 'units',
        usage_trend: generateTrend(
          item.allocated_quantity - item.current_quantity,
          item.allocated_quantity
        ),
      })) || []

      setAllocations(stats)

      // Load recent usage records
      const { data: usageData, error: usageError } = await supabase
        .from('chemical_usage_log')
        .select('*')
        .order('date', { ascending: false })
        .limit(20)

      if (!usageError && usageData) {
        const formatted = usageData.map((item: any) => ({
          id: item.id,
          staff_name: item.staff_name,
          chemical_name: item.chemical_name,
          quantity_used: item.quantity_used,
          unit: item.unit,
          date: item.date,
          reason: item.reason,
        }))
        setUsageRecords(formatted)
      }
    } catch (error) {
      console.error('Error loading data:', error)
      toast({
        title: 'Error',
        description: 'Failed to load usage data',
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  const generateTrend = (used: number, allocated: number) => {
    const dates = []
    for (let i = 6; i >= 0; i--) {
      const date = new Date()
      date.setDate(date.getDate() - i)
      dates.push({
        date: date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        used: Math.round((used / allocated) * 100 * (Math.random() * 0.8 + 0.2)),
      })
    }
    return dates
  }

  const handleRecordUsage = async () => {
    if (!selectedAllocation || !usageQuantity) {
      toast({
        title: 'Error',
        description: 'Please select allocation and enter quantity',
        variant: 'destructive',
      })
      return
    }

    try {
      // Record usage in chemical_usage table
      const { error: usageError } = await supabase
        .from('chemical_usage')
        .insert([
          {
            staff_id: user?.id,
            quantity_used: parseFloat(usageQuantity),
            usage_date: new Date().toISOString().split('T')[0],
            notes: usageReason,
          },
        ])

      if (usageError) throw usageError

      // Mark assignment as used
      const { error: updateError } = await supabase
        .from('chemical_assignments')
        .update({
          used: true,
          used_at: new Date().toISOString(),
        })
        .eq('id', selectedAllocation?.id)

      if (updateError) throw updateError

      toast({
        title: 'Success',
        description: `${usageQuantity} ${selectedAllocation.unit} of ${selectedAllocation.chemical_name} recorded`,
      })

      setIsDialogOpen(false)
      setUsageQuantity('')
      setSelectedAllocation(null)
      loadData()
    } catch (error) {
      console.error('[v0] Error recording usage:', error)
      toast({
        title: 'Error',
        description: 'Failed to record usage',
        variant: 'destructive',
      })
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-96">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto mb-4"></div>
          <p className="text-muted-foreground">Loading usage data...</p>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Usage Dashboard</h2>
          <p className="text-sm text-muted-foreground mt-1">
            Track and record chemical usage across your facility
          </p>
        </div>
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="w-4 h-4" />
              Record Usage
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Record Chemical Usage</DialogTitle>
              <DialogDescription>
                Log the amount of chemical used
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-4">
              <div>
                <Label htmlFor="allocation">Select Allocation</Label>
                <Select onValueChange={(value) => {
                  const selected = allocations.find(
                    (a) => `${a.staff_name}-${a.chemical_name}` === value
                  )
                  setSelectedAllocation(selected || null)
                }}>
                  <SelectTrigger>
                    <SelectValue placeholder="Choose allocation..." />
                  </SelectTrigger>
                  <SelectContent>
                    {allocations.map((alloc) => (
                      <SelectItem
                        key={`${alloc.staff_name}-${alloc.chemical_name}`}
                        value={`${alloc.staff_name}-${alloc.chemical_name}`}
                      >
                        {alloc.staff_name} - {alloc.chemical_name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {selectedAllocation && (
                <>
                  <div>
                    <Label>Available: {selectedAllocation.remaining} {selectedAllocation.unit}</Label>
                  </div>
                  <div>
                    <Label htmlFor="quantity">Quantity Used</Label>
                    <Input
                      id="quantity"
                      type="number"
                      placeholder="Enter quantity"
                      value={usageQuantity}
                      onChange={(e) => setUsageQuantity(e.target.value)}
                      max={selectedAllocation.remaining}
                    />
                  </div>
                  <div>
                    <Label htmlFor="reason">Reason</Label>
                    <Select value={usageReason} onValueChange={setUsageReason}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="testing">Testing</SelectItem>
                        <SelectItem value="analysis">Analysis</SelectItem>
                        <SelectItem value="calibration">Calibration</SelectItem>
                        <SelectItem value="experiment">Experiment</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                </>
              )}

              <Button
                onClick={handleRecordUsage}
                className="w-full"
                disabled={!selectedAllocation || !usageQuantity}
              >
                Record Usage
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>

      {/* Usage Trends */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {allocations.slice(0, 2).map((alloc, idx) => (
          <Card key={idx} className="lg:col-span-1">
            <CardHeader>
              <CardTitle className="text-lg">{alloc.chemical_name}</CardTitle>
              <CardDescription>{alloc.staff_name}</CardDescription>
            </CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={alloc.usage_trend}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis />
                  <Tooltip />
                  <Line
                    type="monotone"
                    dataKey="used"
                    stroke="#3b82f6"
                    strokeWidth={2}
                    dot={{ fill: '#3b82f6', r: 4 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Quick Stats */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <QuickStatCard
          title="Total Allocations"
          value={allocations.length}
          icon={<Beaker className="w-5 h-5" />}
        />
        <QuickStatCard
          title="Active Usage"
          value={allocations.filter((a) => a.remaining > 0).length}
          icon={<TrendingDown className="w-5 h-5" />}
        />
        <QuickStatCard
          title="Recent Records"
          value={usageRecords.length}
          icon={<Calendar className="w-5 h-5" />}
        />
        <QuickStatCard
          title="Avg. Consumption"
          value={`${Math.round(
            allocations.reduce((sum, a) => sum + a.used, 0) /
              (allocations.length || 1)
          )}%`}
          icon={<TrendingUp className="w-5 h-5" />}
        />
      </div>

      {/* Recent Usage Records */}
      <Card>
        <CardHeader>
          <CardTitle>Recent Usage Records</CardTitle>
          <CardDescription>Last 20 recorded usages</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-2 max-h-96 overflow-y-auto">
            {usageRecords.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">
                No usage records yet
              </p>
            ) : (
              usageRecords.map((record) => (
                <div
                  key={record.id}
                  className="flex items-center justify-between p-3 rounded-lg border"
                >
                  <div className="flex-1">
                    <p className="font-medium text-sm">{record.chemical_name}</p>
                    <p className="text-xs text-muted-foreground">
                      {record.staff_name} · {record.reason}
                    </p>
                  </div>
                  <div className="text-right">
                    <Badge variant="secondary">
                      -{record.quantity_used} {record.unit}
                    </Badge>
                    <p className="text-xs text-muted-foreground mt-1">
                      {new Date(record.date).toLocaleDateString()}
                    </p>
                  </div>
                </div>
              ))
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

function QuickStatCard({
  title,
  value,
  icon,
}: {
  title: string
  value: number | string
  icon: React.ReactNode
}) {
  return (
    <Card>
      <CardContent className="pt-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm text-muted-foreground">{title}</p>
            <p className="text-2xl font-bold mt-1">{value}</p>
          </div>
          <div className="text-muted-foreground opacity-50">{icon}</div>
        </div>
      </CardContent>
    </Card>
  )
}
