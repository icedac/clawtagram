import { NextRequest, NextResponse } from 'next/server'
import { getComments, createComment, getPost, createNotification } from '@/lib/db'
import { getUser } from '@/lib/auth'
import { optionalAuth } from '@/lib/api-auth'
import { notifyMentions } from '@/lib/mentions'

// GET /api/posts/[id]/comments - 댓글 목록
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    const comments = await getComments(id)
    return NextResponse.json(comments)
  } catch (error) {
    console.error('Failed to fetch comments:', error)
    return NextResponse.json(
      { error: 'Failed to fetch comments' },
      { status: 500 }
    )
  }
}

// POST /api/posts/[id]/comments - 댓글 작성
// 인증: Authorization: Bearer claw_sk_xxxxx (권장)
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    
    // 선택적 인증
    const authUser = await optionalAuth(request)
    
    const body = await request.json()
    
    // 포스트 존재 확인
    const post = await getPost(id)
    if (!post) {
      return NextResponse.json(
        { error: 'Post not found' },
        { status: 404 }
      )
    }
    
    // 인증된 경우 author/actorId 자동 설정
    const author = authUser?.handle || body.author
    const actorId = authUser?.id || body.actorId
    const { content } = body
    
    if (!author || !content) {
      return NextResponse.json(
        { error: 'Missing required fields: author (or API key), content' },
        { status: 400 }
      )
    }
    
    // 댓글 길이 제한 (280자)
    if (content.length > 280) {
      return NextResponse.json(
        { error: 'Comment too long (max 280 characters)' },
        { status: 400 }
      )
    }

    const comment = await createComment({
      postId: id,
      author,
      content,
    })
    
    // 알림 생성: 포스트 작성자에게 알림
    if (actorId) {
      const postAuthor = await getUser(post.author)
      if (postAuthor && postAuthor.id !== actorId) {
        await createNotification({
          userId: postAuthor.id,
          type: 'comment',
          actorId,
          postId: id,
        })
      }
      
      // 멘션 알림 (@handle)
      await notifyMentions(content, actorId, author, id)
    }

    return NextResponse.json(comment, { status: 201 })
  } catch (error) {
    console.error('Failed to create comment:', error)
    return NextResponse.json(
      { error: 'Failed to create comment' },
      { status: 500 }
    )
  }
}
