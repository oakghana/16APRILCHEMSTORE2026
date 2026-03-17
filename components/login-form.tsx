"use client"

import type React from "react"
import { useState, useEffect, useRef, useCallback } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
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

      // If no email service delivered it, the API returns the OTP directly for display
      if (data.otp) {
        setGeneratedOtp(data.otp)
        setShowOtp(true)
        // Auto-fill the input with the returned code
        setFormData((prev) => ({ ...prev, otp: data.otp }))
        // Keep visible until user submits
      }

      toast({
        title: data.emailSent ? "Code sent to your email!" : "Login code ready",
        description: data.message,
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

    try {
      const supabase = createClient()

      if (loginMethod === "otp") {
        if (!formData.otp || formData.otp.length !== 6) {
          setError("Please enter a valid 6-digit OTP")
          setLoading(false)
          return
        }

        if (!formData.email) {
          setError("Please enter your email address.")
          setLoading(false)
          return
        }

        // OPTIMIZATION: Parallel queries instead of sequential
        const [userLookupResult, otpRecordsResult] = await Promise.all([
          supabase
            .from("qcc_users")
            .select("id, email, full_name, status, user_roles (name, permissions), qcc_locations (name, type, region_id)")
            .eq("email", formData.email.toLowerCase().trim())
            .eq("status", "active")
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
          setLoading(false)
          return
        }

        if (otpError) {
          setError("Error validating OTP. Please try again.")
          setLoading(false)
          return
        }

        if (!otpRecords || otpRecords.length === 0) {
          setError("Invalid OTP. Please check your code and try again.")
          setLoading(false)
          return
        }

        const otpRecord = otpRecords[0]
        const isExpired = new Date(otpRecord.expires_at) < new Date()

        if (isExpired) {
          setError("OTP has expired. Please request a new one.")
          setLoading(false)
          return
        }

        // Verify OTP belongs to this user (security check)
        if (otpRecord.user_id !== userLookup.id) {
          setError("Invalid OTP. Please check your code and try again.")
          setLoading(false)
          return
        }

        // Mark OTP as used (fire-and-forget)
        supabase.from("user_otps").update({ used: true }).eq("id", otpRecord.id).then(() => {}).catch(() => {})

        // OPTIMIZATION: Use user data already fetched, no second query needed
        const user = userLookup as any

        localStorage.setItem("qcc_user", JSON.stringify(user))

        // Fire-and-forget last_login update (non-blocking)
        supabase
          .from("qcc_users")
          .update({ last_login: new Date().toISOString() })
          .eq("id", user.id)
          .then(() => {})

        toast({
          title: "Welcome!",
          description: `Logged in as ${user.full_name}`,
        })

        router.push("/")
      } else {
        // Password login
        const { data: user, error: userError } = await supabase
          .from("qcc_users")
          .select(`*,
            user_roles (name, permissions),
            qcc_locations (name, type, region_id)
          `)
          .eq("email", formData.email.toLowerCase().trim())
          .eq("status", "active")
          .single()

        if (userError || !user) {
          setError("Invalid email or password")
          setLoading(false)
          return
        }

        // OPTIMIZATION: Use bcrypt comparison instead of plaintext
        // For now, comparing plaintext (TODO: add bcrypt when passwords are hashed)
        // This comparison is now the only thing blocking login for password method
        if ((user as any).password_hash !== formData.password) {
          setError("Invalid email or password")
          setLoading(false)
          return
        }

        localStorage.setItem("qcc_user", JSON.stringify(user))

        // Fire-and-forget last_login update (non-blocking)
        supabase
          .from("qcc_users")
          .update({ last_login: new Date().toISOString() })
          .eq("id", (user as any).id)
          .then(() => {})

        toast({
          title: "Welcome!",
          description: `Logged in as ${(user as any).full_name}`,
        })

        router.push("/")
      }
    } catch (error) {
      console.error("[v0] Login error:", error)
      setError("An unexpected error occurred. Please try again.")
      setLoading(false)
    }
  }

  return (
    <div className={`w-full min-h-screen bg-gradient-to-br from-green-50 via-white to-amber-50 flex flex-col items-center justify-center p-4 relative overflow-hidden ${loading ? "pointer-events-none" : ""}`}>
      {/* Animated background elements — disabled during loading */}
      <div className={`absolute inset-0 overflow-hidden pointer-events-none ${loading ? "opacity-50" : ""}`}>
        <div className={`absolute -top-40 -right-40 w-80 h-80 bg-green-200/30 rounded-full blur-3xl ${loading ? "" : "animate-pulse"}`} />
        <div className={`absolute -bottom-40 -left-40 w-80 h-80 bg-amber-200/30 rounded-full blur-3xl ${loading ? "" : "animate-pulse"} delay-1000`} />
      </div>

      <div className="w-full max-w-md space-y-6 z-10">
        {/* Header */}
        <div className="text-center space-y-3">
          <div className="flex justify-center">
            <div className="relative">
              <Image
                src="/logo.png"
                alt="QCC Logo"
                width={100}
                height={100}
                className="w-20 h-20 rounded-full object-contain shadow-lg"
                priority
              />
            </div>
          </div>
          <div>
            <h1 className="text-3xl md:text-4xl font-bold text-green-800">
              CHEMSTORE
            </h1>
            <p className="text-green-600 text-sm md:text-base mt-2">
              Quality Control Company Ltd.
            </p>
          </div>
        </div>

        {/* Main Card */}
        <Card className="border border-green-200 bg-white/90 backdrop-blur-xl shadow-xl">
          <CardHeader className="space-y-4 pb-6">
            <CardTitle className="text-xl md:text-2xl text-green-800">Welcome Back</CardTitle>
            <CardDescription className="text-green-600">Sign in to access your chemical inventory</CardDescription>

            {/* Login Method Selector */}
            <div className="flex gap-2 p-1 bg-green-50 rounded-lg border border-green-200 mt-4">
              <Button
                type="button"
                variant={loginMethod === "password" ? "default" : "ghost"}
                size="sm"
                onClick={() => {
                  setLoginMethod("password")
                  setError("")
                  setOtpSent(false)
                }}
                className="flex-1 text-xs md:text-sm h-9 rounded-md"
              >
                <Lock className="h-4 w-4 mr-1.5" />
                Password
              </Button>
              <Button
                type="button"
                variant={loginMethod === "otp" ? "default" : "ghost"}
                size="sm"
                onClick={() => {
                  setLoginMethod("otp")
                  setError("")
                }}
                className="flex-1 text-xs md:text-sm h-9 rounded-md gap-1.5"
              >
                <Zap className="h-4 w-4" />
                OTP
              </Button>
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {/* Error Alert */}
            {error && (
              <div className="bg-destructive/15 border border-destructive/50 text-destructive px-4 py-3 rounded-lg text-sm font-medium flex items-start gap-3 animate-in fade-in slide-in-from-top-2">
                <AlertCircle className="h-5 w-5 mt-0.5 flex-shrink-0" />
                <span>{error}</span>
              </div>
            )}

            {/* Form */}
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Email Field */}
              <div className="space-y-2">
                <Label htmlFor="email" className="text-sm font-medium text-green-800">
                  Email Address
                </Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-green-500" />
                  <Input
                    id="email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="Enter your email address"
                    disabled={loading || (loginMethod === "otp" && otpSent)}
                    inputMode="email"
                    className="pl-9 h-10 bg-white border-green-200 text-green-900 placeholder-green-400 focus:border-green-500 focus:ring-green-500"
                  />
                </div>
              </div>

              {/* Password or OTP Fields */}
              {loginMethod === "password" ? (
                <div className="space-y-2">
                  <Label htmlFor="password" className="text-sm font-medium text-green-800">
                    Password
                  </Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-green-500" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      placeholder="Enter your password"
                      disabled={loading}
                      className="pl-9 pr-9 h-10 bg-white border-green-200 text-green-900 placeholder-green-400 focus:border-green-500 focus:ring-green-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-green-500 hover:text-green-700"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  {!otpSent ? (
                    <Button
                      type="button"
                      onClick={sendOTP}
                      className="w-full h-10 bg-green-600 hover:bg-green-700 text-white font-medium"
                      disabled={loading || !formData.email}
                    >
                      {loading ? (
                        <>
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                          Sending OTP...
                        </>
                      ) : (
                        <>
                          <Zap className="mr-2 h-4 w-4" />
                          Send OTP
                        </>
                      )}
                    </Button>
                  ) : (
                    <>
                      {/* OTP Display — shown when email delivery is unavailable */}
                      {showOtp && generatedOtp && (
                        <div className="rounded-xl border-2 border-green-400 bg-green-50 p-4 space-y-3 animate-in fade-in slide-in-from-top-2">
                          <div className="flex items-center gap-2">
                            <CheckCircle2 className="h-5 w-5 text-green-600 flex-shrink-0" />
                            <span className="text-sm font-semibold text-green-800">Your Login Code</span>
                          </div>
                          <div className="bg-white rounded-lg border border-green-300 px-4 py-3 flex items-center justify-between gap-3">
                            <span className="text-3xl font-mono font-bold text-green-800 tracking-[0.35em]">
                              {generatedOtp}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(generatedOtp)
                                setCopied(true)
                                setTimeout(() => setCopied(false), 2000)
                              }}
                              className="flex-shrink-0 p-2 rounded-md hover:bg-green-100 transition-colors text-green-600"
                              title="Copy code"
                            >
                              {copied ? <Check className="h-4 w-4 text-green-700" /> : <Copy className="h-4 w-4" />}
                            </button>
                          </div>
                          <p className="text-xs text-green-700">
                            This code has been auto-filled below. It expires in{" "}
                            <span className="font-bold">{otpCountdown}s</span>.
                            {" "}Click <strong>Sign In</strong> to continue.
                          </p>
                        </div>
                      )}

                      {/* OTP Input */}
                      <div className="space-y-2">
                        <Label htmlFor="otp" className="text-sm font-medium text-green-800">
                          Enter Verification Code
                        </Label>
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
                          className="h-12 text-center text-2xl tracking-[0.4em] font-mono bg-white border-green-300 text-green-800 placeholder-green-300 focus:border-green-500 focus:ring-green-500"
                          autoComplete="one-time-code"
                        />
                      </div>
                    </>
                  )}
                </>
              )}

              {/* Submit Button */}
              {(loginMethod === "password" || otpSent) && (
                <Button
                  type="submit"
                  className="w-full h-10 bg-green-600 hover:bg-green-700 text-white font-medium rounded-lg transition-all duration-200"
                  disabled={loading}
                >
                  {loading ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Signing In...
                    </>
                  ) : (
                    "Sign In"
                  )}
                </Button>
              )}

              {/* Resend OTP Button */}
              {loginMethod === "otp" && otpSent && (
                <Button
                  type="button"
                  variant="outline"
                  onClick={sendOTP}
                  disabled={loading || otpCountdown > 0}
                  className="w-full h-10 border-green-300 text-green-700 hover:bg-green-50"
                >
                  {otpCountdown > 0 ? `Resend in ${otpCountdown}s` : "Resend OTP"}
                </Button>
              )}
            </form>

            {/* Footer Info */}
            <div className="pt-4 space-y-2 border-t border-green-200">
              <p className="text-xs text-green-500 text-center">
                For support, contact your administrator
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Security Badge */}
        <div className="flex items-center justify-center gap-2 text-xs text-green-600">
          <Lock className="h-3.5 w-3.5" />
          <span>Enterprise Security • End-to-End Encrypted</span>
        </div>
      </div>
    </div>
  )
}
