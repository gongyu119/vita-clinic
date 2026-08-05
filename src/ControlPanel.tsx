import { useCallback, useEffect, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent } from 'react'
import type { AvatarActionId } from './avatarActions'
import type { TtsParams } from './ttsParams'

type Props = {
  open: boolean
  onToggle: () => void
  lipPreview: boolean
  onLipPreviewChange: (on: boolean) => void
  avatarConnected: boolean
  actions: readonly { id: AvatarActionId; label: string }[]
  selectedAction: AvatarActionId | ''
  onPickAction: (id: AvatarActionId) => void
  actionStatus?: string
  onStartAvatar: () => void
  onPreviewSpeech: () => void
  onPauseSpeech: () => void
  onDisconnect: () => void
  tts: TtsParams
  onTtsChange: (next: Partial<TtsParams>) => void
  onTtsReset: () => void
}

type FabPos = { x: number; y: number }

const FAB_SIZE = 52
const FAB_STORAGE_KEY = 'vita-control-fab-pos'

function defaultFabPos(): FabPos {
  if (typeof window === 'undefined') return { x: 16, y: 280 }
  return {
    x: 16,
    y: Math.max(80, Math.round(window.innerHeight / 2 - FAB_SIZE / 2)),
  }
}

function clampFabPos(pos: FabPos): FabPos {
  const maxX = Math.max(8, window.innerWidth - FAB_SIZE - 8)
  const maxY = Math.max(8, window.innerHeight - FAB_SIZE - 8)
  return {
    x: Math.min(maxX, Math.max(8, pos.x)),
    y: Math.min(maxY, Math.max(8, pos.y)),
  }
}

function readStoredFabPos(): FabPos {
  try {
    const raw = localStorage.getItem(FAB_STORAGE_KEY)
    if (!raw) return defaultFabPos()
    const parsed = JSON.parse(raw) as FabPos
    if (typeof parsed.x !== 'number' || typeof parsed.y !== 'number') return defaultFabPos()
    return clampFabPos(parsed)
  } catch {
    return defaultFabPos()
  }
}

