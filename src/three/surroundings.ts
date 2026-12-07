/**
 * The ground that was empty: behind the stage (between it and the lake) and to its right
 * (between the crowd and the office). A tree line, a lakeside boardwalk with warm lamps,
 * the production compound backstage (trucks, cabins, a generator) and a small park with
 * lamps on the walk over to the office.
 *
 * Built like the grounds: low-poly shapes with moonlight baked into vertex colours,
 * merged into one draw; lamp heads are one additive points draw (they feed the bloom).
 * Nothing thin or high-contrast that could shimmer: trees are soft cones, lamps are
 * round glows that never flash.
 *
 * World layout (metres, as venue.ts): stage at z = -41 (x ±16), crowd x ±19,
 * lake shore at about z = -74, office glass at x = 62.
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

type Opts = { mobile: boolean; halo: THREE.Texture }

const MOON = new THREE.Vector3(0.35, 0.85, 0.4).normalize()
const SKY = new THREE.Color('#2a3350')

/** bake moonlight + a little sky fill into vertex colours */
function bake(g: THREE.BufferGeometry, c: THREE.Color) {
  const geo = g.index ? g.toNonIndexed() : g
  geo.computeVertexNormals()
  const n = geo.attributes.normal
  const col = new Float32Array(n.count * 3)
  const v = new THREE.Vector3()
  for (let i = 0; i < n.count; i++) {
    v.set(n.getX(i), n.getY(i), n.getZ(i))
    const d = Math.max(0, v.dot(MOON)) * 0.75 + 0.25
    const up = Math.max(0, v.y) * 0.25
    col[i * 3] = c.r * d + SKY.r * up * 0.3
    col[i * 3 + 1] = c.g * d + SKY.g * up * 0.3
    col[i * 3 + 2] = c.b * d + SKY.b * up * 0.3
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3))
  geo.deleteAttribute('uv')
  return geo
}

