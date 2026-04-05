"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Loader2, Mail, Eye, EyeOff, Lock, AlertCircle, CheckCircle2 } from "lucide-react"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { toast } from "sonner"

type LoginMethod = "password" | "otp"

export function LoginForm() {
  const router = useRouter()

  const [method, setMethod] = useState<LoginMethod>("password")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [otp, setOtp] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [otpSent, setOtpSent] = useState(false)
  const [otpCountdown, setOtpCountdown] = useState(0)
  const [splash, setSplash] = useState(true)

  // Splash screen — 600ms only
  useEffect(() => {
    const t = setTimeout(() => setSplash(false), 600)
    return () => clearTimeout(t)
  }, [])

  // OTP countdown
  useEffect(() => {
    if (otpCountdown <= 0) return
    const t = setTimeout(() => setOtpCountdown(c => c - 1), 1000)
    return () => clearTimeout(t)
  }, [otpCountdown])

  const switchMethod = (m: LoginMethod) => {
    setMethod(m)
    setError("")
    setOtpSent(false)
    setOtp("")
    setPassword("")
  }

  // ─── Password Login ──────────────────────────────────────────────
  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (loading) return
    if (!email.trim()) { setError("Please enter your email address."); return }
    if (!password) { setError("Please enter your password."); return }

    setLoading(true)
    setError("")

    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim(), password }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Login failed. Please try again.")
        return
      }

      // Persist user session in localStorage
      localStorage.setItem("qcc_user", JSON.stringify(data.user))

      toast.success(`Welcome, ${data.user.full_name}!`)

      // Small delay so localStorage write is flushed
      await new Promise(r => setTimeout(r, 80))

      const roleName = data.user?.user_roles?.name
      router.push(roleName === "Research Supervisor" ? "/supervisor/dashboard" : "/")
    } catch {
      setError("Network error. Please check your connection and try again.")
    } finally {
      setLoading(false)
    }
  }

  // ─── OTP Send ────────────────────────────────────────────────────
  const handleSendOtp = async () => {
    if (loading || !email.trim()) {
      if (!email.trim()) setError("Please enter your email address.")
      return
    }

    setLoading(true)
    setError("")

    try {
      const res = await fetch("/api/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || "Failed to send OTP. Please try again.")
        return
      }

      setOtpSent(true)
      setOtpCountdown(60)
      toast.success("OTP sent! Check your email.")
    } catch {
      setError("Failed to send OTP. Check your connection.")
    } finally {
      setLoading(false)
    }
  }

  // ─── OTP Login ───────────────────────────────────────────────────
  const handleOtpLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    if (loading) return
    if (!email.trim()) { setError("Please enter your email address."); return }
    if (otp.length !== 6) { setError("Please enter the 6-digit code."); return }

    setLoading(true)
    setError("")

    try {
      // Validate user exists first
      const loginRes = await fetch("/api/auth/otp-verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase(), otp }),
      })

      const data = await loginRes.json()

      if (!loginRes.ok) {
        setError(data.error || "Invalid or expired OTP.")
        return
      }

      localStorage.setItem("qcc_user", JSON.stringify(data.user))
      toast.success(`Welcome, ${data.user.full_name}!`)
      await new Promise(r => setTimeout(r, 80))

      const roleName = data.user?.user_roles?.name
      router.push(roleName === "Research Supervisor" ? "/supervisor/dashboard" : "/")
    } catch {
      setError("Network error. Please check your connection.")
    } finally {
      setLoading(false)
    }
  }

  // ─── Splash screen ───────────────────────────────────────────────
  if (splash) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center gap-4">
        <Image src="/logo.png" alt="QCC Logo" width={80} height={80} className="rounded-full object-contain animate-pulse" priority />
        <h1 className="text-xl font-semibold text-green-800">CHEMSTORE</h1>
        <Loader2 className="h-5 w-5 animate-spin text-green-600 mt-2" />
      </div>
    )
  }

  // ─── Main login UI ───────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-white flex items-center justify-center p-4">
      <div className="w-full max-w-sm">

        {/* Logo + Title */}
        <div className="text-center mb-8">
          <Image src="/logo.png" alt="QCC Logo" width={64} height={64} className="mx-auto rounded-full object-contain mb-4" priority />
          <h1 className="text-lg font-bold text-gray-900 uppercase tracking-wide">Sign In to CHEMSTORE</h1>
          <p className="text-xs text-gray-500 mt-1">Quality Control Company Ltd. Ghana</p>
        </div>

        {/* Method toggle */}
        <div className="flex bg-gray-100 rounded-lg p-1 mb-6">
          {(["password", "otp"] as LoginMethod[]).map(m => (
            <button
              key={m}
              type="button"
              onClick={() => switchMethod(m)}
              className={`flex-1 py-2 text-sm font-medium rounded-md transition-all capitalize ${
                method === m ? "bg-white text-gray-900 shadow-sm" : "text-gray-500 hover:text-gray-700"
              }`}
            >
              {m === "password" ? "Password" : "OTP"}
            </button>
          ))}
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-start gap-2 p-3 mb-4 bg-red-50 border border-red-200 rounded-lg">
            <AlertCircle className="h-4 w-4 text-red-500 mt-0.5 shrink-0" />
            <p className="text-sm text-red-700">{error}</p>
          </div>
        )}

        {/* ── PASSWORD FORM ── */}
        {method === "password" && (
          <form onSubmit={handlePasswordLogin} className="space-y-4">
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1.5">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  id="email"
                  type="email"
                  value={email}
                  onChange={e => { setEmail(e.target.value.toLowerCase()); setError("") }}
                  placeholder="you@qccgh.com"
                  disabled={loading}
                  autoComplete="email"
                  className="pl-10 h-11"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={e => { setPassword(e.target.value); setError("") }}
                  placeholder="Enter password"
                  disabled={loading}
                  autoComplete="current-password"
                  className="pl-10 pr-10 h-11"
                />
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPassword(v => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="w-full h-11 bg-green-600 hover:bg-green-700 text-white font-semibold"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Sign In"}
            </Button>
          </form>
        )}

        {/* ── OTP FORM ── */}
        {method === "otp" && (
          <form onSubmit={handleOtpLogin} className="space-y-4">
            <div>
              <label htmlFor="otp-email" className="block text-sm font-medium text-gray-700 mb-1.5">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
                <Input
                  id="otp-email"
                  type="email"
                  value={email}
                  onChange={e => { setEmail(e.target.value.toLowerCase()); setError("") }}
                  placeholder="you@qccgh.com"
                  disabled={loading || otpSent}
                  autoComplete="email"
                  className="pl-10 h-11"
                />
              </div>
            </div>

            {!otpSent ? (
              <Button
                type="button"
                onClick={handleSendOtp}
                disabled={loading || !email.trim()}
                className="w-full h-11 bg-green-600 hover:bg-green-700 text-white font-semibold"
              >
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send OTP"}
              </Button>
            ) : (
              <>
                <div className="p-3 bg-green-50 border border-green-200 rounded-lg flex items-center gap-2">
                  <CheckCircle2 className="h-4 w-4 text-green-600 shrink-0" />
                  <p className="text-sm text-green-700">
                    Code sent to <strong>{email}</strong>
                    {otpCountdown > 0 && <span className="ml-1 text-green-600">· expires in {otpCountdown}s</span>}
                  </p>
                </div>

                <div>
                  <label htmlFor="otp-code" className="block text-sm font-medium text-gray-700 mb-1.5">6-digit code</label>
                  <Input
                    id="otp-code"
                    type="text"
                    inputMode="numeric"
                    value={otp}
                    onChange={e => { setOtp(e.target.value.replace(/\D/g, "").slice(0, 6)); setError("") }}
                    placeholder="000000"
                    maxLength={6}
                    autoFocus
                    autoComplete="one-time-code"
                    className="h-11 text-center text-xl tracking-[0.4em] font-mono"
                  />
                </div>

                <Button
                  type="submit"
                  disabled={loading || otp.length !== 6}
                  className="w-full h-11 bg-green-600 hover:bg-green-700 text-white font-semibold"
                >
                  {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Verify & Sign In"}
                </Button>

                <button
                  type="button"
                  onClick={handleSendOtp}
                  disabled={loading || otpCountdown > 0}
                  className="w-full text-sm text-center text-green-600 hover:text-green-700 disabled:text-gray-400 transition-colors"
                >
                  {otpCountdown > 0 ? `Resend in ${otpCountdown}s` : "Resend code"}
                </button>
              </>
            )}
          </form>
        )}
      </div>
    </div>
  )
}
