import { useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import * as THREE from 'three'
import XfyunAvatar from './XfyunAvatar'
import type AvatarPlatform from './sdk/index.js'
import { startYoudaoAsr, type YoudaoAsrSession } from './youdaoAsrClient'
import './App.css'

type ChatMessage = { id: string; role: 'user' | 'assistant'; text: string }
type Viseme = { time: number; value: number }

// These IDs must be copied from the action panel for the current avatar.
// Keep the list here so idle and answer actions use the same source.
//数字人的随机动作
const AVATAR_ACTIONS = [
  'A_LH_jieshao_O',
  'A_LH_please_O',
  'A_LH_Show_left_O',
  'A_RH_encourage_O',
  'A_RH_introduced1_O',
  'A_RH_introduced2_O_1',
  'A_RH_ok_O',
  'A_RH_please1_O',
  'A_RH_sit_emphasize_O',
  'A_RLH_welcome_O'
] as const

type AvatarActionId = (typeof AVATAR_ACTIONS)[number]

// WebAudio 的实际出声通常会比 currentTime 略晚，提前口型时间进行补偿。
// 正值表示口型提前；可根据设备和浏览器实测调整，建议范围 0.04～0.12 秒。
const VISEME_AUDIO_OFFSET_SECONDS = 0.22

const welcome: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  text: '您好，我是小维医疗助手。可以和我聊聊症状、用药或健康管理问题。',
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
  const [messages, setMessages] = useState<ChatMessage[]>([welcome])
  const [input, setInput] = useState('')
  const [status, setStatus] = useState<'ready' | 'thinking' | 'speaking'>('ready')
  const [recording, setRecording] = useState(false)
  const [xfyunError, setXfyunError] = useState('')
  const [xfyunConfig, setXfyunConfig] = useState('')
  const xfyunRef = useRef<AvatarPlatform | null>(null)
  const statusRef = useRef(status)
  const recordingRef = useRef(false)
  const asrAcceptRef = useRef(false)
  const asrSessionRef = useRef<YoudaoAsrSession | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const setMouth = useAvatar(canvasRef)

  useEffect(() => {
    statusRef.current = status
  }, [status])

  useEffect(() => {
    recordingRef.current = recording
  }, [recording])

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'auto', block: 'end' })
  }, [messages])

  const handleXfyunReady = useCallback((avatar: AvatarPlatform) => {
    xfyunRef.current = avatar
    setXfyunError('')
  }, [])

  const handleXfyunError = useCallback((message: string) => {
    if (/24002|asr failed/i.test(message)) {
      console.warn('[xfyun asr ignored]', message)
      return
    }
    xfyunRef.current = null
    setXfyunError(message)
  }, [])

  const stopRecording = useCallback(() => {
    asrAcceptRef.current = false
    asrSessionRef.current?.stop()
    asrSessionRef.current = null
    setRecording(false)
    recordingRef.current = false
  }, [])

  // Create and unlock the audio context from the user's click gesture.
  const unlockAudio = useCallback(() => {
    const context = audioContextRef.current ?? new AudioContext()
    audioContextRef.current = context
    if (context.state === 'suspended') {
      return context.resume().catch(() => undefined)
    }
    return Promise.resolve()
  }, [])

  const toggleMic = useCallback(async () => {
    if (status !== 'ready') return

    if (recordingRef.current) {
      stopRecording()
      return
    }

    try {
      void unlockAudio()
      void xfyunRef.current?.interrupt().catch(() => undefined)
      setInput('')
      setRecording(true)
      recordingRef.current = true
      asrAcceptRef.current = true
      setXfyunError('')

      const session = await startYoudaoAsr({
        onText: (text) => {
          // 发送后会关掉 asrAccept，避免收尾识别结果把输入框又写回去
          if (asrAcceptRef.current && text) setInput(text)
        },
        onError: (message) => {
          asrAcceptRef.current = false
          setXfyunError(message)
          asrSessionRef.current = null
          setRecording(false)
          recordingRef.current = false
        },
        onEnded: () => {
          asrSessionRef.current = null
          setRecording(false)
          recordingRef.current = false
        },
      })
      asrSessionRef.current = session
    } catch (error) {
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
  }, [status, stopRecording, unlockAudio])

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
    }
  }, [])

  // Play a non-speech gesture periodically while the avatar is idle.
  useEffect(() => {
    let lastAction = -1
    const timer = window.setInterval(() => {
      if (statusRef.current !== 'ready' || !xfyunRef.current || recordingRef.current) return

      let index = Math.floor(Math.random() * AVATAR_ACTIONS.length)
      if (AVATAR_ACTIONS.length > 1 && index === lastAction) {
        index = (index + 1) % AVATAR_ACTIONS.length
      }
      lastAction = index
      void playAvatarAction(AVATAR_ACTIONS[index])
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
          const elapsed = Math.max(
            0,
            context.currentTime - startedAt + VISEME_AUDIO_OFFSET_SECONDS,
          )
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

  const sendMessageStream = async (event: FormEvent) => {
    event.preventDefault()
    const content = input.trim()
    if (!content || status !== 'ready') return
    // 先拒绝后续 ASR 回填，再停麦并清空输入框
    asrAcceptRef.current = false
    if (recordingRef.current) stopRecording()
    setInput('')
    void unlockAudio()
    const history = [...messages, { id: 'pending', role: 'user' as const, text: content }]
    setMessages(history)
    const assistantId = crypto.randomUUID()
    setMessages((items) => [...items, { id: assistantId, role: 'assistant', text: '正在生成…' }])
    setStatus('thinking')
    try {
      const reply = await new Promise<string>((resolve, reject) => {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
        // In local development the Vite page and API use different ports.
        const host = window.location.port === '3001'
          ? window.location.host
          : `${window.location.hostname}:3001`
        const socket = new WebSocket(`${protocol}//${host}/ws/chat`)
        let text = ''
        socket.onopen = () => socket.send(JSON.stringify({
          type: 'text',
          messages: history.map(({ role, text }) => ({ role, content: text })),
        }))
        socket.onmessage = (event) => {
          if (typeof event.data !== 'string') return
          const data = JSON.parse(event.data) as { type: string; delta?: string; error?: string }
          if (data.type === 'text' && data.delta) {
            text += data.delta
          } else if (data.type === 'error') {
            socket.close()
            reject(new Error(data.error || '回答生成失败'))
          } else if (data.type === 'done') {
            socket.close()
            resolve(text.trim() || '暂时没有生成回答，请换一种说法再试试。')
          }
        }
        socket.onerror = () => reject(new Error('WebSocket 连接失败，请确认后端已启动。'))
      })
      // Start displaying only after the model has finished and the avatar starts speaking.
      setMessages((items) => items.map((item) =>
        item.id === assistantId ? { ...item, text: '' } : item,
      ))
      setStatus('speaking')
      if (xfyunRef.current) {
        const player = xfyunRef.current.player
        if (player) { player.muted = false; player.volume = 1; void player.resume().catch(() => undefined) }
        const answerAction = AVATAR_ACTIONS[Math.floor(Math.random() * AVATAR_ACTIONS.length)]
        void playAvatarAction(answerAction)
        xfyunRef.current.writeText(reply, { nlp: false, tts: { speed: 50 } }).catch((error) => {
          console.error('[数字人文本]', error)
          setStatus('ready')
        })
      }
      let index = 0
      // 与自然语速对齐：约 12 字/秒
      const revealTimer = window.setInterval(() => {
        index += 1
        setMessages((items) => items.map((item) =>
          item.id === assistantId ? { ...item, text: reply.slice(0, index) } : item,
        ))
        if (index >= reply.length) {
          window.clearInterval(revealTimer)
          setStatus('ready')
        }
      }, 80)
      playDemoSpeech(Array.from({ length: 24 }, (_, index) => ({
        time: index * 0.13, value: [0.1, 0.7, 0.38, 0.92][index % 4],
      })))
    } catch (error) {
      const message = error instanceof Error ? error.message : '连接服务失败，请确认后端已启动后再试。'
      setMessages((items) => items.map((item) =>
        item.id === assistantId ? { ...item, text: `模型没有返回：${message}` } : item,
      ))
      setStatus('ready')
    }
  }

  const sendMessage = async (event: FormEvent) => {
    event.preventDefault()
    const content = input.trim()
    if (!content || status !== 'ready') return
    setInput('')
    void unlockAudio()
    const history = [...messages, { id: 'pending', role: 'user' as const, text: content }]
    setMessages(history)
    setStatus('thinking')
    try {
      const response = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ messages: history.map(({ role, text }) => ({ role, content: text })) }),
      })
      const raw = await response.text()
      let data: { text?: string; error?: string }
      try {
        data = JSON.parse(raw) as { text?: string; error?: string }
      } catch {
        data = { error: raw || `聊天服务返回 HTTP ${response.status}` }
      }
      if (!response.ok) throw new Error(data.error || `模型服务返回 HTTP ${response.status}`)
      const reply = data.text?.trim() || '我暂时没有生成回复，请换个说法再试试。'
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: 'assistant', text: reply }])
      setStatus('speaking')
      if (xfyunRef.current) {
        const player = xfyunRef.current.player
        if (player) { player.muted = false; player.volume = 1; void player.resume().catch(() => undefined) }
        const answerAction = AVATAR_ACTIONS[Math.floor(Math.random() * AVATAR_ACTIONS.length)]
        void playAvatarAction(answerAction)
        // Send the gesture separately; this SDK's text driver only needs the text payload.
        xfyunRef.current.writeText(reply, { nlp: false, tts: { speed: 50 } }).catch((error) => {
          console.error('[数字人文本]', error)
          setStatus('ready')
        })
      }
      playDemoSpeech(Array.from({ length: 24 }, (_, index) => ({ time: index * 0.13, value: [0.1, 0.7, 0.38, 0.92][index % 4] })))
    } catch (error) {
      const message = error instanceof Error ? error.message : '连接服务失败，请确认后端已启动后再试。'
      setMessages((items) => [...items, { id: crypto.randomUUID(), role: 'assistant', text: `模型没有返回：${message}` }])
      setStatus('ready')
    }
  }
  void sendMessage
  return (
    <main className="app-shell">
      {/* 把视频接近纯黑的背景抠成透明，避免 screen 混色把头发也弄透 */}
      <svg width="0" height="0" aria-hidden="true" style={{ position: 'absolute' }}>
        <defs>
          <filter id="xfyun-key-black" colorInterpolationFilters="sRGB">
            <feColorMatrix
              type="matrix"
              values="
                1 0 0 0 0
                0 1 0 0 0
                0 0 1 0 0
                0.333 0.333 0.333 0 0"
            />
            <feComponentTransfer>
              <feFuncA type="discrete" tableValues="0 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1 1" />
            </feComponentTransfer>
          </filter>
        </defs>
      </svg>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">V</span>
          <span>
            VITA <b>CLINIC</b>
          </span>
        </div>
        <nav>
          <span className="active">数字人问诊</span>
          <span>健康档案</span>
          <span>我的智能体</span>
        </nav>
        <div className="online">
          <i /> 服务在线
        </div>
      </header>
      <section className="workspace">
        <aside className="sidebar">
          <p className="eyebrow">ACTIVE AGENT</p>
          <h1>
            小维
            <br />
            <em>医疗助手</em>
          </h1>
          <p className="intro">从症状初筛到健康建议，和可信赖的数字人自然沟通。</p>
          <div className="agent-card">
            <span className="pulse" />{' '}
            <div>
              <b>语音会话引擎</b>
              <small>LLM · TTS · VISEME</small>
            </div>
          </div>
          <div className="capabilities">
            <span>医疗垂直智能体</span>
            <span>流式语音回复</span>
            <span>口型同步渲染</span>
          </div>
        </aside>
        <section className="stage">
          <div className="orbit orbit-one" />
          <div className="orbit orbit-two" />
          <div className="stage-label">VITA AVATAR / 01</div>
          <XfyunAvatar
            onReady={handleXfyunReady}
            onError={handleXfyunError}
            onConfig={handleXfyunConfig}
          />
          <canvas
            ref={canvasRef}
            className="three-fallback"
            aria-label="3D medical assistant avatar"
          />
          <div className="avatar-state">
            <span className={`state-dot ${status}`} />
            {status === 'ready'
              ? '等待咨询'
              : status === 'thinking'
                ? '正在分析'
                : '正在回答'}
          </div>
          {xfyunError && <p className="avatar-error">{xfyunError}</p>}
          {xfyunError && <p className="avatar-config">{xfyunConfig}</p>}
        </section>
        <section className="chat-panel">
          <div className="chat-heading">
            <div>
              <p className="eyebrow">CONVERSATION</p>
              <h2>开始一次健康咨询</h2>
            </div>
            <button className="more" aria-label="更多选项">
              •••
            </button>
          </div>
          <div className="messages">
            {messages.map((message) => (
              <article key={message.id} className={`message ${message.role}`}>
                <span>{message.role === 'assistant' ? 'V' : '我'}</span>
                <p>{message.text}</p>
              </article>
            ))}
            <div ref={messagesEndRef} aria-hidden="true" />
          </div>
          <div className="quick-actions">
            <button onClick={() => setInput('我最近睡眠不好，有什么建议？')}>睡眠建议</button>
            <button onClick={() => setInput('如何判断是否需要就医？')}>何时就医</button>
          </div>
          <form onSubmit={sendMessageStream} className="composer">
            <button
              type="button"
              className={`mic${recording ? ' recording' : ''}`}
              aria-label={recording ? '停止语音输入' : '语音输入'}
              title={recording ? '点击停止' : '点击说话'}
              disabled={status !== 'ready'}
              onClick={() => void toggleMic()}
            >
              <span className="record-icon" />
            </button>
            <input
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={recording ? '正在聆听，请说话…' : '输入想咨询的健康问题'}
            />
            <button className="send" type="submit" aria-label="发送消息" disabled={status !== 'ready'}>
              ↑
            </button>
          </form>
          <p className="disclaimer">医疗助手不替代医生诊断；紧急情况请立即联系当地急救服务。</p>
        </section>
      </section>
    </main>
  )
}

export default App
