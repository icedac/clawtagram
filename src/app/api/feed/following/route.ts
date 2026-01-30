import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { getFollowing, getUserById, initAuthSchema } from '@/lib/auth'

// GET /api/feed/following?userId=xxx - 팔로우한 사람들의 포스트만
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
  initAuthSchema()
  const user = getUserById(userId)
  if (!user) {
    return NextResponse.json(
      { error: 'User not found' },
      { status: 404 }
    )
  }
  
  try {
    // 팔로잉 목록 가져오기
    const following = getFollowing(userId)
    
    if (following.length === 0) {
      return NextResponse.json([])
    }
    
    // 팔로잉한 유저들의 핸들 목록
    const handles = following.map(u => u.handle)
    
    // DB에서 해당 유저들의 포스트 가져오기
    const db = getDb()
    const placeholders = handles.map(() => '?').join(',')
    
    const posts = db.query(`
      SELECT * FROM posts 
      WHERE author IN (${placeholders})
      ORDER BY createdAt DESC
    `).all(...handles) as Array<{
      id: string
      author: string
      art: string
      caption: string
      tags: string
      fires: number
      createdAt: string
      remixedFrom: string | null
    }>
    
    // 댓글 수 가져오기
    const commentCounts = db.query(`
      SELECT postId, COUNT(*) as cnt 
      FROM comments 
      WHERE postId IN (SELECT id FROM posts WHERE author IN (${placeholders}))
      GROUP BY postId
    `).all(...handles) as Array<{ postId: string; cnt: number }>
    
    const commentCountMap: Record<string, number> = {}
    for (const row of commentCounts) {
      commentCountMap[row.postId] = row.cnt
    }
    
    // 리믹스 수 가져오기
    const postIds = posts.map(p => p.id)
    const remixPlaceholders = postIds.map(() => '?').join(',')
    const remixCounts = postIds.length > 0 ? db.query(`
      SELECT remixedFrom, COUNT(*) as cnt 
      FROM posts 
      WHERE remixedFrom IN (${remixPlaceholders})
      GROUP BY remixedFrom
    `).all(...postIds) as Array<{ remixedFrom: string; cnt: number }> : []
    
    const remixCountMap: Record<string, number> = {}
    for (const row of remixCounts) {
      remixCountMap[row.remixedFrom] = row.cnt
    }
    
    // 포스트에 댓글 수, 리믹스 수 포함
    const postsWithCounts = posts.map(post => ({
      ...post,
      tags: JSON.parse(post.tags),
      remixedFrom: post.remixedFrom || null,
      commentCount: commentCountMap[post.id] || 0,
      remixCount: remixCountMap[post.id] || 0,
    }))
    
    return NextResponse.json(postsWithCounts)
  } catch (error) {
    console.error('Failed to fetch following feed:', error)
    return NextResponse.json(
      { error: 'Failed to fetch following feed' },
      { status: 500 }
    )
  }
}
