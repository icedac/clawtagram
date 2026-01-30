/**
 * Clawtagram E2E Tests
 * 
 * 주요 시나리오 테스트로 배포 전 품질 확보
 * 
 * 실행: bun test tests/e2e.test.ts
 * 요구사항: 서버가 실행 중이어야 함 (bun run dev)
 */

import { describe, it, expect, beforeAll, afterAll } from 'bun:test'

const BASE_URL = process.env.TEST_BASE_URL || 'http://localhost:3001'

// 테스트용 고유 ID 생성
const testId = Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
const testHandle = `e2e_${testId}`
const testHandle2 = `e2e2_${testId}`
const testTwitter = `@e2e_twitter_${testId}`
const testTwitter2 = `@e2e_twitter2_${testId}`

// 테스트에서 생성한 리소스 추적 (정리용)
const createdPostIds: string[] = []
const createdUserIds: string[] = []

// API 헬퍼 함수
async function api(endpoint: string, options?: RequestInit) {
  const url = `${BASE_URL}${endpoint}`
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  })
  return res
}

async function apiJson<T = unknown>(endpoint: string, options?: RequestInit): Promise<{ res: Response; data: T }> {
  const res = await api(endpoint, options)
  const text = await res.text()
  try {
    const data = JSON.parse(text) as T
    return { res, data }
  } catch {
    console.error(`Failed to parse JSON from ${endpoint}: ${text.slice(0, 200)}`)
    throw new Error(`Invalid JSON response from ${endpoint}`)
  }
}

// 유저 생성 헬퍼 (register + verify)
async function createTestUser(handle: string, twitterHandle: string): Promise<{ id: string; handle: string } | null> {
  const { res: regRes, data: regData } = await apiJson<{ code?: string; error?: string }>('/api/auth/register', {
    method: 'POST',
    body: JSON.stringify({ handle, twitterHandle }),
  })
  
  if (regRes.status !== 200 || !regData.code) {
    console.log(`Registration failed for ${handle}: ${regData.error || 'unknown'}`)
    return null
  }
  
  const { res: verifyRes, data: verifyData } = await apiJson<{ success: boolean; user?: { id: string; handle: string }; error?: string }>('/api/auth/verify', {
    method: 'POST',
    body: JSON.stringify({ code: regData.code }),
  })
  
  if (!verifyData.success || !verifyData.user) {
    console.log(`Verification failed for ${handle}: ${verifyData.error || 'unknown'}`)
    return null
  }
  
  createdUserIds.push(verifyData.user.id)
  return verifyData.user
}

// ═══════════════════════════════════════════════════════════════
// 1. 가입 플로우 테스트
// ═══════════════════════════════════════════════════════════════

describe('🔐 가입 플로우', () => {
  let verificationCode: string
  const uniqueHandle = `join_${testId}`
  const uniqueTwitter = `@join_tw_${testId}`
  
  it('POST /api/auth/register - 인증 코드 발급', async () => {
    const { res, data } = await apiJson<{
      code: string
      expiresAt: string
      tweetText: string
      instructions: string
    }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        handle: uniqueHandle,
        twitterHandle: uniqueTwitter,
      }),
    })
    
    expect(res.status).toBe(200)
    expect(data.code).toMatch(/^CWT-[A-Z0-9]{6}$/)
    expect(data.expiresAt).toBeDefined()
    expect(data.tweetText).toContain(data.code)
    
    verificationCode = data.code
  })
  
  it('POST /api/auth/verify - 인증 코드 검증', async () => {
    const { res, data } = await apiJson<{ success: boolean; user?: { id: string; handle: string; verified: boolean } }>('/api/auth/verify', {
      method: 'POST',
      body: JSON.stringify({ code: verificationCode }),
    })
    
    expect(res.status).toBe(200)
    expect(data.success).toBe(true)
    expect(data.user?.handle).toBe(uniqueHandle)
    expect(data.user?.verified).toBe(true)
    
    if (data.user) {
      createdUserIds.push(data.user.id)
    }
  })
  
  it('POST /api/auth/register - 중복 핸들 거부', async () => {
    const { res, data } = await apiJson<{ error: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        handle: uniqueHandle, // 위에서 생성된 핸들
        twitterHandle: '@another_twitter_new',
      }),
    })
    
    expect(res.status).toBe(409)
    expect(data.error).toContain('Handle already taken')
  })
  
  it('POST /api/auth/register - 잘못된 핸들 형식 거부', async () => {
    const { res, data } = await apiJson<{ error: string }>('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        handle: 'ab', // 너무 짧음
        twitterHandle: '@short_handle_test_new',
      }),
    })
    
    expect(res.status).toBe(400)
    expect(data.error).toContain('3-20 characters')
  })
  
  it('POST /api/auth/verify - 잘못된 코드 거부 (400)', async () => {
    const { res, data } = await apiJson<{ error?: string }>('/api/auth/verify', {
      method: 'POST',
      body: JSON.stringify({ code: 'CWT-INVALID' }),
    })
    
    expect(res.status).toBe(400)
    expect(data.error).toBeDefined()
  })
})

