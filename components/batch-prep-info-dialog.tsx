'use client'

import { useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Loader2, CheckCircle2, ClipboardEdit, Upload, X, ScanLine } from 'lucide-react'
import { toast } from 'sonner'

interface BatchPrepInfoDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  inspection: any | null
}

export function BatchPrepInfoDialog({ open, onOpenChange, inspection }: BatchPrepInfoDialogProps) {
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [existingInfo, setExistingInfo] = useState<any>(null)
  const [prepInstructions, setPrepInstructions] = useState('')
  const [storageInstructions, setStorageInstructions] = useState('')
  const [safetyNotes, setSafetyNotes] = useState('')
  const [evidenceImage, setEvidenceImage] = useState<File | null>(null)
  const [evidencePreviewUrl, setEvidencePreviewUrl] = useState<string>('')
  const [initialised, setInitialised] = useState(false)

  // Load existing data when dialog opens for a new inspection
  const handleOpenChange = async (nextOpen: boolean) => {
    if (nextOpen && inspection && !initialised) {
      setInitialised(true)
      setPrepInstructions('')
      setStorageInstructions('')
      setSafetyNotes('')
      setEvidenceImage(null)
      setEvidencePreviewUrl('')
      setExistingInfo(null)

      const firstBatch = inspection.inspection_batches?.[0]
      if (firstBatch?.batch_number) {
        setLoading(true)
        try {
          const res = await fetch(
            `/api/chemical-preparation?chemical_id=${firstBatch.chemical_id}&batch_number=${encodeURIComponent(firstBatch.batch_number)}`
          )
          if (res.ok) {
            const json = await res.json()
            if (json.data) {
              setExistingInfo(json.data)
              setPrepInstructions(json.data.preparation_instructions || '')
              setStorageInstructions(json.data.storage_instructions || '')
              setSafetyNotes(json.data.safety_notes || '')
              if (json.data.evidence_image_url) setEvidencePreviewUrl(json.data.evidence_image_url)
            }
          }
        } catch (err) {
          console.error('[v0] Error loading prep info:', err)
        } finally {
          setLoading(false)
        }
      }
    }

    if (!nextOpen) {
      setInitialised(false)
    }

    onOpenChange(nextOpen)
  }

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File must be less than 10MB')
      return
    }
    setEvidenceImage(file)
    setEvidencePreviewUrl(URL.createObjectURL(file))
  }

  const handleSave = async () => {
    if (!inspection) return
    if (!prepInstructions.trim()) {
      toast.error('Preparation instructions are required')
      return
    }

    const inspBatches = inspection.inspection_batches || []
    if (inspBatches.length === 0) {
      toast.error('No batches found in this inspection')
      return
    }

    setSaving(true)
    try {
      let imageUrl = existingInfo?.evidence_image_url || null

      if (evidenceImage) {
        const fileExt = evidenceImage.name.split('.').pop()
        const fileName = `prep_${Date.now()}.${fileExt}`
        const filePath = `chemical-prep/${fileName}`
        const { error: uploadError } = await supabase.storage
          .from('chemical-evidence')
          .upload(filePath, evidenceImage, { upsert: true })

        if (!uploadError) {
          const { data: urlData } = supabase.storage
            .from('chemical-evidence')
            .getPublicUrl(filePath)
          imageUrl = urlData.publicUrl
        } else {
          console.error('[v0] Image upload error:', uploadError)
          toast.warning('Image upload failed — saving text info only')
        }
      }

      let savedCount = 0
      for (const batch of inspBatches) {
        const res = await fetch('/api/chemical-preparation', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chemical_id: batch.chemical_id,
            batch_number: batch.batch_number,
            preparation_instructions: prepInstructions.trim(),
            storage_instructions: storageInstructions.trim() || null,
            safety_notes: safetyNotes.trim() || null,
            evidence_image_url: imageUrl,
          }),
        })
        if (res.ok) {
          savedCount++
        } else {
          const err = await res.json()
          console.error('[v0] Error saving prep info:', err)
        }
      }

      if (savedCount > 0) {
        toast.success(
          `Preparation information saved for ${savedCount} batch${savedCount > 1 ? 'es' : ''}. Visible to all users nationwide.`
        )
        handleOpenChange(false)
      } else {
        toast.error('Failed to save preparation information')
      }
    } catch (err: any) {
      console.error('[v0] Save prep info error:', err)
      toast.error(err.message || 'Failed to save preparation information')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ClipboardEdit className="h-5 w-5 text-green-700" />
            Add Chemical Preparation Information
          </DialogTitle>
          <DialogDescription>
            {inspection?.request_number} — Enter preparation instructions for this completed batch.
            This is saved once and visible to all users nationwide when the chemical is issued.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
          </div>
        ) : (
          <div className="space-y-5">
            {existingInfo && (
              <Alert className="bg-purple-50 border-purple-200">
                <CheckCircle2 className="h-4 w-4 text-purple-600" />
                <AlertDescription className="text-purple-800">
                  Existing preparation information found — you can update it below.
                </AlertDescription>
              </Alert>
            )}

            {/* Batch chips */}
            {inspection?.inspection_batches?.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {inspection.inspection_batches.map((b: any) => (
                  <span
                    key={b.id}
                    className="inline-flex items-center gap-1 text-xs bg-green-50 text-green-800 border border-green-200 px-2 py-0.5 rounded-full font-mono"
                  >
                    {b.chemicals?.name ?? `Chemical #${b.chemical_id}`}
                    {b.batch_number && ` · ${b.batch_number}`}
                  </span>
                ))}
              </div>
            )}

            {/* Preparation Instructions */}
            <div className="space-y-1.5">
              <Label htmlFor="bi-prep-instructions" className="text-sm font-semibold">
                Preparation Instructions <span className="text-red-500">*</span>
              </Label>
              <p className="text-xs text-muted-foreground">
                Step-by-step instructions. Visible on all issued vouchers nationwide.
              </p>
              <Textarea
                id="bi-prep-instructions"
                value={prepInstructions}
                onChange={e => setPrepInstructions(e.target.value)}
                placeholder="E.g., Mix 1 part chemical with 9 parts water. Stir for 5 minutes before use..."
                rows={4}
                className="resize-none"
              />
            </div>

            {/* Storage Instructions */}
            <div className="space-y-1.5">
              <Label htmlFor="bi-storage" className="text-sm font-semibold">Storage Instructions</Label>
              <Textarea
                id="bi-storage"
                value={storageInstructions}
                onChange={e => setStorageInstructions(e.target.value)}
                placeholder="E.g., Store in cool, dry place away from sunlight..."
                rows={3}
                className="resize-none"
              />
            </div>

            {/* Safety Notes */}
            <div className="space-y-1.5">
              <Label htmlFor="bi-safety" className="text-sm font-semibold">Safety Notes & Warnings</Label>
              <Textarea
                id="bi-safety"
                value={safetyNotes}
                onChange={e => setSafetyNotes(e.target.value)}
                placeholder="E.g., Use protective gloves and eyewear. Avoid contact with skin..."
                rows={3}
                className="resize-none"
              />
            </div>

            {/* Document Scan / Upload */}
            <div className="space-y-1.5">
              <Label className="text-sm font-semibold flex items-center gap-1.5">
                <ScanLine className="h-4 w-4 text-muted-foreground" />
                Scan / Upload Supporting Document
              </Label>
              <p className="text-xs text-muted-foreground">
                Upload a photo or scan of the chemical label, specification sheet, or any prep writeup. Max 10MB.
              </p>

              {evidencePreviewUrl ? (
                <div className="relative w-full rounded-lg border overflow-hidden bg-muted">
                  <img
                    src={evidencePreviewUrl}
                    alt="Document preview"
                    className="w-full max-h-64 object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => { setEvidenceImage(null); setEvidencePreviewUrl('') }}
                    className="absolute top-2 right-2 p-1 bg-red-500 text-white rounded-full hover:bg-red-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <p className="text-xs text-center text-muted-foreground py-1">
                    {evidenceImage ? evidenceImage.name : 'Previously uploaded document'}
                  </p>
                </div>
              ) : (
                <label className="flex items-center justify-center w-full h-36 border-2 border-dashed rounded-lg bg-muted/30 cursor-pointer hover:bg-muted/50 transition-colors">
                  <div className="flex flex-col items-center gap-2 text-muted-foreground">
                    <Upload className="h-7 w-7" />
                    <span className="text-sm font-medium">Click to upload or scan document</span>
                    <span className="text-xs">JPG, PNG, PDF supported</span>
                  </div>
                  <Input
                    type="file"
                    accept="image/*,application/pdf"
                    capture="environment"
                    onChange={handleImageChange}
                    className="hidden"
                  />
                </label>
              )}
            </div>
          </div>
        )}

        <DialogFooter className="gap-2 pt-4">
          <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving || loading || !prepInstructions.trim()}
            className="bg-green-700 hover:bg-green-800 gap-2"
          >
            {saving ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Saving...
              </>
            ) : (
              <>
                <CheckCircle2 className="h-4 w-4" />
                Save Prep Information
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
