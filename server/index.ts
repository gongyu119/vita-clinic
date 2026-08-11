import http from 'node:http'
import { randomUUID } from 'node:crypto'
import 'dotenv/config'
import Koa from 'koa'
import Router from '@koa/router'
import bodyParser from 'koa-bodyparser'
import swaggerJSDoc from 'swagger-jsdoc'
import swaggerUi from 'swagger-ui-koa'
import { WebSocketServer } from 'ws'
import { createVirtualHumanSession } from './xfyunVirtualHuman.js'
import {
  buildSystemPromptWithKnowledge,
  composeKnowledgeReply,
  loadKnowledgeChunks,
} from './knowledge.js'
import {
  HOSPITAL_SYSTEM_PROMPT,
  buildHospitalFollowups,
  formatHospitalCatalogForPrompt,
  matchHospitals,
  type HospitalEntry,
} from './hospitals.js'
import { buildFollowups } from './followups.js'
import { createDanmaku, listDanmaku } from './danmaku.js'
import {
  YOUDAO_END_FRAME,
  connectYoudaoAsr,
  createWavHeader,
  getYoudaoAsrConfig,
  parseYoudaoAsrMessage,
} from './youdaoAsr.js'

type TextPart = { type: 'text'; text: string }
type ImagePart = { type: 'image_url'; image_url: { url: string } }
type ContentPart = TextPart | ImagePart
type MessageContent = string | ContentPart[]
type ChatMessage = { role: 'user' | 'assistant'; content: MessageContent }
type StreamRequest = {
  type: 'text'
  content?: string
  messages?: ChatMessage[]
  /** agent = 普通问诊；hospital = 导诊荐院（不给诊疗建议） */
  mode?: 'agent' | 'hospital'
}

type ChatResult = {
  text: string
  followups: string[]
  hospitals?: HospitalEntry[]
}

/** 小维人设；具体医疗要点由知识库检索注入 */
const SYSTEM_PROMPT = `你是 VITA CLINIC 医疗助手「小维」。用简明中文回答。
职责：健康咨询时给可执行建议；急症优先提醒急救。
边界：不确诊、不开方、不指导擅自改处方药；不确定就说明并建议就医。

按问题类型选用格式：
【闲聊/打招呼/自我介绍/非医疗】自然短答 1～3 句即可，不要列编号、不要背职责清单或免责声明。
【健康/医疗相关】先 1 句结论；再最多 5 条短要点（每条一行，用 1. 2. 3.）；最后 1 句追问或就医提醒。总字数约 180 字内。

禁止输出章节号、【§】、回答模板、知识库标题。不要把多段挤成一整段。
若用户发来图片：先读出关键文字/数值，再给通俗解释与就医建议；不确定处明确说明。`

const app = new Koa()
const router = new Router({ prefix: '/api' })
app.use(bodyParser({ jsonLimit: '8mb' }))

/** 每次进程启动唯一；前端据此判断是否清空浏览器内问诊缓存 */
const SERVER_BOOT_ID = randomUUID()

function contentText(content: MessageContent): string {
  if (typeof content === 'string') return content
  return content
    .filter((part): part is TextPart => part.type === 'text')
    .map((part) => part.text)
    .join('\n')
    .trim()
}

/** Hospital 匹配用：合并近几轮用户原话，避免追问「挂什么科」时丢掉症状上下文 */
function hospitalMatchQuery(messages: ChatMessage[]): string {
  const userTexts = messages
    .filter((m) => m.role === 'user')
    .slice(-8)
    .map((m) => contentText(m.content))
    .filter(Boolean)
  return userTexts.join('\n').trim()
}

/** 优先用最近一句匹配；最近一句没命中再回退历史（防止旧症状污染当前科室） */
function resolveHospitalMatches(messages: ChatMessage[], latest: string) {
  const latestHits = matchHospitals(latest)
  if (latestHits.length) return latestHits
  const history = hospitalMatchQuery(messages)
  if (history && history !== latest) return matchHospitals(history)
  return []
}

function hasImage(content: MessageContent): boolean {
  return Array.isArray(content) && content.some((part) => part.type === 'image_url')
}

