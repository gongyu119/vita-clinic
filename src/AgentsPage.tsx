import { useEffect, useRef, useState, type CSSProperties } from 'react'
import './AgentsPage.css'

type Props = {
  onGoConsult: () => void
  onGoVideos?: (startAt?: number) => void
}

const HERO_VIDEO = '/videos/qualities/medical-agent-720hq.mp4?v=q1'
const HERO_POSTER = '/videos/chapters/ch-4.jpg'
/** 预览从「认识小维」段落起播，画面更清晰也更贴主题 */
const HERO_START = 23.6

const VIDEO_JUMPS = [
  { start: 0, title: '开场欢迎', tip: '认识小维科普' },
  { start: 13.7, title: '数据汇聚', tip: '检查报告更清晰' },
  { start: 23.6, title: '认识小维', tip: '听懂你的描述' },
  { start: 29.1, title: '安全边界', tip: '不确诊 · 不开方' },
] as const

const AGENTS = [
  {
    id: 'xiaowei',
    name: '小维',
    role: '全科问诊助手',
    en: 'General Triage',
    summary: '突然不适时先把症状说清楚，判断观察还是就医。',
    bestFor: '急性/亚急性不适、不知该不该去医院',
    strengths: ['主诉梳理', '红旗症状识别', '居家观察建议', '就医时机判断'],
    sampleAsk: '这两天喉咙痛、低烧，要不要去医院？',
    sampleReply:
      '先确认有没有呼吸困难、皮疹或持续高热。目前更像上呼吸道感染早期，可观察 24–48 小时；若出现吞咽困难或高热不退，建议尽快就诊。',
  },
  {
    id: 'xiaoan',
    name: '小安',
    role: '慢病管理助手',
    en: 'Chronic Care',
    summary: '帮你读懂指标波动，整理复诊问题，稳住长期管理节奏。',
    bestFor: '高血压、糖尿病、血脂异常等持续随访',
    strengths: ['指标趋势解读', '用药提醒要点', '复诊问题清单', '生活方式微调'],
    sampleAsk: '血压早上 148/92，下午又正常了，要紧吗？',
    sampleReply:
      '单次升高不等于失控，但晨峰偏高值得记录。建议连测 3–7 天晨间血压并带给医生；若伴随胸闷、头痛加重，不要只在家观察。',
  },
  {
    id: 'xiaoning',
    name: '小宁',
    role: '健康科普助手',
    en: 'Health Literacy',
    summary: '把体检单和医学名词讲成人话，补上预防与康复知识。',
    bestFor: '看不懂报告、想弄清原理与预防',
    strengths: ['检验指标白话', '疾病机制解释', '预防策略', '康复阶段注意点'],
    sampleAsk: '体检写 ALT 偏高一点点，是不是肝坏了？',
    sampleReply:
      '轻度升高常见于熬夜、饮酒、脂肪肝或药物影响，不等于肝硬化。先复检并回顾近期作息；持续升高或伴随黄疸、乏力，再进一步评估。',
  },
] as const

const PILLARS = [
  {
    title: '诊疗推理',
    text: '澄清时间线与伴随症状，输出观察 / 门诊 / 急诊三层建议。',
  },
  {
    title: '健康交互',
    text: '按临床沟通习惯追问，把建议落到今晚就能执行的动作。',
  },
  {
    title: '医学知识',
    text: '用可读懂的语言解释指标与原理，并标明不确定边界。',
  },
]

