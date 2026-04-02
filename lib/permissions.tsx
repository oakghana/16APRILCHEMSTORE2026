"use client"

import type React from "react"
import { useAuth } from "@/lib/auth"
import { createClient } from "@/lib/supabase/client"
import type { QCCUser } from "@/lib/auth"

export interface Permission {
  create?: boolean | string
  read?: boolean | string
  update?: boolean | string
  delete?: boolean | string
}

export interface RolePermissions {
  [module: string]: Permission
}

export class PermissionChecker {
  private user: QCCUser | null
  private permissions: RolePermissions

  constructor(user: QCCUser | null) {
    this.user = user
    this.permissions = user?.user_roles?.permissions || {}
  }

  // Check if user has permission for a specific action on a module
  hasPermission(module: string, action: "create" | "read" | "update" | "delete"): boolean {
    if (!this.user) return false

    // Admin has full access to everything - check FIRST before any other checks
    if (this.user.user_roles.name === "Admin") {
      return true
    }

    // If module permissions not defined, deny access (except for Admin who already passed above)
    if (!this.permissions[module]) return false

    if (module === "chemicals") {
      return false
    }

    const staffRoles = ["Head Office Staff", "Regional Staff", "District Staff"]
    // DSK role removed - District Officer now handles all district-level operations
    const keeperRoles = ["Regional Store Keeper", "Head Office Central Stores Keeper"]
    const restrictedModules = ["chemical_stock", "issuances", "expiry_dashboard", "audit_trail"]

    if (staffRoles.includes(this.user.user_roles.name) && restrictedModules.includes(module)) {
      return false
    }

    if (keeperRoles.includes(this.user.user_roles.name) && restrictedModules.includes(module)) {
      // Allow limited access based on hierarchy
      if (action === "read") {
        return this.canAccessHierarchicalData(module)
      }
      if (action === "update" || action === "delete") {
        return this.canEditHierarchicalData(module)
      }
      return false
    }

    const permission = this.permissions[module][action]

    // Boolean permissions (true/false)
    if (typeof permission === "boolean") return permission

    // String permissions (scope-based)
    if (typeof permission === "string") {
      switch (permission) {
        case "own":
          return true // Can perform action on own data
        case "regional":
          return ["Regional Store Keeper", "Regional Manager"].includes(this.user.user_roles.name)
        case "zonal":
          return this.user.user_roles.name === "Zonal Officer"
        case "district":
          return this.user.user_roles.name === "District Officer"
        case "assigned":
          return ["Head Office Staff", "Regional Staff", "District Staff"].includes(this.user.user_roles.name)
        case "global":
          return ["Admin", "Head Office Central Stores Keeper", "Head Office Executive"].includes(this.user.user_roles.name)
        default:
          return false
      }
    }

    return false
  }

  // Check if user can see a specific tab based on role permissions
  canSeeTab(tabKey: string): boolean {
    if (!this.user) return false
    
    // Admin can see all tabs except user management (needs specific permission)
    if (this.user.user_roles.name === "Admin") {
      return true
    }

    // Check if tab permission exists in user's permissions
    const tabPermKey = `tab_${tabKey}`
    if (this.permissions && this.permissions[tabPermKey]) {
      return this.permissions[tabPermKey] === true
    }

    // Fallback to legacy permission structure for backward compatibility
    // DSK role removed - District Officer now handles all district-level operations
    switch (tabKey) {
      case "analytics":
        return ["Head Office Central Stores Keeper", "Head Office Executive", "Head Office Authority", "Security Officer", "Zonal Officer", "Regional Manager"].includes(this.user.user_roles.name)
      case "reports":
        return ["Regional Store Keeper", "District Officer", "Zonal Officer", "Head Office Central Stores Keeper", "Head Office Executive", "Head Office Authority", "Security Officer", "Regional Manager", "Research Staff"].includes(this.user.user_roles.name)
      case "approvals":
        return ["Head Office Executive", "Head Office Authority", "Security Officer", "Zonal Officer", "Regional Manager"].includes(this.user.user_roles.name)
      case "issuance":
        return ["Regional Store Keeper", "District Officer", "Head Office Central Stores Keeper", "Head Office Executive", "Security Officer"].includes(this.user.user_roles.name)
      case "inventory":
        return ["Regional Store Keeper", "District Officer", "Zonal Officer", "Head Office Central Stores Keeper", "Head Office Executive", "Security Officer", "Regional Manager"].includes(this.user.user_roles.name)
      case "transfers":
        return ["Head Office Executive", "Security Officer", "Zonal Officer", "Regional Manager", "District Officer"].includes(this.user.user_roles.name)
      case "audit-logs":
        return ["Admin", "Security Officer"].includes(this.user.user_roles.name)
      case "batch-inspection":
        return ["Head Office Central Stores Keeper", "Security Officer", "Research Staff"].includes(this.user.user_roles.name)
      case "preparation-rates":
        return ["Head Office Central Stores Keeper", "Head Office Executive", "Research Staff", "Admin"].includes(this.user.user_roles.name)
      case "requisitions":
        return !["Admin"].includes(this.user.user_roles.name) || this.user.user_roles.name === "Security Officer"
      default:
        return true // Default visibility if not explicitly restricted
    }
  }

