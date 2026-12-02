import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  devIndicators: false,
  async rewrites() {
    const ready = process.env.BANTUSIAP_MARKETPLACE_ENABLED === 'true' &&
      Boolean(process.env.DATABASE_URL && process.env.SUPABASE_URL &&
        process.env.SUPABASE_PUBLISHABLE_KEY && process.env.GOOGLE_AUTH_ENABLED === 'true');
    return { beforeFiles: ready ? [] : [{source: '/', destination: '/ruang.html'}], afterFiles: [], fallback: [] };
  },
  async headers() {
    return [
      {
        source: '/sw.js',
        headers: [
          {
            key: 'Cache-Control',
            value: 'no-cache, no-store, must-revalidate',
          },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
      {
        source: '/manifest.webmanifest',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
        ],
      },
    ];
  },
};

export default nextConfig;