const SCENE_TABS = [
  {
    id: 'acute',
    label: '急性不适',
    items: [
      {
        who: '小维',
        title: '夜里反复咳嗽',
        detail: '先分清干咳还是带痰，有无喘息与发热，再决定观察还是夜间急诊。',
      },
      {
        who: '小维',
        title: '肠胃突然不适',
        detail: '梳理饮食史、呕吐腹泻频率与脱水迹象，给出补液与就医阈值。',
      },
      {
        who: '小维',
        title: '持续头痛三天',
        detail: '排查红旗症状后区分紧张性头痛与需急诊的警示信号。',
      },
    ],
  },
  {
    id: 'chronic',
    label: '慢病随访',
    items: [
      {
        who: '小安',
        title: '血糖波动焦虑',
        detail: '对照餐前餐后记录，分辨测量误差、饮食冲击与方案调整信号。',
      },
      {
        who: '小安',
        title: '复诊前整理问题',
        detail: '把近两周指标、漏服情况与副作用列成医生问诊清单。',
      },
      { who: '小安', title: '血压药漏服', detail: '说明多数长效药的漏服规则，避免自行加倍补服。' },
    ],
  },
  {
    id: 'edu',
    label: '科普解读',
    items: [
      {
        who: '小宁',
        title: '读懂血脂报告',
        detail: '拆解总胆固醇、LDL、HDL 各自含义，以及生活方式能改什么。',
      },
      {
        who: '小宁',
        title: '术后恢复疑惑',
        detail: '解释恢复期常见感受，哪些疼痛可预期，哪些必须回院复查。',
      },
      { who: '小宁', title: '轻度转氨酶升高', detail: '区分常见诱因与需要进一步评估的信号。' },
    ],
  },
] as const

const FAQS = [
  {
    q: '智能体说「可以观察」，就一定没事吗？',
    a: '不是。观察建议附带时间窗口与恶化信号。症状升级时，以当下身体表现为准，及时就医。',
  },
  {
    q: '能不能让它直接告诉我得了什么病？',
    a: '它会给出可能性分层与鉴别思路，但没有查体与检验就不能下正式诊断。把它当作问诊准备工具更合适。',
  },
  {
    q: '三个智能体可以一起用吗？',
    a: '可以。例如先用小维梳理急性不适，再用小宁理解检查名词，慢病随访交给小安。同一问题避免互相矛盾时，以线下医嘱为准。',
  },
]

/** 全屏模糊底图上的能力浮标（仿讯飞合作生态） */
const FLOAT_MARKS: { label: string; x: number; y: number; s?: number }[] = [
  { label: 'VITA CLINIC', x: 7, y: 8, s: 1.2 },
  { label: '数字人问诊', x: 26, y: 6, s: 1.1 },
  { label: '小维 · 全科', x: 48, y: 11, s: 1.15 },
  { label: '科普视频', x: 70, y: 7 },
  { label: '智慧医院', x: 90, y: 12, s: 1.05 },
  { label: '追问分层', x: 12, y: 24 },
  { label: '小安 · 慢病', x: 34, y: 26, s: 1.1 },
  { label: '3D 展厅', x: 56, y: 22, s: 1.05 },
  { label: '就医分层', x: 78, y: 28 },
  { label: '多模态问诊', x: 94, y: 30 },
  { label: '红旗识别', x: 5, y: 42 },
  { label: '健康科普', x: 28, y: 44 },
  { label: '小宁 · 科普', x: 50, y: 40, s: 1.15 },
  { label: '安全边界', x: 72, y: 46 },
  { label: 'AI 诊疗助理', x: 91, y: 48, s: 1.05 },
  { label: '症状梳理', x: 14, y: 60 },
  { label: '复诊清单', x: 38, y: 64 },
  { label: '慢病随访', x: 60, y: 58, s: 1.1 },
  { label: '智能体方案', x: 82, y: 62 },
  { label: '居家观察', x: 8, y: 76 },
  { label: '检验白话', x: 30, y: 80 },
  { label: '急症优先', x: 52, y: 76, s: 1.05 },
  { label: '健康助手', x: 74, y: 82 },
  { label: 'VITA AVATAR', x: 93, y: 78, s: 1.1 },
  { label: '能力生态', x: 20, y: 92 },
  { label: '可信问诊', x: 46, y: 94 },
  { label: '一起成长', x: 70, y: 92, s: 1.05 },
  { label: '生命健康', x: 88, y: 94 },
]

