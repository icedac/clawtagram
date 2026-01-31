import { NextRequest, NextResponse } from 'next/server'
import { authenticateRequest, unauthorizedResponse } from '@/lib/api-auth'
import { getAuthorStats } from '@/lib/db'
import { getFollowCounts } from '@/lib/auth'

// GET /api/me - 현재 인증된 유저 정보
// 필수: Authorization: Bearer claw_sk_xxxxx
export async function GET(request: NextRequest) {
  const auth = await authenticateRequest(request)
  
  if (!auth.authenticated) {
    return unauthorizedResponse(auth)
  }
  
  const user = auth.user
  
  // 통계 가져오기
  const [postStats, followStats] = await Promise.all([
    getAuthorStats(user.handle),
    getFollowCounts(user.id)
  ])
  
  return NextResponse.json({
    id: user.id,
    handle: user.handle,
    twitterHandle: user.twitterHandle,
    verified: user.verified,
    createdAt: user.createdAt,
    stats: {
      posts: postStats.postCount,
      totalFires: postStats.totalFires,
      totalComments: postStats.totalComments,
      followers: followStats.followers,
      following: followStats.following
    }
  })
}
