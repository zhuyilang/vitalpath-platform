import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  reactStrictMode: true,
  async rewrites() {
    const internalApi = process.env.INTERNAL_API_URL?.replace(/\/$/, '');
    if (!internalApi) return [];
    return [
      {
        source: '/api/:path*',
        destination: `${internalApi}/api/:path*`,
      },
      {
        source: '/pay',
        destination: `${internalApi}/pay`,
      },
    ];
  },
};

export default nextConfig;