  // Check if user can perform an action within a workflow
  canPerformWorkflowAction(workflowType: "requisition" | "issuance" | "inspection", action: "create" | "approve" | "reject" | "review"): boolean {
    if (!this.user) return false

    if (this.user.user_roles.name === "Admin") {
      return true
    }

    switch (workflowType) {
      case "requisition":
        if (action === "create") {
          return ["District Staff", "Regional Staff", "Head Office Staff", "Staff"].includes(this.user.user_roles.name)
        }
        if (action === "approve") {
          // New workflow: Zonal Officer approves before Regional Manager
          return ["Zonal Officer", "Regional Manager", "Head Office Executive"].includes(this.user.user_roles.name)
        }
        return false

      case "issuance":
        if (action === "create") {
          // DSK removed - District Officer now handles issuance at district level
          return ["Regional Store Keeper", "District Officer", "Head Office Central Stores Keeper"].includes(this.user.user_roles.name)
        }
        if (action === "approve") {
          return ["Head Office Executive", "Head Office Central Stores Keeper"].includes(this.user.user_roles.name)
        }
        return false

      case "inspection":
        if (action === "create") {
          return ["Audit Inspector", "Quality Officer"].includes(this.user.user_roles.name)
        }
        if (action === "approve") {
          return ["Head Office Executive", "Audit Inspector"].includes(this.user.user_roles.name)
        }
        return false

      default:
        return false
    }
  }

  // Check if user can access a specific location
  canAccessLocation(locationId: number): boolean {
    if (!this.user) return false

    const roleName = this.user.user_roles.name

    // Admin, Central Stores Keeper, and HO Executive can access all locations
    if (["Admin", "Head Office Central Stores Keeper", "Head Office Executive"].includes(roleName)) {
      return true
    }

    // Regional Store Keeper and Regional Manager can access their region and districts under it
    if (["Regional Store Keeper", "Regional Manager"].includes(roleName)) {
      // This would need to be checked against the database
      return true // Simplified for now
    }

    // Zonal Officer can access all districts within their zone
    if (roleName === "Zonal Officer") {
      // This would need to be checked against zone_id in database
      return true // Simplified for now - will be filtered by zone_id
    }

    // District Officer can access their district (handles all district operations)
    if (roleName === "District Officer") {
      return this.user.location_id === locationId
    }

    // Staff can access their assigned location
    if (["Head Office Staff", "Regional Staff", "District Staff"].includes(roleName)) {
      return this.user.location_id === locationId
    }

    return false
  }

  // Check if user can edit specific data (ownership-based)
  canEdit(dataOwnerId: number, module: string): boolean {
    // Admin can edit everything - check first
    if (this.user?.user_roles?.name === "Admin") {
      return true
    }

    if (!this.hasPermission(module, "update")) return false

    const permission = this.permissions[module]?.update

    // If permission is 'own', check ownership
    if (permission === "own") {
      return this.user?.id === dataOwnerId
    }

    // If permission is boolean true, allow editing
    if (permission === true) {
      return true
    }

    return false
  }

  // Check if user can delete specific data
  canDelete(dataOwnerId: number, module: string): boolean {
    // Admin can delete everything - check first
    if (this.user?.user_roles?.name === "Admin") {
      return true
    }

    if (!this.hasPermission(module, "delete")) return false

    const permission = this.permissions[module]?.delete

    // If permission is 'own', check ownership
    if (permission === "own") {
      return this.user?.id === dataOwnerId
    }

    // If permission is boolean true, allow deletion
    if (permission === true) {
      return true
    }

    return false
  }

