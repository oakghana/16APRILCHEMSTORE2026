"use client"

import { ReactNode } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

interface MobileFormProps {
  title: string
  description?: string
  children: ReactNode
  onSubmit: (e: React.FormEvent) => void
  submitText?: string
  isLoading?: boolean
  cancelText?: string
  onCancel?: () => void
  submitVariant?: "default" | "destructive"
}

export function MobileForm({
  title,
  description,
  children,
  onSubmit,
  submitText = "Submit",
  isLoading = false,
  cancelText = "Cancel",
  onCancel,
  submitVariant = "default",
}: MobileFormProps) {
  return (
    <div className="w-full max-w-2xl mx-auto">
      <form onSubmit={onSubmit} className="space-y-4 md:space-y-6">
        {/* Form Header */}
        {title && (
          <div>
            <h2 className="text-lg md:text-xl font-bold text-foreground">{title}</h2>
            {description && <p className="text-sm text-muted-foreground mt-1">{description}</p>}
          </div>
        )}

        {/* Form Fields */}
        <div className="space-y-3 md:space-y-4">{children}</div>

        {/* Form Actions */}
        <div className="flex gap-2 pt-4 md:pt-6">
          {onCancel && (
            <Button type="button" variant="outline" onClick={onCancel} className="flex-1">
              {cancelText}
            </Button>
          )}
          <Button type="submit" disabled={isLoading} className="flex-1" variant={submitVariant}>
            {isLoading ? "Processing..." : submitText}
          </Button>
        </div>
      </form>
    </div>
  )
}

interface MobileFormFieldProps {
  label: string
  error?: string
  required?: boolean
  children: ReactNode
  hint?: string
}

export function MobileFormField({
  label,
  error,
  required,
  children,
  hint,
}: MobileFormFieldProps) {
  return (
    <div className="space-y-1.5 md:space-y-2">
      <label className="text-sm md:text-base font-medium text-foreground block">
        {label}
        {required && <span className="text-destructive ml-1">*</span>}
      </label>
      {children}
      {hint && <p className="text-xs md:text-sm text-muted-foreground">{hint}</p>}
      {error && <p className="text-xs md:text-sm text-destructive">{error}</p>}
    </div>
  )
}
