'use client'

import { Card, CardContent, CardHeader } from '@/components/ui/card'

function Bone({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-md bg-muted ${className}`} />
}

export function ModuleLoadingFallback() {
  return (
    <div className="space-y-4 p-1">
      {/* Stats row */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {[...Array(4)].map((_, i) => (
          <Card key={i} className="border shadow-sm">
            <CardContent className="pt-4 pb-3 px-4 space-y-2">
              <Bone className="h-3 w-20" />
              <Bone className="h-6 w-12" />
            </CardContent>
          </Card>
        ))}
      </div>

      {/* Main content card */}
      <Card className="border shadow-sm">
        <CardHeader className="pb-3 space-y-2">
          <Bone className="h-5 w-40" />
          <Bone className="h-3 w-64" />
        </CardHeader>
        <CardContent className="space-y-3">
          {/* Table header */}
          <div className="flex gap-3 pb-2 border-b">
            <Bone className="h-3 flex-1" />
            <Bone className="h-3 w-24" />
            <Bone className="h-3 w-24" />
            <Bone className="h-3 w-20" />
          </div>
          {/* Table rows */}
          {[...Array(6)].map((_, i) => (
            <div key={i} className="flex gap-3 py-1">
              <Bone className="h-3 flex-1" />
              <Bone className="h-3 w-24" />
              <Bone className="h-3 w-24" />
              <Bone className="h-3 w-20" />
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  )
}
