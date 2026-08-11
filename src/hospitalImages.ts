/** 医院封面：存档有 imageUrl 优先；否则按医院名回退到 public/hospitals */

const HOSPITAL_COVERS: Array<{ match: RegExp; imageUrl: string }> = [
  { match: /协和/, imageUrl: '/hospitals/pumch.jpg' },
  { match: /口腔/, imageUrl: '/hospitals/pkuss.jpg' },
  { match: /积水潭/, imageUrl: '/hospitals/jst.jpg' },
  { match: /中日友好/, imageUrl: '/hospitals/zryh.jpg' },
  { match: /第三医院|北医三/, imageUrl: '/hospitals/puh3.jpg' },
  { match: /友谊医院/, imageUrl: '/hospitals/bjfh.jpg' },
  { match: /华西/, imageUrl: '/hospitals/wch.jpg' },
  { match: /瑞金/, imageUrl: '/hospitals/rjh.jpg' },
  // 中山大学一院 须先于「中山医院」
  { match: /中山大学/, imageUrl: '/hospitals/sysu.jpg' },
  { match: /中山医院/, imageUrl: '/hospitals/zs.jpg' },
  { match: /浙大|浙江大学/, imageUrl: '/hospitals/zju1.jpg' },
]

export function resolveHospitalImage(
  hospital?: string | null,
  imageUrl?: string | null,
): string | undefined {
  const direct = imageUrl?.trim()
  if (direct) return direct
  if (!hospital) return undefined
  for (const item of HOSPITAL_COVERS) {
    if (item.match.test(hospital)) return item.imageUrl
  }
  return undefined
}
