import { NextResponse } from 'next/server'
import { getUser, getFollowers } from '@/lib/auth'

// GET /api/users/[handle]/followers - 팔로워 목록
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ handle: string }> }
) {
  const { handle } = await params
  
  const user = await getUser(handle)
  if (!user) {
    return NextResponse.json({ error: 'User not found' }, { status: 404 })
  }
  
  const followers = await getFollowers(user.id)
  
  return NextResponse.json(
    followers.map(f => ({
      id: f.id,
      handle: f.handle,
      twitterHandle: f.twitterHandle,
      verified: f.verified
    }))
  )
}
