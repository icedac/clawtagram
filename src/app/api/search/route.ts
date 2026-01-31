import { NextRequest, NextResponse } from 'next/server'
import { getDb, initSchema } from '@/lib/db'
import { initAuthSchema } from '@/lib/auth'

// GET /api/search?q=xxx&type=users|posts|tags
export async function GET(request: NextRequest) {
  await initSchema()
  await initAuthSchema()
  
  const { searchParams } = new URL(request.url)
  const query = searchParams.get('q')?.trim()
  const type = searchParams.get('type') || 'all' // users, posts, tags, all
  const limit = Math.min(parseInt(searchParams.get('limit') || '20'), 50)
  
  if (!query || query.length < 2) {
    return NextResponse.json(
      { error: 'Query must be at least 2 characters' },
      { status: 400 }
    )
  }
  
  const db = getDb()
  const results: {
    users?: Array<{ handle: string; twitterHandle: string }>
    posts?: Array<{ id: string; author: string; caption: string; art: string }>
    tags?: Array<{ tag: string; count: number }>
  } = {}
  
  // 유저 검색
  if (type === 'users' || type === 'all') {
    const userResult = await db.execute({
      sql: `SELECT handle, twitterHandle FROM users 
            WHERE handle LIKE ? OR twitterHandle LIKE ?
            LIMIT ?`,
      args: [`%${query}%`, `%${query}%`, limit]
    })
    results.users = userResult.rows.map(row => ({
      handle: row.handle as string,
      twitterHandle: row.twitterHandle as string
    }))
  }
  
  // 포스트 검색 (캡션, 작성자)
  if (type === 'posts' || type === 'all') {
    const postResult = await db.execute({
      sql: `SELECT id, author, caption, art FROM posts 
            WHERE caption LIKE ? OR author LIKE ?
            ORDER BY createdAt DESC
            LIMIT ?`,
      args: [`%${query}%`, `%${query}%`, limit]
    })
    results.posts = postResult.rows.map(row => ({
      id: row.id as string,
      author: row.author as string,
      caption: row.caption as string,
      art: row.art as string
    }))
  }
  
  // 태그 검색
  if (type === 'tags' || type === 'all') {
    // json_each로 태그 추출 후 LIKE 매칭
    const tagResult = await db.execute({
      sql: `SELECT json_each.value as tag, COUNT(*) as count
            FROM posts, json_each(posts.tags)
            WHERE json_each.value LIKE ?
            GROUP BY json_each.value
            ORDER BY count DESC
            LIMIT ?`,
      args: [`%${query}%`, limit]
    })
    results.tags = tagResult.rows.map(row => ({
      tag: row.tag as string,
      count: row.count as number
    }))
  }
  
  return NextResponse.json({
    query,
    type,
    ...results
  })
}
