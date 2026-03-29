"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { ScrollArea } from "@/components/ui/scroll-area"
import {
  Bell,
  Check,
  CheckCheck,
  X,
  Settings,
  AlertTriangle,
  Info,
  AlertCircle,
  Package,
  Users,
  Shield,
  Activity,
} from "lucide-react"
import { formatDistanceToNow } from "date-fns"
import { cn } from "@/lib/utils"
import { useNotifications, type Notification, type NotificationPreferences } from "@/lib/notification-service"
import { useToast } from "@/hooks/use-toast"

export function NotificationCenter() {
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(true)
  const [preferences, setPreferences] = useState<NotificationPreferences[]>([])
  const [showPreferences, setShowPreferences] = useState(false)
  const [activeTab, setActiveTab] = useState("all")

  const notificationService = useNotifications()
  const { toast } = useToast()

  useEffect(() => {
    loadNotifications()
    loadPreferences()

    // Subscribe to real-time notifications
    const unsubscribe = notificationService.subscribeToNotifications((notification) => {
      setNotifications((prev) => [notification, ...prev])
      setUnreadCount((prev) => prev + 1)

      // Show browser notification for critical/error notifications
      if (notification.severity === "CRITICAL" || notification.severity === "ERROR") {
        notificationService.showBrowserNotification(notification.title, {
          body: notification.message,
          tag: notification.id,
        })
      }

      toast({
        title: notification.title,
        description: notification.message,
        variant: notification.severity === "ERROR" || notification.severity === "CRITICAL" ? "destructive" : "default",
      })
    })

    // Request notification permission
    notificationService.requestNotificationPermission()

    return unsubscribe
  }, [])

  const loadNotifications = async () => {
    try {
      setLoading(true)
      const { data } = await notificationService.getNotifications({ limit: 100 })
      setNotifications(data)
      setUnreadCount(data.filter((n) => !n.read_at).length)
    } catch (error) {
      console.error("Error loading notifications:", error)
    } finally {
      setLoading(false)
    }
  }

  const loadPreferences = async () => {
    try {
      const prefs = await notificationService.getPreferences()
      setPreferences(prefs)
    } catch (error) {
      console.error("Error loading preferences:", error)
    }
  }

  const handleMarkAsRead = async (notificationId: string) => {
    const success = await notificationService.markAsRead(notificationId)
    if (success) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === notificationId ? { ...n, read_at: new Date().toISOString() } : n)),
      )
      setUnreadCount((prev) => Math.max(0, prev - 1))
    }
  }

  const handleMarkAllAsRead = async () => {
    const success = await notificationService.markAllAsRead()
    if (success) {
      setNotifications((prev) => prev.map((n) => ({ ...n, read_at: n.read_at || new Date().toISOString() })))
      setUnreadCount(0)
      toast({
        title: "All notifications marked as read",
        description: "All your notifications have been marked as read",
      })
    }
  }

  const handleDismiss = async (notificationId: string) => {
    const success = await notificationService.dismissNotification(notificationId)
    if (success) {
      setNotifications((prev) => prev.filter((n) => n.id !== notificationId))
      if (!notifications.find((n) => n.id === notificationId)?.read_at) {
        setUnreadCount((prev) => Math.max(0, prev - 1))
      }
    }
  }

  const handlePreferenceChange = async (
    notificationTypeId: string,
    field: keyof NotificationPreferences,
    value: boolean,
  ) => {
    const success = await notificationService.updatePreferences(notificationTypeId, {
      [field]: value,
    })

    if (success) {
      setPreferences((prev) =>
        prev.map((p) => (p.notification_type_id === notificationTypeId ? { ...p, [field]: value } : p)),
      )
      toast({
        title: "Preferences updated",
        description: "Your notification preferences have been saved",
      })
    }
  }

  const getSeverityIcon = (severity: string) => {
    switch (severity) {
      case "CRITICAL":
        return <AlertTriangle className="h-4 w-4 text-destructive" />
      case "ERROR":
        return <AlertCircle className="h-4 w-4 text-destructive" />
      case "WARNING":
        return <AlertTriangle className="h-4 w-4 text-warning" />
      default:
        return <Info className="h-4 w-4 text-info" />
    }
  }

  const getCategoryIcon = (category: string) => {
    switch (category) {
      case "chemical":
        return <Package className="h-4 w-4" />
      case "user":
        return <Users className="h-4 w-4" />
      case "security":
        return <Shield className="h-4 w-4" />
      case "system":
        return <Activity className="h-4 w-4" />
      default:
        return <Bell className="h-4 w-4" />
    }
  }

  const filteredNotifications = notifications.filter((notification) => {
    if (activeTab === "all") return true
    if (activeTab === "unread") return !notification.read_at
    return notification.notification_types?.category === activeTab
  })

  return (
    <div className="relative">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="sm" className="relative">
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && (
              <Badge
                variant="destructive"
                className="absolute -top-1 -right-1 h-5 w-5 flex items-center justify-center p-0 text-xs"
              >
                {unreadCount > 99 ? "99+" : unreadCount}
              </Badge>
            )}
          </Button>
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end" className="w-80">
          <div className="flex items-center justify-between p-2">
            <h4 className="font-semibold">Notifications</h4>
            <div className="flex items-center gap-1">
              {unreadCount > 0 && (
                <Button variant="ghost" size="sm" onClick={handleMarkAllAsRead} className="h-8 px-2 text-xs">
                  <CheckCheck className="h-3 w-3 mr-1" />
                  Mark all read
                </Button>
              )}

              <Dialog open={showPreferences} onOpenChange={setShowPreferences}>
                <DialogTrigger asChild>
                  <Button variant="ghost" size="sm" className="h-8 w-8 p-0">
                    <Settings className="h-4 w-4" />
                  </Button>
                </DialogTrigger>
                <DialogContent className="max-w-2xl">
                  <DialogHeader>
                    <DialogTitle>Notification Preferences</DialogTitle>
                    <DialogDescription>
                      Configure how you want to receive different types of notifications
                    </DialogDescription>
                  </DialogHeader>

                  <ScrollArea className="max-h-96">
                    <div className="space-y-4">
                      {preferences.map((pref) => (
                        <Card key={pref.notification_type_id}>
                          <CardHeader className="pb-3">
                            <div className="flex items-center gap-2">
                              {getCategoryIcon(pref.notification_types?.category || "")}
                              <CardTitle className="text-sm">{pref.notification_types?.name}</CardTitle>
                            </div>
                            <CardDescription className="text-xs">
                              {pref.notification_types?.description}
                            </CardDescription>
                          </CardHeader>
                          <CardContent className="pt-0">
                            <div className="grid grid-cols-2 gap-4">
                              <div className="flex items-center space-x-2">
                                <input
                                  type="checkbox"
                                  id={`${pref.notification_type_id}-app`}
                                  checked={pref.in_app_enabled}
                                  onChange={(e) =>
                                    handlePreferenceChange(pref.notification_type_id, "in_app_enabled", e.target.checked)
                                  }
                                  className="w-4 h-4 rounded border-border cursor-pointer"
                                />
                                <Label htmlFor={`${pref.notification_type_id}-app`} className="text-sm cursor-pointer">
                                  In-app
                                </Label>
                              </div>

                              <div className="flex items-center space-x-2">
                                <input
                                  type="checkbox"
                                  id={`${pref.notification_type_id}-email`}
                                  checked={pref.email_enabled}
                                  onChange={(e) =>
                                    handlePreferenceChange(pref.notification_type_id, "email_enabled", e.target.checked)
                                  }
                                  className="w-4 h-4 rounded border-border cursor-pointer"
                                />
                                <Label htmlFor={`${pref.notification_type_id}-email`} className="text-sm cursor-pointer">
                                  Email
                                </Label>
                              </div>

                              <div className="flex items-center space-x-2">
                                <input
                                  type="checkbox"
                                  id={`${pref.notification_type_id}-push`}
                                  checked={pref.push_enabled}
                                  onChange={(e) =>
                                    handlePreferenceChange(pref.notification_type_id, "push_enabled", e.target.checked)
                                  }
                                  className="w-4 h-4 rounded border-border cursor-pointer"
                                />
                                <Label htmlFor={`${pref.notification_type_id}-push`} className="text-sm cursor-pointer">
                                  Browser
                                </Label>
                              </div>

                              <div className="flex items-center space-x-2">
                                <input
                                  type="checkbox"
                                  id={`${pref.notification_type_id}-sms`}
                                  checked={pref.sms_enabled}
                                  onChange={(e) =>
                                    handlePreferenceChange(pref.notification_type_id, "sms_enabled", e.target.checked)
                                  }
                                  className="w-4 h-4 rounded border-border cursor-pointer"
                                />
                                <Label htmlFor={`${pref.notification_type_id}-sms`} className="text-sm cursor-pointer">
                                  SMS
                                </Label>
                              </div>
                            </div>
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </ScrollArea>
                </DialogContent>
              </Dialog>
            </div>
          </div>

          <DropdownMenuSeparator />

          <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
            <TabsList className="grid w-full grid-cols-4 h-8">
              <TabsTrigger value="all" className="text-xs">
                All
              </TabsTrigger>
              <TabsTrigger value="unread" className="text-xs">
                Unread {unreadCount > 0 && `(${unreadCount})`}
              </TabsTrigger>
              <TabsTrigger value="chemical" className="text-xs">
                Chemical
              </TabsTrigger>
              <TabsTrigger value="system" className="text-xs">
                System
              </TabsTrigger>
            </TabsList>

            <TabsContent value={activeTab} className="mt-2">
              <ScrollArea className="h-80">
                {loading ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="text-sm text-muted-foreground">Loading notifications...</div>
                  </div>
                ) : filteredNotifications.length === 0 ? (
                  <div className="flex items-center justify-center py-8">
                    <div className="text-center space-y-2">
                      <Bell className="h-8 w-8 text-muted-foreground mx-auto" />
                      <p className="text-sm text-muted-foreground">No notifications</p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-1">
                    {filteredNotifications.map((notification) => (
                      <div
                        key={notification.id}
                        className={cn(
                          "flex items-start gap-3 p-3 rounded-lg hover:bg-muted/50 transition-colors",
                          !notification.read_at && "bg-muted/30",
                        )}
                      >
                        <div className="flex-shrink-0 mt-0.5">{getSeverityIcon(notification.severity)}</div>

                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <h5 className="text-sm font-medium truncate">{notification.title}</h5>
                            <div className="flex items-center gap-1">
                              {!notification.read_at && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => handleMarkAsRead(notification.id)}
                                  className="h-6 w-6 p-0"
                                >
                                  <Check className="h-3 w-3" />
                                </Button>
                              )}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleDismiss(notification.id)}
                                className="h-6 w-6 p-0"
                              >
                                <X className="h-3 w-3" />
                              </Button>
                            </div>
                          </div>

                          <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{notification.message}</p>

                          <div className="flex items-center justify-between mt-2">
                            <Badge variant="outline" className="text-xs">
                              {notification.notification_types?.category}
                            </Badge>
                            <span className="text-xs text-muted-foreground">
                              {formatDistanceToNow(new Date(notification.created_at), { addSuffix: true })}
                            </span>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </ScrollArea>
            </TabsContent>
          </Tabs>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )
}
