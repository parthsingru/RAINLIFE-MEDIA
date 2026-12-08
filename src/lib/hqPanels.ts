/**
 * The words of the HQ walk, set out in the building: every block of the site's copy is a
 * panel standing somewhere in the HQ (a hologram in the studio, the big screen in the
 * screening room, a card behind each IP's hologram, a board across a glass passage), and
 * the scroll walks you from one to the next like a camera crew: a wide establishing shot
 * as you come into each room, then in, square on, to read. The panels' content is HqPanels (the page's own DOM, mapped onto them by
 * HqWalk); here are where they stand and the camera's route between them.
 *
 * A panel is placed in its room's straight-line coordinates (room 1–7) or straight in the
 * plan (room 0: the links and the garden); `face` is a point it turns toward. Its height
 * follows its content (the DOM's measured shape, `panelAspect`).
 */
import { HQ_FOOT, RW, STAIR, DECK_Y, turnOf, zBot, zMid, zTop, ZONE_LINK, type V3 } from './hqPlan'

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
  /** what it is in the room: projected by a hologram, shown on the big screen */
  kind?: 'holo' | 'screen' | 'wall' | 'boards'
  /** a set shape (height / width), for a panel the room draws itself ('boards': the DOM copy stays unseen, for screen readers and the flat page) */
  aspect?: number
  /** the tallest it may stand, in metres (default MAX_H) */
  maxH?: number
  /** a hologram standing in front of it, to one side (room coordinates, on the floor) */
  prop?: V3
  /** on wider screens: how much of the frame it fills (× the usual), and how far (m) the shot leans toward its prop */
  fill?: number
  aim?: number
  /** a set distance (m) for the shot, in place of filling the frame */
  dist?: number
}

const L = (id: string, rail: number, p: V3, face: [number, number], w: number, px: number): Panel => ({ id, rail, zone: 1, room: 1, p, face, w, px })
const R = (room: number, id: string, rail: number, p: V3, face: [number, number], w: number, px: number): Panel => ({ id, rail, zone: room, room, p, face, w, px })
const K = (id: string, p: V3, face: [number, number], w: number, px: number): Panel => ({ id, rail: 1, zone: ZONE_LINK, room: 0, p, face, w, px })

/** the IP hall: each IP's content lives inside its hologram, over its pedestal (shown on hover) */
const IP_Z = [-57.8, -63.2, -68.6]
const ipPanel = (n: number): Panel => ({
  ...R(4, `ip-${n}`, 4, [-5, 2.5, IP_Z[n]], [0, IP_Z[n]], 2.4, 560),
  maxH: 3.2,
  prop: [-5, 0, IP_Z[n]],
  dist: 5,
})

export const PANELS: Panel[] = [
  // the lobby (About): one wall, straight ahead through the glass front
  { ...L('about', 1, [-7.5, 2.7, -9.5], [0, -9.5], 6.0, 1240), maxH: 3.5, fill: 0.88 },
  // the glass link to the studio: the floor's clips, hung across it (you walk on through)
  K('fresh', [0, 2.0, -22.5], [0, 0], 3.4, 1000),
  // the studio (Expertise): projected by a hologram over the floor, the desks behind you
  { ...R(2, 'expertise', 2, [3.3, 2.6, -27], [-3, -27], 3.4, 1000), kind: 'holo' },
  // the screening room (Work): on the big screen, in front of the seats
  { ...R(3, 'work', 3, [7.3, 2.9, -45.5], [0, -45.5], 8.4, 1400), kind: 'screen', maxH: 4.2 },
  // the IP hall: each IP behind its own hologram
  ipPanel(0),
  ipPanel(1),
  ipPanel(2),
  // the events room: "Save the date" stands over the round table as its hologram
  { ...R(5, 'events', 5, [2.8, 2.78, -81], [-2.2, -77], 3.3, 860), kind: 'holo', maxH: 2.45 },
  // the approach: the workshop's five step boards along its feature wall (hq.ts builds them
  // from APPROACH_BOARDS; the shot frames the row and the sign over it)
  { ...R(6, 'approach', 6, [-7.7, 2.6, zTop(6) - 9], [0, zTop(6) - 9], 17.0, 1800), kind: 'boards', aspect: 4.3 / 17.0, maxH: 4.4, fill: 0.98 },
  // the brand room (Contact): standing across the room from it, by the stair
  R(7, 'contact', 7, [3.0, 2.6, -117.5], [-4, -112], 4, 860),
]
export const panelIndex = (id: string) => PANELS.findIndex((p) => p.id === id)

