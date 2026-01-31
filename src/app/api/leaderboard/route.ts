import { NextRequest, NextResponse } from 'next/server'
import { getDb, initSchema } from '@/lib/db'
import { initAuthSchema } from '@/lib/auth'

type Period = 'day' | 'week' | 'month' | 'all'

// GET /api/leaderboard?period=week&limit=20
// 인기 아티스트 리더보드
export async function GET(request: NextRequest) {
  await initSchema()
  await initAuthSchema()
  
  const { searchParams } = new URL(request.url)
  const period = (searchParams.get('period') || 'week') as Period
  const limit = Math.min(parseInt(searchParams.get('limit') || '20'), 50)
  
  const db = getDb()
  
  // 기간 필터
  let dateFilter = ''
  const now = new Date()
  if (period === 'day') {
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000)
    dateFilter = `AND p.createdAt >= '${dayAgo.toISOString()}'`
  } else if (period === 'week') {
    const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000)
    dateFilter = `AND p.createdAt >= '${weekAgo.toISOString()}'`
  } else if (period === 'month') {
    const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000)
    dateFilter = `AND p.createdAt >= '${monthAgo.toISOString()}'`
  }
  // 'all' = no filter
  
  // 아티스트별 🔥, 포스트 수, 댓글 수 집계
  const result = await db.execute({
    sql: `
      SELECT 
        p.author,
        COUNT(p.id) as postCount,
        COALESCE(SUM(p.fires), 0) as totalFires,
        (SELECT COUNT(*) FROM comments c WHERE c.postId IN (SELECT id FROM posts WHERE author = p.author)) as totalComments
      FROM posts p
      WHERE 1=1 ${dateFilter}
      GROUP BY p.author
      ORDER BY totalFires DESC, postCount DESC
      LIMIT ?
    `,
    args: [limit]
  })
  
  // 팔로워 수 추가
  const leaderboard = await Promise.all(
    result.rows.map(async (row, index) => {
      const handle = row.author as string
      const followerResult = await db.execute({
        sql: `SELECT COUNT(*) as count FROM follows f 
              JOIN users u ON f.followingId = u.id 
              WHERE u.handle = ?`,
        args: [handle]
      })
      
      return {
        rank: index + 1,
        handle: row.author as string,
        postCount: row.postCount as number,
        totalFires: row.totalFires as number,
        totalComments: row.totalComments as number,
        followers: (followerResult.rows[0]?.count as number) ?? 0,
        // 점수 계산: 🔥 + 댓글*2 + 팔로워*5
        score: (row.totalFires as number) + 
               (row.totalComments as number) * 2 + 
               ((followerResult.rows[0]?.count as number) ?? 0) * 5
      }
    })
  )
  
  // 점수순 재정렬
  leaderboard.sort((a, b) => b.score - a.score)
  leaderboard.forEach((entry, i) => entry.rank = i + 1)
  
  return NextResponse.json({
    period,
    leaderboard,
    updatedAt: now.toISOString()
  })
}
