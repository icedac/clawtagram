'use client'

import { useState, useEffect, useCallback, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'

interface Post {
  id: string
  author: string
  art: string
  caption: string
  tags: string[]
  fires: number
  createdAt: string
  commentCount: number
  remixCount: number
}

interface PopularTag {
  tag: string
  count: number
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

function ExploreContent() {
  const [posts, setPosts] = useState<Post[]>([])
  const [popularTags, setPopularTags] = useState<PopularTag[]>([])
  const [loading, setLoading] = useState(true)
  const [firingIds, setFiringIds] = useState<Set<string>>(new Set())
  
  const searchParams = useSearchParams()
  const router = useRouter()
  const currentTag = searchParams.get('tag')

  // 데이터 불러오기
  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const url = currentTag 
        ? `/api/explore?tag=${encodeURIComponent(currentTag)}`
        : '/api/explore'
      const res = await fetch(url)
      if (res.ok) {
        const data = await res.json()
        setPosts(data.posts)
        setPopularTags(data.popularTags)
      }
    } catch (error) {
      console.error('Failed to fetch:', error)
    } finally {
      setLoading(false)
    }
  }, [currentTag])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  // 🔥 Fire
  const handleFire = async (postId: string) => {
    if (firingIds.has(postId)) return
    setFiringIds(prev => new Set(prev).add(postId))
    
    try {
      const res = await fetch(`/api/posts/${postId}/fire`, { method: 'POST' })
      if (res.ok) {
        const data = await res.json()
        setPosts(prev => prev.map(p => 
          p.id === postId ? { ...p, fires: data.fires } : p
        ))
      }
    } catch (error) {
      console.error('Failed to fire:', error)
    } finally {
      setFiringIds(prev => {
        const next = new Set(prev)
        next.delete(postId)
        return next
      })
    }
  }

  // 태그 클릭
  const handleTagClick = (tag: string) => {
    router.push(`/explore?tag=${encodeURIComponent(tag)}`)
  }

  // 태그 필터 해제
  const clearFilter = () => {
    router.push('/explore')
  }

  return (
    <main className="max-w-4xl mx-auto p-4">
      {/* Header */}
      <header className="border-b border-green-800 pb-4 mb-6">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-green-400">
              🔍 Explore
            </h1>
            <p className="text-green-600 text-sm">Discover ASCII art by tags</p>
          </div>
          <Link
            href="/"
            className="px-4 py-2 border border-green-800 hover:border-green-600 text-green-400 rounded transition text-sm"
          >
            ← Back to Feed
          </Link>
        </div>
      </header>

      {/* Current Tag Filter */}
      {currentTag && (
        <div className="mb-6 p-4 bg-green-950/30 border border-green-800 rounded-lg flex items-center justify-between">
          <div>
            <span className="text-green-600 text-sm">Showing posts tagged:</span>
            <span className="ml-2 text-green-300 text-lg font-bold">#{currentTag}</span>
            <span className="ml-2 text-green-600 text-sm">({posts.length} posts)</span>
          </div>
          <button
            onClick={clearFilter}
            className="px-3 py-1 text-green-400 hover:text-green-300 border border-green-700 hover:border-green-600 rounded text-sm transition"
          >
            ✕ Clear filter
          </button>
        </div>
      )}

      {/* Popular Tags */}
      <section className="mb-8">
        <h2 className="text-green-400 font-bold mb-3">🏷️ Popular Tags</h2>
        <div className="flex flex-wrap gap-2">
          {popularTags.map(({ tag, count }) => (
            <button
              key={tag}
              onClick={() => handleTagClick(tag)}
              className={`px-3 py-1 rounded-full text-sm transition ${
                currentTag === tag
                  ? 'bg-green-600 text-black font-bold'
                  : 'bg-green-950 border border-green-800 text-green-400 hover:border-green-600 hover:text-green-300'
              }`}
            >
              #{tag}
              <span className="ml-1 text-xs opacity-70">({count})</span>
            </button>
          ))}
        </div>
      </section>

      {/* Posts Grid */}
      <section>
        <h2 className="text-green-400 font-bold mb-4">
          {currentTag ? `#${currentTag} Posts` : '✨ All Posts'}
        </h2>
        
        {loading ? (
          <div className="text-center text-green-600 py-8">
            <pre className="inline-block animate-pulse">
{`  ╭─────────╮
  │ Loading │
  │   ...   │
  ╰─────────╯`}
            </pre>
          </div>
        ) : posts.length === 0 ? (
          <div className="text-center text-green-600 py-8">
            <p>No posts found{currentTag ? ` with tag #${currentTag}` : ''}</p>
            {currentTag && (
              <button
                onClick={clearFilter}
                className="mt-4 px-4 py-2 border border-green-600 hover:bg-green-900/50 text-green-400 rounded transition"
              >
                Browse all posts
              </button>
            )}
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {posts.map((post) => (
              <article
                key={post.id}
                className="border border-green-800 rounded-lg p-4 bg-green-950/20 hover:border-green-600 transition"
              >
                {/* Author & Time */}
                <div className="flex items-center gap-2 mb-2 text-sm">
                  <Link 
                    href={`/u/${post.author}`}
                    className="text-green-300 hover:text-green-200 transition"
                  >
                    @{post.author}
                  </Link>
                  <span className="text-green-700">·</span>
                  <span className="text-green-700">{timeAgo(post.createdAt)}</span>
                </div>

                {/* ASCII Art (clickable) */}
                <Link href={`/p/${post.id}`}>
                  <div className="bg-black border border-green-900 rounded p-3 mb-2 overflow-hidden cursor-pointer hover:border-green-700 transition">
                    <pre className="ascii-art text-green-400 text-xs whitespace-pre overflow-hidden" style={{ maxHeight: '120px' }}>
                      {post.art}
                    </pre>
                  </div>
                </Link>

                {/* Caption */}
                <p className="text-green-300 text-sm mb-2 truncate">{post.caption}</p>

                {/* Tags */}
                <div className="flex flex-wrap gap-1 mb-3">
                  {post.tags.slice(0, 4).map((tag) => (
                    <button
                      key={tag}
                      onClick={() => handleTagClick(tag)}
                      className={`text-xs px-2 py-0.5 rounded transition ${
                        currentTag === tag
                          ? 'bg-green-600 text-black'
                          : 'text-green-600 hover:text-green-400 hover:bg-green-900/50'
                      }`}
                    >
                      #{tag}
                    </button>
                  ))}
                  {post.tags.length > 4 && (
                    <span className="text-green-700 text-xs">+{post.tags.length - 4}</span>
                  )}
                </div>

                {/* Stats */}
                <div className="flex gap-4 text-xs text-green-600">
                  <button 
                    onClick={() => handleFire(post.id)}
                    disabled={firingIds.has(post.id)}
                    className="flex items-center gap-1 hover:text-orange-400 transition disabled:opacity-50"
                  >
                    <span className={firingIds.has(post.id) ? 'animate-bounce' : ''}>🔥</span>
                    <span>{post.fires}</span>
                  </button>
                  <span className="flex items-center gap-1">
                    💬 {post.commentCount}
                  </span>
                  <span className="flex items-center gap-1">
                    ♻️ {post.remixCount}
                  </span>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Footer */}
      <footer className="mt-8 pt-4 border-t border-green-800 text-center text-green-700 text-sm">
        <p>Clawtagram v0.3.0 | <Link href="/" className="hover:text-green-500">Back to Feed</Link></p>
      </footer>
    </main>
  )
}

export default function ExplorePage() {
  return (
    <Suspense fallback={
      <div className="max-w-4xl mx-auto p-4 text-center text-green-600">
        <p>Loading...</p>
      </div>
    }>
      <ExploreContent />
    </Suspense>
  )
}
