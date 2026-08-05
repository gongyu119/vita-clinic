import * as THREE from 'three'

/** 高端医疗展馆色板：冷白展厅 + 临床蓝点缀（医院导视常用） */
export const HALL_COLORS = {
  wall: 0xeef3f7,
  wallDeep: 0xd0dbe5,
  floorLight: 0xdce5ec,
  floorDark: 0xc2cfd9,
  ceiling: 0xf7fafc,
  accent: 0x1d4e89,
  accentHot: 0x2b6cb0,
  accentGlow: 0x93c5fd,
  metal: 0x9aa8b4,
  metalBright: 0xc5ced6,
  chrome: 0xe8eef2,
  device: 0xf5f8fa,
  deviceDark: 0x1e293b,
  screen: 0x06121a,
  screenGlow: 0x38bdf8,
  wood: 0x8b6914,
  mattress: 0xf8fafc,
  sheet: 0xe0f2fe,
  pillow: 0xffffff,
  rubber: 0x1f2937,
  plastic: 0xf1f5f9,
  fluid: 0x7dd3fc,
  warning: 0xf59e0b,
  danger: 0xef4444,
  panel: 0xf0f7ff,
  glass: 0xbae6fd,
} as const

export function mat(color: number, extras?: Partial<THREE.MeshStandardMaterialParameters>) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.72,
    metalness: 0.08,
    ...extras,
  })
}

export function chromeMat(color = HALL_COLORS.chrome) {
  return mat(color, { metalness: 0.85, roughness: 0.22 })
}

export function plasticMat(color = HALL_COLORS.plastic) {
  return mat(color, { metalness: 0.05, roughness: 0.45 })
}

/** 展品浮空铭牌（Canvas → Sprite） */
export function makeLabel(title: string, subtitle?: string) {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 160
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, canvas.width, canvas.height)

  // 玻璃卡片底
  ctx.fillStyle = 'rgba(15, 35, 58, 0.86)'
  roundRect(ctx, 16, 20, 480, 120, 18)
  ctx.fill()

  // 临床蓝左边条
  ctx.fillStyle = '#3b82f6'
  roundRect(ctx, 16, 20, 10, 120, 4)
  ctx.fill()

  ctx.fillStyle = '#f0f7ff'
  ctx.font = 'bold 42px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
  ctx.fillText(title, 48, 78)

  if (subtitle) {
    ctx.fillStyle = '#93c5fd'
    ctx.font = '24px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText(subtitle, 48, 118)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }),
  )
  sprite.scale.set(1.55, 0.48, 1)
  sprite.center.set(0.5, 0)
  return sprite
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

/** ECG 波形屏幕贴图 */
export function makeEcgTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 160
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#041018'
  ctx.fillRect(0, 0, 256, 160)

  // 网格
  ctx.strokeStyle = 'rgba(59, 130, 246, 0.22)'
  ctx.lineWidth = 1
  for (let x = 0; x < 256; x += 16) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, 160)
    ctx.stroke()
  }
  for (let y = 0; y < 160; y += 16) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(256, y)
    ctx.stroke()
  }

  // 波形
  ctx.strokeStyle = '#38bdf8'
  ctx.lineWidth = 2.5
  ctx.beginPath()
  const mid = 80
  for (let x = 0; x < 256; x++) {
    const t = (x / 256) * Math.PI * 6
    let y = mid
    const phase = t % (Math.PI * 2)
    if (phase > 1.2 && phase < 1.45) y = mid - 48
    else if (phase > 1.45 && phase < 1.7) y = mid + 28
    else y = mid + Math.sin(t * 0.5) * 4
    if (x === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()

  ctx.fillStyle = '#93c5fd'
  ctx.font = 'bold 18px monospace'
  ctx.fillText('HR 72', 12, 24)
  ctx.fillText('SpO₂ 98', 100, 24)
  ctx.fillStyle = '#94a3b8'
  ctx.font = '12px monospace'
  ctx.fillText('ECG · LEAD II', 12, 148)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 展台圆形地标光圈 */
export function makeSpotlightRing(radius = 1.1) {
  const g = new THREE.Group()
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(radius * 0.72, radius, 48),
    new THREE.MeshBasicMaterial({
      color: HALL_COLORS.accentHot,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
    }),
  )
  ring.rotation.x = -Math.PI / 2
  ring.position.y = 0.02
  g.add(ring)

  const inner = new THREE.Mesh(
    new THREE.CircleGeometry(radius * 0.7, 32),
    new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.08,
      side: THREE.DoubleSide,
    }),
  )
  inner.rotation.x = -Math.PI / 2
  inner.position.y = 0.015
  g.add(inner)
  return g
}
