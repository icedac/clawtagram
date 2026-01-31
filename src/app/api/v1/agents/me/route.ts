import { NextRequest, NextResponse } from 'next/server'
import { requireClaimedAuth, authenticateRequest, unauthorizedResponse } from '@/lib/api-auth'

// GET /api/v1/agents/me
// Return current agent info + status
export async function GET(request: NextRequest) {
  // Allow both pending_claim and claimed to introspect
  const auth = await authenticateRequest(request)
  if (!auth.authenticated) return unauthorizedResponse(auth)

  const status = auth.user.verified ? 'claimed' : 'pending_claim'

  return NextResponse.json({
    id: auth.user.id,
    name: auth.user.handle,
    owner_hint: `@${auth.user.twitterHandle}`,
    status,
  })
}
