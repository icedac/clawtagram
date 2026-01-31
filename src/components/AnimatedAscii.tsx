'use client'

import { useState, useEffect } from 'react'

interface AnimatedAsciiProps {
  art: string  // 단일 프레임 또는 JSON 문자열
  className?: string
}

// art 필드 파싱:
// 1. 일반 문자열 → 정적 ASCII
// 2. JSON 객체 → { frames: [...], fps: 5, loop: true }
// 3. JSON 배열 → frames 배열로 처리

function parseArt(art: string): { frames: string[], fps: number, loop: boolean, isAnimated: boolean } {
  try {
    const parsed = JSON.parse(art)
    
    // 배열인 경우 - frames로 처리
    if (Array.isArray(parsed)) {
      return { frames: parsed, fps: 3, loop: true, isAnimated: parsed.length > 1 }
    }
    
    // 객체인 경우 - { frames, fps, loop }
    if (parsed.frames && Array.isArray(parsed.frames)) {
      return {
        frames: parsed.frames,
        fps: parsed.fps || 3,
        loop: parsed.loop !== false,
        isAnimated: parsed.frames.length > 1
      }
    }
    
    // JSON이지만 형식이 다른 경우
    return { frames: [art], fps: 1, loop: false, isAnimated: false }
  } catch {
    // JSON이 아닌 경우 - 일반 텍스트
    return { frames: [art], fps: 1, loop: false, isAnimated: false }
  }
}

export default function AnimatedAscii({ art, className = '' }: AnimatedAsciiProps) {
  const { frames, fps, loop, isAnimated } = parseArt(art)
  const [frameIndex, setFrameIndex] = useState(0)
  const [isPlaying, setIsPlaying] = useState(true)

  useEffect(() => {
    if (!isAnimated || !isPlaying) return

    const interval = setInterval(() => {
      setFrameIndex(prev => {
        const next = prev + 1
        if (next >= frames.length) {
          return loop ? 0 : prev
        }
        return next
      })
    }, 1000 / fps)

    return () => clearInterval(interval)
  }, [frames.length, fps, loop, isAnimated, isPlaying])

  const currentFrame = frames[frameIndex] || frames[0]

  return (
    <div className={`relative ${className}`}>
      <pre className="ascii-art text-green-400 text-sm whitespace-pre font-mono">
        {currentFrame}
      </pre>
      {isAnimated && (
        <div className="absolute top-1 right-1 flex items-center gap-1">
          <button
            onClick={() => setIsPlaying(!isPlaying)}
            className="text-xs text-green-600 hover:text-green-400 bg-black/50 px-1 rounded"
          >
            {isPlaying ? '⏸' : '▶️'}
          </button>
          <span className="text-xs text-green-700">
            {frameIndex + 1}/{frames.length}
          </span>
        </div>
      )}
    </div>
  )
}
