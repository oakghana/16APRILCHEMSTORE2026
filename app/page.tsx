"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { ChemicalDashboard } from "@/components/chemical-dashboard"
import { UserOnboardingWorkflow } from "@/components/user-onboarding-workflow"
import { useAuth } from "@/lib/auth"
import { useMessageDelivery } from "@/lib/hooks/use-message-delivery"
import { Loader2, AlertTriangle } from 'lucide-react'
import Image from "next/image"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

export default function HomePage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)
  const [showOnboarding, setShowOnboarding] = useState(false)
  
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
        // <CHANGE> Validate user has proper role and permissions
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
      }
    }
  }, [user, loading, mounted, router])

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

  // <CHANGE> Show error state for authentication/authorization issues
  if (authError) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-green-50 via-white to-amber-50 flex items-center justify-center p-4">
        <Card className="w-full max-w-md bg-white/90 border-green-200 shadow-xl">
          <CardHeader className="text-center">
            <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="h-8 w-8 text-destructive" />
            </div>
            <CardTitle className="text-destructive">Access Error</CardTitle>
            <CardDescription className="text-green-600">{authError}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button 
              onClick={() => router.push("/auth/login")} 
              className="w-full bg-green-600 hover:bg-green-700 text-white"
            >
              Return to Login
            </Button>
            <Button 
              variant="outline" 
              onClick={() => window.location.reload()} 
              className="w-full border-green-300 text-green-700 hover:bg-green-50"
            >
              Retry
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (!user) {
    return null // Will redirect to login
  }

  // Check if first login or monthly reminder
  useEffect(() => {
    if (user && mounted && !loading) {
      const key = `onboarding-last-shown-${user.id}`
      const lastShownDate = localStorage.getItem(key)
      const now = new Date()
      
      // Show if:
      // 1. Never been shown before (first login), OR
      // 2. More than 30 days have passed AND user hasn't opted out
      let shouldShow = false
      
      if (!lastShownDate) {
        // First login
        shouldShow = true
      } else {
        const lastDate = new Date(lastShownDate)
        const daysDiff = Math.floor((now.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24))
        if (daysDiff >= 30) {
          const neverShowAgainKey = `onboarding-never-show-${user.id}`
          const neverShowAgain = localStorage.getItem(neverShowAgainKey) === 'true'
          shouldShow = !neverShowAgain
        }
      }
      
      if (shouldShow) {
        setShowOnboarding(true)
      }
    }
  }, [user, mounted, loading])

  const handleOnboardingComplete = () => {
    if (user) {
      localStorage.setItem(`onboarding-last-shown-${user.id}`, new Date().toISOString())
    }
    setShowOnboarding(false)
  }

  const handleNeverShowAgain = () => {
    if (user) {
      localStorage.setItem(`onboarding-never-show-${user.id}`, 'true')
    }
    setShowOnboarding(false)
  }

  return (
    <div className="min-h-screen bg-background">
      <ChemicalDashboard />
      
      {/* Onboarding workflow dialog - first login + monthly reminder */}
      <UserOnboardingWorkflow
        open={showOnboarding}
        onOpenChange={(open) => {
          if (!open) {
            handleOnboardingComplete()
          } else {
            setShowOnboarding(open)
          }
        }}
        onNeverShowAgain={handleNeverShowAgain}
        userRole={user?.user_roles?.name || "Unknown"}
        userLocation={user?.location_id ? `Location ${user.location_id}` : "Central Store"}
        locationRegion={user?.region_id ? `Region ${user.region_id}` : "National"}
      />
    </div>
  )
}
