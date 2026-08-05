/** 科普视频健康小测题库（标准答案只存于此，前端提交后本地判题） */

export type QuizOptionKey = 'A' | 'B' | 'C' | 'D'

export type QuizTopicId =
  'boundary' | 'hospital' | 'report' | 'device' | 'describe' | 'triage' | 'practice'

export const QUIZ_TOPIC_LABEL: Record<QuizTopicId, string> = {
  boundary: '安全边界',
  hospital: '智慧医院',
  report: '报告指标',
  device: '器材认知',
  describe: '怎么提问',
  triage: '就医分层',
  practice: '学以致用',
}

export type QuizQuestion = {
  id: string
  /** 相关视频章节下标（跳转回看 / 展厅） */
  chapterIndex: number
  topic: QuizTopicId
  stem: string
  options: { key: QuizOptionKey; text: string }[]
  /** 标准答案：仅题库持有 */
  answer: QuizOptionKey
  explainWrong: string
  explainRight: string
  consultPrompt: string
}

export type QuizAnswerRecord = {
  questionId: string
  choice: QuizOptionKey
  correct: boolean
}

export type PlanAction = 'video' | 'hall' | 'consult' | 'quiz'

export type PlanDay = {
  day: number
  title: string
  detail: string
  action: PlanAction
  /** 视频章节起点秒数 */
  videoStart?: number
  hallId?: string
  consultPrompt?: string
}

