/** 问诊会话 → Java「我的随访」同步（需已登录） */

import { getFollowupToken } from './followupAuth'

export type SyncChatMessage = {
  role: 'user' | 'assistant'
  content: string
  /** 用户上传的图片（data URL），可选 */
  image?: string
}

export type HospitalSyncMeta = {
  hospital: string
  department: string
  hospitalAddress?: string
  phoneMain?: string
  phoneAppoint?: string
  doctorName?: string
  doctorTitle?: string
  doctorSpecialty?: string
  sourceUrl?: string
}

export { getFollowupToken }

export async function syncConsultSessionToFollowup(input: {
  sourceSessionId: string
  title?: string
  messages: SyncChatMessage[]
  summary?: string
  kind?: 'LLM_CHAT' | 'HOSPITAL'
  hospitalMeta?: HospitalSyncMeta
}): Promise<boolean> {
  const token = getFollowupToken()
  if (!token) return false

  const messages = input.messages
    .map((m) => ({
      role: m.role,
      content: m.content.trim(),
      ...(m.image ? { image: m.image } : {}),
    }))
    .filter(
      (m) => m.content && m.content !== '__generating__' && !m.content.startsWith('模型没有返回'),
    )

  // 至少要有一轮用户提问
  if (!messages.some((m) => m.role === 'user')) return false

  const kind = input.kind ?? 'LLM_CHAT'
  const meta = input.hospitalMeta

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
        kind,
        summary: input.summary,
        messages,
        ...(meta
          ? {
              hospital: meta.hospital,
              department: meta.department,
              hospitalAddress: meta.hospitalAddress,
              phoneMain: meta.phoneMain,
              phoneAppoint: meta.phoneAppoint,
              doctorName: meta.doctorName,
              doctorTitle: meta.doctorTitle,
              doctorSpecialty: meta.doctorSpecialty,
              sourceUrl: meta.sourceUrl,
            }
          : {}),
      }),
    })
    return res.ok
  } catch {
    return false
  }
}
