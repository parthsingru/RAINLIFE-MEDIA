/**
 * RAINLIFE MEDIA HQ — the futuristic office the site walks through after "Step inside".
 * Its own scene and renderer (the festival venue stops drawing once you are in here).
 *
 * The rooms stand round a planted courtyard, joined door to door by glass links (the
 * plan below; each room is built in its own straight-line coordinates, then turned and
 * set in its place, ROOM_XF):
 *
 *   0  plaza            z  +24 → 0      glass facade, canopy with the logo, holo welcome
 *   1  lobby            About           reception desk, holographic logo, gallery wall, lounge
 *   2  studio           Expertise       five workstations; the expertise projected as a hologram
 *   3  screening room   Work            curved LED wall (labelled placeholders), tiered seats
 *   4  IP hall          IPs             three holo pedestals, each IP's content inside its hologram
 *   5  events room      Events          holo city table, the Winter Yard poster, a calendar
 *   6  workshop         Approach        glass boards with the five steps, the idea core
 *   7  brand room       Contact         the original logo on a light wall, a portal ring
 *
 *   lobby straight in from the plaza; studio and screening room to the east; the IP hall
 *   and events room down the far side; workshop and brand room (roof terrace) back west.
 *
 * The rooms ring a garden courtyard (lib/hqPlan.ts), joined by glass links. The camera
 * value k comes from the page scroll: k = i stands square on to panel i (lib/hqPanels.ts),
 * where a block of the site's copy is placed in the building (on a wall, a glass card, a
 * garden stone); past the last panel it climbs to the roof terrace and flies out over the
 * show. Every word in the building comes from the site's own content (lib/site.ts),
 * the logos and posters are the original files; project screens stay labelled placeholders.
 *
 * Gentle on the eyes: holograms move with slow, soft bands (no flicker, no fine scanlines),
 * nothing strobes, and there is no hairline geometry to shimmer.
 */
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { Reflector } from 'three/addons/objects/Reflector.js'
import { APPROACH, EVENTS, IPS, SERVICES, ipImage } from '../lib/site'
import { HQ_ROOM_LIST } from '../lib/hqRooms'
import { D, DECK_Y, HEIGHT, HQ_COURT, HQ_FOOT, HQ_LINKS, HQ_PLAN, ROOF_Y, RW, STAIR, W, WELL, ZONE_GARDEN, ZONE_ROOF, blocked, zBot, zMid, zTop, zoneAt, type V3 } from '../lib/hqPlan'
import { APPROACH_BOARDS, K_FLY, PANELS, ROOF_PLATE, hqFov, panelIndex, panelPlace, panelShape, station, walkKeys, type Key } from '../lib/hqPanels'

/** the pointer: x, y eased for the head turn; nx, ny its spot on the canvas (-1…1, absent
 * when off it); clicks counts taps */
export type HqPointer = { x: number; y: number; nx?: number; ny?: number; clicks?: number }
export type Hq = {
  canvas: HTMLCanvasElement
  frame(t: number, dt: number, k: number, pointer: HqPointer): void
  /** what the pointer is over in the garden or on the roof ('Tap', 'Touch' or '') */
  hover(): string
  /** panel i's corners (TL, TR, BR, BL) on the canvas, in CSS px; false when behind the camera */
  panelQuad(i: number, out: number[]): boolean
  /** how much of panel i should show from where the camera stands: 0 (hidden: behind a wall, far, passed) … 1 */
  panelVis(i: number): number
  /** where the camera stands, in the building's coordinates (for the page's floor map) */
  cam: THREE.Vector3
  resize(w: number, h: number): void
  dispose(): void
}

const LIME = '#b9f36a'
const CYAN = '#4fd1ff'
const VIOLET = '#7b5cff'
const PINK = '#ff4f9a'
const WARM = '#ff9a4a'
const PAPER = '#f5f4ef'
const FONT = "'Inter', 'Helvetica Neue', Arial, sans-serif"

const SIDE = (i: number) => (i % 2 === 1 ? 1 : -1) // which wall carries the room's feature
/** a rectangle less a hole, as up to four rectangles [x0, x1, z0, z1] (z0 < z1) */
function rectLess(x0: number, x1: number, z0: number, z1: number, h: { x0: number; x1: number; z0: number; z1: number } | null) {
  if (!h) return [[x0, x1, z0, z1]]
  return [
    [x0, h.x0, z0, z1],
    [h.x1, x1, z0, z1],
    [h.x0, h.x1, z0, h.z0],
    [h.x0, h.x1, h.z1, z1],
  ].filter(([a, b, c, d]) => b - a > 0.01 && d - c > 0.01)
}
const LINK_W = 3.6
const LINK_H = 3.6
/** which room a point of the straight-line build lies in (0 = the plaza) */
const roomOf = (z: number) => (z > 0 ? 0 : Math.min(7, Math.max(1, Math.floor((-z - 0.25) / D) + 1)))
/** room i's turn and place in the plan, as a matrix for whole objects */
export function hqRoomMatrix(i: number) {
  const r = Math.min(7, Math.max(1, i))
  const [cx, cz, a] = HQ_PLAN[r]
  return new THREE.Matrix4()
    .makeTranslation(cx, 0, cz)
    .multiply(new THREE.Matrix4().makeRotationY(a))
    .multiply(new THREE.Matrix4().makeTranslation(0, 0, -zMid(r)))
}

/* ------------------------------------------------------------- the walk's camera */
let curves: { a: number; v: number; K: Key[]; p: THREE.CatmullRomCurve3; l: THREE.CatmullRomCurve3; stops: number[]; len: number[] } | null = null
function walkCurves(a: number) {
  const K = walkKeys(a)
  const p = new THREE.CatmullRomCurve3(K.map((x) => new THREE.Vector3(...x[1])), false, 'centripetal')
  const DIV = 24
  p.arcLengthDivisions = (K.length - 1) * DIV
  const all = p.getLengths()
  return {
    a,
    v: panelShape.v,
    K,
    p,
    l: new THREE.CatmullRomCurve3(K.map((x) => new THREE.Vector3(...x[2])), false, 'centripetal'),
    stops: K.map((x, n) => (x[3] ? -1 : n)).filter((n) => n >= 0),
    len: K.map((_, n) => all[n * DIV]),
  }
}
/**
 * The walk's camera at `k` (0 = the drone's last frame of the building, then panel by
 * panel through the rooms and the garden, up to the roof and out over the show), in the
 * building's own coordinates. Shared by the HQ walk and the festival grounds, whose
 * camera follows it into the plaza so the hand-over is seamless. The stops depend on the
 * screen's shape and the panels' sizes, so the path is rebuilt when either changes.
 */
export function hqPose(k: number, pos: THREE.Vector3, look: THREE.Vector3) {
  const a = Math.round((window.innerWidth / Math.max(1, window.innerHeight)) * 1000) / 1000
  if (!curves || curves.a !== a || curves.v !== panelShape.v) curves = walkCurves(a)
  const { K, p, l, stops, len } = curves
  // between two stops: eased from rest to rest; through any pass keys between, at an even pace
  let s = 0
  while (s < stops.length - 2 && k > K[stops[s + 1]][0]) s++
  const i0 = stops[s]
  const i1 = stops[s + 1]
  const u = Math.min(1, Math.max(0, (k - K[i0][0]) / (K[i1][0] - K[i0][0])))
  const e = u * u * (3 - 2 * u)
  const n = K.length - 1
  const at = len[i0] + e * (len[i1] - len[i0])
  const f = i1 === i0 + 1 ? (i0 + e) / n : p.getUtoTmapping(at / len[n], at)
  p.getPoint(f, pos)
  l.getPoint(f, look)
}

/* ------------------------------------------------------------- textures */
function rng(seed: number) {
  let s = seed >>> 0
  return () => ((s = (s * 1664525 + 1013904223) >>> 0), s / 4294967296)
}
const loadImg = (src: string) =>
  new Promise<HTMLImageElement | null>((res) => {
    const im = new Image()
    im.decoding = 'async'
    im.onload = () => res(im)
    im.onerror = () => res(null)
    im.src = src
  })

/** soft radial blob, for glows and wall washes */
function radial(size = 256, inner = 'rgba(255,255,255,1)') {
  const c = document.createElement('canvas')
  c.width = c.height = size
  const g = c.getContext('2d')!
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2)
  gr.addColorStop(0, inner)
  gr.addColorStop(0.35, 'rgba(255,255,255,0.35)')
  gr.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = gr
  g.fillRect(0, 0, size, size)
  return c
}

/** the HQ's images: the original logo, the IP logos and the two posters */
export async function loadHqAssets(base: string) {
  try {
    await document.fonts?.ready
  } catch {
    /* fallback fonts */
  }
  const [logoImg, ...rest] = await Promise.all([
    loadImg(`${base}img/rainlife-media-logo.jpg`),
    ...IPS.map((ip) => loadImg(ipImage(ip, ip.logo))),
    loadImg(`${base}img/ips/rangrez-holi/loop-poster.webp`),
    loadImg(`${base}img/ideas/winteryard-santa-poster.webp`),
  ])
  const ipLogos = rest.slice(0, IPS.length)
  const holiPoster = rest[IPS.length]
  const wyPoster = rest[IPS.length + 1]

  return { logoImg, ipLogos, holiPoster, wyPoster }
}
export type HqAssets = Awaited<ReturnType<typeof loadHqAssets>>

/**
 * Builds the HQ into `parent` (its own coordinates: the facade at z = 0 facing +z, the
 * rooms running down −z). `rooms` = how many rooms behind the plaza to furnish: the walk
 * builds all seven; the festival grounds show the same building with just its lobby.
 */
