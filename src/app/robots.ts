import type { MetadataRoute } from 'next'
import { origin, publicPaths } from './(public)/discovery'

export default function robots(): MetadataRoute.Robots {
  const allow = [
    ...publicPaths.flatMap(path => [path + '$', path + '?']),
    '/_next/static/',
    '/clawtagram.png$',
    '/icon.svg$',
    '/icon-192.png$',
    '/icon-512.png$',
    '/manifest.json$',
    '/sitemap.xml$',
  ]
  const disallow = ['/', '/?*remix=']
  const cards = ['/p/', '/api/og/']

  return {
    rules: [
      // A named crawler group replaces the wildcard group. Keep its defaults
      // and permit just the one-segment post and image routes used by Share.
      {
        userAgent: 'Twitterbot',
        allow: [...allow, ...cards],
        disallow: [
          ...disallow,
          ...cards.flatMap(prefix => [prefix + '$', prefix + '?', prefix + '*/']),
        ],
      },
      { userAgent: '*', allow, disallow },
    ],
    sitemap: origin + '/sitemap.xml',
  }
}
