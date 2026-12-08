/**
 * The festival grounds around the arena, seen mostly from the closing drone shot:
 * a car park with cars still arriving, a food court under festoon lights, a bar tent,
 * merch, toilets, production trucks behind the stage, floodlight towers, a Ferris wheel,
 * a lake and a city glowing on the horizon.
 *
 * Built cheaply: instanced meshes with their shading baked into vertex colours (moonlit
 * tops, darker sides, near-black undersides), so every shape has form without a single
 * real light; soft additive cones for the floodlight beams; ONE points cloud for every
 * small bulb; and a shader that paints lit windows on the city. Only the moving parts
 * (cars, the wheel, twinkle) are updated per frame.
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
const CYAN = new THREE.Color('#3cc8ff')
const WHITE = new THREE.Color('#ffffff')
const COOL = new THREE.Color('#dfe9ff')
const RED = new THREE.Color('#ff2a1f')

/** moonlight comes from high up, a little to the side */
const MOON = new THREE.Vector3(0.35, 0.85, 0.4).normalize()
/**
 * Bake simple lighting into a geometry's vertex colours: faces toward the moon are lit
 * (a little cool), faces away fall off, undersides go almost black. `tint` can colour
 * individual faces by their normal (glass, roofs...).
 */
function shadeGeo(g: THREE.BufferGeometry, tint?: (n: THREE.Vector3) => [number, number, number]) {
  const nAttr = g.attributes.normal
  const col = new Float32Array(nAttr.count * 3)
  const n = new THREE.Vector3()
  for (let i = 0; i < nAttr.count; i++) {
    n.fromBufferAttribute(nAttr, i)
    const d = Math.max(0, n.dot(MOON))
    let k = 0.34 + 0.66 * d
    if (n.y < -0.5) k = 0.16
    const up = Math.max(0, n.y)
    const [tr, tg, tb] = tint ? tint(n) : [1, 1, 1]
    col[i * 3] = k * (0.94 - 0.06 * up) * tr
    col[i * 3 + 1] = k * 0.97 * tg
    col[i * 3 + 2] = k * (1 + 0.14 * up) * tb
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  return g
}

export function buildGrounds(scene: THREE.Scene, { mobile, halo, textures }: Opts) {
  const root = new THREE.Group()
  scene.add(root)

  /* ------------------------------------------------------------- helpers */
  type Inst = { x: number; y: number; z: number; w: number; h: number; d: number; ry?: number; c: THREE.Color }
  const unitBox = new THREE.BoxGeometry(1, 1, 1)
  const shadedBox = shadeGeo(new THREE.BoxGeometry(1, 1, 1))
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const e = new THREE.Euler()
  const p = new THREE.Vector3()
  const s = new THREE.Vector3()
  const place = (mesh: THREE.InstancedMesh, list: Inst[]) => {
    list.forEach((b, i) => {
      m4.compose(p.set(b.x, b.y, b.z), q.setFromEuler(e.set(0, b.ry ?? 0, 0)), s.set(b.w, b.h, b.d))
      mesh.setMatrixAt(i, m4)
      mesh.setColorAt(i, b.c)
    })
    mesh.count = list.length
    return mesh
  }
  /** one instanced mesh for a list of boxes: shaded solids, or flat self-lit panels */
  const boxes = (list: Inst[], glowing = false, geo?: THREE.BufferGeometry, mat?: THREE.Material) => {
    const mesh = new THREE.InstancedMesh(
      geo ?? (glowing ? unitBox : shadedBox),
      mat ?? new THREE.MeshBasicMaterial({ toneMapped: !glowing, vertexColors: !glowing }),
      Math.max(1, list.length),
    )
    place(mesh, list)
    root.add(mesh)
    return mesh
  }
  const grey = (v: number) => new THREE.Color(v, v, v)
  const rgb = (r: number, g: number, b: number) => new THREE.Color(r, g, b)
  const tint = (c: THREE.Color, k: number) => c.clone().multiplyScalar(k)
  /** a point on a box rotated by ry around its centre */
  const local = (cx: number, cz: number, ry: number, lx: number, lz: number) => {
    const c = Math.cos(ry)
    const sn = Math.sin(ry)
    return [cx + lx * c + lz * sn, cz - lx * sn + lz * c] as const
  }

  // every small light lives in one points cloud
  const lights: number[] = []
  const lightCol: number[] = []
  const light = (x: number, y: number, z: number, c: THREE.Color, k = 1) => {
    lights.push(x, y, z)
    lightCol.push(c.r * k, c.g * k, c.b * k)
    return lights.length / 3 - 1
  }
  // flat glowing pools on the ground under lamps (additive decals)
  const pools: { x: number; z: number; r: number; c: THREE.Color }[] = []
  // soft light cones from floodlights and lamps
  const beams: { from: THREE.Vector3; to: THREE.Vector3; r: number; c: THREE.Color }[] = []
  const beam = (fx: number, fy: number, fz: number, tx: number, ty: number, tz: number, r: number, c: THREE.Color) =>
    beams.push({ from: new THREE.Vector3(fx, fy, fz), to: new THREE.Vector3(tx, ty, tz), r, c })

  const label = (text: string, w: number, color: string, x: number, y: number, z: number, ry = 0) => {
    const c = document.createElement('canvas')
    c.width = 512
    c.height = 128
    const g = c.getContext('2d')!
    g.fillStyle = color
    g.font = "800 84px 'Manrope', 'Inter', Arial, sans-serif"
    g.textAlign = 'center'
    g.textBaseline = 'middle'
    g.shadowColor = color
    g.shadowBlur = 18
    g.fillText(text, 256, 68)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 4
    textures.push(t)
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, w / 4),
      new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, toneMapped: false, color: grey(1.1), side: THREE.DoubleSide }),
    )
    m.position.set(x, y, z)
    m.rotation.y = ry
    root.add(m)
    return m
  }

  const solid: Inst[] = [] // shaded structures
  const glowBits: Inst[] = [] // lit panels (hatches, strips, screens)
  const roofs: Inst[] = [] // peaked tent roofs (square pyramids, y = eave height)

  /** a person: body + head, standing or sitting */
  const CLOTHES = [grey(0.05), rgb(0.03, 0.035, 0.07), rgb(0.08, 0.025, 0.03), rgb(0.04, 0.055, 0.035), grey(0.12), rgb(0.1, 0.08, 0.05)]
  const person = (x: number, z: number, sit = false) => {
    const h = rnd(1.62, 1.86)
    const y0 = sit ? 0.45 : 0
    const bh = sit ? 0.78 : h - 0.26
    solid.push({ x, y: y0 + bh / 2, z, w: 0.46, h: bh, d: 0.3, ry: rnd(-0.6, 0.6), c: pick(CLOTHES) })
    solid.push({ x, y: y0 + bh + 0.13, z, w: 0.22, h: 0.25, d: 0.22, c: rgb(0.07, 0.055, 0.045) })
  }

  /* -------------------------------------------------- perimeter + towers */
  // fence around the arena field (dark scrim with a lime pinstripe), broken at the gate
  const FX = 46
  /** the opening in the east fence for the HQ's red carpet */
  const HQ_GATE = { z: 2, half: 2.3 }
  const FZ0 = -66
  const FZ1 = 22
  {
    const c = document.createElement('canvas')
    c.width = 128
    c.height = 64
    const g = c.getContext('2d')!
    g.fillStyle = 'rgba(14,16,20,0.92)'
    g.fillRect(0, 6, 128, 56)
    g.fillStyle = 'rgba(185,243,106,0.9)'
    g.fillRect(0, 6, 128, 3)
    g.fillStyle = 'rgba(40,44,52,1)'
    g.fillRect(0, 0, 3, 64)
    g.fillRect(0, 0, 128, 2)
    const tex = new THREE.CanvasTexture(c)
    tex.wrapS = THREE.RepeatWrapping
    tex.colorSpace = THREE.SRGBColorSpace
    tex.anisotropy = 4
    textures.push(tex)
    const segs: THREE.BufferGeometry[] = []
    const seg = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0)
      const g2 = new THREE.PlaneGeometry(len, 2.2)
      const uv = g2.attributes.uv
      for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * (len / 3.5))
      g2.rotateY(-Math.atan2(z1 - z0, x1 - x0))
      g2.translate((x0 + x1) / 2, 1.1, (z0 + z1) / 2)
      segs.push(g2)
    }
    seg(-FX, FZ0, -FX, FZ1)
    // the east side opens where the HQ's red carpet runs out through it (the HQ stands at
    // x 62, centred on z 2, its carpet 2.8 m wide): a gate a little wider than the carpet
    seg(FX, FZ0, FX, HQ_GATE.z - HQ_GATE.half)
    seg(FX, HQ_GATE.z + HQ_GATE.half, FX, FZ1)
    seg(-FX, FZ0, FX, FZ0)
    seg(-FX, FZ1, -5.05, FZ1)
    seg(5.05, FZ1, FX, FZ1)
    const fence = new THREE.Mesh(
      mergeGeometries(segs),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, side: THREE.DoubleSide, color: grey(0.55) }),
    )
    root.add(fence)
    // the gateposts either side of the carpet's opening, a lime cap on each
    const postMat = new THREE.MeshBasicMaterial({ color: rgb(0.06, 0.065, 0.08) })
    const capMat = new THREE.MeshBasicMaterial({ color: '#b9f36a' })
    for (const sz of [-1, 1]) {
      const z = HQ_GATE.z + sz * HQ_GATE.half
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.5, 0.28), postMat)
      post.position.set(FX, 1.25, z)
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.06, 0.32), capMat)
      cap.position.set(FX, 2.53, z)
      root.add(post, cap)
    }
  }
  // floodlight towers at the corners of the crowd field: lattice masts, a bank of lamps
  // aimed in, and a soft cone of light down onto the grass
  const lattice: number[] = []
  const mast = (x: number, z: number, hgt: number, wid: number) => {
    const hw = wid / 2
    const cs: [number, number][] = [
      [-hw, -hw],
      [hw, -hw],
      [hw, hw],
      [-hw, hw],
    ]
    for (const [a, b] of cs) lattice.push(x + a, 0, z + b, x + a * 0.6, hgt, z + b * 0.6)
    const step = 1.4
    for (let y = 0, k = 0; y < hgt - step; y += step, k++) {
      const t0 = 1 - (y / hgt) * 0.4
      const t1 = 1 - ((y + step) / hgt) * 0.4
      for (let i = 0; i < 4; i++) {
        const [a0, b0] = cs[i]
        const [a1, b1] = cs[(i + 1) % 4]
        if (k % 2) lattice.push(x + a0 * t0, y, z + b0 * t0, x + a1 * t1, y + step, z + b1 * t1)
        else lattice.push(x + a1 * t0, y, z + b1 * t0, x + a0 * t1, y + step, z + b0 * t1)
      }
    }
  }
  for (const [x, z] of [
    [-42, -46],
    [42, -46],
    [-42, 18],
    [42, 18],
  ]) {
    const H = 16
    mast(x, z, H, 1.4)
    const tx = x * 0.35
    const tz = -14 + (z + 14) * 0.25
    const ry = Math.atan2(tx - x, tz - z)
    solid.push({ x, y: H + 0.6, z, w: 4.4, h: 2.2, d: 0.35, ry, c: grey(0.09) })
    for (let r = 0; r < 2; r++)
      for (let k = 0; k < 4; k++) {
        const [lx, lz] = local(x, z, ry, -1.5 + k, 0.2)
        glowBits.push({ x: lx, y: H + 0.1 + r * 1.0, z: lz, w: 0.72, h: 0.72, d: 0.05, ry, c: tint(COOL, 1.6) })
      }
    beam(x, H + 0.6, z, tx, 0, tz, 13, tint(COOL, 0.05))
    pools.push({ x: tx, z: tz, r: 15, c: tint(COOL, 0.06) })
  }

  /* --------------------------------------------------------- food court */
  // a row of food trucks along the right fence, serving hatches facing the crowd,
  // picnic tables under zig-zag festoon lights, a glowing FOOD COURT arch
  const TRUCK_X = 37
  const truckColors = [MAGENTA, LIME, VIOLET, WARM, CYAN, RED]
  const truckZ = [-26, -18.5, -11, -3.5, 4, 11.5]
  truckZ.forEach((z, i) => {
    const col = truckColors[i % truckColors.length]
    const paint = col.clone().lerp(WHITE, 0.25).multiplyScalar(0.2)
    // box body + cab, windscreen, wheels
    solid.push({ x: TRUCK_X, y: 1.95, z: z - 0.7, w: 2.6, h: 2.8, d: 4.6, c: paint })
    solid.push({ x: TRUCK_X, y: 1.45, z: z + 2.4, w: 2.3, h: 1.9, d: 1.5, c: paint })
    solid.push({ x: TRUCK_X, y: 1.95, z: z + 3.16, w: 2.0, h: 0.7, d: 0.04, c: rgb(0.02, 0.03, 0.045) })
    for (const az of [-2.2, 2.4]) solid.push({ x: TRUCK_X, y: 0.38, z: z + az, w: 2.7, h: 0.75, d: 0.75, c: grey(0.03) })
    // lit serving hatch, counter shelf, striped awning, glowing roof sign
    glowBits.push({ x: TRUCK_X - 1.31, y: 2.0, z: z - 0.7, w: 0.04, h: 1.0, d: 3.0, c: tint(WARM, 0.95) })
    solid.push({ x: TRUCK_X - 1.55, y: 1.42, z: z - 0.7, w: 0.5, h: 0.07, d: 3.1, c: grey(0.2) })
    for (let k = 0; k < 6; k++)
      solid.push({ x: TRUCK_X - 1.95, y: 2.72 - 0.0, z: z - 2.4 + k * 0.57 + 0.28, w: 1.3, h: 0.05, d: 0.57, ry: 0, c: k % 2 ? grey(0.2) : tint(col, 0.35) })
    solid.push({ x: TRUCK_X, y: 3.62, z: z - 0.7, w: 0.2, h: 0.75, d: 3.4, c: grey(0.05) })
    glowBits.push({ x: TRUCK_X - 0.12, y: 3.62, z: z - 0.7, w: 0.04, h: 0.6, d: 3.2, c: tint(col, 1.5) })
    glowBits.push({ x: TRUCK_X + 0.12, y: 3.62, z: z - 0.7, w: 0.04, h: 0.6, d: 3.2, c: tint(col, 1.5) })
    for (let k = 0; k < 6; k++) light(TRUCK_X - 2.6, 2.68, z - 2.3 + k * 0.6, BULB, 0.7)
    pools.push({ x: TRUCK_X - 3.6, z: z - 0.4, r: 5, c: tint(WARM, 0.2) })
    // a few people waiting at each truck
    const n = 2 + Math.floor(Math.random() * 3)
    for (let k = 0; k < n; k++) person(TRUCK_X - 3.1 - k * 0.85 + rnd(-0.2, 0.2), z - 0.7 + rnd(-1.1, 1.1))
  })
  // picnic tables (wood) with people sitting
  const WOOD = rgb(0.13, 0.085, 0.05)
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 3; c++) {
      const x = 25 + c * 3.4
      const z = -22 + r * 9 + (c % 2) * 2
      solid.push({ x, y: 0.74, z, w: 1.9, h: 0.07, d: 0.85, c: WOOD })
      for (const sz of [-0.65, 0.65]) solid.push({ x, y: 0.43, z: z + sz, w: 1.9, h: 0.06, d: 0.3, c: WOOD })
      for (const lx of [-0.75, 0.75]) solid.push({ x: x + lx, y: 0.36, z, w: 0.08, h: 0.72, d: 1.5, c: tint(WOOD, 0.7) })
      for (const sz of [-0.65, 0.65]) for (const lx of [-0.45, 0.45]) if (Math.random() < 0.55) person(x + lx + rnd(-0.1, 0.1), z + sz, true)
    }
  // festoon strings: poles down both sides of the tables, bulbs sagging between them
  const poleX = [22.5, 32.5]
  const poleZ = [-26, -17, -8, 1, 10, 17]
  for (const x of poleX) for (const z of poleZ) solid.push({ x, y: 2.4, z, w: 0.12, h: 4.8, d: 0.12, c: grey(0.1) })
  const festoon = (ax: number, az: number, bx: number, bz: number) => {
    const n = mobile ? 10 : 18
    for (let i = 1; i < n; i++) {
      const f = i / n
      light(ax + (bx - ax) * f, 4.7 - Math.sin(f * Math.PI) * 0.9, az + (bz - az) * f, BULB, 0.8)
    }
  }
  for (let i = 0; i < poleZ.length; i++) {
    festoon(poleX[0], poleZ[i], poleX[1], poleZ[i])
    if (i < poleZ.length - 1) festoon(poleX[i % 2], poleZ[i], poleX[(i + 1) % 2], poleZ[i + 1])
  }
  pools.push({ x: 27.5, z: -4, r: 15, c: tint(BULB, 0.1) })
  // entrance arch to the food court
  solid.push({ x: 21.5, y: 2.6, z: -31, w: 0.35, h: 5.2, d: 0.35, c: grey(0.1) })
  solid.push({ x: 21.5, y: 2.6, z: -23, w: 0.35, h: 5.2, d: 0.35, c: grey(0.1) })
  solid.push({ x: 21.55, y: 5.6, z: -27, w: 0.4, h: 1.3, d: 8.6, c: grey(0.04) })
  for (let k = 0; k <= 14; k++) light(21.2, 6.3, -30.8 + k * 0.54, BULB, 0.9)
  label('FOOD COURT', 7.6, '#ffd28a', 21.3, 5.6, -27, -Math.PI / 2)

  /* ----------------------------------------------------------------- bar */
  // a three-peak stretch canopy: glowing from the light under it
  const BAR_X = -32
  for (let k = 0; k < 3; k++) roofs.push({ x: BAR_X, y: 4.3, z: -16 - 5.33 + k * 5.33, w: 7.2, h: 2.1, d: 5.33, c: rgb(0.2, 0.17, 0.15) })
  solid.push({ x: BAR_X, y: 4.12, z: -16, w: 7.3, h: 0.36, d: 16.1, c: grey(0.12) }) // valance
  for (const dz of [-7.9, 0, 7.9]) for (const dx of [-3.5, 3.5]) solid.push({ x: BAR_X + dx, y: 2.0, z: -16 + dz, w: 0.14, h: 4.0, d: 0.14, c: grey(0.12) })
  solid.push({ x: BAR_X + 2.4, y: 0.56, z: -16, w: 0.9, h: 1.12, d: 13, c: grey(0.08) }) // counter
  solid.push({ x: BAR_X + 2.4, y: 1.15, z: -16, w: 1.1, h: 0.07, d: 13.2, c: grey(0.2) }) // counter top
  glowBits.push({ x: BAR_X + 2.88, y: 0.9, z: -16, w: 0.04, h: 0.14, d: 13, c: tint(VIOLET, 2.0) })
  glowBits.push({ x: BAR_X - 2.6, y: 2.0, z: -16, w: 0.2, h: 1.7, d: 11, c: tint(WARM, 0.5) }) // back bar
  // bottles on the back bar shelves
  for (let i = 0; i < (mobile ? 20 : 36); i++) light(BAR_X - 2.42, 1.4 + (i % 3) * 0.55, -21.2 + (i / (mobile ? 20 : 36)) * 10.4, pick([WARM, LIME, VIOLET, CYAN, WHITE]), 0.5)
  for (let i = 0; i < 14; i++) person(BAR_X + 3.5 + rnd(0, 1.6), -22 + i * 0.9 + rnd(-0.2, 0.2))
  label('BAR', 4.2, '#b9a6ff', BAR_X + 3.68, 4.12, -16, Math.PI / 2)
  pools.push({ x: BAR_X + 3, z: -16, r: 9, c: tint(VIOLET, 0.14) })
  pools.push({ x: BAR_X, z: -16, r: 7, c: tint(WARM, 0.1) })

  /* ------------------------------------------------- merch + toilets */
  // a white pagoda tent, lit from inside, rails of shirts glowing behind the counter
  roofs.push({ x: -26, y: 3, z: 4, w: 5.2, h: 2.4, d: 5.2, c: rgb(0.17, 0.16, 0.15) })
  solid.push({ x: -28.5, y: 1.5, z: 4, w: 0.08, h: 3, d: 5, c: grey(0.11) })
  for (const dz of [-2.5, 2.5]) solid.push({ x: -26, y: 1.5, z: 4 + dz, w: 5, h: 3, d: 0.08, c: grey(0.1) })
  glowBits.push({ x: -27.9, y: 1.6, z: 4, w: 0.04, h: 1.8, d: 4.4, c: tint(WHITE, 0.55) })
  for (let k = 0; k < 7; k++) glowBits.push({ x: -27.7, y: 1.8, z: 2.2 + k * 0.6, w: 0.3, h: 0.7, d: 0.35, c: tint(pick([LIME, WHITE, VIOLET, MAGENTA]), 0.6) })
  solid.push({ x: -24, y: 0.5, z: 4, w: 0.7, h: 1.0, d: 4.2, c: grey(0.14) })
  solid.push({ x: -23.5, y: 2.85, z: 4, w: 0.06, h: 0.5, d: 5.1, c: grey(0.06) })
  label('MERCH', 4, '#B9F36A', -23.45, 2.85, 4, Math.PI / 2)
  pools.push({ x: -22, z: 4, r: 5.5, c: tint(WHITE, 0.09) })
  for (let k = 0; k < 4; k++) person(-22 + rnd(-0.8, 0.8), 2 + k * 1.2)
  // portable toilets: blue cabins, white roofs, a lit strip over the row
  for (let i = 0; i < 10; i++) {
    const z = -2 + i * 1.5
    solid.push({ x: -40, y: 1.15, z, w: 1.22, h: 2.3, d: 1.22, c: rgb(0.05, 0.11, 0.26) })
    solid.push({ x: -40, y: 2.37, z, w: 1.3, h: 0.14, d: 1.3, c: grey(0.17) })
    solid.push({ x: -39.38, y: 1.1, z, w: 0.04, h: 1.9, d: 0.84, c: rgb(0.06, 0.13, 0.3) })
  }
  solid.push({ x: -38.6, y: 3.0, z: 4.75, w: 0.18, h: 0.18, d: 15.5, c: grey(0.06) })
  glowBits.push({ x: -38.6, y: 2.88, z: 4.75, w: 0.14, h: 0.05, d: 15, c: tint(COOL, 0.9) })
  for (const z of [-2.8, 12.3]) solid.push({ x: -38.6, y: 1.5, z, w: 0.1, h: 3, d: 0.1, c: grey(0.1) })
  pools.push({ x: -37, z: 4.75, r: 7, c: tint(COOL, 0.06) })
  label('WC', 2.6, '#ffffff', -38.5, 3.55, 4.8, Math.PI / 2)

  /* --------------------------------------------- production compound */
  // behind the stage: semi trailers with their tractors, artist cabins with lit windows,
  // a generator, work lights on masts
  for (let i = 0; i < 4; i++) {
    const x = -24 + i * 15
    const ry = 0.06 * (i - 1.5)
    const at = (lz: number) => local(x, -58, ry, 0, lz)
    const [tx, tz] = at(0)
    solid.push({ x: tx, y: 2.25, z: tz, w: 2.6, h: 3.4, d: 13.5, ry, c: grey(0.1) })
    for (const lz of [-5.2, -4.0]) {
      const [ax, az] = at(lz)
      solid.push({ x: ax, y: 0.5, z: az, w: 2.7, h: 1.0, d: 1.0, ry, c: grey(0.03) })
    }
    const [cx, cz] = at(7.9)
    solid.push({ x: cx, y: 1.75, z: cz, w: 2.5, h: 2.7, d: 2.4, ry, c: pick([rgb(0.2, 0.03, 0.03), rgb(0.03, 0.05, 0.14), grey(0.18), grey(0.04)]) })
    const [wx, wz] = at(9.12)
    solid.push({ x: wx, y: 2.3, z: wz, w: 2.2, h: 0.9, d: 0.04, ry, c: rgb(0.02, 0.03, 0.05) })
    const [ux, uz] = at(8.4)
    solid.push({ x: ux, y: 0.5, z: uz, w: 2.7, h: 1.0, d: 1.0, ry, c: grey(0.03) })
    light(x + 1.4, 3.4, -51.0, COOL, 0.5)
  }
  for (let i = 0; i < 5; i++) {
    const x = -38 + i * 3.4
    solid.push({ x, y: 1.35, z: -48, w: 2.8, h: 2.7, d: 2.4, c: grey(0.09) })
    solid.push({ x, y: 2.75, z: -48, w: 2.9, h: 0.1, d: 2.5, c: grey(0.1) })
    glowBits.push({ x: x - 0.55, y: 1.6, z: -46.78, w: 0.9, h: 0.75, d: 0.02, c: tint(WARM, 0.75) })
    solid.push({ x: x + 0.75, y: 1.05, z: -46.78, w: 0.8, h: 2.0, d: 0.03, c: grey(0.08) })
    solid.push({ x: x + 0.75, y: 0.15, z: -46.4, w: 1.0, h: 0.3, d: 0.6, c: grey(0.12) })
    light(x + 0.75, 2.3, -46.6, BULB, 0.4)
    pools.push({ x, z: -46, r: 2.6, c: tint(WARM, 0.12) })
  }
  solid.push({ x: 30, y: 1.25, z: -50, w: 6, h: 2.5, d: 2.4, c: rgb(0.16, 0.14, 0.05) }) // generator
  solid.push({ x: 32.4, y: 3.0, z: -50, w: 0.25, h: 1.2, d: 0.25, c: grey(0.06) })
  light(27.2, 2.6, -48.7, LIME, 0.7)
  for (const [x, z, tx, tz] of [
    [-12, -52, -6, -60],
    [14, -52, 8, -60],
  ]) {
    solid.push({ x, y: 3.5, z, w: 0.14, h: 7, d: 0.14, c: grey(0.1) })
    glowBits.push({ x, y: 7.1, z, w: 1.6, h: 0.5, d: 0.3, ry: Math.atan2(tx - x, tz - z), c: tint(COOL, 1.4) })
    beam(x, 7.1, z, tx, 0, tz, 7, tint(COOL, 0.045))
    pools.push({ x: tx, z: tz, r: 9, c: tint(COOL, 0.06) })
  }

  /* ------------------------------------------ filling the dark ground */
  // seen from the drone the open ground between the zones read as black holes: a bulb
  // line along the fence top, lit walkways, a chill-out lawn by the bar, LED pillars along
  // the back fence and a campsite of lantern-lit tents east of the arena
  {
    // bulbs along the top of the whole fence, so the grounds have an outline
    const fenceStep = mobile ? 5 : 3
    const fenceRun = (x0: number, z0: number, x1: number, z1: number) => {
      const len = Math.hypot(x1 - x0, z1 - z0)
      const n = Math.max(1, Math.round(len / fenceStep))
      for (let i = 0; i <= n; i++) light(x0 + ((x1 - x0) * i) / n, 2.45, z0 + ((z1 - z0) * i) / n, BULB, 0.42)
    }
    fenceRun(-FX, FZ0, -FX, FZ1)
    fenceRun(FX, FZ0, FX, HQ_GATE.z - HQ_GATE.half)
    fenceRun(FX, HQ_GATE.z + HQ_GATE.half, FX, FZ1)
    fenceRun(-FX, FZ0, FX, FZ0)
    fenceRun(-FX, FZ1, -5.6, FZ1)
    fenceRun(5.6, FZ1, FX, FZ1)

    // lit walkways: pale gravel strips edged with low bollards that each throw a pool
    const pathMat = new THREE.MeshBasicMaterial({ color: rgb(0.05, 0.048, 0.045) })
    const walk = (x0: number, z0: number, x1: number, z1: number, w: number, col: THREE.Color) => {
      const len = Math.hypot(x1 - x0, z1 - z0)
      const g = new THREE.Mesh(new THREE.PlaneGeometry(w, len), pathMat)
      g.rotation.set(-Math.PI / 2, 0, -Math.atan2(x1 - x0, z1 - z0))
      g.position.set((x0 + x1) / 2, 0.016, (z0 + z1) / 2)
      root.add(g)
      const ry = Math.atan2(x1 - x0, z1 - z0)
      const n = Math.max(1, Math.round(len / 5))
      for (let i = 0; i <= n; i++)
        for (const side of [-1, 1]) {
          const [bx, bz] = local(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n, ry, (side * (w + 0.5)) / 2, 0)
          solid.push({ x: bx, y: 0.35, z: bz, w: 0.16, h: 0.7, d: 0.16, c: grey(0.12) })
          glowBits.push({ x: bx, y: 0.66, z: bz, w: 0.18, h: 0.08, d: 0.18, c: tint(col, 1.3) })
          if (i % 2 === 0) pools.push({ x: bx, z: bz, r: 2.2, c: tint(col, 0.1) })
        }
    }
    // car park → west fence, along the outside of the fence, and on to the front street
    walk(-52, -6, -46.5, -6, 2.4, WARM)
    walk(-49.3, -62, -49.3, 20, 2.2, WARM)
    // outside the east fence to the campsite
    walk(46.5, -30, 54, -30, 2.4, WARM)
    walk(49.5, -64, 49.5, -8, 2.2, WARM)

    // chill-out lawn west of the bar: bell tents glowing from inside, bean bags, a ring
    // sculpture, festoon lines on poles
    const lawn = rgb(0.035, 0.05, 0.03)
    const grass = new THREE.Mesh(new THREE.CircleGeometry(1, 40), new THREE.MeshBasicMaterial({ color: lawn }))
    grass.rotation.x = -Math.PI / 2
    grass.scale.set(4.6, 13, 1)
    grass.position.set(-41.2, 0.015, -21)
    root.add(grass)
    for (const [x, z, c] of [
      [-42.5, -32, MAGENTA],
      [-42.5, -12, CYAN],
    ] as const) {
      roofs.push({ x, y: 0, z, w: 3.6, h: 3.0, d: 3.6, c: tint(c, 0.3).lerp(WARM, 0.4) })
      solid.push({ x, y: 1.55, z, w: 0.1, h: 3.1, d: 0.1, c: grey(0.1) })
      light(x, 1.4, z, WARM, 0.9)
      pools.push({ x, z, r: 4.2, c: tint(c, 0.14) })
    }
    // bean bags in loose clusters, with people lounging
    const BAGS = [LIME, MAGENTA, VIOLET, CYAN, WARM]
    for (let i = 0; i < (mobile ? 10 : 18); i++) {
      const x = rnd(-44.5, -38.5)
      const z = rnd(-28, -15)
      solid.push({ x, y: 0.22, z, w: 0.9, h: 0.44, d: 0.9, ry: rnd(0, 3), c: tint(pick(BAGS), 0.28) })
      if (Math.random() < 0.5) person(x + rnd(-0.2, 0.2), z + rnd(-0.2, 0.2), true)
    }
    // a standing neon ring, the lawn's landmark
    {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.4, 0.09, 8, 48),
        new THREE.MeshBasicMaterial({ color: tint(LIME, 1.4), toneMapped: false }),
      )
      ring.position.set(-40.5, 2.6, -21.5)
      ring.rotation.y = Math.PI / 2
      ring.layers.enable(REFLECT_LAYER)
      root.add(ring)
      solid.push({ x: -40.5, y: 0.1, z: -21.5, w: 0.8, h: 0.2, d: 1.6, c: grey(0.1) })
      pools.push({ x: -40.5, z: -21.5, r: 6, c: tint(LIME, 0.12) })
    }
    // festoons over the lawn
    const lp = [-35, -28, -21, -14, -8]
    for (const z of lp) solid.push({ x: -44.8, y: 2.2, z, w: 0.1, h: 4.4, d: 0.1, c: grey(0.1) })
    for (let i = 0; i < lp.length - 1; i++) {
      const n = mobile ? 6 : 10
      for (let k = 1; k < n; k++) {
        const f = k / n
        light(-44.8, 4.3 - Math.sin(f * Math.PI) * 0.7, lp[i] + (lp[i + 1] - lp[i]) * f, BULB, 0.7)
      }
    }

    // paper lanterns strung along the strip between the bar and the crowd
    {
      const LANT = [MAGENTA, WARM, LIME, CYAN, VIOLET, BULB]
      const zs = [-36, -30, -24, -18, -12, -6]
      for (const z of zs) solid.push({ x: -24.5, y: 2.3, z, w: 0.1, h: 4.6, d: 0.1, c: grey(0.1) })
      for (let i = 0; i < zs.length - 1; i++) {
        const n = mobile ? 4 : 6
        for (let k = 1; k < n; k++) {
          const f = k / n
          const c = LANT[(i * n + k) % LANT.length]
          light(-24.5, 4.4 - Math.sin(f * Math.PI) * 0.8, zs[i] + (zs[i + 1] - zs[i]) * f, c, 0.95)
        }
        pools.push({ x: -24.5, z: zs[i] + 3, r: 4, c: tint(LANT[i % LANT.length], 0.07) })
      }
    }
    // paper lanterns strung along the strip between the bar and the crowd
    {
      const LANT = [MAGENTA, WARM, LIME, CYAN, VIOLET, BULB]
      const zs = [-36, -30, -24, -18, -12, -6]
      for (const z of zs) solid.push({ x: -24.5, y: 2.3, z, w: 0.1, h: 4.6, d: 0.1, c: grey(0.1) })
      for (let i = 0; i < zs.length - 1; i++) {
        const n = mobile ? 4 : 6
        for (let k = 1; k < n; k++) {
          const f = k / n
          const c = LANT[(i * n + k) % LANT.length]
          light(-24.5, 4.4 - Math.sin(f * Math.PI) * 0.8, zs[i] + (zs[i + 1] - zs[i]) * f, c, 0.95)
        }
        pools.push({ x: -24.5, z: zs[i] + 3, r: 4, c: tint(LANT[i % LANT.length], 0.07) })
      }
    }
    // LED pillars along the back fence either side of the production compound: slow
    // colour, tall enough to read against the trees
    const PILL = [LIME, VIOLET, CYAN, MAGENTA]
    let pi = 0
    for (let x = -42; x <= 42; x += 7) {
      if (Math.abs(x) < 9) continue // the gap behind the stage
      const c = PILL[pi++ % PILL.length]
      const h = 4.5 + (pi % 3) * 1.2
      solid.push({ x, y: 0.2, z: -64.2, w: 0.9, h: 0.4, d: 0.9, c: grey(0.08) })
      glowBits.push({ x, y: 0.4 + h / 2, z: -64.2, w: 0.32, h, d: 0.32, c: tint(c, 1.15) })
      light(x, 0.6 + h, -64.2, c, 0.9)
      pools.push({ x, z: -63, r: 3.6, c: tint(c, 0.13) })
    }
    // the open ground right of the stage, between the trucks and the trees: a lit
    // crew lounge with picnic benches under a festoon square
    for (let i = 0; i < 3; i++) {
      const x = 36 + (i % 2) * 3.2
      const z = -60 + i * 2.6
      solid.push({ x, y: 0.74, z, w: 1.9, h: 0.07, d: 0.85, c: WOOD })
      for (const sz of [-0.65, 0.65]) solid.push({ x, y: 0.43, z: z + sz, w: 1.9, h: 0.06, d: 0.3, c: WOOD })
      if (i !== 1) person(x - 0.4, z + 0.65, true)
    }
    for (const [ax, az, bx, bz] of [
      [33.5, -62, 42.5, -62],
      [42.5, -62, 42.5, -53],
      [42.5, -53, 33.5, -53],
      [33.5, -53, 33.5, -62],
    ]) {
      solid.push({ x: ax, y: 1.9, z: az, w: 0.1, h: 3.8, d: 0.1, c: grey(0.1) })
      const n = mobile ? 6 : 10
      for (let k = 1; k < n; k++) {
        const f = k / n
        light(ax + (bx - ax) * f, 3.7 - Math.sin(f * Math.PI) * 0.6, az + (bz - az) * f, BULB, 0.65)
      }
    }
    pools.push({ x: 38, z: -57.5, r: 7, c: tint(BULB, 0.12) })

    // the campsite east of the arena: rows of small tents, a third lit by a lantern
    // inside, lanes lit by low lamps, a few people about
    const TENT = [rgb(0.1, 0.12, 0.16), rgb(0.16, 0.06, 0.05), rgb(0.05, 0.12, 0.08), rgb(0.14, 0.12, 0.06), grey(0.16)]
    const rows = mobile ? 5 : 7
    const cols = mobile ? 6 : 9
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        if (Math.random() < 0.12) continue
        const x = 54 + c * 4.1 + rnd(-0.6, 0.6)
        const z = -62 + r * 6.6 + rnd(-0.8, 0.8)
        if (z > -14) continue
        const lit = Math.random() < 0.35
        const w = rnd(2.0, 2.8)
        roofs.push({ x, y: 0, z, w, h: rnd(1.3, 1.7), d: w * 1.15, c: lit ? tint(pick([WARM, BULB, SODIUM]), 0.42) : pick(TENT) })
        if (lit) {
          light(x, 0.7, z, WARM, 0.55)
          pools.push({ x, z, r: 2.6, c: tint(WARM, 0.12) })
        }
        if (Math.random() < 0.18) person(x + rnd(1.2, 1.8), z + rnd(-1, 1))
      }
    // lane lamps between the rows
    for (let r = 0; r < rows - 1; r++)
      for (let c = 0; c < cols; c += 2) {
        const x = 54 + c * 4.1 + 2
        const z = -62 + r * 6.6 + 3.3
        if (z > -14) continue
        solid.push({ x, y: 1.1, z, w: 0.08, h: 2.2, d: 0.08, c: grey(0.12) })
        light(x, 2.25, z, BULB, 0.75)
        pools.push({ x, z, r: 3.4, c: tint(BULB, 0.08) })
      }
    // a soft glow over the whole field so it reads as a place, not a hole
    pools.push({ x: 70, z: -40, r: 26, c: tint(WARM, 0.035) })
    pools.push({ x: -41, z: -21, r: 12, c: tint(VIOLET, 0.05) })
  }

  /* ------------------------------------------------------- Ferris wheel */
  // twin steel rims, spokes and cross braces, gondolas that hang level as it turns,
  // a colour chase around the rim and light pulses running out along the spokes
  const WHEEL = { x: -31, y: 15, z: -40, r: 12 }
  const wheelTime = { value: 0 }
  const wheelGroup = new THREE.Group()
  wheelGroup.position.set(WHEEL.x, WHEEL.y, WHEEL.z)
  wheelGroup.rotation.y = 0.55 // turned toward the audience
  root.add(wheelGroup)
  const steel = new THREE.MeshBasicMaterial({ vertexColors: true, color: grey(0.2) })
  {
    // A-frame legs
    const legGeo = shadeGeo(new THREE.BoxGeometry(1, 1, 1))
    for (const sz of [-1.4, 1.4])
      for (const sx of [-1, 1]) {
        const leg = new THREE.Mesh(legGeo, steel)
        const len = Math.hypot(6.5, WHEEL.y)
        leg.scale.set(0.4, len, 0.4)
        leg.position.set(sx * 3.25, -WHEEL.y / 2, sz)
        leg.rotation.z = sx * Math.atan2(6.5, WHEEL.y)
        wheelGroup.add(leg)
      }
    // boarding platform and ticket booth
    const plat = new THREE.Mesh(legGeo, steel)
    plat.scale.set(9, 0.8, 5)
    plat.position.set(0, -WHEEL.y + 0.4, 0)
    wheelGroup.add(plat)
  }
  glowBits.push({ ...(() => { const [x, z] = local(WHEEL.x, WHEEL.z, 0.55, 0, 2.52); return { x, z } })(), y: 0.78, w: 9, h: 0.08, d: 0.04, ry: 0.55, c: tint(LIME, 1.4) })
  const spokes = new THREE.Group()
  wheelGroup.add(spokes)
  const SP = 16
  {
    const rims = mergeGeometries([
      shadeGeo(new THREE.TorusGeometry(WHEEL.r, 0.14, 5, 96).translate(0, 0, -0.9)),
      shadeGeo(new THREE.TorusGeometry(WHEEL.r, 0.14, 5, 96).translate(0, 0, 0.9)),
      shadeGeo(new THREE.TorusGeometry(WHEEL.r * 0.35, 0.1, 5, 40).translate(0, 0, -0.9)),
      shadeGeo(new THREE.TorusGeometry(WHEEL.r * 0.35, 0.1, 5, 40).translate(0, 0, 0.9)),
      shadeGeo(new THREE.CylinderGeometry(0.7, 0.7, 2.6, 16).rotateX(Math.PI / 2)),
    ])
    spokes.add(new THREE.Mesh(rims, steel))
    const pts: number[] = []
    for (let i = 0; i < SP; i++) {
      const a = (i / SP) * Math.PI * 2
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      for (const z of [-0.9, 0.9]) pts.push(0, 0, z, ca * WHEEL.r, sa * WHEEL.r, z)
      // cross brace between the rims, and a diagonal truss
      pts.push(ca * WHEEL.r, sa * WHEEL.r, -0.9, ca * WHEEL.r, sa * WHEEL.r, 0.9)
      const b = ((i + 0.5) / SP) * Math.PI * 2
      pts.push(ca * WHEEL.r, sa * WHEEL.r, -0.9, Math.cos(b) * WHEEL.r * 0.35, Math.sin(b) * WHEEL.r * 0.35, -0.9)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    spokes.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: grey(0.26) })))
  }
  // LED dress, after a classic fairground wheel at night: a warm amber neon rim, red-pink
  // spokes out to the rim, two interlocking zigzag stars (green and magenta), a violet inner
  // ring and a golden sunburst round the hub. Colours stay put; each layer only breathes
  // slowly and soft pulses run out along the spokes, so nothing strobes. Cores stay under
  // the bloom threshold and every strip is soft-edged, so thin lines don't shimmer.
  const LED_AMBER = new THREE.Color('#ffa938')
  const LED_GOLD = new THREE.Color('#ffd36a')
  const LED_RED = new THREE.Color('#ff3358')
  const LED_GREEN = new THREE.Color('#2bff7e')
  const LED_MAGENTA = new THREE.Color('#ff38c8')
  const LED_VIOLET = new THREE.Color('#9a4dff')
  const fogDepth = /* glsl */ `
    float ledFog(float depth) {
      #ifdef USE_FOG
        return exp(-fogDensity * fogDensity * depth * depth);
      #else
        return 1.0;
      #endif
    }`
  // neon tubes: the rims (amber) and the hub ring (gold)
  const tubeMat = (c: THREE.Color, phase: number) =>
    new THREE.ShaderMaterial({
      fog: true,
      toneMapped: false,
      uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uColor: { value: c }, uTime: wheelTime, uPhase: { value: phase } },
      vertexShader: /* glsl */ `varying float vDepth;
        void main() {
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          vDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `#include <fog_pars_fragment>
        ${fogDepth}
        uniform vec3 uColor; uniform float uTime; uniform float uPhase; varying float vDepth;
        void main() {
          vec3 c = uColor * (0.86 + 0.08 * sin(uTime * 0.7 + uPhase));
          #ifdef USE_FOG
            c = mix(fogColor, c, ledFog(vDepth));
          #endif
          gl_FragColor = vec4(c, 1.0);
          #include <colorspace_fragment>
        }`,
    })
  const HUB_R = WHEEL.r * 0.27
  spokes.add(
    new THREE.Mesh(
      mergeGeometries([
        new THREE.TorusGeometry(WHEEL.r, 0.17, 8, 240).translate(0, 0, -0.9),
        new THREE.TorusGeometry(WHEEL.r, 0.17, 8, 240).translate(0, 0, 0.9),
      ]),
      tubeMat(LED_AMBER, 0),
    ),
    new THREE.Mesh(
      mergeGeometries([
        new THREE.TorusGeometry(HUB_R, 0.12, 8, 96).translate(0, 0, -0.95),
        new THREE.TorusGeometry(HUB_R, 0.12, 8, 96).translate(0, 0, 0.95),
      ]),
      tubeMat(LED_GOLD, 2),
    ),
  )
  // LED strips, all one soft additive mesh. Per vertex: `aCol` its colour, `aU` the distance
  // from the strip's centre line as a fraction of its half-width, `aAlong` 0 → 1 from its
  // inner end to its outer end, `aLayer` which pattern it belongs to (each breathes on its
  // own beat), `aKind` 0 strip, 1 spoke (with pulses running out), 2 halo
  const glowMat = new THREE.ShaderMaterial({
    fog: true,
    toneMapped: false,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), uTime: wheelTime },
    vertexShader: /* glsl */ `attribute vec3 aCol; attribute float aU; attribute float aAlong; attribute float aLayer; attribute float aKind;
      varying vec3 vCol; varying float vU; varying float vAlong; varying float vLayer; varying float vKind; varying float vDepth;
      void main() {
        vCol = aCol; vU = aU; vAlong = aAlong; vLayer = aLayer; vKind = aKind;
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vDepth = -mv.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `#include <fog_pars_fragment>
      ${fogDepth}
      uniform float uTime;
      varying vec3 vCol; varying float vU; varying float vAlong; varying float vLayer; varying float vKind; varying float vDepth;
      void main() {
        float u = vU;
        float breathe = 0.8 + 0.2 * sin(uTime * 0.9 + vLayer * 2.1);
        float g;
        if (vKind > 1.5) {
          g = exp(-u * u * 3.0) * 0.16;
        } else {
          g = exp(-u * u * 10.0) * 0.72 + exp(-u * u * 2.2) * 0.2;
          if (vKind > 0.5) {
            float p = fract(vAlong * 1.1 - uTime * 0.35) - 0.5;
            g *= 0.65 + 0.35 * exp(-p * p * 26.0);
          }
        }
        gl_FragColor = vec4(vCol * g * breathe * ledFog(vDepth), 1.0);
        #include <colorspace_fragment>
      }`,
  })
  {
    const pos: number[] = []
    const col: number[] = []
    const uu: number[] = []
    const along: number[] = []
    const layer: number[] = []
    const kind: number[] = []
    const idx: number[] = []
    /** a soft strip from (x0,y0) to (x1,y1), `w` wide, on the wheel's front face (on both
     *  faces the patterns doubled up whenever the wheel is seen at an angle) */
    const strip = (x0: number, y0: number, x1: number, y1: number, w: number, c: THREE.Color, ly: number, k = 0) => {
      const len = Math.hypot(x1 - x0, y1 - y0)
      const nx = (-(y1 - y0) / len) * (w / 2)
      const ny = ((x1 - x0) / len) * (w / 2)
      for (const z of [0.98]) {
        const base = pos.length / 3
        const vs: [number, number, number, number][] = [
          [x0 - nx, y0 - ny, -1, 0],
          [x1 - nx, y1 - ny, -1, 1],
          [x1 + nx, y1 + ny, 1, 1],
          [x0 + nx, y0 + ny, 1, 0],
        ]
        for (const [x, y, u, a] of vs) {
          pos.push(x, y, z)
          col.push(c.r, c.g, c.b)
          uu.push(u)
          along.push(a)
          layer.push(ly)
          kind.push(k)
        }
        idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
      }
    }
    const R = WHEEL.r
    const at = (a: number, r: number) => [Math.cos(a) * r, Math.sin(a) * r] as const
    const step = (Math.PI * 2) / SP
    for (let i = 0; i < SP; i++) {
      const a = i * step
      const h = a + step / 2
      // red-pink spokes from the stars out to the rim
      strip(...at(a, R * 0.5), ...at(a, R - 0.2), 0.3, LED_RED, 0, 1)
      // green star: points out at 0.82 R, in at 0.52 R
      strip(...at(a, R * 0.82), ...at(h, R * 0.52), 0.3, LED_GREEN, 1)
      strip(...at(h, R * 0.52), ...at(a + step, R * 0.82), 0.3, LED_GREEN, 1)
      // magenta star, half a step round: out at 0.7 R, in at 0.4 R
      strip(...at(h, R * 0.7), ...at(a + step, R * 0.4), 0.3, LED_MAGENTA, 2)
      strip(...at(a + step, R * 0.4), ...at(h + step, R * 0.7), 0.3, LED_MAGENTA, 2)
      // violet ring between the stars and the hub
      strip(...at(a, R * 0.34), ...at(a + step, R * 0.34), 0.26, LED_VIOLET, 3)
    }
    // golden sunburst inside the hub ring
    const RAYS = 24
    for (let i = 0; i < RAYS; i++) {
      const a = (i / RAYS) * Math.PI * 2
      strip(...at(a, 0.75), ...at(a, HUB_R - 0.2), 0.22, LED_GOLD, 4, 1)
    }
    // warm halo round the rim
    const HS = 128
    for (let i = 0; i < HS; i++) {
      const a0 = (i / HS) * Math.PI * 2
      const a1 = ((i + 1) / HS) * Math.PI * 2
      strip(...at(a0, R), ...at(a1, R), 3.2, LED_AMBER, 5, 2)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
    g.setAttribute('aCol', new THREE.Float32BufferAttribute(col, 3))
    g.setAttribute('aU', new THREE.Float32BufferAttribute(uu, 1))
    g.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1))
    g.setAttribute('aLayer', new THREE.Float32BufferAttribute(layer, 1))
    g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1))
    g.setIndex(idx)
    const glow = new THREE.Mesh(g, glowMat)
    glow.renderOrder = 2
    spokes.add(glow)
  }
  /** rim bulb colour: the amber neon, with a slow shimmer running round */
  const ledAt = (turn: number, t: number, out: THREE.Color) => {
    const sw = ((((turn - t * 0.06) % 1) + 1) % 1) - 0.5
    return out.copy(LED_AMBER).multiplyScalar(0.6 + 0.15 * Math.exp(-sw * sw * 30))
  }
  // gondolas: shaded cabins with a warm-lit window band
  const gondGeo = mergeGeometries([
    shadeGeo(new THREE.BoxGeometry(1.5, 1.4, 1.5).translate(0, -0.7, 0), (n) => (Math.abs(n.y) < 0.5 ? [0.55, 0.45, 0.3] : [1, 1, 1])),
    shadeGeo(new THREE.BoxGeometry(1.7, 0.16, 1.7).translate(0, 0.05, 0)),
  ])
  const gondolas = new THREE.InstancedMesh(gondGeo, new THREE.MeshBasicMaterial({ vertexColors: true }), SP)
  // painted fairground cabins in bright colours, lit from inside
  const gondCols = [MAGENTA, CYAN, LIME, WARM, VIOLET, LED_RED]
  for (let i = 0; i < SP; i++) gondolas.setColorAt(i, gondCols[i % gondCols.length].clone().lerp(WHITE, 0.35).multiplyScalar(0.62))
  wheelGroup.add(gondolas)
  // rim bulbs, gondola lamps and spoke lights are points that turn with the wheel
  const RIM = mobile ? 48 : 80
  const rimStart = lights.length / 3
  for (let i = 0; i < RIM; i++) light(0, 0, 0, LIME, 1)
  const gondStart = lights.length / 3
  for (let i = 0; i < SP; i++) light(0, 0, 0, WARM, 0.7)
  const SPL = mobile ? 3 : 5
  const spokeStart = lights.length / 3
  for (let i = 0; i < SP * SPL; i++) light(0, 0, 0, WHITE, 1)
  light(WHEEL.x, WHEEL.y, WHEEL.z, WHITE, 1.6) // hub
  const wheelMat = new THREE.Matrix4()

  /* ------------------------------------------------------------ car park */
  // outside the left fence: asphalt, bay lines, rows of parked cars, sodium lamps,
  // an access road with cars still arriving (headlights) and leaving (tail lights)
  const LOT = { x0: -88, x1: -52, z0: -60, z1: 16 }
  const asphalt = new THREE.Mesh(
    new THREE.PlaneGeometry(LOT.x1 - LOT.x0, LOT.z1 - LOT.z0),
    new THREE.MeshBasicMaterial({ color: grey(0.022) }),
  )
  asphalt.rotation.x = -Math.PI / 2
  asphalt.position.set((LOT.x0 + LOT.x1) / 2, 0.012, (LOT.z0 + LOT.z1) / 2)
  root.add(asphalt)
  // roads: the access road runs past the car park from the front street, then turns west
  // well clear of the lake
  const roadMat = new THREE.MeshBasicMaterial({ color: grey(0.026) })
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
  for (let z = -64; z < 70; z += 6) lineBits.push({ x: -96, y: 0.03, z, w: 0.15, h: 0.02, d: 3, c: grey(0.4) })
  for (let x = -325; x < -102; x += 6) lineBits.push({ x, y: 0.03, z: -70, w: 3, h: 0.02, d: 0.15, c: grey(0.4) })
  for (let x = -90; x < 136; x += 6) lineBits.push({ x, y: 0.03, z: 74, w: 3, h: 0.02, d: 0.15, c: grey(0.4) })
  // kerbs along both roads
  lineBits.push({ x: -100.6, y: 0.06, z: 2, w: 0.2, h: 0.12, d: 152, c: grey(0.22) })
  lineBits.push({ x: -91.4, y: 0.06, z: 2, w: 0.2, h: 0.12, d: 152, c: grey(0.22) })

  // a real car shape: lower body in the paint colour, a tapered glass cabin with a painted
  // roof, dark tyres
  const carBody = (() => {
    const body = shadeGeo(new THREE.BoxGeometry(1.84, 0.62, 4.4).translate(0, 0.56, 0))
    const cabin = new THREE.BoxGeometry(1.64, 0.56, 2.3, 1, 1, 1)
    const pos = cabin.attributes.position
    for (let i = 0; i < pos.count; i++)
      if (pos.getY(i) > 0) {
        pos.setX(i, pos.getX(i) * 0.86)
        pos.setZ(i, pos.getZ(i) * 0.74)
      }
    cabin.computeVertexNormals()
    cabin.translate(0, 1.15, -0.25)
    shadeGeo(cabin, (n) => (n.y > 0.6 ? [1.1, 1.1, 1.1] : [0.32, 0.38, 0.52]))
    const tyres = shadeGeo(new THREE.BoxGeometry(1.92, 0.6, 0.62), () => [0.25, 0.25, 0.25])
    const t1 = tyres.clone().translate(0, 0.3, 1.35)
    const t2 = tyres.clone().translate(0, 0.3, -1.35)
    return mergeGeometries([body, cabin, t1, t2])
  })()
  const paints = [
    grey(0.05),
    grey(0.08),
    grey(0.13),
    grey(0.2),
    grey(0.24),
    rgb(0.22, 0.03, 0.03),
    rgb(0.04, 0.08, 0.22),
    rgb(0.06, 0.1, 0.07),
    rgb(0.24, 0.2, 0.14),
  ]
  type Car = { x: number; z: number; ry: number; c: THREE.Color }
  const parked: Car[] = []
  const rows = mobile ? 5 : 7
  const bay = 2.7
  for (let r = 0; r < rows; r++) {
    const x = LOT.x0 + 4 + r * 5.6
    const face = r % 2 ? 1 : -1
    for (let z = LOT.z0 + 3; z < LOT.z1 - 2; z += bay) {
      lineBits.push({ x: x, y: 0.025, z: z - bay / 2, w: 4.6, h: 0.02, d: 0.1, c: grey(0.3) })
      if (Math.random() < 0.82) parked.push({ x: x + rnd(-0.15, 0.15), z: z + rnd(-0.12, 0.12), ry: (Math.PI / 2) * face + rnd(-0.05, 0.05), c: pick(paints) })
    }
  }
  // sodium lamps down the aisles: pole, arm, head, and a cone of orange light
  for (let r = 0; r < rows; r += 2)
    for (let z = LOT.z0 + 6; z < LOT.z1; z += 18) {
      const x = LOT.x0 + 6.8 + r * 5.6
      solid.push({ x, y: 4, z, w: 0.16, h: 8, d: 0.16, c: grey(0.1) })
      solid.push({ x, y: 8, z, w: 2.6, h: 0.12, d: 0.12, c: grey(0.1) })
      for (const sx of [-1.2, 1.2]) {
        glowBits.push({ x: x + sx, y: 7.92, z, w: 0.6, h: 0.06, d: 0.3, c: tint(SODIUM, 1.6) })
        light(x + sx, 7.85, z, SODIUM, 0.9)
        beam(x + sx, 7.9, z, x + sx * 2.2, 0, z, 4.2, tint(SODIUM, 0.06))
      }
      pools.push({ x, z, r: 9, c: tint(SODIUM, 0.16) })
    }
  // a lit P sign at the lot entrance
  solid.push({ x: -91, y: 2.5, z: 12, w: 0.2, h: 5, d: 0.2, c: grey(0.1) })
  solid.push({ x: -90.95, y: 5.2, z: 12, w: 0.25, h: 1.6, d: 1.6, c: grey(0.05) })
  glowBits.push({ x: -90.8, y: 5.2, z: 12, w: 0.03, h: 1.4, d: 1.4, c: rgb(0.08, 0.3, 0.8) })
  label('P', 3.6, '#ffffff', -90.75, 5.2, 12, Math.PI / 2)
  pools.push({ x: -89, z: 12, r: 4, c: rgb(0.02, 0.06, 0.16) })

  // moving traffic: two lanes, each a polyline (x, z): in from the west, up past the car
  // park and along the front street; and the same route back out. Cars face the way they drive.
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
  const carMesh = new THREE.InstancedMesh(carBody, new THREE.MeshBasicMaterial({ vertexColors: true }), parked.length + MOV)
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
      const [x, z] = local(c.x, c.z, c.ry, sx, 2.2)
      light(x, 0.7, z, WHITE, 0.9)
    }
  })
  // people walking between the cars toward the gate
  for (let i = 0; i < (mobile ? 6 : 14); i++) person(LOT.x0 + 6.8 + Math.floor(rnd(0, rows / 2)) * 11.2 + rnd(-0.6, 0.6), rnd(LOT.z0 + 4, LOT.z1 - 4))
  const moverLights = lights.length / 3
  for (let i = 0; i < MOV * 4; i++) light(0, -50, 0, WHITE, 0)
  // headlight throw on the road ahead of each moving car
  const headGlow = new THREE.InstancedMesh(
    new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, color: tint(BULB, 0.22) }),
    MOV,
  )
  headGlow.frustumCulled = false
  root.add(headGlow)

  /* ---------------------------------------------------- city on the horizon */
  // a skyline on a wide arc behind the stage: a taller downtown in the middle, stepped
  // towers with antennas, every facade covered in lit windows (painted by a shader, so
  // thousands of windows cost nothing), and the warm glow of the city in the haze above.
  const cityLights: number[] = []
  const cityCol: number[] = []
  const city: Inst[] = []
  const CITY = mobile ? 70 : 140
  const body = () => rgb(rnd(0.03, 0.05), rnd(0.035, 0.055), rnd(0.05, 0.075))
  // the city rings the whole horizon, so no view ends in an empty sky: the main arc behind
  // the stage with its tall downtown, a second, smaller downtown behind the HQ (east), and
  // lower districts all the way round the back (behind the gate and the west side)
  const EAST = mobile ? 26 : 50
  const REST = mobile ? 60 : 120
  for (let i = 0; i < CITY + EAST + REST; i++) {
    const east = i >= CITY && i < CITY + EAST
    const rest = i >= CITY + EAST
    // the rest is spread evenly (jittered) over 1.95 → 2π − 1.25 so it has no gaps
    const a = rest ? 1.95 + ((i - CITY - EAST + rnd(0, 1)) / REST) * (Math.PI * 2 - 3.2) : east ? rnd(1.3, 1.95) : rnd(-1.25, 1.25)
    const downtown = rest ? 0.25 * Math.exp(-((a - 3.9) * (a - 3.9)) / 0.05) : east ? 0.6 * Math.exp(-((a - 1.6) * (a - 1.6)) / 0.02) : Math.exp(-(a * a) / 0.12)
    const d = rnd(270, 360) - downtown * 15
    const x = Math.sin(a) * d
    const z = -40 - Math.cos(a) * d
    const w = rnd(9, 22)
    const dd = rnd(9, 20)
    const h = rnd(7, 22) + downtown * rnd(6, 38) + (i % 13 === 0 ? 18 : 0)
    city.push({ x, y: h / 2, z, w, h, d: dd, ry: -a, c: body() })
    if (h > 34) {
      // setback crown and an antenna mast with a red warning light
      const h2 = rnd(5, 12)
      city.push({ x, y: h + h2 / 2, z, w: w * 0.62, h: h2, d: dd * 0.62, ry: -a, c: body() })
      city.push({ x, y: h + h2 + 4, z, w: 0.6, h: 8, d: 0.6, ry: -a, c: grey(0.05) })
      cityLights.push(x, h + h2 + 8.4, z)
      cityCol.push(RED.r * 1.2, RED.g * 0.5, RED.b * 0.5)
      if (Math.random() < 0.5) {
        // a lit crown band
        const c = pick([WHITE, VIOLET, CYAN, WARM])
        for (let k = 0; k < 6; k++) {
          const f = (k / 5 - 0.5) * w * 0.6
          cityLights.push(x + f * Math.cos(a), h + h2 - 0.6, z + f * Math.sin(a))
          cityCol.push(c.r * 0.9, c.g * 0.9, c.b * 0.9)
        }
      }
    }
  }
  const cityAerial = { value: 0 }
  const cityMat = new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })
  cityMat.onBeforeCompile = (sh) => {
    sh.uniforms.uAerial = cityAerial
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vLoc; varying vec3 vScl; varying vec3 vNrm; varying vec2 vSeed;')
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vLoc = position; vNrm = normal;
        vScl = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
        vSeed = instanceMatrix[3].xz;`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uAerial;
        varying vec3 vLoc; varying vec3 vScl; varying vec3 vNrm; varying vec2 vSeed;
        float h21(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          float side = step(abs(vNrm.y), 0.5);
          float u = abs(vNrm.x) > 0.5 ? (vLoc.z + 0.5) * vScl.z : (vLoc.x + 0.5) * vScl.x;
          float v = (vLoc.y + 0.5) * vScl.y;
          vec2 g = vec2(u / 2.6, v / 3.3);
          vec2 id = floor(g);
          vec2 f = fract(g);
          vec2 sd = floor(vSeed) + vNrm.xz * 17.0;
          float ratio = 0.14 + 0.3 * h21(sd);
          float lit = step(h21(id + sd * 0.13), ratio);
          // whole floors switched off now and then
          lit *= step(0.15, h21(vec2(id.y, sd.x)));
          float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.22, f.y) * step(f.y, 0.78);
          // far away, windows blend to their average so they never shimmer
          float px = max(fwidth(g.x), fwidth(g.y));
          float detail = 1.0 - smoothstep(0.3, 0.8, px);
          float m = mix(ratio * 0.33, win * lit, detail) * side * step(1.0, v) * step(v, vScl.y - 0.8);
          vec3 wc = mix(vec3(1.0, 0.7, 0.38), vec3(0.72, 0.84, 1.0), step(0.72, h21(id.yx + sd)));
          wc *= 0.45 + 0.55 * h21(id * 1.7 + sd);
          outgoingLight += wc * m * 0.5 * uAerial;
        }
        #include <opaque_fragment>`,
      )
  }
  const cityMesh = boxes(city, false, shadedBox, cityMat)
  cityMesh.layers.enable(REFLECT_LAYER)
  const cityGeo = new THREE.BufferGeometry()
  cityGeo.setAttribute('position', new THREE.Float32BufferAttribute(cityLights, 3))
  cityGeo.setAttribute('color', new THREE.Float32BufferAttribute(cityCol, 3))
  const cityPtsMat = new THREE.PointsMaterial({
    size: 3.4,
    map: halo,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    fog: false,
  })
  const cityPts = new THREE.Points(cityGeo, cityPtsMat)
  cityPts.layers.enable(REFLECT_LAYER)
  root.add(cityPts)
  // the city's warm glow in the haze above the skyline
  const glowTex = (() => {
    const c = document.createElement('canvas')
    c.width = 4
    c.height = 128
    const g = c.getContext('2d')!
    const gr = g.createLinearGradient(0, 128, 0, 0)
    gr.addColorStop(0, 'rgba(255,150,80,0.55)')
    gr.addColorStop(0.35, 'rgba(200,110,120,0.22)')
    gr.addColorStop(1, 'rgba(80,60,140,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 4, 128)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    textures.push(t)
    return t
  })()
  const cityGlowMat = new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, opacity: 0 })
  // all the way round, like the skyline under it
  const cityGlow = new THREE.Mesh(new THREE.CylinderGeometry(375, 375, 110, 96, 1, true), cityGlowMat)
  cityGlow.position.set(0, 50, -40)
  cityGlow.material.side = THREE.BackSide
  cityGlow.layers.enable(REFLECT_LAYER)
  root.add(cityGlow)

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
  // a promenade of lamps around the shore: their light streaks across the water
  {
    const n = mobile ? 30 : 52
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rnd(-0.03, 0.03)
      const r = (1 + 0.08 * Math.sin(3 * a + 0.6) + 0.05 * Math.sin(7 * a + 2.1) + 0.02 * Math.sin(13 * a)) * 1.035
      const x = LAKE.x + Math.cos(a) * LAKE.rx * r
      const z = LAKE.z + Math.sin(a) * LAKE.rz * r
      if (z > -70) continue // the near shore sits behind the fence
      solid.push({ x, y: 2, z, w: 0.14, h: 4, d: 0.14, c: grey(0.08) })
      light(x, 4.1, z, i % 7 === 0 ? WHITE : WARM, 1.6)
      pools.push({ x, z, r: 4, c: tint(WARM, 0.1) })
    }
  }

  /* -------------------------------------------------- assemble the meshes */
  boxes(solid)
  boxes(glowBits, true)
  boxes(lineBits)
  {
    // square pyramid tent roofs, flat-shaded
    const g = new THREE.ConeGeometry(Math.SQRT1_2, 1, 4, 1, true).rotateY(Math.PI / 4).translate(0, 0.5, 0).toNonIndexed()
    g.computeVertexNormals()
    boxes(roofs, false, shadeGeo(g), new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }))
  }
  // floodlight cones: soft at the edges (facing-ratio fade), bright at the lamp
  {
    const g = new THREE.ConeGeometry(1, 1, 24, 1, true).translate(0, -0.5, 0)
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `varying float vFade; varying vec3 vN; varying vec3 vV; varying vec3 vC;
        void main(){
          vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
          vFade = 1.0 + position.y;
          vN = normalize(mat3(modelMatrix * instanceMatrix) * normal);
          vV = normalize(cameraPosition - w.xyz);
          vC = instanceColor;
          gl_Position = projectionMatrix * viewMatrix * w;
        }`,
      fragmentShader: /* glsl */ `varying float vFade; varying vec3 vN; varying vec3 vV; varying vec3 vC;
        void main(){
          float f = abs(dot(normalize(vN), normalize(vV)));
          gl_FragColor = vec4(vC * pow(max(vFade, 0.0), 1.5) * f * f, 1.0); // max: pow(<0) is NaN
        }`,
    })
    const mesh = new THREE.InstancedMesh(g, mat, Math.max(1, beams.length))
    const dir = new THREE.Vector3()
    const DOWN = new THREE.Vector3(0, -1, 0)
    beams.forEach((b, i) => {
      dir.subVectors(b.to, b.from)
      const len = dir.length()
      q.setFromUnitVectors(DOWN, dir.normalize())
      m4.compose(b.from, q, s.set(b.r, len, b.r))
      mesh.setMatrixAt(i, m4)
      mesh.setColorAt(i, b.c)
    })
    mesh.count = beams.length
    root.add(mesh)
  }
  // the floodlight masts' lattice work
  {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(lattice, 3))
    root.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: grey(0.2) })))
  }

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
  const rimC = new THREE.Color()
  let wheelA = 0
  /**
   * @param aerial 0 on the ground → 1 high in the drone: drives the horizon city and the
   *               lake (both hidden from the ground, where the stage would cut them off)
   */
  const update = (t: number, dt: number, aerial: number, bursts: FireworkLight[] = [], clock = 0) => {
    cityPts.visible = cityMesh.visible = cityGlow.visible = aerial > 0.01
    const ak = Math.min(1, aerial * 1.6)
    cityPtsMat.color.setScalar(ak)
    cityAerial.value = ak
    cityGlowMat.opacity = ak * 0.6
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

    // Ferris wheel: turns slowly, a colour chase runs around the rim, pulses run out
    // along the spokes, gondolas hang level
    wheelA += dt * 0.09
    wheelMat.makeRotationY(wheelGroup.rotation.y)
    spokes.rotation.z = wheelA
    wheelTime.value = t
    for (let i = 0; i < RIM; i++) {
      const a = wheelA + (i / RIM) * Math.PI * 2
      tmp.set(Math.cos(a) * WHEEL.r, Math.sin(a) * WHEEL.r, 0).applyMatrix4(wheelMat)
      const o = (rimStart + i) * 3
      lightPos[o] = WHEEL.x + tmp.x
      lightPos[o + 1] = WHEEL.y + tmp.y
      lightPos[o + 2] = WHEEL.z + tmp.z
      // the bulbs follow the LED tubes' colour wave (the turn is measured the same way:
      // atan2 in the wheel's own frame, 0..1)
      const turn = (((i / RIM + 0.5) % 1) + 1) % 1
      ledAt(turn, t, rimC).multiplyScalar(1.05)
      lightC[o] = rimC.r
      lightC[o + 1] = rimC.g
      lightC[o + 2] = rimC.b
    }
    const spokeCol = LED_RED
    for (let i = 0; i < SP; i++) {
      const a = wheelA + (i / SP) * Math.PI * 2
      const ca = Math.cos(a)
      const sa = Math.sin(a)
      // gondolas hang below the rim
      m4.makeTranslation(ca * WHEEL.r, sa * WHEEL.r - 0.15, 0)
      gondolas.setMatrixAt(i, m4)
      tmp.set(ca * WHEEL.r, sa * WHEEL.r - 0.8, 0).applyMatrix4(wheelMat)
      const o = (gondStart + i) * 3
      lightPos[o] = WHEEL.x + tmp.x
      lightPos[o + 1] = WHEEL.y + tmp.y
      lightPos[o + 2] = WHEEL.z + tmp.z
      for (let j = 0; j < SPL; j++) {
        const rr = WHEEL.r * (0.38 + (0.55 * (j + 0.5)) / SPL)
        tmp.set(ca * rr, sa * rr, 0.95).applyMatrix4(wheelMat)
        const o2 = (spokeStart + i * SPL + j) * 3
        lightPos[o2] = WHEEL.x + tmp.x
        lightPos[o2 + 1] = WHEEL.y + tmp.y
        lightPos[o2 + 2] = WHEEL.z + tmp.z
        const k = Math.pow(0.5 + 0.5 * Math.sin(t * 3.2 - j * 1.1 + (i % 2) * Math.PI), 3) * 0.55
        lightC[o2] = spokeCol.r * k
        lightC[o2 + 1] = spokeCol.g * k
        lightC[o2 + 2] = spokeCol.b * k
      }
    }
    gondolas.instanceMatrix.needsUpdate = true

    // traffic
    movers.forEach((m, i) => {
      m.u += m.speed * dt
      if (m.u > 1) m.u -= 1
      laneAt(m, lane)
      m4.compose(p.set(lane.x, 0, lane.z), q.setFromEuler(e.set(0, lane.ry, 0)), s.set(1, 1, 1))
      carMesh.setMatrixAt(parked.length + i, m4)
      const [gx, gz] = local(lane.x, lane.z, lane.ry, 0, 6.5)
      m4.compose(p.set(gx, 0.05, gz), q.setFromEuler(e.set(0, lane.ry, 0)), s.set(4.5, 1, 10))
      headGlow.setMatrixAt(i, m4)
      // headlights at the front (+z local is the car's nose), tail lights behind
      ;[
        [-0.62, 2.22, WHITE, 1.3],
        [0.62, 2.22, WHITE, 1.3],
        [-0.66, -2.22, RED, 0.9],
        [0.66, -2.22, RED, 0.9],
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
    headGlow.instanceMatrix.needsUpdate = true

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
