'use client'

import { useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import { AlertCircle, Loader2, Upload, X } from 'lucide-react'
import { toast } from 'sonner'
import { createClient } from '@/lib/supabase/client'

interface ChemicalPreparationModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  chemical: any | null
  batchNumber: string | null
  onSaveComplete?: () => void
}

export function ChemicalPreparationModal({
  open,
  onOpenChange,
  chemical,
  batchNumber,
  onSaveComplete,
}: ChemicalPreparationModalProps) {
  const supabase = createClient()
  const [loading, setLoading] = useState(false)
  const [preparationInstructions, setPreparationInstructions] = useState('')
  const [storageInstructions, setStorageInstructions] = useState('')
  const [safetyNotes, setSafetyNotes] = useState('')
  const [image, setImage] = useState<File | null>(null)
  const [previewUrl, setPreviewUrl] = useState<string>('')

  const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      if (file.size > 5 * 1024 * 1024) {
        toast.error('Image must be less than 5MB')
        return
      }
      setImage(file)
      const url = URL.createObjectURL(file)
      setPreviewUrl(url)
    }
  }

  const handleSave = async () => {
    if (!chemical) return

    setLoading(true)
    try {
      let imageUrl = null

      // Upload image if provided
      if (image) {
        const fileExt = image.name.split('.').pop()
        const fileName = `${chemical.id}_${batchNumber}_${Date.now()}.${fileExt}`
        const filePath = `chemical-prep/${fileName}`

        const { error: uploadError, data: uploadData } = await supabase.storage
          .from('chemical-evidence')
          .upload(filePath, image)

        if (uploadError) {
          console.error('[v0] Image upload error:', uploadError)
          toast.error('Failed to upload image')
          return
        }

        // Get public URL
        const { data: urlData } = supabase.storage
          .from('chemical-evidence')
          .getPublicUrl(filePath)

        imageUrl = urlData.publicUrl
      }

      // Save preparation information
      const { error: saveError } = await supabase
        .from('chemical_preparation_info')
        .insert([{
          chemical_id: chemical.id,
          batch_number: batchNumber,
          preparation_instructions: preparationInstructions,
          storage_instructions: storageInstructions,
          safety_notes: safetyNotes,
          evidence_image_url: imageUrl,
          created_at: new Date().toISOString(),
        }])

      if (saveError) {
        console.error('[v0] Error saving preparation info:', saveError)
        toast.error('Failed to save preparation information')
        return
      }

      toast.success('Preparation information saved successfully')
      setPreparationInstructions('')
      setStorageInstructions('')
      setSafetyNotes('')
      setImage(null)
      setPreviewUrl('')
      onOpenChange(false)
      onSaveComplete?.()
    } catch (error) {
      console.error('[v0] Unexpected error:', error)
      toast.error('An error occurred while saving')
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertCircle className="h-5 w-5 text-blue-600" />
            Add Chemical Preparation Information
          </DialogTitle>
          <DialogDescription>
            {chemical && (
              <span>
                Chemical: <strong>{chemical.name}</strong>
                {batchNumber && ` • Batch: ${batchNumber}`}
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-6">
          {/* Preparation Instructions */}
          <div className="space-y-2">
            <Label htmlFor="preparation" className="text-sm font-semibold">
              Preparation Instructions <span className="text-red-500">*</span>
            </Label>
            <p className="text-xs text-muted-foreground">
              Provide detailed step-by-step instructions for preparing this chemical for use at the receiving location.
            </p>
            <Textarea
              id="preparation"
              value={preparationInstructions}
              onChange={(e) => setPreparationInstructions(e.target.value)}
              placeholder="E.g., Mix 1 part chemical with 9 parts water, stir for 5 minutes..."
              rows={4}
              className="resize-none"
            />
          </div>

          {/* Storage Instructions */}
          <div className="space-y-2">
            <Label htmlFor="storage" className="text-sm font-semibold">
              Storage Instructions
            </Label>
            <p className="text-xs text-muted-foreground">
              Instructions for proper storage and handling at the receiving location.
            </p>
            <Textarea
              id="storage"
              value={storageInstructions}
              onChange={(e) => setStorageInstructions(e.target.value)}
              placeholder="E.g., Store in cool, dry place away from sunlight. Keep container sealed..."
              rows={3}
              className="resize-none"
            />
          </div>

          {/* Safety Notes */}
          <div className="space-y-2">
            <Label htmlFor="safety" className="text-sm font-semibold">
              Safety Notes & Warnings
            </Label>
            <p className="text-xs text-muted-foreground">
              Important safety information and precautions for handling this chemical.
            </p>
            <Textarea
              id="safety"
              value={safetyNotes}
              onChange={(e) => setSafetyNotes(e.target.value)}
              placeholder="E.g., Use protective gloves and eyewear. Avoid contact with skin..."
              rows={3}
              className="resize-none"
            />
          </div>

          {/* Evidence Image Upload */}
          <div className="space-y-2">
            <Label className="text-sm font-semibold">
              Evidence Image
            </Label>
            <p className="text-xs text-muted-foreground">
              Upload a photo of the chemical packaging or label as evidence. Maximum 5MB.
            </p>

            {previewUrl ? (
              <div className="relative w-full h-48 bg-muted rounded-lg overflow-hidden">
                <img src={previewUrl} alt="Preview" className="w-full h-full object-cover" />
                <button
                  onClick={() => {
                    setImage(null)
                    setPreviewUrl('')
                  }}
                  className="absolute top-2 right-2 p-1 bg-red-500 text-white rounded hover:bg-red-600"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            ) : (
              <label className="flex items-center justify-center w-full h-32 border-2 border-dashed rounded-lg bg-muted/30 cursor-pointer hover:bg-muted/50 transition">
                <div className="flex flex-col items-center justify-center pt-5 pb-6">
                  <Upload className="h-6 w-6 text-muted-foreground mb-2" />
                  <p className="text-sm text-muted-foreground">Click to upload image</p>
                </div>
                <Input
                  type="file"
                  accept="image/*"
                  onChange={handleImageChange}
                  className="hidden"
                />
              </label>
            )}
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2 pt-4 border-t">
            <Button
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button
              onClick={handleSave}
              disabled={loading || !preparationInstructions.trim()}
              className="bg-blue-600 hover:bg-blue-700"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                  Saving...
                </>
              ) : (
                'Save Preparation Info'
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
