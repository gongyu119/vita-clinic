/** 墙面科普展板（左右各 3 张，与 createRoom 挂画一一对应） */

/** 图片内兴趣点：u/v 为相对照片的归一化坐标（左上为 0,0，右下为 1,1） */
export type HallHotspot = {
  id: string
  label: string
  /** 0~1，从左到右 */
  u: number
  /** 0~1，从上到下 */
  v: number
  /** 信息框落在图外的位置（分拆展示） */
  anchor: 'left' | 'right-top' | 'right-bottom'
  summary: string
  /** 可选关联器材 */
  related?: string[]
}

export type HallPanel = {
  id: string
  /** 底部按钮短名 */
  btn: string
  name: string
  en: string
  zone: '墙面展板'
  /** -1 左墙 / 1 右墙 */
  side: -1 | 1
  z: number
  /** 参观站位距墙画的水平距离 */
  viewDist: number
  lookY: number
  /** 关联器材展品 id */
  related: string[]
  summary: string
  usage: string
  note: string
  hotspots: HallHotspot[]
}

const Z_SLOTS = [-4.6, 0, 4.6] as const

export const HALL_PANELS: HallPanel[] = [
  {
    id: 'wall-l1',
    btn: '术中照明',
    name: '无菌手术与术中照明',
    en: 'Surgical Lighting',
    zone: '墙面展板',
    side: -1,
    z: Z_SLOTS[0],
    viewDist: 3.6,
    lookY: 2.0,
    related: ['bed', 'nurse'],
    summary:
      '手术室依赖无影灯提供高照度、低阴影的术野照明，医护在无菌服与防护下完成精细操作。展板呈现典型术中协作氛围。',
    usage: '认识手术照明与无菌区域；理解术中团队分工与设备协同。',
    note: '展厅照片仅供场景认知，不代表具体术式或真实手术指导。',
    hotspots: [
      {
        id: 'light',
        label: '无影灯',
        u: 0.55,
        v: 0.16,
        anchor: 'right-top',
        summary:
          '多组 LED 组成的手术无影灯可减少术野阴影、控制色温，便于长时间精细操作，并降低局部过热风险。',
        related: ['bed'],
      },
      {
        id: 'loupes',
        label: '头灯与放大镜',
        u: 0.36,
        v: 0.4,
        anchor: 'left',
        summary: '头戴式照明与手术放大镜（loupes）帮助术者看清细微结构，常见于显微与精细外科场景。',
      },
      {
        id: 'instruments',
        label: '手术器械',
        u: 0.48,
        v: 0.78,
        anchor: 'right-bottom',
        summary: '止血钳、剪类等器械需在无菌原则下传递与使用，是术中止血、分离与缝合的基本工具。',
      },
    ],
  },
  {
    id: 'wall-l2',
    btn: '防护沟通',
    name: '防护装备与医患沟通',
    en: 'PPE & Communication',
    zone: '墙面展板',
    side: -1,
    z: Z_SLOTS[1],
    viewDist: 3.6,
    lookY: 2.0,
    related: ['nurse'],
    summary:
      '口罩、护目镜、手术帽与听诊器是日常诊疗的常见防护与检查工具。专业形象之外，清晰沟通同样是诊疗质量的一部分。',
    usage: '了解基础防护要点；体会护士站与门诊场景中的接待与问诊衔接。',
    note: '个人防护需按科室规范执行，展板内容为科普示意。',
    hotspots: [
      {
        id: 'goggles',
        label: '防护眼罩',
        u: 0.5,
        v: 0.3,
        anchor: 'left',
        summary: '护目镜可阻挡飞沫与体液溅入眼部，是有创操作、急救与感染防控中的常见个人防护装备。',
      },
      {
        id: 'stethoscope',
        label: '听诊器',
        u: 0.52,
        v: 0.55,
        anchor: 'right-bottom',
        summary: '听诊器用于听取心肺与肠鸣音等体表体征，是问诊后快速获取生理信息的经典工具。',
        related: ['nurse', 'monitor'],
      },
      {
        id: 'cap',
        label: '手术帽',
        u: 0.5,
        v: 0.12,
        anchor: 'right-top',
        summary: '一次性手术帽用于限制毛发脱落，维护清洁与无菌区域，是进入术间的基础着装。',
      },
    ],
  },
  {
    id: 'wall-l3',
    btn: '术中影像',
    name: '术中影像与透视引导',
    en: 'Intraoperative Imaging',
    zone: '墙面展板',
    side: -1,
    z: Z_SLOTS[2],
    viewDist: 3.6,
    lookY: 2.0,
    related: ['mri', 'iv'],
    summary:
      '移动式 C 臂等设备可在术中提供 X 线透视，帮助定位骨骼与植入物。影像屏、无影灯与输液支持常同时出现在复合手术场景中。',
    usage: '对照展厅 MRI 等影像设备，理解「检查室影像」与「术中即时影像」的差异。',
    note: '放射检查有适应证与防护要求，展项不含真实射线系统。',
    hotspots: [
      {
        id: 'carm',
        label: 'C 臂机',
        u: 0.42,
        v: 0.38,
        anchor: 'left',
        summary:
          'C 形臂 X 线机可绕患者旋转取像，术中即时显示骨骼与器械位置，常用于骨科与介入相关操作。',
        related: ['mri'],
      },
      {
        id: 'screens',
        label: '影像监视器',
        u: 0.82,
        v: 0.28,
        anchor: 'right-top',
        summary: '术中监视器实时呈现透视画面，团队据此调整体位、器械路径与植入位置。',
        related: ['monitor'],
      },
      {
        id: 'ivbag',
        label: '输液通路',
        u: 0.72,
        v: 0.55,
        anchor: 'right-bottom',
        summary: '静脉通路保障术中给药与补液；悬挂高度与通畅性直接影响滴速与用药时机。',
        related: ['iv'],
      },
    ],
  },
  {
    id: 'wall-r1',
    btn: '生命监护',
    name: '手术室与生命体征监护',
    en: 'OR Vital Monitoring',
    zone: '墙面展板',
    side: 1,
    z: Z_SLOTS[0],
    viewDist: 3.6,
    lookY: 2.0,
    related: ['monitor', 'aed'],
    summary:
      '现代化手术室将监护仪、麻醉与手术床集于一体。持续观察心率、血氧等指标，是保障围术期安全的基础环节。',
    usage: '可对照右侧心电监护与除颤仪，理解监护报警与急救衔接。',
    note: '画面中的波形与设备为场景示意，不可用于诊断。',
    hotspots: [
      {
        id: 'monitor',
        label: '多参数监护',
        u: 0.16,
        v: 0.32,
        anchor: 'left',
        summary: '监护仪持续显示心电、血氧、血压等曲线与数值，异常时可触发报警，便于及时干预。',
        related: ['monitor', 'aed'],
      },
      {
        id: 'table',
        label: '手术床区',
        u: 0.72,
        v: 0.55,
        anchor: 'right-bottom',
        summary: '手术床需稳定承重并可调节体位，配合无菌铺巾形成可操作的术野区域。',
        related: ['bed'],
      },
      {
        id: 'team',
        label: '围术期医护',
        u: 0.48,
        v: 0.42,
        anchor: 'right-top',
        summary: '术者、麻醉与护理分工协作，在监护与设备支持下完成麻醉诱导、手术与复苏衔接。',
        related: ['nurse'],
      },
    ],
  },
  {
    id: 'wall-r2',
    btn: '无菌协作',
    name: '无菌协作与术中支持',
    en: 'Sterile Teamwork',
    zone: '墙面展板',
    side: 1,
    z: Z_SLOTS[1],
    viewDist: 3.6,
    lookY: 2.0,
    related: ['iv', 'o2'],
    summary:
      '手术团队在无菌条件下近距离协作，器械台、输液通路与气体终端共同构成术中支持网络。细节配合决定操作流畅与安全。',
    usage: '联系展厅输液架与氧气瓶，认识术中液体与供氧支持的作用。',
    note: '真实手术须由资质团队按规范实施，展板仅作科普。',
    hotspots: [
      {
        id: 'teamwork',
        label: '术中团队',
        u: 0.5,
        v: 0.36,
        anchor: 'right-top',
        summary: '主刀与助手保持无菌配合，动作节奏一致，可缩短手术时间并降低污染风险。',
        related: ['nurse'],
      },
      {
        id: 'tray',
        label: '器械台',
        u: 0.2,
        v: 0.8,
        anchor: 'left',
        summary: '无菌器械台分区摆放常用工具，由巡回/器械护士按流程传递，避免跨越无菌区。',
      },
      {
        id: 'support',
        label: '输液与气源',
        u: 0.84,
        v: 0.42,
        anchor: 'right-bottom',
        summary: '墙式气体终端与输液通路为术中供氧、吸引与给药提供支撑，是手术间的基础设施。',
        related: ['iv', 'o2'],
      },
    ],
  },
  {
    id: 'wall-r3',
    btn: '体征测量',
    name: '门诊体征测量',
    en: 'Vital Signs Check',
    zone: '墙面展板',
    side: 1,
    z: Z_SLOTS[2],
    viewDist: 3.6,
    lookY: 2.0,
    related: ['monitor', 'nurse'],
    summary:
      '血压、脉搏等基础体征是门诊与住院评估的第一步。电子血压计配合规范袖带位置，可快速得到可参考的测量结果。',
    usage: '理解「床旁持续监护」与「门诊单次测量」的场景差异；护理站常汇总此类数据。',
    note: '自我测量不能替代医生诊断；异常结果应及时就医。',
    hotspots: [
      {
        id: 'cuff',
        label: '血压袖带',
        u: 0.55,
        v: 0.38,
        anchor: 'right-top',
        summary: '袖带应贴合上臂、高度约与心脏平齐；过松或过紧都会影响收缩压/舒张压读数的可靠性。',
        related: ['monitor'],
      },
      {
        id: 'bpmonitor',
        label: '电子血压计',
        u: 0.38,
        v: 0.72,
        anchor: 'left',
        summary: '电子血压计自动充放气并显示数值，适合门诊快速筛查；结果异常时应结合临床表现复核。',
        related: ['monitor'],
      },
      {
        id: 'pulse',
        label: '脉搏触诊',
        u: 0.62,
        v: 0.58,
        anchor: 'right-bottom',
        summary: '触摸桡动脉可感受心率与节律，常与血压测量一并完成，帮助发现明显心律不齐等情况。',
        related: ['nurse'],
      },
    ],
  },
]

export function getHallPanel(id: string): HallPanel | undefined {
  return HALL_PANELS.find((p) => p.id === id)
}

export function getHallHotspot(panelId: string, hotspotId: string): HallHotspot | undefined {
  return getHallPanel(panelId)?.hotspots.find((h) => h.id === hotspotId)
}
