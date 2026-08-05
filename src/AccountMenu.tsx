import { useEffect, useRef, useState } from 'react'
import {
  AUTH_CHANGED_EVENT,
  clearFollowupUser,
  loadFollowupUser,
  type FollowupAuthUser,
} from './followupAuth'

type Props = {
  onOpenArchive: () => void
  onLogin: () => void
}

function shortName(user: FollowupAuthUser) {
  const name = (user.displayName || user.username || '用户').trim()
  return name.length > 8 ? `${name.slice(0, 8)}…` : name
}

function initialOf(user: FollowupAuthUser) {
  const name = (user.displayName || user.username || '用').trim()
  return name.slice(0, 1).toUpperCase()
}

export default function AccountMenu({ onOpenArchive, onLogin }: Props) {
  const [auth, setAuth] = useState<FollowupAuthUser | null>(() => loadFollowupUser())
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const sync = () => setAuth(loadFollowupUser())
    window.addEventListener(AUTH_CHANGED_EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(AUTH_CHANGED_EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (rootRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  const handleLogout = () => {
    const token = auth?.token
    clearFollowupUser()
    setAuth(null)
    setOpen(false)
    if (token) {
      void fetch('/api/auth/logout', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => undefined)
    }
  }

  if (!auth) {
    return (
      <button type="button" className="account-entry" onClick={onLogin}>
        <span className="account-avatar" aria-hidden="true">
          <svg
            viewBox="0 0 24 24"
            width="14"
            height="14"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <circle cx="12" cy="8" r="3.2" />
            <path d="M5.5 19c1.6-3 4-4.5 6.5-4.5S16.9 16 18.5 19" />
          </svg>
        </span>
        登录
      </button>
    )
  }

  return (
    <div className={`account-menu${open ? ' is-open' : ''}`} ref={rootRef}>
      <button
        type="button"
        className="account-entry is-authed"
        aria-expanded={open}
        aria-haspopup="menu"
        data-account-trigger
        onClick={() => setOpen((v) => !v)}
      >
        <span className="account-avatar is-initial" aria-hidden="true">
          {initialOf(auth)}
        </span>
        <span className="account-name">{shortName(auth)}</span>
        <svg
          className="account-caret"
          viewBox="0 0 24 24"
          width="12"
          height="12"
          aria-hidden="true"
        >
          <path fill="currentColor" d="M7 10l5 5 5-5H7z" />
        </svg>
      </button>
      {open ? (
        <div className="account-dropdown" role="menu">
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setOpen(false)
              onOpenArchive()
            }}
          >
            打开档案
          </button>
          <button type="button" role="menuitem" className="is-danger" onClick={handleLogout}>
            退出登录
          </button>
        </div>
      ) : null}
    </div>
  )
}