export function buildHq(
  parent: THREE.Object3D,
  { aniso, mobile, assets, rooms = 7, lights }: { aniso: number; mobile: boolean; assets: HqAssets; rooms?: number; lights?: number },
) {
  const { logoImg, ipLogos, holiPoster, wyPoster } = assets
  /* ---------------------------------------------------- shared bits */
  const textures: THREE.Texture[] = []
  const dynamic: { tick: (t: number, dt: number) => void }[] = []
  /** where the walk's camera is, which way it faces, the pointer's ray (null when it is off
   * the canvas) and its tap count; `hover`: what the pointer is over, for the cursor's label */
  const view = { cam: new THREE.Vector3(0, -99, 0), quat: new THREE.Quaternion(), ray: null as THREE.Ray | null, clicks: 0, hover: '' }
  const tex = (w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    draw(c.getContext('2d')!, w, h)
    const t = new THREE.CanvasTexture(c)
    if (srgb) t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = aniso
    textures.push(t)
    return t
  }
  const imgTex = (im: CanvasImageSource | null, sx = 0, sy = 0, sw = 0, sh = 0, w = 1024) => {
    if (!im) return null
    const iw = sw || (im as HTMLImageElement).naturalWidth
    const ih = sh || (im as HTMLImageElement).naturalHeight
    return tex(w, Math.round((w * ih) / iw), (g, cw, ch) => g.drawImage(im, sx, sy, iw, ih, 0, 0, cw, ch))
  }
  const logoT = imgTex(logoImg, 51, 179, 402, 135, 1206)
  const glowTex = new THREE.CanvasTexture(radial())
  textures.push(glowTex)

  const std = (color: string, roughness = 0.6, metalness = 0.1, extra: THREE.MeshStandardMaterialParameters = {}) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, ...extra })
  const emit = (color: string, k = 1) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false })
  // warm walnut: broad, soft grain (nothing fine enough to shimmer at a distance)
  const woodTex = tex(512, 512, (g, w, h) => {
    g.fillStyle = '#5b3520'
    g.fillRect(0, 0, w, h)
    const r = rng(41)
    g.filter = 'blur(3px)'
    for (let y = -10; y < h + 10; y += 6 + r() * 10) {
      const l = 0.75 + r() * 0.5
      g.strokeStyle = `rgba(${Math.round(110 * l)},${Math.round(66 * l)},${Math.round(38 * l)},0.55)`
      g.lineWidth = 3 + r() * 7
      g.beginPath()
      for (let x = -10; x <= w + 10; x += 16) g.lineTo(x, y + Math.sin(x * 0.012 + y * 0.05) * 5 + Math.sin(x * 0.04 + y) * 1.5)
      g.stroke()
    }
    g.filter = 'none'
  })
  woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping
  woodTex.repeat.set(1.5, 1)
  const phys = (p: THREE.MeshPhysicalMaterialParameters) => new THREE.MeshPhysicalMaterial(p)
  // upholstery: a soft sheen at the edges, as woven fabric catches the light
  const fabric = (color: string, sheenColor: string) => phys({ color, roughness: 0.92, metalness: 0, sheen: 1, sheenRoughness: 0.5, sheenColor })
  const M = {
    // polished floor: a clear lacquer over dark resin, so the room's lights glint in it
    floor: phys({ color: '#0b0c10', roughness: 0.45, metalness: 0.2, clearcoat: 1, clearcoatRoughness: 0.12 }),
    floorPlaza: std('#101218', 0.38, 0.35),
    wall: std('#2c2e36', 0.75, 0.05),
    wallLight: std('#d8d6cf', 0.55, 0.02),
    panel: std('#363943', 0.45, 0.35),
    ceil: std('#121318', 0.9),
    roof: std('#0d0e11', 0.95, 0.02), // a matte membrane, seen from the drone and the terrace
    metal: std('#3a3c44', 0.3, 0.9),
    dark: std('#0a0a0d', 0.45, 0.4),
    white: std('#e9e7e1', 0.28, 0.05),
    walnut: phys({ map: woodTex, color: '#ffffff', roughness: 0.55, clearcoat: 0.35, clearcoatRoughness: 0.35 }),
    felt: std('#23262f', 0.95),
    fabric: fabric('#2c2f3b', '#9aa0bd'),
    fabricWarm: fabric('#3b3029', '#c9b49a'),
    fabricLime: fabric('#2f3a20', '#9cc26a'),
    leaf: std('#1f5a32', 0.55, 0.0, { side: THREE.DoubleSide }),
    leaf2: std('#2c7040', 0.55, 0.0, { side: THREE.DoubleSide }),
    pot: std('#c9c3b6', 0.7),
    glass: new THREE.MeshPhysicalMaterial({ color: '#a8c4d8', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide }),
    frost: new THREE.MeshPhysicalMaterial({ color: '#cfe3ff', roughness: 0.35, metalness: 0, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }),
    strip: emit('#fff3e0', 1.1),
    lime: emit(LIME, 1.05),
    cyan: emit(CYAN, 1.05),
    violet: emit(VIOLET, 1.2),
    pink: emit(PINK, 1.05),
    warm: emit(WARM, 1.0),
  }
  const accentMat: Record<string, THREE.MeshBasicMaterial> = { [LIME]: M.lime, [CYAN]: M.cyan, [VIOLET]: M.violet, [PINK]: M.pink, [WARM]: M.warm }

  /* static meshes are merged per material at the end (one draw each) */
  const statics = new THREE.Group()
  const dyn = new THREE.Group()
  parent.add(statics, dyn)

  const place = (m: THREE.Object3D, p: V3, ry = 0, parent: THREE.Object3D = statics) => {
    m.position.set(...p)
    m.rotation.y = ry
    parent.add(m)
    return m
  }
  const box = (w: number, h: number, d: number, mat: THREE.Material, p: V3, ry = 0, parent?: THREE.Object3D) =>
    place(new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat), p, ry, parent) as THREE.Mesh
  const rbox = (w: number, h: number, d: number, r: number, mat: THREE.Material, p: V3, ry = 0, parent?: THREE.Object3D) =>
    place(new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat), p, ry, parent) as THREE.Mesh
  const cyl = (rt: number, rb: number, h: number, mat: THREE.Material, p: V3, seg = 32, parent?: THREE.Object3D) =>
    place(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat), p, 0, parent) as THREE.Mesh
  const plane = (w: number, h: number, mat: THREE.Material, p: V3, ry = 0, parent?: THREE.Object3D) =>
    place(new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat), p, ry, parent) as THREE.Mesh
  /** an unlit image/text panel (feeds the bloom a little) */
  const shown = (t: THREE.Texture | null, w: number, h: number, p: V3, ry = 0, k = 1, parent?: THREE.Object3D) => {
    if (!t) return null
    const m = new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(k, k, k), toneMapped: false })
    return plane(w, h, m, p, ry, parent)
  }
  /** a soft glow sprite/wash on a wall */
  const wash = (color: string, w: number, h: number, p: V3, ry = 0, k = 0.5) => {
    const m = new THREE.MeshBasicMaterial({
      map: glowTex,
      color: new THREE.Color(color).multiplyScalar(k),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    })
    return plane(w, h, m, p, ry, dyn) // additive: kept out of the merge
  }

  /* ---------------------------------------------------- text */
  const text = (
    lines: string[],
    { size = 120, color = PAPER, weight = 800, align = 'left' as CanvasTextAlign, track = 0, w = 2048, sub = '', subColor = LIME, upper = false } = {},
  ) => {
    const lh = size * 1.08
    const H = Math.ceil(lines.length * lh + (sub ? size * 0.9 : 0) + size * 0.35)
    const t = tex(w, H, (g) => {
      g.textBaseline = 'top'
      g.textAlign = align
      const x = align === 'center' ? w / 2 : align === 'right' ? w - 8 : 8
      let y = 8
      if (sub) {
        g.font = `600 ${Math.round(size * 0.36)}px ${FONT}`
        g.fillStyle = subColor
        ;(g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${Math.round(size * 0.06)}px`
        g.fillText(sub.toUpperCase(), x, y)
        y += size * 0.9
      }
      ;(g as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${track}px`
      g.font = `${weight} ${size}px ${FONT}`
      g.fillStyle = color
      for (const l of lines) {
        g.fillText(upper ? l.toUpperCase() : l, x, y)
        y += lh
      }
    })
    return { t, aspect: w / H }
  }
  const sign = (lines: string[], width: number, p: V3, ry: number, o: Parameters<typeof text>[1] = {}, k = 1.2) => {
    const { t, aspect } = text(lines, o)
    const m = new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(k, k, k), toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })
    return plane(width, width / aspect, m, p, ry, dyn)
  }

  /** text that glows on glass: additive, so only the letters show */
  const glyphs = (t: THREE.Texture, w: number, h: number, p: V3, parent: THREE.Object3D, k = 1) =>
    plane(w, h, new THREE.MeshBasicMaterial({ map: t, color: new THREE.Color(k, k, k), toneMapped: false, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }), p, 0, parent)

  /* ---------------------------------------------------- holograms */
  const holoMat = (map: THREE.Texture, tint: string, mixTint = 0.35, k = 1) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { map: { value: map }, tint: { value: new THREE.Color(tint) }, uMix: { value: mixTint }, uTime: { value: 0 }, uK: { value: k } },
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
      fragmentShader: /* glsl */ `
        uniform sampler2D map; uniform vec3 tint; uniform float uMix, uTime, uK; varying vec2 vUv;
        void main(){
          vec4 t = texture2D(map, vUv);
          float m = max(t.r, max(t.g, t.b));
          float a = t.a * smoothstep(0.04, 0.2, m);
          vec3 c = mix(t.rgb, tint * (0.35 + 0.9 * m), uMix);
          // wide, slow light bands and one soft sweep rising through it: never a flicker
          float band = 0.88 + 0.12 * sin(vUv.y * 22.0 - uTime * 0.9);
          float sw = exp(-pow((fract(uTime * 0.11) * 1.4 - 0.2 - vUv.y) * 5.0, 2.0)) * 0.45;
          float e = smoothstep(0.0, 0.05, vUv.x) * smoothstep(1.0, 0.95, vUv.x) * smoothstep(0.0, 0.05, vUv.y) * smoothstep(1.0, 0.95, vUv.y);
          gl_FragColor = vec4(c * (band + sw) * uK * 1.05, a * e * (0.7 + sw) * uK);
          #include <colorspace_fragment>
        }`,
    })
  const holoMats: THREE.ShaderMaterial[] = []
  /** a projector puck with a cone of light and an image floating over it, swaying slowly */
  const holo = (map: THREE.Texture | null, w: number, h: number, p: V3, tint: string, opts: { ry?: number; mix?: number; rings?: boolean; puck?: boolean; k?: number; cone?: number; coneR?: number } = {}) => {
    const g = new THREE.Group()
    g.position.set(...p)
    g.userData.keep = true // a hologram is a set piece, never cleared out of the way
    dyn.add(g)
    const lift = opts.puck === false ? 0 : 0.25
    if (opts.puck !== false) {
      const pk = cyl(0.5, 0.58, 0.14, M.metal, [0, 0.07, 0], 40, g)
      pk.castShadow = false
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.46, 0.025, 8, 48), accentMat[tint] ?? emit(tint, 1.8))
      ring.rotation.x = Math.PI / 2
      ring.position.y = 0.15
      g.add(ring)
      // the cone of light up to the image
      const coneMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { c: { value: new THREE.Color(tint) } },
        vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: /* glsl */ `uniform vec3 c; varying vec2 vUv; void main(){ float a = (1.0 - vUv.y) * (1.0 - vUv.y) * 0.08; gl_FragColor = vec4(c * a * 1.6, a); }`,
      })
      const ch = opts.cone ?? h * 0.5 + lift
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(opts.coneR ?? w * 0.42, 0.42, ch, 40, 1, true), coneMat)
      cone.position.y = 0.15 + ch / 2
      g.add(cone)
    }
    const pivot = new THREE.Group()
    pivot.position.y = lift + h * 0.5 + 0.2 + (opts.puck === false ? 0 : 0.15)
    pivot.rotation.y = opts.ry ?? 0
    g.add(pivot)
    if (map) {
      const mat = holoMat(map, tint, opts.mix ?? 0.35, opts.k ?? 1)
      holoMats.push(mat)
      const img = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat)
      pivot.add(img)
    }
    const rings: THREE.Mesh[] = []
    if (opts.rings) {
      for (let r = 0; r < 2; r++) {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(w * (0.55 + r * 0.12), 0.02, 8, 96), accentMat[tint] ?? emit(tint, 1.6))
        ring.rotation.x = Math.PI / 2 + (r ? 0.35 : -0.25)
        pivot.add(ring)
        rings.push(ring)
      }
    }
    const seed = p[0] * 0.7 + p[2] * 0.13
    const base0 = opts.ry ?? 0
    dynamic.push({
      tick: (t) => {
        pivot.rotation.y = base0 + Math.sin(t * 0.35 + seed) * 0.28
        pivot.position.y = lift + h * 0.5 + 0.35 + Math.sin(t * 0.8 + seed) * 0.05
        rings.forEach((r, j) => (r.rotation.z = t * (j ? -0.25 : 0.18)))
      },
    })
    return g
  }

  /* ---------------------------------------------------- decor kit */
  const ART_PAL = [
    ['#0c0d12', LIME, '#2f6b3a', PAPER],
    ['#0e0b16', VIOLET, PINK, '#ffd9a8'],
    ['#0a1016', CYAN, '#1d3b57', PAPER],
    ['#120b0a', WARM, '#c23a2b', '#f1dfc0'],
    ['#efece4', '#141414', LIME, '#7b7b74'],
  ]
  /** abstract artwork for the frames (decoration only, not presented as anyone's work) */
  const art = (seed: number) => {
    const r = rng(seed * 977 + 13)
    const pal = ART_PAL[seed % ART_PAL.length]
    const kind = seed % 4
    return tex(512, 640, (g, w, h) => {
      g.fillStyle = pal[0]
      g.fillRect(0, 0, w, h)
      if (kind === 0) {
        // soft orbs
        for (let i = 0; i < 5; i++) {
          const x = r() * w
          const y = r() * h
          const rad = 120 + r() * 220
          const gr = g.createRadialGradient(x, y, 0, x, y, rad)
          gr.addColorStop(0, pal[1 + (i % 3)])
          gr.addColorStop(1, 'rgba(0,0,0,0)')
          g.globalAlpha = 0.75
          g.fillStyle = gr
          g.fillRect(0, 0, w, h)
        }
      } else if (kind === 1) {
        // flowing ribbons
        g.lineCap = 'round'
        for (let i = 0; i < 9; i++) {
          g.strokeStyle = pal[1 + (i % 3)]
          g.globalAlpha = 0.85
          g.lineWidth = 10 + r() * 16
          g.beginPath()
          const y0 = 80 + i * 55
          for (let x = -10; x <= w + 10; x += 8) g.lineTo(x, y0 + Math.sin(x * 0.012 + i * 0.6) * (40 + i * 4))
          g.stroke()
        }
      } else if (kind === 2) {
        // bauhaus
        for (let i = 0; i < 7; i++) {
          g.fillStyle = pal[1 + (i % 3)]
          g.globalAlpha = 0.95
          const s = 80 + r() * 180
          const x = r() * (w - s)
          const y = r() * (h - s)
          if (r() < 0.5) {
            g.beginPath()
            g.arc(x + s / 2, y + s / 2, s / 2, 0, Math.PI * (r() < 0.5 ? 1 : 2))
            g.fill()
          } else g.fillRect(x, y, s, s * 0.6)
        }
      } else {
        // concentric arcs
        g.lineWidth = 18
        for (let i = 0; i < 12; i++) {
          g.strokeStyle = pal[1 + (i % 3)]
          g.globalAlpha = 0.9 - i * 0.05
          g.beginPath()
          g.arc(w * 0.5, h * 0.62, 40 + i * 30, Math.PI, Math.PI * 2)
          g.stroke()
        }
      }
      g.globalAlpha = 1
    })
  }
  let artSeed = 1
  /** a framed piece with a picture light above it and a soft wash on the wall */
  const framed = (map: THREE.Texture | null, w: number, h: number, p: V3, ry: number, wall = '#ffe7c4') => {
    const t = map ?? art(artSeed++)
    const g = new THREE.Group()
    box(w + 0.16, h + 0.16, 0.06, M.dark, [0, 0, 0], 0, g)
    box(w + 0.04, h + 0.04, 0.065, M.white, [0, 0, 0.005], 0, g)
    plane(w, h, new THREE.MeshStandardMaterial({ map: t, roughness: 0.6, emissive: '#ffffff', emissiveMap: t, emissiveIntensity: 0.35 }), [0, 0, 0.04], 0, g)
    box(w * 0.5, 0.05, 0.12, M.metal, [0, h / 2 + 0.22, 0.1], 0, g)
    box(w * 0.46, 0.02, 0.02, M.strip, [0, h / 2 + 0.2, 0.16], 0, g)
    g.position.set(...p)
    g.rotation.y = ry
    statics.add(g)
    const n = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry))
    wash(wall, w * 2.2, h * 1.6, [p[0] + n.x * 0.02, p[1] + 0.1, p[2] + n.z * 0.02], ry, 0.22)
  }
  /** a potted plant: a ceramic pot and a fan of broad leaves */
  const plant = (p: V3, s = 1) => {
    const g = new THREE.Group()
    cyl(0.28 * s, 0.22 * s, 0.6 * s, M.pot, [0, 0.3 * s, 0], 24, g)
    const r = rng(Math.round(p[0] * 31 + p[2] * 17))
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + r()
      const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.26 * s, 10, 6), i % 2 ? M.leaf : M.leaf2)
      leaf.scale.set(0.45, 0.06, 1.25)
      leaf.position.set(Math.sin(a) * 0.32 * s, (0.75 + r() * 0.6) * s, Math.cos(a) * 0.32 * s)
      leaf.rotation.set(-0.5 - r() * 0.4, a, 0)
      g.add(leaf)
      cyl(0.012 * s, 0.015 * s, 0.6 * s, M.leaf, [Math.sin(a) * 0.15 * s, 0.75 * s, Math.cos(a) * 0.15 * s], 5, g)
    }
    g.position.set(...p)
    statics.add(g)
  }
  const sofa = (p: V3, ry: number, len = 2.4, mat = M.fabric) => {
    const g = new THREE.Group()
    rbox(len, 0.42, 0.95, 0.1, mat, [0, 0.32, 0], 0, g)
    rbox(len, 0.55, 0.22, 0.08, mat, [0, 0.72, -0.4], 0, g)
    rbox(0.22, 0.4, 0.95, 0.08, mat, [-len / 2 + 0.11, 0.6, 0], 0, g)
    rbox(0.22, 0.4, 0.95, 0.08, mat, [len / 2 - 0.11, 0.6, 0], 0, g)
    box(len - 0.1, 0.08, 0.85, M.dark, [0, 0.06, 0], 0, g)
    g.position.set(...p)
    g.rotation.y = ry
    statics.add(g)
  }
  const chair = (p: V3, ry: number, mat = M.fabric) => {
    const g = new THREE.Group()
    rbox(0.55, 0.12, 0.55, 0.05, mat, [0, 0.48, 0], 0, g)
    rbox(0.55, 0.55, 0.1, 0.05, mat, [0, 0.8, -0.24], 0, g)
    cyl(0.03, 0.03, 0.42, M.metal, [0, 0.24, 0], 8, g)
    cyl(0.28, 0.28, 0.03, M.metal, [0, 0.02, 0], 20, g)
    g.position.set(...p)
    g.rotation.y = ry
    statics.add(g)
  }
  /** an abstract interface for screens: soft charts and waveforms, no fake numbers */
  const uiTex = (accent: string, seed: number) =>
    tex(640, 400, (g, w, h) => {
      const r = rng(seed)
      g.fillStyle = '#07090e'
      g.fillRect(0, 0, w, h)
      g.fillStyle = 'rgba(255,255,255,0.05)'
      g.fillRect(16, 16, w - 32, 40)
      g.fillStyle = accent
      g.fillRect(28, 30, 80, 12)
      g.lineWidth = 5
      g.strokeStyle = accent
      g.beginPath()
      for (let x = 0; x < w - 60; x += 10) g.lineTo(30 + x, 200 - Math.sin(x * 0.02 + seed) * 50 - r() * 20)
      g.stroke()
      for (let i = 0; i < 9; i++) {
        g.fillStyle = i % 3 ? 'rgba(255,255,255,0.22)' : accent
        const bh = 30 + r() * 90
        g.fillRect(40 + i * 62, h - 30 - bh, 36, bh)
      }
    })
  const screen = (w: number, h: number, accent: string, seed: number, p: V3, ry: number) => {
    const g = new THREE.Group()
    box(w + 0.06, h + 0.06, 0.05, M.dark, [0, 0, 0], 0, g)
    shown(uiTex(accent, seed), w, h, [0, 0, 0.03], 0, 1.1, g)
    g.position.set(...p)
    g.rotation.y = ry
    statics.add(g)
  }
  const desk = (p: V3, ry: number, accent: string, seed: number) => {
    const g = new THREE.Group()
    rbox(1.8, 0.06, 0.85, 0.02, M.white, [0, 0.74, 0], 0, g)
    box(0.06, 0.72, 0.7, M.metal, [-0.82, 0.37, 0], 0, g)
    box(0.06, 0.72, 0.7, M.metal, [0.82, 0.37, 0], 0, g)
    box(1.7, 0.02, 0.02, accentMat[accent] ?? M.strip, [0, 0.7, 0.42], 0, g)
    g.position.set(...p)
    g.rotation.y = ry
    statics.add(g)
    const n = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry))
    const back = new THREE.Vector3(p[0], 0, p[2]).addScaledVector(n, -0.3)
    screen(0.9, 0.52, accent, seed, [back.x, 1.12, back.z], ry)
    box(0.04, 0.3, 0.04, M.metal, [back.x - n.x * 0.04, 0.9, back.z - n.z * 0.04], ry)
    chair([p[0] + n.x * 0.75, 0, p[2] + n.z * 0.75], ry + Math.PI)
  }

  /* ---------------------------------------------------- the shell */
  const wallZ = (z: number, h: number, door = true, mat = M.wall, g?: THREE.Object3D) => {
    const dw = 3.2
    const dh = 3.3
    if (!door) return void box(W * 2, h, 0.3, mat, [0, h / 2, z], 0, g)
    box(W - dw / 2, h, 0.3, mat, [-(W + dw / 2) / 2, h / 2, z], 0, g)
    box(W - dw / 2, h, 0.3, mat, [(W + dw / 2) / 2, h / 2, z], 0, g)
    box(dw, h - dh, 0.3, mat, [0, dh + (h - dh) / 2, z], 0, g)
    // a lit portal frame round the door
    box(dw + 0.2, 0.08, 0.36, M.strip, [0, dh + 0.04, z], 0, g)
    box(0.08, dh, 0.36, M.strip, [-dw / 2 - 0.06, dh / 2, z], 0, g)
    box(0.08, dh, 0.36, M.strip, [dw / 2 + 0.06, dh / 2, z], 0, g)
  }
  const room = (i: number, accent: string, am: THREE.Material = accentMat[accent]) => {
    const h = HEIGHT[i]
    const t = zTop(i)
    const b = zBot(i)
    const m = zMid(i)
    plane(W * 2, D, M.floor, [0, 0, m], 0).rotation.x = -Math.PI / 2
    // the brand room's ceiling and roof are open over the stair up to the roof terrace
    const well = i === 7 && rooms >= 7 ? WELL : null
    for (const [x0, x1, z0, z1] of rectLess(-W, W, b, t, well)) {
      const c = plane(x1 - x0, z1 - z0, M.ceil, [(x0 + x1) / 2, h, (z0 + z1) / 2], 0)
      c.rotation.x = Math.PI / 2
    }
    box(0.3, h, D, M.wall, [-W - 0.15, h / 2, m])
    box(0.3, h, D, M.wall, [W + 0.15, h / 2, m])
    if (i < rooms) wallZ(b, h, true)
    else wallZ(b, h, false, i === 7 ? M.wallLight : M.wall)
    // the roof (seen from the drone), clear of the ceiling so the two never fight
    for (const [x0, x1, z0, z1] of rectLess(-W - 0.3, W + 0.3, b - 0.15, t + 0.15, well))
      box(x1 - x0, 0.3, z1 - z0, M.roof, [(x0 + x1) / 2, h + 0.18, (z0 + z1) / 2])
    if (well) {
      // the well's lining: a deep dark collar with a warm light line round its rim
      const { x0, x1, z0, z1 } = well
      for (const [w, d, x, z] of [
        [x1 - x0, 0.06, (x0 + x1) / 2, z0],
        [x1 - x0, 0.06, (x0 + x1) / 2, z1],
        [0.06, z1 - z0, x0, (z0 + z1) / 2],
      ] as const) {
        box(w, 0.36, d, M.dark, [x, h + 0.15, z])
        box(Math.max(w, 0.08), 0.05, Math.max(d, 0.08), M.strip, [x, h - 0.04, z])
      }
    }
    // ceiling: two long light lines and a recessed accent cove along each wall
    for (const x of [-3, 3]) box(0.14, 0.05, D - 2, M.strip, [x, h - 0.03, m])
    for (const s of [-1, 1]) {
      box(0.06, 0.06, D - 0.4, am, [s * (W - 0.05), h - 0.35, m])
      if (s === SIDE(i)) box(0.05, 0.05, D - 0.4, am, [s * (W - 0.05), 0.06, m]) // floor skirting light
    }
    // wide wall panels with deep seams on both sides (wide enough never to shimmer)
    for (const s of [-1, 1])
      for (let z = t - 1.5; z > b + 1; z -= 3) box(0.06, h - 1.2, 2.9, M.panel, [s * (W - 0.03), h / 2, z])
    // warm uplights washing both walls, so the room reads in depth
    for (const s of [-1, 1])
      for (let z = t - 2; z > b + 1; z -= 4) {
        wash('#ffdcb0', 3.2, h * 1.1, [s * (W - 0.12), h * 0.4, z], -s * Math.PI / 2, 0.3)
        box(0.3, 0.06, 0.16, M.strip, [s * (W - 0.12), 0.04, z])
      }
    // a floor inlay running down the middle
    box(1.2, 0.01, D - 1, std('#121620', 0.15, 0.8), [0, 0.006, m])
  }

  /* ================================================================ plaza */
  // a dark stone building with a full-height glass front: the lobby glows through it, the
  // original logo is backlit on the stone band over the doors, planted trees either side
  const stone = std('#1c1d21', 0.55, 0.08)
  const stoneDark = std('#121317', 0.42, 0.12)
  const blackMetal = std('#0b0c0e', 0.35, 0.8)
  /** a small tree: a slim trunk under a loose crown of leaf clusters */
  const tree = (p: V3, s = 1) => {
    const g = new THREE.Group()
    cyl(0.05 * s, 0.08 * s, 1.7 * s, M.walnut, [0, 0.85 * s, 0], 8, g)
    const r = rng(Math.round(p[0] * 13 + p[2] * 7) + 3)
    for (let n = 0; n < 16; n++) {
      const a = r() * Math.PI * 2
      const rr = (0.1 + r() * 0.55) * s
      const m = new THREE.Mesh(new THREE.IcosahedronGeometry((0.2 + r() * 0.16) * s, 1), n % 2 ? M.leaf : M.leaf2)
      m.position.set(Math.cos(a) * rr, (1.5 + r() * 1.1) * s, Math.sin(a) * rr)
      m.scale.set(1, 0.7, 1)
      m.rotation.set(r(), r() * 3, r())
      g.add(m)
    }
    g.position.set(...p)
    statics.add(g)
  }
  /** a stone planter, lit from its foot */
  const planter = (w: number, d: number, h: number, x: number, z: number) => {
    box(w, h, d, stoneDark, [x, h / 2, z])
    box(w - 0.12, 0.04, d - 0.12, std('#17120d', 0.95), [x, h - 0.01, z])
    box(w * 0.7, 0.04, 0.06, M.strip, [x, 0.03, z + d / 2 + 0.05])
    wash('#ffe2bf', w * 1.2, h * 1.6, [x, h * 0.6, z + d / 2 + 0.02], 0, 0.14)
  }
  {
    const fh = 7.2 // the storefront's height
    const band = 2.4 // the stone band carrying the logo
    // the forecourt: polished dark stone
    const g = plane(44, 30, std('#0e0f12', 0.16, 0.55), [0, 0, 13])
    g.rotation.x = -Math.PI / 2
    // stone piers either side of the glass, the mass of the building above
    for (const sx of [-1, 1]) box(5, fh, 1.2, stone, [sx * 10.5, fh / 2, -0.4])
    box(26, band, 3.2, stoneDark, [0, fh + band / 2, 1.4]) // the band, deep enough to shade the doors
    box(26, 9, 6, stone, [0, fh + band + 4.5, -2.8])
    // the upper floor: tall dark glass behind slim vertical fins, grazed by a soft light
    const top0 = fh + band
    plane(22, 7.4, std('#07080b', 0.12, 0.85), [0, top0 + 4.4, 0.21])
    for (let x = -10.45; x <= 10.5; x += 1.1) box(0.22, 7.6, 0.36, blackMetal, [x, top0 + 4.4, 0.4])
    wash('#ffe2bf', 24, 8, [0, top0 + 3.6, 0.62], 0, 0.05)
    box(22.4, 0.3, 0.5, blackMetal, [0, top0 + 0.75, 0.45])
    box(22.4, 0.3, 0.5, blackMetal, [0, top0 + 8.1, 0.45])
    // the upper floor carries the name big: the original logo (as supplied, its own
    // proportions), backlit on a black plate standing proud of the fins, a lime rule under it
    if (logoT) {
      const lw = 12
      const lh = (lw * 135) / 402
      rbox(lw + 1.6, lh + 1.2, 0.16, 0.05, std('#060709', 0.4, 0.4), [0, top0 + 4.4, 0.72], 0)
      shown(logoT, lw, lh, [0, top0 + 4.45, 0.81], 0, 1.25)
      box(lw * 0.5, 0.06, 0.04, M.lime, [0, top0 + 4.4 - (lh + 1.2) / 2 + 0.3, 0.82])
      wash('#ffffff', lw + 8, lh + 6, [0, top0 + 4.4, 0.66], 0, 0.06)
    }
    // the soffit over the doors: a row of warm downlights and a lit front edge
    for (let x = -10.8; x <= 10.9; x += 2.4)
      for (const z of [0.9, 2.2]) cyl(0.1, 0.1, 0.02, M.strip, [x, fh - 0.01, z], 16)
    box(25, 0.05, 0.05, M.strip, [0, fh - 0.03, 2.98])
    // (the logo is on the upper floor, big: the band over the doors stays plain stone)
    // the glass front, slim black frames, the middle pair of doors standing open
    for (const sx of [-1, 1]) plane(6.3, fh, M.glass, [sx * 4.85, fh / 2, 0.2])
    for (const x of [-8, -4.8, -1.7, 1.7, 4.8, 8]) box(0.14, fh, 0.18, blackMetal, [x, fh / 2, 0.2])
    box(16.2, 0.14, 0.2, blackMetal, [0, fh - 0.07, 0.2])
    box(16.2, 0.08, 0.2, blackMetal, [0, 0.04, 0.2])
    box(3.4, 0.14, 0.2, blackMetal, [0, 6.1, 0.2]) // the door head
    for (const sx of [-1, 1]) {
      const leaf = new THREE.Group()
      const w = 1.62
      plane(w - 0.1, 5.9, M.glass, [(-sx * w) / 2, 3.0, 0], 0, leaf)
      box(0.08, 5.95, 0.08, blackMetal, [-sx * (w - 0.04), 3.0, 0], 0, leaf)
      box(0.08, 5.95, 0.08, blackMetal, [-sx * 0.04, 3.0, 0], 0, leaf)
      box(w, 0.1, 0.08, blackMetal, [(-sx * w) / 2, 0.08, 0], 0, leaf)
      box(w, 0.08, 0.08, blackMetal, [(-sx * w) / 2, 5.93, 0], 0, leaf)
      box(0.04, 1.4, 0.06, M.metal, [-sx * (w - 0.25), 3.0, 0.08], 0, leaf) // the pull
      leaf.position.set(sx * 1.7, 0, 0.2)
      leaf.rotation.y = -sx * Math.PI * 0.44 // swung in
      statics.add(leaf)
    }
    // planted trees either side, low planters at the corners of the glass
    for (const sx of [-1, 1]) {
      planter(1.8, 1.8, 1.0, sx * 12.2, 3.2)
      tree([sx * 12.2, 1.0, 3.2], 1.5)
      planter(1.3, 1.1, 0.8, sx * 7.0, 1.4)
      plant([sx * 7.0, 0.8, 1.4], 1.0)
      wash('#ffe2bf', 3, 6.5, [sx * 10.5, 3.2, 0.22], 0, 0.1) // light grazing the piers
    }
    tree([-13.2, 0, -0.6], 1.9)
    tree([13.4, 0, -0.2], 1.7)
    // the red carpet: from out on the forecourt straight in through the open doors, brass
    // edged, lined both sides by brass stanchions and soft red velvet ropes
    {
      const z0 = 0.35 // the door's threshold
      const z1 = 26 // out across the forecourt
      const L = z1 - z0
      const cw = 2.8
      const zc = (z0 + z1) / 2
      const brass = std('#b8955c', 0.3, 0.9)
      const velvet = std('#5c0a12', 0.85, 0)
      box(cw, 0.014, L, std('#8c111b', 0.95, 0), [0, 0.008, zc])
      for (const sx of [-1, 1]) box(0.07, 0.018, L, brass, [sx * (cw / 2 + 0.02), 0.009, zc])
      // a warm pool down its length, so it reads at night
      const pool = wash('#ffd9b0', cw + 2, L, [0, 0.03, zc], 0, 0.07)
      pool.rotation.x = -Math.PI / 2
      const posts: number[] = []
      for (let z = 1.6; z <= 17.2; z += 2.6) posts.push(z)
      for (const sx of [-1, 1]) {
        const x = sx * (cw / 2 + 0.45)
        for (const z of posts) {
          cyl(0.16, 0.18, 0.04, brass, [x, 0.02, z], 20)
          cyl(0.022, 0.022, 0.92, brass, [x, 0.48, z], 10)
          const top = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 8), brass)
          top.position.set(x, 0.97, z)
          statics.add(top)
        }
        // the ropes hang in a soft curve between the posts
        for (let n = 0; n < posts.length - 1; n++) {
          const a = new THREE.Vector3(x, 0.9, posts[n] + 0.04)
          const b = new THREE.Vector3(x, 0.9, posts[n + 1] - 0.04)
          const mid = a.clone().lerp(b, 0.5)
          mid.y -= 0.34
          const rope = new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 16, 0.022, 6, false), velvet)
          statics.add(rope)
        }
      }
    }
  }

  /* ================================================================ 1 lobby (About) */
  if (rooms >= 1) {
    const i = 1
    room(i, LIME)
    const t = zTop(i)
    const s = SIDE(i)
    const h = HEIGHT[i]
    // a warm polished stone floor that catches the light
    const fl = plane(W * 2, D, std('#2b2925', 0.2, 0.25), [0, 0.02, t - D / 2])
    fl.rotation.x = -Math.PI / 2
    // linear lights across the ceiling, and a lime cove where the ceiling meets each wall
    for (let z = t - 2.4; z > t - D + 1; z -= 3) box(W * 2 - 2.4, 0.04, 0.09, M.strip, [0, h - 0.03, z])
    for (const sx of [-1, 1]) box(0.08, 0.08, D - 0.6, M.lime, [sx * (W - 0.1), h - 0.08, t - D / 2])
    // reception: a faceted dark stone desk with a warm glow at its foot, the logo wall behind
    box(1.15, 1.08, 4.4, stoneDark, [s * 3.7, 0.54, t - 9.6])
    box(1.3, 0.06, 4.6, std('#1a1b1f', 0.25, 0.3), [s * 3.7, 1.11, t - 9.6])
    const facet = box(0.08, 1.0, 4.3, M.walnut, [s * 3.08, 0.52, t - 9.6]) // the visitor's side: warm walnut
    facet.rotation.z = s * 0.12
    box(0.04, 0.04, 4.2, M.strip, [s * 3.02, 0.03, t - 9.6])
    wash('#ffd9a8', 4.6, 1.2, [s * 3.0, 0.4, t - 9.6], -s * Math.PI / 2, 0.22)
    // logo wall: dark stone, the original logo backlit
    box(0.2, 4.4, 8, stoneDark, [s * (W - 0.15), 3.0, t - 9.6])
    if (logoT) shown(logoT, 5.6, (5.6 * 135) / 402, [s * (W - 0.27), 3.75, t - 9.6], -s * Math.PI / 2, 1.1)
    wash('#ffffff', 8, 4, [s * (W - 0.26), 3.4, t - 9.6], -s * Math.PI / 2, 0.06)
    sign(["Creativity isn't just what we do.", "It's how we think."], 4.4, [s * (W - 0.27), 2.35, t - 9.6], -s * Math.PI / 2, { size: 92, weight: 600, align: 'center', sub: 'Who we are' }, 1)
    for (const dz of [-1, 1]) cyl(0.05, 0.05, 1.6, M.strip, [s * 6.2, h - 0.8, t - 9.6 + dz * 1.4], 12) // pendants over the desk
    // a lounge by the glass: a long low sofa, a stone coffee table, a wall screen
    sofa([s * 6.9, 0, t - 3.6], -s * Math.PI / 2, 3.4, M.fabricWarm)
    sofa([s * 5.4, 0, t - 1.4], Math.PI, 2.0, M.fabricWarm)
    box(1.3, 0.38, 1.3, stoneDark, [s * 5.2, 0.19, t - 3.6])
    {
      const screenArt = tex(1024, 576, (g2, w, hh) => {
        g2.fillStyle = '#07080a'
        g2.fillRect(0, 0, w, hh)
        const gr = g2.createLinearGradient(0, hh, w, 0)
        gr.addColorStop(0, '#0d1206')
        gr.addColorStop(0.5, LIME)
        gr.addColorStop(1, '#0d1206')
        g2.fillStyle = gr
        g2.globalAlpha = 0.85
        g2.beginPath()
        g2.moveTo(w * 0.35, hh)
        g2.lineTo(w * 0.62, 0)
        g2.lineTo(w * 0.8, 0)
        g2.lineTo(w * 0.53, hh)
        g2.fill()
        g2.globalAlpha = 0.35
        g2.beginPath()
        g2.moveTo(w * 0.58, hh)
        g2.lineTo(w * 0.85, 0)
        g2.lineTo(w * 0.92, 0)
        g2.lineTo(w * 0.65, hh)
        g2.fill()
      })
      box(0.08, 1.9, 3.3, std('#050506', 0.3, 0.6), [s * (W - 0.06), 3.0, t - 3.6])
      shown(screenArt, 3.2, 1.8, [s * (W - 0.11), 3.0, t - 3.6], -s * Math.PI / 2, 0.9)
    }
    // a meeting table at the back
    box(1.1, 0.06, 2.8, std('#1a1b1f', 0.3, 0.3), [s * 4.6, 0.76, t - 15.4])
    for (const dz of [-0.9, 0.9]) box(0.08, 0.74, 0.08, blackMetal, [s * 4.6, 0.37, t - 15.4 + dz])
    for (const dz of [-0.9, 0, 0.9]) {
      chair([s * 3.7, 0, t - 15.4 + dz], s * Math.PI / 2)
      chair([s * 5.5, 0, t - 15.4 + dz], -s * Math.PI / 2)
    }
    // trees in stone planters by the glass and in the corners
    planter(1.0, 1.0, 0.7, s * 7.0, t - 0.9)
    tree([s * 7.0, 0.7, t - 0.9], 1.25)
    planter(1.0, 1.0, 0.7, s * 7.0, t - 17.0)
    tree([s * 7.0, 0.7, t - 17.0], 1.3)
    planter(1.0, 1.0, 0.7, s * 2.4, t - 12.4)
    plant([s * 2.4, 0.7, t - 12.4], 0.9)
  }

  /* ================================================================ 2 studio (Expertise) */
  if (rooms >= 2) {
    const i = 2
    room(i, CYAN)
    const t = zTop(i)
    const s = SIDE(i)
    sign(['Our expertise'], 3.6, [s * (W - 0.1), 4.3, t - 9], -s * Math.PI / 2, { size: 120, weight: 800, sub: 'What we do', subColor: CYAN }, 1.2)
    // five workstations along the feature wall
    SERVICES.forEach((_, n) => desk([s * 5.6, 0, t - 2.6 - n * 3.2], -s * Math.PI / 2, CYAN, n * 11 + 3))
    // the projector the expertise stands over as a hologram (the panel is the page's own words)
    {
      const P = PANELS[panelIndex('expertise')]
      if (P) {
        const { h } = panelPlace(P)
        const [x, y, z] = P.p
        const foot = y - h / 2
        holo(null, 3.2, h, [x, 0, z], CYAN, { cone: foot - 0.12, coneR: 1.5 })
        const halo = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.03, 8, 80), accentMat[CYAN] ?? emit(CYAN, 1.6))
        halo.rotation.x = Math.PI / 2
        place(halo, [x, foot - 0.04, z], 0, dyn)
        wash(CYAN, 6, 5, [x, y, z - 0.3], 0, 0.12)
      }
    }
    // frames on the opposite wall; the wall behind the hologram is left plain, so the
    // projected words read clean
    framed(null, 1.4, 1.8, [-s * (W - 0.12), 2.5, t - 4], s * Math.PI / 2)
    framed(null, 1.4, 1.8, [-s * (W - 0.12), 2.5, t - 16], s * Math.PI / 2)
    plant([-s * 6.9, 0, t - 1.4], 1.3)
    plant([s * 6.9, 0, t - 17], 1.3)
  }

  /* ================================================================ 3 screening room (Work) */
  if (rooms >= 3) {
    const i = 3
    room(i, LIME)
    const t = zTop(i)
    const s = SIDE(i)
    // the big screen the seats face: the work is shown on it (the panel is the page's own words)
    {
      const P = PANELS[panelIndex('work')]
      if (P) {
        const { w, h } = panelPlace(P)
        const [x, y, z] = P.p
        const sw = w + 0.5
        const sh = h + 0.5
        box(0.16, sh, sw, std('#040406', 0.5, 0.2), [x + 0.2, y, z])
        for (const dy of [-1, 1]) box(0.06, 0.05, sw, M.lime, [x + 0.1, y + (dy * sh) / 2, z])
        for (const dz of [-1, 1]) box(0.06, sh, 0.05, M.lime, [x + 0.1, y, z + (dz * sw) / 2])
        // a low stage under it
        box(1.4, 0.3, sw + 0.6, M.dark, [x - 0.2, 0.15, z])
        box(0.05, 0.04, sw + 0.6, M.lime, [x - 0.92, 0.3, z])
      }
    }
    wash(LIME, 12, 6, [s * (W - 0.4), 3, t - 9.5], -s * Math.PI / 2, 0.2)
    // three rising rows of seats facing it
    for (let r = 0; r < 3; r++) {
      const x = -s * (3.2 + r * 1.5)
      box(1.5, 0.3 * r + 0.02, 10, M.dark, [x, 0.15 * r, t - 9.5])
      box(0.05, 0.05, 9.6, M.lime, [x + s * 0.76, 0.3 * r + 0.02, t - 9.5])
      for (let n = 0; n < 6; n++) {
        const z = t - 5.4 - n * 1.65
        const g = new THREE.Group()
        rbox(0.7, 0.18, 0.7, 0.06, M.fabric, [0, 0.45, 0], 0, g)
        rbox(0.7, 0.7, 0.14, 0.06, M.fabric, [0, 0.8, -0.32], 0, g)
        rbox(0.1, 0.3, 0.6, 0.04, M.dark, [-0.4, 0.55, -0.02], 0, g)
        g.position.set(x, 0.3 * r, z)
        g.rotation.y = s * Math.PI / 2
        statics.add(g)
      }
    }
    framed(null, 1.2, 1.6, [-s * (W - 0.12), 2.6, t - 2.5], s * Math.PI / 2)
    framed(null, 1.2, 1.6, [-s * (W - 0.12), 2.6, t - 16.5], s * Math.PI / 2)
  }

  /* ================================================================ 4 IP hall (IPs) */
  if (rooms >= 4) {
    const i = 4
    // the room's LED lines run through every colour of the IPs in it (their logos' tones),
    // a slow wave travelling along them: no step, no flicker
    const ipCols = IPS.flatMap((ip) => ip.tones)
      .map((c) => new THREE.Color(c))
      .filter((c) => Math.max(c.r, c.g, c.b) > 0.5)
    const ipLed = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 }, uC: { value: ipCols } },
      vertexShader: /* glsl */ `varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: /* glsl */ `
        #define N ${ipCols.length}
        uniform vec3 uC[N]; uniform float uTime; varying vec3 vW;
        void main(){
          float u = fract((vW.x + vW.z) * 0.045 + vW.y * 0.08 - uTime * 0.035) * float(N);
          int a = int(floor(u));
          vec3 c = mix(uC[a], uC[(a + 1) % N], smoothstep(0.0, 1.0, fract(u)));
          gl_FragColor = vec4(c * 1.15, 1.0);
          #include <colorspace_fragment>
        }`,
    })
    dynamic.push({ tick: (tt) => (ipLed.uniforms.uTime.value = tt) })
    room(i, PINK, ipLed)
    const t = zTop(i)
    const s = SIDE(i)
    // the title over the holograms, on the wall behind them: a dark fascia, the words big
    // across it, the IPs' colour wave along its top and bottom edges
    {
      const zc = t - 9.2
      const nx = -s // into the room
      const wx = (d: number) => s * W + nx * d
      // high on the wall, so the IPs' panels (as they open over the holograms) never cover it
      const fy = 4.92
      box(0.06, 1.3, 10.4, std('#08090b', 0.85, 0), [wx(0.08), fy, zc])
      box(0.04, 0.05, 10.4, ipLed, [wx(0.12), fy - 0.65, zc])
      sign(['Our IPs'], 4.9, [wx(0.13), fy + 0.02, zc], -s * Math.PI / 2, { size: 230, weight: 800, align: 'center', w: 1400 }, 1.35)
      // a kicker either side of it, in the signage face
      const kick = (words: string, dz: number) =>
        sign([words], 2.3, [wx(0.13), fy + 0.02, zc + dz], -s * Math.PI / 2, { size: 64, weight: 600, align: 'center', w: 1100, upper: true, track: 12, color: PINK }, 1.1)
      kick('Built in-house', -s * 3.9)
      kick(`${IPS.length} originals`, s * 3.9)
      wash(PINK, 11, 2.6, [wx(0.1), fy, zc], -s * Math.PI / 2, 0.08)
    }
    // each IP's hologram on its pedestal: the IP's content is inside it (the page's own panel, shown on hover)
    IPS.forEach((ip, n) => {
      const P = PANELS[panelIndex(`ip-${n}`)]
      if (!P?.prop) return
      const [px, , pz] = P.prop
      const lt = ipLogos[n] ? imgTex(ipLogos[n], 0, 0, 0, 0, 512) : null
      cyl(0.5, 0.62, 0.7, M.white, [px, 0.35, pz], 48).userData.keep = true
      const inlay = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.04, 8, 64), emit(ip.tones[0], 1.6))
      inlay.rotation.x = Math.PI / 2
      place(inlay, [px, 0.02, pz], 0)
      holo(lt, 1.7, 1.7, [px, 0.7, pz], ip.tones[0], { ry: Math.PI / 2, mix: 0.1, rings: true })
      wash(ip.tones[0], 4, 4.5, [-(W - 0.3), 2.4, P.p[2]], Math.PI / 2, 0.18)
    })
    // the posters we have, framed big on the opposite wall
    framed(holiPoster ? imgTex(holiPoster, 0, 0, 0, 0, 900) : null, 2.0, 2.0 * (holiPoster ? holiPoster.naturalHeight / holiPoster.naturalWidth : 1.3), [-s * (W - 0.12), 2.9, t - 2.6], s * Math.PI / 2)
    framed(wyPoster ? imgTex(wyPoster, 0, 0, 0, 0, 900) : null, 1.8, 1.8 * (wyPoster ? wyPoster.naturalHeight / wyPoster.naturalWidth : 1.4), [-s * (W - 0.12), 2.9, t - 15.6], s * Math.PI / 2)
    plant([-s * 6.8, 0, t - 9.3], 1.3)
    sofa([-s * 5.4, 0, t - 16.4], s * Math.PI / 2, 2.4)
  }

  /* ================================================================ 5 events room (Events) */
  if (rooms >= 5) {
    const i = 5
    room(i, WARM)
    const t = zTop(i)
    const s = SIDE(i)
    // the holo city table: a round table with a glowing grid top and a miniature skyline
    const cx = s * 2.8
    const cz = t - 9
    cyl(1.9, 1.9, 0.12, M.dark, [cx, 0.92, cz], 64)
    cyl(0.6, 0.9, 0.86, M.metal, [cx, 0.43, cz], 32)
    const grid = tex(512, 512, (g, w, h) => {
      g.fillStyle = 'rgba(0,0,0,0)'
      g.clearRect(0, 0, w, h)
      g.strokeStyle = 'rgba(255,170,90,0.55)'
      g.lineWidth = 3
      for (let x = 0; x <= w; x += 64) {
        g.beginPath()
        g.moveTo(x, 0)
        g.lineTo(x, h)
        g.stroke()
        g.beginPath()
        g.moveTo(0, x)
        g.lineTo(w, x)
        g.stroke()
      }
      g.beginPath()
      g.arc(w / 2, h / 2, w / 2 - 4, 0, Math.PI * 2)
      g.strokeStyle = WARM
      g.lineWidth = 8
      g.stroke()
    })
    const top = new THREE.Mesh(
      new THREE.CircleGeometry(1.8, 64),
      new THREE.MeshBasicMaterial({ map: grid, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    )
    top.rotation.x = -Math.PI / 2
    place(top, [cx, 0.99, cz], 0, dyn)
    const city = new THREE.Group()
    const r = rng(42)
    const bmat = new THREE.MeshBasicMaterial({ color: new THREE.Color(WARM).multiplyScalar(0.6), transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false })
    for (let n = 0; n < 34; n++) {
      const a = r() * Math.PI * 2
      const d = Math.sqrt(r()) * 1.4
      const h = 0.1 + r() * 0.5 * (1.4 - d)
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.14, h, 0.14), bmat)
      b.position.set(Math.cos(a) * d, h / 2, Math.sin(a) * d)
      city.add(b)
    }
    city.position.set(cx, 1.0, cz)
    dyn.add(city)
    const ev = EVENTS[0]
    if (ev) {
      // the "Save the date" panel (the page's own words) stands over the table as its
      // hologram: a soft cone of warm light rises to it from the table top
      const coneMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: { c: { value: new THREE.Color(WARM) } },
        vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`,
        fragmentShader: /* glsl */ `uniform vec3 c; varying vec2 vUv; void main(){ float a = (1.0 - vUv.y) * 0.06; gl_FragColor = vec4(c * a * 1.6, a); }`,
      })
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 1.75, 0.5, 48, 1, true), coneMat)
      place(cone, [cx, 1.25, cz], 0, dyn)
      // a pin over the city
      const pin = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.3, 16), M.warm)
      pin.rotation.x = Math.PI
      place(pin, [cx + 0.3, 1.75, cz - 0.2], 0, dyn)
      dynamic.push({ tick: (tt) => ((pin.position.y = 1.75 + Math.sin(tt * 1.4) * 0.06), (city.rotation.y = tt * 0.05)) })
    }
    if (wyPoster) framed(imgTex(wyPoster, 0, 0, 0, 0, 900), 2.2, (2.2 * wyPoster.naturalHeight) / wyPoster.naturalWidth, [s * (W - 0.12), 2.9, t - 9], -s * Math.PI / 2)
    // the calendar wall: one lit board. The year down the left with the event's month lit,
    // that month large on the right with the event's days filled in, its name under the
    // year; a soft warm glow breathes over the lit days (all of it from the site's events)
    if (ev) {
      const TZ = 'Asia/Kolkata'
      const part = (d: Date, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('en-GB', { timeZone: TZ, ...o }).format(d)
      const d0 = new Date(ev.start)
      const d1 = new Date(new Date(ev.end).getTime() - 1)
      const year = +part(d0, { year: 'numeric' })
      const mon = +part(d0, { month: 'numeric' }) // 1–12
      const first = +part(d0, { day: 'numeric' })
      const last = part(d1, { month: 'numeric' }) === String(mon) ? +part(d1, { day: 'numeric' }) : new Date(Date.UTC(year, mon, 0)).getUTCDate()
      const nDays = new Date(Date.UTC(year, mon, 0)).getUTCDate()
      const lead = (new Date(Date.UTC(year, mon - 1, 1)).getUTCDay() + 6) % 7 // Monday first
      const CW = 2048
      const CH = 1024
      const cell = { x0: 1040, y0: 300, w: 134, h: 104 }
      const lit: [number, number][] = []
      const board = tex(CW, CH, (g) => {
        const L = g as CanvasRenderingContext2D & { letterSpacing: string }
        g.fillStyle = '#0b0c10'
        g.fillRect(0, 0, CW, CH)
        g.textBaseline = 'alphabetic'
        // the year, and its months
        L.letterSpacing = '10px'
        g.font = `600 34px ${FONT}`
        g.fillStyle = WARM
        g.fillText('CALENDAR', 80, 120)
        L.letterSpacing = '0px'
        g.font = `800 150px ${FONT}`
        g.fillStyle = PAPER
        g.fillText(String(year), 72, 260)
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
        months.forEach((m, n) => {
          const x = 80 + (n % 3) * 262
          const y = 320 + Math.floor(n / 3) * 112
          const on = n + 1 === mon
          g.fillStyle = on ? WARM : 'rgba(255,255,255,0.04)'
          g.fillRect(x, y, 240, 92)
          if (!on) {
            g.strokeStyle = 'rgba(245,244,239,0.16)'
            g.lineWidth = 2
            g.strokeRect(x + 1, y + 1, 238, 90)
          }
          g.font = `700 46px ${FONT}`
          g.textAlign = 'center'
          g.fillStyle = on ? '#0b0b0b' : 'rgba(245,244,239,0.6)'
          g.fillText(m, x + 120, y + 62)
          g.textAlign = 'left'
        })
        // the event, under the year
        g.font = `800 58px ${FONT}`
        g.fillStyle = PAPER
        g.fillText(ev.name, 80, 860)
        g.font = `500 38px ${FONT}`
        g.fillStyle = 'rgba(245,244,239,0.6)'
        g.fillText(`${ev.venue ? ev.venue + ', ' : ''}${ev.city}`, 80, 920)
        // a divider
        g.fillStyle = 'rgba(255,154,74,0.35)'
        g.fillRect(940, 80, 3, CH - 160)
        // the month, large
        L.letterSpacing = '10px'
        g.font = `600 34px ${FONT}`
        g.fillStyle = WARM
        g.fillText('SAVE THE DATE', cell.x0, 120)
        L.letterSpacing = '0px'
        g.font = `800 104px ${FONT}`
        g.fillStyle = PAPER
        g.fillText(part(d0, { month: 'long' }), cell.x0, 230)
        g.font = `600 32px ${FONT}`
        g.textAlign = 'center'
        ;['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach((d, n) => {
          g.fillStyle = n > 4 ? 'rgba(255,154,74,0.75)' : 'rgba(245,244,239,0.45)'
          g.fillText(d, cell.x0 + n * cell.w + cell.w / 2, cell.y0 - 18)
        })
        for (let d = 1; d <= nDays; d++) {
          const k = lead + d - 1
          const cxp = cell.x0 + (k % 7) * cell.w
          const cyp = cell.y0 + Math.floor(k / 7) * cell.h
          const on = d >= first && d <= last
          if (on) {
            g.fillStyle = WARM
            g.fillRect(cxp + 8, cyp + 8, cell.w - 16, cell.h - 16)
            lit.push([cxp + cell.w / 2, cyp + cell.h / 2])
          }
          g.font = `${on ? 800 : 600} 44px ${FONT}`
          g.fillStyle = on ? '#0b0b0b' : k % 7 > 4 ? 'rgba(245,244,239,0.42)' : 'rgba(245,244,239,0.78)'
          g.fillText(String(d), cxp + cell.w / 2, cyp + cell.h / 2 + 15)
        }
        g.textAlign = 'left'
      })
      const bw = 6.0
      const bh = bw / 2
      const gB = new THREE.Group()
      gB.position.set(-s * (W - 0.12), 2.45, t - 8.4)
      gB.rotation.y = s * Math.PI / 2
      gB.userData.keep = true
      dyn.add(gB)
      rbox(bw + 0.3, bh + 0.3, 0.08, 0.04, M.dark, [0, 0, -0.03], 0, gB)
      for (const dy of [-1, 1]) box(bw + 0.3, 0.035, 0.1, M.warm, [0, (dy * (bh + 0.3)) / 2, 0], 0, gB)
      plane(bw, bh, new THREE.MeshBasicMaterial({ map: board, color: new THREE.Color(0.86, 0.86, 0.86), toneMapped: false }), [0, 0, 0.02], 0, gB)
      // a breathing glow over the lit days
      const haloMat = new THREE.MeshBasicMaterial({ map: glowTex, color: new THREE.Color(WARM), transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
      for (const [px, py] of lit) plane(0.75, 0.6, haloMat, [(px / CW - 0.5) * bw, (0.5 - py / CH) * bh, 0.04], 0, gB)
      dynamic.push({ tick: (tt) => (haloMat.opacity = 0.35 + 0.25 * Math.sin(tt * 1.1)) })
      wash(WARM, 9, 5, [-s * (W - 0.14), 2.45, t - 8.4], s * Math.PI / 2, 0.08)
    }
    sign(['Events'], 2.4, [-s * (W - 0.12), 4.55, t - 8.4], s * Math.PI / 2, { size: 120, weight: 800, sub: 'Where to find us', subColor: WARM }, 1.1)
    for (let n = 0; n < 4; n++) chair([s * 2.8 + Math.cos(n * 1.57) * 2.6, 0, cz + Math.sin(n * 1.57) * 2.6], -n * 1.57 - Math.PI / 2)
    plant([-s * 6.8, 0, t - 1.4], 1.3)
    plant([-s * 6.8, 0, t - 16.8], 1.3)
  }

  /* ================================================================ 6 workshop (Approach) */
  if (rooms >= 6) {
    const i = 6
    room(i, CYAN)
    const t = zTop(i)
    const s = SIDE(i)
    // the feature wall is the approach's. It is clad end to end in dark fluted oak (wide slats,
    // so they never shimmer), lit by a lime cove along its top and a warm graze up its face;
    // a long dark header carries the title; the five steps hang in order on matte, edge-lit
    // boards, each with a soft halo behind it, its number large and faint in the corner; a lit
    // line runs under them from step to step, chevrons pointing on (the page's copy of them
    // stays unseen, for screen readers)
    {
      const B = APPROACH_BOARDS
      const h6 = HEIGHT[i]
      const ry = -s * Math.PI / 2 // facing into the room
      const nx = -s // the wall's normal, into the room
      const wx = (d: number) => s * W + nx * d // a point d metres out from the wall
      const z0 = t - 0.45
      const z1 = zBot(i) + 0.45
      const zm = (z0 + z1) / 2
      const L = z0 - z1
      // the cladding: a dark back, fluted oak slats over it
      box(0.04, h6 - 0.7, L, std('#07080a', 0.9, 0), [wx(0.06), (h6 - 0.7) / 2 + 0.1, zm])
      const oak = std('#2a1d15', 0.7, 0.05)
      const pitch = 0.22
      const n0 = Math.floor(L / pitch)
      for (let n = 0; n < n0; n++) box(0.05, h6 - 0.9, 0.16, oak, [wx(0.1), (h6 - 0.9) / 2 + 0.2, z0 - 0.1 - n * pitch - (L - n0 * pitch) / 2])
      // a plinth with a lime line under it, and the cove along the top
      box(0.12, 0.2, L, std('#0b0c0e', 0.5, 0.4), [wx(0.12), 0.1, zm])
      box(0.03, 0.025, L - 0.2, M.lime, [wx(0.19), 0.22, zm])
      box(0.1, 0.06, L, std('#0b0c0e', 0.5, 0.4), [wx(0.13), h6 - 0.5, zm])
      box(0.03, 0.025, L - 0.2, M.lime, [wx(0.19), h6 - 0.55, zm])
      wash(LIME, L, 1.6, [wx(0.16), h6 - 1.1, zm], ry, 0.06)
      for (let z = z0 - 1.6; z > z1 + 1; z -= 3.4) wash('#ffdcb0', 3.0, h6 * 0.9, [wx(0.16), h6 * 0.42, z], ry, 0.13)

      // the header: a dark fascia, the title big on it, a lime rule under
      const hx = wx(0.17)
      const hy = h6 - 1.15
      box(0.05, 0.95, L - 0.6, std('#0a0b0d', 0.85, 0), [hx, hy, zm])
      const title = text(['Our approach'], { size: 140, weight: 800, w: 1100 })
      const tg = new THREE.Group()
      tg.position.set(wx(0.2), hy, z0 - 0.6)
      tg.rotation.y = ry
      tg.userData.keep = true
      dyn.add(tg)
      const tw = 3.4
      glyphs(title.t, tw, tw / title.aspect, [tw / 2, -0.04, 0], tg, 1.15)
      const kick = text(['How an idea moves'], { size: 70, weight: 600, color: LIME, w: 1100, upper: true, track: 10 })
      glyphs(kick.t, 2.6, 2.6 / kick.aspect, [tw + 0.5 + 1.3, 0.02, 0], tg, 1)
      const steps = text(['Five steps · Understand → Impact'], { size: 60, weight: 500, color: 'rgba(245,244,239,0.55)', w: 1400, align: 'right' })
      glyphs(steps.t, 3.4, 3.4 / steps.aspect, [L - 1.2 - 1.7, 0.0, 0], tg, 1)
      box(0.02, 0.03, L - 0.8, M.lime, [hx + nx * 0.03, hy - 0.5, zm]).userData.keep = true

      const bw = 3.1
      const bh = 2.5
      const face = std('#0b0d10', 0.92, 0) // matte: no lamp shines back off it
      const limeC = new THREE.Color(LIME)
      /** a line icon for each step, drawn in lime (Understand, Strategise, Create, Execute, Impact) */
      const icon = (n: number) =>
        tex(256, 256, (g) => {
          g.strokeStyle = LIME
          g.fillStyle = LIME
          g.lineWidth = 12
          g.lineCap = 'round'
          g.lineJoin = 'round'
          g.beginPath()
          g.arc(128, 128, 116, 0, Math.PI * 2)
          g.globalAlpha = 0.35
          g.stroke()
          g.globalAlpha = 1
          g.beginPath()
          if (n === 0) {
            // listening: a speech bubble with a question in it
            g.roundRect(56, 62, 144, 104, 24)
            g.moveTo(98, 166)
            g.lineTo(86, 198)
            g.lineTo(124, 166)
            g.stroke()
            g.font = `800 80px ${FONT}`
            g.textAlign = 'center'
            g.textBaseline = 'middle'
            g.fillText('?', 128, 116)
          } else if (n === 1) {
            // strategy: a target
            for (const r of [70, 42]) {
              g.moveTo(128 + r, 128)
              g.arc(128, 128, r, 0, Math.PI * 2)
            }
            g.stroke()
            g.beginPath()
            g.arc(128, 128, 12, 0, Math.PI * 2)
            g.fill()
          } else if (n === 2) {
            // creation: a four-point spark
            g.moveTo(128, 46)
            g.quadraticCurveTo(140, 116, 210, 128)
            g.quadraticCurveTo(140, 140, 128, 210)
            g.quadraticCurveTo(116, 140, 46, 128)
            g.quadraticCurveTo(116, 116, 128, 46)
            g.stroke()
          } else if (n === 3) {
            // execution: play
            g.moveTo(102, 74)
            g.lineTo(186, 128)
            g.lineTo(102, 182)
            g.closePath()
            g.stroke()
          } else {
            // impact: rising bars and an arrow up
            ;[0, 1, 2].forEach((b) => g.rect(66 + b * 46, 178 - (b + 1) * 30, 28, (b + 1) * 30))
            g.stroke()
            g.beginPath()
            g.moveTo(70, 104)
            g.lineTo(186, 58)
            g.moveTo(150, 54)
            g.lineTo(186, 58)
            g.lineTo(176, 92)
            g.stroke()
          }
        })
      /** each board's moving parts: built as you walk in, then woken by the pulse */
      type Fx = { g: THREE.Group; z: number; lit: THREE.MeshBasicMaterial; halo: THREE.MeshBasicMaterial; text: THREE.MeshBasicMaterial[]; num: THREE.MeshBasicMaterial; ic: THREE.Object3D; flash: THREE.MeshBasicMaterial; sweep: THREE.Mesh; node: THREE.Object3D; chev: THREE.Object3D[] }
      const fx: Fx[] = []
      const addGlow = (w: number, h: number, p: V3, parent: THREE.Object3D, map: THREE.Texture | null = null) => {
        const m = new THREE.MeshBasicMaterial({ map, color: limeC.clone(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
        return plane(w, h, m, p, 0, parent)
      }
      // a soft vertical gradient for the light that sweeps down each board as it is built
      const sweepTex = tex(8, 128, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, 0, h)
        gr.addColorStop(0, 'rgba(255,255,255,0)')
        gr.addColorStop(0.5, 'rgba(255,255,255,1)')
        gr.addColorStop(1, 'rgba(255,255,255,0)')
        g.fillStyle = gr
        g.fillRect(0, 0, w, h)
      })
      APPROACH.forEach((st, n) => {
        const z = B.z0 + n * B.dz
        const halo = wash(LIME, bw + 1.6, bh + 1.4, [wx(0.18), B.y, z], ry, 0.08).material as THREE.MeshBasicMaterial
        const lit = emit(LIME, 1.05) // this board's own lights, so the pulse can wake it alone
        const g = new THREE.Group()
        rbox(bw, bh, 0.07, 0.03, face, [0, 0, 0], 0, g)
        box(bw + 0.02, 0.05, 0.08, lit, [0, bh / 2, 0.005], 0, g) // the top rule
        box(0.035, bh - 0.3, 0.075, lit, [-bw / 2 + 0.02, -0.15, 0.005], 0, g) // the lit edge
        const big = text([st.no], { size: 300, weight: 800, color: 'rgba(185,243,106,0.16)', w: 700, align: 'right' })
        const num = glyphs(big.t, 1.0, 1.0 / big.aspect, [bw / 2 - 0.6, -bh / 2 + 0.42, 0.045], g, 1)
        const ic = glyphs(icon(n), 0.62, 0.62, [bw / 2 - 0.52, bh / 2 - 0.5, 0.05], g, 1)
        const tt = text([st.title], { size: 140, weight: 800, sub: `Step ${st.no}`, subColor: LIME, w: 1400 })
        const title = glyphs(tt.t, 2.7, 2.7 / tt.aspect, [0.06, 0.4, 0.045], g, 1.1)
        const words = st.text.split(' ')
        const lines: string[] = []
        let cur = ''
        for (const w of words) {
          if ((cur + ' ' + w).length > 30) {
            lines.push(cur)
            cur = w
          } else cur = cur ? cur + ' ' + w : w
        }
        if (cur) lines.push(cur)
        const body = text(lines, { size: 64, weight: 500, color: 'rgba(245,244,239,0.9)', w: 1400 })
        const bodyM = glyphs(body.t, 2.7, 2.7 / body.aspect, [0.06, -0.55, 0.045], g, 1)
        // the light that fills the board's face when the pulse arrives, and the bar that
        // sweeps down it as it is built
        const flash = addGlow(bw - 0.06, bh - 0.06, [0, 0, 0.06], g)
        const sweep = addGlow(bw + 0.3, 0.7, [0, 0, 0.07], g, sweepTex)
        g.position.set(B.x, B.y, z)
        g.rotation.y = ry
        g.userData.keep = true
        dyn.add(g) // the glyphs are additive: not merged
        // the flow line's node under this board
        const node = box(0.05, 0.16, 0.16, lit, [B.x, B.y - bh / 2 - 0.35, z])
        node.userData.keep = true
        // and a chevron on to the next
        const chev: THREE.Object3D[] = []
        if (n < APPROACH.length - 1) {
          for (const e of [-1, 1]) {
            const c = box(0.04, 0.035, 0.24, M.lime, [B.x, B.y - bh / 2 - 0.35 + e * 0.065, z + B.dz / 2 - 0.06])
            c.rotation.x = -e * 0.75
            c.userData.keep = true
            chev.push(c)
          }
        }
        const mats = (o: THREE.Object3D) => (o as THREE.Mesh).material as THREE.MeshBasicMaterial
        fx.push({ g, z, lit, halo, text: [mats(title), mats(bodyM), mats(ic)], num: mats(num), ic, flash: mats(flash), sweep, node, chev })
      })
      // a deep matte rug before the wall (the polished floor would only glare there), a lime
      // line inset along its edge
      {
        const rw = 9.4
        const rx = wx(0.5 + rw / 2)
        box(rw, 0.02, L - 0.6, std('#141518', 1, 0), [rx, 0.035, zm]) // (above the floor's reflection plane)
        for (const e of [-1, 1]) box(0.04, 0.004, L - 1.2, M.lime, [rx + e * (rw / 2 - 0.3), 0.046, zm])
        for (const e of [-1, 1]) box(rw - 0.56, 0.004, 0.04, M.lime, [rx, 0.046, zm + e * ((L - 0.6) / 2 - 0.3)])
      }
      const zEnd = B.z0 + (APPROACH.length - 1) * B.dz
      const ly = B.y - bh / 2 - 0.35
      const line = box(0.03, 0.025, B.z0 - zEnd, M.lime, [B.x - nx * 0.02, ly, (B.z0 + zEnd) / 2])
      line.userData.keep = true
      /*
       * The approach builds itself as you walk into the workshop, in order: the flow line
       * draws along the wall, each board in turn unfolds out of the wall, a band of light
       * sweeps down its face and its words come up, its icon pops in. Once all five stand,
       * a comet runs along the line from step to step and each board lights up as it
       * arrives: its face fills with lime, its number and edges flare, its icon turns once.
       * Leave the room and it resets, so it builds again next time. Calm mode: built, still.
       */
      {
        const pulse = new THREE.Group()
        pulse.userData.keep = true
        dyn.add(pulse)
        const TRAIL = 7
        const comet: { m: THREE.Mesh; mat: THREE.MeshBasicMaterial }[] = []
        for (let n = 0; n < TRAIL; n++) {
          const mat = new THREE.MeshBasicMaterial({ map: glowTex, color: limeC.clone().multiplyScalar(n ? 1.2 : 2.4), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
          const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat)
          m.rotation.y = ry
          pulse.add(m)
          comet.push({ m, mat })
        }
        const coreM = emit(LIME, 3)
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), coreM)
        pulse.add(core)
        const calm = typeof document !== 'undefined' && !document.documentElement.classList.contains('force-motion')
        const cl = (x: number) => Math.min(1, Math.max(0, x))
        const ss = (x: number) => (x = cl(x)) * x * (3 - 2 * x)
        const back = (x: number) => {
          x = cl(x)
          const c1 = 1.70158
          return 1 + (c1 + 1) * (x - 1) ** 3 + c1 * (x - 1) ** 2
        }
        let arrive = -1
        const BUILD = 0.55 // s between boards
        const RUN = 6
        const CYCLE = 8.5
        const zAt = (u: number) => B.z0 + u * (zEnd - B.z0)
        dynamic.push({
          tick: (tt) => {
            const inRoom = zoneAt(view.cam.x, view.cam.y, view.cam.z) === 6
            if (inRoom && arrive < 0) arrive = tt
            if (!inRoom && view.cam.y > -50) arrive = -1
            const a = calm ? 99 : arrive < 0 ? 0 : tt - arrive
            // the line draws first, along the whole row
            const lp = ss(a / (BUILD * 4 + 1.2))
            line.scale.z = Math.max(0.001, lp)
            line.position.z = B.z0 + ((zEnd - B.z0) * lp) / 2
            const built = a > BUILD * 4 + 2.2
            // the comet, once everything stands
            const c = built ? (a - BUILD * 4 - 2.2) % CYCLE : -1
            const u = c < 0 ? 0 : ss(c / RUN)
            const on = c < 0 || calm ? 0 : cl(c * 2) * (c < RUN ? 1 : cl(1 - (c - RUN) * 1.6))
            const zp = zAt(u)
            core.position.set(B.x - nx * 0.07, ly, zp)
            core.visible = on > 0.01
            comet.forEach(({ m, mat }, n) => {
              const lag = n * 0.035
              m.position.set(B.x - nx * 0.07, ly, zAt(ss((c - lag * RUN) / RUN)))
              const s = (n ? 0.75 - n * 0.08 : 1.6) * (0.5 + 0.5 * on)
              m.scale.setScalar(s)
              mat.opacity = on * (n ? 0.55 * (1 - n / TRAIL) : 1)
            })
            fx.forEach((f, n) => {
              // building: unfold out of the wall, the sweep, the words, the icon
              const b0 = a - 0.5 - n * BUILD
              const p = back(b0 / 0.75)
              f.g.scale.set(1, Math.max(0.001, p), 1)
              f.g.position.x = B.x - nx * 0.35 * (1 - ss(b0 / 0.75))
              const sw = cl((b0 - 0.35) / 0.7)
              f.sweep.position.y = bh / 2 - sw * bh
              ;(f.sweep.material as THREE.MeshBasicMaterial).opacity = Math.sin(sw * Math.PI) * 0.75
              const q = ss((b0 - 0.6) / 0.6)
              f.node.scale.setScalar(Math.max(0.001, ss(b0 / 0.4)))
              f.chev.forEach((ch) => ch.scale.setScalar(Math.max(0.001, ss((b0 - 0.4) / 0.4))))
              // the pulse: how close the comet is to this board
              const d = (zp - f.z) / 1.3
              const hit = Math.exp(-d * d) * on
              f.text[0].color.setScalar(1.1 * q * (1 + 0.5 * hit))
              f.text[1].color.setScalar(q * (1 + 0.25 * hit))
              f.text[2].color.setScalar(q * (1 + 1.4 * hit))
              f.num.color.setScalar(q * (1 + 4.5 * hit))
              f.lit.color.copy(limeC).multiplyScalar(1.05 * ss(b0 / 0.5) * (1 + 2.2 * hit))
              f.halo.color.copy(limeC).multiplyScalar(0.08 * q * (1 + 3.5 * hit))
              f.flash.opacity = 0.2 * hit
              f.ic.scale.setScalar(Math.max(0.001, back((b0 - 0.8) / 0.5)) * (1 + 0.22 * hit))
              // the icon turns once as the comet passes under it
              f.ic.rotation.z = -Math.PI * 2 * ss((zp - f.z) / B.dz + 0.5) * (on > 0 ? 1 : 0)
            })
          },
        })
      }
    }
    // the idea core: a wireframe form turning slowly over a holo table
    const cx = -s * 4.6
    const cz = t - 11.5
    rbox(2.2, 0.9, 2.2, 0.12, M.dark, [cx, 0.45, cz], 0)
    box(2.0, 0.02, 2.0, M.cyan, [cx, 0.91, cz]).userData.keep = true
    const core = new THREE.Group()
    core.position.set(cx, 2.1, cz)
    dyn.add(core)
    const wire = new THREE.LineSegments(
      new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.75, 1)),
      new THREE.LineBasicMaterial({ color: new THREE.Color(CYAN).multiplyScalar(1.6), toneMapped: false, transparent: true, opacity: 0.85 }),
    )
    core.add(wire)
    const inner = new THREE.Mesh(new THREE.IcosahedronGeometry(0.42, 2), emit(LIME, 0.75))
    core.add(inner)
    for (let n = 0; n < 3; n++) {
      const rr = new THREE.Mesh(new THREE.TorusGeometry(1.05 + n * 0.14, 0.018, 8, 96), n === 1 ? M.lime : M.cyan)
      rr.rotation.set(Math.PI / 2 + n * 0.5, n * 0.7, 0)
      core.add(rr)
    }
    wash(CYAN, 4, 4, [cx, 2.1, cz], 0, 0.12).lookAt(0, 2.1, cz + 10)
    const sparkMat = new THREE.PointsMaterial({ map: glowTex, size: 0.09, color: new THREE.Color(LIME).multiplyScalar(1.4), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
    const orbitG = new THREE.BufferGeometry()
    {
      const r = rng(77)
      const pts: number[] = []
      for (let n = 0; n < 70; n++) {
        const a = r() * Math.PI * 2
        const rr = 1.25 + r() * 0.35
        pts.push(Math.cos(a) * rr, (r() - 0.5) * 0.5, Math.sin(a) * rr)
      }
      orbitG.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3))
    }
    const orbit = new THREE.Points(orbitG, sparkMat)
    orbit.position.set(cx, 2.1, cz)
    dyn.add(orbit)
    const RISE = 24
    const riseG = new THREE.BufferGeometry()
    const riseP = new Float32Array(RISE * 3)
    const riseSeed: number[] = []
    {
      const r = rng(78)
      for (let n = 0; n < RISE; n++) riseSeed.push(r() * Math.PI * 2, r() * 0.9, r())
    }
    riseG.setAttribute('position', new THREE.BufferAttribute(riseP, 3))
    const rise = new THREE.Points(riseG, new THREE.PointsMaterial({ map: glowTex, size: 0.07, color: new THREE.Color(CYAN).multiplyScalar(1.3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }))
    rise.position.set(cx, 0.95, cz)
    rise.frustumCulled = false
    dyn.add(rise)
    dynamic.push({
      tick: (tt) => {
        orbit.rotation.y = -tt * 0.3
        orbit.rotation.z = Math.sin(tt * 0.2) * 0.15
        for (let n = 0; n < RISE; n++) {
          const [a, rr, ph] = [riseSeed[n * 3], riseSeed[n * 3 + 1], riseSeed[n * 3 + 2]]
          const f = (tt * 0.12 + ph) % 1
          riseP[n * 3] = Math.cos(a + f * 2) * rr
          riseP[n * 3 + 1] = f * 2.2
          riseP[n * 3 + 2] = Math.sin(a + f * 2) * rr
        }
        riseG.attributes.position.needsUpdate = true
      },
    })
    dynamic.push({
      tick: (tt) => {
        core.rotation.y = tt * 0.22
        wire.rotation.x = tt * 0.12
        inner.scale.setScalar(1 + Math.sin(tt * 1.2) * 0.04)
      },
    })
    // a pin board of blank coloured notes, stools
    box(0.06, 1.8, 4, M.felt, [-s * (W - 0.06), 2.3, t - 15])
    const r = rng(9)
    const notes = [M.lime, M.cyan, M.warm, M.white]
    for (let n = 0; n < 14; n++) box(0.02, 0.32, 0.32, notes[n % 4], [-s * (W - 0.1), 1.6 + r() * 1.4, t - 13.4 - r() * 3.2], 0)
    for (let n = 0; n < 3; n++) cyl(0.22, 0.22, 0.7, M.white, [cx + s * 1.6, 0.35, cz + 1.6 - n * 0.8], 20)
    framed(null, 1.3, 1.7, [-s * (W - 0.12), 2.6, t - 4], s * Math.PI / 2)
    plant([-s * 6.9, 0, t - 1.4], 1.4)
  }

  /* ================================================================ 7 brand room (Contact) */
  if (rooms >= 7) {
    const i = 7
    room(i, LIME)
    const t = zTop(i)
    const b = zBot(i)
    // a light wall at the end with the original logo on a black plate, and a portal ring
    rbox(5.4, 3.0, 0.12, 0.08, M.dark, [0, 3.7, b + 0.25])
    if (logoT) shown(logoT, 4.6, (4.6 * 135) / 402, [0, 3.95, b + 0.33], 0, 1.5)
    sign(['@rainlifemedia'], 2.2, [0, 2.75, b + 0.34], 0, { size: 100, weight: 600, align: 'center', color: LIME }, 1)
    // the rings clear the ceiling (7 m) with room to spare: their tops stand at about 6.6 m
    const portal = new THREE.Mesh(new THREE.TorusGeometry(2.95, 0.07, 12, 128), M.lime)
    place(portal, [0, 3.62, b + 0.5], 0, dyn)
    const portal2 = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.035, 12, 128), M.strip)
    place(portal2, [0, 3.62, b + 0.55], 0, dyn)
    wash(LIME, 16, 10, [0, 3.7, b + 0.35], 0, 0.14)
    dynamic.push({ tick: (tt) => ((portal.rotation.z = tt * 0.05), (portal2.rotation.z = -tt * 0.03)) })
    for (const s of [-1, 1]) {
      plant([s * 6.6, 0, b + 1.6], 1.6)
      rbox(2.6, 0.45, 0.6, 0.08, M.walnut, [s * 4.6, 0.22, t - 7.5], Math.PI / 2)
    }
    // the stair to the roof: floating walnut treads along the +x wall, a dark stringer and
    // a glass balustrade on the open side, a warm light under each tread
    const STEPS = 22
    const run = (STAIR.z0 - STAIR.z1) / STEPS
    const rise = DECK_Y / STEPS
    for (let n = 0; n < STEPS; n++) {
      const z = STAIR.z0 - (n + 0.5) * run
      const y = (n + 1) * rise
      box(STAIR.w, 0.07, run + 0.05, M.walnut, [STAIR.x, y - 0.035, z])
      box(STAIR.w - 0.3, 0.03, 0.04, M.strip, [STAIR.x, y - 0.085, z + run / 2 - 0.05])
    }
    {
      const len = Math.hypot(STAIR.z0 - STAIR.z1, DECK_Y)
      const g = new THREE.Group()
      g.position.set(STAIR.x - STAIR.w / 2 - 0.04, DECK_Y / 2, (STAIR.z0 + STAIR.z1) / 2)
      g.rotation.x = Math.atan2(DECK_Y, STAIR.z0 - STAIR.z1)
      box(0.08, 0.42, len, blackMetal, [0, 0, 0], 0, g)
      box(0.03, 1.0, len - 0.6, M.frost, [0, 0.72, 0], 0, g)
      box(0.07, 0.07, len - 0.6, M.metal, [0, 1.25, 0], 0, g)
      statics.add(g)
    }
    wash('#ffe2bf', 12, 5, [W - 0.1, 2.5, (STAIR.z0 + STAIR.z1) / 2], -Math.PI / 2, 0.12)
  }

  /* ================================================================ roof terrace */
  // over the brand room, up the stair: a walnut deck behind a glass parapet, a lounge,
  // planted trees and warm festoon lights, looking back over the building to the show
  if (rooms >= 7) {
    const t = zTop(7)
    const b = zBot(7)
    const deckTex = woodTex.clone()
    deckTex.repeat.set(3, 3)
    deckTex.needsUpdate = true
    textures.push(deckTex)
    const deck = phys({ map: deckTex, color: '#d8c8b8', roughness: 0.72, clearcoat: 0.12, clearcoatRoughness: 0.5 })
    for (const [x0, x1, z0, z1] of rectLess(-W - 0.3, W + 0.3, b - 0.15, t + 0.15, WELL))
      box(x1 - x0, 0.12, z1 - z0, deck, [(x0 + x1) / 2, ROOF_Y + 0.06, (z0 + z1) / 2])
    // clear glass, barely there: close up it must not read as a pale wall across the view
    const parapetGlass = phys({ color: '#8fa3b5', roughness: 0.08, transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide })
    /** a glass parapet on a stone curb with a metal rail */
    const parapet = (x0: number, x1: number, z0: number, z1: number) => {
      const w = Math.max(0.12, x1 - x0)
      const d = Math.max(0.12, z1 - z0)
      const x = (x0 + x1) / 2
      const z = (z0 + z1) / 2
      box(w, 0.22, d, stoneDark, [x, DECK_Y + 0.11, z])
      box(Math.max(0.03, w - 0.09), 0.95, Math.max(0.03, d - 0.09), parapetGlass, [x, DECK_Y + 0.7, z])
      box(w, 0.07, d, M.metal, [x, DECK_Y + 1.2, z])
    }
    parapet(-W - 0.2, W + 0.2, t + 0.04, t + 0.16) // the front, over the lower roofs
    parapet(-W - 0.2, W + 0.2, b - 0.16, b - 0.04)
    parapet(-W - 0.2, -W - 0.08, b - 0.04, t + 0.04)
    parapet(W + 0.08, W + 0.2, b - 0.04, t + 0.04)
    // round the stair well: open only toward the landing
    parapet(WELL.x0 - 0.12, WELL.x0, WELL.z0, WELL.z1)
    parapet(WELL.x0 - 0.12, WELL.x1, WELL.z1, WELL.z1 + 0.12)
    // a lounge facing the view
    sofa([-3.4, DECK_Y, -119.4], 0, 3.2, M.fabricWarm)
    sofa([-6.6, DECK_Y, -116.6], Math.PI / 2, 2.2, M.fabricWarm)
    rbox(1.6, 0.36, 0.9, 0.06, stoneDark, [-3.4, DECK_Y + 0.18, -117.6])
    // planted trees in stone planters
    for (const [x, z] of [
      [5.4, t - 1.2],
      [-7.0, b + 1.4],
      [2.4, b + 1.4],
    ]) {
      box(1.3, 0.8, 1.3, stoneDark, [x, DECK_Y + 0.4, z])
      box(1.18, 0.04, 1.18, std('#17120d', 0.95), [x, DECK_Y + 0.79, z])
      tree([x, DECK_Y + 0.8, z], 1.15)
    }
    // the original logo on a dark plate by the front parapet, facing the deck
    // (the walk ends on it)
    const RP = ROOF_PLATE
    rbox(RP.w, 1.05, 0.08, 0.05, M.dark, [RP.x, DECK_Y + RP.y, RP.z], Math.PI)
    if (logoT) shown(logoT, 2.5, (2.5 * 135) / 402, [RP.x, DECK_Y + RP.y, RP.z - 0.06], Math.PI, 1.2)
    // festoon lights: slim posts along both sides, warm bulbs sagging between them
    const bulbs: number[] = []
    const rows = [t - 1.5, t - 5.5, t - 9.5] // none right over the last view, where a bulb would fill the screen
    for (const z of rows) {
      for (const sx of [-1, 1]) box(0.1, 3.1, 0.1, blackMetal, [sx * (W - 0.05), DECK_Y + 1.55, z])
      for (let n = 0; n <= 20; n++) {
        const u = n / 20
        bulbs.push((u * 2 - 1) * (W - 0.05), DECK_Y + 3.05 - 0.55 * (1 - (u * 2 - 1) ** 2), z)
      }
    }
    const bGeo = new THREE.BufferGeometry()
    bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bulbs, 3))
    const festoon = new THREE.Points(
      bGeo,
      new THREE.PointsMaterial({ size: 0.2, map: glowTex, color: new THREE.Color('#ffc98a').multiplyScalar(1.6), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    )
    dyn.add(festoon)
  }

  /* ---------------------------------------------------- name plates */
  // by each door, on the side you walk up to: the number and name of the room behind it
  // (as on the page's rail), on a dark plate with a lime rule, softly lit from above
  for (let i = 1; i < Math.min(rooms, 7); i++) {
    const z = zBot(i) + 0.17
    const x = 3.35
    rbox(2.7, 1.12, 0.05, 0.05, M.dark, [x, 2.5, z - 0.02])
    box(2.3, 0.03, 0.02, M.lime, [x, 2.02, z + 0.01])
    sign([HQ_ROOM_LIST[i + 1].name], 2.3, [x, 2.55, z + 0.02], 0, { size: 150, weight: 600, w: 1300, sub: `Room ${String(i + 2).padStart(2, '0')}` }, 1.05)
    wash('#ffe2bf', 3.6, 2.2, [x, 2.6, z + 0.005], 0, 0.1)
  }

  if (rooms >= 7) {
  /* ---------------------------------------------------- dust in the light */
    const DUST = mobile ? 500 : 1400
    const dPos = new Float32Array(DUST * 3)
    const r0 = rng(5)
    for (let n = 0; n < DUST; n++) {
      const ri = 1 + Math.floor(r0() * 7)
      const q = RW(ri, (r0() - 0.5) * W * 2, r0() * 5, zTop(ri) - r0() * D)
      dPos.set(q, n * 3)
    }
    const dGeo = new THREE.BufferGeometry()
    dGeo.setAttribute('position', new THREE.BufferAttribute(dPos, 3))
    const dust = new THREE.Points(
      dGeo,
      new THREE.PointsMaterial({ size: 0.05, map: glowTex, color: '#cfd8ff', transparent: true, opacity: 0.5, depthWrite: false, blending: THREE.AdditiveBlending }),
    )
    dust.frustumCulled = false
    dust.userData.placed = true // already in the plan
    dyn.add(dust)
    dynamic.push({ tick: (tt) => ((dust.position.y = Math.sin(tt * 0.1) * 0.3), (dust.position.x = Math.sin(tt * 0.07) * 0.4)) })
  }

  /* ---------------------------------------------------- glass links and the courtyard */
  // built straight into the plan (after the rooms are set in their places)
  const buildLinks = () => {
    const glassL = new THREE.MeshPhysicalMaterial({ color: '#a8c4d8', roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.1, depthWrite: false, side: THREE.DoubleSide })
    /** a straight run of glass link from (x0, z0) to (x1, z1), `ext` past each end; `gap`: leave its side toward (gx, gz) open there */
    const run = (x0: number, z0: number, x1: number, z1: number, ext0: number, ext1: number, gap?: [number, number]) => {
      const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0)
      const len = Math.abs(x1 - x0) + Math.abs(z1 - z0)
      const dir = alongX ? Math.sign(x1 - x0) : Math.sign(z1 - z0)
      // local z runs from start to end
      const L = len + ext0 + ext1
      const mid = (ext1 - ext0) / 2 // the centre's shift along the run
      const g = new THREE.Group()
      g.position.set((x0 + x1) / 2 + (alongX ? dir * mid : 0), 0, (z0 + z1) / 2 + (alongX ? 0 : dir * mid))
      g.rotation.y = alongX ? Math.PI / 2 : 0
      statics.add(g)
      g.updateMatrixWorld(true)
      const local = (x: number, z: number) => g.worldToLocal(new THREE.Vector3(x, 0, z))
      box(LINK_W, 0.06, L, M.floor, [0, 0, 0], 0, g)
      box(LINK_W + 0.3, 0.25, L, M.roof, [0, LINK_H + 0.12, 0], 0, g)
      box(LINK_W, 0.03, L, M.ceil, [0, LINK_H - 0.02, 0], 0, g)
      box(0.16, 0.05, L - 0.6, M.strip, [0, LINK_H - 0.06, 0], 0, g)
      const open = gap ? local(gap[0], gap[1]) : null
      for (const sd of [-1, 1]) {
        // this side, in pieces round any opening
        const pieces: [number, number][] = open && Math.sign(open.x) === sd ? [[-L / 2, open.z - 1.8], [open.z + 1.8, L / 2]] : [[-L / 2, L / 2]]
        for (const [a0, a1] of pieces) {
          const l = a1 - a0
          const c = (a0 + a1) / 2
          box(0.04, LINK_H, l, glassL, [(sd * LINK_W) / 2, LINK_H / 2, c], 0, g)
          box(0.1, 0.1, l, blackMetal, [(sd * LINK_W) / 2, LINK_H, c], 0, g)
          box(0.1, 0.12, l, blackMetal, [(sd * LINK_W) / 2, 0.06, c], 0, g)
          box(0.05, 0.04, Math.max(0.1, l - 0.4), M.lime, [sd * (LINK_W / 2 - 0.12), 0.05, c], 0, g)
        }
        for (let m = 0; m <= L / 2; m += 2.4)
          for (const sg of m ? [1, -1] : [1]) {
            if (open && Math.sign(open.x) === sd && Math.abs(sg * m - open.z) < 2.0) continue
            box(0.08, LINK_H, 0.08, blackMetal, [(sd * LINK_W) / 2, LINK_H / 2, sg * m], 0, g)
          }
      }
    }
    HQ_LINKS.forEach((pts) => {
      for (let n = 0; n < pts.length - 1; n++) {
        const [x0, z0] = pts[n]
        const [x1, z1] = pts[n + 1]
        run(x0, z0, x1, z1, LINK_W / 2, LINK_W / 2)
      }
    })

    /* the courtyard, seen through the glass: a lawn round a long lime-edged pool, trees
       at its edges, low bollards; lit softly from above, as if by the dusk and the rooms */
    const { x0, x1, z0, z1 } = HQ_COURT
    const cx = (x0 + x1) / 2
    const cz = (z0 + z1) / 2
    box(x1 - x0, 0.06, z1 - z0, std('#1d361b', 0.9, 0, { emissive: '#0b1a0a' }), [cx, 0, cz])
    box(16, 0.3, 6, stoneDark, [cx, 0.15, cz])
    box(15.2, 0.05, 5.2, phys({ color: '#0b1a22', roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03 }), [cx, 0.29, cz])
    for (const sd of [-1, 1]) {
      box(15.4, 0.04, 0.06, M.lime, [cx, 0.31, cz + sd * 2.62])
      box(0.06, 0.04, 5.2, M.lime, [cx + sd * 7.72, 0.31, cz])
    }
    const leafA = std('#24603a', 0.6, 0, { emissive: '#0c2414', side: THREE.DoubleSide })
    const leafB = std('#2f7445', 0.6, 0, { emissive: '#0f2c18', side: THREE.DoubleSide })
    const trunk = std('#4a3020', 0.8, 0, { emissive: '#140c07' })
    const r = rng(11)
    for (const [x, z, big] of [[11, -42, 1], [47, -42, 1], [11, -78, 1], [47, -78, 1], [9.8, -60, 1], [48.2, -60, 1], [18.6, -60, 0], [39.4, -60, 0]]) {
      planter(big ? 1.6 : 1.1, big ? 1.6 : 1.1, 0.6, x, z)
      const sc = big ? 1.5 + r() * 0.5 : 1.05
      const g = new THREE.Group()
      cyl(0.05 * sc, 0.08 * sc, 1.7 * sc, trunk, [0, 0.85 * sc, 0], 8, g)
      for (let n = 0; n < 16; n++) {
        const a = r() * Math.PI * 2
        const rr = (0.1 + r() * 0.55) * sc
        const m = new THREE.Mesh(new THREE.IcosahedronGeometry((0.2 + r() * 0.16) * sc, 1), n % 2 ? leafA : leafB)
        m.position.set(Math.cos(a) * rr, (1.5 + r() * 1.1) * sc, Math.sin(a) * rr)
        m.scale.set(1, 0.7, 1)
        m.rotation.set(r(), r() * 3, r())
        g.add(m)
      }
      g.position.set(x, 0.6, z)
      statics.add(g)
    }
    for (let x = 10; x < 50; x += 6)
      for (const z of [z1 - 1.6, z0 + 1.6]) {
        cyl(0.09, 0.09, 0.7, blackMetal, [x, 0.35, z], 12)
        cyl(0.07, 0.07, 0.08, M.strip, [x, 0.66, z], 12)
      }
  }

  /** furniture in the walk's way (or between a stop and its panel) is left out */
  const clearWay = () => {
    const segs: [THREE.Vector3, THREE.Vector3, number][] = []
    // the screen's own shape and its class's range (a phone's walk is laid out for the phone's panels)
    const cur = window.innerWidth / Math.max(1, window.innerHeight)
    for (const a of cur < 0.8 ? [cur, 0.46, 0.75] : [cur, 1.25, 1.78]) {
      const cv = walkCurves(a)
      const pts = cv.p.getPoints(cv.K.length * 12)
      for (let n = 0; n < pts.length - 1; n++) if (pts[n].z < -0.5 && pts[n].y < 12) segs.push([pts[n], pts[n + 1], 0.55])
      PANELS.forEach((_, i) => {
        const P = panelPlace(PANELS[i])
        const [st] = station(i, a)
        const from = new THREE.Vector3(...st)
        const to = new THREE.Vector3(...P.c)
        to.addScaledVector(from.clone().sub(to).normalize(), 0.45)
        segs.push([from, to, 0.2])
      })
    }
    const units: THREE.Object3D[] = []
    for (const host of [statics, dyn])
      for (const o of host.children) {
        if (o.userData.pivot) units.push(...o.children.filter((c) => !c.userData.keep))
        else if (!o.userData.placed && !o.userData.keep) units.push(o)
      }
    const bb = new THREE.Box3()
    const size = new THREE.Vector3()
    const lo = new THREE.Vector3()
    const hi = new THREE.Vector3()
    const hit = (a: THREE.Vector3, b: THREE.Vector3) => {
      // the segment against the (grown) box, slab by slab
      let t0 = 0
      let t1 = 1
      for (const ax of ['x', 'y', 'z'] as const) {
        const d = b[ax] - a[ax]
        if (Math.abs(d) < 1e-9) {
          if (a[ax] < lo[ax] || a[ax] > hi[ax]) return false
          continue
        }
        let u0 = (lo[ax] - a[ax]) / d
        let u1 = (hi[ax] - a[ax]) / d
        if (u0 > u1) [u0, u1] = [u1, u0]
        t0 = Math.max(t0, u0)
        t1 = Math.min(t1, u1)
        if (t0 > t1) return false
      }
      return true
    }
    statics.updateMatrixWorld(true)
    dyn.updateMatrixWorld(true)
    for (const o of units) {
      bb.setFromObject(o)
      if (bb.isEmpty()) continue
      bb.getSize(size)
      // furniture only: never the walls, floors, ceilings, the links' glass
      if (size.x > 6 || size.z > 6 || bb.max.y > 4.2 || size.y < 0.12 || bb.min.y > 3) continue
      const gone = segs.some(([a, b, r]) => {
        lo.set(bb.min.x - r, bb.min.y - (r > 0.3 ? 0.45 : 0.2), bb.min.z - r)
        hi.set(bb.max.x + r, bb.max.y + (r > 0.3 ? 0.55 : 0.2), bb.max.z + r)
        if (Math.max(a.x, b.x) < lo.x || Math.min(a.x, b.x) > hi.x || Math.max(a.z, b.z) < lo.z || Math.min(a.z, b.z) > hi.z) return false
        return hit(a, b)
      })
      if (gone) {
        o.removeFromParent()
        o.traverse((x) => (x as THREE.Mesh).geometry?.dispose())
      }
    }
  }

  /* ---------------------------------------------------- the garden and roof you can play with */
  /*
   * Seen from the roof and from over the courtyard (built straight into the plan):
   *  - a field of glowing fibre-optic stalks across the lawn: point at it and light ripples
   *    out from where you point; click or tap for a big ring of colour;
   *  - lanterns floating over the pool: point at one and it swells; tap it and it rises,
   *    changes colour and drops a ring on the water;
   *  - light pads on the roof deck: tap one and it bounces, changes colour and throws sparks;
   *  - fireflies over the deck and the garden that drift toward where you point;
   *  - festoon strings across the courtyard and soft uplights under its trees.
   * Everything eases in and out: no flashes.
   */
  const buildPlay = () => {
    const PAL = [LIME, CYAN, VIOLET, PINK, WARM].map((c) => new THREE.Color(c))
    const C = HQ_COURT
    const gcx = (C.x0 + C.x1) / 2
    const gcz = (C.z0 + C.z1) / 2
    const POOL = { x0: gcx - 8, x1: gcx + 8, z0: gcz - 3, z1: gcz + 3 }
    const TREES = [[11, -42], [47, -42], [11, -78], [47, -78], [9.8, -60], [48.2, -60], [18.6, -60], [39.4, -60]]
    const additive = (c: THREE.Color | string, extra: THREE.MeshBasicMaterialParameters = {}) =>
      new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, ...extra })
    const ptsMat = (size: number, extra: THREE.PointsMaterialParameters = {}) =>
      new THREE.PointsMaterial({ map: glowTex, size, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, vertexColors: true, ...extra })
    const keep = (o: THREE.Object3D) => ((o.userData.keep = true), dyn.add(o), o)
    const r = rng(123)

    // --- the stalks
    const NS = mobile ? 170 : 340
    const base: number[] = []
    while (base.length < NS * 4) {
      const x = C.x0 + 1.2 + r() * (C.x1 - C.x0 - 2.4)
      const z = C.z0 + 1.2 + r() * (C.z1 - C.z0 - 2.4)
      if (x > POOL.x0 - 1 && x < POOL.x1 + 1 && z > POOL.z0 - 1 && z < POOL.z1 + 1) continue
      if (TREES.some(([tx, tz]) => Math.hypot(x - tx, z - tz) < 1.5)) continue
      base.push(x, 0.55 + r() * 0.55, z, r() * Math.PI * 2)
    }
    const tipP = new Float32Array(NS * 3)
    const tipC = new Float32Array(NS * 3)
    const stemP = new Float32Array(NS * 6)
    for (let i = 0; i < NS; i++) {
      stemP.set([base[i * 4], 0.06, base[i * 4 + 2], base[i * 4], base[i * 4 + 1], base[i * 4 + 2]], i * 6)
    }
    const tipG = new THREE.BufferGeometry()
    tipG.setAttribute('position', new THREE.BufferAttribute(tipP, 3))
    tipG.setAttribute('color', new THREE.BufferAttribute(tipC, 3))
    const tips = keep(new THREE.Points(tipG, ptsMat(0.7))) as THREE.Points
    tips.frustumCulled = false
    const stemG = new THREE.BufferGeometry()
    stemG.setAttribute('position', new THREE.BufferAttribute(stemP, 3))
    const stems = keep(new THREE.LineSegments(stemG, new THREE.LineBasicMaterial({ color: new THREE.Color('#2c4a26'), transparent: true, opacity: 0.7 }))) as THREE.LineSegments
    stems.frustumCulled = false
    // ripples running out through them
    type Ripple = { x: number; z: number; t0: number; amp: number; c: THREE.Color; speed: number }
    const ripples: Ripple[] = []
    const ripple = (x: number, z: number, t0: number, amp: number, c: THREE.Color, speed = 6) => {
      ripples.push({ x, z, t0, amp, c, speed })
      if (ripples.length > 14) ripples.shift()
    }
    // a glow on the lawn under the pointer
    const aimMat = additive(new THREE.Color(LIME).multiplyScalar(0.5), { map: glowTex, opacity: 0 })
    const aim = keep(new THREE.Mesh(new THREE.PlaneGeometry(5, 5), aimMat))
    aim.rotation.x = -Math.PI / 2

    // --- lanterns over the pool
    type Lantern = { g: THREE.Group; mat: THREE.MeshBasicMaterial; halo: THREE.MeshBasicMaterial; hit: THREE.Mesh; x: number; y: number; z: number; ph: number; ci: number; col: THREE.Color; lift: number; t0: number; over: number }
    const lanterns: Lantern[] = []
    const hitMat = new THREE.MeshBasicMaterial({ visible: false })
    for (let i = 0; i < 9; i++) {
      const x = POOL.x0 + 2 + (i % 5) * 3 + (i >= 5 ? 1.5 : 0)
      const z = gcz + (i >= 5 ? 1.3 : -1.1)
      const ci = i % PAL.length
      const col = PAL[ci].clone()
      const g = new THREE.Group()
      const mat = new THREE.MeshBasicMaterial({ color: col.clone(), toneMapped: false })
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14), mat))
      const halo = additive(col.clone().multiplyScalar(0.6), { map: glowTex })
      const hp = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), halo)
      g.add(hp)
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.75, 10, 8), hitMat)
      g.add(hit)
      keep(g)
      lanterns.push({ g, mat, halo, hit, x, y: 1.7 + r() * 0.7, z, ph: r() * 6, ci, col, lift: 0, t0: -99, over: 0 })
    }
    // rings on the water
    const rings: { m: THREE.Mesh; mat: THREE.MeshBasicMaterial; t0: number }[] = []
    for (let i = 0; i < 8; i++) {
      const mat = additive(new THREE.Color(LIME), { opacity: 0, side: THREE.DoubleSide })
      const m = keep(new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 48), mat)) as THREE.Mesh
      m.rotation.x = -Math.PI / 2
      m.visible = false
      rings.push({ m, mat, t0: -99 })
    }
    let ringN = 0
    const splash = (x: number, z: number, c: THREE.Color, t: number) => {
      const R = rings[ringN++ % rings.length]
      R.m.position.set(x, 0.33, z)
      R.mat.color.copy(c)
      R.t0 = t
      R.m.visible = true
    }

    // --- festoons across the courtyard and uplights under the trees
    const bulbs: number[] = []
    const bulbC: number[] = []
    const warmB = new THREE.Color('#ffc98a')
    for (const z of [C.z0 + 9, gcz, C.z1 - 9]) {
      for (let n = 0; n <= 36; n++) {
        const u = n / 36
        bulbs.push(C.x0 + 1 + u * (C.x1 - C.x0 - 2), 4.6 - 1.1 * (1 - (u * 2 - 1) ** 2), z)
        bulbC.push(warmB.r * 2.2, warmB.g * 2.2, warmB.b * 2.2)
      }
      for (const x of [C.x0 + 1, C.x1 - 1]) cyl(0.06, 0.06, 4.7, blackMetal, [x, 2.35, z], 8, dyn).userData.keep = true
    }
    const bG = new THREE.BufferGeometry()
    bG.setAttribute('position', new THREE.Float32BufferAttribute(bulbs, 3))
    bG.setAttribute('color', new THREE.Float32BufferAttribute(bulbC, 3))
    keep(new THREE.Points(bG, ptsMat(0.55)))
    for (const [x, z] of TREES) {
      const m = keep(new THREE.Mesh(new THREE.PlaneGeometry(4.5, 4.5), additive(new THREE.Color('#ffd7a0').multiplyScalar(0.18), { map: glowTex })))
      m.rotation.x = -Math.PI / 2
      m.position.set(x, 0.62, z)
    }
    // a soft light on the lawn all round, so it reads from above
    {
      const m = keep(new THREE.Mesh(new THREE.PlaneGeometry(C.x1 - C.x0, C.z1 - C.z0), additive(new THREE.Color('#9fd08a').multiplyScalar(0.05), { map: glowTex })))
      m.rotation.x = -Math.PI / 2
      m.position.set(gcx, 0.07, gcz)
    }

    // --- light pads on the roof deck (by the parapet on the lounge's side)
    type Pad = { g: THREE.Group; mat: THREE.MeshBasicMaterial; halo: THREE.MeshBasicMaterial; hit: THREE.Mesh; p: V3; ci: number; col: THREE.Color; t0: number; over: number }
    const pads: Pad[] = []
    for (let i = 0; i < 5; i++) {
      const p = RW(7, -6.3, DECK_Y + 0.12, -110.3 - i * 1.15)
      const ci = (i + 1) % PAL.length
      const col = PAL[ci].clone()
      const g = new THREE.Group()
      g.position.set(...p)
      const mat = new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(0.8), toneMapped: false })
      g.add(new THREE.Mesh(new THREE.SphereGeometry(0.34, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat))
      cyl(0.4, 0.42, 0.06, blackMetal, [0, 0.03, 0], 32, g)
      const halo = additive(col.clone().multiplyScalar(0.35), { map: glowTex })
      const hp = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.8), halo)
      hp.rotation.x = -Math.PI / 2
      hp.position.y = 0.02
      g.add(hp)
      const hit = new THREE.Mesh(new THREE.SphereGeometry(0.6, 10, 8), hitMat)
      hit.position.y = 0.2
      g.add(hit)
      keep(g)
      pads.push({ g, mat, halo, hit, p, ci, col, t0: -99, over: 0 })
    }

    // --- sparks (bursts) and fireflies
    const NSP = 160
    const spP = new Float32Array(NSP * 3)
    const spC = new Float32Array(NSP * 3)
    const spV = new Float32Array(NSP * 3)
    const spL = new Float32Array(NSP).fill(0)
    const spK: THREE.Color[] = Array.from({ length: NSP }, () => new THREE.Color())
    const spG = new THREE.BufferGeometry()
    spG.setAttribute('position', new THREE.BufferAttribute(spP, 3))
    spG.setAttribute('color', new THREE.BufferAttribute(spC, 3))
    const sparks = keep(new THREE.Points(spG, ptsMat(0.16))) as THREE.Points
    sparks.frustumCulled = false
    let spN = 0
    const burst = (x: number, y: number, z: number, c: THREE.Color, n = 26) => {
      for (let k = 0; k < n; k++) {
        const i = spN++ % NSP
        const a = r() * Math.PI * 2
        const up = 2.2 + r() * 2.4
        const out = 0.8 + r() * 1.6
        spP.set([x, y, z], i * 3)
        spV.set([Math.cos(a) * out, up, Math.sin(a) * out], i * 3)
        spL[i] = 1
        spK[i].copy(c).lerp(new THREE.Color('#ffffff'), r() * 0.4)
      }
    }
    const NF = mobile ? 40 : 80
    const ffP = new Float32Array(NF * 3)
    const ffC = new Float32Array(NF * 3)
    const ffHome: number[] = []
    const ffSeed: number[] = []
    const deckC = RW(7, 0, 0, zMid(7))
    for (let i = 0; i < NF; i++) {
      const onDeck = i < NF * 0.4
      const x = onDeck ? deckC[0] + (r() - 0.5) * 16 : C.x0 + 2 + r() * (C.x1 - C.x0 - 4)
      const z = onDeck ? deckC[2] + (r() - 0.5) * 14 : C.z0 + 2 + r() * (C.z1 - C.z0 - 4)
      const y = onDeck ? DECK_Y + 0.8 + r() * 2 : 0.8 + r() * 3
      ffHome.push(x, y, z)
      ffP.set([x, y, z], i * 3)
      ffSeed.push(r() * 10, 0.5 + r())
      const c = r() < 0.7 ? new THREE.Color('#d8ff9a') : new THREE.Color('#ffd28a')
      ffC.set([c.r, c.g, c.b], i * 3)
    }
    const ffG = new THREE.BufferGeometry()
    ffG.setAttribute('position', new THREE.BufferAttribute(ffP, 3))
    ffG.setAttribute('color', new THREE.BufferAttribute(ffC.slice(), 3))
    const flies = keep(new THREE.Points(ffG, ptsMat(0.24))) as THREE.Points
    flies.frustumCulled = false

    // --- the pointer: what it is over, and taps
    const rc = new THREE.Raycaster()
    const hitList = [...lanterns.map((l) => l.hit), ...pads.map((p) => p.hit)]
    const lawnPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.8)
    const deckPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(DECK_Y + 1.0))
    const hitP = new THREE.Vector3()
    const aimAt = new THREE.Vector3(0, -99, 0)
    let lastClicks = -1
    let lastRipple = 0
    const roofFoot = HQ_FOOT[7]
    const tmpC = new THREE.Color()
    const base0 = new THREE.Color()

    dynamic.push({
      tick: (t, dt) => {
        // only up on the roof and over the courtyard: the pointer plays with the garden
        const up = view.cam.y > HEIGHT[7] + 0.4
        const clicked = view.clicks !== lastClicks && lastClicks >= 0
        lastClicks = view.clicks
        let overObj: THREE.Object3D | null = null
        let onLawn = false
        let onDeck = false
        if (up && view.ray) {
          rc.ray.copy(view.ray)
          const hits = rc.intersectObjects(hitList, false)
          if (hits.length) overObj = hits[0].object
          else if (rc.ray.intersectPlane(deckPlane, hitP) && hitP.x > roofFoot[0] && hitP.x < roofFoot[1] && hitP.z > roofFoot[2] && hitP.z < roofFoot[3]) {
            onDeck = true
            aimAt.copy(hitP)
          } else if (rc.ray.intersectPlane(lawnPlane, hitP) && hitP.x > C.x0 && hitP.x < C.x1 && hitP.z > C.z0 && hitP.z < C.z1) {
            onLawn = true
            aimAt.copy(hitP)
          }
        }
        if (!onLawn && !onDeck && !overObj) aimAt.y = -99
        view.hover = overObj ? 'Tap' : onLawn ? 'Touch' : ''

        // lawn: ripples follow the pointer, a tap sends a big ring of colour
        if (onLawn && t - lastRipple > 0.22) {
          lastRipple = t
          ripple(hitP.x, hitP.z, t, 0.7, PAL[0], 5)
        }
        if (onLawn && clicked) {
          const c = PAL[Math.floor(r() * PAL.length)]
          ripple(hitP.x, hitP.z, t, 2.4, c, 7)
          if (hitP.x > POOL.x0 && hitP.x < POOL.x1 && hitP.z > POOL.z0 && hitP.z < POOL.z1) splash(hitP.x, hitP.z, c, t)
        }
        aim.position.set(aimAt.x, 0.09, aimAt.z)
        aimMat.opacity += ((onLawn ? 1 : 0) - aimMat.opacity) * Math.min(1, dt * 6)

        // stalks: a slow wave of lime and cyan, ripples on top, a little sway
        for (let i = 0; i < NS; i++) {
          const x = base[i * 4]
          const h = base[i * 4 + 1]
          const z = base[i * 4 + 2]
          const ph = base[i * 4 + 3]
          const sx = Math.sin(t * 0.9 + ph) * 0.06
          tipP[i * 3] = x + sx
          tipP[i * 3 + 1] = h
          tipP[i * 3 + 2] = z + Math.cos(t * 0.7 + ph) * 0.05
          const w = 0.5 + 0.5 * Math.sin((x - gcx) * 0.25 + (z - gcz) * 0.18 - t * 0.6)
          base0.copy(PAL[0]).lerp(PAL[1], w).multiplyScalar(0.5 + 0.15 * Math.sin(t * 1.3 + ph))
          let rr = base0.r
          let gg = base0.g
          let bb = base0.b
          for (const R of ripples) {
            const age = t - R.t0
            if (age < 0 || age > 5) continue
            const d = Math.hypot(x - R.x, z - R.z) - age * R.speed
            const k = R.amp * Math.exp(-d * d * 0.5) * Math.exp(-age * 0.8)
            if (k < 0.01) continue
            rr += R.c.r * k
            gg += R.c.g * k
            bb += R.c.b * k
          }
          tipC[i * 3] = rr
          tipC[i * 3 + 1] = gg
          tipC[i * 3 + 2] = bb
        }
        tipG.attributes.position.needsUpdate = true
        tipG.attributes.color.needsUpdate = true

        // lanterns: bob, swell under the pointer, rise when tapped
        for (const L of lanterns) {
          const isOver = overObj === L.hit
          L.over += ((isOver ? 1 : 0) - L.over) * Math.min(1, dt * 8)
          if (isOver && clicked) {
            L.t0 = t
            L.ci = (L.ci + 1) % PAL.length
            splash(L.x, L.z, PAL[L.ci], t)
            ripple(L.x, L.z, t, 1.8, PAL[L.ci], 7)
            burst(L.x, L.y + 0.2, L.z, PAL[L.ci], 18)
          }
          const age = t - L.t0
          const lift = age < 5 ? Math.sin(Math.min(1, age / 5) * Math.PI) * 3.2 : 0
          L.col.lerp(PAL[L.ci], Math.min(1, dt * 2.5))
          L.g.position.set(L.x, L.y + lift + Math.sin(t * 0.8 + L.ph) * 0.18, L.z)
          L.g.scale.setScalar(1 + 0.35 * L.over)
          L.mat.color.copy(L.col).multiplyScalar(1.2 + 0.9 * L.over)
          L.halo.color.copy(L.col).multiplyScalar(0.5 + 0.6 * L.over)
          L.g.children[1].quaternion.copy(view.quat)
        }
        // rings on the water
        for (const R of rings) {
          const age = t - R.t0
          if (!R.m.visible) continue
          if (age > 2.6) {
            R.m.visible = false
            continue
          }
          R.m.scale.setScalar(0.3 + age * 1.6)
          R.mat.opacity = (1 - age / 2.6) * 0.9
        }

        // pads: glow, swell under the pointer, bounce and spark when tapped
        for (const P of pads) {
          const isOver = overObj === P.hit
          P.over += ((isOver ? 1 : 0) - P.over) * Math.min(1, dt * 8)
          if (isOver && clicked) {
            P.t0 = t
            P.ci = (P.ci + 1) % PAL.length
            burst(P.p[0], P.p[1] + 0.4, P.p[2], PAL[P.ci], 30)
          }
          const age = t - P.t0
          const hop = age < 1.2 ? Math.abs(Math.sin(age * Math.PI * 2.2)) * 0.45 * (1 - age / 1.2) : 0
          P.col.lerp(PAL[P.ci], Math.min(1, dt * 3))
          P.g.children[0].position.y = hop
          P.g.children[0].scale.setScalar(1 + 0.18 * P.over)
          const breathe = 0.75 + 0.15 * Math.sin(t * 1.4 + P.p[2])
          P.mat.color.copy(P.col).multiplyScalar(breathe + 0.8 * P.over)
          P.halo.color.copy(P.col).multiplyScalar(0.35 + 0.4 * P.over + (age < 1 ? 0.6 * (1 - age) : 0))
        }

        // sparks
        for (let i = 0; i < NSP; i++) {
          if (spL[i] <= 0) {
            spC[i * 3] = spC[i * 3 + 1] = spC[i * 3 + 2] = 0
            continue
          }
          spL[i] -= dt * 0.7
          spV[i * 3 + 1] -= 4.5 * dt
          spP[i * 3] += spV[i * 3] * dt
          spP[i * 3 + 1] += spV[i * 3 + 1] * dt
          spP[i * 3 + 2] += spV[i * 3 + 2] * dt
          const k = Math.max(0, spL[i]) * 1.6
          tmpC.copy(spK[i]).multiplyScalar(k)
          spC.set([tmpC.r, tmpC.g, tmpC.b], i * 3)
        }
        spG.attributes.position.needsUpdate = true
        spG.attributes.color.needsUpdate = true

        // fireflies: drift round home, lean toward where you point
        const pull = aimAt.y > -50
        for (let i = 0; i < NF; i++) {
          const [s0, sp] = [ffSeed[i * 2], ffSeed[i * 2 + 1]]
          let hx = ffHome[i * 3] + Math.sin(t * 0.3 * sp + s0) * 1.2
          let hy = ffHome[i * 3 + 1] + Math.sin(t * 0.5 * sp + s0 * 2) * 0.4
          let hz = ffHome[i * 3 + 2] + Math.cos(t * 0.27 * sp + s0) * 1.2
          if (pull) {
            const dx = aimAt.x - hx
            const dz = aimAt.z - hz
            const d = Math.hypot(dx, dz)
            if (d < 7) {
              const k = (1 - d / 7) * 0.8
              hx += dx * k + Math.cos(t * 2 * sp + s0) * 0.6 * k
              hz += dz * k + Math.sin(t * 2 * sp + s0) * 0.6 * k
              hy += (aimAt.y + 0.4 - hy) * k * 0.6
            }
          }
          const e = Math.min(1, dt * 2.2)
          ffP[i * 3] += (hx - ffP[i * 3]) * e
          ffP[i * 3 + 1] += (hy - ffP[i * 3 + 1]) * e
          ffP[i * 3 + 2] += (hz - ffP[i * 3 + 2]) * e
          const tw = 0.55 + 0.45 * Math.sin(t * 1.7 * sp + s0)
          const col = ffG.attributes.color.array as Float32Array
          col[i * 3] = ffC[i * 3] * tw
          col[i * 3 + 1] = ffC[i * 3 + 1] * tw
          col[i * 3 + 2] = ffC[i * 3 + 2] * tw
        }
        ffG.attributes.position.needsUpdate = true
        ffG.attributes.color.needsUpdate = true
      },
    })
  }

  /* ---------------------------------------------------- merge statics */
  const merged_: THREE.Mesh[] = []
  {
    // then each room is turned and set in its place round the courtyard
    if (rooms >= 2) {
      const pivots = new Map<string, THREE.Group>()
      const pivot = (host: THREE.Group, i: number) => {
        const key = `${host.id}:${i}`
        let g = pivots.get(key)
        if (!g) {
          g = new THREE.Group()
          g.matrixAutoUpdate = false
          g.matrix.copy(hqRoomMatrix(i))
          g.userData.pivot = true
          host.add(g)
          pivots.set(key, g)
        }
        return g
      }
      const bb = new THREE.Box3()
      const c = new THREE.Vector3()
      for (const host of [statics, dyn]) {
        host.updateMatrixWorld(true)
        for (const o of [...host.children]) {
          if (o.userData.placed) continue
          bb.setFromObject(o)
          if (bb.isEmpty()) continue
          const i = roomOf(bb.getCenter(c).z)
          if (i >= 2) pivot(host, i).add(o)
        }
      }
      // every room has its own wall and door at the near end now (the link comes in there)
      for (let i = 2; i <= Math.min(rooms, 7); i++) wallZ(zTop(i), HEIGHT[i], true, M.wall, pivot(statics, i))
      buildLinks()
      clearWay()
      if (rooms >= 7) buildPlay()
    }
    statics.updateMatrixWorld(true)
    const groups = new Map<THREE.Material, THREE.BufferGeometry[]>()
    const keep: THREE.Mesh[] = []
    statics.traverse((o) => {
      const m = o as THREE.Mesh
      if (!m.isMesh) return
      const mat = m.material as THREE.Material
      if (mat.transparent || m.userData.keep) return void keep.push(m)
      let g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()
      g.applyMatrix4(m.matrixWorld)
      for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k)
      if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2))
      g.morphAttributes = {}
      ;(groups.get(mat) ?? groups.set(mat, []).get(mat)!).push(g)
      m.geometry.dispose()
    })
    for (const m of keep) {
      m.updateMatrixWorld(true)
      const w = m.matrixWorld.clone()
      m.removeFromParent()
      m.matrix.copy(w)
      m.matrix.decompose(m.position, m.quaternion, m.scale)
      dyn.add(m)
    }
    parent.remove(statics)
    for (const [mat, list] of groups) {
      const merged = mergeGeometries(list)
      list.forEach((g) => g.dispose())
      if (!merged) continue
      const mesh = new THREE.Mesh(merged, mat)
      mesh.matrixAutoUpdate = false
      parent.add(mesh)
      merged_.push(mesh)
    }
  }

  /* ---------------------------------------------------- lights (pooled per room) */
  const ROOM_LIGHTS: { p: V3; c: string; i: number }[][] = [
    // the forecourt under the band, the lobby glowing through the glass, a soft warm fill on the left pier
    [{ p: [0, 6.4, 5], c: '#fff1dc', i: 55 }, { p: [0, 5.6, -5], c: '#ffe6c4', i: 95 }, { p: [-10, 2.6, 3.5], c: '#ffe2bf', i: 6 }],
  ]
  const ACC = ['', LIME, CYAN, LIME, PINK, WARM, CYAN, LIME]
  for (let i = 1; i <= 7; i++) {
    const s = SIDE(i)
    ROOM_LIGHTS.push([
      { p: [0, HEIGHT[i] - 0.8, zMid(i) + 3], c: '#fff1e0', i: 60 },
      { p: [s * 5, 3, zMid(i)], c: ACC[i], i: 26 },
      { p: [-s * 4.5, 3, zMid(i) - 3], c: '#ffe9cf', i: 40 },
    ])
  }
  // the workshop's accent light stands back from its feature wall, so it does not shine off the boards
  ROOM_LIGHTS[6][1] = { p: [1.5, 4.2, zMid(6) + 2], c: ACC[6], i: 14 }
  // the roof terrace: the festoons' warm light, a softer fill, a little lime by the stair
  ROOM_LIGHTS.push([
    { p: [-1, DECK_Y + 3.4, -116], c: '#ffd9a8', i: 70 },
    { p: [-5, DECK_Y + 2.6, -110.5], c: '#ffe6c4', i: 35 },
    { p: [6, DECK_Y + 2.2, -124], c: LIME, i: 10 },
  ])
  ROOM_LIGHTS.forEach((list, r) => list.forEach((L) => (L.p = RW(Math.min(7, r), ...L.p))))
  // the garden: a warm wash from above, a fill by the far stones, a little lime off the pool
  ROOM_LIGHTS.push([
    { p: [29, 7, -60], c: '#ffdcb0', i: 150 },
    { p: [29, 4.5, -45], c: '#ffe6c4', i: 60 },
    { p: [29, 1.4, -60], c: LIME, i: 12 },
  ])
  // every point light costs every lit material in the scene, so a host scene can ask for fewer
  const pool = Array.from({ length: lights ?? (rooms > 0 ? 6 : 3) }, () => {
    const l = new THREE.PointLight('#ffffff', 0, 22, 1.8)
    parent.add(l)
    return l
  })
  const setLights = (k: number) => {
    const top = rooms >= 7 ? 8 : 7
    const a = Math.min(top, Math.max(0, Math.floor(k)))
    const b = Math.min(top, a + 1)
    // switch over while walking through the door (up to the roof: once you are on the stair)
    const f = a === 7 ? Math.min(1, Math.max(0, (k - 8.0) / 0.4)) : Math.min(1, Math.max(0, (k - a - 0.5) / 0.5))
    ;(rooms > 0 ? [a, b] : [0]).forEach((r, j) => {
      const w = j ? f : 1 - f
      ROOM_LIGHTS[r].forEach((L, n) => {
        const l = pool[j * 3 + n]
        if (!l) return
        l.position.set(...L.p)
        l.color.set(L.c)
        l.intensity = L.i * w
      })
    })
  }

  /** the walk's lights: the two zones nearest the camera, faded across as you go between them */
  const zw = new Float32Array(ROOM_LIGHTS.length)
  const zt = new Float32Array(ROOM_LIGHTS.length)
  const rectD = (x: number, z: number, [x0, x1, z0, z1]: number[]) => Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(z0 - z, 0, z - z1))
  let first = true
  const setLightsAt = (p: THREE.Vector3, dt: number) => {
    const dist = ROOM_LIGHTS.map((_, i) => {
      if (i === ZONE_ROOF) return rectD(p.x, p.z, HQ_FOOT[7]) + Math.max(0, 6.5 - p.y) * 2
      if (i === ZONE_GARDEN) return rectD(p.x, p.z, [HQ_COURT.x0, HQ_COURT.x1, HQ_COURT.z0, HQ_COURT.z1]) + Math.max(0, p.y - 6)
      return rectD(p.x, p.z, HQ_FOOT[i]) + (i === 7 ? Math.max(0, p.y - 3) * 2 : Math.max(0, p.y - 6))
    })
    const order = dist.map((d, i) => [d, i]).sort((a, b) => a[0] - b[0])
    const [da, a] = order[0]
    const [db, b] = order[1]
    zt.fill(0)
    zt[a] = (db + 1e-3) / (da + db + 2e-3)
    zt[b] = (da + 1e-3) / (da + db + 2e-3)
    const ease = first ? 1 : Math.min(1, dt * 3)
    first = false
    for (let i = 0; i < zw.length; i++) zw[i] += (zt[i] - zw[i]) * ease
    const top = Array.from(zw, (w, i) => [w, i]).sort((x, y) => y[0] - x[0])
    for (let j = 0; j < 2; j++) {
      const [w, r] = top[j]
      ROOM_LIGHTS[r].forEach((L, n) => {
        const l = pool[j * 3 + n]
        if (!l) return
        l.position.set(...L.p)
        l.color.set(L.c)
        l.intensity = L.i * w
      })
    }
  }

  const update = (t: number, dt: number, v?: { cam: THREE.Vector3; quat: THREE.Quaternion; ray: THREE.Ray | null; clicks: number }) => {
    if (v) {
      view.cam.copy(v.cam)
      view.quat.copy(v.quat)
      view.ray = v.ray
      view.clicks = v.clicks
    }
    holoMats.forEach((m) => (m.uniforms.uTime.value = t))
    dynamic.forEach((d) => d.tick(t, dt))
  }
  const dispose = () => {
    const gone = new Set<THREE.Material>()
    const kill = (o: THREE.Object3D) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose()
      const mat = m.material as THREE.Material | THREE.Material[] | undefined
      ;(Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => gone.has(x) || (gone.add(x), x.dispose()))
    }
    dyn.traverse(kill)
    merged_.forEach(kill)
    parent.remove(dyn, ...merged_, ...pool)
    textures.forEach((t) => t.dispose())
  }
  return { setLights, setLightsAt, update, dispose, view }
}

