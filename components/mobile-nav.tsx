"use client"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { ChevronRight, LucideIcon } from "lucide-react"

interface NavItem {
  id: string
  label: string
  icon: LucideIcon
  badge?: number
  onClick: () => void
  active?: boolean
}

interface MobileNavProps {
  items: NavItem[]
  className?: string
  variant?: "vertical" | "horizontal"
}

export function MobileNav({ items, className, variant = "vertical" }: MobileNavProps) {
  if (variant === "horizontal") {
    return (
      <div className={cn("flex gap-1 overflow-x-auto pb-2 md:pb-0", className)}>
        {items.map((item) => {
          const Icon = item.icon
          return (
            <Button
              key={item.id}
              variant={item.active ? "default" : "outline"}
              size="sm"
              onClick={item.onClick}
              className="flex-shrink-0 gap-1.5 text-xs md:text-sm h-8 md:h-9 px-2.5 md:px-3"
            >
              <Icon className="h-3.5 md:h-4 w-3.5 md:w-4" />
              <span className="hidden sm:inline truncate">{item.label}</span>
              {item.badge && (
                <span className="ml-1 inline-flex items-center justify-center h-5 w-5 rounded-full bg-primary/20 text-xs font-bold">
                  {item.badge}
                </span>
              )}
            </Button>
          )
        })}
      </div>
    )
  }

  return (
    <nav className={cn("space-y-1", className)}>
      {items.map((item) => {
        const Icon = item.icon
        return (
          <button
            key={item.id}
            onClick={item.onClick}
            className={cn(
              "w-full flex items-center justify-between px-3 md:px-4 py-2.5 md:py-3 rounded-lg transition-all text-sm md:text-base font-medium",
              item.active
                ? "bg-primary text-primary-foreground shadow-md"
                : "hover:bg-muted text-foreground"
            )}
          >
            <div className="flex items-center gap-3">
              <Icon className="h-4 md:h-5 w-4 md:w-5" />
              <span>{item.label}</span>
              {item.badge && (
                <span className="ml-auto inline-flex items-center justify-center h-5 w-5 rounded-full bg-destructive text-xs font-bold text-white">
                  {item.badge}
                </span>
              )}
            </div>
            <ChevronRight className="h-4 w-4 opacity-0 group-hover:opacity-100" />
          </button>
        )
      })}
    </nav>
  )
}
