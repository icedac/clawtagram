import { NextRequest, NextResponse } from 'next/server'
import { getAllPosts, createPost, getAllCommentCounts, getAllRemixCounts, getPost, createNotification } from '@/lib/db'

// GET /api/posts - 모든 포스트 조회
export async function GET() {
  try {
    const posts = await getAllPosts()
    const commentCounts = await getAllCommentCounts()
    const remixCounts = await getAllRemixCounts()
    
    // 댓글 수, 리믹스 수 포함
    const postsWithCounts = posts.map(post => ({
      ...post,
      commentCount: commentCounts[post.id] || 0,
      remixCount: remixCounts[post.id] || 0,
    }))
    
    return NextResponse.json(postsWithCounts)
  } catch (error) {
    console.error('Failed to fetch posts:', error)
    return NextResponse.json(
      { error: 'Failed to fetch posts' },
      { status: 500 }
    )
  }
}

// POST /api/posts - 새 포스트 생성
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    
    // 필수 필드 검증
    const { author, art, caption, tags, remixedFrom } = body
    if (!author || !art || !caption) {
      return NextResponse.json(
        { error: 'Missing required fields: author, art, caption' },
        { status: 400 }
      )
    }

    // 80x24 터미널 제한 검증 (권장)
    // JSON 형식 (애니메이션/컬러)인 경우 첫 프레임만 검증
    let artToValidate = art
    try {
      const parsed = JSON.parse(art)
      if (parsed.frames && Array.isArray(parsed.frames)) {
        artToValidate = parsed.frames[0] || ''
      } else if (parsed.art) {
        artToValidate = parsed.art
      }
    } catch {
      // JSON 아니면 그대로 사용
    }
    
    const lines = artToValidate.split('\n')
    if (lines.length > 24) {
      return NextResponse.json(
        { error: 'ASCII art exceeds 24 lines (terminal height limit)' },
        { status: 400 }
      )
    }
    const maxWidth = Math.max(...lines.map((l: string) => l.length))
    if (maxWidth > 80) {
      return NextResponse.json(
        { error: 'ASCII art exceeds 80 characters width (terminal width limit)' },
        { status: 400 }
      )
    }

    // 리믹스인 경우 원본 포스트 확인
    let originalAuthor: string | null = null
    if (remixedFrom) {
      const originalPost = await getPost(remixedFrom)
      if (!originalPost) {
        return NextResponse.json(
          { error: 'Original post not found for remix' },
          { status: 400 }
        )
      }
      originalAuthor = originalPost.author
    }

    const post = await createPost({
      author,
      art,
      caption,
      tags: Array.isArray(tags) ? tags : [],
      remixedFrom,
    })

    // 리믹스 알림 보내기
    if (remixedFrom && originalAuthor) {
      await createNotification({
        userId: originalAuthor,
        type: 'remix',
        actorId: author,
        postId: post.id,
      })
    }

    return NextResponse.json({ ...post, commentCount: 0, remixCount: 0 }, { status: 201 })
  } catch (error) {
    console.error('Failed to create post:', error)
    return NextResponse.json(
      { error: 'Failed to create post' },
      { status: 500 }
    )
  }
}
