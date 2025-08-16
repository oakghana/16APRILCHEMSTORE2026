"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { ChemicalDashboard } from "@/components/chemical-dashboard"
import { useAuth } from "@/lib/auth"
import { Loader2, Package, AlertTriangle } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"

export default function HomePage() {
  const { user, loading } = useAuth()
  const router = useRouter()
  const [mounted, setMounted] = useState(false)
  const [authError, setAuthError] = useState<string | null>(null)

  useEffect(() => {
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
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center">
            <Package className="h-8 w-8 text-primary animate-pulse" />
          </div>
          <div className="flex items-center gap-2">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
            <span className="text-foreground font-medium">Loading QCC CHEMSTORE...</span>
          </div>
          <p className="text-sm text-muted-foreground">Initializing chemical management system</p>
        </div>
      </div>
    )
  }

  // <CHANGE> Show error state for authentication/authorization issues
  if (authError) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <div className="w-16 h-16 rounded-full bg-destructive/10 flex items-center justify-center mx-auto mb-4">
              <AlertTriangle className="h-8 w-8 text-destructive" />
            </div>
            <CardTitle className="text-destructive">Access Error</CardTitle>
            <CardDescription>{authError}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <Button 
              onClick={() => router.push("/auth/login")} 
              className="w-full"
            >
              Return to Login
            </Button>
            <Button 
              variant="outline" 
              onClick={() => window.location.reload()} 
              className="w-full"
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

  return (
    <div className="min-h-screen bg-background">
      <ChemicalDashboard />
    </div>
  )
}
