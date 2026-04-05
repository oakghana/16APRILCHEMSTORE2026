import React from 'react'

export interface SkeletonProps extends React.HTMLAttributes<HTMLDivElement> {
  /**
   * Whether to animate the skeleton
   * @default true
   */
  animate?: boolean
}

/**
 * Skeleton component for loading states
 * Displays a placeholder with optional animation
 */
export const Skeleton = React.forwardRef<HTMLDivElement, SkeletonProps>(
  ({ className, animate = true, ...props }, ref) => (
    <div
      ref={ref}
      className={`bg-gray-200 rounded-md ${
        animate ? 'animate-pulse' : ''
      } ${className || ''}`}
      {...props}
    />
  )
)
Skeleton.displayName = 'Skeleton'
