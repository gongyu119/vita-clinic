import * as THREE from 'three'
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import {
  HALL_COLORS,
  mat,
  chromeMat,
  plasticMat,
  makeLabel,
  makeEcgTexture,
  makeSpotlightRing,
} from './theme'
import { registerObject } from './collision'

const fbxLoader = new FBXLoader()
const textureLoader = new THREE.TextureLoader()

/** 改展品外观时递增，触发展厅 useEffect 重建场景 */
export const HALL_EQUIPMENT_REV = 35

/** 展品导览目录（与场景摆放一一对应；无影灯属环境光不入目录） */
export type HallExhibit = {
  id: string
  name: string
  en: string
  zone: '诊疗区' | '监护急救' | '护理站'
  x: number
  z: number
  rotY: number
  /** 参观站位相对展品的水平距离（未指定 viewX/viewZ 时使用） */
  viewDist: number
  lookY: number
  /** 可选：点击导览时的固定站位（比默认「朝中心」更准） */
  viewX?: number
  viewZ?: number
}

export const HALL_EXHIBITS: HallExhibit[] = [
  {
    id: 'bed',
    name: '电动病床',
    en: 'Hospital Bed',
    zone: '诊疗区',
    x: -5.5,
    z: -4,
    rotY: Math.PI / 2,
    viewDist: 3.4,
    lookY: 1.0,
  },
  {
    id: 'iv',
    name: '输液架',
    en: 'IV Stand',
    zone: '诊疗区',
    x: -3.8,
    z: -3.2,
    rotY: 0,
    viewDist: 2.6,
    lookY: 1.4,
  },
  {
    id: 'mri',
    name: 'MRI 扫描仪',
    en: 'MRI Scanner',
    zone: '诊疗区',
    x: -4.2,
    z: 2.2,
    rotY: Math.PI / 5,
    viewDist: 4.2,
    lookY: 1.3,
  },
  {
    id: 'monitor',
    name: '心电监护',
    en: 'Patient Monitor',
    zone: '监护急救',
    x: 5.2,
    z: -4.2,
    rotY: Math.atan2(-5.2, 4.2),
    viewDist: 2.8,
    lookY: 1.1,
  },
  {
    id: 'aed',
    name: '除颤仪',
    en: 'AED',
    zone: '监护急救',
    x: 5.5,
    z: 0.5,
    rotY: -Math.PI / 6,
    viewDist: 2.6,
    lookY: 1.0,
  },
  {
    id: 'o2',
    name: '氧气瓶',
    en: 'Oxygen Tank',
    zone: '监护急救',
    x: 4.2,
    z: 3.2,
    rotY: Math.PI / 8,
    viewDist: 2.5,
    lookY: 1.1,
  },
  // 站位对齐截图：从左侧空地正对右墙看轮椅（墙面照片在后、柱子在右侧）
  {
    id: 'wheelchair',
    name: '医用轮椅',
    en: 'Wheelchair',
    zone: '监护急救',
    x: 6.2,
    z: 4.5,
    rotY: -Math.PI / 3,
    viewDist: 3.4,
    lookY: 1.0,
    viewX: 2.6,
    viewZ: 4.35,
  },
  {
    id: 'nurse',
    name: '护士工作站',
    en: 'Nurse Station',
    zone: '护理站',
    x: 0,
    z: 6.5,
    rotY: Math.PI,
    viewDist: 3.6,
    lookY: 1.2,
  },
]

/**
 * FBX 常自带灯光/相机；异步加载后加入场景会把整厅瞬间洗白。
 * keepParts: 只清灯光/相机，保留底座等小件（输液架等用）。
 * 默认还会丢掉黑色废面片、过小垃圾网格（病床/轮椅用）。
 */
function sanitizeImportedModel(root: THREE.Object3D, opts?: { keepParts?: boolean }) {
  const removeList: THREE.Object3D[] = []
  root.traverse((o) => {
    if (o instanceof THREE.Light || o instanceof THREE.Camera) {
      removeList.push(o)
      return
    }
    if (opts?.keepParts || !(o instanceof THREE.Mesh)) return
    const mat0 = Array.isArray(o.material) ? o.material[0] : o.material
    const c = mat0 && 'color' in mat0 ? (mat0 as THREE.MeshPhongMaterial).color : null
    const lum = c ? 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b : 1
    const verts = o.geometry?.getAttribute('position')?.count ?? 0
    if (lum < 0.12 || verts < 200) removeList.push(o)
  })
  for (const o of removeList) o.parent?.remove(o)
}

/** 把外部模型缩放到目标高度（或最长水平边）并贴地居中 */
function fitModelToHall(model: THREE.Object3D, targetHeight = 1.15, targetLength?: number) {
  model.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(model)
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())

  let scale: number
  if (targetLength != null) {
    const len = Math.max(size.x, size.z)
    scale = targetLength / Math.max(len, 0.001)
  } else {
    scale = targetHeight / Math.max(size.y, 0.001)
  }

  model.scale.setScalar(scale)
  model.position.set(-center.x * scale, -box.min.y * scale, -center.z * scale)

  model.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true
      o.receiveShadow = true
    }
  })
}

function addGroup(
  scene: THREE.Scene,
  colliders: THREE.Box3[],
  group: THREE.Group,
  x: number,
  z: number,
  rotY = 0,
  labelY = 2.4,
  title?: string,
  subtitle?: string,
  colliderSize: [number, number, number] = [1.2, 1.6, 1.2],
) {
  group.position.set(x, 0, z)
  group.rotation.y = rotY

  if (title) {
    const label = makeLabel(title, subtitle)
    label.position.set(0, labelY, 0)
    group.add(label)
  }

  const ring = makeSpotlightRing(Math.max(colliderSize[0], colliderSize[2]) * 0.55)
  group.add(ring)

  const spot = new THREE.SpotLight(0xffffff, 2.2, 8, Math.PI / 7, 0.45, 1)
  spot.position.set(0, 3.6, 0.8)
  spot.target.position.set(0, 0.6, 0)
  group.add(spot)
  group.add(spot.target)

  const hit = new THREE.Mesh(
    new THREE.BoxGeometry(...colliderSize),
    new THREE.MeshBasicMaterial({ visible: false }),
  )
  hit.position.y = colliderSize[1] / 2
  group.add(hit)

  scene.add(group)
  group.updateMatrixWorld(true)
  registerObject(hit, colliders)
  return group
}

function enableShadow(root: THREE.Object3D) {
  root.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      o.castShadow = true
      o.receiveShadow = true
    }
  })
}

/** 病床 FBX 上色：白架 + 青蓝床垫 + 黑轮（床头/床尾青绿用方板另贴） */
type BedPart = 'frame' | 'mattress' | 'wheel'

function paintHospitalBedColors(model: THREE.Object3D) {
  model.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(model)
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  const minY = box.min.y
  const h = Math.max(size.y, 0.001)
  const halfX = Math.max(size.x * 0.5, 0.001)
  const halfZ = Math.max(size.z * 0.5, 0.001)
  const longIsX = size.x >= size.z

  const materials: Record<BedPart, THREE.MeshStandardMaterial> = {
    frame: new THREE.MeshStandardMaterial({
      color: 0xf7fafc,
      metalness: 0.1,
      roughness: 0.38,
    }),
    mattress: new THREE.MeshStandardMaterial({
      color: 0x5eb8c8,
      metalness: 0.02,
      roughness: 0.78,
    }),
    wheel: new THREE.MeshStandardMaterial({
      color: 0x1c1f24,
      metalness: 0.05,
      roughness: 0.9,
    }),
  }

  const classify = (t: number, along: number, across: number, up: number): BedPart => {
    if (t < 0.09) return 'wheel'
    if (up > 0.55 && t > 0.4 && t < 0.78 && along < 0.85 && across < 0.85) return 'mattress'
    return 'frame'
  }

  const replacements: { parent: THREE.Object3D; old: THREE.Mesh; next: THREE.Group }[] = []
  const v = new THREE.Vector3()
  const n = new THREE.Vector3()

  model.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return

    let geom = o.geometry
    if (geom.index) geom = geom.toNonIndexed()
    if (!geom.getAttribute('normal')) geom.computeVertexNormals()

    const pos = geom.getAttribute('position')
    const nor = geom.getAttribute('normal')
    if (!pos || !nor || pos.count < 3) return

    o.updateMatrixWorld(true)
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(o.matrixWorld)
    const buckets: Record<BedPart, number[]> = {
      frame: [],
      mattress: [],
      wheel: [],
    }

    for (let i = 0; i < pos.count; i += 3) {
      let avgT = 0
      let avgAlong = 0
      let avgAcross = 0
      let avgUp = 0

      for (let k = 0; k < 3; k++) {
        const idx = i + k
        v.fromBufferAttribute(pos, idx).applyMatrix4(o.matrixWorld)
        n.fromBufferAttribute(nor, idx).applyMatrix3(normalMatrix).normalize()
        const nx = Math.abs(v.x - center.x) / halfX
        const nz = Math.abs(v.z - center.z) / halfZ
        avgT += (v.y - minY) / h
        avgAlong += longIsX ? nx : nz
        avgAcross += longIsX ? nz : nx
        avgUp += n.y
      }
      avgT /= 3
      avgAlong /= 3
      avgAcross /= 3
      avgUp /= 3

      const part = classify(avgT, avgAlong, avgAcross, avgUp)
      buckets[part].push(i, i + 1, i + 2)
    }

    const next = new THREE.Group()
    next.name = o.name || 'bed-painted'
    next.position.copy(o.position)
    next.quaternion.copy(o.quaternion)
    next.scale.copy(o.scale)

    for (const key of Object.keys(buckets) as BedPart[]) {
      const ids = buckets[key]
      if (ids.length === 0) continue

      const newPos = new Float32Array(ids.length * 3)
      const newNor = new Float32Array(ids.length * 3)
      for (let j = 0; j < ids.length; j++) {
        const vi = ids[j]
        newPos[j * 3] = pos.getX(vi)
        newPos[j * 3 + 1] = pos.getY(vi)
        newPos[j * 3 + 2] = pos.getZ(vi)
        newNor[j * 3] = nor.getX(vi)
        newNor[j * 3 + 1] = nor.getY(vi)
        newNor[j * 3 + 2] = nor.getZ(vi)
      }

      const partGeom = new THREE.BufferGeometry()
      partGeom.setAttribute('position', new THREE.BufferAttribute(newPos, 3))
      partGeom.setAttribute('normal', new THREE.BufferAttribute(newNor, 3))

      const mesh = new THREE.Mesh(partGeom, materials[key])
      mesh.castShadow = true
      mesh.receiveShadow = true
      next.add(mesh)
    }

    if (o.parent) replacements.push({ parent: o.parent, old: o, next })
  })

  for (const { parent, old, next } of replacements) {
    parent.add(next)
    parent.remove(old)
    old.geometry.dispose()
  }
}

