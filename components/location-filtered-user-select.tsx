'use client'

import { useState, useEffect, useMemo } from 'react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { createClient } from '@/lib/supabase/client'
import { useAuth } from '@/lib/auth'

interface LocationFilteredUserSelectProps {
  label?: string
  placeholder?: string
  value: string | number
  onValueChange: (value: string) => void
  excludeCurrentUser?: boolean
  allowedRoles?: string[]
}

interface QCCUser {
  id: number
  name: string
  email: string
  user_roles?: {
    name: string
  }
  location_id?: number
  qcc_locations?: {
    name: string
  }
  qcc_regions?: {
    id: number
    name: string
  }
}

export function LocationFilteredUserSelect({
  label = 'Select User',
  placeholder = 'Choose a user...',
  value,
  onValueChange,
  excludeCurrentUser = true,
  allowedRoles,
}: LocationFilteredUserSelectProps) {
  const { user } = useAuth()
  const [users, setUsers] = useState<QCCUser[]>([])
  const [loading, setLoading] = useState(true)

  // Determine if current user is HO Executive (can see all users)
  const isHOExecutive = user?.user_roles?.name === 'Head Office Executive'

  useEffect(() => {
    const loadUsers = async () => {
      try {
        setLoading(true)
        const supabase = createClient()

        // Fetch all users with their roles and location info
        let query = supabase
          .from('qcc_users')
          .select(`
            id,
            name,
            email,
            location_id,
            user_roles (
              name
            ),
            qcc_locations (
              name,
              region_id
            ),
            qcc_regions (
              id,
              name
            )
          `)
          .eq('active', true)

        const { data, error } = await query

        if (error) throw error

        let filteredUsers = (data as unknown as QCCUser[]) || []

        // Exclude current user if requested
        if (excludeCurrentUser && user?.id) {
          filteredUsers = filteredUsers.filter((u) => u.id !== user.id)
        }

        // Filter by allowed roles if specified
        if (allowedRoles && allowedRoles.length > 0) {
          filteredUsers = filteredUsers.filter((u) =>
            allowedRoles.includes(u.user_roles?.name || '')
          )
        }

        // Apply location/region filtering if not HO Executive
        if (!isHOExecutive && user) {
          // Regional Store Keeper sees all staff in their region
          if (user.user_roles?.name === 'Regional Store Keeper' && user.qcc_locations?.region_id) {
            console.log("[v0] RSK filtering users by region:", user.qcc_locations.region_id)
            filteredUsers = filteredUsers.filter((u) => {
              // Include users from same region
              if (u.qcc_locations?.region_id === user.qcc_locations?.region_id) return true
              // Include HO Executive for approval chain
              if (u.user_roles?.name === 'Head Office Executive') return true
              return false
            })
          } else {
            // Other roles use original logic
            filteredUsers = filteredUsers.filter((u) => {
              // Include users from same location
              if (u.location_id === user.location_id) return true
              // Include users from same region
              if (u.qcc_regions?.id === user.qcc_regions?.id) return true
              // Include HO Executive for approval chain
              if (u.user_roles?.name === 'Head Office Executive') return true
              return false
            })
          }
        }

        setUsers(filteredUsers)
      } catch (error) {
        console.error('Error loading users:', error)
        setUsers([])
      } finally {
        setLoading(false)
      }
    }

    loadUsers()
  }, [user, excludeCurrentUser, allowedRoles, isHOExecutive])

  // Group users by location for better organization
  const groupedUsers = useMemo(() => {
    const groups: Record<string, QCCUser[]> = {}

    users.forEach((u) => {
      const locationName = u.qcc_locations?.name || 'Unassigned'
      if (!groups[locationName]) {
        groups[locationName] = []
      }
      groups[locationName].push(u)
    })

    return groups
  }, [users])

  return (
    <div className="space-y-2">
      {label && <label className="text-sm font-medium">{label}</label>}
      <Select value={value?.toString() || ''} onValueChange={onValueChange} disabled={loading}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder={loading ? 'Loading users...' : placeholder} />
        </SelectTrigger>
        <SelectContent className="max-h-64">
          {loading ? (
            <SelectItem value="__loading_users__" disabled>
              Loading users...
            </SelectItem>
          ) : users.length === 0 ? (
            <SelectItem value="__no_users__" disabled>
              No users available
            </SelectItem>
          ) : (
            Object.entries(groupedUsers).map(([location, locationUsers]) => (
              <div key={location}>
                <div className="px-2 py-1.5 text-sm font-semibold text-muted-foreground">
                  {location}
                </div>
                {locationUsers.map((u) => (
                  <SelectItem key={u.id} value={u.id.toString()}>
                    <div className="flex flex-col">
                      <span>{u.name}</span>
                      <span className="text-xs text-muted-foreground">{u.user_roles?.name}</span>
                    </div>
                  </SelectItem>
                ))}
              </div>
            ))
          )}
        </SelectContent>
      </Select>
    </div>
  )
}
