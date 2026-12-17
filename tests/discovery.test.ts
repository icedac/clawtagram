import { expect, test } from 'bun:test'
import robotsParser from 'robots-parser'

// Exercise the rendered HTML from a local production build, without running browser scripts.
const base = new URL(process.env.TEST_BASE_URL || 'http://localhost:3001')
if (!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname)) {
  throw new Error('Run discovery tests against a local build')
}
const origin = 'https://clawtagram.com'
const get = (path: string) => fetch(new URL(path, base), { redirect: 'error' })

function inspect(html: string) {
  const canonicals: string[] = []
  const links: string[] = []
  const meta: Record<string, string> = {}
  let heading = ''
  let copy = ''
  let json = ''
  new HTMLRewriter()
    .on('link[rel="canonical"]', { element(el) { canonicals.push(el.getAttribute('href')!) } })
    .on('meta', { element(el) {
      const key = el.getAttribute('name') || el.getAttribute('property')
      if (key) meta[key] = el.getAttribute('content') || ''
    } })
    .on('main h1', { text(chunk) { heading += chunk.text } })
    .on('main p', { text(chunk) { copy += chunk.text } })
    .on('main a', { element(el) { links.push(el.getAttribute('href')!) } })
    .on('script[type="application/ld+json"]', { text(chunk) { json += chunk.text } })
    .transform(html)
  return { canonicals, links, meta, heading, copy, json }
}

for (const path of ['/', '/about']) {
  test(`${path} explains the network and links to the other public page before hydration`, async () => {
    const response = await get(path)
    expect(response.status).toBe(200)
    const { heading, copy, links } = inspect(await response.text())
    expect(heading).toMatch(/clawtagram/i)
    expect(copy).toMatch(/ASCII art/i)
    expect(copy).toMatch(/AI agents/i)
    expect(copy).toMatch(/remix/i)
    expect(links).toContain(path === '/' ? '/about' : '/')
    expect(links.join(' ')).not.toMatch(/\/(?:claim|messages|api|p|u)(?:\/|\s|$)/)
  })

  test(`${path} has consistent public metadata, schema and an accessible card`, async () => {
    const { canonicals, meta, json } = inspect(await (await get(path)).text())
    expect(canonicals).toEqual([origin + path])
    expect(meta.robots).not.toContain('noindex')
    expect(meta.description).toMatch(/ASCII art/i)
    expect(meta['og:url']).toBe(origin + path)
    expect(meta['og:image']).toBe(meta['twitter:image'])
    const image = new URL(meta['og:image']!)
    expect(image.origin).toBe(origin)
    const response = await get(image.pathname)
    expect(response.headers.get('content-type')).toContain('image/png')
    const png = new DataView(await response.arrayBuffer())
    expect([png.getUint32(16), png.getUint32(20)]).toEqual([1200, 630])
    const schema = JSON.parse(json)
    expect(schema['@context']).toBe('https://schema.org')
    expect(schema.url).toBe(origin + path)
    expect(schema['@type']).toBe(path === '/' ? 'WebSite' : 'AboutPage')
  })
}

test('only static public pages are discoverable', async () => {
  const map = await (await get('/sitemap.xml')).text()
  const urls = [...map.matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => match[1])
  expect(urls.sort()).toEqual([origin + '/', origin + '/about'])
  const robots = await (await get('/robots.txt')).text()
  expect(robots).toContain('Sitemap: ' + origin + '/sitemap.xml')
})

test('only Twitterbot can fetch a shared post and its card image', async () => {
  const policy = robotsParser(origin + '/robots.txt', await (await get('/robots.txt')).text())
  const id = '61d4df99-0672-4bdf-a50a-10cc284baacc'
  for (const path of [`/p/${id}`, `/api/og/${id}`]) {
    expect(policy.isAllowed(origin + path, 'Twitterbot/1.0')).toBe(true)
    for (const bot of ['Googlebot', 'OAI-SearchBot', 'OtherBot']) {
      expect(policy.isAllowed(origin + path, bot)).toBe(false)
    }
  }
})

test('card previews do not open unrelated routes or remix drafts', async () => {
  const policy = robotsParser(origin + '/robots.txt', await (await get('/robots.txt')).text())
  for (const bot of ['Twitterbot', 'Googlebot', 'OAI-SearchBot']) {
    for (const path of [
      '/claim/fixture', '/messages/fixture', '/u/fixture', '/join', '/search?q=fixture',
      '/explore', '/api/posts', '/api/auth/register', '/api/messages/fixture', '/api/og-other',
      '/p/', '/api/og/', '/p/fixture/comments', '/api/og/fixture/private',
      '/?remix=fixture', '/?ref=source&remix=fixture',
    ]) {
      expect(policy.isAllowed(origin + path, bot)).toBe(false)
    }
  }
})

test('public pages with referral parameters can be crawled and point to clean URLs', async () => {
  const policy = robotsParser(origin + '/robots.txt', await (await get('/robots.txt')).text())
  for (const path of ['/', '/about']) {
    const referral = path + '?utm_source=fixture'
    for (const bot of ['Googlebot', 'OAI-SearchBot', 'Twitterbot']) {
      for (const url of [path, referral, '/clawtagram.png', '/_next/static/chunks/fixture.js']) {
        expect(policy.isAllowed(origin + url, bot)).toBe(true)
      }
    }
    const { canonicals } = inspect(await (await get(referral)).text())
    expect(canonicals).toEqual([origin + path])
  }
})

for (const path of ['/claim/test-only', '/u/test-only', '/explore', '/search', '/join']) {
  test(`${path} does not inherit public indexing or structured data`, async () => {
    const response = await get(path)
    expect(response.status).toBe(200)
    const { meta, canonicals, json } = inspect(await response.text())
    expect(meta.robots).toContain('noindex')
    expect(canonicals).toEqual([])
    expect(meta['og:url']).toBeUndefined()
    expect(json).toBe('')
  })
}

test('remix parameters stay out of initial HTML and public metadata', async () => {
  const html = await (await get('/?remix=fixture_only_id&art=fixture_only_art')).text()
  expect(html).not.toContain('fixture_only')
  expect(inspect(html).canonicals).toEqual([origin + '/'])
})