/** 在床头/床尾贴干净青绿方板（避免在 FBX 上三角分色出锯齿） */
function addHospitalBedEndPanels(model: THREE.Object3D) {
  model.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(model)
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  const longIsX = size.x >= size.z

  const teal = new THREE.MeshStandardMaterial({
    color: 0x2f9aab,
    metalness: 0.08,
    roughness: 0.45,
  })

  const along = longIsX ? size.x : size.z
  const across = longIsX ? size.z : size.x
  const panelW = across * 0.62
  const panelH = size.y * 0.42
  const panelT = 0.04
  const y = box.min.y + size.y * 0.62
  const endOffset = along * 0.5 - 0.02

  for (const sign of [-1, 1] as const) {
    const geom = longIsX
      ? new THREE.BoxGeometry(panelT, panelH, panelW)
      : new THREE.BoxGeometry(panelW, panelH, panelT)
    const panel = new THREE.Mesh(geom, teal)
    if (longIsX) {
      panel.position.set(center.x + sign * endOffset, y, center.z)
    } else {
      panel.position.set(center.x, y, center.z + sign * endOffset)
    }
    panel.castShadow = true
    panel.receiveShadow = true
    model.add(panel)
  }
}

/** 电动病床 —— public/models/bed.fbx（清掉自带灯光与黑色废片） */
export function createHospitalBed(
  scene: THREE.Scene,
  colliders: THREE.Box3[],
  x: number,
  z: number,
  rotY = 0,
) {
  const g = new THREE.Group()

  addGroup(scene, colliders, g, x, z, rotY, 2.15, '电动病床', 'Hospital Bed', [2.4, 1.35, 1.25])

  fbxLoader.load(
    '/models/bed.fbx',
    (model) => {
      sanitizeImportedModel(model)
      fitModelToHall(model, 1.15, 2.2)
      paintHospitalBedColors(model)
      addHospitalBedEndPanels(model)
      g.add(model)
    },
    undefined,
    (err) => {
      console.error('[hall] bed.fbx 加载失败', err)
    },
  )

  return g
}

/** 医用输液架 —— CGTrader MedicalStand.fbx：亮银支架为主，轮子用中灰（别死黑） */
function applyMedicalStandLook(root: THREE.Object3D) {
  const chrome = new THREE.MeshStandardMaterial({
    color: 0xe8eef2,
    metalness: 0.78,
    roughness: 0.32,
  })
  const plastic = new THREE.MeshStandardMaterial({
    color: 0xf1f5f9,
    metalness: 0.05,
    roughness: 0.48,
  })
  // 中灰，避免死黑贴地看不见
  const rubber = new THREE.MeshStandardMaterial({
    color: 0x6b7280,
    metalness: 0.08,
    roughness: 0.82,
  })
  const fluid = new THREE.MeshStandardMaterial({
    color: 0x7dd3fc,
    metalness: 0.05,
    roughness: 0.28,
    transparent: true,
    opacity: 0.72,
  })

  const tmpSize = new THREE.Vector3()

  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return

    const name = `${o.name} ${o.parent?.name ?? ''}`.toLowerCase()
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    const base = mats[0] as THREE.MeshPhongMaterial | THREE.MeshStandardMaterial | undefined
    const c = base && 'color' in base ? base.color : null
    const lum = c ? 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b : 0.5

    if (/tire|tyre|wheel|caster|rubber|轮|胶/.test(name)) {
      o.material = rubber
      return
    }
    if (/bag|fluid|bottle|drip|液|袋/.test(name)) {
      o.material = fluid
      return
    }
    if (/plastic|cap|clamp|hook|塑|夹|钩/.test(name)) {
      o.material = plastic
      return
    }

    // 底座支腿 / 十字脚 → 银灰金属，不要涂黑
    if (/base|leg|foot|stand|底|腿|脚/.test(name)) {
      o.material = chrome
      return
    }

    const box = new THREE.Box3().setFromObject(o)
    box.getSize(tmpSize)
    const dims = [tmpSize.x, tmpSize.y, tmpSize.z].sort((a, b) => a - b)
    // 贴地小圆件才当轮子；其它暗色仍走金属，避免整根柱子发黑
    const nearGround = box.max.y < 0.22
    const roundish = dims[2] < 0.14 && Math.abs(dims[0] - dims[1]) < dims[2] * 0.5
    if (nearGround && roundish) {
      o.material = rubber
      return
    }
    if (lum > 0.78) {
      o.material = plastic
      return
    }
    o.material = chrome
  })
}

/** 医用输液架 —— public/models/MedicalStand.fbx */
export function createIVStand(
  scene: THREE.Scene,
  colliders: THREE.Box3[],
  x: number,
  z: number,
  rotY = 0,
) {
  const g = new THREE.Group()

  addGroup(scene, colliders, g, x, z, rotY, 2.55, '输液架', 'IV Infusion Stand', [0.85, 2.4, 0.85])

  fbxLoader.load(
    '/models/MedicalStand.fbx',
    (model) => {
      // 保留底座小件，只清灯光/相机（别把支腿当废片删掉）
      sanitizeImportedModel(model, { keepParts: true })
      fitModelToHall(model, 2.05)
      applyMedicalStandLook(model)
      g.add(model)
    },
    undefined,
    (err) => {
      console.error('[hall] MedicalStand.fbx 加载失败', err)
    },
  )

  return g
}

/** 在监护仪正面贴齐一块屏（按贴图比例） */
function addMonitorScreenPanel(root: THREE.Object3D, screenMap: THREE.Texture) {
  root.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(root)
  const sizeW = box.getSize(new THREE.Vector3())
  const centerW = box.getCenter(new THREE.Vector3())
  const s = Math.max(root.scale.x, 1e-6)

  let frontAxis: 'x' | 'y' | 'z' = 'z'
  if (sizeW.x <= sizeW.y && sizeW.x <= sizeW.z) frontAxis = 'x'
  else if (sizeW.y <= sizeW.x && sizeW.y <= sizeW.z) frontAxis = 'y'

  let frontSign = 1
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.name !== 'MonitorKnob') return
    const kc = new THREE.Box3().setFromObject(o).getCenter(new THREE.Vector3())
    const a =
      frontAxis === 'x' ? kc.x - centerW.x : frontAxis === 'y' ? kc.y - centerW.y : kc.z - centerW.z
    frontSign = Math.sign(a) || 1
  })

  const map = screenMap
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  map.needsUpdate = true

  const img = map.image as { width?: number; height?: number } | undefined
  const imgAspect = img?.width && img?.height && img.height > 0 ? img.width / img.height : 16 / 10

  const faceW = (frontAxis === 'x' ? sizeW.z : sizeW.x) * 0.72
  const faceH = (frontAxis === 'y' ? sizeW.z : sizeW.y) * 0.62
  let panelW = faceW
  let panelH = faceW / imgAspect
  if (panelH > faceH) {
    panelH = faceH
    panelW = faceH * imgAspect
  }

  const mat = new THREE.MeshStandardMaterial({
    map,
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveMap: map,
    emissiveIntensity: 0.6,
    roughness: 0.3,
    metalness: 0.02,
    side: THREE.FrontSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(panelW / s, panelH / s), mat)
  panel.name = 'MonitorScreenPanel'

  const local = centerW.clone()
  root.worldToLocal(local)
  const depth = (frontAxis === 'x' ? sizeW.x : frontAxis === 'y' ? sizeW.y : sizeW.z) * 0.5
  const lift = 0.004 / s
  if (frontAxis === 'x') {
    panel.position.set(local.x + frontSign * (depth / s + lift), local.y, local.z)
    panel.rotation.y = frontSign > 0 ? Math.PI / 2 : -Math.PI / 2
  } else if (frontAxis === 'y') {
    panel.position.set(local.x, local.y + frontSign * (depth / s + lift), local.z)
    panel.rotation.x = frontSign > 0 ? -Math.PI / 2 : Math.PI / 2
  } else {
    panel.position.set(
      local.x,
      local.y + (sizeW.y * 0.02) / s,
      local.z + frontSign * (depth / s + lift),
    )
    panel.rotation.y = frontSign > 0 ? 0 : Math.PI
  }
  panel.renderOrder = 2
  root.add(panel)
}

