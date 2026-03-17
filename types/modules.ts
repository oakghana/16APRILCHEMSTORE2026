export interface Module {
  id: string
  name: string
  description: string
  icon: React.ReactNode
  color: string
  bgGradient: string
  category: string
  badge?: string
  badgeColor?: string
  locked?: boolean
  action?: () => void
}

export interface ModuleCategory {
  id: string
  name: string
  icon: any
}
