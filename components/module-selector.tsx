"use client"

import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { LucideIcon, Search, X } from "lucide-react"
import { cn } from "@/lib/utils"

interface ModuleItem {
  id: string
  icon: LucideIcon
  label: string
  description?: string
  badge?: number | string
  disabled?: boolean
  category?: string
}

interface ModuleSelectorProps {
  modules: ModuleItem[]
  selectedId?: string
  onSelect: (id: string) => void
  searchable?: boolean
  showCategories?: boolean
  compact?: boolean
}

export function ModuleSelector({
  modules,
  selectedId,
  onSelect,
  searchable = true,
  showCategories = false,
  compact = false,
}: ModuleSelectorProps) {
  const [searchTerm, setSearchTerm] = useState("")
  const [expandedCategory, setExpandedCategory] = useState<string | null>(null)

  const filtered = searchTerm
    ? modules.filter(
        (m) =>
          m.label.toLowerCase().includes(searchTerm.toLowerCase()) ||
          m.description?.toLowerCase().includes(searchTerm.toLowerCase())
      )
    : modules

  const groupedByCategory = showCategories
    ? filtered.reduce(
        (acc, module) => {
          const cat = module.category || "Other"
          if (!acc[cat]) acc[cat] = []
          acc[cat].push(module)
          return acc
        },
        {} as Record<string, ModuleItem[]>
      )
    : null

  return (
    <div className="w-full space-y-3">
      {searchable && (
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search modules..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 h-9 md:h-10"
          />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm("")}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      )}

      {groupedByCategory && Object.keys(groupedByCategory).length > 0 ? (
        <div className="space-y-3">
          {Object.entries(groupedByCategory).map(([category, items]) => (
            <div key={category} className="space-y-2">
              <button
                onClick={() => setExpandedCategory(expandedCategory === category ? null : category)}
                className="w-full text-left px-3 py-2 rounded-lg hover:bg-muted transition-colors"
              >
                <h3 className="text-sm font-semibold text-foreground">{category}</h3>
              </button>
              {expandedCategory === category && (
                <div className={cn("grid gap-2", compact ? "grid-cols-2" : "grid-cols-1 md:grid-cols-2")}>
                  {items.map((module) => (
                    <ModuleButton
                      key={module.id}
                      module={module}
                      isSelected={selectedId === module.id}
                      onSelect={onSelect}
                      compact={compact}
                    />
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      ) : (
        <div className={cn("grid gap-2", compact ? "grid-cols-2 md:grid-cols-3" : "grid-cols-1 md:grid-cols-2")}>
          {filtered.map((module) => (
            <ModuleButton
              key={module.id}
              module={module}
              isSelected={selectedId === module.id}
              onSelect={onSelect}
              compact={compact}
            />
          ))}
        </div>
      )}

      {filtered.length === 0 && (
        <div className="text-center py-6 md:py-8">
          <p className="text-sm text-muted-foreground">No modules found</p>
        </div>
      )}
    </div>
  )
}

interface ModuleButtonProps {
  module: ModuleItem
  isSelected: boolean
  onSelect: (id: string) => void
  compact?: boolean
}

function ModuleButton({ module, isSelected, onSelect, compact }: ModuleButtonProps) {
  const Icon = module.icon
  return (
    <button
      onClick={() => onSelect(module.id)}
      disabled={module.disabled}
      className={cn(
        "p-3 md:p-4 rounded-lg border-2 transition-all text-left",
        "hover:border-primary hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed",
        isSelected ? "border-primary bg-primary/5" : "border-border hover:bg-muted/30",
        compact && "p-2.5"
      )}
    >
      <div className="flex items-start gap-2 md:gap-3">
        <Icon className={cn("text-primary flex-shrink-0", compact ? "h-4 w-4" : "h-5 w-5")} />
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between gap-1">
            <h4 className={cn("font-medium text-foreground truncate", compact ? "text-xs md:text-sm" : "text-sm md:text-base")}>
              {module.label}
            </h4>
            {module.badge && (
              <Badge variant="secondary" className="text-xs px-1.5 py-0 flex-shrink-0">
                {module.badge}
              </Badge>
            )}
          </div>
          {module.description && !compact && (
            <p className="text-xs text-muted-foreground line-clamp-2 mt-1">{module.description}</p>
          )}
        </div>
      </div>
    </button>
  )
}
