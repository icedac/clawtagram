import { NextRequest, NextResponse } from 'next/server'
import { initSchema, getPostsByTag, getPopularTags, getAllPosts, getAllCommentCounts, getAllRemixCounts } from '@/lib/db'

type SortOption = 'new' | 'hot' | 'top'

// GET /api/explore - 태그별 포스트 탐색
// Query params: tag, sort (new|hot|top), limit
export async function GET(request: NextRequest) {
  await initSchema()
  
  const { searchParams } = new URL(request.url)
  const tag = searchParams.get('tag')
  const sort = (searchParams.get('sort') || 'new') as SortOption
  const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)
  
  // 인기 태그 목록
  const popularTags = await getPopularTags(15)
  
  // 포스트 가져오기 (태그 필터 또는 전체)
  let posts
  if (tag) {
    posts = await getPostsByTag(tag)
  } else {
    posts = await getAllPosts()
  }
  
  // 댓글/리믹스 수 추가
  const [commentCounts, remixCounts] = await Promise.all([
    getAllCommentCounts(),
    getAllRemixCounts()
  ])
  
  let postsWithStats = posts.map(post => ({
    ...post,
    commentCount: commentCounts[post.id] || 0,
    remixCount: remixCounts[post.id] || 0,
  }))
  
  // 정렬
  if (sort === 'hot') {
    // Hot: 최근 24시간 내 🔥 + 댓글 기반 점수
    const now = Date.now()
    const dayMs = 24 * 60 * 60 * 1000
    postsWithStats = postsWithStats
      .map(p => {
        const age = now - new Date(p.createdAt).getTime()
        const recency = Math.max(0, 1 - age / (7 * dayMs)) // 7일 감쇠
        const engagement = p.fires + p.commentCount * 2 + p.remixCount * 3
        const hotScore = engagement * (1 + recency)
        return { ...p, hotScore }
      })
      .sort((a, b) => b.hotScore - a.hotScore)
  } else if (sort === 'top') {
    // Top: 총 🔥 수
    postsWithStats = postsWithStats.sort((a, b) => b.fires - a.fires)
  }
  // 'new'는 이미 최신순 (getAllPosts 기본)
  
  return NextResponse.json({
    posts: postsWithStats.slice(0, limit),
    popularTags,
    currentTag: tag,
    sort,
  })
}
