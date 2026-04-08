// Fixed: Removed broken webpack cacheGroups config - 2026-04-01
/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    optimizePackageImports: [],
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: false,
    formats: ['image/avif', 'image/webp'],
    remotePatterns: [
      { protocol: 'https', hostname: '**.vercel-storage.com' },
      { protocol: 'https', hostname: '**.qccgh.com' },
      { protocol: 'https', hostname: '**.blob.vercel-storage.com' },
    ],
  },
  compress: true,
  poweredByHeader: false,
  trailingSlash: false,
  reactStrictMode: true,
  webpack: (config, { dev }) => {
    // Prevent intermittent ENOENT errors from webpack's persistent filesystem cache on Windows.
    if (dev) {
      config.cache = false
    }
    return config
  },
}

export default nextConfig