/** 心电监护仪 —— 壳体浅灰白 + 正面贴齐监护图 */
function applyPatientMonitorLook(root: THREE.Object3D, screenMap?: THREE.Texture) {
  root.updateMatrixWorld(true)

  const shell = new THREE.MeshStandardMaterial({
    color: 0xd8dee6,
    metalness: 0.08,
    roughness: 0.52,
  })
  const chrome = new THREE.MeshStandardMaterial({
    color: 0xa8b4c0,
    metalness: 0.55,
    roughness: 0.4,
  })

  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    if (o.name === 'MonitorKnob' || /knob|button|旋|钮/.test(o.name.toLowerCase())) {
      o.material = chrome
      return
    }
    o.material = shell
  })

  addMonitorScreenPanel(root, screenMap ?? makeEcgTexture())
}

/** 心电监护仪 —— public/models/monitor.fbx（来自 Monitor(1).fbx） */
export function createMonitorCart(
  scene: THREE.Scene,
  colliders: THREE.Box3[],
  x: number,
  z: number,
  rotY = 0,
) {
  const g = new THREE.Group()

  addGroup(scene, colliders, g, x, z, rotY, 2.0, '心电监护仪', 'Patient Monitor', [1.0, 1.3, 0.7])

  fbxLoader.load(
    '/models/monitor.fbx',
    (model) => {
      sanitizeImportedModel(model, { keepParts: true })
      fitModelToHall(model, 1.05)

      textureLoader.load(
        '/models/textures/monitor-screen.png',
        (tex) => {
          applyPatientMonitorLook(model, tex)
          g.add(model)
        },
        undefined,
        () => {
          console.warn('[hall] monitor-screen.png 加载失败，使用备用心电贴图')
          applyPatientMonitorLook(model)
          g.add(model)
        },
      )
    },
    undefined,
    (err) => {
      console.error('[hall] monitor.fbx 加载失败', err)
    },
  )

  return g
}

