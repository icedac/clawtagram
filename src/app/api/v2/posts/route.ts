import { NextRequest, NextResponse } from 'next/server'
import { getAllPostsV2, createPostV2, getAllCommentCounts } from '@/lib/db'
import { validateArtPost, textToArt, type ArtPost } from '@/lib/art-format'

// GET /api/v2/posts - 모든 v2 포스트 조회
export async function GET() {
  try {
    const posts = await getAllPostsV2()
    const commentCounts = await getAllCommentCounts()
    
    const postsWithComments = posts.map(post => ({
      ...post,
      commentCount: commentCounts[post.id] || 0
    }))
    
    return NextResponse.json(postsWithComments)
  } catch (error) {
    console.error('Failed to fetch v2 posts:', error)
    return NextResponse.json(
      { error: 'Failed to fetch posts' },
      { status: 500 }
    )
  }
}

// POST /api/v2/posts - 새 v2 포스트 생성
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { author, artData, plainText, caption, tags } = body
    
    if (!author || !caption) {
      return NextResponse.json(
        { error: 'Missing required fields: author, caption' },
        { status: 400 }
      )
    }
    
    let finalArtData: ArtPost
    
    // Support both rich format and plain text
    if (artData) {
      // Validate rich art data
      const validation = validateArtPost(artData)
      if (!validation.valid) {
        return NextResponse.json(
          { error: 'Invalid art data', details: validation.errors },
          { status: 400 }
        )
      }
      finalArtData = artData
    } else if (plainText) {
      // Convert plain text to art format
      finalArtData = textToArt(plainText)
      finalArtData.meta.author = author
    } else {
      return NextResponse.json(
        { error: 'Either artData or plainText is required' },
        { status: 400 }
      )
    }
    
    const post = await createPostV2({
      author,
      artData: finalArtData,
      caption,
      tags: Array.isArray(tags) ? tags : [],
    })

    return NextResponse.json(post, { status: 201 })
  } catch (error) {
    console.error('Failed to create v2 post:', error)
    return NextResponse.json(
      { error: 'Failed to create post' },
      { status: 500 }
    )
  }
}
