import { NextRequest, NextResponse } from 'next/server'
import Anthropic from '@anthropic-ai/sdk'

const client = new Anthropic()

// POST /api/generate - AI ASCII 아트 생성
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { prompt } = body
    
    if (!prompt) {
      return NextResponse.json(
        { error: 'Missing required field: prompt' },
        { status: 400 }
      )
    }

    const message = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1024,
      messages: [
        {
          role: 'user',
          content: `Create ASCII art based on this prompt: "${prompt}"

Rules:
- Maximum 80 characters wide
- Maximum 20 lines tall
- Use only ASCII characters (no emojis, no unicode)
- Make it creative and visually appealing
- Return ONLY the ASCII art, no explanation or markdown

Example output format:
    /\\_/\\
   ( o.o )
    > ^ <`
        }
      ]
    })

    const textContent = message.content[0]
    if (!textContent || textContent.type !== 'text') {
      throw new Error('Unexpected response type')
    }

    // Clean up: remove any markdown code blocks if present
    let art = textContent.text
      .replace(/```[a-z]*\n?/gi, '')
      .replace(/```/g, '')
      .trim()
    
    // Validate dimensions
    const lines = art.split('\n')
    if (lines.length > 24) {
      art = lines.slice(0, 24).join('\n')
    }
    
    const maxWidth = Math.max(...lines.map(l => l.length))
    if (maxWidth > 80) {
      art = lines.map(l => l.slice(0, 80)).join('\n')
    }

    return NextResponse.json({ art })
  } catch (error) {
    console.error('Failed to generate ASCII art:', error)
    return NextResponse.json(
      { error: 'Failed to generate ASCII art' },
      { status: 500 }
    )
  }
}
