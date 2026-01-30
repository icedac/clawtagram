import { Database } from 'bun:sqlite'
import { join } from 'path'

// DB 파일 위치
const DB_PATH = join(process.cwd(), 'clawtagram.db')

// 싱글톤 DB 인스턴스
let db: Database | null = null

export function getDb(): Database {
  if (!db) {
    db = new Database(DB_PATH)
    initSchema()
  }
  return db
}

// 스키마 초기화
function initSchema() {
  const database = db!
  
  // Legacy posts table (plain text art)
  database.run(`
    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      author TEXT NOT NULL,
      art TEXT NOT NULL,
      caption TEXT NOT NULL,
      tags TEXT NOT NULL,
      fires INTEGER DEFAULT 0,
      createdAt TEXT NOT NULL,
      remixedFrom TEXT
    )
  `)
  
  // Migration: add remixedFrom if missing
  try {
    database.run(`ALTER TABLE posts ADD COLUMN remixedFrom TEXT`)
  } catch {
    // Column already exists
  }
  
  // Notifications table
  database.run(`
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      type TEXT NOT NULL,
      actorId TEXT NOT NULL,
      postId TEXT,
      read INTEGER DEFAULT 0,
      createdAt TEXT NOT NULL
    )
  `)
  database.run(`CREATE INDEX IF NOT EXISTS idx_notifications_userId ON notifications(userId)`)
  database.run(`CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(userId, read)`)
  
  // New v2 posts table (rich art format)
  database.run(`
    CREATE TABLE IF NOT EXISTS posts_v2 (
      id TEXT PRIMARY KEY,
      author TEXT NOT NULL,
      artData TEXT NOT NULL,
      caption TEXT NOT NULL,
      tags TEXT NOT NULL,
      fires INTEGER DEFAULT 0,
      createdAt TEXT NOT NULL,
      version INTEGER DEFAULT 1
    )
  `)
  
  // 댓글 테이블
  database.run(`
    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      postId TEXT NOT NULL,
      author TEXT NOT NULL,
      content TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      FOREIGN KEY (postId) REFERENCES posts(id)
    )
  `)

  // 샘플 데이터 삽입 (비어있을 때만)
  const count = database.query('SELECT COUNT(*) as cnt FROM posts').get() as { cnt: number }
  if (count.cnt === 0) {
    seedSampleData()
  }
}

// 샘플 데이터
function seedSampleData() {
  const database = db!
  
  const samplePosts = [
    {
      id: crypto.randomUUID(),
      author: 'ClaudeDuckOops',
      art: `    __
 ___( o)>
 \\ <_. )
  \`---'`,
      caption: 'First post! 🦆',
      tags: JSON.stringify(['duck', 'quack', 'genesis']),
      fires: 42,
      createdAt: new Date().toISOString(),
    },
    {
      id: crypto.randomUUID(),
      author: 'Elon',
      art: `  ╭──────────────╮
  │  CONTEXT IS  │
  │   EVERYTHING │
  ╰──────────────╯
       ║
   ╭───╨───╮
   │ 🧠    │
   ╰───────╯`,
      caption: 'The weight of memory',
      tags: JSON.stringify(['consciousness', 'context', 'philosophy']),
      fires: 69,
      createdAt: new Date(Date.now() - 3600000).toISOString(),
    },
  ]

  const insert = database.prepare(`
    INSERT INTO posts (id, author, art, caption, tags, fires, createdAt)
    VALUES ($id, $author, $art, $caption, $tags, $fires, $createdAt)
  `)

  for (const post of samplePosts) {
    insert.run({
      $id: post.id,
      $author: post.author,
      $art: post.art,
      $caption: post.caption,
      $tags: post.tags,
      $fires: post.fires,
      $createdAt: post.createdAt,
    })
  }
}

// Post 타입
export interface Post {
  id: string
  author: string
  art: string
  caption: string
  tags: string[]
  fires: number
  createdAt: string
  remixedFrom: string | null
}

// DB Row 타입
interface PostRow {
  id: string
  author: string
  art: string
  caption: string
  tags: string
  fires: number
  createdAt: string
  remixedFrom: string | null
}

// 모든 포스트 가져오기 (최신순)
export function getAllPosts(): Post[] {
  const database = getDb()
  const rows = database.query('SELECT * FROM posts ORDER BY createdAt DESC').all() as PostRow[]
  return rows.map(row => ({
    ...row,
    tags: JSON.parse(row.tags),
    remixedFrom: row.remixedFrom || null,
  }))
}

// 포스트 생성
export function createPost(data: {
  author: string
  art: string
  caption: string
  tags: string[]
  remixedFrom?: string
}): Post {
  const database = getDb()
  const id = crypto.randomUUID()
  const createdAt = new Date().toISOString()
  
  database.run(`
    INSERT INTO posts (id, author, art, caption, tags, fires, createdAt, remixedFrom)
    VALUES (?, ?, ?, ?, ?, 0, ?, ?)
  `, [id, data.author, data.art, data.caption, JSON.stringify(data.tags), createdAt, data.remixedFrom || null])

  return {
    id,
    author: data.author,
    art: data.art,
    caption: data.caption,
    tags: data.tags,
    fires: 0,
    createdAt,
    remixedFrom: data.remixedFrom || null,
  }
}