/** the workshop's step boards: x on its -x (feature) wall, the first board's z and the spacing (room 6 coordinates) */
export const APPROACH_BOARDS = { x: -7.72, z0: zTop(6) - 2.2, dz: -3.4, y: 2.2 }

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
  const a = P.aspect ?? panelAspect[P.id] ?? 0.62
  const w = Math.min(P.w, (P.maxH ?? MAX_H) / a)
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
  const wide = aspect >= 0.8
  const fill = (wide ? 0.74 : 0.9) * (wide ? (P.fill ?? 1) : 1)
  // a little less tall than wide, and sat high: the floor map keeps the bottom left corner
  const vfill = (wide ? 0.68 : 0.72) * (wide ? (P.fill ?? 1) : 1)
  let d = P.dist ?? Math.max(1.3, w / (2 * Math.tan(hf / 2) * fill), h / (2 * Math.tan(vf / 2) * vfill))
  // the brand room's stair runs up its +x side: a shot across the room toward -x stops short of it
  if (P.room === 7 && P.face[0] > P.p[0]) d = Math.min(d, STAIR.x - STAIR.w / 2 - 0.45 - P.p[0])
  // a two-shot (an IP and its hologram): the frame leans toward the prop
  let lx = c[0]
  let lz = c[2]
  if (wide && P.prop && P.aim) {
    const q = RW(P.room, ...P.prop)
    const ux = Math.cos(yaw)
    const uz = -Math.sin(yaw)
    const sg = Math.sign((q[0] - c[0]) * ux + (q[2] - c[2]) * uz) || 1
    lx += ux * sg * P.aim
    lz += uz * sg * P.aim
  }
  let x = lx + Math.sin(yaw) * d
  let z = lz + Math.cos(yaw) * d
  const y = Math.min(2.4, Math.max(1.55, c[1] - 0.25))
  // stay inside the room whatever the screen's shape
  const box = P.zone >= 1 && P.zone <= 7 ? HQ_FOOT[P.zone] : null
  if (box) {
    x = Math.min(box[1] - 0.8, Math.max(box[0] + 0.8, x))
    z = Math.min(box[3] - 0.8, Math.max(box[2] + 0.8, z))
  }
  return [[x, y, z], [lx, c[1] - h * 0.07, lz]]
}

const EYE = 1.72
const exitOf = (i: number): V3 => RW(i, 0, EYE, zBot(i) + 1.6)
const entryOf = (i: number): V3 => RW(i, 0, EYE, zTop(i) - 1.6)
const at = (x: number, z: number): V3 => [x, EYE, z]
/** the way from the panel before to this one, where it leaves the room it is in */
/** a crane shot: high in a room's corner, looking across it (room coordinates) */
type Shot = { p: V3; look: V3 }
const crane = (i: number, p: V3, look: V3): Shot => ({ p: RW(i, ...p), look: RW(i, ...look) })
/**
 * The way from the panel before to this one. As you come into each room the camera rises
 * into a wide establishing shot of it (the director's tour), then comes down and in to read.
 */
const ROUTES: Record<string, (V3 | Shot)[]> = {
  fresh: [exitOf(1), at(0, -18)],
  expertise: [at(0, -26), at(0, -29.3), at(0, -31), at(1.7, -31), at(8, -31), entryOf(2), crane(2, [-5.6, 3.7, -20.2], [2.6, 1.4, -28.5])],
  work: [exitOf(2), at(26, -31), at(32, -31), entryOf(3), crane(3, [-5.4, 2.5, -39.2], [-2, 1.6, -46]), crane(3, [-5.6, 2.35, -44.2], [6, 0.9, -45.5])],
  'ip-0': [
    exitOf(3), at(50, -31), at(56.2, -31), at(58, -31), at(58, -32.8), at(58, -39), entryOf(4),
    crane(4, [0.6, 3.4, -55.9], [-5, 1.8, -63.2]),
  ],
  events: [exitOf(4), at(58, -57), at(58, -63), entryOf(5), crane(5, [-5, 3.4, -73.8], [3.5, 1.6, -84])],
  approach: [
    exitOf(5), at(58, -81), at(58, -87.2), at(58, -89), at(56.2, -89), at(50, -89), entryOf(6),
    crane(6, [4.6, 3.6, zTop(6) - 1.8], [-6.5, 2.2, zMid(6) - 1]),
  ],
  contact: [exitOf(6), at(29, -89), entryOf(7), crane(7, [0, 3.8, zTop(7) - 2.0], [1.5, 2.2, zBot(7) + 4])],
}

