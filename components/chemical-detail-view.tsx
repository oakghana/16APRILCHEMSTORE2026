'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs'
import {
  Eye,
  Beaker,
  Loader2,
  AlertTriangle,
  Info,
  TrendingUp,
  Calendar,
  Package,
  DollarSign,
  Droplet,
} from 'lucide-react'
import { toast } from 'sonner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { cn } from '@/lib/utils'

interface ChemicalDetail {
  id: number
  name: string
  chemical_type?: string
  description?: string
  standard_rate?: number
  unit_price?: number
  measurement_unit?: string
  storage_location?: string
  reorder_level?: number
  shelf_life_months?: number
  created_at?: string
}

interface PreparationRate {
  id: number
  chemical_id: number
  preparation_rate: number
  rate_unit: string
  dilution_ratio?: string
  concentration_percentage?: number
  application_method?: string
  research_notes?: string
  status: string
  created_at: string
  recorded_by?: number
}

interface ChemicalDetailViewProps {
  chemicalId?: number
  open?: boolean
  onOpenChange?: (open: boolean) => void
  showEyeIcon?: boolean
  className?: string
  trigger?: React.ReactNode
}

export function ChemicalDetailView({
  chemicalId,
  open: controlledOpen,
  onOpenChange,
  showEyeIcon = true,
  className,
  trigger,
}: ChemicalDetailViewProps) {
  const supabase = createClient()
  const [isOpen, setIsOpen] = useState(controlledOpen ?? false)
  const [chemical, setChemical] = useState<ChemicalDetail | null>(null)
  const [rates, setRates] = useState<PreparationRate[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [selectedChemicalId, setSelectedChemicalId] = useState(chemicalId)

  const open = controlledOpen ?? isOpen
  const setOpen = onOpenChange ?? setIsOpen

  useEffect(() => {
    if (open && selectedChemicalId) {
      fetchChemicalDetails()
    }
  }, [open, selectedChemicalId])

  const fetchChemicalDetails = async () => {
    if (!selectedChemicalId) return

    try {
      setIsLoading(true)

      // Fetch chemical details
      const { data: chemData, error: chemError } = await supabase
        .from('chemicals')
        .select('*')
        .eq('id', selectedChemicalId)
        .single()

      if (chemError) throw chemError

      setChemical(chemData)

      // Fetch preparation rates history
      const { data: ratesData, error: ratesError } = await supabase
        .from('preparation_rates')
        .select('*')
        .eq('chemical_id', selectedChemicalId)
        .order('created_at', { ascending: false })
        .limit(10)

      if (!ratesError && ratesData) {
        setRates(ratesData)
      }
    } catch (error) {
      console.error('Error fetching chemical details:', error)
      toast.error('Failed to load chemical details')
    } finally {
      setIsLoading(false)
    }
  }

  const handleOpen = (chem?: ChemicalDetail | number) => {
    if (typeof chem === 'number') {
      setSelectedChemicalId(chem)
    } else if (chem) {
      setSelectedChemicalId(chem.id)
    }
    setOpen(true)
  }

  return (
    <>
      {/* Trigger Button */}
      {showEyeIcon && (
        <>
          {trigger ? (
            <div onClick={() => handleOpen()}>
              {trigger}
            </div>
          ) : (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => handleOpen()}
              className={cn('gap-1', className)}
              title="View chemical details"
            >
              <Eye className="h-4 w-4" />
              <span className="hidden sm:inline text-xs">Details</span>
            </Button>
          )}
        </>
      )}

      {/* Dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl max-h-96 overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Beaker className="h-5 w-5 text-blue-600" />
              Chemical Details & Preparation Rates
            </DialogTitle>
            <DialogDescription>
              {chemical?.name || 'Loading...'}
            </DialogDescription>
          </DialogHeader>

          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : chemical ? (
            <Tabs defaultValue="overview" className="w-full">
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="overview">Overview</TabsTrigger>
                <TabsTrigger value="rates">
                  Prep Rates ({rates.length})
                </TabsTrigger>
                <TabsTrigger value="info">Info</TabsTrigger>
              </TabsList>

              {/* Overview Tab */}
              <TabsContent value="overview" className="space-y-4">
                <div className="grid grid-cols-2 gap-4">
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm flex items-center gap-2">
                        <Package className="h-4 w-4" />
                        ID
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="text-lg font-semibold">
                      {chemical.id}
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm flex items-center gap-2">
                        <Droplet className="h-4 w-4" />
                        Type
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="text-lg font-semibold">
                      {chemical.chemical_type || '-'}
                    </CardContent>
                  </Card>

                  {chemical.unit_price && (
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-center gap-2">
                          <DollarSign className="h-4 w-4" />
                          Unit Price
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="text-lg font-semibold">
                        GHC {chemical.unit_price.toFixed(2)}
                      </CardContent>
                    </Card>
                  )}

                  {chemical.measurement_unit && (
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm">Unit</CardTitle>
                      </CardHeader>
                      <CardContent className="text-lg font-semibold">
                        {chemical.measurement_unit}
                      </CardContent>
                    </Card>
                  )}

                  {chemical.shelf_life_months && (
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm">Shelf Life</CardTitle>
                      </CardHeader>
                      <CardContent className="text-lg font-semibold">
                        {chemical.shelf_life_months} months
                      </CardContent>
                    </Card>
                  )}

                  {chemical.reorder_level && (
                    <Card>
                      <CardHeader className="pb-2">
                        <CardTitle className="text-sm flex items-center gap-2">
                          <TrendingUp className="h-4 w-4" />
                          Reorder Level
                        </CardTitle>
                      </CardHeader>
                      <CardContent className="text-lg font-semibold">
                        {chemical.reorder_level}
                      </CardContent>
                    </Card>
                  )}
                </div>

                {chemical.description && (
                  <Card>
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm">Description</CardTitle>
                    </CardHeader>
                    <CardContent className="text-sm text-muted-foreground">
                      {chemical.description}
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              {/* Preparation Rates Tab */}
              <TabsContent value="rates" className="space-y-3">
                {rates.length > 0 ? (
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead className="text-xs">Rate</TableHead>
                        <TableHead className="text-xs">Unit</TableHead>
                        <TableHead className="text-xs">Dilution</TableHead>
                        <TableHead className="text-xs">Concentration</TableHead>
                        <TableHead className="text-xs">Method</TableHead>
                        <TableHead className="text-xs">Date</TableHead>
                        <TableHead className="text-xs">Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rates.map((rate) => (
                        <TableRow key={rate.id}>
                          <TableCell className="text-xs font-medium">
                            {rate.preparation_rate}
                          </TableCell>
                          <TableCell className="text-xs">
                            {rate.rate_unit}
                          </TableCell>
                          <TableCell className="text-xs">
                            {rate.dilution_ratio || '-'}
                          </TableCell>
                          <TableCell className="text-xs">
                            {rate.concentration_percentage ? `${rate.concentration_percentage}%` : '-'}
                          </TableCell>
                          <TableCell className="text-xs">
                            <Badge variant="outline" className="text-xs">
                              {rate.application_method || 'N/A'}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-xs">
                            {new Date(rate.created_at).toLocaleDateString()}
                          </TableCell>
                          <TableCell className="text-xs">
                            <Badge
                              variant={rate.status === 'confirmed' ? 'default' : 'secondary'}
                              className="text-xs"
                            >
                              {rate.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                ) : (
                  <Alert>
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>
                      No preparation rates recorded for this chemical yet.
                    </AlertDescription>
                  </Alert>
                )}

                {rates.length > 0 && rates[0].research_notes && (
                  <Card className="bg-blue-50 border-blue-200">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm flex items-center gap-2">
                        <Info className="h-4 w-4" />
                        Latest Research Notes
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="text-sm text-muted-foreground">
                      {rates[0].research_notes}
                    </CardContent>
                  </Card>
                )}
              </TabsContent>

              {/* Additional Info Tab */}
              <TabsContent value="info" className="space-y-3">
                <div className="space-y-2 text-sm">
                  {chemical.storage_location && (
                    <div className="flex justify-between p-2 bg-muted rounded">
                      <span className="text-muted-foreground">Storage Location:</span>
                      <span className="font-medium">{chemical.storage_location}</span>
                    </div>
                  )}

                  {chemical.standard_rate && (
                    <div className="flex justify-between p-2 bg-muted rounded">
                      <span className="text-muted-foreground">Standard Rate:</span>
                      <span className="font-medium">{chemical.standard_rate}</span>
                    </div>
                  )}

                  {chemical.created_at && (
                    <div className="flex justify-between p-2 bg-muted rounded">
                      <span className="text-muted-foreground">Created:</span>
                      <span className="font-medium">
                        {new Date(chemical.created_at).toLocaleDateString()}
                      </span>
                    </div>
                  )}

                  {rates.length > 0 && (
                    <div className="flex justify-between p-2 bg-muted rounded">
                      <span className="text-muted-foreground">Last Rate Update:</span>
                      <span className="font-medium">
                        {new Date(rates[0].created_at).toLocaleDateString()}
                      </span>
                    </div>
                  )}
                </div>
              </TabsContent>
            </Tabs>
          ) : (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertDescription>
                Unable to load chemical details. Please try again.
              </AlertDescription>
            </Alert>
          )}
        </DialogContent>
      </Dialog>
    </>
  )
}
