/**
 * The HQ's plan from above: the rooms stand round a planted courtyard (the garden), joined
 * door to door by glass links. Shared by the 3D office (three/hq.ts, which builds each
 * room in its own straight line and then turns it into place), the walk's camera and text
 * (lib/hqPanels.ts) and the page's floor map (HqWalk). Plain maths, no three.js.
 * Coordinates are the building's own: x across, y up, z away from the plaza (−z), metres.
 */
export type V3 = [number, number, number]

/* ------------------------------------------------------------- one room, straight */
export const D = 18 // room depth
export const W = 8 // half width
export const zTop = (i: number) => -(i - 1) * D
export const zMid = (i: number) => zTop(i) - D / 2
export const zBot = (i: number) => -i * D
export const HEIGHT = [0, 7, 5.2, 6.2, 6, 5.2, 5.2, 7]
/** the roof terrace over the brand room: its deck level, and the stair well up to it */
export const ROOF_Y = HEIGHT[7] + 0.33
export const DECK_Y = ROOF_Y + 0.12
export const STAIR = { x: 6.6, w: 1.9, z0: zTop(7) - 2, z1: zTop(7) - 14 } // runs up toward −z
export const WELL = { x0: 5.3, x1: 7.85, z0: STAIR.z1, z1: zTop(7) - 9 } // the opening over its top half

/* ------------------------------------------------------------- the plan */
/** room i: (centre x, centre z, turn about y); 0 is the plaza, the lobby stays straight in */
export const HQ_PLAN: [number, number, number][] = [
  [0, 6, 0],
  [0, -9, 0], // lobby, straight in from the glass front
  [17, -31, -Math.PI / 2], // studio, east
  [41, -31, -Math.PI / 2], // screening room
  [58, -48, 0], // IP hall, down the far side
  [58, -72, 0], // events room
  [41, -89, Math.PI / 2], // workshop, back west
  [17, -89, Math.PI / 2], // brand room, with the roof terrace
]
/** the glass links, door to door (x, z): link i runs from room i+1's far door to room i+2's near one */
export const HQ_LINKS: [number, number][][] = [
  [[0, -18], [0, -31], [8, -31]],
  [[26, -31], [32, -31]],
  [[50, -31], [58, -31], [58, -39]],
  [[58, -57], [58, -63]],
  [[58, -81], [58, -89], [50, -89]],
  [[32, -89], [26, -89]],
  [[29, -89], [29, -81]], // the branch out of the last link into the garden
]
/** the garden inside the loop */
export const HQ_COURT = { x0: 8, x1: 50, z0: -81, z1: -39 }
/** each room's footprint [x0, x1, z0, z1] (the plaza: the forecourt before the glass front) */
export const HQ_FOOT = HQ_PLAN.map(([cx, cz, a], i) => {
  if (i === 0) return [-11, 11, 0, 12]
  const turned = Math.abs(Math.sin(a)) > 0.5
  const hx = turned ? 9 : 8
  const hz = turned ? 8 : 9
  return [cx - hx, cx + hx, cz - hz, cz + hz]
})

/** a point of room i, given in the straight-line build, at its place in the plan */
export function RW(i: number, x: number, y: number, z: number): V3 {
  if (i < 2) return [x, y, z]
  const r = Math.min(7, i)
  const [cx, cz, a] = HQ_PLAN[r]
  const zr = z - zMid(r)
  const c = Math.cos(a)
  const s = Math.sin(a)
  return [cx + x * c + zr * s, y, cz - x * s + zr * c]
}
/** how far room i is turned (a direction's yaw in the room + this = its yaw in the plan) */
export const turnOf = (i: number) => (i < 2 ? 0 : HQ_PLAN[Math.min(7, i)][2])

/* ------------------------------------------------------------- what you can see through */
/** the rooms' solid walls from above, as segments [x0, z0, x1, z1] (doors left open; glass is not here) */
export const HQ_SOLID: [number, number, number, number][] = (() => {
  const out: [number, number, number, number][] = []
  const seg = (i: number, x0: number, z0: number, x1: number, z1: number) => {
    const a = RW(i, x0, 0, z0)
    const b = RW(i, x1, 0, z1)
    out.push([a[0], a[2], b[0], b[2]])
  }
  for (let i = 1; i <= 7; i++) {
    const t = zTop(i)
    const b = zBot(i)
    seg(i, -W, t, -W, b)
    seg(i, W, t, W, b)
    // the far wall (the brand room's has no door), the near one (the lobby's is the glass front)
    if (i === 7) seg(i, -W, b, W, b)
    else {
      seg(i, -W, b, -1.6, b)
      seg(i, 1.6, b, W, b)
    }
    if (i > 1) {
      seg(i, -W, t, -1.6, t)
      seg(i, 1.6, t, W, t)
    }
  }
  return out
})()
const cross = (ax: number, az: number, bx: number, bz: number) => ax * bz - az * bx
/** whether a wall stands between two points (from above) */
export function blocked(ax: number, az: number, bx: number, bz: number) {
  const dx = bx - ax
  const dz = bz - az
  for (const [x0, z0, x1, z1] of HQ_SOLID) {
    const ex = x1 - x0
    const ez = z1 - z0
    const den = cross(dx, dz, ex, ez)
    if (Math.abs(den) < 1e-9) continue
    const u = cross(x0 - ax, z0 - az, ex, ez) / den
    const v = cross(x0 - ax, z0 - az, dx, dz) / den
    if (u > 0.002 && u < 0.998 && v >= 0 && v <= 1) return true
  }
  return false
}

/** zones: 0 plaza · 1–7 the rooms · 8 the roof terrace · 9 the garden · 10 a glass link */
export const ZONE_ROOF = 8
export const ZONE_GARDEN = 9
export const ZONE_LINK = 10
export function zoneAt(x: number, y: number, z: number) {
  if (y > HEIGHT[7] + 0.1) return ZONE_ROOF
  if (z > 0) return 0
  for (let i = 1; i <= 7; i++) {
    const [x0, x1, z0, z1] = HQ_FOOT[i]
    if (x >= x0 && x <= x1 && z >= z0 && z <= z1) return i
  }
  const c = HQ_COURT
  if (x >= c.x0 && x <= c.x1 && z >= c.z0 && z <= c.z1) return ZONE_GARDEN
  return ZONE_LINK
}
