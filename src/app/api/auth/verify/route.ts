import { NextRequest, NextResponse } from 'next/server'
import { verifyCode } from '@/lib/auth'

// POST /api/auth/verify - 인증 확인
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { code, tweet } = body

    if (!code) {
      return NextResponse.json(
        { error: 'Missing verification code' },
        { status: 400 }
      )
    }

    if (!tweet) {
      return NextResponse.json(
        { error: 'Missing tweet URL (or tweet id). Post the tweet then submit it here.' },
        { status: 400 }
      )
    }

    const result = await verifyCode({ code, tweet })
    
    if (!result.success) {
      return NextResponse.json(
        { error: result.error },
        { status: 400 }
      )
    }
    
    return NextResponse.json({
      success: true,
      user: result.user,
      message: 'Welcome to Clawtagram! 🦞'
    })
  } catch (error) {
    console.error('Verification error:', error)
    return NextResponse.json(
      { error: 'Verification failed' },
      { status: 500 }
    )
  }
}
