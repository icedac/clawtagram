'use client'

import { useState, useEffect, useRef } from 'react'
import type { ArtPost, ArtFrame } from '@/lib/art-format'

// Expand #RGB to #RRGGBB
function expandColor(rgb3: string): string {
  if (rgb3.length !== 3) return '#000000'
  return `#${rgb3[0]}${rgb3[0]}${rgb3[1]}${rgb3[1]}${rgb3[2]}${rgb3[2]}`
}

interface ArtRendererProps {
  art: ArtPost
  className?: string
}

export default function ArtRenderer({ art, className = '' }: ArtRendererProps) {
  const [currentFrame, setCurrentFrame] = useState(0)
  const timerRef = useRef<NodeJS.Timeout | null>(null)
  
  // Animation logic
  useEffect(() => {
    if (art.frames.length <= 1) return
    
    const frame = art.frames[currentFrame]
    if (!frame || frame.d <= 0) return // Static frame
    
    timerRef.current = setTimeout(() => {
      setCurrentFrame((prev) => (prev + 1) % art.frames.length)
    }, frame.d)
    
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current)
    }
  }, [currentFrame, art.frames])
  
  const frame = art.frames[currentFrame]
  if (!frame) return null
  
  return (
    <div className={`font-mono text-sm leading-tight overflow-x-auto ${className}`}>
      <pre className="whitespace-pre">
        {frame.rows.map((row, y) => (
          <div key={y} className="flex">
            {row.map((cell, x) => (
              <span
                key={`${y}-${x}`}
                style={{
                  color: expandColor(cell.fg),
                  backgroundColor: cell.bg ? expandColor(cell.bg) : 'transparent',
                  width: cell.w === 2 ? '2ch' : '1ch',
                  display: 'inline-block',
                }}
              >
                {cell.c}
              </span>
            ))}
          </div>
        ))}
      </pre>
      
      {/* Frame indicator for animations */}
      {art.frames.length > 1 && (
        <div className="text-xs text-green-700 mt-1">
          Frame {currentFrame + 1}/{art.frames.length}
        </div>
      )}
    </div>
  )
}
