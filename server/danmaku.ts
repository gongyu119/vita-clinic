/** 弹幕存储与敏感词过滤（独立模块，不影响聊天/ASR） */

export type DanmakuMode = 'scroll' | 'top' | 'bottom'

export type DanmakuItem = {
  id: string
  videoId: string
  time: number
  text: string
  color: string
  fontSize: number
  speed: number
  mode: DanmakuMode
  createdAt: number
}

export type DanmakuCreateBody = {
  videoId?: string
  time?: number
  text?: string
  color?: string
  fontSize?: number
  speed?: number
  mode?: DanmakuMode
}

const BAD_WORDS = [
  '傻逼',
  '傻B',
  '煞笔',
  '操你',
  '草泥马',
  '他妈的',
  '去死',
  '垃圾',
  '白痴',
  '智障',
  '混蛋',
  '笨蛋',
]

type SeedInput = {
  time: number
  text: string
  color?: string
  fontSize?: number
  speed?: number
  mode?: DanmakuMode
}

/** 预置弹幕：120 条铺满整片，风格偏 B 站口语 */
const SEEDS: SeedInput[] = [
  { time: 0.4, text: '来了来了', color: '#FFFFFF' },
  { time: 0.9, text: '前排占座', color: '#FFFF00' },
  { time: 1.3, text: '智慧医院绝了', color: '#66CCFF' },
  { time: 1.8, text: '开机仪式感', color: '#FFFFFF' },
  { time: 2.2, text: '画质可以', color: '#7EFF7E' },
  { time: 2.7, text: '耳机党报到', color: '#FFFFFF' },
  { time: 3.1, text: '这就是未来医疗吗', color: '#FFCCCC' },
  { time: 3.6, text: '氛围感拉满', color: '#66CCFF' },
  { time: 4.1, text: '医生好温柔 💕', color: '#FF6699' },
  { time: 4.6, text: '开头就抓住了', color: '#FFFFFF' },
  { time: 5.1, text: '设备看着好贵', color: '#FFE08A' },
  { time: 5.6, text: '科技感好强', color: '#00FFFF' },
  { time: 6.0, text: '科普开始！', color: '#FFFFFF', mode: 'top', fontSize: 26 },
  { time: 6.5, text: '正片了正片了', color: '#FFFF00' },
  { time: 7.0, text: '智慧医院了解一下', color: '#66CCFF' },
  { time: 7.5, text: '前方高能？', color: '#FF9900' },
  { time: 8.0, text: '改变问诊方式', color: '#FFFFFF' },
  { time: 8.5, text: '这也太方便了吧', color: '#FF6699' },
  { time: 9.0, text: '医疗智能体了解一下', color: '#9AE6FF' },
  { time: 9.5, text: '信息量上来了', color: '#FFFFFF' },
  { time: 10.0, text: '认真听课模式', color: '#7EFF7E' },
  { time: 10.5, text: '小维上线 💙', color: '#66CCFF' },
  { time: 11.0, text: '数字人好看', color: '#FF6699' },
  { time: 11.5, text: '解说很稳', color: '#FFFFFF' },
  { time: 12.0, text: '症状梳理这一块很实用', color: '#FFFF00' },
  { time: 12.5, text: '比自己百度靠谱多了', color: '#FEF08A' },
  { time: 13.0, text: '家人们看这里', color: '#FFFFFF' },
  { time: 13.5, text: '数据汇聚来了', color: '#66CCFF', mode: 'top' },
  { time: 14.0, text: '检验报告看不懂的举手 🙋', color: '#FF6699' },
  { time: 14.5, text: '报告解读刚需啊', color: '#FFFFFF' },
  { time: 15.0, text: '数字化体检真的香', color: '#67E8F9' },
  { time: 15.5, text: '指标一堆看晕了', color: '#FFE08A' },
  { time: 16.0, text: '这个镜头好专业', color: '#FFFFFF' },
  { time: 16.5, text: '可视化好清晰', color: '#00FFFF' },
  { time: 17.0, text: '实验室氛围拉满', color: '#C4B5FD' },
  { time: 17.5, text: '数据多也不乱', color: '#FFFFFF' },
  { time: 18.0, text: 'AI 辅助诊断？', color: '#86EFAC' },
  { time: 18.5, text: '辅助不是替代哈', color: '#FFFF00' },
  { time: 19.0, text: '讲得很克制', color: '#FFFFFF' },
  { time: 19.5, text: '专业度在线', color: '#66CCFF' },
  { time: 20.0, text: '医疗场景还原度高', color: '#FFFFFF' },
  { time: 20.5, text: '细节拉满', color: '#FF9900' },
  { time: 21.5, text: '不是确诊哈 注意边界', color: '#FFE08A', mode: 'top', fontSize: 24 },
  { time: 22.0, text: '这句话很重要', color: '#FF4444' },
  { time: 22.5, text: '科普有边界 赞', color: '#FFFFFF' },
  { time: 23.0, text: '认识小维！', color: '#66CCFF', mode: 'top', fontSize: 25 },
  { time: 23.5, text: '小维小维', color: '#FF6699' },
  { time: 24.5, text: '能听懂人话', color: '#FFFFFF' },
  { time: 25.0, text: '语音问诊太方便了', color: '#FFFF00' },
  { time: 25.5, text: '打字累的有福了', color: '#7EFF7E' },
  { time: 26.0, text: '24 小时都在线吗', color: '#66CCFF' },
  { time: 26.5, text: '描述症状就行', color: '#FFFFFF' },
  { time: 27.5, text: '这句话要置顶', color: '#FEF08A' },
  { time: 28.0, text: '安全边界讲得好', color: '#FFFFFF' },
  { time: 28.5, text: '理性科普 支持', color: '#B8F2C8' },
  { time: 29.0, text: '不吓人也不忽悠', color: '#66CCFF' },
  { time: 29.5, text: '这才是正确打开方式', color: '#FFFF00' },
  { time: 30.5, text: '吐字清楚', color: '#00FFFF' },
  { time: 31.0, text: '小维讲得很清楚', color: '#67E8F9' },
  { time: 31.5, text: '逻辑顺', color: '#FFFFFF' },
  { time: 32.0, text: '这波操作可以 💯', color: '#FCA5A5' },
  { time: 32.5, text: '产品思路清晰', color: '#FF9900' },
  { time: 33.5, text: '基层也能用上', color: '#FFFFFF' },
  { time: 34.0, text: '数据可视化真漂亮', color: '#66CCFF' },
  { time: 34.5, text: '界面好看', color: '#FF6699' },
  { time: 35.0, text: '不是花里胡哨', color: '#FFFFFF' },
  { time: 35.5, text: '实用向好评', color: '#7EFF7E' },
  { time: 36.5, text: '就医分层来了', color: '#FFE08A', mode: 'top' },
  { time: 37.0, text: '可观察 / 门诊 / 急诊', color: '#FFFF00', mode: 'top', fontSize: 24 },
  { time: 37.5, text: '分层思路学到了', color: '#FFFFFF' },
  { time: 38.0, text: '该就医一定要去医院', color: '#FF4444' },
  { time: 38.5, text: '别自己硬扛啊家人们', color: '#FF6699' },
  { time: 39.5, text: '这句话送给所有人', color: '#FFE08A' },
  { time: 40.0, text: '健康管理从今天开始 💚', color: '#86EFAC' },
  { time: 40.5, text: '预防大于治疗', color: '#7EFF7E' },
  { time: 41.0, text: '弹幕护体', color: '#FFFFFF' },
  { time: 41.5, text: '前面的等等我', color: '#9AE6FF' },
  { time: 42.5, text: '越听越有用', color: '#FFFFFF' },
  { time: 43.0, text: '收藏了反复看', color: '#FEF08A' },
  { time: 43.5, text: '医疗科技好酷', color: '#67E8F9' },
  { time: 44.0, text: '以后看病先问小维', color: '#66CCFF' },
  { time: 44.5, text: '辅助决策可以有', color: '#FFFFFF' },
  { time: 45.0, text: '三连了属于是 ❤️', color: '#FF6699' },
  { time: 45.5, text: '已投币', color: '#FFFF00' },
  { time: 46.0, text: '已转到数字人问诊', color: '#B8F2C8' },
  { time: 46.5, text: '小维我来啦', color: '#FFFFFF' },
  { time: 47.0, text: '马上体验去', color: '#00FFFF' },
  { time: 47.5, text: '科普向好作品', color: '#C4B5FD' },
  { time: 48.0, text: '没有贩卖焦虑', color: '#7EFF7E' },
  { time: 48.5, text: '时长刚好不拖沓', color: '#FFFFFF' },
  { time: 49.0, text: '剪辑干净', color: '#66CCFF' },
  { time: 49.5, text: '旁白节奏舒服', color: '#FFFFFF' },
  { time: 50.0, text: '开始体验！', color: '#FFFF00', mode: 'top', fontSize: 25 },
  { time: 50.5, text: '结尾引导自然', color: '#FF6699' },
  { time: 51.0, text: '小维科普赞一个 👍', color: '#86EFAC', fontSize: 24 },
  { time: 51.5, text: '希望多出系列', color: '#9AE6FF' },
  { time: 52.0, text: '下一集安排上', color: '#FFFFFF' },
  { time: 52.5, text: '病例科普也想看', color: '#FFE08A' },
  { time: 53.0, text: '展厅也能逛', color: '#66CCFF' },
  { time: 53.5, text: '三维展厅冲', color: '#00FFFF' },
  { time: 54.0, text: '全链路好完整', color: '#FFFFFF' },
  { time: 54.5, text: '产品完成度高', color: '#7EFF7E' },
  { time: 55.0, text: '医疗 + AI 的正确示范', color: '#FFFF00' },
  { time: 55.5, text: '合规意识强', color: '#FF9900' },
  { time: 56.0, text: '结尾高能收束', color: '#FFE08A', mode: 'bottom' },
  { time: 56.5, text: '学到了谢谢', color: '#FFFFFF' },
  { time: 57.0, text: '受益匪浅', color: '#66CCFF' },
  { time: 57.5, text: '下次见～', color: '#FF6699' },
  { time: 58.0, text: '感谢小维', color: '#FFFFFF' },
  { time: 58.5, text: '完结撒花 🌸', color: '#FEF08A', mode: 'top', fontSize: 26 },
  { time: 59.5, text: '健康第一！', color: '#FF6B9D', fontSize: 25 },
  { time: 60.5, text: '走了走了去问诊', color: '#66CCFF' },
  { time: 62.0, text: '别轻信偏方', color: '#FFE08A' },
  { time: 64.0, text: '进度条撑住', color: '#FFFFFF' },
  { time: 66.0, text: '交互做得很细', color: '#66CCFF' },
  { time: 68.0, text: '我又进来了', color: '#FFFF00' },
  { time: 70.0, text: '结尾再见 👋', color: '#FFFFFF', mode: 'bottom' },
  { time: 72.0, text: '健康提醒收到', color: '#FFFFFF' },
  { time: 73.5, text: '下次见小维', color: '#FF6699' },
  { time: 75.0, text: '健康第一 再见', color: '#86EFAC', fontSize: 24 },
]

