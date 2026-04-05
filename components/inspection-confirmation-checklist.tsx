'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Loader2, CheckCircle2, Lock, Unlock, Download } from 'lucide-react'
import { toast } from 'sonner'

const DEPARTMENTS = [
  { id: 'audit', label: 'Audit Department' },
  { id: 'procurement', label: 'Procurement Department' },
  { id: 'security', label: 'Security Department' },
  { id: 'user_department', label: 'User Department' },
  { id: 'ho_storekeeper', label: 'HO Central Storekeeper' },
]

export function InspectionConfirmationChecklist({ inspectionId }: { inspectionId: string }) {
  const supabase = createClient()
  const [inspection, setInspection] = useState<any>(null)
  const [confirmations, setConfirmations] = useState<Record<string, any>>({})
  const [user, setUser] = useState<any>(null)
  const [userDepartment, setUserDepartment] = useState<string>('')
  const [isLoading, setIsLoading] = useState(false)
  const [isConfirming, setIsConfirming] = useState(false)
  const [allConfirmed, setAllConfirmed] = useState(false)

  useEffect(() => {
    fetchUser()
    fetchConfirmations()
  }, [inspectionId])

  const fetchUser = async () => {
    const stored = localStorage.getItem('qcc_user')
    if (stored) {
      const parsed = JSON.parse(stored)
      const { data: userData } = await supabase
        .from('qcc_users')
        .select('*, user_roles(name)')
        .eq('id', parsed.id)
        .single()

      setUser(userData || parsed)
      const roleMap: Record<string, string> = {
        'Audit': 'audit',
        'Procurement': 'procurement',
        'Security': 'security',
        'User Department': 'user_department',
        'HO Storekeeper': 'ho_storekeeper',
      }
      if (userData?.user_roles?.name) {
        setUserDepartment(roleMap[userData.user_roles.name] || '')
      }
    }
  }

  const fetchConfirmations = async () => {
    try {
      const { data: inspectionData, error: inspError } = await supabase
        .from('inspection_requests')
        .select('*')
        .eq('id', inspectionId)
        .single()

      if (inspError) throw inspError
      setInspection(inspectionData)

      const { data: confirmationData, error: confError } = await supabase
        .from('inspection_confirmations')
        .select('*')
        .eq('inspection_id', inspectionId)

      if (confError) throw confError

      const confirmationMap: Record<string, any> = {}
      confirmationData?.forEach(c => {
        confirmationMap[c.department] = c
      })
      setConfirmations(confirmationMap)

      // Check if all departments confirmed
      const allDepts = DEPARTMENTS.map(d => d.id)
      const allConfirmed = allDepts.every(dept => confirmationMap[dept])
      setAllConfirmed(allConfirmed)
    } catch (err) {
      toast.error('Failed to fetch confirmations')
      console.error(err)
    }
  }

  const handleConfirm = async () => {
    if (!user || !userDepartment) {
      toast.error('User department not identified')
      return
    }

    if (confirmations[userDepartment]) {
      toast.info('You have already confirmed for this inspection')
      return
    }

    setIsConfirming(true)

    try {
      // Insert confirmation
      const { error: confError } = await supabase
        .from('inspection_confirmations')
        .insert([
          {
            inspection_id: inspectionId,
            department: userDepartment,
            confirmed_by: user.id,
            confirmed_at: new Date().toISOString(),
          },
        ])

      if (confError) throw confError

      // Check if all have confirmed now
      const allDepts = DEPARTMENTS.map(d => d.id)
      const { data: confirmationData } = await supabase
        .from('inspection_confirmations')
        .select('*')
        .eq('inspection_id', inspectionId)

      const confirmedDepts = new Set(confirmationData?.map(c => c.department) || [])
      const allConfirmed = allDepts.every(dept => confirmedDepts.has(dept))

      if (allConfirmed) {
        // Mark all batches as inspected and unlock them
        const { data: batches } = await supabase
          .from('inspection_batches')
          .select('id')
          .eq('inspection_id', inspectionId)

        for (const batch of batches || []) {
          await supabase
            .from('inspection_batches')
            .update({
              is_locked: false,
              inspection_status: 'completed',
              unlocked_at: new Date().toISOString(),
            })
            .eq('id', batch.id)
        }

        // Update inspection status
        await supabase
          .from('inspection_requests')
          .update({ status: 'completed' })
          .eq('id', inspectionId)

        toast.success('All departments confirmed! Batches have been unlocked and marked as inspected.')
      } else {
        toast.success('Your confirmation has been recorded. Waiting for other departments...')
      }

      fetchConfirmations()
    } catch (err) {
      toast.error('Failed to submit confirmation')
      console.error(err)
    } finally {
      setIsConfirming(false)
    }
  }

  if (!inspection || !user) {
    return (
      <Card>
        <CardContent className="flex items-center justify-center py-12">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </CardContent>
      </Card>
    )
  }

  const userConfirmed = !!confirmations[userDepartment]
  const pendingCount = DEPARTMENTS.length - Object.keys(confirmations).length

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between">
            <span>Final Inspection Confirmation</span>
            {allConfirmed ? (
              <Badge className="bg-green-100 text-green-800 border-green-300">
                <Unlock className="h-3 w-3 mr-1" />
                All Confirmed
              </Badge>
            ) : (
              <Badge variant="secondary">
                <Lock className="h-3 w-3 mr-1" />
                Pending
              </Badge>
            )}
          </CardTitle>
          <CardDescription>
            All 5 departments must independently confirm their inspection findings before batches can be unlocked.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {allConfirmed && (
            <Alert className="border-green-200 bg-green-50">
              <CheckCircle2 className="h-4 w-4 text-green-600" />
              <AlertTitle className="text-green-900">Inspection Complete</AlertTitle>
              <AlertDescription className="text-green-800">
                All departments have confirmed. Batches are now unlocked and available for issuance.
              </AlertDescription>
            </Alert>
          )}

          {!allConfirmed && pendingCount > 0 && (
            <Alert>
              <AlertDescription>
                {pendingCount} department(s) pending confirmation
              </AlertDescription>
            </Alert>
          )}

          {/* Confirmation Checklist */}
          <div className="space-y-3">
            {DEPARTMENTS.map(dept => {
              const isConfirmed = !!confirmations[dept.id]
              const isCurrentUser = userDepartment === dept.id

              return (
                <div
                  key={dept.id}
                  className={`p-3 sm:p-4 border rounded-lg flex flex-col sm:flex-row sm:items-center justify-between gap-2 sm:gap-3 ${
                    isConfirmed ? 'border-green-200 bg-green-50' : 'border-border'
                  }`}
                >
                  <div className="flex items-center gap-2 sm:gap-3">
                    {isConfirmed ? (
                      <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5 text-green-600 flex-shrink-0" />
                    ) : (
                      <div className="h-4 w-4 sm:h-5 sm:w-5 border-2 border-border rounded-full flex-shrink-0" />
                    )}
                    <div>
                      <p className={`text-sm sm:text-base font-medium ${isConfirmed ? 'text-green-900' : ''}`}>
                        {dept.label}
                      </p>
                      {isConfirmed && confirmations[dept.id]?.confirmed_at && (
                        <p className="text-xs text-muted-foreground">
                          Confirmed: {new Date(confirmations[dept.id].confirmed_at).toLocaleString()}
                        </p>
                      )}
                    </div>
                  </div>

                  {isCurrentUser && !isConfirmed && (
                    <Button
                      onClick={handleConfirm}
                      disabled={isConfirming}
                      size="sm"
                      className="gap-2 w-full sm:w-auto"
                    >
                      {isConfirming && <Loader2 className="h-4 w-4 animate-spin" />}
                      Confirm
                    </Button>
                  )}

                  {isCurrentUser && isConfirmed && (
                    <Badge className="bg-green-100 text-green-800 border-green-300 self-start sm:self-auto">
                      Confirmed
                    </Badge>
                  )}
                </div>
              )
            })}
          </div>

          {/* Summary Stats */}
          <div className="grid grid-cols-3 gap-2 sm:gap-4 p-3 sm:p-4 bg-muted rounded-lg">
            <div className="text-center">
              <p className="text-lg sm:text-2xl font-bold text-green-600">{Object.keys(confirmations).length}</p>
              <p className="text-xs text-muted-foreground">Confirmed</p>
            </div>
            <div className="text-center">
              <p className="text-lg sm:text-2xl font-bold text-amber-600">{pendingCount}</p>
              <p className="text-xs text-muted-foreground">Pending</p>
            </div>
            <div className="text-center">
              <p className="text-lg sm:text-2xl font-bold">{DEPARTMENTS.length}</p>
              <p className="text-xs text-muted-foreground">Total</p>
            </div>
          </div>

          {userConfirmed && (
            <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg">
              <p className="text-sm text-blue-900">
                ✓ Your confirmation has been recorded. Thank you.
              </p>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
