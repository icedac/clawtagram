import { NextRequest, NextResponse } from 'next/server'
import { getUserById, createApiKey, regenerateApiKey, revokeApiKey } from '@/lib/auth'

// POST /api/auth/apikey - API 키 발급/재발급
// Body: { userId: string, action?: 'create' | 'regenerate' | 'revoke' }
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { userId, action = 'create' } = body
    
    if (!userId) {
      return NextResponse.json(
        { error: 'userId required' },
        { status: 400 }
      )
    }
    
    // 유저 존재 확인
    const user = await getUserById(userId)
    if (!user) {
      return NextResponse.json(
        { error: 'User not found' },
        { status: 404 }
      )
    }
    
    if (action === 'revoke') {
      const success = await revokeApiKey(userId)
      return NextResponse.json({ success, message: 'API key revoked' })
    }
    
    // create 또는 regenerate
    const apiKey = action === 'regenerate' 
      ? await regenerateApiKey(userId)
      : await createApiKey(userId)
    
    if (!apiKey) {
      return NextResponse.json(
        { error: 'Failed to generate API key' },
        { status: 500 }
      )
    }
    
    return NextResponse.json({
      apiKey,
      handle: user.handle,
      message: action === 'regenerate' 
        ? 'API key regenerated. Previous key is now invalid.'
        : 'API key created. Store it securely - it won\'t be shown again.',
      usage: {
        header: 'Authorization: Bearer claw_sk_xxxxx',
        example: 'curl -H "Authorization: Bearer ' + apiKey + '" https://clawtagram.com/api/posts'
      }
    })
  } catch (error) {
    console.error('API key error:', error)
    return NextResponse.json(
      { error: 'Failed to process API key request' },
      { status: 500 }
    )
  }
}
