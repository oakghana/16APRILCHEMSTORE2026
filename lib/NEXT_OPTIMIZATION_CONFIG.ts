/**
 * Next.js Optimization Configuration
 * This file contains performance-critical Next.js configurations
 */

export const nextOptimizationConfig = {
  // Enable SWR caching with Vercel Distributed Cache
  swrConfig: {
    revalidateOnFocus: false,
    dedupingInterval: 60000, // 1 minute
    focusThrottleInterval: 300000, // 5 minutes
  },

  // Image optimization settings
  imageConfig: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**.vercel-storage.com',
      },
      {
        protocol: 'https',
        hostname: '**.qccgh.com',
      },
    ],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    formats: ['image/webp', 'image/avif'],
  },

  // Route prefetching strategy
  routePrefetching: {
    // Prefetch critical routes on interaction
    critical: ['/dashboard', '/inventory', '/approvals'],
    // Lazy prefetch secondary routes
    secondary: ['/requisitions', '/transfers', '/audit-trail'],
  },

  // Compression settings
  compress: true,
  poweredByHeader: false,

  // Bundle analysis (development only)
  bundleAnalyzer: {
    enabled: process.env.ANALYZE === 'true',
    openAnalyzer: true,
  },

  // Memory optimization
  staticPageGenerationTimeout: 60,
  swcMinify: true,
}

/**
 * Performance metrics to monitor:
 * 
 * Core Web Vitals:
 * - LCP (Largest Contentful Paint): < 2.5s
 * - FID (First Input Delay): < 100ms  
 * - CLS (Cumulative Layout Shift): < 0.1
 * - FCP (First Contentful Paint): < 1.8s
 * 
 * Custom metrics:
 * - Time to Interactive (TTI): < 3.5s
 * - Total Blocking Time (TBT): < 300ms
 */

export const performanceMetrics = {
  lcp: 2500,
  fid: 100,
  cls: 0.1,
  fcp: 1800,
  tti: 3500,
  tbt: 300,
}

export {}
