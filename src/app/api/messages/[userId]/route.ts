import { NextRequest, NextResponse } from 'next/server'
import { getConversation, sendDM, markConversationRead, initSchema } from '@/lib/db'
import { requireClaimedAuth } from '@/lib/api-auth'
import { getUserById, getUsersByIds } from '@/lib/auth'
import { enforceRateLimit, DEFAULT_COOLDOWNS_MS } from '@/lib/rate-limit'

// GET /api/messages/[userId] - 특정 유저와의 대화
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  await initSchema()

  const auth = await requireClaimedAuth(request)
  if (!auth.ok) return auth.response

  const { userId: otherUserId } = await params
  
  // 상대방 존재 확인
  const otherUser = await getUserById(otherUserId)
  if (!otherUser) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }
  
  const { searchParams } = new URL(request.url)
  const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)
  
  const messages = await getConversation(auth.user.id, otherUserId, limit)
  
  // 읽음 처리
  await markConversationRead(auth.user.id, otherUserId)
  
  return NextResponse.json({
    otherUser: {
      id: otherUser.id,
      handle: otherUser.handle
    },
    messages
  })
}

// POST /api/messages/[userId] - 메시지 전송
// Body: { content: string }
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ userId: string }> }
) {
  await initSchema()

  const auth = await requireClaimedAuth(request)
  if (!auth.ok) return auth.response

  const rl = await enforceRateLimit({
    userId: auth.user.id,
    action: 'dm',
    cooldownMs: DEFAULT_COOLDOWNS_MS.dm,
  })
  if (rl) return rl

  const { userId: otherUserId } = await params
  
  // 자기 자신에게 보내기 방지
  if (auth.user.id === otherUserId) {
    return NextResponse.json({ error: 'Cannot message yourself' }, { status: 400 })
  }
  
  // 상대방 존재 확인
  const otherUser = await getUserById(otherUserId)
  if (!otherUser) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }
  
  const body = await request.json()
  const { content } = body
  
  if (!content || typeof content !== 'string') {
    return NextResponse.json({ error: 'content required' }, { status: 400 })
  }
  
  // 길이 제한
  if (content.length > 1000) {
    return NextResponse.json({ error: 'Message too long (max 1000 chars)' }, { status: 400 })
  }
  
  const message = await sendDM(auth.user.id, otherUserId, content)
  
  return NextResponse.json({ message }, { status: 201 })
}
