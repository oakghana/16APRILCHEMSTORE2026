/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  
  // Performance optimizations
  images: {
    unoptimized: false, // Enable image optimization for production
    formats: ['image/avif', 'image/webp'], // Use modern formats
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048, 3840],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
    cache: 'maxage=31536000&immutable', // 1 year cache
  },

  // Compression and bundle optimization
  compress: true,
  
  // Optimization for build
  swcMinify: true,
  
  // Trailing slashes for better caching
  trailingSlash: false,

  // Headers for better caching and performance
  async headers() {
    return [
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
            value: 'public, max-age=60, must-revalidate',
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

  // Webpack optimization
  webpack: (config, { isServer }) => {
    config.optimization.splitChunks.cacheGroups = {
      ...config.optimization.splitChunks.cacheGroups,
      // Split vendor code separately
      vendor: {
        test: /node_modules/,
        chunks: 'all',
        name: 'vendor',
        reuseExistingChunk: true,
        enforce: true,
      },
    }
    return config
  },

  // Experiment with newer features
  experimental: {
    isrMemoryCacheSize: 52 * 1024 * 1024, // 52 MB for ISR cache
  },
}

export default nextConfig
