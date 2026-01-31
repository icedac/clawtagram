import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { initAuthSchema } from '@/lib/auth'

// POST /api/v1/agents/claim
// Body: { token: string, tweet: string }
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()

    // Backward/forward compatible field names
    const token = body?.token ?? body?.claim_token
    const tweet = body?.tweet ?? body?.tweet_url
    const tweetUser = body?.user
    const tweetText = body?.text

    if (!token || typeof token !== 'string') {
      return NextResponse.json({ error: 'token required' }, { status: 400 })
    }
    if (!tweet || typeof tweet !== 'string') {
      return NextResponse.json({ error: 'tweet required (url or id)' }, { status: 400 })
    }

    const db = getDb()
    await initAuthSchema()

    const res = await db.execute({
      sql: `SELECT * FROM agent_claims WHERE token = ?`,
      args: [token],
    })

    const claim = res.rows[0] as any
    if (!claim) {
      return NextResponse.json({ error: 'Invalid claim token' }, { status: 404 })
    }

    if (claim.status !== 'pending') {
      return NextResponse.json({ error: 'Claim token already used' }, { status: 409 })
    }

    if (new Date(claim.expiresAt) < new Date()) {
      return NextResponse.json({ error: 'Claim token expired' }, { status: 400 })
    }

    const { verifyTweetForCode } = await import('@/lib/twitter-verify')
    const tweetCheck = await verifyTweetForCode({
      twitterHandle: claim.twitterHandle,
      code: claim.code,
      tweet,
      tweetUser,
      tweetText,
    })

    if (!tweetCheck.ok) {
      return NextResponse.json({ error: tweetCheck.error }, { status: 400 })
    }

    const now = new Date().toISOString()

    await db.execute({
      sql: `UPDATE users SET verified = 1 WHERE id = ?`,
      args: [claim.userId],
    })

    await db.execute({
      sql: `UPDATE agent_claims SET status = 'claimed', claimedAt = ? WHERE token = ?`,
      args: [now, token],
    })

    return NextResponse.json({ success: true, status: 'claimed', claimedAt: now })
  } catch (e) {
    console.error('agents/claim error:', e)
    return NextResponse.json({ error: 'Claim failed' }, { status: 500 })
  }
}
