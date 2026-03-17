'use client'

import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Package,
  AlertTriangle,
  TrendingUp,
  Users,
  ChevronRight,
  Lock,
  Plus,
  Grid3x3,
  LayoutList,
  Search,
} from 'lucide-react'
import { cn } from '@/lib/utils'

interface Module {
  id: string
  name: string
  description: string
  icon: React.ReactNode
  color: string
  bgGradient: string
  badge?: string
  badgeColor?: string
  locked?: boolean
  action?: () => void
}

interface ModuleDashboardProps {
  modules: Module[]
  onModuleSelect: (moduleId: string) => void
  isLoading?: boolean
}

export function ModernModuleDashboard({
  modules,
  onModuleSelect,
  isLoading = false,
}: ModuleDashboardProps) {
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedModule, setSelectedModule] = useState<string | null>(null)

  const filteredModules = modules.filter(
    (mod) =>
      mod.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      mod.description.toLowerCase().includes(searchQuery.toLowerCase()),
  )

  const handleModuleSelect = (moduleId: string) => {
    setSelectedModule(moduleId)
    onModuleSelect(moduleId)
  }

  return (
    <div className="w-full space-y-6 md:space-y-8">
      {/* Header with Search and View Toggle */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h2 className="text-2xl md:text-3xl font-bold text-foreground font-serif">Modules</h2>
            <p className="text-sm text-muted-foreground mt-1">
              Access all system modules and features
            </p>
          </div>

          {/* View Toggle - Desktop */}
          <div className="hidden sm:flex items-center gap-2 bg-muted rounded-lg p-1">
            <Button
              variant={viewMode === 'grid' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('grid')}
              className="gap-2"
            >
              <Grid3x3 className="h-4 w-4" />
              <span className="hidden md:inline">Grid</span>
            </Button>
            <Button
              variant={viewMode === 'list' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('list')}
              className="gap-2"
            >
              <LayoutList className="h-4 w-4" />
              <span className="hidden md:inline">List</span>
            </Button>
          </div>
        </div>

        {/* Search Bar */}
        <div className="relative">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search modules..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="pl-9 bg-background/50 border-border focus:bg-background h-10"
          />
        </div>
      </div>

      {/* Modules Grid/List */}
      {filteredModules.length > 0 ? (
        <div
          className={cn(
            viewMode === 'grid'
              ? 'grid gap-4 md:gap-6 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
              : 'space-y-3 md:space-y-4',
          )}
        >
          {filteredModules.map((module) => (
            <ModuleCard
              key={module.id}
              module={module}
              isSelected={selectedModule === module.id}
              onClick={() => handleModuleSelect(module.id)}
              isListView={viewMode === 'list'}
            />
          ))}
        </div>
      ) : (
        <div className="text-center py-16 md:py-24">
          <Search className="h-12 w-12 text-muted-foreground/30 mx-auto mb-4" />
          <p className="text-muted-foreground mb-2">No modules found</p>
          <p className="text-sm text-muted-foreground">Try adjusting your search query</p>
        </div>
      )}
    </div>
  )
}

interface ModuleCardProps {
  module: Module
  isSelected: boolean
  onClick: () => void
  isListView?: boolean
}

function ModuleCard({ module, isSelected, onClick, isListView = false }: ModuleCardProps) {
  if (isListView) {
    return (
      <button
        onClick={onClick}
        disabled={module.locked}
        className={cn(
          'w-full text-left p-4 md:p-5 rounded-xl border-2 transition-all duration-200 flex items-center justify-between gap-4 hover:shadow-md disabled:opacity-50 disabled:cursor-not-allowed',
          isSelected
            ? 'border-primary bg-primary/5 shadow-md'
            : 'border-border bg-card hover:border-primary/50',
        )}
      >
        <div className="flex items-center gap-4 min-w-0 flex-1">
          <div
            className={cn(
              'w-10 h-10 md:w-12 md:h-12 rounded-lg flex items-center justify-center flex-shrink-0 text-lg md:text-xl',
              module.bgGradient,
            )}
          >
            {module.locked ? <Lock className="h-5 w-5" /> : module.icon}
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="font-semibold text-foreground line-clamp-1">{module.name}</h3>
              {module.badge && (
                <span className={cn('text-xs px-2 py-0.5 rounded-full font-medium', module.badgeColor)}>
                  {module.badge}
                </span>
              )}
            </div>
            <p className="text-xs md:text-sm text-muted-foreground line-clamp-1">{module.description}</p>
          </div>
        </div>
        <ChevronRight className="h-5 w-5 text-muted-foreground flex-shrink-0" />
      </button>
    )
  }

  return (
    <button
      onClick={onClick}
      disabled={module.locked}
      className={cn(
        'group relative p-4 md:p-6 rounded-2xl border-2 transition-all duration-300 flex flex-col justify-between h-full min-h-[280px] md:min-h-[320px] disabled:opacity-50 disabled:cursor-not-allowed hover:shadow-lg overflow-hidden',
        isSelected
          ? 'border-primary bg-primary/5 shadow-lg'
          : 'border-border bg-card hover:border-primary/50',
      )}
    >
      {/* Background gradient accent */}
      <div
        className={cn(
          'absolute inset-0 opacity-0 group-hover:opacity-5 transition-opacity duration-300',
          module.bgGradient,
        )}
      />

      <div className="relative z-10">
        {/* Icon and Header */}
        <div className="flex items-start justify-between mb-4">
          <div
            className={cn(
              'w-12 h-12 md:w-14 md:h-14 rounded-xl flex items-center justify-center text-2xl md:text-3xl transition-transform duration-300 group-hover:scale-110',
              module.bgGradient,
            )}
          >
            {module.locked ? <Lock className="h-6 w-6 md:h-7 md:w-7" /> : module.icon}
          </div>
          {module.badge && (
            <span
              className={cn(
                'text-xs font-semibold px-2.5 py-1 rounded-full',
                module.badgeColor,
              )}
            >
              {module.badge}
            </span>
          )}
        </div>

        {/* Title and Description */}
        <div className="mb-6 md:mb-8">
          <h3 className="text-base md:text-lg font-bold text-foreground mb-1.5 line-clamp-2">
            {module.name}
          </h3>
          <p className="text-xs md:text-sm text-muted-foreground line-clamp-3">
            {module.description}
          </p>
        </div>
      </div>

      {/* Footer - Access button */}
      <div className="relative z-10 flex items-center justify-between pt-4 border-t border-border/50">
        <span className="text-xs font-medium text-muted-foreground">
          {module.locked ? 'Restricted Access' : 'Click to Access'}
        </span>
        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center transition-transform duration-300 group-hover:translate-x-1">
          <ChevronRight className="h-4 w-4 text-primary" />
        </div>
      </div>
    </button>
  )
}
