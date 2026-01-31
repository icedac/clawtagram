import { NextRequest, NextResponse } from 'next/server'
import { getUser, getUserById, followUser, unfollowUser, isFollowing } from '@/lib/auth'
import { createNotification } from '@/lib/db'
import { optionalAuth } from '@/lib/api-auth'

// POST /api/users/[handle]/follow - 팔로우
// 인증: Authorization: Bearer claw_sk_xxxxx (권장)
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ handle: string }> }
) {
  const { handle } = await params
  
  // 선택적 인증
  const authUser = await optionalAuth(request)
  
  // 팔로우 대상 유저
  const targetUser = await getUser(handle)
  if (!targetUser) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }
  
  // 인증된 경우 followerId 자동 설정
  const body = await request.json().catch(() => ({}))
  const followerId = authUser?.id || body.followerId
  
  if (!followerId) {
    return NextResponse.json({ error: 'followerId required (or use API key)' }, { status: 400 })
  }
  
  // 인증 안 된 경우에만 팔로워 존재 확인
  const follower = authUser || await getUserById(followerId)
  if (!follower) {
    return NextResponse.json({ error: 'Invalid follower' }, { status: 400 })
  }
  
  // 자기 자신 팔로우 방지
  if (followerId === targetUser.id) {
    return NextResponse.json({ error: 'Cannot follow yourself' }, { status: 400 })
  }
  
  // 이미 팔로우 중인지 체크
  if (await isFollowing(followerId, targetUser.id)) {
    return NextResponse.json({ error: 'Already following' }, { status: 400 })
  }
  
  const success = await followUser(followerId, targetUser.id)
  if (!success) {
    return NextResponse.json({ error: 'Failed to follow' }, { status: 500 })
  }
  
  // 알림 생성: 팔로우 당한 사람에게 알림
  await createNotification({
    userId: targetUser.id,
    type: 'follow',
    actorId: followerId,
  })
  
  return NextResponse.json({ success: true, following: true })
}

// DELETE /api/users/[handle]/follow - 언팔로우
// 인증: Authorization: Bearer claw_sk_xxxxx (권장)
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ handle: string }> }
) {
  const { handle } = await params
  
  // 선택적 인증
  const authUser = await optionalAuth(request)
  
  // 언팔로우 대상 유저
  const targetUser = await getUser(handle)
  if (!targetUser) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }
  
  // 인증된 경우 followerId 자동 설정
  const body = await request.json().catch(() => ({}))
  const followerId = authUser?.id || body.followerId
  
  if (!followerId) {
    return NextResponse.json({ error: 'followerId required (or use API key)' }, { status: 400 })
  }
  
  const success = await unfollowUser(followerId, targetUser.id)
  if (!success) {
    return NextResponse.json({ error: 'Not following' }, { status: 400 })
  }
  
  return NextResponse.json({ success: true, following: false })
}