/** small deterministic random, so the layout is the same on every load */
function rng(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

export function buildSurroundings(scene: THREE.Scene, { mobile, halo }: Opts) {
  const root = new THREE.Group()
  scene.add(root)
  const parts: THREE.BufferGeometry[] = []
  const r = rng(7)
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const add = (g: THREE.BufferGeometry, c: string | THREE.Color, x: number, y: number, z: number, ry = 0, s = 1) => {
    q.setFromAxisAngle(up, ry)
    m4.compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(s, s, s))
    g.applyMatrix4(m4)
    parts.push(bake(g, typeof c === 'string' ? new THREE.Color(c) : c))
  }
  const box = (w: number, h: number, d: number, c: string, x: number, y: number, z: number, ry = 0) =>
    add(new THREE.BoxGeometry(w, h, d), c, x, y, z, ry)

  /* --------------------------------------------------------------- trees */
  const leaf = [new THREE.Color('#14301f'), new THREE.Color('#1a3a26'), new THREE.Color('#10281a'), new THREE.Color('#1d3a2a')]
  const tree = (x: number, z: number, h: number) => {
    const c = leaf[Math.floor(r() * leaf.length)]
    const seg = mobile ? 6 : 8
    add(new THREE.CylinderGeometry(0.16 * h * 0.12, 0.22 * h * 0.12, h * 0.3, 5), '#2a2018', x, h * 0.15, z)
    // a pine: two stacked soft cones
    add(new THREE.ConeGeometry(h * 0.26, h * 0.6, seg), c, x, h * 0.5, z, r() * 6)
    add(new THREE.ConeGeometry(h * 0.19, h * 0.45, seg), c, x, h * 0.8, z, r() * 6)
  }
  const round = (x: number, z: number, h: number) => {
    const c = leaf[Math.floor(r() * leaf.length)]
    add(new THREE.CylinderGeometry(0.12, 0.18, h * 0.45, 5), '#2a2018', x, h * 0.22, z)
    add(new THREE.IcosahedronGeometry(h * 0.32, 0), c, x, h * 0.62, z, r() * 6)
  }
  // a tree line between the back of the stage and the lake, thicker at the sides
  const BACK = mobile ? 70 : 130
  for (let i = 0; i < BACK; i++) {
    const x = -70 + r() * 140
    if (Math.abs(x) < 12 && r() < 0.7) continue // keep a gap for the boardwalk
    const z = -56 - r() * 15 + (Math.abs(x) > 40 ? 8 * r() : 0)
    const h = 6 + r() * 7 + (Math.abs(x) > 25 ? 3 : 0)
    if (r() < 0.7) tree(x, z, h)
    else round(x, z, h * 0.8)
  }
  // a softer band along the far right edge, framing the office grounds
  const SIDE = mobile ? 30 : 60
  for (let i = 0; i < SIDE; i++) {
    const x = 84 + r() * 18
    const z = -60 + r() * 90
    tree(x, z, 7 + r() * 6)
  }
  // the small park between the crowd and the office: scattered round trees
  const PARK = mobile ? 14 : 26
  for (let i = 0; i < PARK; i++) {
    const x = 26 + r() * 22
    const z = -2 + r() * 26
    if (x > 40 && z > 6 && z < 16) continue // the lawn round the lime ring
    round(x, z, 4 + r() * 3)
  }

  /* ------------------------------------------------------- the boardwalk */
  const lamps: number[] = []
  const lampCol: number[] = []
  const WARM = new THREE.Color('#ffc27a')
  const LIME = new THREE.Color('#B9F36A')
  const lamp = (x: number, y: number, z: number, c = WARM, k = 1) => {
    lamps.push(x, y, z)
    lampCol.push(c.r * k, c.g * k, c.b * k)
  }
  const post = (x: number, z: number, h = 3.2) => {
    add(new THREE.CylinderGeometry(0.07, 0.09, h, 6), '#1c1d22', x, h / 2, z)
    lamp(x, h + 0.15, z)
  }
  // from behind the stage out over the water to a little landing
  for (let z = -50; z > -92; z -= 1.2) box(3.2, 0.14, 1.1, '#3a2a1f', 0, 0.35, z)
  box(3.4, 0.1, 42, '#241a14', 0, 0.22, -71)
  box(9, 0.16, 7, '#3a2a1f', 0, 0.37, -95)
  for (let z = -52; z > -96; z -= 6) {
    box(0.12, 0.9, 0.12, '#1c1d22', -1.6, 0.8, z)
    box(0.12, 0.9, 0.12, '#1c1d22', 1.6, 0.8, z)
    post(-1.7, z - 3, 2.6)
    post(1.7, z - 3, 2.6)
  }
  box(0.08, 0.08, 46, '#2a2b31', -1.6, 1.25, -73)
  box(0.08, 0.08, 46, '#2a2b31', 1.6, 1.25, -73)
  // two moored boats at the landing
  const boat = (x: number, z: number, ry: number) => {
    const hull = new THREE.CylinderGeometry(0.9, 0.5, 5, 10, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2)
    add(hull, '#d7d3c8', x, 0.25, z, ry)
    box(1.2, 0.6, 1.4, '#cfcac0', x, 0.8, z, ry)
    lamp(x, 1.3, z, WARM, 0.6)
  }
  boat(-6.5, -96, 0.2)
  boat(6.8, -94, -0.15)

  /* ---------------------------------------------- the production compound */
  // backstage right: trucks, site cabins, a generator, all lit by work lights
  const truck = (x: number, z: number, ry: number, c: string) => {
    box(2.5, 3.1, 11, c, x, 1.95, z, ry)
    const dx = Math.sin(ry) * 6.9
    const dz = Math.cos(ry) * 6.9
    box(2.4, 2.6, 2.2, '#2b2d33', x + dx, 1.7, z + dz, ry)
    lamp(x + dx * 1.2, 1.2, z + dz * 1.2, WARM, 0.5) // headlights off, just sidelights
  }
  truck(26, -48, 0.05, '#3c3e46')
  truck(30, -46, 0.08, '#2f3138')
  truck(34, -44, 0.12, '#3c3e46')
  truck(38.5, -41.5, 0.18, '#34363d')
  for (let i = 0; i < 3; i++) {
    box(6, 2.6, 2.4, '#3a4150', 24 + i * 6.6, 1.3, -32, 0)
    lamp(24 + i * 6.6 + 2.2, 2.2, -30.75, WARM, 0.8) // the cabin's door light
  }
  box(3.6, 2.2, 1.8, '#2c3a2f', 42, 1.1, -34, 0.3) // generator
  // tall work light towers
  const tower = (x: number, z: number) => {
    add(new THREE.CylinderGeometry(0.08, 0.12, 7, 6), '#1c1d22', x, 3.5, z)
    box(1.2, 0.5, 0.3, '#22232a', x, 7.1, z)
    lamp(x - 0.35, 7.1, z + 0.2, new THREE.Color('#f4efe2'), 1.2)
    lamp(x + 0.35, 7.1, z + 0.2, new THREE.Color('#f4efe2'), 1.2)
  }
  tower(28, -36)
  tower(40, -38)
  // a fence between the compound and the crowd, solid panels (no thin mesh to shimmer)
  for (let z = -46; z < -18; z += 3) box(0.1, 2, 2.9, '#24262c', 21.5, 1, z)

  /* ----------------------------------------------------- the park + path */
  // lamps along the walk from the crowd to the office, and benches
  for (let i = 0; i < 7; i++) {
    const t = i / 6
    const x = 24 + t * 34
    const z = 4 + Math.sin(t * Math.PI) * 6
    post(x, z - 1.6, 3.4)
    if (i % 2 === 1) {
      box(1.6, 0.1, 0.5, '#4a3424', x + 1.4, 0.48, z - 1.9)
      box(1.6, 0.45, 0.08, '#4a3424', x + 1.4, 0.72, z - 2.15)
    }
  }
  // a low lime-lit RAINLIFE planter ring on the lawn (just light, no lettering)
  const RING = 18
  for (let i = 0; i < RING; i++) {
    const a = (i / RING) * Math.PI * 2
    lamp(45 + Math.cos(a) * 3.2, 0.35, 11 + Math.sin(a) * 3.2, LIME, 0.55)
  }
  add(new THREE.CylinderGeometry(3.4, 3.6, 0.5, 24, 1, true), '#2a2b30', 45, 0.25, 11)

  /* ------------------------------------------------------------- meshes */
  const solid = new THREE.Mesh(mergeGeometries(parts), new THREE.MeshBasicMaterial({ vertexColors: true, fog: true }))
  parts.forEach((g) => g.dispose())
  solid.matrixAutoUpdate = false
  root.add(solid)

  const lg = new THREE.BufferGeometry()
  lg.setAttribute('position', new THREE.Float32BufferAttribute(lamps, 3))
  lg.setAttribute('color', new THREE.Float32BufferAttribute(lampCol, 3))
  const lampMat = new THREE.PointsMaterial({
    size: mobile ? 1.6 : 1.3,
    map: halo,
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
    fog: true,
  })
  const lampPts = new THREE.Points(lg, lampMat)
  lampPts.matrixAutoUpdate = false
  root.add(lampPts)

  return {
    root,
    dispose() {
      scene.remove(root)
      solid.geometry.dispose()
      ;(solid.material as THREE.Material).dispose()
      lg.dispose()
      lampMat.dispose()
    },
  }
}
