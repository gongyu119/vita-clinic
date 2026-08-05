import { createHash, randomUUID } from 'node:crypto'
import WebSocket from 'ws'

const YOUDAO_ASR_URL = 'wss://openapi.youdao.com/stream_asropenapi'

export function getYoudaoAsrConfig() {
  const appKey = process.env.YOUDAO_APP_KEY ?? ''
  const appSecret = process.env.YOUDAO_APP_SECRET ?? ''
  return appKey && appSecret ? { appKey, appSecret } : null
}

export function buildYoudaoAsrUrl(langType = 'zh-CHS') {
  const config = getYoudaoAsrConfig()
  if (!config) {
    throw new Error('有道 ASR 未配置：请在 .env 填写 YOUDAO_APP_KEY、YOUDAO_APP_SECRET')
  }

  const salt = randomUUID()
  const curtime = String(Math.floor(Date.now() / 1000))
  const sign = createHash('sha256')
    .update(`${config.appKey}${salt}${curtime}${config.appSecret}`)
    .digest('hex')

  const params = new URLSearchParams({
    appKey: config.appKey,
    salt,
    curtime,
    sign,
    signType: 'v4',
    langType,
    format: 'wav',
    channel: '1',
    version: 'v1',
    rate: '16000',
  })

  return `${YOUDAO_ASR_URL}?${params.toString()}`
}

/** Streaming WAV header; data size uses a large placeholder. */
export function createWavHeader(sampleRate = 16000, bitsPerSample = 16, channels = 1) {
  const dataLength = 0x7fffffff
  const byteRate = (sampleRate * channels * bitsPerSample) / 8
  const blockAlign = (channels * bitsPerSample) / 8
  const buffer = Buffer.alloc(44)
  buffer.write('RIFF', 0)
  buffer.writeUInt32LE(36 + dataLength, 4)
  buffer.write('WAVE', 8)
  buffer.write('fmt ', 12)
  buffer.writeUInt32LE(16, 16)
  buffer.writeUInt16LE(1, 20)
  buffer.writeUInt16LE(channels, 22)
  buffer.writeUInt32LE(sampleRate, 24)
  buffer.writeUInt32LE(byteRate, 28)
  buffer.writeUInt16LE(blockAlign, 32)
  buffer.writeUInt16LE(bitsPerSample, 34)
  buffer.write('data', 36)
  buffer.writeUInt32LE(dataLength, 40)
  return buffer
}

export const YOUDAO_END_FRAME = Buffer.from(JSON.stringify({ end: 'true' }), 'utf8')

type YoudaoSegment = {
  seg_id?: number
  st?: {
    sentence?: string
    /** true = 中间结果；也可用 type：0 最终 / 1 中间 */
    partial?: boolean | string
    type?: number | string
  }
}

/** 有道：type 0=最终，1=中间；partial true=中间 */
function isPartialResult(st: YoudaoSegment['st']): boolean {
  if (!st) return false
  if (st.type === 1 || st.type === '1') return true
  if (st.type === 0 || st.type === '0') return false
  if (st.partial === true || st.partial === 'true') return true
  if (st.partial === false || st.partial === 'false') return false
  return false
}

type YoudaoMessage = {
  action?: string
  errorCode?: string
  result?: YoudaoSegment[] | string
  msg?: string
  closeCode?: string | number
}

export function parseYoudaoAsrMessage(raw: string): {
  action: string
  errorCode: string
  segments: Array<{ segId: number; sentence: string; partial: boolean }>
  message?: string
} {
  let payload: YoudaoMessage
  try {
    payload = JSON.parse(raw) as YoudaoMessage
  } catch {
    return {
      action: 'error',
      errorCode: '-1',
      segments: [],
      message: '有道返回无法解析',
    }
  }

  const action = payload.action ?? ''
  const errorCode = String(payload.errorCode ?? '0')
  if (action === 'error' || (errorCode !== '0' && errorCode !== '')) {
    return {
      action: 'error',
      errorCode,
      segments: [],
      message: payload.msg || `有道 ASR 错误 ${errorCode}`,
    }
  }

  if (action !== 'recognition' || !Array.isArray(payload.result)) {
    return { action, errorCode, segments: [] }
  }

  const segments = payload.result
    .map((item, index) => ({
      segId: item.seg_id ?? index,
      sentence: item.st?.sentence?.trim() ?? '',
      partial: isPartialResult(item.st),
    }))
    .filter((item) => item.sentence)

  return { action, errorCode, segments }
}

export function connectYoudaoAsr(langType = 'zh-CHS') {
  return new WebSocket(buildYoudaoAsrUrl(langType))
}
