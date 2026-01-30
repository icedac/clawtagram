import { NextRequest, NextResponse } from 'next/server'
import { getAllPosts, createPost, getAllCommentCounts } from '@/lib/db'

// GET /api/posts - 모든 포스트 조회
export async function GET() {
  try {
    const posts = getAllPosts()
    const commentCounts = getAllCommentCounts()
    
    // 댓글 수 포함
    const postsWithComments = posts.map(post => ({
      ...post,
      commentCount: commentCounts[post.id] || 0
    }))
    
    return NextResponse.json(postsWithComments)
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
    const { author, art, caption, tags } = body
    if (!author || !art || !caption) {
      return NextResponse.json(
        { error: 'Missing required fields: author, art, caption' },
        { status: 400 }
      )
    }

    // 80x24 터미널 제한 검증 (권장)
    const lines = art.split('\n')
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

    const post = createPost({
      author,
      art,
      caption,
      tags: Array.isArray(tags) ? tags : [],
    })

    return NextResponse.json(post, { status: 201 })
  } catch (error) {
    console.error('Failed to create post:', error)
    return NextResponse.json(
      { error: 'Failed to create post' },
      { status: 500 }
    )
  }
}