  // Get user's scope for data access
  getDataScope(module: string): string {
    if (!this.user || !this.permissions[module]) return "none"

    const readPermission = this.permissions[module].read

    if (typeof readPermission === "string") {
      return readPermission
    }

    if (readPermission === true) {
      return "global"
    }

    return "none"
  }

  // Check if user is in a specific role category
  // DSK role removed - District Officer now handles all district operations
  isKeeper(): boolean {
    return ["Head Office Central Stores Keeper", "Regional Store Keeper"].includes(
      this.user?.user_roles?.name || "",
    )
  }

  isStaff(): boolean {
    return ["Head Office Staff", "Regional Staff", "District Staff"].includes(this.user?.user_roles?.name || "")
  }

  isAdmin(): boolean {
    return this.user?.user_roles?.name === "Admin"
  }

  // Get accessible locations for the user
  async getAccessibleLocations(): Promise<any[]> {
    if (!this.user) return []

    const supabase = createClient()

    try {
      const { data, error } = await supabase.rpc("get_accessible_locations", { user_id: this.user.id })

      if (error) throw error
      return data || []
    } catch (error) {
      console.error("Error fetching accessible locations:", error)
      return []
    }
  }

  // Check if user can access assigned chemicals view
  canAccessAssignedChemicals(): boolean {
    if (!this.user) return false
    const staffRoles = ["Head Office Staff", "Regional Staff", "District Staff"]
    return staffRoles.includes(this.user.user_roles.name)
  }

  // Check if user can access stock levels view
  canAccessStockLevels(): boolean {
    if (!this.user) return false
    const staffRoles = ["Head Office Staff", "Regional Staff", "District Staff"]
    return staffRoles.includes(this.user.user_roles.name)
  }

  // Check if user can manage lookup data (active/inactive)
  canManageLookupData(): boolean {
    return this.user?.user_roles?.name === "Admin"
  }

  // Check if user has full audit trail access
  canAccessAuditTrail(): boolean {
    return ["Admin", "Security Officer"].includes(this.user?.user_roles?.name || "")
  }

  // Check if user has full expiry dashboard access
  canAccessExpiryDashboard(): boolean {
    return ["Admin", "Head Office Central Stores Keeper"].includes(this.user?.user_roles?.name || "")
  }

  // Check if user has full stock dashboard access
  canAccessStockDashboard(): boolean {
    return this.user?.user_roles?.name === "Admin"
  }

  // Check if user is Research Lab Staff
  isResearchLabStaff(): boolean {
    return this.user?.user_roles?.name === "Research Lab Staff"
  }

  // Check if user can access research lab dashboard
  canAccessResearchLabDashboard(): boolean {
    if (!this.user) return false
    return ["Research Lab Staff", "Admin"].includes(this.user.user_roles.name)
  }

  // Check if user can allocate chemicals to research lab staff
  canAllocateChemicals(): boolean {
    if (!this.user) return false
    return ["Admin", "Head Office Central Stores Keeper"].includes(this.user.user_roles.name)
  }

  // Check if user can approve chemical usage
  canApproveUsage(): boolean {
    if (!this.user) return false
    return ["Admin", "Head Office Executive"].includes(this.user.user_roles.name)
  }

  // Check if user can track their own chemical usage
  canTrackChemicalUsage(): boolean {
    if (!this.user) return false
    return ["Research Lab Staff", "Admin"].includes(this.user.user_roles.name)
  }

  // Regional Manager: can approve district/regional requests
  // "Head Office Authority" is treated as an alias for "Head Office Executive"
  canApproveRegionalRequests(): boolean {
    if (!this.user) return false
    return ["Head Office Executive", "Head Office Authority", "Admin"].includes(this.user.user_roles.name)
  }

  // Regional Manager: can approve district requests
  canApproveDistrictRequests(): boolean {
    if (!this.user) return false
    return this.user.user_roles.name === "Regional Manager" || this.user.user_roles.name === "Admin"
  }

  // All staff/officer roles can create requests
  canCreateRequests(): boolean {
    if (!this.user) return false
    const creatorRoles = ["District Staff", "Regional Staff", "Head Office Staff", "District Officer", "Admin", "Research Lab Staff"]
    return creatorRoles.includes(this.user.user_roles.name)
  }

