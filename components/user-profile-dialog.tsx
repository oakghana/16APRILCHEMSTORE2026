"use client"

import type React from "react"
import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Eye, EyeOff, User, Mail, Briefcase, MapPin, Building2 } from "lucide-react"
import { toast } from "sonner"
import { showSuccessToast, showErrorToast } from "@/lib/toast-notifications"
import type { QCCUser } from "@/lib/auth"
import { createClient } from "@/lib/supabase/client"

interface UserProfileDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: QCCUser | null
}

export function UserProfileDialog({ open, onOpenChange, user }: UserProfileDialogProps) {
  const [activeTab, setActiveTab] = useState<"profile" | "password">("profile")
  const [showPassword, setShowPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [districts, setDistricts] = useState<any[]>([])
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: "",
    newPassword: "",
    confirmPassword: "",
  })

  // Load districts for Zonal Officers
  useEffect(() => {
    if (open && user?.user_roles?.name === "Zonal Officer" && user?.zone_id) {
      loadDistrictsForZone()
    }
  }, [open, user])

  const loadDistrictsForZone = async () => {
    try {
      const supabase = createClient()
      const { data, error } = await supabase
        .from("qcc_locations")
        .select("id, name, type")
        .eq("zone_id", user?.zone_id)
        .eq("type", "district")
        .eq("active", true)
        .order("name", { ascending: true })

      if (error) throw error
      setDistricts(data || [])
    } catch (error) {
      console.error("Error loading districts:", error)
      setDistricts([])
    }
  }

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!passwordForm.currentPassword || !passwordForm.newPassword || !passwordForm.confirmPassword) {
      showErrorToast.validationError()
      return
    }

    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      showErrorToast.operationFailed("New passwords do not match")
      return
    }

    if (passwordForm.newPassword.length < 6) {
      showErrorToast.operationFailed("Password must be at least 6 characters")
      return
    }

    if (passwordForm.currentPassword === passwordForm.newPassword) {
      showErrorToast.operationFailed("New password must be different from current password")
      return
    }

    setLoading(true)

    try {
      // Call server-side API to change password
      const response = await fetch("/api/change-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: user?.email,
          currentPassword: passwordForm.currentPassword,
          newPassword: passwordForm.newPassword,
        }),
      })

      const data = await response.json()

      if (!response.ok) {
        // Handle specific status codes
        if (response.status === 503) {
          showErrorToast.operationFailed("Password change service is currently unavailable. Please contact your administrator.")
        } else if (response.status === 401) {
          showErrorToast.operationFailed("Current password is incorrect")
        } else if (response.status === 404) {
          showErrorToast.operationFailed("User account not found")
        } else {
          showErrorToast.operationFailed(data.error || "Failed to change password. Please try again.")
        }
        setLoading(false)
        return
      }

      showSuccessToast.operationSuccess("Password changed successfully! Please log in with your new password on next login.")
      setPasswordForm({
        currentPassword: "",
        newPassword: "",
        confirmPassword: "",
      })
      setTimeout(() => {
        setActiveTab("profile")
      }, 2000)
    } catch (error: any) {
      console.error("Password change network error:", error)
      const errorMessage = error?.message || "Failed to change password. Please check your connection."
      showErrorToast.operationFailed(errorMessage)
    } finally {
      setLoading(false)
    }
  }

  const getLocationName = () => {
    return user?.qcc_locations?.name || "Not assigned"
  }

  const getUserInitials = () => {
    return user?.full_name
      ?.split(" ")
      .map((n) => n[0])
      .join("")
      .toUpperCase() || "U"
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-full bg-primary/10 flex items-center justify-center text-sm font-semibold text-primary">
              {getUserInitials()}
            </div>
            User Profile
          </DialogTitle>
          <DialogDescription>View and manage your profile information</DialogDescription>
        </DialogHeader>

        {/* Tab Navigation */}
        <div className="flex gap-2 border-b">
          <button
            onClick={() => setActiveTab("profile")}
            className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors ${
              activeTab === "profile"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Profile
          </button>
          <button
            onClick={() => setActiveTab("password")}
            className={`px-4 py-2 font-medium text-sm border-b-2 transition-colors ${
              activeTab === "password"
                ? "border-primary text-primary"
                : "border-transparent text-muted-foreground hover:text-foreground"
            }`}
          >
            Change Password
          </button>
        </div>

        {/* Profile Tab */}
        {activeTab === "profile" && (
          <div className="space-y-6">
            {/* Basic Information Card */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Basic Information</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-xs font-semibold text-muted-foreground flex items-center gap-2">
                      <User className="h-4 w-4" />
                      Full Name
                    </Label>
                    <p className="text-sm font-medium">{user?.full_name || "N/A"}</p>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-semibold text-muted-foreground flex items-center gap-2">
                      <Mail className="h-4 w-4" />
                      Email
                    </Label>
                    <p className="text-sm font-medium break-all">{user?.email || "N/A"}</p>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-semibold text-muted-foreground">Employee ID</Label>
                  <p className="text-sm font-medium">{user?.employee_id || "N/A"}</p>
                </div>
              </CardContent>
            </Card>

            {/* Organization Information Card */}
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Organization Details</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label className="text-xs font-semibold text-muted-foreground flex items-center gap-2">
                      <Briefcase className="h-4 w-4" />
                      Role
                    </Label>
                    <div>
                      <Badge variant="outline" className="font-medium">
                        {user?.user_roles?.name || "N/A"}
                      </Badge>
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label className="text-xs font-semibold text-muted-foreground flex items-center gap-2">
                      <MapPin className="h-4 w-4" />
                      Location
                    </Label>
                    <p className="text-sm font-medium">{getLocationName()}</p>
                  </div>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-semibold text-muted-foreground flex items-center gap-2">
                    <Building2 className="h-4 w-4" />
                    Department
                  </Label>
                  <p className="text-sm font-medium">{user?.department || "N/A"}</p>
                </div>
                <div className="space-y-2">
                  <Label className="text-xs font-semibold text-muted-foreground">Status</Label>
                  <Badge variant={user?.status === "active" ? "default" : "secondary"}>
                    {user?.status || "N/A"}
                  </Badge>
                </div>

                {/* Districts section for Zonal Officers */}
                {user?.user_roles?.name === "Zonal Officer" && districts.length > 0 && (
                  <div className="space-y-2 pt-2 border-t">
                    <Label className="text-xs font-semibold text-muted-foreground flex items-center gap-2">
                      <MapPin className="h-4 w-4" />
                      Districts Under This Zone
                    </Label>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                      {districts.map((district) => (
                        <Badge key={district.id} variant="secondary" className="justify-center">
                          {district.name}
                        </Badge>
                      ))}
                    </div>
                    {districts.length === 0 && (
                      <p className="text-xs text-muted-foreground">No districts assigned yet</p>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}

        {/* Password Tab */}
        {activeTab === "password" && (
          <form onSubmit={handlePasswordChange} className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Change Password</CardTitle>
                <CardDescription>Update your password to keep your account secure</CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="current-password" className="text-sm font-medium">
                    Current Password
                  </Label>
                  <div className="relative">
                    <Input
                      id="current-password"
                      type={showPassword ? "text" : "password"}
                      placeholder="Enter your current password"
                      value={passwordForm.currentPassword}
                      onChange={(e) =>
                        setPasswordForm({ ...passwordForm, currentPassword: e.target.value })
                      }
                      className="pr-10"
                      disabled={loading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="new-password" className="text-sm font-medium">
                    New Password
                  </Label>
                  <div className="relative">
                    <Input
                      id="new-password"
                      type={showNewPassword ? "text" : "password"}
                      placeholder="Enter your new password"
                      value={passwordForm.newPassword}
                      onChange={(e) => setPasswordForm({ ...passwordForm, newPassword: e.target.value })}
                      className="pr-10"
                      disabled={loading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showNewPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <p className="text-xs text-muted-foreground">Minimum 6 characters</p>
                </div>

                <div className="space-y-2">
                  <Label htmlFor="confirm-password" className="text-sm font-medium">
                    Confirm New Password
                  </Label>
                  <div className="relative">
                    <Input
                      id="confirm-password"
                      type={showConfirmPassword ? "text" : "password"}
                      placeholder="Confirm your new password"
                      value={passwordForm.confirmPassword}
                      onChange={(e) =>
                        setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })
                      }
                      className="pr-10"
                      disabled={loading}
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showConfirmPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </CardContent>
            </Card>

            <DialogFooter className="flex gap-2 justify-end">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
                disabled={loading}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={loading}>
                {loading ? "Updating..." : "Change Password"}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
