import type { MetadataRoute } from 'next'
import { origin, publicPaths } from './(public)/discovery'

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: '*',
      allow: [
        ...publicPaths.map(path => path + '$'),
        '/_next/static/',
        '/clawtagram.png$',
        '/icon.svg$',
        '/icon-192.png$',
        '/icon-512.png$',
        '/manifest.json$',
        '/sitemap.xml$',
      ],
      disallow: '/',
    },
    sitemap: origin + '/sitemap.xml',
  }
}