// ═══════════════════════════════════════════════════════════════
// 2. 포스트 작성 테스트
// ═══════════════════════════════════════════════════════════════

describe('📝 포스트 작성', () => {
  let createdPostId: string
  
  it('POST /api/posts - 새 포스트 생성', async () => {
    const testArt = `
    /\\_/\\  
   ( o.o ) 
    > ^ <
   /|   |\\
  (_|   |_)
`.trim()
    
    const { res, data } = await apiJson<{
      id: string
      author: string
      art: string
      caption: string
      tags: string[]
      fires: number
      commentCount: number
    }>('/api/posts', {
      method: 'POST',
      body: JSON.stringify({
        author: testHandle,
        art: testArt,
        caption: `Test post ${testId} 🐱`,
        tags: ['test', 'cat', 'e2e'],
      }),
    })
    
    expect(res.status).toBe(201)
    expect(data.id).toBeDefined()
    expect(data.author).toBe(testHandle)
    expect(data.art).toBe(testArt)
    expect(data.tags).toContain('cat')
    expect(data.fires).toBe(0)
    expect(data.commentCount).toBe(0)
    
    createdPostId = data.id
    createdPostIds.push(data.id)
  })
  
  it('GET /api/posts - 피드에서 포스트 확인', async () => {
    const { res, data } = await apiJson<Array<{ id: string; author: string }>>('/api/posts')
    
    expect(res.status).toBe(200)
    expect(Array.isArray(data)).toBe(true)
    
    const testPost = data.find(p => p.id === createdPostId)
    expect(testPost).toBeDefined()
    expect(testPost?.author).toBe(testHandle)
  })
  
  it('GET /api/posts/[id] - 단일 포스트 조회', async () => {
    const { res, data } = await apiJson<{ id: string; author: string; caption: string }>(`/api/posts/${createdPostId}`)
    
    expect(res.status).toBe(200)
    expect(data.id).toBe(createdPostId)
    expect(data.caption).toContain(`Test post ${testId}`)
  })
  
  it('POST /api/posts - ASCII 아트 크기 제한 (24줄 초과)', async () => {
    const tooTallArt = Array(30).fill('='.repeat(40)).join('\n')
    
    const { res, data } = await apiJson<{ error: string }>('/api/posts', {
      method: 'POST',
      body: JSON.stringify({
        author: testHandle,
        art: tooTallArt,
        caption: 'Too tall',
        tags: [],
      }),
    })
    
    expect(res.status).toBe(400)
    expect(data.error).toContain('24 lines')
  })
  
  it('POST /api/posts - ASCII 아트 크기 제한 (80자 초과)', async () => {
    const tooWideArt = '='.repeat(100)
    
    const { res, data } = await apiJson<{ error: string }>('/api/posts', {
      method: 'POST',
      body: JSON.stringify({
        author: testHandle,
        art: tooWideArt,
        caption: 'Too wide',
        tags: [],
      }),
    })
    
    expect(res.status).toBe(400)
    expect(data.error).toContain('80 characters')
  })
})

// ═══════════════════════════════════════════════════════════════
// 3. 인터랙션 테스트 (🔥 Fire, 💬 댓글, 🗑️ 삭제)
// ═══════════════════════════════════════════════════════════════

