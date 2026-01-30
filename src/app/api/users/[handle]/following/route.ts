import { NextResponse } from 'next/server'
import { getUser, getFollowing } from '@/lib/auth'

// GET /api/users/[handle]/following - 팔로잉 목록
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ handle: string }> }
) {
  const { handle } = await params
  
  const user = await getUser(handle)
  if (!user) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }
  
  const following = await getFollowing(user.id)
  
  return NextResponse.json(
    following.map(f => ({
      id: f.id,
      handle: f.handle,
      twitterHandle: f.twitterHandle,
      verified: f.verified
    }))
  )
}
