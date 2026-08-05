import { useEffect, useRef } from 'react'
// 讯飞数字人 WebSDK：负责连云端、拉视频流、TTS 念字
import AvatarPlatform, { PlayerEvents, SDKEvents } from './sdk/index.js'

type Props = {
  /** 数字人真正开始播视频后回调，把实例交给 App（之后才能 writeText） */
  onReady: (avatar: AvatarPlatform) => void
  /** 连接/鉴权等失败时把错误文案抛给页面 */
  onError: (message: string) => void
  /** 把当前用的配置回传给页面，方便调试展示 */
  onConfig: (config: { appId: string; sceneId: string; avatarId: string; vcn: string }) => void
}

/** 把 SDK 抛出的各种错误对象整理成一句可读的字符串 */
function formatSdkError(error: unknown) {
  if (error instanceof Error) {
    const detail = error as Error & { code?: string | number; name?: string }
    return [detail.name, detail.code, detail.message].filter(Boolean).join(' | ')
  }
  if (typeof error === 'object' && error !== null) {
    const detail = error as {
      code?: string | number
      message?: string
      reason?: string
      type?: string
    }
    return [detail.type, detail.code, detail.message, detail.reason].filter(Boolean).join(' | ')
  }
  return String(error)
}

/**
 * 从 .env 的 VITE_XFYUN_* 读取配置（会打进前端包）。
 * sceneId ≈ 服务/场景 ID；avatarId = 形象；vcn = 音色名。
 */
const config = {
  appId: import.meta.env.VITE_XFYUN_APP_ID,
  apiKey: import.meta.env.VITE_XFYUN_API_KEY,
  apiSecret: import.meta.env.VITE_XFYUN_API_SECRET,
  // 浏览器直连讯飞的 WebSocket 地址
  serverUrl:
    import.meta.env.VITE_XFYUN_SERVER_URL || 'wss://avatar.cn-huadong-1.xf-yun.com/v1/interact',
  // 场景 ID 与服务 ID 不同时用 VITE_XFYUN_SCENE_ID；否则用服务 ID
  sceneId: import.meta.env.VITE_XFYUN_SCENE_ID || import.meta.env.VITE_XFYUN_SERVICE_ID,
  avatarId: import.meta.env.VITE_XFYUN_AVATAR_ID,
  vcn: import.meta.env.VITE_XFYUN_VCN,
}

/**
 * 讯飞数字人容器组件。
 * 页面只渲染一个空 div；SDK start 后会在里面插入 <video> 播形象画面。
 * 真正「说话」不在这里，而在 App 里拿到实例后调 writeText(reply)。
 */
export default function XfyunAvatar({ onReady, onError, onConfig }: Props) {
  // 数字人视频要挂载到的 DOM 节点
  const wrapperRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const wrapper = wrapperRef.current
    if (!wrapper) return

    // 缺任一密钥/ID 就别连，直接报错
    if (!Object.values(config).every(Boolean)) {
      onError('讯飞数字人配置不完整')
      return
    }

    onConfig({
      appId: config.appId,
      sceneId: config.sceneId,
      avatarId: config.avatarId,
      vcn: config.vcn,
    })

    // 组件卸载后置 true，避免异步回调还去改状态/调 onReady
    let disposed = false

    // useInlinePlayer: true → SDK 自己在 wrapper 里播视频，不用你另写播放器
    const avatar = new AvatarPlatform({ useInlinePlayer: true })
    const player = avatar.player ?? avatar.createPlayer()

    const handleError = (error: unknown) => {
      const message = formatSdkError(error) || '讯飞数字人连接失败'
      // 本项目听人用有道 ASR，不用讯飞听；这类 ASR 报错忽略即可
      if (/24002|asr failed/i.test(message)) {
        console.warn('[xfyun asr]', message)
        return
      }
      if (!disposed) onError(message)
    }

    // 视频真正开始播放 → 加 is-ready 样式，并把实例交给 App
    const reveal = () => {
      if (!disposed) {
        wrapper.classList.add('is-ready')
        onReady(avatar)
      }
    }

    avatar.on(SDKEvents.error, handleError)
    player.on(PlayerEvents.error, handleError)

    // ① 鉴权：告诉 SDK 连哪、用哪套 Key（sceneId 必传，否则会 11203）
    avatar.setApiInfo({
      serverUrl: config.serverUrl,
      appId: config.appId,
      apiKey: config.apiKey,
      apiSecret: config.apiSecret,
      sceneId: config.sceneId,
    })

    // ② 会话参数：透明背景必须 protocol=xrtc + alpha=1（仅 xrtc 支持）
    avatar.setGlobalParams({
      stream: { protocol: 'xrtc', bitrate: 1_000_000, fps: 25, alpha: 1 },
      avatar: { avatar_id: config.avatarId, width: 720, height: 1280 },
      // speed: 0–100，50 比较自然
      tts: { vcn: config.vcn, speed: 50 },
      // 打开动作状态回调，保证 writeCmd('action') 能驱动并回传
      avatar_dispatch: {
        interactive_mode: 1,
        enable_action_status: 1,
        content_analysis: 0,
      },
    })

    // alpha 模式：SDK 藏起 <video>，用 <canvas> 合成透明人像；非 alpha 则直接播 video
    const observer = new MutationObserver(() => {
      const video = wrapper.querySelector('video')
      const canvas = wrapper.querySelector('canvas')

      // 出现 canvas ≈ 云端给了 alpha 流，以 canvas 为准再 reveal
      if (canvas && !canvas.dataset.xfyunBound) {
        canvas.dataset.xfyunBound = '1'
        console.info('[xfyun] alpha canvas ready（透明通道合成已启动）')
        requestAnimationFrame(reveal)
      }

      if (!video || video.dataset.xfyunBound) return
      video.dataset.xfyunBound = '1'
      video.autoplay = true
      video.playsInline = true
      video.addEventListener(
        'playing',
        () => {
          const alphaOn = Boolean(wrapper.querySelector('canvas'))
          console.info('[xfyun] video playing', { alphaOn })
          // 无 canvas 时说明没走到 alpha 合成，仍用 video 画面
          if (!alphaOn) reveal()
        },
        { once: true },
      )
      void video.play().catch(() => undefined)
    })
    observer.observe(wrapper, { childList: true, subtree: true })

    // ③ 开始连接讯飞并拉流；失败走 handleError
    void avatar.start({ wrapper }).catch(handleError)

    // 组件卸载：停观察、解绑事件、销毁 SDK（断连、释放资源）
    return () => {
      disposed = true
      observer.disconnect()
      player.off(PlayerEvents.error, handleError)
      avatar.off(SDKEvents.error, handleError)
      avatar.destroy()
    }
  }, [onConfig, onError, onReady])

  // 这个空 div 就是数字人的「舞台」；画面由 SDK 往里插入
  return <div ref={wrapperRef} className="xfyun-avatar" aria-label="讯飞在线数字人" />
}

// 这个文件就干一件事：把讯飞数字人连上，并显示在页面上。

// 配置 — 从 .env 读 AppId、Key、形象 ID、音色等
// 三个回调 — onReady（连好了）、onError（出错了）、onConfig（把配置告诉页面）
// 启动 SDK — setApiInfo → setGlobalParams → start，往一个空 div 里塞视频
// 错误处理 / 卸载清理 — 报错、组件销毁时关掉连接
// 它不负责聊天、不负责说话；开口是 App.tsx 拿着实例调 writeText。
