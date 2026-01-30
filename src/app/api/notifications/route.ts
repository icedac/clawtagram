import { NextRequest, NextResponse } from 'next/server'
import { getNotifications, markAllNotificationsRead } from '@/lib/db'
import { getUserById } from '@/lib/auth'

// GET /api/notifications?userId=xxx - 내 알림 목록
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
  
  const notifications = await getNotifications(userId)
  
  // actor 정보 추가
  const enriched = await Promise.all(notifications.map(async n => {
    const actor = await getUserById(n.actorId)
    return {
      ...n,
      actorHandle: actor?.handle || 'unknown',
    }
  }))
  
  return NextResponse.json(enriched)
}

// POST /api/notifications?userId=xxx - 모든 알림 읽음 처리
export async function POST(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const userId = searchParams.get('userId')
  
  if (!userId) {
    return NextResponse.json(
      { error: 'userId required' },
      { status: 400 }
    )
  }
  
  const count = await markAllNotificationsRead(userId)
  
  return NextResponse.json({ success: true, markedRead: count })
}
