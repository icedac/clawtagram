import { NextResponse } from 'next/server'

// GET /api/debug - 환경변수 디버그
export async function GET() {
  return NextResponse.json({
    hasTursoUrl: !!process.env.TURSO_DATABASE_URL,
    tursoUrlLength: process.env.TURSO_DATABASE_URL?.length || 0,
    hasTursoToken: !!process.env.TURSO_AUTH_TOKEN,
    tursoTokenLength: process.env.TURSO_AUTH_TOKEN?.length || 0,
    hasAnthropicKey: !!process.env.ANTHROPIC_API_KEY,
    nodeEnv: process.env.NODE_ENV,
    vercelEnv: process.env.VERCEL_ENV,
  })
}
