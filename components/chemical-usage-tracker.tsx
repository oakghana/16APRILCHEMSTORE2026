"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { MapPin, Calendar, Star, Plus } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { usePermissions } from "@/lib/permissions"
import { toast } from "sonner"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

interface ChemicalUsage {
  id: number
  issuance_id: number
  staff_id: number
  usage_date: string
  volume_used: number
  area_treated: number
  effectiveness_rating: number
  notes: string
  created_at: string
  chemical_name?: string
  measurement_unit?: string
  staff_name?: string
}

interface ChemicalUsageTrackerProps {
  issuanceId?: number
  onUsageRecorded?: () => void
}

export function ChemicalUsageTracker({ issuanceId, onUsageRecorded }: ChemicalUsageTrackerProps) {
  const { user } = usePermissions()
  const [usages, setUsages] = useState<ChemicalUsage[]>([])
  const [loading, setLoading] = useState(true)
  const [addDialog, setAddDialog] = useState(false)
  const [availableIssuances, setAvailableIssuances] = useState<any[]>([])
  const [usageForm, setUsageForm] = useState({
    issuance_id: issuanceId || 0,
    usage_date: new Date().toISOString().split("T")[0],
    volume_used: "",
    area_treated: "",
    effectiveness_rating: "5",
    notes: "",
  })

  useEffect(() => {
    loadUsages()
    if (!issuanceId) {
      loadAvailableIssuances()
    }
  }, [user, issuanceId])

  const loadUsages = async () => {
    if (!user) return

    try {
      setLoading(true)
      const supabase = createClient()

      let usageQuery = supabase
        .from("chemical_usage")
        .select("*")
        .eq("staff_id", user.id)
        .order("usage_date", { ascending: false })

      if (issuanceId) {
        usageQuery = usageQuery.eq("issuance_id", issuanceId)
      }

      const { data: usageData, error: usageError } = await usageQuery

      if (usageError) {
        console.error("[v0] Error loading chemical usage:", usageError)
        toast.error("Failed to load usage records.")
        return
      }

      // Get related data separately
      const [issuancesData, chemicalsData, usersData] = await Promise.all([
        supabase.from("chemical_issuances").select("id, chemical_id"),
        supabase.from("chemicals").select("id, name, measurement_unit"),
        supabase.from("qcc_users").select("id, full_name"),
      ])

      // Create lookup maps
      const issuancesMap = new Map(issuancesData.data?.map((i) => [i.id, i]) || [])
      const chemicalsMap = new Map(chemicalsData.data?.map((c) => [c.id, c]) || [])
      const usersMap = new Map(usersData.data?.map((u) => [u.id, u]) || [])

      // Enrich usage data
      const enrichedUsages =
        usageData?.map((usage) => {
          const issuance = issuancesMap.get(usage.issuance_id)
          const chemical = chemicalsMap.get(issuance?.chemical_id)
          const staff = usersMap.get(usage.staff_id)

          return {
            ...usage,
            chemical_name: chemical?.name || "Unknown",
            measurement_unit: chemical?.measurement_unit || "units",
            staff_name: staff?.full_name || "Unknown",
          }
        }) || []

      setUsages(enrichedUsages)
    } catch (error) {
      console.error("[v0] Error loading chemical usage:", error)
      toast.error("Failed to load usage records.")
    } finally {
      setLoading(false)
    }
  }

  const loadAvailableIssuances = async () => {
    if (!user) return

    try {
      const supabase = createClient()

      const { data: issuanceData, error: issuanceError } = await supabase
        .from("chemical_issuances")
        .select("id, requisition_number, issuance_date, chemical_id")
        .eq("issued_to", user.id)
        .order("issuance_date", { ascending: false })

      if (issuanceError) {
        console.error("[v0] Error loading issuances:", issuanceError)
        return
      }

      const { data: chemicalsData } = await supabase.from("chemicals").select("id, name, measurement_unit")

      const chemicalsMap = new Map(chemicalsData?.map((c) => [c.id, c]) || [])

      const enrichedIssuances =
        issuanceData?.map((issuance) => ({
          ...issuance,
          chemicals: chemicalsMap.get(issuance.chemical_id),
        })) || []

      setAvailableIssuances(enrichedIssuances)
    } catch (error) {
      console.error("[v0] Error loading issuances:", error)
    }
  }

  const handleSave = async () => {
    if (!usageForm.issuance_id || !usageForm.volume_used || !usageForm.area_treated) {
      toast.error("Please fill in all required fields.")
      return
    }

    const effectivenessRating = Number.parseInt(usageForm.effectiveness_rating)
    if (effectivenessRating < 1 || effectivenessRating > 10) {
      toast.error("Effectiveness rating must be between 1 and 10.")
      return
    }

    try {
      const supabase = createClient()
      const { error } = await supabase.from("chemical_usage").insert([
        {
          issuance_id: usageForm.issuance_id,
          staff_id: user?.id,
          usage_date: usageForm.usage_date,
          volume_used: Number.parseFloat(usageForm.volume_used),
          area_treated: Number.parseFloat(usageForm.area_treated),
          effectiveness_rating: effectivenessRating,
          notes: usageForm.notes,
        },
      ])

      if (error) {
        console.error("[v0] Error recording usage:", error)
        toast.error(`Failed to record chemical usage: ${error.message}`)
        return
      }

      toast.success("Chemical usage recorded successfully.")
      setAddDialog(false)
      setUsageForm({
        issuance_id: issuanceId || 0,
        usage_date: new Date().toISOString().split("T")[0],
        volume_used: "",
        area_treated: "",
        effectiveness_rating: "5",
        notes: "",
      })
      loadUsages()
      onUsageRecorded?.()
    } catch (error) {
      console.error("[v0] Error recording usage:", error)
      toast.error("Failed to record chemical usage.")
    }
  }

  return (
    <>
      <Card className="backdrop-blur-sm bg-background/95 border-border/50">
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2 text-foreground">
                <MapPin className="h-5 w-5 text-primary" />
                Chemical Usage Tracking
                <Badge variant="outline" className="ml-2 text-xs">
                  {usages.length} Records
                </Badge>
              </CardTitle>
              <CardDescription>Record area treated and volume used for chemical applications</CardDescription>
            </div>
            <Button onClick={() => setAddDialog(true)} className="gap-2 bg-primary hover:bg-primary/90">
              <Plus className="h-4 w-4" />
              Record Usage
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-8">
              <div className="text-muted-foreground">Loading usage records...</div>
            </div>
          ) : usages.length === 0 ? (
            <div className="text-center py-8">
              <MapPin className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
              <h3 className="text-lg font-medium mb-2">No usage records found</h3>
              <p className="text-muted-foreground mb-4">
                Start recording chemical usage to track area treated and effectiveness.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Date</TableHead>
                    <TableHead>Chemical</TableHead>
                    <TableHead>Volume Used</TableHead>
                    <TableHead>Area Treated</TableHead>
                    <TableHead>Effectiveness</TableHead>
                    <TableHead>Notes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {usages.map((usage) => (
                    <TableRow key={usage.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <Calendar className="h-4 w-4 text-muted-foreground" />
                          {new Date(usage.usage_date).toLocaleDateString()}
                        </div>
                      </TableCell>
                      <TableCell className="font-medium">{usage.chemical_name}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">
                          {usage.volume_used} {usage.measurement_unit}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-muted-foreground" />
                          {usage.area_treated} m²
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex items-center gap-1">
                          <Star className="h-3 w-3 text-yellow-500" />
                          {usage.effectiveness_rating}/10
                        </div>
                      </TableCell>
                      <TableCell className="max-w-xs truncate">{usage.notes || "No notes"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Usage Dialog */}
      <Dialog open={addDialog} onOpenChange={setAddDialog}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Record Chemical Usage</DialogTitle>
            <DialogDescription>
              Record the area treated and volume used for this chemical application.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            {!issuanceId && (
              <div className="grid gap-2">
                <Label htmlFor="issuance">Chemical Issuance</Label>
                <Select
                  value={usageForm.issuance_id.toString()}
                  onValueChange={(value) => setUsageForm({ ...usageForm, issuance_id: Number.parseInt(value) })}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Select issuance" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableIssuances.map((issuance) => (
                      <SelectItem key={issuance.id} value={issuance.id.toString()}>
                        {issuance.chemicals?.name} - {issuance.requisition_number}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="grid gap-2">
              <Label htmlFor="usage-date">Usage Date</Label>
              <Input
                id="usage-date"
                type="date"
                value={usageForm.usage_date}
                onChange={(e) => setUsageForm({ ...usageForm, usage_date: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="grid gap-2">
                <Label htmlFor="volume-used">Volume Used</Label>
                <Input
                  id="volume-used"
                  type="number"
                  step="0.01"
                  value={usageForm.volume_used}
                  onChange={(e) => setUsageForm({ ...usageForm, volume_used: e.target.value })}
                  placeholder="Enter volume used"
                />
              </div>
              <div className="grid gap-2">
                <Label htmlFor="area-treated">Area Treated (m²)</Label>
                <Input
                  id="area-treated"
                  type="number"
                  step="0.01"
                  value={usageForm.area_treated}
                  onChange={(e) => setUsageForm({ ...usageForm, area_treated: e.target.value })}
                  placeholder="Enter area in m²"
                />
              </div>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="effectiveness">Effectiveness Rating (1-10)</Label>
              <Select
                value={usageForm.effectiveness_rating}
                onValueChange={(value) => setUsageForm({ ...usageForm, effectiveness_rating: value })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Rate effectiveness" />
                </SelectTrigger>
                <SelectContent>
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((rating) => (
                    <SelectItem key={rating} value={rating.toString()}>
                      {rating} - {rating <= 3 ? "Poor" : rating <= 6 ? "Average" : rating <= 8 ? "Good" : "Excellent"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid gap-2">
              <Label htmlFor="usage-notes">Notes</Label>
              <Textarea
                id="usage-notes"
                value={usageForm.notes}
                onChange={(e) => setUsageForm({ ...usageForm, notes: e.target.value })}
                placeholder="Enter any additional notes about the application"
                rows={3}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddDialog(false)}>
              Cancel
            </Button>
            <Button onClick={handleSave}>Record Usage</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