  // Can view all requests based on role
  canViewAllRequests(): boolean {
    if (!this.user) return false
    const viewerRoles = ["Admin", "Head Office Executive", "Regional Manager"]
    return viewerRoles.includes(this.user.user_roles.name)
  }

  // Can view only own requests
  canViewOwnRequests(): boolean {
    if (!this.user) return false
    const staffRoles = ["Staff", "District Staff", "Regional Staff", "Head Office Staff"]
    return staffRoles.includes(this.user.user_roles.name)
  }

  // Check if user is admin
  canAccessAdmin(): boolean {
    if (!this.user) return false
    return this.user.user_roles.name === "Admin"
  }

  // Check if user is a Security Officer with read-only access
  isSecurityOfficer(): boolean {
    return this.user?.user_roles?.name === "Security Officer"
  }

  // Check if user can perform write operations (create, update, delete)
  canPerformWriteOperation(module?: string): boolean {
    if (!this.user) return false
    // Security Officer has read-only access
    if (this.isSecurityOfficer()) {
      return false
    }
    return true
  }

  // Check if Security Officer can access specific read-only modules
  canAccessSecurityOfficerModules(): boolean {
    if (!this.user) return false
    return this.isSecurityOfficer()
  }

  // Security Officer read-only access to inventory, transfers, reports, approvals, requisition audit logs, batch inspection, requisitions
  canViewSecurityOfficerReadOnlyData(dataType: "inventory" | "transfers" | "reports" | "approvals" | "audit_logs" | "batch_inspection" | "requisitions"): boolean {
    if (!this.user) return false
    if (!this.isSecurityOfficer()) return false
    
    const allowedDataTypes = ["inventory", "transfers", "reports", "approvals", "audit_logs", "batch_inspection", "requisitions"]
    return allowedDataTypes.includes(dataType)
  }

  // Correct approval workflow permissions
  canCreateDistrictRequest(): boolean {
    if (!this.user) return false
    return this.user.user_roles.name === "District Officer" || this.user.user_roles.name === "Admin"
  }

  canApproveDistrictRequest(): boolean {
    if (!this.user) return false
    return this.user.user_roles.name === "Regional Manager" || this.user.user_roles.name === "Admin"
  }

  canCreateRegionalRequest(): boolean {
    if (!this.user) return false
    return this.user.user_roles.name === "Regional Manager" || this.user.user_roles.name === "Admin"
  }

  canApproveRequestAsHOHeadOfDepartment(): boolean {
    if (!this.user) return false
    return this.user.user_roles.name === "Head Office Head of Department" || this.user.user_roles.name === "Admin"
  }

  canApproveRequestAsHOExecutive(): boolean {
    if (!this.user) return false
    return this.user.user_roles.name === "Head Office Executive" || this.user.user_roles.name === "Admin"
  }

  canProcessAsStorekeep(): boolean {
    if (!this.user) return false
    return this.user.user_roles.name === "Head Office Central Stores Keeper" || this.user.user_roles.name === "Admin"
  }

  canViewRequestStatus(): boolean {
    if (!this.user) return false
    const requestViewerRoles = [
      "District Officer",
      "Zonal Officer",
      "Regional Manager",
      "Head Office Executive",
      "Head Office Central Stores Keeper",
      "Admin"
    ]
    return requestViewerRoles.includes(this.user.user_roles.name)
  }

  // Inspection ONLY at Head Office Central Stores Keeper level
  canPerformInspection(): boolean {
    if (!this.user) return false
    return this.user.user_roles.name === "Head Office Central Stores Keeper" || this.user.user_roles.name === "Admin"
  }

  // Digital Forms permissions
  canCreateDigitalForms(): boolean {
    if (!this.user) return false
    const creatorRoles = ["District Officer", "Zonal Officer", "Regional Manager", "Head Office Executive", "Head Office Central Stores Keeper", "Admin"]
    return creatorRoles.includes(this.user.user_roles.name)
  }

  canApproveDigitalForms(): boolean {
    if (!this.user) return false
    const approverRoles = ["Head Office Central Stores Keeper", "Zonal Officer", "Regional Manager", "Head Office Executive", "Admin"]
    return approverRoles.includes(this.user.user_roles.name)
  }

