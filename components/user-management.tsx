"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { formatDateToDDMMYYYY } from "@/lib/date-formatter"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Badge } from "@/components/ui/badge"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { SortableTable, type SortableColumn } from "@/components/sortable-table"
import { SearchableSelect } from "@/components/searchable-select"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Plus, Edit, Trash2, Users, Mail, BadgeIcon as IdCard, MapPin, Eye, Search, Key, Moon, Sun, RotateCcw, Toggle2 } from "lucide-react"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { toast } from "sonner"

interface User {
  id: number
  full_name: string
  email: string
  employee_id: string
  role_id: number
  location_id: number
  region_id: number
  department: string
  status: string
  created_at: string
  updated_at: string
  user_roles?: {
    name: string
    description: string
  }
  qcc_locations?: {
    name: string
    type: string
  }
}

interface Role {
  id: number
  name: string
  description: string
}

interface Location {
  id: number
  name: string
  type: string
    region_id?: number
}

interface UserManagementProps {
  /** Staff mode hides Add/Export/Import but allows editing location, region, status, and deleting */
  staffMode?: boolean
}

export function UserManagement({ staffMode = false }: UserManagementProps) {
  const [users, setUsers] = useState<User[]>([])
  const [deactivatedUsers, setDeactivatedUsers] = useState<User[]>([])
  const [deactivatedLoading, setDeactivatedLoading] = useState(false)
  const [filteredUsers, setFilteredUsers] = useState<User[]>([])
  const [activeTab, setActiveTab] = useState(staffMode ? "mystaff" : "active")
  const [roles, setRoles] = useState<Role[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [departments, setDepartments] = useState<{ id: number; name: string }[]>([])
  const [zones, setZones] = useState<{ id: number; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [dialogOpen, setDialogOpen] = useState(false)
  const [viewDialogOpen, setViewDialogOpen] = useState(false)
  const [passwordResetDialogOpen, setPasswordResetDialogOpen] = useState(false)
  const [editingUser, setEditingUser] = useState<User | null>(null)
  const [viewingUser, setViewingUser] = useState<User | null>(null)
  const [searchTerm, setSearchTerm] = useState("")
  const [statusFilter, setStatusFilter] = useState("all")
  const [roleFilter, setRoleFilter] = useState("all")
  const [theme, setTheme] = useState<"light" | "dark">("light")
  
  // Current logged-in user and their staff (for supervisors)
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [myStaff, setMyStaff] = useState<User[]>([])
  const [myStaffLoading, setMyStaffLoading] = useState(false)
  const [editStaffDialogOpen, setEditStaffDialogOpen] = useState(false)
  const [editingStaffMember, setEditingStaffMember] = useState<User | null>(null)
  const [staffFormData, setStaffFormData] = useState({ full_name: "", department: "" })

  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    employee_id: "",
    role_id: "",
    location_id: "",
    zone_id: "",
    department: "",
    password: "",
  })

  const [passwordResetData, setPasswordResetData] = useState({
    newPassword: "",
    confirmPassword: "",
  })

  useEffect(() => {
    loadUsers()
    loadRoles()
    loadLocations()
    loadDepartments()
    loadZones()
    loadCurrentUser()
    const savedTheme = localStorage.getItem("theme") as "light" | "dark" | null
    if (savedTheme) { setTheme(savedTheme); applyTheme(savedTheme) }
  }, [])

  useEffect(() => {
    if (activeTab === "deactivated") loadDeactivatedUsers()
    if (activeTab === "mystaff" && currentUser) loadMyStaff()
  }, [activeTab, currentUser])

  const applyTheme = (themeName: "light" | "dark") => {
    const html = document.documentElement
    if (themeName === "dark") {
      html.classList.add("dark")
    } else {
      html.classList.remove("dark")
    }
    localStorage.setItem("theme", themeName)
  }

  const toggleTheme = () => {
    const newTheme = theme === "light" ? "dark" : "light"
    setTheme(newTheme)
    applyTheme(newTheme)
  }

  useEffect(() => {
    filterUsers()
  }, [users, searchTerm, statusFilter, roleFilter])

  const filterUsers = () => {
    let filtered = users

    if (searchTerm) {
      filtered = filtered.filter(
        (user) =>
          user.full_name.toLowerCase().includes(searchTerm.toLowerCase()) ||
          user.email.toLowerCase().includes(searchTerm.toLowerCase()) ||
          user.employee_id.toLowerCase().includes(searchTerm.toLowerCase()),
      )
    }

    if (statusFilter !== "all") {
      filtered = filtered.filter((user) => user.status === statusFilter)
    }

    if (roleFilter !== "all") {
      filtered = filtered.filter((user) => user.role_id.toString() === roleFilter)
    }

    setFilteredUsers(filtered)
  }

  const loadUsers = async () => {
    try {
      const supabase = createClient()

      // Get current user from localStorage to scope the query
      const storedUser = localStorage.getItem("qcc_user")
      const currentUserData = storedUser ? JSON.parse(storedUser) : null

      // Fetch current user's full profile with role to determine scope
      let scopedCurrentUser: any = null
      if (currentUserData?.id) {
        const { data: cu } = await supabase
          .from("qcc_users")
          .select("*, user_roles(*)")
          .eq("id", currentUserData.id)
          .single()
        scopedCurrentUser = cu
      }

      let query = supabase
        .from("qcc_users")
        .select("*")
        .eq("is_deactivated", false)
        .order("created_at", { ascending: false })

      // Scope to the viewer's location/region/zone based on their role
      if (scopedCurrentUser) {
        const roleName = scopedCurrentUser.user_roles?.name?.toLowerCase() || ""
        if (roleName.includes("regional manager")) {
          // Regional Manager sees only users in their region
          if (scopedCurrentUser.region_id) {
            query = query.eq("region_id", scopedCurrentUser.region_id)
          }
        } else if (roleName.includes("district officer")) {
          // District Officer sees only users at their location
          if (scopedCurrentUser.location_id) {
            query = query.eq("location_id", scopedCurrentUser.location_id)
          }
        } else if (roleName.includes("hod") || roleName.includes("head of department")) {
          // HOD sees only users within the same department and same location
          if (scopedCurrentUser.location_id) {
            query = query.eq("location_id", scopedCurrentUser.location_id)
          }
          if (scopedCurrentUser.department) {
            query = query.eq("department", scopedCurrentUser.department)
          }
        } else if (roleName.includes("zonal")) {
          // Zonal Officer sees users in their zone
          if (scopedCurrentUser.zone_id) {
            query = query.eq("zone_id", scopedCurrentUser.zone_id)
          } else if (scopedCurrentUser.location_id) {
            query = query.eq("location_id", scopedCurrentUser.location_id)
          }
        }
        // Admin/Executive roles see all users — no filter applied
      }

      const { data: usersData, error: usersError } = await query

      if (usersError) {
        console.error("Error loading users:", usersError)
        throw usersError
      }

      const { data: rolesData, error: rolesError } = await supabase.from("user_roles").select("*")
      if (rolesError) console.error("Error loading roles for users:", rolesError)

      const { data: locationsData, error: locationsError } = await supabase.from("qcc_locations").select("*")
      if (locationsError) console.error("Error loading locations for users:", locationsError)

      // Create lookup maps
      const rolesMap = new Map()
      if (rolesData) {
        rolesData.forEach((role) => {
          rolesMap.set(role.id, role)
        })
      }

      const locationsMap = new Map()
      if (locationsData) {
        locationsData.forEach((location) => {
          locationsMap.set(location.id, location)
        })
      }

      // Enrich users with related data
      const enrichedUsers = (usersData || []).map((user) => ({
        ...user,
        user_roles: rolesMap.get(user.role_id) || null,
        qcc_locations: locationsMap.get(user.location_id) || null,
      }))

      setUsers(enrichedUsers)
    } catch (error) {
      console.error("Error loading users:", error)
      toast.error("Failed to load users. Please try again.", {
        position: "bottom-left",
      })
    } finally {
      setLoading(false)
    }
  }

  const loadRoles = async () => {
    try {
      const supabase = createClient()
      const { data, error } = await supabase.from("user_roles").select("*").eq("active", true)

      if (error) throw error
      setRoles(data || [])
    } catch (error) {
      console.error("Error loading roles:", error)
    }
  }

  const loadLocations = async () => {
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("qcc_locations")
        .select("id, name, type, region_id, zone_id, zones(name)")
        .eq("active", true)
        .order("name", { ascending: true })

      if (error) throw error
      setLocations(data || [])
    } catch (error) {
      console.error("Error loading locations:", error)
    }
  }

  const loadDepartments = async () => {
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("departments")
        .select("id, name")
        .eq("is_active", true)
        .order("name", { ascending: true })
      if (error) throw error
      setDepartments(data || [])
    } catch (error) {
      console.error("Error loading departments:", error)
    }
  }

  const loadZones = async () => {
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("zones")
        .select("id, name")
        .eq("active", true)
        .order("name", { ascending: true })
      if (error) throw error
      setZones(data || [])
    } catch (error) {
      console.error("Error loading zones:", error)
    }
  }

  // Load current logged-in user
  const loadCurrentUser = async () => {
    try {
      const supabase = createClient()
      // Get the user from session/local storage
      const storedUser = localStorage.getItem("qcc_user")
      if (!storedUser) return
      
      const userData = JSON.parse(storedUser)
      const { data: user, error } = await supabase
        .from("qcc_users")
        .select("*, user_roles(*), qcc_locations(*)")
        .eq("id", userData.id)
        .single()
      
      if (error) throw error
      setCurrentUser(user)
    } catch (error) {
      console.error("Error loading current user:", error)
    }
  }

  // Supervisory roles that can view/edit their staff
  const supervisoryRoles = ["HOD", "Head of Department", "Regional Manager", "District Officer", "Zonal Officer", "Zonal Head"]
  
  const canViewMyStaff = currentUser?.user_roles?.name && 
    supervisoryRoles.some(role => currentUser.user_roles?.name?.toLowerCase().includes(role.toLowerCase()))

  // Load staff under current user based on their role
  const loadMyStaff = async () => {
    if (!currentUser) return
    setMyStaffLoading(true)
    
    try {
      const supabase = createClient()
      const roleName = currentUser.user_roles?.name?.toLowerCase() || ""
      const isHodRole = roleName.includes("hod") || roleName.includes("head of department")
      const isRegionalManagerRole = roleName.includes("regional manager")
      const isDistrictOfficerRole = roleName.includes("district officer")
      const isZonalRole = roleName.includes("zonal")

      let effectiveRegionId = Number(currentUser.region_id || currentUser.qcc_locations?.region_id || 0) || null
      if (isRegionalManagerRole && !effectiveRegionId && currentUser.location_id) {
        const { data: locationRow } = await supabase
          .from("qcc_locations")
          .select("region_id")
          .eq("id", currentUser.location_id)
          .maybeSingle()

        effectiveRegionId = Number(locationRow?.region_id || 0) || null
      }

      // Fail closed: RM without a mapped region must not see all users.
      if (isRegionalManagerRole && !effectiveRegionId) {
        console.warn("[v0] Regional Manager has no region mapping; returning empty My Staff list")
        setMyStaff([])
        return
      }

      let scopedLocationIds: number[] = []

      if (isRegionalManagerRole && effectiveRegionId) {
        const { data: regionLocs, error: regionLocsError } = await supabase
          .from("qcc_locations")
          .select("id")
          .eq("region_id", effectiveRegionId)

        if (regionLocsError) throw regionLocsError
        scopedLocationIds = (regionLocs || []).map((l: any) => Number(l.id)).filter(Boolean)
      } else if (isDistrictOfficerRole) {
        if (currentUser.location_id) {
          scopedLocationIds.push(Number(currentUser.location_id))
        }

        // Include child locations under the district location where configured.
        if (currentUser.location_id) {
          const { data: districtChildren, error: districtChildrenError } = await supabase
            .from("qcc_locations")
            .select("id")
            .eq("parent_location_id", currentUser.location_id)

          if (districtChildrenError) throw districtChildrenError
          scopedLocationIds.push(...(districtChildren || []).map((l: any) => Number(l.id)).filter(Boolean))
        }

        // Some districts are grouped by zone instead of parent_location_id.
        if (currentUser.zone_id) {
          const { data: zoneLocs, error: zoneLocsError } = await supabase
            .from("qcc_locations")
            .select("id")
            .eq("zone_id", currentUser.zone_id)

          if (zoneLocsError) throw zoneLocsError
          scopedLocationIds.push(...(zoneLocs || []).map((l: any) => Number(l.id)).filter(Boolean))
        }
      } else if (isZonalRole && currentUser.zone_id) {
        const { data: zoneLocs, error: zoneLocsError } = await supabase
          .from("qcc_locations")
          .select("id")
          .eq("zone_id", currentUser.zone_id)

        if (zoneLocsError) throw zoneLocsError
        scopedLocationIds = (zoneLocs || []).map((l: any) => Number(l.id)).filter(Boolean)
      } else if (isHodRole) {
        // HOD sees only users at the same location.
        if (currentUser.location_id) {
          scopedLocationIds = [Number(currentUser.location_id)]
        }
      }

      scopedLocationIds = Array.from(new Set(scopedLocationIds))
      
      let query = supabase
        .from("qcc_users")
        .select("*, user_roles(*), qcc_locations(*)")
        .eq("is_deactivated", false)
        .neq("id", currentUser.id)

      if (scopedLocationIds.length > 0) {
        query = query.in("location_id", scopedLocationIds)
      } else if (isRegionalManagerRole && effectiveRegionId) {
        // Fallback for legacy data where location rows are incomplete.
        query = query.eq("region_id", effectiveRegionId)
      } else if (isZonalRole && currentUser.zone_id) {
        query = query.eq("zone_id", currentUser.zone_id)
      } else if (isDistrictOfficerRole && currentUser.location_id) {
        query = query.eq("location_id", currentUser.location_id)
      }

      // Department-level supervision requirement only for HOD.
      if (isHodRole && currentUser.department) {
        query = query.ilike("department", currentUser.department)
      }
      
      const { data, error } = await query.order("full_name")
      
      if (error) throw error
      setMyStaff(data || [])
    } catch (error) {
      console.error("Error loading my staff:", error)
      toast.error("Failed to load staff members.", { position: "bottom-left" })
    } finally {
      setMyStaffLoading(false)
    }
  }

  // Handle editing staff member (name and department only)
  const handleEditStaffMember = (staff: User) => {
    setEditingStaffMember(staff)
    setStaffFormData({ full_name: staff.full_name, department: staff.department || "" })
    setEditStaffDialogOpen(true)
  }

  const handleSaveStaffEdit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingStaffMember) return
    
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("qcc_users")
        .update({
          full_name: staffFormData.full_name,
          department: staffFormData.department,
          updated_at: new Date().toISOString(),
        })
        .eq("id", editingStaffMember.id)
      
      if (error) throw error
      
      toast.success(`Updated "${staffFormData.full_name}" successfully.`, { position: "bottom-left" })
      setEditStaffDialogOpen(false)
      setEditingStaffMember(null)
      loadMyStaff()
      loadUsers()
    } catch (error) {
      console.error("Error updating staff:", error)
      toast.error("Failed to update staff member.", { position: "bottom-left" })
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    try {
      const supabase = createClient()

      if (editingUser) {
        const updateData: any = {
          full_name: formData.full_name,
          email: formData.email,
          employee_id: formData.employee_id,
          role_id: Number.parseInt(formData.role_id),
          location_id: Number.parseInt(formData.location_id),
          department: formData.department,
          updated_at: new Date().toISOString(),
        }
        
        // Add zone_id if the selected role is "Zonal Officer"
        const selectedRole = roles.find(r => r.id.toString() === formData.role_id)
        if (selectedRole?.name === "Zonal Officer" && formData.zone_id) {
          updateData.zone_id = Number.parseInt(formData.zone_id)
        }
        
        const { error } = await supabase
          .from("qcc_users")
          .update(updateData)
          .eq("id", editingUser.id)

        if (error) throw error

        try {
          const raw = localStorage.getItem("qcc_user")
          if (raw) {
            const cachedUser = JSON.parse(raw)
            if (String(cachedUser?.id) === String(editingUser.id)) {
              const selectedRole = roles.find(r => r.id.toString() === formData.role_id)
              const syncedUser = {
                ...cachedUser,
                full_name: formData.full_name,
                email: formData.email,
                employee_id: formData.employee_id,
                role_id: Number.parseInt(formData.role_id),
                location_id: Number.parseInt(formData.location_id),
                department: formData.department,
                user_roles: {
                  ...(cachedUser?.user_roles || {}),
                  id: Number.parseInt(formData.role_id),
                  name: selectedRole?.name || cachedUser?.user_roles?.name,
                },
              }
              localStorage.setItem("qcc_user", JSON.stringify(syncedUser))
              window.dispatchEvent(new Event("qcc-user-updated"))
            }
          }
        } catch (syncError) {
          console.warn("[v0] Failed to sync edited user to local cache:", syncError)
        }

        toast.success("User updated successfully.", {
          position: "bottom-left",
        })
      } else {
        const insertData: any = {
          full_name: formData.full_name,
          email: formData.email,
          employee_id: formData.employee_id,
          role_id: Number.parseInt(formData.role_id),
          location_id: Number.parseInt(formData.location_id),
          department: formData.department,
          password_hash: formData.password, // In production, hash this
          status: "active",
        }
        
        // Add zone_id if the selected role is "Zonal Officer"
        const selectedRole = roles.find(r => r.id.toString() === formData.role_id)
        if (selectedRole?.name === "Zonal Officer" && formData.zone_id) {
          insertData.zone_id = Number.parseInt(formData.zone_id)
        }
        
        const { error } = await supabase.from("qcc_users").insert(insertData)

        if (error) throw error

        toast.success("User created successfully.", {
          position: "bottom-left",
        })
      }

      setDialogOpen(false)
      setEditingUser(null)
      resetForm()
      loadUsers()
    } catch (error) {
      console.error("Error saving user:", error)
      toast.error("Failed to save user. Please try again.", {
        position: "bottom-left",
      })
    }
  }

  const handlePasswordReset = async (e: React.FormEvent) => {
    e.preventDefault()

    if (passwordResetData.newPassword !== passwordResetData.confirmPassword) {
      toast.error("Passwords do not match.", {
        position: "bottom-left",
      })
      return
    }

    if (!editingUser) return

    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("qcc_users")
        .update({
          password_hash: passwordResetData.newPassword, // In production, hash this
          updated_at: new Date().toISOString(),
        })
        .eq("id", editingUser.id)

      if (error) throw error

      toast.success("Password reset successfully.", {
        position: "bottom-left",
      })

      setPasswordResetDialogOpen(false)
      setPasswordResetData({ newPassword: "", confirmPassword: "" })
      setEditingUser(null)
    } catch (error) {
      console.error("Error resetting password:", error)
      toast.error("Failed to reset password. Please try again.", {
        position: "bottom-left",
      })
    }
  }

  const resetForm = () => {
    setFormData({
      full_name: "",
      email: "",
      employee_id: "",
      role_id: "",
      location_id: "",
      department: "",
      password: "",
    })
  }

  const handleEdit = (user: User) => {
    setEditingUser(user)
    setFormData({
      full_name: user.full_name,
      email: user.email,
      employee_id: user.employee_id,
      role_id: user.role_id.toString(),
      location_id: user.location_id.toString(),
      department: user.department,
      password: "",
    })
    setDialogOpen(true)
  }

  const handleView = (user: User) => {
    setViewingUser(user)
    setViewDialogOpen(true)
  }

  const handlePasswordResetOpen = (user: User) => {
    setEditingUser(user)
    setPasswordResetData({ newPassword: "", confirmPassword: "" })
    setPasswordResetDialogOpen(true)
  }

  const handleDelete = async (userId: number) => {
    if (!confirm("Are you sure you want to deactivate this user?")) return

    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("qcc_users")
        .update({ 
          is_deactivated: true,
          deactivated_at: new Date().toISOString(),
          updated_at: new Date().toISOString()
        })
        .eq("id", userId)

      if (error) throw error

      toast.success("User deactivated successfully.", { position: "bottom-left" })
      loadUsers()
    } catch (error) {
      console.error("Error deactivating user:", error)
      toast.error("Failed to deactivate user. Please try again.", { position: "bottom-left" })
    }
  }

  const loadDeactivatedUsers = async () => {
    try {
      setDeactivatedLoading(true)
      const supabase = createClient()

      // Scope deactivated users to the viewer's location/region
      const storedUser = localStorage.getItem("qcc_user")
      const currentUserData = storedUser ? JSON.parse(storedUser) : null
      let scopedCurrentUser: any = null
      if (currentUserData?.id) {
        const { data: cu } = await supabase
          .from("qcc_users")
          .select("*, user_roles(*)")
          .eq("id", currentUserData.id)
          .single()
        scopedCurrentUser = cu
      }

      let query = supabase
        .from("qcc_users")
        .select("*")
        .eq("is_deactivated", true)
        .order("full_name")

      if (scopedCurrentUser) {
        const roleName = scopedCurrentUser.user_roles?.name?.toLowerCase() || ""
        if (roleName.includes("regional manager") && scopedCurrentUser.region_id) {
          query = query.eq("region_id", scopedCurrentUser.region_id)
        } else if (roleName.includes("district officer") && scopedCurrentUser.location_id) {
          query = query.eq("location_id", scopedCurrentUser.location_id)
        } else if (roleName.includes("hod") || roleName.includes("head of department")) {
          if (scopedCurrentUser.location_id) query = query.eq("location_id", scopedCurrentUser.location_id)
          if (scopedCurrentUser.department) query = query.eq("department", scopedCurrentUser.department)
        } else if (roleName.includes("zonal")) {
          if (scopedCurrentUser.zone_id) query = query.eq("zone_id", scopedCurrentUser.zone_id)
          else if (scopedCurrentUser.location_id) query = query.eq("location_id", scopedCurrentUser.location_id)
        }
      }

      const { data: usersData, error } = await query
      if (error) throw error

      const { data: rolesData } = await supabase.from("user_roles").select("*")
      const { data: locationsData } = await supabase.from("qcc_locations").select("*")
      const rolesMap = new Map((rolesData || []).map((r) => [r.id, r]))
      const locationsMap = new Map((locationsData || []).map((l) => [l.id, l]))

      const enriched = (usersData || []).map((u) => ({
        ...u,
        user_roles: rolesMap.get(u.role_id) || null,
        qcc_locations: locationsMap.get(u.location_id) || null,
      }))
      setDeactivatedUsers(enriched)
    } catch (error) {
      toast.error("Failed to load deactivated users.", { position: "bottom-left" })
    } finally {
      setDeactivatedLoading(false)
    }
  }

  const handleRestoreUser = async (userId: number, userName: string) => {
    if (!confirm(`Restore "${userName}" and reactivate their account?`)) return
    try {
      const supabase = createClient()
      const { error } = await supabase
        .from("qcc_users")
        .update({ 
          is_deactivated: false,
          deactivated_at: null,
          updated_at: new Date().toISOString() 
        })
        .eq("id", userId)
      if (error) throw error
      toast.success(`"${userName}" has been restored successfully.`, { position: "bottom-left" })
      loadDeactivatedUsers()
      loadUsers()
    } catch (error) {
      toast.error("Failed to restore user.", { position: "bottom-left" })
    }
  }

  const handleToggleStatus = async (userId: number, userName: string, currentStatus: string) => {
    try {
      const supabase = createClient()
      // Toggle between active and inactive (is_deactivated true/false)
      const isCurrentlyActive = currentStatus === "active"
      const newIsDeactivated = isCurrentlyActive
      
      const { error } = await supabase
        .from("qcc_users")
        .update({ 
          is_deactivated: newIsDeactivated,
          deactivated_at: newIsDeactivated ? new Date().toISOString() : null,
          updated_at: new Date().toISOString()
        })
        .eq("id", userId)
      
      if (error) throw error
      
      const newStatus = newIsDeactivated ? "inactive" : "active"
      toast.success(`"${userName}" is now ${newStatus}.`, { position: "bottom-left" })
      loadUsers()
      loadDeactivatedUsers()
    } catch (error) {
      console.error("[v0] Toggle status error:", error)
      toast.error(`Failed to update user status.`, { position: "bottom-left" })
    }
  }

  if (loading) {
    return (
      <Card className="slack-shadow border-border/50 bg-card/50 backdrop-blur-sm">
        <CardContent className="p-6">
          <div className="flex items-center justify-center">
            <div className="text-muted-foreground">Loading users...</div>
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="slack-shadow border-border/50 bg-card/50 backdrop-blur-sm">
      <CardHeader className="pb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
              <Users className="h-5 w-5 text-primary" />
            </div>
            <div>
              <CardTitle className="text-lg font-semibold text-foreground">User Management</CardTitle>
              <CardDescription className="text-sm text-muted-foreground">
                Manage system users and their roles
              </CardDescription>
            </div>
          </div>
          {/* Toolbar: Export / Import / Add User / Theme toggle — all in one row */}
          <div className="flex items-center gap-2 flex-wrap">
            {!staffMode && (
              <>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const supabase = createClient()
                    const { data, error } = await supabase.from("qcc_users").select("*")
                    if (error) { toast.error("Error exporting users: " + error.message); return }
                    const csvRows = [
                      ["id","full_name","email","employee_id","role_id","location_id","department","status","created_at","updated_at"],
                      ...(data || []).map((u) => [u.id,u.full_name,u.email,u.employee_id,u.role_id,u.location_id,u.department,u.status,u.created_at,u.updated_at]),
                    ]
                    const csvContent = csvRows.map((row) => row.map((v) => `"${String(v ?? "").replace(/"/g,'""')}"`).join(",")).join("\n")
                    const blob = new Blob([csvContent], { type: "text/csv" })
                    const url = window.URL.createObjectURL(blob)
                    const a = document.createElement("a"); a.href = url; a.download = "users.csv"
                    document.body.appendChild(a); a.click(); document.body.removeChild(a)
                    window.URL.revokeObjectURL(url)
                  }}
                  className="gap-2"
                >
                  Export CSV
                </Button>

                <Button size="sm" variant="outline" asChild className="gap-2">
                  <label className="cursor-pointer">
                    Import CSV
                    <input
                      type="file"
                      accept=".csv"
                      style={{ display: "none" }}
                      onChange={async (e) => {
                        const file = e.target.files?.[0]; if (!file) return
                        const text = await file.text()
                        const lines = text.split("\n").filter(Boolean)
                        const [header, ...rows] = lines
                        const columns = header.split(",").map((h) => h.replace(/"/g,"").trim())
                        const users = rows.map((row) => {
                          const values = row.split(",").map((v) => v.replace(/"/g,"").trim())
                          const obj: Record<string,string> = {}
                          columns.forEach((col, idx) => { obj[col] = values[idx] })
                          return obj
                        })
                        const supabase = createClient()
                        const { error } = await supabase.from("qcc_users").insert(users)
                        if (error) { toast.error("Error importing users: " + error.message) }
                        else { toast.success("Users imported successfully!"); loadUsers() }
                      }}
                    />
                  </label>
                </Button>
              </>
            )}

            <div className="flex-1" />

            <Button
              size="sm"
              variant="outline"
              onClick={toggleTheme}
              className="gap-2"
              title={`Switch to ${theme === "light" ? "dark" : "light"} mode`}
            >
              {theme === "light" ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
            </Button>

            {!staffMode && (
              <Button
                size="sm"
                onClick={() => {
                  setEditingUser(null)
                  setFormData({ full_name:"", email:"", employee_id:"", role_id:"", location_id:"", department:"", password:"" })
                  setDialogOpen(true)
                }}
                className="gap-2 bg-primary hover:bg-primary/90"
              >
                <Plus className="h-4 w-4" />
                Add User
              </Button>
            )}
          </div>
        </div>
        <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
            <DialogContent className="max-w-md slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
              <DialogHeader className="space-y-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                    <Users className="h-5 w-5 text-primary" />
                  </div>
                  <div>
                    <DialogTitle className="text-lg font-semibold">
                      {editingUser ? "Edit User" : "Add New User"}
                    </DialogTitle>
                    <DialogDescription className="text-sm text-muted-foreground">
                      {editingUser ? "Update user information" : "Create a new user account"}
                    </DialogDescription>
                  </div>
                </div>
              </DialogHeader>
              <form onSubmit={handleSubmit} className="space-y-4">
                {staffMode && editingUser && (
                  <div className="text-xs text-muted-foreground bg-muted/50 p-2 rounded-md">
                    You can update name, email, and employee ID. Location, region, status, and deletion are restricted.
                  </div>
                )}
                <div className="space-y-2">
                  <Label htmlFor="full_name" className="text-sm font-medium flex items-center gap-2">
                    <Users className="h-4 w-4 text-muted-foreground" />
                    Full Name *
                  </Label>
                  <Input
                    id="full_name"
                    value={formData.full_name}
                    onChange={(e) => setFormData({ ...formData, full_name: e.target.value })}
                    className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email" className="text-sm font-medium flex items-center gap-2">
                    <Mail className="h-4 w-4 text-muted-foreground" />
                    Email *
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="employee_id" className="text-sm font-medium flex items-center gap-2">
                    <IdCard className="h-4 w-4 text-muted-foreground" />
                    Employee ID *
                  </Label>
                  <Input
                    id="employee_id"
                    value={formData.employee_id}
                    onChange={(e) => setFormData({ ...formData, employee_id: e.target.value })}
                    className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="role" className="text-sm font-medium">
                    Role *
                  </Label>
                  <SearchableSelect
                    options={roles.map((r) => ({ value: r.id.toString(), label: r.name }))}
                    value={formData.role_id}
                    onValueChange={(value) => setFormData({ ...formData, role_id: value })}
                    placeholder="Select role"
                    searchPlaceholder="Search roles..."
                    emptyMessage="No roles found."
                    disabled={staffMode && !!editingUser}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="location" className="text-sm font-medium flex items-center gap-2">
                    <MapPin className="h-4 w-4 text-muted-foreground" />
                    Location *
                  </Label>
                  <SearchableSelect
                    options={locations.map((l) => ({
                      value: l.id.toString(),
                      label: l.zones?.name ? `${l.name} (${l.zones.name})` : l.name,
                    }))}
                    value={formData.location_id}
                    onValueChange={(value) => setFormData({ ...formData, location_id: value })}
                    placeholder="Select location"
                    searchPlaceholder="Search locations..."
                    emptyMessage="No locations found."
                    disabled={staffMode && !!editingUser}
                  />
                </div>

                {/* Show Zone field only for Zonal Officer role */}
                {(() => {
                  const selectedRole = roles.find(r => r.id.toString() === formData.role_id)
                  return selectedRole?.name === "Zonal Officer" ? (
                    <div className="space-y-2">
                      <Label htmlFor="zone" className="text-sm font-medium flex items-center gap-2">
                        <MapPin className="h-4 w-4 text-muted-foreground" />
                        Zone *
                      </Label>
                      <SearchableSelect
                        options={zones.map((z) => ({ value: z.id.toString(), label: z.name }))}
                        value={formData.zone_id}
                        onValueChange={(value) => setFormData({ ...formData, zone_id: value })}
                        placeholder="Select zone"
                        searchPlaceholder="Search zones..."
                        emptyMessage="No zones found."
                        disabled={staffMode && !!editingUser}
                      />
                    </div>
                  ) : null
                })()}

                <div className="space-y-2">
                  <Label htmlFor="department" className="text-sm font-medium">
                    Department *
                  </Label>
                  <SearchableSelect
                    options={departments.map((d) => ({ value: d.name, label: d.name }))}
                    value={formData.department}
                    onValueChange={(val) => setFormData({ ...formData, department: val })}
                    placeholder="Select department"
                    searchPlaceholder="Search departments..."
                    emptyMessage="No active departments found."
                  />
                </div>
                {!editingUser && (
                  <div className="space-y-2">
                    <Label htmlFor="password" className="text-sm font-medium flex items-center gap-2">
                      <Key className="h-4 w-4 text-muted-foreground" />
                      Password *
                    </Label>
                    <Input
                      id="password"
                      type="password"
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                      required
                    />
                  </div>
                )}
                <DialogFooter className="gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => setDialogOpen(false)}
                    className="bg-background/50 hover:bg-background border-border/50"
                  >
                    Cancel
                  </Button>
                  <Button type="submit" className="bg-primary hover:bg-primary/90">
                    {editingUser ? "Update User" : "Create User"}
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
      </CardHeader>
      <CardContent className="space-y-4">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="mb-2">
            {!staffMode && (
              <>
                <TabsTrigger value="active">
                  Active
                  <Badge variant="secondary" className="ml-2 text-xs">{filteredUsers.length}</Badge>
                </TabsTrigger>
                <TabsTrigger value="deactivated">
                  Deactivated
                  {deactivatedUsers.length > 0 && (
                    <Badge variant="outline" className="ml-2 text-xs">{deactivatedUsers.length}</Badge>
                  )}
                </TabsTrigger>
              </>
            )}
            {canViewMyStaff && (
              <TabsTrigger value="mystaff">
                My Staff
                {myStaff.length > 0 && (
                  <Badge variant="secondary" className="ml-2 text-xs">{myStaff.length}</Badge>
                )}
              </TabsTrigger>
            )}
          </TabsList>

          {!staffMode && (
            <TabsContent value="active" className="space-y-4">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="flex items-center gap-2 flex-1 max-w-sm">
            <Search className="h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search users..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="bg-background/50 border-border/50 focus:bg-background transition-colors"
            />
          </div>
          <div className="flex items-center gap-2">
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-32 bg-background/50 border-border/50">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Status</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
              </SelectContent>
            </Select>
            <Select value={roleFilter} onValueChange={setRoleFilter}>
              <SelectTrigger className="w-40 bg-background/50 border-border/50">
                <SelectValue placeholder="Role" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Roles</SelectItem>
                {roles.map((role) => (
                  <SelectItem key={role.id} value={role.id.toString()}>
                    {role.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="rounded-md border border-border/50 overflow-hidden">
          <SortableTable<User>
            columns={[
              {
                key: "full_name",
                label: "Name",
                sortable: true,
                filterable: true,
              },
              {
                key: "email",
                label: "Email",
                sortable: true,
                filterable: true,
              },
              {
                key: "employee_id",
                label: "Employee ID",
                sortable: true,
                filterable: true,
              },
              {
                key: "user_roles" as any,
                label: "Role",
                sortable: true,
                render: (value) => <Badge variant="secondary">{value?.name || "N/A"}</Badge>,
              },
              {
                key: "qcc_locations" as any,
                label: "Location",
                sortable: true,
                render: (value) => value?.name || "N/A",
              },
              {
                key: "department",
                label: "Department",
                sortable: true,
                filterable: true,
              },
              {
                key: "status",
                label: "Status",
                sortable: true,
                render: (value, row) => (
                  <Badge
                    variant={value === "active" ? "default" : "secondary"}
                    className="cursor-default"
                  >
                    {value}
                  </Badge>
                ),
              },
              {
                key: "id" as any,
                label: "Actions",
                sortable: false,
                render: (_value, row) => (
                  <div className="flex items-center gap-1">
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => { e.stopPropagation(); handleView(row) }}
                      className="h-8 w-8 p-0"
                      title="View user"
                    >
                      <Eye className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => { e.stopPropagation(); handleEdit(row) }}
                      className="h-8 w-8 p-0"
                      title="Edit user"
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => { e.stopPropagation(); handlePasswordResetOpen(row) }}
                      className="h-8 w-8 p-0"
                      title="Reset password"
                    >
                      <Key className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation()
                        handleToggleStatus(row.id, row.full_name, row.status)
                      }}
                      className="h-8 w-8 p-0"
                      title={row.status === "active" ? "Deactivate user" : "Activate user"}
                      disabled={staffMode}
                    >
                      <RotateCcw className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={(e) => { e.stopPropagation(); handleDelete(row.id) }}
                      className="h-8 w-8 p-0 text-destructive hover:text-destructive"
                      title="Delete user"
                      disabled={staffMode}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ),
              },
            ]}
            data={filteredUsers}
            title="User Management"
            showSearch={true}
            searchPlaceholder="Search users..."
            emptyMessage={
              searchTerm || statusFilter !== "all" || roleFilter !== "all"
                ? "No users match your search criteria."
                : "Start by adding your first user to the system."
            }
            pageSize={10}
            onRowClick={(user) => setViewingUser(user)}
          />
        </div>
          </TabsContent>
          )}

          {!staffMode && (
            <TabsContent value="deactivated">
            {deactivatedLoading ? (
              <div className="flex items-center justify-center py-8 text-muted-foreground">Loading deactivated users...</div>
            ) : deactivatedUsers.length === 0 ? (
              <div className="text-center py-8">
                <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                <h3 className="text-lg font-medium mb-2">No deactivated users</h3>
                <p className="text-muted-foreground">Deactivated users will appear here and can be restored.</p>
              </div>
            ) : (
              <div className="rounded-md border border-border/50 overflow-hidden">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Name</TableHead>
                      <TableHead>Email</TableHead>
                      <TableHead>Employee ID</TableHead>
                      <TableHead>Role</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {deactivatedUsers.map((user) => (
                      <TableRow key={user.id} className="opacity-75">
                        <TableCell className="font-medium">{user.full_name}</TableCell>
                        <TableCell>{user.email}</TableCell>
                        <TableCell>{user.employee_id}</TableCell>
                        <TableCell><Badge variant="secondary">{user.user_roles?.name}</Badge></TableCell>
                        <TableCell>{user.department}</TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button variant="ghost" size="sm" onClick={() => handleView(user)} className="h-8 w-8 p-0">
                              <Eye className="h-4 w-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="sm"
                              onClick={() => handleRestoreUser(user.id, user.full_name)}
                              className="h-8 w-8 p-0 text-primary hover:text-primary"
                              title="Restore user"
                            >
                              <RotateCcw className="h-4 w-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </TabsContent>
          )}

          {/* My Staff Tab - For supervisors to view/edit their subordinates */}
          {canViewMyStaff && (
            <TabsContent value="mystaff">
              {myStaffLoading ? (
                <div className="flex items-center justify-center py-8 text-muted-foreground">Loading your staff...</div>
              ) : myStaff.length === 0 ? (
                <div className="text-center py-8">
                  <Users className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
                  <h3 className="text-lg font-medium mb-2">No staff members found</h3>
                  <p className="text-muted-foreground">
                    {currentUser?.user_roles?.name?.toLowerCase().includes("hod") 
                      ? "No users are assigned to your department."
                      : currentUser?.user_roles?.name?.toLowerCase().includes("regional")
                      ? "No users are assigned to your region."
                      : currentUser?.user_roles?.name?.toLowerCase().includes("zonal")
                      ? "No users are assigned to your zone."
                      : "No users are assigned to your location."}
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <p className="text-sm text-muted-foreground">
                      Showing {myStaff.length} staff member{myStaff.length !== 1 ? "s" : ""} under your supervision.
                      <span className="ml-2 text-xs italic">(You can edit name and department only)</span>
                    </p>
                  </div>
                  <div className="rounded-md border border-border/50 overflow-hidden">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Name</TableHead>
                          <TableHead>Email</TableHead>
                          <TableHead>Employee ID</TableHead>
                          <TableHead>Role</TableHead>
                          <TableHead>Department</TableHead>
                          <TableHead>Location</TableHead>
                          <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {myStaff.map((staff) => (
                          <TableRow key={staff.id}>
                            <TableCell className="font-medium">{staff.full_name}</TableCell>
                            <TableCell>{staff.email}</TableCell>
                            <TableCell>{staff.employee_id}</TableCell>
                            <TableCell><Badge variant="secondary">{staff.user_roles?.name}</Badge></TableCell>
                            <TableCell>{staff.department}</TableCell>
                            <TableCell>{staff.qcc_locations?.name}</TableCell>
                            <TableCell className="text-right">
                              <div className="flex items-center justify-end gap-1">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleView(staff)}
                                  className="h-8 w-8 p-0"
                                  title="View details"
                                >
                                  <Eye className="h-4 w-4" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleEditStaffMember(staff)}
                                  className="h-8 w-8 p-0"
                                  title="Edit name/department"
                                >
                                  <Edit className="h-4 w-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}
            </TabsContent>
          )}
        </Tabs>
      </CardContent>

      {/* Edit Staff Dialog - Limited to name and department */}
      <Dialog open={editStaffDialogOpen} onOpenChange={setEditStaffDialogOpen}>
        <DialogContent className="max-w-md slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
          <DialogHeader className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Edit className="h-5 w-5 text-primary" />
              </div>
              <div>
                <DialogTitle className="text-lg font-semibold">Edit Staff Member</DialogTitle>
                <DialogDescription className="text-sm text-muted-foreground">
                  Update name and department only
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <form onSubmit={handleSaveStaffEdit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="staff_name" className="text-sm font-medium flex items-center gap-2">
                <Users className="h-4 w-4 text-muted-foreground" />
                Full Name
              </Label>
              <Input
                id="staff_name"
                value={staffFormData.full_name}
                onChange={(e) => setStaffFormData({ ...staffFormData, full_name: e.target.value })}
                className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="staff_department" className="text-sm font-medium">
                Department
              </Label>
              <SearchableSelect
                options={departments.map((d) => ({ value: d.name, label: d.name }))}
                value={staffFormData.department}
                onValueChange={(val) => setStaffFormData({ ...staffFormData, department: val })}
                placeholder="Select department"
                searchPlaceholder="Search departments..."
                emptyMessage="No departments found."
              />
            </div>
            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditStaffDialogOpen(false)}
                className="bg-background/50 hover:bg-background border-border/50"
              >
                Cancel
              </Button>
              <Button type="submit" className="bg-primary hover:bg-primary/90">
                Save Changes
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={viewDialogOpen} onOpenChange={setViewDialogOpen}>
        <DialogContent className="max-w-md slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
          <DialogHeader className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Eye className="h-5 w-5 text-primary" />
              </div>
              <div>
                <DialogTitle className="text-lg font-semibold">User Details</DialogTitle>
                <DialogDescription className="text-sm text-muted-foreground">
                  Complete user information
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          {viewingUser && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <strong>Full Name:</strong>
                  <div className="text-muted-foreground">{viewingUser.full_name}</div>
                </div>
                <div>
                  <strong>Employee ID:</strong>
                  <div className="text-muted-foreground">{viewingUser.employee_id}</div>
                </div>
                <div>
                  <strong>Email:</strong>
                  <div className="text-muted-foreground">{viewingUser.email}</div>
                </div>
                <div>
                  <strong>Department:</strong>
                  <div className="text-muted-foreground">{viewingUser.department}</div>
                </div>
                <div>
                  <strong>Role:</strong>
                  <div className="text-muted-foreground">{viewingUser.user_roles?.name}</div>
                </div>
                <div>
                  <strong>Location:</strong>
                  <div className="text-muted-foreground">{viewingUser.qcc_locations?.name}</div>
                </div>
                <div>
                  <strong>Region:</strong>
                  <div className="text-muted-foreground">
                    {viewingUser.region_id
                      ? `Region ${viewingUser.region_id}`
                      : viewingUser.qcc_locations?.region_id
                      ? `Region ${viewingUser.qcc_locations.region_id}`
                      : "N/A"}
                  </div>
                </div>
                <div>
                  <strong>Status:</strong>
                  <Badge variant={viewingUser.status === "active" ? "default" : "secondary"}>
                    {viewingUser.status}
                  </Badge>
                </div>
                <div>
                  <strong>Created:</strong>
                  <div className="text-muted-foreground">{formatDateToDDMMYYYY(viewingUser.created_at)}</div>
                </div>
              </div>
              {viewingUser.user_roles?.description && (
                <div>
                  <strong>Role Description:</strong>
                  <div className="text-muted-foreground text-sm mt-1">{viewingUser.user_roles.description}</div>
                </div>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setViewDialogOpen(false)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={passwordResetDialogOpen} onOpenChange={setPasswordResetDialogOpen}>
        <DialogContent className="max-w-md slack-shadow-lg border-border/50 bg-card/95 backdrop-blur-sm">
          <DialogHeader className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-lg bg-primary/10 flex items-center justify-center">
                <Key className="h-5 w-5 text-primary" />
              </div>
              <div>
                <DialogTitle className="text-lg font-semibold">Reset Password</DialogTitle>
                <DialogDescription className="text-sm text-muted-foreground">
                  Set a new password for {editingUser?.full_name}
                </DialogDescription>
              </div>
            </div>
          </DialogHeader>
          <form onSubmit={handlePasswordReset} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="newPassword" className="text-sm font-medium">
                New Password *
              </Label>
              <Input
                id="newPassword"
                type="password"
                value={passwordResetData.newPassword}
                onChange={(e) => setPasswordResetData({ ...passwordResetData, newPassword: e.target.value })}
                className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="confirmPassword" className="text-sm font-medium">
                Confirm Password *
              </Label>
              <Input
                id="confirmPassword"
                type="password"
                value={passwordResetData.confirmPassword}
                onChange={(e) => setPasswordResetData({ ...passwordResetData, confirmPassword: e.target.value })}
                className="bg-background/50 border-border/50 focus:bg-background transition-colors"
                required
              />
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setPasswordResetDialogOpen(false)}
                className="bg-background/50 hover:bg-background border-border/50"
              >
                Cancel
              </Button>
              <Button type="submit" className="bg-primary hover:bg-primary/90">
                Reset Password
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </Card>
  )
}
