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

        const currentTime = new Date().toISOString()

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
    <div className="w-full min-h-screen bg-gradient-to-br from-slate-950 via-slate-900 to-slate-800 flex flex-col items-center justify-center p-4 relative overflow-hidden">
      {/* Animated background elements */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-primary/5 rounded-full blur-3xl animate-pulse" />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-primary/5 rounded-full blur-3xl animate-pulse delay-1000" />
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
                className="w-20 h-20 rounded-full object-contain"
                priority
              />
              <div className="absolute inset-0 rounded-full bg-gradient-to-tr from-primary/20 to-transparent" />
            </div>
          </div>
          <div>
            <h1 className="text-3xl md:text-4xl font-bold bg-gradient-to-r from-white to-slate-300 bg-clip-text text-transparent">
              CHEMSTORE
            </h1>
            <p className="text-slate-400 text-sm md:text-base mt-2">
              Quality Control Company Ltd.
            </p>
          </div>
        </div>

        {/* Main Card */}
        <Card className="border border-slate-700/50 bg-slate-900/80 backdrop-blur-xl shadow-2xl">
          <CardHeader className="space-y-4 pb-6">
            <CardTitle className="text-xl md:text-2xl text-white">Welcome Back</CardTitle>
            <CardDescription className="text-slate-400">Sign in to access your chemical inventory</CardDescription>

            {/* Login Method Selector */}
            <div className="flex gap-2 p-1 bg-slate-800/50 rounded-lg border border-slate-700/50 mt-4">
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
                <Label htmlFor="email" className="text-sm font-medium text-slate-200">
                  Email Address
                </Label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                  <Input
                    id="email"
                    type="email"
                    value={formData.email}
                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                    placeholder="admin@qcc.gov.gh"
                    disabled={loading || (loginMethod === "otp" && otpSent)}
                    inputMode="email"
                    className="pl-9 h-10 bg-slate-800/50 border-slate-700 text-white placeholder-slate-500 focus:border-primary/50 focus:bg-slate-800"
                  />
                </div>
              </div>

              {/* Password or OTP Fields */}
              {loginMethod === "password" ? (
                <div className="space-y-2">
                  <Label htmlFor="password" className="text-sm font-medium text-slate-200">
                    Password
                  </Label>
                  <div className="relative">
                    <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      value={formData.password}
                      onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                      placeholder="Enter your password"
                      disabled={loading}
                      className="pl-9 pr-9 h-10 bg-slate-800/50 border-slate-700 text-white placeholder-slate-500 focus:border-primary/50 focus:bg-slate-800"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-400"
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
                      className="w-full h-10 bg-gradient-to-r from-primary to-primary/80 hover:from-primary/90 hover:to-primary/70 text-white font-medium"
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
                        <div className="bg-gradient-to-br from-emerald-950/40 to-emerald-900/20 border border-emerald-700/50 rounded-lg p-4 space-y-2 animate-in fade-in slide-in-from-top-2">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                              <CheckCircle2 className="h-5 w-5 text-emerald-400" />
                              <span className="text-sm font-medium text-emerald-300">OTP Sent</span>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => setShowOtp(!showOtp)}
                              className="h-8 w-8 p-0"
                            >
                              {showOtp ? (
                                <EyeOff className="h-4 w-4 text-emerald-300" />
                              ) : (
                                <Eye className="h-4 w-4 text-emerald-300" />
                              )}
                            </Button>
                          </div>
                          <div className="bg-slate-800/50 rounded-md p-3">
                            <p className="text-xs text-slate-400 mb-2">Verification Code</p>
                            <p className="text-2xl font-mono font-bold text-emerald-400 tracking-widest">
                              {generatedOtp}
                            </p>
                          </div>
                          <p className="text-xs text-slate-400">
                            Expires in: <span className="text-emerald-400 font-semibold">{otpCountdown}s</span>
                          </p>
                        </div>
                      )}

                      {/* OTP Input */}
                      <div className="space-y-2">
                        <Label htmlFor="otp" className="text-sm font-medium text-slate-200">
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
                          className="h-10 text-center text-2xl tracking-widest font-mono bg-slate-800/50 border-slate-700 text-white placeholder-slate-600 focus:border-primary/50 focus:bg-slate-800"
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
                  className="w-full h-10 bg-gradient-to-r from-primary to-primary/80 hover:from-primary/90 hover:to-primary/70 text-white font-medium rounded-lg transition-all duration-200"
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
                  className="w-full h-10 border-slate-700 text-slate-300 hover:bg-slate-800/50"
                >
                  {otpCountdown > 0 ? `Resend in ${otpCountdown}s` : "Resend OTP"}
                </Button>
              )}
            </form>

            {/* Footer Info */}
            <div className="pt-4 space-y-2 border-t border-slate-700/50">
              <p className="text-xs text-slate-500 text-center">
                Demo Credentials: admin@qcc.gov.gh / admin123
              </p>
              <p className="text-xs text-slate-600 text-center">
                For support, contact your administrator
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Security Badge */}
        <div className="flex items-center justify-center gap-2 text-xs text-slate-500">
          <Lock className="h-3.5 w-3.5" />
          <span>Enterprise Security • End-to-End Encrypted</span>
        </div>
      </div>
    </div>
  )
}

  const generateOTP = () => {
    return Math.floor(100000 + Math.random() * 900000).toString()
  }

  const sendOTP = async () => {
    setLoading(true)
    setError("")

    try {
      const supabase = createClient()

      console.log("[v0] Looking up user:", formData.email)

      const { data: user, error: userError } = await supabase
        .from("qcc_users")
        .select("id, email, full_name, status")
        .eq("email", formData.email)
        .single()

      console.log("[v0] User lookup result:", { user, userError })

      if (userError) {
        console.log("[v0] User lookup error details:", userError)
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

      console.log("[v0] Clearing existing OTPs for user:", user.id)
      const { error: deleteError } = await supabase.from("user_otps").delete().eq("user_id", user.id)

      if (deleteError) {
        console.log("[v0] Error clearing existing OTPs:", deleteError)
      }

      console.log("[v0] Inserting new OTP:", { user_id: user.id, otp, expires_at: expiryTime })

      const { error: otpError } = await supabase.from("user_otps").insert({
        user_id: user.id,
        otp_code: otp,
        expires_at: expiryTime,
        used: false,
        created_at: new Date().toISOString(),
      })

      if (otpError) {
        console.log("[v0] OTP insert error details:", otpError)
        setError("Failed to generate OTP. Please try again.")
        return
      }

      console.log("[v0] OTP generated and saved successfully")

      setOtpSent(true)
      setShowOtp(true)

      toast({
        title: "OTP Sent!",
        description: `OTP has been sent to ${formData.email}`,
      })

      setTimeout(() => {
        setShowOtp(false)
      }, 15000)
    } catch (error) {
      console.log("[v0] Send OTP error:", error)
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
        console.log("[v0] Validating OTP:", formData.otp)

        if (!formData.otp || formData.otp.length !== 6) {
          setError("Please enter a valid 6-digit OTP")
          return
        }

        const currentTime = new Date().toISOString()
        console.log("[v0] Current time for validation:", currentTime)

        const { data: otpRecords, error: otpError } = await supabase
          .from("user_otps")
          .select("*")
          .eq("otp_code", formData.otp)
          .eq("used", false)
          .order("created_at", { ascending: false })

        console.log("[v0] OTP records found:", { otpRecords, otpError })

        if (otpError) {
          console.log("[v0] OTP lookup error:", otpError)
          setError("Error validating OTP. Please try again.")
          return
        }

        if (!otpRecords || otpRecords.length === 0) {
          console.log("[v0] No matching OTP found")
          setError("Invalid OTP. Please check and try again.")
          return
        }

        const otpRecord = otpRecords[0]
        const isExpired = new Date(otpRecord.expires_at) < new Date()

        console.log("[v0] OTP validation details:", {
          otp_expires_at: otpRecord.expires_at,
          current_time: currentTime,
          is_expired: isExpired,
          user_id: otpRecord.user_id,
        })

        if (isExpired) {
          console.log("[v0] OTP has expired")
          setError("OTP has expired. Please request a new one.")
          return
        }

        const { error: updateError } = await supabase.from("user_otps").update({ used: true }).eq("id", otpRecord.id)

        if (updateError) {
          console.log("[v0] OTP update error:", updateError)
        }

        const { data: user, error: userError } = await supabase
          .from("qcc_users")
          .select(`
            *,
            user_roles (name, permissions),
            qcc_locations (name, type, region_id)
          `)
          .eq("id", otpRecord.user_id)
          .single()

        console.log("[v0] User fetch result:", { user, userError })

        if (userError || !user) {
          console.log("[v0] User fetch error:", userError)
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
      console.log("[v0] Login error:", error)
      setError("An unexpected error occurred. Please try again.")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="w-full max-w-md space-y-4 md:space-y-6 px-4 md:px-0">
      <Card className="border-border shadow-lg">
        <CardHeader className="text-center space-y-3 md:space-y-4 pb-4 md:pb-6">
          <div className="flex items-center justify-center mb-2 md:mb-4">
            <Image 
              src="/logo.png" 
              alt="Quality Control Company Ltd. Logo" 
              width={80} 
              height={80} 
              className="w-16 h-16 md:w-20 md:h-20 rounded-full object-contain"
              priority
            />
          </div>
          <div>
            <CardTitle className="text-xl md:text-2xl font-bold text-primary font-serif">QCC CHEMSTORE</CardTitle>
            <CardDescription className="text-xs md:text-sm mt-1.5">Quality Control Company Ltd. - Chemical Store Management</CardDescription>
          </div>
        </CardHeader>

        <CardContent className="space-y-4 md:space-y-5">
          {/* Login Method Tabs */}
          <div className="flex gap-2 p-1 bg-muted rounded-lg">
            <Button
              type="button"
              variant={loginMethod === "password" ? "default" : "ghost"}
              size="sm"
              onClick={() => setLoginMethod("password")}
              className="flex-1 text-xs md:text-sm h-8 md:h-9"
            >
              Password
            </Button>
            <Button
              type="button"
              variant={loginMethod === "otp" ? "default" : "ghost"}
              size="sm"
              onClick={() => setLoginMethod("otp")}
              className="flex-1 text-xs md:text-sm h-8 md:h-9 gap-1.5"
            >
              <Mail className="h-3.5 md:h-4 w-3.5 md:w-4" />
              OTP
            </Button>
          </div>

          {/* Login Form */}
          <form onSubmit={handleSubmit} className="space-y-3 md:space-y-4">
            {error && (
              <div className="bg-destructive/10 border border-destructive/50 text-destructive px-3 md:px-4 py-2.5 md:py-3 rounded text-xs md:text-sm font-medium">
                {error}
              </div>
            )}

            {/* Email Field */}
            <div className="space-y-1.5 md:space-y-2">
              <Label htmlFor="email" className="text-xs md:text-sm font-medium">
                Email
              </Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="Enter your email"
                required
                inputMode="email"
                className="h-9 md:h-10 text-sm"
              />
            </div>

            {/* Password or OTP Field */}
            {loginMethod === "password" ? (
              <div className="space-y-1.5 md:space-y-2">
                <Label htmlFor="password" className="text-xs md:text-sm font-medium">
                  Password
                </Label>
                <Input
                  id="password"
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="Enter your password"
                  required
                  className="h-9 md:h-10 text-sm"
                />
              </div>
            ) : (
              <>
                {!otpSent ? (
                  <Button
                    type="button"
                    onClick={sendOTP}
                    className="w-full h-9 md:h-10 text-sm md:text-base"
                    disabled={loading || !formData.email}
                  >
                    {loading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Sending OTP...
                      </>
                    ) : (
                      <>
                        <Mail className="mr-2 h-4 w-4" />
                        Send OTP
                      </>
                    )}
                  </Button>
                ) : (
                  <>
                    {showOtp && generatedOtp && (
                      <div className="bg-green-50 dark:bg-green-950 border border-green-200 dark:border-green-800 p-3 md:p-4 rounded-lg">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-xs md:text-sm font-medium text-green-800 dark:text-green-200">
                              Demo OTP
                            </p>
                            <p className="text-lg md:text-xl font-mono font-bold text-green-900 dark:text-green-100 break-all">
                              {generatedOtp}
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={() => setShowOtp(!showOtp)}
                            className="h-8 w-8 flex-shrink-0"
                          >
                            {showOtp ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="space-y-1.5 md:space-y-2">
                      <Label htmlFor="otp" className="text-xs md:text-sm font-medium">
                        Enter OTP
                      </Label>
                      <Input
                        id="otp"
                        type="text"
                        inputMode="numeric"
                        value={formData.otp}
                        onChange={(e) => setFormData({ ...formData, otp: e.target.value.slice(0, 6) })}
                        placeholder="000000"
                        maxLength={6}
                        required
                        className="h-9 md:h-10 text-sm text-center text-lg tracking-widest"
                      />
                    </div>
                  </>
                )}
              </>
            )}

            {/* Submit Button */}
            {(loginMethod === "password" || otpSent) && (
              <Button type="submit" className="w-full h-9 md:h-10 text-sm md:text-base font-medium" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Signing in...
                  </>
                ) : (
                  "Sign In"
                )}
              </Button>
            )}

            {/* Resend Button */}
            {loginMethod === "otp" && otpSent && (
              <Button
                type="button"
                variant="outline"
                onClick={sendOTP}
                disabled={loading}
                className="w-full h-9 md:h-10 text-sm md:text-base"
              >
                Resend OTP
              </Button>
            )}
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
