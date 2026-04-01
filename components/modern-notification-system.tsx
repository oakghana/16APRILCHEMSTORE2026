'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Bell, Loader2, CheckCircle2, AlertTriangle, Info, Clock, User, ArrowRight, MessageCircle, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { showModernToast } from '@/components/sleek-toast-notifications'

interface Notification {
  id: number
  user_id: number
  type: 'requisition_approval' | 'batch_inspection' | 'issuance_confirmation' | 'stock_alert' | 'system'
  title: string
  message: string
  action_link?: string
  priority: 'low' | 'medium' | 'high'
  is_read: boolean
  is_acknowledged: boolean
  created_at: string
  related_id?: number
  related_table?: string
}

export function ModernNotificationSystem() {
  const supabase = createClient()
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [user, setUser] = useState<any>(null)
  const [selectedNotification, setSelectedNotification] = useState<Notification | null>(null)
  const [isDetailsDialogOpen, setIsDetailsDialogOpen] = useState(false)
  const [isMarkingRead, setIsMarkingRead] = useState(false)
  const [filter, setFilter] = useState<'all' | 'unread' | 'unacknowledged'>('all')

  useEffect(() => {
    fetchUser()
    fetchNotifications()
    
    // Set up real-time subscription for both notification tables
    const subscription = supabase
      .channel('all-notifications')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications' }, payload => {
        setNotifications(prev => [payload.new as Notification, ...prev])
      })
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'authorization_notifications' }, (payload: any) => {
        const n = payload.new
        // Only show notifications that belong to the current user
        const storedUser = localStorage.getItem('qcc_user')
        const currentUserId = storedUser ? JSON.parse(storedUser)?.id : null
        if (currentUserId && n.user_id !== currentUserId) return

        const normalized: Notification = {
          id: n.id,
          user_id: n.user_id,
          type: (n.type === 'inspection_pending' ? 'batch_inspection' :
                 n.type === 'approval' ? 'requisition_approval' :
                 n.type === 'rejection' ? 'requisition_approval' :
                 n.type) as Notification['type'],
          title: n.title,
          message: n.description || n.title,
          action_link: n.action_url,
          priority: (n.type === 'rejection' ? 'high' : 'medium') as Notification['priority'],
          is_read: n.read,
          is_acknowledged: n.read,
          created_at: n.created_at,
          related_id: n.related_request_id,
          related_table: 'authorization_notifications',
        }
        setNotifications(prev => [normalized, ...prev])

        // Show sleek toast for real-time workflow notifications
        const toastType = n.type === 'rejection' ? 'error' : n.type === 'approval' ? 'approved' : 'info'
        showModernToast(toastType as any, n.title, n.description, { duration: 6000 })
      })
      .subscribe()

    return () => {
      subscription.unsubscribe()
    }
  }, [supabase])

  const fetchUser = () => {
    try {
      const stored = localStorage.getItem('qcc_user')
      if (stored) setUser(JSON.parse(stored))
    } catch (error) {
      console.error('Error fetching user:', error)
    }
  }

  const fetchNotifications = async () => {
    try {
      setIsLoading(true)
      const stored = localStorage.getItem('qcc_user')
      const currentUser = stored ? JSON.parse(stored) : null
      
      if (!currentUser?.id) {
        console.error('[v0] Current user not found in localStorage')
        setNotifications([])
        return
      }

      const { data, error } = await supabase
        .from('notifications')
        .select('*')
        .eq('user_id', currentUser.id)
        .order('created_at', { ascending: false })
        .limit(50)

      if (error) throw error

      // Also fetch inspection/action notifications from authorization_notifications (uses integer user_id)
      // Use a raw fetch to avoid TypeScript strict table name checking
      const authRes = await fetch(`/api/notifications/auth?userId=${currentUser.id}`)
      const authNotifs = authRes.ok ? await authRes.json() : []

      // Merge and normalize auth notifications into the same shape
      // All authorization_notifications are tagged with 'authorization_notifications' so mark-read routes correctly
      const normalizedAuthNotifs: Notification[] = (authNotifs || []).map((n: any) => ({
        id: n.id,
        user_id: n.user_id,
        type: (n.type === 'inspection_pending' ? 'batch_inspection' :
               n.type === 'approval' ? 'requisition_approval' :
               n.type === 'rejection' ? 'requisition_approval' :
               n.type) as Notification['type'],
        title: n.title,
        message: n.description || n.title,
        action_link: n.action_url,
        priority: (n.type === 'rejection' ? 'high' : 'medium') as const,
        is_read: n.read,
        is_acknowledged: n.read,
        created_at: n.created_at,
        related_id: n.related_request_id,
        related_table: 'authorization_notifications',
      }))

      setNotifications([...(data || []), ...normalizedAuthNotifs].sort(
        (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ))
    } catch (error) {
      console.error('[v0] Error fetching notifications:', error)
      toast.error('Failed to load notifications')
      setNotifications([])
    } finally {
      setIsLoading(false)
    }
  }

  const handleMarkAsRead = async (notification: Notification) => {
    try {
      setIsMarkingRead(true)
      const isAuthNotif = notification.related_table === 'authorization_notifications' || notification.related_table === 'inspection_requests'

      if (isAuthNotif) {
        await fetch('/api/notifications/auth/mark-read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: [notification.id] }),
        })
      } else {
        const { error } = await supabase
          .from('notifications')
          .update({ is_read: true })
          .eq('id', notification.id)
        if (error) throw error
      }

      setNotifications(prev =>
        prev.map(n => n.id === notification.id ? { ...n, is_read: true } : n)
      )
      toast.success('Notification marked as read')
    } catch (error) {
      console.error('Error marking notification as read:', error)
      toast.error('Failed to mark notification as read')
    } finally {
      setIsMarkingRead(false)
    }
  }

  const handleAcknowledge = async (notificationId: number) => {
    try {
      setIsMarkingRead(true)
      const { error } = await supabase
        .from('notifications')
        .update({ is_acknowledged: true, is_read: true })
        .eq('id', notificationId)

      if (error) throw error

      setNotifications(prev =>
        prev.map(n => n.id === notificationId ? { ...n, is_acknowledged: true, is_read: true } : n)
      )
      toast.success('Notification acknowledged')
    } catch (error) {
      console.error('Error acknowledging notification:', error)
      toast.error('Failed to acknowledge notification')
    } finally {
      setIsMarkingRead(false)
    }
  }

  const handleDelete = async (notificationId: number) => {
    try {
      const { error } = await supabase
        .from('notifications')
        .delete()
        .eq('id', notificationId)

      if (error) throw error

      setNotifications(prev => prev.filter(n => n.id !== notificationId))
      toast.success('Notification deleted')
    } catch (error) {
      console.error('Error deleting notification:', error)
      toast.error('Failed to delete notification')
    }
  }

  const handleMarkAllAsRead = async () => {
    try {
      const unreadNotifs = notifications.filter(n => !n.is_read)
      if (unreadNotifs.length === 0) {
        toast.info('All notifications are already read')
        return
      }

      // Split by source table
      const standardIds = unreadNotifs.filter(n => n.related_table !== 'inspection_requests').map(n => n.id)
      const authIds = unreadNotifs.filter(n => n.related_table === 'inspection_requests').map(n => n.id)

      if (standardIds.length > 0) {
        await supabase.from('notifications').update({ is_read: true }).in('id', standardIds)
      }
      if (authIds.length > 0) {
        await fetch('/api/notifications/auth/mark-read', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ids: authIds }),
        })
      }

      const allUnreadIds = unreadNotifs.map(n => n.id)
      setNotifications(prev =>
        prev.map(n => allUnreadIds.includes(n.id) ? { ...n, is_read: true } : n)
      )
      toast.success('All notifications marked as read')
    } catch (error) {
      console.error('Error marking all as read:', error)
      toast.error('Failed to mark all as read')
    }
  }

  const getNotificationIcon = (type: string) => {
    switch (type) {
      case 'requisition_approval':
        return <CheckCircle2 className="h-5 w-5 text-blue-500" />
      case 'batch_inspection':
        return <AlertTriangle className="h-5 w-5 text-amber-500" />
      case 'issuance_confirmation':
        return <CheckCircle2 className="h-5 w-5 text-green-500" />
      case 'stock_alert':
        return <AlertTriangle className="h-5 w-5 text-red-500" />
      default:
        return <Info className="h-5 w-5 text-gray-500" />
    }
  }

  const getPriorityBadge = (priority: string) => {
    const priorityConfig: Record<string, string> = {
      'high': 'bg-red-100 text-red-800',
      'medium': 'bg-yellow-100 text-yellow-800',
      'low': 'bg-green-100 text-green-800',
    }
    return <Badge className={priorityConfig[priority] || 'bg-gray-100'}>{priority}</Badge>
  }

  const getTypeLabel = (type: string) => {
    const typeConfig: Record<string, string> = {
      'requisition_approval': 'Requisition Approval',
      'batch_inspection': 'Batch Inspection',
      'issuance_confirmation': 'Issuance Confirmation',
      'stock_alert': 'Stock Alert',
      'system': 'System',
    }
    return typeConfig[type] || type
  }

  const filteredNotifications = notifications.filter(n => {
    if (filter === 'unread') return !n.is_read
    if (filter === 'unacknowledged') return !n.is_acknowledged
    return true
  })

  const unreadCount = notifications.filter(n => !n.is_read).length
  const unacknowledgedCount = notifications.filter(n => !n.is_acknowledged).length

  if (isLoading) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <Card className="border-0 shadow-sm bg-gradient-to-r from-blue-50 to-indigo-50">
        <CardHeader>
          <div className="flex items-center justify-between">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Bell className="h-5 w-5" />
                Notification Center
              </CardTitle>
              <CardDescription>
                Manage your notifications and acknowledgments
              </CardDescription>
            </div>
            <div className="text-right space-y-1">
              <div className="text-2xl font-bold text-blue-600">{unreadCount}</div>
              <p className="text-xs text-muted-foreground">Unread</p>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Notification Tabs and Controls */}
      <Card>
        <CardHeader className="pb-3">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg">Notifications</CardTitle>
            {unreadCount > 0 && (
              <Button
                size="sm"
                variant="outline"
                onClick={handleMarkAllAsRead}
              >
                Mark all as read
              </Button>
            )}
          </div>
        </CardHeader>

        <Tabs defaultValue={filter} onValueChange={(val) => setFilter(val as any)} className="w-full">
          <div className="px-6 border-b">
            <TabsList className="bg-transparent border-b-0 p-0 h-auto w-full justify-start">
              <TabsTrigger 
                value="all" 
                className="text-sm border-b-2 border-transparent data-[state=active]:border-primary rounded-none py-3"
              >
                All
                <Badge variant="secondary" className="ml-2">{notifications.length}</Badge>
              </TabsTrigger>
              <TabsTrigger 
                value="unread"
                className="text-sm border-b-2 border-transparent data-[state=active]:border-primary rounded-none py-3"
              >
                Unread
                <Badge variant="secondary" className="ml-2">{unreadCount}</Badge>
              </TabsTrigger>
              <TabsTrigger 
                value="unacknowledged"
                className="text-sm border-b-2 border-transparent data-[state=active]:border-primary rounded-none py-3"
              >
                Awaiting Action
                <Badge variant="secondary" className="ml-2">{unacknowledgedCount}</Badge>
              </TabsTrigger>
            </TabsList>
          </div>

          <ScrollArea className="h-96">
            <div className="p-6 space-y-3">
              {filteredNotifications.length === 0 ? (
                <div className="flex flex-col items-center justify-center py-12 text-center">
                  <Bell className="h-12 w-12 text-muted-foreground/30 mb-3" />
                  <p className="text-muted-foreground">No notifications to display</p>
                </div>
              ) : (
                filteredNotifications.map(notification => (
                  <div
                    key={notification.id}
                    className={`p-4 rounded-lg border-2 transition-all ${
                      notification.is_read
                        ? 'bg-background border-border'
                        : 'bg-blue-50 border-blue-200'
                    } ${!notification.is_acknowledged ? 'ring-2 ring-amber-300' : ''}`}
                  >
                    <div className="flex gap-3">
                      {/* Icon */}
                      <div className="flex-shrink-0 pt-0.5">
                        {getNotificationIcon(notification.type)}
                      </div>

                      {/* Content */}
                      <div className="flex-1 min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex-1">
                            <h3 className="font-semibold text-sm">{notification.title}</h3>
                            <p className="text-sm text-muted-foreground mt-0.5 line-clamp-2">
                              {notification.message}
                            </p>
                          </div>
                          <div className="flex-shrink-0 flex gap-1">
                            {getPriorityBadge(notification.priority)}
                            {!notification.is_read && (
                              <Badge className="bg-blue-500 text-white">New</Badge>
                            )}
                          </div>
                        </div>

                        {/* Metadata */}
                        <div className="flex items-center gap-2 mt-3 text-xs text-muted-foreground">
                          <Clock className="h-3 w-3" />
                          <span>{new Date(notification.created_at).toLocaleString()}</span>
                          <span>•</span>
                          <span>{getTypeLabel(notification.type)}</span>
                        </div>

                        {/* Actions */}
                        <div className="flex gap-2 mt-3">
                          {notification.action_link && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="gap-1"
                              asChild
                            >
                              <a href={notification.action_link}>
                                <ArrowRight className="h-3 w-3" />
                                View
                              </a>
                            </Button>
                          )}

                          {!notification.is_read && (
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleMarkAsRead(notification)}
                              disabled={isMarkingRead}
                            >
                              Mark read
                            </Button>
                          )}

                          {!notification.is_acknowledged && (
                            <Button
                              size="sm"
                              onClick={() => handleAcknowledge(notification.id)}
                              disabled={isMarkingRead}
                              className="gap-1"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Acknowledge
                            </Button>
                          )}

                          <Dialog>
                            <DialogTrigger asChild>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => setSelectedNotification(notification)}
                              >
                                <MessageCircle className="h-3 w-3" />
                              </Button>
                            </DialogTrigger>
                            <DialogContent>
                              <DialogHeader>
                                <DialogTitle>{notification.title}</DialogTitle>
                                <DialogDescription>
                                  {getTypeLabel(notification.type)} • {new Date(notification.created_at).toLocaleString()}
                                </DialogDescription>
                              </DialogHeader>
                              <div className="space-y-4">
                                <p className="text-sm">{notification.message}</p>
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-semibold">Priority:</span>
                                  {getPriorityBadge(notification.priority)}
                                </div>
                                {notification.related_id && (
                                  <div className="text-xs text-muted-foreground">
                                    Related ID: {notification.related_id}
                                  </div>
                                )}
                              </div>
                            </DialogContent>
                          </Dialog>

                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => handleDelete(notification.id)}
                            className="text-destructive hover:text-destructive"
                          >
                            <Trash2 className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </ScrollArea>
        </Tabs>
      </Card>

      {/* Notification Statistics */}
      {notifications.length > 0 && (
        <div className="grid gap-4 md:grid-cols-3">
          <Card className="shadow-sm">
            <CardContent className="pt-6">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Total Notifications</p>
                <p className="text-3xl font-bold">{notifications.length}</p>
              </div>
            </CardContent>
          </Card>
          <Card className="shadow-sm">
            <CardContent className="pt-6">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Unread</p>
                <p className="text-3xl font-bold text-blue-600">{unreadCount}</p>
              </div>
            </CardContent>
          </Card>
          <Card className="shadow-sm">
            <CardContent className="pt-6">
              <div className="space-y-2">
                <p className="text-sm font-medium text-muted-foreground">Awaiting Acknowledgment</p>
                <p className="text-3xl font-bold text-amber-600">{unacknowledgedCount}</p>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}
