/** Browser mic → 16k PCM → Youdao ASR via local /ws/asr proxy */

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
    window.location.port === '3001'
      ? window.location.host
      : `${window.location.hostname}:3001`
  return `${protocol}//${host}/ws/asr`
}

export type YoudaoAsrSession = {
  stop: () => void
}

export async function startYoudaoAsr(options: {
  onText: (text: string, isFinal: boolean) => void
  onError: (message: string) => void
  onEnded?: () => void
}): Promise<YoudaoAsrSession> {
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
  const mute = audioContext.createGain()
  mute.gain.value = 0

  const socket = new WebSocket(asrWsUrl())
  socket.binaryType = 'arraybuffer'

  let ready = false
  let stopping = false
  const pending: ArrayBuffer[] = []

  const cleanup = () => {
    processor.onaudioprocess = null
    try {
      processor.disconnect()
      source.disconnect()
      mute.disconnect()
    } catch {
      // ignore
    }
    stream.getTracks().forEach((track) => track.stop())
    void audioContext.close().catch(() => undefined)
    if (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING) {
      socket.close()
    }
  }

  const flushPending = () => {
    while (pending.length && socket.readyState === WebSocket.OPEN) {
      const chunk = pending.shift()
      if (chunk) socket.send(chunk)
    }
  }

  processor.onaudioprocess = (event) => {
    if (stopping) return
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

  source.connect(processor)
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
        stopping = true
        cleanup()
        options.onEnded?.()
      } else if (data.type === 'done') {
        stopping = true
        cleanup()
        options.onEnded?.()
      }
    } catch (error) {
      console.error('[youdao asr]', error)
    }
  }

  socket.onerror = () => {
    options.onError('有道 ASR WebSocket 连接失败，请确认后端已启动')
    stopping = true
    cleanup()
    options.onEnded?.()
  }

  socket.onclose = () => {
    if (!stopping) {
      cleanup()
      options.onEnded?.()
    }
  }

  return {
    stop: () => {
      if (stopping) return
      stopping = true
      if (socket.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ type: 'stop' }))
        window.setTimeout(() => {
          cleanup()
          options.onEnded?.()
        }, 1200)
      } else {
        cleanup()
        options.onEnded?.()
      }
    },
  }
}