export const VIDEO_QUIZ: QuizQuestion[] = [
  {
    id: 'q-ch0-boundary',
    chapterIndex: 0,
    topic: 'boundary',
    stem: '关于医疗智能体，下面哪句更准确？',
    options: [
      { key: 'A', text: '可以代替医生确诊并开药' },
      { key: 'B', text: '主要用于梳理症状、给就医准备建议，不替代医生' },
      { key: 'C', text: '只要说得清楚，就能给出正式诊断证明' },
      { key: 'D', text: '只适合娱乐聊天，没有任何参考价值' },
    ],
    answer: 'B',
    explainWrong:
      '智能体是辅助工具：帮你把问题问清楚、建议说清楚，但不能确诊、开方或替代线下诊疗。',
    explainRight: '开场就定好预期：辅助问诊准备，最终仍以专业医护为准。',
    consultPrompt: '我刚做完科普开场小测，请用三句话说明医疗智能体能做什么、不能做什么。',
  },
  {
    id: 'q-ch1-hospital',
    chapterIndex: 1,
    topic: 'hospital',
    stem: '智慧医院 / 数字化问诊流程里，普通人最该记住的是？',
    options: [
      { key: 'A', text: '线上流程越快，就越不需要再去医院' },
      { key: 'B', text: '效率提升了，但关键诊疗决策仍需专业医护' },
      { key: 'C', text: '有了智能分诊，急症也可以先在家观察一天' },
      { key: 'D', text: '数字化后纸质报告和线下沟通都不重要了' },
    ],
    answer: 'B',
    explainWrong: '数字化提高效率与便利，并不改变「诊疗责任在医护」；急症更要及时线下处理。',
    explainRight: '智慧医院改变的是流程体验，不是把医生换成算法。',
    consultPrompt: '智慧医院和传统线下问诊相比，普通人最该注意什么？',
  },
  {
    id: 'q-ch2-report',
    chapterIndex: 2,
    topic: 'report',
    stem: '看不懂体检 / 检查报告时，更合适的做法是？',
    options: [
      { key: 'A', text: '只看升高或降低就自行停药、加药' },
      { key: 'B', text: '把关键指标、参考范围和自身情况描述清楚，再寻求解释与就医建议' },
      { key: 'C', text: '只要有一项异常就等于确诊重病' },
      { key: 'D', text: '报告看不懂就不用管，等下次再说' },
    ],
    answer: 'B',
    explainWrong: '指标异常需要结合情境理解；描述清楚再问，比自己对号入座或完全忽视更稳妥。',
    explainRight: '说清指标与疑问，智能体或医护才能给出更有用的解释。',
    consultPrompt: '体检报告里有些指标看不懂，我该怎样向你描述，才能得到更有用的解释？',
  },
  {
    id: 'q-ch2-monitor',
    chapterIndex: 2,
    topic: 'device',
    stem: '心电监护仪对普通人而言，更接近哪种理解？',
    options: [
      { key: 'A', text: '家用玩具，数据可以当正式诊断依据' },
      { key: 'B', text: '临床用来持续观察生命体征；异常需结合医护判断，不能自行下诊断' },
      { key: 'C', text: '只有手术室才会用到，门诊和病房用不到' },
      { key: 'D', text: '数值一波动就必须立刻自己调整用药' },
    ],
    answer: 'B',
    explainWrong:
      '监护仪帮助观察趋势，正式判断与处置仍由医护完成；展厅设备也是帮助你认识场景，不是自学开方。',
    explainRight: '认识设备用途，有助于理解住院/急症场景里医护在看什么。',
    consultPrompt: '心电监护仪对普通人有什么意义？什么情况下会用到？',
  },
  {
    id: 'q-ch3-describe',
    chapterIndex: 3,
    topic: 'describe',
    stem: '向智能体描述不适时，哪组信息更有帮助？',
    options: [
      { key: 'A', text: '只说「不舒服」三个字就够了' },
      { key: 'B', text: '时间、部位、程度，以及有没有伴随症状' },
      { key: 'C', text: '先报一个自己查到的病名，让它确认即可' },
      { key: 'D', text: '尽量用最专业的术语，哪怕自己也不确定' },
    ],
    answer: 'B',
    explainWrong: '说清时间、部位与伴随症状，分诊建议才更靠谱；先贴病名反而容易带偏。',
    explainRight: '描述越具体，助手越能帮你梳理观察或就医方向。',
    consultPrompt: '这两天喉咙痛、有点低烧，请帮我梳理一下该观察还是就医。',
  },
  {
    id: 'q-ch4-safety',
    chapterIndex: 4,
    topic: 'boundary',
    stem: '医疗智能体的安全边界，下面哪项正确？',
    options: [
      { key: 'A', text: '可以确诊、开方，必要时可替代急诊' },
      { key: 'B', text: '不确诊、不开方、不替代医生；不确定时及时线下就医' },
      { key: 'C', text: '只要对话语气很肯定，就可以当作医嘱执行' },
      { key: 'D', text: '边界只写在说明书里，实际对话不受限制' },
    ],
    answer: 'B',
    explainWrong: '安全边界是硬规则：不确诊、不开方、不替代医生；红旗症状要优先线下处理。',
    explainRight: '记住三不：不确诊、不开方、不替代医生。',
    consultPrompt: '请明确说明你作为医疗智能体的能力边界，以及什么情况下必须去医院。',
  },
  {
    id: 'q-ch5-triage',
    chapterIndex: 5,
    topic: 'triage',
    stem: '胸闷并伴随出冷汗时，更合理的处理是？',
    options: [
      { key: 'A', text: '先在家观察一两天，再决定要不要就医' },
      { key: 'B', text: '按「红旗/急症」优先处理，尽快寻求紧急医疗帮助' },
      { key: 'C', text: '先吃点止痛药，等智能体给出确诊再说' },
      { key: 'D', text: '只要年纪轻就一定是没事，可以忽略' },
    ],
    answer: 'B',
    explainWrong:
      '胸闷+出冷汗属于需要严肃对待的警示信号，应按急症路径处理，不要硬扛或等「确诊文案」。',
    explainRight: '就医分层的关键：急症优先，红旗症状不要拖。',
    consultPrompt: '胸闷伴随出冷汗算不算需要立刻急诊？请按就医分层说明。',
  },
  {
    id: 'q-ch5-aed',
    chapterIndex: 5,
    topic: 'device',
    stem: '展厅里的除颤仪（AED）相关认知，哪项更合适？',
    options: [
      { key: 'A', text: '只是展示模型，现实中公众场所不会配备' },
      {
        key: 'B',
        text: '用于心脏骤停等紧急场景；普通人应了解位置与呼救流程，正式操作按现场指引/培训',
      },
      { key: 'C', text: '胸闷时可以先自行电击试试看' },
      { key: 'D', text: '有了 AED 就不需要再打急救电话' },
    ],
    answer: 'B',
    explainWrong:
      'AED 是急救设备，不是日常自测工具；发现危急情况应先呼救，并按设备语音/培训指引操作。',
    explainRight: '认识 AED 是为了急症场景下更快找到设备和正确求助。',
    consultPrompt:
      '请用普通人能听懂的话，说明 AED（除颤仪）在什么情况下会被用到，以及我该如何正确求助。',
  },
  {
    id: 'q-ch6-next',
    chapterIndex: 6,
    topic: 'practice',
    stem: '看完科普后，更推荐的下一步是？',
    options: [
      { key: 'A', text: '立刻要求智能体给出确诊证明' },
      { key: 'B', text: '带着具体问题去数字人问诊，或去展厅认识相关设备' },
      { key: 'C', text: '把视频里的建议当成处方执行' },
      { key: 'D', text: '再也不需要了解线下就医流程' },
    ],
    answer: 'B',
    explainWrong: '学完是为了更好提问与就医准备，不是跳过医护；可以去问诊或展厅继续体验。',
    explainRight: '学完即用：问诊提具体问题，展厅认识设备。',
    consultPrompt: '我想开始体验数字人问诊，请先问我三个最关键的问题。',
  },
  {
    id: 'q-observe-vs-clinic',
    chapterIndex: 5,
    topic: 'triage',
    stem: '普通感冒、低烧、精神尚可时，更接近哪一层处理？',
    options: [
      { key: 'A', text: '一律按急诊处理，立刻呼叫救护车' },
      { key: 'B', text: '可先观察与自我护理，若加重或出现红旗症状再及时就医' },
      { key: 'C', text: '完全不用管，拖到自己好为止' },
      { key: 'D', text: '先让智能体确诊是哪种病毒再决定' },
    ],
    answer: 'B',
    explainWrong:
      '就医分层不是「全去急诊」或「全不理」：轻症可观察，加重或红旗症状要升级处理；智能体不能确诊病原。',
    explainRight: '观察 / 门诊 / 急诊分层，按严重程度选择路径。',
    consultPrompt: '请按观察、门诊、急诊三层，举例说明普通人遇到发热时该怎么判断。',
  },
]

