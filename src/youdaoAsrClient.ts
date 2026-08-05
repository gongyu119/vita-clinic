/** Browser mic / media element → 16k PCM → Youdao ASR via local /ws/asr proxy */

function downsample(buffer: Float32Array, fromRate: number, toRate: number) {
  if (fromRate === toRate) return buffer
  const ratio = fromRate / toRate
  const length = Math.floor(buffer.length / ratio)
  const result = new Float32Array(length)
  for (let i = 0; i < length; i += 1) {
    result[i] = buffer[Math.floor(i * ratio)] ?? 0
  }
  return result
}

function floatTo16BitPCM(float32: Float32Array) {
  const out = new Int16Array(float32.length)
  for (let i = 0; i < float32.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, float32[i] ?? 0))
    out[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff
  }
  return out
}

function asrWsUrl() {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  const host =
    window.location.port === '3001' ? window.location.host : `${window.location.hostname}:3001`
  return `${protocol}//${host}/ws/asr`
}

export type YoudaoAsrSession = {
  stop: () => void
}

type AsrCallbacks = {
  onText: (text: string, isFinal: boolean) => void
  onError: (message: string) => void
  onEnded?: () => void
}

function bindAsrSocket(
  audioContext: AudioContext,
  processor: ScriptProcessorNode,
  cleanupAudio: () => void,
  options: AsrCallbacks,
): YoudaoAsrSession {
  const mute = audioContext.createGain()
  mute.gain.value = 0

  const socket = new WebSocket(asrWsUrl())
  socket.binaryType = 'arraybuffer'

  let ready = false
  let sending = true
  let ended = false
  const pending: ArrayBuffer[] = []

  const finish = () => {
    if (ended) return
    ended = true
    sending = false
    processor.onaudioprocess = null
    try {
      cleanupAudio()
      processor.disconnect()
      mute.disconnect()
    } catch {
      // ignore
    }
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
      socket.close()
    }
    options.onEnded?.()
  }

  const flushPending = () => {
    while (pending.length && socket.readyState === WebSocket.OPEN) {
      const chunk = pending.shift()
      if (chunk) socket.send(chunk)
    }
  }

  processor.onaudioprocess = (event) => {
    if (!sending) return
    const input = event.inputBuffer.getChannelData(0)
    const down = downsample(input, audioContext.sampleRate, 16000)
    const pcm = floatTo16BitPCM(down)
    const bytes = pcm.buffer.slice(pcm.byteOffset, pcm.byteOffset + pcm.byteLength)
    if (ready && socket.readyState === WebSocket.OPEN) {
      socket.send(bytes)
    } else {
      pending.push(bytes)
    }
  }

  processor.connect(mute)
  mute.connect(audioContext.destination)

  socket.onmessage = (event) => {
    if (typeof event.data !== 'string') return
    try {
      const data = JSON.parse(event.data) as {
        type: string
        text?: string
        isFinal?: boolean
        error?: string
      }
      if (data.type === 'ready') {
        ready = true
        flushPending()
      } else if (data.type === 'text' && data.text) {
        options.onText(data.text, Boolean(data.isFinal))
      } else if (data.type === 'error') {
        options.onError(data.error || '有道 ASR 失败')
        finish()
      } else if (data.type === 'done') {
        finish()
      }
    } catch (error) {
      console.error('[youdao asr]', error)
    }
  }

  socket.onerror = () => {
    options.onError('有道 ASR WebSocket 连接失败，请确认后端已启动')
    finish()
  }

  socket.onclose = () => {
    finish()
  }

  return {
    stop: () => {
      if (ended || !sending) return
      sending = false
      pending.length = 0
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'stop' }))
        window.setTimeout(() => finish(), 2000)
      } else {
        finish()
      }
    },
  }
}

export async function startYoudaoAsr(options: AsrCallbacks): Promise<YoudaoAsrSession> {
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
    video: false,
  })

  const audioContext = new AudioContext()
  const source = audioContext.createMediaStreamSource(stream)
  const processor = audioContext.createScriptProcessor(4096, 1, 1)
  source.connect(processor)
  void audioContext.resume().catch(() => undefined)

  const session = bindAsrSocket(
    audioContext,
    processor,
    () => {
      try {
        source.disconnect()
      } catch {
        // ignore
      }
      stream.getTracks().forEach((track) => track.stop())
      void audioContext.close().catch(() => undefined)
    },
    options,
  )

  return session
}

type MediaAsrBag = {
  ctx: AudioContext
  source: MediaElementAudioSourceNode
  /** 扬声器音量；ASR 从 source 旁路取样，不受静音影响 */
  gain: GainNode
}

const MEDIA_ASR_KEY = '__vitaMediaAsrBag'

function getMediaAsrBag(media: HTMLMediaElement): MediaAsrBag | undefined {
  return (media as HTMLMediaElement & { [MEDIA_ASR_KEY]?: MediaAsrBag })[MEDIA_ASR_KEY]
}

function setMediaAsrBag(media: HTMLMediaElement, bag: MediaAsrBag) {
  ;(media as HTMLMediaElement & { [MEDIA_ASR_KEY]?: MediaAsrBag })[MEDIA_ASR_KEY] = bag
}

/**
 * 确保视频已接入 WebAudio：source → gain → destination。
 * bag 挂在 DOM 元素上，避免 HMR 清空 WeakMap 后无法再次 createMediaElementSource。
 */
function ensureMediaAsrGraph(media: HTMLMediaElement): MediaAsrBag {
  const existing = getMediaAsrBag(media)
  if (existing && existing.ctx.state !== 'closed') return existing

  const ctx = new AudioContext()
  let source: MediaElementAudioSourceNode
  try {
    source = ctx.createMediaElementSource(media)
  } catch {
    throw new Error('视频音轨已被占用，请刷新页面后重试字幕')
  }
  const gain = ctx.createGain()
  gain.gain.value = media.muted ? 0 : Math.min(1, Math.max(0, media.volume || 1))
  source.connect(gain)
  gain.connect(ctx.destination)

  // 音量改走 GainNode；元素本身保持有声，ASR 才能抽到人声
  media.muted = false
  media.volume = 1

  const bag = { ctx, source, gain }
  setMediaAsrBag(media, bag)
  return bag
}

/** 调节视频听感音量（不影响字幕 ASR 取样） */
export function setMediaPlaybackGain(
  media: HTMLMediaElement | null | undefined,
  volume: number,
  muted: boolean,
) {
  if (!media) return
  const vol = Math.min(1, Math.max(0, volume))
  const silent = muted || vol <= 0
  const bag = getMediaAsrBag(media)
  if (bag && bag.ctx.state !== 'closed') {
    bag.gain.gain.value = silent ? 0 : vol
    media.muted = false
    media.volume = 1
    return
  }
  media.volume = vol
  media.muted = silent
}

/** 从 video/audio 抽音轨做流式识别；同一元素复用 MediaElementSource */
export async function startYoudaoAsrFromMedia(
  media: HTMLMediaElement,
  options: AsrCallbacks,
): Promise<YoudaoAsrSession> {
  const bag = ensureMediaAsrGraph(media)
  await bag.ctx.resume().catch(() => undefined)

  const processor = bag.ctx.createScriptProcessor(4096, 1, 1)
  // 从 source 直连取样，不经过扬声器 gain → 静音时字幕仍可用
  bag.source.connect(processor)

  return bindAsrSocket(
    bag.ctx,
    processor,
    () => {
      try {
        bag.source.disconnect(processor)
      } catch {
        // ignore
      }
      // 不关闭共享 AudioContext，保证暂停后再播仍有声音
    },
    options,
  )
}
