/**
 * The words of the HQ walk, set out in the building: every block of the site's copy is a
 * panel standing somewhere in the HQ (a sign on a wall, a glass card by a workstation, a
 * stone in the garden), and the scroll walks you from one to the next, stopping square on
 * to each. The panels' content is HqPanels (the page's own DOM, mapped onto them by
 * HqWalk); here are where they stand and the camera's route between them.
 *
 * A panel is placed in its room's straight-line coordinates (room 1–7) or straight in the
 * plan (room 0: the links and the garden); `face` is a point it turns toward. Its height
 * follows its content (the DOM's measured shape, `panelAspect`).
 */
import { HQ_COURT, HQ_FOOT, RW, STAIR, DECK_Y, turnOf, zBot, zTop, ZONE_GARDEN, ZONE_LINK, type V3 } from './hqPlan'

export type Panel = {
  id: string
  /** the room on the page's rail (HQ_ROOM_LIST) */
  rail: number
  /** the zone it stands in (hqPlan zones) */
  zone: number
  /** coordinates: 1–7 the room's straight line, 0 the plan */
  room: number
  p: V3
  face: [number, number]
  /** width in metres, and in CSS px as laid out */
  w: number
  px: number
  /** a stone slab behind it (the garden) */
  slab?: boolean
}

const L = (id: string, rail: number, p: V3, face: [number, number], w: number, px: number): Panel => ({ id, rail, zone: 1, room: 1, p, face, w, px })
const R = (room: number, id: string, rail: number, p: V3, face: [number, number], w: number, px: number): Panel => ({ id, rail, zone: room, room, p, face, w, px })
const K = (id: string, p: V3, face: [number, number], w: number, px: number): Panel => ({ id, rail: 1, zone: ZONE_LINK, room: 0, p, face, w, px })
const G = (id: string, p: V3, face: [number, number]): Panel => ({ id, rail: 6, zone: ZONE_GARDEN, room: 0, p, face, w: 2.4, px: 520, slab: true })

export const PANELS: Panel[] = [
  // the lobby (About): one wall, straight ahead through the glass front
  L('about', 1, [-7.5, 2.8, -10], [0, -10], 5.2, 1000),
  // the glass link to the studio: the floor's clips, hung across it (you walk on through)
  K('fresh', [0, 2.0, -22.5], [0, 0], 3.4, 1000),
  // the studio (Expertise): the five crafts on one board
  R(2, 'expertise', 2, [7.5, 2.7, -22.5], [0, -22.5], 4.6, 1000),
  // the screening room (Work): the four disciplines' concept visuals
  R(3, 'work', 3, [-1.2, 2.5, -40.2], [0.5, -35], 3.4, 1400),
  // the IP hall: the three properties side by side
  R(4, 'ips', 4, [1.2, 2.4, -57.8], [0, -52], 3.2, 1200),
  // the events room
  R(5, 'events', 5, [3.2, 2.4, -84.5], [-1, -79], 3.6, 860),
  // the workshop (Approach), then out into the garden: a stone for each step round the pool
  R(6, 'approach', 6, [2.6, 2.5, -95], [-1, -90], 3.4, 760),
  G('step-0', [45, 1.9, -68], [36, -74]),
  G('step-1', [45, 1.9, -50], [38, -58]),
  G('step-2', [29, 1.9, -42], [29, -52]),
  G('step-3', [13, 1.9, -50], [20, -58]),
  G('step-4', [13, 1.9, -68], [22, -74]),
  // the brand room (Contact)
  R(7, 'contact', 7, [-2.6, 2.6, -116], [1.5, -110], 4, 860),
]
export const panelIndex = (id: string) => PANELS.findIndex((p) => p.id === id)

/** each panel's shape, height / width, as its content lays out (HqWalk measures it) */
export const panelAspect: Record<string, number> = {}
export const panelShape = { v: 0 }
export function setPanelAspect(id: string, a: number) {
  if (!(a > 0) || Math.abs((panelAspect[id] ?? 0) - a) < 0.002) return
  panelAspect[id] = a
  panelShape.v++
}

/** the tallest a panel stands, in metres */
const MAX_H = 2.9
/** a panel in the plan: its centre, which way it faces (yaw: normal = (sin, 0, cos)), its size */
export function panelPlace(P: Panel) {
  const [x, y, z] = P.p
  const c = P.room ? RW(P.room, x, y, z) : ([x, y, z] as V3)
  const yaw = Math.atan2(P.face[0] - x, P.face[1] - z) + (P.room ? turnOf(P.room) : 0)
  // never taller than the rooms allow: a tall (phone) layout stands narrower instead
  const a = panelAspect[P.id] ?? 0.62
  const w = Math.min(P.w, MAX_H / a)
  return { c, yaw, w, h: w * a }
}

/* ------------------------------------------------------------- the walk */
/** the field of view for a screen shape (= the festival grounds') */
export const hqFov = (aspect: number) => (aspect < 0.8 ? 68 : aspect < 1.2 ? 60 : 52)

