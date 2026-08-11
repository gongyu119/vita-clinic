import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  AUTH_CHANGED_EVENT,
  clearFollowupUser,
  loadFollowupUser,
  saveFollowupUser,
  type FollowupAuthUser,
} from './followupAuth'
import { resolveHospitalImage } from './hospitalImages'
import './TicketsPage.css'

const PAGE_SIZE_OPTIONS = [10, 20, 50] as const

type FollowupKind = 'LLM_CHAT' | 'HOSPITAL'
type FollowupStatus = 'FOLLOWING' | 'DONE'

type FollowupListItem = {
  id: string
  title: string
  kind: FollowupKind
  hospital: string | null
  department: string | null
  summary: string
  status: FollowupStatus
  createdAt: string
  updatedAt: string
  messageCount: number
  sourceSessionId?: string | null
  fromLiveChat?: boolean
}

type ChatMessage = { role: string; content: string; image?: string }

type FollowupDetail = FollowupListItem & {
  userId: string
  messages: ChatMessage[]
  sourceSessionId?: string | null
  hospitalAddress?: string | null
  phoneMain?: string | null
  phoneAppoint?: string | null
  doctorName?: string | null
  doctorTitle?: string | null
  doctorSpecialty?: string | null
  sourceUrl?: string | null
  imageUrl?: string | null
}

type ActivityItem = {
  id: string
  followupId: string
  actorName: string
  action: string
  detail: string
  createdAt: string
}

type PageResult = {
  items: FollowupListItem[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

type AuthUser = FollowupAuthUser

type Props = {
  onGoConsult: (opts?: {
    prompt?: string
    resumeSessionId?: string
    resumeTitle?: string
    resumeMessages?: Array<{ role: string; content: string; image?: string }>
    resumeStatus?: FollowupStatus
  }) => void
  /** 档案标题修改后，同步到左侧问诊会话列表 */
  onArchiveTitleChange?: (opts: { sessionId: string; title: string }) => void
}

const KIND_LABEL: Record<FollowupKind, string> = {
  LLM_CHAT: '智能问答',
  HOSPITAL: '医院问诊',
}

const STATUS_LABEL: Record<FollowupStatus, string> = {
  FOLLOWING: '随访中',
  DONE: '已结束',
}

async function api<T>(url: string, init?: RequestInit & { token?: string }): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(init?.headers as Record<string, string> | undefined),
  }
  if (init?.token) headers.Authorization = `Bearer ${init.token}`

  const res = await fetch(url, { ...init, headers })
  const body = (await res.json().catch(() => ({}))) as T & { message?: string }
  if (!res.ok) {
    throw new Error(body.message || `请求失败 (${res.status})`)
  }
  return body
}

function formatTime(iso: string) {
  return new Date(iso).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function shortSummary(text: string | null | undefined) {
  const raw = (text ?? '').replace(/\s+/g, ' ').trim()
  if (!raw) return '—'
  return raw.length > 28 ? `${raw.slice(0, 28)}…` : raw
}

/** 生成类似 Ant Design 的页码序列：1 2 3 4 5 … 20 */
function buildPageItems(current: number, totalPages: number): Array<number | 'ellipsis'> {
  const total = Math.max(1, totalPages)
  const cur = Math.min(Math.max(1, current), total)
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1)
  }

  let start = Math.max(2, cur - 2)
  let end = Math.min(total - 1, cur + 2)

  if (cur <= 3) {
    start = 2
    end = Math.min(5, total - 1)
  }
  if (cur >= total - 2) {
    start = Math.max(2, total - 4)
    end = total - 1
  }

  const items: Array<number | 'ellipsis'> = [1]
  if (start > 2) items.push('ellipsis')
  for (let p = start; p <= end; p += 1) items.push(p)
  if (end < total - 1) items.push('ellipsis')
  items.push(total)
  return items
}

