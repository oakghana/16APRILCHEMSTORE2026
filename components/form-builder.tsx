"use client"

import { ReactNode, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { AlertCircle, CheckCircle, X } from "lucide-react"
import { cn } from "@/lib/utils"

export interface FormField {
  name: string
  label: string
  type: "text" | "email" | "password" | "number" | "textarea" | "select"
  placeholder?: string
  value?: string | number
  required?: boolean
  error?: string
  hint?: string
  options?: Array<{ value: string | number; label: string }>
  disabled?: boolean
  min?: number
  max?: number
  rows?: number
  validation?: (value: any) => string | null
}

interface FormBuilderProps {
  fields: FormField[]
  onSubmit: (data: Record<string, any>) => Promise<void>
  title?: string
  description?: string
  submitText?: string
  cancelText?: string
  onCancel?: () => void
  loading?: boolean
  success?: boolean
  successMessage?: string
  columns?: number
}

export function FormBuilder({
  fields,
  onSubmit,
  title,
  description,
  submitText = "Submit",
  cancelText = "Cancel",
  onCancel,
  loading = false,
  success = false,
  successMessage = "Changes saved successfully",
  columns = 1,
}: FormBuilderProps) {
  const [values, setValues] = useState<Record<string, any>>(
    fields.reduce((acc, field) => ({ ...acc, [field.name]: field.value || "" }), {})
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [touched, setTouched] = useState<Record<string, boolean>>({})

  const validateField = (field: FormField, value: any): string | null => {
    if (field.required && !value) {
      return `${field.label} is required`
    }

    if (field.type === "email" && value) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
      if (!emailRegex.test(value)) {
        return "Invalid email address"
      }
    }

    if (field.validation && value) {
      return field.validation(value)
    }

    return null
  }

  const handleChange = (name: string, value: any) => {
    setValues((prev) => ({ ...prev, [name]: value }))
    if (touched[name]) {
      const field = fields.find((f) => f.name === name)
      const error = field ? validateField(field, value) : null
      setErrors((prev) => ({
        ...prev,
        [name]: error || "",
      }))
    }
  }

  const handleBlur = (name: string) => {
    setTouched((prev) => ({ ...prev, [name]: true }))
    const field = fields.find((f) => f.name === name)
    const error = field ? validateField(field, values[name]) : null
    setErrors((prev) => ({
      ...prev,
      [name]: error || "",
    }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    // Validate all fields
    const newErrors: Record<string, string> = {}
    fields.forEach((field) => {
      const error = validateField(field, values[field.name])
      if (error) {
        newErrors[field.name] = error
      }
    })

    setErrors(newErrors)

    if (Object.keys(newErrors).length === 0) {
      await onSubmit(values)
    }
  }

  if (success) {
    return (
      <Card className="border-success/50 bg-success/5">
        <CardContent className="pt-6 text-center">
          <div className="flex justify-center mb-4">
            <CheckCircle className="h-12 w-12 text-success" />
          </div>
          <h3 className="font-semibold text-foreground mb-2">{successMessage}</h3>
          <Button onClick={onCancel} className="mt-4">
            Close
          </Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="border-border">
      {(title || description) && (
        <CardHeader className="pb-4 md:pb-6 border-b border-border">
          {title && <CardTitle>{title}</CardTitle>}
          {description && <CardDescription>{description}</CardDescription>}
        </CardHeader>
      )}

      <CardContent className="pt-6 md:pt-8">
        <form onSubmit={handleSubmit} className="space-y-4 md:space-y-6">
          <div className={cn("grid gap-4 md:gap-6", `grid-cols-${columns}`)}>
            {fields.map((field) => (
              <FormField
                key={field.name}
                field={field}
                value={values[field.name]}
                error={errors[field.name]}
                touched={touched[field.name]}
                onChange={(value) => handleChange(field.name, value)}
                onBlur={() => handleBlur(field.name)}
              />
            ))}
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-4 md:pt-6 border-t border-border">
            {onCancel && (
              <Button type="button" variant="outline" onClick={onCancel} className="flex-1">
                {cancelText}
              </Button>
            )}
            <Button type="submit" disabled={loading} className="flex-1">
              {loading ? "Saving..." : submitText}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  )
}

interface FormFieldProps {
  field: FormField
  value: any
  error?: string
  touched?: boolean
  onChange: (value: any) => void
  onBlur: () => void
}

function FormField({ field, value, error, touched, onChange, onBlur }: FormFieldProps) {
  const hasError = touched && error

  return (
    <div className="space-y-1.5 md:space-y-2">
      <Label htmlFor={field.name} className="text-xs md:text-sm font-medium">
        {field.label}
        {field.required && <span className="text-destructive ml-1">*</span>}
      </Label>

      {field.type === "textarea" ? (
        <Textarea
          id={field.name}
          placeholder={field.placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          disabled={field.disabled}
          rows={field.rows || 4}
          className={cn("text-sm", hasError && "border-destructive")}
        />
      ) : field.type === "select" ? (
        <Select value={value} onValueChange={onChange} disabled={field.disabled}>
          <SelectTrigger
            id={field.name}
            onBlur={onBlur}
            className={cn("text-sm h-9 md:h-10", hasError && "border-destructive")}
          >
            <SelectValue placeholder={field.placeholder} />
          </SelectTrigger>
          <SelectContent>
            {field.options?.map((opt) => (
              <SelectItem key={opt.value} value={String(opt.value)}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : (
        <Input
          id={field.name}
          type={field.type}
          placeholder={field.placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onBlur={onBlur}
          disabled={field.disabled}
          min={field.min}
          max={field.max}
          className={cn("h-9 md:h-10 text-sm", hasError && "border-destructive")}
        />
      )}

      {field.hint && !hasError && (
        <p className="text-xs text-muted-foreground">{field.hint}</p>
      )}

      {hasError && (
        <div className="flex items-center gap-1.5 text-xs text-destructive">
          <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
          {error}
        </div>
      )}
    </div>
  )
}
