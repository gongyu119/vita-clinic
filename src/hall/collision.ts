import * as THREE from 'three'

export const PLAYER_RADIUS = 0.38
export const PLAYER_HEIGHT = 1.6
/** 脚底到头顶，用于和包围盒做竖直方向重叠判断 */
const PLAYER_FEET = 0.05
const PLAYER_HEAD = 1.75

/** 水平圆柱 vs AABB：只看 XZ 距离 + 高度是否重叠（避免“眼睛太高穿矮物体”） */
export function collides(point: THREE.Vector3, boxes: THREE.Box3[], radius: number) {
  const feetY = point.y - (PLAYER_HEIGHT - PLAYER_FEET)
  const headY = point.y + (PLAYER_HEAD - PLAYER_HEIGHT)
  const r2 = radius * radius

  for (const box of boxes) {
    // 竖直方向没有重叠则不算撞
    if (headY < box.min.y || feetY > box.max.y) continue

    const closestX = Math.max(box.min.x, Math.min(point.x, box.max.x))
    const closestZ = Math.max(box.min.z, Math.min(point.z, box.max.z))
    const dx = closestX - point.x
    const dz = closestZ - point.z
    if (dx * dx + dz * dz < r2) return true
  }
  return false
}

/** 分轴移动：先 x 再 z，撞到则该轴取消（可贴墙滑行） */
export function tryMove(
  pos: THREE.Vector3,
  delta: THREE.Vector3,
  boxes: THREE.Box3[],
  radius: number,
) {
  const next = pos.clone()
  next.x += delta.x
  if (!collides(next, boxes, radius)) pos.x = next.x
  else next.x = pos.x

  next.z += delta.z
  if (!collides(next, boxes, radius)) pos.z = next.z
}

/** 把物体的世界包围盒登记为碰撞体（略放大，减少视觉穿模） */
export function registerObject(object: THREE.Object3D, boxes: THREE.Box3[], inflate = 0.06) {
  object.updateWorldMatrix(true, true)
  const box = new THREE.Box3().setFromObject(object)
  if (box.isEmpty()) return
  box.expandByScalar(inflate)
  // 保证至少有一点高度，避免扁片漏检
  if (box.max.y - box.min.y < 0.3) box.max.y = box.min.y + 0.3
  boxes.push(box)
}

/** 直接登记一块世界坐标 AABB（用于自定义碰撞盒） */
export function registerBox(
  boxes: THREE.Box3[],
  center: THREE.Vector3,
  size: THREE.Vector3,
  inflate = 0.04,
) {
  const half = size.clone().multiplyScalar(0.5)
  const box = new THREE.Box3(center.clone().sub(half), center.clone().add(half))
  box.expandByScalar(inflate)
  boxes.push(box)
}