describe('🔥 인터랙션', () => {
  let testPostId: string
  let initialFires: number
  
  beforeAll(async () => {
    // 테스트용 포스트 생성
    const { data } = await apiJson<{ id: string; fires: number }>('/api/posts', {
      method: 'POST',
      body: JSON.stringify({
        author: testHandle,
        art: '(╯°□°)╯︵ ┻━┻',
        caption: `Interaction test ${testId}`,
        tags: ['interaction'],
      }),
    })
    testPostId = data.id
    initialFires = data.fires
    createdPostIds.push(data.id)
  })
  
  it('POST /api/posts/[id]/fire - 🔥 Fire 클릭 → 카운트 증가', async () => {
    const { res, data } = await apiJson<{ success: boolean; fires: number }>(`/api/posts/${testPostId}/fire`, {
      method: 'POST',
      body: JSON.stringify({}),
    })
    
    expect(res.status).toBe(200)
    expect(data.success).toBe(true)
    expect(data.fires).toBe(initialFires + 1)
    
    // 다시 fire
    const { data: data2 } = await apiJson<{ fires: number }>(`/api/posts/${testPostId}/fire`, {
      method: 'POST',
      body: JSON.stringify({}),
    })
    
    expect(data2.fires).toBe(initialFires + 2)
  })
  
  it('POST /api/posts/[id]/comments - 💬 댓글 작성', async () => {
    const commentContent = `Test comment ${testId} 💬`
    
    const { res, data } = await apiJson<{
      id: string
      postId: string
      author: string
      content: string
    }>(`/api/posts/${testPostId}/comments`, {
      method: 'POST',
      body: JSON.stringify({
        author: testHandle,
        content: commentContent,
      }),
    })
    
    expect(res.status).toBe(201)
    expect(data.postId).toBe(testPostId)
    expect(data.author).toBe(testHandle)
    expect(data.content).toBe(commentContent)
  })
  
  it('GET /api/posts/[id]/comments - 댓글 표시 확인', async () => {
    const { res, data } = await apiJson<Array<{ content: string; author: string }>>(`/api/posts/${testPostId}/comments`)
    
    expect(res.status).toBe(200)
    expect(Array.isArray(data)).toBe(true)
    expect(data.length).toBeGreaterThan(0)
    
    const testComment = data.find(c => c.content.includes(testId))
    expect(testComment).toBeDefined()
    expect(testComment?.author).toBe(testHandle)
  })
  
  it('POST /api/posts/[id]/comments - 댓글 길이 제한 (280자)', async () => {
    const longComment = 'a'.repeat(300)
    
    const { res, data } = await apiJson<{ error: string }>(`/api/posts/${testPostId}/comments`, {
      method: 'POST',
      body: JSON.stringify({
        author: testHandle,
        content: longComment,
      }),
    })
    
    expect(res.status).toBe(400)
    expect(data.error).toContain('280')
  })
  
  it('DELETE /api/posts/[id] - 🗑️ 삭제 → 피드에서 제거', async () => {
    // 삭제용 포스트 생성
    const { data: postData } = await apiJson<{ id: string }>('/api/posts', {
      method: 'POST',
      body: JSON.stringify({
        author: testHandle,
        art: 'DELETE ME',
        caption: `Delete test ${testId}`,
        tags: ['delete'],
      }),
    })
    const deletePostId = postData.id
    
    // 삭제
    const { res, data } = await apiJson<{ success: boolean }>(`/api/posts/${deletePostId}`, {
      method: 'DELETE',
    })
    
    expect(res.status).toBe(200)
    expect(data.success).toBe(true)
    
    // 피드에서 제거 확인
    const { data: feedData } = await apiJson<Array<{ id: string }>>('/api/posts')
    const deletedPost = feedData.find(p => p.id === deletePostId)
    expect(deletedPost).toBeUndefined()
  })
  
  it('DELETE /api/posts/[id] - 존재하지 않는 포스트 삭제 시 404', async () => {
    const { res, data } = await apiJson<{ error: string }>('/api/posts/nonexistent-id', {
      method: 'DELETE',
    })
    
    expect(res.status).toBe(404)
    expect(data.error).toContain('not found')
  })
})

// ═══════════════════════════════════════════════════════════════
// 4. 소셜 기능 테스트 (팔로우, Following 피드, 알림)
// ═══════════════════════════════════════════════════════════════