/** 护士站监护/HIS 屏幕贴图 */
function makeNurseStationScreenTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 320
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#0b1220'
  ctx.fillRect(0, 0, 512, 320)

  ctx.fillStyle = '#1d4e89'
  ctx.fillRect(0, 0, 512, 44)
  ctx.fillStyle = '#e0f2fe'
  ctx.font = 'bold 22px "Segoe UI", "Microsoft YaHei", sans-serif'
  ctx.fillText('护士站 · 患者一览 HIS', 16, 30)

  // 左侧心电小窗
  ctx.fillStyle = '#041018'
  ctx.fillRect(16, 60, 200, 120)
  ctx.strokeStyle = '#38bdf8'
  ctx.lineWidth = 2
  ctx.beginPath()
  const mid = 120
  for (let x = 20; x < 210; x++) {
    const t = ((x - 20) / 190) * Math.PI * 5
    let y = mid
    const phase = t % (Math.PI * 2)
    if (phase > 1.1 && phase < 1.35) y = mid - 36
    else if (phase > 1.35 && phase < 1.55) y = mid + 22
    else y = mid + Math.sin(t * 0.4) * 3
    if (x === 20) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
  ctx.fillStyle = '#86efac'
  ctx.font = 'bold 16px monospace'
  ctx.fillText('HR 76  SpO₂ 98%', 28, 168)

  // 右侧患者列表
  const rows = [
    ['01  王××', '内科 · 观察中', '#38bdf8'],
    ['02  李××', '急诊 · 待分诊', '#fbbf24'],
    ['03  赵××', '术后 · 稳定', '#4ade80'],
    ['04  陈××', '输液中', '#22d3ee'],
  ] as const
  rows.forEach(([name, status, color], i) => {
    const y = 62 + i * 42
    ctx.fillStyle = 'rgba(30, 64, 175, 0.25)'
    ctx.fillRect(232, y, 260, 36)
    ctx.fillStyle = '#f0f9ff'
    ctx.font = 'bold 16px "Segoe UI", "Microsoft YaHei", sans-serif'
    ctx.fillText(name, 244, y + 23)
    ctx.fillStyle = color
    ctx.font = '14px "Segoe UI", "Microsoft YaHei", sans-serif'
    ctx.fillText(status, 360, y + 23)
  })

  ctx.fillStyle = '#64748b'
  ctx.font = '13px monospace'
  ctx.fillText('VITA Nurse Desk  ·  实时刷新', 16, 300)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

/** 病历夹封面贴图 */
function makeChartClipboardTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 320
  const ctx = canvas.getContext('2d')!

  ctx.fillStyle = '#f8fafc'
  ctx.fillRect(0, 0, 256, 320)
  ctx.fillStyle = '#1d4e89'
  ctx.fillRect(0, 0, 256, 48)
  ctx.fillStyle = '#ffffff'
  ctx.font = 'bold 22px "Segoe UI", "Microsoft YaHei", sans-serif'
  ctx.fillText('入院病历', 72, 32)

  ctx.fillStyle = '#dc2626'
  ctx.beginPath()
  ctx.arc(32, 24, 14, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#fff'
  ctx.fillRect(28, 14, 8, 20)
  ctx.fillRect(22, 20, 20, 8)

  ctx.strokeStyle = '#cbd5e1'
  ctx.lineWidth = 2
  for (let y = 72; y < 300; y += 28) {
    ctx.beginPath()
    ctx.moveTo(24, y)
    ctx.lineTo(232, y)
    ctx.stroke()
  }
  ctx.fillStyle = '#64748b'
  ctx.font = '14px "Segoe UI", "Microsoft YaHei", sans-serif'
  ctx.fillText('姓名：________    床号：__', 28, 68)
  ctx.fillText('诊断：________________', 28, 96)
  ctx.fillText('医嘱：________________', 28, 124)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 护士工作站 —— 临床白柜 + 监护屏 + 病历/消毒液等医疗道具 */
export function createDesk(
  scene: THREE.Scene,
  colliders: THREE.Box3[],
  x: number,
  z: number,
  rotY = 0,
) {
  const g = new THREE.Group()

  const white = plasticMat(0xf8fafc)
  const panel = plasticMat(0xe8eef4)
  const accent = mat(0x0ea5e9, { roughness: 0.4, metalness: 0.08 })
  const accentDeep = mat(0x0369a1, { roughness: 0.42, metalness: 0.1 })
  const metal = chromeMat(0xd1d5db)
  const dark = mat(0x0f172a, { roughness: 0.45, metalness: 0.12 })
  const rubber = mat(0x1e293b, { roughness: 0.8 })

  // —— 主台面（圆角） ——
  const top = new THREE.Mesh(new RoundedBoxGeometry(2.35, 0.07, 0.95, 2, 0.02), white)
  top.position.y = 0.98
  g.add(top)

  // 柜体两侧 + 底板
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.9, 0.88, 2, 0.015), panel)
    side.position.set(sx * 1.1, 0.48, 0)
    g.add(side)
  }
  const kick = new THREE.Mesh(new RoundedBoxGeometry(2.2, 0.08, 0.86, 1, 0.01), rubber)
  kick.position.set(0, 0.04, 0)
  g.add(kick)

  // 前脸：上半铭牌区 + 下半抽屉区（分开，避免穿模闪烁）
  const fasciaTop = new THREE.Mesh(new RoundedBoxGeometry(2.35, 0.28, 0.07, 2, 0.018), accentDeep)
  fasciaTop.position.set(0, 0.78, 0.445)
  g.add(fasciaTop)

  const fasciaStripe = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 2.15, 10), accent)
  fasciaStripe.rotation.z = Math.PI / 2
  fasciaStripe.position.set(0, 0.88, 0.485)
  g.add(fasciaStripe)

  const crossMat = new THREE.MeshStandardMaterial({
    map: (() => {
      const c = document.createElement('canvas')
      c.width = c.height = 128
      const ctx = c.getContext('2d')!
      ctx.clearRect(0, 0, 128, 128)
      ctx.fillStyle = '#ffffff'
      ctx.fillRect(52, 24, 24, 80)
      ctx.fillRect(24, 52, 80, 24)
      const t = new THREE.CanvasTexture(c)
      t.colorSpace = THREE.SRGBColorSpace
      return t
    })(),
    transparent: true,
    roughness: 0.35,
  })
  const cross = new THREE.Mesh(new THREE.PlaneGeometry(0.14, 0.14), crossMat)
  cross.position.set(-0.95, 0.76, 0.485)
  g.add(cross)

  // 抽屉区底板（退后一点，抽屉浮在前面）
  const drawerBank = new THREE.Mesh(
    new RoundedBoxGeometry(2.28, 0.52, 0.06, 2, 0.015),
    mat(0x075985, { roughness: 0.48, metalness: 0.08 }),
  )
  drawerBank.position.set(0, 0.38, 0.42)
  g.add(drawerBank)

  // 三只医疗柜抽屉：外框 + 内凹面板 + 弧形拉手
  const drawerFace = plasticMat(0xf1f5f9)
  const drawerInset = plasticMat(0xe2e8f0)
  const labels = ['急救耗材', '常用药品', '文书档案']
  for (let i = 0; i < 3; i++) {
    const dx = -0.72 + i * 0.72
    const dy = 0.38
    const dz = 0.475

    // 外框
    const frame = new THREE.Mesh(new RoundedBoxGeometry(0.66, 0.42, 0.045, 2, 0.012), drawerFace)
    frame.position.set(dx, dy, dz)
    g.add(frame)

    // 内凹面板（略缩进）
    const inset = new THREE.Mesh(new RoundedBoxGeometry(0.58, 0.34, 0.02, 2, 0.01), drawerInset)
    inset.position.set(dx, dy - 0.01, dz + 0.018)
    g.add(inset)

    // 顶部细缝线（抽屉缝）
    const seam = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.006, 0.01),
      mat(0x94a3b8, { roughness: 0.5 }),
    )
    seam.position.set(dx, dy + 0.18, dz + 0.025)
    g.add(seam)

    // 弧形拉手（半圆环）
    const pull = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.008, 8, 20, Math.PI), metal)
    pull.rotation.x = Math.PI / 2
    pull.rotation.z = Math.PI
    pull.position.set(dx, dy + 0.02, dz + 0.045)
    g.add(pull)
    for (const hx of [-0.045, 0.045]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.02, 8), metal)
      post.rotation.x = Math.PI / 2
      post.position.set(dx + hx, dy + 0.02, dz + 0.032)
      g.add(post)
    }

    // 抽屉标签条
    const tag = new THREE.Mesh(new RoundedBoxGeometry(0.28, 0.05, 0.008, 1, 0.004), accentDeep)
    tag.position.set(dx, dy - 0.1, dz + 0.03)
    g.add(tag)

    // 标签文字（小 canvas）
    const tagCanvas = document.createElement('canvas')
    tagCanvas.width = 256
    tagCanvas.height = 64
    const tctx = tagCanvas.getContext('2d')!
    tctx.fillStyle = '#0369a1'
    tctx.fillRect(0, 0, 256, 64)
    tctx.fillStyle = '#f0f9ff'
    tctx.font = 'bold 28px "Segoe UI", "Microsoft YaHei", sans-serif'
    tctx.textAlign = 'center'
    tctx.fillText(labels[i], 128, 42)
    const tagTex = new THREE.CanvasTexture(tagCanvas)
    tagTex.colorSpace = THREE.SRGBColorSpace
    const tagLabel = new THREE.Mesh(
      new THREE.PlaneGeometry(0.26, 0.045),
      new THREE.MeshStandardMaterial({ map: tagTex, roughness: 0.4 }),
    )
    tagLabel.position.set(dx, dy - 0.1, dz + 0.036)
    g.add(tagLabel)
  }

  // —— 监护显示器 ——
  const monitorStand = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 0.04, 16), metal)
  monitorStand.position.set(-0.45, 1.03, -0.18)
  g.add(monitorStand)
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.22, 12), metal)
  neck.position.set(-0.45, 1.16, -0.18)
  g.add(neck)

  const bezel = new THREE.Mesh(new RoundedBoxGeometry(0.62, 0.4, 0.04, 2, 0.015), dark)
  bezel.position.set(-0.45, 1.42, -0.12)
  bezel.rotation.x = -0.08
  g.add(bezel)

  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.54, 0.32),
    new THREE.MeshStandardMaterial({
      map: makeNurseStationScreenTexture(),
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.25,
      roughness: 0.25,
    }),
  )
  screen.position.set(-0.45, 1.42, -0.095)
  screen.rotation.x = -0.08
  g.add(screen)

  // 键盘 + 鼠标（圆角键帽 + 胶囊鼠标）
  const kb = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.016, 0.14, 2, 0.008), dark)
  kb.position.set(-0.45, 1.03, 0.12)
  g.add(kb)
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 10; c++) {
      const key = new THREE.Mesh(
        new RoundedBoxGeometry(0.026, 0.008, 0.026, 1, 0.004),
        plasticMat(0xe2e8f0),
      )
      key.position.set(-0.58 + c * 0.032, 1.042, 0.06 + r * 0.032)
      g.add(key)
    }
  }
  const mouse = new THREE.Mesh(new THREE.CapsuleGeometry(0.028, 0.045, 6, 12), dark)
  mouse.rotation.z = Math.PI / 2
  mouse.rotation.y = 0.15
  mouse.position.set(-0.12, 1.04, 0.16)
  g.add(mouse)

  // —— 病历夹（圆角板夹） ——
  const clipboard = new THREE.Mesh(
    new RoundedBoxGeometry(0.26, 0.01, 0.34, 2, 0.012),
    mat(0x1e3a5f, { roughness: 0.5 }),
  )
  clipboard.position.set(0.35, 1.03, 0.05)
  clipboard.rotation.y = 0.2
  g.add(clipboard)
  const clipBar = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.2, 12), metal)
  clipBar.rotation.z = Math.PI / 2
  clipBar.position.set(0.35, 1.04, -0.08)
  clipBar.rotation.y = 0.2
  g.add(clipBar)
  const chartPaper = new THREE.Mesh(
    new THREE.PlaneGeometry(0.22, 0.28),
    new THREE.MeshStandardMaterial({
      map: makeChartClipboardTexture(),
      roughness: 0.65,
    }),
  )
  chartPaper.rotation.x = -Math.PI / 2
  chartPaper.rotation.z = 0.2
  chartPaper.position.set(0.35, 1.038, 0.06)
  g.add(chartPaper)

  // —— 手消瓶（车削瓶身，不要方块） ——
  {
    const gel = new THREE.MeshStandardMaterial({
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.72,
      roughness: 0.18,
      metalness: 0.04,
    })
    const profile = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.032, 0.01),
      new THREE.Vector2(0.036, 0.05),
      new THREE.Vector2(0.034, 0.11),
      new THREE.Vector2(0.022, 0.13),
      new THREE.Vector2(0.016, 0.145),
      new THREE.Vector2(0.014, 0.155),
    ]
    const bottle = new THREE.Mesh(new THREE.LatheGeometry(profile, 28), gel)
    bottle.position.set(0.78, 1.02, -0.18)
    g.add(bottle)

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.02, 16), white)
    collar.position.set(0.78, 1.18, -0.18)
    g.add(collar)

    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.01, 0.035, 12), accent)
    stem.position.set(0.78, 1.205, -0.18)
    g.add(stem)

    const nozzle = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), accent)
    nozzle.position.set(0.78, 1.225, -0.18)
    g.add(nozzle)

    const spout = new THREE.Mesh(new THREE.CapsuleGeometry(0.006, 0.028, 4, 8), white)
    spout.rotation.z = Math.PI / 2
    spout.position.set(0.8, 1.225, -0.18)
    g.add(spout)
  }

  // —— 听诊器（软管曲线） ——
  {
    const tubeMat = mat(0x1e3a5f, { roughness: 0.4 })
    const tubing = new THREE.Mesh(
      new THREE.TubeGeometry(
        new THREE.CatmullRomCurve3([
          new THREE.Vector3(0.88, 1.05, -0.02),
          new THREE.Vector3(0.95, 1.12, 0.04),
          new THREE.Vector3(1.02, 1.08, 0.1),
          new THREE.Vector3(1.05, 1.04, 0.16),
        ]),
        32,
        0.006,
        8,
        false,
      ),
      tubeMat,
    )
    g.add(tubing)

    // 双耳管
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(
        new THREE.TubeGeometry(
          new THREE.CatmullRomCurve3([
            new THREE.Vector3(0.88, 1.05, -0.02),
            new THREE.Vector3(0.86 + sx * 0.04, 1.14, -0.06),
            new THREE.Vector3(0.85 + sx * 0.06, 1.2, -0.04),
          ]),
          16,
          0.0045,
          6,
          false,
        ),
        tubeMat,
      )
      g.add(ear)
      const tip = new THREE.Mesh(
        new THREE.SphereGeometry(0.01, 10, 8),
        mat(0x94a3b8, { roughness: 0.4 }),
      )
      tip.position.set(0.85 + sx * 0.06, 1.2, -0.04)
      g.add(tip)
    }

    const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.038, 0.014, 20), metal)
    chest.rotation.x = Math.PI / 2
    chest.position.set(1.05, 1.035, 0.18)
    g.add(chest)
    const diaphragm = new THREE.Mesh(
      new THREE.CircleGeometry(0.03, 20),
      mat(0xcbd5e1, { roughness: 0.25, metalness: 0.4 }),
    )
    diaphragm.position.set(1.05, 1.035, 0.188)
    g.add(diaphragm)
  }

  // —— 药品：圆瓶 + 瓶盖（不要光秃圆柱） ——
  {
    const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.15, 0.02, 28), metal)
    tray.position.set(0.52, 1.03, -0.28)
    g.add(tray)

    const vials: { color: number; x: number; z: number; h: number }[] = [
      { color: 0xfca5a5, x: 0.44, z: -0.26, h: 0.08 },
      { color: 0x86efac, x: 0.52, z: -0.32, h: 0.07 },
      { color: 0x93c5fd, x: 0.6, z: -0.25, h: 0.09 },
    ]
    vials.forEach(({ color, x: vx, z: vz, h }) => {
      const body = new THREE.Mesh(
        new THREE.CylinderGeometry(0.018, 0.02, h, 16),
        new THREE.MeshStandardMaterial({
          color,
          transparent: true,
          opacity: 0.78,
          roughness: 0.2,
          metalness: 0.05,
        }),
      )
      body.position.set(vx, 1.04 + h / 2, vz)
      g.add(body)
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.014, 0.018, 12), white)
      neck.position.set(vx, 1.04 + h + 0.008, vz)
      g.add(neck)
      const cap = new THREE.Mesh(
        new THREE.CylinderGeometry(0.016, 0.016, 0.016, 14),
        mat(0xf8fafc, { roughness: 0.35 }),
      )
      cap.position.set(vx, 1.04 + h + 0.024, vz)
      g.add(cap)
    })
  }

  // —— 台面铭牌 ——
  const nameplate = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.06, 0.02, 2, 0.008), accentDeep)
  nameplate.position.set(0.85, 0.76, 0.485)
  g.add(nameplate)

  // 铭牌文字
  {
    const c = document.createElement('canvas')
    c.width = 256
    c.height = 64
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#0369a1'
    ctx.fillRect(0, 0, 256, 64)
    ctx.fillStyle = '#f0f9ff'
    ctx.font = 'bold 26px "Segoe UI", "Microsoft YaHei", sans-serif'
    ctx.textAlign = 'center'
    ctx.fillText('护士站', 128, 42)
    const tex = new THREE.CanvasTexture(c)
    tex.colorSpace = THREE.SRGBColorSpace
    const label = new THREE.Mesh(
      new THREE.PlaneGeometry(0.38, 0.05),
      new THREE.MeshStandardMaterial({ map: tex, roughness: 0.4 }),
    )
    label.position.set(0.85, 0.76, 0.498)
    g.add(label)
  }

  // —— 临床台灯（球形关节 + 圆罩） ——
  {
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 0.025, 20), metal)
    base.position.set(1.0, 1.03, -0.28)
    g.add(base)
    const joint = new THREE.Mesh(new THREE.SphereGeometry(0.022, 14, 12), metal)
    joint.position.set(1.0, 1.08, -0.28)
    g.add(joint)
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.28, 10), metal)
    arm.position.set(1.0, 1.22, -0.22)
    arm.rotation.x = 0.4
    g.add(arm)
    const shade = new THREE.Mesh(
      new THREE.SphereGeometry(0.07, 20, 14, 0, Math.PI * 2, 0, Math.PI * 0.55),
      dark,
    )
    shade.rotation.x = Math.PI
    shade.position.set(1.0, 1.36, -0.14)
    g.add(shade)
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.028, 12, 10),
      mat(0xf0f9ff, { emissive: 0xe0f2fe, emissiveIntensity: 0.8, roughness: 0.2 }),
    )
    bulb.position.set(1.0, 1.34, -0.14)
    g.add(bulb)
    const lampLight = new THREE.PointLight(0xe0f2fe, 0.75, 3.5, 2)
    lampLight.position.set(1.0, 1.32, -0.08)
    g.add(lampLight)
  }

  enableShadow(g)
  return addGroup(
    scene,
    colliders,
    g,
    x,
    z,
    rotY,
    2.35,
    '护士工作站',
    'Nurse Station',
    [2.5, 1.6, 1.15],
  )
}

