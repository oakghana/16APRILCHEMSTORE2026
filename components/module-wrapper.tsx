"use client"

import { ReactNode } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { X, ChevronLeft, LucideIcon } from "lucide-react"
import { cn } from "@/lib/utils"

interface ModuleWrapperProps {
  title: string
  description?: string
  icon?: LucideIcon
  children: ReactNode
  onClose?: () => void
  onBack?: () => void
  actions?: Array<{
    label: string
    onClick: () => void
    variant?: "default" | "destructive" | "outline"
    loading?: boolean
  }>
  loading?: boolean
  error?: string
  compact?: boolean
}

export function ModuleWrapper({
  title,
  description,
  icon: Icon,
  children,
  onClose,
  onBack,
  actions,
  loading,
  error,
  compact = false,
}: ModuleWrapperProps) {
  return (
    <div className="w-full space-y-4 md:space-y-6">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 md:gap-3 mb-1">
            {onBack && (
              <Button size="sm" variant="ghost" onClick={onBack} className="h-8 w-8 p-0 flex-shrink-0">
                <ChevronLeft className="h-4 w-4" />
              </Button>
            )}
            {Icon && <Icon className="h-5 md:h-6 w-5 md:w-6 text-primary flex-shrink-0" />}
            <h2 className="text-lg md:text-xl font-bold text-foreground truncate">{title}</h2>
          </div>
          {description && (
            <p className="text-xs md:text-sm text-muted-foreground line-clamp-2 ml-0 md:ml-8">{description}</p>
          )}
        </div>

        {onClose && (
          <Button size="sm" variant="ghost" onClick={onClose} className="h-8 w-8 p-0 flex-shrink-0">
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>

      {/* Error Message */}
      {error && (
        <div className="bg-destructive/10 border border-destructive/50 text-destructive px-3 md:px-4 py-2.5 md:py-3 rounded text-xs md:text-sm">
          {error}
        </div>
      )}

      {/* Main Content */}
      {loading ? (
        <Card className="border-border">
          <CardContent className="flex items-center justify-center py-8 md:py-12">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-3"></div>
              <p className="text-sm text-muted-foreground">Loading...</p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className={cn("border-border", compact && "shadow-none border-0")}>
          {!compact && (
            <CardHeader className="pb-3 md:pb-4 border-b border-border">
              <CardTitle className="text-base md:text-lg">Contents</CardTitle>
            </CardHeader>
          )}
          <CardContent className={cn(!compact && "pt-4 md:pt-6")}>{children}</CardContent>
        </Card>
      )}

      {/* Actions */}
      {actions && actions.length > 0 && (
        <div className={cn("flex gap-2", actions.length === 1 ? "justify-end" : "justify-between")}>
          {actions.map((action, idx) => (
            <Button
              key={idx}
              onClick={action.onClick}
              disabled={action.loading || loading}
              variant={action.variant || "default"}
              className={cn("flex-1 md:flex-none", actions.length > 2 && "h-9 md:h-10 text-xs md:text-sm")}
            >
              {action.loading ? "Processing..." : action.label}
            </Button>
          ))}
        </div>
      )}
    </div>
  )
}
