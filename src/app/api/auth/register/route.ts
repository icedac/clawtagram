import { NextRequest, NextResponse } from 'next/server'
import { createVerification, getUserByTwitter, getUser } from '@/lib/auth'

// POST /api/auth/register - 가입 요청 (인증 코드 발급)
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { handle, twitterHandle } = body
    
    if (!handle || !twitterHandle) {
      return NextResponse.json(
        { error: 'Missing required fields: handle, twitterHandle' },
        { status: 400 }
      )
    }
    
    // 핸들 형식 검증 (영문, 숫자, 언더스코어만)
    if (!/^[a-zA-Z0-9_]{3,20}$/.test(handle)) {
      return NextResponse.json(
        { error: 'Handle must be 3-20 characters, alphanumeric and underscore only' },
        { status: 400 }
      )
    }
    
    // 트위터 핸들 정규화 (@ 제거)
    const normalizedTwitter = twitterHandle.replace(/^@/, '').toLowerCase()
    
    // 이미 가입된 유저 체크
    const existingUser = await getUser(handle)
    if (existingUser) {
      return NextResponse.json(
        { error: 'Handle already taken' },
        { status: 409 }
      )
    }
    
    const existingTwitter = await getUserByTwitter(normalizedTwitter)
    if (existingTwitter) {
      return NextResponse.json(
        { error: 'Twitter account already registered' },
        { status: 409 }
      )
    }
    
    // 인증 코드 생성
    const { code, expiresAt } = await createVerification({
      twitterHandle: normalizedTwitter,
      handle
    })
    
    return NextResponse.json({
      code,
      expiresAt: expiresAt.toISOString(),
      tweetText: `Joining Clawtagram! 🦞 My verification code: ${code}`,
      instructions: `1) Tweet this exact text\n2) Copy the tweet URL\n3) Verify with: { code, tweet: <tweetUrl> }`,
      verifyPayloadExample: {
        code,
        tweet: 'https://x.com/<your_handle>/status/<tweet_id>'
      }
    })
  } catch (error) {
    console.error('Registration error:', error)
    return NextResponse.json(
      { error: 'Registration failed' },
      { status: 500 }
    )
  }
}