/** where the camera stops to read panel i: square on, the panel filling most of the screen */
export function station(i: number, aspect: number): [V3, V3] {
  const { c, yaw, w, h } = panelPlace(PANELS[i])
  const P = PANELS[i]
  const vf = (hqFov(aspect) * Math.PI) / 180
  const hf = 2 * Math.atan(Math.tan(vf / 2) * aspect)
  const fill = aspect < 0.8 ? 0.9 : 0.74
  // a little less tall than wide, and sat high: the floor map keeps the bottom left corner
  const vfill = aspect < 0.8 ? 0.72 : 0.68
  const d = Math.max(1.3, w / (2 * Math.tan(hf / 2) * fill), h / (2 * Math.tan(vf / 2) * vfill))
  let x = c[0] + Math.sin(yaw) * d
  let z = c[2] + Math.cos(yaw) * d
  const y = Math.min(2.4, Math.max(1.55, c[1] - 0.25))
  // stay inside the room (or the garden) whatever the screen's shape
  const box = P.zone >= 1 && P.zone <= 7 ? HQ_FOOT[P.zone] : P.zone === ZONE_GARDEN ? [HQ_COURT.x0, HQ_COURT.x1, HQ_COURT.z0, HQ_COURT.z1] : null
  if (box) {
    x = Math.min(box[1] - 0.8, Math.max(box[0] + 0.8, x))
    z = Math.min(box[3] - 0.8, Math.max(box[2] + 0.8, z))
  }
  return [[x, y, z], [c[0], c[1] - h * 0.07, c[2]]]
}

const EYE = 1.72
const exitOf = (i: number): V3 => RW(i, 0, EYE, zBot(i) + 1.6)
const entryOf = (i: number): V3 => RW(i, 0, EYE, zTop(i) - 1.6)
const at = (x: number, z: number): V3 => [x, EYE, z]
/** the way from the panel before to this one, where it leaves the room it is in */
const ROUTES: Record<string, V3[]> = {
  fresh: [exitOf(1), at(0, -18)],
  expertise: [at(0, -26), at(0, -29.3), at(0, -31), at(1.7, -31), at(8, -31), entryOf(2)],
  work: [exitOf(2), at(26, -31), at(32, -31), entryOf(3)],
  ips: [exitOf(3), at(50, -31), at(56.2, -31), at(58, -31), at(58, -32.8), at(58, -39), entryOf(4)],
  events: [exitOf(4), at(58, -57), at(58, -63), entryOf(5)],
  approach: [exitOf(5), at(58, -81), at(58, -87.2), at(58, -89), at(56.2, -89), at(50, -89), entryOf(6)],
  'step-0': [exitOf(6), at(32, -89), at(30.6, -89), at(29, -89), at(29, -87.4), at(29, -81), at(29, -78)],
  contact: [at(29, -78), at(29, -81), at(29, -87.4), at(29, -89), at(27.4, -89), at(26, -89), entryOf(7)],
}

/** the walk value at panel i's stop: 0 is the drone's last frame of the building */
export const kOf = (i: number) => (i === 0 ? 0.3 : i)
const LAST = PANELS.length - 1
/** up the stair to the roof terrace, the view from it, then out over the show */
export const K_ROOF = LAST + 0.7
export const K_VIEW = LAST + 2.2
export const K_FLY = LAST + 3
export const K_END = LAST + 3.8

/** [k, position, look, pass]: the walk eases to a stop at every key but the "pass" ones */
export type Key = [number, V3, V3, boolean?]
export function walkKeys(aspect: number): Key[] {
  const k: Key[] = [
    [0, [0, 3.4, 14], [0, 5.0, 0]], // framed like the drone's last shot of the building
    [0.15, [0, 1.8, 3.2], [0, 2.2, -6]], // through the glass front
  ]
  const ahead = (p: V3, q: V3, d = 7): V3 => {
    const l = Math.hypot(q[0] - p[0], q[2] - p[2]) || 1
    return [p[0] + ((q[0] - p[0]) / l) * d, 2.0, p[2] + ((q[2] - p[2]) / l) * d]
  }
  PANELS.forEach((P, i) => {
    const [pos, look] = station(i, aspect)
    const route = ROUTES[P.id]
    if (route && i > 0) {
      const pts = [...route, pos]
      route.forEach((q, n) => k.push([kOf(i - 1) + 0.25 + (0.6 * n) / route.length, q, ahead(q, pts[n + 1]), true]))
    }
    k.push([kOf(i), pos, look])
  })
  // the finale: across the brand room to the stair, up through the well onto the roof,
  // out over the garden and the building to the show; then up and away toward it
  const sx = STAIR.x
  const r7 = (x: number, y: number, z: number) => RW(7, x, y, z)
  k.push([LAST + 0.45, r7(sx - 1.2, 1.75, STAIR.z0 + 1.2), r7(sx, 3.4, STAIR.z0 - 8)])
  k.push([K_ROOF, r7(sx, DECK_Y * 0.42 + 1.7, STAIR.z0 - 5), r7(sx, DECK_Y + 2.6, STAIR.z1 - 1)])
  k.push([LAST + 1.1, r7(sx - 0.2, DECK_Y + 1.68, STAIR.z1 - 1.6), r7(sx - 3, DECK_Y + 1.8, STAIR.z1 - 4)])
  k.push([LAST + 1.6, r7(3.2, DECK_Y + 1.7, STAIR.z1 - 2.2), [26, DECK_Y - 2.5, -64]])
  k.push([K_VIEW, r7(1.4, DECK_Y + 2.1, STAIR.z1 + 0.4), [8, DECK_Y - 0.6, -20]])
  k.push([K_FLY, [6, 24, -66], [-24, 8, 150]])
  k.push([K_END, [0, 46, -20], [-36, 4, 220]])
  return k
}
