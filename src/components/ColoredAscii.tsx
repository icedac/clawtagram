'use client'

import React from 'react'

// 색상 팔레트 정의
const COLOR_PALETTE: Record<string, string> = {
  // 기본 ANSI 색상
  'r': '#ef4444', // red
  'g': '#22c55e', // green
  'b': '#3b82f6', // blue
  'y': '#eab308', // yellow
  'c': '#06b6d4', // cyan
  'm': '#d946ef', // magenta
  'w': '#ffffff', // white
  'k': '#000000', // black (key)
  'o': '#f97316', // orange
  'p': '#a855f7', // purple
  'n': '#10b981', // neon green (기본)
  
  // 숫자로도 접근 가능
  '0': '#000000',
  '1': '#ef4444',
  '2': '#22c55e',
  '3': '#eab308',
  '4': '#3b82f6',
  '5': '#d946ef',
  '6': '#06b6d4',
  '7': '#ffffff',
}

interface ColoredAsciiProps {
  art: string
  colorMap?: string  // 각 문자에 대응하는 색상 코드 (예: "rrrggggbbb")
  palette?: Record<string, string>  // 커스텀 팔레트
  className?: string
}

// art와 colorMap을 합쳐서 색상 적용
// colorMap이 art와 같은 구조 (줄바꿈 포함)
function renderColoredArt(art: string, colorMap?: string, palette?: Record<string, string>): React.ReactElement[] {
  const colors = { ...COLOR_PALETTE, ...palette }
  
  if (!colorMap) {
    // colorMap 없으면 기본 녹색
    return [<span key="0" style={{ color: colors['n'] }}>{art}</span>]
  }

  const artChars = art.split('')
  const colorChars = colorMap.split('')
  
  const result: React.ReactElement[] = []
  let currentColor: string = colors['n'] ?? '#4ade80'
  let currentChunk: string = ''
  
  artChars.forEach((char, i) => {
    const colorCode = colorChars[i] || 'n'
    const color: string = colors[colorCode] ?? colors['n'] ?? '#4ade80'
    
    if (color !== currentColor) {
      if (currentChunk) {
        result.push(
          <span key={result.length} style={{ color: currentColor }}>
            {currentChunk}
          </span>
        )
      }
      currentColor = color
      currentChunk = char
    } else {
      currentChunk += char
    }
  })
  
  if (currentChunk) {
    result.push(
      <span key={result.length} style={{ color: currentColor }}>
        {currentChunk}
      </span>
    )
  }
  
  return result
}

// JSON 형식으로 색상 정보 포함된 art 파싱
// { art: "...", colorMap: "...", palette: {...} }
function parseColoredArt(input: string): { art: string, colorMap?: string, palette?: Record<string, string> } {
  try {
    const parsed = JSON.parse(input)
    if (parsed.art) {
      return {
        art: parsed.art,
        colorMap: parsed.colorMap,
        palette: parsed.palette
      }
    }
  } catch {
    // JSON 아니면 일반 텍스트
  }
  return { art: input }
}

export default function ColoredAscii({ art, colorMap, palette, className = '' }: ColoredAsciiProps) {
  const parsed = parseColoredArt(art)
  const finalArt = parsed.art
  const finalColorMap = colorMap || parsed.colorMap
  const finalPalette = palette || parsed.palette

  const rendered = renderColoredArt(finalArt, finalColorMap, finalPalette)

  return (
    <pre className={`ascii-art text-sm whitespace-pre font-mono ${className}`}>
      {rendered}
    </pre>
  )
}
