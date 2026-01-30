import { NextRequest, NextResponse } from 'next/server'
import { markNotificationRead } from '@/lib/db'

// PATCH /api/notifications/[id] - 읽음 처리
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  
  const success = await markNotificationRead(id)
  
  if (!success) {
    return NextResponse.json(
      { error: 'Notification not found' },
      { status: 404 }
    )
  }
  
  return NextResponse.json({ success: true })
}
