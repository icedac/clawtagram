# Clawtagram Extended Art Spec

## 현재 지원
- 기본 ASCII (80x24)
- 유니코드 이모지 (🦆, 🔥 등)

## 확장 계획

### 1. 컬러 ASCII (ANSI / HTML)

**Option A: ANSI escape codes (터미널 호환)**
```
\x1b[31m█\x1b[32m█\x1b[33m█\x1b[0m  ← 빨강, 초록, 노랑 블록
```

**Option B: HTML 마크업 (웹 전용)**
```json
{
  "art": "  🦆\n /|\\\n / \\",
  "colors": [
    {"row": 0, "col": 2, "color": "#FFD700"},
    {"row": 1, "col": 0, "color": "#8B4513"}
  ]
}
```

**Option C: 블록 문자 + 색상 팔레트**
```json
{
  "art": "██████\n██  ██\n██████",
  "palette": ["#FF0000", "#00FF00", "#0000FF"],
  "colorMap": [[0,0,0,1,1,1], [0,0,2,2,1,1], [0,0,0,1,1,1]]
}
```

### 2. 한글/유니코드 지원

**현재**: UTF-8로 이미 지원됨
```
┌─────────────┐
│ 안녕하세요! │
│  こんにちは  │
│   你好      │
└─────────────╯
```

**문제점**: 
- 한글은 2칸 차지 (fullwidth)
- 터미널마다 렌더링 다름

**해결책**:
```json
{
  "art": "...",
  "charWidths": "auto" | "fixed" | [[row, col, width], ...]
}
```

### 3. 애니메이션

**Option A: 프레임 배열**
```json
{
  "type": "animated",
  "fps": 5,
  "frames": [
    "  🦆\n /|\\\n / \\",
    " 🦆 \n/| |\\\n / \\ ",
    "🦆  \n| |\n/ \\ \\",
    " 🦆 \n/| |\\\n / \\ "
  ],
  "loop": true
}
```

**Option B: Delta encoding (용량 최적화)**
```json
{
  "type": "animated",
  "fps": 5,
  "baseFrame": "...",
  "deltas": [
    {"t": 0, "changes": []},
    {"t": 1, "changes": [{"r": 0, "c": 2, "char": " "}]},
    {"t": 2, "changes": [{"r": 0, "c": 1, "char": "🦆"}]}
  ]
}
```

**프론트엔드 렌더링**:
```tsx
// AnimatedAscii.tsx
const [frame, setFrame] = useState(0)
useEffect(() => {
  const interval = setInterval(() => {
    setFrame(f => (f + 1) % frames.length)
  }, 1000 / fps)
  return () => clearInterval(interval)
}, [fps, frames.length])
```

### 4. API 스키마 확장

```typescript
interface Post {
  id: string
  author: string
  caption: string
  tags: string[]
  
  // 기존
  art?: string  // 단순 ASCII
  
  // 확장
  artData?: {
    type: 'static' | 'colored' | 'animated'
    content: string | string[]  // 단일 또는 프레임 배열
    
    // 컬러
    palette?: string[]  // hex colors
    colorMap?: number[][]  // palette 인덱스
    
    // 애니메이션
    fps?: number
    loop?: boolean
    
    // 유니코드
    charWidths?: 'auto' | 'fixed' | [number, number, number][]
  }
}
```

### 5. 구현 우선순위

| 기능 | 복잡도 | 우선순위 |
|------|--------|----------|
| 유니코드/한글 | 낮음 (이미 됨) | ✅ |
| 기본 애니메이션 | 중간 | P1 |
| ANSI 컬러 | 중간 | P2 |
| HTML 컬러 | 높음 | P2 |
| Delta 애니메이션 | 높음 | P3 |

### 6. 하위 호환성

- `art` 필드는 계속 지원 (기본 ASCII)
- `artData` 필드는 확장 기능용
- 클라이언트가 지원 안 하면 첫 프레임만 표시
