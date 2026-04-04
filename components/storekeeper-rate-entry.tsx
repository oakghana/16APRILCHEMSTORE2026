'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { AlertCircle, CheckCircle2, Loader2, FlaskConical, Droplets, BarChart2, Zap, Thermometer, Calendar, ShieldAlert } from 'lucide-react'
import { cn } from '@/lib/utils'

interface StorekeeperRateEntryProps {
  inspectionId: string
  batchId: string
  isInspectionConfirmed: boolean
  existingRates?: Record<string, any>
  onRatesSaved?: () => void
}

const FIELDS = [
  {
    group: 'Core Parameters',
    fields: [
      {
        key: 'preparation_rate',
        label: 'Preparation Rate',
        type: 'number',
        step: '0.01',
        placeholder: '2.5',
        hint: 'Amount per unit (e.g. 2.5 per litre)',
        icon: FlaskConical,
        required: true,
      },
      {
        key: 'dilution_ratio',
        label: 'Dilution Ratio',
        type: 'text',
        placeholder: '1:10',
        hint: 'Chemical to water ratio (e.g. 1:10)',
        icon: Droplets,
        required: true,
      },
      {
        key: 'concentration_percentage',
        label: 'Concentration (%)',
        type: 'number',
        step: '0.1',
        placeholder: '95.5',
        hint: 'Active ingredient concentration',
        icon: BarChart2,
        required: true,
      },
      {
        key: 'application_method',
        label: 'Application Method',
        type: 'text',
        placeholder: 'Spray / Pour / Injection',
        hint: 'How the chemical is applied',
        icon: Zap,
        required: false,
      },
    ],
  },
  {
    group: 'Storage & Shelf Life',
    fields: [
      {
        key: 'storage_conditions',
        label: 'Storage Conditions',
        type: 'text',
        placeholder: 'Cool, dry — 15–25 °C',
        hint: 'Temperature, humidity, light requirements',
        icon: Thermometer,
        required: false,
      },
      {
        key: 'shelf_life_months',
        label: 'Shelf Life (months)',
        type: 'number',
        placeholder: '24',
        hint: 'Expected usable life in months',
        icon: Calendar,
        required: false,
      },
    ],
  },
]

export function StorekeeperRateEntry({
  inspectionId,
  batchId,
  isInspectionConfirmed,
  existingRates,
  onRatesSaved,
}: StorekeeperRateEntryProps) {
  const [loading, setLoading] = useState(false)
  const [success, setSuccess] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [rates, setRates] = useState(
    existingRates || {
      preparation_rate: '',
      dilution_ratio: '',
      concentration_percentage: '',
      application_method: '',
      storage_conditions: '',
      shelf_life_months: '',
      safety_notes: '',
    }
  )

  const handleInputChange = (field: string, value: string) => {
    setRates((prev: any) => ({ ...prev, [field]: value }))
    setError(null)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!isInspectionConfirmed) {
      setError('All departments must confirm the batch inspection before adding rates.')
      return
    }

    if (!rates.preparation_rate || !rates.dilution_ratio || !rates.concentration_percentage) {
      setError('Please fill in all required fields: Preparation Rate, Dilution Ratio, and Concentration.')
      return
    }

    setLoading(true)
    setError(null)

    try {
      const response = await fetch(`/api/inspections/${inspectionId}/add-rates`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ batchId, inspectionId, rates }),
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.error || 'Failed to save rates')
      }

      setSuccess(true)
      setError(null)
      setTimeout(() => {
        setSuccess(false)
        onRatesSaved?.()
      }, 2000)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save rates')
    } finally {
      setLoading(false)
    }
  }

  /* ── Locked state ── */
  if (!isInspectionConfirmed) {
    return (
      <div className="rounded-xl border border-border bg-muted/30 p-6 text-center space-y-3">
        <div className="w-10 h-10 rounded-full bg-muted flex items-center justify-center mx-auto">
          <FlaskConical className="h-5 w-5 text-muted-foreground" />
        </div>
        <div>
          <p className="text-sm font-semibold text-foreground">Rate Entry Locked</p>
          <p className="text-xs text-muted-foreground mt-1">
            All departments must confirm the batch inspection before preparation rates can be entered.
          </p>
        </div>
        <Badge variant="outline" className="text-xs bg-amber-50 text-amber-700 border-amber-200">
          Awaiting department confirmations
        </Badge>
      </div>
    )
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      {/* Success banner */}
      {success && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3">
          <CheckCircle2 className="h-4 w-4 text-emerald-600 flex-shrink-0" />
          <p className="text-sm font-medium text-emerald-800">Preparation rates saved successfully.</p>
        </div>
      )}

      {/* Error banner */}
      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-red-200 bg-red-50 px-4 py-3">
          <AlertCircle className="h-4 w-4 text-red-500 flex-shrink-0" />
          <p className="text-sm text-red-800">{error}</p>
        </div>
      )}

      {/* Field groups */}
      {FIELDS.map(group => (
        <div key={group.group} className="space-y-4">
          <div className="flex items-center gap-2">
            <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
              {group.group}
            </p>
            <div className="flex-1 h-px bg-border" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {group.fields.map(field => {
              const Icon = field.icon
              return (
                <div key={field.key} className="space-y-1.5">
                  <Label
                    htmlFor={field.key}
                    className="flex items-center gap-1.5 text-sm font-medium text-foreground"
                  >
                    {field.label}
                    {field.required && (
                      <span className="text-destructive text-xs">*</span>
                    )}
                  </Label>
                  <div className="relative">
                    <Icon className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground pointer-events-none" />
                    <Input
                      id={field.key}
                      type={field.type}
                      step={field.step}
                      placeholder={field.placeholder}
                      value={(rates as any)[field.key] ?? ''}
                      onChange={e => handleInputChange(field.key, e.target.value)}
                      disabled={loading}
                      className="pl-9 text-sm"
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">{field.hint}</p>
                </div>
              )
            })}
          </div>
        </div>
      ))}

      {/* Safety notes — full width */}
      <div className="space-y-1.5">
        <div className="flex items-center gap-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
            Safety Information
          </p>
          <div className="flex-1 h-px bg-border" />
        </div>
        <Label htmlFor="safety_notes" className="flex items-center gap-1.5 text-sm font-medium text-foreground">
          <ShieldAlert className="h-3.5 w-3.5 text-muted-foreground" />
          Safety Notes
        </Label>
        <Textarea
          id="safety_notes"
          placeholder="Handling precautions, PPE requirements, disposal instructions, emergency procedures..."
          value={rates.safety_notes ?? ''}
          onChange={e => handleInputChange('safety_notes', e.target.value)}
          disabled={loading}
          rows={4}
          className="resize-none text-sm"
        />
      </div>

      {/* Required fields note + submit */}
      <div className="flex items-center justify-between gap-4 pt-2 border-t border-border">
        <p className="text-xs text-muted-foreground">
          <span className="text-destructive">*</span> Required fields
        </p>
        <Button
          type="submit"
          disabled={loading}
          className={cn(
            'gap-2 min-w-[140px]',
            success ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-primary hover:bg-primary/90'
          )}
        >
          {loading ? (
            <><Loader2 className="h-3.5 w-3.5 animate-spin" /> Saving...</>
          ) : success ? (
            <><CheckCircle2 className="h-3.5 w-3.5" /> Saved</>
          ) : (
            <>Save Rates</>
          )}
        </Button>
      </div>
    </form>
  )
}
