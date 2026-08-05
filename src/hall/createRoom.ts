import * as THREE from 'three'
import { HALL_COLORS, mat, chromeMat } from './theme'
import { registerObject } from './collision'

export const ROOM = {
  width: 20,
  depth: 20,
  height: 4.2,
} as const

function makeFloorTexture() {
  const size = 512
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  const tile = 64

  for (let y = 0; y < size; y += tile) {
    for (let x = 0; x < size; x += tile) {
      const odd = (x / tile + y / tile) % 2 === 0
      ctx.fillStyle = odd ? '#d5e2e9' : '#c2d2db'
      ctx.fillRect(x, y, tile, tile)
      ctx.strokeStyle = 'rgba(43, 108, 176, 0.14)'
      ctx.lineWidth = 2
      ctx.strokeRect(x + 1, y + 1, tile - 2, tile - 2)
    }
  }

  // 中央十字导视带
  ctx.fillStyle = 'rgba(59, 130, 246, 0.22)'
  ctx.fillRect(size / 2 - 18, 0, 36, size)
  ctx.fillRect(0, size / 2 - 18, size, 36)

  const tex = new THREE.CanvasTexture(canvas)
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping
  tex.repeat.set(6, 6)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

/** 无缝顶面：极轻径向柔光，无条纹无网格 */
function makeSoftCeilingTexture() {
  const size = 1024
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!

  const bg = ctx.createRadialGradient(size / 2, size / 2, 40, size / 2, size / 2, size * 0.8)
  bg.addColorStop(0, '#fbfcfe')
  bg.addColorStop(0.55, '#f2f6fa')
  bg.addColorStop(1, '#e6eef5')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, size, size)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

function glowStripMat(color: number, emissive: number, intensity = 0.95) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive,
    emissiveIntensity: intensity,
    roughness: 0.28,
    metalness: 0.12,
  })
}

/**
 * 干净托盘天花：外圈回光槽 + 无缝顶面，无中央大方块
 */
