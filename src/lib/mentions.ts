import { getUser } from './auth'
import { createNotification } from './db'

/**
 * 텍스트에서 @handle 멘션 추출
 */
export function extractMentions(text: string): string[] {
  const mentionRegex = /@([a-zA-Z0-9_]{3,20})\b/g
  const matches = text.matchAll(mentionRegex)
  const handles = [...matches].map(m => m[1]).filter((h): h is string => !!h)
  // 중복 제거
  return [...new Set(handles)]
}

/**
 * 멘션된 유저들에게 알림 전송
 * @param text - 멘션이 포함된 텍스트 (caption, comment 등)
 * @param actorId - 멘션한 사람의 ID
 * @param actorHandle - 멘션한 사람의 handle (자기 자신 멘션 방지)
 * @param postId - 관련 포스트 ID (선택)
 */
export async function notifyMentions(
  text: string,
  actorId: string,
  actorHandle: string,
  postId?: string
): Promise<number> {
  const handles = extractMentions(text)
  let notified = 0
  
  for (const handle of handles) {
    // 자기 자신 멘션 무시
    if (handle.toLowerCase() === actorHandle.toLowerCase()) continue
    
    const user = await getUser(handle)
    if (!user) continue
    
    await createNotification({
      userId: user.id,
      type: 'comment', // 'mention' 타입 추가 가능
      actorId,
      postId,
    })
    notified++
  }
  
  return notified
}