/* ------------------------------------------------------------- the view from the roof */
/**
 * What the roof terrace looks out on (the walk's own scene has nothing outside the
 * building): a dusk sky with stars and the moon, the city ringing the horizon with lit
 * windows, and the show off in front of the building, its wheel turning, the LED wall
 * glowing, soft beams swaying. Everything moves slowly and nothing is fine enough to
 * shimmer; none of it is drawn until you climb the stair.
 */
function buildRoofView(scene: THREE.Scene, mobile: boolean) {
  const root = new THREE.Group()
  root.visible = false
  scene.add(root)
  const kill: { dispose(): void }[] = []
  const C = new THREE.Vector3(...RW(7, 0, 0, zTop(7) - 9)) // the terrace

  // the sky: warm dusk low down, strongest toward the show (+z), deep blue overhead
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { uK: { value: 0 } },
    vertexShader: /* glsl */ `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uK; varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 top = vec3(0.006, 0.008, 0.02);
        vec3 mid = vec3(0.05, 0.035, 0.08);
        vec3 low = vec3(0.34, 0.15, 0.07);
        float toShow = 0.55 + 0.45 * max(0.0, vDir.z);
        vec3 c = mix(mid, top, smoothstep(0.05, 0.5, h));
        c = mix(c, low * toShow, smoothstep(0.2, 0.0, h) * 0.9);
        c = mix(c, vec3(0.02, 0.02, 0.03), smoothstep(-0.02, -0.12, h));
        gl_FragColor = vec4(c * uK, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), skyMat)
  sky.position.copy(C)
  sky.renderOrder = -2
  root.add(sky)
  kill.push(sky.geometry, skyMat)

  const glow = new THREE.CanvasTexture(radial(128))
  kill.push(glow)
  const r = rng(77)
  // stars, fixed (no twinkle)
  const STARS = mobile ? 300 : 700
  const sp: number[] = []
  for (let i = 0; i < STARS; i++) {
    const a = r() * Math.PI * 2
    const y = 0.12 + r() * 0.88
    const rr = Math.sqrt(1 - y * y)
    sp.push(C.x + Math.cos(a) * rr * 1300, y * 1300, C.z + Math.sin(a) * rr * 1300)
  }
  const starGeo = new THREE.BufferGeometry()
  starGeo.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3))
  const starMat = new THREE.PointsMaterial({ size: 2.2, sizeAttenuation: false, map: glow, color: '#dfe6ff', transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending })
  root.add(new THREE.Points(starGeo, starMat))
  kill.push(starGeo, starMat)
  // the moon, high over the city to the left of the show
  const moonMat = new THREE.SpriteMaterial({ map: glow, color: new THREE.Color('#fff4dc').multiplyScalar(1.4), fog: false, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false })
  const moon = new THREE.Sprite(moonMat)
  moon.position.set(C.x - 520, 430, C.z + 900)
  moon.scale.setScalar(70)
  root.add(moon)
  kill.push(moonMat)

  // the ground beyond the building
  const groundMat = new THREE.MeshBasicMaterial({ color: '#06070a', fog: false })
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), groundMat)
  ground.rotation.x = -Math.PI / 2
  ground.position.set(0, -0.06, C.z)
  root.add(ground)
  kill.push(ground.geometry, groundMat)

  // the city all round, its windows lit (painted in the shader, blended out far away)
  const N = mobile ? 120 : 240
  const cityGeo = new THREE.BoxGeometry(1, 1, 1)
  cityGeo.translate(0, 0.5, 0)
  const cityMat = new THREE.MeshBasicMaterial({ color: '#ffffff', fog: false })
  cityMat.onBeforeCompile = (sh) => {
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
        varying vec3 vLoc; varying vec3 vScl; varying vec3 vNrm; varying vec2 vSeed;
        float h21(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }`,
      )
      .replace(
        '#include <opaque_fragment>',
        `{
          float side = step(abs(vNrm.y), 0.5);
          float u = abs(vNrm.x) > 0.5 ? (vLoc.z + 0.5) * vScl.z : (vLoc.x + 0.5) * vScl.x;
          float v = vLoc.y * vScl.y;
          vec2 g = vec2(u / 2.6, v / 3.3);
          vec2 id = floor(g);
          vec2 f = fract(g);
          vec2 sd = floor(vSeed) + vNrm.xz * 17.0;
          float ratio = 0.16 + 0.3 * h21(sd);
          float lit = step(h21(id + sd * 0.13), ratio) * step(0.15, h21(vec2(id.y, sd.x)));
          float win = step(0.2, f.x) * step(f.x, 0.8) * step(0.22, f.y) * step(f.y, 0.78);
          float px = max(fwidth(g.x), fwidth(g.y));
          float m = mix(ratio * 0.33, win * lit, 1.0 - smoothstep(0.3, 0.8, px)) * side * step(1.0, v) * step(v, vScl.y - 0.8);
          vec3 wc = mix(vec3(1.0, 0.7, 0.38), vec3(0.72, 0.84, 1.0), step(0.72, h21(id.yx + sd)));
          outgoingLight += wc * (0.45 + 0.55 * h21(id * 1.7 + sd)) * m * 0.55;
        }
        #include <opaque_fragment>`,
      )
  }
  const city = new THREE.InstancedMesh(cityGeo, cityMat, N)
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const sc = new THREE.Vector3()
  const ps = new THREE.Vector3()
  const col = new THREE.Color()
  for (let i = 0; i < N; i++) {
    const a = ((i + r()) / N) * Math.PI * 2
    // a downtown off to the right of the show, lower districts elsewhere
    const dt = Math.exp(-((a - 0.55) ** 2) / 0.05)
    const d = 420 + r() * 220 - dt * 60
    const h = 10 + r() * 22 + dt * (20 + r() * 60) + (i % 11 === 0 ? 16 : 0)
    ps.set(C.x + Math.sin(a) * d, 0, C.z + Math.cos(a) * d)
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), a)
    sc.set(10 + r() * 14, h, 10 + r() * 12)
    m4.compose(ps, q, sc)
    city.setMatrixAt(i, m4)
    city.setColorAt(i, col.setRGB(0.03 + r() * 0.02, 0.035 + r() * 0.02, 0.055 + r() * 0.025))
  }
  city.frustumCulled = false
  root.add(city)
  kill.push(cityGeo, cityMat)
  // the warm haze over the city, all round
  const hazeTex = (() => {
    const c = document.createElement('canvas')
    c.width = 4
    c.height = 128
    const g = c.getContext('2d')!
    const gr = g.createLinearGradient(0, 128, 0, 0)
    gr.addColorStop(0, 'rgba(255,150,80,0.5)')
    gr.addColorStop(0.4, 'rgba(200,110,120,0.18)')
    gr.addColorStop(1, 'rgba(80,60,140,0)')
    g.fillStyle = gr
    g.fillRect(0, 0, 4, 128)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  })()
  const hazeMat = new THREE.MeshBasicMaterial({ map: hazeTex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, side: THREE.BackSide })
  const haze = new THREE.Mesh(new THREE.CylinderGeometry(660, 660, 160, 96, 1, true), hazeMat)
  haze.position.set(C.x, 70, C.z)
  root.add(haze)
  kill.push(hazeTex, hazeMat, haze.geometry)

  // the show, out in front of the building
  // (off to one side, so the building's own tall front doesn't hide the stage; the finale
  // fades it out while it is still far off, before the festival's own scene takes over)
  const S = new THREE.Vector3(-40, 0, 230)
  // a warm glow over the crowd
  const crowdMat = new THREE.MeshBasicMaterial({ map: glow, color: new THREE.Color('#ffb070').multiplyScalar(0.55), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false })
  const crowd = new THREE.Mesh(new THREE.PlaneGeometry(220, 140), crowdMat)
  crowd.rotation.x = -Math.PI / 2
  crowd.position.set(S.x, 0.2, S.z - 10)
  root.add(crowd)
  kill.push(crowd.geometry, crowdMat)
  // the Ferris wheel: soft rings, spokes and cars on a turning disc
  const wheelTex = (() => {
    const c = document.createElement('canvas')
    c.width = c.height = 512
    const g = c.getContext('2d')!
    g.translate(256, 256)
    g.lineCap = 'round'
    g.strokeStyle = '#ffcf6a'
    g.lineWidth = 12
    g.beginPath()
    g.arc(0, 0, 228, 0, Math.PI * 2)
    g.stroke()
    g.strokeStyle = '#b9f36a'
    g.lineWidth = 7
    g.beginPath()
    g.arc(0, 0, 150, 0, Math.PI * 2)
    g.stroke()
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2
      g.strokeStyle = i % 2 ? '#ff6fae' : '#b9f36a'
      g.lineWidth = 6
      g.beginPath()
      g.moveTo(Math.cos(a) * 26, Math.sin(a) * 26)
      g.lineTo(Math.cos(a) * 226, Math.sin(a) * 226)
      g.stroke()
      g.fillStyle = i % 3 === 0 ? '#ffffff' : i % 2 ? '#ff6fae' : '#ffcf6a'
      g.beginPath()
      g.arc(Math.cos(a) * 236, Math.sin(a) * 236, 13, 0, Math.PI * 2)
      g.fill()
    }
    g.fillStyle = '#ffffff'
    g.beginPath()
    g.arc(0, 0, 22, 0, Math.PI * 2)
    g.fill()
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    return t
  })()
  const wheelMat = new THREE.MeshBasicMaterial({ map: wheelTex, color: new THREE.Color(1.3, 1.3, 1.3), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false, side: THREE.DoubleSide })
  const wheel = new THREE.Mesh(new THREE.PlaneGeometry(46, 46), wheelMat)
  wheel.position.set(S.x + 92, 27, S.z + 8)
  root.add(wheel)
  kill.push(wheelTex, wheelMat, wheel.geometry)
  // the stage: a dark truss frame round a glowing LED wall that drifts through the colours
  const trussMat = new THREE.MeshBasicMaterial({ color: '#0b0c10', fog: false, transparent: true })
  /** the show's presence, 1 → 0 as the finale flies off toward the festival's own */
  const showA = { value: 1 }
  const stage = new THREE.Group()
  stage.position.set(S.x - 26, 0, S.z + 22)
  root.add(stage)
  const trussGeo = new THREE.BoxGeometry(1, 1, 1)
  for (const [w, h, x, y] of [
    [44, 2.2, 0, 23.5],
    [2.2, 24, -21, 12],
    [2.2, 24, 21, 12],
    [40, 6, 0, 3],
  ]) {
    const piece = new THREE.Mesh(trussGeo, trussMat)
    piece.position.set(x, y, 0)
    piece.scale.set(w, h, 2)
    stage.add(piece)
  }
  const ledMat = new THREE.ShaderMaterial({
    fog: false,
    transparent: true,
    uniforms: { uT: { value: 0 }, uA: showA },
    vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform float uT; uniform float uA; varying vec2 vUv;
      void main(){
        vec3 a = vec3(0.72, 0.95, 0.42);
        vec3 b = vec3(0.48, 0.36, 1.0);
        vec3 c = vec3(0.31, 0.82, 1.0);
        float s = 0.5 + 0.5 * sin(vUv.x * 3.0 + uT * 0.35);
        float s2 = 0.5 + 0.5 * sin(vUv.y * 2.0 - uT * 0.22 + 1.7);
        vec3 col = mix(mix(a, b, s), c, s2 * 0.5);
        gl_FragColor = vec4(col * 1.25, uA);
      }`,
  })
  const led = new THREE.Mesh(new THREE.PlaneGeometry(38, 16), ledMat)
  led.position.set(0, 14.2, 0.6)
  led.rotation.y = Math.PI
  stage.add(led)
  kill.push(trussGeo, trussMat, ledMat, led.geometry)
  // soft beams from the stage roof, swaying slowly
  const beamMat = (c: string) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: { c: { value: new THREE.Color(c) }, uA: showA },
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `uniform vec3 c; uniform float uA; varying vec2 vUv; void main(){ float a = pow(vUv.y, 2.2) * 0.22 * uA; gl_FragColor = vec4(c * a, a); }`,
    })
  const beamGeo = new THREE.ConeGeometry(9, 110, 24, 1, true)
  beamGeo.translate(0, -55, 0) // apex at the origin, opening upward once flipped
  beamGeo.rotateX(Math.PI)
  kill.push(beamGeo)
  const beams = ['#b9f36a', '#ffffff', '#7b5cff', '#b9f36a', '#4fd1ff'].map((c, i) => {
    const m = beamMat(c)
    kill.push(m)
    const b = new THREE.Mesh(beamGeo, m)
    b.position.set(-16 + i * 8, 24.5, 0)
    stage.add(b)
    return b
  })

  return {
    get visible() {
      return root.visible
    },
    set visible(v: boolean) {
      root.visible = v
    },
    update(t: number, k: number, show = 1) {
      if (!root.visible) return
      skyMat.uniforms.uK.value = k
      showA.value = show
      crowdMat.opacity = show
      wheelMat.opacity = show
      trussMat.opacity = show
      crowd.visible = wheel.visible = stage.visible = show > 0.004
      wheel.rotation.z = -t * 0.06
      ledMat.uniforms.uT.value = t
      beams.forEach((b, i) => {
        b.rotation.z = Math.sin(t * 0.22 + i * 1.3) * 0.32
        b.rotation.x = -0.12 + Math.sin(t * 0.17 + i) * 0.1
      })
    },
    dispose() {
      scene.remove(root)
      kill.forEach((d) => d.dispose())
    },
  }
}

export async function createHq({ mobile, base }: { mobile: boolean; base: string }): Promise<Hq> {
  // (desktop draws through the bloom composer's own buffers, where canvas MSAA never applies)
  const renderer = new THREE.WebGLRenderer({ antialias: mobile, powerPreference: 'high-performance' })
  // the resolution adapts to the machine: it steps down after a run of slow frames and back
  // up once things are smooth again (never below the screen's own on desktop)
  const MAX_DPR = Math.min(window.devicePixelRatio || 1, mobile ? 1.25 : 1.5)
  const MIN_DPR = mobile ? 0.8 : Math.min(1, MAX_DPR)
  let dpr = MAX_DPR
  let slowFor = 0
  let fastFor = 0
  let drops = 0
  renderer.setPixelRatio(dpr)
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 0.95
  renderer.outputColorSpace = THREE.SRGBColorSpace
  const canvas = renderer.domElement
  const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy())

  const scene = new THREE.Scene()
  const BG = new THREE.Color('#04050a')
  scene.background = BG
  const fogIn = mobile ? 0.04 : 0.032
  const fog = new THREE.FogExp2(BG.getHex(), fogIn)
  scene.fog = fog
  const pmrem = new THREE.PMREMGenerator(renderer)
  const env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environment = env
  scene.environmentIntensity = 0.13
  pmrem.dispose()
  scene.add(new THREE.HemisphereLight('#9fb4ff', '#0a0a10', 0.15))

  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 120)

  const assets = await loadHqAssets(base)
  const hq = buildHq(scene, { aniso, mobile, assets })
  const world = buildRoofView(scene, mobile)

  /* ---------------------------------------------------- the polished floor */
  // desktop: the rooms' lights, displays and furniture show softly in the lacquered floor.
  // One mirror under all seven rooms, laid just over the floors and added on top of them;
  // the reflection is blurred along the view and fades at grazing distance, so it reads as
  // a sheen, never as a hard mirror (and nothing in it can sparkle).
  let mirror: Reflector | null = null
  if (!mobile) {
    mirror = new Reflector(new THREE.PlaneGeometry(W * 2 - 0.1, D - 0.2), {
      textureWidth: 960,
      textureHeight: 540,
      clipBias: 0.003,
      multisample: 0,
      shader: {
        name: 'HqFloor',
        uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, uK: { value: 0.24 }, uFog: { value: 0.032 } },
        vertexShader: /* glsl */ `uniform mat4 textureMatrix; varying vec4 vUv; varying vec3 vW; varying float vDepth;
          void main(){
            vUv = textureMatrix * vec4(position, 1.0);
            vW = (modelMatrix * vec4(position, 1.0)).xyz;
            vec4 mv = modelViewMatrix * vec4(position, 1.0);
            vDepth = -mv.z;
            gl_Position = projectionMatrix * mv;
          }`,
        fragmentShader: /* glsl */ `uniform sampler2D tDiffuse; uniform float uK; uniform float uFog;
          varying vec4 vUv; varying vec3 vW; varying float vDepth;
          void main(){
            vec3 c = vec3(0.0);
            float wsum = 0.0;
            for (int i = -4; i <= 4; i++) {
              float o = float(i);
              float wt = exp(-o * o / 8.0);
              vec4 uv = vUv;
              uv.y += o * 0.007 * uv.w;
              uv.x += o * 0.0015 * uv.w;
              c += texture2DProj(tDiffuse, uv).rgb * wt;
              wsum += wt;
            }
            c /= wsum;
            vec3 v = normalize(cameraPosition - vW);
            float fres = 0.35 + 0.65 * pow(1.0 - abs(v.y), 3.0);
            float fog = exp(-uFog * uFog * vDepth * vDepth);
            gl_FragColor = vec4(c * uK * fres * fog, 1.0);
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }`,
      },
    })
    const mm = mirror.material as THREE.ShaderMaterial
    mm.transparent = true
    mm.depthWrite = false
    mm.blending = THREE.AdditiveBlending
    mirror.rotation.x = -Math.PI / 2
    mirror.position.set(0, 0.03, zMid(1))
    mirror.matrixAutoUpdate = false
    scene.add(mirror)
  }

  /* ---------------------------------------------------- camera path */
  const cp = new THREE.Vector3()
  const cl = new THREE.Vector3()

  /* ---------------------------------------------------- post */
  let composer: EffectComposer | null = null
  let bloom: UnrealBloomPass | null = null
  if (!mobile) {
    composer = new EffectComposer(renderer)
    composer.addPass(new RenderPass(scene, camera))
    bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.32, 0.35, 0.92)
    composer.addPass(bloom)
    composer.addPass(new OutputPass())
  }

  // build the programs for the target the scene is really drawn into (the bloom buffer)
  renderer.setRenderTarget(composer ? composer.readBuffer : null)
  await renderer.compileAsync(scene, camera)
  renderer.setRenderTarget(null)

  let mirrorRoom = 0
  let mirrorK = 0
  const flat = new THREE.Matrix4().makeRotationX(-Math.PI / 2)
  const sway = new THREE.Vector3()
  const fwd = new THREE.Vector3()
  let firstFrame = true
  const rayc = new THREE.Raycaster()
  const ndc = new THREE.Vector2()
  const frame = (t: number, dt: number, k: number, pointer: HqPointer) => {
    if (import.meta.env.DEV) Object.assign(window, { __hq: { frame, scene, camera } }) // dev-only inspection hook
    const kk = Math.max(0, k)
    hqPose(kk, cp, cl)
    // dev only: window.__hqCam = [[x, y, z], [lx, ly, lz]] places the camera anywhere, for checking views
    const dc = import.meta.env.DEV ? (window as unknown as { __hqCam?: number[][] }).__hqCam : undefined
    if (dc) {
      cp.set(dc[0][0], dc[0][1], dc[0][2])
      cl.set(dc[1][0], dc[1][1], dc[1][2])
    }
    // up on the roof the world opens out: the sky, the city and the show far off; inside,
    // the rooms keep their close haze and the camera its short range
    const o = Math.min(1, Math.max(0, (cp.y - 5.2) / 2.5))
    const out = o * o * (3 - 2 * o)
    world.visible = out > 0
    fog.density = fogIn + (0.0012 - fogIn) * out
    const far = out > 0 ? 2000 : 120
    if (camera.far !== far) {
      camera.far = far
      camera.updateProjectionMatrix()
    }
    // flying off the roof, the show out there fades while it is still small and far: the
    // festival's own scene (drawn by the grounds on the same camera) takes over from it
    const sh = Math.min(1, Math.max(0, (kk - K_FLY - 0.04) / 0.34))
    world.update(t, out, 1 - sh * sh * (3 - 2 * sh))
    // still at first, exactly where the festival grounds' camera hands over; alive after,
    // and steady again flying out over the show
    const live = Math.min(1, Math.max(0, (kk - 0.2) / 0.4)) * (1 - Math.min(1, Math.max(0, (kk - K_FLY + 0.6) / 0.6)))
    sway.set(Math.sin(t * 0.5) * 0.03, Math.sin(t * 0.8) * 0.025, 0).multiplyScalar(live)
    camera.position.copy(cp).add(sway)
    // the pointer turns the head a touch (sideways to the way you face)
    fwd.subVectors(cl, cp).setY(0).normalize()
    cl.x += -fwd.z * pointer.x * 0.35 * live
    cl.z += fwd.x * pointer.x * 0.35 * live
    cl.y += pointer.y * 0.2 * live
    camera.lookAt(cl)
    camera.updateMatrixWorld()
    hq.setLightsAt(camera.position, firstFrame ? 1 : dt)
    if (mirror) {
      // the lacquered floor of the room you are in (gone in the links and the garden)
      const z = zoneAt(camera.position.x, camera.position.y, camera.position.z)
      const want = z >= 1 && z <= 7 ? z : 0
      if (want && want !== mirrorRoom && (mirrorK < 0.02 || firstFrame)) {
        mirrorRoom = want
        mirror.matrix.copy(hqRoomMatrix(want)).multiply(new THREE.Matrix4().makeTranslation(0, 0.03, zMid(want))).multiply(flat)
        mirror.matrixWorldNeedsUpdate = true
      }
      const target = want && want === mirrorRoom ? 0.24 : 0
      mirrorK = firstFrame ? target : mirrorK + (target - mirrorK) * Math.min(1, dt * 4)
      mirror.visible = mirrorK > 0.002
      ;(mirror.material as THREE.ShaderMaterial).uniforms.uK.value = mirrorK
    }
    firstFrame = false
    let ray: THREE.Ray | null = null
    if (pointer.nx !== undefined && pointer.ny !== undefined) {
      rayc.setFromCamera(ndc.set(pointer.nx, pointer.ny), camera)
      ray = rayc.ray
    }
    hq.update(t, dt, { cam: camera.position, quat: camera.quaternion, ray, clicks: pointer.clicks ?? 0 })
    if (composer) composer.render()
    else renderer.render(scene, camera)
    // adapt the resolution (dt is clamped at 0.05 upstream; over ~22 ms we miss 60 fps)
    if (dt > 0.022) {
      slowFor += dt
      fastFor = 0
    } else if (dt > 0 && dt < 0.0175) {
      fastFor += dt
      slowFor = 0
    }
    let want = dpr
    if (slowFor > 1.5 && dpr > MIN_DPR) {
      want = Math.max(MIN_DPR, +(dpr - 0.2).toFixed(2))
      drops++
    } else if (fastFor > 10 && dpr < MAX_DPR && drops < 3) want = Math.min(MAX_DPR, +(dpr + 0.1).toFixed(2))
    if (want !== dpr) {
      dpr = want
      slowFor = fastFor = 0
      renderer.setPixelRatio(dpr)
      resize(css.w, css.h)
    }
  }

  const resize = (w: number, h: number) => {
    renderer.setSize(w, h, false)
    composer?.setPixelRatio(dpr)
    composer?.setSize(w, h)
    bloom?.resolution.set(w / 2, h / 2)
    camera.aspect = w / h
    camera.fov = hqFov(camera.aspect) // = the festival grounds'
    camera.updateProjectionMatrix()
    css.w = w
    css.h = h
  }
  const css = { w: 1, h: 1 }

  /* ---------------------------------------------------- the panels */
  const v = new THREE.Vector3()
  const panelQuad = (i: number, out: number[]) => {
    const { c, yaw, w, h } = panelPlace(PANELS[i])
    const rx = Math.cos(yaw) * (w / 2)
    const rz = -Math.sin(yaw) * (w / 2)
    const corners: [number, number, number][] = [
      [c[0] - rx, c[1] + h / 2, c[2] - rz],
      [c[0] + rx, c[1] + h / 2, c[2] + rz],
      [c[0] + rx, c[1] - h / 2, c[2] + rz],
      [c[0] - rx, c[1] - h / 2, c[2] - rz],
    ]
    for (let n = 0; n < 4; n++) {
      v.set(...corners[n]).applyMatrix4(camera.matrixWorldInverse)
      if (v.z > -0.12) return false
      v.applyMatrix4(camera.projectionMatrix)
      out[n * 2] = ((v.x + 1) / 2) * css.w
      out[n * 2 + 1] = ((1 - v.y) / 2) * css.h
    }
    return true
  }
  const sm = (x: number) => {
    const q = Math.min(1, Math.max(0, x))
    return q * q * (3 - 2 * q)
  }
  const panelVis = (i: number) => {
    const { c, yaw } = panelPlace(PANELS[i])
    const p = camera.position
    if (p.y > HEIGHT[7] + 0.4) return 0 // up on the roof, the rooms' words stay inside
    const dx = p.x - c[0]
    const dz = p.z - c[2]
    const front = dx * Math.sin(yaw) + dz * Math.cos(yaw)
    const dist = Math.hypot(dx, p.y - c[1], dz)
    // in front of it, near enough, and no wall between: fading as you reach it and walk on through
    const v1 = sm((front - 0.4) / 0.9) * (1 - sm((dist - 12) / 6))
    if (v1 <= 0) return 0
    return blocked(p.x, p.z, c[0], c[2]) ? 0 : v1
  }

  const dispose = () => {
    scene.traverse((o) => {
      const m = o as THREE.Mesh
      m.geometry?.dispose()
      const mat = m.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
      else mat?.dispose()
    })
    hq.dispose()
    world.dispose()
    mirror?.dispose()
    env.dispose()
    composer?.dispose()
    renderer.dispose()
  }

  return { canvas, frame, panelQuad, panelVis, resize, dispose, cam: camera.position, hover: () => hq.view.hover }
}
