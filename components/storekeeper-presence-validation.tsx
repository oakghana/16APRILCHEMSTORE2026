'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Loader2, CheckCircle2, AlertTriangle, Clock } from 'lucide-react'
import { toast } from 'sonner'

export function StorekeeperPresenceValidation({ inspectionId }: { inspectionId: string }) {
  const supabase = createClient()
  const [inspection, setInspection] = useState<any>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [user, setUser] = useState<any>(null)
  const [isValidating, setIsValidating] = useState(false)

  useEffect(() => {
    fetchUser()
    fetchInspection()
  }, [inspectionId])

  const fetchUser = async () => {
    const { data: { user: authUser } } = await supabase.auth.getUser()
    if (authUser?.email) {
      const { data: userData } = await supabase
        .from('qcc_users')
        .select('*')
        .eq('email', authUser.email)
        .single()
      setUser(userData)
    }
  }

  const fetchInspection = async () => {
    try {
      const { data, error } = await supabase
        .from('inspection_requests')
        .select('*')
        .eq('id', inspectionId)
        .single()

      if (error) throw error
      setInspection(data)
    } catch (err) {
      toast.error('Failed to fetch inspection details')
      console.error(err)
    }
  }

  const handleValidatePresence = async () => {
    if (!user) {
      toast.error('User not authenticated')
      return
    }

    setIsValidating(true)

    try {
      const { error } = await supabase
        .from('inspection_requests')
        .update({
          ho_storekeeper_present: true,
          ho_storekeeper_id: user.id,
          ho_storekeeper_confirmed_at: new Date().toISOString(),
          status: 'in_progress',
        })
        .eq('id', inspectionId)

      if (error) throw error

      toast.success('Your physical presence has been recorded. Inspection can now begin.')
      fetchInspection()
    } catch (err) {
      toast.error('Failed to validate presence')
      console.error(err)
    } finally {
      setIsValidating(false)
    }
  }

  if (!inspection) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    )
  }

  const isPresenceRecorded = inspection.ho_storekeeper_present
  const canInspectionProceed = isPresenceRecorded && inspection.status === 'in_progress'

  return (
    <div className="space-y-6">
      <Card className="border-2 border-amber-200 bg-amber-50">
        <CardHeader>
          <div className="flex items-start justify-between">
            <div>
              <CardTitle className="text-amber-900">Storekeeper Physical Presence Required</CardTitle>
              <CardDescription className="text-amber-800">
                Head Office Central Storekeeper must be physically present to initiate inspection
              </CardDescription>
            </div>
            {isPresenceRecorded && <CheckCircle2 className="h-6 w-6 text-green-600" />}
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {!isPresenceRecorded ? (
            <Alert>
              <AlertTriangle className="h-4 w-4" />
              <AlertTitle>Presence Not Recorded</AlertTitle>
              <AlertDescription>
                Inspection request {inspection.request_number} is waiting for Head Office Central Storekeeper to confirm physical presence.
              </AlertDescription>
            </Alert>
          ) : (
            <Alert className="border-green-200 bg-green-50">
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              <AlertTitle className="text-green-900">Presence Confirmed</AlertTitle>
              <AlertDescription className="text-green-800">
                Recorded at: {new Date(inspection.ho_storekeeper_confirmed_at).toLocaleString()}
              </AlertDescription>
            </Alert>
          )}

          <div className="grid grid-cols-2 gap-4 py-4">
            <div>
              <p className="text-sm text-muted-foreground">Inspection Request ID</p>
              <p className="font-mono font-semibold">{inspection.request_number}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Status</p>
              <Badge variant={canInspectionProceed ? 'default' : 'secondary'}>
                {inspection.status}
              </Badge>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Location</p>
              <p className="text-sm font-medium">Location #{inspection.location_id}</p>
            </div>
            <div>
              <p className="text-sm text-muted-foreground">Created Date</p>
              <p className="text-sm">{new Date(inspection.created_at).toLocaleDateString()}</p>
            </div>
          </div>

          {!isPresenceRecorded && (
            <Button
              onClick={handleValidatePresence}
              disabled={isValidating}
              size="lg"
              className="w-full gap-2"
            >
              {isValidating && <Loader2 className="h-4 w-4 animate-spin" />}
              I Am Physically Present - Start Inspection
            </Button>
          )}

          {isPresenceRecorded && (
            <div className="p-4 bg-green-50 border border-green-200 rounded-lg">
              <p className="text-sm text-green-900">
                ✓ Inspection can now proceed. All inspectors can submit their findings.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
