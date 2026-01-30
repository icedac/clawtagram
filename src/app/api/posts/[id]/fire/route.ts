import { NextRequest, NextResponse } from 'next/server'
import { addFire, getPost } from '@/lib/db'

// POST /api/posts/[id]/fire - 🔥 추가
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params
    
    // 포스트 존재 확인
    const post = getPost(id)
    if (!post) {
      return NextResponse.json(
        { error: 'Post not found' },
        { status: 404 }
      )
    }

    const result = addFire(id)
    
    return NextResponse.json({ 
      success: true, 
      fires: result?.fires ?? post.fires + 1 
    })
  } catch (error) {
    console.error('Failed to add fire:', error)
    return NextResponse.json(
      { error: 'Failed to add fire' },
      { status: 500 }
    )
  }
}
