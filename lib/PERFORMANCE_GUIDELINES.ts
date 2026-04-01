/**
 * Performance Optimization Guidelines for CHEMSTORE
 * Best practices for React components, hooks, and utilities
 */

/**
 * PRINCIPLE 1: Memoization
 * 
 * Use React.memo for:
 * - Components that receive prop objects/arrays that don't change frequently
 * - Child components in lists that render independently
 * - Components with expensive render logic
 * - NOT: Components with callbacks or inline object props (creates new refs)
 * 
 * Example:
 * ```tsx
 * export const MyComponent = memo(function MyComponent({ data }) {
 *   return <div>{data.name}</div>
 * })
 * ```
 */

/**
 * PRINCIPLE 2: useCallback
 * 
 * Use useCallback for:
 * - Event handlers passed as props to memoized children
 * - Functions used in dependency arrays
 * - Callbacks with expensive operations
 * - NOT: Simple one-line functions
 * 
 * Example:
 * ```tsx
 * const handleClick = useCallback(() => {
 *   doExpensiveOperation()
 * }, [dependencyA, dependencyB])
 * ```
 */

/**
 * PRINCIPLE 3: useMemo
 * 
 * Use useMemo for:
 * - Expensive calculations (sorting, filtering large arrays)
 * - Creating stable object/array references
 * - Transformed data that's passed to memoized children
 * - NOT: Simple string concatenation or property access
 * 
 * Example:
 * ```tsx
 * const sortedData = useMemo(() => {
 *   return [...data].sort((a, b) => a.name.localeCompare(b.name))
 * }, [data])
 * ```
 */

/**
 * PRINCIPLE 4: Code Splitting
 * 
 * Use dynamic imports for:
 * - Route-based components
 * - Modal/dialog content
 * - Heavy feature components loaded on-demand
 * - Admin/analytics sections
 * 
 * Example:
 * ```tsx
 * const HeavyComponent = dynamic(() => import('./HeavyComponent'), {
 *   loading: () => <LoadingSkeleton />,
 *   ssr: false
 * })
 * ```
 */

/**
 * PRINCIPLE 5: Hook Patterns
 * 
 * Use custom hooks for:
 * - Reusable stateful logic (useLoading, usePagination, useSearch)
 * - Complex state management patterns
 * - Data fetching with caching (SWR recommended)
 * - Form state management
 */

/**
 * PRINCIPLE 6: List Virtualization
 * 
 * Use virtualization for:
 * - Lists with 100+ items
 * - Tables with 1000+ rows
 * - Infinite scroll lists
 * Tools: @tanstack/react-virtual, windowed-virtualized-lists
 */

/**
 * PRINCIPLE 7: Image Optimization
 * 
 * Use next/image for:
 * - All product/user images
 * - Dynamic images from URLs
 * - Responsive image delivery
 */

/**
 * PRINCIPLE 8: Bundle Analysis
 * 
 * Check bundle size:
 * ```bash
 * npm run build
 * npx bundle-analyzer .next/static/chunks
 * ```
 * 
 * Common bloat sources:
 * - Unused dependencies
 * - Large date libraries (use date-fns instead of moment)
 * - Duplicate utilities
 * - Heavy charting libraries
 */

/**
 * QUICK CHECKLIST for optimizing a component:
 * 
 * [ ] Extract child components and memoize them
 * [ ] Use useCallback for event handlers
 * [ ] Use useMemo for expensive calculations
 * [ ] Lazy load with dynamic() if heavy
 * [ ] Check prop drilling (pass directly instead)
 * [ ] Use useLoading/usePagination for async
 * [ ] Avoid inline objects/arrays in props
 * [ ] Use stable key prop in lists
 * [ ] Profile with React DevTools Profiler
 * [ ] Check bundle size after changes
 */

export {}
