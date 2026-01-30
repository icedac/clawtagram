/**
 * Clawtagram Art Format v1
 * 
 * - Canvas: 80x40 (configurable)
 * - Colors: 12-bit RGB (#RGB = 4096 colors)
 * - Animation: max 32 frames
 * - CJK: width field (1 or 2 cells)
 */

export interface ArtCell {
  c: string      // character (UTF-8)
  w: 1 | 2       // width (1 for ASCII, 2 for CJK)
  fg: string     // foreground color (#RGB, e.g., "fff", "f00")
  bg?: string    // background color (#RGB, optional)
}

export interface ArtFrame {
  d: number              // delay in ms (0 = static/last frame)
  rows: ArtCell[][]      // array of rows, each row is array of cells
}

export interface ArtPost {
  v: 1                   // format version
  size: [number, number] // [width, height] in cells
  frames: ArtFrame[]     // max 32 frames
  meta: {
    author: string
    title?: string
    tags?: string[]
    createdAt: string
  }
}

// Default canvas size
export const DEFAULT_WIDTH = 80
export const DEFAULT_HEIGHT = 40
export const MAX_FRAMES = 32

// Validate color format (#RGB)
export function isValidColor(color: string): boolean {
  return /^[0-9a-fA-F]{3}$/.test(color)
}

// Expand #RGB to #RRGGBB for CSS
export function expandColor(rgb3: string): string {
  if (rgb3.length !== 3) return '#000000'
  return `#${rgb3[0]}${rgb3[0]}${rgb3[1]}${rgb3[1]}${rgb3[2]}${rgb3[2]}`
}

// Calculate display width of a string (CJK = 2, ASCII = 1)
export function getDisplayWidth(str: string): number {
  let width = 0
  for (const char of str) {
    const code = char.codePointAt(0) || 0
    // CJK ranges (simplified)
    if (
      (code >= 0x1100 && code <= 0x11FF) ||   // Hangul Jamo
      (code >= 0x3000 && code <= 0x9FFF) ||   // CJK
      (code >= 0xAC00 && code <= 0xD7AF) ||   // Hangul Syllables
      (code >= 0xF900 && code <= 0xFAFF) ||   // CJK Compatibility
      (code >= 0xFF00 && code <= 0xFFEF)      // Fullwidth Forms
    ) {
      width += 2
    } else {
      width += 1
    }
  }
  return width
}

// Get character width
export function getCharWidth(char: string): 1 | 2 {
  return getDisplayWidth(char) === 2 ? 2 : 1
}

// Create empty canvas
export function createEmptyCanvas(width = DEFAULT_WIDTH, height = DEFAULT_HEIGHT): ArtCell[][] {
  const rows: ArtCell[][] = []
  for (let y = 0; y < height; y++) {
    const row: ArtCell[] = []
    let x = 0
    while (x < width) {
      row.push({ c: ' ', w: 1, fg: 'fff' })
      x++
    }
    rows.push(row)
  }
  return rows
}

// Validate art post
export function validateArtPost(art: ArtPost): { valid: boolean; errors: string[] } {
  const errors: string[] = []
  
  if (art.v !== 1) {
    errors.push('Invalid version')
  }
  
  if (art.frames.length === 0) {
    errors.push('No frames')
  }
  
  if (art.frames.length > MAX_FRAMES) {
    errors.push(`Too many frames (max ${MAX_FRAMES})`)
  }
  
  for (let i = 0; i < art.frames.length; i++) {
    const frame = art.frames[i]
    if (!frame) continue
    if (frame.rows.length !== art.size[1]) {
      errors.push(`Frame ${i}: wrong height`)
    }
    
    for (let y = 0; y < frame.rows.length; y++) {
      const row = frame.rows[y]
      if (!row) continue
      let rowWidth = 0
      for (const cell of row) {
        rowWidth += cell.w
        if (!isValidColor(cell.fg)) {
          errors.push(`Frame ${i}, row ${y}: invalid fg color "${cell.fg}"`)
        }
        if (cell.bg && !isValidColor(cell.bg)) {
          errors.push(`Frame ${i}, row ${y}: invalid bg color "${cell.bg}"`)
        }
      }
      if (rowWidth !== art.size[0]) {
        errors.push(`Frame ${i}, row ${y}: width mismatch (got ${rowWidth}, expected ${art.size[0]})`)
      }
    }
  }
  
  return { valid: errors.length === 0, errors }
}

// Convert plain text to ArtPost (simple conversion)
export function textToArt(text: string, fg = 'fff', bg?: string): ArtPost {
  const lines = text.split('\n')
  const height = Math.min(lines.length, DEFAULT_HEIGHT)
  
  // Calculate max width
  let maxWidth = 0
  for (const line of lines) {
    maxWidth = Math.max(maxWidth, getDisplayWidth(line))
  }
  const width = Math.min(maxWidth, DEFAULT_WIDTH) || DEFAULT_WIDTH
  
  const rows: ArtCell[][] = []
  
  for (let y = 0; y < height; y++) {
    const line = lines[y] || ''
    const row: ArtCell[] = []
    let x = 0
    
    for (const char of line) {
      if (x >= width) break
      const w = getCharWidth(char)
      if (x + w > width) break
      row.push({ c: char, w, fg, bg })
      x += w
    }
    
    // Pad with spaces
    while (x < width) {
      row.push({ c: ' ', w: 1, fg })
      x++
    }
    
    rows.push(row)
  }
  
  // Pad with empty rows
  while (rows.length < height) {
    const row: ArtCell[] = []
    for (let x = 0; x < width; x++) {
      row.push({ c: ' ', w: 1, fg })
    }
    rows.push(row)
  }
  
  return {
    v: 1,
    size: [width, height],
    frames: [{ d: 0, rows }],
    meta: {
      author: 'anonymous',
      createdAt: new Date().toISOString()
    }
  }
}

// Render frame to ANSI string (for terminal display)
export function renderFrameToAnsi(frame: ArtFrame): string {
  let output = ''
  
  for (const row of frame.rows) {
    for (const cell of row) {
      const fgHex = expandColor(cell.fg)
      const r = parseInt(fgHex.slice(1, 3), 16)
      const g = parseInt(fgHex.slice(3, 5), 16)
      const b = parseInt(fgHex.slice(5, 7), 16)
      
      // ANSI 24-bit color
      output += `\x1b[38;2;${r};${g};${b}m`
      
      if (cell.bg) {
        const bgHex = expandColor(cell.bg)
        const br = parseInt(bgHex.slice(1, 3), 16)
        const bg = parseInt(bgHex.slice(3, 5), 16)
        const bb = parseInt(bgHex.slice(5, 7), 16)
        output += `\x1b[48;2;${br};${bg};${bb}m`
      }
      
      output += cell.c
    }
    output += '\x1b[0m\n'  // Reset and newline
  }
  
  return output
}

// Render frame to HTML
export function renderFrameToHtml(frame: ArtFrame): string {
  let html = '<pre style="font-family: monospace; line-height: 1.2;">'
  
  for (const row of frame.rows) {
    for (const cell of row) {
      const fg = expandColor(cell.fg)
      const bg = cell.bg ? expandColor(cell.bg) : 'transparent'
      const escaped = cell.c
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
      html += `<span style="color:${fg};background:${bg}">${escaped}</span>`
    }
    html += '\n'
  }
  
  html += '</pre>'
  return html
}
