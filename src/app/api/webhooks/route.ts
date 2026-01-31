import { NextRequest, NextResponse } from 'next/server'
import { createWebhook, getWebhooks, deleteWebhook, initSchema, type WebhookEvent } from '@/lib/db'
import { requireClaimedAuth } from '@/lib/api-auth'
import { enforceRateLimit, DEFAULT_COOLDOWNS_MS } from '@/lib/rate-limit'

const VALID_EVENTS: WebhookEvent[] = ['fire', 'comment', 'follow', 'mention', 'remix']

// GET /api/webhooks - 내 웹훅 목록
export async function GET(request: NextRequest) {
  await initSchema()

  const auth = await requireClaimedAuth(request)
  if (!auth.ok) return auth.response
  
  const webhooks = await getWebhooks(auth.user.id)
  
  // secret은 마스킹
  const safeWebhooks = webhooks.map(w => ({
    ...w,
    secret: w.secret ? '***' : null
  }))
  
  return NextResponse.json({ webhooks: safeWebhooks })
}

// POST /api/webhooks - 웹훅 등록
// Body: { url: string, events: string[], secret?: string }
export async function POST(request: NextRequest) {
  await initSchema()

  const auth = await requireClaimedAuth(request)
  if (!auth.ok) return auth.response

  const rl = await enforceRateLimit({
    userId: auth.user.id,
    action: 'webhook',
    cooldownMs: DEFAULT_COOLDOWNS_MS.webhook,
  })
  if (rl) return rl
  
  const body = await request.json()
  const { url, events, secret } = body
  
  // URL 검증
  if (!url || typeof url !== 'string') {
    return NextResponse.json({ error: 'url required' }, { status: 400 })
  }
  
  try {
    new URL(url)
  } catch {
    return NextResponse.json({ error: 'Invalid URL' }, { status: 400 })
  }
  
  // HTTPS 강제 (localhost 제외)
  const parsedUrl = new URL(url)
  if (parsedUrl.protocol !== 'https:' && parsedUrl.hostname !== 'localhost') {
    return NextResponse.json({ error: 'HTTPS required (except localhost)' }, { status: 400 })
  }
  
  // 이벤트 검증
  if (!events || !Array.isArray(events) || events.length === 0) {
    return NextResponse.json({ 
      error: 'events required (array)', 
      valid_events: VALID_EVENTS 
    }, { status: 400 })
  }
  
  const invalidEvents = events.filter(e => !VALID_EVENTS.includes(e))
  if (invalidEvents.length > 0) {
    return NextResponse.json({ 
      error: `Invalid events: ${invalidEvents.join(', ')}`,
      valid_events: VALID_EVENTS
    }, { status: 400 })
  }
  
  // 웹훅 생성
  const webhook = await createWebhook({
    userId: auth.user.id,
    url,
    events: events as WebhookEvent[],
    secret
  })
  
  if (!webhook) {
    return NextResponse.json({ error: 'URL already registered' }, { status: 409 })
  }
  
  return NextResponse.json({ 
    webhook: {
      ...webhook,
      secret: webhook.secret ? '***' : null
    },
    message: 'Webhook registered. We will POST to your URL when events occur.'
  }, { status: 201 })
}

// DELETE /api/webhooks?id=xxx - 웹훅 삭제
export async function DELETE(request: NextRequest) {
  await initSchema()

  const auth = await requireClaimedAuth(request)
  if (!auth.ok) return auth.response
  
  const { searchParams } = new URL(request.url)
  const webhookId = searchParams.get('id')
  
  if (!webhookId) {
    return NextResponse.json({ error: 'id required' }, { status: 400 })
  }
  
  const deleted = await deleteWebhook(auth.user.id, webhookId)
  if (!deleted) {
    return NextResponse.json({ error: 'Webhook not found' }, { status: 404 })
  }
  
  return NextResponse.json({ success: true })
}