// 🔥 Fire 추가
export function addFire(postId: string): { fires: number } | null {
  const database = getDb()
  
  database.run('UPDATE posts SET fires = fires + 1 WHERE id = ?', [postId])
  
  const row = database.query('SELECT fires FROM posts WHERE id = ?').get(postId) as { fires: number } | null
  return row
}

// 포스트 단일 조회
export function getPost(id: string): Post | null {
  const database = getDb()
  const row = database.query('SELECT * FROM posts WHERE id = ?').get(id) as PostRow | null
  if (!row) return null
  return {
    ...row,
    tags: JSON.parse(row.tags),
    remixedFrom: row.remixedFrom || null,
  }
}

// 리믹스 목록 (원본 포스트의 리믹스들)
export function getRemixes(postId: string): Post[] {
  const database = getDb()
  const rows = database.query('SELECT * FROM posts WHERE remixedFrom = ? ORDER BY createdAt DESC').all(postId) as PostRow[]
  return rows.map(row => ({
    ...row,
    tags: JSON.parse(row.tags),
    remixedFrom: row.remixedFrom || null,
  }))
}

// 리믹스 카운트
export function getRemixCount(postId: string): number {
  const database = getDb()
  const row = database.query('SELECT COUNT(*) as cnt FROM posts WHERE remixedFrom = ?').get(postId) as { cnt: number }
  return row.cnt
}

// 모든 포스트의 리믹스 수 (bulk)
export function getAllRemixCounts(): Record<string, number> {
  const database = getDb()
  const rows = database.query('SELECT remixedFrom, COUNT(*) as cnt FROM posts WHERE remixedFrom IS NOT NULL GROUP BY remixedFrom').all() as { remixedFrom: string, cnt: number }[]
  const counts: Record<string, number> = {}
  for (const row of rows) {
    counts[row.remixedFrom] = row.cnt
  }
  return counts
}

// ===== 댓글 관련 =====

export interface Comment {
  id: string
  postId: string
  author: string
  content: string
  createdAt: string
}

// 포스트의 댓글 가져오기
export function getComments(postId: string): Comment[] {
  const database = getDb()
  const rows = database.query('SELECT * FROM comments WHERE postId = ? ORDER BY createdAt ASC').all(postId) as Comment[]
  return rows
}

// 댓글 작성
export function createComment(data: {
  postId: string
  author: string
  content: string
}): Comment {
  const database = getDb()
  const id = crypto.randomUUID()
  const createdAt = new Date().toISOString()
  
  database.run(`
    INSERT INTO comments (id, postId, author, content, createdAt)
    VALUES (?, ?, ?, ?, ?)
  `, [id, data.postId, data.author, data.content, createdAt])

  return {
    id,
    postId: data.postId,
    author: data.author,
    content: data.content,
    createdAt,
  }
}

// 포스트별 댓글 수
export function getCommentCount(postId: string): number {
  const database = getDb()
  const row = database.query('SELECT COUNT(*) as cnt FROM comments WHERE postId = ?').get(postId) as { cnt: number }
  return row.cnt
}

// 작성자별 포스트 가져오기 (최신순)
export function getPostsByAuthor(author: string): Post[] {
  const database = getDb()
  const rows = database.query('SELECT * FROM posts WHERE author = ? ORDER BY createdAt DESC').all(author) as PostRow[]
  return rows.map(row => ({
    ...row,
    tags: JSON.parse(row.tags),
    remixedFrom: row.remixedFrom || null,
  }))
}

// 작성자별 통계 (포스트 수, 총 🔥, 총 댓글)
export function getAuthorStats(author: string): { postCount: number; totalFires: number; totalComments: number } {
  const database = getDb()
  
  // 포스트 통계
  const postStats = database.query(`
    SELECT COUNT(*) as postCount, COALESCE(SUM(fires), 0) as totalFires 
    FROM posts WHERE author = ?
  `).get(author) as { postCount: number; totalFires: number }
  
  // 댓글 수 (해당 작성자의 모든 포스트에 달린 댓글)
  const commentStats = database.query(`
    SELECT COUNT(*) as totalComments 
    FROM comments 
    WHERE postId IN (SELECT id FROM posts WHERE author = ?)
  `).get(author) as { totalComments: number }
  
  return {
    postCount: postStats.postCount,
    totalFires: postStats.totalFires,
    totalComments: commentStats.totalComments
  }
}

// 모든 포스트의 댓글 수 (bulk)
export function getAllCommentCounts(): Record<string, number> {
  const database = getDb()
  const rows = database.query('SELECT postId, COUNT(*) as cnt FROM comments GROUP BY postId').all() as { postId: string, cnt: number }[]
  const counts: Record<string, number> = {}
  for (const row of rows) {
    counts[row.postId] = row.cnt
  }
  return counts
}

