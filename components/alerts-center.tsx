'use client'

import React, { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Bell, AlertTriangle, Info, CheckCircle, XCircle, Trash2, X } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'

interface Alert {
  id: number
  event_type: string
  alert_data: any
  created_at: string
  related_request_id?: number
}

export function AlertsCenter() {
  const [alerts, setAlerts] = useState<Alert[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [showDropdown, setShowDropdown] = useState(false)
  const supabase = createClient()

  useEffect(() => {
    fetchAlerts()
    // Subscribe to real-time updates
    const subscription = supabase
      .channel('alert_events')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'alert_events' }, () => {
        fetchAlerts()
      })
      .subscribe()

    return () => {
      subscription.unsubscribe()
    }
  }, [])

  const fetchAlerts = async () => {
    try {
      setIsLoading(true)
      const { data, error } = await supabase
        .from('alert_events')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(10)

      if (error) throw error
      setAlerts(data || [])
    } catch (error) {
      console.error('[v0] Error fetching alerts:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeleteAlert = async (id: number) => {
    try {
      const { error } = await supabase.from('alert_events').delete().eq('id', id)

      if (error) throw error
      setAlerts(alerts.filter((a) => a.id !== id))
    } catch (error) {
      console.error('[v0] Error deleting alert:', error)
    }
  }

  const getAlertIcon = (eventType: string) => {
    switch (eventType) {
      case 'request_approved':
        return <CheckCircle className="h-4 w-4 text-green-500" />
      case 'request_rejected':
        return <XCircle className="h-4 w-4 text-red-500" />
      case 'approval_needed':
        return <AlertTriangle className="h-4 w-4 text-yellow-500" />
      default:
        return <Info className="h-4 w-4 text-blue-500" />
    }
  }

  const getAlertLabel = (eventType: string) => {
    switch (eventType) {
      case 'request_approved':
        return 'Request Approved'
      case 'request_rejected':
        return 'Request Rejected'
      case 'approval_needed':
        return 'Approval Needed'
      case 'request_submitted':
        return 'Request Submitted'
      default:
        return eventType.replace(/_/g, ' ')
    }
  }

  const getAlertColor = (eventType: string) => {
    switch (eventType) {
      case 'request_approved':
        return 'bg-green-50 border-green-200'
      case 'request_rejected':
        return 'bg-red-50 border-red-200'
      case 'approval_needed':
        return 'bg-yellow-50 border-yellow-200'
      default:
        return 'bg-blue-50 border-blue-200'
    }
  }

  return (
    <div className="relative">
      <Button 
        variant="outline" 
        size="icon" 
        className="relative"
        onClick={() => setShowDropdown(!showDropdown)}
      >
        <Bell className="h-4 w-4" />
        {alerts.length > 0 && (
          <span className="absolute top-0 right-0 h-2 w-2 bg-red-500 rounded-full" />
        )}
      </Button>
      
      {showDropdown && (
        <div className="absolute right-0 top-full mt-2 w-80 bg-white border border-gray-200 rounded-lg shadow-lg p-4 z-50">
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h4 className="font-semibold text-sm">Alerts & Notifications</h4>
                <p className="text-xs text-gray-600">{alerts.length} recent alerts</p>
              </div>
              <button onClick={() => setShowDropdown(false)} className="p-1">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-2 max-h-96 overflow-y-auto">
              {isLoading ? (
                <p className="text-center text-sm text-gray-500">Loading alerts...</p>
              ) : alerts.length === 0 ? (
                <p className="text-center text-sm text-gray-500">No alerts yet</p>
              ) : (
                alerts.map((alert) => (
                  <div key={alert.id} className={`border rounded-lg p-3 ${getAlertColor(alert.event_type)}`}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 flex-1">
                        {getAlertIcon(alert.event_type)}
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm">{getAlertLabel(alert.event_type)}</p>
                          <p className="text-xs text-gray-600 truncate">
                            {alert.alert_data?.message || 'Chemical request alert'}
                          </p>
                          <p className="text-xs text-gray-500 mt-1">
                            {new Date(alert.created_at).toLocaleTimeString()}
                          </p>
                        </div>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-6 w-6"
                        onClick={() => handleDeleteAlert(alert.id)}
                      >
                        <Trash2 className="h-3 w-3" />
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