function isValidMessage(item: unknown): item is ChatMessage {
  if (!item || typeof item !== 'object') return false
  const msg = item as ChatMessage
  if (msg.role !== 'user' && msg.role !== 'assistant') return false
  if (typeof msg.content === 'string') return true
  if (!Array.isArray(msg.content) || msg.content.length === 0) return false
  return msg.content.every(
    (part) =>
      (part.type === 'text' && typeof part.text === 'string') ||
      (part.type === 'image_url' && typeof part.image_url?.url === 'string'),
  )
}

function getMessages(body: { message?: string; messages?: ChatMessage[] }) {
  return Array.isArray(body.messages)
    ? body.messages.filter(isValidMessage)
    : body.message
      ? [{ role: 'user' as const, content: body.message }]
      : []
}

function fallbackReply(question: string) {
  if (/^(你好|您好|嗨|hi|hello|在吗)[\s!！。.？?]*$/i.test(question.trim())) {
    return '你好，我是小维。有健康问题可以直接问我。'
  }
  if (/我叫|我的名字|我是/.test(question) && !/疼|痛|病|药|睡|牙|咳|烧|感冒/.test(question)) {
    const name = question.match(/(?:我叫|我的名字是|我是)\s*([^\s，,。.!！？?]{1,12})/)?.[1]
    return name ? `你好${name}，有健康问题都可以和我说。` : '你好，有健康问题都可以和我说。'
  }
  if (/睡眠|失眠|睡不着/.test(question)) {
    return '可以先固定起床时间，睡前一小时减少屏幕和咖啡因。若持续两周以上或白天明显困倦，建议预约医生评估。'
  }
  if (/口腔|牙齿|牙龈/.test(question)) {
    return '建议每天刷牙两次、使用牙线，每 3 个月更换牙刷。牙龈持续出血、夜间牙痛或溃疡超过两周，请尽快看口腔科。'
  }
  if (/药物|用药|药品/.test(question)) {
    return '用药前先看说明书的用法用量与禁忌；不滥用抗菌药，不自行把别人的处方药拿来吃。慢病药不要擅自停药或加倍补服，有疑问咨询医生或药师。'
  }
  if (/发热|发烧|咳嗽|感冒|医疗常识/.test(question)) {
    return '日常注意洗手、规律睡眠与适度运动。轻度感冒可休息补水观察；若高热不退、呼吸困难、胸痛或症状加重，请及时就医。'
  }
  return '可以说说你想了解什么，我尽量简短帮你。'
}

function buildModelMessages(
  messages: ChatMessage[],
  withKnowledge: boolean,
  mode: 'agent' | 'hospital' = 'agent',
  hospitals: HospitalEntry[] = [],
) {
  const latest = contentText(messages.at(-1)?.content ?? '')
  let system = SYSTEM_PROMPT
  if (mode === 'hospital') {
    system = `${HOSPITAL_SYSTEM_PROMPT}

—— 可核对的公开医院信息（只能引用这些）——
${formatHospitalCatalogForPrompt(hospitals)}
`
  } else if (withKnowledge) {
    system = buildSystemPromptWithKnowledge(SYSTEM_PROMPT, latest)
  }
  return [{ role: 'system' as const, content: system }, ...messages.slice(-12)]
}

function llmRequestBody(
  messages: ChatMessage[],
  stream: boolean,
  withKnowledge: boolean,
  mode: 'agent' | 'hospital' = 'agent',
  hospitals: HospitalEntry[] = [],
) {
  return {
    model: process.env.OPENAI_MODEL ?? 'gpt-4o-mini',
    stream,
    // Seed 系列默认深度思考会拖慢首包到 40s+，导致前端 25s 超时
    thinking: { type: 'disabled' as const },
    messages: buildModelMessages(messages, withKnowledge, mode, hospitals),
    temperature: mode === 'hospital' ? 0.3 : 0.5,
    max_tokens: 320,
  }
}

