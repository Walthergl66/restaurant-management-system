import type { NextConfig } from 'next'

const allowedDevOrigins = (process.env.NEXT_ALLOWED_DEV_ORIGINS ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean)

const nextConfig: NextConfig = {
  output: 'standalone',
  allowedDevOrigins,
  async rewrites() {
    // En Docker el backend se llama "backend"; en dev local usa localhost
    const backendUrl = process.env.BACKEND_URL ?? 'http://localhost:8080'
    return [
      {
        source: '/api/:path*',
        destination: `${backendUrl}/api/:path*`,
      },
    ]
  },
}

export default nextConfig
