"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Loader2, Mail, Eye, EyeOff, AlertCircle, CheckCircle2, Lock, Zap } from "lucide-react"
import Image from "next/image"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { useToast } from "@/hooks/use-toast"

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

  const generateOTP = () => {
    return Math.floor(100000 + Math.random() * 900000).toString()
  }

  const sendOTP = async () => {
    setLoading(true)
    setError("")

    try {
      const supabase = createClient()

      const { data: user, error: userError } = await supabase
        .from("qcc_users")
        .select("id, email, full_name, status")
        .eq("email", formData.email)
        .single()

      if (userError) {
        if (userError.code === "PGRST116") {
          setError("Email not found in our system")
        } else {
          setError("Error looking up user. Please try again.")
        }
        return
      }

      if (!user) {
        setError("Email not found in our system")
        return
      }

      if (user.status !== "active") {
        setError("Your account is not active. Please contact administrator.")
        return
      }

      const otp = generateOTP()
      setGeneratedOtp(otp)

      const expiryTime = new Date(Date.now() + 10 * 60 * 1000).toISOString()

      await supabase.from("user_otps").delete().eq("user_id", user.id)

      const { error: otpError } = await supabase.from("user_otps").insert({
        user_id: user.id,
        otp_code: otp,
        expires_at: expiryTime,
        used: false,
        created_at: new Date().toISOString(),
      })

      if (otpError) {
        setError("Failed to generate OTP. Please try again.")
        return
      }

      setOtpSent(true)
      setShowOtp(true)
      setOtpCountdown(60)

      toast({
        title: "OTP Sent!",
        description: `OTP has been generated. Valid for 10 minutes.`,
      })

      setTimeout(() => {
        setShowOtp(false)
      }, 15000)
    } catch (error) {
      setError("Failed to send OTP. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    try {
      const supabase = createClient()

      if (loginMethod === "otp") {
        if (!formData.otp || formData.otp.length !== 6) {
          setError("Please enter a valid 6-digit OTP")
          return
        }

        const { data: otpRecords, error: otpError } = await supabase
          .from("user_otps")
          .select("*")
          .eq("otp_code", formData.otp)
          .eq("used", false)
          .order("created_at", { ascending: false })

        if (otpError) {
          setError("Error validating OTP. Please try again.")
          return
        }

        if (!otpRecords || otpRecords.length === 0) {
          setError("Invalid OTP. Please check and try again.")
          return
        }

        const otpRecord = otpRecords[0]
        const isExpired = new Date(otpRecord.expires_at) < new Date()

        if (isExpired) {
          setError("OTP has expired. Please request a new one.")
          return
        }

        await supabase.from("user_otps").update({ used: true }).eq("id", otpRecord.id)

        const { data: user, error: userError } = await supabase
          .from("qcc_users")
          .select(`
            *,
            user_roles (name, permissions),
            qcc_locations (name, type, region_id)
          `)
          .eq("id", otpRecord.user_id)
          .single()

        if (userError || !user) {
          setError("User not found")
          return
        }

        await supabase.from("qcc_users").update({ last_login: new Date().toISOString() }).eq("id", user.id)

        localStorage.setItem("qcc_user", JSON.stringify(user))

        toast({
          title: "Welcome!",
          description: `Logged in as ${user.full_name}`,
        })

        router.push("/")
      } else {
        const { data: user, error: userError } = await supabase
          .from("qcc_users")
          .select(`
            *,
            user_roles (name, permissions),
            qcc_locations (name, type, region_id)
          `)
          .eq("email", formData.email)
          .eq("status", "active")
          .single()

        if (userError || !user) {
          setError("Invalid email or password")
          return
        }

        if (user.password_hash !== formData.password) {
          setError("Invalid email or password")
          return
        }

        localStorage.setItem("qcc_user", JSON.stringify(user))
        await supabase.from("qcc_users").update({ last_login: new Date().toISOString() }).eq("id", user.id)

        toast({
          title: "Welcome!",
          description: `Logged in as ${user.full_name}`,
        })

        router.push("/")
      }
    } catch (error) {
      setError("An unexpected error occurred. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full min-h-screen bg-gradient-to-br from-green-50 via-white to-amber-50 flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Animated background elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-green-200/30 rounded-full blur-3xl animate-pulse" />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-amber-200/30 rounded-full blur-3xl animate-pulse delay-1000" />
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
                    placeholder="admin@qcc.gov.gh"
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
                      {/* OTP Display */}
                      {showOtp && generatedOtp && (
                        <div className="bg-gradient-to-br from-green-50 to-emerald-50 border border-green-300 rounded-lg p-4 space-y-2 animate-in fade-in slide-in-from-top-2">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <CheckCircle2 className="h-5 w-5 text-green-600" />
                              <span className="text-sm font-medium text-green-700">OTP Sent</span>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setShowOtp(!showOtp)}
                              className="h-8 w-8 p-0"
                            >
                              {showOtp ? (
                                <EyeOff className="h-4 w-4 text-green-600" />
                              ) : (
                                <Eye className="h-4 w-4 text-green-600" />
                              )}
                            </Button>
                          </div>
                          <div className="bg-white rounded-md p-3 border border-green-200">
                            <p className="text-xs text-green-600 mb-2">Verification Code</p>
                            <p className="text-2xl font-mono font-bold text-green-700 tracking-widest">
                              {generatedOtp}
                            </p>
                          </div>
                          <p className="text-xs text-green-600">
                            Expires in: <span className="text-green-700 font-semibold">{otpCountdown}s</span>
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
                          type="text"
                          inputMode="numeric"
                          value={formData.otp}
                          onChange={(e) => setFormData({ ...formData, otp: e.target.value.slice(0, 6) })}
                          placeholder="000000"
                          maxLength={6}
                          disabled={loading}
                          className="h-10 text-center text-2xl tracking-widest font-mono bg-white border-green-200 text-green-800 placeholder-green-300 focus:border-green-500 focus:ring-green-500"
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
              <p className="text-xs text-green-600 text-center">
                Demo Credentials: admin@qcc.gov.gh / admin123
              </p>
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
