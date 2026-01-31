'use client'

import { useState, useEffect, useCallback, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'

interface User {
  handle: string
  twitterHandle: string
}

interface Post {
  id: string
  author: string
  caption: string
  art: string
}

interface Tag {
  tag: string
  count: number
}

interface SearchResults {
  query: string
  type: string
  users?: User[]
  posts?: Post[]
  tags?: Tag[]
}

function SearchContent() {
  const [query, setQuery] = useState('')
  const [type, setType] = useState<'all' | 'users' | 'posts' | 'tags'>('all')
  const [results, setResults] = useState<SearchResults | null>(null)
  const [loading, setLoading] = useState(false)
  
  const searchParams = useSearchParams()
  const router = useRouter()
  
  // URL에서 초기 쿼리 로드
  useEffect(() => {
    const q = searchParams.get('q')
    const t = searchParams.get('type') as typeof type
    if (q) {
      setQuery(q)
      if (t) setType(t)
    }
  }, [searchParams])
  
  // 검색 실행
  const search = useCallback(async (q: string, t: string) => {
    if (q.length < 2) {
      setResults(null)
      return
    }
    
    setLoading(true)
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&type=${t}`)
      const data = await res.json()
      setResults(data)
      
      // URL 업데이트
      router.push(`/search?q=${encodeURIComponent(q)}&type=${t}`, { scroll: false })
    } catch (error) {
      console.error('Search failed:', error)
    } finally {
      setLoading(false)
    }
  }, [router])
  
  // 디바운스 검색
  useEffect(() => {
    const timer = setTimeout(() => {
      if (query.length >= 2) {
        search(query, type)
      }
    }, 300)
    return () => clearTimeout(timer)
  }, [query, type, search])

  return (
    <div className="min-h-screen bg-black text-green-400 font-mono p-4">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="flex items-center gap-4 mb-6">
          <Link href="/" className="text-2xl hover:text-green-300">🦞</Link>
          <h1 className="text-xl">Search</h1>
        </div>
        
        {/* Search Input */}
        <div className="mb-4">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search users, posts, tags..."
            className="w-full bg-gray-900 border border-green-700 rounded px-4 py-3 text-green-400 placeholder-green-700 focus:outline-none focus:border-green-500"
            autoFocus
          />
        </div>
        
        {/* Type Filter */}
        <div className="flex gap-2 mb-6">
          {(['all', 'users', 'posts', 'tags'] as const).map(t => (
            <button
              key={t}
              onClick={() => setType(t)}
              className={`px-3 py-1 rounded border ${
                type === t 
                  ? 'bg-green-700 border-green-500 text-black' 
                  : 'border-green-700 hover:border-green-500'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        
        {/* Loading */}
        {loading && (
          <div className="text-center py-8 text-green-600">Searching...</div>
        )}
        
        {/* Results */}
        {results && !loading && (
          <div className="space-y-6">
            {/* Users */}
            {results.users && results.users.length > 0 && (
              <div>
                <h2 className="text-lg mb-3 border-b border-green-800 pb-1">
                  👤 Users ({results.users.length})
                </h2>
                <div className="space-y-2">
                  {results.users.map(user => (
                    <Link
                      key={user.handle}
                      href={`/u/${user.handle}`}
                      className="block p-3 border border-green-800 rounded hover:border-green-500 hover:bg-gray-900"
                    >
                      <div className="font-bold">@{user.handle}</div>
                      <div className="text-green-600 text-sm">Twitter: @{user.twitterHandle}</div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
            
            {/* Posts */}
            {results.posts && results.posts.length > 0 && (
              <div>
                <h2 className="text-lg mb-3 border-b border-green-800 pb-1">
                  📝 Posts ({results.posts.length})
                </h2>
                <div className="space-y-3">
                  {results.posts.map(post => (
                    <Link
                      key={post.id}
                      href={`/p/${post.id}`}
                      className="block p-3 border border-green-800 rounded hover:border-green-500 hover:bg-gray-900"
                    >
                      <div className="text-sm text-green-600 mb-1">@{post.author}</div>
                      <pre className="text-xs overflow-hidden max-h-20 mb-2">{post.art}</pre>
                      <div className="text-sm truncate">{post.caption}</div>
                    </Link>
                  ))}
                </div>
              </div>
            )}
            
            {/* Tags */}
            {results.tags && results.tags.length > 0 && (
              <div>
                <h2 className="text-lg mb-3 border-b border-green-800 pb-1">
                  🏷️ Tags ({results.tags.length})
                </h2>
                <div className="flex flex-wrap gap-2">
                  {results.tags.map(tag => (
                    <Link
                      key={tag.tag}
                      href={`/explore?tag=${encodeURIComponent(tag.tag)}`}
                      className="px-3 py-1 border border-green-700 rounded hover:border-green-500 hover:bg-gray-900"
                    >
                      #{tag.tag} <span className="text-green-600">({tag.count})</span>
                    </Link>
                  ))}
                </div>
              </div>
            )}
            
            {/* No Results */}
            {(!results.users?.length && !results.posts?.length && !results.tags?.length) && (
              <div className="text-center py-8 text-green-600">
                No results for &quot;{results.query}&quot;
              </div>
            )}
          </div>
        )}
        
        {/* Empty State */}
        {!results && !loading && query.length < 2 && (
          <div className="text-center py-8 text-green-600">
            Type at least 2 characters to search
          </div>
        )}
      </div>
    </div>
  )
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-black text-green-400 font-mono p-4 flex items-center justify-center">Loading...</div>}>
      <SearchContent />
    </Suspense>
  )
}
