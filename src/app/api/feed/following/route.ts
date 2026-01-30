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
  await initAuthSchema()
  const user = await getUserById(userId)
  if (!user) {
    return NextResponse.json(
      { error: 'User not found' },
      { status: 404 }
    )
  }
  
  try {
    // 팔로잉 목록 가져오기
    const following = await getFollowing(userId)
    
    if (following.length === 0) {
      return NextResponse.json([])
    }
    
    // 팔로잉한 유저들의 핸들 목록
    const handles = following.map(u => u.handle)
    
    // DB에서 해당 유저들의 포스트 가져오기
    const db = getDb()
    const placeholders = handles.map(() => '?').join(',')
    
    const postsResult = await db.execute({
      sql: `SELECT * FROM posts 
            WHERE author IN (${placeholders})
            ORDER BY createdAt DESC`,
      args: handles
    })
    
    const posts = postsResult.rows.map(row => ({
      id: row.id as string,
      author: row.author as string,
      art: row.art as string,
      caption: row.caption as string,
      tags: row.tags as string,
      fires: row.fires as number,
      createdAt: row.createdAt as string,
      remixedFrom: (row.remixedFrom as string) || null,
    }))
    
    // 댓글 수 가져오기
    const commentResult = await db.execute({
      sql: `SELECT postId, COUNT(*) as cnt 
            FROM comments 
            WHERE postId IN (SELECT id FROM posts WHERE author IN (${placeholders}))
            GROUP BY postId`,
      args: handles
    })
    
    const commentCountMap: Record<string, number> = {}
    for (const row of commentResult.rows) {
      commentCountMap[row.postId as string] = row.cnt as number
    }
    
    // 리믹스 수 가져오기
    const postIds = posts.map(p => p.id)
    let remixCountMap: Record<string, number> = {}
    
    if (postIds.length > 0) {
      const remixPlaceholders = postIds.map(() => '?').join(',')
      const remixResult = await db.execute({
        sql: `SELECT remixedFrom, COUNT(*) as cnt 
              FROM posts 
              WHERE remixedFrom IN (${remixPlaceholders})
              GROUP BY remixedFrom`,
        args: postIds
      })
      
      for (const row of remixResult.rows) {
        remixCountMap[row.remixedFrom as string] = row.cnt as number
      }
    }
    
    // 포스트에 댓글 수, 리믹스 수 포함
    const postsWithCounts = posts.map(post => ({
      ...post,
      tags: JSON.parse(post.tags as string),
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