function buildDesignedCeiling(scene: THREE.Scene) {
  const ceilY = ROOM.height
  const softTex = makeSoftCeilingTexture()
  const chrome = chromeMat()
  const coveWhite = glowStripMat(0xf8fbff, 0xe0f2fe, 1.3)
  const coveBlue = glowStripMat(0xbae6fd, 0x38bdf8, 0.55)

  // 外圈顶板（略深）
  const outer = new THREE.Mesh(
    new THREE.BoxGeometry(ROOM.width, 0.1, ROOM.depth),
    mat(0xd0dce6, { roughness: 0.9 }),
  )
  outer.position.y = ceilY
  scene.add(outer)

  // 下沉托盘：一整块无缝面，不在中间再嵌大方块
  const drop = 0.18
  const margin = 0.78
  const trayW = ROOM.width - margin * 2
  const trayD = ROOM.depth - margin * 2
  const trayY = ceilY - drop

  const tray = new THREE.Mesh(
    new THREE.BoxGeometry(trayW, 0.06, trayD),
    new THREE.MeshStandardMaterial({
      map: softTex,
      color: 0xffffff,
      roughness: 0.62,
      metalness: 0.02,
      emissive: 0xeef4f9,
      emissiveIntensity: 0.12,
    }),
  )
  tray.position.y = trayY
  scene.add(tray)

  // 托盘侧壁（形成灯槽深度）
  const wallH = drop + 0.02
  const wallMat = mat(0xbccbda, { roughness: 0.68 })
  for (const s of [
    {
      size: [trayW, wallH, 0.035] as [number, number, number],
      pos: [0, ceilY - drop / 2, -trayD / 2] as [number, number, number],
    },
    {
      size: [trayW, wallH, 0.035] as [number, number, number],
      pos: [0, ceilY - drop / 2, trayD / 2] as [number, number, number],
    },
    {
      size: [0.035, wallH, trayD] as [number, number, number],
      pos: [-trayW / 2, ceilY - drop / 2, 0] as [number, number, number],
    },
    {
      size: [0.035, wallH, trayD] as [number, number, number],
      pos: [trayW / 2, ceilY - drop / 2, 0] as [number, number, number],
    },
  ]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(...s.size), wallMat)
    m.position.set(...s.pos)
    scene.add(m)
  }

  // 四周回光槽（主光源）
  const coveY = trayY + 0.05
  const coveInset = margin * 0.46
  for (const c of [
    {
      size: [trayW + 0.2, 0.045, 0.14] as [number, number, number],
      pos: [0, coveY, -ROOM.depth / 2 + coveInset] as [number, number, number],
    },
    {
      size: [trayW + 0.2, 0.045, 0.14] as [number, number, number],
      pos: [0, coveY, ROOM.depth / 2 - coveInset] as [number, number, number],
    },
    {
      size: [0.14, 0.045, trayD + 0.2] as [number, number, number],
      pos: [-ROOM.width / 2 + coveInset, coveY, 0] as [number, number, number],
    },
    {
      size: [0.14, 0.045, trayD + 0.2] as [number, number, number],
      pos: [ROOM.width / 2 - coveInset, coveY, 0] as [number, number, number],
    },
  ]) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(...c.size), coveWhite)
    strip.position.set(...c.pos)
    scene.add(strip)
  }

  // 托盘内侧一圈淡蓝细线（只做点缀）
  for (const b of [
    {
      size: [trayW - 0.3, 0.01, 0.02] as [number, number, number],
      pos: [0, trayY - 0.035, -trayD / 2 + 0.12] as [number, number, number],
    },
    {
      size: [trayW - 0.3, 0.01, 0.02] as [number, number, number],
      pos: [0, trayY - 0.035, trayD / 2 - 0.12] as [number, number, number],
    },
    {
      size: [0.02, 0.01, trayD - 0.3] as [number, number, number],
      pos: [-trayW / 2 + 0.12, trayY - 0.035, 0] as [number, number, number],
    },
    {
      size: [0.02, 0.01, trayD - 0.3] as [number, number, number],
      pos: [trayW / 2 - 0.12, trayY - 0.035, 0] as [number, number, number],
    },
  ]) {
    const line = new THREE.Mesh(new THREE.BoxGeometry(...b.size), coveBlue)
    line.position.set(...b.pos)
    scene.add(line)
  }

  // 托盘外缘金属压条
  for (const edge of [
    {
      size: [trayW + 0.04, 0.022, 0.038] as [number, number, number],
      pos: [0, trayY - 0.035, -trayD / 2] as [number, number, number],
    },
    {
      size: [trayW + 0.04, 0.022, 0.038] as [number, number, number],
      pos: [0, trayY - 0.035, trayD / 2] as [number, number, number],
    },
    {
      size: [0.038, 0.022, trayD] as [number, number, number],
      pos: [-trayW / 2, trayY - 0.035, 0] as [number, number, number],
    },
    {
      size: [0.038, 0.022, trayD] as [number, number, number],
      pos: [trayW / 2, trayY - 0.035, 0] as [number, number, number],
    },
  ]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(...edge.size), chrome)
    rail.position.set(...edge.pos)
    scene.add(rail)
  }

  // 四边各一条细长线性灯（贴边，不占中间）
  const barMat = glowStripMat(0xffffff, 0xf5faff, 1.0)
  const barFrame = mat(0xa0b0be, { roughness: 0.32, metalness: 0.65 })
  const barInset = 2.4
  const barLen = 8.5
  for (const b of [
    {
      size: [barLen, 0.03, 0.14] as [number, number, number],
      pos: [0, trayY - 0.02, -trayD / 2 + barInset] as [number, number, number],
    },
    {
      size: [barLen, 0.03, 0.14] as [number, number, number],
      pos: [0, trayY - 0.02, trayD / 2 - barInset] as [number, number, number],
    },
    {
      size: [0.14, 0.03, barLen] as [number, number, number],
      pos: [-trayW / 2 + barInset, trayY - 0.02, 0] as [number, number, number],
    },
    {
      size: [0.14, 0.03, barLen] as [number, number, number],
      pos: [trayW / 2 - barInset, trayY - 0.02, 0] as [number, number, number],
    },
  ]) {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(b.size[0] + 0.08, 0.028, b.size[2] + 0.06),
      barFrame,
    )
    frame.position.set(...b.pos)
    scene.add(frame)

    const bar = new THREE.Mesh(new THREE.BoxGeometry(...b.size), barMat)
    bar.position.set(b.pos[0], b.pos[1] - 0.012, b.pos[2])
    scene.add(bar)

    const pl = new THREE.PointLight(0xf0f7ff, 0.36, 11, 2)
    pl.position.set(b.pos[0], b.pos[1] - 0.5, b.pos[2])
    scene.add(pl)
  }

  // 中央圆形灯（简单吸顶柔光，破开方块感）
  const lampY = trayY - 0.02
  const lampR = 1.65

  const lampRing = new THREE.Mesh(
    new THREE.TorusGeometry(lampR + 0.08, 0.04, 10, 48),
    mat(0xb0bec9, { roughness: 0.35, metalness: 0.55 }),
  )
  lampRing.rotation.x = Math.PI / 2
  lampRing.position.set(0, lampY, 0)
  scene.add(lampRing)

  const lampDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(lampR, lampR, 0.04, 48),
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xf0f7ff,
      emissiveIntensity: 1.05,
      roughness: 0.35,
      metalness: 0.02,
    }),
  )
  lampDisc.position.set(0, lampY - 0.01, 0)
  scene.add(lampDisc)

  const lampLight = new THREE.PointLight(0xf5faff, 0.7, 16, 2)
  lampLight.position.set(0, lampY - 0.55, 0)
  scene.add(lampLight)

  // 回光槽补光
  for (const [x, z] of [
    [0, -8.3],
    [0, 8.3],
    [-8.3, 0],
    [8.3, 0],
  ] as const) {
    const light = new THREE.PointLight(0xe8f2fb, 0.32, 15, 2)
    light.position.set(x, ceilY - 0.6, z)
    scene.add(light)
  }
}

