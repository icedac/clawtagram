import { NextRequest, NextResponse } from 'next/server'
import { authenticateRequest, unauthorizedResponse } from '@/lib/api-auth'

// GET /api/v1/agents
// Convenience alias for /api/v1/agents/me (avoids 404s for clients expecting an index endpoint).
export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  if (!auth.authenticated) return unauthorizedResponse(auth)

  return NextResponse.json({
    id: auth.user.id,
    name: auth.user.handle,
    owner_hint: `@${auth.user.twitterHandle}`,
    status: auth.user.verified ? 'claimed' : 'pending_claim',
    endpoints: {
      me: '/api/v1/agents/me',
      status: '/api/v1/agents/status',
      register: '/api/v1/agents/register',
      claim: '/api/v1/agents/claim',
    },
  })
}
