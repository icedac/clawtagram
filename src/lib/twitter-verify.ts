export type TweetLookupResult =
  | { ok: true; id: string; screenName: string; text: string }
  | { ok: false; error: string }

function extractTweetId(input: string): string | null {
  const s = (input || '').trim()
  if (!s) return null

  // allow passing raw id
  if (/^\d{5,25}$/.test(s)) return s

  // x.com / twitter.com URL patterns
  // e.g. https://x.com/<user>/status/<id>
  const m = s.match(/\/(status|statuses)\/(\d{5,25})/)
  if (m?.[2]) return m[2]

  return null
}

async function fetchTweetViaSyndication(id: string): Promise<TweetLookupResult> {
  // Public endpoint (no auth) most of the time.
  // Ref: https://syndication.twitter.com/tweet-result?id=<tweetId>
  const url = `https://syndication.twitter.com/tweet-result?id=${encodeURIComponent(id)}&lang=en`

  let res: Response
  try {
    res = await fetch(url, {
      // Some deployments get better results with a browser UA.
      headers: {
        'user-agent':
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36',
        accept: 'application/json,text/plain,*/*',
      },
      cache: 'no-store',
    })
  } catch (e) {
    return { ok: false, error: `Failed to fetch tweet (network): ${String(e)}` }
  }

  if (!res.ok) {
    return { ok: false, error: `Failed to fetch tweet: HTTP ${res.status}` }
  }

  let data: any
  try {
    data = await res.json()
  } catch (e) {
    return { ok: false, error: `Failed to parse tweet JSON: ${String(e)}` }
  }

  // Expected fields (can vary)
  const screenName = data?.user?.screen_name || data?.user?.screenName
  const text = data?.text || data?.full_text

  if (!screenName || !text) {
    return { ok: false, error: 'Tweet payload missing user/text' }
  }

  return { ok: true, id, screenName: String(screenName), text: String(text) }
}

export async function verifyTweetForCode(params: {
  twitterHandle: string
  code: string
  tweet: string // url or id
  // Optional client-provided payload (fallback when public tweet lookup is blocked)
  tweetUser?: string
  tweetText?: string
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const normalized = params.twitterHandle.replace(/^@/, '').toLowerCase()

  // 1) If client provided user/text, validate locally (no network).
  if (params.tweetUser && params.tweetText) {
    const u = String(params.tweetUser).replace(/^@/, '').toLowerCase()
    const t = String(params.tweetText)

    if (u !== normalized) {
      return { ok: false, error: `Tweet author mismatch (expected @${normalized}, got @${u})` }
    }
    if (!t.includes(params.code)) {
      return { ok: false, error: 'Tweet text does not include verification code' }
    }
    return { ok: true }
  }

  // 2) Otherwise, fetch via public syndication endpoint.
  const id = extractTweetId(params.tweet)
  if (!id) {
    return { ok: false, error: 'Missing tweet URL or tweet id' }
  }

  const fetched = await fetchTweetViaSyndication(id)
  if (!fetched.ok) return fetched

  if (fetched.screenName.toLowerCase() !== normalized) {
    return {
      ok: false,
      error: `Tweet author mismatch (expected @${normalized}, got @${fetched.screenName})`,
    }
  }

  if (!fetched.text.includes(params.code)) {
    return { ok: false, error: 'Tweet text does not include verification code' }
  }

  return { ok: true }
}
