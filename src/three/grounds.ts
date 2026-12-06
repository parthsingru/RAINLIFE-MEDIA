/**
 * The festival grounds around the arena, seen mostly from the closing drone shot:
 * a car park with cars still arriving, a food court under festoon lights, a bar, merch,
 * toilets, production trucks behind the stage, light towers, a Ferris wheel and a city
 * glowing on the horizon.
 *
 * Built cheaply: a handful of instanced meshes (dim, unlit colours that read as silhouettes
 * at night) plus ONE points cloud for every small light, so the whole thing costs about a
 * dozen draw calls and no real lights. Only the moving parts (cars, the wheel, twinkle) are
 * updated per frame, and only while you can see them.
 *
 * World layout (same metres as venue.ts): stage at z = -41, crowd x ±19 / z -34..-7,
 * tunnel x ±3.5 / z 2..21, gate at z = 22, street-side plaza z 22..60.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Reflector } from 'three/addons/objects/Reflector.js'

/** a recent firework burst, which lights up the lake below it */
export type FireworkLight = { x: number; y: number; z: number; c: THREE.Color; t: number }

/** objects on this layer are the only ones drawn into the lake's reflection */
export const REFLECT_LAYER = 2

type Opts = { mobile: boolean; halo: THREE.Texture; textures: THREE.Texture[] }

const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)]

const WARM = new THREE.Color('#ffb35c')
const SODIUM = new THREE.Color('#ff9a3c')
const BULB = new THREE.Color('#ffd28a')
const LIME = new THREE.Color('#B9F36A')
const VIOLET = new THREE.Color('#7b5cff')
const MAGENTA = new THREE.Color('#ff3d8b')
const WHITE = new THREE.Color('#ffffff')
const RED = new THREE.Color('#ff2a1f')

