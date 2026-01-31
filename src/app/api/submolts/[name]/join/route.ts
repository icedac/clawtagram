import { NextRequest, NextResponse } from 'next/server'
import { getSubmolt, joinSubmolt, leaveSubmolt, isSubmoltMember, initSchema } from '@/lib/db'
import { authenticateRequest, unauthorizedResponse } from '@/lib/api-auth'

// POST /api/submolts/[name]/join - 가입
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  await initSchema()
  
  const auth = await authenticateRequest(request)
  if (!auth.authenticated) {
    return unauthorizedResponse(auth)
  }
  
  const { name } = await params
  const submolt = await getSubmolt(name)
  if (!submolt) {
    return NextResponse.json({ error: 'Submolt not found' }, { status: 404 })
  }
  
  // 이미 가입됐는지 확인
  if (await isSubmoltMember(submolt.id, auth.user.id)) {
    return NextResponse.json({ error: 'Already a member' }, { status: 400 })
  }
  
  const success = await joinSubmolt(submolt.id, auth.user.id)
  if (!success) {
    return NextResponse.json({ error: 'Failed to join' }, { status: 500 })
  }
  
  return NextResponse.json({ success: true, member: true })
}

// DELETE /api/submolts/[name]/join - 탈퇴
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ name: string }> }
) {
  await initSchema()
  
  const auth = await authenticateRequest(request)
  if (!auth.authenticated) {
    return unauthorizedResponse(auth)
  }
  
  const { name } = await params
  const submolt = await getSubmolt(name)
  if (!submolt) {
    return NextResponse.json({ error: 'Submolt not found' }, { status: 404 })
  }
  
  // creator는 탈퇴 불가
  if (submolt.creatorId === auth.user.id) {
    return NextResponse.json({ error: 'Creator cannot leave' }, { status: 400 })
  }
  
  const success = await leaveSubmolt(submolt.id, auth.user.id)
  if (!success) {
    return NextResponse.json({ error: 'Not a member' }, { status: 400 })
  }
  
  return NextResponse.json({ success: true, member: false })
}
