'use client'

import { useState, useEffect } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Eye, CheckCircle, AlertCircle } from 'lucide-react'
import { useAuth } from '@/lib/auth'

export function StaffIncomingIssuances() {
  const { user } = useAuth()
  const [issuances, setIssuances] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [activeTab, setActiveTab] = useState('pending')

  useEffect(() => {
    const fetchIncomingIssuances = async () => {
      try {
        if (!user?.id) {
          setError('User not authenticated')
          return
        }

        const statusParam = activeTab === 'confirmed' ? 'received' : activeTab
        const response = await fetch(`/api/issuance/incoming?userId=${user.id}&status=${statusParam}`)
        if (!response.ok) throw new Error('Failed to fetch')

        const data = await response.json()
        setIssuances(data)
        setError(null)
      } catch (err) {
        console.error('[v0] Error fetching issuances:', err)
        setError('Failed to load incoming issuances')
      } finally {
        setLoading(false)
      }
    }

    fetchIncomingIssuances()
  }, [user?.id, activeTab])

  if (loading) {
    return <div className="text-center py-8">Loading incoming issuances...</div>
  }

  const pendingCount = issuances?.staff_issuances?.filter((i: any) => i.status === 'pending').length || 0
  const confirmedCount = issuances?.staff_issuances?.filter((i: any) => i.status === 'received').length || 0

  return (
    <div className="w-full space-y-4">
      <Card>
        <CardHeader>
          <CardTitle>Incoming Issuances for Confirmation</CardTitle>
          <CardDescription>View and confirm chemicals issued to you</CardDescription>
        </CardHeader>
        <CardContent>
          {error && (
            <Alert variant="destructive" className="mb-4">
              <AlertCircle className="h-4 w-4" />
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {!issuances || (issuances?.count?.total === 0) ? (
            <Alert>
              <AlertDescription>No incoming issuances to display</AlertDescription>
            </Alert>
          ) : (
            <Tabs value={activeTab} onValueChange={setActiveTab} className="w-full">
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="pending">
                  Pending ({pendingCount})
                </TabsTrigger>
                <TabsTrigger value="confirmed">
                  Confirmed ({confirmedCount})
                </TabsTrigger>
              </TabsList>

              <TabsContent value="pending" className="space-y-4">
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>SIV Number</TableHead>
                        <TableHead>Chemical</TableHead>
                        <TableHead>Quantity</TableHead>
                        <TableHead>From Location</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead>Action</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {issuances?.staff_issuances?.filter((i: any) => i.status === 'pending').map((issuance: any) => (
                        <TableRow key={issuance.id}>
                          <TableCell className="font-medium">{issuance.siv_number}</TableCell>
                          <TableCell>{issuance.chemical}</TableCell>
                          <TableCell>{issuance.quantity} {issuance.unit}</TableCell>
                          <TableCell>{issuance.from_location}</TableCell>
                          <TableCell>{new Date(issuance.issued_date).toLocaleDateString()}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="bg-yellow-50">Pending</Badge>
                          </TableCell>
                          <TableCell>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="gap-2"
                              onClick={() => window.location.href = `/confirmations?id=${issuance.id}`}
                            >
                              <Eye className="h-4 w-4" />
                              Confirm
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>

              <TabsContent value="confirmed" className="space-y-4">
                <div className="rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>SIV Number</TableHead>
                        <TableHead>Chemical</TableHead>
                        <TableHead>Quantity Confirmed</TableHead>
                        <TableHead>From Location</TableHead>
                        <TableHead>Date</TableHead>
                        <TableHead>Status</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {issuances?.staff_issuances?.filter((i: any) => i.status === 'received').map((issuance: any) => (
                        <TableRow key={issuance.id}>
                          <TableCell className="font-medium">{issuance.siv_number}</TableCell>
                          <TableCell>{issuance.chemical}</TableCell>
                          <TableCell>{issuance.remaining} {issuance.unit}</TableCell>
                          <TableCell>{issuance.from_location}</TableCell>
                          <TableCell>{new Date(issuance.issued_date).toLocaleDateString()}</TableCell>
                          <TableCell>
                            <Badge className="bg-green-100 text-green-800 gap-1">
                              <CheckCircle className="h-3 w-3" />
                              Confirmed
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </TabsContent>
            </Tabs>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
