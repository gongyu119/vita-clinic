/** 真实医院公开信息目录（地址/电话/医生均可官网核对）；荐院不靠模型编造 */

export type HospitalEntry = {
  id: string
  city: string
  hospital: string
  department: string
  hospitalAddress: string
  phoneMain: string
  phoneAppoint: string
  doctorName: string
  doctorTitle: string
  doctorSpecialty: string
  sourceUrl: string
  /** 卡片封面（public/hospitals） */
  imageUrl: string
  /** 症状/科室匹配词 */
  tags: string[]
}

export const HOSPITAL_CATALOG: HospitalEntry[] = [
  {
    id: 'pumch-cardio',
    city: '北京',
    hospital: '中国医学科学院北京协和医院',
    department: '心内科',
    hospitalAddress: '北京市东城区帅府园一号（东单院区）',
    phoneMain: '010-69151188',
    phoneAppoint: '010-114',
    doctorName: '严晓伟',
    doctorTitle: '教授 / 主任医师 / 博士研究生导师',
    doctorSpecialty: '高血压及相关心血管疾病（以医院医师介绍页为准）',
    sourceUrl: 'https://www.pumch.cn/department_xinnk/doctor.html',
    imageUrl: '/hospitals/pumch.jpg',
    tags: ['血压', '高血压', '心慌', '胸闷', '心脏', '心内科', '晨峰', '心血管'],
  },
  {
    id: 'pumch-nephro',
    city: '北京',
    hospital: '中国医学科学院北京协和医院',
    department: '肾内科',
    hospitalAddress: '北京市东城区帅府园一号（东单院区）',
    phoneMain: '010-69151188',
    phoneAppoint: '010-114',
    doctorName: '肾内科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '尿检异常、血尿/蛋白尿筛查与随访',
    sourceUrl: 'https://www.pumch.cn/visitinfo.html',
    imageUrl: '/hospitals/pumch.jpg',
    tags: ['尿', '肾', '潜血', '蛋白尿', '肾内科'],
  },
  {
    id: 'pumch-resp',
    city: '北京',
    hospital: '中国医学科学院北京协和医院',
    department: '呼吸与危重症医学科',
    hospitalAddress: '北京市东城区帅府园一号（东单院区）',
    phoneMain: '010-69151188',
    phoneAppoint: '010-114',
    doctorName: '呼吸科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '咳嗽、发热、呼吸道感染等常见呼吸系统疾病门诊',
    sourceUrl: 'https://www.pumch.cn/visitinfo.html',
    imageUrl: '/hospitals/pumch.jpg',
    tags: ['感冒', '咳嗽', '发烧', '发热', '咽痛', '鼻涕', '呼吸', '流感', '嗓子', '肺炎'],
  },
  {
    id: 'pkuss-mucosa',
    city: '北京',
    hospital: '北京大学口腔医院',
    department: '口腔黏膜科',
    hospitalAddress: '北京市海淀区中关村南大街22号（魏公村总院）',
    phoneMain: '010-62179977',
    phoneAppoint: '010-62179665',
    doctorName: '华红',
    doctorTitle: '知名专家 / 科主任 / 主任医师',
    doctorSpecialty: '口腔黏膜疑难病、系统病口腔表征、中西医结合及潜在恶性病变诊治',
    sourceUrl: 'https://ss.bjmu.edu.cn/Html/Departments/Main/DoctorTeam_21.html',
    imageUrl: '/hospitals/pkuss.jpg',
    tags: ['口腔', '溃疡', '舌头', '牙', '黏膜', '口疮'],
  },
  {
    id: 'jst-sports',
    city: '北京',
    hospital: '首都医科大学附属北京积水潭医院',
    department: '运动医学科',
    hospitalAddress: '北京市西城区新街口东街31号（新街口院区）',
    phoneMain: '010-58516688',
    phoneAppoint: '010-114',
    doctorName: '王雪松',
    doctorTitle: '主任医师',
    doctorSpecialty: '膝关节韧带、软骨、半月板损伤；髋关节盂唇损伤；髌骨脱位等',
    sourceUrl: 'https://www.jst-hosp.com.cn/Html/Hospitals/Doctors/Overview0.html',
    imageUrl: '/hospitals/jst.jpg',
    tags: ['膝', '关节', '运动', '半月板', '韧带', '骨科', '积水潭'],
  },
  {
    id: 'zryh-general',
    city: '北京',
    hospital: '中日友好医院',
    department: '普通外科',
    hospitalAddress: '北京市朝阳区樱花园东街2号（本部）',
    phoneMain: '010-84205566',
    phoneAppoint: '010-114',
    doctorName: '普通外科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '普外科常见病术后随访与伤口换药指导',
    sourceUrl: 'https://www.zryhyy.com.cn/zryh/c100007/lxfs.shtml',
    imageUrl: '/hospitals/zryh.jpg',
    tags: ['手术', '伤口', '换药', '外科', '阑尾'],
  },
  {
    id: 'zryh-neuro',
    city: '北京',
    hospital: '中日友好医院',
    department: '神经内科',
    hospitalAddress: '北京市朝阳区樱花园东街2号（本部）',
    phoneMain: '010-84205566',
    phoneAppoint: '010-114',
    doctorName: '神经内科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '头痛、偏头痛等神经系统常见病诊治',
    sourceUrl: 'https://www.zryhyy.com.cn/zryh/c100014/jyzn_yygh.shtml',
    imageUrl: '/hospitals/zryh.jpg',
    tags: ['头痛', '偏头痛', '神经', '头晕', '怕光'],
  },
  {
    id: 'zryh-resp',
    city: '北京',
    hospital: '中日友好医院',
    department: '呼吸与危重症医学科',
    hospitalAddress: '北京市朝阳区樱花园东街2号（本部）',
    phoneMain: '010-84205566',
    phoneAppoint: '010-114',
    doctorName: '呼吸科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '咳嗽、发热、呼吸道感染等常见呼吸系统疾病门诊',
    sourceUrl: 'https://www.zryhyy.com.cn/zryh/c100007/lxfs.shtml',
    imageUrl: '/hospitals/zryh.jpg',
    tags: ['感冒', '咳嗽', '发烧', '发热', '咽痛', '鼻涕', '呼吸', '流感', '嗓子', '肺炎'],
  },
  {
    id: 'puh3-ortho',
    city: '北京',
    hospital: '北京大学第三医院',
    department: '骨科',
    hospitalAddress: '北京市海淀区花园北路49号（院本部）',
    phoneMain: '010-82266699',
    phoneAppoint: '010-114',
    doctorName: '骨科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '骨与关节疾病、运动损伤等相关门诊',
    sourceUrl: 'https://www.puh3.net.cn/',
    imageUrl: '/hospitals/jst.jpg',
    tags: ['膝', '关节', '骨科', '腰', '颈', '运动', '骨折'],
  },
  {
    id: 'puh3-resp',
    city: '北京',
    hospital: '北京大学第三医院',
    department: '呼吸与危重症医学科',
    hospitalAddress: '北京市海淀区花园北路49号（院本部）',
    phoneMain: '010-82266699',
    phoneAppoint: '010-114',
    doctorName: '呼吸科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '呼吸道感染、咳嗽发热等常见呼吸系统疾病门诊',
    sourceUrl: 'https://www.puh3.net.cn/',
    imageUrl: '/hospitals/jst.jpg',
    tags: ['感冒', '咳嗽', '发烧', '发热', '咽痛', '鼻涕', '呼吸', '流感', '嗓子'],
  },
  {
    id: 'puh3-cardio',
    city: '北京',
    hospital: '北京大学第三医院',
    department: '心血管内科',
    hospitalAddress: '北京市海淀区花园北路49号（院本部）',
    phoneMain: '010-82266699',
    phoneAppoint: '010-114',
    doctorName: '心内科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '高血压、冠心病等心血管疾病门诊',
    sourceUrl: 'https://www.puh3.net.cn/',
    imageUrl: '/hospitals/pumch.jpg',
    tags: ['血压', '高血压', '心慌', '胸闷', '心脏', '心内科', '心血管'],
  },
  {
    id: 'bjfh-derm',
    city: '北京',
    hospital: '首都医科大学附属北京友谊医院',
    department: '皮肤科',
    hospitalAddress: '北京市西城区永安路95号（西城院区）',
    phoneMain: '010-63138585',
    phoneAppoint: '010-114',
    doctorName: '皮肤科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '皮疹、过敏、湿疹等皮肤常见病门诊',
    sourceUrl: 'https://www.bfh.com.cn/',
    imageUrl: '/hospitals/zryh.jpg',
    tags: ['皮疹', '过敏', '皮肤', '痒', '湿疹', '荨麻疹'],
  },
  {
    id: 'bjfh-gi',
    city: '北京',
    hospital: '首都医科大学附属北京友谊医院',
    department: '消化内科',
    hospitalAddress: '北京市西城区永安路95号（西城院区）',
    phoneMain: '010-63138585',
    phoneAppoint: '010-114',
    doctorName: '消化科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '胃肠不适、消化系统常见病门诊',
    sourceUrl: 'https://www.bfh.com.cn/',
    imageUrl: '/hospitals/zs.jpg',
    tags: ['胃', '消化', '腹痛', '反酸', '胃肠', '腹泻'],
  },
  {
    id: 'wch-endo',
    city: '成都',
    hospital: '四川大学华西医院',
    department: '内分泌代谢科',
    hospitalAddress: '成都市武侯区国学巷37号（主院区）',
    phoneMain: '028-85422114',
    phoneAppoint: '华医通 App / 医院公众号预约',
    doctorName: '童南伟',
    doctorTitle: '主任医师 / 科室主任',
    doctorSpecialty: '糖尿病、肥胖症、甲状腺疾病及内分泌代谢疑难少见病',
    sourceUrl: 'https://www.wchscu.cn/expertlist/detail/56092.html',
    imageUrl: '/hospitals/wch.jpg',
    tags: ['血糖', '糖尿病', '内分泌', '甲状腺', '肥胖'],
  },
  {
    id: 'wch-resp',
    city: '成都',
    hospital: '四川大学华西医院',
    department: '呼吸与危重症医学科',
    hospitalAddress: '成都市武侯区国学巷37号（主院区）',
    phoneMain: '028-85422114',
    phoneAppoint: '华医通 App / 医院公众号预约',
    doctorName: '呼吸科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '呼吸道感染、咳嗽发热等常见呼吸系统疾病门诊',
    sourceUrl: 'https://www.wchscu.cn/index.html',
    imageUrl: '/hospitals/wch.jpg',
    tags: ['感冒', '咳嗽', '发烧', '发热', '咽痛', '呼吸', '流感', '嗓子', '肺炎'],
  },
  {
    id: 'wch-cardio',
    city: '成都',
    hospital: '四川大学华西医院',
    department: '心脏内科',
    hospitalAddress: '成都市武侯区国学巷37号（主院区）',
    phoneMain: '028-85422114',
    phoneAppoint: '华医通 App / 医院公众号预约',
    doctorName: '心内科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '高血压、冠心病等心血管疾病门诊',
    sourceUrl: 'https://www.wchscu.cn/index.html',
    imageUrl: '/hospitals/wch.jpg',
    tags: ['血压', '高血压', '心慌', '胸闷', '心脏', '心内科', '心血管'],
  },
  {
    id: 'zs-gi',
    city: '上海',
    hospital: '复旦大学附属中山医院',
    department: '消化科 / 内镜中心',
    hospitalAddress: '上海市徐汇区枫林路180号（本部）',
    phoneMain: '021-64041990',
    phoneAppoint: '021-64041990（总机转预约）',
    doctorName: '消化科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '消化道常见病诊治与内镜检查（胃镜等）',
    sourceUrl: 'https://www.zs-hospital.sh.cn/',
    imageUrl: '/hospitals/zs.jpg',
    tags: ['胃', '消化', '胃镜', '腹痛', '反酸', '胃肠'],
  },
  {
    id: 'zs-cardio',
    city: '上海',
    hospital: '复旦大学附属中山医院',
    department: '心内科',
    hospitalAddress: '上海市徐汇区枫林路180号（本部）',
    phoneMain: '021-64041990',
    phoneAppoint: '021-64041990（总机转预约）',
    doctorName: '心内科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '高血压、冠心病等心血管疾病门诊',
    sourceUrl: 'https://www.zs-hospital.sh.cn/',
    imageUrl: '/hospitals/zs.jpg',
    tags: ['血压', '高血压', '心慌', '胸闷', '心脏', '心内科', '心血管'],
  },
  {
    id: 'rjh-endo',
    city: '上海',
    hospital: '上海交通大学医学院附属瑞金医院',
    department: '内分泌代谢病科',
    hospitalAddress: '上海市黄浦区瑞金二路197号（总院）',
    phoneMain: '021-64370045',
    phoneAppoint: '021-64370045（总机转预约）',
    doctorName: '内分泌科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '糖尿病、甲状腺疾病等内分泌代谢病门诊',
    sourceUrl: 'https://www.rjh.com.cn/',
    imageUrl: '/hospitals/wch.jpg',
    tags: ['血糖', '糖尿病', '内分泌', '甲状腺', '肥胖'],
  },
  {
    id: 'rjh-resp',
    city: '上海',
    hospital: '上海交通大学医学院附属瑞金医院',
    department: '呼吸与危重症医学科',
    hospitalAddress: '上海市黄浦区瑞金二路197号（总院）',
    phoneMain: '021-64370045',
    phoneAppoint: '021-64370045（总机转预约）',
    doctorName: '呼吸科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '咳嗽、发热、呼吸道感染等常见病门诊',
    sourceUrl: 'https://www.rjh.com.cn/',
    imageUrl: '/hospitals/zryh.jpg',
    tags: ['感冒', '咳嗽', '发烧', '发热', '咽痛', '呼吸', '流感', '嗓子'],
  },
  {
    id: 'rjh-derm',
    city: '上海',
    hospital: '上海交通大学医学院附属瑞金医院',
    department: '皮肤科',
    hospitalAddress: '上海市黄浦区瑞金二路197号（总院）',
    phoneMain: '021-64370045',
    phoneAppoint: '021-64370045（总机转预约）',
    doctorName: '皮肤科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '皮疹、过敏等皮肤常见病门诊',
    sourceUrl: 'https://www.rjh.com.cn/',
    imageUrl: '/hospitals/pkuss.jpg',
    tags: ['皮疹', '过敏', '皮肤', '痒', '湿疹'],
  },
  {
    id: 'sysu-resp',
    city: '广州',
    hospital: '中山大学附属第一医院',
    department: '呼吸与危重症医学科',
    hospitalAddress: '广州市越秀区中山二路58号',
    phoneMain: '020-28823388',
    phoneAppoint: '020-28823388（总机转预约）',
    doctorName: '呼吸科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '咳嗽、发热、呼吸道感染等常见病门诊',
    sourceUrl: 'https://www.gzsums.net/',
    imageUrl: '/hospitals/zryh.jpg',
    tags: ['感冒', '咳嗽', '发烧', '发热', '咽痛', '呼吸', '流感', '嗓子', '肺炎'],
  },
  {
    id: 'sysu-cardio',
    city: '广州',
    hospital: '中山大学附属第一医院',
    department: '心血管内科',
    hospitalAddress: '广州市越秀区中山二路58号',
    phoneMain: '020-28823388',
    phoneAppoint: '020-28823388（总机转预约）',
    doctorName: '心内科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '高血压、冠心病等心血管疾病门诊',
    sourceUrl: 'https://www.gzsums.net/',
    imageUrl: '/hospitals/pumch.jpg',
    tags: ['血压', '高血压', '心慌', '胸闷', '心脏', '心内科', '心血管'],
  },
  {
    id: 'sysu-gi',
    city: '广州',
    hospital: '中山大学附属第一医院',
    department: '消化内科',
    hospitalAddress: '广州市越秀区中山二路58号',
    phoneMain: '020-28823388',
    phoneAppoint: '020-28823388（总机转预约）',
    doctorName: '消化科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '胃肠不适、消化系统常见病门诊',
    sourceUrl: 'https://www.gzsums.net/',
    imageUrl: '/hospitals/zs.jpg',
    tags: ['胃', '消化', '腹痛', '反酸', '胃肠', '腹泻'],
  },
  {
    id: 'zju1-resp',
    city: '杭州',
    hospital: '浙江大学医学院附属第一医院',
    department: '呼吸内科',
    hospitalAddress: '杭州市上城区庆春路79号',
    phoneMain: '0571-87236114',
    phoneAppoint: '0571-87236114（总机转预约）',
    doctorName: '呼吸科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '咳嗽、发热、呼吸道感染等常见病门诊',
    sourceUrl: 'https://www.zy91.com/',
    imageUrl: '/hospitals/wch.jpg',
    tags: ['感冒', '咳嗽', '发烧', '发热', '咽痛', '呼吸', '流感', '嗓子'],
  },
  {
    id: 'zju1-endo',
    city: '杭州',
    hospital: '浙江大学医学院附属第一医院',
    department: '内分泌科',
    hospitalAddress: '杭州市上城区庆春路79号',
    phoneMain: '0571-87236114',
    phoneAppoint: '0571-87236114（总机转预约）',
    doctorName: '内分泌科门诊',
    doctorTitle: '专科门诊（具体医师以当日出诊表为准）',
    doctorSpecialty: '糖尿病、甲状腺疾病等内分泌常见病门诊',
    sourceUrl: 'https://www.zy91.com/',
    imageUrl: '/hospitals/wch.jpg',
    tags: ['血糖', '糖尿病', '内分泌', '甲状腺', '肥胖'],
  },
]