type SignStyle = 'hero' | 'zone'

type WallSignOpts = {
  title: string
  subtitle?: string
  code?: string
  en?: string
  style?: SignStyle
  w?: number
  h?: number
}

/** 高端医院导视牌：冷白亚克力 + 临床蓝点缀 + 分区编码 */
function makeWallSign(opts: WallSignOpts) {
  const style = opts.style ?? 'zone'
  const w = opts.w ?? (style === 'hero' ? 1024 : 640)
  const h = opts.h ?? (style === 'hero' ? 280 : 200)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!

  // 冷白渐变底板（仿亚克力背光）
  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, '#f7fbfe')
  bg.addColorStop(0.55, '#eef5fb')
  bg.addColorStop(1, '#e4eef7')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  // 细金属边
  ctx.strokeStyle = 'rgba(29, 78, 137, 0.22)'
  ctx.lineWidth = 4
  ctx.strokeRect(3, 3, w - 6, h - 6)

  // 左侧临床蓝导视条
  const rail = ctx.createLinearGradient(0, 0, 0, h)
  rail.addColorStop(0, '#1e5a9c')
  rail.addColorStop(0.5, '#2b6cb0')
  rail.addColorStop(1, '#1a4a82')
  ctx.fillStyle = rail
  ctx.fillRect(0, 0, style === 'hero' ? 72 : 28, h)

  // 十字医疗标识
  const cx = style === 'hero' ? 36 : 14
  const cy = h / 2
  const arm = style === 'hero' ? 18 : 8
  const thick = style === 'hero' ? 7 : 3.5
  ctx.fillStyle = '#f0f7ff'
  ctx.fillRect(cx - thick / 2, cy - arm, thick, arm * 2)
  ctx.fillRect(cx - arm, cy - thick / 2, arm * 2, thick)

  if (style === 'hero') {
    // 英文眉标
    ctx.fillStyle = '#5b8fc7'
    ctx.font = '600 22px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(opts.en ?? 'MEDICAL DEVICE EXHIBITION', 108, 78)

    // 主标题
    ctx.fillStyle = '#0f2848'
    ctx.font = '700 64px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.fillText(opts.title, 108, 155)

    // 副标题
    if (opts.subtitle) {
      ctx.fillStyle = '#3d6fa3'
      ctx.font = '500 26px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
      ctx.fillText(opts.subtitle, 108, 210)
    }

    // 底部青色光带
    const glow = ctx.createLinearGradient(90, 0, w - 40, 0)
    glow.addColorStop(0, 'rgba(56, 189, 248, 0)')
    glow.addColorStop(0.15, 'rgba(56, 189, 248, 0.85)')
    glow.addColorStop(0.85, 'rgba(59, 130, 246, 0.9)')
    glow.addColorStop(1, 'rgba(59, 130, 246, 0)')
    ctx.fillStyle = glow
    ctx.fillRect(90, h - 18, w - 130, 5)
  } else {
    const left = 56

    // 分区编码
    if (opts.code) {
      ctx.fillStyle = '#2b6cb0'
      ctx.font = '700 28px "Segoe UI", monospace'
      ctx.textAlign = 'left'
      ctx.fillText(opts.code, left, 58)

      ctx.strokeStyle = 'rgba(43, 108, 176, 0.35)'
      ctx.lineWidth = 1.5
      ctx.beginPath()
      ctx.moveTo(left, 72)
      ctx.lineTo(left + 48, 72)
      ctx.stroke()
    }

    // 中文区名
    ctx.fillStyle = '#0f2848'
    ctx.font = '700 52px "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'left'
    ctx.fillText(opts.title, left, opts.code ? 130 : 110)

    // 英文副标
    if (opts.en) {
      ctx.fillStyle = '#6b8fb0'
      ctx.font = '500 22px "Segoe UI", "PingFang SC", sans-serif'
      ctx.fillText(opts.en, left, opts.code ? 168 : 148)
    }

    // 右下角细装饰线
    ctx.fillStyle = 'rgba(43, 108, 176, 0.45)'
    ctx.fillRect(w - 64, h - 22, 40, 3)
  }

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

