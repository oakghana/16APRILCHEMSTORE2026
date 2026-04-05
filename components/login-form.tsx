"use client"

import type React from "react"
import { useState, useEffect, useRef, useCallback, useMemo, memo } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Loader2, Mail, Eye, EyeOff, AlertCircle, CheckCircle2, Lock, Copy, Check } from "lucide-react"
import Image from "next/image"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { useToast } from "@/hooks/use-toast"

// Prevent duplicate submissions within 1 second (debounce)
const SUBMIT_DEBOUNCE_MS = 1000
const OTP_TIMEOUT_MS = 15000
const OTP_COUNTDOWN_MS = 60

let lastSubmitTime = 0
function canSubmit(): boolean {
  const now = Date.now()
  if (now - lastSubmitTime < SUBMIT_DEBOUNCE_MS) return false
  lastSubmitTime = now
  return true
}

export function LoginForm() {
  const router = useRouter()
  const { toast } = useToast()
  
  // Form state - optimized into single object to reduce re-renders
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    otp: "",
  })

  // UI state
  const [showSplash, setShowSplash] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [loginMethod, setLoginMethod] = useState<"password" | "otp">("password")
  const [otpSent, setOtpSent] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [otpCountdown, setOtpCountdown] = useState(0)
  const [copied, setCopied] = useState(false)
  
  // Refs
  const otpInputRef = useRef<HTMLInputElement>(null)
  const timeoutIdRef = useRef<NodeJS.Timeout | null>(null)

  // Adaptive splash screen - remove unnecessary 3 second delay
  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 500)
    return () => clearTimeout(timer)
  }, [])

  // OTP countdown timer - memoized to prevent unnecessary re-renders
  useEffect(() => {
    let timer: NodeJS.Timeout
    if (otpCountdown > 0) {
      timer = setTimeout(() => setOtpCountdown(otpCountdown - 1), 1000)
    }
    return () => clearTimeout(timer)
  }, [otpCountdown])

  // Optimized form data handler with useCallback
  const updateFormData = useCallback((field: keyof typeof formData, value: string) => {
    setFormData(prev => ({ ...prev, [field]: value }))
  }, [])

  // Email change handler - sanitize input
  const handleEmailChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    updateFormData("email", e.target.value.toLowerCase().trim())
  }, [updateFormData])

  // Password change handler
  const handlePasswordChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    updateFormData("password", e.target.value)
  }, [updateFormData])

  // OTP change handler - only accept digits, max 6
  const handleOtpChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value.replace(/\D/g, "").slice(0, 6)
    updateFormData("otp", value)
  }, [updateFormData])

  // Toggle password visibility
  const togglePasswordVisibility = useCallback(() => {
    setShowPassword(prev => !prev)
  }, [])

  // Copy OTP to clipboard
  const copyOtpToClipboard = useCallback(() => {
    navigator.clipboard.writeText(formData.otp || "")
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }, [formData.otp])

  // Send OTP with better error handling
  const sendOTP = useCallback(async () => {
    if (!formData.email) {
      setError("Please enter your email address first.")
      return
    }
    
    setLoading(true)
    setError("")

    try {
      const res = await fetch("/api/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: formData.email }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Failed to send OTP. Please try again.")
        return
      }

      setOtpSent(true)
      setOtpCountdown(OTP_COUNTDOWN_MS)

      toast({
        title: "Code sent to your email!",
        description: "Please check your email for the login code. The code will expire in 10 minutes.",
      })

      // Auto-focus the OTP input
      setTimeout(() => otpInputRef.current?.focus(), 200)
    } catch {
      setError("Failed to send OTP. Check your connection and try again.")
    } finally {
      setLoading(false)
    }
  }, [formData.email, toast])

  // Login handler with improved error handling and cleanup
  const handleSubmit = useCallback(async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit() || loading) return

    setLoading(true)
    setError("")

    // Set timeout for login request
    timeoutIdRef.current = setTimeout(() => {
      if (loading) {
        setError("Login taking too long. Please check your connection and try again.")
        setLoading(false)
      }
    }, OTP_TIMEOUT_MS)

    try {
      console.log("[v0] Login attempt - Creating Supabase client")
      const supabase = createClient()
      console.log("[v0] Supabase client created:", supabase ? "OK" : "FAILED")

      if (loginMethod === "otp") {
        if (!formData.otp || formData.otp.length !== 6) {
          setError("Please enter a valid 6-digit OTP")
          return
        }

        if (!formData.email) {
          setError("Please enter your email address.")
          return
        }

        // Parallel queries for better performance
        const [userLookupResult, otpRecordsResult] = await Promise.all([
          supabase
            .from("qcc_users")
            .select("id, email, full_name, status, is_deactivated, location_id, region_id, department, employee_id, user_roles (name, permissions), qcc_locations (id, name, type, region_id)")
            .eq("email", formData.email.toLowerCase().trim())
            .single(),
          supabase
            .from("user_otps")
            .select("*")
            .eq("otp_code", formData.otp)
            .eq("used", false)
            .order("created_at", { ascending: false })
            .limit(1),
        ])

        const { data: userLookup, error: userLookupError } = userLookupResult
        const { data: otpRecords, error: otpError } = otpRecordsResult

        if (userLookupError || !userLookup) {
          setError("Email not found or account is inactive.")
          return
        }

        // Check user account status
        const user = userLookup as any
        const isUserDeactivated = user.is_deactivated === true || user.status === 'inactive' || user.status === 'deactivated'
        
        if (isUserDeactivated) {
          setError("Your account has been deactivated. Please contact the administrator.")
          return
        }

        if (user.status !== 'active') {
          setError("Your account is not active. Please contact the administrator.")
          return
        }

        if (otpError) {
          setError("Error validating OTP. Please try again.")
          return
        }

        if (!otpRecords || otpRecords.length === 0) {
          setError("Invalid OTP. Please check your code and try again.")
          return
        }

        const otpRecord = otpRecords[0]
        const isExpired = new Date(otpRecord.expires_at) < new Date()

        if (isExpired) {
          setError("OTP has expired. Please request a new one.")
          return
        }

        // Verify OTP belongs to this user
        if (otpRecord.user_id !== userLookup.id) {
          setError("Invalid OTP. Please check your code and try again.")
          return
        }

        // Mark OTP as used (fire-and-forget)
        supabase
          .from("user_otps")
          .update({ used: true })
          .eq("id", otpRecord.id)
          .catch(err => console.error("[v0] Failed to mark OTP as used:", err))

        localStorage.setItem("qcc_user", JSON.stringify(user))

        // Fire-and-forget last_login update
        supabase
          .from("qcc_users")
          .update({ last_login: new Date().toISOString() })
          .eq("id", user.id)
          .catch(err => console.error("[v0] Failed to update last_login:", err))

        toast({
          title: "Welcome!",
          description: `Logged in as ${user.full_name}`,
        })

        // Small delay to ensure localStorage is persisted
        await new Promise(resolve => setTimeout(resolve, 100))
        
        // Role-based redirect
        const userRole = user.user_roles?.name
        if (userRole === "Research Supervisor") {
          router.push("/supervisor/dashboard")
        } else {
          router.push("/")
        }
      } else {
        // Password login
        console.log("[v0] Starting password login for:", formData.email)
        
        // First, try a simple lookup without joins to avoid relationship issues
        const { data: user, error: userError } = await supabase
          .from("qcc_users")
          .select("id, email, full_name, password_hash, status, is_deactivated, role_id, user_roles(name, permissions), qcc_locations(id, name, type, region_id)")
          .eq("email", formData.email.toLowerCase().trim())
          .single()

        if (userError) {
          console.error("[v0] User lookup error:", userError)
          console.error("[v0] Error code:", userError.code)
          console.error("[v0] Error message:", userError.message)
        }
        console.log("[v0] User lookup result:", { user: user ? "found" : "not found", error: userError })

        if (userError || !user) {
          setError("Invalid email or password")
          return
        }

        // Check user account status
        const userData = user as any
        const isUserDeactivated = userData.is_deactivated === true || userData.status === 'inactive' || userData.status === 'deactivated'
        
        if (isUserDeactivated) {
          setError("Your account has been deactivated. Please contact the administrator.")
          return
        }

        if (userData.status !== 'active') {
          setError("Your account is not active. Please contact the administrator.")
          return
        }

        // Validate password_hash exists
        if (!userData.password_hash) {
          console.error("[v0] User has no password set:", userData.email)
          setError("Your account has not been configured with a password. Please contact the administrator.")
          return
        }

        // Password comparison (TODO: implement bcrypt hashing)
        console.log("[v0] Comparing passwords - entered password length:", formData.password.length)
        console.log("[v0] Database password_hash length:", userData.password_hash.length)
        if (userData.password_hash !== formData.password) {
          console.log("[v0] Password mismatch!")
          setError("Invalid email or password")
          return
        }

        localStorage.setItem("qcc_user", JSON.stringify(userData))

        // Fire-and-forget last_login update
        supabase
          .from("qcc_users")
          .update({ last_login: new Date().toISOString() })
          .eq("id", userData.id)
          .catch(err => console.error("[v0] Failed to update last_login:", err))

        toast({
          title: "Welcome!",
          description: `Logged in as ${userData.full_name}`,
        })

        // Small delay to ensure localStorage is persisted
        await new Promise(resolve => setTimeout(resolve, 100))
        
        // Role-based redirect
        const userRole = userData.user_roles?.name
        if (userRole === "Research Supervisor") {
          router.push("/supervisor/dashboard")
        } else {
          router.push("/")
        }
      }
    } catch (error: any) {
      console.error("[v0] Login error:", error)
      console.error("[v0] Error message:", error?.message)
      console.error("[v0] Error stack:", error?.stack)
      setError(error?.message || "An unexpected error occurred. Please try again.")
    } finally {
      setLoading(false)
      if (timeoutIdRef.current) {
        clearTimeout(timeoutIdRef.current)
      }
    }
  }, [formData.email, formData.otp, loginMethod, loading, router, toast])

  // Switch login method with state cleanup
  const switchLoginMethod = useCallback((method: "password" | "otp") => {
    setLoginMethod(method)
    setError("")
    setOtpSent(false)
    updateFormData("otp", "")
    updateFormData("password", "")
  }, [updateFormData])

  // Memoized splash screen
  const SplashScreen = useMemo(() => {
    if (!showSplash) return null
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center">
        <Image
          src="/logo.png"
          alt="QCC Logo"
          width={96}
          height={96}
          className="w-24 h-24 rounded-full object-contain mb-6"
          priority
        />
        <h1 className="text-2xl font-semibold text-green-800 mb-1">CHEMSTORE</h1>
        <p className="text-sm text-green-600">Quality Control Company Ltd.</p>
        <div className="mt-6">
          <Loader2 className="h-5 w-5 animate-spin text-green-600" />
        </div>
      </div>
    )
  }, [showSplash])

  if (showSplash) {
    return SplashScreen
  }

  return (
    <div className="min-h-screen bg-white flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="text-center mb-8">
          <Image
            src="/logo.png"
            alt="QCC Logo"
            width={64}
            height={64}
            className="w-16 h-16 mx-auto rounded-full object-contain mb-4"
            priority
          />
            <h1 className="text-xl font-semibold text-gray-900 uppercase">SIGN IN TO CHEMSTORE</h1>
        </div>

        {/* Login Method Toggle */}
        <div className="flex mb-6 bg-gray-100 rounded-lg p-1">
          <button
            type="button"
            onClick={() => switchLoginMethod("password")}
            className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${
              loginMethod === "password" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600"
            }`}
          >
            Password
          </button>
          <button
            type="button"
            onClick={() => switchLoginMethod("otp")}
            className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${
              loginMethod === "otp" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600"
            }`}
          >
            OTP
          </button>
        </div>

        {/* Error */}
        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg flex items-start gap-2">
            <AlertCircle className="h-4 w-4 text-red-500 mt-0.5 flex-shrink-0" />
            <span className="text-sm text-red-700">{error}</span>
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Email */}
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1.5">
              Email
            </label>
            <div className="relative">
              <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={handleEmailChange}
                placeholder="you@company.com"
                disabled={loading || (loginMethod === "otp" && otpSent)}
                className="pl-10 h-11 bg-white border-gray-200 focus:border-green-500 focus:ring-green-500"
              />
            </div>
          </div>

          {/* Password Field */}
          {loginMethod === "password" && (
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1.5">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={formData.password}
                  onChange={handlePasswordChange}
                  placeholder="Enter password"
                  disabled={loading}
                  className="pl-10 pr-10 h-11 bg-white border-gray-200 focus:border-green-500 focus:ring-green-500"
                />
                <button
                  type="button"
                  onClick={togglePasswordVisibility}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
          )}

          {/* OTP Flow */}
          {loginMethod === "otp" && (
            <>
              {!otpSent ? (
                <Button
                  type="button"
                  onClick={sendOTP}
                  className="w-full h-11 bg-green-600 hover:bg-green-700 text-white"
                  disabled={loading || !formData.email}
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send OTP"}
                </Button>
              ) : (
                <>
                  {/* OTP Input */}
                  <div>
                    <label htmlFor="otp" className="block text-sm font-medium text-gray-700 mb-1.5">
                      Enter code
                    </label>
                    <Input
                      id="otp"
                      ref={otpInputRef}
                      type="text"
                      inputMode="numeric"
                      value={formData.otp}
                      onChange={handleOtpChange}
                      placeholder="000000"
                      maxLength={6}
                      disabled={loading}
                      className="h-11 text-center text-xl tracking-[0.3em] font-mono border-gray-200 focus:border-green-500 focus:ring-green-500"
                      autoComplete="one-time-code"
                    />
                  </div>

                  {/* OTP Display Info */}
                  <div className="p-3 bg-green-50 border border-green-200 rounded-lg">
                    <div className="flex items-center gap-2 mb-2">
                      <CheckCircle2 className="h-4 w-4 text-green-600" />
                      <span className="text-sm font-medium text-green-800">Code expires in {otpCountdown}s</span>
                    </div>
                    <p className="text-xs text-green-600">Check your email for the 6-digit code</p>
                  </div>
                </>
              )}
            </>
          )}

          {/* Submit */}
          {(loginMethod === "password" || otpSent) && (
            <Button
              type="submit"
              className="w-full h-11 bg-green-600 hover:bg-green-700 text-white font-medium"
              disabled={loading}
            >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "SIGN IN"}
            </Button>
          )}

          {/* Resend OTP */}
          {loginMethod === "otp" && otpSent && (
            <button
              type="button"
              onClick={sendOTP}
              disabled={loading || otpCountdown > 0}
              className="w-full text-sm text-green-600 hover:text-green-700 disabled:text-gray-400"
            >
              {otpCountdown > 0 ? `Resend in ${otpCountdown}s` : "Resend code"}
            </button>
          )}
        </form>

        {/* Footer */}
        <p className="mt-8 text-center text-xs text-gray-500">
          Quality Control Company Ltd. Ghana
        </p>
      </div>
    </div>
  )
}