function hospitalFallbackReply(question: string, hospitals: HospitalEntry[]) {
  if (!hospitals.length) {
    return 'Hospital 模式只提供公开就医信息。目前还不能从描述里锁定相关科室，请补充主要不适部位或症状（例如咳嗽发热、关节疼痛、皮疹、血压血糖等），我再帮你匹配可核对的医院与门诊信息。'
  }
  const deptHint = hospitals[0]?.department ?? '相关专科'
  const names = hospitals.map((h) => `${h.hospital}（${h.department}）`).join('、')
  if (/预约|挂号|怎么挂/.test(question)) {
    return `Hospital 模式只提供公开就医信息。可优先了解：${names}。预约请拨打卡片中的预约电话或通过医院官网/114，具体号源以医院当日公布为准。`
  }
  return `Hospital 模式不提供病情处置建议。根据你的描述，可先了解与「${deptHint}」相关的公开医院信息：${names}。下方卡片含地址、电话与医生名片，均可点开源页核对。`
}

async function getChatReply(
  messages: ChatMessage[],
  mode: 'agent' | 'hospital' = 'agent',
): Promise<ChatResult> {
  const latestMsg = messages.at(-1)
  const latest = contentText(latestMsg?.content ?? '')
  const vision = latestMsg ? hasImage(latestMsg.content) : false
  if (!latest && !vision) throw new Error('请输入问题或上传图片')

  if (mode === 'hospital') {
    const hospitals = resolveHospitalMatches(messages, latest)
    const followups = buildHospitalFollowups(hospitals)
    const apiKey = process.env.OPENAI_API_KEY
    if (!apiKey) {
      const text = hospitalFallbackReply(latest || '请看图片', hospitals)
      return { text, followups, hospitals }
    }
    const baseUrl = (process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '')
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(llmRequestBody(messages, false, false, 'hospital', hospitals)),
    })
    if (!response.ok) {
      throw new Error(`模型接口返回 ${response.status}：${(await response.text()).slice(0, 220)}`)
    }
    const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> }
    const text =
      data.choices?.[0]?.message?.content?.trim() || hospitalFallbackReply(latest, hospitals)
    return { text, followups, hospitals }
  }

  let text: string
  if (!vision) {
    const fromKb = composeKnowledgeReply(latest)
    if (fromKb) {
      console.info('[chat] source=knowledge', latest.slice(0, 40))
      text = fromKb
      return { text, followups: buildFollowups(latest) }
    }
  }

  console.info('[chat] source=llm', vision ? 'vision' : latest.slice(0, 40))
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    text = fallbackReply(latest || '请看图片')
    return { text, followups: buildFollowups(latest) }
  }

  const baseUrl = (process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '')
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(llmRequestBody(messages, false, false)),
  })
  if (!response.ok) {
    throw new Error(`模型接口返回 ${response.status}：${(await response.text()).slice(0, 220)}`)
  }
  const data = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> }
  text = data.choices?.[0]?.message?.content?.trim() || fallbackReply(latest || '请看图片')
  return { text, followups: buildFollowups(latest) }
}

