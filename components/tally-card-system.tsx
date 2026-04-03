'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Plus, Edit2, FileText, Trash2, Eye, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { formatCurrency } from '@/lib/utils/currency'
import { formatDateToDDMMYYYY } from '@/lib/date-formatter'
import { PaginationControls } from '@/components/pagination-controls'

interface TallyCard {
  id: string
  card_number: string
  chemical_id: string
  location_id: string
  created_date: string
  opening_balance: number
  opening_unit: string
  notes: string
  is_active: boolean
  created_by: string
  chemical_name?: string
  location_name?: string
}

interface TallyEntry {
  id: string
  card_id: string
  entry_date: string
  receipt_qty?: number
  issue_qty?: number
  balance: number
  entry_type: 'receipt' | 'issue' | 'adjustment'
  reference_number: string
  recorded_by: string
}

export function TallyCardSystem() {
  const supabase = createClient()
  
  const [tallyCards, setTallyCards] = useState<TallyCard[]>([])
  const [tallyEntries, setTallyEntries] = useState<TallyEntry[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedCard, setSelectedCard] = useState<TallyCard | null>(null)
  
  // Pagination
  const [page, setPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)

  // Load tally cards
  useEffect(() => {
    loadTallyCards()
  }, [])

  const loadTallyCards = async () => {
    setLoading(true)
    try {
      // Fetch tally cards with chemical and location names
      const { data, error } = await supabase
        .from('tally_cards')
        .select(`
          *,
          chemicals:chemical_id(name),
          qcc_locations:location_id(name)
        `)
        .eq('is_active', true)
        .order('created_date', { ascending: false })
      
      if (error) throw error
      
      // Transform data to include names
      const transformedCards = (data || []).map(card => ({
        ...card,
        chemical_name: card.chemicals?.name || `Chemical ${card.chemical_id}`,
        location_name: card.qcc_locations?.name || `Location ${card.location_id}`
      }))
      
      setTallyCards(transformedCards)
    } catch (err) {
      console.error('[v0] Error loading tally cards:', err)
      toast.error('Failed to load tally cards')
    } finally {
      setLoading(false)
    }
  }

  const loadTallyEntries = async (cardId: string) => {
    try {
      const { data, error } = await supabase
        .from('tally_entries')
        .select('*')
        .eq('card_id', cardId)
        .order('entry_date', { ascending: false })
      
      if (error) throw error
      setTallyEntries(data || [])
    } catch (err) {
      console.error('[v0] Error loading entries:', err)
      toast.error('Failed to load tally entries')
    }
  }

  const handleSelectCard = (card: TallyCard) => {
    setSelectedCard(card)
    loadTallyEntries(card.id)
  }



  const handleSaveCard = async () => {
    try {
      if (!chemicalId || !locationId || !openingUnit) {
        toast.error('Please fill in all required fields')
        return
      }

      const { user } = await supabase.auth.getUser()
      
      const cardData = {
        card_number: cardNumber,
        chemical_id: chemicalId,
        location_id: locationId,
        created_date: new Date().toISOString(),
        opening_balance: openingBalance,
        opening_unit: openingUnit,
        notes: notes,
        created_by: user?.id,
        is_active: true,
      }

      const { error } = await supabase.from('tally_cards').insert([cardData])
      if (error) throw error

      toast.success('Tally card created successfully')
      setIsDialogOpen(false)
      loadTallyCards()
    } catch (err) {
      console.error('[v0] Error saving card:', err)
      toast.error('Failed to save tally card')
    }
  }

  const calculateBalance = () => {
    if (!selectedCard || tallyEntries.length === 0) return selectedCard?.opening_balance || 0
    return tallyEntries[0]?.balance || selectedCard?.opening_balance || 0
  }

  // Pagination logic
  const totalPages = Math.ceil(tallyCards.length / itemsPerPage)
  const startIdx = (page - 1) * itemsPerPage
  const endIdx = startIdx + itemsPerPage
  const paginatedCards = tallyCards.slice(startIdx, endIdx)

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold">Tally Card System</h2>
        <p className="text-sm text-muted-foreground">Track chemical inventory automatically - entries created when issuances and receipts occur</p>
      </div>

      <Tabs defaultValue="cards" className="space-y-4">
        <TabsList>
          <TabsTrigger value="cards">All Tally Cards ({tallyCards.length})</TabsTrigger>
          {selectedCard && (
            <TabsTrigger value="entries">Card Entries</TabsTrigger>
          )}
        </TabsList>

        <TabsContent value="cards" className="space-y-4">
          {loading ? (
            <div className="flex items-center justify-center p-8">
              <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
            </div>
          ) : tallyCards.length === 0 ? (
            <Alert>
              <AlertDescription>No tally cards created yet. Tally cards are automatically generated when issuances and receipts are recorded.</AlertDescription>
            </Alert>
          ) : (
            <>
              <div className="grid gap-4">
                {paginatedCards.map(card => (
                  <Card
                    key={card.id}
                    className="cursor-pointer hover:shadow-lg transition-shadow"
                    onClick={() => handleSelectCard(card)}
                  >
                    <CardHeader>
                      <div className="flex items-center justify-between">
                        <div>
                          <CardTitle className="text-lg">{card.card_number}</CardTitle>
                          <CardDescription>Created: {formatDateToDDMMYYYY(card.created_date)}</CardDescription>
                        </div>
                        <Badge variant="outline">Active</Badge>
                      </div>
                    </CardHeader>
                    <CardContent>
                      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                        <div>
                          <p className="text-sm text-muted-foreground">Chemical</p>
                          <p className="font-semibold">{card.chemical_name}</p>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">Location</p>
                          <p className="font-semibold">{card.location_name}</p>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">Opening Balance</p>
                          <p className="font-semibold">{card.opening_balance} {card.opening_unit}</p>
                        </div>
                        <div>
                          <p className="text-sm text-muted-foreground">Status</p>
                          <Badge className="mt-1">Active</Badge>
                        </div>
                      </div>
                      {card.notes && (
                        <div className="mt-4 p-2 bg-muted rounded text-sm">
                          <p className="text-muted-foreground">Notes: {card.notes}</p>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
              </div>

              {totalPages > 1 && (
                <PaginationControls
                  currentPage={page}
                  totalPages={totalPages}
                  itemsPerPage={itemsPerPage}
                  totalItems={tallyCards.length}
                  startIdx={startIdx}
                  endIdx={endIdx}
                  onPageChange={setPage}
                  onItemsPerPageChange={setItemsPerPage}
                />
              )}
            </>
          )}
        </TabsContent>

        {selectedCard && (
          <TabsContent value="entries" className="space-y-4">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  Tally Card: {selectedCard.card_number}
                  <Badge variant="outline">{selectedCard.chemical_name}</Badge>
                </CardTitle>
                <CardDescription>
                  <span className="font-medium">Location: {selectedCard.location_name}</span> | Current Balance: <span className="font-bold text-foreground">{calculateBalance()} {selectedCard.opening_unit}</span>
                </CardDescription>
              </CardHeader>
              <CardContent>
                {tallyEntries.length === 0 ? (
                  <Alert>
                    <AlertDescription>No entries recorded for this card yet.</AlertDescription>
                  </Alert>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead className="bg-muted">
                        <tr>
                          <th className="px-3 py-2 text-left">Date</th>
                          <th className="px-3 py-2 text-left">Type</th>
                          <th className="px-3 py-2 text-right">Receipt Qty</th>
                          <th className="px-3 py-2 text-right">Issue Qty</th>
                          <th className="px-3 py-2 text-right">Balance</th>
                          <th className="px-3 py-2 text-left">Reference</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y">
                        {tallyEntries.map(entry => (
                          <tr key={entry.id} className="hover:bg-muted/50">
                            <td className="px-3 py-2">{formatDateToDDMMYYYY(entry.entry_date)}</td>
                            <td className="px-3 py-2">
                              <div className="flex items-center gap-1">
                                <Badge variant={entry.entry_type === 'receipt' ? 'default' : 'secondary'}>
                                  {entry.entry_type}
                                </Badge>
                                {entry.notes?.includes('Auto-generated') && (
                                  <Badge variant="outline" className="text-xs">Auto</Badge>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-2 text-right">{entry.receipt_qty || '-'}</td>
                            <td className="px-3 py-2 text-right">{entry.issue_qty || '-'}</td>
                            <td className="px-3 py-2 text-right font-semibold">{entry.balance}</td>
                            <td className="px-3 py-2 text-muted-foreground">{entry.reference_number}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        )}
      </Tabs>
    </div>
  )
}

