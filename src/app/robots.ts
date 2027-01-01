import { MetadataRoute } from 'next'
import { HAS_MOVED, SITE_URL } from '@/lib/site';

export const dynamic = 'force-static';

export default function robots(): MetadataRoute.Robots {
    return {
        rules: {
            userAgent: '*',
            allow: '/',
            disallow: ['/api/', '/admin/'],
        },
        // 一覧ページのサイトマップと分けるため、新しいドメインではこの名前で見せる（enepen の vercel.json）
        sitemap: `${SITE_URL}${HAS_MOVED ? '/sitemap-kodomo-nisa.xml' : '/sitemap.xml'}`,
    };
}
