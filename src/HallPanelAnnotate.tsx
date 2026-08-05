import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { HallPanel, HallHotspot } from './hall/panelsInfo'
import { HALL_EXHIBITS } from './hall/equipment'
import { getExhibitIntro } from './hall/exhibitsInfo'
import './HallPanelAnnotate.css'

type Props = {
  panel: HallPanel
  activeHotspotId: string | null
  onSelectHotspot: (id: string | null) => void
  onClose: () => void
  onPickExhibit: (id: string) => void
}

type Line = {
  id: string
  x1: number
  y1: number
  x2: number
  y2: number
}

function panelImage(panelId: string) {
  return `/hall/${panelId}.png`
}

export default function HallPanelAnnotate({
  panel,
  activeHotspotId,
  onSelectHotspot,
  onClose,
  onPickExhibit,
}: Props) {
  const boardRef = useRef<HTMLDivElement>(null)
  const photoRef = useRef<HTMLDivElement>(null)
  const boxRefs = useRef<Record<string, HTMLElement | null>>({})
  const [lines, setLines] = useState<Line[]>([])
  const [boardSize, setBoardSize] = useState({ w: 0, h: 0 })

  const leftSpots = panel.hotspots.filter((h) => h.anchor === 'left')
  const rightTopSpots = panel.hotspots.filter((h) => h.anchor === 'right-top')
  const rightBottomSpots = panel.hotspots.filter((h) => h.anchor === 'right-bottom')

  const relatedIds =
    (activeHotspotId ? panel.hotspots.find((h) => h.id === activeHotspotId)?.related : null) ??
    panel.related

  const updateLines = () => {
    const board = boardRef.current
    const photo = photoRef.current
    if (!board || !photo) return

    const br = board.getBoundingClientRect()
    const pr = photo.getBoundingClientRect()
    setBoardSize({ w: br.width, h: br.height })

    const next: Line[] = []
    for (const hs of panel.hotspots) {
      const box = boxRefs.current[hs.id]
      if (!box) continue
      const bx = box.getBoundingClientRect()

      const x1 = pr.left - br.left + hs.u * pr.width
      const y1 = pr.top - br.top + hs.v * pr.height

      // 引线接到信息框朝向图片的一侧中点
      let x2: number
      let y2: number
      if (hs.anchor === 'left') {
        x2 = bx.right - br.left
        y2 = bx.top - br.top + bx.height / 2
      } else {
        x2 = bx.left - br.left
        y2 = bx.top - br.top + bx.height / 2
      }
      next.push({ id: hs.id, x1, y1, x2, y2 })
    }
    setLines(next)
  }

  useLayoutEffect(() => {
    const id = requestAnimationFrame(() => updateLines())
    return () => cancelAnimationFrame(id)
  }, [panel, activeHotspotId])

  useEffect(() => {
    const board = boardRef.current
    if (!board) return
    const ro = new ResizeObserver(() => updateLines())
    ro.observe(board)
    if (photoRef.current) ro.observe(photoRef.current)
    window.addEventListener('resize', updateLines)
    return () => {
      ro.disconnect()
      window.removeEventListener('resize', updateLines)
    }
  }, [panel])

  const renderBox = (hs: HallHotspot) => {
    const active = activeHotspotId === hs.id || !activeHotspotId
    const focused = activeHotspotId === hs.id
    return (
      <button
        key={hs.id}
        type="button"
        ref={(el) => {
          boxRefs.current[hs.id] = el
        }}
        className={`hall-anno-box${focused ? ' is-focused' : ''}${!active && activeHotspotId ? ' is-dim' : ''}`}
        onClick={() => onSelectHotspot(focused ? null : hs.id)}
      >
        <span className="hall-anno-box-title">{hs.label}</span>
        <span className="hall-anno-box-text">{hs.summary}</span>
      </button>
    )
  }

  return (
    <div className="hall-anno" role="dialog" aria-labelledby="hall-anno-title">
      <div className="hall-anno-backdrop" onClick={onClose} aria-hidden />
      <div className="hall-anno-sheet">
        <header className="hall-anno-head">
          <div>
            <p className="hall-anno-zone">墙面展板 · 分拆标注</p>
            <h3 id="hall-anno-title">{panel.name}</h3>
            <p className="hall-anno-en">{panel.en}</p>
          </div>
          <button type="button" className="hall-anno-close" onClick={onClose} aria-label="关闭">
            ×
          </button>
        </header>

        <p className="hall-anno-tip">
          点击图上圆点或外侧信息框，查看对应概括；再次点击可取消高亮。
        </p>

        <div className="hall-anno-board" ref={boardRef}>
          <div className="hall-anno-side hall-anno-side-left">{leftSpots.map(renderBox)}</div>

          <div className="hall-anno-photo" ref={photoRef}>
            <img
              src={panelImage(panel.id)}
              alt={panel.name}
              draggable={false}
              onLoad={updateLines}
            />
            {panel.hotspots.map((hs) => {
              const focused = activeHotspotId === hs.id
              const dim = Boolean(activeHotspotId && !focused)
              return (
                <button
                  key={hs.id}
                  type="button"
                  className={`hall-anno-dot${focused ? ' is-focused' : ''}${dim ? ' is-dim' : ''}`}
                  style={{ left: `${hs.u * 100}%`, top: `${hs.v * 100}%` }}
                  aria-label={hs.label}
                  onClick={() => onSelectHotspot(focused ? null : hs.id)}
                />
              )
            })}
          </div>

          <div className="hall-anno-side hall-anno-side-right">
            <div className="hall-anno-side-top">{rightTopSpots.map(renderBox)}</div>
            <div className="hall-anno-side-bottom">{rightBottomSpots.map(renderBox)}</div>
          </div>

          <svg className="hall-anno-lines" width={boardSize.w} height={boardSize.h} aria-hidden>
            {lines.map((ln) => {
              const focused = activeHotspotId === ln.id
              const dim = Boolean(activeHotspotId && !focused)
              return (
                <g key={ln.id} className={dim ? 'is-dim' : focused ? 'is-focused' : ''}>
                  <line x1={ln.x1} y1={ln.y1} x2={ln.x2} y2={ln.y2} />
                  <circle cx={ln.x1} cy={ln.y1} r={focused ? 5 : 3.5} />
                </g>
              )
            })}
          </svg>
        </div>

        <footer className="hall-anno-foot">
          <p className="hall-anno-note">{panel.note}</p>
          {relatedIds.length > 0 && (
            <div className="hall-anno-related">
              <span>相关设备</span>
              {relatedIds.map((rid) => {
                const ex = HALL_EXHIBITS.find((e) => e.id === rid)
                const intro = getExhibitIntro(rid)
                return (
                  <button
                    key={rid}
                    type="button"
                    className="hall-related-btn"
                    onClick={() => onPickExhibit(rid)}
                  >
                    {intro?.btn ?? ex?.name ?? rid}
                  </button>
                )
              })}
            </div>
          )}
        </footer>
      </div>
    </div>
  )
}
