import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { createRoom, ROOM } from './hall/createRoom'
import { placeAllEquipment, HALL_EQUIPMENT_REV, HALL_EXHIBITS } from './hall/equipment'
import { getExhibitIntro } from './hall/exhibitsInfo'
import { HALL_PANELS, getHallPanel, getHallHotspot } from './hall/panelsInfo'
import { PLAYER_HEIGHT, PLAYER_RADIUS, tryMove } from './hall/collision'
import HallPanelAnnotate from './HallPanelAnnotate'
import './ExhibitionHallPage.css'

type ConsultJump = {
  exhibitId?: string
  exhibitName?: string
}

type Props = {
  onGoConsult: (ctx?: ConsultJump) => void
  /** 从问诊页跳入时自动定位的器材 id */
  initialFocusId?: string
}

type Keys = { w: boolean; a: boolean; s: boolean; d: boolean }

type HallApi = {
  focusExhibit: (id: string) => void
  focusPanel: (id: string, hotspotId?: string | null) => void
  clearActive: () => void
}

const ROOM_LIMIT = 8.6
const PANEL_CLICK_MAX_DIST = 7.5

const GATE_STEPS = ['建立无菌通道…', '校准影像系统…', '就位诊疗器械…', '展厅就绪'] as const

const GATE_PREP_MS = 520
const GATE_MIN_MS = 1800
const GATE_EXIT_MS = 640

