import http from 'node:http'
import 'dotenv/config'
import Koa from 'koa'
import Router from '@koa/router'
import bodyParser from 'koa-bodyparser'
import swaggerJSDoc from 'swagger-jsdoc'
import swaggerUi from 'swagger-ui-koa'
import { WebSocketServer } from 'ws'
import { createVirtualHumanSession } from './xfyunVirtualHuman.js'
import {
  YOUDAO_END_FRAME,
  connectYoudaoAsr,
  createWavHeader,
  getYoudaoAsrConfig,
  parseYoudaoAsrMessage,
} from './youdaoAsr.js'

type ChatMessage = { role: 'user' | 'assistant'; content: string }
type StreamRequest = { type: 'text'; content?: string; messages?: ChatMessage[] }

const app = new Koa()
const router = new Router({ prefix: '/api' })
app.use(bodyParser({ jsonLimit: '1mb' }))

function getMessages(body: { message?: string; messages?: ChatMessage[] }) {
  return Array.isArray(body.messages)
    ? body.messages.filter((item) => item && (item.role === 'user' || item.role === 'assistant'))
    : body.message
      ? [{ role: 'user' as const, content: body.message }]
      : []
}

function fallbackReply(question: string) {
  if (/睡眠|失眠|睡不着/.test(question)) {
    return '可以先固定起床时间，睡前一小时减少屏幕和咖啡因。若持续两周以上或白天明显困倦，建议预约医生评估。'
  }
  if (/发热|发烧|咳嗽|感冒/.test(question)) {
    return '请记录体温、注意补水和休息。若高热不退、呼吸困难、胸痛或症状加重，请及时就医。'
  }
  return '我先帮你梳理这个问题。请补充症状持续多久、严重程度，以及是否有基础疾病或正在用药。'
}

async function getChatReply(messages: ChatMessage[]) {
  const latest = messages.at(-1)?.content.trim() ?? ''
  if (!latest) throw new Error('请输入问题')

  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) return fallbackReply(latest)

  const baseUrl = (process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '')
  const model = process.env.OPENAI_MODEL ?? 'gpt-4o-mini'
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      messages: [
        { role: 'system', content: '你是 VITA 健康助手。用清晰、温和的中文回答健康问题；不替代医生诊断，遇到急症提醒就医。' },
        ...messages.slice(-12),
      ],
      temperature: 0.7,
    }),
  })
  if (!response.ok) {
    throw new Error(`模型接口返回 ${response.status}：${(await response.text()).slice(0, 220)}`)
  }
  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> }
  return data.choices?.[0]?.message?.content?.trim() || fallbackReply(latest)
}

async function streamChat(messages: ChatMessage[], onDelta: (delta: string) => void) {
  const latest = messages.at(-1)?.content.trim() ?? ''
  if (!latest) throw new Error('请输入问题')

  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    for (const character of fallbackReply(latest)) onDelta(character)
    return
  }

  const baseUrl = (process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '')
  const model = process.env.OPENAI_MODEL ?? 'gpt-4o-mini'
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify({
      model,
      stream: true,
      messages: [
        { role: 'system', content: '你是 VITA 健康助手。用清晰、温和的中文回答健康问题；不替代医生诊断，遇到急症提醒就医。' },
        ...messages.slice(-12),
      ],
      temperature: 0.7,
    }),
  })
  if (!response.ok || !response.body) {
    throw new Error(`模型接口返回 ${response.status}：${(await response.text()).slice(0, 220)}`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  while (true) {
    const { value, done } = await reader.read()
    buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const payload = line.slice(5).trim()
      if (payload === '[DONE]') return
      try {
        const data = JSON.parse(payload) as { choices?: Array<{ delta?: { content?: string } }> }
        const delta = data.choices?.[0]?.delta?.content
        if (delta) onDelta(delta)
      } catch {
        // Ignore incomplete SSE data.
      }
    }
    if (done) return
  }
}

router.get('/health', (ctx) => {
  ctx.body = { ok: true, service: 'vita-chat-server' }
})

router.get('/models', async (ctx) => {
  const apiKey = process.env.OPENAI_API_KEY
  const baseUrl = (process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '')
  if (!apiKey) {
    ctx.status = 500
    ctx.body = { error: 'OPENAI_API_KEY 未配置' }
    return
  }
  try {
    const response = await fetch(`${baseUrl}/models`, { headers: { Authorization: `Bearer ${apiKey}` } })
    ctx.status = response.status
    ctx.body = { baseUrl, data: (await response.text()).slice(0, 12000) }
  } catch (error) {
    ctx.status = 502
    ctx.body = { error: error instanceof Error ? error.message : '模型服务连接失败' }
  }
})

router.post('/chat', async (ctx) => {
  try {
    const messages = getMessages(ctx.request.body as { message?: string; messages?: ChatMessage[] })
    ctx.body = { text: await getChatReply(messages), provider: 'model' }
  } catch (error) {
    ctx.status = 502
    ctx.body = { error: error instanceof Error ? error.message : '回答生成失败' }
  }
})

router.get('/virtual-human/session', async (ctx) => {
  try {
    ctx.body = await createVirtualHumanSession()
  } catch (error) {
    ctx.status = 503
    ctx.body = { error: error instanceof Error ? error.message : '虚拟人服务不可用' }
  }
})

