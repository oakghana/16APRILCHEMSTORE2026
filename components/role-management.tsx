"use client"

import { useState, useEffect, useCallback } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Switch } from "@/components/ui/switch"
import { ShieldCheck, Plus, Pencil, Loader2, Users, RefreshCw, Maximize2, Minimize2 } from "lucide-react"
import { toast } from "sonner"

interface UserRole {
  id: number
  name: string
  description: string | null
  active: boolean
  permissions: Record<string, boolean> | null
  created_at: string
  updated_at: string
  user_count?: number
}

function normalizePermissions(input: unknown): Record<string, boolean> {
  if (!input) return {}

  if (typeof input === 'string') {
    try {
      const parsed = JSON.parse(input)
      if (parsed && typeof parsed === 'object') return parsed as Record<string, boolean>
      return {}
    } catch {
      return {}
    }
  }

  if (typeof input === 'object') {
    return input as Record<string, boolean>
  }

  return {}
}

const ALL_PERMISSIONS = [
  // ===== MODULE VISIBILITY (Tab Control) =====
  { key: "tab_chemicals", label: "Tab: Chemicals" },
  { key: "tab_issuance", label: "Tab: Issuance" },
  { key: "tab_confirmations", label: "Tab: Confirmations" },
  { key: "tab_transfers", label: "Tab: Transfers" },
  { key: "tab_inventory", label: "Tab: Inventory" },
  { key: "tab_analytics", label: "Tab: Analytics" },
  { key: "tab_reports", label: "Tab: Reports" },
  { key: "tab_allocations", label: "Tab: Allocations" },
  { key: "tab_usage_monitoring", label: "Tab: Usage & Monitoring" },
  { key: "tab_approvals", label: "Tab: Approvals" },
  { key: "tab_expiration", label: "Tab: Expiration" },
  { key: "tab_batch_inspection", label: "Tab: Batch Inspection" },
  { key: "tab_requisitions", label: "Tab: Requisitions" },
  { key: "tab_issue_chemicals", label: "Tab: Issue Chemicals" },
  { key: "tab_suppliers", label: "Tab: Suppliers" },
  { key: "tab_users", label: "Tab: Users" },
  { key: "tab_regions", label: "Tab: Regions" },
  { key: "tab_locations", label: "Tab: Locations" },
  { key: "tab_roles", label: "Tab: Roles" },
  { key: "tab_backup", label: "Tab: Backup" },
  
  // ===== CORE CHEMICAL MANAGEMENT =====
  { key: "manage_chemicals", label: "Manage Chemicals" },
  { key: "manage_stock", label: "Manage Stock Levels" },
  { key: "view_inventory", label: "View Inventory" },
  
  // ===== ISSUANCE & RECEIPTS =====
  { key: "issue_chemicals", label: "Issue Chemicals (SIV)" },
  { key: "receive_chemicals", label: "Receive Chemicals (SRV)" },
  { key: "confirm_issuances", label: "Confirm Issuances" },
  { key: "transfer_stock", label: "Transfer Stock" },
  
  // ===== REQUISITIONS & APPROVALS =====
  { key: "create_requisitions", label: "Create Requisitions" },
  { key: "approve_requisitions", label: "Approve Requisitions" },
  { key: "approve_requests", label: "Approve Requests" },
  
  // ===== BATCH INSPECTION =====
  { key: "create_inspections", label: "Create Inspections" },
  { key: "perform_inspections", label: "Perform Inspections" },
  { key: "confirm_inspections", label: "Confirm Inspections" },
  
  // ===== USER & LOCATION MANAGEMENT =====
  { key: "manage_users", label: "Manage Users" },
  { key: "manage_locations", label: "Manage Locations" },
  { key: "manage_regions", label: "Manage Regions" },
  { key: "manage_suppliers", label: "Manage Suppliers" },
  { key: "manage_roles", label: "Manage Roles" },
  
  // ===== REPORTS & ANALYTICS =====
  { key: "view_reports", label: "View Reports" },
  { key: "view_analytics", label: "View Analytics" },
  { key: "view_usage", label: "View Usage & Monitoring" },
  
  // ===== COMMUNICATION =====
  { key: "send_broadcasts", label: "Send Broadcasts" },
  
  // ===== SYSTEM ADMINISTRATION =====
  { key: "system_backup", label: "System Backup" },
  { key: "audit_trail", label: "View Audit Trail" },
  { key: "monitor_system", label: "Monitor System" },
  { key: "admin_dashboard", label: "Admin Dashboard" },
]