const SOUTH_CITIES = new Set(['上海', '成都', '广州', '杭州', '深圳'])

function isSouth(entry: HospitalEntry) {
  return SOUTH_CITIES.has(entry.city)
}

function shuffleInPlace<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[items[i], items[j]] = [items[j], items[i]]
  }
  return items
}

/** 同分候选里随机抽；优先南方城市，同院最多 1 条 */
function pickRandomScored(
  scored: Array<{ entry: HospitalEntry; score: number }>,
  limit: number,
  preferSouth: boolean,
) {
  const ordered = preferSouth
    ? [
        ...shuffleInPlace(scored.filter((s) => isSouth(s.entry))),
        ...shuffleInPlace(scored.filter((s) => !isSouth(s.entry))),
      ].sort((a, b) => {
        // 先比分数，分数接近时南方优先
        const scoreDiff = Math.floor(b.score) - Math.floor(a.score)
        if (scoreDiff !== 0) return scoreDiff
        return Number(isSouth(b.entry)) - Number(isSouth(a.entry))
      })
    : [...scored].sort((a, b) => b.score - a.score)

  const picked: HospitalEntry[] = []
  const tryPick = (pool: HospitalEntry[]) => {
    for (const entry of shuffleInPlace([...pool])) {
      if (picked.length >= limit) break
      if (picked.some((h) => h.id === entry.id)) continue
      if (picked.some((h) => h.hospital === entry.hospital)) continue
      picked.push(entry)
    }
  }

  if (preferSouth) {
    tryPick(ordered.filter((s) => isSouth(s.entry)).map((s) => s.entry))
    // 南方至少占 2/3；不够再用北方补
    tryPick(ordered.filter((s) => !isSouth(s.entry)).map((s) => s.entry))
  } else {
    tryPick(ordered.map((s) => s.entry))
  }

  if (picked.length < limit) {
    tryPick(scored.map((s) => s.entry))
  }
  return picked
}

