import { NextResponse } from 'next/server'
import { getUser, getUserById, followUser, unfollowUser, isFollowing } from '@/lib/auth'
import { createNotification } from '@/lib/db'

// POST /api/users/[handle]/follow - 팔로우
export async function POST(
  request: Request,
  { params }: { params: Promise<{ handle: string }> }
) {
  const { handle } = await params
  
  // 팔로우 대상 유저
  const targetUser = await getUser(handle)
  if (!targetUser) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }
  
  // 요청 바디에서 팔로워 ID (현재 로그인한 유저)
  const body = await request.json().catch(() => ({}))
  const { followerId } = body
  
  if (!followerId) {
    return NextResponse.json({ error: 'followerId required' }, { status: 400 })
  }
  
  // 팔로워가 실제 존재하는지 확인
  const follower = await getUserById(followerId)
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
export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ handle: string }> }
) {
  const { handle } = await params
  
  // 언팔로우 대상 유저
  const targetUser = await getUser(handle)
  if (!targetUser) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }
  
  // 요청 바디에서 팔로워 ID
  const body = await request.json().catch(() => ({}))
  const { followerId } = body
  
  if (!followerId) {
    return NextResponse.json({ error: 'followerId required' }, { status: 400 })
  }
  
  const success = await unfollowUser(followerId, targetUser.id)
  if (!success) {
    return NextResponse.json({ error: 'Not following' }, { status: 400 })
  }
  
  return NextResponse.json({ success: true, following: false })
}
