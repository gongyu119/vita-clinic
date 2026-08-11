import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { ChangeEvent, FormEvent, PointerEvent as ReactPointerEvent } from 'react'
import * as THREE from 'three'
import XfyunAvatar from './XfyunAvatar'
import AgentsPage from './AgentsPage'
import RecordsPage from './RecordsPage'
import ExhibitionHallPage from './ExhibitionHallPage'
import TicketsPage from './TicketsPage'
import NotificationPanel from './NotificationPanel'
import AccountMenu from './AccountMenu'
import type AvatarPlatform from './sdk/index.js'
import { startYoudaoAsr, type YoudaoAsrSession } from './youdaoAsrClient'
import ControlPanel from './ControlPanel'
import { DEFAULT_TTS, type TtsParams } from './ttsParams'
import { AVATAR_ACTIONS, AVATAR_ACTION_OPTIONS, type AvatarActionId } from './avatarActions'
import {
  buildHallConsultPrompt,
  matchHallExhibits,
  matchVideoChapters,
  parseHallTourIntent,
  type HallExhibitLink,
  type VideoChapterLink,
} from './crossLinks'
import {
  syncConsultSessionToFollowup,
  syncConsultSessionWithStatus,
  type FollowupArchiveStatus,
} from './followupSync'
import { getFollowupToken } from './followupAuth'
import './App.css'
import './ControlPanel.css'

const nowMs = () => Date.now()
const randomIndex = (length: number) => Math.floor(Math.random() * length)

type AppPage = 'consult' | 'agents' | 'records' | 'hall' | 'tickets'
type PageTransition = 'forward' | 'back' | 'fade'

const PAGE_ORDER: AppPage[] = ['consult', 'records', 'agents', 'hall', 'tickets']
const PAGE_TABS: { id: AppPage; label: string }[] = [
  { id: 'consult', label: '数字人问诊' },
  { id: 'records', label: '科普视频' },
  { id: 'agents', label: '我的智能体' },
  { id: 'hall', label: '3D展厅' },
  { id: 'tickets', label: '诊疗档案' },
]
const PAGE_SESSION_KEY = 'vita_app_page'
const AVATAR_ACTIVE_KEY = 'vita_avatar_active'

function isAppPage(value: string | null | undefined): value is AppPage {
  return !!value && (PAGE_ORDER as string[]).includes(value)
}

/** 控制台「断开虚拟人」后记住选择，避免刷新/切回问诊页又自动连上计费 */
function readAvatarActivePreference(): boolean {
  try {
    const raw = localStorage.getItem(AVATAR_ACTIVE_KEY)
    if (raw === '0' || raw === 'false') return false
    if (raw === '1' || raw === 'true') return true
  } catch {
    /* ignore */
  }
  return true
}

function persistAvatarActive(active: boolean) {
  try {
    localStorage.setItem(AVATAR_ACTIVE_KEY, active ? '1' : '0')
  } catch {
    /* ignore */
  }
}

/** 仅用 sessionStorage 记住当前页（不改 URL）；开发服被误触发整页刷新后可回到原页 */
function readInitialPage(): AppPage {
  if (typeof window === 'undefined') return 'consult'
  // 清掉历史上误加的 hash，地址栏保持 localhost:5173
  if (window.location.hash) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search)
  }
  try {
    const saved = sessionStorage.getItem(PAGE_SESSION_KEY)
    if (isAppPage(saved)) return saved
  } catch {
    /* ignore */
  }
  return 'consult'
}

function persistPage(next: AppPage) {
  try {
    sessionStorage.setItem(PAGE_SESSION_KEY, next)
  } catch {
    /* ignore */
  }
}

type HospitalRecommend = {
  id: string
  city: string
  hospital: string
  department: string
  hospitalAddress: string
  phoneMain: string
  phoneAppoint: string
  doctorName: string
  doctorTitle: string
  doctorSpecialty: string
  sourceUrl: string
  imageUrl?: string
}

type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  text: string
  image?: string
  followups?: string[]
  videoLinks?: VideoChapterLink[]
  hallLinks?: HallExhibitLink[]
  hospitals?: HospitalRecommend[]
  at: number
}

const EMPTY_CHAT_MESSAGES: ChatMessage[] = []

type ConsultMode = 'agent' | 'hospital'

const CONSULT_MODE_KEY = 'vita-consult-mode'
const CONSULT_SESSIONS_KEY = 'vita-consult-sessions-v1'
const CONSULT_ACTIVE_KEY = 'vita-consult-active-v1'
/** 与 Koa `/api/health` 的 bootId 对齐；进程重启后清空问诊缓存 */
const CONSULT_BOOT_KEY = 'vita-consult-boot-id'
/** localStorage 约 5MB，图片 data URL 过大时降级去掉图片仍保留文字 */
const CONSULT_STORE_MAX_CHARS = 4_200_000

function readConsultMode(): ConsultMode {
  try {
    return localStorage.getItem(CONSULT_MODE_KEY) === 'hospital' ? 'hospital' : 'agent'
  } catch {
    return 'agent'
  }
}

function clearPersistedConsult() {
  try {
    localStorage.removeItem(CONSULT_SESSIONS_KEY)
    localStorage.removeItem(CONSULT_ACTIVE_KEY)
  } catch {
    // ignore
  }
}

function readSavedConsultBootId(): string | null {
  try {
    return localStorage.getItem(CONSULT_BOOT_KEY)
  } catch {
    return null
  }
}

function writeConsultBootId(bootId: string) {
  try {
    localStorage.setItem(CONSULT_BOOT_KEY, bootId)
  } catch {
    // ignore
  }
}

function sanitizeMessageForStore(msg: ChatMessage): ChatMessage {
  const next: ChatMessage = {
    id: msg.id,
    role: msg.role,
    text: msg.text === '__generating__' ? '（生成中断）' : msg.text,
    at: msg.at,
  }
  if (msg.image && msg.image.length < 400_000) next.image = msg.image
  if (msg.followups?.length) next.followups = msg.followups
  if (msg.videoLinks?.length) next.videoLinks = msg.videoLinks
  if (msg.hallLinks?.length) next.hallLinks = msg.hallLinks
  if (msg.hospitals?.length) next.hospitals = msg.hospitals
  return next
}

function sanitizeSessionsForStore(sessions: ConsultSession[]): ConsultSession[] {
  return sessions.slice(0, MAX_CONSULT_SESSIONS).map((session) => ({
    ...session,
    messages: session.messages
      .filter((m) => m.text !== '__generating__')
      .map(sanitizeMessageForStore),
  }))
}

function loadPersistedConsult(): { sessions: ConsultSession[]; activeSessionId: string } | null {
  try {
    const raw = localStorage.getItem(CONSULT_SESSIONS_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as unknown
    if (!Array.isArray(parsed) || parsed.length === 0) return null
    const sessions = parsed.filter(
      (item): item is ConsultSession =>
        !!item &&
        typeof item === 'object' &&
        typeof (item as ConsultSession).id === 'string' &&
        typeof (item as ConsultSession).title === 'string' &&
        Array.isArray((item as ConsultSession).messages),
    )
    if (!sessions.length) return null
    const savedActive = localStorage.getItem(CONSULT_ACTIVE_KEY)
    const activeSessionId =
      (savedActive && sessions.some((s) => s.id === savedActive) && savedActive) || sessions[0].id
    return { sessions, activeSessionId }
  } catch {
    return null
  }
}

/** 首屏占位；挂载后按 Koa bootId 决定是否恢复 localStorage */
let mountConsultPlaceholder: { sessions: ConsultSession[]; activeSessionId: string } | null = null

function getMountConsultPlaceholder() {
  if (!mountConsultPlaceholder) {
    const session = createConsultSession(readConsultMode())
    mountConsultPlaceholder = { sessions: [session], activeSessionId: session.id }
  }
  return mountConsultPlaceholder
}

function createFreshConsultState() {
  const session = createConsultSession(readConsultMode())
  return { sessions: [session], activeSessionId: session.id }
}

function persistConsultSessions(sessions: ConsultSession[], activeSessionId: string) {
  const stripImages = (list: ConsultSession[]) =>
    list.map((s) => ({
      ...s,
      messages: s.messages.map((msg) => {
        if (!msg.image) return msg
        const copy = { ...msg }
        delete copy.image
        return copy
      }),
    }))

  try {
    let payload = sanitizeSessionsForStore(sessions)
    let json = JSON.stringify(payload)
    if (json.length > CONSULT_STORE_MAX_CHARS) {
      // 超限：去掉所有图片再存
      payload = stripImages(payload)
      json = JSON.stringify(payload)
    }
    if (json.length > CONSULT_STORE_MAX_CHARS) {
      // 仍超限：只留最近 4 个会话
      payload = payload.slice(0, 4)
      json = JSON.stringify(payload)
    }
    localStorage.setItem(CONSULT_SESSIONS_KEY, json)
    localStorage.setItem(CONSULT_ACTIVE_KEY, activeSessionId)
  } catch {
    // 配额满等：尽量清图片后重试一次
    try {
      const slim = stripImages(sanitizeSessionsForStore(sessions)).slice(0, 3)
      localStorage.setItem(CONSULT_SESSIONS_KEY, JSON.stringify(slim))
      localStorage.setItem(CONSULT_ACTIVE_KEY, activeSessionId)
    } catch {
      // ignore
    }
  }
}

type ConsultSession = {
  id: string
  title: string
  messages: ChatMessage[]
  createdAt: number
  updatedAt: number
  /** 诊疗档案状态：随访中 / 已结束 */
  archiveStatus?: FollowupArchiveStatus
}

type Viseme = { time: number; value: number }

const MAX_CONSULT_SESSIONS = 12

type ApiContentPart =
  { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }

// WebAudio 的实际出声通常会比 currentTime 略晚，提前口型时间进行补偿。
// 正值表示口型提前；可根据设备和浏览器实测调整，建议范围 0.04～0.12 秒。
const VISEME_AUDIO_OFFSET_SECONDS = 0.22

const PREVIEW_SPEECH = '您好，我是科普助手小维。您可以调节语速、语调和音量后再次试听。'
const DEFAULT_IMAGE_PROMPT = '请帮我看看这张图片里的内容，并给出健康相关建议。'

/** 用户是否在说「结束问诊」类收尾语（短句 + 无追问） */
function looksLikeConsultClosing(text: string): boolean {
  const t = text.replace(/\s+/g, '').trim()
  if (!t || t.length > 24) return false
  if (/[？?]/.test(t)) return false
  if (/(怎么|什么|如何|能否|可以吗|为什么|要不要|还有)/.test(t)) return false
  return (
    /谢谢/.test(t) ||
    /多谢/.test(t) ||
    /没(?:有)?(?:别的|其他)?问题了/.test(t) ||
    /没什么问题/.test(t) ||
    /就这样吧/.test(t) ||
    /就这些/.test(t) ||
    /结束(?:本次)?问诊/.test(t) ||
    /不问了/.test(t) ||
    /没事了/.test(t) ||
    /好的谢谢/.test(t)
  )
}

function formatMessageTime(at: number) {
  return new Intl.DateTimeFormat('zh-CN', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(new Date(at))
}

function formatSessionStamp(at: number) {
  const date = new Date(at)
  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  const startOfThatDay = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const dayDiff = Math.round((startOfToday - startOfThatDay) / 86_400_000)
  if (dayDiff === 0) return formatMessageTime(at)
  if (dayDiff === 1) return '昨天'
  if (dayDiff < 7) return `${dayDiff}天前`
  return new Intl.DateTimeFormat('zh-CN', { month: 'numeric', day: 'numeric' }).format(date)
}

function hasUserDialog(messages: ChatMessage[]) {
  return messages.some((item) => item.role === 'user')
}

function sessionTitleFromMessages(messages: ChatMessage[]) {
  const firstUser = messages.find((item) => item.role === 'user' && item.text.trim())
  if (!firstUser) return '新问诊'
  const text = firstUser.text.trim()
  return text.length > 18 ? `${text.slice(0, 18)}…` : text
}

/** 问诊成功后同步到 Java「我的随访」（未登录则跳过）；Hospital 模式不走此自动同步 */
function syncSessionToJava(
  sessionId: string,
  sessionMessages: ChatMessage[],
  titleHint?: string,
  status?: FollowupArchiveStatus,
) {
  const payloadMessages = sessionMessages
    .filter((item) => item.text.trim() && item.text !== '__generating__')
    .map((item) => ({
      role: item.role as 'user' | 'assistant',
      content: item.text,
      ...(item.image ? { image: item.image } : {}),
    }))
  const title =
    titleHint && titleHint !== '新问诊' ? titleHint : sessionTitleFromMessages(sessionMessages)
  const lastAssistant = [...sessionMessages].reverse().find((item) => item.role === 'assistant')
  const summaryRaw = lastAssistant?.text?.replace(/\s+/g, ' ').trim() ?? ''
  void syncConsultSessionToFollowup({
    sourceSessionId: sessionId,
    title,
    kind: 'LLM_CHAT',
    summary: summaryRaw.length > 36 ? `${summaryRaw.slice(0, 36)}…` : summaryRaw,
    messages: payloadMessages,
    status: status ?? 'FOLLOWING',
  })
}

/** 压缩图片再转 data URL，控制 WebSocket 体积 */
function fileToCompressedDataUrl(file: File, maxEdge = 1280, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file)
    const image = new Image()
    image.onload = () => {
      URL.revokeObjectURL(objectUrl)
      const scale = Math.min(1, maxEdge / Math.max(image.width, image.height))
      const width = Math.max(1, Math.round(image.width * scale))
      const height = Math.max(1, Math.round(image.height * scale))
      const canvas = document.createElement('canvas')
      canvas.width = width
      canvas.height = height
      const ctx = canvas.getContext('2d')
      if (!ctx) {
        reject(new Error('无法处理图片'))
        return
      }
      ctx.drawImage(image, 0, 0, width, height)
      resolve(canvas.toDataURL('image/jpeg', quality))
    }
    image.onerror = () => {
      URL.revokeObjectURL(objectUrl)
      reject(new Error('图片读取失败'))
    }
    image.src = objectUrl
  })
}

