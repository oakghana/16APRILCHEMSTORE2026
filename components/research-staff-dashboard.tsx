"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { useToast } from "@/hooks/use-toast"
import { 
  FlaskConical, 
  ClipboardCheck, 
  FileText, 
  Plus, 
  CheckCircle2,
  Loader2,
  Beaker
} from "lucide-react"

interface User {
  id: number
  full_name: string
  email: string
  user_roles: { name: string }
}

interface Inspection {
  id: string
  request_number: string
  scheduled_date: string
  status: string
  location: { name: string }
  chemicals_inspected?: any[]
}

interface PreparationRate {
  id: number
  inspection_id: string
  batch_number: string
  chemical_name: string
  preparation_rate: number
  rate_unit: string
  concentration_percentage: number
  dilution_ratio: string
  recommended_volume_per_hectare: number
  application_method: string
  research_staff_name: string
  storekeeper_name: string
  consultation_date: string
  storekeeper_confirmation: boolean
  status: string
  remarks: string
  research_notes: string
}

interface Chemical {
  id: number
  name: string
  chemical_type: string
}

interface ResearchStaffDashboardProps {
  user: User
}

export function ResearchStaffDashboard({ user }: ResearchStaffDashboardProps) {
  const [activeTab, setActiveTab] = useState("batch-inspection")
  const [inspections, setInspections] = useState<Inspection[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [selectedInspection, setSelectedInspection] = useState<Inspection | null>(null)
  const [showRateDialog, setShowRateDialog] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const { toast } = useToast()
  const supabase = createClient()

  // Form state for batch inspection with chemical rate
  const [inspectionForm, setInspectionForm] = useState({
    chemical_id: "",
    batch_number: "",
    chemical_rate: "",
    rate_unit: "g/L",
    preparation_method: "",
    usage_notes: "",
    safety_notes: "",
    concentration_percentage: "",
    dilution_ratio: "",
    recommended_volume_per_hectare: "",
    application_method: "",
  })

  // Stats state removed - no longer needed with single tab view

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    setLoading(true)
    try {
      await loadInspections()
    } catch (error) {
      console.error("[v0] Error loading inspection data:", error)
      toast({
        title: "Error",
        description: "Failed to load batch inspection data",
        variant: "destructive"
      })
    } finally {
      setLoading(false)
    }
  }

  const loadInspections = async () => {
    console.log("[v0] Loading batch inspections for research staff")
    // Get batch inspections that need research approval
    const { data, error } = await supabase
      .from("inspection_batches")
      .select(`
        id,
        batch_number,
        chemical_id,
        chemicals(id, name),
        inspection_status,
        scheduled_date,
        research_approval_status
      `)
      .eq("research_approval_status", "pending")
      .order("scheduled_date", { ascending: true })

    if (error) {
      console.error("[v0] Error loading inspections:", error)
      throw error
    }

    console.log("[v0] Loaded", data?.length || 0, "pending batch inspections")
    setInspections(data || [])
  }

  const handleBatchInspectionSubmit = async () => {
    if (!selectedInspection || !inspectionForm.chemical_rate) {
      console.error("[v0] Validation error - missing required fields")
      toast({
        title: "Validation Error",
        description: "Please fill in all required fields, especially the chemical rate",
        variant: "destructive"
      })
      return
    }

    setSubmitting(true)
    try {
      console.log("[v0] Submitting batch inspection with chemical rate:", inspectionForm.chemical_rate)
      
      // Update inspection_batches with research approval and chemical rate
      const { error } = await supabase
        .from("inspection_batches")
        .update({
          research_approval_status: "approved",
          research_approved_by: user?.id,
          research_approved_at: new Date().toISOString(),
          chemical_rate: parseFloat(inspectionForm.chemical_rate),
          rate_unit: inspectionForm.rate_unit,
          preparation_method: inspectionForm.preparation_method,
          usage_notes: inspectionForm.usage_notes,
          safety_notes: inspectionForm.safety_notes,
          concentration_percentage: inspectionForm.concentration_percentage ? parseFloat(inspectionForm.concentration_percentage) : null,
          dilution_ratio: inspectionForm.dilution_ratio,
          recommended_volume_per_hectare: inspectionForm.recommended_volume_per_hectare ? parseFloat(inspectionForm.recommended_volume_per_hectare) : null,
          application_method: inspectionForm.application_method,
        })
        .eq("id", selectedInspection.id)

      if (error) {
        console.error("[v0] Batch inspection update error:", error)
        throw error
      }

      console.log("[v0] Batch inspection submitted successfully")
      toast({
        title: "Success",
        description: `Batch inspection approved with chemical rate ${inspectionForm.chemical_rate} ${inspectionForm.rate_unit}`,
        variant: "default"
      })

      // Reset form and close dialog
      setShowRateDialog(false)
      resetForm()
      
      // Reload inspections
      await loadInspections()
    } catch (error) {
      console.error("[v0] Error submitting batch inspection:", error)
      toast({
        title: "Error",
        description: "Failed to submit batch inspection",
        variant: "destructive"
      })
    } finally {
      setSubmitting(false)
    }
  }

  const resetForm = () => {
    setInspectionForm({
      chemical_id: "",
      batch_number: "",
      chemical_rate: "",
      rate_unit: "g/L",
      preparation_method: "",
      usage_notes: "",
      safety_notes: "",
      concentration_percentage: "",
      dilution_ratio: "",
      recommended_volume_per_hectare: "",
      application_method: "",
    })
    setSelectedInspection(null)
  }
        })
      }

      toast({
        title: "Success",
        description: "Preparation rate submitted successfully"
      })

      setShowRateDialog(false)
      resetForm()
      loadData()
    } catch (error) {
      console.error("Error submitting rate:", error)
      toast({
        title: "Error",
        description: "Failed to submit preparation rate",
        variant: "destructive"
      })
    } finally {
      setSubmitting(false)
    }
  }

  const resetForm = () => {
    setRateForm({
      chemical_id: "",
      batch_number: "",
      preparation_rate: "",
      rate_unit: "g/L",
      concentration_percentage: "",
      dilution_ratio: "",
      recommended_volume_per_hectare: "",
      application_method: "",
      consulted_with_storekeeper_id: "",
      research_notes: "",
      remarks: ""
    })
    setSelectedInspection(null)
  }

  const getStatusBadge = (status: string, confirmed: boolean) => {
    if (confirmed) {
      return <Badge className="bg-green-100 text-green-800">Confirmed</Badge>
    }
    switch (status) {
      case "pending":
        return <Badge className="bg-yellow-100 text-yellow-800">Pending Confirmation</Badge>
      case "confirmed":
        return <Badge className="bg-green-100 text-green-800">Confirmed</Badge>
      case "rejected":
        return <Badge className="bg-red-100 text-red-800">Rejected</Badge>
      default:
        return <Badge variant="secondary">{status}</Badge>
    }
  }

  const filteredRates = preparationRates.filter(rate =>
    rate.chemical_name?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    rate.batch_number?.toLowerCase().includes(searchTerm.toLowerCase()) ||
    rate.inspection_request_number?.toLowerCase().includes(searchTerm.toLowerCase())
  )

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Research Staff Dashboard</h1>
          <p className="text-muted-foreground">
            Provide preparation rates for batch inspections in consultation with HO Central Store Keeper
          </p>
        </div>
        <Badge variant="outline" className="text-sm">
          <FlaskConical className="h-4 w-4 mr-1" />
          Research Department
        </Badge>
      </div>

      {/* Stats Cards removed - single tab view only */}

      {/* Main Content - Batch Inspection Only */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5" />
            Batch Inspection & Chemical Rate
          </CardTitle>
          <CardDescription>
            Review pending batch inspections and set the chemical rate for each batch
          </CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : inspections.length === 0 ? (
            <div className="text-center py-12">
              <CheckCircle2 className="h-12 w-12 mx-auto text-green-500 mb-4" />
              <p className="text-lg font-medium text-muted-foreground">All Done!</p>
              <p className="text-sm text-muted-foreground">No pending batch inspections at this time</p>
            </div>
          ) : (
            <div className="space-y-4">
              {inspections.map((inspection) => (
                <Card key={inspection.id} className="border-l-4 border-l-blue-500">
                  <CardContent className="pt-6">
                    <div className="space-y-4">
                      <div className="flex items-start justify-between">
                        <div>
                          <h3 className="font-semibold text-lg">
                            {inspection.chemicals?.name || "Unknown Chemical"}
                          </h3>
                          <p className="text-sm text-muted-foreground">
                            Batch: {inspection.batch_number}
                          </p>
                        </div>
                        <Badge variant="outline">
                          {inspection.research_approval_status || "Pending"}
                        </Badge>
                      </div>

                      <Dialog open={showRateDialog && selectedInspection?.id === inspection.id} onOpenChange={(open) => {
                        if (!open) {
                          setShowRateDialog(false)
                          resetForm()
                        }
                      }}>
                        <DialogTrigger asChild>
                          <Button 
                            onClick={() => {
                              setSelectedInspection(inspection)
                              setShowRateDialog(true)
                            }}
                            className="w-full"
                          >
                            <Plus className="h-4 w-4 mr-2" />
                            Set Chemical Rate
                          </Button>
                        </DialogTrigger>
                        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
                          <DialogHeader>
                            <DialogTitle>Set Chemical Rate for Batch</DialogTitle>
                            <DialogDescription>
                              Enter the chemical preparation rate for {inspection.chemicals?.name} (Batch: {inspection.batch_number})
                            </DialogDescription>
                          </DialogHeader>
                          
                          <div className="grid gap-4 py-4">
                            {/* Chemical Rate Section */}
                            <div className="space-y-4 border-b pb-4">
                              <h4 className="font-semibold flex items-center gap-2">
                                <Beaker className="h-4 w-4" />
                                Chemical Rate *
                              </h4>
                              <div className="grid grid-cols-3 gap-4">
                                <div className="space-y-2">
                                  <Label htmlFor="chemical_rate">Rate Value *</Label>
                                  <Input
                                    id="chemical_rate"
                                    type="number"
                                    step="0.0001"
                                    value={inspectionForm.chemical_rate}
                                    onChange={(e) => setInspectionForm({ ...inspectionForm, chemical_rate: e.target.value })}
                                    placeholder="e.g., 2.5"
                                    required
                                  />
                                </div>
                                <div className="space-y-2">
                                  <Label htmlFor="rate_unit">Unit *</Label>
                                  <Select
                                    value={inspectionForm.rate_unit}
                                    onValueChange={(value) => setInspectionForm({ ...inspectionForm, rate_unit: value })}
                                  >
                                    <SelectTrigger>
                                      <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                      <SelectItem value="g/L">g/L</SelectItem>
                                      <SelectItem value="ml/L">ml/L</SelectItem>
                                      <SelectItem value="kg/ha">kg/ha</SelectItem>
                                      <SelectItem value="L/ha">L/ha</SelectItem>
                                      <SelectItem value="%">%</SelectItem>
                                    </SelectContent>
                                  </Select>
                                </div>
                                <div className="space-y-2">
                                  <Label htmlFor="concentration">Concentration (%)</Label>
                                  <Input
                                    id="concentration"
                                    type="number"
                                    step="0.01"
                                    value={inspectionForm.concentration_percentage}
                                    onChange={(e) => setInspectionForm({ ...inspectionForm, concentration_percentage: e.target.value })}
                                    placeholder="e.g., 25"
                                  />
                                </div>
                              </div>
                            </div>

                            {/* Additional Details */}
                            <div className="space-y-4">
                              <h4 className="font-semibold flex items-center gap-2">
                                <FileText className="h-4 w-4" />
                                Additional Details
                              </h4>
                              <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                  <Label htmlFor="dilution_ratio">Dilution Ratio</Label>
                                  <Input
                                    id="dilution_ratio"
                                    value={inspectionForm.dilution_ratio}
                                    onChange={(e) => setInspectionForm({ ...inspectionForm, dilution_ratio: e.target.value })}
                                    placeholder="e.g., 1:100"
                                  />
                                </div>
                                <div className="space-y-2">
                                  <Label htmlFor="volume_per_hectare">Volume per Hectare (L)</Label>
                                  <Input
                                    id="volume_per_hectare"
                                    type="number"
                                    step="0.01"
                                    value={inspectionForm.recommended_volume_per_hectare}
                                    onChange={(e) => setInspectionForm({ ...inspectionForm, recommended_volume_per_hectare: e.target.value })}
                                    placeholder="e.g., 200"
                                  />
                                </div>
                              </div>

                              <div className="space-y-2">
                                <Label htmlFor="application_method">Application Method</Label>
                                <Select
                                  value={inspectionForm.application_method}
                                  onValueChange={(value) => setInspectionForm({ ...inspectionForm, application_method: value })}
                                >
                                  <SelectTrigger>
                                    <SelectValue placeholder="Select method" />
                                  </SelectTrigger>
                                  <SelectContent>
                                    <SelectItem value="Spray">Spray</SelectItem>
                                    <SelectItem value="Drench">Drench</SelectItem>
                                    <SelectItem value="Dusting">Dusting</SelectItem>
                                    <SelectItem value="Fumigation">Fumigation</SelectItem>
                                    <SelectItem value="Injection">Injection</SelectItem>
                                    <SelectItem value="Fogging">Fogging</SelectItem>
                                  </SelectContent>
                                </Select>
                              </div>

                              <div className="space-y-2">
                                <Label htmlFor="preparation_method">Preparation Method</Label>
                                <Input
                                  id="preparation_method"
                                  value={inspectionForm.preparation_method}
                                  onChange={(e) => setInspectionForm({ ...inspectionForm, preparation_method: e.target.value })}
                                  placeholder="e.g., Mix with water before use"
                                />
                              </div>

                              <div className="space-y-2">
                                <Label htmlFor="usage_notes">Usage Notes</Label>
                                <Textarea
                                  id="usage_notes"
                                  value={inspectionForm.usage_notes}
                                  onChange={(e) => setInspectionForm({ ...inspectionForm, usage_notes: e.target.value })}
                                  placeholder="Additional usage instructions..."
                                  rows={3}
                                />
                              </div>

                              <div className="space-y-2">
                                <Label htmlFor="safety_notes">Safety Notes</Label>
                                <Textarea
                                  id="safety_notes"
                                  value={inspectionForm.safety_notes}
                                  onChange={(e) => setInspectionForm({ ...inspectionForm, safety_notes: e.target.value })}
                                  placeholder="Safety precautions and handling instructions..."
                                  rows={3}
                                />
                              </div>
                            </div>
                          </div>

                          <DialogFooter>
                            <Button variant="outline" onClick={() => {
                              setShowRateDialog(false)
                              resetForm()
                            }}>
                              Cancel
                            </Button>
                            <Button 
                              onClick={handleBatchInspectionSubmit} 
                              disabled={submitting}
                            >
                              {submitting && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
                              Save & Approve
                            </Button>
                          </DialogFooter>
                        </DialogContent>
                      </Dialog>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
                                        value={rateForm.dilution_ratio}
                                        onChange={(e) => setRateForm({ ...rateForm, dilution_ratio: e.target.value })}
                                        placeholder="e.g., 1:100"
                                      />
                                    </div>
                                    <div className="space-y-2">
                                      <Label htmlFor="volume_per_hectare">Volume per Hectare (L)</Label>
                                      <Input
                                        id="volume_per_hectare"
                                        type="number"
                                        step="0.01"
                                        value={rateForm.recommended_volume_per_hectare}
                                        onChange={(e) => setRateForm({ ...rateForm, recommended_volume_per_hectare: e.target.value })}
                                        placeholder="e.g., 200"
                                      />
                                    </div>
                                  </div>

                                  <div className="space-y-2">
                                    <Label htmlFor="application_method">Application Method</Label>
                                    <Select
                                      value={rateForm.application_method}
                                      onValueChange={(value) => setRateForm({ ...rateForm, application_method: value })}
                                    >
                                      <SelectTrigger>
                                        <SelectValue placeholder="Select method" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        <SelectItem value="Spray">Spray</SelectItem>
                                        <SelectItem value="Drench">Drench</SelectItem>
                                        <SelectItem value="Dusting">Dusting</SelectItem>
                                        <SelectItem value="Fumigation">Fumigation</SelectItem>
                                        <SelectItem value="Injection">Injection</SelectItem>
                                        <SelectItem value="Fogging">Fogging</SelectItem>
                                      </SelectContent>
                                    </Select>
                                  </div>

                                  <Separator />

                                  <div className="space-y-2">
                                    <Label htmlFor="storekeeper">Consulted with Storekeeper</Label>
                                    <Select
                                      value={rateForm.consulted_with_storekeeper_id}
                                      onValueChange={(value) => setRateForm({ ...rateForm, consulted_with_storekeeper_id: value })}
                                    >
                                      <SelectTrigger>
                                        <SelectValue placeholder="Select HO Central Store Keeper" />
                                      </SelectTrigger>
                                      <SelectContent>
                                        {storekeepers.map((sk) => (
                                          <SelectItem key={sk.id} value={sk.id.toString()}>
                                            {sk.full_name}
                                          </SelectItem>
                                        ))}
                                      </SelectContent>
                                    </Select>
                                  </div>

                                  <div className="space-y-2">
                                    <Label htmlFor="research_notes">Research Notes</Label>
                                    <Textarea
                                      id="research_notes"
                                      value={rateForm.research_notes}
                                      onChange={(e) => setRateForm({ ...rateForm, research_notes: e.target.value })}
                                      placeholder="Add any research-specific notes or observations..."
                                      rows={3}
                                    />
                                  </div>

                                  <div className="space-y-2">
                                    <Label htmlFor="remarks">Additional Remarks</Label>
                                    <Textarea
                                      id="remarks"
                                      value={rateForm.remarks}
                                      onChange={(e) => setRateForm({ ...rateForm, remarks: e.target.value })}
                                      placeholder="Any additional remarks..."
                                      rows={2}
                                    />
                                  </div>
                                </div>
                                <DialogFooter>
                                  <Button variant="outline" onClick={() => {
                                    setShowRateDialog(false)
                                    resetForm()
                                  }}>
                                    Cancel
                                  </Button>
                                  <Button onClick={handleSubmitRate} disabled={submitting}>
                                    {submitting ? (
                                      <>
                                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                                        Submitting...
                                      </>
                                    ) : (
                                      <>
                                        <CheckCircle2 className="h-4 w-4 mr-2" />
                                        Submit Rate
                                      </>
                                    )}
                                  </Button>
                                </DialogFooter>
                              </DialogContent>
                            </Dialog>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                </ScrollArea>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* My Preparation Rates Tab */}
        <TabsContent value="my-rates" className="mt-4">
          <Card>
            <CardHeader>
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle>My Preparation Rates</CardTitle>
                  <CardDescription>History of preparation rates you have provided</CardDescription>
                </div>
                <div className="relative w-64">
                  <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    placeholder="Search rates..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    className="pl-8"
                  />
                </div>
              </div>
            </CardHeader>
            <CardContent>
              <ScrollArea className="h-[500px]">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Inspection</TableHead>
                      <TableHead>Chemical</TableHead>
                      <TableHead>Batch</TableHead>
                      <TableHead>Rate</TableHead>
                      <TableHead>Concentration</TableHead>
                      <TableHead>Storekeeper</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredRates.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                          No preparation rates found
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredRates.map((rate) => (
                        <TableRow key={rate.id}>
                          <TableCell className="font-medium">
                            {rate.inspection_request_number || "N/A"}
                          </TableCell>
                          <TableCell>{rate.chemical_name}</TableCell>
                          <TableCell>{rate.batch_number || "-"}</TableCell>
                          <TableCell>
                            {rate.preparation_rate} {rate.rate_unit}
                          </TableCell>
                          <TableCell>
                            {rate.concentration_percentage ? `${rate.concentration_percentage}%` : "-"}
                          </TableCell>
                          <TableCell>{rate.storekeeper_name || "-"}</TableCell>
                          <TableCell>
                            {rate.consultation_date ? format(new Date(rate.consultation_date), "PP") : "-"}
                          </TableCell>
                          <TableCell>
                            {getStatusBadge(rate.status, rate.storekeeper_confirmation)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </ScrollArea>
            </CardContent>
          </Card>
        </TabsContent>

        {/* Reports Tab */}
        <TabsContent value="reports" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Preparation Rate Reports</CardTitle>
              <CardDescription>
                Summary and analytics of preparation rates provided
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">By Chemical Type</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      {/* Summary by chemical */}
                      {Array.from(new Set(filteredRates.map(r => r.chemical_name))).slice(0, 5).map((chemName) => {
                        const count = filteredRates.filter(r => r.chemical_name === chemName).length
                        return (
                          <div key={chemName} className="flex items-center justify-between text-sm">
                            <span>{chemName}</span>
                            <Badge variant="secondary">{count} rate(s)</Badge>
                          </div>
                        )
                      })}
                    </div>
                  </CardContent>
                </Card>
                <Card>
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm">Confirmation Status</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2">
                          <CheckCircle2 className="h-4 w-4 text-green-500" />
                          Confirmed
                        </span>
                        <span className="font-semibold">{stats.confirmedRates}</span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2">
                          <Clock className="h-4 w-4 text-yellow-500" />
                          Pending
                        </span>
                        <span className="font-semibold">{stats.pendingConfirmation}</span>
                      </div>
                      <div className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-2">
                          <Calculator className="h-4 w-4 text-blue-500" />
                          Total
                        </span>
                        <span className="font-semibold">{stats.ratesProvided}</span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
