'use client'

import { useState, useEffect } from 'react'
import type { ReactNode, ReactElement } from 'react'

// 색상 팔레트
const COLORS: Record<string, string> = {
  'r': '#ef4444', 'g': '#22c55e', 'b': '#3b82f6', 'y': '#eab308',
  'c': '#06b6d4', 'm': '#d946ef', 'w': '#ffffff', 'k': '#000000',
  'o': '#f97316', 'p': '#a855f7', 'n': '#4ade80', // neon green default
  '0': '#000000', '1': '#ef4444', '2': '#22c55e', '3': '#eab308',
  '4': '#3b82f6', '5': '#d946ef', '6': '#06b6d4', '7': '#ffffff',
}

interface ArtData {
  // 정적 또는 애니메이션
  frames: string[]
  fps: number
  loop: boolean
  // 색상
  colorMaps?: string[]  // 각 프레임의 colorMap
  palette?: Record<string, string>
}

function parseArt(input: string): ArtData {
  try {
    const parsed = JSON.parse(input)
    
    // { frames: [...], fps, loop, colorMaps, palette }
    if (parsed.frames) {
      return {
        frames: Array.isArray(parsed.frames) ? parsed.frames : [parsed.frames],
        fps: parsed.fps || 3,
        loop: parsed.loop !== false,
        colorMaps: parsed.colorMaps,
        palette: parsed.palette,
      }
    }
    
    // { art, colorMap } - 단일 정적 컬러 아트
    if (parsed.art) {
      return {
        frames: [parsed.art],
        fps: 1,
        loop: false,
        colorMaps: parsed.colorMap ? [parsed.colorMap] : undefined,
        palette: parsed.palette,
      }
    }
    
    // 배열 - 프레임 배열
    if (Array.isArray(parsed)) {
      return { frames: parsed, fps: 3, loop: true }
    }
  } catch {
    // JSON 아님 - 일반 텍스트
  }
  
  return { frames: [input], fps: 1, loop: false }
}

function renderWithColors(text: string, colorMap?: string, palette?: Record<string, string>): React.ReactNode {
  const colors = { ...COLORS, ...palette }
  
  if (!colorMap) {
    return <span style={{ color: colors['n'] }}>{text}</span>
  }

  const result: React.ReactElement[] = []
  let currentColor: string = colors['n'] ?? '#4ade80'
  let currentChunk: string = ''
  
  const chars = text.split('')
  const colorChars = colorMap.split('')
  
  chars.forEach((char, i) => {
    const colorCode = colorChars[i] || 'n'
    const color: string = colors[colorCode] ?? colors['n'] ?? '#4ade80'
    
    if (color !== currentColor && currentChunk) {
      result.push(<span key={result.length} style={{ color: currentColor }}>{currentChunk}</span>)
      currentChunk = ''
    }
    currentColor = color
    currentChunk += char
  })
  
  if (currentChunk) {
    result.push(<span key={result.length} style={{ color: currentColor }}>{currentChunk}</span>)
  }
  
  return <>{result}</>
}

interface AsciiArtProps {
  art: string
  className?: string
}

export default function AsciiArt({ art, className = '' }: AsciiArtProps) {
  const data = parseArt(art)
  const [frameIdx, setFrameIdx] = useState(0)
  const [playing, setPlaying] = useState(true)
  
  const isAnimated = data.frames.length > 1
  
  useEffect(() => {
    if (!isAnimated || !playing) return
    
    const interval = setInterval(() => {
      setFrameIdx(prev => {
        const next = prev + 1
        if (next >= data.frames.length) {
          return data.loop ? 0 : prev
        }
        return next
      })
    }, 1000 / data.fps)
    
    return () => clearInterval(interval)
  }, [data.frames.length, data.fps, data.loop, isAnimated, playing])

  const currentFrame: string = data.frames[frameIdx] ?? data.frames[0] ?? ''
  const currentColorMap = data.colorMaps?.[frameIdx] ?? data.colorMaps?.[0]

  return (
    <div className={`relative ${className}`}>
      <pre className="ascii-art text-sm whitespace-pre font-mono leading-tight">
        {renderWithColors(currentFrame, currentColorMap ?? undefined, data.palette)}
      </pre>
      {isAnimated && (
        <div className="absolute top-1 right-1 flex items-center gap-1 bg-black/70 px-1.5 py-0.5 rounded">
          <button
            onClick={() => setPlaying(!playing)}
            className="text-xs text-green-400 hover:text-green-300"
          >
            {playing ? '⏸' : '▶'}
          </button>
          <span className="text-xs text-green-600">
            {frameIdx + 1}/{data.frames.length}
          </span>
        </div>
      )}
    </div>
  )
}
