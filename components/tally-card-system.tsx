'use client'

import { useState, useEffect } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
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
  notes?: string
}

interface Chemical {
  id: string
  name: string
}

interface Location {
  id: string
  name: string
}

export function TallyCardSystem() {
  const supabase = createClient()
  
  const [tallyCards, setTallyCards] = useState<TallyCard[]>([])
  const [tallyEntries, setTallyEntries] = useState<TallyEntry[]>([])
  const [chemicals, setChemicals] = useState<Chemical[]>([])
  const [locations, setLocations] = useState<Location[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedCard, setSelectedCard] = useState<TallyCard | null>(null)
  
  // Form state
  const [isDialogOpen, setIsDialogOpen] = useState(false)
  const [cardNumber, setCardNumber] = useState('')
  const [chemicalId, setChemicalId] = useState('')
  const [locationId, setLocationId] = useState('')
  const [openingBalance, setOpeningBalance] = useState<number>(0)
  const [openingUnit, setOpeningUnit] = useState('')
  const [notes, setNotes] = useState('')
  
  // Pagination
  const [page, setPage] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(10)

  // Load initial data
  useEffect(() => {
    loadAllData()
  }, [])

  const loadAllData = async () => {
    setLoading(true)
    try {
      await Promise.all([
        loadTallyCards(),
        loadChemicals(),
        loadLocations()
      ])
    } catch (err) {
      console.error('[v0] Error loading data:', err)
    } finally {
      setLoading(false)
    }
  }

  const loadTallyCards = async () => {
    try {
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
      
      const transformedCards = (data || []).map(card => ({
        ...card,
        chemical_name: card.chemicals?.name || `Chemical ${card.chemical_id}`,
        location_name: card.qcc_locations?.name || `Location ${card.location_id}`
      }))
      
      setTallyCards(transformedCards)
    } catch (err) {
      console.error('[v0] Error loading tally cards:', err)
      toast.error('Failed to load tally cards')
    }
  }

  const loadChemicals = async () => {
    try {
      const { data, error } = await supabase
        .from('chemicals')
        .select('id, name')
        .order('name')
      
      if (error) throw error
      setChemicals(data || [])
    } catch (err) {
      console.error('[v0] Error loading chemicals:', err)
    }
  }

  const loadLocations = async () => {
    try {
      const { data, error } = await supabase
        .from('qcc_locations')
        .select('id, name')
        .order('name')
      
      if (error) throw error
      setLocations(data || [])
    } catch (err) {
      console.error('[v0] Error loading locations:', err)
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

  const resetForm = () => {
    setCardNumber('')
    setChemicalId('')
    setLocationId('')
    setOpeningBalance(0)
    setOpeningUnit('')
    setNotes('')
  }

  const handleSaveCard = async () => {
    try {
      if (!chemicalId || !locationId || !openingUnit) {
        toast.error('Please fill in all required fields')
        return
      }

      const { data: { user } } = await supabase.auth.getUser()
      
      const cardData = {
        card_number: cardNumber || `TC-${Date.now()}`,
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
      resetForm()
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
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold">Tally Card System</h2>
          <p className="text-sm text-muted-foreground">Track chemical inventory automatically - entries created when issuances and receipts occur</p>
        </div>
        
        <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
          <DialogTrigger asChild>
            <Button className="gap-2">
              <Plus className="h-4 w-4" />
              New Tally Card
            </Button>
          </DialogTrigger>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>Create Tally Card</DialogTitle>
              <DialogDescription>Register a new tally card for chemical tracking</DialogDescription>
            </DialogHeader>
            
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="card-number">Card Number (Optional)</Label>
                <Input
                  id="card-number"
                  placeholder="Auto-generated if left empty"
                  value={cardNumber}
                  onChange={(e) => setCardNumber(e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="chemical">Chemical *</Label>
                <Select value={chemicalId} onValueChange={setChemicalId}>
                  <SelectTrigger id="chemical">
                    <SelectValue placeholder="Select chemical" />
                  </SelectTrigger>
                  <SelectContent>
                    {chemicals.map(chem => (
                      <SelectItem key={chem.id} value={chem.id}>
                        {chem.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Label htmlFor="location">Location *</Label>
                <Select value={locationId} onValueChange={setLocationId}>
                  <SelectTrigger id="location">
                    <SelectValue placeholder="Select location" />
                  </SelectTrigger>
                  <SelectContent>
                    {locations.map(loc => (
                      <SelectItem key={loc.id} value={loc.id}>
                        {loc.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="opening-balance">Opening Balance</Label>
                  <Input
                    id="opening-balance"
                    type="number"
                    min="0"
                    step="0.01"
                    value={openingBalance}
                    onChange={(e) => setOpeningBalance(parseFloat(e.target.value) || 0)}
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="unit">Unit *</Label>
                  <Input
                    id="unit"
                    placeholder="e.g., kg, L, tablets"
                    value={openingUnit}
                    onChange={(e) => setOpeningUnit(e.target.value)}
                  />
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="notes">Notes</Label>
                <Textarea
                  id="notes"
                  placeholder="Any additional notes..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="min-h-20"
                />
              </div>

              <div className="flex gap-2 pt-4">
                <Button variant="outline" onClick={() => setIsDialogOpen(false)} className="flex-1">
                  Cancel
                </Button>
                <Button onClick={handleSaveCard} className="flex-1">
                  Create Card
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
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