export default function AgentsPage({ onGoConsult, onGoVideos }: Props) {
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const heroVideoRef = useRef<HTMLVideoElement | null>(null)
  const [heroReady, setHeroReady] = useState(false)
  const [activeAgent, setActiveAgent] = useState<(typeof AGENTS)[number]['id']>('xiaowei')
  const [sceneTab, setSceneTab] = useState<(typeof SCENE_TABS)[number]['id']>('acute')

  const agent = AGENTS.find((a) => a.id === activeAgent) ?? AGENTS[0]
  const scenes = SCENE_TABS.find((t) => t.id === sceneTab) ?? SCENE_TABS[0]

  useEffect(() => {
    const video = heroVideoRef.current
    if (!video) return

    const syncStart = () => {
      if (video.currentTime < HERO_START) video.currentTime = HERO_START
      void video.play().catch(() => undefined)
    }

    const onTimeUpdate = () => {
      // 循环落在主题段落内，避免回到开场软焦镜头
      if (video.currentTime >= 50.5 || video.currentTime < HERO_START - 0.2) {
        video.currentTime = HERO_START
      }
    }

    video.addEventListener('loadedmetadata', syncStart)
    video.addEventListener('timeupdate', onTimeUpdate)
    if (video.readyState >= 1) syncStart()

    return () => {
      video.removeEventListener('loadedmetadata', syncStart)
      video.removeEventListener('timeupdate', onTimeUpdate)
    }
  }, [])

  useEffect(() => {
    const id = window.requestAnimationFrame(() => setHeroReady(true))
    return () => window.cancelAnimationFrame(id)
  }, [])

  useEffect(() => {
    const root = scrollRef.current
    if (!root) return

    const nodes = [...root.querySelectorAll<HTMLElement>('[data-reveal]:not(.is-in)')]
    if (!nodes.length) return

    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      nodes.forEach((el) => el.classList.add('is-in'))
      return
    }

    const io = new IntersectionObserver(
      (entries) => {
        const rootBottom = root.getBoundingClientRect().bottom
        for (const entry of entries) {
          // 进入视口，或已经滚过该块（快速下滑也不丢动画）
          if (entry.isIntersecting || entry.boundingClientRect.top < rootBottom) {
            entry.target.classList.add('is-in')
            io.unobserve(entry.target)
          }
        }
      },
      { root, threshold: [0, 0.12, 0.28], rootMargin: '0px 0px -4% 0px' },
    )

    nodes.forEach((el) => io.observe(el))
    return () => io.disconnect()
  }, [sceneTab, activeAgent])

  return (
    <section className="agents-page" aria-label="我的智能体">
      <div className="agents-scroll" ref={scrollRef}>
        {/* Hero — Xunfei-style full-bleed mission banner */}
        <header className={`ag-hero${heroReady ? ' is-ready' : ''}`}>
          <div className="ag-hero-visual" data-reveal="left">
            <video
              ref={heroVideoRef}
              className="ag-hero-video"
              src={HERO_VIDEO}
              poster={HERO_POSTER}
              autoPlay
              muted
              loop
              playsInline
              preload="auto"
              aria-hidden="true"
            />
            <button
              type="button"
              className="ag-hero-device"
              onClick={() => onGoVideos?.(23.6)}
              aria-label="跳转科普视频：认识小维"
            >
              <div className="ag-device-bar">VITA · 小维 · 高清预览</div>
              <p className="ag-device-q">咳嗽两天了，夜里更明显，要去医院吗？</p>
              <p className="ag-device-a">
                先看有没有气促、咯血、高热或胸痛。若没有，可先休息补水观察；若喘息加重或发热超过
                38.5℃ 且持续，建议今天内门诊评估。
              </p>
              <span className="ag-device-go">观看对应章节 →</span>
            </button>
          </div>

          <div className="ag-hero-copy" data-reveal="right">
            <p className="ag-hero-eyebrow">我们的使命</p>
            <h1>每个不适，都有对应的 AI 健康助手</h1>
            <p className="ag-hero-en">PROTECT EVERY CONSULTATION WITH AI</p>
            <p className="ag-hero-lead">
              先听清症状，再判断观察还是就医——医疗智能体服务问诊准备，不替代医生诊断。
            </p>
            <div className="ag-hero-actions">
              <button type="button" className="ag-btn-primary" onClick={onGoConsult}>
                开始数字人问诊 +
              </button>
              <button type="button" className="ag-btn-ghost" onClick={() => onGoVideos?.()}>
                观看科普视频
              </button>
            </div>

            {onGoVideos ? (
              <nav className="ag-hero-jumps" aria-label="科普视频章节跳转">
                <p className="ag-hero-jumps-label">科普视频速达</p>
                <ul>
                  {VIDEO_JUMPS.map((item) => (
                    <li key={item.start}>
                      <button type="button" onClick={() => onGoVideos(item.start)}>
                        <span className="ag-jump-title">{item.title}</span>
                        <span className="ag-jump-tip">{item.tip}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </nav>
            ) : null}
          </div>
        </header>

        {/* Core advantages */}
        <section className="ag-section ag-core" aria-labelledby="ag-core-title">
          <div className="ag-section-head" data-reveal="up">
            <h2 id="ag-core-title">核心能力</h2>
            <p>以追问式问诊为基础，推动诊疗助理与健康助手持续迭代</p>
          </div>

          <div className="ag-core-panel" data-reveal="up" data-reveal-delay="1">
            <div className="ag-core-copy">
              <h3>「追问分层」问诊框架</h3>
              <p>
                以医学沟通习惯为底座，以风险分层与可执行建议为两翼，让智能体不只回答一句，而是帮你把问题问清楚、建议说清楚。
              </p>
              <button type="button" className="ag-btn-primary ag-btn-sm" onClick={onGoConsult}>
                了解更多 →
              </button>
            </div>
            <ul className="ag-pillars">
              {PILLARS.map((item, i) => (
                <li key={item.title} data-reveal="up" data-reveal-delay={String(i + 1)}>
                  <span className="ag-pillar-dot" aria-hidden="true" />
                  <div>
                    <h4>{item.title}</h4>
                    <p>{item.text}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Product solutions — agent roster */}
        <section className="ag-section" id="ag-solutions" aria-labelledby="ag-sol-title">
          <div className="ag-section-head" data-reveal="up">
            <h2 id="ag-sol-title">智能体方案</h2>
            <p>面向全问诊场景，提供三位分工清晰的健康助手</p>
          </div>

          <div className="ag-sol-shell" data-reveal="up" data-reveal-delay="1">
            <ul className="ag-sol-tabs" role="tablist" aria-label="选择智能体">
              {AGENTS.map((item) => (
                <li key={item.id}>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={activeAgent === item.id}
                    className={activeAgent === item.id ? 'is-active' : undefined}
                    onClick={() => setActiveAgent(item.id)}
                  >
                    <span className="ag-sol-icon" data-agent={item.id} aria-hidden="true">
                      {item.name.slice(1)}
                    </span>
                    <span className="ag-sol-name">{item.name}</span>
                    <span className="ag-sol-role">{item.role}</span>
                  </button>
                </li>
              ))}
            </ul>

            <div className="ag-sol-detail" role="tabpanel">
              <div className="ag-sol-meta">
                <p className="ag-sol-en">{agent.en}</p>
                <h3>
                  {agent.name}
                  <em>{agent.role}</em>
                </h3>
                <p className="ag-sol-summary">{agent.summary}</p>
                <p className="ag-sol-best">
                  <span>更适合</span>
                  {agent.bestFor}
                </p>
                <ul className="ag-sol-skills">
                  {agent.strengths.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
                <button type="button" className="ag-btn-primary ag-btn-sm" onClick={onGoConsult}>
                  与{agent.name}开始问诊 +
                </button>
              </div>

              <blockquote className="ag-sol-sample">
                <p className="ag-sample-label">对话示例</p>
                <p className="ag-sample-ask">你：{agent.sampleAsk}</p>
                <p className="ag-sample-reply">
                  <b>{agent.name}：</b>
                  {agent.sampleReply}
                </p>
              </blockquote>
            </div>
          </div>
        </section>

        {/* Scenarios — news/category layout */}
        <section className="ag-section" aria-labelledby="ag-scene-title">
          <div className="ag-section-head" data-reveal="up">
            <h2 id="ag-scene-title">适用场景</h2>
            <p>同类不适，不同助手切入角度不同</p>
          </div>

          <div className="ag-scene-layout" data-reveal="up" data-reveal-delay="1">
            <nav className="ag-scene-nav" aria-label="场景分类">
              {SCENE_TABS.map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  className={sceneTab === tab.id ? 'is-active' : undefined}
                  onClick={() => setSceneTab(tab.id)}
                >
                  {tab.label}
                </button>
              ))}
            </nav>

            <ul className="ag-scene-list">
              {scenes.items.map((item, i) => (
                <li key={item.title} data-reveal="up" data-reveal-delay={String(i + 1)}>
                  <p className="ag-scene-who">{item.who}</p>
                  <h3>{item.title}</h3>
                  <p>{item.detail}</p>
                  <button type="button" className="ag-link" onClick={onGoConsult}>
                    了解更多 →
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Safety + FAQ */}
        <section className="ag-section ag-trust" aria-labelledby="ag-trust-title">
          <div className="ag-section-head" data-reveal="up">
            <h2 id="ag-trust-title">使用边界</h2>
            <p>服务咨询与就医准备，不替代医生的诊断与处方</p>
          </div>

          <div className="ag-trust-grid">
            <ul className="ag-safe-list" data-reveal="left">
              <li>
                <b>不做诊断替代</b>
                查体、影像、检验与处方属于医疗机构职责。
              </li>
              <li>
                <b>急症不等待对话结束</b>
                胸痛、呼吸困难、意识改变、大出血、疑似中风时，先急救。
              </li>
              <li>
                <b>用药变更听医嘱</b>
                可解释原理与注意点，不指导自行加量、停药或联用。
              </li>
            </ul>

            <dl className="ag-faq" data-reveal="right">
              {FAQS.map((item) => (
                <div key={item.q}>
                  <dt>{item.q}</dt>
                  <dd>{item.a}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>

        {/* 全屏模糊提示层 — 滚到底部铺满视口 */}
        <footer className="ag-eco" data-reveal="up" aria-label="开始体验">
          <div className="ag-eco-marks" aria-hidden="true">
            {FLOAT_MARKS.map((mark, i) => (
              <span
                key={`${mark.label}-${i}`}
                className="ag-eco-mark"
                style={
                  {
                    '--i': String(i),
                    '--x': `${mark.x}%`,
                    '--y': `${mark.y}%`,
                    '--s': String(mark.s ?? 1),
                  } as CSSProperties
                }
              >
                {mark.label}
              </span>
            ))}
          </div>
          <div className="ag-eco-blur" aria-hidden="true" />
          <div className="ag-eco-veil" aria-hidden="true" />
          <div className="ag-eco-center" data-reveal="zoom" data-reveal-delay="1">
            <p className="ag-eco-label">能力生态</p>
            <h2>现在开始与健康助手一起成长</h2>
            <p className="ag-eco-sub">问诊 · 科普 · 展厅 · 数字人，同一套 VITA 体验</p>
            <div className="ag-eco-actions">
              <button type="button" className="ag-btn-primary ag-eco-cta" onClick={onGoConsult}>
                进入数字人问诊 +
              </button>
              {onGoVideos ? (
                <button
                  type="button"
                  className="ag-btn-ghost ag-eco-ghost"
                  onClick={() => onGoVideos()}
                >
                  先看科普视频
                </button>
              ) : null}
            </div>
          </div>
        </footer>
      </div>
    </section>
  )
}
