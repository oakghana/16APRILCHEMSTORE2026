/**
 * Performance Optimization Best Practices Guide
 * This module provides utilities and patterns for optimizing React performance
 */

import { memo, useCallback, useMemo } from 'react'

/**
 * Component memoization wrapper
 * Prevents re-renders when props haven't changed
 */
export function withMemo<P extends object>(
  Component: React.ComponentType<P>,
  name?: string
): React.MemoExoticComponent<React.ComponentType<P>> {
  const memoized = memo(Component)
  if (name) {
    memoized.displayName = name
  }
  return memoized
}

/**
 * Hook for memoized callbacks
 * Prevents recreating functions on every render
 */
export function useMemoCallback<T extends (...args: any[]) => any>(
  callback: T,
  deps: React.DependencyList
): T {
  return useCallback(callback, deps) as T
}

/**
 * Hook for memoized values
 * Prevents recreating objects/arrays on every render
 */
export function useMemoValue<T>(value: T, deps: React.DependencyList): T {
  return useMemo(() => value, deps)
}

/**
 * Debounced state management for frequently changing values
 * Reduces re-renders and API calls
 */
export function useDebouncedValue<T>(value: T, delay: number = 500) {
  const [debouncedValue, setDebouncedValue] = React.useState(value)

  React.useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value)
    }, delay)

    return () => clearTimeout(handler)
  }, [value, delay])

  return debouncedValue
}

/**
 * Performance monitoring utility
 * Track component render times and identify bottlenecks
 */
export function usePerformanceMonitor(componentName: string) {
  const renderStartRef = React.useRef(performance.now())

  React.useEffect(() => {
    const renderEnd = performance.now()
    const renderTime = renderEnd - renderStartRef.current

    if (renderTime > 16) {
      // Longer than one frame (60fps)
      console.warn(`[Performance] ${componentName} took ${renderTime.toFixed(2)}ms to render`)
    }
  })
}

/**
 * Lazy load components for code splitting
 */
export function createLazyComponent<P extends object>(
  importFn: () => Promise<{ default: React.ComponentType<P> }>,
  loadingComponent?: React.ComponentType
) {
  return React.lazy(importFn)
}

/**
 * Optimization patterns for common scenarios
 */
export const optimizationPatterns = {
  /**
   * Prevent prop drilling with composition
   */
  useComposition: () => {
    // Use context instead of passing props through multiple levels
    // Example: useTheme, useAuth, useLocalization
  },

  /**
   * Split components into smaller, memoized pieces
   */
  useComponentSplitting: () => {
    // Break large components into smaller, independently memoizable pieces
  },

  /**
   * Use SWR for data fetching with built-in caching
   */
  useDataFetching: () => {
    // Use SWR with proper cache strategies
    // Prevents unnecessary API calls and re-renders
  },

  /**
   * Virtualize long lists
   */
  useVirtualization: () => {
    // Use react-window or similar for large lists
    // Only render visible items
  },

  /**
   * Code split at route level
   */
  useRouteSplitting: () => {
    // Use dynamic imports with Next.js for automatic code splitting
  },
}

/**
 * Web Vitals monitoring
 */
export function initializeWebVitalsMonitoring() {
  if (typeof window !== 'undefined') {
    try {
      import('web-vitals').then(({ getCLS, getFID, getFCP, getLCP, getTTFB }) => {
        getCLS((metric) => {
          console.log(`CLS: ${metric.value}`)
        })
        getFID((metric) => {
          console.log(`FID: ${metric.value}`)
        })
        getFCP((metric) => {
          console.log(`FCP: ${metric.value}`)
        })
        getLCP((metric) => {
          console.log(`LCP: ${metric.value}`)
        })
        getTTFB((metric) => {
          console.log(`TTFB: ${metric.value}`)
        })
      })
    } catch (e) {
      console.log('Web Vitals not available')
    }
  }
}

export default optimizationPatterns