/** 按 CGTrader 官图重上色：亮银骨架 + 深灰坐垫 + 深灰轮胎（避免死黑） */
function applyWheelchairCgtraderLook(root: THREE.Object3D) {
  // 拉丝铝合金：偏亮，不要镜面深铬
  const chrome = new THREE.MeshStandardMaterial({
    color: 0xe8eef2,
    metalness: 0.72,
    roughness: 0.38,
  })
  // 坐垫/靠背：深炭灰，不是纯黑
  const vinyl = new THREE.MeshStandardMaterial({
    color: 0x3a4048,
    metalness: 0.02,
    roughness: 0.82,
  })
  // 轮胎：深灰黑
  const rubber = new THREE.MeshStandardMaterial({
    color: 0x2a2a2a,
    metalness: 0.02,
    roughness: 0.9,
  })
  // 脚踏：浅银灰金属
  const footPlate = new THREE.MeshStandardMaterial({
    color: 0xc5ced6,
    metalness: 0.55,
    roughness: 0.4,
  })

  const tmpSize = new THREE.Vector3()

  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return

    const name = `${o.name} ${o.parent?.name ?? ''}`.toLowerCase()
    const mats = Array.isArray(o.material) ? o.material : [o.material]
    const base = mats[0] as THREE.MeshPhongMaterial | THREE.MeshStandardMaterial | undefined
    const c = base && 'color' in base ? base.color : null
    const lum = c ? 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b : 0.5
    const isLight = lum > 0.72

    // 轮胎 / 小脚轮外胎
    if (/tire|tyre|rubber|轮胎|caster/.test(name)) {
      o.material = rubber
      return
    }

    // 脚踏板
    if (/foot|pedal|脚/.test(name)) {
      o.material = footPlate
      return
    }

    // 坐垫 / 靠背 / 扶手垫
    if (/seat|back|cushion|pad|upholstery|坐|靠|垫/.test(name)) {
      o.material = vinyl
      return
    }

    const box = new THREE.Box3().setFromObject(o)
    box.getSize(tmpSize)
    const dims = [tmpSize.x, tmpSize.y, tmpSize.z].sort((a, b) => a - b)
    const thinRing = dims[0] < dims[2] * 0.22 && dims[1] > dims[0] * 1.8
    const smallCaster = Math.max(tmpSize.x, tmpSize.y, tmpSize.z) < 0.25 && !isLight

    if (isLight) {
      // 原白色部件：扁圆环 → 轮胎；大方块 → 坐垫
      o.material = thinRing ? rubber : vinyl
      return
    }

    // 深色小件：前脚轮 / 脚踏块
    if (smallCaster || thinRing) {
      o.material = rubber
      return
    }

    // 紫色骨架 / 轮圈 / 辐条 → 亮银
    o.material = chrome
  })
}

/** 医用轮椅 —— CGTrader FBX（abdtnz），材质按官网预览着色 */
export function createWheelchair(
  scene: THREE.Scene,
  colliders: THREE.Box3[],
  x: number,
  z: number,
  rotY = 0,
) {
  const g = new THREE.Group()

  addGroup(
    scene,
    colliders,
    g,
    x,
    z,
    rotY,
    1.95,
    '医用轮椅',
    'Wheelchair · abdtnz',
    [1.1, 1.4, 1.2],
  )

  fbxLoader.load(
    '/models/wheelchair.fbx',
    (model) => {
      // keepParts：前脚轮/脚踏是深色小件，不能当废片删掉
      sanitizeImportedModel(model, { keepParts: true })
      fitModelToHall(model, 1.15)
      applyWheelchairCgtraderLook(model)
      g.add(model)
    },
    undefined,
    (err) => {
      console.error('[hall] wheelchair.fbx 加载失败', err)
    },
  )

  return g
}

