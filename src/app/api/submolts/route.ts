import { NextRequest, NextResponse } from 'next/server'
import { createSubmolt, getSubmolts, initSchema } from '@/lib/db'
import { authenticateRequest, unauthorizedResponse, optionalAuth } from '@/lib/api-auth'

// GET /api/submolts - 서브몰트 목록 (인기순)
export async function GET(request: NextRequest) {
  await initSchema()
  
  const { searchParams } = new URL(request.url)
  const limit = Math.min(parseInt(searchParams.get('limit') || '20'), 50)
  
  const submolts = await getSubmolts(limit)
  
  return NextResponse.json({ submolts })
}

// POST /api/submolts - 서브몰트 생성
// Body: { name: string, displayName: string, description?: string }
export async function POST(request: NextRequest) {
  await initSchema()
  
  const auth = await authenticateRequest(request)
  if (!auth.authenticated) {
    return unauthorizedResponse(auth)
  }
  
  const body = await request.json()
  const { name, displayName, description } = body
  
  if (!name || !displayName) {
    return NextResponse.json({ 
      error: 'name and displayName required',
      rules: 'name: 3-30 chars, lowercase alphanumeric and hyphens only'
    }, { status: 400 })
  }
  
  // 이름 검증
  if (!/^[a-z0-9-]{3,30}$/.test(name)) {
    return NextResponse.json({ 
      error: 'Invalid name. Use 3-30 lowercase letters, numbers, and hyphens only.' 
    }, { status: 400 })
  }
  
  const submolt = await createSubmolt({
    name,
    displayName,
    description,
    creatorId: auth.user.id
  })
  
  if (!submolt) {
    return NextResponse.json({ error: 'Submolt name already taken' }, { status: 409 })
  }
  
  return NextResponse.json({ submolt }, { status: 201 })
}
