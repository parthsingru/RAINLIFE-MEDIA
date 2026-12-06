import * as THREE from 'three'

/**
 * Premium glass Christmas ornaments, modelled and painted in code.
 *
 * Each one is silvered glass (a coloured mirror under a clear lacquer topcoat) with a
 * hand-painted design: gold glitter bands with pinstripes and dots, swirling glitter
 * stripes, painted snowflakes, or plain ribbed mercury glass. The glitter is real
 * micro-facets (a speckled normal map), so it glints as the ornament turns. Shapes are a
 * classic round bauble, a long teardrop finial and a ribbed vintage ball. Each hangs from
 * a fluted gold crown on a satin ribbon finished with a bow.
 */

export type OrnamentStyle = 'band' | 'swirl' | 'snow' | 'mercury'
export type OrnamentShape = 'round' | 'finial' | 'ribbed'

export type OrnamentSpec = {
  color: number
  style: OrnamentStyle
  shape: OrnamentShape
  /** radius of the body in world units */
  r: number
  /** ribbon length from the hanging point to the crown */
  len: number
  ribbon: number
}

/* ------------------------------------------------------------------ painting */

type Painted = { map: THREE.Texture; orm: THREE.Texture; normal: THREE.Texture }

let seed = 7
const rnd = () => {
  seed = (seed * 16807) % 2147483647
  return seed / 2147483647
}

function snowflakePath(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  g.save()
  g.translate(x, y)
  g.lineCap = 'round'
  g.lineWidth = Math.max(2, s * 0.13)
  for (let k = 0; k < 6; k++) {
    g.rotate(Math.PI / 3)
    g.beginPath()
    g.moveTo(0, 0)
    g.lineTo(0, -s)
    g.moveTo(0, -s * 0.55)
    g.lineTo(-s * 0.26, -s * 0.8)
    g.moveTo(0, -s * 0.55)
    g.lineTo(s * 0.26, -s * 0.8)
    g.stroke()
  }
  g.restore()
}

