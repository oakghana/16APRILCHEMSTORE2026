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
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import { useToast } from "@/hooks/use-toast"
import { 
  FlaskConical, 
  ClipboardCheck, 
  FileText, 
  Plus, 
  Search,
  Calendar,
  User,
  Building2,
  CheckCircle2,
  Clock,
  AlertCircle,
  Loader2,
  Beaker,
  Calculator,
  FileSpreadsheet
} from "lucide-react"
import { format } from "date-fns"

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
  const [activeTab, setActiveTab] = useState("pending-inspections")
  const [inspections, setInspections] = useState<Inspection[]>([])
  const [preparationRates, setPreparationRates] = useState<PreparationRate[]>([])
  const [chemicals, setChemicals] = useState<Chemical[]>([])
  const [storekeepers, setStorekeepers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [selectedInspection, setSelectedInspection] = useState<Inspection | null>(null)
  const [showRateDialog, setShowRateDialog] = useState(false)
  const [searchTerm, setSearchTerm] = useState("")
  const { toast } = useToast()
  const supabase = createClient()

  // Form state for preparation rate
  const [rateForm, setRateForm] = useState({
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

  // Stats
  const [stats, setStats] = useState({
    pendingInspections: 0,
    ratesProvided: 0,
    confirmedRates: 0,
    pendingConfirmation: 0
  })

  useEffect(() => {
    loadData()
  }, [])

  const loadData = async () => {
    setLoading(true)
    try {
      await Promise.all([
        loadInspections(),
        loadPreparationRates(),
        loadChemicals(),
        loadStorekeepers()
      ])
      await loadStats()
    } catch (error) {
      console.error("Error loading data:", error)
      toast({
        title: "Error",
        description: "Failed to load data",
        variant: "destructive"
      })
    } finally {
      setLoading(false)
    }
  }

  const loadInspections = async () => {
    // Get inspections that need preparation rates
    const { data, error } = await supabase
      .from("inspection_requests")
      .select(`
        id,
        request_number,
        scheduled_date,
        status,
        location:qcc_locations(name)
      `)
      .in("status", ["scheduled", "in_progress", "pending_rates"])
      .order("scheduled_date", { ascending: true })

    if (error) throw error
    setInspections(data || [])
  }

  const loadPreparationRates = async () => {
    const { data, error } = await supabase
      .from("preparation_rates_executive_report")
      .select("*")
      .order("created_at", { ascending: false })

    if (error) throw error
    setPreparationRates(data || [])
  }

  const loadChemicals = async () => {
    const { data, error } = await supabase
      .from("chemicals")
      .select("id, name, chemical_type")
      .eq("status", "active")
      .order("name")

    if (error) throw error
    setChemicals(data || [])
  }

  const loadStorekeepers = async () => {
    // Get HO Central Store Keepers for consultation
    const { data: roleData } = await supabase
      .from("user_roles")
      .select("id")
      .eq("name", "Head Office Central Stores Keeper")
      .single()

    if (roleData) {
      const { data, error } = await supabase
        .from("qcc_users")
        .select("id, full_name, email")
        .eq("role_id", roleData.id)
        .eq("status", "active")

      if (!error) {
        setStorekeepers(data || [])
      }
    }
  }

  const loadStats = async () => {
    const { data: rates } = await supabase
      .from("preparation_rates")
      .select("id, status, storekeeper_confirmation")
      .eq("provided_by_user_id", user.id)

    const ratesData = rates || []
    
    setStats({
      pendingInspections: inspections.length,
      ratesProvided: ratesData.length,
      confirmedRates: ratesData.filter(r => r.storekeeper_confirmation).length,
      pendingConfirmation: ratesData.filter(r => !r.storekeeper_confirmation && r.status === "pending").length
    })
  }

  const handleSubmitRate = async () => {
    if (!selectedInspection || !rateForm.chemical_id || !rateForm.preparation_rate) {
      toast({
        title: "Validation Error",
        description: "Please fill in all required fields",
        variant: "destructive"
      })
      return
    }

    setSubmitting(true)
    try {
      const { error } = await supabase
        .from("preparation_rates")
        .insert({
          inspection_id: selectedInspection.id,
          chemical_id: parseInt(rateForm.chemical_id),
          batch_number: rateForm.batch_number,
          preparation_rate: parseFloat(rateForm.preparation_rate),
          rate_unit: rateForm.rate_unit,
          concentration_percentage: rateForm.concentration_percentage ? parseFloat(rateForm.concentration_percentage) : null,
          dilution_ratio: rateForm.dilution_ratio || null,
          recommended_volume_per_hectare: rateForm.recommended_volume_per_hectare ? parseFloat(rateForm.recommended_volume_per_hectare) : null,
          application_method: rateForm.application_method || null,
          provided_by_user_id: user.id,
          consulted_with_storekeeper_id: rateForm.consulted_with_storekeeper_id ? parseInt(rateForm.consulted_with_storekeeper_id) : null,
          research_notes: rateForm.research_notes || null,
          remarks: rateForm.remarks || null,
          status: "pending"
        })

      if (error) throw error

      // Notify the storekeeper
      if (rateForm.consulted_with_storekeeper_id) {
        await supabase.from("authorization_notifications").insert({
          user_id: parseInt(rateForm.consulted_with_storekeeper_id),
          type: "preparation_rate_submitted",
          title: "Preparation Rate Submitted",
          description: `Research Staff ${user.full_name} has submitted a preparation rate for inspection ${selectedInspection.request_number}. Please review and confirm.`,
          action_url: `/batch-inspection?confirm_rate=true`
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

      {/* Stats Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pending Inspections</CardTitle>
            <ClipboardCheck className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.pendingInspections}</div>
            <p className="text-xs text-muted-foreground">Awaiting preparation rates</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Rates Provided</CardTitle>
            <Calculator className="h-4 w-4 text-muted-foreground" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{stats.ratesProvided}</div>
            <p className="text-xs text-muted-foreground">Total rates submitted</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Confirmed</CardTitle>
            <CheckCircle2 className="h-4 w-4 text-green-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-green-600">{stats.confirmedRates}</div>
            <p className="text-xs text-muted-foreground">Confirmed by storekeeper</p>
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium">Pending Confirmation</CardTitle>
            <Clock className="h-4 w-4 text-yellow-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-yellow-600">{stats.pendingConfirmation}</div>
            <p className="text-xs text-muted-foreground">Awaiting storekeeper</p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content */}
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList>
          <TabsTrigger value="pending-inspections">
            <ClipboardCheck className="h-4 w-4 mr-2" />
            Pending Inspections
          </TabsTrigger>
          <TabsTrigger value="my-rates">
            <Beaker className="h-4 w-4 mr-2" />
            My Preparation Rates
          </TabsTrigger>
          <TabsTrigger value="reports">
            <FileSpreadsheet className="h-4 w-4 mr-2" />
            Reports
          </TabsTrigger>
        </TabsList>

        {/* Pending Inspections Tab */}
        <TabsContent value="pending-inspections" className="mt-4">
          <Card>
            <CardHeader>
              <CardTitle>Inspections Requiring Preparation Rates</CardTitle>
              <CardDescription>
                Select an inspection to provide the Research Department preparation rate
              </CardDescription>
            </CardHeader>
            <CardContent>
              {inspections.length === 0 ? (
                <div className="text-center py-8">
                  <ClipboardCheck className="h-12 w-12 mx-auto text-muted-foreground mb-4" />
                  <p className="text-muted-foreground">No pending inspections at this time</p>
                </div>
              ) : (
                <ScrollArea className="h-[400px]">
                  <div className="space-y-3">
                    {inspections.map((inspection) => (
                      <Card key={inspection.id} className="cursor-pointer hover:bg-accent/50 transition-colors">
                        <CardContent className="p-4">
                          <div className="flex items-center justify-between">
                            <div className="space-y-1">
                              <div className="flex items-center gap-2">
                                <span className="font-semibold">{inspection.request_number}</span>
                                <Badge variant="outline">{inspection.status}</Badge>
                              </div>
                              <div className="flex items-center gap-4 text-sm text-muted-foreground">
                                <span className="flex items-center gap-1">
                                  <Calendar className="h-3 w-3" />
                                  {format(new Date(inspection.scheduled_date), "PPP")}
                                </span>
                                <span className="flex items-center gap-1">
                                  <Building2 className="h-3 w-3" />
                                  {inspection.location?.name || "N/A"}
                                </span>
                              </div>
                            </div>
                            <Dialog open={showRateDialog && selectedInspection?.id === inspection.id} onOpenChange={(open) => {
                              if (!open) {
                                setShowRateDialog(false)
                                resetForm()
                              }
                            }}>
                              <DialogTrigger asChild>
                                <Button 
                                  size="sm"
                                  onClick={() => {
                                    setSelectedInspection(inspection)
                                    setShowRateDialog(true)
                                  }}
                                >
                                  <Plus className="h-4 w-4 mr-1" />
                                  Add Rate
                                </Button>
                              </DialogTrigger>
                              <DialogContent className="max-w-2xl">
                                <DialogHeader>
                                  <DialogTitle>Submit Preparation Rate</DialogTitle>
                                  <DialogDescription>
                                    Provide the Research Department preparation rate for inspection {inspection.request_number}
                                  </DialogDescription>
                                </DialogHeader>
                                <div className="grid gap-4 py-4">
                                  <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                      <Label htmlFor="chemical">Chemical *</Label>
                                      <Select
                                        value={rateForm.chemical_id}
                                        onValueChange={(value) => setRateForm({ ...rateForm, chemical_id: value })}
                                      >
                                        <SelectTrigger>
                                          <SelectValue placeholder="Select chemical" />
                                        </SelectTrigger>
                                        <SelectContent>
                                          {chemicals.map((chem) => (
                                            <SelectItem key={chem.id} value={chem.id.toString()}>
                                              {chem.name}
                                            </SelectItem>
                                          ))}
                                        </SelectContent>
                                      </Select>
                                    </div>
                                    <div className="space-y-2">
                                      <Label htmlFor="batch_number">Batch Number</Label>
                                      <Input
                                        id="batch_number"
                                        value={rateForm.batch_number}
                                        onChange={(e) => setRateForm({ ...rateForm, batch_number: e.target.value })}
                                        placeholder="e.g., BATCH-2026-001"
                                      />
                                    </div>
                                  </div>

                                  <Separator />

                                  <div className="grid grid-cols-3 gap-4">
                                    <div className="space-y-2">
                                      <Label htmlFor="preparation_rate">Preparation Rate *</Label>
                                      <Input
                                        id="preparation_rate"
                                        type="number"
                                        step="0.0001"
                                        value={rateForm.preparation_rate}
                                        onChange={(e) => setRateForm({ ...rateForm, preparation_rate: e.target.value })}
                                        placeholder="e.g., 2.5"
                                      />
                                    </div>
                                    <div className="space-y-2">
                                      <Label htmlFor="rate_unit">Unit</Label>
                                      <Select
                                        value={rateForm.rate_unit}
                                        onValueChange={(value) => setRateForm({ ...rateForm, rate_unit: value })}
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
                                        value={rateForm.concentration_percentage}
                                        onChange={(e) => setRateForm({ ...rateForm, concentration_percentage: e.target.value })}
                                        placeholder="e.g., 25"
                                      />
                                    </div>
                                  </div>

                                  <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                      <Label htmlFor="dilution_ratio">Dilution Ratio</Label>
                                      <Input
                                        id="dilution_ratio"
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
