"use client"

import { Badge } from "@/components/ui/badge"
import { cn } from "@/lib/utils"

type StatusType = "active" | "inactive" | "pending" | "warning" | "error" | "success"

interface StatusBadgeProps {
  status: StatusType | string
  label?: string
  className?: string
  size?: "sm" | "md" | "lg"
}

export function StatusBadge({ status, label, className, size = "md" }: StatusBadgeProps) {
  const statusConfig: Record<StatusType, { bg: string; text: string; dot: string }> = {
    active: { bg: "bg-success/10", text: "text-success", dot: "bg-success" },
    inactive: { bg: "bg-muted", text: "text-muted-foreground", dot: "bg-muted-foreground" },
    pending: { bg: "bg-warning/10", text: "text-warning", dot: "bg-warning" },
    warning: { bg: "bg-warning/10", text: "text-warning", dot: "bg-warning" },
    error: { bg: "bg-destructive/10", text: "text-destructive", dot: "bg-destructive" },
    success: { bg: "bg-success/10", text: "text-success", dot: "bg-success" },
  }

  const config = statusConfig[status as StatusType] || statusConfig.inactive
  const sizeClasses = {
    sm: "text-xs px-1.5 py-0.5",
    md: "text-xs px-2 py-1",
    lg: "text-sm px-3 py-1.5",
  }

  return (
    <Badge
      className={cn(
        "inline-flex items-center gap-1.5 font-medium rounded-full border-0",
        config.bg,
        config.text,
        sizeClasses[size],
        className
      )}
    >
      <span className={cn("w-1.5 h-1.5 rounded-full", config.dot)} />
      {label || status}
    </Badge>
  )
}
