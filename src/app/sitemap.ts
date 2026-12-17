import type { MetadataRoute } from 'next'
import { origin, publicPaths } from './(public)/discovery'

export default function sitemap(): MetadataRoute.Sitemap {
  return publicPaths.map(path => ({ url: origin + path }))
}
