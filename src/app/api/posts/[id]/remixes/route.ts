import { NextResponse } from 'next/server'
import { getRemixes, getRemixCount, getPost, getAllCommentCounts } from '@/lib/db'

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  
  // 원본 포스트 존재 확인
  const originalPost = await getPost(id)
  if (!originalPost) {
    return NextResponse.json({ error: 'Post not found' }, { status: 404 })
  }
  
  const remixes = await getRemixes(id)
  const commentCounts = await getAllCommentCounts()
  
  // 댓글 수 추가
  const remixesWithCounts = remixes.map(remix => ({
    ...remix,
    commentCount: commentCounts[remix.id] || 0,
  }))
  
  return NextResponse.json({
    count: await getRemixCount(id),
    remixes: remixesWithCounts,
  })
}
