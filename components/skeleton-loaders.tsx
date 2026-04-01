'use client'

import { memo } from 'react'
import { Card, CardContent, CardHeader } from '@/components/ui/card'

/**
 * Reusable skeleton components for loading states
 */

// Individual skeleton primitives
export const SkeletonBox = memo(function SkeletonBox({
  className = '',
  width = 'w-full',
  height = 'h-4',
}: {
  className?: string
  width?: string
  height?: string
}) {
  return (
    <div
      className={`${width} ${height} bg-gray-200 rounded animate-pulse ${className}`}
    />
  )
})

export const SkeletonCircle = memo(function SkeletonCircle({
  size = 'h-10 w-10',
}: {
  size?: string
}) {
  return <div className={`${size} bg-gray-200 rounded-full animate-pulse`} />
})

// Table row skeleton
export const TableRowSkeleton = memo(function TableRowSkeleton({
  columnCount = 4,
}: {
  columnCount?: number
}) {
  return (
    <tr>
      {Array.from({ length: columnCount }).map((_, i) => (
        <td key={i} className="px-4 py-3">
          <SkeletonBox height="h-4" />
        </td>
      ))}
    </tr>
  )
})

// Table skeleton
export const TableSkeleton = memo(function TableSkeleton({
  rows = 5,
  columns = 4,
}: {
  rows?: number
  columns?: number
}) {
  return (
    <div className="border border-gray-200 rounded-lg overflow-hidden">
      <table className="w-full">
        <thead className="bg-gray-50">
          <tr>
            {Array.from({ length: columns }).map((_, i) => (
              <th key={i} className="px-4 py-3 text-left">
                <SkeletonBox height="h-4" width="w-24" />
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, i) => (
            <TableRowSkeleton key={i} columnCount={columns} />
          ))}
        </tbody>
      </table>
    </div>
  )
})

// Card skeleton
export const CardSkeleton = memo(function CardSkeleton() {
  return (
    <Card>
      <CardHeader>
        <SkeletonBox height="h-6" width="w-48" />
      </CardHeader>
      <CardContent className="space-y-3">
        <SkeletonBox />
        <SkeletonBox />
        <SkeletonBox width="w-32" />
      </CardContent>
    </Card>
  )
})

// List item skeleton
export const ListItemSkeleton = memo(function ListItemSkeleton() {
  return (
    <div className="flex items-center gap-3 p-4 border-b border-gray-200">
      <SkeletonCircle size="h-10 w-10" />
      <div className="flex-1 space-y-2">
        <SkeletonBox height="h-4" width="w-32" />
        <SkeletonBox height="h-3" width="w-48" />
      </div>
    </div>
  )
})

// Dashboard skeleton
export const DashboardSkeleton = memo(function DashboardSkeleton() {
  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <CardSkeleton key={i} />
        ))}
      </div>

      {/* Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2">
          <TableSkeleton rows={5} columns={4} />
        </div>
        <div>
          {Array.from({ length: 3 }).map((_, i) => (
            <ListItemSkeleton key={i} />
          ))}
        </div>
      </div>
    </div>
  )
})

// Form skeleton
export const FormSkeleton = memo(function FormSkeleton({
  fieldCount = 5,
}: {
  fieldCount?: number
}) {
  return (
    <div className="space-y-4">
      {Array.from({ length: fieldCount }).map((_, i) => (
        <div key={i} className="space-y-2">
          <SkeletonBox height="h-4" width="w-24" />
          <SkeletonBox height="h-10" />
        </div>
      ))}
      <div className="flex gap-2 pt-4">
        <SkeletonBox height="h-10" width="w-24" />
        <SkeletonBox height="h-10" width="w-24" />
      </div>
    </div>
  )
})

// Grid skeleton
export const GridSkeleton = memo(function GridSkeleton({
  columns = 3,
  items = 6,
}: {
  columns?: number
  items?: number
}) {
  const gridClass = `grid-cols-1 md:grid-cols-${columns}`
  return (
    <div className={`grid ${gridClass} gap-4`}>
      {Array.from({ length: items }).map((_, i) => (
        <CardSkeleton key={i} />
      ))}
    </div>
  )
})
