"use client"

import type React from "react"
import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Loader2, Mail, Lock, Eye, EyeOff, AlertCircle, Beaker } from "lucide-react"
import Image from "next/image"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { useToast } from "@/hooks/use-toast"

// Prevent duplicate submissions
let lastSubmitTime = 0
function canSubmit(): boolean {
  const now = Date.now()
  if (now - lastSubmitTime < 1000) return false
  lastSubmitTime = now
  return true
}

export function ResearchLabLoginForm() {
  const router = useRouter()
  const { toast } = useToast()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [formData, setFormData] = useState({
    email: "",
    password: "",
  })

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSubmit() || loading) return

    setLoading(true)
    setError("")

    const timeoutId = setTimeout(() => {
      if (loading) {
        setError("Login taking too long. Please check your connection and try again.")
        setLoading(false)
      }
    }, 15000)

    try {
      const supabase = createClient()

      // Lookup user with Research Lab Staff role
      const { data: user, error: userError } = await supabase
        .from("qcc_users")
        .select(
          `
          *,
          user_roles (name, permissions),
          qcc_locations (name, type, region_id)
        `
        )
        .eq("email", formData.email.toLowerCase().trim())
        .eq("status", "active")
        .single()

      if (userError || !user) {
        clearTimeout(timeoutId)
        setError("Invalid email or password")
        setLoading(false)
        return
      }

      // Check if user is Research Lab Staff
      if ((user as any).user_roles?.name !== "Research Lab Staff") {
        clearTimeout(timeoutId)
        setError("This portal is for Research Lab Staff only")
        setLoading(false)
        return
      }

      // Verify password
      if ((user as any).password_hash !== formData.password) {
        clearTimeout(timeoutId)
        setError("Invalid email or password")
        setLoading(false)
        return
      }

      const userData = user as any
      localStorage.setItem("qcc_user", JSON.stringify(userData))

      // Update last login
      supabase
        .from("qcc_users")
        .update({ last_login: new Date().toISOString() })
        .eq("id", userData.id)
        .then()

      toast({
        title: "Welcome!",
        description: `Logged in as ${userData.full_name}`,
      })

      clearTimeout(timeoutId)
      await new Promise(resolve => setTimeout(resolve, 100))
      router.push("/research-lab")
    } catch (error) {
      clearTimeout(timeoutId)
      console.error("[v0] Research lab login error:", error)
      setError("An unexpected error occurred. Please try again.")
      setLoading(false)
    } finally {
      clearTimeout(timeoutId)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 flex items-center justify-center p-4">
      {/* Background decoration */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute -top-40 -right-40 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl" />
        <div className="absolute -bottom-40 -left-40 w-80 h-80 bg-blue-500/10 rounded-full blur-3xl" />
      </div>

      {/* Content */}
      <div className="w-full max-w-sm relative z-10">
        {/* Logo and Header */}
        <div className="text-center mb-10">
          <div className="flex justify-center mb-4">
            <div className="p-4 bg-blue-600/20 rounded-2xl border border-blue-500/30">
              <Beaker className="h-8 w-8 text-blue-400" />
            </div>
          </div>
          <h1 className="text-3xl font-bold text-white mb-2">Research Lab</h1>
          <p className="text-slate-400">Chemical Tracking System</p>
          <p className="text-sm text-slate-500 mt-3">
            Track and manage your allocated chemicals securely
          </p>
        </div>

        {/* Form Card */}
        <div className="bg-slate-800/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl p-8 mb-6">
          {/* Error */}
          {error && (
            <div className="mb-6 p-4 bg-red-500/10 border border-red-500/30 rounded-lg flex items-start gap-3">
              <AlertCircle className="h-5 w-5 text-red-400 flex-shrink-0 mt-0.5" />
              <span className="text-sm text-red-400">{error}</span>
            </div>
          )}

          {/* Form */}
          <form onSubmit={handleSubmit} className="space-y-5">
            {/* Email */}
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-300 mb-2">
                Email Address
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <Input
                  id="email"
                  type="email"
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                  placeholder="researcher@lab.com"
                  disabled={loading}
                  className="pl-10 h-11 bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-500 focus:border-blue-500 focus:ring-blue-500/20"
                />
              </div>
            </div>

            {/* Password */}
            <div>
              <label htmlFor="password" className="block text-sm font-medium text-slate-300 mb-2">
                Password
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  placeholder="••••••••"
                  disabled={loading}
                  className="pl-10 pr-10 h-11 bg-slate-700/50 border-slate-600 text-white placeholder:text-slate-500 focus:border-blue-500 focus:ring-blue-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-400"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {/* Submit */}
            <Button
              type="submit"
              className="w-full h-11 bg-blue-600 hover:bg-blue-700 text-white font-semibold mt-6"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Signing in...
                </>
              ) : (
                "Sign in to Dashboard"
              )}
            </Button>
          </form>

          {/* Features */}
          <div className="mt-8 pt-6 border-t border-slate-700/50">
            <p className="text-xs text-slate-500 font-semibold mb-3">FEATURES</p>
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <div className="w-4 h-4 rounded-full bg-blue-500/30 border border-blue-500/50 flex-shrink-0 mt-1" />
                <span className="text-sm text-slate-400">Track allocated chemicals in real-time</span>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-4 h-4 rounded-full bg-blue-500/30 border border-blue-500/50 flex-shrink-0 mt-1" />
                <span className="text-sm text-slate-400">Log usage with purpose and date</span>
              </div>
              <div className="flex items-start gap-3">
                <div className="w-4 h-4 rounded-full bg-blue-500/30 border border-blue-500/50 flex-shrink-0 mt-1" />
                <span className="text-sm text-slate-400">Supervisor approval workflow</span>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <p className="text-center text-xs text-slate-500">
          Quality Control Company Ltd. Ghana
        </p>
      </div>
    </div>
  )
}
