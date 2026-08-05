import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

export type KnowledgeChunk = {
  id: string
  title: string
  text: string
  source: string
}

export type ScoredChunk = { chunk: KnowledgeChunk; score: number }

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const KNOWLEDGE_DIR = path.join(__dirname, 'knowledge')

/** 有命中且分数达到此阈值 → 走知识库；否则走大模型 */
const KB_MIN_SCORE = 6
/** 用户可见建议条数上限 */
const MAX_TIPS = 5
/** 单条建议最长字数 */
const TIP_MAX_CHARS = 42

let chunksCache: KnowledgeChunk[] | null = null

/** 内部说明 / 模板 / 索引，不进入检索与回复 */
const SKIP_TITLE = /页面对应问法|文档维护|试用稿|隐私与表达|回答模板|回答结构|助手定位|文档维护/

function splitMarkdown(source: string, content: string): KnowledgeChunk[] {
  const parts = content.split(/\n(?=##\s+)/)
  const result: KnowledgeChunk[] = []
  let index = 0

  for (const part of parts) {
    const trimmed = part.trim()
    if (!trimmed || trimmed.length < 40) continue

    const titleMatch = trimmed.match(/^##\s+(.+)$/m)
    if (!titleMatch) continue
    const title = titleMatch[1].trim()
    if (SKIP_TITLE.test(title)) continue

    const body = trimmed.replace(/^##\s+.+$/m, '').trim()
    if (body.length < 30) continue

    const subParts = body
      .split(/\n(?=###\s+)/)
      .map((s) => s.trim())
      .filter(Boolean)
    // 有小节标题时一律切开，避免「症状速查」整章倾倒
    if (subParts.length > 1) {
      for (const sub of subParts) {
        if (sub.length < 30) continue
        const subTitle = sub.match(/^###\s+(.+)$/m)?.[1]?.trim()
        if (subTitle && SKIP_TITLE.test(subTitle)) continue
        result.push({
          id: `${source}-${index++}`,
          title: subTitle ? `${title} / ${subTitle}` : title,
          text: sub.slice(0, 900),
          source,
        })
      }
    } else {
      result.push({
        id: `${source}-${index++}`,
        title,
        text: trimmed.slice(0, 900),
        source,
      })
    }
  }

  return result
}

export function loadKnowledgeChunks(force = false): KnowledgeChunk[] {
  if (chunksCache && !force) return chunksCache

  if (!fs.existsSync(KNOWLEDGE_DIR)) {
    chunksCache = []
    return chunksCache
  }

  const files = fs.readdirSync(KNOWLEDGE_DIR).filter((name) => name.endsWith('.md'))
  const all: KnowledgeChunk[] = []
  for (const file of files) {
    const full = path.join(KNOWLEDGE_DIR, file)
    const content = fs.readFileSync(full, 'utf8')
    all.push(...splitMarkdown(file, content))
  }

  chunksCache = all
  return all
}

function tokenize(text: string): string[] {
  const normalized = text.toLowerCase()
  const parts = normalized.match(/[\u4e00-\u9fff]{2,}|[a-z0-9]{2,}/g) ?? []
  return [...new Set(parts)]
}

/** 口语 → 知识库用词，避免「头疼」对不上「头痛」 */
const SYNONYMS: Array<{ test: RegExp; add: string[] }> = [
  { test: /头疼|头痛/, add: ['头痛', '头疼'] },
  { test: /感冒|着凉/, add: ['感冒', '咳嗽', '发热'] },
  { test: /发烧|发热|发烫/, add: ['发热', '发烧'] },
  { test: /拉肚子|腹泻|拉稀/, add: ['腹泻', '腹痛'] },
  { test: /睡不着|失眠|睡眠/, add: ['睡眠', '失眠'] },
  { test: /牙疼|牙痛|牙龈/, add: ['口腔', '牙齿', '牙龈'] },
]

function expandQuery(query: string): string {
  const extras: string[] = []
  for (const rule of SYNONYMS) {
    if (rule.test.test(query)) extras.push(...rule.add)
  }
  return extras.length ? `${query} ${extras.join(' ')}` : query
}

/** 主题加权：问法/症状 → 知识库标题关键词 */
export const QUERY_BOOSTS: Array<{ test: RegExp; boostTerms: string[] }> = [
  { test: /医疗常识/, boostTerms: ['医疗常识', '§A', '常识包'] },
  { test: /药物|用药|药品/, boostTerms: ['药物使用', '§B', '用药安全', '退热'] },
  { test: /口腔|牙齿|牙龈|刷牙|口臭/, boostTerms: ['口腔护理', '§C'] },
  { test: /基础健康问诊|做一次.*问诊/, boostTerms: ['基础健康问诊', '§D'] },
  { test: /睡眠|失眠|睡不着/, boostTerms: ['睡眠', '§E', '睡眠卫生'] },
  { test: /是否需要就医|要不要去医院|判断.*就医/, boostTerms: ['就医判断', '§F', '急症红旗'] },
  { test: /感冒|咳嗽|发烧|发热|流感/, boostTerms: ['发热', '咳嗽', '感冒'] },
  { test: /头痛|头疼|偏头痛/, boostTerms: ['头痛', '头疼'] },
  { test: /腹痛|腹泻|拉肚子|恶心|呕吐/, boostTerms: ['腹痛', '腹泻'] },
  { test: /血压|高血压/, boostTerms: ['血压', '高血压'] },
  { test: /血糖|糖尿病/, boostTerms: ['血糖', '糖尿病'] },
  { test: /皮疹|过敏/, boostTerms: ['皮疹', '过敏'] },
  { test: /体检|肝功|血脂|血常规/, boostTerms: ['体检', '检验', '肝功', '血脂'] },
]

function stripMdNoise(text: string) {
  return text
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*/g, '')
    .replace(/^>\s?.+$/gm, '')
    .replace(/对应按钮[：:].*$/gm, '')
    .replace(/标准问法[：:].*$/gm, '')
    .replace(/开场可直接输出的[「"].*?[」"]/g, '')
    .replace(/回答模板[\s\S]*/i, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function simplifyTip(raw: string): string {
  let tip = raw
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .replace(/（.*?）/g, (m) => (m.length <= 10 ? m : ''))
    .trim()
  // 「标题：内容」保留短标题
  const colon = tip.match(/^(.{1,12})[：:]\s*(.+)$/)
  if (colon) tip = `${colon[1]}：${colon[2]}`
  if (tip.length > TIP_MAX_CHARS) tip = `${tip.slice(0, TIP_MAX_CHARS - 1)}…`
  return tip
}

function isTipNoise(tip: string): boolean {
  // 纯章节名、过短、或「3.1 发热」这类标题残留
  if (tip.length < 6) return true
  if (/^(常见症状|医疗常识|睡眠专题|就医判断|开场|收尾|追问|常识包|护理包|安全包)/.test(tip))
    return true
  if (/^\d+(\.\d+)?\s+\S{1,8}$/.test(tip)) return true
  return false
}

/** 从片段抽出最多 MAX_TIPS 条可执行要点 */
function extractTips(text: string): string[] {
  const cleaned = stripMdNoise(text)

  const numbered = [
    ...cleaned.matchAll(/(?:^|\n)\s*\d+[.、．]\s*(.+?)(?=(?:\n\s*\d+[.、．])|\n\n|$)/gs),
  ]
    .map((m) => simplifyTip(m[1]))
    .filter((t) => !isTipNoise(t))

  if (numbered.length >= 2) return numbered.slice(0, MAX_TIPS)

  const bullets = [...cleaned.matchAll(/(?:^|\n)\s*[-*•]\s*(.+)/g)]
    .map((m) => simplifyTip(m[1]))
    .filter((t) => !isTipNoise(t))

  if (bullets.length >= 1) return bullets.slice(0, MAX_TIPS)

  // 兜底：按句号切短句
  const sentences = cleaned
    .replace(/\n+/g, ' ')
    .split(/[。；;]/)
    .map((s) => simplifyTip(s))
    .filter((s) => !isTipNoise(s) && s.length >= 8)
  return sentences.slice(0, Math.min(3, MAX_TIPS))
}

export function retrieveKnowledgeScored(query: string, topK = 1): ScoredChunk[] {
  const chunks = loadKnowledgeChunks()
  if (!chunks.length) return []

  const searchQuery = expandQuery(query)
  const tokens = tokenize(searchQuery)
  const scored = chunks
    .filter((chunk) => !SKIP_TITLE.test(chunk.title))
    .map((chunk) => {
      const hay = `${chunk.title}\n${chunk.text}`.toLowerCase()
      let score = 0
      for (const token of tokens) {
        if (hay.includes(token)) score += token.length >= 3 ? 3 : 2
        if (chunk.title.toLowerCase().includes(token)) score += 5
      }
      for (const rule of QUERY_BOOSTS) {
        if (!rule.test.test(query) && !rule.test.test(searchQuery)) continue
        for (const term of rule.boostTerms) {
          if (hay.includes(term.toLowerCase())) score += 12
        }
      }
      // 仅在已有相关分时，再给「开场包」加分，避免无关问题误命中
      if (
        score > 0 &&
        /开场|要点包|护理包|安全包|常识包|三步判断|睡眠卫生|症状速查/.test(chunk.title)
      ) {
        score += 16
      }
      if (score > 0 && /\|.*\|/.test(chunk.text) && chunk.text.includes('----------')) score -= 10
      return { chunk, score }
    })

  return scored
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, topK)
}

export function retrieveKnowledge(query: string, topK = 1): KnowledgeChunk[] {
  return retrieveKnowledgeScored(query, topK).map((item) => item.chunk)
}

/**
 * 策略：知识库有足够相关内容 → 直接给出简洁分条建议；
 * 否则返回 null，由调用方改走大模型。
 */
export function composeKnowledgeReply(query: string): string | null {
  const hits = retrieveKnowledgeScored(query, 1)
  if (!hits.length || hits[0].score < KB_MIN_SCORE) return null

  const tips = extractTips(hits[0].chunk.text)
  if (!tips.length) return null

  const lines = tips.map((tip, i) => `${i + 1}. ${tip}`)

  return [
    '根据知识库，建议如下：',
    '',
    ...lines,
    '',
    '以上为健康科普，不替代面诊。加重请及时就医。',
  ].join('\n')
}

export function buildSystemPromptWithKnowledge(basePrompt: string, query: string): string {
  const hits = retrieveKnowledge(query, 1)
  if (!hits.length) {
    return `${basePrompt}

【知识库】未命中。用通用医疗常识简短回答，不确定就说明并建议就医。`
  }

  const tips = extractTips(hits[0].text)
  const excerpt = tips.length
    ? tips.map((t, i) => `${i + 1}. ${t}`).join('\n')
    : stripMdNoise(hits[0].text).slice(0, 280)

  return `${basePrompt}

【知识库要点】只转述下列要点，不要扩写，不要输出章节名或模板字样：

${excerpt}`
}
