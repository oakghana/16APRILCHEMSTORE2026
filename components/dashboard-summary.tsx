"use client"

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { ArrowUpRight, ArrowDownRight, TrendingUp, MoreHorizontal } from "lucide-react"
import { cn } from "@/lib/utils"

interface DashboardSummaryProps {
  title?: string
  description?: string
  items: Array<{
    label: string
    value: string | number
    change?: number
    isPositive?: boolean
    icon?: React.ReactNode
    status?: "default" | "success" | "warning" | "destructive"
  }>
  compact?: boolean
}

export function DashboardSummary({ title, description, items, compact = false }: DashboardSummaryProps) {
  return (
    <Card className="border-border bg-card">
      {!compact && title && (
        <CardHeader className="pb-3 md:pb-4 border-b border-border">
          <div className="flex items-start justify-between">
            <div>
              <CardTitle className="text-base md:text-lg">{title}</CardTitle>
              {description && <CardDescription className="text-xs md:text-sm mt-1">{description}</CardDescription>}
            </div>
            <Button size="icon" variant="ghost" className="h-8 w-8">
              <MoreHorizontal className="h-4 w-4" />
            </Button>
          </div>
        </CardHeader>
      )}
      <CardContent className={cn(compact && "p-3 md:p-4", !compact && "pt-4 md:pt-6")}>
        <div className={cn("grid gap-3 md:gap-4", compact ? "grid-cols-2 md:grid-cols-3 lg:grid-cols-4" : "grid-cols-1 sm:grid-cols-2 md:grid-cols-3")}>
          {items.map((item, idx) => (
            <div
              key={idx}
              className={cn(
                "p-3 md:p-4 rounded-lg transition-all",
                "bg-muted/30 hover:bg-muted/60",
                item.status === "success" && "bg-success/5 hover:bg-success/10",
                item.status === "warning" && "bg-warning/5 hover:bg-warning/10",
                item.status === "destructive" && "bg-destructive/5 hover:bg-destructive/10"
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-xs md:text-sm text-muted-foreground truncate">{item.label}</p>
                  <p className="text-lg md:text-xl font-bold text-foreground mt-1 break-words">{item.value}</p>
                </div>
                {item.icon && <div className="flex-shrink-0 text-primary">{item.icon}</div>}
              </div>
              {item.change !== undefined && (
                <div className="flex items-center gap-1 mt-2">
                  {item.change > 0 ? (
                    <>
                      <ArrowUpRight className="h-3 w-3 text-success" />
                      <span className="text-xs font-medium text-success">+{item.change}%</span>
                    </>
                  ) : (
                    <>
                      <ArrowDownRight className="h-3 w-3 text-destructive" />
                      <span className="text-xs font-medium text-destructive">{item.change}%</span>
                    </>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

interface QuickStatsProps {
  stats: Array<{
    title: string
    value: string | number
    subtitle?: string
    icon?: React.ReactNode
  }>
}

export function QuickStats({ stats }: QuickStatsProps) {
  return (
    <div className="grid gap-2 md:gap-3 grid-cols-2 md:grid-cols-4">
      {stats.map((stat, idx) => (
        <div
          key={idx}
          className="p-3 md:p-4 bg-muted/30 rounded-lg border border-border/50 hover:border-border hover:bg-muted/50 transition-all"
        >
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="text-xs text-muted-foreground truncate">{stat.title}</p>
              <p className="text-sm md:text-base font-bold text-foreground mt-0.5">{stat.value}</p>
              {stat.subtitle && <p className="text-xs text-muted-foreground mt-0.5">{stat.subtitle}</p>}
            </div>
            {stat.icon && <div className="text-primary flex-shrink-0">{stat.icon}</div>}
          </div>
        </div>
      ))}
    </div>
  )
}