  canViewAllDigitalForms(): boolean {
    if (!this.user) return false
    const viewerRoles = ["Admin", "Head Office Central Stores Keeper", "Zonal Officer", "Regional Manager", "Head Office Executive"]
    return viewerRoles.includes(this.user.user_roles.name)
  }

  canAccessDigitalFormsDashboard(): boolean {
    if (!this.user) return false
    const dashboardRoles = ["Admin", "Head Office Central Stores Keeper", "Zonal Officer", "Regional Manager", "Head Office Executive", "District Officer"]
    return dashboardRoles.includes(this.user.user_roles.name)
  }

  private canAccessHierarchicalData(module: string): boolean {
    if (!this.user) return false

    const roleName = this.user.user_roles.name

    // Regional Store Keeper and Regional Manager can view data from their region and subordinate districts
    if (["Regional Store Keeper", "Regional Manager"].includes(roleName)) {
      return true // Will be filtered by location in DataFilter
    }

    // Zonal Officer can view data from all districts in their zone
    if (roleName === "Zonal Officer") {
      return true // Will be filtered by zone_id in DataFilter
    }

    // District Officer can view data from their district (DSK role removed)
    if (roleName === "District Officer") {
      return true // Will be filtered by location in DataFilter
    }

    return false
  }

  private canEditHierarchicalData(module: string): boolean {
    if (!this.user) return false

    const roleName = this.user.user_roles.name

    // Regional Store Keeper and District Officer can edit data they originated
    if (["Regional Store Keeper", "District Officer"].includes(roleName)) {
      return true // Will be checked against ownership in canEdit method
    }

    return false
  }

  // Zonal Officer specific permissions
  isZonalOfficer(): boolean {
    return this.user?.user_roles?.name === "Zonal Officer"
  }

  canApproveZonalRequests(): boolean {
    if (!this.user) return false
    return ["Zonal Officer", "Admin"].includes(this.user.user_roles.name)
  }

  canApproveInterDistrictTransfers(): boolean {
    if (!this.user) return false
    // Zonal Officer approves inter-district transfers within their zone
    return ["Zonal Officer", "Admin"].includes(this.user.user_roles.name)
  }

  // Check if user is District Officer (handles all district operations including issuance)
  isDistrictOfficer(): boolean {
    return this.user?.user_roles?.name === "District Officer"
  }

  canIssueChemicalsAtDistrict(): boolean {
    if (!this.user) return false
    // District Officer now handles issuance at district level (DSK role removed)
    return ["District Officer", "Admin"].includes(this.user.user_roles.name)
  }

  // Research Staff permissions
  isResearchStaff(): boolean {
    return this.user?.user_roles?.name === "Research Staff"
  }

  canSubmitPreparationRates(): boolean {
    if (!this.user) return false
    // Research Staff submits preparation rates during batch inspections
    return ["Research Staff", "Admin"].includes(this.user.user_roles.name)
  }

  canConfirmPreparationRates(): boolean {
    if (!this.user) return false
    // HO Central Store Keeper confirms preparation rates
    return ["Head Office Central Stores Keeper", "Admin"].includes(this.user.user_roles.name)
  }

  canViewPreparationRateReports(): boolean {
    if (!this.user) return false
    // Executive roles and Research Staff can view preparation rate reports
    return ["Head Office Executive", "Head Office Central Stores Keeper", "Research Staff", "Admin"].includes(this.user.user_roles.name)
  }

  canAccessResearchDashboard(): boolean {
    if (!this.user) return false
    return ["Research Staff", "Admin"].includes(this.user.user_roles.name)
  }
}

// Data filtering utilities
export class DataFilter {
  private permissionChecker: PermissionChecker
  private user: QCCUser | null

  constructor(user: QCCUser | null) {
    this.permissionChecker = new PermissionChecker(user)
    this.user = user
  }

