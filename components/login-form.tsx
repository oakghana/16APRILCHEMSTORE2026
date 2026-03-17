"use client"

import type React from "react"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Loader2, Mail, Eye, EyeOff } from "lucide-react"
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
  const [formData, setFormData] = useState({
    email: "",
    password: "",
    otp: "",
  })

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
