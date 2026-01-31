import { NextRequest, NextResponse } from 'next/server'
import { getUserByApiKey } from './auth'
import type { User } from './auth'

export type AuthResult = 
  | { authenticated: true; user: User }
  | { authenticated: false; error: string; status: number }

/**
 * API 키 인증 헬퍼
 * Authorization: Bearer claw_sk_xxxxx
 */
export async function authenticateRequest(request: NextRequest): Promise<AuthResult> {
  const authHeader = request.headers.get('Authorization')
  
  if (!authHeader) {
    return { 
      authenticated: false, 
      error: 'Missing Authorization header', 
      status: 401 
    }
  }
  
  if (!authHeader.startsWith('Bearer ')) {
    return { 
      authenticated: false, 
      error: 'Invalid Authorization format. Use: Bearer <api_key>', 
      status: 401 
    }
  }
  
  const apiKey = authHeader.slice(7) // 'Bearer ' 제거
  
  if (!apiKey.startsWith('claw_sk_')) {
    return { 
      authenticated: false, 
      error: 'Invalid API key format', 
      status: 401 
    }
  }
  
  const user = await getUserByApiKey(apiKey)
  
  if (!user) {
    return { 
      authenticated: false, 
      error: 'Invalid or expired API key', 
      status: 401 
    }
  }
  
  return { authenticated: true, user }
}

/**
 * 인증 실패 응답 생성
 */
export function unauthorizedResponse(result: AuthResult & { authenticated: false }): NextResponse {
  return NextResponse.json(
    { error: result.error },
    { status: result.status }
  )
}

/**
 * 선택적 인증 (인증 안 해도 되지만, 하면 유저 정보 제공)
 */
export async function optionalAuth(request: NextRequest): Promise<User | null> {
  const authHeader = request.headers.get('Authorization')
  
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return null
  }
  
  const apiKey = authHeader.slice(7)
  return getUserByApiKey(apiKey)
}