export function RoleManagement() {
  const [roles, setRoles] = useState<UserRole[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [showDialog, setShowDialog] = useState(false)
  const [editingRole, setEditingRole] = useState<UserRole | null>(null)
  const [expanded, setExpanded] = useState(false)

  const [formData, setFormData] = useState({
    name: "",
    description: "",
    active: true,
    permissions: {} as Record<string, boolean>,
  })

  const loadRoles = useCallback(async () => {
    setLoading(true)
    try {
      const supabase = createClient()

      // Load roles
      const { data: rolesData, error } = await supabase
        .from("user_roles")
        .select("*")
        .order("name")

      if (error) throw error

      // Load user counts per role
      const { data: userCounts } = await supabase
        .from("qcc_users")
        .select("role_id")
        .eq("is_deactivated", false)

      const countMap: Record<number, number> = {}
      ;(userCounts || []).forEach((u: { role_id: number }) => {
        countMap[u.role_id] = (countMap[u.role_id] || 0) + 1
      })

      console.log("[v0] Loaded roles:", rolesData)

      setRoles(
        (rolesData || []).map((r) => ({
          ...r,
          permissions: normalizePermissions(r.permissions),
          user_count: countMap[r.id] || 0,
        }))
      )
    } catch (err: any) {
      console.error("[v0] Error loading roles:", err)
      toast.error("Failed to load roles: " + (err?.message || "Unknown error"))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadRoles()
  }, [loadRoles])

  const openCreate = () => {
    setEditingRole(null)
    setFormData({ name: "", description: "", active: true, permissions: {} })
    setShowDialog(true)
  }

  const openEdit = (role: UserRole) => {
    setEditingRole(role)
    setFormData({
      name: role.name,
      description: role.description || "",
      active: role.active,
      permissions: role.permissions && Object.keys(role.permissions).length > 0 ? role.permissions : {},
    })
    console.log("[v0] Opening edit dialog for role:", role.name, "permissions:", role.permissions)
    setShowDialog(true)
  }

  const togglePermission = (key: string) => {
    setFormData((prev) => ({
      ...prev,
      permissions: { ...prev.permissions, [key]: !prev.permissions[key] },
    }))
  }

  const toggleAllPermissions = (enable: boolean) => {
    const all: Record<string, boolean> = {}
    ALL_PERMISSIONS.forEach((p) => (all[p.key] = enable))
    setFormData((prev) => ({ ...prev, permissions: all }))
  }

  const handleSave = async () => {
    if (!formData.name.trim()) {
      toast.error("Role name is required.")
      return
    }

    setSaving(true)
    try {
      const supabase = createClient()

      const payload = {
        name: formData.name.trim(),
        description: formData.description.trim() || null,
        active: formData.active,
        permissions: { ...formData.permissions },
        updated_at: new Date().toISOString(),
      }

      console.log("[v0] Saving role with payload:", payload)

      if (editingRole) {
        const { data: updatedRole, error } = await supabase
          .from("user_roles")
          .update(payload)
          .eq("id", editingRole.id)
          .select('*')
          .single()

        if (error) throw error
        if (!updatedRole) throw new Error("Role update returned no data")

        try {
          const raw = localStorage.getItem("qcc_user")
          if (raw) {
            const cachedUser = JSON.parse(raw)
            if (Number(cachedUser?.role_id) === Number(editingRole.id)) {
              const syncedUser = {
                ...cachedUser,
                user_roles: {
                  ...(cachedUser?.user_roles || {}),
                  id: updatedRole.id,
                  name: updatedRole.name,
                  permissions: normalizePermissions(updatedRole.permissions),
                },
              }
              localStorage.setItem("qcc_user", JSON.stringify(syncedUser))
              window.dispatchEvent(new Event("qcc-user-updated"))
            }
          }
        } catch (syncError) {
          console.warn("[v0] Failed to sync role permission changes to local cache:", syncError)
        }

        toast.success(`Role "${formData.name}" updated successfully.`)
        
        // Update local state immediately
        setRoles((prevRoles) =>
          prevRoles.map((r) =>
            r.id === editingRole.id
              ? {
                  ...r,
                  ...updatedRole,
                  permissions: normalizePermissions(updatedRole.permissions),
                }
              : r
          )
        )
      } else {
        const { data, error } = await supabase.from("user_roles").insert([{ ...payload, created_at: new Date().toISOString() }]).select()
        if (error) throw error
        toast.success(`Role "${formData.name}" created successfully.`)
        
        // Add new role to local state
        if (data && data[0]) {
          setRoles((prevRoles) => [...prevRoles, { ...data[0], user_count: 0 }])
        }
      }

      setShowDialog(false)
      // No need to reload if we've updated state, but do it anyway to ensure sync
      setTimeout(() => loadRoles(), 500)
    } catch (err: any) {
      console.error("[v0] Error saving role:", err)
      toast.error("Failed to save role: " + (err?.message || "Unknown error"))
    } finally {
      setSaving(false)
    }
  }

  const toggleRoleActive = async (role: UserRole) => {
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("user_roles")
        .update({ active: !role.active, updated_at: new Date().toISOString() })
        .eq("id", role.id)
      if (error) throw error
      toast.success(`Role "${role.name}" ${!role.active ? "activated" : "deactivated"}.`)
      loadRoles()
    } catch (err: any) {
      toast.error("Failed to update role status: " + (err?.message || "Unknown error"))
    }
  }

  const enabledCount = (perms: Record<string, boolean> | null) =>
    Object.values(perms || {}).filter(Boolean).length

  return (
    <Card className="shadow-sm border-border/60">
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-primary" />
            <div>
              <CardTitle className="text-base">Role Management</CardTitle>
              <CardDescription className="text-sm">Define roles and assign feature permissions for each role</CardDescription>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={loadRoles} disabled={loading}>
              <RefreshCw className={`h-4 w-4 mr-1 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4 mr-1" />
              New Role
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-6 w-6 animate-spin text-primary mr-2" />
            <span className="text-muted-foreground text-sm">Loading roles...</span>
          </div>
        ) : roles.length === 0 ? (
          <div className="text-center py-12 text-muted-foreground text-sm">
            No roles found. Create your first role using the button above.
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {roles.map((role) => (
              <Card key={role.id} className={`border ${role.active ? "border-border/50" : "border-dashed border-muted-foreground/30 opacity-60"}`}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-semibold text-sm truncate">{role.name}</p>
                      {role.description && (
                        <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">{role.description}</p>
                      )}
                    </div>
                    <Badge
                      variant={role.active ? "default" : "secondary"}
                      className="shrink-0 text-xs"
                    >
                      {role.active ? "Active" : "Inactive"}
                    </Badge>
                  </div>

                  <div className="flex items-center gap-3 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1">
                      <ShieldCheck className="h-3 w-3" />
                      {enabledCount(role.permissions)} / {ALL_PERMISSIONS.length} permissions
                    </span>
                    <span className="flex items-center gap-1">
                      <Users className="h-3 w-3" />
                      {role.user_count} user{role.user_count !== 1 ? "s" : ""}
                    </span>
                  </div>

                  {/* Permission chips */}
                  <div className="flex flex-wrap gap-1">
                    {ALL_PERMISSIONS.filter((p) => role.permissions?.[p.key]).slice(0, 4).map((p) => (
                      <Badge key={p.key} variant="secondary" className="text-xs py-0 px-1.5">
                        {p.label}
                      </Badge>
                    ))}
                    {enabledCount(role.permissions) > 4 && (
                      <Badge variant="outline" className="text-xs py-0 px-1.5">
                        +{enabledCount(role.permissions) - 4} more
                      </Badge>
                    )}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <Button variant="outline" size="sm" className="flex-1 text-xs" onClick={() => openEdit(role)}>
                      <Pencil className="h-3 w-3 mr-1" />
                      Edit
                    </Button>
                    <div
                      className="flex items-center gap-1.5 flex-1 justify-end"
                      title={role.active ? "Disable to hide this role from user assignment" : "Enable to allow assigning this role to users"}
                    >
                      <span className="text-xs text-muted-foreground">
                        {role.active ? "Enabled" : "Disabled"}
                      </span>
                      <Switch
                        checked={role.active}
                        onCheckedChange={() => toggleRoleActive(role)}
                        aria-label={`Toggle ${role.name} role`}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </CardContent>

      {/* Create / Edit Dialog */}
      <Dialog open={showDialog} onOpenChange={setShowDialog}>
        <DialogContent
          className={`transition-all duration-300 max-h-[95vh] overflow-y-auto ${
            expanded 
              ? "!fixed !top-1/2 !left-1/2 !-translate-x-1/2 !-translate-y-1/2 !w-[95vw] !h-[90vh] !max-w-[95vw]" 
              : "w-[95vw] max-w-3xl"
          }`}
        >
          <DialogHeader>
            <div className="flex items-center justify-between">
              <div>
                <DialogTitle>{editingRole ? "Edit Role" : "Create New Role"}</DialogTitle>
                <DialogDescription>
                  {editingRole
                    ? `Update permissions and settings for "${editingRole.name}"`
                    : "Define a new role with specific feature permissions"}
                </DialogDescription>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setExpanded(!expanded)}
                className="shrink-0"
                title={expanded ? "Restore size" : "Expand"}
              >
                {expanded ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              </Button>
            </div>
          </DialogHeader>

          <div className="space-y-5 py-2">
            {/* Name + Active */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2 space-y-2">
                <Label htmlFor="role-name">
                  Role Name <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="role-name"
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="e.g. Regional Store Keeper"
                />
              </div>
              <div className="space-y-2">
                <Label>Status</Label>
                <div className="flex items-center gap-2 h-10 mt-1">
                  <input
                    type="checkbox"
                    checked={formData.active}
                    onChange={(e) => setFormData({ ...formData, active: e.target.checked })}
                    className="w-4 h-4 rounded border-border cursor-pointer"
                  />
                  <span className="text-sm text-muted-foreground">{formData.active ? "Active" : "Inactive"}</span>
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="role-desc">Description</Label>
              <Textarea
                id="role-desc"
                value={formData.description}
                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                placeholder="Describe the responsibilities and scope of this role"
                rows={2}
              />
            </div>

            {/* Permissions */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <Label className="text-sm font-semibold">Feature Permissions</Label>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" className="text-xs h-7" onClick={() => toggleAllPermissions(true)}>
                    Enable All
                  </Button>
                  <Button type="button" variant="outline" size="sm" className="text-xs h-7" onClick={() => toggleAllPermissions(false)}>
                    Clear All
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 p-4 rounded-lg border bg-muted/30">
                {ALL_PERMISSIONS.map((perm) => (
                  <div key={perm.key} className="flex items-center gap-2 py-1">
                    <input
                      type="checkbox"
                      id={`perm-${perm.key}`}
                      checked={!!formData.permissions[perm.key]}
                      onChange={() => togglePermission(perm.key)}
                      className="w-4 h-4 rounded border-border cursor-pointer"
                    />
                    <Label htmlFor={`perm-${perm.key}`} className="text-xs cursor-pointer font-normal">
                      {perm.label}
                    </Label>
                  </div>
                ))}
              </div>
              <p className="text-xs text-muted-foreground">
                {Object.values(formData.permissions).filter(Boolean).length} of {ALL_PERMISSIONS.length} permissions enabled
              </p>
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setShowDialog(false)} disabled={saving}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving ? <><Loader2 className="h-4 w-4 mr-1 animate-spin" />Saving...</> : editingRole ? "Update Role" : "Create Role"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
