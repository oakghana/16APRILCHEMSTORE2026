"use client"

import type React from "react"
import { useState, useEffect, useRef } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Loader2, Mail, Eye, EyeOff, AlertCircle, CheckCircle2, Lock, Zap, Copy, Check } from "lucide-react"
import Image from "next/image"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { useToast } from "@/hooks/use-toast"

// Prevent duplicate submissions within 1 second
let lastSubmitTime = 0
function canSubmit(): boolean {
  const now = Date.now()
  if (now - lastSubmitTime < 1000) return false
  lastSubmitTime = now
  return true
}

export function LoginForm() {
  const router = useRouter()
  const { toast } = useToast()
  const [showSplash, setShowSplash] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [loginMethod, setLoginMethod] = useState<"password" | "otp">("password")
  const [otpSent, setOtpSent] = useState(false)
  const [generatedOtp, setGeneratedOtp] = useState("")
  const [showOtp, setShowOtp] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [otpCountdown, setOtpCountdown] = useState(0)
  const [copied, setCopied] = useState(false)
  const otpInputRef = useRef<HTMLInputElement>(null)
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    otp: "",
  })

  // 3-second splash screen
  useEffect(() => {
    const timer = setTimeout(() => setShowSplash(false), 3000)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    let timer: NodeJS.Timeout
    if (otpCountdown > 0) {
      timer = setTimeout(() => setOtpCountdown(otpCountdown - 1), 1000)
    }
    return () => clearTimeout(timer)
  }, [otpCountdown])

  const sendOTP = async () => {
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
      setOtpCountdown(60)

      // OTP sent - user should check their email
      // SECURITY: Never display the OTP code on-screen, even if returned by API
      // The API should only return confirmation, not the actual code
      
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
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit() || loading) return

    setLoading(true)
    setError("")

    // Set a timeout to prevent infinite loading
    const timeoutId = setTimeout(() => {
      if (loading) {
        setError("Login taking too long. Please check your connection and try again.")
        setLoading(false)
      }
    }, 15000) // 15 second timeout

    try {
      const supabase = createClient()

      if (loginMethod === "otp") {
        if (!formData.otp || formData.otp.length !== 6) {
          clearTimeout(timeoutId)
          setError("Please enter a valid 6-digit OTP")
          setLoading(false)
          return
        }

        if (!formData.email) {
          clearTimeout(timeoutId)
          setError("Please enter your email address.")
          setLoading(false)
          return
        }

        // OPTIMIZATION: Parallel queries instead of sequential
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
          clearTimeout(timeoutId)
          setError("Email not found or account is inactive.")
          setLoading(false)
          return
        }

        // Check user account status (active, inactive, deactivated)
        const user = userLookup as any
        const isUserDeactivated = user.is_deactivated === true || user.status === 'inactive' || user.status === 'deactivated'
        
        if (isUserDeactivated) {
          clearTimeout(timeoutId)
          setError("Your account has been deactivated. Please contact the administrator.")
          setLoading(false)
          return
        }

        if (user.status !== 'active') {
          clearTimeout(timeoutId)
          setError("Your account is not active. Please contact the administrator.")
          setLoading(false)
          return
        }

        if (otpError) {
          clearTimeout(timeoutId)
          setError("Error validating OTP. Please try again.")
          setLoading(false)
          return
        }

        if (!otpRecords || otpRecords.length === 0) {
          clearTimeout(timeoutId)
          setError("Invalid OTP. Please check your code and try again.")
          setLoading(false)
          return
        }

        const otpRecord = otpRecords[0]
        const isExpired = new Date(otpRecord.expires_at) < new Date()

        if (isExpired) {
          clearTimeout(timeoutId)
          setError("OTP has expired. Please request a new one.")
          setLoading(false)
          return
        }

        // Verify OTP belongs to this user (security check)
        if (otpRecord.user_id !== userLookup.id) {
          clearTimeout(timeoutId)
          setError("Invalid OTP. Please check your code and try again.")
          setLoading(false)
          return
        }

        // Mark OTP as used (fire-and-forget - don't await)
        supabase
          .from("user_otps")
          .update({ used: true })
          .eq("id", otpRecord.id)

        // OPTIMIZATION: Use user data already fetched, no second query needed
        const user = userLookup as any

        localStorage.setItem("qcc_user", JSON.stringify(user))

        // Fire-and-forget last_login update (non-blocking - don't await)
        supabase
          .from("qcc_users")
          .update({ last_login: new Date().toISOString() })
          .eq("id", user.id)

        toast({
          title: "Welcome!",
          description: `Logged in as ${user.full_name}`,
        })

        // Small delay to ensure localStorage is fully persisted before navigation
        clearTimeout(timeoutId)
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
        const { data: user, error: userError } = await supabase
          .from("qcc_users")
          .select(`*,
            user_roles (name, permissions),
            qcc_locations (id, name, type, region_id)
          `)
          .eq("email", formData.email.toLowerCase().trim())
          .single()

        if (userError || !user) {
          clearTimeout(timeoutId)
          setError("Invalid email or password")
          setLoading(false)
          return
        }

        // Check user account status
        const userData = user as any
        const isUserDeactivated = userData.is_deactivated === true || userData.status === 'inactive' || userData.status === 'deactivated'
        
        if (isUserDeactivated) {
          clearTimeout(timeoutId)
          setError("Your account has been deactivated. Please contact the administrator.")
          setLoading(false)
          return
        }

        if (userData.status !== 'active') {
          clearTimeout(timeoutId)
          setError("Your account is not active. Please contact the administrator.")
          setLoading(false)
          return
        }

        // OPTIMIZATION: Use bcrypt comparison instead of plaintext
        // For now, comparing plaintext (TODO: add bcrypt when passwords are hashed)
        if (userData.password_hash !== formData.password) {
          clearTimeout(timeoutId)
          setError("Invalid email or password")
          setLoading(false)
          return
        }

        localStorage.setItem("qcc_user", JSON.stringify(userData))

        // Fire-and-forget last_login update (non-blocking - don't await)
        supabase
          .from("qcc_users")
          .update({ last_login: new Date().toISOString() })
          .eq("id", userData.id)

        toast({
          title: "Welcome!",
          description: `Logged in as ${userData.full_name}`,
        })

        // Small delay to ensure localStorage is fully persisted before navigation
        clearTimeout(timeoutId)
        await new Promise(resolve => setTimeout(resolve, 100))
        
        // Role-based redirect
        const userRole = userData.user_roles?.name
        if (userRole === "Research Supervisor") {
          router.push("/supervisor/dashboard")
        } else {
          router.push("/")
        }
      }
    } catch (error) {
      clearTimeout(timeoutId)
      console.error("[v0] Login error:", error)
      setError("An unexpected error occurred. Please try again.")
      setLoading(false)
    } finally {
      clearTimeout(timeoutId)
    }
  }

  // Splash screen (3 seconds)
  if (showSplash) {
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
            onClick={() => { setLoginMethod("password"); setError(""); setOtpSent(false) }}
            className={`flex-1 py-2 text-sm font-medium rounded-md transition-colors ${
              loginMethod === "password" ? "bg-white text-gray-900 shadow-sm" : "text-gray-600"
            }`}
          >
            Password
          </button>
          <button
            type="button"
            onClick={() => { setLoginMethod("otp"); setError("") }}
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
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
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
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="Enter password"
                  disabled={loading}
                  className="pl-10 pr-10 h-11 bg-white border-gray-200 focus:border-green-500 focus:ring-green-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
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
                  {/* OTP Display */}
                  {showOtp && generatedOtp && (
                    <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
                      <div className="flex items-center gap-2 mb-2">
                        <CheckCircle2 className="h-4 w-4 text-green-600" />
                        <span className="text-sm font-medium text-green-800">Your code</span>
                      </div>
                      <div className="flex items-center justify-between bg-white rounded-md border border-green-200 px-3 py-2">
                        <span className="text-2xl font-mono font-bold text-green-800 tracking-widest">{generatedOtp}</span>
                        <button
                          type="button"
                          onClick={() => { navigator.clipboard.writeText(generatedOtp); setCopied(true); setTimeout(() => setCopied(false), 2000) }}
                          className="p-1.5 hover:bg-green-100 rounded text-green-600"
                        >
                          {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                        </button>
                      </div>
                      <p className="text-xs text-green-600 mt-2">Expires in {otpCountdown}s</p>
                    </div>
                  )}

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
                      onChange={(e) => setFormData({ ...formData, otp: e.target.value.replace(/\D/g, "").slice(0, 6) })}
                      placeholder="000000"
                      maxLength={6}
                      disabled={loading}
                      className="h-11 text-center text-xl tracking-[0.3em] font-mono border-gray-200 focus:border-green-500 focus:ring-green-500"
                      autoComplete="one-time-code"
                    />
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
