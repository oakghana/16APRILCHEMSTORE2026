"use client"

import { ReactNode } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"

interface DataCardProps {
  title: string
  description?: string
  icon?: ReactNode
  value?: string | number
  trend?: {
    value: number
    direction: "up" | "down"
  }
  children?: ReactNode
  onClick?: () => void
  className?: string
}

export function DataCard({
  title,
  description,
  icon,
  value,
  trend,
  children,
  onClick,
  className,
}: DataCardProps) {
  return (
    <Card
      className={cn(
        "hover:shadow-md transition-all duration-200 cursor-pointer",
        onClick && "hover:bg-muted/50",
        className
      )}
      onClick={onClick}
    >
      <CardHeader className="pb-2 md:pb-3">
        <div className="flex items-start justify-between">
          <div className="flex-1 min-w-0">
            <CardTitle className="text-sm md:text-base font-medium truncate">{title}</CardTitle>
            {description && (
              <CardDescription className="text-xs md:text-sm line-clamp-2">{description}</CardDescription>
            )}
          </div>
          {icon && <div className="ml-2 flex-shrink-0">{icon}</div>}
        </div>
      </CardHeader>
      {(value !== undefined || trend || children) && (
        <CardContent className="space-y-1">
          {value !== undefined && (
            <div className="flex items-baseline gap-2">
              <span className="text-lg md:text-2xl font-bold">{value}</span>
              {trend && (
                <span className={cn("text-xs md:text-sm font-medium", trend.direction === "up" ? "text-green-600" : "text-red-600")}>
                  {trend.direction === "up" ? "↑" : "↓"} {trend.value}%
                </span>
              )}
            </div>
          )}
          {children}
        </CardContent>
      )}
    </Card>
  )
}