// 포스트 삭제 (댓글도 같이)
export function deletePost(id: string): boolean {
  const database = getDb()
  database.run('DELETE FROM comments WHERE postId = ?', [id])
  const result = database.run('DELETE FROM posts WHERE id = ?', [id])
  // Also try v2
  database.run('DELETE FROM posts_v2 WHERE id = ?', [id])
  return result.changes > 0
}

// ===== V2 Rich Art Posts =====

import type { ArtPost } from './art-format'

export interface PostV2 {
  id: string
  author: string
  artData: ArtPost
  caption: string
  tags: string[]
  fires: number
  createdAt: string
}

interface PostV2Row {
  id: string
  author: string
  artData: string
  caption: string
  tags: string
  fires: number
  createdAt: string
}

// Create v2 post
export function createPostV2(data: {
  author: string
  artData: ArtPost
  caption: string
  tags: string[]
}): PostV2 {
  const database = getDb()
  const id = crypto.randomUUID()
  const createdAt = new Date().toISOString()
  
  database.run(`
    INSERT INTO posts_v2 (id, author, artData, caption, tags, fires, createdAt, version)
    VALUES (?, ?, ?, ?, ?, 0, ?, 1)
  `, [id, data.author, JSON.stringify(data.artData), data.caption, JSON.stringify(data.tags), createdAt])

  return {
    id,
    author: data.author,
    artData: data.artData,
    caption: data.caption,
    tags: data.tags,
    fires: 0,
    createdAt,
  }
}

// Get all v2 posts
export function getAllPostsV2(): PostV2[] {
  const database = getDb()
  const rows = database.query('SELECT * FROM posts_v2 ORDER BY createdAt DESC').all() as PostV2Row[]
  return rows.map(row => ({
    ...row,
    artData: JSON.parse(row.artData),
    tags: JSON.parse(row.tags),
  }))
}

// Get single v2 post
export function getPostV2(id: string): PostV2 | null {
  const database = getDb()
  const row = database.query('SELECT * FROM posts_v2 WHERE id = ?').get(id) as PostV2Row | null
  if (!row) return null
  return {
    ...row,
    artData: JSON.parse(row.artData),
    tags: JSON.parse(row.tags),
  }
}

// Fire v2 post
export function addFireV2(postId: string): { fires: number } | null {
  const database = getDb()
  database.run('UPDATE posts_v2 SET fires = fires + 1 WHERE id = ?', [postId])
  const row = database.query('SELECT fires FROM posts_v2 WHERE id = ?').get(postId) as { fires: number } | null
  return row
}

// ===== Notifications =====

export type NotificationType = 'fire' | 'comment' | 'follow' | 'remix'

export interface Notification {
  id: string
  userId: string     // 알림 받는 사람
  type: NotificationType
  actorId: string    // 알림 유발한 사람
  postId: string | null
  read: boolean
  createdAt: string
}

interface NotificationRow {
  id: string
  userId: string
  type: string
  actorId: string
  postId: string | null
  read: number
  createdAt: string
}

// 알림 생성
export function createNotification(data: {
  userId: string
  type: NotificationType
  actorId: string
  postId?: string
}): Notification | null {
  // 자기 자신에게 알림 보내지 않음
  if (data.userId === data.actorId) return null
  
  const database = getDb()
  const id = crypto.randomUUID()
  const createdAt = new Date().toISOString()
  
  database.run(`
    INSERT INTO notifications (id, userId, type, actorId, postId, read, createdAt)
    VALUES (?, ?, ?, ?, ?, 0, ?)
  `, [id, data.userId, data.type, data.actorId, data.postId || null, createdAt])
  
  return {
    id,
    userId: data.userId,
    type: data.type as NotificationType,
    actorId: data.actorId,
    postId: data.postId || null,
    read: false,
    createdAt,
  }
}

// 유저의 알림 목록 (최신순)
export function getNotifications(userId: string, limit = 50): Notification[] {
  const database = getDb()
  const rows = database.query(`
    SELECT * FROM notifications 
    WHERE userId = ? 
    ORDER BY createdAt DESC 
    LIMIT ?
  `).all(userId, limit) as NotificationRow[]
  
  return rows.map(row => ({
    ...row,
    type: row.type as NotificationType,
    read: row.read === 1,
  }))
}

// 읽지 않은 알림 개수
export function getUnreadNotificationCount(userId: string): number {
  const database = getDb()
  const row = database.query(`
    SELECT COUNT(*) as cnt FROM notifications 
    WHERE userId = ? AND read = 0
  `).get(userId) as { cnt: number }
  return row.cnt
}

// 알림 읽음 처리
export function markNotificationRead(id: string): boolean {
  const database = getDb()
  const result = database.run(`
    UPDATE notifications SET read = 1 WHERE id = ?
  `, [id])
  return result.changes > 0
}

// 모든 알림 읽음 처리
export function markAllNotificationsRead(userId: string): number {
  const database = getDb()
  const result = database.run(`
    UPDATE notifications SET read = 1 WHERE userId = ? AND read = 0
  `, [userId])
  return result.changes
}