export function gradeQuiz(
  question: QuizQuestion,
  choice: QuizOptionKey,
): { correct: boolean; explanation: string } {
  const correct = choice === question.answer
  return {
    correct,
    explanation: correct ? question.explainRight : question.explainWrong,
  }
}

export function findQuestion(id: string): QuizQuestion | undefined {
  return VIDEO_QUIZ.find((q) => q.id === id)
}

/** 章节元信息：由页面注入，避免 videoQuiz 依赖 React 组件常量 */
export type ChapterJumpInfo = {
  start: number
  title: string
  hall?: { id: string; name: string }
}

export function summarizeWrongTopics(answers: QuizAnswerRecord[]): Array<{
  topic: QuizTopicId
  label: string
  count: number
}> {
  const counts = new Map<QuizTopicId, number>()
  for (const a of answers) {
    if (a.correct) continue
    const q = findQuestion(a.questionId)
    if (!q) continue
    counts.set(q.topic, (counts.get(q.topic) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([topic, count]) => ({ topic, label: QUIZ_TOPIC_LABEL[topic], count }))
    .sort((a, b) => b.count - a.count)
}

function poolForWrong(wrong: QuizQuestion[], chapters: ChapterJumpInfo[]): PlanDay[] {
  const pool: PlanDay[] = []
  const seen = new Set<string>()

  const push = (key: string, day: Omit<PlanDay, 'day'>) => {
    if (seen.has(key)) return
    seen.add(key)
    pool.push({ ...day, day: pool.length + 1 })
  }

  const byTopic = summarizeWrongTopics(
    wrong.map((q) => ({ questionId: q.id, choice: 'A', correct: false })),
  )
  const ordered = byTopic.length
    ? byTopic.flatMap((t) => wrong.filter((q) => q.topic === t.topic))
    : wrong

  for (const q of ordered) {
    const ch = chapters[q.chapterIndex] ?? chapters[0]
    if (!ch) continue
    push(`video-${q.chapterIndex}`, {
      title: `回看：${ch.title}`,
      detail: `巩固「${QUIZ_TOPIC_LABEL[q.topic]}」相关内容`,
      action: 'video',
      videoStart: ch.start,
    })
    if (ch.hall) {
      push(`hall-${ch.hall.id}`, {
        title: `展厅：${ch.hall.name}`,
        detail: '到 3D 展厅认识相关器材',
        action: 'hall',
        hallId: ch.hall.id,
      })
    }
    push(`consult-${q.id}`, {
      title: `问小维：${QUIZ_TOPIC_LABEL[q.topic]}`,
      detail: '带着错题话术再讲一遍',
      action: 'consult',
      consultPrompt: q.consultPrompt,
    })
  }

  return pool
}

const FALLBACK_PLAN: Array<Omit<PlanDay, 'day'>> = [
  {
    title: '回看：安全边界',
    detail: '复习不确诊、不开方、不替代医生',
    action: 'video',
    videoStart: 29.1,
  },
  {
    title: '展厅：心电监护',
    detail: '认识病房常见监护设备',
    action: 'hall',
    hallId: 'monitor',
  },
  {
    title: '问小维：能力边界',
    detail: '请智能体说明能做什么、不能做什么',
    action: 'consult',
    consultPrompt: '请明确说明你作为医疗智能体的能力边界，以及什么情况下必须去医院。',
  },
  {
    title: '回看：就医分层',
    detail: '分清观察 / 门诊 / 急诊',
    action: 'video',
    videoStart: 37.4,
  },
  {
    title: '健康小测再练',
    detail: '回到小测巩固印象',
    action: 'quiz',
  },
  {
    title: '展厅：除颤仪',
    detail: '了解急症场景相关设备',
    action: 'hall',
    hallId: 'aed',
  },
  {
    title: '问小维：本周小结',
    detail: '用自己的话复述本周学到的三点',
    action: 'consult',
    consultPrompt: '我刚完成健康科普小测，请帮我总结普通人最该记住的三个就医与安全要点。',
  },
]

/** 根据错题规则生成 7 天巩固计划；全对则给轻量探索计划 */
export function buildSevenDayPlan(
  answers: QuizAnswerRecord[],
  chapters: ChapterJumpInfo[],
): PlanDay[] {
  const wrongQs = answers
    .filter((a) => !a.correct)
    .map((a) => findQuestion(a.questionId))
    .filter((q): q is QuizQuestion => Boolean(q))

  const pool =
    wrongQs.length > 0
      ? poolForWrong(wrongQs, chapters)
      : FALLBACK_PLAN.map((d, i) => ({ ...d, day: i + 1 }))

  const days: PlanDay[] = []
  for (let i = 0; i < 7; i++) {
    const src = pool[i % pool.length]!
    days.push({
      ...src,
      day: i + 1,
      title: src.title,
      detail: src.detail,
    })
  }

  // Day5 固定给一次小测复习位（若池子里还没有 quiz）
  if (!days.some((d) => d.action === 'quiz')) {
    days[4] = {
      day: 5,
      title: '健康小测再练',
      detail: '挑错题相关内容再测一遍',
      action: 'quiz',
    }
  }

  // Day7 收束问诊
  const weak = summarizeWrongTopics(answers)
    .slice(0, 3)
    .map((t) => t.label)
  days[6] = {
    day: 7,
    title: '问小维：本周小结',
    detail: weak.length ? `重点回顾：${weak.join('、')}` : '复述本周三个要点',
    action: 'consult',
    consultPrompt: weak.length
      ? `我刚完成健康小测，在「${weak.join('、')}」上还有欠缺，请用通俗话各讲清要点，并告诉我日常怎么用。`
      : '我刚完成健康科普小测且全部答对，请再帮我巩固三个最重要的就医与安全要点。',
  }

  return days
}

export function buildWrongConsultPrompt(answers: QuizAnswerRecord[]): string {
  const weak = summarizeWrongTopics(answers)
  if (weak.length === 0) {
    return '我刚完成健康科普小测并且全部答对，请再帮我巩固三个最重要的就医与安全要点。'
  }
  return `我刚完成健康小测，在「${weak.map((w) => w.label).join('、')}」上答错了，请用通俗话再讲一遍，并各给一个生活中的例子。`
}