function toApiContent(message: ChatMessage, includeImage: boolean): string | ApiContentPart[] {
  if (includeImage && message.image) {
    const text = message.text.trim() || DEFAULT_IMAGE_PROMPT
    return [
      { type: 'text', text },
      { type: 'image_url', image_url: { url: message.image } },
    ]
  }
  return message.image && !message.text.trim() ? '[用户上传了一张图片]' : message.text
}

const welcome: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  text: '您好，我是小维医疗助手。可以和我聊聊症状、用药或健康管理问题。',
  at: nowMs(),
}

const welcomeHospital: ChatMessage = {
  id: 'welcome-hospital',
  role: 'assistant',
  text: '已切换到 Hospital 导诊模式。请描述不适或想挂的科室，我会提供可核对的真实医院地址、电话与医生名片，不提供病情处置建议。',
  at: nowMs(),
}

function createConsultSession(mode: ConsultMode = 'agent'): ConsultSession {
  const now = nowMs()
  const hello = mode === 'hospital' ? welcomeHospital : welcome
  return {
    id: crypto.randomUUID(),
    title: '新问诊',
    messages: [{ ...hello, id: crypto.randomUUID(), at: now }],
    createdAt: now,
    updatedAt: now,
    archiveStatus: 'FOLLOWING',
  }
}

function useAvatar(canvasRef: React.RefObject<HTMLCanvasElement | null>) {
  const mouthRef = useRef<THREE.Mesh | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true })
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    const scene = new THREE.Scene()
    const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 100)
    camera.position.set(0, 1.5, 7)
    scene.add(new THREE.HemisphereLight(0xc7ecff, 0x152444, 2.3))
    const key = new THREE.DirectionalLight(0xffffff, 2.2)
    key.position.set(3, 5, 4)
    scene.add(key)
    const person = new THREE.Group()
    scene.add(person)
    const material = new THREE.MeshStandardMaterial({ color: 0xf3c6b0, roughness: 0.8 })
    const head = new THREE.Mesh(new THREE.SphereGeometry(1.05, 32, 32), material)
    head.position.y = 1.45
    person.add(head)
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(1.1, 32, 24, 0, Math.PI * 2, 0, 1.8),
      new THREE.MeshStandardMaterial({ color: 0x172033, roughness: 0.55 }),
    )
    hair.position.y = 1.75
    person.add(hair)
    const torso = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.78, 1.6, 10, 24),
      new THREE.MeshStandardMaterial({ color: 0xeff7ff, roughness: 0.58 }),
    )
    torso.position.y = -0.4
    person.add(torso)
    const mouth = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 20, 12),
      new THREE.MeshStandardMaterial({ color: 0x742f45, roughness: 0.7 }),
    )
    mouth.scale.set(1.25, 0.22, 0.1)
    mouth.position.set(0, 1.16, 0.99)
    person.add(mouth)
    mouthRef.current = mouth
    const resize = () => {
      const size = canvas.clientWidth
      renderer.setSize(size, size, false)
      camera.aspect = 1
      camera.updateProjectionMatrix()
    }
    resize()
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    let frame = 0
    const render = () => {
      person.rotation.y = Math.sin(performance.now() / 4000) * 0.12
      renderer.render(scene, camera)
      frame = requestAnimationFrame(render)
    }
    render()
    return () => {
      cancelAnimationFrame(frame)
      observer.disconnect()
      renderer.dispose()
      mouthRef.current = null
    }
  }, [canvasRef])

  return useCallback((amount: number) => {
    const mouth = mouthRef.current
    if (mouth) mouth.scale.y += (0.18 + amount * 1.15 - mouth.scale.y) * 0.28
  }, [])
}

