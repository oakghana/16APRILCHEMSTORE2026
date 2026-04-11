"use client"

import { useEffect, useState } from "react"
import dynamic from "next/dynamic"
import { useRouter } from "next/navigation"
import { useAuth } from "@/lib/auth"
import { useMessageDelivery } from "@/lib/hooks/use-message-delivery"
import { LazyLoadBoundary } from "@/lib/lazy-load"
import { Loader2, AlertTriangle } from 'lucide-react'
import Image from "next/image"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

// Lazy-load heavy components for better initial page load
const ChemicalDashboard = dynamic(
  () => import("@/components/chemical-dashboard").then((m) => ({ default: m.ChemicalDashboard })),
  {
    ssr: false,
    loading: () => (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-8 w-8 animate-spin text-green-600" />
          <p className="text-sm text-gray-600">Loading dashboard...</p>
        </div>
      </div>
    ),
  }
)
const UserOnboardingWorkflow = dynamic(
  () => import("@/components/user-onboarding-workflow").then((m) => ({ default: m.UserOnboardingWorkflow })),
  {
    ssr: false,
    loading: () => null,
  }
)
const WorkflowGuideDialog = dynamic(
  () => import("@/components/workflow-guide-dialog").then((m) => ({ default: m.WorkflowGuideDialog })),
  {
    ssr: false,
    loading: () => null,
  }
)

export default function HomePage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [showOnboarding, setShowOnboarding] = useState(false)
  const [showWorkflowGuide, setShowWorkflowGuide] = useState(false)
  
  // Load messages when user is authenticated
  useMessageDelivery(user)

  useEffect(() => {
    // Initialize theme from localStorage
    const savedTheme = localStorage.getItem("theme") as "light" | "dark" | null
    if (savedTheme) {
      const html = document.documentElement
      if (savedTheme === "dark") {
        html.classList.add("dark")
      } else {
        html.classList.remove("dark")
      }
    }
    setMounted(true)
  }, [])

  useEffect(() => {
    if (mounted && !loading) {
      if (!user) {
        router.push("/auth/login")
      } else {
        // Validate user has proper role and permissions
        if (!user.user_roles || !user.user_roles.permissions) {
          setAuthError("User role or permissions not properly configured")
          return
        }
        
        // Validate user status is active
        if (user.status !== "active") {
          setAuthError("User account is not active. Please contact administrator.")
          return
        }

        // Clear any previous auth errors
        setAuthError(null)

        // REMOVED: Automatic onboarding popup on login
        // Onboarding guide is now accessible via the notification bell icon
        // Only member messages will popup on login (handled by useMessageDelivery hook)
      }
    }
  }, [user, loading, mounted, router])

  // Onboarding handlers - now triggered via notification bell, not auto-popup
  const handleOnboardingClose = () => {
    setShowOnboarding(false)
  }

  // Show loading screen while initializing
  if (!mounted || loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 via-white to-amber-50 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Image 
            src="/logo.png" 
            alt="QCC Logo" 
            width={80} 
            height={80} 
            className="w-16 h-16 md:w-20 md:h-20 rounded-full object-contain animate-pulse shadow-lg"
            priority
          />
          <div className="flex items-center gap-2">
            <Loader2 className="h-5 w-5 animate-spin text-green-600" />
            <span className="text-green-800 font-medium">Loading QCC CHEMSTORE...</span>
          </div>
          <p className="text-sm text-green-600">Quality Control Company Ltd.</p>
        </div>
      </div>
    )
  }

  // Show error if user validation failed
  if (authError) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-red-50 via-white to-red-50 flex items-center justify-center p-4">
        <Card className="max-w-md border-red-200 bg-red-50">
          <CardHeader>
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-red-600" />
              <CardTitle className="text-red-700">Access Denied</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-sm text-red-600">{authError}</p>
            <Button 
              onClick={() => router.push("/auth/login")}
              className="w-full"
            >
              Return to Login
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  // No user (logged out), will redirect via useEffect
  if (!user) {
    return null
  }

  return (
    <div className="min-h-screen bg-background">
      <LazyLoadBoundary
        fallback={
          <div className="min-h-screen flex items-center justify-center">
            <div className="flex flex-col items-center gap-4">
              <Loader2 className="h-8 w-8 animate-spin text-green-600" />
              <p className="text-sm text-gray-600">Loading dashboard...</p>
            </div>
          </div>
        }
      >
        <ChemicalDashboard onShowWorkflowGuide={() => setShowWorkflowGuide(true)} />
      </LazyLoadBoundary>
      
      {/* Workflow Guide — only for admin users, triggered by HelpCircle button in navbar */}
      {user?.user_roles?.name === 'Admin' && (
        <LazyLoadBoundary>
          <WorkflowGuideDialog
            open={showWorkflowGuide}
            onOpenChange={setShowWorkflowGuide}
          />
        </LazyLoadBoundary>
      )}

      {/* Onboarding workflow dialog - accessible via notification bell */}
      <LazyLoadBoundary>
        <UserOnboardingWorkflow
          open={showOnboarding}
          onOpenChange={handleOnboardingClose}
          userRole={user?.user_roles?.name || "Unknown"}
          userLocation={user?.qcc_locations?.name || (user?.location_id ? `Location ${user.location_id}` : "Central Store")}
          locationRegion={user?.region_id ? `Region ${user.region_id}` : "National"}
        />
      </LazyLoadBoundary>
    </div>
  )
}
