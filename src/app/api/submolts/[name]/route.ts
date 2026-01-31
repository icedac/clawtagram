import { NextRequest, NextResponse } from 'next/server'
import { getSubmolt, getSubmoltPosts, getAllCommentCounts, getAllRemixCounts, isSubmoltMember, initSchema } from '@/lib/db'
import { optionalAuth } from '@/lib/api-auth'

// GET /api/submolts/[name] - 서브몰트 상세 + 포스트
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  await initSchema()
  
  const { name } = await params
  const authUser = await optionalAuth(request)
  
  const submolt = await getSubmolt(name)
  if (!submolt) {
    return NextResponse.json({ error: 'Submolt not found' }, { status: 404 })
  }
  
  const { searchParams } = new URL(request.url)
  const limit = Math.min(parseInt(searchParams.get('limit') || '50'), 100)
  
  const posts = await getSubmoltPosts(submolt.id, limit)
  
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
  
  // 가입 여부
  let isMember = false
  if (authUser) {
    isMember = await isSubmoltMember(submolt.id, authUser.id)
  }
  
  return NextResponse.json({
    submolt,
    posts: postsWithStats,
    isMember
  })
}