/** paints the colour, roughness/metalness and glitter-normal textures for one design */
function paint(style: OrnamentStyle, body: THREE.Color, W = 1024, H = 512): Painted {
  const mk = () => {
    const c = document.createElement('canvas')
    c.width = W
    c.height = H
    return c
  }
  // masks: where the gold glitter goes, and where white paint goes
  const goldC = mk()
  const paintC = mk()
  const gold = goldC.getContext('2d')!
  const pnt = paintC.getContext('2d')!
  gold.fillStyle = pnt.fillStyle = '#fff'
  gold.strokeStyle = pnt.strokeStyle = '#fff'

  if (style === 'band') {
    gold.fillRect(0, H * 0.43, W, H * 0.14)
    for (const y of [0.365, 0.635]) gold.fillRect(0, H * y - H * 0.008, W, H * 0.016)
    for (let i = 0; i < 24; i++) {
      for (const y of [0.31, 0.69]) {
        pnt.beginPath()
        pnt.arc(((i + (y > 0.5 ? 0.5 : 0)) * W) / 24, H * y, H * 0.011, 0, Math.PI * 2)
        pnt.fill()
      }
    }
    for (let i = 0; i < 8; i++) {
      snowflakePath(pnt, ((i + 0.5) * W) / 8, H * 0.21, H * 0.05)
      snowflakePath(pnt, (i * W) / 8, H * 0.79, H * 0.05)
    }
  } else if (style === 'swirl') {
    const n = 9
    for (let k = -1; k <= n; k++) {
      const x = (k * W) / n
      gold.beginPath()
      gold.moveTo(x, 0)
      gold.lineTo(x + W * 0.035, 0)
      gold.lineTo(x + W * 0.035 + W * 0.3, H)
      gold.lineTo(x + W * 0.3, H)
      gold.closePath()
      gold.fill()
      pnt.lineWidth = H * 0.006
      pnt.beginPath()
      pnt.moveTo(x + W * 0.055, 0)
      pnt.lineTo(x + W * 0.055 + W * 0.3, H)
      pnt.stroke()
    }
  } else if (style === 'snow') {
    seed = 11
    gold.fillRect(0, H * 0.5 - H * 0.012, W, H * 0.024)
    for (let i = 0; i < 26; i++) {
      const s = H * (0.035 + rnd() * 0.05)
      const x = rnd() * W
      const y = H * (0.18 + rnd() * 0.64)
      if (Math.abs(y - H * 0.5) < s + H * 0.02) continue
      snowflakePath(pnt, x, y, s)
      snowflakePath(pnt, x - W, y, s)
      snowflakePath(pnt, x + W, y, s)
    }
  }

  const gd = gold.getImageData(0, 0, W, H).data
  const pd = pnt.getImageData(0, 0, W, H).data
  const colC = mk()
  const ormC = mk()
  const nrmC = mk()
  const col = colC.getContext('2d')!.createImageData(W, H)
  const orm = ormC.getContext('2d')!.createImageData(W, H)
  const nrm = nrmC.getContext('2d')!.createImageData(W, H)
  const goldCol = new THREE.Color(0xe3b85a)
  const br = body.r * 255
  const bg = body.g * 255
  const bb = body.b * 255
  seed = 3
  for (let i = 0; i < W * H; i++) {
    const o = i * 4
    const y = Math.floor(i / W) / H
    const ga = gd[o + 3] / 255
    const pa = pd[o + 3] / 255
    // body: silvered coloured glass, slightly deeper toward the poles; mercury is mottled
    let shade = 0.82 + 0.18 * Math.sin(y * Math.PI)
    let rough = 0.05
    let metal = 0.6
    if (style === 'mercury') {
      shade *= 0.85 + 0.15 * rnd()
      rough = 0.08 + 0.1 * rnd()
      metal = 1
    }
    let r = br * shade
    let g = bg * shade
    let b = bb * shade
    let nx = 128
    let ny = 128
    if (ga > 0.02) {
      // gold glitter: bright and dark flecks with random facet normals
      const f = 0.65 + 0.55 * rnd()
      r = r * (1 - ga) + goldCol.r * 255 * f * ga
      g = g * (1 - ga) + goldCol.g * 255 * f * ga
      b = b * (1 - ga) + goldCol.b * 255 * f * ga
      rough = rough * (1 - ga) + 0.28 * ga
      metal = metal * (1 - ga) + 1 * ga
      nx = 128 + (rnd() - 0.5) * 200 * ga
      ny = 128 + (rnd() - 0.5) * 200 * ga
    }
    if (pa > 0.02) {
      // white enamel paint, matte
      r = r * (1 - pa) + 246 * pa
      g = g * (1 - pa) + 244 * pa
      b = b * (1 - pa) + 238 * pa
      rough = rough * (1 - pa) + 0.55 * pa
      metal = metal * (1 - pa)
    }
    col.data[o] = r
    col.data[o + 1] = g
    col.data[o + 2] = b
    col.data[o + 3] = 255
    orm.data[o] = 255
    orm.data[o + 1] = rough * 255
    orm.data[o + 2] = metal * 255
    orm.data[o + 3] = 255
    nrm.data[o] = nx
    nrm.data[o + 1] = ny
    nrm.data[o + 2] = 255
    nrm.data[o + 3] = 255
  }
  colC.getContext('2d')!.putImageData(col, 0, 0)
  ormC.getContext('2d')!.putImageData(orm, 0, 0)
  nrmC.getContext('2d')!.putImageData(nrm, 0, 0)
  const tex = (c: HTMLCanvasElement, srgb: boolean) => {
    const t = new THREE.CanvasTexture(c)
    t.wrapS = THREE.RepeatWrapping
    t.anisotropy = 8
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    return t
  }
  return { map: tex(colC, true), orm: tex(ormC, false), normal: tex(nrmC, false) }
}

/* ------------------------------------------------------------------ shapes */

/** body geometry with its top (where the crown sits) at y = 0, radius 1 */
function bodyGeometry(shape: OrnamentShape) {
  if (shape === 'finial') {
    // a long teardrop with a bead near its point
    const pts = [
      [0.0, -3.05], [0.04, -2.95], [0.07, -2.75], [0.16, -2.6], [0.07, -2.45], [0.1, -2.3],
      [0.28, -2.0], [0.58, -1.65], [0.86, -1.3], [1.0, -0.95], [0.97, -0.6], [0.8, -0.3],
      [0.5, -0.1], [0.24, -0.02], [0.2, 0.0],
    ].map(([r, y]) => new THREE.Vector2(r, y))
    return new THREE.LatheGeometry(pts, 128)
  }
  const g = new THREE.SphereGeometry(1, 128, 96)
  g.translate(0, -0.98, 0)
  if (shape === 'ribbed') {
    // twelve soft vertical ribs, fading out at the poles
    const p = g.attributes.position
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i)
      const y = p.getY(i)
      const z = p.getZ(i)
      const a = Math.atan2(z, x)
      const lat = Math.sqrt(Math.max(0, 1 - (y + 0.98) ** 2))
      const k = 1 + 0.045 * Math.cos(a * 12) * lat
      p.setXYZ(i, x * k, y, z * k)
    }
    g.computeVertexNormals()
  }
  return g
}

