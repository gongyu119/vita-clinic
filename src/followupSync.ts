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
  imageUrl?: string
}

export { getFollowupToken }

export type FollowupArchiveStatus = 'FOLLOWING' | 'DONE'

export type SyncFollowupResult = {
  ok: boolean
  id?: string
  status?: FollowupArchiveStatus
}

function normalizeStatus(value: unknown): FollowupArchiveStatus | undefined {
  if (value === 'DONE' || value === 'FOLLOWING') return value
  return undefined
}

export async function syncConsultSessionToFollowup(input: {
  sourceSessionId: string
  title?: string
  messages: SyncChatMessage[]
  summary?: string
  kind?: 'LLM_CHAT' | 'HOSPITAL'
  hospitalMeta?: HospitalSyncMeta
  /** 随访中 / 已结束；结束问诊或继续问诊时传入 */
  status?: FollowupArchiveStatus
}): Promise<SyncFollowupResult> {
  const token = getFollowupToken()
  if (!token) return { ok: false }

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
  if (!messages.some((m) => m.role === 'user')) return { ok: false }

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
        ...(input.status ? { status: input.status } : {}),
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
              imageUrl: meta.imageUrl,
            }
          : {}),
      }),
    })
    if (!res.ok) return { ok: false }
    const body = (await res.json().catch(() => ({}))) as {
      id?: unknown
      status?: unknown
    }
    return {
      ok: true,
      id: typeof body.id === 'string' ? body.id : undefined,
      status: normalizeStatus(body.status),
    }
  } catch {
    return { ok: false }
  }
}

/** 仅更新档案状态（结束问诊失败时的兜底） */
export async function patchFollowupStatus(
  id: string,
  status: FollowupArchiveStatus,
): Promise<boolean> {
  const token = getFollowupToken()
  if (!token || !id.trim()) return false
  try {
    const res = await fetch(`/api/followups/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ status }),
    })
    return res.ok
  } catch {
    return false
  }
}

/** 同步并确保状态落库；若 sync 未改到目标状态则再 PATCH */
export async function syncConsultSessionWithStatus(input: {
  sourceSessionId: string
  title?: string
  messages: SyncChatMessage[]
  summary?: string
  kind?: 'LLM_CHAT' | 'HOSPITAL'
  status: FollowupArchiveStatus
}): Promise<boolean> {
  const synced = await syncConsultSessionToFollowup(input)
  if (!synced.ok) return false
  if (synced.status === input.status) return true
  if (synced.id) {
    return patchFollowupStatus(synced.id, input.status)
  }
  return synced.ok
}
