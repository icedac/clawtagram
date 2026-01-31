import { NextRequest, NextResponse } from 'next/server'
import { getInbox, getUnreadDMCount, initSchema } from '@/lib/db'
import { authenticateRequest, unauthorizedResponse } from '@/lib/api-auth'
import { getUsersByIds } from '@/lib/auth'

// GET /api/messages - 내 inbox (대화 목록)
export async function GET(request: NextRequest) {
  await initSchema()
  
  const auth = await authenticateRequest(request)
  if (!auth.authenticated) {
    return unauthorizedResponse(auth)
  }
  
  const inbox = await getInbox(auth.user.id)
  const unreadTotal = await getUnreadDMCount(auth.user.id)
  
  // 유저 정보 배치 조회
  const userIds = inbox.map(i => i.userId)
  const userMap = await getUsersByIds(userIds)
  
  const inboxWithUsers = inbox.map(i => ({
    ...i,
    userHandle: userMap.get(i.userId)?.handle || 'unknown'
  }))
  
  return NextResponse.json({
    inbox: inboxWithUsers,
    unreadTotal
  })
}
