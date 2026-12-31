import type { NextConfig } from "next";

import { OLD_HOSTS, SITE_HOME_PATH, SITE_HOME_URL, SITE_URL } from './src/lib/site';

const isExport = process.env.NEXT_EXPORT === 'true';

// 仮の住所のまま本番に出すと、今のサイトが存在しない住所へ転送されてしまうため、ビルドを止める
if (process.env.VERCEL_ENV === 'production' && SITE_URL.endsWith('.example')) {
  throw new Error('src/lib/site.ts の SITE_URL が仮の値のままです。新しいドメインに書き換えてから公開してください。');
}

// 当日は false（307）で 22 ページを確かめ、問題がなければ true（308）にする。
// 308 はブラウザに記憶され、間違えたときに直しにくい。
const REDIRECT_IS_PERMANENT = false;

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

  // 新しいドメインでのトップの住所。中身は今のトップと同じ
  async rewrites() {
    return [{ source: SITE_HOME_PATH, destination: '/' }];
  },

  // 古いドメインに来た人を、新しいドメインの同じページへ送る。トップだけは住所が変わる
  async redirects() {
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