/** 金属框 + 背光的导视牌组件 */
function mountSignage(
  scene: THREE.Scene,
  opts: {
    map: THREE.CanvasTexture
    size: [number, number]
    position: [number, number, number]
    rotY?: number
    depth?: number
  },
) {
  const [sw, sh] = opts.size
  const depth = opts.depth ?? 0.06
  const group = new THREE.Group()
  group.position.set(...opts.position)
  group.rotation.y = opts.rotY ?? 0

  // 外框（拉丝金属）
  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(sw + 0.12, sh + 0.12, depth + 0.02),
    mat(0xc8d4de, { metalness: 0.82, roughness: 0.28 }),
  )
  frame.position.z = -0.01
  group.add(frame)

  // 牌面
  const face = new THREE.Mesh(
    new THREE.BoxGeometry(sw, sh, depth),
    new THREE.MeshStandardMaterial({
      map: opts.map,
      roughness: 0.42,
      metalness: 0.08,
    }),
  )
  face.position.z = 0.01
  group.add(face)

  // 底部薄光带（背光感）
  const under = new THREE.Mesh(
    new THREE.BoxGeometry(sw * 0.92, 0.04, 0.04),
    new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x38bdf8,
      emissiveIntensity: 0.7,
      roughness: 0.3,
    }),
  )
  under.position.set(0, -sh / 2 - 0.06, 0.02)
  group.add(under)

  // 局部补光，让牌面更干净
  const glow = new THREE.PointLight(0xdbeafe, 0.45, 4.5, 2)
  glow.position.set(0, 0, 0.8)
  group.add(glow)

  scene.add(group)
  return group
}