export default function ExhibitionHallPage({ onGoConsult, initialFocusId }: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const apiRef = useRef<HallApi | null>(null)
  const focusedOnceRef = useRef(false)
  const [locked, setLocked] = useState(false)
  const [hint, setHint] = useState('点击画面漫游，或点下方器材 / 展板查看介绍')
  const [activeId, setActiveId] = useState<string | null>(null)
  const [activeHotspotId, setActiveHotspotId] = useState<string | null>(null)
  const [gate, setGate] = useState<'boot' | 'exit' | 'gone'>('boot')
  const [gateStep, setGateStep] = useState(0)

  const activeExhibit = activeId ? HALL_EXHIBITS.find((e) => e.id === activeId) : null
  const activePanel = activeId ? getHallPanel(activeId) : null
  const activeIntro = activeExhibit ? getExhibitIntro(activeExhibit.id) : null

  const goConsult = (forceExhibit?: { id: string; name: string }) => {
    const ex =
      forceExhibit ?? (activeExhibit ? { id: activeExhibit.id, name: activeExhibit.name } : null)
    if (ex) {
      onGoConsult({ exhibitId: ex.id, exhibitName: ex.name })
      return
    }
    onGoConsult()
  }

  useEffect(() => {
    if (!initialFocusId || gate !== 'gone' || focusedOnceRef.current) return
    focusedOnceRef.current = true
    const timer = window.setTimeout(() => {
      apiRef.current?.focusExhibit(initialFocusId)
    }, 280)
    return () => window.clearTimeout(timer)
  }, [initialFocusId, gate])

  useEffect(() => {
    if (gate !== 'boot') return
    const timers = GATE_STEPS.map((_, i) => window.setTimeout(() => setGateStep(i), 220 + i * 420))
    return () => timers.forEach((id) => window.clearTimeout(id))
  }, [gate])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return

    let cancelled = false
    let frame = 0
    let prepTimer = 0
    let dismissTimer = 0
    let exitTimer = 0
    let ro: ResizeObserver | null = null
    let renderer: THREE.WebGLRenderer | null = null
    let scene: THREE.Scene | null = null

    let onKeyDown: ((e: KeyboardEvent) => void) | null = null
    let onKeyUp: ((e: KeyboardEvent) => void) | null = null
    let onMouseMove: ((e: MouseEvent) => void) | null = null
    let onLockChange: (() => void) | null = null
    let onClick: (() => void) | null = null

    const bootStarted = performance.now()

    // 先播进场动画，再做重初始化，把卡顿盖在医疗提示层下
    prepTimer = window.setTimeout(() => {
      if (cancelled || !canvasRef.current) return
      const view = canvasRef.current

      const colliders: THREE.Box3[] = []
      const panelPickables: THREE.Object3D[] = []
      scene = new THREE.Scene()
      scene.background = new THREE.Color(0xb8c6d4)
      scene.fog = new THREE.Fog(0xb8c6d4, 14, 28)

      const camera = new THREE.PerspectiveCamera(68, 1, 0.1, 80)
      camera.position.set(0, PLAYER_HEIGHT, 7.5)
      camera.rotation.order = 'YXZ'

      renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true })
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
      renderer.outputColorSpace = THREE.SRGBColorSpace
      renderer.toneMapping = THREE.ACESFilmicToneMapping
      renderer.toneMappingExposure = 1.15
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFSoftShadowMap

      createRoom(scene, colliders, panelPickables)
      placeAllEquipment(scene, colliders)

      let yaw = 0
      let pitch = 0
      const keys: Keys = { w: false, a: false, s: false, d: false }
      const speed = 4.2
      let last = performance.now()
      let isLocked = false
      let activeOpen = false
      let lastAimHint = ''

      const raycaster = new THREE.Raycaster()
      const ndcCenter = new THREE.Vector2(0, 0)

      const resize = () => {
        if (!renderer) return
        const w = view.clientWidth
        const h = view.clientHeight
        if (w === 0 || h === 0) return
        renderer.setSize(w, h, false)
        camera.aspect = w / h
        camera.updateProjectionMatrix()
      }
      resize()
      ro = new ResizeObserver(resize)
      ro.observe(view)

      const pickPanelId = (): string | null => {
        raycaster.setFromCamera(ndcCenter, camera)
        const hits = raycaster.intersectObjects(panelPickables, false)
        for (const hit of hits) {
          if (hit.distance > PANEL_CLICK_MAX_DIST) continue
          const id = hit.object.userData.hallPanelId as string | undefined
          if (id) return id
        }
        return null
      }

      onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'Escape') {
          setActiveId(null)
          setActiveHotspotId(null)
          activeOpen = false
        }
        const k = e.key.toLowerCase()
        if (k === 'w' || k === 'a' || k === 's' || k === 'd') {
          keys[k] = true
          e.preventDefault()
        }
        if (k === 'e' && isLocked && !activeOpen) {
          const id = pickPanelId()
          if (id) apiRef.current?.focusPanel(id)
        }
      }
      onKeyUp = (e: KeyboardEvent) => {
        const k = e.key.toLowerCase()
        if (k === 'w' || k === 'a' || k === 's' || k === 'd') keys[k] = false
      }

      onMouseMove = (e: MouseEvent) => {
        if (!isLocked) return
        yaw -= e.movementX * 0.0022
        pitch -= e.movementY * 0.0022
        pitch = Math.max(-1.2, Math.min(1.2, pitch))
      }

      onLockChange = () => {
        isLocked = document.pointerLockElement === view
        setLocked(isLocked)
        if (isLocked) {
          setActiveId(null)
          setActiveHotspotId(null)
          activeOpen = false
          lastAimHint = ''
          setHint('WASD 移动 · 对准展板点击或按 E · Esc 退出')
        } else if (!activeOpen) {
          lastAimHint = ''
          setHint('点击画面漫游，或点下方器材 / 展板查看介绍')
        }
      }

      onClick = () => {
        if (document.pointerLockElement === view) {
          if (activeOpen) return
          const id = pickPanelId()
          if (id) apiRef.current?.focusPanel(id)
          return
        }
        void view.requestPointerLock()
      }

      const exitLock = () => {
        if (document.pointerLockElement === view) document.exitPointerLock()
        keys.w = keys.a = keys.s = keys.d = false
      }

      const lookAtPanel = (panelId: string) => {
        const panel = getHallPanel(panelId)
        if (!panel) return false

        const halfW = ROOM.width / 2
        const wallX = panel.side * (halfW - 0.2)
        const px = Math.max(-ROOM_LIMIT, Math.min(ROOM_LIMIT, wallX - panel.side * panel.viewDist))
        const pz = Math.max(-ROOM_LIMIT, Math.min(ROOM_LIMIT, panel.z))
        camera.position.set(px, PLAYER_HEIGHT, pz)

        const vx = wallX - px
        const vz = panel.z - pz
        yaw = Math.atan2(-vx, -vz)
        const horiz = Math.max(0.001, Math.hypot(vx, vz))
        pitch = Math.atan2(PLAYER_HEIGHT - panel.lookY, horiz) * 0.35
        pitch = Math.max(-0.45, Math.min(0.25, pitch))
        return true
      }

      apiRef.current = {
        clearActive() {
          activeOpen = false
        },

        focusExhibit(id: string) {
          const ex = HALL_EXHIBITS.find((item) => item.id === id)
          if (!ex) return

          exitLock()

          let px: number
          let pz: number
          if (typeof ex.viewX === 'number' && typeof ex.viewZ === 'number') {
            px = Math.max(-ROOM_LIMIT, Math.min(ROOM_LIMIT, ex.viewX))
            pz = Math.max(-ROOM_LIMIT, Math.min(ROOM_LIMIT, ex.viewZ))
          } else {
            let ox = -ex.x
            let oz = -ex.z
            const len = Math.hypot(ox, oz)
            if (len < 0.05) {
              ox = 0
              oz = 1
            } else {
              ox /= len
              oz /= len
            }
            px = Math.max(-ROOM_LIMIT, Math.min(ROOM_LIMIT, ex.x + ox * ex.viewDist))
            pz = Math.max(-ROOM_LIMIT, Math.min(ROOM_LIMIT, ex.z + oz * ex.viewDist))
          }
          camera.position.set(px, PLAYER_HEIGHT, pz)

          const vx = ex.x - px
          const vz = ex.z - pz
          yaw = Math.atan2(-vx, -vz)
          const horiz = Math.max(0.001, Math.hypot(vx, vz))
          pitch = Math.atan2(PLAYER_HEIGHT - ex.lookY, horiz) * 0.35
          pitch = Math.max(-0.45, Math.min(0.25, pitch))

          activeOpen = true
          setActiveHotspotId(null)
          setActiveId(id)
          setHint(`正在查看 · ${ex.name}`)
        },

        focusPanel(id: string, hotspotId?: string | null) {
          const panel = getHallPanel(id)
          if (!panel) return
          if (!lookAtPanel(id)) return

          exitLock()

          const hs = hotspotId ? getHallHotspot(id, hotspotId) : null
          activeOpen = true
          setActiveId(id)
          setActiveHotspotId(hs?.id ?? null)
          setHint(hs ? `场景标注 · ${hs.label}` : `正在查看 · ${panel.name}`)
        },
      }

      document.addEventListener('keydown', onKeyDown)
      document.addEventListener('keyup', onKeyUp)
      document.addEventListener('mousemove', onMouseMove)
      document.addEventListener('pointerlockchange', onLockChange)
      view.addEventListener('click', onClick)

      const tick = (now: number) => {
        if (!renderer || !scene) return
        const dt = Math.min(0.05, (now - last) / 1000)
        last = now

        camera.rotation.set(pitch, yaw, 0)

        if (isLocked) {
          const forward = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw))
          const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw))
          const wish = new THREE.Vector3()
          if (keys.w) wish.add(forward)
          if (keys.s) wish.sub(forward)
          if (keys.d) wish.add(right)
          if (keys.a) wish.sub(right)
          if (wish.lengthSq() > 0) {
            wish.normalize().multiplyScalar(speed * dt)
            tryMove(camera.position, wish, colliders, PLAYER_RADIUS)
          }
          camera.position.y = PLAYER_HEIGHT

          if (!activeOpen) {
            const aimId = pickPanelId()
            const next = aimId
              ? `对准「${getHallPanel(aimId)?.btn ?? '展板'}」· 点击或按 E 查看`
              : 'WASD 移动 · 对准展板点击或按 E · Esc 退出'
            if (next !== lastAimHint) {
              lastAimHint = next
              setHint(next)
            }
          }
        }

        renderer.render(scene, camera)
        frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)

      const remain = Math.max(480, GATE_MIN_MS - (performance.now() - bootStarted))
      dismissTimer = window.setTimeout(() => {
        if (cancelled) return
        setGate('exit')
        exitTimer = window.setTimeout(() => {
          if (!cancelled) setGate('gone')
        }, GATE_EXIT_MS)
      }, remain)
    }, GATE_PREP_MS)

    return () => {
      cancelled = true
      window.clearTimeout(prepTimer)
      window.clearTimeout(dismissTimer)
      window.clearTimeout(exitTimer)
      apiRef.current = null
      cancelAnimationFrame(frame)
      ro?.disconnect()
      if (onKeyDown) document.removeEventListener('keydown', onKeyDown)
      if (onKeyUp) document.removeEventListener('keyup', onKeyUp)
      if (onMouseMove) document.removeEventListener('mousemove', onMouseMove)
      if (onLockChange) document.removeEventListener('pointerlockchange', onLockChange)
      if (onClick) canvas.removeEventListener('click', onClick)
      if (document.pointerLockElement === canvas) document.exitPointerLock()
      renderer?.dispose()
      scene?.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose()
          const m = obj.material
          if (Array.isArray(m)) m.forEach((x) => x.dispose())
          else m.dispose()
        }
      })
    }
  }, [HALL_EQUIPMENT_REV])

  const onPickExhibit = (id: string) => {
    apiRef.current?.focusExhibit(id)
  }

  const onPickPanel = (id: string) => {
    apiRef.current?.focusPanel(id, null)
  }

  const onSelectAnnoHotspot = (hotspotId: string | null) => {
    setActiveHotspotId(hotspotId)
    if (activePanel && hotspotId) {
      const hs = getHallHotspot(activePanel.id, hotspotId)
      if (hs) setHint(`场景标注 · ${hs.label}`)
    } else if (activePanel) {
      setHint(`正在查看 · ${activePanel.name}`)
    }
  }

  const onCloseIntro = () => {
    apiRef.current?.clearActive()
    setActiveId(null)
    setActiveHotspotId(null)
    setHint('点击画面漫游，或点下方器材 / 展板查看介绍')
  }

  const progress = Math.min(100, Math.round(((gateStep + 1) / GATE_STEPS.length) * 100))

  return (
    <section className="hall-page">
      <canvas ref={canvasRef} className="hall-canvas" />

      {gate !== 'gone' && (
        <div
          className={`hall-gate${gate === 'exit' ? ' is-exit' : ''}`}
          role="status"
          aria-live="polite"
          aria-busy={gate === 'boot'}
        >
          <div className="hall-gate-scene" aria-hidden>
            <div className="hall-gate-horizon" />
            <div className="hall-gate-floor">
              <div className="hall-gate-grid" />
            </div>
            <div className="hall-gate-ceiling" />
            <div className="hall-gate-wall hall-gate-wall-l" />
            <div className="hall-gate-wall hall-gate-wall-r" />
            <div className="hall-gate-portal">
              <span />
              <span />
              <span />
            </div>
            <div className="hall-gate-orbits">
              <i />
              <i />
              <i />
            </div>
          </div>

          <div className="hall-gate-hud">
            <div className="hall-gate-badge" aria-hidden>
              <span className="hall-gate-badge-ring" />
              <span className="hall-gate-badge-ring delay" />
              <span className="hall-gate-badge-core" />
            </div>

            <div className="hall-gate-copy">
              <p className="hall-gate-eyebrow">VITA · CLINICAL GALLERY</p>
              <h2 className="hall-gate-title">正在进入医疗器械展厅</h2>
              <p className="hall-gate-sub">为您准备漫游场景与诊疗器械</p>
            </div>

            <div className="hall-gate-monitor">
              <svg className="hall-gate-ecg" viewBox="0 0 280 40" aria-hidden>
                <path
                  className="hall-gate-ecg-line"
                  d="M0 24 H52 L60 24 L68 8 L76 32 L84 16 L92 24 H160 L168 24 L176 10 L184 30 L192 18 L200 24 H280"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
              <div className="hall-gate-meta">
                <span>SCENE BOOT</span>
                <span>{progress}%</span>
              </div>
              <div className="hall-gate-bar">
                <span style={{ width: `${progress}%` }} />
              </div>
              <p className="hall-gate-step">{GATE_STEPS[gateStep]}</p>
            </div>
          </div>
        </div>
      )}

      {locked && <div className="hall-crosshair" aria-hidden />}

      <header className="hall-hud">
        <div className="hall-brand">
          <div className="hall-brand-mark" aria-hidden>
            <span />
          </div>
          <div className="hall-brand-copy">
            <p className="hall-eyebrow">VITA · CLINICAL GALLERY</p>
            <h2>医疗器械展厅</h2>
            <span className="hall-hint">{hint}</span>
          </div>
        </div>

        <nav className="hall-actions" aria-label="展厅操作">
          {!locked && (
            <button
              type="button"
              className="hall-primary"
              onClick={() => canvasRef.current?.requestPointerLock()}
            >
              进入漫游
            </button>
          )}
          <button type="button" className="hall-ghost" onClick={() => goConsult()}>
            {activeExhibit ? `去问诊 · ${activeExhibit.name}` : '去问诊'}
          </button>
        </nav>
      </header>

      {activePanel && (
        <HallPanelAnnotate
          panel={activePanel}
          activeHotspotId={activeHotspotId}
          onSelectHotspot={onSelectAnnoHotspot}
          onClose={onCloseIntro}
          onPickExhibit={onPickExhibit}
        />
      )}

      {activeExhibit && activeIntro && (
        <article className="hall-intro" role="dialog" aria-labelledby="hall-intro-title">
          <header className="hall-intro-head">
            <div>
              <p className="hall-intro-zone">{activeExhibit.zone}</p>
              <h3 id="hall-intro-title">{activeExhibit.name}</h3>
              <p className="hall-intro-en">{activeExhibit.en}</p>
            </div>
            <button
              type="button"
              className="hall-intro-close"
              onClick={onCloseIntro}
              aria-label="关闭介绍"
            >
              ×
            </button>
          </header>
          <div className="hall-intro-body">
            <section>
              <h4>简介</h4>
              <p>{activeIntro.summary}</p>
            </section>
            <section>
              <h4>常见用途</h4>
              <p>{activeIntro.usage}</p>
            </section>
            <p className="hall-intro-note">{activeIntro.note}</p>
            <button
              type="button"
              className="hall-intro-ask"
              onClick={() => goConsult({ id: activeExhibit.id, name: activeExhibit.name })}
            >
              去问诊，结合此器材继续聊
              <span aria-hidden="true">→</span>
            </button>
          </div>
        </article>
      )}

      <aside className="hall-legend" aria-label="展品导览">
        <div className="hall-legend-group">
          <p className="hall-legend-label">器材</p>
          <div className="hall-legend-btns">
            {HALL_EXHIBITS.map((ex) => {
              const intro = getExhibitIntro(ex.id)
              const label = intro?.btn ?? ex.name
              return (
                <button
                  key={ex.id}
                  type="button"
                  className={`hall-ex-btn${activeId === ex.id ? ' is-active' : ''}`}
                  onClick={() => onPickExhibit(ex.id)}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>
        <div className="hall-legend-group">
          <p className="hall-legend-label">展板</p>
          <div className="hall-legend-btns">
            {HALL_PANELS.map((panel) => (
              <button
                key={panel.id}
                type="button"
                className={`hall-ex-btn hall-panel-btn${activeId === panel.id ? ' is-active' : ''}`}
                onClick={() => onPickPanel(panel.id)}
              >
                {panel.btn}
              </button>
            ))}
          </div>
        </div>
      </aside>
    </section>
  )
}
