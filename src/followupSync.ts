/** 问诊会话 → Java「我的随访」同步（需已登录） */

import { getFollowupToken } from './followupAuth'

export type SyncChatMessage = {
  role: 'user' | 'assistant'
  content: string
}

export { getFollowupToken }

export async function syncConsultSessionToFollowup(input: {
  sourceSessionId: string
  title?: string
  messages: SyncChatMessage[]
  summary?: string
}): Promise<boolean> {
  const token = getFollowupToken()
  if (!token) return false

  const messages = input.messages
    .map((m) => ({
      role: m.role,
      content: m.content.trim(),
    }))
    .filter(
      (m) => m.content && m.content !== '__generating__' && !m.content.startsWith('模型没有返回'),
    )

  // 至少要有一轮用户提问
  if (!messages.some((m) => m.role === 'user')) return false

  try {
    const res = await fetch('/api/followups/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        sourceSessionId: input.sourceSessionId,
        title: input.title,
        kind: 'LLM_CHAT',
        summary: input.summary,
        messages,
      }),
    })
    return res.ok
  } catch {
    return false
  }
}
