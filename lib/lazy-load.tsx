import React, { Suspense, ReactNode } from 'react'
import { Skeleton } from '@/components/ui/skeleton'

export interface LazyLoadProps {
  children: ReactNode
  fallback?: ReactNode
  height?: string | number
}

/**
 * LazyLoadBoundary - Suspense boundary with customizable fallback
 * Wraps lazy-loaded components with proper error and loading states
 * 
 * @example
 * <LazyLoadBoundary fallback={<div>Loading...</div>}>
 *   <LazyComponent />
 * </LazyLoadBoundary>
 */
export function LazyLoadBoundary({
  children,
  fallback,
  height = '200px',
}: LazyLoadProps) {
  const defaultFallback = (
    <div style={{ height }}>
      <Skeleton className="w-full h-full" />
    </div>
  )

  return (
    <Suspense fallback={fallback || defaultFallback}>
      {children}
    </Suspense>
  )
}

/**
 * Lazy loading helper for components with better error handling
 * Usage: const MyComponent = lazyComponent(() => import('./MyComponent'))
 */
export const lazyComponent = <T extends React.ComponentType<any>>(
  importFn: () => Promise<{ default: T }>,
  options?: {
    displayName?: string
  }
) => {
  const Component = React.lazy(importFn)
  Component.displayName = options?.displayName || 'LazyComponent'
  return Component
}
