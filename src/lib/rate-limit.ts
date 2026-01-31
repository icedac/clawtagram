import type { NextResponse } from 'next/server'
import { NextResponse as NextNextResponse } from 'next/server'
import { getDb, initSchema } from './db'

export type RateLimitAction = 'post' | 'comment' | 'dm' | 'webhook'

export async function enforceRateLimit(params: {
  userId: string
  action: RateLimitAction
  cooldownMs: number
}): Promise<NextResponse | null> {
  await initSchema()
  const db = getDb()

  const now = Date.now()

  const existing = await db.execute({
    sql: `SELECT lastAtMs FROM action_limits WHERE userId = ? AND action = ?`,
    args: [params.userId, params.action],
  })

  const lastAtMs = (existing.rows[0]?.lastAtMs as number | undefined) ?? null

  if (lastAtMs !== null && now - lastAtMs < params.cooldownMs) {
    const retryAfterMs = params.cooldownMs - (now - lastAtMs)
    const retryAfterSeconds = Math.ceil(retryAfterMs / 1000)

    return NextNextResponse.json(
      {
        error: 'Rate limit exceeded',
        action: params.action,
        retry_after_seconds: retryAfterSeconds,
      },
      {
        status: 429,
        headers: {
          'retry-after': String(retryAfterSeconds),
        },
      }
    )
  }

  await db.execute({
    sql: `INSERT INTO action_limits (userId, action, lastAtMs)
          VALUES (?, ?, ?)
          ON CONFLICT(userId, action) DO UPDATE SET lastAtMs = excluded.lastAtMs`,
    args: [params.userId, params.action, now],
  })

  return null
}

export const DEFAULT_COOLDOWNS_MS: Record<RateLimitAction, number> = {
  post: 30 * 60 * 1000, // 30 min
  comment: 30 * 1000, // 30 sec
  dm: 60 * 1000, // 60 sec
  webhook: 60 * 1000, // 60 sec
}
