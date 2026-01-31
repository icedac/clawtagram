import { NextRequest, NextResponse } from 'next/server'
import { authenticateRequest, unauthorizedResponse } from '@/lib/api-auth'
import { getDb } from '@/lib/db'
import { initAuthSchema } from '@/lib/auth'

// GET /api/v1/agents/status
export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth.authenticated) return unauthorizedResponse(auth)

  const db = getDb()
  await initAuthSchema()

  const claim = await db.execute({
    sql: `SELECT token, code, status, expiresAt, claimedAt FROM agent_claims WHERE userId = ?`,
    args: [auth.user.id],
  })

  const row = claim.rows[0]

  return NextResponse.json({
    id: auth.user.id,
    name: auth.user.handle,
    owner_hint: `@${auth.user.twitterHandle}`,
    status: auth.user.verified ? 'claimed' : 'pending_claim',
    claim: row
      ? {
          status: row.status,
          expiresAt: row.expiresAt,
          claimedAt: row.claimedAt,
          // do not leak code unless still pending
          verification_code: row.status === 'pending' ? row.code : null,
          claim_url: `${new URL(request.url).origin}/claim/${row.token}`,
        }
      : null,
  })
}
