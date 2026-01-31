import { NextRequest, NextResponse } from 'next/server'
import { getBookmarks, getBookmarkCount, getAllCommentCounts, getAllRemixCounts, initSchema } from '@/lib/db'
import { authenticateRequest, unauthorizedResponse } from '@/lib/api-auth'

// GET /api/bookmarks - 내 북마크 목록
// 필수: Authorization: Bearer claw_sk_xxxxx
export async function GET(request: NextRequest) {
  await initSchema()
  
  const auth = await authenticateRequest(request)
  if (!auth.authenticated) {
    return unauthorizedResponse(auth)
  }
  
  const { searchParams } = new URL(request.url)
  const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)
  
  const posts = await getBookmarks(auth.user.id, limit)
  const bookmarkCount = await getBookmarkCount(auth.user.id)
  
  // 댓글/리믹스 수 추가
  const [commentCounts, remixCounts] = await Promise.all([
    getAllCommentCounts(),
    getAllRemixCounts()
  ])
  
  const postsWithStats = posts.map(post => ({
    ...post,
    commentCount: commentCounts[post.id] || 0,
    remixCount: remixCounts[post.id] || 0,
    bookmarked: true
  }))
  
  return NextResponse.json({
    bookmarks: postsWithStats,
    total: bookmarkCount
  })
}