function padWithRandomCatalog(picked: HospitalEntry[], limit: number, preferSouth: boolean) {
  if (picked.length >= limit) return picked.slice(0, limit)
  const rest = HOSPITAL_CATALOG.filter((h) => !picked.some((p) => p.id === h.id))
  const ordered = preferSouth
    ? [...shuffleInPlace(rest.filter(isSouth)), ...shuffleInPlace(rest.filter((h) => !isSouth(h)))]
    : shuffleInPlace(rest)
  for (const entry of ordered) {
    if (picked.length >= limit) break
    if (picked.some((h) => h.hospital === entry.hospital)) continue
    picked.push(entry)
  }
  // 仍不足则放宽同院限制
  if (picked.length < limit) {
    for (const entry of ordered) {
      if (picked.length >= limit) break
      if (picked.some((h) => h.id === entry.id)) continue
      picked.push(entry)
    }
  }
  return picked
}

export function matchHospitals(query: string, limit = 3): HospitalEntry[] {
  const q = query.trim()
  const preferSouth = !/北京|北方|华北|天津|河北/.test(q)

  if (!q) {
    return padWithRandomCatalog([], limit, preferSouth)
  }

  const scored = HOSPITAL_CATALOG.map((entry) => {
    let score = 0
    for (const tag of entry.tags) {
      if (q.includes(tag)) score += tag.length >= 2 ? 3 : 1
    }
    if (q.includes(entry.city)) score += 3
    if (q.includes(entry.hospital.slice(0, 4))) score += 4
    if (q.includes(entry.department.slice(0, 2))) score += 2
    // 未点名北方时，明显偏向南方
    if (preferSouth && isSouth(entry)) score += 3.5
    if (preferSouth && entry.city === '北京') score -= 0.8
    // 轻微抖动，避免长期固定排序
    score += Math.random() * 0.6
    return { entry, score }
  })
    .filter((item) => item.score >= 1)
    .sort((a, b) => b.score - a.score)

  if (scored.length === 0) {
    return padWithRandomCatalog([], limit, preferSouth)
  }

  return padWithRandomCatalog(pickRandomScored(scored, limit, preferSouth), limit, preferSouth)
}