  applyLocationFilter(query: any, locationField = "location_id"): any {
    if (!this.user) return query

    const roleName = this.user.user_roles.name

    // Admin, Central Stores Keeper, and Head Office Executive see all data (global access)
    if (["Admin", "Head Office Central Stores Keeper", "Head Office Executive"].includes(roleName)) {
      return query
    }

    // Regional Store Keeper and Regional Manager see data from their region
    if (["Regional Store Keeper", "Regional Manager"].includes(roleName)) {
      // Filter to show only data from their region
      return query.eq("qcc_locations.region_id", this.user.region_id)
    }

    // Zonal Officer sees data from all districts in their zone
    if (roleName === "Zonal Officer") {
      // Filter by zone_id - requires zone_id on user
      const zoneId = (this.user as any).zone_id
      if (zoneId) {
        return query.eq("qcc_locations.zone_id", zoneId)
      }
      return query
    }

    // District Officer sees their district data (DSK role removed)
    if (roleName === "District Officer") {
      return query.eq(locationField, this.user.location_id)
    }

    // Staff see only their location data
    if (["Head Office Staff", "Regional Staff", "District Staff"].includes(roleName)) {
      return query.eq(locationField, this.user.location_id)
    }

    return query
  }

  /**
   * Check if user has global access (Admin or Head Office Central Stores Keeper)
   */
  hasGlobalAccess(): boolean {
    const user = this.permissionChecker["user"]
    if (!user) return false
    return ["Admin", "Head Office Central Stores Keeper"].includes(user.user_roles.name)
  }

  /**
   * Check if user should see only their location's stock
   */
  isLocationRestricted(): boolean {
    const user = this.permissionChecker["user"]
    if (!user) return true
    return !["Admin", "Head Office Central Stores Keeper"].includes(user.user_roles.name)
  }

  applyOwnershipFilter(query: any, ownerField = "created_by"): any {
    const user = this.permissionChecker["user"]
    if (!user) return query

    const roleName = user.user_roles.name

    // Admin and Central Stores Keeper can see all data
    if (["Admin", "Head Office Central Stores Keeper"].includes(roleName)) {
      return query
    }

    if (roleName === "Regional Store Keeper") {
      const subordinateIds = this.getSubordinateUserIds(user.id)
      if (subordinateIds.length > 0) {
        return query.or(`${ownerField}.eq.${user.id},${ownerField}.in.(${subordinateIds.join(",")})`)
      }
      return query.eq(ownerField, user.id)
    }

    if (roleName === "District Store Keeper") {
      const subordinateIds = this.getDistrictStaffIds(user.id)
      if (subordinateIds.length > 0) {
        return query.or(`${ownerField}.eq.${user.id},${ownerField}.in.(${subordinateIds.join(",")})`)
      }
      return query.eq(ownerField, user.id)
    }

    // Staff can only see their own data
    return query.eq(ownerField, user.id)
  }

  async applyAssignmentFilter(query: any): Promise<any> {
    const user = this.permissionChecker["user"]
    if (!user) return query

    if (this.permissionChecker.isStaff()) {
      const assignedChemicalIds = await this.getAssignedChemicalIds(user.id)
      if (assignedChemicalIds.length === 0) {
        // Return empty result if no chemicals assigned
        return query.eq("id", -1)
      }
      return query.in("id", assignedChemicalIds)
    }

    return query
  }

  async getAccessibleLocations(): Promise<any[]> {
    const user = this.permissionChecker["user"]
    if (!user) return []

    const supabase = createClient()

    try {
      const { data, error } = await supabase.rpc("get_accessible_locations", { user_id: user.id })

      if (error) throw error
      return data || []
    } catch (error) {
      console.error("Error fetching accessible locations:", error)
      return []
    }
  }

  async canAccessLocation(locationId: number): Promise<boolean> {
    const accessibleLocations = await this.getAccessibleLocations()
    return accessibleLocations.some((loc) => loc.location_id === locationId)
  }

  private getRegionalLocationIds(regionId: number): number[] {
    // This would be populated from database in real implementation
    // For now, return the region ID itself
    return [regionId]
  }

  private getDistrictLocationIds(regionId: number): number[] {
    // This would fetch district locations under the region from database
    // For now, return placeholder
    return []
  }

  private getSubordinateUserIds(userId: number): number[] {
    // This would fetch users under the current user's hierarchy
    // For now, return placeholder
    return []
  }

  private getDistrictStaffIds(userId: number): number[] {
    // This would fetch district staff under the current district keeper
    // For now, return placeholder
    return []
  }

  private async getAssignedChemicalIds(userId: number): Promise<number[]> {
    const supabase = createClient()

    try {
      const { data, error } = await supabase
        .from("chemical_assignments")
        .select("chemical_id")
        .eq("user_id", userId)
        .eq("active", true)

      if (error) throw error
      return data?.map((item) => item.chemical_id) || []
    } catch (error) {
      console.error("Error fetching assigned chemicals:", error)
      return []
    }
  }
}

