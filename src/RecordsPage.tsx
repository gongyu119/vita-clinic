import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  setMediaPlaybackGain,
  startYoudaoAsrFromMedia,
  type YoudaoAsrSession,
} from './youdaoAsrClient'
import {
  buildSevenDayPlan,
  buildWrongConsultPrompt,
  findQuestion,
  gradeQuiz,
  QUIZ_TOPIC_LABEL,
  summarizeWrongTopics,
  VIDEO_QUIZ,
  type PlanDay,
  type QuizAnswerRecord,
  type QuizOptionKey,
  type QuizQuestion,
} from './videoQuiz'
import './RecordsPage.css'

const VIDEO_ID = 'medical-agent'
const QUALITY_VER = 'q1'

type QualityId = '720hq' | '720' | '480' | '360'
type QualityChoice = 'auto' | QualityId

const QUALITY_OPTIONS: {
  id: QualityId
  label: string
  shortLabel: string
  badge?: string
  src: string
}[] = [
  {
    id: '720hq',
    label: '1080P 高码率',
    shortLabel: '高码率',
    badge: '大会员',
    src: `/videos/qualities/medical-agent-720hq.mp4?v=${QUALITY_VER}`,
  },
  {
    id: '720',
    label: '1080P 高清',
    shortLabel: '1080P',
    src: `/videos/qualities/medical-agent-720.mp4?v=${QUALITY_VER}`,
  },
  {
    id: '480',
    label: '720P 准高清',
    shortLabel: '720P',
    src: `/videos/qualities/medical-agent-480.mp4?v=${QUALITY_VER}`,
  },
  {
    id: '360',
    label: '480P 标清',
    shortLabel: '480P',
    src: `/videos/qualities/medical-agent-360.mp4?v=${QUALITY_VER}`,
  },
]

const AUTO_QUALITY: QualityId = '720'

const PLAYBACK_RATES = [2, 1.5, 1.25, 1, 0.75, 0.5] as const

function resolveQuality(choice: QualityChoice): QualityId {
  return choice === 'auto' ? AUTO_QUALITY : choice
}

function qualitySrc(id: QualityId) {
  return QUALITY_OPTIONS.find((q) => q.id === id)!.src
}

function waitVideoEvent(video: HTMLVideoElement, type: string, timeoutMs = 8000) {
  return new Promise<void>((resolve, reject) => {
    const timer = window.setTimeout(() => {
      cleanup()
      reject(new Error(`等待 ${type} 超时`))
    }, timeoutMs)
    const onOk = () => {
      cleanup()
      resolve()
    }
    const cleanup = () => {
      window.clearTimeout(timer)
      video.removeEventListener(type, onOk)
    }
    video.addEventListener(type, onOk, { once: true })
  })
}

/** 视频分镜边界（秒），与旁白镜头一致 */
const SCENE_ENDS = [6.2, 13.7, 23.6, 29.1, 37.4, 50.9, 75.9]

const VISITED_KEY = 'vita-video-chapters-visited-v2'
const QUIZ_PROGRESS_KEY = 'vita-video-quiz-progress-v2'

type SideTab = 'chapters' | 'ask' | 'quiz'

type QuizProgress = {
  sideTab: SideTab
  quizIndex: number
  quizChoice: QuizOptionKey | null
  quizResult: { correct: boolean; explanation: string } | null
  answers: QuizAnswerRecord[]
  summaryOpen: boolean
}

function loadQuizProgress(): QuizProgress {
  const fallback: QuizProgress = {
    sideTab: 'chapters',
    quizIndex: 0,
    quizChoice: null,
    quizResult: null,
    answers: [],
    summaryOpen: false,
  }
  try {
    const raw = localStorage.getItem(QUIZ_PROGRESS_KEY)
    if (!raw) return fallback
    const data = JSON.parse(raw) as Partial<QuizProgress>
    const sideTab: SideTab =
      data.sideTab === 'chapters' || data.sideTab === 'ask' || data.sideTab === 'quiz'
        ? data.sideTab
        : 'chapters'
    const quizIndex =
      typeof data.quizIndex === 'number' &&
      data.quizIndex >= 0 &&
      data.quizIndex < VIDEO_QUIZ.length
        ? data.quizIndex
        : 0
    const quizChoice =
      data.quizChoice === 'A' ||
      data.quizChoice === 'B' ||
      data.quizChoice === 'C' ||
      data.quizChoice === 'D'
        ? data.quizChoice
        : null
    const quizResult =
      data.quizResult &&
      typeof data.quizResult.correct === 'boolean' &&
      typeof data.quizResult.explanation === 'string'
        ? data.quizResult
        : null
    const answers = Array.isArray(data.answers)
      ? data.answers.filter((a): a is QuizAnswerRecord =>
          Boolean(
            a &&
            typeof a.questionId === 'string' &&
            (a.choice === 'A' || a.choice === 'B' || a.choice === 'C' || a.choice === 'D') &&
            typeof a.correct === 'boolean',
          ),
        )
      : []
    const summaryOpen = Boolean(data.summaryOpen) && answers.length >= VIDEO_QUIZ.length
    return { sideTab, quizIndex, quizChoice, quizResult, answers, summaryOpen }
  } catch {
    return fallback
  }
}

function saveQuizProgress(progress: QuizProgress) {
  try {
    localStorage.setItem(QUIZ_PROGRESS_KEY, JSON.stringify(progress))
  } catch {
    /* ignore quota */
  }
}

type ChapterInfo = {
  start: number
  title: string
  tip: string
  thumb: string
  summary: string
  askPrompt: string
  hall?: { id: string; name: string }
  agent?: { name: string; role: string }
}

const CHAPTERS: ChapterInfo[] = [
  {
    start: 0,
    title: '开场欢迎',
    tip: '认识小维科普',
    thumb: '/videos/chapters/ch-1.jpg',
    summary: '先建立正确预期：智能体是辅助，不是替代医生。',
    askPrompt: '我刚看完科普开场，请用三句话告诉我医疗智能体能帮我做什么。',
    agent: { name: '小维', role: '全科问诊助手' },
  },
  {
    start: 6.2,
    title: '智慧医院',
    tip: '改变问诊方式',
    thumb: '/videos/chapters/ch-2.jpg',
    summary: '数字化提升效率，诊疗决策仍需专业医护。',
    askPrompt: '智慧医院和传统线下问诊相比，普通人最该注意什么？',
    hall: { id: 'nurse', name: '护士工作站' },
  },
  {
    start: 13.7,
    title: '数据汇聚',
    tip: '检查报告更清晰',
    thumb: '/videos/chapters/ch-3.jpg',
    summary: '看不懂的指标，可以带着报告描述来问小宁/小维。',
    askPrompt: '体检报告里有些指标看不懂，我该怎样向你描述，才能得到更有用的解释？',
    hall: { id: 'monitor', name: '心电监护' },
    agent: { name: '小宁', role: '健康科普助手' },
  },
  {
    start: 23.6,
    title: '认识小维',
    tip: '听懂你的描述',
    thumb: '/videos/chapters/ch-4.jpg',
    summary: '说清时间、部位与伴随症状，分诊建议更靠谱。',
    askPrompt: '这两天喉咙痛、有点低烧，请帮我梳理一下该观察还是就医。',
    agent: { name: '小维', role: '全科问诊助手' },
  },
  {
    start: 29.1,
    title: '安全边界',
    tip: '不确诊 · 不开方',
    thumb: '/videos/chapters/ch-5.jpg',
    summary: '不确诊、不开方、不替代医生；不确定就线下就医。',
    askPrompt: '请明确说明你作为医疗智能体的能力边界，以及什么情况下必须去医院。',
  },
  {
    start: 37.4,
    title: '就医分层',
    tip: '急症优先提醒',
    thumb: '/videos/chapters/ch-6.jpg',
    summary: '观察 / 门诊 / 急诊三层；红旗症状不要硬扛。',
    askPrompt: '胸闷伴随出冷汗算不算需要立刻急诊？请按就医分层说明。',
    hall: { id: 'aed', name: '除颤仪' },
    agent: { name: '小安', role: '慢病管理助手' },
  },
  {
    start: 50.9,
    title: '开始体验',
    tip: '跳转数字人问诊',
    thumb: '/videos/chapters/ch-7.jpg',
    summary: '学完即用：带着具体问题去问诊，或去展厅认识设备。',
    askPrompt: '我想开始体验数字人问诊，请先问我三个最关键的问题。',
    agent: { name: '小维', role: '全科问诊助手' },
  },
]

const FAQ_ASKS = [
  {
    q: '智能体能确诊吗？',
    prompt: '医疗智能体可以确诊疾病吗？请说明边界。',
  },
  {
    q: '喉咙痛要不要去医院？',
    prompt: '这两天喉咙痛、低烧，要不要去医院？请按观察/门诊/急诊分层说明。',
  },
  {
    q: '体检指标偏高怎么办？',
    prompt: '体检写 ALT 轻度偏高，是不是很严重？我该怎么处理？',
  },
  {
    q: '血压忽高忽低要紧吗？',
    prompt: '血压早上 148/92，下午又正常，要紧吗？需要怎么记录和复诊？',
  },
  {
    q: '展厅设备怎么理解？',
    prompt: '心电监护仪对普通人有什么意义？什么情况下会用到？',
  },
] as const

