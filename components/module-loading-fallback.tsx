'use client'

import { Card, CardContent } from '@/components/ui/card'
import { Loader2 } from 'lucide-react'

export function ModuleLoadingFallback() {
  return (
    <Card className="border-0 shadow-sm bg-white">
      <CardContent className="flex items-center justify-center py-12">
        <div className="flex flex-col items-center gap-3">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Loading module...</p>
        </div>
      </CardContent>
    </Card>
  )
}
