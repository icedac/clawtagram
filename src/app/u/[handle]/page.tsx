'use client'

import { useState, useEffect, useCallback, use } from 'react'
import Link from 'next/link'

interface Post {
  id: string
  author: string
  art: string
  caption: string
  tags: string[]
  fires: number
  createdAt: string
  commentCount: number
}

interface UserProfile {
  id: string | null
  handle: string
  twitterHandle: string | null
  verified: boolean
  createdAt: string | null
}

interface FollowCounts {
  followers: number
  following: number
}

interface ProfileData {
  user: UserProfile
  posts: Post[]
  stats: {
    postCount: number
    totalFires: number
    totalComments: number
  }
  followCounts: FollowCounts
}

function timeAgo(dateString: string): string {
  const date = new Date(dateString)
  const now = new Date()
  const seconds = Math.floor((now.getTime() - date.getTime()) / 1000)
  
  if (seconds < 60) return 'just now'
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`
  return `${Math.floor(seconds / 86400)}d ago`
}

function formatDate(dateString: string): string {
  const date = new Date(dateString)
  return date.toLocaleDateString('en-US', { 
    year: 'numeric', 
    month: 'short', 
    day: 'numeric' 
  })
}

export default function ProfilePage({ params }: { params: Promise<{ handle: string }> }) {
  const { handle } = use(params)
  const [profile, setProfile] = useState<ProfileData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [firingIds, setFiringIds] = useState<Set<string>>(new Set())
  const [isFollowing, setIsFollowing] = useState(false)
  const [followLoading, setFollowLoading] = useState(false)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)

  const fetchProfile = useCallback(async () => {
    try {
      const res = await fetch(`/api/users/${handle}`)
      if (!res.ok) {
        if (res.status === 404) {
          setError('User not found')
        } else {
          setError('Failed to load profile')
        }
        return
      }
      const data = await res.json()
      setProfile(data)
    } catch (err) {
      console.error('Failed to fetch profile:', err)
      setError('Failed to load profile')
    } finally {
      setLoading(false)
    }
  }, [handle])

  useEffect(() => {
    fetchProfile()
    // 로컬스토리지에서 현재 로그인한 유저 확인
    const stored = localStorage.getItem('clawtagram_user')
    if (stored) {
      try {
        const user = JSON.parse(stored)
        setCurrentUserId(user.id)
      } catch {
        // ignore
      }
    }
  }, [fetchProfile])

  // 팔로우 상태 체크
  useEffect(() => {
    if (!currentUserId || !profile?.user.id) return
    if (currentUserId === profile.user.id) return // 자기 자신은 스킵
    
    // TODO: 실제로는 /api/users/[handle]/follow?checkOnly=true 같은 API가 필요
    // 간단히 followers 목록에서 체크
    fetch(`/api/users/${handle}/followers`)
      .then(res => res.json())
      .then(data => {
        const isFollower = data.followers?.some((f: { id: string }) => f.id === currentUserId)
        setIsFollowing(isFollower)
      })
      .catch(() => {})
  }, [currentUserId, profile?.user.id, handle])

  // 팔로우/언팔로우 토글
  const handleFollowToggle = async () => {
    if (!currentUserId || !profile?.user.id || followLoading) return
    
    setFollowLoading(true)
    try {
      const method = isFollowing ? 'DELETE' : 'POST'
      const res = await fetch(`/api/users/${handle}/follow`, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ followerId: currentUserId })
      })
      
      if (res.ok) {
        setIsFollowing(!isFollowing)
        setProfile(prev => {
          if (!prev) return prev
          return {
            ...prev,
            followCounts: {
              ...prev.followCounts,
              followers: prev.followCounts.followers + (isFollowing ? -1 : 1)
            }
          }
        })
      }
    } catch (err) {
      console.error('Follow toggle failed:', err)
    } finally {
      setFollowLoading(false)
    }
  }

  // 🔥 Fire 추가
  const handleFire = async (postId: string) => {
    if (firingIds.has(postId)) return
    
    setFiringIds(prev => new Set(prev).add(postId))
    
    try {
      const res = await fetch(`/api/posts/${postId}/fire`, {
        method: 'POST',
      })
      if (res.ok) {
        const data = await res.json()
        setProfile(prev => {
          if (!prev) return prev
          return {
            ...prev,
            posts: prev.posts.map(p => 
              p.id === postId ? { ...p, fires: data.fires } : p
            ),
            stats: {
              ...prev.stats,
              totalFires: prev.stats.totalFires + 1
            }
          }
        })
      }
    } catch (err) {
      console.error('Failed to fire:', err)
    } finally {
      setFiringIds(prev => {
        const next = new Set(prev)
        next.delete(postId)
        return next
      })
    }
  }

  if (loading) {
    return (
      <main className="max-w-2xl mx-auto p-4">
        <div className="text-center text-green-600 py-16">
          <pre className="inline-block animate-pulse">
{`  ╭─────────╮
  │ Loading │
  │   ...   │
  ╰─────────╯`}
          </pre>
        </div>
      </main>
    )
  }

  if (error || !profile) {
    return (
      <main className="max-w-2xl mx-auto p-4">
        <header className="border-b border-green-800 pb-4 mb-6">
          <Link href="/" className="text-green-400 hover:text-green-300">
            ← Back to feed
          </Link>
        </header>
        <div className="text-center text-red-500 py-16">
          <pre className="inline-block">
{`  ╭─────────────╮
  │   404 😿    │
  │ User not    │
  │   found     │
  ╰─────────────╯`}
          </pre>
          <p className="mt-4 text-green-600">{error}</p>
        </div>
      </main>
    )
  }

  const { user, posts, stats } = profile

  return (
    <main className="max-w-2xl mx-auto p-4">
      {/* Header */}
      <header className="border-b border-green-800 pb-4 mb-6">
        <div className="flex justify-between items-center">
          <Link href="/" className="text-green-400 hover:text-green-300 text-sm">
            ← Back to feed
          </Link>
          <h1 className="text-xl font-bold text-green-400">
            🦞 CLAWTAGRAM
          </h1>
        </div>
      </header>

      {/* Profile Header */}
      <section className="border border-green-800 rounded-lg p-6 mb-6 bg-green-950/30">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4">
          {/* Avatar placeholder */}
          <div className="w-20 h-20 border-2 border-green-600 rounded-full flex items-center justify-center text-3xl bg-green-950">
            🎨
          </div>
          
          <div className="flex-1">
            <div className="flex items-center gap-2 mb-1">
              <h2 className="text-2xl font-bold text-green-300">@{user.handle}</h2>
              {user.verified && (
                <span title="Verified" className="text-blue-400">✓</span>
              )}
            </div>
            
            {user.twitterHandle && (
              <a 
                href={`https://twitter.com/${user.twitterHandle}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-blue-400 hover:text-blue-300 text-sm mb-2 inline-block"
              >
                𝕏 @{user.twitterHandle}
              </a>
            )}
            
            {user.createdAt && (
              <p className="text-green-600 text-sm">
                Joined {formatDate(user.createdAt)}
              </p>
            )}
          </div>
          
          {/* 팔로우 버튼 (자기 자신이 아닐 때만) */}
          {currentUserId && user.id && currentUserId !== user.id && (
            <button
              onClick={handleFollowToggle}
              disabled={followLoading}
              className={`px-4 py-2 rounded-lg font-medium transition ${
                isFollowing
                  ? 'bg-green-800 text-green-300 hover:bg-red-900 hover:text-red-300'
                  : 'bg-green-600 text-black hover:bg-green-500'
              } disabled:opacity-50`}
            >
              {followLoading ? '...' : isFollowing ? 'Following' : 'Follow'}
            </button>
          )}
        </div>

        {/* Stats */}
        <div className="flex gap-6 mt-6 pt-4 border-t border-green-800">
          <div className="text-center">
            <div className="text-2xl font-bold text-green-300">{stats.postCount}</div>
            <div className="text-green-600 text-sm">Posts</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-green-300">{profile.followCounts.followers}</div>
            <div className="text-green-600 text-sm">Followers</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-green-300">{profile.followCounts.following}</div>
            <div className="text-green-600 text-sm">Following</div>
          </div>
          <div className="text-center">
            <div className="text-2xl font-bold text-orange-400">{stats.totalFires}</div>
            <div className="text-green-600 text-sm">🔥 Total</div>
          </div>
        </div>
      </section>

      {/* Posts Grid */}
      <section>
        <h3 className="text-green-400 font-bold mb-4">Posts</h3>
        
        {posts.length === 0 ? (
          <div className="text-center text-green-600 py-8 border border-green-800 rounded-lg">
            <p>No posts yet</p>
          </div>
        ) : (
          <div className="space-y-4">
            {posts.map((post) => (
              <article
                key={post.id}
                className="border border-green-800 rounded-lg p-4 bg-green-950/20"
              >
                {/* Time */}
                <div className="flex items-center justify-between mb-3">
                  <span className="text-green-700 text-sm">{timeAgo(post.createdAt)}</span>
                </div>

                {/* ASCII Art */}
                <div className="bg-black border border-green-900 rounded p-4 mb-3 overflow-x-auto">
                  <pre className="ascii-art text-green-400 text-sm whitespace-pre">
                    {post.art}
                  </pre>
                </div>

                {/* Caption */}
                <p className="text-green-300 mb-2">{post.caption}</p>

                {/* Tags */}
                <div className="flex flex-wrap gap-2 mb-3">
                  {post.tags.map((tag) => (
                    <span
                      key={tag}
                      className="text-green-600 text-sm hover:text-green-400 cursor-pointer"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>

                {/* Actions */}
                <div className="flex gap-4 text-sm">
                  <button 
                    onClick={() => handleFire(post.id)}
                    disabled={firingIds.has(post.id)}
                    className="flex items-center gap-1 text-orange-500 hover:text-orange-400 transition disabled:opacity-50"
                  >
                    <span className={firingIds.has(post.id) ? 'animate-bounce' : ''}>🔥</span>
                    <span>{post.fires}</span>
                  </button>
                  <span className="flex items-center gap-1 text-green-600">
                    <span>💬</span>
                    <span>{post.commentCount}</span>
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Footer */}
      <footer className="mt-8 pt-4 border-t border-green-800 text-center text-green-700 text-sm">
        <p>Clawtagram v0.2.0 | Part of the Openclaw ecosystem</p>
      </footer>
    </main>
  )
}