async function streamChat(
  messages: ChatMessage[],
  onDelta: (delta: string) => void,
  mode: 'agent' | 'hospital' = 'agent',
): Promise<ChatResult> {
  const latestMsg = messages.at(-1)
  const latest = contentText(latestMsg?.content ?? '')
  const vision = latestMsg ? hasImage(latestMsg.content) : false
  if (!latest && !vision) throw new Error('请输入问题或上传图片')

  if (mode === 'hospital') {
    const matchQuery = hospitalMatchQuery(messages) || latest
    const hospitals = resolveHospitalMatches(messages, latest)
    const followups = buildHospitalFollowups(hospitals)
    console.info(
      '[chat] source=hospital',
      (latest || matchQuery).replace(/\s+/g, ' ').slice(0, 60),
      `n=${hospitals.length}`,
      hospitals.map((h) => h.department).join('|'),
    )
    const apiKey = process.env.OPENAI_API_KEY
    if (!apiKey) {
      const text = hospitalFallbackReply(latest || '请看图片', hospitals)
      for (const character of text) onDelta(character)
      return { text, followups, hospitals }
    }

    const baseUrl = (process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '')
    const started = Date.now()
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
      body: JSON.stringify(llmRequestBody(messages, true, false, 'hospital', hospitals)),
    })
    if (!response.ok || !response.body) {
      throw new Error(`模型接口返回 ${response.status}：${(await response.text()).slice(0, 220)}`)
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    let text = ''
    while (true) {
      const { value, done } = await reader.read()
      buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done })
      const lines = buffer.split('\n')
      buffer = lines.pop() ?? ''
      for (const line of lines) {
        if (!line.startsWith('data:')) continue
        const payload = line.slice(5).trim()
        if (payload === '[DONE]') {
          console.info('[chat] hospital llm done', `${Date.now() - started}ms`)
          if (!text.trim()) text = hospitalFallbackReply(latest, hospitals)
          return { text, followups, hospitals }
        }
        try {
          const data = JSON.parse(payload) as {
            choices?: Array<{ delta?: { content?: string } }>
          }
          const delta = data.choices?.[0]?.delta?.content
          if (delta) {
            text += delta
            onDelta(delta)
          }
        } catch {
          // Ignore incomplete SSE data.
        }
      }
      if (done) {
        if (!text.trim()) text = hospitalFallbackReply(latest, hospitals)
        return { text, followups, hospitals }
      }
    }
  }

  // 有图 → 直接走多模态模型；无图且知识库命中 → 知识库
  if (!vision) {
    const fromKb = composeKnowledgeReply(latest)
    if (fromKb) {
      console.info('[chat] source=knowledge', latest.slice(0, 40))
      for (const character of fromKb) onDelta(character)
      return { text: fromKb, followups: buildFollowups(latest) }
    }
  }

  console.info('[chat] source=llm', vision ? 'vision' : latest.slice(0, 40))
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    const text = fallbackReply(latest || '请看图片')
    for (const character of text) onDelta(character)
    return { text, followups: buildFollowups(latest) }
  }

  const baseUrl = (process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1').replace(/\/$/, '')
  const started = Date.now()
  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
    body: JSON.stringify(llmRequestBody(messages, true, false)),
  })
  if (!response.ok || !response.body) {
    throw new Error(`模型接口返回 ${response.status}：${(await response.text()).slice(0, 220)}`)
  }

  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  let gotToken = false
  let text = ''
  while (true) {
    const { value, done } = await reader.read()
    buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done })
    const lines = buffer.split('\n')
    buffer = lines.pop() ?? ''
    for (const line of lines) {
      if (!line.startsWith('data:')) continue
      const payload = line.slice(5).trim()
      if (payload === '[DONE]') {
        console.info(
          '[chat] llm done',
          `${Date.now() - started}ms`,
          gotToken ? 'hasToken' : 'noToken',
        )
        return { text, followups: buildFollowups(latest) }
      }
      try {
        const data = JSON.parse(payload) as {
          choices?: Array<{ delta?: { content?: string; reasoning_content?: string } }>
        }
        const delta = data.choices?.[0]?.delta?.content
        if (delta) {
          if (!gotToken) {
            gotToken = true
            console.info('[chat] llm first_token', `${Date.now() - started}ms`)
          }
          text += delta
          onDelta(delta)
        }
      } catch {
        // Ignore incomplete SSE data.
      }
    }
    if (done) {
      console.info(
        '[chat] llm stream_end',
        `${Date.now() - started}ms`,
        gotToken ? 'hasToken' : 'noToken',
      )
      return { text, followups: buildFollowups(latest) }
    }
  }
}

router.get('/health', (ctx) => {
  ctx.body = {
    ok: true,
    service: 'vita-chat-server',
    bootId: SERVER_BOOT_ID,
    knowledgeChunks: loadKnowledgeChunks().length,
  }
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
    const response = await fetch(`${baseUrl}/models`, {
      headers: { Authorization: `Bearer ${apiKey}` },
    })
    ctx.status = response.status
    ctx.body = { baseUrl, data: (await response.text()).slice(0, 12000) }
  } catch (error) {
    ctx.status = 502
    ctx.body = { error: error instanceof Error ? error.message : '模型服务连接失败' }
  }
})

