"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { ArrowLeft, Mail, Send, Info } from "lucide-react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { BroadcastComposer } from "./broadcast-composer"
import { BroadcastMessages } from "./broadcast-messages"
import { cn } from "@/lib/utils"

interface User {
  id: number
  full_name: string
  email: string
  role_id?: number
  location_id?: number
  user_roles?: { name: string }
  qcc_locations?: { name: string; type: string; region_id?: number }
}

type NavTab = "messages" | "info"

export function EnhancedMessageCenter() {
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [currentUserRole, setCurrentUserRole] = useState<string>("")
  const [canBroadcast, setCanBroadcast] = useState(false)
  const [broadcastOpen, setBroadcastOpen] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)
  const [activeTab, setActiveTab] = useState<NavTab>("messages")

  useEffect(() => {
    loadCurrentUser()
  }, [])

  const loadCurrentUser = async () => {
    try {
      const userData = localStorage.getItem("qcc_user")
      if (!userData) return
      const user = JSON.parse(userData)
      setCurrentUser(user)

      const supabase = createClient()
      const { data: userDetails } = await supabase
        .from("qcc_users")
        .select("*, user_roles(name), qcc_locations(name, type, region_id)")
        .eq("id", user.id)
        .single()

      if (userDetails) {
        const roleName = userDetails.user_roles?.name?.toLowerCase() || ""
        setCurrentUserRole(roleName)
        const canSendRoles = [
          "admin",
          "regional manager",
          "head office executive",
          "head office account head",
          "head office head of department",
          "head office central store keeper",
          "head office central stores keeper",
          "ho central store keeper",
          "ho central stores keeper",
        ]
        setCanBroadcast(
          canSendRoles.includes(roleName) ||
          (roleName.includes("nsawam") && (roleName.includes("store keeper") || roleName.includes("stores keeper")))
        )
      }
    } catch (error) {
      console.error("Failed to load current user:", error)
    }
  }

  return (
    <div className="flex flex-col h-full min-h-screen bg-background">
      {/* Top bar */}
      <div className="border-b border-border bg-card px-6 py-4">
        <div className="flex items-center justify-between max-w-7xl mx-auto">
          <div className="flex items-center gap-4">
            <Link href="/">
              <Button variant="ghost" size="sm" className="gap-2 text-muted-foreground hover:text-foreground">
                <ArrowLeft className="h-4 w-4" />
                Dashboard
              </Button>
            </Link>
            <div className="h-5 w-px bg-border" />
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                <Mail className="h-4 w-4 text-primary" />
              </div>
              <div>
                <h1 className="text-base font-semibold leading-none">Messaging</h1>
                <p className="text-xs text-muted-foreground mt-0.5">QCC Internal Communications</p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {currentUser && (
              <span className="text-sm text-muted-foreground hidden md:block">
                {currentUser.full_name}
              </span>
            )}
            {canBroadcast && (
              <>
                <Button
                  size="sm"
                  onClick={() => setBroadcastOpen(true)}
                  className="gap-2"
                >
                  <Send className="h-3.5 w-3.5" />
                  New Broadcast
                </Button>
                <BroadcastComposer
                  open={broadcastOpen}
                  onOpenChange={setBroadcastOpen}
                  currentUser={currentUser}
                  onSuccess={() => setRefreshKey(k => k + 1)}
                />
              </>
            )}
          </div>
        </div>
      </div>

      {/* Nav tabs */}
      <div className="border-b border-border bg-card px-6">
        <div className="flex items-center gap-1 max-w-7xl mx-auto">
          {(["messages", "info"] as NavTab[]).map((tab) => (
            <button
              key={tab}
              onClick={() => setActiveTab(tab)}
              className={cn(
                "flex items-center gap-2 px-4 py-3 text-sm font-medium border-b-2 transition-colors",
                activeTab === tab
                  ? "border-primary text-primary"
                  : "border-transparent text-muted-foreground hover:text-foreground"
              )}
            >
              {tab === "messages" ? <Mail className="h-4 w-4" /> : <Info className="h-4 w-4" />}
              {tab === "messages" ? "Messages" : "How it works"}
            </button>
          ))}
        </div>
      </div>

      {/* Content */}
      <div className="flex-1 overflow-hidden px-6 py-5 max-w-7xl w-full mx-auto">
        {activeTab === "messages" && currentUser && (
          <BroadcastMessages key={refreshKey} currentUser={currentUser} />
        )}

        {activeTab === "info" && (
          <div className="max-w-2xl space-y-6 py-2">
            <div>
              <h2 className="text-base font-semibold mb-3">Who Can Send Broadcasts?</h2>
              <div className="space-y-2">
                {[
                  { role: "Admins", desc: "Can send broadcasts across users" },
                  { role: "Regional Managers", desc: "Can send broadcasts across users" },
                  { role: "HO Executive", desc: "Can send broadcasts across users" },
                  { role: "HO Account Head", desc: "Can send broadcasts across users" },
                  { role: "HO Head of Department", desc: "Can send broadcasts across users" },
                  { role: "HO Central/Nsawam Store Keeper", desc: "Can send broadcasts across users" },
                ].map((item) => (
                  <div key={item.role} className="flex items-start gap-3 p-3 rounded-lg border border-border bg-card">
                    <span className="w-1.5 h-1.5 rounded-full bg-primary mt-2 flex-shrink-0" />
                    <div>
                      <span className="text-sm font-medium">{item.role}</span>
                      <span className="text-sm text-muted-foreground"> — {item.desc}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h2 className="text-base font-semibold mb-3">Priority Levels</h2>
              <div className="grid grid-cols-2 gap-3">
                {[
                  { label: "Urgent", desc: "Critical alerts",      cls: "border-red-200    bg-red-50    text-red-800" },
                  { label: "High",   desc: "Important notices",    cls: "border-orange-200 bg-orange-50 text-orange-800" },
                  { label: "Medium", desc: "Regular information",  cls: "border-blue-200   bg-blue-50   text-blue-800" },
                  { label: "Low",    desc: "Non-urgent updates",   cls: "border-green-200  bg-green-50  text-green-800" },
                ].map((p) => (
                  <div key={p.label} className={cn("rounded-lg border p-3", p.cls)}>
                    <p className="font-medium text-sm">{p.label}</p>
                    <p className="text-xs opacity-75 mt-0.5">{p.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h2 className="text-base font-semibold mb-3">Read Receipts</h2>
              <p className="text-sm text-muted-foreground leading-relaxed">
                When you send a broadcast, you can track the read status of each recipient. 
                Messages you have already read will not appear as new notifications when you log in again.
                The delivery statistics show how many staff members have read your message.
              </p>
            </div>

            {!canBroadcast && (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-4">
                <p className="text-sm text-amber-800">
                  Your current role does not have permission to send broadcasts. 
                  Contact your administrator if you believe this is incorrect.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