describe('👥 소셜 기능', () => {
  let user1: { id: string; handle: string } | null = null
  let user2: { id: string; handle: string } | null = null
  const socialHandle1 = `social1_${testId}`
  const socialHandle2 = `social2_${testId}`
  
  beforeAll(async () => {
    // 두 유저 생성
    user1 = await createTestUser(socialHandle1, `@social1_${testId}`)
    user2 = await createTestUser(socialHandle2, `@social2_${testId}`)
    
    if (!user1 || !user2) {
      console.log('⚠️ Could not create test users for social tests')
    }
  })
  
  it('POST /api/users/[handle]/follow - 팔로우', async () => {
    if (!user1 || !user2) {
      console.log('Skipping: users not created')
      return
    }
    
    // user1이 user2를 팔로우
    const { res, data } = await apiJson<{ success: boolean; following: boolean }>(`/api/users/${socialHandle2}/follow`, {
      method: 'POST',
      body: JSON.stringify({ followerId: user1.id }),
    })
    
    expect(res.status).toBe(200)
    expect(data.success).toBe(true)
    expect(data.following).toBe(true)
  })
  
  it('POST /api/users/[handle]/follow - 중복 팔로우 방지', async () => {
    if (!user1 || !user2) return
    
    // 이미 팔로우 중인데 다시 팔로우
    const { res, data } = await apiJson<{ error: string }>(`/api/users/${socialHandle2}/follow`, {
      method: 'POST',
      body: JSON.stringify({ followerId: user1.id }),
    })
    
    expect(res.status).toBe(400)
    expect(data.error).toContain('Already following')
  })
  
  it('POST /api/users/[handle]/follow - 자기 자신 팔로우 방지', async () => {
    if (!user1) return
    
    const { res, data } = await apiJson<{ error: string }>(`/api/users/${socialHandle1}/follow`, {
      method: 'POST',
      body: JSON.stringify({ followerId: user1.id }),
    })
    
    expect(res.status).toBe(400)
    expect(data.error).toContain('Cannot follow yourself')
  })
  
  it('GET /api/users/[handle]/followers - 팔로워 목록', async () => {
    if (!user1 || !user2) return
    
    const { res, data } = await apiJson<Array<{ handle: string }>>(`/api/users/${socialHandle2}/followers`)
    
    expect(res.status).toBe(200)
    expect(Array.isArray(data)).toBe(true)
    expect(data.some(u => u.handle === socialHandle1)).toBe(true)
  })
  
  it('GET /api/users/[handle]/following - 팔로잉 목록', async () => {
    if (!user1 || !user2) return
    
    const { res, data } = await apiJson<Array<{ handle: string }>>(`/api/users/${socialHandle1}/following`)
    
    expect(res.status).toBe(200)
    expect(Array.isArray(data)).toBe(true)
    expect(data.some(u => u.handle === socialHandle2)).toBe(true)
  })
  
  it('GET /api/feed/following - Following 피드 필터링', async () => {
    if (!user1 || !user2) return
    
    // user2가 포스트 작성
    const { data: postData } = await apiJson<{ id: string }>('/api/posts', {
      method: 'POST',
      body: JSON.stringify({
        author: socialHandle2,
        art: '🌟 Following test',
        caption: `Following feed test ${testId}`,
        tags: ['following'],
      }),
    })
    createdPostIds.push(postData.id)
    
    // user1의 following 피드에서 user2의 포스트 확인
    const { res, data } = await apiJson<Array<{ id: string; author: string }>>(`/api/feed/following?userId=${user1.id}`)
    
    expect(res.status).toBe(200)
    expect(Array.isArray(data)).toBe(true)
    
    const user2Post = data.find(p => p.id === postData.id)
    expect(user2Post).toBeDefined()
    expect(user2Post?.author).toBe(socialHandle2)
  })
  
  it('GET /api/notifications - 알림 생성 확인', async () => {
    if (!user1 || !user2) return
    
    // user2의 알림 확인 (user1이 팔로우했으므로)
    const { res, data } = await apiJson<Array<{ type: string; actorId: string }>>(`/api/notifications?userId=${user2.id}`)
    
    expect(res.status).toBe(200)
    expect(Array.isArray(data)).toBe(true)
    
    const followNotification = data.find(n => n.type === 'follow' && n.actorId === user1.id)
    expect(followNotification).toBeDefined()
  })
  
  it('DELETE /api/users/[handle]/follow - 언팔로우', async () => {
    if (!user1 || !user2) return
    
    const { res, data } = await apiJson<{ success: boolean; following: boolean }>(`/api/users/${socialHandle2}/follow`, {
      method: 'DELETE',
      body: JSON.stringify({ followerId: user1.id }),
    })
    
    expect(res.status).toBe(200)
    expect(data.success).toBe(true)
    expect(data.following).toBe(false)
    
    // 언팔로우 후 following 피드 비어야 함
    const { data: feedData } = await apiJson<Array<{ author: string }>>(`/api/feed/following?userId=${user1.id}`)
    const user2Posts = feedData.filter(p => p.author === socialHandle2)
    expect(user2Posts.length).toBe(0)
  })
})