export default function ControlPanel({
  open,
  onToggle,
  lipPreview,
  onLipPreviewChange,
  avatarConnected,
  actions,
  selectedAction,
  onPickAction,
  actionStatus = '',
  onStartAvatar,
  onPreviewSpeech,
  onPauseSpeech,
  onDisconnect,
  tts,
  onTtsChange,
  onTtsReset,
}: Props) {
  const [fabPos, setFabPos] = useState<FabPos>(() => readStoredFabPos())
  const [dragging, setDragging] = useState(false)
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startY: number
    originX: number
    originY: number
    moved: boolean
  } | null>(null)

  useEffect(() => {
    const onResize = () => setFabPos((pos) => clampFabPos(pos))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const onFabPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (event.button !== 0) return
      event.currentTarget.setPointerCapture(event.pointerId)
      dragRef.current = {
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        originX: fabPos.x,
        originY: fabPos.y,
        moved: false,
      }
      setDragging(true)
    },
    [fabPos.x, fabPos.y],
  )

  const onFabPointerMove = useCallback((event: ReactPointerEvent<HTMLButtonElement>) => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const dx = event.clientX - drag.startX
    const dy = event.clientY - drag.startY
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) drag.moved = true
    setFabPos(
      clampFabPos({
        x: drag.originX + dx,
        y: drag.originY + dy,
      }),
    )
  }, [])

  const endFabPointer = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      const drag = dragRef.current
      if (!drag || drag.pointerId !== event.pointerId) return
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
      const moved = drag.moved
      const next = clampFabPos(fabPos)
      dragRef.current = null
      setDragging(false)
      setFabPos(next)
      try {
        localStorage.setItem(FAB_STORAGE_KEY, JSON.stringify(next))
      } catch {
        // ignore
      }
      // 没怎么拖动 → 当作点击，开关控制台
      if (!moved) onToggle()
    },
    [fabPos, onToggle],
  )

  return (
    <>
      <button
        type="button"
        className={`control-fab${open ? ' is-open' : ''}${dragging ? ' is-dragging' : ''}`}
        style={{ left: fabPos.x, top: fabPos.y }}
        aria-expanded={open}
        aria-controls="avatar-control-panel"
        title="拖动可移动，点击打开控制台"
        onPointerDown={onFabPointerDown}
        onPointerMove={onFabPointerMove}
        onPointerUp={endFabPointer}
        onPointerCancel={endFabPointer}
      >
        <span className="control-fab-grip" aria-hidden="true">
          <i />
          <i />
          <i />
          <i />
          <i />
          <i />
        </span>
        <span className="control-fab-text">控制</span>
      </button>

      {open && <div className="control-backdrop" onClick={onToggle} aria-hidden="true" />}

      <aside
        id="avatar-control-panel"
        className={`control-drawer${open ? ' is-open' : ''}`}
        aria-hidden={!open}
      >
        <header className="control-drawer-head">
          <span className="control-fab-grip" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
          <strong>控制</strong>
          <button type="button" className="control-close" onClick={onToggle} aria-label="关闭">
            ×
          </button>
        </header>

        <div className="control-drawer-body">
          <section className="control-section">
            <p className="control-section-title">呈现模式</p>
            <button
              type="button"
              className={`control-mode-btn${lipPreview ? ' is-on' : ''}`}
              onClick={() => onLipPreviewChange(!lipPreview)}
            >
              自研口型预览 · {lipPreview ? '开' : '关'}
            </button>
            <p className="control-hint">
              {lipPreview ? '当前预览: 本地口型画布' : '当前为主路径: 讯飞小维'}
            </p>
          </section>

          <section className="control-section">
            <p className="control-section-title">科普助手 · 小维</p>
            <div className="control-field">
              <span>动画效果（点击即可切换并播放）</span>
              <div className="control-action-grid" role="listbox" aria-label="动画效果">
                {actions.map((action) => (
                  <button
                    key={action.id}
                    type="button"
                    role="option"
                    aria-selected={action.id === selectedAction}
                    className={`control-action-item${action.id === selectedAction ? ' is-active' : ''}`}
                    disabled={!avatarConnected}
                    onClick={() => onPickAction(action.id)}
                  >
                    {action.label}
                  </button>
                ))}
              </div>
              {!avatarConnected && (
                <p className="control-hint">虚拟人未连接时无法切换动作，请先启动虚拟人</p>
              )}
              {actionStatus && <p className="control-hint control-action-status">{actionStatus}</p>}
            </div>

            <div className="control-btn-stack">
              <button type="button" onClick={onStartAvatar} disabled={avatarConnected}>
                启动虚拟人
              </button>
              <button type="button" onClick={onPreviewSpeech} disabled={!avatarConnected}>
                试听播报
              </button>
              <button type="button" onClick={onPauseSpeech} disabled={!avatarConnected}>
                暂停播报
              </button>
            </div>

            <button
              type="button"
              className="control-danger"
              onClick={onDisconnect}
              disabled={!avatarConnected}
            >
              断开虚拟人 (停止计费)
            </button>
          </section>

          <section className="control-section">
            <p className="control-section-title">合成参数 (TTS)</p>
            <p className="control-hint">驱动科普助手播报语速 / 语调 / 音量</p>

            <label className="control-slider">
              <span>
                语速 <b>{tts.speed}</b>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={tts.speed}
                onChange={(event) => onTtsChange({ speed: Number(event.target.value) })}
              />
            </label>
            <label className="control-slider">
              <span>
                语调 <b>{tts.pitch}</b>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={tts.pitch}
                onChange={(event) => onTtsChange({ pitch: Number(event.target.value) })}
              />
            </label>
            <label className="control-slider">
              <span>
                音量 <b>{tts.volume}</b>
              </span>
              <input
                type="range"
                min={0}
                max={100}
                value={tts.volume}
                onChange={(event) => onTtsChange({ volume: Number(event.target.value) })}
              />
            </label>

            <button type="button" className="control-reset" onClick={onTtsReset}>
              恢复默认
            </button>
          </section>
        </div>
      </aside>
    </>
  )
}
