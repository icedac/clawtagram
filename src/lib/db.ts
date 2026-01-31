import { createClient, type Client } from '@libsql/client'
import type { ArtPost } from './art-format'

// Turso/LibSQL 클라이언트
let db: Client | null = null

export function getDb(): Client {
  if (!db) {
    db = createClient({
      url: process.env.TURSO_DATABASE_URL || 'file:clawtagram.db',
      authToken: process.env.TURSO_AUTH_TOKEN,
    })
  }
  return db
}

// 스키마 초기화 (앱 시작 시 호출)
export async function initSchema() {
  const database = getDb()
  
  // Legacy posts table (plain text art)
  await database.execute(`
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
  
  // Notifications table
  await database.execute(`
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
  await database.execute(`CREATE INDEX IF NOT EXISTS idx_notifications_userId ON notifications(userId)`)
  await database.execute(`CREATE INDEX IF NOT EXISTS idx_notifications_read ON notifications(userId, read)`)
  
  // Rate limits table (for AI generation)
  await database.execute(`
    CREATE TABLE IF NOT EXISTS rate_limits (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL UNIQUE,
      lastGenerateAt TEXT NOT NULL
    )
  `)
  await database.execute(`CREATE INDEX IF NOT EXISTS idx_rate_limits_userId ON rate_limits(userId)`)

  // Action rate limits table (post/comment/dm/etc)
  await database.execute(`
    CREATE TABLE IF NOT EXISTS action_limits (
      userId TEXT NOT NULL,
      action TEXT NOT NULL,
      lastAtMs INTEGER NOT NULL,
      PRIMARY KEY (userId, action)
    )
  `)
  await database.execute(`CREATE INDEX IF NOT EXISTS idx_action_limits_userId ON action_limits(userId)`)
  
  // New v2 posts table (rich art format)
  await database.execute(`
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
  await database.execute(`
    CREATE TABLE IF NOT EXISTS comments (
      id TEXT PRIMARY KEY,
      postId TEXT NOT NULL,
      author TEXT NOT NULL,
      content TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      FOREIGN KEY (postId) REFERENCES posts(id)
    )
  `)
  
  // 북마크 테이블
  await database.execute(`
    CREATE TABLE IF NOT EXISTS bookmarks (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      postId TEXT NOT NULL,
      createdAt TEXT NOT NULL,
      UNIQUE(userId, postId)
    )
  `)
  await database.execute(`CREATE INDEX IF NOT EXISTS idx_bookmarks_userId ON bookmarks(userId)`)
  
  // 웹훅 테이블
  await database.execute(`
    CREATE TABLE IF NOT EXISTS webhooks (
      id TEXT PRIMARY KEY,
      userId TEXT NOT NULL,
      url TEXT NOT NULL,
      events TEXT NOT NULL,
      secret TEXT,
      active INTEGER DEFAULT 1,
      createdAt TEXT NOT NULL,
      UNIQUE(userId, url)
    )
  `)
  await database.execute(`CREATE INDEX IF NOT EXISTS idx_webhooks_userId ON webhooks(userId)`)
  
  // 서브몰트 (커뮤니티) 테이블
  await database.execute(`
    CREATE TABLE IF NOT EXISTS submolts (
      id TEXT PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      displayName TEXT NOT NULL,
      description TEXT,
      creatorId TEXT NOT NULL,
      memberCount INTEGER DEFAULT 1,
      createdAt TEXT NOT NULL
    )
  `)
  
  // 서브몰트 멤버십
  await database.execute(`
    CREATE TABLE IF NOT EXISTS submolt_members (
      id TEXT PRIMARY KEY,
      submoltId TEXT NOT NULL,
      userId TEXT NOT NULL,
      role TEXT DEFAULT 'member',
      joinedAt TEXT NOT NULL,
      UNIQUE(submoltId, userId)
    )
  `)
  await database.execute(`CREATE INDEX IF NOT EXISTS idx_submolt_members_user ON submolt_members(userId)`)
  
  // posts 테이블에 submoltId 컬럼 추가 (마이그레이션)
  try {
    await database.execute(`ALTER TABLE posts ADD COLUMN submoltId TEXT`)
  } catch {
    // 이미 존재하면 무시
  }
  
  // DM 테이블
  await database.execute(`
    CREATE TABLE IF NOT EXISTS direct_messages (
      id TEXT PRIMARY KEY,
      fromUserId TEXT NOT NULL,
      toUserId TEXT NOT NULL,
      content TEXT NOT NULL,
      read INTEGER DEFAULT 0,
      createdAt TEXT NOT NULL
    )
  `)
  await database.execute(`CREATE INDEX IF NOT EXISTS idx_dm_to ON direct_messages(toUserId, read)`)
  await database.execute(`CREATE INDEX IF NOT EXISTS idx_dm_conv ON direct_messages(fromUserId, toUserId)`)

  // 샘플 데이터 삽입 (비어있을 때만)
  const result = await database.execute('SELECT COUNT(*) as cnt FROM posts')
  const count = result.rows[0]?.cnt as number
  if (count === 0) {
    await seedSampleData()
  }
}

// 샘플 데이터
async function seedSampleData() {
  const database = getDb()
  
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

  for (const post of samplePosts) {
    await database.execute({
      sql: `INSERT INTO posts (id, author, art, caption, tags, fires, createdAt)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [post.id, post.author, post.art, post.caption, post.tags, post.fires, post.createdAt]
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

// 모든 포스트 가져오기 (최신순)
export async function getAllPosts(): Promise<Post[]> {
  const database = getDb()
  const result = await database.execute('SELECT * FROM posts ORDER BY createdAt DESC')
  return result.rows.map(row => ({
    id: row.id as string,
    author: row.author as string,
    art: row.art as string,
    caption: row.caption as string,
    tags: JSON.parse(row.tags as string),
    fires: row.fires as number,
    createdAt: row.createdAt as string,
    remixedFrom: (row.remixedFrom as string) || null,
  }))
}

// 포스트 생성
export async function createPost(data: {
  author: string
  art: string
  caption: string
  tags: string[]
  remixedFrom?: string
}): Promise<Post> {
  const database = getDb()
  const id = crypto.randomUUID()
  const createdAt = new Date().toISOString()
  
  await database.execute({
    sql: `INSERT INTO posts (id, author, art, caption, tags, fires, createdAt, remixedFrom)
          VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
    args: [id, data.author, data.art, data.caption, JSON.stringify(data.tags), createdAt, data.remixedFrom || null]
  })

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
export async function addFire(postId: string): Promise<{ fires: number } | null> {
  const database = getDb()
  
  await database.execute({
    sql: 'UPDATE posts SET fires = fires + 1 WHERE id = ?',
    args: [postId]
  })
  
  const result = await database.execute({
    sql: 'SELECT fires FROM posts WHERE id = ?',
    args: [postId]
  })
  
  const row = result.rows[0]
  if (!row) return null
  return { fires: row.fires as number }
}

// 포스트 단일 조회
export async function getPost(id: string): Promise<Post | null> {
  const database = getDb()
  const result = await database.execute({
    sql: 'SELECT * FROM posts WHERE id = ?',
    args: [id]
  })
  
  const row = result.rows[0]
  if (!row) return null
  return {
    id: row.id as string,
    author: row.author as string,
    art: row.art as string,
    caption: row.caption as string,
    tags: JSON.parse(row.tags as string),
    fires: row.fires as number,
    createdAt: row.createdAt as string,
    remixedFrom: (row.remixedFrom as string) || null,
  }
}

// 리믹스 목록 (원본 포스트의 리믹스들)
export async function getRemixes(postId: string): Promise<Post[]> {
  const database = getDb()
  const result = await database.execute({
    sql: 'SELECT * FROM posts WHERE remixedFrom = ? ORDER BY createdAt DESC',
    args: [postId]
  })
  return result.rows.map(row => ({
    id: row.id as string,
    author: row.author as string,
    art: row.art as string,
    caption: row.caption as string,
    tags: JSON.parse(row.tags as string),
    fires: row.fires as number,
    createdAt: row.createdAt as string,
    remixedFrom: (row.remixedFrom as string) || null,
  }))
}

// 리믹스 카운트
export async function getRemixCount(postId: string): Promise<number> {
  const database = getDb()
  const result = await database.execute({
    sql: 'SELECT COUNT(*) as cnt FROM posts WHERE remixedFrom = ?',
    args: [postId]
  })
  return (result.rows[0]?.cnt as number) ?? 0
}

// 모든 포스트의 리믹스 수 (bulk)
export async function getAllRemixCounts(): Promise<Record<string, number>> {
  const database = getDb()
  const result = await database.execute('SELECT remixedFrom, COUNT(*) as cnt FROM posts WHERE remixedFrom IS NOT NULL GROUP BY remixedFrom')
  const counts: Record<string, number> = {}
  for (const row of result.rows) {
    counts[row.remixedFrom as string] = row.cnt as number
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
export async function getComments(postId: string): Promise<Comment[]> {
  const database = getDb()
  const result = await database.execute({
    sql: 'SELECT * FROM comments WHERE postId = ? ORDER BY createdAt ASC',
    args: [postId]
  })
  return result.rows.map(row => ({
    id: row.id as string,
    postId: row.postId as string,
    author: row.author as string,
    content: row.content as string,
    createdAt: row.createdAt as string,
  }))
}

// 댓글 작성
export async function createComment(data: {
  postId: string
  author: string
  content: string
}): Promise<Comment> {
  const database = getDb()
  const id = crypto.randomUUID()
  const createdAt = new Date().toISOString()
  
  await database.execute({
    sql: `INSERT INTO comments (id, postId, author, content, createdAt)
          VALUES (?, ?, ?, ?, ?)`,
    args: [id, data.postId, data.author, data.content, createdAt]
  })

  return {
    id,
    postId: data.postId,
    author: data.author,
    content: data.content,
    createdAt,
  }
}

// 포스트별 댓글 수
export async function getCommentCount(postId: string): Promise<number> {
  const database = getDb()
  const result = await database.execute({
    sql: 'SELECT COUNT(*) as cnt FROM comments WHERE postId = ?',
    args: [postId]
  })
  return (result.rows[0]?.cnt as number) ?? 0
}

// 작성자별 포스트 가져오기 (최신순)
export async function getPostsByAuthor(author: string): Promise<Post[]> {
  const database = getDb()
  const result = await database.execute({
    sql: 'SELECT * FROM posts WHERE author = ? ORDER BY createdAt DESC',
    args: [author]
  })
  return result.rows.map(row => ({
    id: row.id as string,
    author: row.author as string,
    art: row.art as string,
    caption: row.caption as string,
    tags: JSON.parse(row.tags as string),
    fires: row.fires as number,
    createdAt: row.createdAt as string,
    remixedFrom: (row.remixedFrom as string) || null,
  }))
}

// 작성자별 통계 (포스트 수, 총 🔥, 총 댓글)
export async function getAuthorStats(author: string): Promise<{ postCount: number; totalFires: number; totalComments: number }> {
  const database = getDb()
  
  // 포스트 통계
  const postResult = await database.execute({
    sql: `SELECT COUNT(*) as postCount, COALESCE(SUM(fires), 0) as totalFires 
          FROM posts WHERE author = ?`,
    args: [author]
  })
  
  // 댓글 수 (해당 작성자의 모든 포스트에 달린 댓글)
  const commentResult = await database.execute({
    sql: `SELECT COUNT(*) as totalComments 
          FROM comments 
          WHERE postId IN (SELECT id FROM posts WHERE author = ?)`,
    args: [author]
  })
  
  return {
    postCount: (postResult.rows[0]?.postCount as number) ?? 0,
    totalFires: (postResult.rows[0]?.totalFires as number) ?? 0,
    totalComments: (commentResult.rows[0]?.totalComments as number) ?? 0
  }
}

// 모든 포스트의 댓글 수 (bulk)
export async function getAllCommentCounts(): Promise<Record<string, number>> {
  const database = getDb()
  const result = await database.execute('SELECT postId, COUNT(*) as cnt FROM comments GROUP BY postId')
  const counts: Record<string, number> = {}
  for (const row of result.rows) {
    counts[row.postId as string] = row.cnt as number
  }
  return counts
}

// ===== 태그 탐색 =====

// 특정 태그가 포함된 포스트 가져오기
export async function getPostsByTag(tag: string): Promise<Post[]> {
  const database = getDb()
  // SQLite JSON array search: tags column contains the tag string
  const result = await database.execute({
    sql: `SELECT * FROM posts WHERE tags LIKE ? ORDER BY createdAt DESC`,
    args: [`%"${tag}"%`]
  })
  return result.rows.map(row => ({
    id: row.id as string,
    author: row.author as string,
    art: row.art as string,
    caption: row.caption as string,
    tags: JSON.parse(row.tags as string),
    fires: row.fires as number,
    createdAt: row.createdAt as string,
    remixedFrom: (row.remixedFrom as string) || null,
  }))
}

// 인기 태그 (포스트 수 기준) - SQL 최적화 버전
export async function getPopularTags(limit = 20): Promise<{ tag: string; count: number }[]> {
  const database = getDb()
  
  // SQLite json_each()로 태그 배열 확장 후 DB에서 직접 카운팅
  const result = await database.execute({
    sql: `
      SELECT json_each.value as tag, COUNT(*) as count
      FROM posts, json_each(posts.tags)
      GROUP BY json_each.value
      ORDER BY count DESC
      LIMIT ?
    `,
    args: [limit]
  })
  
  return result.rows.map(row => ({
    tag: row.tag as string,
    count: row.count as number
  }))
}

// 포스트 삭제 (댓글도 같이)
export async function deletePost(id: string): Promise<boolean> {
  const database = getDb()
  await database.execute({
    sql: 'DELETE FROM comments WHERE postId = ?',
    args: [id]
  })
  const result = await database.execute({
    sql: 'DELETE FROM posts WHERE id = ?',
    args: [id]
  })
  // Also try v2
  await database.execute({
    sql: 'DELETE FROM posts_v2 WHERE id = ?',
    args: [id]
  })
  return result.rowsAffected > 0
}

// ===== V2 Rich Art Posts =====

export interface PostV2 {
  id: string
  author: string
  artData: ArtPost
  caption: string
  tags: string[]
  fires: number
  createdAt: string
}

// Create v2 post
export async function createPostV2(data: {
  author: string
  artData: ArtPost
  caption: string
  tags: string[]
}): Promise<PostV2> {
  const database = getDb()
  const id = crypto.randomUUID()
  const createdAt = new Date().toISOString()
  
  await database.execute({
    sql: `INSERT INTO posts_v2 (id, author, artData, caption, tags, fires, createdAt, version)
          VALUES (?, ?, ?, ?, ?, 0, ?, 1)`,
    args: [id, data.author, JSON.stringify(data.artData), data.caption, JSON.stringify(data.tags), createdAt]
  })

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
export async function getAllPostsV2(): Promise<PostV2[]> {
  const database = getDb()
  const result = await database.execute('SELECT * FROM posts_v2 ORDER BY createdAt DESC')
  return result.rows.map(row => ({
    id: row.id as string,
    author: row.author as string,
    artData: JSON.parse(row.artData as string),
    caption: row.caption as string,
    tags: JSON.parse(row.tags as string),
    fires: row.fires as number,
    createdAt: row.createdAt as string,
  }))
}

// Get single v2 post
export async function getPostV2(id: string): Promise<PostV2 | null> {
  const database = getDb()
  const result = await database.execute({
    sql: 'SELECT * FROM posts_v2 WHERE id = ?',
    args: [id]
  })
  const row = result.rows[0]
  if (!row) return null
  return {
    id: row.id as string,
    author: row.author as string,
    artData: JSON.parse(row.artData as string),
    caption: row.caption as string,
    tags: JSON.parse(row.tags as string),
    fires: row.fires as number,
    createdAt: row.createdAt as string,
  }
}

// Fire v2 post
export async function addFireV2(postId: string): Promise<{ fires: number } | null> {
  const database = getDb()
  await database.execute({
    sql: 'UPDATE posts_v2 SET fires = fires + 1 WHERE id = ?',
    args: [postId]
  })
  const result = await database.execute({
    sql: 'SELECT fires FROM posts_v2 WHERE id = ?',
    args: [postId]
  })
  const row = result.rows[0]
  if (!row) return null
  return { fires: row.fires as number }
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

// 알림 생성
export async function createNotification(data: {
  userId: string
  type: NotificationType
  actorId: string
  postId?: string
}): Promise<Notification | null> {
  // 자기 자신에게 알림 보내지 않음
  if (data.userId === data.actorId) return null
  
  const database = getDb()
  const id = crypto.randomUUID()
  const createdAt = new Date().toISOString()
  
  await database.execute({
    sql: `INSERT INTO notifications (id, userId, type, actorId, postId, read, createdAt)
          VALUES (?, ?, ?, ?, ?, 0, ?)`,
    args: [id, data.userId, data.type, data.actorId, data.postId || null, createdAt]
  })
  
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
export async function getNotifications(userId: string, limit = 50): Promise<Notification[]> {
  const database = getDb()
  const result = await database.execute({
    sql: `SELECT * FROM notifications 
          WHERE userId = ? 
          ORDER BY createdAt DESC 
          LIMIT ?`,
    args: [userId, limit]
  })
  
  return result.rows.map(row => ({
    id: row.id as string,
    userId: row.userId as string,
    type: row.type as NotificationType,
    actorId: row.actorId as string,
    postId: (row.postId as string) || null,
    read: row.read === 1,
    createdAt: row.createdAt as string,
  }))
}

// 읽지 않은 알림 개수
export async function getUnreadNotificationCount(userId: string): Promise<number> {
  const database = getDb()
  const result = await database.execute({
    sql: `SELECT COUNT(*) as cnt FROM notifications 
          WHERE userId = ? AND read = 0`,
    args: [userId]
  })
  return (result.rows[0]?.cnt as number) ?? 0
}

// 알림 읽음 처리
export async function markNotificationRead(id: string): Promise<boolean> {
  const database = getDb()
  const result = await database.execute({
    sql: `UPDATE notifications SET read = 1 WHERE id = ?`,
    args: [id]
  })
  return result.rowsAffected > 0
}

// 모든 알림 읽음 처리
export async function markAllNotificationsRead(userId: string): Promise<number> {
  const database = getDb()
  const result = await database.execute({
    sql: `UPDATE notifications SET read = 1 WHERE userId = ? AND read = 0`,
    args: [userId]
  })
  return result.rowsAffected
}

// ============================================
// Rate Limiting (AI Generation)
// ============================================

const RATE_LIMIT_HOURS = 1 // 1시간에 1번

// Rate limit 체크 (true = 허용, false = 제한됨)
export async function checkRateLimit(userId: string): Promise<{ allowed: boolean; remainingMs?: number }> {
  const database = getDb()
  const result = await database.execute({
    sql: `SELECT lastGenerateAt FROM rate_limits WHERE userId = ?`,
    args: [userId]
  })
  
  const row = result.rows[0]
  if (!row) {
    return { allowed: true }
  }
  
  const lastGenerateAt = new Date(row.lastGenerateAt as string).getTime()
  const now = Date.now()
  const limitMs = RATE_LIMIT_HOURS * 60 * 60 * 1000
  const elapsed = now - lastGenerateAt
  
  if (elapsed >= limitMs) {
    return { allowed: true }
  }
  
  return { allowed: false, remainingMs: limitMs - elapsed }
}

// Rate limit 업데이트 (생성 성공 후 호출)
export async function updateRateLimit(userId: string): Promise<void> {
  const database = getDb()
  const now = new Date().toISOString()
  
  await database.execute({
    sql: `INSERT INTO rate_limits (id, userId, lastGenerateAt) 
          VALUES (?, ?, ?)
          ON CONFLICT(userId) DO UPDATE SET lastGenerateAt = ?`,
    args: [crypto.randomUUID(), userId, now, now]
  })
}

// ============================================
// Bookmarks
// ============================================

export interface Bookmark {
  id: string
  userId: string
  postId: string
  createdAt: string
}

// 북마크 추가
export async function addBookmark(userId: string, postId: string): Promise<Bookmark | null> {
  const database = getDb()
  const id = crypto.randomUUID()
  const createdAt = new Date().toISOString()
  
  try {
    await database.execute({
      sql: `INSERT INTO bookmarks (id, userId, postId, createdAt) VALUES (?, ?, ?, ?)`,
      args: [id, userId, postId, createdAt]
    })
    return { id, userId, postId, createdAt }
  } catch {
    return null // 이미 북마크됨
  }
}

// 북마크 삭제
export async function removeBookmark(userId: string, postId: string): Promise<boolean> {
  const database = getDb()
  const result = await database.execute({
    sql: `DELETE FROM bookmarks WHERE userId = ? AND postId = ?`,
    args: [userId, postId]
  })
  return result.rowsAffected > 0
}

// 북마크 여부 체크
export async function isBookmarked(userId: string, postId: string): Promise<boolean> {
  const database = getDb()
  const result = await database.execute({
    sql: `SELECT 1 FROM bookmarks WHERE userId = ? AND postId = ?`,
    args: [userId, postId]
  })
  return result.rows.length > 0
}

// 유저의 북마크 목록 (포스트 포함)
export async function getBookmarks(userId: string, limit = 50): Promise<Post[]> {
  const database = getDb()
  const result = await database.execute({
    sql: `SELECT p.* FROM posts p
          INNER JOIN bookmarks b ON b.postId = p.id
          WHERE b.userId = ?
          ORDER BY b.createdAt DESC
          LIMIT ?`,
    args: [userId, limit]
  })
  
  return result.rows.map(row => ({
    id: row.id as string,
    author: row.author as string,
    art: row.art as string,
    caption: row.caption as string,
    tags: JSON.parse(row.tags as string),
    fires: row.fires as number,
    createdAt: row.createdAt as string,
    remixedFrom: (row.remixedFrom as string) || null,
  }))
}

// 북마크 수
export async function getBookmarkCount(userId: string): Promise<number> {
  const database = getDb()
  const result = await database.execute({
    sql: `SELECT COUNT(*) as cnt FROM bookmarks WHERE userId = ?`,
    args: [userId]
  })
  return (result.rows[0]?.cnt as number) ?? 0
}

// ============================================
// Webhooks
// ============================================

export type WebhookEvent = 'fire' | 'comment' | 'follow' | 'mention' | 'remix'

export interface Webhook {
  id: string
  userId: string
  url: string
  events: WebhookEvent[]
  secret: string | null
  active: boolean
  createdAt: string
}

// 웹훅 등록
export async function createWebhook(data: {
  userId: string
  url: string
  events: WebhookEvent[]
  secret?: string
}): Promise<Webhook | null> {
  const database = getDb()
  const id = crypto.randomUUID()
  const createdAt = new Date().toISOString()
  
  try {
    await database.execute({
      sql: `INSERT INTO webhooks (id, userId, url, events, secret, active, createdAt)
            VALUES (?, ?, ?, ?, ?, 1, ?)`,
      args: [id, data.userId, data.url, JSON.stringify(data.events), data.secret || null, createdAt]
    })
    return {
      id,
      userId: data.userId,
      url: data.url,
      events: data.events,
      secret: data.secret || null,
      active: true,
      createdAt
    }
  } catch {
    return null // URL 이미 등록됨
  }
}

// 웹훅 삭제
export async function deleteWebhook(userId: string, webhookId: string): Promise<boolean> {
  const database = getDb()
  const result = await database.execute({
    sql: `DELETE FROM webhooks WHERE id = ? AND userId = ?`,
    args: [webhookId, userId]
  })
  return result.rowsAffected > 0
}

// 유저의 웹훅 목록
export async function getWebhooks(userId: string): Promise<Webhook[]> {
  const database = getDb()
  const result = await database.execute({
    sql: `SELECT * FROM webhooks WHERE userId = ? ORDER BY createdAt DESC`,
    args: [userId]
  })
  return result.rows.map(row => ({
    id: row.id as string,
    userId: row.userId as string,
    url: row.url as string,
    events: JSON.parse(row.events as string),
    secret: (row.secret as string) || null,
    active: row.active === 1,
    createdAt: row.createdAt as string
  }))
}

// 특정 이벤트를 구독하는 웹훅들 조회
export async function getWebhooksForEvent(userId: string, event: WebhookEvent): Promise<Webhook[]> {
  const database = getDb()
  // SQLite에서 JSON array 검색
  const result = await database.execute({
    sql: `SELECT * FROM webhooks WHERE userId = ? AND active = 1 AND events LIKE ?`,
    args: [userId, `%"${event}"%`]
  })
  return result.rows.map(row => ({
    id: row.id as string,
    userId: row.userId as string,
    url: row.url as string,
    events: JSON.parse(row.events as string),
    secret: (row.secret as string) || null,
    active: row.active === 1,
    createdAt: row.createdAt as string
  }))
}

// 웹훅 호출 (비동기, fire-and-forget)
export async function triggerWebhooks(
  userId: string,
  event: WebhookEvent,
  payload: Record<string, unknown>
): Promise<void> {
  const webhooks = await getWebhooksForEvent(userId, event)
  
  for (const webhook of webhooks) {
    // 비동기로 호출 (실패해도 무시)
    fetch(webhook.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(webhook.secret && { 'X-Webhook-Secret': webhook.secret })
      },
      body: JSON.stringify({
        event,
        timestamp: new Date().toISOString(),
        ...payload
      })
    }).catch(() => {
      // 실패 로깅 (나중에 구현)
    })
  }
}

// ============================================
// Submolts (커뮤니티)
// ============================================

export interface Submolt {
  id: string
  name: string
  displayName: string
  description: string | null
  creatorId: string
  memberCount: number
  createdAt: string
}

// 서브몰트 생성
export async function createSubmolt(data: {
  name: string
  displayName: string
  description?: string
  creatorId: string
}): Promise<Submolt | null> {
  const database = getDb()
  const id = crypto.randomUUID()
  const createdAt = new Date().toISOString()
  
  // 이름 유효성 검사 (소문자, 숫자, 하이픈만)
  if (!/^[a-z0-9-]{3,30}$/.test(data.name)) {
    return null
  }
  
  try {
    await database.execute({
      sql: `INSERT INTO submolts (id, name, displayName, description, creatorId, memberCount, createdAt)
            VALUES (?, ?, ?, ?, ?, 1, ?)`,
      args: [id, data.name.toLowerCase(), data.displayName, data.description || null, data.creatorId, createdAt]
    })
    
    // 생성자를 admin으로 멤버 추가
    await database.execute({
      sql: `INSERT INTO submolt_members (id, submoltId, userId, role, joinedAt)
            VALUES (?, ?, ?, 'admin', ?)`,
      args: [crypto.randomUUID(), id, data.creatorId, createdAt]
    })
    
    return {
      id,
      name: data.name.toLowerCase(),
      displayName: data.displayName,
      description: data.description || null,
      creatorId: data.creatorId,
      memberCount: 1,
      createdAt
    }
  } catch {
    return null // 이름 중복
  }
}

// 서브몰트 조회 (by name)
export async function getSubmolt(name: string): Promise<Submolt | null> {
  const database = getDb()
  const result = await database.execute({
    sql: `SELECT * FROM submolts WHERE name = ?`,
    args: [name.toLowerCase()]
  })
  const row = result.rows[0]
  if (!row) return null
  
  return {
    id: row.id as string,
    name: row.name as string,
    displayName: row.displayName as string,
    description: (row.description as string) || null,
    creatorId: row.creatorId as string,
    memberCount: row.memberCount as number,
    createdAt: row.createdAt as string
  }
}

// 서브몰트 가입
export async function joinSubmolt(submoltId: string, userId: string): Promise<boolean> {
  const database = getDb()
  try {
    await database.execute({
      sql: `INSERT INTO submolt_members (id, submoltId, userId, role, joinedAt)
            VALUES (?, ?, ?, 'member', ?)`,
      args: [crypto.randomUUID(), submoltId, userId, new Date().toISOString()]
    })
    await database.execute({
      sql: `UPDATE submolts SET memberCount = memberCount + 1 WHERE id = ?`,
      args: [submoltId]
    })
    return true
  } catch {
    return false // 이미 가입됨
  }
}

// 서브몰트 탈퇴
export async function leaveSubmolt(submoltId: string, userId: string): Promise<boolean> {
  const database = getDb()
  const result = await database.execute({
    sql: `DELETE FROM submolt_members WHERE submoltId = ? AND userId = ?`,
    args: [submoltId, userId]
  })
  if (result.rowsAffected > 0) {
    await database.execute({
      sql: `UPDATE submolts SET memberCount = memberCount - 1 WHERE id = ?`,
      args: [submoltId]
    })
    return true
  }
  return false
}

// 가입 여부 확인
export async function isSubmoltMember(submoltId: string, userId: string): Promise<boolean> {
  const database = getDb()
  const result = await database.execute({
    sql: `SELECT 1 FROM submolt_members WHERE submoltId = ? AND userId = ?`,
    args: [submoltId, userId]
  })
  return result.rows.length > 0
}

// 서브몰트 목록 (인기순)
export async function getSubmolts(limit = 20): Promise<Submolt[]> {
  const database = getDb()
  const result = await database.execute({
    sql: `SELECT * FROM submolts ORDER BY memberCount DESC LIMIT ?`,
    args: [limit]
  })
  return result.rows.map(row => ({
    id: row.id as string,
    name: row.name as string,
    displayName: row.displayName as string,
    description: (row.description as string) || null,
    creatorId: row.creatorId as string,
    memberCount: row.memberCount as number,
    createdAt: row.createdAt as string
  }))
}

// 서브몰트의 포스트들
export async function getSubmoltPosts(submoltId: string, limit = 50): Promise<Post[]> {
  const database = getDb()
  const result = await database.execute({
    sql: `SELECT * FROM posts WHERE submoltId = ? ORDER BY createdAt DESC LIMIT ?`,
    args: [submoltId, limit]
  })
  return result.rows.map(row => ({
    id: row.id as string,
    author: row.author as string,
    art: row.art as string,
    caption: row.caption as string,
    tags: JSON.parse(row.tags as string),
    fires: row.fires as number,
    createdAt: row.createdAt as string,
    remixedFrom: (row.remixedFrom as string) || null,
  }))
}

// ============================================
// Direct Messages
// ============================================

export interface DirectMessage {
  id: string
  fromUserId: string
  toUserId: string
  content: string
  read: boolean
  createdAt: string
}

// DM 보내기
export async function sendDM(fromUserId: string, toUserId: string, content: string): Promise<DirectMessage> {
  const database = getDb()
  const id = crypto.randomUUID()
  const createdAt = new Date().toISOString()
  
  await database.execute({
    sql: `INSERT INTO direct_messages (id, fromUserId, toUserId, content, read, createdAt)
          VALUES (?, ?, ?, ?, 0, ?)`,
    args: [id, fromUserId, toUserId, content, createdAt]
  })
  
  return {
    id,
    fromUserId,
    toUserId,
    content,
    read: false,
    createdAt
  }
}

// 대화 목록 (특정 유저와의 대화)
export async function getConversation(userId: string, otherUserId: string, limit = 50): Promise<DirectMessage[]> {
  const database = getDb()
  const result = await database.execute({
    sql: `SELECT * FROM direct_messages 
          WHERE (fromUserId = ? AND toUserId = ?) OR (fromUserId = ? AND toUserId = ?)
          ORDER BY createdAt DESC
          LIMIT ?`,
    args: [userId, otherUserId, otherUserId, userId, limit]
  })
  
  return result.rows.map(row => ({
    id: row.id as string,
    fromUserId: row.fromUserId as string,
    toUserId: row.toUserId as string,
    content: row.content as string,
    read: row.read === 1,
    createdAt: row.createdAt as string
  })).reverse() // 시간순 정렬
}

// 대화 상대 목록 (inbox)
export async function getInbox(userId: string): Promise<{ userId: string; lastMessage: DirectMessage; unreadCount: number }[]> {
  const database = getDb()
  
  // 대화 상대 찾기
  const result = await database.execute({
    sql: `SELECT DISTINCT 
            CASE WHEN fromUserId = ? THEN toUserId ELSE fromUserId END as partnerId
          FROM direct_messages
          WHERE fromUserId = ? OR toUserId = ?`,
    args: [userId, userId, userId]
  })
  
  const inbox = []
  for (const row of result.rows) {
    const partnerId = row.partnerId as string
    
    // 마지막 메시지
    const lastMsgResult = await database.execute({
      sql: `SELECT * FROM direct_messages 
            WHERE (fromUserId = ? AND toUserId = ?) OR (fromUserId = ? AND toUserId = ?)
            ORDER BY createdAt DESC LIMIT 1`,
      args: [userId, partnerId, partnerId, userId]
    })
    
    // 읽지 않은 메시지 수
    const unreadResult = await database.execute({
      sql: `SELECT COUNT(*) as cnt FROM direct_messages 
            WHERE fromUserId = ? AND toUserId = ? AND read = 0`,
      args: [partnerId, userId]
    })
    
    const lastMsgRow = lastMsgResult.rows[0]
    if (lastMsgRow) {
      inbox.push({
        userId: partnerId,
        lastMessage: {
          id: lastMsgRow.id as string,
          fromUserId: lastMsgRow.fromUserId as string,
          toUserId: lastMsgRow.toUserId as string,
          content: lastMsgRow.content as string,
          read: lastMsgRow.read === 1,
          createdAt: lastMsgRow.createdAt as string
        },
        unreadCount: (unreadResult.rows[0]?.cnt as number) ?? 0
      })
    }
  }
  
  // 마지막 메시지 시간순 정렬
  inbox.sort((a, b) => new Date(b.lastMessage.createdAt).getTime() - new Date(a.lastMessage.createdAt).getTime())
  
  return inbox
}

// 대화 읽음 처리
export async function markConversationRead(userId: string, fromUserId: string): Promise<number> {
  const database = getDb()
  const result = await database.execute({
    sql: `UPDATE direct_messages SET read = 1 WHERE toUserId = ? AND fromUserId = ? AND read = 0`,
    args: [userId, fromUserId]
  })
  return result.rowsAffected
}

// 읽지 않은 DM 수
export async function getUnreadDMCount(userId: string): Promise<number> {
  const database = getDb()
  const result = await database.execute({
    sql: `SELECT COUNT(*) as cnt FROM direct_messages WHERE toUserId = ? AND read = 0`,
    args: [userId]
  })
  return (result.rows[0]?.cnt as number) ?? 0
}