router.post('/chat', async (ctx) => {
  try {
    const body = ctx.request.body as {
      message?: string
      messages?: ChatMessage[]
      mode?: 'agent' | 'hospital'
    }
    const mode = body.mode === 'hospital' ? 'hospital' : 'agent'
    const messages = getMessages(body)
    const result = await getChatReply(messages, mode)
    ctx.body = {
      text: result.text,
      followups: result.followups,
      hospitals: result.hospitals ?? [],
      provider: mode === 'hospital' ? 'hospital' : 'model',
    }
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

router.get('/danmaku', (ctx) => {
  const videoId = String(ctx.query.videoId ?? '').trim()
  if (!videoId) {
    ctx.status = 400
    ctx.body = { error: 'videoId 必填' }
    return
  }
  ctx.body = { items: listDanmaku(videoId) }
})

router.post('/danmaku', (ctx) => {
  const result = createDanmaku(ctx.request.body as Parameters<typeof createDanmaku>[0])
  if (!result.ok) {
    ctx.status = 400
    ctx.body = { error: result.error }
    return
  }
  ctx.body = result.item
})

app.use(router.routes()).use(router.allowedMethods())

const spec = swaggerJSDoc({
  definition: {
    openapi: '3.0.0',
    info: { title: 'Vita Chat API', version: '1.0.0' },
    paths: {
      '/api/health': {
        get: { summary: '服务健康检查', responses: { 200: { description: '服务可用' } } },
      },
      '/api/chat': {
        post: { summary: '文本健康咨询', responses: { 200: { description: 'LLM 回复文本' } } },
      },
      '/api/danmaku': {
        get: {
          summary: '按视频拉取弹幕',
          parameters: [
            { name: 'videoId', in: 'query', required: true, schema: { type: 'string' } },
          ],
          responses: { 200: { description: '弹幕列表' } },
        },
        post: {
          summary: '发送弹幕（服务端敏感词过滤）',
          responses: { 200: { description: '入库后的弹幕' } },
        },
      },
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
      const mode = request.mode === 'hospital' ? 'hospital' : 'agent'
      const messages = getMessages({
        messages: request.messages,
        message: request.content,
      })
      const result = await streamChat(
        messages,
        (delta) => {
          if (socket.readyState === 1) socket.send(JSON.stringify({ type: 'text', delta }))
        },
        mode,
      )
      if (socket.readyState === 1 && result.hospitals?.length) {
        socket.send(JSON.stringify({ type: 'hospitals', items: result.hospitals }))
      }
      if (socket.readyState === 1 && result.followups.length) {
        socket.send(JSON.stringify({ type: 'followups', items: result.followups }))
      }
      if (socket.readyState === 1) socket.send(JSON.stringify({ type: 'done' }))
    } catch (error) {
      if (socket.readyState === 1) {
        socket.send(
          JSON.stringify({
            type: 'error',
            error: error instanceof Error ? error.message : '回答生成失败',
          }),
        )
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
    const sealedText = [...sealed.entries()]
      .sort(([a], [b]) => a - b)
      .map(([, sentence]) => sentence)
      .join('')
    const text = `${sealedText}${partialText}`.trim()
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
      // 空帧不要清掉当前 partial，否则输入框会闪一下又变空
      if (parsed.segments.length === 0) return

      let nextPartial = ''
      let hasPartial = false
      for (const segment of parsed.segments) {
        if (segment.partial) {
          nextPartial = segment.sentence
          hasPartial = true
        } else {
          sealed.set(segment.segId, segment.sentence)
        }
      }
      partialText = hasPartial ? nextPartial : ''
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
    chatWss.handleUpgrade(request, socket, head, (client) =>
      chatWss.emit('connection', client, request),
    )
    return
  }
  if (pathname === '/ws/asr') {
    asrWss.handleUpgrade(request, socket, head, (client) =>
      asrWss.emit('connection', client, request),
    )
    return
  }
  socket.destroy()
})

const port = Number(process.env.PORT ?? 3001)
server.listen(port, () =>
  console.log(`Vita API: http://localhost:${port} | docs: /docs | ws: /ws/chat /ws/asr`),
)