export function buildGrounds(scene: THREE.Scene, { mobile, halo, textures }: Opts) {
  const root = new THREE.Group()
  scene.add(root)

  /* ------------------------------------------------------------- helpers */
  type Inst = { x: number; y: number; z: number; w: number; h: number; d: number; ry?: number; c: THREE.Color }
  const unitBox = new THREE.BoxGeometry(1, 1, 1)
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const p = new THREE.Vector3()
  const s = new THREE.Vector3()
  /** one instanced mesh for a list of coloured boxes */
  const boxes = (list: Inst[], glowing = false) => {
    const mesh = new THREE.InstancedMesh(unitBox, new THREE.MeshBasicMaterial({ toneMapped: !glowing }), Math.max(1, list.length))
    list.forEach((b, i) => {
      m4.compose(p.set(b.x, b.y, b.z), q.setFromEuler(e.set(0, b.ry ?? 0, 0)), s.set(b.w, b.h, b.d))
      mesh.setMatrixAt(i, m4)
      mesh.setColorAt(i, b.c)
    })
    mesh.count = list.length
    root.add(mesh)
    return mesh
  }
  const grey = (v: number) => new THREE.Color(v, v, v)
  const tint = (c: THREE.Color, k: number) => c.clone().multiplyScalar(k)
  /** a point on a box rotated by ry around its centre */
  const local = (cx: number, cz: number, ry: number, lx: number, lz: number) => {
    const c = Math.cos(ry)
    const sn = Math.sin(ry)
    return [cx + lx * c + lz * sn, cz - lx * sn + lz * c] as const
  }

  // every small light lives in one points cloud: [x, y, z, r, g, b, size-ish via brightness]
  const lights: number[] = []
  const lightCol: number[] = []
  const light = (x: number, y: number, z: number, c: THREE.Color, k = 1) => {
    lights.push(x, y, z)
    lightCol.push(c.r * k, c.g * k, c.b * k)
    return lights.length / 3 - 1
  }
  // flat glowing pools on the ground under lamps (additive decals)
  const pools: { x: number; z: number; r: number; c: THREE.Color }[] = []

  const label = (text: string, w: number, color: string, x: number, y: number, z: number, ry = 0) => {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 128
    const g = c.getContext('2d')!
    g.fillStyle = color
    g.font = "800 84px 'Manrope', 'Inter', Arial, sans-serif"
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.fillText(text, 256, 68)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    textures.push(t)
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, w / 4),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, color: grey(0.95), side: THREE.DoubleSide }),
    )
    m.position.set(x, y, z)
    m.rotation.y = ry
    root.add(m)
    return m
  }

  const solid: Inst[] = [] // dim structures
  const glowBits: Inst[] = [] // lit panels (hatches, strips, screens)

  /* -------------------------------------------------- perimeter + towers */
  // fence around the arena field, broken at the gate
  const FX = 46
  const FZ0 = -66
  const FZ1 = 22
  const fenceC = grey(0.035)
  for (const sx of [-1, 1]) {
    solid.push({ x: sx * FX, y: 1.1, z: (FZ0 + FZ1) / 2, w: 0.12, h: 2.2, d: FZ1 - FZ0, c: fenceC })
    solid.push({ x: sx * (FX + 5.05) / 2, y: 1.1, z: FZ1, w: FX - 5.05, h: 2.2, d: 0.12, c: fenceC })
  }
  solid.push({ x: 0, y: 1.1, z: FZ0, w: FX * 2, h: 2.2, d: 0.12, c: fenceC })
  // light towers at the corners of the crowd field: warm floods pointing in
  for (const [x, z] of [
    [-42, -46],
    [42, -46],
    [-42, 18],
    [42, 18],
  ]) {
    solid.push({ x, y: 7, z, w: 0.5, h: 14, d: 0.5, c: grey(0.05) })
    solid.push({ x, y: 14.2, z, w: 3.2, h: 1, d: 0.6, c: grey(0.06) })
    for (let k = -1; k <= 1; k++) light(x + k * 0.9, 14.2, z + Math.sign(-z || 1) * 0.4, WHITE, 1.4)
    pools.push({ x: x * 0.82, z: z * 0.82, r: 13, c: tint(WARM, 0.09) })
  }

  /* --------------------------------------------------------- food court */
  // a row of food trucks along the right fence, serving hatches facing the crowd,
  // picnic tables under zig-zag festoon lights, a glowing FOOD COURT arch
  const TRUCK_X = 37
  const truckColors = [MAGENTA, LIME, VIOLET, WARM, new THREE.Color('#3cc8ff'), RED]
  const truckZ = [-26, -18.5, -11, -3.5, 4, 11.5]
  truckZ.forEach((z, i) => {
    const col = truckColors[i % truckColors.length]
    solid.push({ x: TRUCK_X, y: 1.75, z, w: 2.6, h: 2.9, d: 6.2, c: tint(col, 0.07) })
    solid.push({ x: TRUCK_X + 0.35, y: 3.35, z, w: 2.2, h: 0.3, d: 6.0, c: grey(0.05) })
    // lit serving hatch + menu board + coloured roof sign
    glowBits.push({ x: TRUCK_X - 1.32, y: 1.9, z: z + 0.4, w: 0.04, h: 1.0, d: 3.4, c: tint(WARM, 0.85) })
    glowBits.push({ x: TRUCK_X - 1.32, y: 2.75, z: z + 0.4, w: 0.04, h: 0.38, d: 3.6, c: tint(col, 1.3) })
    // awning over the hatch
    solid.push({ x: TRUCK_X - 2.0, y: 2.65, z: z + 0.4, w: 1.4, h: 0.06, d: 3.8, c: tint(col, 0.12) })
    pools.push({ x: TRUCK_X - 3.6, z: z + 0.4, r: 4.5, c: tint(WARM, 0.16) })
    // a few people waiting at each truck
    for (let k = 0; k < 3; k++) solid.push({ x: TRUCK_X - 3 - k * 0.9 + rnd(-0.3, 0.3), y: 0.85, z: z + rnd(-1.2, 1.6), w: 0.45, h: 1.7, d: 0.4, c: grey(0.03) })
  })
  // picnic tables + people sitting
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 3; c++) {
      const x = 25 + c * 3.4
      const z = -22 + r * 9 + (c % 2) * 2
      solid.push({ x, y: 0.72, z, w: 1.8, h: 0.08, d: 0.8, c: grey(0.09) })
      for (const sz of [-0.65, 0.65]) solid.push({ x, y: 0.42, z: z + sz, w: 1.8, h: 0.06, d: 0.28, c: grey(0.07) })
      if (Math.random() < 0.8) solid.push({ x: x + rnd(-0.5, 0.5), y: 0.7, z: z + 0.65, w: 0.42, h: 1.0, d: 0.35, c: grey(0.03) })
      if (Math.random() < 0.6) solid.push({ x: x + rnd(-0.5, 0.5), y: 0.7, z: z - 0.65, w: 0.42, h: 1.0, d: 0.35, c: grey(0.03) })
    }
  // festoon strings: poles down both sides of the tables, bulbs sagging between them
  const poleX = [22.5, 32.5]
  const poleZ = [-26, -17, -8, 1, 10, 17]
  for (const x of poleX) for (const z of poleZ) solid.push({ x, y: 2.4, z, w: 0.1, h: 4.8, d: 0.1, c: grey(0.06) })
  const festoon = (ax: number, az: number, bx: number, bz: number) => {
    const n = mobile ? 10 : 16
    for (let i = 1; i < n; i++) {
      const f = i / n
      light(ax + (bx - ax) * f, 4.7 - Math.sin(f * Math.PI) * 0.9, az + (bz - az) * f, BULB, 0.75)
    }
  }
  for (let i = 0; i < poleZ.length; i++) {
    festoon(poleX[0], poleZ[i], poleX[1], poleZ[i])
    if (i < poleZ.length - 1) festoon(poleX[i % 2], poleZ[i], poleX[(i + 1) % 2], poleZ[i + 1])
  }
  pools.push({ x: 27.5, z: -4, r: 14, c: tint(BULB, 0.08) })
  // entrance arch to the food court
  solid.push({ x: 21.5, y: 2.6, z: -31, w: 0.3, h: 5.2, d: 0.3, c: grey(0.06) })
  solid.push({ x: 21.5, y: 2.6, z: -23, w: 0.3, h: 5.2, d: 0.3, c: grey(0.06) })
  solid.push({ x: 21.5, y: 5.6, z: -27, w: 0.4, h: 1.2, d: 8.6, c: grey(0.03) })
  label('FOOD COURT', 7.6, '#ffd28a', 21.25, 5.6, -27, -Math.PI / 2)

  /* ----------------------------------------------------------------- bar */
  const BAR_X = -32
  solid.push({ x: BAR_X, y: 4.4, z: -16, w: 7, h: 0.3, d: 16, c: grey(0.015) }) // canopy
  for (const dz of [-7.6, 7.6]) for (const dx of [-3.3, 3.3]) solid.push({ x: BAR_X + dx, y: 2.2, z: -16 + dz, w: 0.14, h: 4.4, d: 0.14, c: grey(0.06) })
  solid.push({ x: BAR_X + 2.4, y: 0.55, z: -16, w: 0.9, h: 1.1, d: 13, c: grey(0.05) }) // counter
  glowBits.push({ x: BAR_X + 2.88, y: 0.9, z: -16, w: 0.04, h: 0.12, d: 13, c: tint(VIOLET, 1.8) })
  glowBits.push({ x: BAR_X - 2.6, y: 2.1, z: -16, w: 0.2, h: 1.6, d: 11, c: tint(WARM, 0.45) }) // back bar
  for (let i = 0; i < 14; i++) solid.push({ x: BAR_X + 3.4 + rnd(0, 1.6), y: 0.85, z: -22 + i * 0.9 + rnd(-0.2, 0.2), w: 0.45, h: 1.7, d: 0.4, c: grey(0.03) })
  label('BAR', 4.2, '#b9a6ff', BAR_X + 3.52, 3.7, -16, Math.PI / 2)
  pools.push({ x: BAR_X + 4, z: -16, r: 8, c: tint(VIOLET, 0.12) })

  /* ------------------------------------------------- merch + toilets */
  solid.push({ x: -26, y: 1.5, z: 4, w: 5, h: 3, d: 5, c: grey(0.07) })
  glowBits.push({ x: -23.48, y: 1.4, z: 4, w: 0.04, h: 1.2, d: 4, c: tint(WHITE, 0.6) })
  label('MERCH', 4, '#B9F36A', -23.45, 3.5, 4, Math.PI / 2)
  pools.push({ x: -21, z: 4, r: 5, c: tint(WHITE, 0.07) })
  for (let i = 0; i < 10; i++) {
    const z = -2 + i * 1.5
    solid.push({ x: -40, y: 1.2, z, w: 1.3, h: 2.4, d: 1.3, c: new THREE.Color(0.02, 0.035, 0.06) })
    if (i % 3 === 0) light(-39.2, 2.6, z, WHITE, 0.5)
  }
  label('WC', 2.6, '#ffffff', -39.2, 3.5, 4.8, Math.PI / 2)

  /* --------------------------------------------- production compound */
  // behind the stage: artist cabins, semi trailers, generators, work lights
  for (let i = 0; i < 4; i++) {
    const x = -24 + i * 15
    solid.push({ x, y: 1.9, z: -58, w: 2.6, h: 3.6, d: 13.5, ry: 0.06 * (i - 1.5), c: grey(0.06 + (i % 2) * 0.015) })
    solid.push({ x: x + 0.2, y: 1.6, z: -50.6, w: 2.5, h: 3.0, d: 2.4, c: grey(0.045) })
    light(x + 1.2, 3.6, -51.5, WHITE, 0.45)
  }
  for (let i = 0; i < 5; i++) {
    const x = -38 + i * 3.4
    solid.push({ x, y: 1.3, z: -48, w: 2.8, h: 2.6, d: 2.4, c: grey(0.07) })
    glowBits.push({ x, y: 1.4, z: -46.78, w: 0.7, h: 1.0, d: 0.02, c: tint(WARM, 0.5) })
  }
  solid.push({ x: 30, y: 1.2, z: -50, w: 6, h: 2.4, d: 2.4, c: new THREE.Color(0.06, 0.05, 0.02) }) // generator
  light(27.2, 2.6, -48.7, LIME, 0.6)
  pools.push({ x: 0, z: -56, r: 18, c: tint(WHITE, 0.045) })

  /* ------------------------------------------------------- Ferris wheel */
  const WHEEL = { x: -31, y: 15, z: -40, r: 12 }
  const wheelGroup = new THREE.Group()
  wheelGroup.position.set(WHEEL.x, WHEEL.y, WHEEL.z)
  wheelGroup.rotation.y = 0.55 // turned toward the audience
  root.add(wheelGroup)
  {
    // A-frame legs
    const legMat = new THREE.MeshBasicMaterial({ color: grey(0.07) })
    for (const sz of [-1.2, 1.2])
      for (const sx of [-1, 1]) {
        const leg = new THREE.Mesh(unitBox, legMat)
        const len = Math.hypot(6.5, WHEEL.y)
        leg.scale.set(0.35, len, 0.35)
        leg.position.set(sx * 3.25, -WHEEL.y / 2, sz)
        leg.rotation.z = sx * Math.atan2(6.5, WHEEL.y)
        wheelGroup.add(leg)
      }
  }
  const spokes = new THREE.Group()
  wheelGroup.add(spokes)
  const SP = 16
  {
    const pts: number[] = []
    for (let i = 0; i < SP; i++) {
      const a = (i / SP) * Math.PI * 2
      for (const z of [-0.9, 0.9]) pts.push(0, 0, z, Math.cos(a) * WHEEL.r, Math.sin(a) * WHEEL.r, z)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    spokes.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: grey(0.16) })))
  }
  // rim bulbs + gondolas are lights that turn with the wheel
  const RIM = mobile ? 48 : 72
  const rimStart = lights.length / 3
  for (let i = 0; i < RIM; i++) light(0, 0, 0, LIME, 1)
  const gondStart = lights.length / 3
  for (let i = 0; i < SP; i++) light(0, 0, 0, WARM, 1)
  light(WHEEL.x, WHEEL.y, WHEEL.z, WHITE, 1.2) // hub
  const wheelMat = new THREE.Matrix4()

  /* ------------------------------------------------------------ car park */
  // outside the left fence: asphalt, bay lines, rows of parked cars, sodium lamps,
  // an access road with cars still arriving (headlights) and leaving (tail lights)
  const LOT = { x0: -88, x1: -52, z0: -60, z1: 16 }
  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(LOT.x1 - LOT.x0, LOT.z1 - LOT.z0),
    new THREE.MeshBasicMaterial({ color: grey(0.016) }),
  )
  asphalt.rotation.x = -Math.PI / 2
  asphalt.position.set((LOT.x0 + LOT.x1) / 2, 0.012, (LOT.z0 + LOT.z1) / 2)
  root.add(asphalt)
  // roads: the access road runs past the car park from the front street, then turns west
  // well clear of the lake (it used to run straight through it)
  const roadMat = new THREE.MeshBasicMaterial({ color: grey(0.02) })
  const roadPlane = (w: number, d: number, x: number, z: number) => {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(w, d), roadMat)
    r.rotation.x = -Math.PI / 2
    r.position.set(x, 0.014, z)
    root.add(r)
  }
  roadPlane(9, 152, -96, 2) // access road, z -74 → 78
  roadPlane(240, 9, -210.5, -70) // west road, x -330 → -91.5
  roadPlane(280, 9, 0, 74) // the street in front of the plaza
  const lineBits: Inst[] = []
  for (let z = -64; z < 70; z += 6) lineBits.push({ x: -96, y: 0.03, z, w: 0.15, h: 0.02, d: 3, c: grey(0.35) })
  for (let x = -325; x < -102; x += 6) lineBits.push({ x, y: 0.03, z: -70, w: 3, h: 0.02, d: 0.15, c: grey(0.35) })
  for (let x = -90; x < 136; x += 6) lineBits.push({ x, y: 0.03, z: 74, w: 3, h: 0.02, d: 0.15, c: grey(0.35) })

  const carBody = (() => {
    const body = new THREE.BoxGeometry(1.85, 0.72, 4.3)
    body.translate(0, 0.56, 0)
    const cabin = new THREE.BoxGeometry(1.62, 0.56, 2.3)
    cabin.translate(0, 1.2, -0.2)
    return mergeGeometries([body, cabin])
  })()
  const paints = [grey(0.02), grey(0.03), grey(0.13), grey(0.2), new THREE.Color(0.14, 0.02, 0.02), new THREE.Color(0.02, 0.04, 0.1), grey(0.08)]
  type Car = { x: number; z: number; ry: number; c: THREE.Color }
  const parked: Car[] = []
  const rows = mobile ? 5 : 7
  const bay = 2.7
  for (let r = 0; r < rows; r++) {
    const x = LOT.x0 + 4 + r * 5.6
    const face = r % 2 ? 1 : -1
    for (let z = LOT.z0 + 3; z < LOT.z1 - 2; z += bay) {
      // bay lines
      lineBits.push({ x: x, y: 0.025, z: z - bay / 2, w: 4.6, h: 0.02, d: 0.1, c: grey(0.22) })
      if (Math.random() < 0.82) parked.push({ x: x + rnd(-0.15, 0.15), z: z + rnd(-0.12, 0.12), ry: Math.PI / 2 * face + rnd(-0.05, 0.05), c: pick(paints) })
    }
  }
  // sodium lamps down the aisles
  for (let r = 0; r < rows; r += 2)
    for (let z = LOT.z0 + 6; z < LOT.z1; z += 18) {
      const x = LOT.x0 + 6.8 + r * 5.6
      solid.push({ x, y: 4, z, w: 0.16, h: 8, d: 0.16, c: grey(0.06) })
      light(x, 8.1, z, SODIUM, 1.3)
      pools.push({ x, z, r: 9, c: tint(SODIUM, 0.14) })
    }
  // a lit P sign at the lot entrance
  solid.push({ x: -91, y: 2.5, z: 12, w: 0.2, h: 5, d: 0.2, c: grey(0.06) })
  label('P', 3.6, '#5ab0ff', -90.85, 5.2, 12, Math.PI / 2)

  // moving traffic: a queue arriving along the access road and the street
  // two lanes, each a polyline (x, z): in from the west, up past the car park and along
  // the front street; and the same route back out. Cars face the way they drive.
  const LANES: [number, number][][] = [
    [
      [-330, -71.8],
      [-97.8, -71.8],
      [-97.8, 72.2],
      [140, 72.2],
    ],
    [
      [140, 75.8],
      [-94.2, 75.8],
      [-94.2, -68.2],
      [-330, -68.2],
    ],
  ]
  const laneLen = LANES.map((pts) => pts.slice(1).reduce((a, q, i) => a + Math.hypot(q[0] - pts[i][0], q[1] - pts[i][1]), 0))
  type Mover = { lane: number; u: number; speed: number; c: THREE.Color }
  const MOV = mobile ? 10 : 18
  const movers: Mover[] = Array.from({ length: MOV }, (_, i) => ({
    lane: i % 2,
    u: Math.random(),
    speed: rnd(9, 14) / laneLen[i % 2], // metres per second, as a share of the route
    c: pick(paints),
  }))
  const laneAt = (m: Mover, out: { x: number; z: number; ry: number }) => {
    const pts = LANES[m.lane]
    let d = m.u * laneLen[m.lane]
    for (let i = 1; i < pts.length; i++) {
      const [ax, az] = pts[i - 1]
      const [bx, bz] = pts[i]
      const len = Math.hypot(bx - ax, bz - az)
      if (d <= len || i === pts.length - 1) {
        const f = Math.min(1, d / len)
        out.x = ax + (bx - ax) * f
        out.z = az + (bz - az) * f
        out.ry = Math.atan2(bx - ax, bz - az) // nose (+z) along the direction of travel
        return out
      }
      d -= len
    }
    return out
  }
  const carMesh = new THREE.InstancedMesh(carBody, new THREE.MeshBasicMaterial(), parked.length + MOV)
  parked.forEach((c, i) => {
    m4.compose(p.set(c.x, 0, c.z), q.setFromEuler(e.set(0, c.ry, 0)), s.set(1, 1, 1))
    carMesh.setMatrixAt(i, m4)
    carMesh.setColorAt(i, c.c)
  })
  movers.forEach((m, i) => carMesh.setColorAt(parked.length + i, m.c))
  root.add(carMesh)
  // the odd parked car with its lights on (someone just arrived)
  parked.forEach((c) => {
    if (Math.random() > 0.05) return
    for (const sx of [-0.6, 0.6]) {
      const [x, z] = local(c.x, c.z, c.ry, sx, 2.17)
      light(x, 0.7, z, WHITE, 0.9)
    }
  })
  const moverLights = lights.length / 3
  for (let i = 0; i < MOV * 4; i++) light(0, -50, 0, WHITE, 0)

  /* ---------------------------------------------------- city on the horizon */
  // low blocks far away with lit windows; only shown from the air
  const cityLights: number[] = []
  const cityCol: number[] = []
  const city: Inst[] = []
  const CITY = mobile ? 70 : 140
  for (let i = 0; i < CITY; i++) {
    const a = rnd(-1.25, 1.25) // a wide arc behind the stage
    const d = rnd(230, 330)
    const x = Math.sin(a) * d
    const z = -40 - Math.cos(a) * d
    const w = rnd(8, 22)
    const h = rnd(6, i % 9 === 0 ? 70 : 32)
    city.push({ x, y: h / 2, z, w, h, d: rnd(8, 20), ry: -a, c: grey(0.012) })
    const n = Math.floor(h / 4)
    for (let k = 0; k < n; k++) {
      if (Math.random() < 0.55) continue
      const c = Math.random() < 0.8 ? WARM : WHITE
      const k2 = rnd(0.5, 1.1)
      cityLights.push(x + rnd(-w / 2, w / 2) * Math.cos(a), rnd(2, h), z + rnd(-w / 2, w / 2) * Math.sin(a))
      cityCol.push(c.r * k2, c.g * k2, c.b * k2)
    }
    if (h > 50) {
      cityLights.push(x, h + 1, z)
      cityCol.push(RED.r, RED.g * 0.4, RED.b * 0.4) // aircraft warning light
    }
  }
  const cityMesh = boxes(city)
  ;(cityMesh.material as THREE.MeshBasicMaterial).fog = false
  cityMesh.layers.enable(REFLECT_LAYER)
  const cityGeo = new THREE.BufferGeometry()
  cityGeo.setAttribute('position', new THREE.Float32BufferAttribute(cityLights, 3))
  cityGeo.setAttribute('color', new THREE.Float32BufferAttribute(cityCol, 3))
  const cityMat = new THREE.PointsMaterial({
    size: 3.4,
    map: halo,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  })
  const cityPts = new THREE.Points(cityGeo, cityMat)
  cityPts.layers.enable(REFLECT_LAYER)
  root.add(cityPts)

  /* ---------------------------------------------------------------- lake */
  // behind the venue: a real mirror (low-res reflection render, only while the drone is
  // up) so the fireworks, the wheel and the city double in the water. Wobbly shoreline and
  // ripples are done in the shader; the reflection is distorted into soft vertical streaks.
  const LAKE = { x: 0, z: -132, rx: 150, rz: 58 }
  const lake = new Reflector(new THREE.PlaneGeometry(LAKE.rx * 2.2, LAKE.rz * 2.2), {
    textureWidth: mobile ? 512 : 768,
    textureHeight: mobile ? 256 : 384,
    clipBias: 0.003,
    multisample: 0,
    shader: {
      name: 'Lake',
      uniforms: {
        color: { value: null },
        tDiffuse: { value: null },
        textureMatrix: { value: null },
        uTime: { value: 0 },
        uFogCol: { value: new THREE.Color() },
        uFogD: { value: 0 },
        uShape: { value: new THREE.Vector4(LAKE.x, LAKE.z, LAKE.rx, LAKE.rz) },
        uB: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) },
        uBC: { value: Array.from({ length: 8 }, () => new THREE.Color()) },
      },
      vertexShader: /* glsl */ `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; varying float vDepth;
        void main(){
          vUv = textureMatrix * vec4(position, 1.0);
          vW = (modelMatrix * vec4(position, 1.0)).xyz;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `uniform vec3 color; uniform sampler2D tDiffuse; uniform float uTime;
        uniform vec3 uFogCol; uniform float uFogD; uniform vec4 uShape;
        uniform vec4 uB[8]; uniform vec3 uBC[8];
        varying vec4 vUv; varying vec3 vW; varying float vDepth;
        void main(){
          vec2 q = (vW.xz - uShape.xy) / uShape.zw;
          float a = atan(q.y, q.x);
          float r = 1.0 + 0.08 * sin(3.0 * a + 0.6) + 0.05 * sin(7.0 * a + 2.1) + 0.02 * sin(13.0 * a);
          float d = length(q) / r;
          if (d > 1.0) discard;
          float shore = smoothstep(1.0, 0.94, d);
          vec2 rip = vec2(
            sin(vW.x * 0.31 + uTime * 0.7) + sin(vW.z * 1.3 - uTime * 1.2 + vW.x * 0.2),
            cos(vW.z * 0.8 + uTime * 0.9) + sin(vW.x * 0.9 - uTime * 0.5 + vW.z * 0.4));
          vec4 uv = vUv;
          uv.xy += vec2(rip.x * 0.0015, rip.y * 0.011) * uv.w;
          vec3 refl = texture2DProj(tDiffuse, uv).rgb;
          vec3 c = vec3(0.004, 0.007, 0.014) + refl * color;
          // fireworks overhead: each burst throws a long, broken, shimmering streak of
          // its colour across the water toward you
          for (int i = 0; i < 8; i++) {
            float k = uB[i].z;
            if (k <= 0.001) continue;
            vec2 d = vW.xz - uB[i].xy;
            vec2 toCam = normalize(cameraPosition.xz - uB[i].xy);
            float along = dot(d, toCam);
            float perp = length(d - along * toCam);
            float h = uB[i].w;
            float w = 0.9 + h * 0.03;
            float streak = exp(-perp * perp / (w * w)) * smoothstep(-8.0, 2.0, along) * exp(-max(along, 0.0) / (h * 1.4));
            float shimmer = 0.45 + 0.55 * sin(along * 1.6 - uTime * 3.2 + perp * 0.7 + float(i)) * sin(along * 0.37 + uTime * 1.3);
            c += uBC[i] * k * streak * pow(max(shimmer, 0.0), 2.0) * 0.8;
          }
          c = mix(uFogCol, c, exp(-uFogD * uFogD * vDepth * vDepth));
          gl_FragColor = vec4(c, shore);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    },
  })
  lake.rotation.x = -Math.PI / 2
  lake.position.set(LAKE.x, 0.2, LAKE.z)
  const lakeMat = lake.material as THREE.ShaderMaterial
  lakeMat.transparent = true
  // a strong mirror: at this grazing angle water reflects most of the night sky and lights
  lakeMat.uniforms.color.value.setScalar(2.6)
  lake.visible = false
  root.add(lake)
  // the reflection pass draws only what can actually land in the water from up here
  // (sky, city, shore lights, fireworks): a fraction of the full scene's cost
  const lakeBefore = lake.onBeforeRender
  lake.onBeforeRender = function (renderer, sc, cam, ...rest) {
    lake.getReflectionCamera(cam).layers.set(REFLECT_LAYER)
    lakeBefore.call(this, renderer, sc, cam, ...rest)
  }
  // lamps around the shore: their light streaks across the water
  {
    const n = mobile ? 30 : 52
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd(-0.03, 0.03)
      const r = (1 + 0.08 * Math.sin(3 * a + 0.6) + 0.05 * Math.sin(7 * a + 2.1) + 0.02 * Math.sin(13 * a)) * 1.035
      const x = LAKE.x + Math.cos(a) * LAKE.rx * r
      const z = LAKE.z + Math.sin(a) * LAKE.rz * r
      if (z > -70) continue // the near shore sits behind the fence
      solid.push({ x, y: 2, z, w: 0.14, h: 4, d: 0.14, c: grey(0.05) })
      light(x, 4.1, z, i % 7 === 0 ? WHITE : WARM, 1.6)
    }
  }

  /* -------------------------------------------------- assemble the meshes */
  boxes(solid)
  boxes(glowBits, true)
  boxes(lineBits)

  // ground pools: additive flat decals
  {
    const geo = new THREE.PlaneGeometry(1, 1)
    geo.rotateX(-Math.PI / 2)
    const mesh = new THREE.InstancedMesh(
      geo,
      new THREE.MeshBasicMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
      pools.length,
    )
    pools.forEach((pl, i) => {
      m4.compose(p.set(pl.x, 0.04, pl.z), q.identity(), s.set(pl.r * 2, 1, pl.r * 2))
      mesh.setMatrixAt(i, m4)
      mesh.setColorAt(i, pl.c)
    })
    mesh.renderOrder = -1
    root.add(mesh)
  }

  const lightPos = new Float32Array(lights)
  const lightBase = new Float32Array(lightCol)
  const lightC = new Float32Array(lightCol)
  const lightGeo = new THREE.BufferGeometry()
  lightGeo.setAttribute('position', new THREE.BufferAttribute(lightPos, 3))
  lightGeo.setAttribute('color', new THREE.BufferAttribute(lightC, 3))
  const lightPts = new THREE.Points(
    lightGeo,
    new THREE.PointsMaterial({
      size: mobile ? 0.9 : 0.7,
      map: halo,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    }),
  )
  lightPts.frustumCulled = false
  lightPts.layers.enable(REFLECT_LAYER)
  root.add(lightPts)

  /* -------------------------------------------------------------- update */
  const tmp = new THREE.Vector3()
  const lane = { x: 0, z: 0, ry: 0 }
  const RIM_COLS = [LIME, VIOLET, WHITE, MAGENTA]
  let wheelA = 0
  /**
   * @param aerial 0 on the ground → 1 high in the drone: drives the horizon city and
   *               (it's hidden from the ground, where the stage would cut it off)
   */
  const update = (t: number, dt: number, aerial: number, bursts: FireworkLight[] = [], clock = 0) => {
    cityPts.visible = cityMesh.visible = aerial > 0.01
    cityMat.color.setScalar(Math.min(1, aerial * 1.6))
    // the mirror costs a second render: only while you can see it
    lake.visible = aerial > 0.02
    if (lake.visible) {
      const fog = scene.fog as THREE.FogExp2
      lakeMat.uniforms.uTime.value = t
      lakeMat.uniforms.uFogCol.value.copy(fog.color)
      lakeMat.uniforms.uFogD.value = fog.density
      const ub = lakeMat.uniforms.uB.value as THREE.Vector4[]
      const ubc = lakeMat.uniforms.uBC.value as THREE.Color[]
      for (let i = 0; i < 8; i++) {
        const b = bursts[i]
        const age = b ? clock - b.t : 99
        // bright flash that fades over a couple of seconds
        const k = age >= 0 && age < 3.5 ? Math.exp(-age * 1.3) * Math.min(1, age * 8 + 0.2) : 0
        ub[i].set(b?.x ?? 0, b?.z ?? 0, k, Math.max(8, b?.y ?? 20))
        if (b) ubc[i].copy(b.c)
      }
    }

    // Ferris wheel: turns slowly, a colour chase runs around the rim
    wheelA += dt * 0.09
    wheelMat.makeRotationY(wheelGroup.rotation.y)
    spokes.rotation.z = wheelA
    const chase = Math.floor(t * 4)
    for (let i = 0; i < RIM; i++) {
      const a = wheelA + (i / RIM) * Math.PI * 2
      tmp.set(Math.cos(a) * WHEEL.r, Math.sin(a) * WHEEL.r, 0).applyMatrix4(wheelMat)
      const o = (rimStart + i) * 3
      lightPos[o] = WHEEL.x + tmp.x
      lightPos[o + 1] = WHEEL.y + tmp.y
      lightPos[o + 2] = WHEEL.z + tmp.z
      const c = RIM_COLS[(Math.floor(i / 6) + chase) % RIM_COLS.length]
      lightC[o] = c.r * 1.1
      lightC[o + 1] = c.g * 1.1
      lightC[o + 2] = c.b * 1.1
    }
    for (let i = 0; i < SP; i++) {
      const a = wheelA + (i / SP) * Math.PI * 2
      // gondolas hang below the rim
      tmp.set(Math.cos(a) * WHEEL.r, Math.sin(a) * WHEEL.r - 0.9, 0).applyMatrix4(wheelMat)
      const o = (gondStart + i) * 3
      lightPos[o] = WHEEL.x + tmp.x
      lightPos[o + 1] = WHEEL.y + tmp.y
      lightPos[o + 2] = WHEEL.z + tmp.z
    }

    // traffic
    movers.forEach((m, i) => {
      m.u += m.speed * dt
      if (m.u > 1) m.u -= 1
      laneAt(m, lane)
      m4.compose(p.set(lane.x, 0, lane.z), q.setFromEuler(e.set(0, lane.ry, 0)), s.set(1, 1, 1))
      carMesh.setMatrixAt(parked.length + i, m4)
      // headlights at the front (+z local is the car's nose), tail lights behind
      ;[
        [-0.6, 2.18, WHITE, 1.3],
        [0.6, 2.18, WHITE, 1.3],
        [-0.65, -2.18, RED, 0.9],
        [0.65, -2.18, RED, 0.9],
      ].forEach(([lx, lz, c, k], j) => {
        const [x, z] = local(lane.x, lane.z, lane.ry, lx as number, lz as number)
        const o = (moverLights + i * 4 + j) * 3
        lightPos[o] = x
        lightPos[o + 1] = 0.7
        lightPos[o + 2] = z
        lightC[o] = (c as THREE.Color).r * (k as number)
        lightC[o + 1] = (c as THREE.Color).g * (k as number)
        lightC[o + 2] = (c as THREE.Color).b * (k as number)
      })
    })
    carMesh.instanceMatrix.needsUpdate = true

    // festoon + lamps: a gentle shimmer so the grounds feel alive
    for (let i = 0; i < rimStart; i++) {
      const k = 0.88 + 0.12 * Math.sin(t * 2.1 + i * 1.7)
      const o = i * 3
      lightC[o] = lightBase[o] * k
      lightC[o + 1] = lightBase[o + 1] * k
      lightC[o + 2] = lightBase[o + 2] * k
    }
    lightGeo.attributes.position.needsUpdate = true
    lightGeo.attributes.color.needsUpdate = true
  }

  return { update, dispose: () => lake.dispose() }
}
