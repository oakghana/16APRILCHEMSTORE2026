"use client"

import { createClient } from "@/lib/supabase/client"
import { isCentralKeeperRole } from "@/lib/role-utils"
import { useState, useEffect } from "react"

export interface QCCUser {
  id: number
  full_name: string
  email: string
  employee_id: string
  role_id: number
  location_id: number
  region_id: number
  department: string
  status: string
  user_roles: {
    name: string
    permissions: any
  }
  qcc_locations: {
    name: string
    type: string
    region_id: number
  }
}

export function useAuth() {
  const [user, setUser] = useState<QCCUser | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const loadUserFromStorage = () => {
      try {
        const storedUser = localStorage.getItem("qcc_user")
        if (!storedUser) {
          setUser(null)
          return
        }

        const parsed = JSON.parse(storedUser)
        if (parsed && typeof parsed === "object" && parsed.id && parsed.email) {
          setUser(parsed)
        } else {
          localStorage.removeItem("qcc_user")
          setUser(null)
          console.warn("[v0] Invalid user object structure in localStorage")
        }
      } catch (error) {
        console.warn("[v0] Error reading user from localStorage:", error)
        localStorage.removeItem("qcc_user")
        setUser(null)
      }
    }

    const handleStorageSync = (event: StorageEvent) => {
      if (!event.key || event.key === "qcc_user") {
        loadUserFromStorage()
      }
    }

    const handleLocalSync = () => {
      loadUserFromStorage()
    }

    loadUserFromStorage()
    setLoading(false)

    window.addEventListener("storage", handleStorageSync)
    window.addEventListener("qcc-user-updated", handleLocalSync)

    return () => {
      window.removeEventListener("storage", handleStorageSync)
      window.removeEventListener("qcc-user-updated", handleLocalSync)
    }
  }, [])

  const logout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    localStorage.removeItem("qcc_user")
    window.dispatchEvent(new Event("qcc-user-updated"))
    setUser(null)
    window.location.href = "/auth/login"
  }

  const hasPermission = (
    module: string,
    action?: "create" | "read" | "update" | "delete",
    resourceOwnerId?: number,
  ) => {
    if (!user?.user_roles?.permissions) return false

    if (!action) {
      // Check if user has any permission for the module
      return user.user_roles.permissions[module] !== undefined
    }

    const permission = user.user_roles.permissions[module]?.[action]

    // Handle boolean permissions (true/false)
    if (typeof permission === "boolean") {
      return permission
    }

    // Handle scope-based permissions
    if (typeof permission === "string") {
      switch (permission) {
        case "own":
          return resourceOwnerId ? resourceOwnerId === user.id : true
        case "region":
        case "district":
        case "assigned":
        case "global":
          return true // Will be filtered at data level
        default:
          return false
      }
    }

    return false
  }

  const canAccessLocation = (locationId: number, regionId?: number) => {
    if (!user) return false

    const roleName = user.user_roles.name

    // Admin and Central Stores Keeper can access all locations
    if (roleName === "Admin" || isCentralKeeperRole(roleName)) {
      return true
    }

    // Regional Store Keeper can access locations in their region
    if (roleName === "Regional Store Keeper") {
      return regionId ? user.region_id === regionId : true
    }

    // District Store Keeper can access their district and sub-locations
    if (roleName === "District Store Keeper") {
      return user.location_id === locationId
    }

    // Staff can access their assigned location
    if (["Head Office Staff", "Regional Staff", "District Staff"].includes(roleName)) {
      return user.location_id === locationId
    }

    return false
  }

  const getDataScope = () => {
    if (!user) return { scope: "none", locationIds: [], regionIds: [] }

    const roleName = user.user_roles.name
    const scope = user.user_roles.permissions?.scope || "none"

    switch (scope) {
      case "global":
        return { scope: "global", locationIds: [], regionIds: [] }
      case "region":
        return { scope: "region", locationIds: [], regionIds: [user.region_id] }
      case "district":
        return { scope: "district", locationIds: [user.location_id], regionIds: [] }
      case "assigned":
        return { scope: "assigned", locationIds: [user.location_id], regionIds: [], userId: user.id }
      default:
        return { scope: "none", locationIds: [], regionIds: [] }
    }
  }

  const canViewModule = (module: string) => {
    if (!user?.user_roles?.permissions) return false

    const modulePermissions = user.user_roles.permissions[module]
    return modulePermissions && Object.keys(modulePermissions).length > 0
  }

  const canAccessHOExecutivePages = () => {
    if (!user) return false

    const roleName = user.user_roles.name
    
    // These roles can always access HO pages
    if (roleName === "Admin" || roleName === "HO Executive" || isCentralKeeperRole(roleName)) {
      return true
    }

    // Head Office Staff can access HO pages from Central location
    if (roleName === "Head Office Staff") {
      return user.qcc_locations?.type === "Central" || user.location_id === 1 // location_id 1 = Central/HO
    }

    // Regional and District managers viewing their operational data
    if (["Regional Manager", "District Officer"].includes(roleName)) {
      const scope = user.user_roles.permissions?.scope
      return scope !== "none"
    }

    return false
  }

  const canPerformAdminAction = (action: "create_users" | "create_roles" | "manage_suppliers" | "manage_units") => {
    if (!user) return false

    const roleName = user.user_roles.name
    if (roleName !== "Admin") return false

    const adminActions = {
      create_users: hasPermission("users", "create"),
      create_roles: hasPermission("roles", "create"),
      manage_suppliers: hasPermission("suppliers", "create"),
      manage_units: hasPermission("unit_types", "create"),
    }

    return adminActions[action] || false
  }

  const isRole = (roleName: string) => {
    return user?.user_roles?.name === roleName
  }

  return {
    user,
    loading,
    logout,
    hasPermission,
    isRole,
    canAccessLocation,
    canAccessHOExecutivePages,
    canViewModule,
    canPerformAdminAction,
    getDataScope,
    isAdmin: isRole("Admin"),
    isCentralKeeper: isCentralKeeperRole(user?.user_roles?.name),
    isRegionalKeeper: isRole("Regional Store Keeper"),
    isDistrictKeeper: isRole("District Store Keeper"),
    isHeadOfficeStaff: isRole("Head Office Staff"),
    isRegionalStaff: isRole("Regional Staff"),
    isDistrictStaff: isRole("District Staff"),
  }
}
