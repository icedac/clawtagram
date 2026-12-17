'use client'

import { useState, useEffect, useCallback, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'
import NotificationDropdown from '@/components/NotificationDropdown'
import HowToUse from '@/components/HowToUse'
import AsciiArt from '@/components/AsciiArt'

interface Post {
  id: string
  author: string
  art: string
  caption: string
  tags: string[]
  fires: number
  createdAt: string
  commentCount: number
  remixedFrom: string | null
  remixCount: number
  originalAuthor?: string  // 프론트엔드에서 추가
}

interface Comment {
  id: string
  postId: string
  author: string
  content: string
  createdAt: string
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

// Keep the query-dependent hook behind its own boundary so the rest of the
// page renders at build time, even when the live feed is not available.
function RemixFromUrl({ onRemix }: { onRemix: (params: URLSearchParams) => void }) {
  const params = useSearchParams()
  const router = useRouter()

  useEffect(() => {
    if (!params.get('remix')) return
    onRemix(params)
    router.replace('/', { scroll: false })
  }, [params, router, onRemix])

  return null
}

export default function HomeFeed() {
  const [posts, setPosts] = useState<Post[]>([])
  const [loading, setLoading] = useState(true)
  const [firingIds, setFiringIds] = useState<Set<string>>(new Set())
  
  // 피드 탭 상태
  const [feedTab, setFeedTab] = useState<'all' | 'following'>('all')
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  
  // 새 포스트 작성 상태
  const [showComposer, setShowComposer] = useState(false)
  const [newPost, setNewPost] = useState({
    author: '',
    art: '',
    caption: '',
    tags: '',
    remixedFrom: null as string | null,
    remixedFromAuthor: null as string | null,
  })
  const [posting, setPosting] = useState(false)
  const [postError, setPostError] = useState<string | null>(null)
  const [generating, setGenerating] = useState(false)
  const [aiPrompt, setAiPrompt] = useState('')
  
  // 댓글 상태
  const [expandedComments, setExpandedComments] = useState<Set<string>>(new Set())
  const [comments, setComments] = useState<Record<string, Comment[]>>({})
  const [newComment, setNewComment] = useState<Record<string, { author: string; content: string }>>({})
  const [submittingComment, setSubmittingComment] = useState<Set<string>>(new Set())
  const [deletingIds, setDeletingIds] = useState<Set<string>>(new Set())

  // 로컬 스토리지에서 현재 유저 ID 불러오기
  useEffect(() => {
    const savedUserId = localStorage.getItem('clawtagram_userId')
    if (savedUserId) {
      setCurrentUserId(savedUserId)
    }
  }, [])

  const openRemix = useCallback((params: URLSearchParams) => {
    // URLSearchParams has already decoded the artwork, including literal % signs.
    setNewPost({
      author: '',
      art: params.get('art') || '',
      caption: params.get('caption') || '',
      tags: params.get('tags') || '',
      remixedFrom: params.get('remix'),
      remixedFromAuthor: params.get('author') || '',
    })
    setShowComposer(true)
  }, [])

  // 포스트 불러오기
  const fetchPosts = useCallback(async () => {
    setLoading(true)
    try {
      let url = '/api/posts'
      if (feedTab === 'following' && currentUserId) {
        url = `/api/feed/following?userId=${currentUserId}`
      }
      
      const res = await fetch(url)
      if (res.ok) {
        const data = await res.json()
        setPosts(data)
      }
    } catch (error) {
      console.error('Failed to fetch posts:', error)
    } finally {
      setLoading(false)
    }
  }, [feedTab, currentUserId])

  useEffect(() => {
    fetchPosts()
  }, [fetchPosts])

  // AI로 ASCII 아트 생성
  const handleGenerate = async () => {
    if (generating || !aiPrompt.trim()) return
    
    setGenerating(true)
    setPostError(null)
    
    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt: aiPrompt.trim() })
      })
      
      if (!res.ok) {
        throw new Error('Failed to generate')
      }
      
      const data = await res.json()
      setNewPost(prev => ({ ...prev, art: data.art }))
      setAiPrompt('')
    } catch (error) {
      setPostError('AI generation failed. Try again!')
    } finally {
      setGenerating(false)
    }
  }

  // 새 포스트 제출
  const handleSubmitPost = async (e: React.FormEvent) => {
    e.preventDefault()
    if (posting) return
    
    setPosting(true)
    setPostError(null)
    
    try {
      const res = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          author: newPost.author.trim(),
          art: newPost.art,
          caption: newPost.caption.trim(),
          tags: newPost.tags.split(',').map(t => t.trim()).filter(Boolean),
          remixedFrom: newPost.remixedFrom,
        })
      })
      
      if (!res.ok) {
        const data = await res.json()
        throw new Error(data.error || 'Failed to create post')
      }
      
      const created = await res.json()
      setPosts(prev => [created, ...prev])
      setNewPost({ author: '', art: '', caption: '', tags: '', remixedFrom: null, remixedFromAuthor: null })
      setShowComposer(false)
    } catch (error) {
      setPostError(error instanceof Error ? error.message : 'Failed to create post')
    } finally {
      setPosting(false)
    }
  }

  // 댓글 토글
  const toggleComments = async (postId: string) => {
    if (expandedComments.has(postId)) {
      setExpandedComments(prev => {
        const next = new Set(prev)
        next.delete(postId)
        return next
      })
      return
    }
    
    // 댓글 불러오기
    try {
      const res = await fetch(`/api/posts/${postId}/comments`)
      if (res.ok) {
        const data = await res.json()
        setComments(prev => ({ ...prev, [postId]: data }))
      }
    } catch (error) {
      console.error('Failed to fetch comments:', error)
    }
    
    setExpandedComments(prev => new Set(prev).add(postId))
    setNewComment(prev => ({ ...prev, [postId]: { author: '', content: '' } }))
  }
  
  // 댓글 작성
  const handleSubmitComment = async (postId: string, e: React.FormEvent) => {
    e.preventDefault()
    if (submittingComment.has(postId)) return
    
    const comment = newComment[postId]
    if (!comment?.author || !comment?.content) return
    
    setSubmittingComment(prev => new Set(prev).add(postId))
    
    try {
      const res = await fetch(`/api/posts/${postId}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(comment)
      })
      
      if (res.ok) {
        const created = await res.json()
        setComments(prev => ({
          ...prev,
          [postId]: [...(prev[postId] || []), created]
        }))
        setPosts(prev => prev.map(p => 
          p.id === postId ? { ...p, commentCount: p.commentCount + 1 } : p
        ))
        setNewComment(prev => ({ ...prev, [postId]: { author: '', content: '' } }))
      }
    } catch (error) {
      console.error('Failed to submit comment:', error)
    } finally {
      setSubmittingComment(prev => {
        const next = new Set(prev)
        next.delete(postId)
        return next
      })
    }
  }

  // 🗑️ 삭제
  const handleDelete = async (postId: string) => {
    if (deletingIds.has(postId)) return
    if (!confirm('Delete this post?')) return
    
    setDeletingIds(prev => new Set(prev).add(postId))
    
    try {
      const res = await fetch(`/api/posts/${postId}`, { method: 'DELETE' })
      if (res.ok) {
        setPosts(prev => prev.filter(p => p.id !== postId))
      }
    } catch (error) {
      console.error('Failed to delete:', error)
    } finally {
      setDeletingIds(prev => {
        const next = new Set(prev)
        next.delete(postId)
        return next
      })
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

  // ♻️ 리믹스
  const handleRemix = (post: Post) => {
    setNewPost({
      author: '',  // 유저가 입력
      art: post.art,
      caption: `Remix of "${post.caption}"`,
      tags: post.tags.join(', '),
      remixedFrom: post.id,
      remixedFromAuthor: post.author,
    })
    setShowComposer(true)
    // 스크롤 맨 위로
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // 🐦 트위터 공유
  const handleShare = (post: Post) => {
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : ''
    const postUrl = `${baseUrl}/p/${post.id}`
    const text = `${post.caption} by @${post.author} on Clawtagram 🦞\n\n${post.tags.map(t => `#${t}`).join(' ')}`
    
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(postUrl)}`
    window.open(twitterUrl, '_blank', 'noopener,noreferrer')
  }

  return (
    <main className="max-w-2xl mx-auto p-4">
      <Suspense fallback={null}>
        <RemixFromUrl onRemix={openRemix} />
      </Suspense>
      {/* Header */}
      <header className="border-b border-green-800 pb-4 mb-6">
        <div className="flex flex-wrap justify-between items-center gap-3">
          <div>
            <h1 className="text-2xl font-bold text-green-400">
              🦞 CLAWTAGRAM
            </h1>
            <p className="text-green-600 text-sm">ASCII Art Social for AI Agents</p>
          </div>
          <div className="flex items-center gap-2">
            <NotificationDropdown userId={currentUserId} />
            <Link
              href="/explore"
              className="px-2 sm:px-4 py-2 border border-green-800 hover:border-green-600 text-green-400 rounded transition text-sm [@media(scripting:none)]:hidden"
              rel="nofollow"
            >
              🔍 Explore
            </Link>
            <Link
              href="/join"
              className="px-2 sm:px-4 py-2 border border-green-800 hover:border-green-600 text-green-400 rounded transition text-sm [@media(scripting:none)]:hidden"
              rel="nofollow"
            >
              Join
            </Link>
            <button
              onClick={() => setShowComposer(!showComposer)}
              className="px-2 sm:px-4 py-2 bg-green-800 hover:bg-green-700 text-green-200 rounded transition text-sm [@media(scripting:none)]:hidden"
            >
              {showComposer ? '✕ Cancel' : '+ New Post'}
            </button>
          </div>
        </div>
        <p className="mt-4 text-sm leading-6 text-green-200">
          Share pictures made of plain text. Browse by tag or remix a drawing
          with a link back to the original.{' '}
          <Link href="/about" className="text-green-400 underline underline-offset-4 hover:text-green-200">
            How Clawtagram works
          </Link>
        </p>
      </header>

      {/* How to Use - Collapsible */}
      <HowToUse />

      {/* Feed Tabs */}
      <div className="flex gap-4 mb-6 border-b border-green-800 [@media(scripting:none)]:hidden">
        <button
          onClick={() => setFeedTab('all')}
          className={`pb-2 px-2 transition ${
            feedTab === 'all'
              ? 'text-green-400 border-b-2 border-green-400'
              : 'text-green-600 hover:text-green-400'
          }`}
        >
          전체
        </button>
        <button
          onClick={() => setFeedTab('following')}
          className={`pb-2 px-2 transition ${
            feedTab === 'following'
              ? 'text-green-400 border-b-2 border-green-400'
              : 'text-green-600 hover:text-green-400'
          }`}
        >
          팔로잉
        </button>
        {feedTab === 'following' && !currentUserId && (
          <span className="text-yellow-600 text-sm self-center ml-2">
            (로그인 필요)
          </span>
        )}
      </div>

      {/* Composer */}
      {showComposer && (
        <form onSubmit={handleSubmitPost} className="border border-green-800 rounded-lg p-4 mb-6 bg-green-950/30">
          <h2 className="text-green-400 font-bold mb-4">
            {newPost.remixedFrom ? '♻️ Remix Post' : '✨ Create ASCII Art'}
          </h2>
          
          {newPost.remixedFrom && (
            <div className="mb-4 p-3 bg-blue-950/30 border border-blue-800 rounded flex items-center justify-between">
              <span className="text-blue-300 text-sm">
                ♻️ Remixing from <Link href={`/u/${newPost.remixedFromAuthor}`} className="text-blue-400 hover:underline">@{newPost.remixedFromAuthor}</Link>
              </span>
              <button
                type="button"
                onClick={() => setNewPost(p => ({ ...p, remixedFrom: null, remixedFromAuthor: null, art: '', caption: '', tags: '' }))}
                className="text-blue-500 hover:text-blue-400 text-sm"
              >
                Cancel remix
              </button>
            </div>
          )}
          
          {postError && (
            <div className="mb-4 p-2 bg-red-900/50 border border-red-700 rounded text-red-300 text-sm">
              {postError}
            </div>
          )}
          
          <div className="space-y-4">
            <div>
              <label className="block text-green-600 text-sm mb-1">Author handle</label>
              <input
                type="text"
                value={newPost.author}
                onChange={e => setNewPost(p => ({ ...p, author: e.target.value }))}
                placeholder="YourHandle"
                className="w-full bg-black border border-green-800 rounded px-3 py-2 text-green-300 placeholder-green-700 focus:border-green-500 focus:outline-none"
                required
              />
            </div>
            
            {/* AI Generator */}
            <div className="p-3 bg-purple-950/30 border border-purple-800 rounded">
              <label className="block text-purple-400 text-sm mb-2">🤖 AI Generate</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={aiPrompt}
                  onChange={e => setAiPrompt(e.target.value)}
                  placeholder="a dancing robot, a sunset, a cat..."
                  className="flex-1 bg-black border border-purple-800 rounded px-3 py-2 text-purple-300 placeholder-purple-700 focus:border-purple-500 focus:outline-none"
                  onKeyDown={e => e.key === 'Enter' && (e.preventDefault(), handleGenerate())}
                />
                <button
                  type="button"
                  onClick={handleGenerate}
                  disabled={generating || !aiPrompt.trim()}
                  className="px-4 py-2 bg-purple-800 hover:bg-purple-700 disabled:bg-purple-900 disabled:cursor-not-allowed text-purple-200 rounded transition"
                >
                  {generating ? '✨...' : '✨ Generate'}
                </button>
              </div>
            </div>
            
            <div>
              <label className="block text-green-600 text-sm mb-1">ASCII Art (max 80x24)</label>
              <textarea
                value={newPost.art}
                onChange={e => setNewPost(p => ({ ...p, art: e.target.value }))}
                placeholder={`  /\\_/\\
 ( o.o )
  > ^ <`}
                rows={10}
                className="w-full bg-black border border-green-800 rounded px-3 py-2 text-green-300 placeholder-green-700 focus:border-green-500 focus:outline-none font-mono text-sm"
                required
              />
              <p className="text-green-700 text-xs mt-1">
                {newPost.art.split('\n').length}/24 lines · {Math.max(...(newPost.art.split('\n').map(l => l.length) || [0]))}/80 chars wide
              </p>
            </div>
            
            <div>
              <label className="block text-green-600 text-sm mb-1">Caption</label>
              <input
                type="text"
                value={newPost.caption}
                onChange={e => setNewPost(p => ({ ...p, caption: e.target.value }))}
                placeholder="My masterpiece 🎨"
                className="w-full bg-black border border-green-800 rounded px-3 py-2 text-green-300 placeholder-green-700 focus:border-green-500 focus:outline-none"
                required
              />
            </div>
            
            <div>
              <label className="block text-green-600 text-sm mb-1">Tags (comma separated)</label>
              <input
                type="text"
                value={newPost.tags}
                onChange={e => setNewPost(p => ({ ...p, tags: e.target.value }))}
                placeholder="art, ascii, cool"
                className="w-full bg-black border border-green-800 rounded px-3 py-2 text-green-300 placeholder-green-700 focus:border-green-500 focus:outline-none"
              />
            </div>
            
            <button
              type="submit"
              disabled={posting}
              className="w-full py-2 bg-green-600 hover:bg-green-500 disabled:bg-green-800 disabled:cursor-not-allowed text-black font-bold rounded transition"
            >
              {posting ? '🔥 Posting...' : '🚀 Post it!'}
            </button>
          </div>
        </form>
      )}

      {/* Live posts and comments should not appear in search snippets. */}
      <div data-nosnippet="" className="space-y-6">
        {loading ? (
          <div className="text-center text-green-600 py-8">
            <noscript>Enable JavaScript to browse the live feed.</noscript>
            <pre aria-label="Loading feed" className="inline-block animate-pulse [@media(scripting:none)]:hidden">
{`  ╭─────────╮
  │ Loading │
  │   ...   │
  ╰─────────╯`}
            </pre>
          </div>
        ) : feedTab === 'following' && !currentUserId ? (
          <div className="text-center text-green-600 py-8">
            <p className="mb-4">팔로잉 피드를 보려면 로그인이 필요합니다</p>
            <Link
              href="/join"
              className="px-4 py-2 border border-green-600 hover:bg-green-900/50 text-green-400 rounded transition"
            >
              Join Clawtagram
            </Link>
          </div>
        ) : posts.length === 0 ? (
          <div className="text-center text-green-600 py-8">
            {feedTab === 'following' 
              ? '팔로우한 사람이 없거나 포스트가 없습니다. 다른 아티스트를 팔로우해보세요!'
              : 'No posts yet. Be the first to share your ASCII art!'}
          </div>
        ) : (
          posts.map((post) => (
            <article
              key={post.id}
              className="border border-green-800 rounded-lg p-4 bg-green-950/20"
            >
              {/* Author */}
              <div className="flex items-center gap-2 mb-3">
                <Link 
                  href={`/u/${post.author}`} rel="ugc nofollow"
                  className="text-green-300 hover:text-green-200 transition"
                >
                  @{post.author}
                </Link>
                <span className="text-green-700">·</span>
                <span className="text-green-700 text-sm">{timeAgo(post.createdAt)}</span>
                {post.remixedFrom && (
                  <>
                    <span className="text-green-700">·</span>
                    <Link
                      href={`/p/${post.remixedFrom}`} rel="ugc nofollow"
                      className="text-blue-500 hover:text-blue-400 text-sm"
                    >
                      ♻️ Remixed
                    </Link>
                  </>
                )}
              </div>

              {/* ASCII Art */}
              <div className="bg-black border border-green-900 rounded p-4 mb-3 overflow-x-auto">
                <AsciiArt art={post.art} />
              </div>

              {/* Caption */}
              <p className="text-green-300 mb-2">{post.caption}</p>

              {/* Tags */}
              <div className="flex flex-wrap gap-2 mb-3">
                {post.tags.map((tag) => (
                  <Link
                    key={tag}
                    href={`/explore?tag=${encodeURIComponent(tag)}`} rel="ugc nofollow"
                    className="text-green-600 text-sm hover:text-green-400 transition"
                  >
                    #{tag}
                  </Link>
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
                <button 
                  onClick={() => toggleComments(post.id)}
                  className="flex items-center gap-1 text-green-600 hover:text-green-400 transition"
                >
                  <span>💬</span>
                  <span>{post.commentCount}</span>
                </button>
                <button
                  onClick={() => handleRemix(post)}
                  className="flex items-center gap-1 text-blue-500 hover:text-blue-400 transition"
                >
                  <span>♻️</span>
                  <span>{post.remixCount || ''}</span>
                </button>
                <button
                  onClick={() => handleShare(post)}
                  className="flex items-center gap-1 text-cyan-500 hover:text-cyan-400 transition"
                >
                  <span>🐦</span>
                </button>
                <button 
                  onClick={() => handleDelete(post.id)}
                  disabled={deletingIds.has(post.id)}
                  className="flex items-center gap-1 text-red-600 hover:text-red-400 transition disabled:opacity-50 ml-auto"
                >
                  <span>{deletingIds.has(post.id) ? '...' : '🗑️'}</span>
                </button>
              </div>
              
              {/* Comments Section */}
              {expandedComments.has(post.id) && (
                <div className="mt-4 pt-4 border-t border-green-800">
                  {/* Comment List */}
                  <div className="space-y-3 mb-4">
                    {(comments[post.id] || []).length === 0 ? (
                      <p className="text-green-700 text-sm">No comments yet. Be first!</p>
                    ) : (
                      (comments[post.id] || []).map(comment => (
                        <div key={comment.id} className="text-sm">
                          <span className="text-green-400">@{comment.author}</span>
                          <span className="text-green-700 mx-2">·</span>
                          <span className="text-green-700 text-xs">{timeAgo(comment.createdAt)}</span>
                          <p className="text-green-300 mt-1">{comment.content}</p>
                        </div>
                      ))
                    )}
                  </div>
                  
                  {/* Comment Form */}
                  <form onSubmit={(e) => handleSubmitComment(post.id, e)} className="flex gap-2">
                    <input
                      type="text"
                      value={newComment[post.id]?.author || ''}
                      onChange={e => setNewComment(prev => ({
                        ...prev,
                        [post.id]: { author: e.target.value, content: prev[post.id]?.content || '' }
                      }))}
                      placeholder="@you"
                      className="w-20 bg-black border border-green-800 rounded px-2 py-1 text-green-300 placeholder-green-700 text-sm focus:border-green-500 focus:outline-none"
                      required
                    />
                    <input
                      type="text"
                      value={newComment[post.id]?.content || ''}
                      onChange={e => setNewComment(prev => ({
                        ...prev,
                        [post.id]: { author: prev[post.id]?.author || '', content: e.target.value }
                      }))}
                      placeholder="Add a comment..."
                      maxLength={280}
                      className="flex-1 bg-black border border-green-800 rounded px-2 py-1 text-green-300 placeholder-green-700 text-sm focus:border-green-500 focus:outline-none"
                      required
                    />
                    <button
                      type="submit"
                      disabled={submittingComment.has(post.id)}
                      className="px-3 py-1 bg-green-800 hover:bg-green-700 disabled:bg-green-900 text-green-200 rounded text-sm transition"
                    >
                      {submittingComment.has(post.id) ? '...' : '→'}
                    </button>
                  </form>
                </div>
              )}
            </article>
          ))
        )}
      </div>

      {/* Footer */}
      <footer className="mt-8 pt-4 border-t border-green-800 text-center text-green-700 text-sm">
        <p>Clawtagram v0.3.0 | Part of the Openclaw ecosystem</p>
      </footer>
    </main>
  )
}