/** 左右墙各挂三张医疗照片：左 wall-l1~3，右 wall-r1~3 */
function hangWallPhotos(scene: THREE.Scene, halfW: number, panelPickables: THREE.Object3D[]) {
  const loader = new THREE.TextureLoader()
  const frameMat = mat(0xf1f5f9, { roughness: 0.55, metalness: 0.05 })
  const picW = 2.4
  const picH = 1.75
  const border = 0.1
  const zSlots = [-4.6, 0, 4.6] as const

  const sides: { side: -1 | 1; ids: string[]; urls: string[] }[] = [
    {
      side: -1,
      ids: ['wall-l1', 'wall-l2', 'wall-l3'],
      urls: ['/hall/wall-l1.png', '/hall/wall-l2.png', '/hall/wall-l3.png'],
    },
    {
      side: 1,
      ids: ['wall-r1', 'wall-r2', 'wall-r3'],
      urls: ['/hall/wall-r1.png', '/hall/wall-r2.png', '/hall/wall-r3.png'],
    },
  ]

  for (const { side, ids, urls } of sides) {
    urls.forEach((url, i) => {
      const z = zSlots[i]
      const panelId = ids[i]
      // 贴在墙内侧，整体朝房间中心偏移
      const x = side * (halfW - 0.2)

      const group = new THREE.Group()
      group.name = `hall-panel-${panelId}`
      group.userData.hallPanelId = panelId
      group.position.set(x, 2.15, z)
      // 左转墙：组朝向 +X；右转墙：组朝向 -X
      group.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2

      const tag = (obj: THREE.Object3D) => {
        obj.userData.hallPanelId = panelId
        panelPickables.push(obj)
      }

      // 白色外框（在本地 XY 平面上，朝 +Z 即房间内侧）
      const frame = new THREE.Mesh(
        new THREE.BoxGeometry(picW + border * 2, picH + border * 2, 0.06),
        frameMat,
      )
      frame.position.z = -0.02
      tag(frame)
      group.add(frame)

      // 临床蓝窄边（只做一圈，不盖住画面）
      const mkRail = (w: number, h: number, px: number, py: number) => {
        const rail = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, 0.04),
          mat(HALL_COLORS.accentHot, { roughness: 0.4 }),
        )
        rail.position.set(px, py, 0.005)
        group.add(rail)
      }
      mkRail(picW + 0.06, 0.035, 0, picH / 2 + 0.01)
      mkRail(picW + 0.06, 0.035, 0, -picH / 2 - 0.01)
      mkRail(0.035, picH, picW / 2 + 0.01, 0)
      mkRail(0.035, picH, -picW / 2 - 0.01, 0)

      // 占位底板（加载前不至于镂空；加载后被照片盖住）
      const backing = new THREE.Mesh(
        new THREE.PlaneGeometry(picW, picH),
        mat(0x1e3a5f, { roughness: 1 }),
      )
      backing.position.z = 0.02
      tag(backing)
      group.add(backing)

      // 不可见点击面：贴图异步加载时也能点中展板
      const hit = new THREE.Mesh(
        new THREE.PlaneGeometry(picW + border, picH + border),
        new THREE.MeshBasicMaterial({ visible: false, side: THREE.DoubleSide }),
      )
      hit.position.z = 0.04
      tag(hit)
      group.add(hit)

      loader.load(
        url,
        (tex) => {
          tex.colorSpace = THREE.SRGBColorSpace
          tex.anisotropy = 8
          // BasicMaterial：不受光照影响，保证照片一定看得见
          const photo = new THREE.Mesh(
            new THREE.PlaneGeometry(picW, picH),
            new THREE.MeshBasicMaterial({ map: tex }),
          )
          photo.position.z = 0.03
          photo.userData.hallPanelId = panelId
          group.add(photo)
          backing.visible = false
        },
        undefined,
        (err) => {
          console.error('[hall] wall photo failed:', url, err)
        },
      )

      scene.add(group)

      const glow = new THREE.PointLight(0xffffff, 0.7, 5.5, 2)
      glow.position.set(side * (halfW - 1.4), 2.3, z)
      scene.add(glow)
    })
  }
}