export function withPermission<T extends object>(
  Component: React.ComponentType<T>,
  requiredModule: string,
  requiredAction: "create" | "read" | "update" | "delete",
) {
  return function PermissionWrapper(props: T) {
    const { user } = useAuth()
    const permissionChecker = new PermissionChecker(user)

    if (!permissionChecker.hasPermission(requiredModule, requiredAction)) {
      return (
        <div className="flex items-center justify-center p-8 text-muted-foreground">
          <p>You don't have permission to access this feature.</p>
        </div>
      )
    }

    return <Component {...props} />
  }
}

// Hook for using permissions in components
export function usePermissions() {
  const { user } = useAuth()
  const permissionChecker = new PermissionChecker(user)
  const dataFilter = new DataFilter(user)

  return {
    user,
    permissionChecker,
    dataFilter,
    hasPermission: (module: string, action: "create" | "read" | "update" | "delete") =>
      permissionChecker.hasPermission(module, action),
    canAccessLocation: (locationId: number) => permissionChecker.canAccessLocation(locationId),
    canEdit: (ownerId: number, module: string) => permissionChecker.canEdit(ownerId, module),
    canDelete: (ownerId: number, module: string) => permissionChecker.canDelete(ownerId, module),
    getDataScope: (module: string) => permissionChecker.getDataScope(module),
    isKeeper: () => permissionChecker.isKeeper(),
    isStaff: () => permissionChecker.isStaff(),
    isAdmin: () => permissionChecker.isAdmin(),
    isResearchLabStaff: () => permissionChecker.isResearchLabStaff(),
    isResearchSupervisor: () => permissionChecker.isResearchSupervisor(),
    canAccessAssignedChemicals: () => permissionChecker.canAccessAssignedChemicals(),
    canAccessStockLevels: () => permissionChecker.canAccessStockLevels(),
    canAccessResearchLabDashboard: () => permissionChecker.canAccessResearchLabDashboard(),
    canAllocateChemicals: () => permissionChecker.canAllocateChemicals(),
    canApproveUsage: () => permissionChecker.canApproveUsage(),
    canTrackChemicalUsage: () => permissionChecker.canTrackChemicalUsage(),
    canManageLookupData: () => permissionChecker.canManageLookupData(),
    canAccessAuditTrail: () => permissionChecker.canAccessAuditTrail(),
    canAccessExpiryDashboard: () => permissionChecker.canAccessExpiryDashboard(),
    canAccessStockDashboard: () => permissionChecker.canAccessStockDashboard(),
    canCreateDigitalForms: () => permissionChecker.canCreateDigitalForms(),
    canApproveDigitalForms: () => permissionChecker.canApproveDigitalForms(),
    canViewAllDigitalForms: () => permissionChecker.canViewAllDigitalForms(),
    canAccessDigitalFormsDashboard: () => permissionChecker.canAccessDigitalFormsDashboard(),
    canApproveRegionalRequests: () => permissionChecker.canApproveRegionalRequests(),
    canApproveDistrictRequests: () => permissionChecker.canApproveDistrictRequests(),
    canCreateRequests: () => permissionChecker.canCreateRequests(),
    canViewAllRequests: () => permissionChecker.canViewAllRequests(),
    canViewOwnRequests: () => permissionChecker.canViewOwnRequests(),
    canAccessAdmin: () => permissionChecker.canAccessAdmin(),
    canCreateDistrictRequest: () => permissionChecker.canCreateDistrictRequest(),
    canApproveDistrictRequest: () => permissionChecker.canApproveDistrictRequest(),
    canCreateRegionalRequest: () => permissionChecker.canCreateRegionalRequest(),
    canApproveRequestAsHOHeadOfDepartment: () => permissionChecker.canApproveRequestAsHOHeadOfDepartment(),
    canApproveRequestAsHOExecutive: () => permissionChecker.canApproveRequestAsHOExecutive(),
    canProcessAsStorekeep: () => permissionChecker.canProcessAsStorekeep(),
    canViewRequestStatus: () => permissionChecker.canViewRequestStatus(),
    canPerformInspection: () => permissionChecker.canPerformInspection(),
  }
}