/** the walk value at panel i's stop: 0 is the drone's last frame of the building */
export const kOf = (i: number) => (i === 0 ? 0.3 : i)
const LAST = PANELS.length - 1
/** up the stair to the roof terrace, the view from it, then round to the logo on the terrace */
export const K_ROOF = LAST + 0.7
export const K_VIEW = LAST + 2.2
export const K_FLY = LAST + 3
export const K_END = LAST + 3.8

/** the logo plate by the roof terrace's front parapet, facing the deck (the brand room's own
 * coordinates; y above the deck): the walk ends on it */
export const ROOF_PLATE = { x: 0, y: 1.85, z: zTop(7) - 0.6, w: 2.9 }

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
  /** a point 7 m from p toward q, at eye height: the look as you walk through a door */
  const towards = (p: V3, q: V3): V3 => ahead(p, q)
  PANELS.forEach((P, i) => {
    const [pos, look] = station(i, aspect)
    const route = ROUTES[P.id]
    if (route && i > 0) {
      const pts = [...route, pos]
      const posOf = (q: V3 | Shot) => (Array.isArray(q) ? q : q.p)
      route.forEach((q, n) =>
        k.push([kOf(i - 1) + 0.22 + (0.66 * n) / route.length, posOf(q), Array.isArray(q) ? (Array.isArray(pts[n + 1]) ? ahead(q, posOf(pts[n + 1])) : towards(q, (pts[n + 1] as Shot).look)) : q.look, true]),
      )
    }
    k.push([kOf(i), pos, look])
  })
  // the finale: across the brand room to the stair, up through the well onto the roof,
  // out over the garden and the building to the show
  const sx = STAIR.x
  const r7 = (x: number, y: number, z: number) => RW(7, x, y, z)
  k.push([LAST + 0.45, r7(sx - 1.2, 1.75, STAIR.z0 + 1.2), r7(sx, 3.4, STAIR.z0 - 8)])
  k.push([K_ROOF, r7(sx, DECK_Y * 0.42 + 1.7, STAIR.z0 - 5), r7(sx, DECK_Y + 2.6, STAIR.z1 - 1)])
  k.push([LAST + 1.1, r7(sx - 0.2, DECK_Y + 1.68, STAIR.z1 - 1.6), r7(sx - 3, DECK_Y + 1.8, STAIR.z1 - 4)])
  k.push([LAST + 1.6, r7(3.2, DECK_Y + 1.7, STAIR.z1 - 2.2), [26, DECK_Y - 2.5, -64]])
  // then up off the deck and out over the courtyard: the garden from above, its lights and
  // the things in it you can play with (hq.ts), the building round it
  k.push([LAST + 1.9, [24, DECK_Y + 7, -95], [29, 1, -66], true])
  k.push([K_VIEW, [29, 31, -90], [29, 0, -61.5]])
  // then across the deck and round to the logo plate by the front parapet: the last frame,
  // square on, the logo in the middle of the screen
  const L = ROOF_PLATE
  const vf = (hqFov(aspect) * Math.PI) / 180
  const hf = 2 * Math.atan(Math.tan(vf / 2) * aspect)
  const d = L.w / (aspect >= 0.8 ? 0.45 : 0.8) / (2 * Math.tan(hf / 2))
  const at = r7(L.x, DECK_Y + L.y, L.z)
  k.push([K_FLY, r7(L.x + 2.2, DECK_Y + 1.9, L.z - d - 3.2), at])
  k.push([K_END, r7(L.x, DECK_Y + L.y + 0.05, L.z - d), at])
  return k
}

/**
 * How far the camera travels into each stop, in metres (legs[i]: from stop i-1 to stop i,
 * along its keys; legs[0] = 0). The page gives each leg scroll in proportion, so a long
 * passage walks at the same pace as a step across a room.
 */
export function walkLegs(aspect: number): number[] {
  const K = walkKeys(aspect)
  const legs = PANELS.map(() => 0)
  let i = 0
  for (let n = 1; n < K.length; n++) {
    while (i < PANELS.length - 1 && K[n][0] > kOf(i)) i++
    if (K[n][0] > kOf(i) || K[n - 1][0] < kOf(0)) continue
    const [a, b] = [K[n - 1][1], K[n][1]]
    legs[i] += Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2])
  }
  return legs
}