const SIDE_TABS: { id: SideTab; label: string }[] = [
  { id: 'chapters', label: '章节' },
  { id: 'ask', label: '去提问' },
  { id: 'quiz', label: '健康小测' },
]

const TOPIC_TAGS = ['安全边界', '就医分层', '可跳转问诊']

function loadVisitedChapters(): Set<number> {
  try {
    const raw = localStorage.getItem(VISITED_KEY)
    if (!raw) return new Set()
    const arr = JSON.parse(raw) as unknown
    if (!Array.isArray(arr)) return new Set()
    return new Set(
      arr.filter((n): n is number => typeof n === 'number' && n >= 0 && n < CHAPTERS.length),
    )
  } catch {
    return new Set()
  }
}

function saveVisitedChapters(set: Set<number>) {
  try {
    localStorage.setItem(VISITED_KEY, JSON.stringify([...set].sort((a, b) => a - b)))
  } catch {
    /* ignore quota */
  }
}

/**
 * 与旁白脚本对齐的固定字幕（add-video-narration.py）。
 * 实时 ASR 受网络/密钥影响不稳定，画面字幕以时间轴文案为准。
 */
const SUBTITLE_CUES: { start: number; end: number; text: string }[] = [
  { start: 0.0, end: 3.2, text: '大家好，欢迎来到小维医疗智能体科普。' },
  { start: 3.2, end: 6.2, text: '智慧医疗，正在走进日常。' },
  { start: 6.2, end: 10.0, text: '智慧医院改变了体检与问诊方式。' },
  { start: 10.0, end: 13.7, text: '数字化流程更高效，也更安心。' },
  { start: 13.7, end: 18.2, text: '从检查采集到检验报告，数据实时汇聚。' },
  { start: 18.2, end: 23.6, text: '关键指标一眼看清，健康管理更清晰。' },
  { start: 23.6, end: 29.1, text: '智能体小维能听懂你的描述，结合知识库给出可执行建议。' },
  { start: 29.1, end: 33.2, text: '请记住边界：不确诊、不开方、不替代医生。' },
  { start: 33.2, end: 37.4, text: '不确定时，建议及时线下就医。' },
  { start: 37.4, end: 42.5, text: '从可观察到门诊评估，再到急诊就医，小维会分层提醒你。' },
  { start: 42.5, end: 46.8, text: '急症优先处理，千万别自己硬扛。' },
  { start: 46.8, end: 50.9, text: '平时注意休息，有疑问就及时咨询。' },
  { start: 50.9, end: 55.5, text: '现在就开始体验吧。打开数字人问诊页面，用语音或文字沟通。' },
  { start: 55.5, end: 62.0, text: '从症状梳理、健康建议，到就医提醒，小维都会耐心陪着你。' },
  { start: 62.0, end: 68.5, text: '记住：健康第一，科学决策。' },
  { start: 68.5, end: 75.9, text: '感谢收看，我们下期再见。' },
]

function sceneIndexAt(time: number) {
  for (let i = 0; i < SCENE_ENDS.length; i += 1) {
    if (time < SCENE_ENDS[i]!) return i
  }
  return SCENE_ENDS.length - 1
}

function subtitleAt(time: number) {
  const t = Number.isFinite(time) ? time : 0
  for (const cue of SUBTITLE_CUES) {
    if (t >= cue.start && t < cue.end) return cue.text
  }
  return ''
}

type DanmakuMode = 'scroll' | 'top' | 'bottom'

type DanmakuItem = {
  id: string
  videoId: string
  time: number
  text: string
  color: string
  fontSize: number
  speed: number
  mode: DanmakuMode
  createdAt: number
}

type ActiveDanmaku = DanmakuItem & {
  x: number
  y: number
  width: number
  bornAt: number
  lane: number
}

/** B 站常用黑体栈：SimHei / 微软雅黑加粗，笔画更「弹幕」 */
const DANMAKU_FONT =
  'bold 1px SimHei, "Microsoft YaHei", "微软雅黑", "PingFang SC", "Noto Sans SC", sans-serif'

const MODE_OPTIONS: { id: DanmakuMode; label: string }[] = [
  { id: 'scroll', label: '滚动' },
  { id: 'top', label: '顶部' },
  { id: 'bottom', label: '底部' },
]

/** B 站常见弹幕色：白 / 黄 / 蓝 / 粉 / 绿 / 橙 / 红 / 青 */
const COLOR_PRESETS = [
  '#FFFFFF',
  '#FFFF00',
  '#66CCFF',
  '#FF6699',
  '#7EFF7E',
  '#FF9900',
  '#FF4444',
  '#00FFFF',
]

/** 发弹幕表情面板 */
const DANMAKU_EMOJIS = [
  '😀',
  '😂',
  '🤣',
  '😍',
  '😎',
  '🤔',
  '😭',
  '🙌',
  '👏',
  '👍',
  '❤️',
  '🔥',
  '✨',
  '🌟',
  '💯',
  '💪',
  '🤖',
  '🏥',
  '🩺',
  '💚',
  '💙',
  '💊',
  '🔬',
  '📊',
  '🚀',
  '⚡',
  '🛡️',
  '📌',
  '🎉',
  '🌸',
  '👋',
  '🫡',
]

function danmakuFont(size: number) {
  return DANMAKU_FONT.replace('1px', `${size}px`)
}

function formatTime(sec: number) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

function measureText(ctx: CanvasRenderingContext2D, text: string, fontSize: number) {
  ctx.font = danmakuFont(fontSize)
  return ctx.measureText(text).width
}

/**
 * B 站弹幕字样：黑体加粗 + 四周细黑边 + 实心填色。
 * 不用彩色外发光 / 大描边，避免发糊、发胖。
 */
function drawDanmakuText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  color: string,
  fontSize: number,
) {
  ctx.save()
  ctx.font = danmakuFont(fontSize)
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.lineJoin = 'round'
  ctx.miterLimit = 2
  ctx.shadowBlur = 0
  ctx.shadowColor = 'transparent'

  // 四向微偏移描黑边（比粗 strokeText 更接近 B 站清晰度）
  const edge = Math.max(1.1, fontSize * 0.055)
  ctx.globalAlpha = 0.9
  ctx.fillStyle = '#000'
  ctx.fillText(text, x - edge, y)
  ctx.fillText(text, x + edge, y)
  ctx.fillText(text, x, y - edge)
  ctx.fillText(text, x, y + edge)

  // 再补一圈对角，深色画面上更利落
  const d = edge * 0.72
  ctx.globalAlpha = 0.75
  ctx.fillText(text, x - d, y - d)
  ctx.fillText(text, x + d, y - d)
  ctx.fillText(text, x - d, y + d)
  ctx.fillText(text, x + d, y + d)

  ctx.globalAlpha = 1
  ctx.fillStyle = color
  ctx.fillText(text, x, y)
  ctx.restore()
}

function pickScrollLane(
  active: ActiveDanmaku[],
  width: number,
  height: number,
  textWidth: number,
  fontSize: number,
) {
  const lineH = Math.max(28, Math.round(fontSize * 1.35))
  const topPad = 18
  const usable = Math.max(lineH, height * 0.72 - topPad)
  const lanes = Math.max(6, Math.floor(usable / lineH))
  for (let lane = 0; lane < lanes; lane++) {
    const busy = active.some((d) => {
      if (d.mode !== 'scroll' || d.lane !== lane) return false
      // 同轨右侧还没走出足够间距，就换下一轨（B 站防重叠思路）
      return d.x + d.width > width - textWidth * 0.35
    })
    if (!busy) return { lane, y: topPad + lane * lineH + fontSize * 0.55, lineH }
  }
  const lane = Math.floor(Math.random() * lanes)
  return { lane, y: topPad + lane * lineH + fontSize * 0.55, lineH }
}

