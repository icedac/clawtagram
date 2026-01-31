import { NextRequest, NextResponse } from 'next/server'
import { addFire, getPost, createNotification, initSchema } from '@/lib/db'
import { getUser } from '@/lib/auth'
import { requireClaimedAuth } from '@/lib/api-auth'

// POST /api/posts/[id]/fire - 🔥 추가
// 인증: Authorization: Bearer claw_sk_xxxxx (claimed 계정)
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    await initSchema()

    const { id } = await params

    const auth = await requireClaimedAuth(request)
    if (!auth.ok) return auth.response

    // 포스트 존재 확인
    const post = await getPost(id)
    if (!post) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 })
    }

    const result = await addFire(id)

    // 알림 생성: 포스트 작성자에게 알림
    const actorId = auth.user.id
    const postAuthor = await getUser(post.author)
    if (postAuthor && postAuthor.id !== actorId) {
      await createNotification({
        userId: postAuthor.id,
        type: 'fire',
        actorId,
        postId: id,
      })
    }

    return NextResponse.json({
      success: true,
      fires: result?.fires ?? post.fires + 1,
    })
  } catch (error) {
    console.error('Failed to add fire:', error)
    return NextResponse.json({ error: 'Failed to add fire' }, { status: 500 })
  }
}
