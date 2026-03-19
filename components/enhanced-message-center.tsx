"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Mail, Send, ArrowLeft } from "lucide-react"
import Link from "next/link"
import { createClient } from "@/lib/supabase/client"
import { BroadcastComposer } from "./broadcast-composer"
import { BroadcastMessages } from "./broadcast-messages"

interface User {
  id: number
  full_name: string
  email: string
  role_id?: number
  location_id?: number
  user_roles?: { name: string }
  qcc_locations?: { name: string; type: string; region_id?: number }
}

export function EnhancedMessageCenter() {
  const [currentUser, setCurrentUser] = useState<User | null>(null)
  const [currentUserRole, setCurrentUserRole] = useState<string>("")
  const [canBroadcast, setCanBroadcast] = useState(false)
  const [broadcastOpen, setBroadcastOpen] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  useEffect(() => {
    loadCurrentUser()
  }, [])

  const loadCurrentUser = async () => {
    try {
      const userData = localStorage.getItem("qcc_user")
      if (userData) {
        const user = JSON.parse(userData)
        setCurrentUser(user)

        // Fetch full user details including role and location
        const supabase = createClient()
        const { data: userDetails, error } = await supabase
          .from("qcc_users")
          .select(
            `
            *,
            user_roles(name),
            qcc_locations(name, type, region_id)
          `
          )
          .eq("id", user.id)
          .single()

        if (!error && userDetails) {
          const roleName = userDetails.user_roles?.name?.toLowerCase() || ""
          setCurrentUserRole(roleName)

          // Check if user can broadcast
          const canSendBroadcast =
            roleName === "admin" ||
            roleName.includes("store keeper") ||
            (roleName.includes("district") && roleName.includes("head")) ||
            (roleName.includes("regional") && roleName.includes("head"))

          setCanBroadcast(canSendBroadcast)
        }
      }
    } catch (error) {
      console.error("Failed to load current user:", error)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link href="/">
            <Button variant="outline" size="sm" className="gap-2">
              <ArrowLeft className="h-4 w-4" />
              Dashboard
            </Button>
          </Link>
          <div className="space-y-1">
            <h2 className="text-3xl font-bold flex items-center gap-2">
              <Mail className="h-8 w-8 text-primary" />
              Messaging Platform
            </h2>
            <p className="text-sm text-muted-foreground">
              Communicate with your team using individual and broadcast messages
            </p>
          </div>
        </div>

        {canBroadcast && (
          <BroadcastComposer
            open={broadcastOpen}
            onOpenChange={setBroadcastOpen}
            currentUser={currentUser}
            onSuccess={() => setRefreshKey((prev) => prev + 1)}
          />
        )}
      </div>

      {/* Main Content */}
      <Tabs defaultValue="broadcasts" className="w-full">
        <TabsList className="grid w-full grid-cols-1 md:grid-cols-2 gap-2">
          <TabsTrigger value="broadcasts" className="gap-2">
            <Send className="h-4 w-4" />
            Broadcast Messages
          </TabsTrigger>
          <TabsTrigger value="info" className="gap-2">
            <Mail className="h-4 w-4" />
            Information
          </TabsTrigger>
        </TabsList>

        {/* Broadcasts Tab */}
        <TabsContent value="broadcasts" className="space-y-4">
          {currentUser && (
            <BroadcastMessages key={refreshKey} currentUser={currentUser} />
          )}
        </TabsContent>

        {/* Info Tab */}
        <TabsContent value="info" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Hierarchical Messaging System</CardTitle>
              <CardDescription>
                Understanding the broadcast messaging system
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div>
                <h4 className="font-semibold mb-2">Who Can Send Broadcasts?</h4>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <span className="text-primary font-bold">•</span>
                    <span><strong>Admins</strong> - Can send to all staff members</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-primary font-bold">•</span>
                    <span><strong>Regional Store Keepers</strong> - Can send to district staff in their region</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-primary font-bold">•</span>
                    <span><strong>District Store Keepers</strong> - Can send to staff in their district</span>
                  </li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold mb-2">Broadcast Types</h4>
                <ul className="space-y-2 text-sm text-muted-foreground">
                  <li className="flex items-start gap-2">
                    <span className="text-primary font-bold">•</span>
                    <span><strong>By Role</strong> - Send to all staff members</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-primary font-bold">•</span>
                    <span><strong>By Location</strong> - Send to specific stores or offices</span>
                  </li>
                  <li className="flex items-start gap-2">
                    <span className="text-primary font-bold">•</span>
                    <span><strong>By Region</strong> - Send to specific regions and their districts</span>
                  </li>
                </ul>
              </div>

              <div>
                <h4 className="font-semibold mb-2">Message Priority Levels</h4>
                <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                  <div className="p-3 rounded-lg bg-green-50 dark:bg-green-950/20 border border-green-200 dark:border-green-800">
                    <p className="font-medium text-green-900 dark:text-green-300 text-sm">Low</p>
                    <p className="text-xs text-green-700 dark:text-green-400">Non-urgent updates</p>
                  </div>
                  <div className="p-3 rounded-lg bg-blue-50 dark:bg-blue-950/20 border border-blue-200 dark:border-blue-800">
                    <p className="font-medium text-blue-900 dark:text-blue-300 text-sm">Medium</p>
                    <p className="text-xs text-blue-700 dark:text-blue-400">Regular information</p>
                  </div>
                  <div className="p-3 rounded-lg bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-800">
                    <p className="font-medium text-orange-900 dark:text-orange-300 text-sm">High</p>
                    <p className="text-xs text-orange-700 dark:text-orange-400">Important notices</p>
                  </div>
                  <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/20 border border-red-200 dark:border-red-800">
                    <p className="font-medium text-red-900 dark:text-red-300 text-sm">Urgent</p>
                    <p className="text-xs text-red-700 dark:text-red-400">Critical alerts</p>
                  </div>
                </div>
              </div>

              <div>
                <h4 className="font-semibold mb-2">Read Receipts</h4>
                <p className="text-sm text-muted-foreground">
                  When you send a broadcast message, you can track the read status of each recipient. The delivery statistics show how many staff members have read your message, helping you ensure important communications reach your team.
                </p>
              </div>

              {!canBroadcast && (
                <Card className="bg-amber-50 dark:bg-amber-950/20 border-amber-200 dark:border-amber-800">
                  <CardContent className="pt-6">
                    <p className="text-sm text-amber-900 dark:text-amber-300">
                      Your current role does not have permission to send broadcast messages. Only admin, regional store keepers, and district store keepers can send broadcasts.
                    </p>
                  </CardContent>
                </Card>
              )}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