function App() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const audioContextRef = useRef<AudioContext | null>(null)
  const [sessions, setSessions] = useState<ConsultSession[]>(
    () => getMountConsultPlaceholder().sessions,
  )
  const [activeSessionId, setActiveSessionId] = useState(
    () => getMountConsultPlaceholder().activeSessionId,
  )
  const [consultReady, setConsultReady] = useState(false)
  const [input, setInput] = useState('')
  const [pendingImage, setPendingImage] = useState<string | null>(null)
  const [status, setStatus] = useState<'ready' | 'thinking' | 'speaking'>('ready')
  const [consultMode, setConsultMode] = useState<ConsultMode>(() => readConsultMode())
  const [savingHospitalId, setSavingHospitalId] = useState<string | null>(null)
  const [hospitalSaveHint, setHospitalSaveHint] = useState('')
  const consultModeRef = useRef(consultMode)
  const [recording, setRecording] = useState(false)
  const [xfyunError, setXfyunError] = useState('')
  const [xfyunConfig, setXfyunConfig] = useState('')
  const [controlOpen, setControlOpen] = useState(false)
  const [lipPreview, setLipPreview] = useState(false)
  const [avatarActive, setAvatarActive] = useState(() => readAvatarActivePreference())
  const [avatarMountKey, setAvatarMountKey] = useState(0)
  const [avatarConnected, setAvatarConnected] = useState(false)
  const [selectedAction, setSelectedAction] = useState<AvatarActionId | ''>('')
  const [tts, setTts] = useState<TtsParams>(DEFAULT_TTS)
  const [actionStatus, setActionStatus] = useState('')
  const [page, setPage] = useState<AppPage>(() => readInitialPage())
  const [pageKey, setPageKey] = useState(0)
  const [pageTransition, setPageTransition] = useState<PageTransition>('fade')
  const [navPill, setNavPill] = useState({ left: 4, width: 0 })
  const [videoStartAt, setVideoStartAt] = useState<number | undefined>(undefined)
  const [hallFocusId, setHallFocusId] = useState<string | undefined>(undefined)
  const [noticeOpen, setNoticeOpen] = useState(false)
  const [noticeUnread, setNoticeUnread] = useState(0)
  const [chatMenuOpen, setChatMenuOpen] = useState(false)
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false)
  const [endConfirmOpen, setEndConfirmOpen] = useState(false)
  const [renameOpen, setRenameOpen] = useState(false)
  const [renameDraft, setRenameDraft] = useState('')
  const [shareHint, setShareHint] = useState('')
  const chatMenuRef = useRef<HTMLDivElement | null>(null)
  const renameInputRef = useRef<HTMLInputElement | null>(null)
  const navRef = useRef<HTMLElement | null>(null)
  const navBtnRefs = useRef<Partial<Record<AppPage, HTMLButtonElement | null>>>({})
  const xfyunRef = useRef<AvatarPlatform | null>(null)
  const ttsRef = useRef(tts)
  const controlOpenRef = useRef(false)
  const manualActionUntilRef = useRef(0)
  const statusRef = useRef(status)
  const recordingRef = useRef(false)
  const asrAcceptRef = useRef(false)
  const asrSessionRef = useRef<YoudaoAsrSession | null>(null)
  const asrTextRef = useRef('')
  const asrPartialTimerRef = useRef<number | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const imageInputRef = useRef<HTMLInputElement>(null)
  const activeSessionIdRef = useRef(activeSessionId)
  const sessionsRef = useRef(sessions)

  const activeSession = sessions.find((item) => item.id === activeSessionId) ?? sessions[0]
  const messages = activeSession?.messages ?? EMPTY_CHAT_MESSAGES
  const setMouth = useAvatar(canvasRef)

  useEffect(() => {
    persistPage(page)
  }, [page])

  /** Koa 进程未重启：刷新可恢复问诊；bootId 变了则清空并回到欢迎态 */
  useEffect(() => {
    let cancelled = false
    void (async () => {
      let bootId: string | null = null
      try {
        const res = await fetch('/api/health')
        if (res.ok) {
          const data = (await res.json()) as { bootId?: unknown }
          if (typeof data.bootId === 'string' && data.bootId) bootId = data.bootId
        }
      } catch {
        // Koa 暂不可用时保留本地缓存，避免误清
      }
      if (cancelled) return

      const savedBoot = readSavedConsultBootId()
      if (bootId && bootId !== savedBoot) {
        clearPersistedConsult()
        writeConsultBootId(bootId)
        const fresh = createFreshConsultState()
        setSessions(fresh.sessions)
        setActiveSessionId(fresh.activeSessionId)
      } else {
        const saved = loadPersistedConsult()
        if (saved) {
          setSessions(saved.sessions)
          setActiveSessionId(saved.activeSessionId)
        }
        if (bootId) writeConsultBootId(bootId)
      }
      setConsultReady(true)
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const clearAsrPartialTimer = useCallback(() => {
    if (asrPartialTimerRef.current != null) {
      window.clearTimeout(asrPartialTimerRef.current)
      asrPartialTimerRef.current = null
    }
  }, [])

  const commitAsrText = useCallback((text: string) => {
    const next = text.trim()
    if (!next) return
    asrTextRef.current = next
    setInput(next)
  }, [])

  const patchSessionMessages = useCallback(
    (sessionId: string, updater: (prev: ChatMessage[]) => ChatMessage[], touch = true) => {
      setSessions((items) =>
        items.map((session) => {
          if (session.id !== sessionId) return session
          const nextMessages = updater(session.messages)
          return {
            ...session,
            messages: nextMessages,
            title: sessionTitleFromMessages(nextMessages),
            updatedAt: touch ? nowMs() : session.updatedAt,
          }
        }),
      )
    },
    [],
  )

  useEffect(() => {
    consultModeRef.current = consultMode
  }, [consultMode])

  useEffect(() => {
    activeSessionIdRef.current = activeSessionId
  }, [activeSessionId])

  useEffect(() => {
    sessionsRef.current = sessions
  }, [sessions])

  useEffect(() => {
    if (!consultReady) return
    persistConsultSessions(sessions, activeSessionId)
  }, [sessions, activeSessionId, consultReady])

  useEffect(() => {
    statusRef.current = status
  }, [status])

  useEffect(() => {
    ttsRef.current = tts
    const player = xfyunRef.current?.player
    if (player) player.volume = Math.min(1, Math.max(0, tts.volume / 100))
  }, [tts])

  useEffect(() => {
    controlOpenRef.current = controlOpen
  }, [controlOpen])

  useEffect(() => {
    recordingRef.current = recording
  }, [recording])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' })
  }, [messages, activeSessionId])

  const handleXfyunReady = useCallback((avatar: AvatarPlatform) => {
    xfyunRef.current = avatar
    setAvatarConnected(true)
    setXfyunError('')
    const player = avatar.player
    if (player) player.volume = Math.min(1, Math.max(0, ttsRef.current.volume / 100))

    // 监听动作起停，方便确认 writeCmd 是否真正生效
    avatar.on('action_start', (payload: unknown) => {
      console.log('[avatar action_start]', payload)
      setActionStatus('动作播放中…')
    })
    avatar.on('action_stop', () => {
      setActionStatus((prev) =>
        prev.startsWith('已发送') || prev === '动作播放中…' ? '动作完成' : prev,
      )
    })
  }, [])

  const handleXfyunError = useCallback((message: string) => {
    if (/24002|asr failed/i.test(message)) {
      console.warn('[xfyun asr ignored]', message)
      return
    }
    xfyunRef.current = null
    setAvatarConnected(false)
    setXfyunError(message)
  }, [])

  const stopRecording = useCallback(() => {
    // 松开后只停麦，仍接收有道收尾结果；等 onEnded 再关掉 asrAccept
    setRecording(false)
    recordingRef.current = false
    clearAsrPartialTimer()
    if (asrTextRef.current) setInput(asrTextRef.current)
    asrSessionRef.current?.stop()
  }, [clearAsrPartialTimer])

  // Create and unlock the audio context from the user's click gesture.
  const unlockAudio = useCallback(() => {
    const context = audioContextRef.current ?? new AudioContext()
    audioContextRef.current = context
    if (context.state === 'suspended') {
      return context.resume().catch(() => undefined)
    }
    return Promise.resolve()
  }, [])

  const startRecording = useCallback(async () => {
    if (status !== 'ready' || recordingRef.current) return

    try {
      void unlockAudio()
      void xfyunRef.current?.interrupt().catch(() => undefined)
      clearAsrPartialTimer()
      asrTextRef.current = ''
      setInput('')
      setRecording(true)
      recordingRef.current = true
      asrAcceptRef.current = true
      setXfyunError('')

      const session = await startYoudaoAsr({
        onText: (text, isFinal) => {
          // 发送后会关掉 asrAccept，避免收尾识别结果把输入框又写回去
          if (!asrAcceptRef.current || !text.trim()) return
          asrTextRef.current = text.trim()
          if (isFinal) {
            clearAsrPartialTimer()
            commitAsrText(text)
            return
          }
          // 中间结果稍作防抖，减少「先出一串字再缩回去」的闪烁
          clearAsrPartialTimer()
          asrPartialTimerRef.current = window.setTimeout(() => {
            if (asrAcceptRef.current && asrTextRef.current) {
              setInput(asrTextRef.current)
            }
          }, 160)
        },
        onError: (message) => {
          clearAsrPartialTimer()
          asrAcceptRef.current = false
          setXfyunError(message)
          asrSessionRef.current = null
          setRecording(false)
          recordingRef.current = false
          if (asrTextRef.current) setInput(asrTextRef.current)
        },
        onEnded: () => {
          clearAsrPartialTimer()
          if (asrAcceptRef.current && asrTextRef.current) {
            setInput(asrTextRef.current)
          }
          asrAcceptRef.current = false
          asrSessionRef.current = null
          setRecording(false)
          recordingRef.current = false
        },
      })
      asrSessionRef.current = session
      // 若按下后很快松开，会话建立时已不在录音态，立刻停麦并等收尾文字
      if (!recordingRef.current) {
        session.stop()
      }
    } catch (error) {
      clearAsrPartialTimer()
      asrAcceptRef.current = false
      asrSessionRef.current = null
      setRecording(false)
      recordingRef.current = false
      const message =
        error instanceof Error
          ? error.name === 'NotAllowedError'
            ? '麦克风权限被拒绝，请在浏览器中允许麦克风'
            : error.message
          : '麦克风启动失败'
      console.error('[youdao asr start]', error)
      setXfyunError(message)
    }
  }, [status, unlockAudio, clearAsrPartialTimer, commitAsrText])

  const handleMicPointerDown = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (status !== 'ready' || event.button !== 0) return
      event.preventDefault()
      event.currentTarget.setPointerCapture(event.pointerId)
      void startRecording()
    },
    [status, startRecording],
  )

  const handleMicPointerStop = useCallback(
    (event: ReactPointerEvent<HTMLButtonElement>) => {
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId)
      }
      if (recordingRef.current) stopRecording()
    },
    [stopRecording],
  )

  const handleXfyunConfig = useCallback(
    (config: { appId: string; sceneId: string; avatarId: string; vcn: string }) => {
      setXfyunConfig(
        `APP ${config.appId} | 服务 ${config.sceneId} | 形象 ${config.avatarId} | 音色 ${config.vcn}`,
      )
    },
    [],
  )

  const playAvatarAction = useCallback(async (actionId: AvatarActionId) => {
    const avatar = xfyunRef.current
    if (!avatar) return
    try {
      await avatar.writeCmd('action', actionId)
    } catch (error) {
      console.error('[avatar action]', actionId, error)
      throw error
    }
  }, [])

  const speakWithAvatar = useCallback((text: string) => {
    const avatar = xfyunRef.current
    if (!avatar) return
    const { speed, pitch, volume } = ttsRef.current
    const player = avatar.player
    if (player) {
      player.muted = false
      player.volume = Math.min(1, Math.max(0, volume / 100))
      void player.resume().catch(() => undefined)
    }
    avatar.writeText(text, { nlp: false, tts: { speed, pitch, volume } }).catch((error) => {
      console.error('[数字人文本]', error)
      setStatus('ready')
    })
  }, [])

  const handlePickAction = useCallback(
    (actionId: AvatarActionId) => {
      setSelectedAction(actionId)
      // 手动点动作后，短暂停掉随机动作，避免马上被覆盖
      manualActionUntilRef.current = nowMs() + 8_000
      const label = AVATAR_ACTION_OPTIONS.find((item) => item.id === actionId)?.label ?? actionId
      setActionStatus(`播放：${label}`)
      void playAvatarAction(actionId).catch(() => {
        setActionStatus(`播放失败：${label}`)
      })
    },
    [playAvatarAction],
  )

  const handleStartAvatar = useCallback(() => {
    setXfyunError('')
    setAvatarActive(true)
    persistAvatarActive(true)
    setAvatarMountKey((key) => key + 1)
  }, [])

  const handlePreviewSpeech = useCallback(() => {
    void unlockAudio()
    speakWithAvatar(PREVIEW_SPEECH)
  }, [speakWithAvatar, unlockAudio])

  const handlePauseSpeech = useCallback(() => {
    void xfyunRef.current?.interrupt().catch(() => undefined)
    setStatus('ready')
  }, [])

  const handleDisconnectAvatar = useCallback(() => {
    xfyunRef.current = null
    setAvatarConnected(false)
    setAvatarActive(false)
    persistAvatarActive(false)
    setStatus('ready')
  }, [])

  // Play a non-speech gesture periodically while the avatar is idle.
  // 控制台打开、或刚手动点过动作时，短暂不要随机打断。
  useEffect(() => {
    let lastAction = -1
    const timer = window.setInterval(() => {
      if (statusRef.current !== 'ready' || !xfyunRef.current || recordingRef.current) return
      if (controlOpenRef.current) return
      if (nowMs() < manualActionUntilRef.current) return

      let index = randomIndex(AVATAR_ACTIONS.length)
      if (AVATAR_ACTIONS.length > 1 && index === lastAction) {
        index = (index + 1) % AVATAR_ACTIONS.length
      }
      lastAction = index
      void playAvatarAction(AVATAR_ACTIONS[index]).catch(() => undefined)
    }, 5000)

    return () => window.clearInterval(timer)
  }, [playAvatarAction])

  const playDemoSpeech = useCallback(
    (visemes: Viseme[]) => {
      const context = audioContextRef.current ?? new AudioContext()
      audioContextRef.current = context
      const start = () => {
        const startedAt = context.currentTime
        const oscillator = context.createOscillator()
        const gain = context.createGain()
        oscillator.frequency.value = 180
        gain.gain.setValueAtTime(0.0001, startedAt)
        gain.gain.exponentialRampToValueAtTime(0.035, startedAt + 0.05)
        gain.gain.exponentialRampToValueAtTime(0.0001, startedAt + 3.2)
        oscillator.connect(gain).connect(context.destination)
        oscillator.start()
        oscillator.stop(startedAt + 3.25)
        const timer = window.setInterval(() => {
          // 用音频时钟计算进度，并让 viseme 提前少量进入，避免嘴型慢半拍。
          const elapsed = Math.max(0, context.currentTime - startedAt + VISEME_AUDIO_OFFSET_SECONDS)
          const current = [...visemes].reverse().find((item) => item.time <= elapsed)?.value ?? 0
          setMouth(current)
          if (elapsed > 3.3) {
            window.clearInterval(timer)
            setMouth(0)
          }
        }, 16)
      }
      if (context.state === 'suspended') {
        void context.resume().then(start)
      } else {
        start()
      }
    },
    [setMouth],
  )

  const switchConsultMode = (mode: ConsultMode) => {
    if (mode === consultMode) return
    setConsultMode(mode)
    try {
      localStorage.setItem(CONSULT_MODE_KEY, mode)
    } catch {
      // ignore
    }
    setHospitalSaveHint('')
    const sessionId = activeSessionIdRef.current
    const current = sessionsRef.current.find((item) => item.id === sessionId)
    if (!current || hasUserDialog(current.messages)) return
    const nextWelcome = mode === 'hospital' ? welcomeHospital : welcome
    patchSessionMessages(sessionId, () => [
      { ...nextWelcome, id: crypto.randomUUID(), at: nowMs() },
    ])
  }

  const saveHospitalToArchive = async (
    hospital: HospitalRecommend,
    context: { userText: string; assistantText: string; sessionId: string },
  ) => {
    if (!getFollowupToken()) {
      setHospitalSaveHint('请先登录「诊疗档案」后再保存')
      return
    }
    setSavingHospitalId(hospital.id)
    setHospitalSaveHint('')
    const ok = (
      await syncConsultSessionToFollowup({
        sourceSessionId: `hosp-${context.sessionId}-${hospital.id}`,
        title: `${hospital.department} · ${hospital.hospital}`.slice(0, 40),
        kind: 'HOSPITAL',
        status: 'FOLLOWING',
        summary: `Hospital 导诊推荐：${hospital.hospital} ${hospital.department}（公开信息可核对）`,
        hospitalMeta: {
          hospital: hospital.hospital,
          department: hospital.department,
          hospitalAddress: hospital.hospitalAddress,
          phoneMain: hospital.phoneMain,
          phoneAppoint: hospital.phoneAppoint,
          doctorName: hospital.doctorName,
          doctorTitle: hospital.doctorTitle,
          doctorSpecialty: hospital.doctorSpecialty,
          sourceUrl: hospital.sourceUrl,
          imageUrl: hospital.imageUrl,
        },
        messages: [
          { role: 'user', content: context.userText || '想了解相关医院' },
          {
            role: 'assistant',
            content: `已为您记录公开就医信息：${hospital.hospital} · ${hospital.department}。地址：${hospital.hospitalAddress}。服务热线：${hospital.phoneMain}。预约：${hospital.phoneAppoint}。医生名片：${hospital.doctorName}（${hospital.doctorTitle}）。来源：${hospital.sourceUrl}`,
          },
        ],
      })
    ).ok
    setSavingHospitalId(null)
    setHospitalSaveHint(
      ok ? `已存入诊疗档案：${hospital.hospital}` : '保存失败，请确认已登录且 Java 服务已启动',
    )
  }

  const handlePickImage = () => {
    if (status !== 'ready') return
    imageInputRef.current?.click()
  }

  const handleImageSelected = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setXfyunError('请选择图片文件')
      return
    }
    try {
      const dataUrl = await fileToCompressedDataUrl(file)
      setPendingImage(dataUrl)
    } catch (error) {
      setXfyunError(error instanceof Error ? error.message : '图片处理失败')
    }
  }

  const sendChatText = async (rawContent: string, image: string | null = null) => {
    const content = rawContent.trim()
    if ((!content && !image) || status !== 'ready') return
    const sessionId = activeSessionIdRef.current
    const sessionMessages = sessions.find((item) => item.id === sessionId)?.messages ?? messages
    const wasDone = sessions.find((item) => item.id === sessionId)?.archiveStatus === 'DONE'
    // 已结束后继续提问 → 回到随访中
    if (wasDone) {
      setSessions((items) =>
        items.map((session) =>
          session.id === sessionId
            ? { ...session, archiveStatus: 'FOLLOWING', updatedAt: nowMs() }
            : session,
        ),
      )
    }
    // 先拒绝后续 ASR 回填，再停麦并清空输入框
    asrAcceptRef.current = false
    if (recordingRef.current) stopRecording()
    setInput('')
    setPendingImage(null)
    void unlockAudio()
    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text: content || (image ? DEFAULT_IMAGE_PROMPT : ''),
      image: image ?? undefined,
      at: nowMs(),
    }
    const maybeAskEnd =
      !image &&
      consultModeRef.current === 'agent' &&
      !wasDone &&
      looksLikeConsultClosing(userMessage.text)

    // 问诊 → 展厅：识别「带我看看 XX」类导览意图，直接跳转并定位（仅 Agent 模式）
    const tour =
      !image && consultModeRef.current === 'agent' ? parseHallTourIntent(userMessage.text) : null
    if (tour) {
      const assistantText = tour.id
        ? `好的，我带您去 3D 展厅看看「${tour.name}」。已为您打开展厅并定位到该器材，也可继续点下方器材深入了解。`
        : '好的，已为您打开 3D 展厅。您可以点击下方器材导览，或进入漫游自由参观。'
      const hallLinks: HallExhibitLink[] = tour.id ? [{ id: tour.id, name: tour.name }] : []
      patchSessionMessages(sessionId, () => [
        ...sessionMessages,
        userMessage,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          text: assistantText,
          hallLinks,
          at: nowMs(),
        },
      ])
      openPage('hall', { hallFocusId: tour.id || undefined })
      return
    }

    const history = [...sessionMessages, userMessage]
    const assistantId = crypto.randomUUID()
    patchSessionMessages(sessionId, () => [
      ...history,
      { id: assistantId, role: 'assistant', text: '__generating__', at: nowMs() },
    ])
    setStatus('thinking')
    try {
      let followups: string[] = []
      let hospitals: HospitalRecommend[] = []
      const reply = await new Promise<string>((resolve, reject) => {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
        // In local development the Vite page and API use different ports.
        const host =
          window.location.port === '3001'
            ? window.location.host
            : `${window.location.hostname}:3001`
        const socket = new WebSocket(`${protocol}//${host}/ws/chat`)
        let text = ''
        let opened = false
        const fail = (message: string) => {
          try {
            socket.close()
          } catch {
            // ignore
          }
          reject(new Error(message))
        }
        const connectTimer = window.setTimeout(() => {
          if (!opened) fail('连接聊天服务超时，请确认后端已启动。')
        }, 8_000)
        // 识图首包可能更慢
        const firstTokenTimer = window.setTimeout(
          () => {
            if (!text) fail('模型响应超时，请稍后重试或换张更小的图片。')
          },
          image ? 45_000 : 25_000,
        )

        socket.onopen = () => {
          opened = true
          window.clearTimeout(connectTimer)
          const lastId = userMessage.id
          socket.send(
            JSON.stringify({
              type: 'text',
              mode: consultModeRef.current,
              messages: history.map((item) => ({
                role: item.role,
                content: toApiContent(item, item.id === lastId),
              })),
            }),
          )
        }
        socket.onmessage = (event) => {
          if (typeof event.data !== 'string') return
          const data = JSON.parse(event.data) as {
            type: string
            delta?: string
            error?: string
            items?: unknown
          }
          if (data.type === 'text' && data.delta) {
            if (!text) window.clearTimeout(firstTokenTimer)
            text += data.delta
          } else if (data.type === 'followups' && Array.isArray(data.items)) {
            followups = data.items.filter(
              (item): item is string => typeof item === 'string' && !!item.trim(),
            )
          } else if (data.type === 'hospitals' && Array.isArray(data.items)) {
            hospitals = data.items.filter(
              (item): item is HospitalRecommend =>
                !!item &&
                typeof item === 'object' &&
                typeof (item as HospitalRecommend).id === 'string' &&
                typeof (item as HospitalRecommend).hospital === 'string',
            )
          } else if (data.type === 'error') {
            window.clearTimeout(firstTokenTimer)
            fail(data.error || '回答生成失败')
          } else if (data.type === 'done') {
            window.clearTimeout(firstTokenTimer)
            socket.close()
            resolve(text.trim() || '暂时没有生成回答，请换一种说法再试试。')
          }
        }
        socket.onerror = () => {
          window.clearTimeout(connectTimer)
          window.clearTimeout(firstTokenTimer)
          fail('WebSocket 连接失败，请确认后端已启动。')
        }
      })

      // 整段收完后，再按约 12 字/秒逐字显示，和之前一致
      patchSessionMessages(
        sessionId,
        (items) =>
          items.map((item) =>
            item.id === assistantId
              ? { ...item, text: '', followups: undefined, hospitals: undefined, at: nowMs() }
              : item,
          ),
        false,
      )
      setStatus('speaking')
      if (xfyunRef.current && activeSessionIdRef.current === sessionId) {
        const answerAction = AVATAR_ACTIONS[randomIndex(AVATAR_ACTIONS.length)]
        void playAvatarAction(answerAction)
        speakWithAvatar(reply)
      }
      let index = 0
      const revealTimer = window.setInterval(() => {
        index += 1
        patchSessionMessages(
          sessionId,
          (items) =>
            items.map((item) =>
              item.id === assistantId ? { ...item, text: reply.slice(0, index) } : item,
            ),
          false,
        )
        if (index >= reply.length) {
          window.clearInterval(revealTimer)
          const videoLinks =
            consultModeRef.current === 'agent'
              ? matchVideoChapters(`${userMessage.text}\n${reply}`)
              : []
          const hallLinks =
            consultModeRef.current === 'agent'
              ? matchHallExhibits(`${userMessage.text}\n${reply}`)
              : []
          if (followups.length || videoLinks.length || hallLinks.length || hospitals.length) {
            patchSessionMessages(
              sessionId,
              (items) =>
                items.map((item) =>
                  item.id === assistantId
                    ? {
                        ...item,
                        followups: followups.length ? followups : item.followups,
                        videoLinks: videoLinks.length ? videoLinks : undefined,
                        hallLinks: hallLinks.length ? hallLinks : undefined,
                        hospitals: hospitals.length ? hospitals : undefined,
                      }
                    : item,
                ),
              false,
            )
          }
          const finalMessages: ChatMessage[] = [
            ...history,
            {
              id: assistantId,
              role: 'assistant',
              text: reply,
              followups: followups.length ? followups : undefined,
              videoLinks: videoLinks.length ? videoLinks : undefined,
              hallLinks: hallLinks.length ? hallLinks : undefined,
              hospitals: hospitals.length ? hospitals : undefined,
              at: nowMs(),
            },
          ]
          if (consultModeRef.current === 'agent') {
            const titleHint = sessionsRef.current.find((item) => item.id === sessionId)?.title
            const archiveStatus: FollowupArchiveStatus = wasDone
              ? 'FOLLOWING'
              : (sessionsRef.current.find((item) => item.id === sessionId)?.archiveStatus ??
                'FOLLOWING')
            syncSessionToJava(sessionId, finalMessages, titleHint, archiveStatus)
            if (maybeAskEnd) {
              setEndConfirmOpen(true)
            }
          }
          setStatus('ready')
        }
      }, 80)
      playDemoSpeech(
        Array.from({ length: 24 }, (_, index) => ({
          time: index * 0.13,
          value: [0.1, 0.7, 0.38, 0.92][index % 4],
        })),
      )
    } catch (error) {
      const message =
        error instanceof Error ? error.message : '连接服务失败，请确认后端已启动后再试。'
      patchSessionMessages(sessionId, (items) =>
        items.map((item) =>
          item.id === assistantId ? { ...item, text: `模型没有返回：${message}` } : item,
        ),
      )
      setStatus('ready')
    }
  }

  const sendMessageStream = async (event: FormEvent) => {
    event.preventDefault()
    await sendChatText(input, pendingImage)
  }

  const sendFollowup = (question: string) => {
    if (status !== 'ready') return
    void sendChatText(question, null)
  }

  const sendMessage = async (event: FormEvent) => {
    event.preventDefault()
    const content = input.trim()
    if (!content || status !== 'ready') return
    const sessionId = activeSessionIdRef.current
    const sessionMessages = sessions.find((item) => item.id === sessionId)?.messages ?? messages
    setInput('')
    void unlockAudio()
    const history = [
      ...sessionMessages,
      { id: 'pending', role: 'user' as const, text: content, at: nowMs() },
    ]
    patchSessionMessages(sessionId, () => history)
    setStatus('thinking')
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: history.map(({ role, text }) => ({ role, content: text })),
        }),
      })
      const raw = await response.text()
      let data: { text?: string; error?: string; followups?: string[] }
      try {
        data = JSON.parse(raw) as { text?: string; error?: string; followups?: string[] }
      } catch {
        data = { error: raw || `聊天服务返回 HTTP ${response.status}` }
      }
      if (!response.ok) throw new Error(data.error || `模型服务返回 HTTP ${response.status}`)
      const reply = data.text?.trim() || '我暂时没有生成回复，请换个说法再试试。'
      const videoLinks = matchVideoChapters(`${content}\n${reply}`)
      const hallLinks = matchHallExhibits(`${content}\n${reply}`)
      patchSessionMessages(sessionId, (items) => [
        ...items,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          text: reply,
          followups: data.followups?.filter((item) => typeof item === 'string' && item.trim()),
          videoLinks: videoLinks.length ? videoLinks : undefined,
          hallLinks: hallLinks.length ? hallLinks : undefined,
          at: nowMs(),
        },
      ])
      syncSessionToJava(
        sessionId,
        [
          ...history,
          {
            id: 'assistant-final',
            role: 'assistant',
            text: reply,
            at: nowMs(),
          },
        ],
        sessionsRef.current.find((item) => item.id === sessionId)?.title,
        sessionsRef.current.find((item) => item.id === sessionId)?.archiveStatus ?? 'FOLLOWING',
      )
      setStatus('speaking')
      if (xfyunRef.current && activeSessionIdRef.current === sessionId) {
        const answerAction = AVATAR_ACTIONS[randomIndex(AVATAR_ACTIONS.length)]
        void playAvatarAction(answerAction)
        // Send the gesture separately; this SDK's text driver only needs the text payload.
        speakWithAvatar(reply)
      }
      playDemoSpeech(
        Array.from({ length: 24 }, (_, index) => ({
          time: index * 0.13,
          value: [0.1, 0.7, 0.38, 0.92][index % 4],
        })),
      )
      setStatus('ready')
    } catch (error) {
      const message =
        error instanceof Error ? error.message : '连接服务失败，请确认后端已启动后再试。'
      patchSessionMessages(sessionId, (items) => [
        ...items,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          text: `模型没有返回：${message}`,
          at: nowMs(),
        },
      ])
      setStatus('ready')
    }
  }
  void sendMessage

  const resetComposer = () => {
    asrAcceptRef.current = false
    if (recordingRef.current) stopRecording()
    void xfyunRef.current?.interrupt().catch(() => undefined)
    setInput('')
    setPendingImage(null)
    setStatus('ready')
  }

  const switchConsultSession = (sessionId: string) => {
    if (sessionId === activeSessionId) return
    resetComposer()
    setActiveSessionId(sessionId)
  }

  const handleNewConsult = () => {
    resetComposer()

    const current = sessions.find((item) => item.id === activeSessionId)
    if (current && !hasUserDialog(current.messages)) {
      patchSessionMessages(activeSessionId, () => [
        { ...welcome, id: crypto.randomUUID(), at: nowMs() },
      ])
      return
    }

    const reusable = sessions.find(
      (item) => item.id !== activeSessionId && !hasUserDialog(item.messages),
    )
    if (reusable) {
      setSessions((items) => [reusable, ...items.filter((item) => item.id !== reusable.id)])
      setActiveSessionId(reusable.id)
      return
    }

    const next = createConsultSession(consultModeRef.current)
    setSessions((items) => [next, ...items].slice(0, MAX_CONSULT_SESSIONS))
    setActiveSessionId(next.id)
  }

  /** 把当前会话标记为已结束并同步到诊疗档案（清空/删除前先调用） */
  const markSessionArchiveDone = async (
    session: ConsultSession,
    summary = '用户确认结束本次问诊',
  ): Promise<boolean> => {
    if (!hasUserDialog(session.messages)) return false
    if (!getFollowupToken()) return false
    if (consultModeRef.current !== 'agent') return false
    const title =
      session.title && session.title !== '新问诊'
        ? session.title
        : sessionTitleFromMessages(session.messages)
    return syncConsultSessionWithStatus({
      sourceSessionId: session.id,
      title,
      kind: 'LLM_CHAT',
      status: 'DONE',
      summary,
      messages: session.messages
        .filter((item) => item.text.trim() && item.text !== '__generating__')
        .map((item) => ({
          role: item.role as 'user' | 'assistant',
          content: item.text,
          ...(item.image ? { image: item.image } : {}),
        })),
    })
  }

  const clearCurrentChat = () => {
    const sessionId = activeSessionIdRef.current
    const current = sessionsRef.current.find((item) => item.id === sessionId)
    const snapshot = current
    resetComposer()
    const now = nowMs()
    const hello = consultModeRef.current === 'hospital' ? welcomeHospital : welcome
    setSessions((items) =>
      items.map((session) =>
        session.id === sessionId
          ? {
              ...session,
              title: '新问诊',
              messages: [{ ...hello, id: crypto.randomUUID(), at: now }],
              updatedAt: now,
              archiveStatus: 'DONE',
            }
          : session,
      ),
    )
    setClearConfirmOpen(false)
    setChatMenuOpen(false)
    if (snapshot && hasUserDialog(snapshot.messages)) {
      void (async () => {
        if (!getFollowupToken()) {
          setShareHint('对话已清空；登录后可把档案标为已结束')
          window.setTimeout(() => setShareHint(''), 2800)
          return
        }
        const ok = await markSessionArchiveDone(snapshot, '清空对话后标记为已结束')
        setShareHint(ok ? '对话已清空，档案状态：已结束' : '对话已清空，但档案状态同步失败')
        window.setTimeout(() => setShareHint(''), 2800)
      })()
    }
  }

  /** 结束本次问诊 → 诊疗档案标记为已结束 */
  const endConsultSession = async () => {
    setEndConfirmOpen(false)
    setChatMenuOpen(false)
    const sessionId = activeSessionIdRef.current
    const current = sessionsRef.current.find((item) => item.id === sessionId)
    if (!current || !hasUserDialog(current.messages)) {
      setShareHint('请先完成至少一轮问诊')
      window.setTimeout(() => setShareHint(''), 2200)
      return
    }
    if (current.archiveStatus === 'DONE') {
      setShareHint('本次问诊已结束')
      window.setTimeout(() => setShareHint(''), 2200)
      return
    }
    setSessions((items) =>
      items.map((session) =>
        session.id === sessionId
          ? { ...session, archiveStatus: 'DONE', updatedAt: nowMs() }
          : session,
      ),
    )
    if (!getFollowupToken()) {
      setShareHint('已本地标记结束；登录「诊疗档案」后可同步')
      window.setTimeout(() => setShareHint(''), 2800)
      return
    }
    const ok = await markSessionArchiveDone(current, '用户确认结束本次问诊')
    setShareHint(ok ? '已结束问诊，档案状态：已结束' : '结束失败，请确认已登录且 Java 服务已启动')
    window.setTimeout(() => setShareHint(''), 2800)
  }

  /** 删除左侧问诊记录：同步档案为已结束，并移除本地会话 */
  const deleteConsultSession = (sessionId: string) => {
    const current = sessionsRef.current.find((item) => item.id === sessionId)
    if (!current) return
    const snapshot = current
    const remaining = sessionsRef.current.filter((item) => item.id !== sessionId)
    resetComposer()
    if (remaining.length === 0) {
      const next = createConsultSession(consultModeRef.current)
      setSessions([next])
      setActiveSessionId(next.id)
    } else {
      setSessions(remaining)
      if (activeSessionIdRef.current === sessionId) {
        const nextActive = [...remaining].sort((a, b) => b.updatedAt - a.updatedAt)[0]
        setActiveSessionId(nextActive.id)
      }
    }
    if (snapshot && hasUserDialog(snapshot.messages) && consultModeRef.current === 'agent') {
      void (async () => {
        if (!getFollowupToken()) {
          setShareHint('问诊记录已删除；登录后可把档案标为已结束')
          window.setTimeout(() => setShareHint(''), 2800)
          return
        }
        const ok = await markSessionArchiveDone(snapshot, '删除问诊记录后标记为已结束')
        setShareHint(ok ? '问诊记录已删除，档案状态：已结束' : '问诊记录已删除，但档案状态同步失败')
        window.setTimeout(() => setShareHint(''), 2800)
      })()
    }
  }

  const openRenameDialog = () => {
    const title = activeSession?.title === '新问诊' ? '' : (activeSession?.title ?? '')
    setRenameDraft(title)
    setChatMenuOpen(false)
    setRenameOpen(true)
  }

  const confirmRename = () => {
    const nextTitle = (renameDraft.trim() || '新问诊').slice(0, 24)
    setSessions((items) =>
      items.map((session) =>
        session.id === activeSessionId
          ? { ...session, title: nextTitle, updatedAt: nowMs() }
          : session,
      ),
    )
    const current = sessionsRef.current.find((item) => item.id === activeSessionId)
    if (current && hasUserDialog(current.messages)) {
      syncSessionToJava(
        activeSessionId,
        current.messages,
        nextTitle,
        current.archiveStatus ?? 'FOLLOWING',
      )
    }
    setRenameOpen(false)
  }

  const shareCurrentChat = async () => {
    setChatMenuOpen(false)
    const title = activeSession?.title || '健康咨询'
    const lines = messages
      .filter((item) => item.text && item.text !== '__generating__')
      .map((item) => `${item.role === 'user' ? '我' : '小维'}：${item.text}`)
    const payload = [`【Vita 小维】${title}`, '', ...lines].join('\n')

    try {
      if (navigator.share) {
        await navigator.share({ title: `Vita · ${title}`, text: payload })
        setShareHint('已打开系统分享')
      } else {
        await navigator.clipboard.writeText(payload)
        setShareHint('对话内容已复制')
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      try {
        await navigator.clipboard.writeText(payload)
        setShareHint('对话内容已复制')
      } catch {
        setShareHint('分享失败，请手动复制')
      }
    }
    window.setTimeout(() => setShareHint(''), 2200)
  }

  useEffect(() => {
    if (!renameOpen) return
    const timer = window.setTimeout(() => renameInputRef.current?.focus(), 30)
    return () => window.clearTimeout(timer)
  }, [renameOpen])

  useEffect(() => {
    if (!chatMenuOpen && !clearConfirmOpen && !renameOpen && !endConfirmOpen) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (chatMenuOpen && chatMenuRef.current && !chatMenuRef.current.contains(target)) {
        setChatMenuOpen(false)
      }
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (clearConfirmOpen) setClearConfirmOpen(false)
      else if (endConfirmOpen) setEndConfirmOpen(false)
      else if (renameOpen) setRenameOpen(false)
      else setChatMenuOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [chatMenuOpen, clearConfirmOpen, renameOpen, endConfirmOpen])

  const syncNavPill = useCallback(() => {
    const nav = navRef.current
    const btn = navBtnRefs.current[page]
    if (!nav || !btn) return
    const navRect = nav.getBoundingClientRect()
    const btnRect = btn.getBoundingClientRect()
    setNavPill({
      left: btnRect.left - navRect.left + nav.scrollLeft,
      width: btnRect.width,
    })
  }, [page])

  useLayoutEffect(() => {
    syncNavPill()
  }, [syncNavPill, pageKey])

  useEffect(() => {
    const onResize = () => syncNavPill()
    window.addEventListener('resize', onResize)
    const nav = navRef.current
    nav?.addEventListener('scroll', onResize, { passive: true })
    return () => {
      window.removeEventListener('resize', onResize)
      nav?.removeEventListener('scroll', onResize)
    }
  }, [syncNavPill])

  /** 切换顶部页面：强制 remount，并按方向做 PPT 式进场 */
  const openPage = (
    next: AppPage,
    opts?: {
      videoStartAt?: number
      consultPrompt?: string
      hallFocusId?: string
      resumeSessionId?: string
      resumeTitle?: string
      resumeMessages?: Array<{ role: string; content: string; image?: string }>
      resumeStatus?: FollowupArchiveStatus
    },
  ) => {
    asrAcceptRef.current = false
    if (recordingRef.current) stopRecording()
    void xfyunRef.current?.interrupt().catch(() => undefined)
    xfyunRef.current = null

    if (next === 'records') {
      setVideoStartAt(opts?.videoStartAt)
    } else {
      setVideoStartAt(undefined)
    }

    if (next === 'hall') {
      setHallFocusId(opts?.hallFocusId || undefined)
    } else {
      setHallFocusId(undefined)
    }

    const from = PAGE_ORDER.indexOf(page)
    const to = PAGE_ORDER.indexOf(next)
    setPageTransition(next === page ? 'fade' : to > from ? 'forward' : 'back')
    setPage(next)
    persistPage(next)
    setPageKey((key) => key + 1)
    setNoticeOpen(false)

    if (next === 'consult') {
      const wantAvatar = readAvatarActivePreference()
      setAvatarActive(wantAvatar)
      if (wantAvatar) {
        setAvatarMountKey((key) => key + 1)
      }
      setAvatarConnected(false)
      setXfyunError('')
      setSelectedAction('')
      setActionStatus('')
      setControlOpen(false)
      setLipPreview(false)
      setPendingImage(null)
      setStatus('ready')

      const resumeId = opts?.resumeSessionId?.trim()
      if (resumeId) {
        const resumeStatus: FollowupArchiveStatus =
          opts.resumeStatus === 'DONE' ? 'DONE' : 'FOLLOWING'
        const existing = sessionsRef.current.find((item) => item.id === resumeId)
        if (!existing) {
          const now = nowMs()
          const hydrated =
            opts.resumeMessages
              ?.filter((m) => m.content?.trim())
              .map((m) => ({
                id: crypto.randomUUID(),
                role: (m.role === 'user' ? 'user' : 'assistant') as 'user' | 'assistant',
                text: m.content.trim(),
                ...(m.image ? { image: m.image } : {}),
                at: now,
              })) ?? []
          const nextSession: ConsultSession = {
            id: resumeId,
            title: (opts.resumeTitle || '问诊续聊').slice(0, 24),
            messages:
              hydrated.length > 0 ? hydrated : [{ ...welcome, id: crypto.randomUUID(), at: now }],
            createdAt: now,
            updatedAt: now,
            archiveStatus: resumeStatus,
          }
          setSessions((items) =>
            [nextSession, ...items.filter((s) => s.id !== resumeId)].slice(0, MAX_CONSULT_SESSIONS),
          )
        } else {
          setSessions((items) =>
            items.map((session) =>
              session.id === resumeId
                ? {
                    ...session,
                    ...(opts.resumeTitle && opts.resumeTitle !== '新问诊'
                      ? { title: opts.resumeTitle!.slice(0, 24) }
                      : {}),
                    archiveStatus: resumeStatus,
                    updatedAt: nowMs(),
                  }
                : session,
            ),
          )
        }
        setActiveSessionId(resumeId)
        setInput(opts?.consultPrompt?.trim() ?? '')
      } else {
        setInput(opts?.consultPrompt?.trim() ?? '')
      }
    }
  }

  const openHallFromConsult = (exhibit?: HallExhibitLink) => {
    openPage('hall', { hallFocusId: exhibit?.id || undefined })
  }

  const openVideoFromConsult = (startAt: number) => {
    openPage('records', { videoStartAt: startAt })
  }

  const goConsultFromHall = (ctx?: { exhibitId?: string; exhibitName?: string }) => {
    if (ctx?.exhibitId) {
      openPage('consult', {
        consultPrompt: buildHallConsultPrompt(ctx.exhibitId, ctx.exhibitName),
      })
      return
    }
    openPage('consult')
  }

  return (
    <main className="app-shell">
      {page === 'consult' && (
        <ControlPanel
          open={controlOpen}
          onToggle={() => setControlOpen((open) => !open)}
          lipPreview={lipPreview}
          onLipPreviewChange={setLipPreview}
          avatarConnected={avatarConnected}
          actions={AVATAR_ACTION_OPTIONS}
          selectedAction={selectedAction}
          onPickAction={handlePickAction}
          actionStatus={actionStatus}
          onStartAvatar={handleStartAvatar}
          onPreviewSpeech={handlePreviewSpeech}
          onPauseSpeech={handlePauseSpeech}
          onDisconnect={handleDisconnectAvatar}
          tts={tts}
          onTtsChange={(next) => setTts((prev) => ({ ...prev, ...next }))}
          onTtsReset={() => setTts(DEFAULT_TTS)}
        />
      )}
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="18" height="18">
              <path fill="currentColor" d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7V3z" />
            </svg>
          </span>
          <span className="brand-text">
            VITA <b>CLINIC</b>
          </span>
        </div>
        <nav className="top-nav" ref={navRef} aria-label="主导航">
          <span
            className="top-nav-pill"
            aria-hidden="true"
            style={{
              transform: `translateX(${navPill.left}px)`,
              width: navPill.width,
            }}
          />
          {PAGE_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              className={page === tab.id ? 'active' : undefined}
              ref={(el) => {
                navBtnRefs.current[tab.id] = el
              }}
              onClick={() => openPage(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </nav>
        <div className="topbar-right">
          <span className="version-tag">VITA AVATAR v2.1</span>
          <div className="notice-anchor">
            <button
              type="button"
              className={`icon-btn${noticeOpen ? ' is-active' : ''}${noticeUnread > 0 ? ' has-unread' : ''}`}
              aria-label={noticeUnread > 0 ? `通知，${noticeUnread} 条未读` : '通知'}
              aria-expanded={noticeOpen}
              data-notice-trigger
              onClick={() => setNoticeOpen((open) => !open)}
            >
              <svg
                className="notice-bell-icon"
                viewBox="0 0 24 24"
                width="18"
                height="18"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M6 9a6 6 0 1 1 12 0c0 7 3 7 3 9H3c0-2 3-2 3-9" />
                <path d="M10 20a2 2 0 0 0 4 0" />
              </svg>
              {noticeUnread > 0 ? <span className="notice-badge" aria-hidden="true" /> : null}
            </button>
            <NotificationPanel
              open={noticeOpen}
              onClose={() => setNoticeOpen(false)}
              onUnreadChange={setNoticeUnread}
            />
          </div>
          <AccountMenu
            onLogin={() => openPage('tickets')}
            onOpenArchive={() => openPage('tickets')}
          />
        </div>
      </header>

      <div key={`${page}-${pageKey}`} className={`page-stage page-stage--${pageTransition}`}>
        {page === 'agents' ? (
          <AgentsPage
            onGoConsult={() => openPage('consult')}
            onGoVideos={(startAt) => openPage('records', { videoStartAt: startAt })}
          />
        ) : page === 'records' ? (
          <RecordsPage
            onGoConsult={(prompt) => openPage('consult', { consultPrompt: prompt })}
            onGoHall={(exhibitId) => openPage('hall', { hallFocusId: exhibitId })}
            onGoAgents={() => openPage('agents')}
            startAt={videoStartAt}
          />
        ) : page === 'hall' ? (
          <ExhibitionHallPage onGoConsult={goConsultFromHall} initialFocusId={hallFocusId} />
        ) : page === 'tickets' ? (
          <TicketsPage
            onGoConsult={(opts) =>
              openPage('consult', {
                consultPrompt: opts?.prompt,
                resumeSessionId: opts?.resumeSessionId,
                resumeTitle: opts?.resumeTitle,
                resumeMessages: opts?.resumeMessages,
                resumeStatus: opts?.resumeStatus,
              })
            }
            onArchiveTitleChange={({ sessionId, title }) => {
              const nextTitle = title.trim() || '问诊会话'
              setSessions((items) =>
                items.map((session) =>
                  session.id === sessionId
                    ? { ...session, title: nextTitle, updatedAt: nowMs() }
                    : session,
                ),
              )
            }}
          />
        ) : (
          <section className="workspace">
            <aside className="sidebar">
              <p className="eyebrow">ACTIVE AGENT</p>
              <div className="agent-profile">
                <div className="agent-avatar" aria-hidden="true">
                  <svg viewBox="0 0 24 24" width="22" height="22">
                    <path fill="currentColor" d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7V3z" />
                  </svg>
                </div>
                <div>
                  <h1>小维</h1>
                  <em>医疗助手</em>
                </div>
              </div>
              <p className="intro">从症状初筛到健康建议，和可信赖的数字人自然沟通。</p>

              <button
                type="button"
                className="scene-card"
                onClick={() => setInput('请帮我做一次基础健康问诊。')}
              >
                <span className="scene-icon" aria-hidden="true">
                  <svg
                    viewBox="0 0 24 24"
                    width="20"
                    height="20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <path d="M4 14c2-4 4-6 8-6s6 2 8 6" />
                    <circle cx="12" cy="8" r="2.2" />
                    <path d="M8 18h8" />
                  </svg>
                </span>
                <span className="scene-copy">
                  <b>请选择问诊场景</b>
                  <small>立即开始 · 2分钟</small>
                </span>
                <span className="scene-arrow" aria-hidden="true">
                  ›
                </span>
              </button>

              <div className="quick-features">
                <p className="section-label">快速功能</p>
                <button type="button" onClick={() => setInput('请给我一些医疗常识方面的建议。')}>
                  <span className="feat-icon" aria-hidden="true">
                    <svg
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <path d="M9 18h6M10 21h4M12 3a5 5 0 0 1 3 9c-.8.6-1.3 1.4-1.5 2.3h-3C10.3 13.4 9.8 12.6 9 12a5 5 0 0 1 3-9z" />
                    </svg>
                  </span>
                  医疗常识建议
                </button>
                <button type="button" onClick={() => setInput('请指导我正确使用常用药物。')}>
                  <span className="feat-icon" aria-hidden="true">
                    <svg
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <rect x="3" y="8" width="18" height="8" rx="4" />
                      <path d="M11 8v8M7 12h4" />
                    </svg>
                  </span>
                  药物使用指导
                </button>
                <button type="button" onClick={() => setInput('请给我一些口腔护理建议。')}>
                  <span className="feat-icon" aria-hidden="true">
                    <svg
                      viewBox="0 0 24 24"
                      width="16"
                      height="16"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                    >
                      <path d="M8 4c-2 0-4 2-4 5 0 4 2 7 4 9 1-1 2-3 2-5V9c0-2 1-3 2-3s2 1 2 3v4c0 2 1 4 2 5 2-2 4-5 4-9 0-3-2-5-4-5-1.2 0-2.2.6-3 1.5C12.2 4.6 11.2 4 10 4z" />
                    </svg>
                  </span>
                  口腔护理建议
                </button>
              </div>

              <div className="session-history">
                <div className="session-history-head">
                  <p className="section-label">问诊记录</p>
                  <span className="session-count">{sessions.length}</span>
                </div>
                <div className="session-list" role="list">
                  {[...sessions]
                    .sort((a, b) => b.updatedAt - a.updatedAt)
                    .map((session) => {
                      const active = session.id === activeSessionId
                      const dialogStarted = hasUserDialog(session.messages)
                      const lastAssistant = [...session.messages]
                        .reverse()
                        .find(
                          (item) =>
                            item.role === 'assistant' &&
                            item.text &&
                            item.text !== '__generating__' &&
                            item.text !== welcome.text,
                        )
                      const subtitle = !dialogStarted
                        ? '尚未开始对话'
                        : session.archiveStatus === 'DONE'
                          ? '已结束'
                          : lastAssistant
                            ? lastAssistant.text.replace(/\s+/g, ' ').slice(0, 22) +
                              (lastAssistant.text.length > 22 ? '…' : '')
                            : '点击切换到此问诊'
                      return (
                        <div
                          key={session.id}
                          role="listitem"
                          className={`session-item${active ? ' is-active' : ''}`}
                        >
                          <button
                            type="button"
                            className="session-item-open"
                            onClick={() => switchConsultSession(session.id)}
                            aria-current={active ? 'true' : undefined}
                          >
                            <span className="session-item-main">
                              <b>{session.title}</b>
                              <small>{subtitle}</small>
                            </span>
                            <span className="session-item-meta">
                              <time dateTime={new Date(session.updatedAt).toISOString()}>
                                {formatSessionStamp(session.updatedAt)}
                              </time>
                              {active ? <i className="session-live" aria-hidden="true" /> : null}
                            </span>
                          </button>
                          {dialogStarted ? (
                            <button
                              type="button"
                              className="session-item-delete"
                              aria-label={`删除问诊「${session.title}」`}
                              title="删除并标记已结束"
                              onClick={() => deleteConsultSession(session.id)}
                            >
                              删除
                            </button>
                          ) : null}
                        </div>
                      )
                    })}
                </div>
              </div>

              <button type="button" className="new-consult" onClick={handleNewConsult}>
                + 新建问诊
              </button>
            </aside>

            <section
              className={`stage${lipPreview ? ' lip-preview' : ''}${avatarActive ? '' : ' avatar-offline'}`}
            >
              <div className="orbit orbit-one" />
              <div className="orbit orbit-two" />
              <div className="orbit orbit-three" />
              {avatarActive && (
                <XfyunAvatar
                  key={avatarMountKey}
                  onReady={handleXfyunReady}
                  onError={handleXfyunError}
                  onConfig={handleXfyunConfig}
                />
              )}
              <canvas
                ref={canvasRef}
                className="three-fallback"
                aria-label="3D medical assistant avatar"
              />
              <div className="avatar-state">
                <span className={`state-dot ${status}`} />
                {status === 'ready' ? '等待咨询' : status === 'thinking' ? '正在分析' : '正在回答'}
              </div>
              {xfyunError && <p className="avatar-error">{xfyunError}</p>}
              {xfyunError && <p className="avatar-config">{xfyunConfig}</p>}
              <footer className="stage-footer">
                <span>
                  <i className="footer-icon clock" />
                  响应时间 &lt;1s
                </span>
                <span>
                  <i className="footer-icon shield" />
                  隐私保护
                </span>
                <span>
                  <i className="footer-icon badge" />
                  医疗认证
                </span>
              </footer>
            </section>

            <section className="chat-panel">
              <div className="chat-heading">
                <div>
                  <p className="eyebrow">CONVERSATION</p>
                  <h2>
                    {activeSession?.title === '新问诊' ? '开始一次健康咨询' : activeSession?.title}
                  </h2>
                  {activeSession?.archiveStatus === 'DONE' ? (
                    <p className="consult-archive-badge" role="status">
                      已结束 · 继续提问将重新进入随访
                    </p>
                  ) : hasUserDialog(messages) && consultMode === 'agent' ? (
                    <p className="consult-archive-badge is-following" role="status">
                      随访中
                    </p>
                  ) : null}
                  <div className="consult-mode-switch" role="tablist" aria-label="问诊模式">
                    <button
                      type="button"
                      role="tab"
                      aria-selected={consultMode === 'agent'}
                      className={consultMode === 'agent' ? 'is-active' : undefined}
                      onClick={() => switchConsultMode('agent')}
                    >
                      Agent
                    </button>
                    <button
                      type="button"
                      role="tab"
                      aria-selected={consultMode === 'hospital'}
                      className={consultMode === 'hospital' ? 'is-active' : undefined}
                      onClick={() => switchConsultMode('hospital')}
                    >
                      Hospital
                    </button>
                  </div>
                  {consultMode === 'hospital' ? (
                    <p className="consult-mode-hint">导诊模式：只提供公开医院信息，不给诊疗建议</p>
                  ) : null}
                  {hospitalSaveHint ? (
                    <p className="consult-mode-hint is-save">{hospitalSaveHint}</p>
                  ) : null}
                </div>
                <div className="chat-more-wrap" ref={chatMenuRef}>
                  <button
                    className={`more${chatMenuOpen ? ' is-open' : ''}`}
                    type="button"
                    aria-label="更多选项"
                    aria-expanded={chatMenuOpen}
                    aria-haspopup="menu"
                    onClick={() => setChatMenuOpen((v) => !v)}
                  >
                    •••
                  </button>
                  {chatMenuOpen ? (
                    <div className="chat-more-menu" role="menu" aria-label="会话操作">
                      <button type="button" role="menuitem" onClick={() => void shareCurrentChat()}>
                        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                          <path
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M4 12v6a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-6M16 6l-4-4-4 4M12 2v13"
                          />
                        </svg>
                        <span>分享</span>
                      </button>
                      <button type="button" role="menuitem" onClick={openRenameDialog}>
                        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                          <path
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"
                          />
                        </svg>
                        <span>重命名</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        disabled={
                          !hasUserDialog(messages) ||
                          activeSession?.archiveStatus === 'DONE' ||
                          consultMode !== 'agent'
                        }
                        onClick={() => {
                          setChatMenuOpen(false)
                          setEndConfirmOpen(true)
                        }}
                      >
                        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                          <path
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M9 12l2 2 4-4M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z"
                          />
                        </svg>
                        <span>结束本次问诊</span>
                      </button>
                      <button
                        type="button"
                        role="menuitem"
                        className="is-danger"
                        disabled={!hasUserDialog(messages)}
                        onClick={() => {
                          setChatMenuOpen(false)
                          setClearConfirmOpen(true)
                        }}
                      >
                        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
                          <path
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="1.8"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                            d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6"
                          />
                        </svg>
                        <span>清空对话</span>
                      </button>
                    </div>
                  ) : null}
                </div>
              </div>

              {shareHint ? (
                <div className="chat-share-toast" role="status" aria-live="polite">
                  {shareHint}
                </div>
              ) : null}

              {renameOpen ? (
                <div
                  className="chat-confirm-backdrop"
                  role="presentation"
                  onClick={() => setRenameOpen(false)}
                >
                  <div
                    className="chat-confirm"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="rename-chat-title"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <h3 id="rename-chat-title">重命名会话</h3>
                    <label className="chat-rename-field">
                      <span className="sr-only">会话名称</span>
                      <input
                        ref={renameInputRef}
                        value={renameDraft}
                        maxLength={24}
                        placeholder="例如：感冒咨询"
                        onChange={(event) => setRenameDraft(event.target.value)}
                        onKeyDown={(event) => {
                          if (event.key === 'Enter') {
                            event.preventDefault()
                            confirmRename()
                          }
                        }}
                      />
                    </label>
                    <div className="chat-confirm-actions">
                      <button
                        type="button"
                        className="chat-confirm-cancel"
                        onClick={() => setRenameOpen(false)}
                      >
                        取消
                      </button>
                      <button
                        type="button"
                        className="chat-confirm-primary"
                        onClick={confirmRename}
                      >
                        保存
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}

              {clearConfirmOpen ? (
                <div
                  className="chat-confirm-backdrop"
                  role="presentation"
                  onClick={() => setClearConfirmOpen(false)}
                >
                  <div
                    className="chat-confirm"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="clear-chat-title"
                    aria-describedby="clear-chat-desc"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <h3 id="clear-chat-title">清空当前对话？</h3>
                    <p id="clear-chat-desc">
                      将删除本会话中的全部消息，并把诊疗档案标记为「已结束」。此操作不可撤销。
                    </p>
                    <div className="chat-confirm-actions">
                      <button
                        type="button"
                        className="chat-confirm-cancel"
                        onClick={() => setClearConfirmOpen(false)}
                      >
                        取消
                      </button>
                      <button type="button" className="chat-confirm-ok" onClick={clearCurrentChat}>
                        确认清空
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}

              {endConfirmOpen ? (
                <div
                  className="chat-confirm-backdrop"
                  role="presentation"
                  onClick={() => setEndConfirmOpen(false)}
                >
                  <div
                    className="chat-confirm"
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="end-chat-title"
                    aria-describedby="end-chat-desc"
                    onClick={(event) => event.stopPropagation()}
                  >
                    <h3 id="end-chat-title">结束本次问诊？</h3>
                    <p id="end-chat-desc">
                      确认后诊疗档案将标记为「已结束」。之后若继续提问，会自动回到「随访中」。
                    </p>
                    <div className="chat-confirm-actions">
                      <button
                        type="button"
                        className="chat-confirm-cancel"
                        onClick={() => setEndConfirmOpen(false)}
                      >
                        暂不结束
                      </button>
                      <button
                        type="button"
                        className="chat-confirm-primary"
                        onClick={() => void endConsultSession()}
                      >
                        确认结束
                      </button>
                    </div>
                  </div>
                </div>
              ) : null}

              <div className="messages">
                {messages.map((message, messageIndex) => (
                  <article key={message.id} className={`message ${message.role}`}>
                    <span className="msg-avatar" aria-hidden="true">
                      {message.role === 'assistant' ? (
                        <svg viewBox="0 0 24 24" width="14" height="14">
                          <path fill="currentColor" d="M10 3h4v7h7v4h-7v7h-4v-7H3v-4h7V3z" />
                        </svg>
                      ) : (
                        '我'
                      )}
                    </span>
                    <div className="msg-body">
                      {message.image ? (
                        <img className="msg-image" src={message.image} alt="用户上传的图片" />
                      ) : null}
                      <p
                        className={message.text === '__generating__' ? 'is-generating' : undefined}
                      >
                        {message.text === '__generating__' ? (
                          <span className="typing-dots" aria-label="正在生成">
                            <i />
                            <i />
                            <i />
                          </span>
                        ) : (
                          message.text
                        )}
                      </p>
                      {message.role === 'assistant' &&
                      message.text !== '__generating__' &&
                      messageIndex === messages.length - 1 &&
                      (message.followups?.length ||
                        message.videoLinks?.length ||
                        message.hallLinks?.length ||
                        message.hospitals?.length) ? (
                        <div className="msg-actions" aria-label="延伸操作">
                          {message.hospitals?.length ? (
                            <div className="hospital-cards" aria-label="推荐医院">
                              {message.hospitals.map((hospital) => (
                                <article key={hospital.id} className="hospital-card">
                                  {hospital.imageUrl ? (
                                    <div className="hospital-card-cover">
                                      <img
                                        src={hospital.imageUrl}
                                        alt={hospital.hospital}
                                        loading="lazy"
                                      />
                                      <div className="hospital-card-cover-mask">
                                        <span className="hospital-card-city">{hospital.city}</span>
                                        <strong>{hospital.hospital}</strong>
                                        <em>{hospital.department}</em>
                                      </div>
                                    </div>
                                  ) : (
                                    <header>
                                      <strong>{hospital.hospital}</strong>
                                      <span>
                                        {hospital.city} · {hospital.department}
                                      </span>
                                    </header>
                                  )}
                                  <div className="hospital-card-body">
                                    <p className="hospital-card-meta">{hospital.hospitalAddress}</p>
                                    <p className="hospital-card-meta">
                                      热线 {hospital.phoneMain}
                                      {hospital.phoneAppoint
                                        ? ` · 预约 ${hospital.phoneAppoint}`
                                        : ''}
                                    </p>
                                    <p className="hospital-card-doctor">
                                      {hospital.doctorName}
                                      {hospital.doctorTitle ? ` · ${hospital.doctorTitle}` : ''}
                                    </p>
                                    <div className="hospital-card-actions">
                                      <a
                                        href={hospital.sourceUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="hospital-card-link"
                                      >
                                        核对来源
                                      </a>
                                      <button
                                        type="button"
                                        className="hospital-card-save"
                                        disabled={savingHospitalId === hospital.id}
                                        onClick={() => {
                                          const prevUser = [...messages]
                                            .slice(0, messageIndex)
                                            .reverse()
                                            .find((item) => item.role === 'user')
                                          void saveHospitalToArchive(hospital, {
                                            userText: prevUser?.text ?? '',
                                            assistantText: message.text,
                                            sessionId: activeSessionId,
                                          })
                                        }}
                                      >
                                        {savingHospitalId === hospital.id
                                          ? '保存中…'
                                          : '存入诊疗档案'}
                                      </button>
                                    </div>
                                  </div>
                                </article>
                              ))}
                            </div>
                          ) : null}
                          {message.videoLinks?.length ? (
                            <div className="deep-links" aria-label="相关科普视频">
                              {message.videoLinks.map((link) => (
                                <button
                                  key={`v-${link.startAt}-${link.title}`}
                                  type="button"
                                  className="deep-link deep-link--video"
                                  onClick={() => openVideoFromConsult(link.startAt)}
                                >
                                  <span>看视频 · {link.title}</span>
                                  <span className="followup-arrow" aria-hidden="true">
                                    →
                                  </span>
                                </button>
                              ))}
                            </div>
                          ) : null}
                          {message.hallLinks?.length ? (
                            <div className="deep-links" aria-label="相关展厅器材">
                              {message.hallLinks.map((link) => (
                                <button
                                  key={`h-${link.id}`}
                                  type="button"
                                  className="deep-link deep-link--hall"
                                  onClick={() => openHallFromConsult(link)}
                                >
                                  <span>去展厅 · {link.name}</span>
                                  <span className="followup-arrow" aria-hidden="true">
                                    →
                                  </span>
                                </button>
                              ))}
                            </div>
                          ) : null}
                          {message.followups?.length ? (
                            <div className="followups" aria-label="延伸问题">
                              {message.followups.map((question) => (
                                <button
                                  key={question}
                                  type="button"
                                  className="followup-chip"
                                  disabled={status !== 'ready'}
                                  onClick={() => sendFollowup(question)}
                                >
                                  <span>{question}</span>
                                  <span className="followup-arrow" aria-hidden="true">
                                    →
                                  </span>
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ) : null}
                      <time className="msg-time" dateTime={new Date(message.at).toISOString()}>
                        {formatMessageTime(message.at)}
                      </time>
                    </div>
                  </article>
                ))}
                <div ref={messagesEndRef} aria-hidden="true" />
              </div>

              <div className="quick-actions">
                {consultMode === 'hospital' ? (
                  <>
                    <button
                      type="button"
                      className="active"
                      onClick={() => setInput('我感冒咳嗽了，附近有什么医院可以去？')}
                    >
                      感冒荐院
                    </button>
                    <button type="button" onClick={() => setInput('血压偏高，心内科挂哪家合适？')}>
                      血压荐院
                    </button>
                    <button type="button" onClick={() => setInput('口腔溃疡两周不好，口腔科推荐')}>
                      口腔荐院
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      className="active"
                      onClick={() => setInput('我最近睡眠不好，有什么建议？')}
                    >
                      场景建议
                    </button>
                    <button type="button" onClick={() => setInput('如何判断是否需要就医？')}>
                      时间建议
                    </button>
                    <button type="button" onClick={() => setInput('请帮我做一次基础健康问诊。')}>
                      基础问诊
                    </button>
                    <button type="button" onClick={() => setInput('带我看看心电监护仪')}>
                      去展厅看监护仪
                    </button>
                    <button type="button" onClick={() => setInput('检查报告看不懂怎么办？')}>
                      看数据汇聚章节
                    </button>
                  </>
                )}
              </div>

              {pendingImage ? (
                <div className="image-preview">
                  <img src={pendingImage} alt="待发送图片预览" />
                  <button
                    type="button"
                    className="image-preview-clear"
                    aria-label="移除图片"
                    onClick={() => setPendingImage(null)}
                    disabled={status !== 'ready'}
                  >
                    ×
                  </button>
                </div>
              ) : null}

              <form onSubmit={sendMessageStream} className="composer">
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={handleImageSelected}
                />
                <button
                  type="button"
                  className="attach"
                  aria-label="上传图片"
                  title="从电脑选择图片"
                  disabled={status !== 'ready'}
                  onClick={handlePickImage}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="18"
                    height="18"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M19 7v2h-2V7h-2V5h2V3h2v2h2v2h-2zm-9 3a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM4 19l4.5-6 3.2 4.2L15 13l5 6H4z" />
                  </svg>
                </button>
                <button
                  type="button"
                  className={`mic${recording ? ' recording' : ''}`}
                  aria-label={recording ? '松开结束录音' : '按住说话'}
                  title={recording ? '松开结束' : '按住说话，松开后稍等识别结果'}
                  disabled={status !== 'ready'}
                  onPointerDown={handleMicPointerDown}
                  onPointerUp={handleMicPointerStop}
                  onPointerCancel={handleMicPointerStop}
                  onLostPointerCapture={() => {
                    if (recordingRef.current) stopRecording()
                  }}
                  onContextMenu={(event) => event.preventDefault()}
                >
                  <span className="record-icon" />
                </button>
                <input
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  placeholder={
                    recording
                      ? '正在聆听，请说话…'
                      : pendingImage
                        ? '可补充问题，或不填直接发送识图…'
                        : '输入您的健康问题...'
                  }
                />
                <button
                  className="send"
                  type="submit"
                  aria-label="发送消息"
                  disabled={status !== 'ready' || (!input.trim() && !pendingImage)}
                >
                  <svg
                    viewBox="0 0 24 24"
                    width="18"
                    height="18"
                    fill="currentColor"
                    aria-hidden="true"
                  >
                    <path d="M3.4 20.6 21 12 3.4 3.4l.1 6.8L15 12l-11.5 1.8z" />
                  </svg>
                </button>
              </form>
              <p className="disclaimer">医疗助手不替代医生诊断；紧急情况请立即联系当地急救服务。</p>
            </section>
          </section>
        )}
      </div>
    </main>
  )
}

export default App