export function createRoom(
  scene: THREE.Scene,
  colliders: THREE.Box3[],
  panelPickables: THREE.Object3D[] = [],
) {
  const wallMat = mat(HALL_COLORS.wall, { roughness: 0.88 })
  const accentMat = mat(HALL_COLORS.accent, { roughness: 0.45, metalness: 0.2 })
  const chrome = chromeMat()

  const floorTex = makeFloorTexture()
  const floor = new THREE.Mesh(
    new THREE.BoxGeometry(ROOM.width, 0.12, ROOM.depth),
    mat(0xffffff, { map: floorTex, roughness: 0.35, metalness: 0.15 }),
  )
  floor.position.y = -0.06
  floor.receiveShadow = true
  scene.add(floor)

  buildDesignedCeiling(scene)

  const wallThickness = 0.28
  const halfW = ROOM.width / 2
  const halfD = ROOM.depth / 2
  const wallY = ROOM.height / 2

  const walls: { size: [number, number, number]; pos: [number, number, number] }[] = [
    { size: [ROOM.width, ROOM.height, wallThickness], pos: [0, wallY, -halfD] },
    { size: [ROOM.width, ROOM.height, wallThickness], pos: [0, wallY, halfD] },
    { size: [wallThickness, ROOM.height, ROOM.depth], pos: [-halfW, wallY, 0] },
    { size: [wallThickness, ROOM.height, ROOM.depth], pos: [halfW, wallY, 0] },
  ]

  for (const w of walls) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...w.size), wallMat)
    mesh.position.set(...w.pos)
    mesh.receiveShadow = true
    scene.add(mesh)
    mesh.updateMatrixWorld(true)
    registerObject(mesh, colliders, 0.02)
  }

  // 腰线装饰带（医院走廊浅色护墙板）
  const dado = new THREE.Mesh(
    new THREE.BoxGeometry(ROOM.width - 0.5, 1.05, 0.035),
    mat(0xe2ebf2, { roughness: 0.82 }),
  )
  dado.position.set(0, 0.62, -halfD + 0.16)
  scene.add(dado)

  const dadoCap = new THREE.Mesh(
    new THREE.BoxGeometry(ROOM.width - 0.5, 0.045, 0.05),
    mat(HALL_COLORS.accentHot, { roughness: 0.4, metalness: 0.15 }),
  )
  dadoCap.position.set(0, 1.16, -halfD + 0.17)
  scene.add(dadoCap)

  const dado2 = dado.clone()
  dado2.position.z = halfD - 0.16
  scene.add(dado2)

  const dadoCap2 = dadoCap.clone()
  dadoCap2.position.z = halfD - 0.17
  scene.add(dadoCap2)

  // 踢脚（前后墙）+ 四周金属顶线
  for (const z of [-halfD + 0.18, halfD - 0.18]) {
    const skirting = new THREE.Mesh(new THREE.BoxGeometry(ROOM.width - 0.5, 0.14, 0.06), accentMat)
    skirting.position.set(0, 0.07, z)
    scene.add(skirting)
  }
  for (const z of [-halfD + 0.16, halfD - 0.16]) {
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(ROOM.width - 0.4, 0.06, 0.05), chrome)
    cornice.position.set(0, ROOM.height - 0.18, z)
    scene.add(cornice)
  }
  for (const x of [-halfW + 0.16, halfW - 0.16]) {
    const cornice = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, ROOM.depth - 0.4), chrome)
    cornice.position.set(x, ROOM.height - 0.18, 0)
    scene.add(cornice)
  }

  // 左右墙各挂 3 张医疗图片（可点击打开分拆标注）
  hangWallPhotos(scene, halfW, panelPickables)

  // 入口巨幅导视：冷白亚克力主牌 + 金属框
  mountSignage(scene, {
    map: makeWallSign({
      style: 'hero',
      title: 'VITA 医疗器械展厅',
      subtitle: 'Clinical Device Gallery  ·  Interactive Exhibition',
      en: 'VITA  ·  MEDICAL SHOWROOM',
    }),
    size: [7.2, 1.85],
    position: [0, 2.55, -halfD + 0.2],
    depth: 0.07,
  })

  // 主牌下方水平导视线（医院走廊常见）
  const guideRail = new THREE.Mesh(
    new THREE.BoxGeometry(7.4, 0.035, 0.05),
    new THREE.MeshStandardMaterial({
      color: 0x2b6cb0,
      emissive: 0x1d4e89,
      emissiveIntensity: 0.35,
      roughness: 0.35,
      metalness: 0.25,
    }),
  )
  guideRail.position.set(0, 1.48, -halfD + 0.2)
  scene.add(guideRail)

  // 分区导视牌（带编码，仿医院 wayfinding）
  const zones: {
    title: string
    code: string
    en: string
    x: number
    z: number
    rotY: number
  }[] = [
    { title: '诊疗区', code: '01', en: 'CONSULTATION', x: -6.8, z: -halfD + 0.22, rotY: 0 },
    { title: '监护急救', code: '02', en: 'MONITORING & ICU', x: 6.8, z: -halfD + 0.22, rotY: 0 },
    { title: '护理站', code: '03', en: 'NURSE STATION', x: 0, z: halfD - 0.22, rotY: Math.PI },
  ]
  for (const z of zones) {
    mountSignage(scene, {
      map: makeWallSign({
        style: 'zone',
        title: z.title,
        code: z.code,
        en: z.en,
      }),
      size: [2.55, 0.95],
      position: [z.x, 3.15, z.z],
      rotY: z.rotY,
      depth: 0.055,
    })
  }

  // 柱子（医疗白柱 + 临床蓝腰线）
  for (const [x, z] of [
    [-6, -6],
    [6, -6],
    [-6, 6],
    [6, 6],
  ] as const) {
    const col = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.26, ROOM.height - 0.2, 20),
      mat(0xf0f7f8, { roughness: 0.55, metalness: 0.08 }),
    )
    col.position.set(x, ROOM.height / 2, z)
    col.castShadow = true
    scene.add(col)
    col.updateMatrixWorld(true)
    registerObject(col, colliders, 0.08)

    // 中段医疗标识环
    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(0.235, 0.245, 0.18, 20),
      mat(HALL_COLORS.accentHot, { roughness: 0.4, metalness: 0.1 }),
    )
    band.position.set(x, 1.35, z)
    scene.add(band)

    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.32, 0.08, 20),
      mat(HALL_COLORS.accent, { roughness: 0.45 }),
    )
    cap.position.set(x, 0.08, z)
    scene.add(cap)

    const topCap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.28, 0.06, 20),
      mat(0xe2eef2, { roughness: 0.5 }),
    )
    topCap.position.set(x, ROOM.height - 0.12, z)
    scene.add(topCap)
  }

  scene.add(new THREE.AmbientLight(0xdce9ef, 0.62))
  const sun = new THREE.DirectionalLight(0xffffff, 0.95)
  sun.position.set(6, 14, 4)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  sun.shadow.camera.near = 1
  sun.shadow.camera.far = 40
  sun.shadow.camera.left = -12
  sun.shadow.camera.right = 12
  sun.shadow.camera.top = 12
  sun.shadow.camera.bottom = -12
  scene.add(sun)

  const fill = new THREE.DirectionalLight(0xbfdbfe, 0.35)
  fill.position.set(-8, 6, -4)
  scene.add(fill)
}