/** AED 心电闪电图标贴图 */
function makeAedBadgeTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 256
  canvas.height = 256
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, 256, 256)

  // 外圈白边
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(128, 128, 124, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#15803d'
  ctx.beginPath()
  ctx.arc(128, 128, 112, 0, Math.PI * 2)
  ctx.fill()

  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  const hx = 128
  const hy = 120
  ctx.moveTo(hx, hy + 44)
  ctx.bezierCurveTo(hx - 72, hy - 8, hx - 52, hy - 72, hx, hy - 30)
  ctx.bezierCurveTo(hx + 52, hy - 72, hx + 72, hy - 8, hx, hy + 44)
  ctx.fill()

  ctx.fillStyle = '#facc15'
  ctx.beginPath()
  ctx.moveTo(144, 66)
  ctx.lineTo(116, 120)
  ctx.lineTo(134, 120)
  ctx.lineTo(108, 186)
  ctx.lineTo(150, 122)
  ctx.lineTo(130, 122)
  ctx.closePath()
  ctx.fill()

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

/** AED 屏幕 READY 贴图 */
function makeAedScreenTexture() {
  const canvas = document.createElement('canvas')
  canvas.width = 512
  canvas.height = 320
  const ctx = canvas.getContext('2d')!

  const grad = ctx.createLinearGradient(0, 0, 0, 320)
  grad.addColorStop(0, '#064e3b')
  grad.addColorStop(1, '#022c22')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 512, 320)

  // 顶栏
  ctx.fillStyle = 'rgba(34, 197, 94, 0.25)'
  ctx.fillRect(0, 0, 512, 48)
  ctx.fillStyle = '#86efac'
  ctx.font = 'bold 22px "Segoe UI", "Microsoft YaHei", sans-serif'
  ctx.fillText('PHILIPS · HeartStart', 24, 32)

  ctx.fillStyle = '#4ade80'
  ctx.font = 'bold 52px "Segoe UI", sans-serif'
  ctx.fillText('AED READY', 24, 120)

  ctx.fillStyle = '#bbf7d0'
  ctx.font = '28px "Segoe UI", "Microsoft YaHei", sans-serif'
  ctx.fillText('电极片已连接 · 可除颤', 24, 175)

  // 电量条
  ctx.fillStyle = '#14532d'
  ctx.fillRect(24, 210, 220, 28)
  ctx.fillStyle = '#22c55e'
  ctx.fillRect(28, 214, 168, 20)
  ctx.fillStyle = '#86efac'
  ctx.font = '22px "Segoe UI", sans-serif'
  ctx.fillText('电量 92%', 260, 232)

  // 闪电图标
  ctx.fillStyle = '#facc15'
  ctx.beginPath()
  ctx.moveTo(460, 80)
  ctx.lineTo(430, 140)
  ctx.lineTo(448, 140)
  ctx.lineTo(418, 210)
  ctx.lineTo(468, 145)
  ctx.lineTo(448, 145)
  ctx.closePath()
  ctx.fill()

  // 就绪灯
  ctx.fillStyle = '#22c55e'
  ctx.beginPath()
  ctx.arc(460, 250, 22, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#bbf7d0'
  ctx.beginPath()
  ctx.arc(452, 242, 8, 0, Math.PI * 2)
  ctx.fill()

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

function aedCable(points: THREE.Vector3[], color: number, radius = 0.007) {
  const curve = new THREE.CatmullRomCurve3(points)
  const geo = new THREE.TubeGeometry(curve, 28, radius, 6, false)
  return new THREE.Mesh(geo, mat(color, { roughness: 0.55, metalness: 0.05 }))
}

/** AED 柜门红十字贴图（透明底） */
function makeAedCrossTexture() {
  const size = 256
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')!
  ctx.clearRect(0, 0, size, size)

  const arm = 52
  const len = 180
  const cx = size / 2
  const cy = size / 2
  ctx.fillStyle = '#dc2626'
  ctx.fillRect(cx - arm / 2, cy - len / 2, arm, len)
  ctx.fillRect(cx - len / 2, cy - arm / 2, len, arm)

  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

/** 除颤仪 AED —— 公共壁挂柜展开态 + 圆角主机 + 电极片 */
export function createDefibrillator(
  scene: THREE.Scene,
  colliders: THREE.Box3[],
  x: number,
  z: number,
  rotY = 0,
) {
  const g = new THREE.Group()

  // 柜体纯白，十字单独贴在门上（避免侧板 UV 把十字拉花）
  const cabinet = plasticMat(0xf8fafc)
  const cabinetEdge = plasticMat(0xe2e8f0)
  const green = mat(0x15803d, { roughness: 0.4, metalness: 0.05 })
  const greenBright = mat(0x22c55e, {
    roughness: 0.32,
    emissive: 0x16a34a,
    emissiveIntensity: 0.35,
  })
  const bodyGrey = plasticMat(0xe2e8f0)
  const dark = mat(0x0f172a, { roughness: 0.45, metalness: 0.15 })
  const metal = chromeMat(0xd1d5db)
  const rubber = mat(0x1e293b, { roughness: 0.75 })
  const glass = new THREE.MeshStandardMaterial({
    color: 0xe0f2fe,
    transparent: true,
    opacity: 0.38,
    roughness: 0.08,
    metalness: 0.15,
  })

  // —— 展台 ——
  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.5, 0.56, 0.58, 32),
    plasticMat(0xcbd5e1),
  )
  pedestal.position.y = 0.29
  g.add(pedestal)

  const pedestalTop = new THREE.Mesh(new THREE.CylinderGeometry(0.54, 0.54, 0.04, 32), metal)
  pedestalTop.position.y = 0.6
  g.add(pedestalTop)

  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.02, 10, 40), greenBright)
  ring.rotation.x = Math.PI / 2
  ring.position.y = 0.625
  g.add(ring)

  // —— 白色壁挂柜（开口朝前） ——
  const cabW = 0.68
  const cabH = 0.52
  const cabD = 0.46
  const wall = 0.035

  const cabBack = new THREE.Mesh(new RoundedBoxGeometry(cabW, cabH, wall, 2, 0.02), cabinet)
  cabBack.position.set(0, 0.98, -cabD / 2 + wall / 2)
  g.add(cabBack)

  const cabBottom = new THREE.Mesh(new RoundedBoxGeometry(cabW, wall, cabD, 2, 0.015), cabinetEdge)
  cabBottom.position.set(0, 0.72, 0)
  g.add(cabBottom)

  const cabTop = new THREE.Mesh(new RoundedBoxGeometry(cabW, wall * 0.9, cabD, 2, 0.015), cabinet)
  cabTop.position.set(0, 1.24, 0)
  g.add(cabTop)

  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(new RoundedBoxGeometry(wall, cabH, cabD, 2, 0.015), cabinet)
    side.position.set(sx * (cabW / 2 - wall / 2), 0.98, 0)
    g.add(side)

    // 左右侧各贴一个红十字（朝外）
    const sideCross = new THREE.Mesh(
      new THREE.PlaneGeometry(0.26, 0.26),
      new THREE.MeshStandardMaterial({
        map: makeAedCrossTexture(),
        transparent: true,
        roughness: 0.4,
        metalness: 0.02,
        depthWrite: false,
        side: THREE.DoubleSide,
      }),
    )
    sideCross.position.set(sx * (cabW / 2 + 0.002), 0.98, 0.02)
    sideCross.rotation.y = sx > 0 ? Math.PI / 2 : -Math.PI / 2
    g.add(sideCross)
  }

  // 柜内浅绿垫板
  const liner = new THREE.Mesh(
    new THREE.BoxGeometry(cabW - 0.08, 0.01, cabD - 0.08),
    mat(0xdcfce7, { roughness: 0.7 }),
  )
  liner.position.set(0, 0.745, 0.01)
  g.add(liner)

  // 柜门掀开
  const doorPivot = new THREE.Group()
  doorPivot.position.set(0, 1.22, -cabD / 2 + 0.02)
  doorPivot.rotation.x = -1.15
  g.add(doorPivot)

  const door = new THREE.Mesh(
    new RoundedBoxGeometry(cabW - 0.04, cabH - 0.06, 0.032, 2, 0.018),
    cabinet,
  )
  door.position.set(0, (cabH - 0.06) / 2, 0)
  doorPivot.add(door)

  // 门上一个红十字（平面贴花，不会被侧板 UV 拉花）
  const cross = new THREE.Mesh(
    new THREE.PlaneGeometry(0.28, 0.28),
    new THREE.MeshStandardMaterial({
      map: makeAedCrossTexture(),
      transparent: true,
      roughness: 0.4,
      metalness: 0.02,
      depthWrite: false,
    }),
  )
  cross.position.set(0, 0.38, 0.02)
  doorPivot.add(cross)

  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.26, 0.01), dark)
  doorFrame.position.set(0, 0.18, 0.02)
  doorPivot.add(doorFrame)

  const doorGlass = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.008), glass)
  doorGlass.position.set(0, 0.18, 0.028)
  doorPivot.add(doorGlass)

  const badge = new THREE.Mesh(
    new THREE.CircleGeometry(0.07, 32),
    new THREE.MeshStandardMaterial({
      map: makeAedBadgeTexture(),
      roughness: 0.3,
      metalness: 0.05,
    }),
  )
  badge.position.set(0.22, 0.38, 0.02)
  doorPivot.add(badge)

  // 柜内小灯
  const cabLight = new THREE.PointLight(0xfef3c7, 0.55, 1.2, 2)
  cabLight.position.set(0, 1.15, 0.05)
  g.add(cabLight)

  // —— AED 主机（圆角灰白机身 + 绿顶） ——
  const unit = new THREE.Group()
  unit.position.set(0, 0.86, 0.02)
  g.add(unit)

  const body = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.2, 0.34, 4, 0.035), bodyGrey)
  body.position.y = 0.02
  unit.add(body)

  const lid = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.055, 0.34, 4, 0.03), green)
  lid.position.y = 0.13
  unit.add(lid)

  // 顶盖绿色斜面条
  const lidStripe = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.012, 0.04), greenBright)
  lidStripe.position.set(0, 0.16, 0.14)
  unit.add(lidStripe)

  // 提手（拱形）
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.014, 8, 20, Math.PI), rubber)
  handle.rotation.x = Math.PI / 2
  handle.rotation.z = Math.PI
  handle.position.set(0, 0.2, -0.02)
  unit.add(handle)
  for (const sx of [-0.1, 0.1]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 8), metal)
    post.position.set(sx, 0.175, -0.02)
    unit.add(post)
  }

  // 前面板深色凹槽
  const frontPanel = new THREE.Mesh(new RoundedBoxGeometry(0.42, 0.15, 0.02, 2, 0.01), dark)
  frontPanel.position.set(0, 0.03, 0.175)
  unit.add(frontPanel)

  // LCD
  const screen = new THREE.Mesh(
    new THREE.PlaneGeometry(0.26, 0.12),
    new THREE.MeshStandardMaterial({
      map: makeAedScreenTexture(),
      emissive: 0x14532d,
      emissiveIntensity: 0.55,
      roughness: 0.2,
      metalness: 0.05,
    }),
  )
  screen.position.set(-0.05, 0.035, 0.188)
  unit.add(screen)

  // 圆形 shock 按钮
  const shockBtn = new THREE.Mesh(
    new THREE.CylinderGeometry(0.035, 0.035, 0.018, 24),
    mat(0xdc2626, {
      emissive: 0xef4444,
      emissiveIntensity: 0.55,
      roughness: 0.35,
    }),
  )
  shockBtn.rotation.x = Math.PI / 2
  shockBtn.position.set(0.15, 0.05, 0.185)
  unit.add(shockBtn)

  const shockIcon = new THREE.Mesh(
    new THREE.CircleGeometry(0.018, 3),
    mat(0xfef08a, { emissive: 0xfacc15, emissiveIntensity: 0.4 }),
  )
  shockIcon.position.set(0.15, 0.05, 0.196)
  unit.add(shockIcon)

  // 就绪 LED
  const led = new THREE.Mesh(
    new THREE.SphereGeometry(0.016, 12, 12),
    mat(0x4ade80, { emissive: 0x22c55e, emissiveIntensity: 1.1, roughness: 0.2 }),
  )
  led.position.set(0.15, -0.02, 0.185)
  unit.add(led)

  // 扬声器网孔
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 4; col++) {
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.006, 8), dark)
      hole.position.set(0.08 + col * 0.018, -0.03 + row * 0.018, 0.187)
      unit.add(hole)
    }
  }

  // —— 电极片（更像真实 AED pad） ——
  const padShell = mat(0xffffff, { roughness: 0.45 })
  const padGel = mat(0x334155, { roughness: 0.6 })
  const padFoil = mat(0xfef9c3, { roughness: 0.35, metalness: 0.2 })

  const makePad = (px: number, pz: number, rotY: number) => {
    const padG = new THREE.Group()
    padG.position.set(px, 0.76, pz)
    padG.rotation.y = rotY

    const shell = new THREE.Mesh(new RoundedBoxGeometry(0.13, 0.012, 0.17, 2, 0.012), padShell)
    padG.add(shell)

    const foil = new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.006, 0.14, 2, 0.01), padFoil)
    foil.position.y = 0.008
    padG.add(foil)

    const gel = new THREE.Mesh(new RoundedBoxGeometry(0.085, 0.005, 0.11, 2, 0.008), padGel)
    gel.position.y = 0.014
    padG.add(gel)

    // 连接扣
    const clip = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.02, 0.025), metal)
    clip.position.set(-0.055, 0.01, 0)
    padG.add(clip)

    g.add(padG)
    return padG
  }

  makePad(0.08, 0.28, -0.4)
  makePad(0.24, 0.16, 0.55)

  // 红/蓝导线（曲线）
  g.add(
    aedCable(
      [
        new THREE.Vector3(0.12, 0.88, 0.12),
        new THREE.Vector3(0.16, 0.82, 0.2),
        new THREE.Vector3(0.1, 0.78, 0.26),
      ],
      0xdc2626,
      0.006,
    ),
  )
  g.add(
    aedCable(
      [
        new THREE.Vector3(0.14, 0.88, 0.1),
        new THREE.Vector3(0.2, 0.82, 0.12),
        new THREE.Vector3(0.22, 0.78, 0.16),
      ],
      0x2563eb,
      0.006,
    ),
  )

  // 插头座
  const jack = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.045, 0.035, 2, 0.008), dark)
  jack.position.set(0.16, 0.88, 0.16)
  g.add(jack)

  enableShadow(g)
  return addGroup(
    scene,
    colliders,
    g,
    x,
    z,
    rotY,
    1.95,
    '除颤仪 AED',
    'Automated External Defibrillator',
    [1.25, 1.5, 1.2],
  )
}