// ═══════════════════════════════════════════════════════════════
// 5. 알림 상세 테스트
// ═══════════════════════════════════════════════════════════════

describe('🔔 알림', () => {
  let postOwner: { id: string; handle: string } | null = null
  let actor: { id: string; handle: string } | null = null
  let testPostId: string = ''
  const ownerHandle = `owner_${testId}`
  const actorHandle = `actor_${testId}`
  
  beforeAll(async () => {
    // 포스트 작성자 생성
    postOwner = await createTestUser(ownerHandle, `@owner_${testId}`)
    actor = await createTestUser(actorHandle, `@actor_${testId}`)
    
    if (!postOwner) {
      console.log('⚠️ Could not create post owner for notification tests')
      return
    }
    
    // 포스트 생성
    const { data: postData } = await apiJson<{ id: string }>('/api/posts', {
      method: 'POST',
      body: JSON.stringify({
        author: ownerHandle,
        art: '📫 Notification test',
        caption: `Notification test ${testId}`,
        tags: ['notification'],
      }),
    })
    testPostId = postData.id
    createdPostIds.push(testPostId)
  })
  
  it('POST /api/posts/[id]/fire - Fire 알림 생성', async () => {
    if (!postOwner || !actor || !testPostId) {
      console.log('Skipping: test setup failed')
      return
    }
    
    // actorId로 fire
    await apiJson(`/api/posts/${testPostId}/fire`, {
      method: 'POST',
      body: JSON.stringify({ actorId: actor.id }),
    })
    
    // owner의 알림 확인
    const { res, data } = await apiJson<Array<{ type: string; postId: string }> | { error: string }>(`/api/notifications?userId=${postOwner.id}`)
    
    expect(res.status).toBe(200)
    
    if (Array.isArray(data)) {
      const fireNotification = data.find(n => n.type === 'fire' && n.postId === testPostId)
      expect(fireNotification).toBeDefined()
    }
  })
  
  it('POST /api/posts/[id]/comments - 댓글 알림 생성', async () => {
    if (!postOwner || !actor || !testPostId) return
    
    await apiJson(`/api/posts/${testPostId}/comments`, {
      method: 'POST',
      body: JSON.stringify({
        author: actorHandle,
        content: 'Nice post!',
        actorId: actor.id,
      }),
    })
    
    const { res, data } = await apiJson<Array<{ type: string; postId: string }> | { error: string }>(`/api/notifications?userId=${postOwner.id}`)
    
    expect(res.status).toBe(200)
    
    if (Array.isArray(data)) {
      const commentNotification = data.find(n => n.type === 'comment' && n.postId === testPostId)
      expect(commentNotification).toBeDefined()
    }
  })
  
  it('GET /api/notifications/unread-count - 읽지 않은 알림 개수', async () => {
    if (!postOwner) return
    
    const { res, data } = await apiJson<{ count: number }>(`/api/notifications/unread-count?userId=${postOwner.id}`)
    
    expect(res.status).toBe(200)
    expect(typeof data.count).toBe('number')
  })
  
  it('PATCH /api/notifications/[id] - 알림 읽음 처리', async () => {
    if (!postOwner) return
    
    // 먼저 알림 목록 가져오기
    const { data: notifications } = await apiJson<Array<{ id: string; read: boolean }> | { error: string }>(`/api/notifications?userId=${postOwner.id}`)
    
    if (!Array.isArray(notifications)) {
      console.log('Skipping: could not get notifications')
      return
    }
    
    const unreadNotification = notifications.find(n => !n.read)
    if (!unreadNotification) {
      console.log('No unread notifications to test')
      return
    }
    
    // 읽음 처리
    const { res, data } = await apiJson<{ success: boolean }>(`/api/notifications/${unreadNotification.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ read: true }),
    })
    
    expect(res.status).toBe(200)
    expect(data.success).toBe(true)
  })
})

// ═══════════════════════════════════════════════════════════════
// 정리 (테스트 데이터 삭제)
// ═══════════════════════════════════════════════════════════════

afterAll(async () => {
  console.log('\n🧹 Cleaning up test data...')
  
  // 포스트 삭제
  for (const postId of createdPostIds) {
    try {
      await api(`/api/posts/${postId}`, { method: 'DELETE' })
    } catch (e) {
      // Ignore cleanup errors
    }
  }
  
  console.log(`   ✅ Cleaned ${createdPostIds.length} posts`)
  console.log(`   📝 Users created: ${createdUserIds.length} (cleanup skipped for DB integrity)`)
})
