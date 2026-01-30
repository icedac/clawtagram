import { NextRequest, NextResponse } from 'next/server'
import { getUnreadNotificationCount } from '@/lib/db'
import { getUserById } from '@/lib/auth'

// GET /api/notifications/unread-count?userId=xxx - 안읽은 알림 개수
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const userId = searchParams.get('userId')
  
  if (!userId) {
    return NextResponse.json(
      { error: 'userId required' },
      { status: 400 }
    )
  }
  
  // 유저 존재 확인
  const user = await getUserById(userId)
  if (!user) {
    return NextResponse.json(
      { error: 'User not found' },
      { status: 404 }
    )
  }
  
  const count = await getUnreadNotificationCount(userId)
  
  return NextResponse.json({ count })
}
