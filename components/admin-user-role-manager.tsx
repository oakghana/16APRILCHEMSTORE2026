'use client'

import React, { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { usePermissions } from '@/lib/permissions'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { AlertCircle, CheckCircle, Loader } from 'lucide-react'

interface User {
  id: number
  email: string
  user_roles?: {
    id: number
    name: string
  }
  location_id?: number
}

interface UserRole {
  id: number
  name: string
  description: string
}

export function AdminUserRoleManager() {
  const permissions = usePermissions()
  const supabase = createClient()

  const [users, setUsers] = useState<User[]>([])
  const [roles, setRoles] = useState<UserRole[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [updating, setUpdating] = useState<number | null>(null)
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null)

  // Only admins can access this
  if (!permissions.canAccessAdmin()) {
    return null
  }

  useEffect(() => {
    fetchUsersAndRoles()
  }, [])

  const fetchUsersAndRoles = async () => {
    try {
      setIsLoading(true)
      
      // Fetch active users with their current roles
      const { data: usersData, error: usersError } = await supabase
        .from('qcc_users')
        .select('id, email, user_roles(id, name), location_id')
        .order('email', { ascending: true })

      if (usersError) throw usersError
      setUsers(usersData || [])

      // Fetch all active roles from the database
      const { data: rolesData, error: rolesError } = await supabase
        .from('user_roles')
        .select('id, name, description')
        .eq('active', true)
        .order('name', { ascending: true })

      if (rolesError) throw rolesError
      setRoles(rolesData || [])
    } catch (error) {
      console.error('Error fetching users and roles:', error)
      setMessage({ type: 'error', text: 'Failed to load users and roles' })
    } finally {
      setIsLoading(false)
    }
  }

  const handleRoleChange = async (userId: number, roleId: number) => {
    try {
      setUpdating(userId)

      const { error } = await supabase
        .from('qcc_users')
        .update({ role_id: roleId })
        .eq('id', userId)

      if (error) throw error

      setMessage({ type: 'success', text: 'User role updated successfully' })
      setTimeout(() => setMessage(null), 3000)

      // Update local state with the new role from database
      const updatedRole = roles.find((r) => r.id === roleId)
      setUsers((prevUsers) =>
        prevUsers.map((user) =>
          user.id === userId
            ? {
                ...user,
                user_roles: updatedRole || user.user_roles,
              }
            : user
        )
      )
    } catch (error) {
      console.error('Error updating user role:', error)
      setMessage({ type: 'error', text: 'Failed to update user role' })
    } finally {
      setUpdating(null)
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle>User Role Management</CardTitle>
          <CardDescription>
            Manage user roles and permissions for the approval workflow
          </CardDescription>
        </CardHeader>
        <CardContent>
          {message && (
            <Alert variant={message.type === 'success' ? 'default' : 'destructive'} className="mb-4">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{message.text}</AlertDescription>
            </Alert>
          )}

          {isLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader className="h-6 w-6 animate-spin text-gray-400" />
            </div>
          ) : users.length === 0 ? (
            <p className="text-center text-gray-500 py-8">No users found</p>
          ) : (
            <div className="space-y-3 max-h-96 overflow-y-auto">
              {users.map((user) => (
                <div
                  key={user.id}
                  className="flex items-center justify-between p-3 border rounded-lg hover:bg-gray-50"
                >
                  <div>
                    <p className="font-medium">{user.email}</p>
                    <p className="text-xs text-gray-500">ID: {user.id}</p>
                  </div>
                  <Select
                    value={user.user_roles?.id?.toString() || ''}
                    onValueChange={(value) => handleRoleChange(user.id, parseInt(value))}
                    disabled={updating === user.id}
                  >
                    <SelectTrigger className="w-48">
                      <SelectValue>
                        {user.user_roles?.name || 'Select role'}
                      </SelectValue>
                    </SelectTrigger>
                    <SelectContent>
                      {roles.map((role) => (
                        <SelectItem key={role.id} value={role.id.toString()}>
                          {role.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Available Roles</CardTitle>
          <CardDescription>Role hierarchy and permissions</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            {roles.length === 0 ? (
              <p className="text-center text-gray-500 py-4">No active roles available</p>
            ) : (
              roles.map((role) => (
                <div key={role.id} className="p-3 border rounded-lg">
                  <p className="font-medium">{role.name}</p>
                  <p className="text-sm text-gray-600">{role.description || 'No description'}</p>
                </div>
              ))
            )}
          </div>
        </CardContent>
                )}
                {role.name === 'Regional Manager' && (
                  <p className="text-xs text-blue-600 mt-1">✓ Can approve district requests</p>
                )}
                {role.name === 'Officer in Charge' && (
                  <p className="text-xs text-blue-600 mt-1">✓ Can create requests and view all</p>
                )}
                {role.name === 'Staff' && (
                  <p className="text-xs text-blue-600 mt-1">✓ Can create and view own requests only</p>
                )}
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
