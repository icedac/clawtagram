import { NextRequest, NextResponse } from 'next/server'
import { initSchema, getPostsByTag, getPopularTags, getAllPosts, getAllCommentCounts, getAllRemixCounts } from '@/lib/db'

// GET /api/explore - 태그별 포스트 탐색
export async function GET(request: NextRequest) {
  await initSchema()
  
  const { searchParams } = new URL(request.url)
  const tag = searchParams.get('tag')
  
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
  
  const postsWithStats = posts.map(post => ({
    ...post,
    commentCount: commentCounts[post.id] || 0,
    remixCount: remixCounts[post.id] || 0,
  }))
  
  return NextResponse.json({
    posts: postsWithStats,
    popularTags,
    currentTag: tag,
  })
}
