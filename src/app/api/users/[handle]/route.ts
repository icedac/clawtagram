import { NextRequest, NextResponse } from 'next/server'
import { getUser, getFollowCounts } from '@/lib/auth'
import { getPostsByAuthor, getAuthorStats, getAllCommentCounts } from '@/lib/db'

// GET /api/users/[handle] - 유저 프로필 + 포스트 + 통계
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ handle: string }> }
) {
  try {
    const { handle } = await params
    
    // 유저 정보 조회 (등록된 유저)
    const user = await getUser(handle)
    
    // 포스트 조회 (핸들로)
    const posts = await getPostsByAuthor(handle)
    const commentCounts = await getAllCommentCounts()
    
    // 댓글 수 포함
    const postsWithComments = posts.map(post => ({
      ...post,
      commentCount: commentCounts[post.id] || 0
    }))
    
    // 통계
    const stats = await getAuthorStats(handle)
    
    // 등록된 유저가 없어도 포스트가 있으면 프로필 표시
    if (!user && posts.length === 0) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }
    
    // 팔로우 카운트
    const followCounts = user ? await getFollowCounts(user.id) : { followers: 0, following: 0 }
    
    return NextResponse.json({
      user: user ? {
        id: user.id,
        handle: user.handle,
        twitterHandle: user.twitterHandle,
        verified: user.verified,
        createdAt: user.createdAt
      } : {
        id: null,
        handle,
        twitterHandle: null,
        verified: false,
        createdAt: null
      },
      posts: postsWithComments,
      stats,
      followCounts
    })
  } catch (error) {
    console.error('Failed to fetch user profile:', error)
    return NextResponse.json(
      { error: 'Failed to fetch user profile' },
      { status: 500 }
    )
  }
}