/** a fluted gold crown with a scalloped skirt and a wire loop */
function crown(goldMat: THREE.Material) {
  const g = new THREE.Group()
  const c = new THREE.CylinderGeometry(0.2, 0.24, 0.2, 96, 1, true)
  const p = c.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const z = p.getZ(i)
    const a = Math.atan2(z, x)
    const k = 1 + 0.07 * Math.max(0, Math.cos(a * 18))
    p.setX(i, x * k)
    p.setZ(i, z * k)
  }
  c.computeVertexNormals()
  const body = new THREE.Mesh(c, goldMat)
  body.position.y = 0.06
  const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.2, 0.05, 48), goldMat)
  lid.position.y = 0.18
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.022, 10, 64), goldMat)
  rim.rotation.x = Math.PI / 2
  rim.position.y = -0.04
  const loop = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.017, 10, 32), goldMat)
  loop.position.y = 0.27
  g.add(body, lid, rim, loop)
  return g
}

/** a satin ribbon with a slight twist, and a bow where it meets the crown */
function ribbon(len: number, color: number) {
  const g = new THREE.Group()
  const satin = new THREE.MeshPhysicalMaterial({
    color,
    roughness: 0.42,
    sheen: 1,
    sheenColor: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.45),
    sheenRoughness: 0.3,
    side: THREE.DoubleSide,
  })
  const w = 0.075
  const strip = new THREE.PlaneGeometry(w, len, 1, 40)
  const p = strip.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    const a = ((y + len / 2) / len) * 1.4
    const x = p.getX(i)
    p.setXYZ(i, x * Math.cos(a), y, x * Math.sin(a))
  }
  strip.computeVertexNormals()
  const s = new THREE.Mesh(strip, satin)
  s.position.y = -len / 2
  g.add(s)
  // the bow: two loops, a knot and two tails
  const bow = new THREE.Group()
  for (const side of [-1, 1]) {
    const loop = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.032, 12, 40), satin)
    loop.scale.set(1, 0.62, 0.38)
    loop.position.x = side * 0.12
    loop.rotation.z = side * 0.35
    bow.add(loop)
    const tail = new THREE.Mesh(new THREE.PlaneGeometry(0.065, 0.26), satin)
    tail.position.set(side * 0.06, -0.14, 0.01)
    tail.rotation.z = side * 0.32
    bow.add(tail)
  }
  bow.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 24, 16), satin))
  bow.position.y = -len + 0.08
  g.add(bow)
  return g
}

const paintCache = new Map<string, Painted>()

/**
 * One ornament. The returned group's origin is the hanging point; the ribbon runs down
 * `len`, then the crown and the body. `body` is returned so it can turn slowly.
 */
export function makeOrnament(spec: OrnamentSpec, goldMat: THREE.Material) {
  const key = `${spec.style}:${spec.color}`
  let tex = paintCache.get(key)
  if (!tex) {
    tex = paint(spec.style, new THREE.Color(spec.color))
    paintCache.set(key, tex)
  }
  const mat = new THREE.MeshPhysicalMaterial({
    map: tex.map,
    roughnessMap: tex.orm,
    metalnessMap: tex.orm,
    normalMap: tex.normal,
    normalScale: new THREE.Vector2(0.9, 0.9),
    roughness: 1,
    metalness: 1,
    clearcoat: 1,
    clearcoatRoughness: 0.03,
    iridescence: spec.style === 'mercury' ? 0.55 : 0.12,
    iridescenceIOR: 1.6,
  })
  const g = new THREE.Group()
  g.add(ribbon(spec.len, spec.ribbon))
  const hang = new THREE.Group()
  hang.position.y = -spec.len - 0.05
  hang.scale.setScalar(spec.r)
  const cr = crown(goldMat)
  cr.position.y = -0.2
  const body = new THREE.Mesh(bodyGeometry(spec.shape), mat)
  body.position.y = -0.24
  hang.add(cr, body)
  g.add(hang)
  return { group: g, body }
}

/** all painted textures, for disposal */
export function disposeOrnamentTextures() {
  for (const t of paintCache.values()) {
    t.map.dispose()
    t.orm.dispose()
    t.normal.dispose()
  }
  paintCache.clear()
}
