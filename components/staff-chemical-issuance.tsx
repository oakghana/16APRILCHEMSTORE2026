"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Package, Calendar, AlertTriangle, Plus } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { usePermissions } from "@/lib/permissions"
import { toast } from "sonner"

interface AssignedChemical {
  id: number
  chemical_id: number
  user_id: number
  assigned_date: string
  active: boolean
  chemical_name: string
  measurement_unit: string
  safety_notes: string
  current_stock: number
  quantity_assigned: number
  quantity_used: number
  quantity_remaining: number
  assignment_date: string
}

interface IssuanceRequest {
  chemical_id: number
  quantity_requested: number
  purpose: string
  area_to_treat: number
  expected_volume: number
}

export function StaffChemicalIssuance() {
  const { user } = usePermissions()
  const [assignedChemicals, setAssignedChemicals] = useState<AssignedChemical[]>([])
  const [loading, setLoading] = useState(true)
  const [showRequestDialog, setShowRequestDialog] = useState(false)
  const [selectedChemical, setSelectedChemical] = useState<AssignedChemical | null>(null)
  const [requestForm, setRequestForm] = useState<IssuanceRequest>({
    chemical_id: 0,
    quantity_requested: 0,
    purpose: "",
    area_to_treat: 0,
    expected_volume: 0,
  })

  useEffect(() => {
    if (user) {
      loadAssignedChemicals()
    }
  }, [user])

  const loadAssignedChemicals = async () => {
    if (!user) return

    try {
      setLoading(true)
      const supabase = createClient()

      // Fetch chemical assignments for the current user
      const { data: assignments, error: assignmentsError } = await supabase
        .from("chemical_assignments")
        .select("*")
        .eq("user_id", user.id)
        .eq("active", true)

      if (assignmentsError) {
        console.error("Error loading assignments:", assignmentsError)
        toast.error("Failed to load assigned chemicals.", {
          position: "bottom-left",
        })
        return
      }

      if (!assignments || assignments.length === 0) {
        setAssignedChemicals([])
        return
      }

      // Get chemical IDs
      const chemicalIds = assignments.map((a) => a.chemical_id)

      // Fetch chemical details
      const { data: chemicals, error: chemicalsError } = await supabase
        .from("chemicals")
        .select("*")
        .in("id", chemicalIds)
        .eq("active", true)

      if (chemicalsError) {
        console.error("Error loading chemicals:", chemicalsError)
        return
      }

      // Fetch stock levels for user's location
      const { data: stockData, error: stockError } = await supabase
        .from("chemical_stock")
        .select("*")
        .in("chemical_id", chemicalIds)
        .eq("location_id", user.location_id)

      if (stockError) {
        console.error("Error loading stock:", stockError)
      }

      // Fetch usage data to calculate used quantities
      const { data: usageData, error: usageError } = await supabase
        .from("chemical_usage")
        .select("*")
        .eq("staff_id", user.id)

      if (usageError) {
        console.error("Error loading usage:", usageError)
      }

      // Create lookup maps
      const chemicalMap = new Map()
      chemicals?.forEach((chemical) => {
        chemicalMap.set(chemical.id, chemical)
      })

      const stockMap = new Map()
      stockData?.forEach((stock) => {
        stockMap.set(stock.chemical_id, stock)
      })

      // Calculate usage per chemical
      const usageMap = new Map()
      usageData?.forEach((usage) => {
        const currentUsage = usageMap.get(usage.issuance_id) || 0
        usageMap.set(usage.issuance_id, currentUsage + (usage.volume_used || 0))
      })

      // Combine data
      const enrichedAssignments = assignments.map((assignment) => {
        const chemical = chemicalMap.get(assignment.chemical_id)
        const stock = stockMap.get(assignment.chemical_id)
        const quantityAssigned = 100 // Default assignment quantity
        const quantityUsed = Array.from(usageMap.values()).reduce((sum, usage) => sum + usage, 0) || 0

        return {
          ...assignment,
          chemical_name: chemical?.name || "Unknown Chemical",
          measurement_unit: chemical?.measurement_unit || "Units",
          safety_notes: chemical?.safety_notes || "",
          current_stock: stock?.current_stock || 0,
          quantity_assigned: quantityAssigned,
          quantity_used: quantityUsed,
          quantity_remaining: quantityAssigned - quantityUsed,
          assignment_date: assignment.assigned_date,
        }
      })

      setAssignedChemicals(enrichedAssignments)
    } catch (error) {
      console.error("Error loading assigned chemicals:", error)
      toast.error("Failed to load assigned chemicals.", {
        position: "bottom-left",
      })
    } finally {
      setLoading(false)
    }
  }

  const handleRequestIssuance = (chemical: AssignedChemical) => {
    setSelectedChemical(chemical)
    setRequestForm({
      chemical_id: chemical.chemical_id,
      quantity_requested: 0,
      purpose: "",
      area_to_treat: 0,
      expected_volume: 0,
    })
    setShowRequestDialog(true)
  }

  const handleSubmitRequest = async () => {
    if (!selectedChemical || !user) return

    try {
      const supabase = createClient()

      // Create issuance request
      const { data: issuanceData, error } = await supabase.from("chemical_issuances").insert([
        {
          chemical_id: requestForm.chemical_id,
          issued_to: user.id,
          issued_by: user.id, // Staff requesting from themselves
          from_location_id: user.location_id,
          to_location_id: user.location_id,
          number_of_units: requestForm.quantity_requested,
          purpose: requestForm.purpose,
          volume_area: `${requestForm.area_to_treat} hectares`,
          issuance_date: new Date().toISOString().split("T")[0],
          requisition_number: `REQ-${Date.now()}`,
          unit_type: selectedChemical.measurement_unit,
          total_volume: requestForm.expected_volume,
          notes: `Staff request for ${requestForm.area_to_treat} hectares treatment`,
          authorization_status: 'pending', // Set to pending for approval
        },
      ])
      .select()

      if (error) {
        console.error("Error submitting request:", error)
        toast.error("Failed to submit issuance request.", {
          position: "bottom-left",
        })
        return
      }

      // Deduct stock after issuance is created
      if (issuanceData && issuanceData.length > 0) {
        const issuanceId = issuanceData[0].id
        try {
          const stockUpdateRes = await fetch('/api/stock/deduct', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              transactionType: 'issuance',
              location_id: user.location_id,
              chemical_id: requestForm.chemical_id,
              quantity_change: -requestForm.quantity_requested, // Negative for deduction
              reference_id: `issuance-${issuanceId}`,
              reference_type: 'issuance',
              approval_required: true, // Requires authorization
              approval_status: 'pending',
              remarks: `Staff issuance for ${requestForm.area_to_treat} hectares`
            })
          })
          
          const stockUpdateData = await stockUpdateRes.json()
          console.log('[v0] Stock update response:', stockUpdateData)
          
          if (!stockUpdateRes.ok) {
            console.warn('[v0] Stock deduction initiated (pending approval):', stockUpdateData.message)
          }
        } catch (stockErr) {
          console.warn('[v0] Could not update stock:', stockErr)
          // Don't fail the issuance if stock update fails
        }
      }

      toast.success("Issuance request submitted successfully.", {
        position: "bottom-left",
      })

      setShowRequestDialog(false)
      setSelectedChemical(null)
      loadAssignedChemicals()
    } catch (error) {
      console.error("Error submitting request:", error)
      toast.error("Failed to submit issuance request.", {
        position: "bottom-left",
      })
    }
  }

  if (loading) {
    return (
      <Card>
        <CardContent className="p-6">
          <div className="flex items-center justify-center">
            <div className="text-muted-foreground">Loading assigned chemicals...</div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <Card className="backdrop-blur-sm bg-background/95 border-border/50">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <Package className="h-5 w-5 text-primary" />
                My Assigned Chemicals
                <Badge variant="outline" className="ml-2 text-xs">
                  {assignedChemicals.length} Assigned
                </Badge>
              </CardTitle>
              <CardDescription>View chemicals assigned to you for management and request issuances</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {assignedChemicals.length === 0 ? (
            <div className="text-center py-8">
              <Package className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium mb-2">No chemicals assigned</h3>
              <p className="text-muted-foreground mb-4">
                You don't have any chemicals assigned to you yet. Contact your supervisor for chemical assignments.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Chemical Name</TableHead>
                    <TableHead>Assignment Date</TableHead>
                    <TableHead>Qty Assigned</TableHead>
                    <TableHead>Qty Used</TableHead>
                    <TableHead>Qty Remaining</TableHead>
                    <TableHead>Current Stock</TableHead>
                    <TableHead>Unit</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assignedChemicals.map((chemical) => (
                    <TableRow key={chemical.id}>
                      <TableCell className="font-medium">
                        <div className="flex items-center gap-2">
                          {chemical.chemical_name}
                          {chemical.safety_notes && (
                            <AlertTriangle className="h-3 w-3 text-warning" title={chemical.safety_notes} />
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Calendar className="h-3 w-3 text-muted-foreground" />
                          {new Date(chemical.assignment_date).toLocaleDateString()}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="secondary">{chemical.quantity_assigned}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={chemical.quantity_used > 0 ? "default" : "outline"}>
                          {chemical.quantity_used}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={chemical.quantity_remaining > 0 ? "default" : "destructive"}>
                          {chemical.quantity_remaining}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant={chemical.current_stock > 0 ? "default" : "destructive"}>
                          {chemical.current_stock}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">{chemical.measurement_unit}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => handleRequestIssuance(chemical)}
                          disabled={chemical.current_stock === 0 || chemical.quantity_remaining === 0}
                        >
                          <Plus className="h-4 w-4" />
                          Request
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Request Issuance Dialog */}
      <Dialog open={showRequestDialog} onOpenChange={setShowRequestDialog}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Request Chemical Issuance</DialogTitle>
            <DialogDescription>Request issuance for {selectedChemical?.chemical_name}</DialogDescription>
          </DialogHeader>
          {selectedChemical && (
            <div className="grid gap-4 py-4">
              <div className="grid gap-2">
                <Label className="font-medium">Chemical Information</Label>
                <div className="p-3 bg-muted rounded-lg">
                  <div className="flex justify-between items-center mb-2">
                    <span className="font-medium">{selectedChemical.chemical_name}</span>
                    <Badge variant="outline">{selectedChemical.measurement_unit}</Badge>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-sm text-muted-foreground">
                    <div>Available: {selectedChemical.current_stock}</div>
                    <div>Assigned: {selectedChemical.quantity_assigned}</div>
                    <div>Remaining: {selectedChemical.quantity_remaining}</div>
                  </div>
                </div>
              </div>

              <div className="grid gap-2">
                <Label htmlFor="quantity">Quantity Requested</Label>
                <Input
                  id="quantity"
                  type="number"
                  value={requestForm.quantity_requested}
                  onChange={(e) =>
                    setRequestForm({ ...requestForm, quantity_requested: Number.parseInt(e.target.value) || 0 })
                  }
                  placeholder="Enter quantity needed"
                  max={Math.min(selectedChemical.current_stock, selectedChemical.quantity_remaining)}
                />
              </div>

              <div className="grid gap-2">
                <Label htmlFor="purpose">Purpose</Label>
                <Select
                  value={requestForm.purpose}
                  onValueChange={(value) => setRequestForm({ ...requestForm, purpose: value })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select purpose" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Pest Control">Pest Control</SelectItem>
                    <SelectItem value="Disease Management">Disease Management</SelectItem>
                    <SelectItem value="Weed Control">Weed Control</SelectItem>
                    <SelectItem value="Soil Treatment">Soil Treatment</SelectItem>
                    <SelectItem value="Crop Protection">Crop Protection</SelectItem>
                    <SelectItem value="Quality Testing">Quality Testing</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="grid gap-2">
                  <Label htmlFor="area">Area to Treat (hectares)</Label>
                  <Input
                    id="area"
                    type="number"
                    step="0.1"
                    value={requestForm.area_to_treat}
                    onChange={(e) =>
                      setRequestForm({ ...requestForm, area_to_treat: Number.parseFloat(e.target.value) || 0 })
                    }
                    placeholder="0.0"
                  />
                </div>
                <div className="grid gap-2">
                  <Label htmlFor="volume">Expected Volume</Label>
                  <Input
                    id="volume"
                    type="number"
                    step="0.1"
                    value={requestForm.expected_volume}
                    onChange={(e) =>
                      setRequestForm({ ...requestForm, expected_volume: Number.parseFloat(e.target.value) || 0 })
                    }
                    placeholder="0.0"
                  />
                </div>
              </div>

              {selectedChemical.safety_notes && (
                <div className="grid gap-2">
                  <Label className="font-medium text-warning">Safety Notes</Label>
                  <div className="p-3 bg-warning/10 border border-warning/20 rounded-lg">
                    <div className="flex items-start gap-2">
                      <AlertTriangle className="h-4 w-4 text-warning mt-0.5" />
                      <p className="text-sm text-warning-foreground">{selectedChemical.safety_notes}</p>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setShowRequestDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleSubmitRequest} disabled={!requestForm.quantity_requested || !requestForm.purpose}>
              Submit Request
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
