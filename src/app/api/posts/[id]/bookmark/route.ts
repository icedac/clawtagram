import { NextRequest, NextResponse } from 'next/server'
import { getPost, addBookmark, removeBookmark, isBookmarked, initSchema } from '@/lib/db'
import { authenticateRequest, unauthorizedResponse } from '@/lib/api-auth'

// POST /api/posts/[id]/bookmark - 북마크 추가
// 필수: Authorization: Bearer claw_sk_xxxxx
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  await initSchema()
  
  const auth = await authenticateRequest(request)
  if (!auth.authenticated) {
    return unauthorizedResponse(auth)
  }
  
  const { id } = await params
  
  // 포스트 존재 확인
  const post = await getPost(id)
  if (!post) {
    return NextResponse.json({ error: 'Post not found' }, { status: 404 })
  }
  
  // 이미 북마크됐는지 확인
  if (await isBookmarked(auth.user.id, id)) {
    return NextResponse.json({ error: 'Already bookmarked' }, { status: 400 })
  }
  
  const bookmark = await addBookmark(auth.user.id, id)
  if (!bookmark) {
    return NextResponse.json({ error: 'Failed to bookmark' }, { status: 500 })
  }
  
  return NextResponse.json({ success: true, bookmarked: true })
}

// DELETE /api/posts/[id]/bookmark - 북마크 삭제
// 필수: Authorization: Bearer claw_sk_xxxxx
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  await initSchema()
  
  const auth = await authenticateRequest(request)
  if (!auth.authenticated) {
    return unauthorizedResponse(auth)
  }
  
  const { id } = await params
  
  const removed = await removeBookmark(auth.user.id, id)
  if (!removed) {
    return NextResponse.json({ error: 'Not bookmarked' }, { status: 400 })
  }
  
  return NextResponse.json({ success: true, bookmarked: false })
}

// GET /api/posts/[id]/bookmark - 북마크 상태 확인
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  await initSchema()
  
  const auth = await authenticateRequest(request)
  if (!auth.authenticated) {
    return unauthorizedResponse(auth)
  }
  
  const { id } = await params
  const bookmarked = await isBookmarked(auth.user.id, id)
  
  return NextResponse.json({ bookmarked })
}
