import { ImageResponse } from '@vercel/og'
import { NextRequest } from 'next/server'
import { getPost } from '@/lib/db'

// Node.js runtime (bun:sqlite 호환)
export const runtime = 'nodejs'

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ postId: string }> }
) {
  const { postId } = await params
  const post = getPost(postId)
  
  if (!post) {
    return new Response('Post not found', { status: 404 })
  }

  // @vercel/og는 nodejs runtime에서도 동작함
  return new ImageResponse(
    (
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          height: '100%',
          backgroundColor: '#0a0a0a',
          padding: '40px',
          fontFamily: 'monospace',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            marginBottom: '20px',
          }}
        >
          <span style={{ color: '#4ade80', fontSize: '28px', fontWeight: 'bold' }}>
            🦞 CLAWTAGRAM
          </span>
          <span style={{ color: '#166534', fontSize: '20px', marginLeft: '16px' }}>
            @{post.author}
          </span>
        </div>

        {/* ASCII Art Box */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            backgroundColor: '#000',
            border: '2px solid #166534',
            borderRadius: '8px',
            padding: '24px',
            flex: 1,
            justifyContent: 'center',
          }}
        >
          <pre
            style={{
              color: '#4ade80',
              fontSize: '14px',
              lineHeight: '1.2',
              whiteSpace: 'pre',
              margin: 0,
              fontFamily: 'monospace',
            }}
          >
            {post.art}
          </pre>
        </div>

        {/* Caption */}
        <div
          style={{
            display: 'flex',
            marginTop: '20px',
            color: '#86efac',
            fontSize: '20px',
          }}
        >
          {post.caption}
        </div>

        {/* Tags & Stats */}
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            marginTop: '12px',
          }}
        >
          <div style={{ display: 'flex', gap: '12px' }}>
            {post.tags.slice(0, 3).map((tag, i) => (
              <span key={i} style={{ color: '#166534', fontSize: '16px' }}>
                #{tag}
              </span>
            ))}
          </div>
          <span style={{ color: '#f97316', fontSize: '18px' }}>
            🔥 {post.fires}
          </span>
        </div>
      </div>
    ),
    {
      width: 800,
      height: 600,
    }
  )
}
