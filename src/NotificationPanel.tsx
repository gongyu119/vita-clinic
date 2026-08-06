import { useCallback, useEffect, useRef, useState } from 'react'
import { AUTH_CHANGED_EVENT, getFollowupToken } from './followupAuth'
import './NotificationPanel.css'

export type NoticeItem = {
  id: string
  title: string
  body?: string
  time: string
  read?: boolean
}

const FALLBACK_NOTICES: NoticeItem[] = [
  {
    id: 'hint-1',
    title: '登录「诊疗档案」后，这里会显示档案修改、同步等提醒',
    time: '提示',
  },
  {
    id: 'hint-2',
    title: '安全提示：急症场景请优先拨打当地急救电话',
    time: '提示',
  },
]

type ApiNotice = {
  id: string
  title: string
  body?: string
  read: boolean
  createdAt: string
}

type Props = {
  open: boolean
  onClose: () => void
  onUnreadChange?: (count: number) => void
}

function formatRelative(iso: string) {
  const ts = new Date(iso).getTime()
  if (Number.isNaN(ts)) return iso
  const diff = Date.now() - ts
  const mins = Math.floor(diff / 60000)
  if (mins < 1) return '刚刚'
  if (mins < 60) return `${mins} 分钟前`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours} 小时前`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days} 天前`
  return new Date(iso).toLocaleString('zh-CN', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

async function fetchNotifications(token: string): Promise<{ items: NoticeItem[]; unread: number }> {
  const res = await fetch('/api/notifications', {
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!res.ok) {
    throw new Error('load failed')
  }
  const data = (await res.json()) as { items?: ApiNotice[]; unread?: number }
  const items = (data.items || []).map((n) => ({
    id: n.id,
    title: n.title,
    body: n.body,
    time: formatRelative(n.createdAt),
    read: n.read,
  }))
  return { items, unread: data.unread ?? items.filter((i) => !i.read).length }
}

export default function NotificationPanel({ open, onClose, onUnreadChange }: Props) {
  const panelRef = useRef<HTMLDivElement>(null)
  const onUnreadChangeRef = useRef(onUnreadChange)
  const [items, setItems] = useState<NoticeItem[]>(FALLBACK_NOTICES)
  const [loading, setLoading] = useState(false)
  const [authed, setAuthed] = useState(false)

  useEffect(() => {
    onUnreadChangeRef.current = onUnreadChange
  }, [onUnreadChange])

  const refresh = useCallback(async (markRead = false) => {
    const token = getFollowupToken()
    if (!token) {
      setAuthed(false)
      setItems(FALLBACK_NOTICES)
      onUnreadChangeRef.current?.(0)
      return
    }
    setAuthed(true)
    setLoading(true)
    try {
      if (markRead) {
        await fetch('/api/notifications/read-all', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
        }).catch(() => undefined)
      }
      const data = await fetchNotifications(token)
      setItems(data.items)
      onUnreadChangeRef.current?.(markRead ? 0 : data.unread)
    } catch {
      setItems(FALLBACK_NOTICES)
      onUnreadChangeRef.current?.(0)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void refresh(false)
    }, 0)
    // 定期拉取，配合后端过期清理，未读角标也会更新
    const poll = window.setInterval(
      () => {
        void refresh(false)
      },
      5 * 60 * 1000,
    )
    const onRefresh = () => void refresh(false)
    window.addEventListener('vita-notifications-refresh', onRefresh)
    window.addEventListener(AUTH_CHANGED_EVENT, onRefresh)
    window.addEventListener('storage', onRefresh)
    return () => {
      window.clearTimeout(timer)
      window.clearInterval(poll)
      window.removeEventListener('vita-notifications-refresh', onRefresh)
      window.removeEventListener(AUTH_CHANGED_EVENT, onRefresh)
      window.removeEventListener('storage', onRefresh)
    }
  }, [refresh])

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => {
      void refresh(true)
    }, 0)

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (panelRef.current?.contains(target)) return
      if ((target as Element).closest?.('[data-notice-trigger]')) return
      onClose()
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }

    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose, refresh])

  if (!open) return null

  return (
    <div
      ref={panelRef}
      className="notice-panel"
      role="dialog"
      aria-label="系统通知"
      aria-modal="false"
    >
      <header className="notice-panel-head">
        <div>
          <p className="notice-eyebrow">NOTIFICATIONS</p>
          <h2>系统通知</h2>
          <p className="notice-sub">
            {loading ? '加载中…' : authed ? '诊疗档案协作提醒' : '未登录诊疗档案'}
          </p>
        </div>
        <button type="button" className="notice-close" onClick={onClose} aria-label="关闭通知">
          ×
        </button>
      </header>

      <ol className="notice-timeline">
        {items.length === 0 ? (
          <li className="notice-item is-right">
            <div className="notice-card">
              <p className="notice-title">暂无协作通知</p>
              <p className="notice-body">
                在诊疗档案里修改标题/状态，或问诊同步后，这里会出现提醒。
              </p>
              <time className="notice-time">—</time>
            </div>
            <span className="notice-dot" aria-hidden="true" />
          </li>
        ) : (
          items.map((item, index) => (
            <li
              key={item.id}
              className={`notice-item${index % 2 === 0 ? ' is-right' : ' is-left'}${item.read === false ? ' is-unread' : ''}`}
            >
              <div className="notice-card">
                <p className="notice-title">{item.title}</p>
                {item.body ? <p className="notice-body">{item.body}</p> : null}
                <time className="notice-time">{item.time}</time>
              </div>
              <span className="notice-dot" aria-hidden="true" />
            </li>
          ))
        )}
      </ol>
    </div>
  )
}
