/** 问诊 ↔ 科普视频 ↔ 3D 展厅 的主题匹配与跳转文案 */

export type VideoChapterLink = {
  startAt: number
  title: string
}

export type HallExhibitLink = {
  id: string
  name: string
}

/** 与 RecordsPage / AgentsPage 章节时间点保持一致 */
export const VIDEO_CHAPTERS: Array<VideoChapterLink & { tips: RegExp }> = [
  {
    startAt: 0,
    title: '开场欢迎',
    tips: /开场|欢迎|科普视频|认识小维科普/,
  },
  {
    startAt: 6.2,
    title: '智慧医院',
    tips: /智慧医院|数字医院|改变问诊|线上问诊方式/,
  },
  {
    startAt: 13.7,
    title: '数据汇聚',
    tips: /检查报告|化验单|影像报告|数据汇聚|病历|报告单/,
  },
  {
    startAt: 23.6,
    title: '认识小维',
    tips: /认识小维|数字人|智能助手|语音问诊|听懂你/,
  },
  {
    startAt: 29.1,
    title: '安全边界',
    tips: /安全边界|不确诊|不开方|不能开药|免责|仅供参考|科普边界/,
  },
  {
    startAt: 37.4,
    title: '就医分层',
    tips: /就医分层|急症|急诊|红旗|要不要去医院|立刻就医|分诊/,
  },
  {
    startAt: 50.9,
    title: '开始体验',
    tips: /开始体验|怎么用|如何体验|试用/,
  },
]

const HALL_ALIASES: Array<HallExhibitLink & { tips: RegExp }> = [
  {
    id: 'bed',
    name: '电动病床',
    tips: /电动病床|病床|护理床|hospital\s*bed/i,
  },
  {
    id: 'iv',
    name: '输液架',
    tips: /输液架|点滴架|挂瓶|iv\s*stand/i,
  },
  {
    id: 'mri',
    name: 'MRI 扫描仪',
    tips: /\bmri\b|磁共振|核磁/i,
  },
  {
    id: 'monitor',
    name: '心电监护',
    tips: /心电监护|监护仪|生命体征监护|patient\s*monitor/i,
  },
  {
    id: 'aed',
    name: '除颤仪',
    tips: /除颤|aed|心肺复苏|cpr/i,
  },
  {
    id: 'o2',
    name: '氧气瓶',
    tips: /氧气瓶|氧气罐|供氧|氧疗|oxygen/i,
  },
  {
    id: 'wheelchair',
    name: '医用轮椅',
    tips: /轮椅|wheelchair/i,
  },
  {
    id: 'nurse',
    name: '护士工作站',
    tips: /护士站|护士工作站|护理站|nurse\s*station/i,
  },
]

const TOUR_INTENT =
  /带我(去)?(看看|看一下|参观|逛)|去展厅(看看|看一下|逛)?|打开展厅|展厅里看看|带我逛(逛)?展厅|我想看(看)?展厅/

export function getExhibitDisplayName(id: string): string {
  return HALL_ALIASES.find((item) => item.id === id)?.name ?? id
}

export function buildHallConsultPrompt(exhibitId: string, exhibitName?: string): string {
  const name = exhibitName?.trim() || getExhibitDisplayName(exhibitId)
  return `我刚在 3D 展厅看了「${name}」，请结合这台设备说明它的用途、常见使用场景，以及普通人需要了解的注意事项。`
}

/** 从文本匹配相关科普章节（最多 2 条） */
export function matchVideoChapters(text: string): VideoChapterLink[] {
  const q = text.trim()
  if (!q) return []
  const hits: VideoChapterLink[] = []
  for (const chapter of VIDEO_CHAPTERS) {
    if (!chapter.tips.test(q)) continue
    hits.push({ startAt: chapter.startAt, title: chapter.title })
    if (hits.length >= 2) break
  }
  return hits
}

/** 从文本匹配相关展厅器材（最多 2 条） */
export function matchHallExhibits(text: string): HallExhibitLink[] {
  const q = text.trim()
  if (!q) return []
  const hits: HallExhibitLink[] = []
  for (const item of HALL_ALIASES) {
    if (!item.tips.test(q)) continue
    hits.push({ id: item.id, name: item.name })
    if (hits.length >= 2) break
  }
  return hits
}

/**
 * 识别「去展厅看 XX」类意图。
 * 返回 exhibit；若只说打开展厅未点名器材，id 为空串。
 */
export function parseHallTourIntent(text: string): HallExhibitLink | null {
  const q = text.trim()
  if (!q) return null

  const exhibits = matchHallExhibits(q)
  const wantsTour = TOUR_INTENT.test(q) || /带我看看|带我看一下|去看看/.test(q)

  if (wantsTour && exhibits[0]) return exhibits[0]
  if (TOUR_INTENT.test(q)) return { id: '', name: '医疗器械展厅' }

  // 「看看心电监护仪长什么样」也算导览意图
  if (exhibits[0] && /(长什么样|在哪|在展厅|现场看看|实物)/.test(q)) {
    return exhibits[0]
  }

  return null
}