export function formatHospitalCatalogForPrompt(entries: HospitalEntry[]): string {
  if (!entries.length) return '（暂无匹配到公开医院条目）'
  return entries
    .map(
      (h, i) =>
        `${i + 1}. ${h.hospital} · ${h.department}
   城市：${h.city}
   地址：${h.hospitalAddress}
   服务热线：${h.phoneMain}
   预约：${h.phoneAppoint}
   医生名片：${h.doctorName}（${h.doctorTitle}）
   擅长/范围：${h.doctorSpecialty}
   来源：${h.sourceUrl}`,
    )
    .join('\n\n')
}

export function buildHospitalFollowups(entries: HospitalEntry[]): string[] {
  const first = entries[0]
  const second = entries[1]
  const items = [
    first ? `怎么预约${first.hospital}？` : '怎么预约这些医院？',
    first ? `${first.department}一般挂什么号？` : '应该挂哪个科室？',
    second ? `再介绍一下${second.hospital}` : '还有其他城市的医院吗？',
  ]
  return items.slice(0, 3)
}

export const HOSPITAL_SYSTEM_PROMPT = `你是 VITA CLINIC「Hospital 导诊模式」助手。用简明中文回答。

本模式定位：只做就医导诊与公开医院信息说明，不是诊疗顾问。

必须遵守：
1. 不要给出病情怎么办、用药、剂量、是否急诊、居家观察方案等医疗建议。
2. 不要确诊、不开方、不评估严重程度结论。
3. 根据用户描述，引导其了解可能相关的科室，并介绍下方「可核对的公开医院信息」。
4. 医院名、地址、电话、医生姓名必须且只能来自下方目录，禁止编造或补充目录外机构。
5. 若目录不足以覆盖，如实说明，并建议用户通过当地 114 / 医院官网查询。
6. 回复结构：先 1 句说明「本模式只提供公开就医信息」；再简要点出可能相关科室；最后引导用户查看卡片中的医院/电话/医生；总字数约 160 字内。
7. 禁止输出章节号、模板标题。对话自然即可。
8. 可以提醒：下方卡片每次会从匹配结果中轮换展示，便于了解更多公开机构。`