app.use(router.routes()).use(router.allowedMethods())

const spec = swaggerJSDoc({
  definition: {
    openapi: '3.0.0',
    info: { title: 'Vita Chat API', version: '1.0.0' },
    paths: {
      '/api/health': { get: { summary: '服务健康检查', responses: { 200: { description: '服务可用' } } } },
      '/api/chat': { post: { summary: '文本健康咨询', responses: { 200: { description: 'LLM 回复文本' } } } },
    },
  },
  apis: ['server/index.ts'],
})
app.use(swaggerUi.serve).use(swaggerUi.setup(spec, { routePrefix: '/docs' }))

const server = http.createServer(app.callback())
const chatWss = new WebSocketServer({ noServer: true })
const asrWss = new WebSocketServer({ noServer: true })

chatWss.on('connection', (socket) => {
  socket.on('message', async (raw) => {
    try {
      const request = JSON.parse(raw.toString()) as StreamRequest
      const messages = getMessages({
        messages: request.messages,
        message: request.content,
      })
      await streamChat(messages, (delta) => {
        if (socket.readyState === 1) socket.send(JSON.stringify({ type: 'text', delta }))
      })
      if (socket.readyState === 1) socket.send(JSON.stringify({ type: 'done' }))
    } catch (error) {
      if (socket.readyState === 1) {
        socket.send(JSON.stringify({ type: 'error', error: error instanceof Error ? error.message : '回答生成失败' }))
      }
    }
  })
})

asrWss.on('connection', (client) => {
  if (!getYoudaoAsrConfig()) {
    client.send(
      JSON.stringify({
        type: 'error',
        error: '有道 ASR 未配置：请在 .env 填写 YOUDAO_APP_KEY、YOUDAO_APP_SECRET',
      }),
    )
    client.close()
    return
  }

  let upstream: ReturnType<typeof connectYoudaoAsr> | null = null
  let closed = false
  let headerSent = false
  const sealed = new Map<number, string>()
  let partialText = ''

  const sendClient = (payload: Record<string, unknown>) => {
    if (client.readyState === 1) client.send(JSON.stringify(payload))
  }

  const publishText = (isFinal = false) => {
    const text = `${[...sealed.values()].join('')}${partialText}`.trim()
    if (text) sendClient({ type: 'text', text, isFinal })
  }

  const cleanup = () => {
    if (closed) return
    closed = true
    try {
      upstream?.close()
    } catch {
      // ignore
    }
    upstream = null
  }

  try {
    upstream = connectYoudaoAsr('zh-CHS')
  } catch (error) {
    sendClient({ type: 'error', error: error instanceof Error ? error.message : 'ASR 连接失败' })
    client.close()
    return
  }

  upstream.on('open', () => {
    // wait for Youdao "started" before sending audio
  })

  upstream.on('message', (data, isBinary) => {
    if (isBinary) return
    const raw = data.toString()
    const parsed = parseYoudaoAsrMessage(raw)

    if (parsed.action === 'started') {
      if (!headerSent && upstream?.readyState === 1) {
        upstream.send(createWavHeader())
        headerSent = true
      }
      sendClient({ type: 'ready' })
      return
    }

    if (parsed.action === 'error') {
      sendClient({ type: 'error', error: parsed.message || `有道 ASR 错误 ${parsed.errorCode}` })
      cleanup()
      client.close()
      return
    }

    if (parsed.action === 'recognition') {
      partialText = ''
      for (const segment of parsed.segments) {
        if (segment.partial) partialText = segment.sentence
        else sealed.set(segment.segId, segment.sentence)
      }
      publishText(false)
    }
  })

  upstream.on('error', (error) => {
    sendClient({ type: 'error', error: error.message || '有道 ASR 连接异常' })
    cleanup()
    client.close()
  })

  upstream.on('close', () => {
    publishText(true)
    sendClient({ type: 'done' })
    cleanup()
    if (client.readyState === 1) client.close()
  })

  client.on('message', (raw, isBinary) => {
    if (!upstream || upstream.readyState !== 1) return

    if (!isBinary) {
      try {
        const message = JSON.parse(raw.toString()) as { type?: string }
        if (message.type === 'stop') {
          upstream.send(YOUDAO_END_FRAME)
        }
      } catch {
        // ignore
      }
      return
    }

    if (!headerSent) {
      upstream.send(createWavHeader())
      headerSent = true
    }
    const pcm = Buffer.isBuffer(raw) ? raw : Buffer.from(raw as ArrayBuffer)
    if (pcm.byteLength) upstream.send(pcm)
  })

  client.on('close', cleanup)
  client.on('error', cleanup)
})

server.on('upgrade', (request, socket, head) => {
  const pathname = request.url?.split('?')[0]
  if (pathname === '/ws/chat') {
    chatWss.handleUpgrade(request, socket, head, (client) => chatWss.emit('connection', client, request))
    return
  }
  if (pathname === '/ws/asr') {
    asrWss.handleUpgrade(request, socket, head, (client) => asrWss.emit('connection', client, request))
    return
  }
  socket.destroy()
})

const port = Number(process.env.PORT ?? 3001)
server.listen(port, () =>
  console.log(`Vita API: http://localhost:${port} | docs: /docs | ws: /ws/chat /ws/asr`),
)
