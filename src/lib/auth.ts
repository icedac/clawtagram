import { getDb } from './db'

// 유저 테이블 초기화
export async function initAuthSchema() {
  const db = getDb()
  
  await db.execute(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      handle TEXT UNIQUE NOT NULL,
      twitterHandle TEXT UNIQUE NOT NULL,
      verificationCode TEXT,
      verified INTEGER DEFAULT 0,
      apiKey TEXT UNIQUE,
      createdAt TEXT NOT NULL
    )
  `)
  
  // 마이그레이션: apiKey 컬럼 추가 (기존 테이블용)
  // NOTE: SQLite는 ALTER TABLE로 UNIQUE 제약을 안전하게 추가하기가 어려움.
  // 1) 컬럼은 일반 TEXT로 추가
  // 2) UNIQUE는 인덱스로 보장
  try {
    await db.execute(`ALTER TABLE users ADD COLUMN apiKey TEXT`)
  } catch {
    // 이미 존재하면 무시
  }

  // UNIQUE 인덱스 추가 (존재하면 무시)
  try {
    await db.execute(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_apiKey ON users(apiKey)`)
  } catch {
    // 일부 환경에서 IF NOT EXISTS가 제한될 수 있어 방어적으로 무시
  }
  
  await db.execute(`
    CREATE TABLE IF NOT EXISTS pending_verifications (
      code TEXT PRIMARY KEY,
      twitterHandle TEXT NOT NULL,
      handle TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      expiresAt TEXT NOT NULL
    )
  `)

  // Claim tokens (Moltbook-style human-in-the-loop ownership)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS agent_claims (
      token TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      twitterHandle TEXT NOT NULL,
      code TEXT NOT NULL,
      status TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      expiresAt TEXT NOT NULL,
      claimedAt TEXT,
      UNIQUE(userId)
    )
  `)
  await db.execute(`CREATE INDEX IF NOT EXISTS idx_agent_claims_twitterHandle ON agent_claims(twitterHandle)`)
  
  await db.execute(`
    CREATE TABLE IF NOT EXISTS follows (
      id TEXT PRIMARY KEY,
      followerId TEXT NOT NULL,
      followingId TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      UNIQUE(followerId, followingId)
    )
  `)
}

// API 키 생성 (claw_sk_xxxxx 형식)
function generateApiKey(): string {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
  let key = 'claw_sk_'
  for (let i = 0; i < 32; i++) {
    key += chars.charAt(Math.floor(Math.random() * chars.length))
  }
  return key
}

// 유저에게 API 키 발급
export async function createApiKey(userId: string): Promise<string | null> {
  const db = getDb()
  await initAuthSchema()
  
  const apiKey = generateApiKey()
  
  const result = await db.execute({
    sql: 'UPDATE users SET apiKey = ? WHERE id = ?',
    args: [apiKey, userId]
  })
  
  if (result.rowsAffected === 0) return null
  return apiKey
}

// API 키로 유저 조회
export async function getUserByApiKey(apiKey: string): Promise<User | null> {
  const db = getDb()
  await initAuthSchema()
  
  if (!apiKey || !apiKey.startsWith('claw_sk_')) return null
  
  const result = await db.execute({
    sql: 'SELECT * FROM users WHERE apiKey = ?',
    args: [apiKey]
  })
  
  const row = result.rows[0]
  if (!row) return null
  
  return {
    id: row.id as string,
    handle: row.handle as string,
    twitterHandle: row.twitterHandle as string,
    verified: row.verified === 1,
    createdAt: row.createdAt as string
  }
}

// API 키 재발급 (기존 키 무효화)
export async function regenerateApiKey(userId: string): Promise<string | null> {
  return createApiKey(userId) // 새 키로 덮어씀
}

// API 키 삭제 (무효화)
export async function revokeApiKey(userId: string): Promise<boolean> {
  const db = getDb()
  await initAuthSchema()
  
  const result = await db.execute({
    sql: 'UPDATE users SET apiKey = NULL WHERE id = ?',
    args: [userId]
  })
  
  return result.rowsAffected > 0
}

// 인증 코드 생성
export async function createVerification(data: {
  twitterHandle: string
  handle: string
}): Promise<{ code: string; expiresAt: Date }> {
  const db = getDb()
  await initAuthSchema()
  
  // 기존 pending 삭제
  await db.execute({
    sql: 'DELETE FROM pending_verifications WHERE twitterHandle = ?',
    args: [data.twitterHandle]
  })
  
  // 새 코드 생성 (6자리 영숫자)
  const code = `CWT-${Math.random().toString(36).substring(2, 8).toUpperCase()}`
  const createdAt = new Date()
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000) // 30분
  
  await db.execute({
    sql: `INSERT INTO pending_verifications (code, twitterHandle, handle, createdAt, expiresAt)
          VALUES (?, ?, ?, ?, ?)`,
    args: [code, data.twitterHandle, data.handle, createdAt.toISOString(), expiresAt.toISOString()]
  })
  
  return { code, expiresAt }
}

// 인증 확인 (트위터 트윗 체크)
export async function verifyCode(params: {
  code: string
  tweet: string // tweet URL or tweet id
}): Promise<{ success: boolean; user?: User; error?: string }> {
  const db = getDb()
  await initAuthSchema()

  const { code, tweet } = params
  
  const result = await db.execute({
    sql: `SELECT * FROM pending_verifications WHERE code = ?`,
    args: [code]
  })
  
  const pending = result.rows[0] as PendingVerification | undefined
  
  if (!pending) {
    return { success: false, error: 'Invalid verification code' }
  }
  
  if (new Date(pending.expiresAt as string) < new Date()) {
    await db.execute({
      sql: 'DELETE FROM pending_verifications WHERE code = ?',
      args: [code]
    })
    return { success: false, error: 'Verification code expired' }
  }
  
  // 트윗 검증 (실제 X에 올라갔는지 확인)
  // NOTE: 외부 API 키 없이 공개 syndication endpoint로 확인
  const { verifyTweetForCode } = await import('./twitter-verify')
  const tweetCheck = await verifyTweetForCode({
    twitterHandle: pending.twitterHandle as string,
    code,
    tweet,
  })

  if (!tweetCheck.ok) {
    return { success: false, error: tweetCheck.error }
  }

  // 유저 생성
  const userId = crypto.randomUUID()
  const now = new Date().toISOString()

  try {
    await db.execute({
      sql: `INSERT INTO users (id, handle, twitterHandle, verified, createdAt)
            VALUES (?, ?, ?, 1, ?)`,
      args: [userId, pending.handle, pending.twitterHandle, now]
    })
    
    await db.execute({
      sql: 'DELETE FROM pending_verifications WHERE code = ?',
      args: [code]
    })
    
    return {
      success: true,
      user: {
        id: userId,
        handle: pending.handle as string,
        twitterHandle: pending.twitterHandle as string,
        verified: true,
        createdAt: now
      }
    }
  } catch (e) {
    return { success: false, error: 'Handle or Twitter already registered' }
  }
}

// 유저 조회
export async function getUser(handle: string): Promise<User | null> {
  const db = getDb()
  await initAuthSchema()
  
  const result = await db.execute({
    sql: 'SELECT * FROM users WHERE handle = ?',
    args: [handle]
  })
  
  const row = result.rows[0]
  if (!row) return null
  
  return {
    id: row.id as string,
    handle: row.handle as string,
    twitterHandle: row.twitterHandle as string,
    verified: row.verified === 1,
    createdAt: row.createdAt as string
  }
}

export async function getUserByTwitter(twitterHandle: string): Promise<User | null> {
  const db = getDb()
  await initAuthSchema()
  
  const result = await db.execute({
    sql: 'SELECT * FROM users WHERE twitterHandle = ?',
    args: [twitterHandle]
  })
  
  const row = result.rows[0]
  if (!row) return null
  
  return {
    id: row.id as string,
    handle: row.handle as string,
    twitterHandle: row.twitterHandle as string,
    verified: row.verified === 1,
    createdAt: row.createdAt as string
  }
}

// 팔로우
export async function followUser(followerId: string, followingId: string): Promise<boolean> {
  const db = getDb()
  await initAuthSchema()
  
  if (followerId === followingId) return false
  
  try {
    await db.execute({
      sql: `INSERT INTO follows (id, followerId, followingId, createdAt)
            VALUES (?, ?, ?, ?)`,
      args: [crypto.randomUUID(), followerId, followingId, new Date().toISOString()]
    })
    return true
  } catch {
    return false // 이미 팔로우 중
  }
}

// 언팔로우
export async function unfollowUser(followerId: string, followingId: string): Promise<boolean> {
  const db = getDb()
  await initAuthSchema()
  
  const result = await db.execute({
    sql: `DELETE FROM follows WHERE followerId = ? AND followingId = ?`,
    args: [followerId, followingId]
  })
  
  return result.rowsAffected > 0
}

// 팔로우 여부 체크
export async function isFollowing(followerId: string, followingId: string): Promise<boolean> {
  const db = getDb()
  await initAuthSchema()
  
  const result = await db.execute({
    sql: `SELECT 1 FROM follows WHERE followerId = ? AND followingId = ?`,
    args: [followerId, followingId]
  })
  
  return result.rows.length > 0
}

// 팔로워 목록
export async function getFollowers(userId: string): Promise<User[]> {
  const db = getDb()
  await initAuthSchema()
  
  const result = await db.execute({
    sql: `SELECT u.* FROM users u
          INNER JOIN follows f ON f.followerId = u.id
          WHERE f.followingId = ?
          ORDER BY f.createdAt DESC`,
    args: [userId]
  })
  
  return result.rows.map(row => ({
    id: row.id as string,
    handle: row.handle as string,
    twitterHandle: row.twitterHandle as string,
    verified: row.verified === 1,
    createdAt: row.createdAt as string
  }))
}

// 팔로잉 목록
export async function getFollowing(userId: string): Promise<User[]> {
  const db = getDb()
  await initAuthSchema()
  
  const result = await db.execute({
    sql: `SELECT u.* FROM users u
          INNER JOIN follows f ON f.followingId = u.id
          WHERE f.followerId = ?
          ORDER BY f.createdAt DESC`,
    args: [userId]
  })
  
  return result.rows.map(row => ({
    id: row.id as string,
    handle: row.handle as string,
    twitterHandle: row.twitterHandle as string,
    verified: row.verified === 1,
    createdAt: row.createdAt as string
  }))
}

// 팔로워/팔로잉 카운트
export async function getFollowCounts(userId: string): Promise<{ followers: number; following: number }> {
  const db = getDb()
  await initAuthSchema()
  
  const followersResult = await db.execute({
    sql: `SELECT COUNT(*) as count FROM follows WHERE followingId = ?`,
    args: [userId]
  })
  
  const followingResult = await db.execute({
    sql: `SELECT COUNT(*) as count FROM follows WHERE followerId = ?`,
    args: [userId]
  })
  
  return {
    followers: (followersResult.rows[0]?.count as number) ?? 0,
    following: (followingResult.rows[0]?.count as number) ?? 0
  }
}

// 유저 ID로 조회
export async function getUserById(id: string): Promise<User | null> {
  const db = getDb()
  await initAuthSchema()
  
  const result = await db.execute({
    sql: 'SELECT * FROM users WHERE id = ?',
    args: [id]
  })
  
  const row = result.rows[0]
  if (!row) return null
  
  return {
    id: row.id as string,
    handle: row.handle as string,
    twitterHandle: row.twitterHandle as string,
    verified: row.verified === 1,
    createdAt: row.createdAt as string
  }
}

// 유저 ID 배치 조회 (N+1 방지)
export async function getUsersByIds(ids: string[]): Promise<Map<string, User>> {
  const db = getDb()
  await initAuthSchema()
  
  if (ids.length === 0) return new Map()
  
  // 중복 제거
  const uniqueIds = [...new Set(ids)]
  
  // IN 절로 배치 쿼리
  const placeholders = uniqueIds.map(() => '?').join(', ')
  const result = await db.execute({
    sql: `SELECT * FROM users WHERE id IN (${placeholders})`,
    args: uniqueIds
  })
  
  const userMap = new Map<string, User>()
  for (const row of result.rows) {
    userMap.set(row.id as string, {
      id: row.id as string,
      handle: row.handle as string,
      twitterHandle: row.twitterHandle as string,
      verified: row.verified === 1,
      createdAt: row.createdAt as string
    })
  }
  
  return userMap
}

// Types
export interface User {
  id: string
  handle: string
  twitterHandle: string
  verified: boolean
  createdAt: string
}

interface PendingVerification {
  code: string
  twitterHandle: string
  handle: string
  createdAt: string
  expiresAt: string
}
