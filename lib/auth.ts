"use client"

import { createClient } from "@/lib/supabase/client"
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
    // Check for stored user session
    const storedUser = localStorage.getItem("qcc_user")
    if (storedUser) {
      setUser(JSON.parse(storedUser))
    }
    setLoading(false)
  }, [])

  const logout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    localStorage.removeItem("qcc_user")
    setUser(null)
    window.location.href = "/auth/login"
  }

  const hasPermission = (permission: string) => {
    if (!user?.user_roles?.permissions) return false
    return user.user_roles.permissions[permission] === true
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
    isAdmin: isRole("Admin"),
    isCentralKeeper: isRole("Head Office Central Stores Keeper"),
    isRegionalKeeper: isRole("Regional Store Keeper"),
    isDistrictKeeper: isRole("District Store Keeper"),
  }
}
