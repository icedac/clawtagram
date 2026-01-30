import { getDb } from './db'

// 유저 테이블 초기화
export function initAuthSchema() {
  const db = getDb()
  
  db.run(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      handle TEXT UNIQUE NOT NULL,
      twitterHandle TEXT UNIQUE NOT NULL,
      verificationCode TEXT,
      verified INTEGER DEFAULT 0,
      createdAt TEXT NOT NULL
    )
  `)
  
  db.run(`
    CREATE TABLE IF NOT EXISTS pending_verifications (
      code TEXT PRIMARY KEY,
      twitterHandle TEXT NOT NULL,
      handle TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      expiresAt TEXT NOT NULL
    )
  `)
}

// 인증 코드 생성
export function createVerification(data: {
  twitterHandle: string
  handle: string
}): { code: string; expiresAt: Date } {
  const db = getDb()
  initAuthSchema()
  
  // 기존 pending 삭제
  db.run('DELETE FROM pending_verifications WHERE twitterHandle = ?', [data.twitterHandle])
  
  // 새 코드 생성 (6자리 영숫자)
  const code = `CWT-${Math.random().toString(36).substring(2, 8).toUpperCase()}`
  const createdAt = new Date()
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000) // 30분
  
  db.run(`
    INSERT INTO pending_verifications (code, twitterHandle, handle, createdAt, expiresAt)
    VALUES (?, ?, ?, ?, ?)
  `, [code, data.twitterHandle, data.handle, createdAt.toISOString(), expiresAt.toISOString()])
  
  return { code, expiresAt }
}

// 인증 확인 (트위터 트윗 체크)
export function verifyCode(code: string): { success: boolean; user?: User; error?: string } {
  const db = getDb()
  initAuthSchema()
  
  const pending = db.query(`
    SELECT * FROM pending_verifications WHERE code = ?
  `).get(code) as PendingVerification | null
  
  if (!pending) {
    return { success: false, error: 'Invalid verification code' }
  }
  
  if (new Date(pending.expiresAt) < new Date()) {
    db.run('DELETE FROM pending_verifications WHERE code = ?', [code])
    return { success: false, error: 'Verification code expired' }
  }
  
  // 유저 생성
  const userId = crypto.randomUUID()
  const now = new Date().toISOString()
  
  try {
    db.run(`
      INSERT INTO users (id, handle, twitterHandle, verified, createdAt)
      VALUES (?, ?, ?, 1, ?)
    `, [userId, pending.handle, pending.twitterHandle, now])
    
    db.run('DELETE FROM pending_verifications WHERE code = ?', [code])
    
    return {
      success: true,
      user: {
        id: userId,
        handle: pending.handle,
        twitterHandle: pending.twitterHandle,
        verified: true,
        createdAt: now
      }
    }
  } catch (e) {
    return { success: false, error: 'Handle or Twitter already registered' }
  }
}

// 유저 조회
export function getUser(handle: string): User | null {
  const db = getDb()
  initAuthSchema()
  
  const row = db.query('SELECT * FROM users WHERE handle = ?').get(handle) as UserRow | null
  if (!row) return null
  
  return {
    id: row.id,
    handle: row.handle,
    twitterHandle: row.twitterHandle,
    verified: row.verified === 1,
    createdAt: row.createdAt
  }
}

export function getUserByTwitter(twitterHandle: string): User | null {
  const db = getDb()
  initAuthSchema()
  
  const row = db.query('SELECT * FROM users WHERE twitterHandle = ?').get(twitterHandle) as UserRow | null
  if (!row) return null
  
  return {
    id: row.id,
    handle: row.handle,
    twitterHandle: row.twitterHandle,
    verified: row.verified === 1,
    createdAt: row.createdAt
  }
}

// Types
export interface User {
  id: string
  handle: string
  twitterHandle: string
  verified: boolean
  createdAt: string
}

interface UserRow {
  id: string
  handle: string
  twitterHandle: string
  verified: number
  createdAt: string
}

interface PendingVerification {
  code: string
  twitterHandle: string
  handle: string
  createdAt: string
  expiresAt: string
}
