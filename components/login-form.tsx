"use client"

import type React from "react"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Loader2, Package, Mail, Eye, EyeOff } from "lucide-react"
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
    <div className="w-full max-w-md space-y-6">
      <Card>
        <CardHeader className="text-center">
          <div className="flex items-center justify-center mb-4">
            <div className="bg-primary rounded-full p-3">
              <Package className="h-6 w-6 text-primary-foreground" />
            </div>
          </div>
          <CardTitle className="text-2xl font-bold text-primary font-serif">QCC CHEMSTORE</CardTitle>
          <CardDescription>Sign in to access the chemical store management system</CardDescription>
        </CardHeader>

        <CardContent>
          <div className="flex gap-2 mb-6">
            <Button
              type="button"
              variant={loginMethod === "password" ? "default" : "outline"}
              size="sm"
              onClick={() => setLoginMethod("password")}
              className="flex-1"
            >
              Password
            </Button>
            <Button
              type="button"
              variant={loginMethod === "otp" ? "default" : "outline"}
              size="sm"
              onClick={() => setLoginMethod("otp")}
              className="flex-1"
            >
              <Mail className="h-4 w-4 mr-1" />
              OTP
            </Button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="bg-destructive/10 border border-destructive/50 text-destructive px-4 py-3 rounded text-sm">
                {error}
              </div>
            )}

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={formData.email}
                onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                placeholder="Enter your email"
                required
              />
            </div>

            {loginMethod === "password" ? (
              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="Enter your password"
                  required
                />
              </div>
            ) : (
              <>
                {!otpSent ? (
                  <Button type="button" onClick={sendOTP} className="w-full" disabled={loading || !formData.email}>
                    {loading ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Sending OTP...
                      </>
                    ) : (
                      <>
                        <Mail className="mr-2 h-4 w-4" />
                        Send OTP to Email
                      </>
                    )}
                  </Button>
                ) : (
                  <>
                    {showOtp && generatedOtp && (
                      <div className="bg-green-50 border border-green-200 p-4 rounded-lg">
                        <div className="flex items-center justify-between">
                          <div>
                            <p className="text-sm font-medium text-green-800">Demo OTP (Auto-hide in 15s)</p>
                            <p className="text-lg font-mono font-bold text-green-900">{generatedOtp}</p>
                          </div>
                          <Button type="button" variant="ghost" size="sm" onClick={() => setShowOtp(!showOtp)}>
                            {showOtp ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          </Button>
                        </div>
                      </div>
                    )}

                    <div className="space-y-2">
                      <Label htmlFor="otp">Enter OTP</Label>
                      <Input
                        id="otp"
                        type="text"
                        value={formData.otp}
                        onChange={(e) => setFormData({ ...formData, otp: e.target.value })}
                        placeholder="Enter 6-digit OTP"
                        maxLength={6}
                        required
                      />
                    </div>

                    <Button
                      type="button"
                      variant="outline"
                      onClick={sendOTP}
                      disabled={loading}
                      className="w-full bg-transparent"
                    >
                      Resend OTP
                    </Button>
                  </>
                )}
              </>
            )}

            {(loginMethod === "password" || otpSent) && (
              <Button type="submit" className="w-full" disabled={loading}>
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
          </form>
        </CardContent>
      </Card>

      <Card className="bg-muted/50">
        <CardHeader>
          <CardTitle className="text-sm">Demo Credentials</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          <div>
            <strong>Admin:</strong> admin@qcc.gov.gh / admin123
          </div>
          <div>
            <strong>Central Keeper:</strong> kwame.asante@qcc.gov.gh / keeper123
          </div>
          <div>
            <strong>Regional Keeper:</strong> ama.osei@qcc.gov.gh / regional123
          </div>
          <div>
            <strong>District Keeper:</strong> kofi.mensah@qcc.gov.gh / district123
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
