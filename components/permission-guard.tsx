"use client"

import { usePermissions } from "@/lib/permissions"
import type { ReactNode } from "react"

interface PermissionGuardProps {
  children: ReactNode
  module: string
  action: "create" | "read" | "update" | "delete"
  fallback?: ReactNode
  ownerId?: number
}

export function PermissionGuard({ children, module, action, fallback = null, ownerId }: PermissionGuardProps) {
  const { hasPermission, canEdit, canDelete } = usePermissions()

  let hasAccess = hasPermission(module, action)

  // For update/delete actions, check ownership if ownerId is provided
  if (hasAccess && ownerId) {
    if (action === "update") {
      hasAccess = canEdit(ownerId, module)
    } else if (action === "delete") {
      hasAccess = canDelete(ownerId, module)
    }
  }

  if (!hasAccess) {
    return <>{fallback}</>
  }

  return <>{children}</>
}

interface RoleGuardProps {
  children: ReactNode
  allowedRoles: string[]
  fallback?: ReactNode
}

export function RoleGuard({ children, allowedRoles, fallback = null }: RoleGuardProps) {
  const { user } = usePermissions()

  if (!user || !allowedRoles.includes(user.user_roles.name)) {
    return <>{fallback}</>
  }

  return <>{children}</>
}

interface LocationGuardProps {
  children: ReactNode
  locationId: number
  fallback?: ReactNode
}

export function LocationGuard({ children, locationId, fallback = null }: LocationGuardProps) {
  const { canAccessLocation } = usePermissions()

  if (!canAccessLocation(locationId)) {
    return <>{fallback}</>
  }

  return <>{children}</>
}