/** 健康科普视频 + 弹幕（原「健康档案」入口） */
export default function RecordsPage({
  onGoConsult,
  onGoHall,
  onGoAgents,
  startAt,
}: {
  onGoConsult?: (prompt?: string) => void
  onGoHall?: (exhibitId?: string) => void
  onGoAgents?: () => void
  /** 从其他页跳入时定位到指定秒数（章节起点） */
  startAt?: number
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const standbyRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const wrapRef = useRef<HTMLDivElement | null>(null)

  const listRef = useRef<DanmakuItem[]>([])
  const activeRef = useRef<ActiveDanmaku[]>([])
  const firedRef = useRef<Set<string>>(new Set())
  const playingRef = useRef(false)
  const danmakuOnRef = useRef(true)
  const subtitleOnRef = useRef(true)
  const asrRef = useRef<YoudaoAsrSession | null>(null)
  const sceneIdxRef = useRef(0)
  const rafRef = useRef(0)
  const lastTsRef = useRef(0)
  const switchTokenRef = useRef(0)
  const switchingRef = useRef(false)
  const resolvedQualityRef = useRef<QualityId>(AUTO_QUALITY)

  const [items, setItems] = useState<DanmakuItem[]>([])
  const [playing, setPlaying] = useState(false)
  const [currentTime, setCurrentTime] = useState(0)
  const [duration, setDuration] = useState(0)
  const [text, setText] = useState('')
  const [color, setColor] = useState('#FFFFFF')
  const [fontSize, setFontSize] = useState(25)
  const [speed, setSpeed] = useState(1)
  const [mode, setMode] = useState<DanmakuMode>('scroll')
  const [danmakuOn, setDanmakuOn] = useState(true)
  const [subtitleOn, setSubtitleOn] = useState(true)
  const [subtitle, setSubtitle] = useState('')
  const [status, setStatus] = useState('正在加载')
  const [sending, setSending] = useState(false)
  const [flashSend, setFlashSend] = useState(false)
  const [emojiOpen, setEmojiOpen] = useState(false)
  const [paramsOpen, setParamsOpen] = useState(false)
  const [qualityChoice, setQualityChoice] = useState<QualityChoice>('auto')
  const [qualityOpen, setQualityOpen] = useState(false)
  const [qualitySwitching, setQualitySwitching] = useState(false)
  const [playRate, setPlayRate] = useState(1)
  const [rateOpen, setRateOpen] = useState(false)
  const [volume, setVolume] = useState(0.8)
  const [muted, setMuted] = useState(false)
  const [isFullscreen, setIsFullscreen] = useState(false)
  const [frontSlot, setFrontSlot] = useState<0 | 1>(0)
  const [initialQuiz] = useState(loadQuizProgress)
  const [sideTab, setSideTab] = useState<SideTab>(initialQuiz.sideTab)
  const [visitedChapters, setVisitedChapters] = useState<Set<number>>(loadVisitedChapters)
  const [quizIndex, setQuizIndex] = useState(initialQuiz.quizIndex)
  const [quizChoice, setQuizChoice] = useState<QuizOptionKey | null>(initialQuiz.quizChoice)
  const [quizResult, setQuizResult] = useState<{
    correct: boolean
    explanation: string
  } | null>(initialQuiz.quizResult)
  const [quizAnswers, setQuizAnswers] = useState<QuizAnswerRecord[]>(initialQuiz.answers)
  const [quizSummaryOpen, setQuizSummaryOpen] = useState(initialQuiz.summaryOpen)
  const emojiWrapRef = useRef<HTMLDivElement | null>(null)
  const paramsWrapRef = useRef<HTMLDivElement | null>(null)
  const qualityWrapRef = useRef<HTMLDivElement | null>(null)
  const rateWrapRef = useRef<HTMLDivElement | null>(null)
  const slot0Ref = useRef<HTMLVideoElement | null>(null)
  const slot1Ref = useRef<HTMLVideoElement | null>(null)
  const playRateRef = useRef(1)
  const volumeRef = useRef(0.8)
  const mutedRef = useRef(false)
  const volumeBeforeMuteRef = useRef(0.8)

  useEffect(() => {
    listRef.current = items
  }, [items])

  useEffect(() => {
    saveQuizProgress({
      sideTab,
      quizIndex,
      quizChoice,
      quizResult,
      answers: quizAnswers,
      summaryOpen: quizSummaryOpen,
    })
  }, [sideTab, quizIndex, quizChoice, quizResult, quizAnswers, quizSummaryOpen])

  useEffect(() => {
    videoRef.current = frontSlot === 0 ? slot0Ref.current : slot1Ref.current
    standbyRef.current = frontSlot === 0 ? slot1Ref.current : slot0Ref.current
  }, [frontSlot])

  useEffect(() => {
    const primary = slot0Ref.current
    if (primary && !primary.currentSrc) {
      primary.src = qualitySrc(AUTO_QUALITY)
      primary.load()
    }
    videoRef.current = slot0Ref.current
    standbyRef.current = slot1Ref.current

    // 预热其余档位，切换时几乎秒切
    const warmers = QUALITY_OPTIONS.filter((q) => q.id !== AUTO_QUALITY).map((q) => {
      const el = document.createElement('video')
      el.preload = 'auto'
      el.muted = true
      el.playsInline = true
      el.src = q.src
      el.load()
      return el
    })
    return () => {
      warmers.forEach((el) => {
        el.removeAttribute('src')
        el.load()
      })
    }
  }, [])

  useEffect(() => {
    playRateRef.current = playRate
    if (slot0Ref.current) slot0Ref.current.playbackRate = playRate
    if (slot1Ref.current) slot1Ref.current.playbackRate = playRate
  }, [playRate])

  useEffect(() => {
    volumeRef.current = volume
    mutedRef.current = muted
    // 有字幕 ASR 时音量走 GainNode，避免 video.muted 把识别音轨也掐掉
    setMediaPlaybackGain(slot0Ref.current, volume, muted)
    setMediaPlaybackGain(slot1Ref.current, volume, muted)
  }, [volume, muted])

  useEffect(() => {
    const syncFs = () => {
      const stage = wrapRef.current
      setIsFullscreen(Boolean(stage && document.fullscreenElement === stage))
    }
    document.addEventListener('fullscreenchange', syncFs)
    return () => document.removeEventListener('fullscreenchange', syncFs)
  }, [])

  useEffect(() => {
    if (!emojiOpen && !paramsOpen && !qualityOpen && !rateOpen && !quizSummaryOpen) return
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node
      if (emojiOpen && !emojiWrapRef.current?.contains(target)) setEmojiOpen(false)
      if (paramsOpen && !paramsWrapRef.current?.contains(target)) setParamsOpen(false)
      if (qualityOpen && !qualityWrapRef.current?.contains(target)) setQualityOpen(false)
      if (rateOpen && !rateWrapRef.current?.contains(target)) setRateOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setEmojiOpen(false)
        setParamsOpen(false)
        setQualityOpen(false)
        setRateOpen(false)
        setQuizSummaryOpen(false)
      }
    }
    document.addEventListener('pointerdown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [emojiOpen, paramsOpen, qualityOpen, rateOpen, quizSummaryOpen])

  useEffect(() => {
    playingRef.current = playing
  }, [playing])

  useEffect(() => {
    danmakuOnRef.current = danmakuOn
    if (!danmakuOn) activeRef.current = []
  }, [danmakuOn])

  const stopVideoAsr = () => {
    asrRef.current?.stop()
    asrRef.current = null
  }

  /** 后台有道识别（加分演示）；画面字幕用时间轴旁白，避免 ASR 空窗 */
  const startVideoAsr = async () => {
    const v = videoRef.current
    if (!v || !subtitleOnRef.current) return
    stopVideoAsr()
    try {
      asrRef.current = await startYoudaoAsrFromMedia(v, {
        onText: () => {
          // 识别结果不覆盖旁白字幕；失败也不影响画面文案
        },
        onError: () => {
          asrRef.current = null
        },
        onEnded: () => {
          asrRef.current = null
        },
      })
      setMediaPlaybackGain(v, volumeRef.current, mutedRef.current)
    } catch {
      // 旁白字幕仍可用，不打断播放
    }
  }

  const resetLane = () => {
    firedRef.current.clear()
    activeRef.current = []
  }

  useEffect(() => {
    subtitleOnRef.current = subtitleOn
    const timer = window.setTimeout(() => {
      if (!subtitleOn) {
        stopVideoAsr()
        setSubtitle('')
      } else {
        setSubtitle(subtitleAt(videoRef.current?.currentTime ?? currentTime))
        if (playingRef.current && videoRef.current) void startVideoAsr()
      }
    }, 0)
    return () => window.clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- startVideoAsr closes over latest refs
  }, [subtitleOn])

  useEffect(() => {
    return () => {
      stopVideoAsr()
    }
  }, [])

  const activeChapter = sceneIndexAt(currentTime)
  const currentChapter = CHAPTERS[activeChapter] ?? CHAPTERS[0]!
  const visitedCount = visitedChapters.size
  const progressPct = Math.round((visitedCount / CHAPTERS.length) * 100)

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setVisitedChapters((prev) => {
        if (prev.has(activeChapter)) return prev
        const next = new Set(prev)
        next.add(activeChapter)
        saveVisitedChapters(next)
        return next
      })
    }, 0)
    return () => window.clearTimeout(timer)
  }, [activeChapter])

  const currentQuiz: QuizQuestion | null = VIDEO_QUIZ[quizIndex] ?? null
  const quizChapter = currentQuiz
    ? (CHAPTERS[currentQuiz.chapterIndex] ?? CHAPTERS[0]!)
    : currentChapter
  const isLastQuiz = quizIndex >= VIDEO_QUIZ.length - 1
  const quizFinished = quizAnswers.length >= VIDEO_QUIZ.length
  const correctCount = quizAnswers.filter((a) => a.correct).length
  const wrongAnswers = quizAnswers.filter((a) => !a.correct)
  const weakTopics = summarizeWrongTopics(quizAnswers)
  const chapterJumpInfo = CHAPTERS.map((ch) => ({
    start: ch.start,
    title: ch.title,
    hall: ch.hall,
  }))
  const weekPlan: PlanDay[] = quizFinished ? buildSevenDayPlan(quizAnswers, chapterJumpInfo) : []
  const correctPct =
    VIDEO_QUIZ.length > 0 ? Math.round((correctCount / VIDEO_QUIZ.length) * 100) : 0
  /** 扇形：正确占比对应的圆锥渐变角度 */
  const donutCorrectDeg = (correctCount / Math.max(VIDEO_QUIZ.length, 1)) * 360

  const resetQuizRound = () => {
    setQuizChoice(null)
    setQuizResult(null)
  }

  const restartQuiz = () => {
    setQuizIndex(0)
    setQuizAnswers([])
    setQuizSummaryOpen(false)
    resetQuizRound()
    setSideTab('quiz')
  }

  const submitQuiz = () => {
    if (!currentQuiz || !quizChoice || quizResult) return
    const graded = gradeQuiz(currentQuiz, quizChoice)
    setQuizResult(graded)
    setQuizAnswers((prev) => {
      const next = prev.filter((a) => a.questionId !== currentQuiz.id)
      next.push({
        questionId: currentQuiz.id,
        choice: quizChoice,
        correct: graded.correct,
      })
      return next
    })
  }

  const goNextQuiz = () => {
    if (VIDEO_QUIZ.length === 0) return
    if (isLastQuiz) {
      setQuizSummaryOpen(true)
      return
    }
    setQuizIndex((i) => i + 1)
    resetQuizRound()
  }

  const syncSubtitle = (time: number) => {
    if (!subtitleOnRef.current) {
      setSubtitle('')
      return
    }
    setSubtitle(subtitleAt(time))
  }

  const jumpToTime = async (sec: number) => {
    const v = videoRef.current
    if (!v) return
    v.currentTime = sec
    setCurrentTime(sec)
    resetLane()
    syncSubtitle(sec)
    sceneIdxRef.current = sceneIndexAt(sec)
    if (v.paused) {
      try {
        await v.play()
      } catch {
        // 用户手势外播放失败时忽略
      }
    }
  }

  const runPlanDay = (day: PlanDay) => {
    setQuizSummaryOpen(false)
    if (day.action === 'video' && day.videoStart != null) {
      setSideTab('chapters')
      void jumpToTime(day.videoStart)
      return
    }
    if (day.action === 'hall') {
      onGoHall?.(day.hallId)
      return
    }
    if (day.action === 'consult') {
      onGoConsult?.(day.consultPrompt)
      return
    }
    if (day.action === 'quiz') {
      setSideTab('quiz')
      resetQuizRound()
    }
  }

  useEffect(() => {
    if (startAt == null || !Number.isFinite(startAt) || startAt < 0) return
    const primary = slot0Ref.current
    if (!primary) return

    const seek = () => {
      void jumpToTime(startAt)
      setStatus(`已定位 ${formatTime(startAt)}`)
    }

    if (primary.readyState >= 1) seek()
    else primary.addEventListener('loadedmetadata', seek, { once: true })
    // 仅在进入页面时按 startAt 定位一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startAt])

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const res = await fetch(`/api/danmaku?videoId=${encodeURIComponent(VIDEO_ID)}`)
        const data = (await res.json()) as { items?: DanmakuItem[]; error?: string }
        if (!res.ok) throw new Error(data.error || `加载失败 ${res.status}`)
        if (cancelled) return
        setItems(Array.isArray(data.items) ? data.items : [])
        setStatus('互动已就绪')
      } catch (error) {
        if (!cancelled) setStatus(error instanceof Error ? error.message : '互动加载失败')
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  const spawnDue = (t: number, width: number, height: number, ctx: CanvasRenderingContext2D) => {
    if (!danmakuOnRef.current) return
    for (const item of listRef.current) {
      if (item.time > t) continue
      if (firedRef.current.has(item.id)) continue
      const age = t - item.time
      // 滚动弹幕按屏宽估算可见时长，seek 后只补仍在屏上的
      const visibleFor = item.mode === 'scroll' ? Math.min(12, 7.5 / item.speed) : 4.2
      if (age > visibleFor) continue

      firedRef.current.add(item.id)
      const size = item.fontSize || 25
      const w = measureText(ctx, item.text, size)

      let y = 36
      let lane = 0
      if (item.mode === 'scroll') {
        const picked = pickScrollLane(activeRef.current, width, height, w, size)
        y = picked.y
        lane = picked.lane
      } else if (item.mode === 'top') {
        const tops = activeRef.current.filter((d) => d.mode === 'top')
        lane = tops.length % 4
        y = 28 + lane * Math.max(30, size * 1.25)
      } else {
        const bots = activeRef.current.filter((d) => d.mode === 'bottom')
        lane = bots.length % 3
        y = height - 36 - lane * Math.max(30, size * 1.25)
      }

      // B 站感：整段穿越时间约 7~8 秒，按 age 补当前位置
      const travelPerSec = ((width + w + 40) / 7.6) * item.speed
      let x = item.mode === 'scroll' ? width + 12 : (width - w) / 2
      if (item.mode === 'scroll' && age > 0) x -= travelPerSec * age

      activeRef.current.push({
        ...item,
        fontSize: size,
        x,
        y,
        width: w,
        bornAt: item.time,
        lane,
      })
    }
  }

  useEffect(() => {
    const canvas = canvasRef.current
    const video = videoRef.current
    if (!canvas || !video) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const resize = () => {
      const wrap = wrapRef.current
      if (!wrap) return
      const rect = wrap.getBoundingClientRect()
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.max(1, Math.floor(rect.width * dpr))
      canvas.height = Math.max(1, Math.floor(rect.height * dpr))
      canvas.style.width = `${rect.width}px`
      canvas.style.height = `${rect.height}px`
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    const ro = new ResizeObserver(resize)
    if (wrapRef.current) ro.observe(wrapRef.current)

    const draw = (ts: number) => {
      rafRef.current = requestAnimationFrame(draw)
      const cssW = canvas.clientWidth
      const cssH = canvas.clientHeight
      ctx.clearRect(0, 0, cssW, cssH)
      if (!danmakuOnRef.current) return

      const t = video.currentTime
      spawnDue(t, cssW, cssH, ctx)

      const last = lastTsRef.current || ts
      const dt = Math.min(0.05, (ts - last) / 1000)
      lastTsRef.current = ts
      const moving = playingRef.current && !video.paused && !video.ended

      const next: ActiveDanmaku[] = []
      for (const d of activeRef.current) {
        if (moving && d.mode === 'scroll') {
          const travelPerSec = ((cssW + d.width + 40) / 7.6) * d.speed
          d.x -= travelPerSec * dt
        }
        drawDanmakuText(ctx, d.text, d.x, d.y, d.color, d.fontSize)

        const keep = d.mode === 'scroll' ? d.x + d.width > -24 : t - d.bornAt < 4.2
        if (keep) next.push(d)
      }
      activeRef.current = next
    }

    rafRef.current = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(rafRef.current)
      ro.disconnect()
    }
  }, [])

  const onPlay = (event: { currentTarget: HTMLVideoElement }) => {
    if (event.currentTarget !== videoRef.current && !switchingRef.current) return
    if (switchingRef.current && event.currentTarget !== standbyRef.current) return
    setPlaying(true)
    sceneIdxRef.current = sceneIndexAt(event.currentTarget.currentTime)
    syncSubtitle(event.currentTarget.currentTime)
    if (!switchingRef.current) {
      setStatus(subtitleOnRef.current ? '播放中 · 字幕已开' : '播放中')
      void startVideoAsr()
    }
  }
  const onPause = (event: { currentTarget: HTMLVideoElement }) => {
    if (switchingRef.current) return
    if (event.currentTarget !== videoRef.current) return
    setPlaying(false)
    stopVideoAsr()
    setStatus('已暂停')
  }
  const onEnded = (event: { currentTarget: HTMLVideoElement }) => {
    if (event.currentTarget !== videoRef.current) return
    const v = videoRef.current
    stopVideoAsr()
    if (v) {
      v.pause()
      v.currentTime = 0
    }
    setPlaying(false)
    setCurrentTime(0)
    syncSubtitle(0)
    sceneIdxRef.current = 0
    resetLane()
    setStatus('播放结束')
  }
  const onTimeUpdate = (event: { currentTarget: HTMLVideoElement }) => {
    if (event.currentTarget !== videoRef.current) return
    const v = event.currentTarget
    setCurrentTime(v.currentTime)
    sceneIdxRef.current = sceneIndexAt(v.currentTime)
    syncSubtitle(v.currentTime)
  }
  const onLoaded = (event: { currentTarget: HTMLVideoElement }) => {
    if (event.currentTarget !== videoRef.current) return
    setDuration(event.currentTarget.duration || 0)
    syncSubtitle(event.currentTarget.currentTime || 0)
  }
  const onSeeked = (event: { currentTarget: HTMLVideoElement }) => {
    if (switchingRef.current) return
    if (event.currentTarget !== videoRef.current) return
    resetLane()
    const t = videoRef.current?.currentTime ?? 0
    sceneIdxRef.current = sceneIndexAt(t)
    syncSubtitle(t)
    setStatus(`已定位 ${formatTime(t)}`)
  }

  const togglePlay = async () => {
    const v = videoRef.current
    if (!v || qualitySwitching) return
    if (v.paused) await v.play()
    else v.pause()
  }

  const toggleFullscreen = async () => {
    const stage = wrapRef.current
    if (!stage) return
    try {
      if (document.fullscreenElement === stage) {
        await document.exitFullscreen()
      } else {
        await stage.requestFullscreen()
      }
    } catch {
      setStatus('全屏切换失败（浏览器可能已拦截）')
    }
  }

  const applyVolumeToVideos = (nextVolume: number, nextMuted: boolean) => {
    const vol = Math.min(1, Math.max(0, nextVolume))
    setMediaPlaybackGain(slot0Ref.current, vol, nextMuted)
    setMediaPlaybackGain(slot1Ref.current, vol, nextMuted)
  }

  const toggleMute = () => {
    if (muted || volume <= 0) {
      const restore = volumeBeforeMuteRef.current > 0 ? volumeBeforeMuteRef.current : 0.8
      volumeRef.current = restore
      mutedRef.current = false
      setMuted(false)
      setVolume(restore)
      applyVolumeToVideos(restore, false)
      setStatus(`音量 · ${Math.round(restore * 100)}%`)
    } else {
      volumeBeforeMuteRef.current = volume
      mutedRef.current = true
      setMuted(true)
      applyVolumeToVideos(volume, true)
      setStatus('已静音')
    }
  }

  const onVolumeChange = (next: number) => {
    const v = Math.min(1, Math.max(0, next))
    const nextMuted = v <= 0
    if (v > 0) volumeBeforeMuteRef.current = v
    volumeRef.current = v
    mutedRef.current = nextMuted
    setVolume(v)
    setMuted(nextMuted)
    applyVolumeToVideos(v, nextMuted)
  }

  const onSeek = (value: number) => {
    const v = videoRef.current
    if (!v || qualitySwitching) return
    v.currentTime = value
    setCurrentTime(value)
  }

  const switchQuality = async (choice: QualityChoice) => {
    const nextResolved = resolveQuality(choice)
    setQualityChoice(choice)
    setQualityOpen(false)

    if (nextResolved === resolvedQualityRef.current) {
      setStatus(
        choice === 'auto'
          ? `自动 · ${QUALITY_OPTIONS.find((q) => q.id === nextResolved)?.label}`
          : `清晰度 · ${QUALITY_OPTIONS.find((q) => q.id === nextResolved)?.label}`,
      )
      return
    }

    const active = videoRef.current
    const standby = standbyRef.current
    if (!active || !standby) return

    const token = ++switchTokenRef.current
    const resume = !active.paused
    const t = active.currentTime
    const nextSrc = qualitySrc(nextResolved)

    switchingRef.current = true
    setQualitySwitching(true)
    setStatus('正在切换清晰度…')
    stopVideoAsr()

    try {
      standby.pause()
      standby.src = nextSrc
      standby.load()
      await waitVideoEvent(standby, 'loadeddata')
      if (token !== switchTokenRef.current) return

      standby.currentTime = t
      if (standby.seeking) await waitVideoEvent(standby, 'seeked')
      if (standby.readyState < HTMLMediaElement.HAVE_FUTURE_DATA) {
        await waitVideoEvent(standby, 'canplay')
      }
      if (token !== switchTokenRef.current) return

      // 对齐到切换瞬间的进度，减少跳变
      const liveT = active.currentTime
      if (Math.abs(standby.currentTime - liveT) > 0.12) {
        standby.currentTime = liveT
        if (standby.seeking) await waitVideoEvent(standby, 'seeked')
      }
      if (token !== switchTokenRef.current) return

      standby.playbackRate = playRateRef.current
      setMediaPlaybackGain(standby, volumeRef.current, mutedRef.current)
      if (resume) {
        try {
          await standby.play()
        } catch {
          // 自动播放被拒时仍完成换源
        }
      }

      active.pause()
      resolvedQualityRef.current = nextResolved
      videoRef.current = standby
      standbyRef.current = active
      setFrontSlot((s) => (s === 0 ? 1 : 0))
      setCurrentTime(standby.currentTime)
      setDuration(standby.duration || duration)
      setStatus(
        choice === 'auto'
          ? `已切换 · 自动（${QUALITY_OPTIONS.find((q) => q.id === nextResolved)?.label}）`
          : `已切换 · ${QUALITY_OPTIONS.find((q) => q.id === nextResolved)?.label}`,
      )

      // 旧层卸源，省内存；下一档切换再用
      window.setTimeout(() => {
        if (token !== switchTokenRef.current) return
        active.removeAttribute('src')
        active.load()
      }, 120)

      if (resume && subtitleOnRef.current) {
        window.setTimeout(() => {
          if (token === switchTokenRef.current) void startVideoAsr()
        }, 80)
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '清晰度切换失败')
    } finally {
      if (token === switchTokenRef.current) {
        switchingRef.current = false
        setQualitySwitching(false)
      }
    }
  }

  const sendDanmaku = async (event: FormEvent) => {
    event.preventDefault()
    const content = text.trim()
    if (!content || sending) return
    const v = videoRef.current
    setSending(true)
    setEmojiOpen(false)
    try {
      const res = await fetch('/api/danmaku', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          videoId: VIDEO_ID,
          time: v?.currentTime ?? 0,
          text: content,
          color,
          fontSize,
          speed,
          mode,
        }),
      })
      const data = (await res.json()) as DanmakuItem & { error?: string }
      if (!res.ok) throw new Error(data.error || `发送失败 ${res.status}`)
      setItems((prev) => [...prev, data].sort((a, b) => a.time - b.time))
      setText('')
      setFlashSend(true)
      window.setTimeout(() => setFlashSend(false), 520)
      setStatus(data.text !== content ? '已发送（不当内容已屏蔽）' : '已发送')
      if (!danmakuOn) {
        setDanmakuOn(true)
        setStatus('弹幕已开启')
      }
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '发送失败')
    } finally {
      setSending(false)
    }
  }

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0
  const resolvedQuality = resolveQuality(qualityChoice)
  const qualityBtnLabel =
    qualityChoice === 'auto'
      ? '自动'
      : (QUALITY_OPTIONS.find((q) => q.id === qualityChoice)?.shortLabel ?? '清晰度')
  const volumePct = Math.round((muted ? 0 : volume) * 100)
  const isSilent = muted || volume <= 0

  return (
    <section className="records-page video-danmaku-page" aria-label="科普视频">
      <div className="vd-shell">
        <header className="vd-hero">
          <div className="vd-hero-copy">
            <p className="vd-kicker">Vita · 科普视频</p>
            <h1>认识医疗智能体</h1>
            <p className="vd-hero-lead">
              看懂边界与就医分层，随后可直接进入问诊、智能体或 3D 展厅。
            </p>
            <ul className="vd-tags" aria-label="专题标签">
              {TOPIC_TAGS.map((tag) => (
                <li key={tag}>{tag}</li>
              ))}
            </ul>
          </div>
          <div className="vd-hero-aside">
            <div
              className="vd-hero-progress"
              aria-label={`学习进度 ${visitedCount}/${CHAPTERS.length} 章`}
            >
              <div
                className="vd-ring"
                style={{ ['--pct' as string]: `${progressPct}%` }}
                role="img"
                aria-hidden="true"
              >
                <span className="vd-ring-value">
                  {visitedCount}
                  <small>/{CHAPTERS.length}</small>
                </span>
              </div>
              <div className="vd-ring-meta">
                <b>已看 {visitedCount} 章</b>
                <em>{currentChapter.title}</em>
              </div>
            </div>
            {onGoConsult ? (
              <button
                type="button"
                className="vd-hero-btn is-primary"
                onClick={() => onGoConsult(currentChapter.askPrompt)}
              >
                带着本章去问诊
              </button>
            ) : null}
          </div>
          <p className="vd-status-sr" role="status" aria-live="polite">
            {status}
          </p>
        </header>

        <div className="vd-body">
          <div className="vd-player-col">
            <div
              className={`vd-stage${playing ? ' is-playing' : ''}${qualitySwitching ? ' is-switching' : ''}`}
              ref={wrapRef}
            >
              <video
                ref={slot0Ref}
                className={`vd-video${frontSlot === 0 ? ' is-front' : ' is-back'}`}
                playsInline
                preload="auto"
                crossOrigin="anonymous"
                onPlay={onPlay}
                onPause={onPause}
                onEnded={onEnded}
                onTimeUpdate={onTimeUpdate}
                onLoadedMetadata={onLoaded}
                onSeeked={onSeeked}
                onClick={() => void togglePlay()}
              />
              <video
                ref={slot1Ref}
                className={`vd-video${frontSlot === 1 ? ' is-front' : ' is-back'}`}
                playsInline
                preload="auto"
                crossOrigin="anonymous"
                onPlay={onPlay}
                onPause={onPause}
                onEnded={onEnded}
                onTimeUpdate={onTimeUpdate}
                onLoadedMetadata={onLoaded}
                onSeeked={onSeeked}
                onClick={() => void togglePlay()}
              />
              <canvas ref={canvasRef} className="vd-canvas" aria-hidden="true" />
              {subtitleOn && subtitle ? (
                <div className="vd-subtitle" aria-live="polite">
                  {subtitle}
                </div>
              ) : null}
              {qualitySwitching ? (
                <div className="vd-quality-loading" aria-live="polite">
                  切换清晰度中
                </div>
              ) : null}

              <div className="vd-ctrl">
                <label className="vd-seek-wrap" title="进度">
                  <span className="vd-seek-track">
                    <span className="vd-seek-played" style={{ width: `${progress}%` }} />
                  </span>
                  <input
                    className="vd-seek"
                    type="range"
                    min={0}
                    max={duration || 0}
                    step={0.05}
                    value={Math.min(currentTime, duration || 0)}
                    onChange={(e) => onSeek(Number(e.target.value))}
                    aria-label="进度"
                  />
                </label>
                <div className="vd-ctrl-row">
                  <div className="vd-ctrl-left">
                    <button
                      type="button"
                      className="vd-ctrl-btn vd-play"
                      onClick={() => void togglePlay()}
                      aria-label={playing ? '暂停' : '播放'}
                    >
                      {playing ? '❚❚' : '▶'}
                    </button>
                    <span className="vd-time">
                      {formatTime(currentTime)} / {formatTime(duration)}
                    </span>
                    <div className="vd-volume" title={`音量 ${volumePct}%`}>
                      <button
                        type="button"
                        className={`vd-ctrl-btn vd-vol-btn${isSilent ? ' is-muted' : ''}`}
                        onClick={toggleMute}
                        title={isSilent ? '取消静音' : '静音'}
                        aria-label={isSilent ? '取消静音' : '静音'}
                      >
                        {isSilent ? (
                          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                            <path
                              fill="currentColor"
                              d="M16.5 12a4.5 4.5 0 0 0-2.25-3.9l1.05-1.2A6 6 0 0 1 18.5 12a6 6 0 0 1-1.35 3.75l-1.1-1.15A4.5 4.5 0 0 0 16.5 12zM4.27 3 3 4.27 7.73 9H3v6h4l5 5v-6.73l4.25 4.25c-.67.52-1.42.93-2.25 1.18v1.55a8 8 0 0 0 3.45-1.8L19.73 21 21 19.73 4.27 3zM12 4 9.91 6.09 12 8.18V4z"
                            />
                          </svg>
                        ) : volumePct < 45 ? (
                          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                            <path
                              fill="currentColor"
                              d="M7 9v6h4l5 5V4l-5 5H7zm9.5 3a4.5 4.5 0 0 0-2.25-3.9v7.8A4.5 4.5 0 0 0 16.5 12z"
                            />
                          </svg>
                        ) : (
                          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                            <path
                              fill="currentColor"
                              d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14.25 8.1v7.8A4.5 4.5 0 0 0 16.5 12zM14.25 3.73v2.06A7 7 0 0 1 19.5 12a7 7 0 0 1-5.25 6.21v2.06A9 9 0 0 0 21.5 12a9 9 0 0 0-7.25-8.27z"
                            />
                          </svg>
                        )}
                      </button>
                      <label className="vd-vol-slider">
                        <span className="vd-vol-track">
                          <span className="vd-vol-fill" style={{ width: `${volumePct}%` }} />
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          value={muted ? 0 : volume}
                          onChange={(e) => onVolumeChange(Number(e.target.value))}
                          aria-label="音量"
                        />
                      </label>
                    </div>
                  </div>
                  <div className="vd-ctrl-right">
                    <div className="vd-quality-wrap" ref={qualityWrapRef}>
                      <button
                        type="button"
                        className={`vd-ctrl-text${qualityOpen ? ' is-on' : ''}`}
                        onClick={() => {
                          setQualityOpen((v) => !v)
                          setRateOpen(false)
                          setParamsOpen(false)
                          setEmojiOpen(false)
                        }}
                        aria-expanded={qualityOpen}
                        aria-haspopup="listbox"
                        disabled={qualitySwitching}
                      >
                        {qualityBtnLabel}
                      </button>
                      {qualityOpen ? (
                        <ul className="vd-quality-menu" role="listbox" aria-label="清晰度">
                          <li>
                            <button
                              type="button"
                              className={qualityChoice === 'auto' ? 'is-active' : undefined}
                              role="option"
                              aria-selected={qualityChoice === 'auto'}
                              onClick={() => void switchQuality('auto')}
                            >
                              <span>
                                自动（{QUALITY_OPTIONS.find((q) => q.id === AUTO_QUALITY)?.label}）
                              </span>
                            </button>
                          </li>
                          {QUALITY_OPTIONS.map((opt) => (
                            <li key={opt.id}>
                              <button
                                type="button"
                                className={
                                  qualityChoice !== 'auto' && resolvedQuality === opt.id
                                    ? 'is-active'
                                    : undefined
                                }
                                role="option"
                                aria-selected={
                                  qualityChoice !== 'auto' && resolvedQuality === opt.id
                                }
                                onClick={() => void switchQuality(opt.id)}
                              >
                                <span>{opt.label}</span>
                                {opt.badge ? <em className="vd-vip-badge">{opt.badge}</em> : null}
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                    <div className="vd-quality-wrap" ref={rateWrapRef}>
                      <button
                        type="button"
                        className={`vd-ctrl-text${rateOpen || playRate !== 1 ? ' is-on' : ''}`}
                        onClick={() => {
                          setRateOpen((v) => !v)
                          setQualityOpen(false)
                          setParamsOpen(false)
                          setEmojiOpen(false)
                        }}
                        aria-expanded={rateOpen}
                        aria-haspopup="listbox"
                      >
                        {playRate === 1 ? '倍速' : `${playRate}x`}
                      </button>
                      {rateOpen ? (
                        <ul className="vd-quality-menu" role="listbox" aria-label="倍速">
                          {PLAYBACK_RATES.map((rate) => (
                            <li key={rate}>
                              <button
                                type="button"
                                className={playRate === rate ? 'is-active' : undefined}
                                role="option"
                                aria-selected={playRate === rate}
                                onClick={() => {
                                  setPlayRate(rate)
                                  setRateOpen(false)
                                  setStatus(`倍速 · ${rate === 1.25 ? '1.25' : rate.toFixed(1)}x`)
                                }}
                              >
                                <span>{rate === 1.25 ? '1.25x' : `${rate.toFixed(1)}x`}</span>
                              </button>
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      className={`vd-ctrl-text${subtitleOn ? ' is-on' : ''}`}
                      onClick={() => setSubtitleOn((v) => !v)}
                      title={subtitleOn ? '关闭语音字幕' : '打开语音字幕'}
                    >
                      字幕
                    </button>
                    <button
                      type="button"
                      className={`vd-ctrl-btn vd-fs-btn${isFullscreen ? ' is-on' : ''}`}
                      onClick={() => void toggleFullscreen()}
                      title={isFullscreen ? '退出全屏' : '全屏'}
                      aria-label={isFullscreen ? '退出全屏' : '全屏'}
                    >
                      {isFullscreen ? (
                        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                          <path
                            fill="currentColor"
                            d="M5 16h3v3h2v-5H5v2zm3-8H5v2h5V5H8v3zm6 11h2v-3h3v-2h-5v5zm2-11V5h-2v5h5V8h-3z"
                          />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
                          <path
                            fill="currentColor"
                            d="M7 14H5v5h5v-2H7v-3zm12 5h-5v-2h3v-3h2v5zM7 5v3h3V5H5v5h2V7zm12 3V5h-5v2h3v3h2V8z"
                          />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <form
              className={`vd-danmaku-bar${flashSend ? ' is-flash' : ''}`}
              onSubmit={(e) => void sendDanmaku(e)}
            >
              <span className="vd-watching">{items.length}条弹幕</span>
              <button
                type="button"
                className={`vd-bar-icon${danmakuOn ? ' is-on' : ''}`}
                onClick={() => setDanmakuOn((v) => !v)}
                title={danmakuOn ? '关闭弹幕' : '打开弹幕'}
                aria-label={danmakuOn ? '关闭弹幕' : '打开弹幕'}
              >
                弹
              </button>
              <div className="vd-params-wrap" ref={paramsWrapRef}>
                <button
                  type="button"
                  className={`vd-bar-icon${paramsOpen ? ' is-on' : ''}`}
                  onClick={() => {
                    setParamsOpen((v) => !v)
                    setEmojiOpen(false)
                  }}
                  title="弹幕设置"
                  aria-expanded={paramsOpen}
                  aria-haspopup="dialog"
                >
                  ⚙
                </button>
                {paramsOpen ? (
                  <div className="vd-params-pop" role="dialog" aria-label="弹幕参数">
                    <div className="vd-param">
                      <span className="vd-param-label">颜色</span>
                      <div className="vd-swatches">
                        {COLOR_PRESETS.map((c) => (
                          <button
                            key={c}
                            type="button"
                            className={`vd-swatch${color.toLowerCase() === c.toLowerCase() ? ' is-active' : ''}`}
                            style={{ background: c }}
                            onClick={() => setColor(c)}
                            aria-label={`颜色 ${c}`}
                          />
                        ))}
                        <label className="vd-swatch vd-swatch-custom" title="自定义颜色">
                          <input
                            type="color"
                            value={color}
                            onChange={(e) => setColor(e.target.value)}
                          />
                        </label>
                      </div>
                    </div>
                    <label className="vd-param vd-param-range">
                      <span className="vd-param-label">
                        字号 <b>{fontSize}</b>
                      </span>
                      <input
                        type="range"
                        min={14}
                        max={36}
                        value={fontSize}
                        onChange={(e) => setFontSize(Number(e.target.value))}
                      />
                    </label>
                    <label className="vd-param vd-param-range">
                      <span className="vd-param-label">
                        速度 <b>{speed.toFixed(1)}</b>
                      </span>
                      <input
                        type="range"
                        min={0.4}
                        max={2.2}
                        step={0.1}
                        value={speed}
                        onChange={(e) => setSpeed(Number(e.target.value))}
                      />
                    </label>
                    <div className="vd-param">
                      <span className="vd-param-label">位置</span>
                      <div className="vd-mode-pills" role="group" aria-label="弹幕位置">
                        {MODE_OPTIONS.map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            className={`vd-mode${mode === opt.id ? ' is-active' : ''}`}
                            onClick={() => setMode(opt.id)}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
              <div className="vd-input-shell" style={{ ['--dm-color' as string]: color }}>
                <div className="vd-emoji-wrap" ref={emojiWrapRef}>
                  <button
                    type="button"
                    className={`vd-emoji-btn${emojiOpen ? ' is-open' : ''}`}
                    aria-label="选择表情"
                    aria-expanded={emojiOpen}
                    aria-haspopup="dialog"
                    title="表情"
                    onClick={() => {
                      setEmojiOpen((v) => !v)
                      setParamsOpen(false)
                    }}
                  >
                    😊
                  </button>
                  {emojiOpen ? (
                    <div className="vd-emoji-pop" role="dialog" aria-label="表情面板">
                      <p className="vd-emoji-pop-title">选择表情</p>
                      <div className="vd-emoji-grid">
                        {DANMAKU_EMOJIS.map((emoji) => (
                          <button
                            key={emoji}
                            type="button"
                            className="vd-emoji-chip"
                            title={`插入 ${emoji}`}
                            onClick={() => {
                              setText((prev) =>
                                prev.length + emoji.length <= 40 ? prev + emoji : prev,
                              )
                              setEmojiOpen(false)
                            }}
                          >
                            {emoji}
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>
                <input
                  className="vd-input"
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={danmakuOn ? '发一条弹幕吧～' : '已关闭弹幕'}
                  maxLength={40}
                  disabled={!danmakuOn}
                />
                <span className="vd-char">{text.length}/40</span>
              </div>
              <button
                type="submit"
                className="vd-send"
                disabled={sending || !text.trim() || !danmakuOn}
              >
                {sending ? '发送中' : '发送'}
              </button>
            </form>

            <section className="vd-loop" aria-label="功能闭环">
              <div className="vd-loop-now">
                <span className="vd-loop-label">当前</span>
                <strong>{currentChapter.title}</strong>
                <span className="vd-loop-summary">{currentChapter.summary}</span>
              </div>
              <div className="vd-loop-links">
                <button
                  type="button"
                  className="vd-loop-link is-next"
                  onClick={() => {
                    const next = CHAPTERS[activeChapter + 1]
                    void jumpToTime(next ? next.start : 0)
                  }}
                >
                  {activeChapter < CHAPTERS.length - 1 ? '下一章' : '回开场'}
                </button>
              </div>
            </section>
          </div>

          <aside className="vd-side" aria-label="章节、提问与健康小测">
            <div className="vd-side-inner">
              <div className="vd-side-tabs" role="tablist" aria-label="侧栏切换">
                {SIDE_TABS.map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    role="tab"
                    aria-selected={sideTab === tab.id}
                    className={`vd-side-tab${sideTab === tab.id ? ' is-active' : ''}`}
                    onClick={() => setSideTab(tab.id)}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {sideTab === 'chapters' ? (
                <div className="vd-side-scroll">
                  <ol className="vd-chapters">
                    {CHAPTERS.map((ch, index) => (
                      <li key={ch.start}>
                        <button
                          type="button"
                          className={`vd-chapter${activeChapter === index ? ' is-active' : ''}${
                            activeChapter === index && playing ? ' is-playing' : ''
                          }${visitedChapters.has(index) ? ' is-visited' : ''}`}
                          onClick={() => void jumpToTime(ch.start)}
                        >
                          <span className="vd-chapter-thumb" aria-hidden="true">
                            <img src={ch.thumb} alt="" loading="lazy" />
                            <em>{formatTime(ch.start)}</em>
                          </span>
                          <span className="vd-chapter-body">
                            <b>{ch.title}</b>
                            <small>{ch.tip}</small>
                          </span>
                          {activeChapter === index && playing ? (
                            <span
                              className="vd-chapter-eq"
                              aria-label="正在播放"
                              aria-hidden="true"
                            >
                              <i />
                              <i />
                              <i />
                            </span>
                          ) : null}
                        </button>
                      </li>
                    ))}
                  </ol>

                  <div className="vd-next">
                    <p className="vd-next-kicker">看完本章 · 闭环下一步</p>
                    <h3>{currentChapter.title}</h3>
                    <p className="vd-next-summary">{currentChapter.summary}</p>
                    <div className="vd-next-actions">
                      {onGoConsult ? (
                        <button
                          type="button"
                          className="vd-next-btn is-primary"
                          onClick={() => onGoConsult(currentChapter.askPrompt)}
                        >
                          <b>数字人问诊</b>
                          <small>带入本章问题开聊</small>
                        </button>
                      ) : null}
                      {onGoHall ? (
                        <button
                          type="button"
                          className="vd-next-btn"
                          onClick={() => onGoHall(currentChapter.hall?.id)}
                        >
                          <b>
                            {currentChapter.hall
                              ? `展厅 · ${currentChapter.hall.name}`
                              : '3D 医疗展厅'}
                          </b>
                          <small>{currentChapter.hall ? '跳转并聚焦该设备' : '参观病房设备'}</small>
                        </button>
                      ) : null}
                      {onGoAgents ? (
                        <button type="button" className="vd-next-btn" onClick={onGoAgents}>
                          <b>
                            {currentChapter.agent
                              ? `智能体 · ${currentChapter.agent.name}`
                              : '我的智能体'}
                          </b>
                          <small>{currentChapter.agent?.role ?? '小维 / 小安 / 小宁'}</small>
                        </button>
                      ) : null}
                    </div>
                  </div>
                </div>
              ) : sideTab === 'ask' ? (
                <div className="vd-side-scroll">
                  <div className="vd-side-panel">
                    <h2>直接去问诊</h2>
                    <p className="vd-side-lead">点一条问题，跳转数字人并自动填入输入框。</p>
                    <ul className="vd-ask-list">
                      {FAQ_ASKS.map((item) => (
                        <li key={item.q}>
                          <button
                            type="button"
                            disabled={!onGoConsult}
                            onClick={() => onGoConsult?.(item.prompt)}
                          >
                            {item.q}
                          </button>
                        </li>
                      ))}
                    </ul>
                    {onGoConsult ? (
                      <button
                        type="button"
                        className="vd-next-btn is-primary"
                        onClick={() => onGoConsult(currentChapter.askPrompt)}
                      >
                        <b>用当前章节提问</b>
                        <small>{currentChapter.title}</small>
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : (
                <div className="vd-side-scroll">
                  <div className="vd-side-panel vd-quiz">
                    <h2>健康小测</h2>
                    <p className="vd-side-lead">
                      共 {VIDEO_QUIZ.length} 题，做完后出具成绩扇形图、错题分析与 7 天巩固计划。
                    </p>

                    {quizFinished ? (
                      <div className="vd-next-actions">
                        <button
                          type="button"
                          className="vd-next-btn is-primary"
                          onClick={() => setQuizSummaryOpen(true)}
                        >
                          <b>查看上次小结</b>
                          <small>
                            {correctCount}/{VIDEO_QUIZ.length} 正确 · {correctPct}%
                          </small>
                        </button>
                        <button type="button" className="vd-next-btn" onClick={restartQuiz}>
                          <b>再测一遍</b>
                          <small>清空进度重新开始</small>
                        </button>
                      </div>
                    ) : !currentQuiz ? (
                      <p className="vd-side-lead">暂无题目。</p>
                    ) : (
                      <>
                        <div className="vd-quiz-meta">
                          <span>
                            第 {quizIndex + 1} / {VIDEO_QUIZ.length} 题
                          </span>
                          <button
                            type="button"
                            className="vd-quiz-link"
                            onClick={() => void jumpToTime(quizChapter.start)}
                          >
                            相关章节 · {quizChapter.title}
                          </button>
                        </div>

                        <p className="vd-quiz-stem">{currentQuiz.stem}</p>

                        <ul className="vd-quiz-options" role="listbox" aria-label="选项">
                          {currentQuiz.options.map((opt) => {
                            const selected = quizChoice === opt.key
                            const revealed = Boolean(quizResult)
                            const isAnswer = opt.key === currentQuiz.answer
                            let stateClass = ''
                            if (revealed) {
                              if (isAnswer) stateClass = ' is-correct'
                              else if (selected) stateClass = ' is-wrong'
                            } else if (selected) {
                              stateClass = ' is-selected'
                            }
                            return (
                              <li key={opt.key}>
                                <button
                                  type="button"
                                  role="option"
                                  aria-selected={selected}
                                  className={`vd-quiz-option${stateClass}`}
                                  disabled={Boolean(quizResult)}
                                  onClick={() => setQuizChoice(opt.key)}
                                >
                                  <em>{opt.key}</em>
                                  <span>{opt.text}</span>
                                </button>
                              </li>
                            )
                          })}
                        </ul>

                        {!quizResult ? (
                          <button
                            type="button"
                            className="vd-next-btn is-primary"
                            disabled={!quizChoice}
                            onClick={submitQuiz}
                          >
                            <b>提交答案</b>
                            <small>对照题库判题</small>
                          </button>
                        ) : (
                          <div
                            className={`vd-quiz-result${quizResult.correct ? ' is-ok' : ' is-bad'}`}
                          >
                            <strong>{quizResult.correct ? '回答正确' : '再想一想'}</strong>
                            <p>{quizResult.explanation}</p>
                            {!quizResult.correct ? (
                              <p className="vd-quiz-answer">
                                正确答案：{currentQuiz.answer}{' '}
                                {
                                  currentQuiz.options.find((o) => o.key === currentQuiz.answer)
                                    ?.text
                                }
                              </p>
                            ) : null}
                          </div>
                        )}

                        {quizResult ? (
                          <div className="vd-next-actions">
                            <button type="button" className="vd-next-btn" onClick={goNextQuiz}>
                              <b>{isLastQuiz ? '查看成绩与计划' : '下一题'}</b>
                              <small>
                                {isLastQuiz
                                  ? '扇形统计 · 错题分析 · 7 天计划'
                                  : `还有 ${VIDEO_QUIZ.length - quizIndex - 1} 题`}
                              </small>
                            </button>
                            {onGoConsult ? (
                              <button
                                type="button"
                                className="vd-next-btn is-primary"
                                onClick={() => onGoConsult(currentQuiz.consultPrompt)}
                              >
                                <b>让小维再讲讲</b>
                                <small>跳转数字人问诊</small>
                              </button>
                            ) : null}
                            {onGoHall ? (
                              <button
                                type="button"
                                className="vd-next-btn"
                                onClick={() => onGoHall(quizChapter.hall?.id)}
                              >
                                <b>
                                  {quizChapter.hall
                                    ? `展厅 · ${quizChapter.hall.name}`
                                    : '去 3D 展厅看看'}
                                </b>
                                <small>{quizChapter.hall ? '聚焦相关器材' : '参观病房设备'}</small>
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>

      {quizSummaryOpen && quizFinished ? (
        <div
          className="vd-quiz-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="vd-quiz-summary-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setQuizSummaryOpen(false)
          }}
        >
          <div className="vd-quiz-modal-card">
            <header className="vd-quiz-modal-head">
              <div>
                <p className="vd-quiz-modal-kicker">健康小测 · 交卷小结</p>
                <h2 id="vd-quiz-summary-title">本次成绩与巩固计划</h2>
              </div>
              <button
                type="button"
                className="vd-quiz-modal-close"
                aria-label="关闭"
                onClick={() => setQuizSummaryOpen(false)}
              >
                ×
              </button>
            </header>

            <div className="vd-quiz-modal-body">
              <section className="vd-quiz-score" aria-label="成绩统计">
                <div
                  className="vd-quiz-donut"
                  style={{
                    background: `conic-gradient(#2f9e64 0deg ${donutCorrectDeg}deg, #e8b0b0 ${donutCorrectDeg}deg 360deg)`,
                  }}
                  role="img"
                  aria-label={`正确 ${correctCount} 题，错误 ${VIDEO_QUIZ.length - correctCount} 题，正确率 ${correctPct}%`}
                >
                  <div className="vd-quiz-donut-hole">
                    <strong>
                      {correctCount}/{VIDEO_QUIZ.length}
                    </strong>
                    <span>{correctPct}%</span>
                  </div>
                </div>
                <div className="vd-quiz-score-meta">
                  <p>
                    <i className="is-ok" /> 正确 {correctCount} 题
                  </p>
                  <p>
                    <i className="is-bad" /> 错误 {VIDEO_QUIZ.length - correctCount} 题
                  </p>
                  {weakTopics.length > 0 ? (
                    <p className="vd-quiz-weak">
                      薄弱：{weakTopics.map((t) => `${t.label}(${t.count})`).join('、')}
                    </p>
                  ) : (
                    <p className="vd-quiz-weak is-good">全部答对，可去展厅或问诊继续体验。</p>
                  )}
                </div>
              </section>

              <section className="vd-quiz-wrong-block" aria-label="错题分析">
                <h3>错题分析</h3>
                {wrongAnswers.length === 0 ? (
                  <p className="vd-side-lead">没有错题。下面是一份轻量探索计划，方便继续体验。</p>
                ) : (
                  <ul className="vd-quiz-wrong-list">
                    {wrongAnswers.map((a) => {
                      const q = findQuestion(a.questionId)
                      if (!q) return null
                      const ch = CHAPTERS[q.chapterIndex] ?? CHAPTERS[0]!
                      const yourText = q.options.find((o) => o.key === a.choice)?.text ?? a.choice
                      const rightText = q.options.find((o) => o.key === q.answer)?.text ?? q.answer
                      return (
                        <li key={a.questionId}>
                          <div className="vd-quiz-wrong-head">
                            <em>{QUIZ_TOPIC_LABEL[q.topic]}</em>
                            <span>{q.stem}</span>
                          </div>
                          <p className="vd-quiz-wrong-cmp">
                            你的答案：{a.choice} {yourText}
                            <br />
                            正确答案：{q.answer} {rightText}
                          </p>
                          <p className="vd-quiz-wrong-why">{q.explainWrong}</p>
                          <div className="vd-quiz-wrong-actions">
                            <button
                              type="button"
                              onClick={() => {
                                setQuizSummaryOpen(false)
                                setSideTab('chapters')
                                void jumpToTime(ch.start)
                              }}
                            >
                              回看 · {ch.title}
                            </button>
                            {onGoConsult ? (
                              <button type="button" onClick={() => onGoConsult(q.consultPrompt)}>
                                问小维
                              </button>
                            ) : null}
                            {onGoHall && ch.hall ? (
                              <button type="button" onClick={() => onGoHall(ch.hall?.id)}>
                                展厅 · {ch.hall.name}
                              </button>
                            ) : null}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </section>

              <section className="vd-quiz-plan-block" aria-label="7 天巩固计划">
                <h3>7 天巩固计划</h3>
                <p className="vd-side-lead">
                  {wrongAnswers.length > 0
                    ? '根据错题类型规则生成，每天一件事：视频 / 展厅 / 问诊。'
                    : '全对也准备了轻量 7 天体验路线。'}
                </p>
                <ol className="vd-quiz-plan-list">
                  {weekPlan.map((day) => (
                    <li key={day.day}>
                      <div>
                        <b>
                          Day{day.day} · {day.title}
                        </b>
                        <small>{day.detail}</small>
                      </div>
                      <button type="button" onClick={() => runPlanDay(day)}>
                        去完成
                      </button>
                    </li>
                  ))}
                </ol>
              </section>
            </div>

            <footer className="vd-quiz-modal-foot">
              {weekPlan[0] ? (
                <button
                  type="button"
                  className="vd-next-btn is-primary"
                  onClick={() => runPlanDay(weekPlan[0]!)}
                >
                  <b>开始 Day1</b>
                  <small>{weekPlan[0].title}</small>
                </button>
              ) : null}
              {onGoConsult ? (
                <button
                  type="button"
                  className="vd-next-btn"
                  onClick={() => onGoConsult(buildWrongConsultPrompt(quizAnswers))}
                >
                  <b>让小维讲错题</b>
                  <small>带汇总话术去问诊</small>
                </button>
              ) : null}
              <button type="button" className="vd-next-btn" onClick={restartQuiz}>
                <b>再测一遍</b>
                <small>重新作答 10 题</small>
              </button>
              <button
                type="button"
                className="vd-next-btn"
                onClick={() => setQuizSummaryOpen(false)}
              >
                <b>关闭</b>
                <small>进度已保存</small>
              </button>
            </footer>
          </div>
        </div>
      ) : null}
    </section>
  )
}
