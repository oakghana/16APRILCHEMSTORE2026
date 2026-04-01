/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },

  // Image optimization for production
  images: {
    unoptimized: false,
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    remotePatterns: [
      { protocol: 'https', hostname: '**.vercel-storage.com' },
      { protocol: 'https', hostname: '**.qccgh.com' },
      { protocol: 'https', hostname: '**.blob.vercel-storage.com' },
    ],
  },

  // Compression and bundle optimization
  compress: true,
  swcMinify: true, // Use SWC for faster minification

  // Disable x-powered-by header for better security
  poweredByHeader: false,

  // Trailing slashes for better caching
  trailingSlash: false,

  // Static generation timeout
  staticPageGenerationTimeout: 120,

  // Headers for better caching and performance
  async headers() {
    return [
      {
        source: '/(.*)',
        headers: [
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff',
          },
          {
            key: 'X-Frame-Options',
            value: 'DENY',
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block',
          },
        ],
      },
      {
        source: '/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=3600, must-revalidate',
          },
        ],
      },
      {
        source: '/api/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=60, s-maxage=120, stale-while-revalidate=300',
          },
        ],
      },
      {
        source: '/_next/static/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
      {
        source: '/public/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=31536000, immutable',
          },
        ],
      },
    ]
  },

  // Redirects for better performance
  async redirects() {
    return []
  },

  // Rewrites for clean URLs
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [],
      fallback: [],
    }
  },

  // React strict mode for development
  reactStrictMode: true,

  // Webpack optimization for vendor code splitting and performance
  webpack: (config, { isServer, dev }) => {
    // Only apply splitChunks configuration if it exists and is not false
    if (config.optimization) {
      // Initialize splitChunks if needed
      if (!config.optimization.splitChunks || config.optimization.splitChunks === false) {
        config.optimization.splitChunks = { cacheGroups: {} }
      }
      
      // Safely check if cacheGroups exists
      if (typeof config.optimization.splitChunks === 'object' && config.optimization.splitChunks !== null) {
        if (!config.optimization.splitChunks.cacheGroups) {
          config.optimization.splitChunks.cacheGroups = {}
        }

        // Merge in our custom cache groups
        config.optimization.splitChunks.cacheGroups = {
          ...config.optimization.splitChunks.cacheGroups,
          
          // Separate vendor libraries
          vendor: {
            test: /node_modules/,
            chunks: 'all',
            name: 'vendor',
            reuseExistingChunk: true,
            enforce: true,
            priority: 10,
          },

          // Separate React libraries
          react: {
            test: /[\\/]node_modules[\\/](react|react-dom|next)[\\/]/,
            name: 'react-vendors',
            chunks: 'all',
            priority: 20,
          },

          // Separate UI libraries
          ui: {
            test: /[\\/]node_modules[\\/](@radix-ui|lucide-react|sonner)[\\/]/,
            name: 'ui-vendors',
            chunks: 'all',
            priority: 15,
          },

          // Common code shared between pages
          common: {
            minChunks: 2,
            priority: 5,
            reuseExistingChunk: true,
            name: 'common',
          },
        }
      }

      // Additional webpack optimizations
      if (!dev) {
        config.optimization.minimize = true
      }
    }

    return config
  },

  // Enable experimental features for better performance
  experimental: {
    // Optimize package imports
    optimizePackageImports: [
      'lucide-react',
      '@radix-ui/react-icons',
      'date-fns',
    ],
    // Enable better tree shaking
    optimizeUnusedCss: true,
  },

  // Production source maps (disabled for faster builds)
  productionBrowserSourceMaps: false,
}

export default nextConfig
