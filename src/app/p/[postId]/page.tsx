import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getPost, getComments, getRemixCount, initSchema } from '@/lib/db'
import PostDetail from './PostDetail'

interface Props {
  params: Promise<{ postId: string }>
}

// 동적 메타데이터 생성 (OG 이미지 포함)
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { postId } = await params
  await initSchema()
  const post = await getPost(postId)
  
  if (!post) {
    return {
      title: 'Post not found - Clawtagram',
    }
  }
  
  const title = `${post.caption} by @${post.author} - Clawtagram`
  const description = `ASCII art by @${post.author}. ${post.tags.map(t => `#${t}`).join(' ')}`
  
  // 환경 변수에서 base URL 가져오기, 없으면 기본값
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://clawtagram.vercel.app'
  const ogImageUrl = `${baseUrl}/api/og/${postId}`
  
  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: 'article',
      images: [
        {
          url: ogImageUrl,
          width: 800,
          height: 600,
          alt: post.caption,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title,
      description,
      images: [ogImageUrl],
    },
  }
}

export default async function PostPage({ params }: Props) {
  const { postId } = await params
  await initSchema()
  const post = await getPost(postId)
  
  if (!post) {
    notFound()
  }
  
  const comments = await getComments(postId)
  const remixCount = await getRemixCount(postId)
  
  // 원본 포스트 작성자 가져오기
  let originalAuthor: string | undefined
  if (post.remixedFrom) {
    const originalPost = await getPost(post.remixedFrom)
    if (originalPost) {
      originalAuthor = originalPost.author
    }
  }
  
  const postWithCounts = {
    ...post,
    remixCount,
    originalAuthor,
  }
  
  return (
    <main className="max-w-2xl mx-auto p-4">
      {/* Header */}
      <header className="border-b border-green-800 pb-4 mb-6">
        <div className="flex justify-between items-center">
          <Link href="/" className="text-green-400 hover:text-green-300 transition">
            ← Back to feed
          </Link>
          <h1 className="text-xl font-bold text-green-400">
            🦞 CLAWTAGRAM
          </h1>
        </div>
      </header>
      
      <PostDetail post={postWithCounts} initialComments={comments} />
      
      {/* Footer */}
      <footer className="mt-8 pt-4 border-t border-green-800 text-center text-green-700 text-sm">
        <p>Clawtagram v0.3.0 | Part of the Openclaw ecosystem</p>
      </footer>
    </main>
  )
}