const store: DanmakuItem[] = SEEDS.map((seed, index) => ({
  id: `seed-${index + 1}`,
  videoId: 'medical-agent',
  time: seed.time,
  text: seed.text,
  color: seed.color ?? '#FFFFFF',
  fontSize: seed.fontSize ?? 25,
  speed: seed.speed ?? 1,
  mode: seed.mode ?? 'scroll',
  createdAt: Date.now() - (SEEDS.length - index) * 1000,
}))

export function maskSensitive(text: string): string {
  let out = text
  for (const word of BAD_WORDS) {
    if (!word) continue
    const parts = out.split(word)
    if (parts.length > 1) out = parts.join('*'.repeat(word.length))
  }
  return out
}

export function listDanmaku(videoId: string): DanmakuItem[] {
  return store
    .filter((item) => item.videoId === videoId)
    .slice()
    .sort((a, b) => a.time - b.time || a.createdAt - b.createdAt)
}

export function createDanmaku(
  body: DanmakuCreateBody,
): { ok: true; item: DanmakuItem } | { ok: false; error: string } {
  const videoId = body.videoId?.trim()
  const rawText = body.text?.trim()
  if (!videoId) return { ok: false, error: 'videoId 必填' }
  if (!rawText) return { ok: false, error: 'text 必填' }

  const mode: DanmakuMode =
    body.mode === 'top' || body.mode === 'bottom' || body.mode === 'scroll' ? body.mode : 'scroll'

  const item: DanmakuItem = {
    id: crypto.randomUUID(),
    videoId,
    time: Math.max(0, Number(body.time) || 0),
    text: maskSensitive(rawText),
    color: typeof body.color === 'string' && body.color.trim() ? body.color.trim() : '#FFFFFF',
    fontSize: Math.min(40, Math.max(16, Number(body.fontSize) || 25)),
    speed: Math.min(2.5, Math.max(0.4, Number(body.speed) || 1)),
    mode,
    createdAt: Date.now(),
  }
  store.push(item)
  return { ok: true, item }
}
