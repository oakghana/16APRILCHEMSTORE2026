"use client"

import { Card, CardContent } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ChevronRight, Trash2, Edit } from "lucide-react"
import { cn } from "@/lib/utils"

interface ListItem {
  id: string | number
  title: string
  subtitle?: string
  description?: string
  status?: "active" | "inactive" | "pending" | "warning" | "error"
  badge?: string | number
  tags?: string[]
  icon?: React.ReactNode
  actions?: Array<{
    icon: React.ReactNode
    label: string
    onClick: (item: ListItem) => void
    variant?: "default" | "destructive"
  }>
}

interface SimpleListProps {
  items: ListItem[]
  onItemClick?: (item: ListItem) => void
  loading?: boolean
  empty?: boolean
  emptyMessage?: string
}

export function SimpleList({ items, onItemClick, loading, empty, emptyMessage }: SimpleListProps) {
  if (loading) {
    return (
      <div className="space-y-3">
        {[...Array(3)].map((_, i) => (
          <Card key={i} className="animate-pulse">
            <CardContent className="p-4 h-24 bg-muted/30" />
          </Card>
        ))}
      </div>
    )
  }

  if (empty || items.length === 0) {
    return (
      <div className="text-center py-8 md:py-12">
        <p className="text-sm text-muted-foreground">{emptyMessage || "No items found"}</p>
      </div>
    )
  }

  return (
    <div className="space-y-2 md:space-y-3">
      {items.map((item) => (
        <Card
          key={item.id}
          onClick={() => onItemClick?.(item)}
          className={cn(
            "hover:shadow-md transition-all",
            onItemClick && "cursor-pointer hover:bg-muted/30"
          )}
        >
          <CardContent className="p-3 md:p-4">
            <div className="flex items-start justify-between gap-3">
              {/* Left content */}
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  {item.icon && <span className="text-primary flex-shrink-0">{item.icon}</span>}
                  <h3 className="text-sm md:text-base font-semibold text-foreground truncate">
                    {item.title}
                  </h3>
                  {item.badge && (
                    <Badge variant="secondary" className="ml-auto flex-shrink-0 text-xs">
                      {item.badge}
                    </Badge>
                  )}
                </div>

                {item.subtitle && (
                  <p className="text-xs md:text-sm text-muted-foreground mb-1 line-clamp-1">
                    {item.subtitle}
                  </p>
                )}

                {item.description && (
                  <p className="text-xs text-muted-foreground line-clamp-2 mb-2">
                    {item.description}
                  </p>
                )}

                {item.tags && item.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {item.tags.map((tag, idx) => (
                      <Badge key={idx} variant="outline" className="text-xs py-0">
                        {tag}
                      </Badge>
                    ))}
                  </div>
                )}

                {item.status && (
                  <div className="mt-2">
                    <StatusIndicator status={item.status} />
                  </div>
                )}
              </div>

              {/* Right actions */}
              {item.actions && item.actions.length > 0 ? (
                <div className="flex gap-1 flex-shrink-0">
                  {item.actions.map((action, idx) => (
                    <Button
                      key={idx}
                      size="sm"
                      variant={action.variant === "destructive" ? "destructive" : "ghost"}
                      className="h-8 w-8 p-0"
                      onClick={(e) => {
                        e.stopPropagation()
                        action.onClick(item)
                      }}
                      title={action.label}
                    >
                      {action.icon}
                    </Button>
                  ))}
                </div>
              ) : (
                <ChevronRight className="h-5 w-5 text-muted-foreground flex-shrink-0 mt-0.5" />
              )}
            </div>
          </CardContent>
        </Card>
      ))}
    </div>
  )
}

function StatusIndicator({ status }: { status: string }) {
  const statusConfig: Record<string, { dot: string; label: string }> = {
    active: { dot: "bg-success", label: "Active" },
    inactive: { dot: "bg-muted-foreground", label: "Inactive" },
    pending: { dot: "bg-warning", label: "Pending" },
    warning: { dot: "bg-warning", label: "Warning" },
    error: { dot: "bg-destructive", label: "Error" },
  }

  const config = statusConfig[status] || statusConfig.inactive

  return (
    <div className="flex items-center gap-1.5">
      <span className={cn("w-1.5 h-1.5 rounded-full", config.dot)} />
      <span className="text-xs text-muted-foreground">{config.label}</span>
    </div>
  )
}