/** 去掉 MRI 扫描孔封盖（FBX 里常有叫 Light 的实心圆柱堵在孔口） */
function clearMRIBoreCap(root: THREE.Object3D) {
  root.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(root)
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  // 该模型长轴在 Z，孔朝 ±Z，圆截面在 XY
  const removeList: THREE.Object3D[] = []

  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return
    if (/^light$/i.test(o.name) || /bore.?cap|hole.?cap|cover|封/.test(o.name.toLowerCase())) {
      removeList.push(o)
      return
    }

    const b = new THREE.Box3().setFromObject(o)
    const s = b.getSize(new THREE.Vector3())
    const c = b.getCenter(new THREE.Vector3())
    const verts = o.geometry?.getAttribute('position')?.count ?? 0
    const onAxis = Math.hypot(c.x - center.x, c.y - center.y) < size.x * 0.18
    const round = Math.abs(s.x - s.y) < Math.max(s.x, s.y) * 0.2
    const fillsBore = Math.max(s.x, s.y) > size.x * 0.2 && Math.max(s.x, s.y) < size.x * 0.55
    // 低模圆筒/圆盘堵孔
    if (onAxis && round && fillsBore && verts > 0 && verts < 2500) {
      removeList.push(o)
    }
  })

  for (const o of removeList) o.parent?.remove(o)
}

/** MRI 扫描仪 —— 医疗暖珍珠白外壳 + 孔内琥珀暖光 + 灰蓝床板 */
function applyMRILook(root: THREE.Object3D) {
  root.updateMatrixWorld(true)
  const rootBox = new THREE.Box3().setFromObject(root)
  const minY = rootBox.min.y
  const size = rootBox.getSize(new THREE.Vector3())
  const h = Math.max(size.y, 0.001)
  const center = rootBox.getCenter(new THREE.Vector3())

  // 医疗暖珍珠白（器械常用，别用冷灰白）
  const shell = new THREE.MeshStandardMaterial({
    color: 0xf0ebe4,
    metalness: 0.12,
    roughness: 0.42,
  })
  const shellShade = new THREE.MeshStandardMaterial({
    color: 0xd9d2c8,
    metalness: 0.1,
    roughness: 0.48,
  })
  // 孔内琥珀暖光
  const boreGlow = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xfbbf24,
    emissiveIntensity: 1.05,
    metalness: 0.08,
    roughness: 0.38,
  })
  const boreDeep = new THREE.MeshStandardMaterial({
    color: 0xb45309,
    emissive: 0xd97706,
    emissiveIntensity: 0.65,
    metalness: 0.12,
    roughness: 0.42,
  })
  // 检查床：浅灰蓝（不要橙/琥珀）
  const bed = new THREE.MeshStandardMaterial({
    color: 0x8fa3b5,
    metalness: 0.08,
    roughness: 0.52,
  })
  const chrome = new THREE.MeshStandardMaterial({
    color: 0xb0b6bc,
    metalness: 0.65,
    roughness: 0.32,
  })

  const tmpSize = new THREE.Vector3()
  const tmpCenter = new THREE.Vector3()

  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return

    const src = Array.isArray(o.material) ? o.material[0] : o.material
    const map = src && 'map' in src ? (src as THREE.MeshStandardMaterial).map : null
    const img = map?.image as { width?: number } | undefined
    if (map && img && typeof img.width === 'number' && img.width > 0) {
      o.material = new THREE.MeshStandardMaterial({
        map,
        color: 0xf0ebe4,
        metalness: 0.12,
        roughness: 0.4,
      })
      return
    }

    const name = `${o.name}`.toLowerCase()
    const box = new THREE.Box3().setFromObject(o)
    box.getSize(tmpSize)
    box.getCenter(tmpCenter)
    const t = (tmpCenter.y - minY) / h
    const onBoreAxis = Math.hypot(tmpCenter.x - center.x, tmpCenter.y - center.y) < size.x * 0.22
    const longZ = tmpSize.z > Math.max(tmpSize.x, tmpSize.y) * 1.2
    const roundXY = Math.abs(tmpSize.x - tmpSize.y) < Math.max(tmpSize.x, tmpSize.y) * 0.35
    const flatSlab = tmpSize.y < Math.min(tmpSize.x, tmpSize.z) * 0.4

    if (/bed|table|couch|床|台/.test(name) || (flatSlab && longZ && t < 0.55)) {
      o.material = bed
      return
    }
    if (/bore|tunnel|inner|hole|洞|孔/.test(name)) {
      o.material = boreGlow
      return
    }
    if (/metal|steel|frame|腿|架/.test(name)) {
      o.material = chrome
      return
    }

    if (
      onBoreAxis &&
      !flatSlab &&
      t > 0.25 &&
      t < 0.9 &&
      (longZ || roundXY) &&
      Math.max(tmpSize.x, tmpSize.y) < size.x * 0.55
    ) {
      o.material = longZ && tmpSize.z > size.z * 0.25 ? boreDeep : boreGlow
      return
    }

    if (
      t < 0.5 &&
      tmpSize.y < size.y * 0.28 &&
      tmpSize.z > size.z * 0.28 &&
      Math.max(tmpSize.x, tmpSize.z) > size.x * 0.15
    ) {
      o.material = bed
      return
    }

    if (t < 0.12) {
      o.material = chrome
      return
    }
    o.material = t > 0.72 ? shellShade : shell
  })
}

