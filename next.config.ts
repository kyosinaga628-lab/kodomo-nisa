import type { NextConfig } from "next";

import { HAS_MOVED, MOVED_HOME_PATH, OLD_HOSTS, SITE_HOME_URL, SITE_URL } from './src/lib/site';

const isExport = process.env.NEXT_EXPORT === 'true';

// 2027-01-01 に 307 で 22 ページが届くのを確かめ、恒久の転送（308）に切り替えた。
// 308 はブラウザに記憶されるので、行き先を変えるときは注意する。
const REDIRECT_IS_PERMANENT = true;

// 確認用の公開では、ブランチの住所（…-git-…vercel.app）を古いドメインに見立てて転送を試せる。
// ページそのものは、公開ごとの住所で見る。
const redirectHosts = [
  ...OLD_HOSTS,
  ...(process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_BRANCH_URL ? [process.env.VERCEL_BRANCH_URL] : []),
];

const nextConfig: NextConfig = {
  // Performance optimizations
  output: isExport ? "export" : undefined,
  compress: true,

  // Image optimization
  images: {
    unoptimized: isExport,
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200, 1920, 2048],
    imageSizes: [16, 32, 48, 64, 96, 128, 256, 384],
  },

  // Security headers
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          {
            key: 'X-DNS-Prefetch-Control',
            value: 'on'
          },
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload'
          },
          {
            key: 'X-Content-Type-Options',
            value: 'nosniff'
          },
          {
            key: 'X-Frame-Options',
            value: 'SAMEORIGIN'
          },
          {
            key: 'X-XSS-Protection',
            value: '1; mode=block'
          },
          {
            key: 'Referrer-Policy',
            value: 'origin-when-cross-origin'
          },
          {
            key: 'Permissions-Policy',
            value: 'camera=(), microphone=(), geolocation=()'
          },
        ],
      },
    ];
  },

  // Optimized imports
  experimental: {
    optimizePackageImports: ['framer-motion', 'lucide-react'],
  },

  // 新しいドメインでのトップの住所。中身は今のトップと同じで、移す前から開ける
  async rewrites() {
    return [{ source: MOVED_HOME_PATH, destination: '/' }];
  },

  // 古いドメインに来た人を、新しいドメインの同じページへ送る。トップだけは住所が変わる
  async redirects() {
    if (!HAS_MOVED) return [];
    return redirectHosts.flatMap((host) => {
      const has = [{ type: 'host' as const, value: host }];
      return [
        { source: '/', has, destination: SITE_HOME_URL, permanent: REDIRECT_IS_PERMANENT },
        { source: '/:path*', has, destination: `${SITE_URL}/:path*`, permanent: REDIRECT_IS_PERMANENT },
      ];
    });
  },
};

export default nextConfig;