export default function TicketsPage({ onGoConsult, onArchiveTitleChange }: Props) {
  const [auth, setAuth] = useState<AuthUser | null>(() => loadFollowupUser())
  const [username, setUsername] = useState('patient')
  const [password, setPassword] = useState('123456')
  const [loginError, setLoginError] = useState<string | null>(null)
  const [loggingIn, setLoggingIn] = useState(false)

  const [list, setList] = useState<FollowupListItem[]>([])
  const [total, setTotal] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [totalPages, setTotalPages] = useState(1)
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [keyword, setKeyword] = useState('')
  const [appliedFrom, setAppliedFrom] = useState('')
  const [appliedTo, setAppliedTo] = useState('')
  const [appliedKeyword, setAppliedKeyword] = useState('')

  const [detail, setDetail] = useState<FollowupDetail | null>(null)
  const [detailOpen, setDetailOpen] = useState(false)
  const [detailLoading, setDetailLoading] = useState(false)
  const [activities, setActivities] = useState<ActivityItem[]>([])
  const [activitiesLoading, setActivitiesLoading] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<FollowupListItem | null>(null)

  const [editTarget, setEditTarget] = useState<FollowupListItem | FollowupDetail | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editStatus, setEditStatus] = useState<FollowupStatus>('FOLLOWING')
  const [editSaving, setEditSaving] = useState(false)
  const [editError, setEditError] = useState<string | null>(null)

  useEffect(() => {
    const sync = () => {
      const next = loadFollowupUser()
      setAuth(next)
      if (!next) {
        setList([])
        setDetail(null)
        setDetailOpen(false)
      }
    }
    window.addEventListener(AUTH_CHANGED_EVENT, sync)
    return () => window.removeEventListener(AUTH_CHANGED_EVENT, sync)
  }, [])

  const handleLogout = useCallback(() => {
    const token = auth?.token
    clearFollowupUser()
    setAuth(null)
    setList([])
    setDetail(null)
    setDetailOpen(false)
    if (token) {
      void api('/api/auth/logout', { method: 'POST', token }).catch(() => undefined)
    }
  }, [auth?.token])

  const loadList = useCallback(
    async (token: string, pageNo: number, size: number, from: string, to: string, kw: string) => {
      setLoading(true)
      setError(null)
      try {
        const params = new URLSearchParams({
          page: String(pageNo),
          pageSize: String(size),
        })
        if (from) params.set('from', from)
        if (to) params.set('to', to)
        if (kw.trim()) params.set('keyword', kw.trim())

        const data = await api<PageResult>(`/api/followups?${params}`, { token })
        setList(data.items)
        setTotal(data.total)
        setPage(data.page)
        setPageSize(data.pageSize || size)
        setTotalPages(Math.max(1, data.totalPages || 1))
      } catch (err) {
        const msg = err instanceof Error ? err.message : '加载失败'
        setError(msg)
        if (msg.includes('登录')) handleLogout()
      } finally {
        setLoading(false)
      }
    },
    [handleLogout],
  )

  useEffect(() => {
    if (!auth?.token) return
    const token = auth.token
    const timer = window.setTimeout(() => {
      void loadList(token, page, pageSize, appliedFrom, appliedTo, appliedKeyword)
    }, 0)
    return () => window.clearTimeout(timer)
  }, [auth?.token, page, pageSize, appliedFrom, appliedTo, appliedKeyword, loadList])

  const onLogin = async (event: FormEvent) => {
    event.preventDefault()
    setLoggingIn(true)
    setLoginError(null)
    try {
      const res = await api<{
        token: string
        userId: string
        displayName: string
        username: string
      }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      })
      const next = {
        token: res.token,
        userId: res.userId,
        displayName: res.displayName,
        username: res.username,
      }
      saveFollowupUser(next)
      setAuth(next)
      setPage(1)
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : '登录失败')
    } finally {
      setLoggingIn(false)
    }
  }

  const onSearch = (event: FormEvent) => {
    event.preventDefault()
    setAppliedFrom(fromDate)
    setAppliedTo(toDate)
    setAppliedKeyword(keyword)
    setPage(1)
  }

  const onResetSearch = () => {
    setFromDate('')
    setToDate('')
    setKeyword('')
    setAppliedFrom('')
    setAppliedTo('')
    setAppliedKeyword('')
    setPage(1)
  }

  const loadActivities = async (token: string, id: string) => {
    setActivitiesLoading(true)
    try {
      const data = await api<ActivityItem[]>(`/api/followups/${id}/activities`, { token })
      setActivities(data)
    } catch {
      setActivities([])
    } finally {
      setActivitiesLoading(false)
    }
  }

  const openDetail = async (id: string) => {
    if (!auth?.token) return
    setDetailOpen(true)
    setDetailLoading(true)
    setDetail(null)
    setError(null)
    try {
      const data = await api<FollowupDetail>(`/api/followups/${id}`, { token: auth.token })
      setDetail(data)
    } catch (err) {
      setError(err instanceof Error ? err.message : '加载详情失败')
      setDetailOpen(false)
    } finally {
      setDetailLoading(false)
    }
  }

  const openEdit = (item: FollowupListItem | FollowupDetail) => {
    setEditTarget(item)
    setEditTitle(item.title)
    setEditStatus(item.status)
    setEditError(null)
    setActivities([])
    if (auth?.token) void loadActivities(auth.token, item.id)
  }

  const closeEdit = () => {
    if (editSaving) return
    setEditTarget(null)
    setEditError(null)
    setActivities([])
  }

  const saveEdit = async () => {
    if (!auth?.token || !editTarget || editSaving) return
    const nextTitle = editTitle.trim()
    if (!nextTitle) {
      setEditError('标题不能为空')
      return
    }
    const titleChanged = nextTitle !== editTarget.title
    const statusChanged = editStatus !== editTarget.status
    if (!titleChanged && !statusChanged) {
      setEditTarget(null)
      return
    }

    setEditSaving(true)
    setEditError(null)
    try {
      const body: { title?: string; status?: string } = {}
      if (titleChanged) body.title = nextTitle
      if (statusChanged) body.status = editStatus
      const updated = await api<FollowupListItem>(`/api/followups/${editTarget.id}`, {
        method: 'PATCH',
        token: auth.token,
        body: JSON.stringify(body),
      })
      setList((prev) => prev.map((row) => (row.id === updated.id ? { ...row, ...updated } : row)))
      if (detail?.id === updated.id) {
        setDetail((prev) => (prev ? { ...prev, ...updated } : prev))
        await loadActivities(auth.token, updated.id)
      }
      if (titleChanged) {
        const sessionId = (
          updated.sourceSessionId ||
          editTarget.sourceSessionId ||
          updated.id ||
          ''
        ).trim()
        if (sessionId) {
          onArchiveTitleChange?.({ sessionId, title: updated.title })
        }
      }
      setEditTarget(null)
      window.dispatchEvent(new Event('vita-notifications-refresh'))
    } catch (err) {
      setEditError(err instanceof Error ? err.message : '保存失败')
    } finally {
      setEditSaving(false)
    }
  }

  const requestDelete = (item: FollowupListItem) => {
    if (!auth?.token || deletingId) return
    setPendingDelete(item)
  }

  const confirmDelete = async () => {
    if (!auth?.token || !pendingDelete || deletingId) return
    const item = pendingDelete
    setDeletingId(item.id)
    setError(null)
    try {
      await api(`/api/followups/${item.id}`, { method: 'DELETE', token: auth.token })
      setPendingDelete(null)
      if (detail?.id === item.id) {
        setDetailOpen(false)
        setDetail(null)
      }
      window.dispatchEvent(new Event('vita-notifications-refresh'))
      const nextTotal = Math.max(0, total - 1)
      const maxPage = Math.max(1, Math.ceil(nextTotal / pageSize))
      const nextPage = Math.min(page, maxPage)
      if (nextPage !== page) setPage(nextPage)
      else await loadList(auth.token, nextPage, pageSize, appliedFrom, appliedTo, appliedKeyword)
    } catch (err) {
      setError(err instanceof Error ? err.message : '删除失败')
      setPendingDelete(null)
    } finally {
      setDeletingId(null)
    }
  }

  if (!auth) {
    return (
      <section className="tickets-page followup-page">
        <div className="fu-login-card">
          <p className="tk-kicker">CLINICAL ARCHIVE</p>
          <h1>登录后查看诊疗档案</h1>
          <p className="tk-lead">登录后可查看历史；在「数字人问诊」里聊天，会自动同步到列表。</p>
          <form className="fu-login-form" onSubmit={(e) => void onLogin(e)}>
            <label>
              账号
              <input
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoComplete="username"
              />
            </label>
            <label>
              密码
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </label>
            {loginError && <p className="fu-error">{loginError}</p>}
            <button type="submit" className="tk-btn tk-btn-primary" disabled={loggingIn}>
              {loggingIn ? '登录中…' : '登录'}
            </button>
          </form>
          <p className="fu-hint">演示账号：patient / 123456</p>
        </div>
      </section>
    )
  }

  return (
    <section className="tickets-page followup-page fu-table-page">
      <header className="tk-hero">
        <div className="tk-hero-copy">
          <p className="tk-kicker">CLINICAL ARCHIVE</p>
          <h1>诊疗档案</h1>
        </div>
        <div className="tk-hero-actions">
          <button
            type="button"
            className="tk-btn tk-btn-ghost"
            onClick={() =>
              auth &&
              void loadList(auth.token, page, pageSize, appliedFrom, appliedTo, appliedKeyword)
            }
          >
            刷新
          </button>
          <button type="button" className="tk-btn tk-btn-ghost" onClick={handleLogout}>
            退出登录
          </button>
          <button type="button" className="tk-btn tk-btn-primary" onClick={() => onGoConsult()}>
            去问诊
          </button>
        </div>
      </header>

      <form className="fu-toolbar" onSubmit={onSearch}>
        <label className="fu-date-range">
          日期
          <span className="fu-date-range-inputs">
            <input
              type="date"
              aria-label="开始日期"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
            <span className="fu-date-sep" aria-hidden="true">
              至
            </span>
            <input
              type="date"
              aria-label="结束日期"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </span>
        </label>
        <label className="fu-keyword">
          关键词
          <input
            type="search"
            placeholder="编号 / 标题"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
          />
        </label>
        <div className="fu-toolbar-actions">
          <button type="submit" className="tk-btn tk-btn-primary">
            搜索
          </button>
          <button type="button" className="tk-btn tk-btn-ghost" onClick={onResetSearch}>
            重置
          </button>
        </div>
      </form>

      {error && (
        <div className="tk-banner" role="alert">
          <strong>提示</strong>
          <span>{error}</span>
        </div>
      )}

      <div className="fu-table-wrap">
        <table className="fu-table">
          <thead>
            <tr>
              <th>编号</th>
              <th>标题</th>
              <th>类型</th>
              <th>状态</th>
              <th>对话数</th>
              <th>更新时间</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={7} className="fu-table-empty">
                  加载中…
                </td>
              </tr>
            ) : list.length === 0 ? (
              <tr>
                <td colSpan={7} className="fu-table-empty">
                  暂无记录，可调整时间筛选或先去问诊同步
                </td>
              </tr>
            ) : (
              list.map((item) => (
                <tr key={item.id}>
                  <td className="fu-mono">{item.id}</td>
                  <td>
                    <div className="fu-title-cell">
                      <strong>{item.title}</strong>
                      <span>{shortSummary(item.summary)}</span>
                    </div>
                  </td>
                  <td>
                    <div className="fu-type-cell">
                      <span className={`fu-kind fu-kind--${item.kind.toLowerCase()}`}>
                        {KIND_LABEL[item.kind]}
                      </span>
                      {item.fromLiveChat && <span className="fu-kind fu-kind--live">来自问诊</span>}
                    </div>
                    {item.kind === 'HOSPITAL' && item.hospital ? (
                      <div className="fu-hospital-hint">{item.hospital}</div>
                    ) : null}
                  </td>
                  <td>
                    <span
                      className={`tk-status tk-status--${item.status === 'DONE' ? 'done' : 'in_progress'}`}
                    >
                      {STATUS_LABEL[item.status]}
                    </span>
                  </td>
                  <td>{item.messageCount}</td>
                  <td>{formatTime(item.updatedAt)}</td>
                  <td>
                    <div className="fu-row-actions">
                      <button
                        type="button"
                        className="fu-link-btn"
                        onClick={() => void openDetail(item.id)}
                      >
                        详情
                      </button>
                      <button type="button" className="fu-link-btn" onClick={() => openEdit(item)}>
                        修改
                      </button>
                      <button
                        type="button"
                        className="fu-link-btn fu-link-btn--danger"
                        disabled={deletingId === item.id}
                        onClick={() => requestDelete(item)}
                      >
                        {deletingId === item.id ? '删除中' : '删除'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <footer className="fu-pager" aria-label="分页">
        <div className="fu-pager-nav">
          <button
            type="button"
            className="fu-page-btn"
            aria-label="上一页"
            disabled={page <= 1 || loading}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
          >
            ‹
          </button>
          {buildPageItems(page, totalPages).map((item, index) =>
            item === 'ellipsis' ? (
              <span key={`e-${index}`} className="fu-page-ellipsis" aria-hidden="true">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                className={`fu-page-btn${page === item ? ' is-active' : ''}`}
                aria-current={page === item ? 'page' : undefined}
                disabled={loading}
                onClick={() => setPage(item)}
              >
                {item}
              </button>
            ),
          )}
          <button
            type="button"
            className="fu-page-btn"
            aria-label="下一页"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
          >
            ›
          </button>
        </div>
        <label className="fu-page-size">
          <select
            value={pageSize}
            disabled={loading}
            onChange={(e) => {
              setPageSize(Number(e.target.value))
              setPage(1)
            }}
            aria-label="每页条数"
          >
            {PAGE_SIZE_OPTIONS.map((size) => (
              <option key={size} value={size}>
                {size} 条/页
              </option>
            ))}
          </select>
        </label>
      </footer>

      {detailOpen && (
        <div className="fu-drawer-mask" onClick={() => setDetailOpen(false)} role="presentation">
          <aside
            className="fu-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="档案详情"
            onClick={(e) => e.stopPropagation()}
          >
            <header className="fu-drawer-head">
              <div>
                <p className="tk-kicker">DETAIL</p>
                <h2>{detailLoading ? '加载中…' : detail?.title || '详情'}</h2>
              </div>
              <button
                type="button"
                className="tk-btn tk-btn-ghost"
                onClick={() => setDetailOpen(false)}
              >
                关闭
              </button>
            </header>

            {detailLoading || !detail ? (
              <p className="tk-empty">正在加载对话…</p>
            ) : detail.kind === 'HOSPITAL' ? (
              <>
                <dl className="tk-meta">
                  <div>
                    <dt>编号</dt>
                    <dd>{detail.id}</dd>
                  </div>
                  <div>
                    <dt>类型</dt>
                    <dd>{KIND_LABEL[detail.kind]}</dd>
                  </div>
                  <div>
                    <dt>状态</dt>
                    <dd>{STATUS_LABEL[detail.status]}</dd>
                  </div>
                </dl>

                <p className="fu-detail-summary">{detail.summary}</p>
                <p className="fu-hospital-note">
                  医院、科室、电话与医生名片摘自公开网页，可点链接核对；下方对话为
                  <strong>演示病历</strong>
                  ，不是真实就诊记录。
                </p>

                <section className="fu-hospital-card" aria-label="就诊机构信息">
                  {(() => {
                    const cover = resolveHospitalImage(detail.hospital, detail.imageUrl)
                    return (
                      <>
                        {cover ? (
                          <div className="fu-hospital-cover">
                            <img src={cover} alt="" />
                            <div className="fu-hospital-cover-mask">
                              <p className="tk-section-label">就诊机构</p>
                              <h3 className="fu-hospital-name">{detail.hospital || '—'}</h3>
                              <p className="fu-hospital-dept">{detail.department || '—'}</p>
                            </div>
                          </div>
                        ) : (
                          <div className="fu-hospital-card-body">
                            <p className="tk-section-label">就诊机构</p>
                            <h3 className="fu-hospital-name">{detail.hospital || '—'}</h3>
                            <p className="fu-hospital-dept">{detail.department || '—'}</p>
                          </div>
                        )}
                        <div className="fu-hospital-card-body">
                          {detail.hospitalAddress ? (
                            <p className="fu-hospital-line">
                              <span>地址</span>
                              {detail.hospitalAddress}
                            </p>
                          ) : null}
                          <div className="fu-hospital-phones">
                            {detail.phoneMain ? (
                              <a
                                className="fu-phone-chip"
                                href={`tel:${detail.phoneMain.replace(/[^\d+]/g, '')}`}
                              >
                                <small>服务热线 / 总机</small>
                                <strong>{detail.phoneMain}</strong>
                              </a>
                            ) : null}
                            {detail.phoneAppoint ? (
                              <div className="fu-phone-chip fu-phone-chip--soft">
                                <small>预约挂号</small>
                                <strong>{detail.phoneAppoint}</strong>
                              </div>
                            ) : null}
                          </div>
                        </div>
                      </>
                    )
                  })()}
                </section>

                <section className="fu-doctor-card" aria-label="医生信息">
                  <p className="tk-section-label">医生信息</p>
                  <div className="fu-doctor-head">
                    <strong>{detail.doctorName || '出诊医师待确认'}</strong>
                    {detail.doctorTitle ? <span>{detail.doctorTitle}</span> : null}
                  </div>
                  {detail.doctorSpecialty ? (
                    <p className="fu-doctor-specialty">擅长：{detail.doctorSpecialty}</p>
                  ) : null}
                  {detail.sourceUrl ? (
                    <a
                      className="fu-source-link"
                      href={detail.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      查看公开来源页 ↗
                    </a>
                  ) : null}
                </section>

                <div className="tk-action-row" style={{ marginBottom: 12 }}>
                  <button
                    type="button"
                    className="tk-btn tk-btn-primary"
                    onClick={() => {
                      setDetailOpen(false)
                      const hospitalHint = [detail.hospital, detail.department, detail.doctorName]
                        .filter(Boolean)
                        .join(' · ')
                      onGoConsult({
                        prompt: `我刚在「${detail.title}」相关门诊随访（${hospitalHint}）。请帮我整理复诊要注意的问题清单，不要给出处方。`,
                      })
                    }}
                  >
                    带着医嘱问小维
                  </button>
                </div>

                <p className="tk-section-label">医患对话（演示）</p>
                <ul className="fu-thread-list">
                  {detail.messages.map((msg, index) => (
                    <li
                      key={`${detail.id}-${index}`}
                      className={`fu-bubble fu-bubble--${msg.role === 'user' ? 'user' : 'doctor'}`}
                    >
                      <span>{msg.role === 'user' ? '患者' : '门诊医生'}</span>
                      <p>{msg.content}</p>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <dl className="tk-meta">
                  <div>
                    <dt>编号</dt>
                    <dd>{detail.id}</dd>
                  </div>
                  <div>
                    <dt>类型</dt>
                    <dd>{KIND_LABEL[detail.kind]}</dd>
                  </div>
                  <div>
                    <dt>更新时间</dt>
                    <dd>{formatTime(detail.updatedAt)}</dd>
                  </div>
                </dl>
                <p className="fu-detail-summary">{detail.summary}</p>
                <div className="tk-action-row" style={{ marginBottom: 12 }}>
                  <button
                    type="button"
                    className="tk-btn tk-btn-primary"
                    onClick={() => {
                      setDetailOpen(false)
                      onGoConsult({
                        resumeSessionId: detail.sourceSessionId || detail.id,
                        resumeTitle: detail.title,
                        resumeStatus: detail.status,
                        resumeMessages: detail.messages.map((m) => ({
                          role: m.role,
                          content: m.content,
                          ...(m.image ? { image: m.image } : {}),
                        })),
                      })
                    }}
                  >
                    继续问诊
                  </button>
                </div>
                <p className="tk-section-label">对话内容</p>
                <ul className="fu-thread-list">
                  {detail.messages.map((msg, index) => (
                    <li
                      key={`${detail.id}-${index}`}
                      className={`fu-bubble fu-bubble--${msg.role}`}
                    >
                      <span>{msg.role === 'user' ? '我' : '小维'}</span>
                      {msg.image ? (
                        <img className="fu-bubble-image" src={msg.image} alt="问诊上传图片" />
                      ) : null}
                      <p>{msg.content}</p>
                    </li>
                  ))}
                </ul>
              </>
            )}
          </aside>
        </div>
      )}

      {editTarget && (
        <div className="fu-confirm-mask" role="presentation" onClick={closeEdit}>
          <div
            className="fu-confirm fu-edit-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="fu-edit-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="fu-edit-title">修改档案</h3>
            <form
              className="fu-edit-form"
              onSubmit={(e) => {
                e.preventDefault()
                void saveEdit()
              }}
            >
              <label>
                标题
                <input
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  maxLength={80}
                  autoFocus
                />
              </label>
              <label>
                状态
                <select
                  value={editStatus}
                  onChange={(e) => setEditStatus(e.target.value as FollowupStatus)}
                >
                  <option value="FOLLOWING">随访中</option>
                  <option value="DONE">已结束</option>
                </select>
              </label>
              <div className="fu-edit-history">
                <p className="tk-section-label">操作记录</p>
                {activitiesLoading ? (
                  <p className="tk-muted">加载中…</p>
                ) : activities.length === 0 ? (
                  <p className="tk-muted">暂无记录</p>
                ) : (
                  <ol className="fu-activity-list">
                    {activities.map((act) => (
                      <li key={act.id}>
                        <div className="fu-activity-head">
                          <p>
                            {act.actorName} · {act.detail}
                          </p>
                          <time>{formatTime(act.createdAt)}</time>
                        </div>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
              {editError && <p className="fu-error">{editError}</p>}
              <div className="fu-confirm-actions">
                <button
                  type="button"
                  className="tk-btn tk-btn-ghost"
                  disabled={editSaving}
                  onClick={closeEdit}
                >
                  取消
                </button>
                <button type="submit" className="tk-btn tk-btn-primary" disabled={editSaving}>
                  {editSaving ? '保存中…' : '保存'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {pendingDelete && (
        <div
          className="fu-confirm-mask"
          role="presentation"
          onClick={() => !deletingId && setPendingDelete(null)}
        >
          <div
            className="fu-confirm"
            role="dialog"
            aria-modal="true"
            aria-labelledby="fu-delete-title"
            aria-describedby="fu-delete-desc"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 id="fu-delete-title">确认删除？</h3>
            <p id="fu-delete-desc">
              将删除档案「{pendingDelete.title}」，对话内容一并清除，且不可恢复。
            </p>
            <div className="fu-confirm-actions">
              <button
                type="button"
                className="tk-btn tk-btn-ghost"
                disabled={Boolean(deletingId)}
                onClick={() => setPendingDelete(null)}
              >
                取消
              </button>
              <button
                type="button"
                className="tk-btn fu-confirm-danger"
                disabled={Boolean(deletingId)}
                onClick={() => void confirmDelete()}
              >
                {deletingId === pendingDelete.id ? '删除中…' : '确认删除'}
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  )
}
