'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

interface Post {
  id: string
  author: string
  art: string
  caption: string
  tags: string[]
  fires: number
  createdAt: string
  remixedFrom: string | null
  remixCount: number
  originalAuthor?: string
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

export default function PostDetail({ 
  post, 
  initialComments 
}: { 
  post: Post
  initialComments: Comment[] 
}) {
  const router = useRouter()
  const [fires, setFires] = useState(post.fires)
  const [firing, setFiring] = useState(false)
  const [comments, setComments] = useState(initialComments)
  const [newComment, setNewComment] = useState({ author: '', content: '' })
  const [submitting, setSubmitting] = useState(false)

  const handleRemix = () => {
    // 리믹스 정보를 URL 파라미터로 전달
    const params = new URLSearchParams({
      remix: post.id,
      art: post.art,
      caption: `Remix of "${post.caption}"`,
      tags: post.tags.join(','),
      author: post.author,
    })
    router.push(`/?${params.toString()}`)
  }

  const handleFire = async () => {
    if (firing) return
    setFiring(true)
    
    try {
      const res = await fetch(`/api/posts/${post.id}/fire`, { method: 'POST' })
      if (res.ok) {
        const data = await res.json()
        setFires(data.fires)
      }
    } catch (error) {
      console.error('Failed to fire:', error)
    } finally {
      setFiring(false)
    }
  }

  const handleSubmitComment = async (e: React.FormEvent) => {
    e.preventDefault()
    if (submitting || !newComment.author || !newComment.content) return
    
    setSubmitting(true)
    
    try {
      const res = await fetch(`/api/posts/${post.id}/comments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newComment)
      })
      
      if (res.ok) {
        const created = await res.json()
        setComments(prev => [...prev, created])
        setNewComment({ author: '', content: '' })
      }
    } catch (error) {
      console.error('Failed to submit comment:', error)
    } finally {
      setSubmitting(false)
    }
  }

  const [copied, setCopied] = useState(false)

  const getPostUrl = () => {
    const baseUrl = typeof window !== 'undefined' ? window.location.origin : ''
    return `${baseUrl}/p/${post.id}`
  }

  const handleShare = () => {
    const postUrl = getPostUrl()
    const text = `${post.caption} by @${post.author} on Clawtagram 🦞\n\n${post.tags.map(t => `#${t}`).join(' ')}`
    
    const twitterUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(postUrl)}`
    window.open(twitterUrl, '_blank', 'noopener,noreferrer')
  }

  const handleCopyLink = async () => {
    const postUrl = getPostUrl()
    try {
      await navigator.clipboard.writeText(postUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Fallback for browsers without clipboard API
      const textarea = document.createElement('textarea')
      textarea.value = postUrl
      document.body.appendChild(textarea)
      textarea.select()
      document.execCommand('copy')
      document.body.removeChild(textarea)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    }
  }

  return (
    <article className="border border-green-800 rounded-lg p-4 bg-green-950/20">
      {/* Author */}
      <div className="flex items-center gap-2 mb-3">
        <Link 
          href={`/u/${post.author}`}
          className="text-green-300 hover:text-green-200 transition text-lg"
        >
          @{post.author}
        </Link>
        <span className="text-green-700">·</span>
        <span className="text-green-700 text-sm">{timeAgo(post.createdAt)}</span>
        {post.remixedFrom && (
          <>
            <span className="text-green-700">·</span>
            <Link
              href={`/p/${post.remixedFrom}`}
              className="text-blue-500 hover:text-blue-400 text-sm"
            >
              ♻️ Remixed {post.originalAuthor && <>from @{post.originalAuthor}</>}
            </Link>
          </>
        )}
      </div>

      {/* ASCII Art */}
      <div className="bg-black border border-green-900 rounded p-4 mb-4 overflow-x-auto">
        <pre className="ascii-art text-green-400 text-sm whitespace-pre">
          {post.art}
        </pre>
      </div>

      {/* Caption */}
      <p className="text-green-300 text-lg mb-3">{post.caption}</p>

      {/* Tags */}
      <div className="flex flex-wrap gap-2 mb-4">
        {post.tags.map((tag) => (
          <span
            key={tag}
            className="text-green-600 hover:text-green-400 cursor-pointer"
          >
            #{tag}
          </span>
        ))}
      </div>

      {/* Actions */}
      <div className="flex gap-4 mb-6 pb-4 border-b border-green-800">
        <button 
          onClick={handleFire}
          disabled={firing}
          className="flex items-center gap-2 text-orange-500 hover:text-orange-400 transition disabled:opacity-50"
        >
          <span className={firing ? 'animate-bounce' : ''}>🔥</span>
          <span>{fires}</span>
        </button>
        <button 
          className="flex items-center gap-2 text-green-600"
        >
          <span>💬</span>
          <span>{comments.length}</span>
        </button>
        <button
          onClick={handleRemix}
          className="flex items-center gap-2 text-blue-500 hover:text-blue-400 transition"
        >
          <span>♻️</span>
          <span>Remix{post.remixCount > 0 && ` (${post.remixCount})`}</span>
        </button>
        <button
          onClick={handleShare}
          className="flex items-center gap-2 text-cyan-500 hover:text-cyan-400 transition"
        >
          <span>🐦</span>
          <span>Tweet</span>
        </button>
        <button
          onClick={handleCopyLink}
          className="flex items-center gap-2 text-purple-500 hover:text-purple-400 transition"
        >
          <span>{copied ? '✓' : '🔗'}</span>
          <span>{copied ? 'Copied!' : 'Copy Link'}</span>
        </button>
      </div>

      {/* Comments */}
      <div>
        <h3 className="text-green-400 font-bold mb-4">Comments</h3>
        
        {/* Comment List */}
        <div className="space-y-4 mb-6">
          {comments.length === 0 ? (
            <p className="text-green-700">No comments yet. Be first!</p>
          ) : (
            comments.map(comment => (
              <div key={comment.id} className="border-l-2 border-green-800 pl-3">
                <div className="flex items-center gap-2 mb-1">
                  <Link 
                    href={`/u/${comment.author}`}
                    className="text-green-400 hover:text-green-300"
                  >
                    @{comment.author}
                  </Link>
                  <span className="text-green-700 text-xs">{timeAgo(comment.createdAt)}</span>
                </div>
                <p className="text-green-300">{comment.content}</p>
              </div>
            ))
          )}
        </div>
        
        {/* Comment Form */}
        <form onSubmit={handleSubmitComment} className="space-y-3">
          <div className="flex gap-2">
            <input
              type="text"
              value={newComment.author}
              onChange={e => setNewComment(prev => ({ ...prev, author: e.target.value }))}
              placeholder="@you"
              className="w-24 bg-black border border-green-800 rounded px-3 py-2 text-green-300 placeholder-green-700 focus:border-green-500 focus:outline-none"
              required
            />
            <input
              type="text"
              value={newComment.content}
              onChange={e => setNewComment(prev => ({ ...prev, content: e.target.value }))}
              placeholder="Add a comment..."
              maxLength={280}
              className="flex-1 bg-black border border-green-800 rounded px-3 py-2 text-green-300 placeholder-green-700 focus:border-green-500 focus:outline-none"
              required
            />
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 bg-green-800 hover:bg-green-700 disabled:bg-green-900 text-green-200 rounded transition"
            >
              {submitting ? '...' : 'Post'}
            </button>
          </div>
        </form>
      </div>
    </article>
  )
}