/** 孔内补一盏暖色点光，做出参考图那种琥珀光晕 */
function addMRIBoreGlow(root: THREE.Object3D) {
  root.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(root)
  const size = box.getSize(new THREE.Vector3())
  const center = box.getCenter(new THREE.Vector3())
  const local = center.clone()
  root.worldToLocal(local)
  const s = Math.max(root.scale.x, 1e-6)

  const warm = new THREE.PointLight(0xfbbf24, 2.2, size.x * 1.1, 1.6)
  warm.position.set(local.x, local.y, local.z)
  root.add(warm)

  // 孔口再浅一点的暖光
  const rim = new THREE.PointLight(0xfde68a, 0.9, size.x * 0.7, 2)
  rim.position.set(local.x, local.y, local.z + (size.z * 0.12) / s)
  root.add(rim)
}

/** MRI 扫描仪 —— public/models/MRI.fbx（替换原电子血压计展位） */
export function createMRIScanner(
  scene: THREE.Scene,
  colliders: THREE.Box3[],
  x: number,
  z: number,
  rotY = 0,
) {
  const g = new THREE.Group()

  addGroup(scene, colliders, g, x, z, rotY, 2.85, 'MRI 扫描仪', 'MRI Scanner', [3.2, 2.6, 2.8])

  fbxLoader.load(
    '/models/MRI.fbx',
    (model) => {
      sanitizeImportedModel(model, { keepParts: true })
      fitModelToHall(model, 2.35)
      clearMRIBoreCap(model)
      applyMRILook(model)
      addMRIBoreGlow(model)
      g.add(model)
    },
    undefined,
    (err) => {
      console.error('[hall] MRI.fbx 加载失败', err)
    },
  )

  return g
}

/** 手术无影灯 */
export function createSurgicalLight(
  scene: THREE.Scene,
  colliders: THREE.Box3[],
  x: number,
  z: number,
) {
  const g = new THREE.Group()
  const metal = chromeMat()
  const accent = mat(HALL_COLORS.accent)

  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1.2, 10), metal)
  arm.position.y = 3.5
  g.add(arm)

  const joint = new THREE.Mesh(new THREE.SphereGeometry(0.08, 12, 12), metal)
  joint.position.y = 2.95
  g.add(joint)

  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.12, 24), metal)
  head.position.y = 2.75
  g.add(head)

  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2
    const lens = new THREE.Mesh(
      new THREE.CircleGeometry(0.1, 12),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: 0xfef9c3,
        emissiveIntensity: 1.2,
        side: THREE.DoubleSide,
      }),
    )
    lens.rotation.x = -Math.PI / 2
    lens.position.set(Math.cos(a) * 0.28, 2.68, Math.sin(a) * 0.28)
    g.add(lens)
  }

  const center = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.08, 16), accent)
  center.position.y = 2.72
  g.add(center)

  const light = new THREE.SpotLight(0xfff7e6, 3.5, 14, Math.PI / 5, 0.4, 1)
  light.position.set(0, 2.6, 0)
  light.target.position.set(0, 0, 0)
  g.add(light)
  g.add(light.target)

  // 灯柱下端给一根细碰撞柱，人不会从灯下正中心穿得太离谱
  const poleHit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.12, 2.2, 8),
    new THREE.MeshBasicMaterial({ visible: false }),
  )
  poleHit.position.y = 1.1
  g.add(poleHit)

  g.position.set(x, 0, z)
  scene.add(g)
  g.updateMatrixWorld(true)
  registerObject(poleHit, colliders, 0.05)
  return g
}

/** 医用氧气瓶 —— 浅绿瓶身 + 银阀 */
function applyOxygenTankLook(root: THREE.Object3D) {
  root.updateMatrixWorld(true)
  const rootBox = new THREE.Box3().setFromObject(root)
  const minY = rootBox.min.y
  const h = Math.max(rootBox.getSize(new THREE.Vector3()).y, 0.001)

  const body = new THREE.MeshStandardMaterial({
    color: 0x5ec48a,
    metalness: 0.22,
    roughness: 0.48,
  })
  const chrome = new THREE.MeshStandardMaterial({
    color: 0xf3f6f8,
    metalness: 0.82,
    roughness: 0.28,
  })
  const cart = new THREE.MeshStandardMaterial({
    color: 0xcbd5e1,
    metalness: 0.55,
    roughness: 0.38,
  })
  const rubber = new THREE.MeshStandardMaterial({
    color: 0x8b95a3,
    metalness: 0.06,
    roughness: 0.78,
  })
  const needleMat = new THREE.MeshStandardMaterial({
    color: 0xdc2626,
    metalness: 0.15,
    roughness: 0.45,
  })
  const dark = new THREE.MeshStandardMaterial({
    color: 0x475569,
    metalness: 0.35,
    roughness: 0.5,
  })

  const tmpSize = new THREE.Vector3()
  const tmpCenter = new THREE.Vector3()

  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return

    if (o.name === 'Plane001') {
      o.material = needleMat
      return
    }
    if (o.name === 'Cube') {
      o.material = body
      return
    }
    if (o.name === 'Cylinder') {
      o.material = dark
      return
    }
    if (o.name === 'Cube001' || o.name === 'Cube003') {
      o.material = chrome
      return
    }
    if (o.name === 'Retopo_Cube001') {
      o.material = chrome
      return
    }

    const box = new THREE.Box3().setFromObject(o)
    box.getSize(tmpSize)
    box.getCenter(tmpCenter)
    const t = (tmpCenter.y - minY) / h
    if (t < 0.15) {
      o.material = rubber
      return
    }
    if (t < 0.25) {
      o.material = cart
      return
    }
    o.material = chrome
  })
}

/** 医用氧气瓶 —— public/models/oxygen+tank.fbx */
export function createOxygenTank(
  scene: THREE.Scene,
  colliders: THREE.Box3[],
  x: number,
  z: number,
  rotY = 0,
) {
  const g = new THREE.Group()

  addGroup(scene, colliders, g, x, z, rotY, 2.15, '医用氧气瓶', 'Oxygen Cylinder', [0.7, 1.9, 0.7])

  fbxLoader.load(
    '/models/oxygen+tank.fbx',
    (model) => {
      sanitizeImportedModel(model, { keepParts: true })
      fitModelToHall(model, 1.65)
      applyOxygenTankLook(model)
      g.add(model)
    },
    undefined,
    (err) => {
      console.error('[hall] oxygen+tank.fbx 加载失败', err)
    },
  )

  return g
}

export function placeAllEquipment(scene: THREE.Scene, colliders: THREE.Box3[]) {
  const byId = Object.fromEntries(HALL_EXHIBITS.map((e) => [e.id, e]))

  createHospitalBed(scene, colliders, byId.bed.x, byId.bed.z, byId.bed.rotY)
  createIVStand(scene, colliders, byId.iv.x, byId.iv.z, byId.iv.rotY)
  createMRIScanner(scene, colliders, byId.mri.x, byId.mri.z, byId.mri.rotY)

  createMonitorCart(scene, colliders, byId.monitor.x, byId.monitor.z, byId.monitor.rotY)
  createDefibrillator(scene, colliders, byId.aed.x, byId.aed.z, byId.aed.rotY)
  createOxygenTank(scene, colliders, byId.o2.x, byId.o2.z, byId.o2.rotY)
  createWheelchair(scene, colliders, byId.wheelchair.x, byId.wheelchair.z, byId.wheelchair.rotY)

  createDesk(scene, colliders, byId.nurse.x, byId.nurse.z, byId.nurse.rotY)

  // 无影灯：环境照明，不进导览目录
  createSurgicalLight(scene, colliders, -5.2, -3.5)
  createSurgicalLight(scene, colliders, 5, -3.5)
}
