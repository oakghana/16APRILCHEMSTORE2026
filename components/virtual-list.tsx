'use client'

import React, { useCallback, useMemo, useRef, useEffect, useState } from 'react'
import { cn } from '@/lib/utils'

interface VirtualListProps<T> {
  items: T[]
  itemHeight: number
  renderItem: (item: T, index: number) => React.ReactNode
  containerHeight: number
  overscan?: number
  className?: string
  loading?: boolean
  onEndReached?: () => void
  endReachedThreshold?: number
}

/**
 * Virtual List Component
 * Efficiently renders large lists by only rendering visible items
 * Reduces DOM nodes and improves performance significantly
 */
export const VirtualList = React.forwardRef<HTMLDivElement, VirtualListProps<any>>(
  (
    {
      items,
      itemHeight,
      renderItem,
      containerHeight,
      overscan = 3,
      className,
      loading = false,
      onEndReached,
      endReachedThreshold = 0.8,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement | null>(null)
    const [scrollTop, setScrollTop] = useState(0)

    // Merge refs
    useEffect(() => {
      if (ref) {
        if (typeof ref === 'function') {
          ref(containerRef.current)
        } else {
          ref.current = containerRef.current
        }
      }
    }, [ref])

    const totalHeight = items.length * itemHeight

    // Calculate visible range
    const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan)
    const endIndex = Math.min(
      items.length,
      Math.ceil((scrollTop + containerHeight) / itemHeight) + overscan
    )

    const visibleItems = useMemo(() => {
      return items.slice(startIndex, endIndex)
    }, [items, startIndex, endIndex])

    const offsetY = startIndex * itemHeight

    // Handle scroll
    const handleScroll = useCallback(
      (e: React.UIEvent<HTMLDivElement>) => {
        const target = e.currentTarget
        setScrollTop(target.scrollTop)

        // Check if user reached end
        if (onEndReached) {
          const scrollPercentage =
            (target.scrollTop + containerHeight) / totalHeight
          if (scrollPercentage >= endReachedThreshold && !loading) {
            onEndReached()
          }
        }
      },
      [containerHeight, totalHeight, endReachedThreshold, onEndReached, loading]
    )

    return (
      <div
        ref={containerRef}
        className={cn('overflow-y-auto', className)}
        style={{ height: containerHeight }}
        onScroll={handleScroll}
      >
        <div style={{ height: totalHeight, position: 'relative' }}>
          <div
            style={{
              transform: `translateY(${offsetY}px)`,
              willChange: 'transform',
            }}
          >
            {visibleItems.map((item, idx) => (
              <div
                key={startIndex + idx}
                style={{
                  height: itemHeight,
                  backfaceVisibility: 'hidden',
                }}
              >
                {renderItem(item, startIndex + idx)}
              </div>
            ))}
          </div>
        </div>
      </div>
    )
  }
)

VirtualList.displayName = 'VirtualList'

/**
 * Hook for virtual list pagination
 */
export function useVirtualListPagination<T>(
  items: T[],
  pageSize: number = 50
) {
  const [displayCount, setDisplayCount] = useState(pageSize)

  const handleEndReached = useCallback(() => {
    setDisplayCount(prev => Math.min(prev + pageSize, items.length))
  }, [items.length, pageSize])

  const visibleItems = useMemo(() => {
    return items.slice(0, displayCount)
  }, [items, displayCount])

  return {
    visibleItems,
    displayCount,
    handleEndReached,
    hasMore: displayCount < items.length,
  }
}
