import * as THREE from 'three'
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js'
import { windAt } from '../lib/wind'
import { disposeOrnamentTextures, makeOrnament, type OrnamentSpec } from './ornaments'

/**
 * 3D Christmas motion graphics for the entry screen, drawn on a transparent canvas laid
 * over it. Pieces that dress the wordmark (a Santa hat on the R, a snowman beside it,
 * fairy lights with glass baubles underneath) live in "logo space" and follow the logo's
 * on-screen box every frame, so they stay put through resizes and the intro's own
 * animation. Moving-head spotlights sweep the wordmark and gather on it. Around them: premium glass ornaments swinging from above on satin ribbons, tumbling ice-crystal
 * snowflakes at many depths, warm bokeh far behind and twinkling sparkles.
 *
 * The logo file itself is never touched; everything here is drawn on top. Motion is slow
 * and smooth (no blinking); in calm mode a single still frame is drawn.
 */

export type ChristmasHandle = { stop: () => void }

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)

/** smooth fluffy displacement for fur and snow */
function fluff(geo: THREE.BufferGeometry, amount: number, freq = 9) {
  const p = geo.attributes.position
  const n = geo.attributes.normal
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i)
    const y = p.getY(i)
    const z = p.getZ(i)
    const d = (Math.sin(x * freq + y * 3.1) * Math.sin(y * freq * 0.8 + z * 2.3) * Math.sin(z * freq * 1.1 + x * 1.7) * 0.6 + 0.4) * amount
    p.setXYZ(i, x + n.getX(i) * d, y + n.getY(i) * d, z + n.getZ(i) * d)
  }
  geo.computeVertexNormals()
  return geo
}

/** a soft round glow texture for sprites */
function glowTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  r.addColorStop(0, 'rgba(255,255,255,1)')
  r.addColorStop(0.25, 'rgba(255,255,255,0.55)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** a four-point star texture for sparkles */
function starTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 22)
  r.addColorStop(0, 'rgba(255,255,255,1)')
  r.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = r
  g.fillRect(0, 0, 128, 128)
  g.fillStyle = 'rgba(255,250,230,0.95)'
  g.beginPath()
  g.moveTo(64, 4)
  g.quadraticCurveTo(68, 60, 124, 64)
  g.quadraticCurveTo(68, 68, 64, 124)
  g.quadraticCurveTo(60, 68, 4, 64)
  g.quadraticCurveTo(60, 60, 64, 4)
  g.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

/** a six-armed ice crystal, extruded with a bevel so it catches the light */
function crystalGeometry() {
  const s = new THREE.Shape()
  const arm = 1
  const w = 0.09
  const pts: THREE.Vector2[] = []
  // outline traced around six arms, each with two pairs of side branches
  for (let k = 0; k < 6; k++) {
    const a = (k * Math.PI) / 3
    const rot = (x: number, y: number) => new THREE.Vector2(x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a))
    const half = Math.PI / 6
    const seg = [
      [w / Math.tan(half), w],
      [0.38, w],
      [0.38 + 0.2, w + 0.2],
      [0.38 + 0.2 + 0.07, w + 0.15],
      [0.46, w],
      [0.64, w],
      [0.64 + 0.14, w + 0.14],
      [0.64 + 0.14 + 0.07, w + 0.09],
      [0.72, w],
      [arm, 0],
    ]
    // out along the arm's right side, round its tip, back along its left side; the left
    // side ends at the inner corner where the next arm (60 degrees on) begins
    const out = seg.map(([x, y]) => rot(x, -y))
    const back = seg
      .slice(1, -1)
      .reverse()
      .map(([x, y]) => rot(x, y))
    pts.push(...out, ...back)
  }
  s.setFromPoints(pts)
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.02, bevelSegments: 2, curveSegments: 1 })
  g.center()
  return g
}

function buildHat() {
  const hat = new THREE.Group()
  const velvet = new THREE.MeshPhysicalMaterial({ color: 0xa50d18, roughness: 0.6, sheen: 0.35, sheenColor: new THREE.Color(0xd23a3a), sheenRoughness: 0.5 })
  const fur = new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: 1 })
  // a cone that flops over to the right toward its tip
  const cone = new THREE.CylinderGeometry(0.06, 1, 2.5, 64, 48, true)
  cone.translate(0, 1.25, 0)
  const p = cone.attributes.position
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i)
    const t = y / 2.5
    p.setX(i, p.getX(i) + 1.55 * t * t * t)
    p.setY(i, y * (1 - 0.3 * t * t))
  }
  cone.computeVertexNormals()
  hat.add(new THREE.Mesh(cone, velvet))
  const band = fluff(new THREE.TorusGeometry(1.0, 0.3, 32, 96), 0.06, 14)
  band.rotateX(Math.PI / 2)
  const bandM = new THREE.Mesh(band, fur)
  bandM.position.y = 0.06
  hat.add(bandM)
  const tipX = 1.55
  const tipY = 2.5 * 0.7
  const bobble = new THREE.Mesh(fluff(new THREE.SphereGeometry(0.36, 48, 32), 0.07, 16), fur)
  bobble.position.set(tipX + 0.08, tipY - 0.12, 0)
  hat.add(bobble)
  return { hat, bobble }
}

function buildSnowman() {
  const man = new THREE.Group()
  const snow = new THREE.MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.8, sheen: 0.8, sheenColor: new THREE.Color(0xcfe0ff), sheenRoughness: 0.6 })
  const coal = new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.6 })
  const balls: [number, number][] = [
    [0.5, 0.5],
    [0.38, 1.2],
    [0.29, 1.75],
  ]
  for (const [r, y] of balls) {
    const m = new THREE.Mesh(fluff(new THREE.SphereGeometry(r, 48, 32), 0.015, 12), snow)
    m.position.y = y
    man.add(m)
  }
  for (const x of [-0.1, 0.1]) {
    const e = new THREE.Mesh(new THREE.SphereGeometry(0.035, 16, 12), coal)
    e.position.set(x, 1.82, 0.26)
    man.add(e)
  }
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.3, 24), new THREE.MeshStandardMaterial({ color: 0xf07d1a, roughness: 0.5 }))
  nose.rotation.x = Math.PI / 2
  nose.position.set(0, 1.74, 0.4)
  man.add(nose)
  for (let i = 0; i < 5; i++) {
    const a = -0.5 + i * 0.25
    const s = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 8), coal)
    s.position.set(Math.sin(a) * 0.17, 1.64 - Math.cos(a) * 0.05 + 0.05, 0.25)
    man.add(s)
  }
  for (const y of [1.12, 1.3, 0.62, 0.78]) {
    const b = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), coal)
    const r = y > 1 ? 0.38 : 0.5
    const cy = y > 1 ? 1.2 : 0.5
    b.position.set(0, y, Math.sqrt(Math.max(0, r * r - (y - cy) ** 2)) + 0.01)
    man.add(b)
  }
  // lime scarf
  const lime = new THREE.MeshPhysicalMaterial({ color: 0xb8ec1e, roughness: 0.7, sheen: 1, sheenColor: new THREE.Color(0xe8ff9a) })
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.06, 16, 48), lime)
  scarf.rotation.x = Math.PI / 2
  scarf.position.y = 1.5
  man.add(scarf)
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.36, 0.05), lime)
  tail.position.set(0.14, 1.32, 0.3)
  tail.rotation.z = 0.25
  man.add(tail)
  // top hat with a red band
  const black = new THREE.MeshStandardMaterial({ color: 0x111215, roughness: 0.4, metalness: 0.2 })
  const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.04, 48), black)
  brim.position.y = 1.99
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.22, 0.36, 48), black)
  crown.position.y = 2.18
  const band = new THREE.Mesh(new THREE.CylinderGeometry(0.222, 0.222, 0.07, 48), new THREE.MeshStandardMaterial({ color: 0xc11d28, roughness: 0.5 }))
  band.position.y = 2.06
  const hat = new THREE.Group()
  hat.add(brim, crown, band)
  hat.rotation.z = -0.12
  man.add(hat)
  // twig arms; the right one waves
  const twig = new THREE.MeshStandardMaterial({ color: 0x5a3a22, roughness: 0.9 })
  const arm = (side: number) => {
    const g = new THREE.Group()
    const main = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.6, 8), twig)
    main.position.y = 0.3
    const f1 = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.016, 0.18, 6), twig)
    f1.position.set(side * 0.05, 0.5, 0)
    f1.rotation.z = -side * 0.7
    g.add(main, f1)
    g.position.set(side * 0.34, 1.28, 0)
    g.rotation.z = -side * (side > 0 ? 0.9 : 2.1)
    man.add(g)
    return g
  }
  arm(-1)
  const wave = arm(1)
  return { man, wave }
}

const BULB_COLORS = [0xff3b3b, 0xb8ec1e, 0xffc83d, 0x4aa8ff, 0xff7ad0, 0xfff1cf]
const BAUBLE_COLORS = [0xc8142a, 0xd9a52b, 0x2f6fe0, 0xb8ec1e, 0xc8142a, 0xd9a52b]

export function startChristmas3D(canvas: HTMLCanvasElement, getLogo: () => HTMLElement | null, isVisible: () => boolean, calm: boolean): ChristmasHandle {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.05
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.setClearColor(0x000000, 0)

  const scene = new THREE.Scene()
  const pmrem = new THREE.PMREMGenerator(renderer)
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environment = envTex
  scene.environmentIntensity = 0.9

  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100)
  camera.position.set(0, 0, 14)
  const key = new THREE.DirectionalLight(0xfff1dc, 2.2)
  key.position.set(-4, 6, 8)
  const rim = new THREE.DirectionalLight(0x8fb8ff, 1.6)
  rim.position.set(5, 2, -6)
  scene.add(key, rim, new THREE.AmbientLight(0x6a7aa0, 0.35))

  const glowTex = glowTexture()
  const starTex = starTexture()
  const disposables: { dispose: () => void }[] = [glowTex, starTex, envTex, pmrem]

  /* ---------- dressing on the wordmark, in logo space (1 unit = logo width, y up) */
  const logoSpace = new THREE.Group()
  scene.add(logoSpace)

  const { hat, bobble } = buildHat()
  const hatPivot = new THREE.Group()
  hatPivot.add(hat)
  hat.scale.setScalar(0.105)
  hatPivot.position.set(0.112, -0.035, 0.04)
  hatPivot.rotation.set(0.32, 0, 0.22)
  logoSpace.add(hatPivot)

  const { man, wave } = buildSnowman()
  const manPivot = new THREE.Group()
  manPivot.add(man)
  man.scale.setScalar(0.135)
  manPivot.position.set(1.12, -0.37, 0)
  manPivot.rotation.y = -0.45
  logoSpace.add(manPivot)

  // fairy lights in a sag under the logo, with glass baubles swinging from the wire
  const lights = new THREE.Group()
  logoSpace.add(lights)
  const x0 = -0.05
  const x1 = 1.05
  const yTop = -0.4
  const sag = 0.055
  const wireAt = (u: number) => v3(x0 + (x1 - x0) * u, yTop - Math.sin(u * Math.PI) * sag, 0.02)
  const wireCurve = new THREE.CatmullRomCurve3(Array.from({ length: 24 }, (_, i) => wireAt(i / 23)))
  lights.add(new THREE.Mesh(new THREE.TubeGeometry(wireCurve, 120, 0.0028, 6), new THREE.MeshStandardMaterial({ color: 0x24301f, roughness: 0.7 })))
  type Bulb = { mat: THREE.MeshStandardMaterial; halo: THREE.Sprite; ph: number; color: THREE.Color }
  const bulbs: Bulb[] = []
  const N = 17
  const bulbGeo = new THREE.SphereGeometry(0.0085, 20, 14)
  bulbGeo.scale(1, 1.45, 1)
  const capGeo = new THREE.CylinderGeometry(0.0055, 0.0055, 0.008, 12)
  const capMat = new THREE.MeshStandardMaterial({ color: 0x2c3627, metalness: 0.4, roughness: 0.5 })
  for (let i = 0; i < N; i++) {
    const u = (i + 0.5) / N
    const at = wireAt(u)
    const color = new THREE.Color(BULB_COLORS[i % BULB_COLORS.length])
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.6, roughness: 0.25 })
    const b = new THREE.Mesh(bulbGeo, mat)
    b.position.copy(at).add(v3(0, -0.016, 0))
    const cap = new THREE.Mesh(capGeo, capMat)
    cap.position.copy(at).add(v3(0, -0.004, 0))
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }))
    halo.scale.setScalar(0.07)
    halo.position.copy(b.position)
    lights.add(b, cap, halo)
    bulbs.push({ mat, halo, ph: i * 0.55, color })
  }
  type Swing = { g: THREE.Group; ph: number; amp: number; f: number }
  const swings: Swing[] = []
  const glass = (c: number) => new THREE.MeshPhysicalMaterial({ color: c, metalness: 0.85, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.05 })
  const goldCap = new THREE.MeshStandardMaterial({ color: 0xd8b25a, metalness: 1, roughness: 0.3 })
  for (let i = 0; i < 6; i++) {
    const u = (i + 0.85) / 6.4
    const at = wireAt(u)
    const g = new THREE.Group()
    g.position.copy(at)
    const len = 0.035 + (i % 2) * 0.02
    const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.0018, 0.0018, len, 6), new THREE.MeshBasicMaterial({ color: 0x8d949c }))
    thread.position.y = -len / 2
    const top = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.006, 12), goldCap)
    top.position.y = -len - 0.002
    const r = 0.017
    const ball = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 28), glass(BAUBLE_COLORS[i]))
    ball.position.y = -len - 0.004 - r
    g.add(thread, top, ball)
    lights.add(g)
    swings.push({ g, ph: i * 1.3, amp: 0.22, f: 1.7 + (i % 3) * 0.2 })
  }

  // sparkles twinkling around the letters
  type Spark = { s: THREE.Sprite; ph: number; f: number; size: number }
  const sparks: Spark[] = []
  const SPARK_AT: [number, number][] = [
    [0.05, 0.02], [0.32, 0.06], [0.5, -0.12], [0.74, 0.05], [0.97, -0.08], [0.41, -0.3], [0.66, -0.24], [0.2, -0.27], [0.88, -0.3], [1.08, 0.0], [-0.08, -0.15], [0.58, 0.1],
  ]
  SPARK_AT.forEach(([x, y], i) => {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: starTex, color: 0xfff3c8, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }))
    s.position.set(x, y, 0.06)
    logoSpace.add(s)
    sparks.push({ s, ph: i * 1.37, f: 0.9 + (i % 4) * 0.18, size: 0.03 + (i % 3) * 0.012 })
  })

  /* ---------- the world around it */
  const world = new THREE.Group()
  scene.add(world)

  // premium glass ornaments hanging from above on satin ribbons, at several depths:
  // painted glitter bands, swirls and snowflakes, a teardrop finial and ribbed mercury glass
  const ORN: [number, number, OrnamentSpec][] = [
    // x (fraction of half-width), z, design
    [-0.9, -2, { color: 0xa30d1f, style: 'band', shape: 'round', r: 0.62, len: 2.8, ribbon: 0xd4a645 }],
    [-0.7, 1.2, { color: 0xc9a14a, style: 'swirl', shape: 'finial', r: 0.34, len: 1.7, ribbon: 0x8c0f1c }],
    [-0.97, -6, { color: 0x0e5a3c, style: 'snow', shape: 'round', r: 0.6, len: 1.3, ribbon: 0xd4a645 }],
    [0.74, -3.5, { color: 0x1c3f9e, style: 'snow', shape: 'round', r: 0.52, len: 1.5, ribbon: 0xc8ccd4 }],
    [0.94, 1.2, { color: 0xd8dde4, style: 'mercury', shape: 'ribbed', r: 0.42, len: 2.4, ribbon: 0x8c0f1c }],
    [0.84, -7, { color: 0x6e0f2a, style: 'band', shape: 'finial', r: 0.5, len: 1.0, ribbon: 0xd4a645 }],
  ]
  const ornGold = new THREE.MeshPhysicalMaterial({ color: 0xd9b25c, metalness: 1, roughness: 0.22, clearcoat: 0.6 })
  const ornaments: (Swing & { x: number; z: number; body: THREE.Mesh })[] = []
  for (const [x, z, spec] of ORN) {
    const { group, body } = makeOrnament(spec, ornGold)
    world.add(group)
    ornaments.push({ g: group, body, ph: Math.random() * 6, amp: 0.06, f: 0.55 + Math.random() * 0.2, x, z })
  }
  disposables.push({ dispose: disposeOrnamentTextures })

  // tumbling ice-crystal snowflakes
  const FLAKES = 38
  const flakeGeo = crystalGeometry()
  const flakeMat = new THREE.MeshPhysicalMaterial({ color: 0xe9f4ff, roughness: 0.18, metalness: 0.05, clearcoat: 1, emissive: 0x9cc6ff, emissiveIntensity: 0.12 })
  const flakeMesh = new THREE.InstancedMesh(flakeGeo, flakeMat, FLAKES)
  flakeMesh.frustumCulled = false
  world.add(flakeMesh)
  type F = { p: THREE.Vector3; r: THREE.Euler; dr: THREE.Vector3; v: number; s: number; sway: number; ph: number }
  const flakes: F[] = []

  // warm bokeh far behind
  const bokeh: { s: THREE.Sprite; base: THREE.Vector3; ph: number }[] = []
  const BOKEH = [0xffc46b, 0xff6b6b, 0xb8ec1e, 0x7fb2ff, 0xffe3a3]
  for (let i = 0; i < 22; i++) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: BOKEH[i % BOKEH.length], transparent: true, opacity: 0.16, depthWrite: false, blending: THREE.AdditiveBlending }))
    s.scale.setScalar(1.2 + Math.random() * 1.6)
    const b = v3((Math.random() * 2 - 1) * 14, (Math.random() * 2 - 1) * 8, -14 - Math.random() * 6)
    s.position.copy(b)
    world.add(s)
    bokeh.push({ s, base: b, ph: Math.random() * 6 })
  }

  /* ---------- spotlights: moving heads sweeping the logo */
  // Two fixtures stand in the lower corners and two hang out of sight above. Their soft
  // volumetric beams sweep slow figures around the wordmark, then all four glide onto it
  // together and hold, lighting it like a stage, before fanning out again. Real spot
  // lights ride along with the lower pair, so the hat, snowman and ornaments catch them.
  const beamGeo = new THREE.ConeGeometry(1, 1, 64, 1, true)
  beamGeo.translate(0, -0.5, 0) // apex at the origin, opening toward -y
  const beamMat = (color: number) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color(color) }, uI: { value: 0.6 }, uTime: { value: 0 } },
      vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vW;
        void main(){
          vUv = uv;
          vec4 w = modelMatrix * vec4(position, 1.0);
          vW = w.xyz;
          // view-space normal through the proper normal matrix: the cone is scaled very
          // unevenly (long and thin), which would bend a plainly transformed normal
          vec4 mv = viewMatrix * w;
          vN = normalize(normalMatrix * normal);
          vV = normalize(-mv.xyz);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uI; uniform float uTime;
        varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying vec3 vW;
        void main(){
          float core = pow(abs(dot(normalize(vN), normalize(vV))), 2.2);
          // brightest at the lens, fading along the throw (vUv.y is 1 at the apex)
          float along = pow(clamp(vUv.y, 0.0, 1.0), 1.4);
          // slow, broad haze drifting through the beam
          float haze = 0.78 + 0.22 * sin(vW.y * 0.9 + vW.x * 0.5 + uTime * 0.5);
          gl_FragColor = vec4(uColor, core * along * haze * uI * 0.55);
        }`,
    })
  type Spot = {
    from: THREE.Vector3
    beam: THREE.Mesh<THREE.ConeGeometry, THREE.ShaderMaterial>
    pool: THREE.Sprite
    head: THREE.Group | null
    lamp: THREE.SpotLight | null
    ph: number
    aim: THREE.Vector3
  }
  const spots: Spot[] = []
  const blackMetal = new THREE.MeshStandardMaterial({ color: 0x17181c, metalness: 0.7, roughness: 0.35 })
  const lensMat = (c: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(1.4), toneMapped: false })
  /** a small moving-head fixture: base, yoke and a head that tilts toward its aim */
  const fixture = (c: number) => {
    const root = new THREE.Group()
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.22, 0.6), blackMetal)
    base.position.y = -0.62
    const yoke = new THREE.Group()
    for (const sx of [-1, 1]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.62, 0.22), blackMetal)
      arm.position.set(sx * 0.36, -0.24, 0)
      yoke.add(arm)
    }
    const yokeBar = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.08, 0.22), blackMetal)
    yokeBar.position.y = -0.52
    yoke.add(yokeBar)
    const head = new THREE.Group()
    const can = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.3, 0.62, 40), blackMetal)
    can.rotation.x = Math.PI / 2
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.22, 40), lensMat(c))
    lens.position.z = 0.315
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.235, 0.025, 10, 40), new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 1, roughness: 0.25 }))
    ring.position.z = 0.315
    const flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: c, transparent: true, opacity: 0.8, depthWrite: false, blending: THREE.AdditiveBlending }))
    flare.scale.setScalar(1.3)
    flare.position.z = 0.36
    head.add(can, lens, ring, flare)
    root.add(base, yoke, head)
    return { root, yoke, head }
  }
  const SPOTS: { at: [number, number, number]; color: number; visible: boolean }[] = [
    { at: [-0.78, -0.56, 1.5], color: 0xfff0d2, visible: true },
    { at: [0.78, -0.56, 1.5], color: 0xbfe0ff, visible: true },
    { at: [-0.36, 1.18, -2], color: 0xffd27a, visible: false },
    { at: [0.36, 1.18, -2], color: 0xd9f58a, visible: false },
  ]
  const fixtures: { root: THREE.Group; yoke: THREE.Group; head: THREE.Group; spot: Spot }[] = []
  SPOTS.forEach((d, i) => {
    const beam = new THREE.Mesh(beamGeo, beamMat(d.color))
    beam.frustumCulled = false
    beam.renderOrder = 2
    const pool = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: d.color, transparent: true, opacity: 0.2, depthWrite: false, blending: THREE.AdditiveBlending }))
    pool.renderOrder = 3
    scene.add(beam, pool)
    let lamp: THREE.SpotLight | null = null
    let head: THREE.Group | null = null
    if (d.visible) {
      lamp = new THREE.SpotLight(d.color, 3.2, 0, 0.22, 0.65, 0)
      scene.add(lamp, lamp.target)
      const f = fixture(d.color)
      scene.add(f.root)
      head = f.head
      const spot: Spot = { from: v3(0, 0, 0), beam, pool, head, lamp, ph: i * 1.9, aim: v3(0, 0, 0) }
      fixtures.push({ ...f, spot })
      spots.push(spot)
    } else {
      spots.push({ from: v3(0, 0, 0), beam, pool, head, lamp, ph: i * 1.9, aim: v3(0, 0, 0) })
    }
  })
  const placeSpots = () => {
    SPOTS.forEach((d, i) => {
      const k = (camera.position.z - d.at[2]) / camera.position.z
      spots[i].from.set(d.at[0] * halfW * k, d.at[1] * halfH * k, d.at[2])
    })
    for (const f of fixtures) f.root.position.copy(f.spot.from)
  }
  const up = v3(0, -1, 0)
  const dir = v3(0, 0, 0)
  const logoC = v3(0, 0, 0)
  const ctr = v3(0, 0, 0)
  const updateSpots = (t: number) => {
    // centre and width of the logo in world units
    logoC.set(0.5, -0.17, 0)
    logoSpace.localToWorld(logoC)
    const lw = logoSpace.scale.x
    // a slow cycle: sweep, then glide onto the logo together and hold
    const c = THREE.MathUtils.smoothstep(0.5 + 0.5 * Math.sin(t * 0.42 - 1.2), 0.55, 0.85)
    spots.forEach((s, i) => {
      const sweep = ctr.set(
        logoC.x + Math.sin(t * 0.33 + s.ph) * lw * 0.95,
        logoC.y + Math.cos(t * 0.27 + s.ph * 1.3) * lw * 0.42,
        0,
      )
      // when converged each beam lands on its own part of the wordmark
      const home = v3(logoC.x + (i - 1.5) * lw * 0.22, logoC.y + (i % 2 ? 0.04 : -0.04) * lw, 0)
      s.aim.copy(sweep).lerp(home, c)
      dir.subVectors(s.aim, s.from)
      const dist = dir.length()
      dir.normalize()
      const len = dist * 1.18
      const rad = Math.tan(0.075) * len
      s.beam.position.copy(s.from)
      s.beam.quaternion.setFromUnitVectors(up, dir)
      s.beam.scale.set(rad, len, rad)
      s.beam.material.uniforms.uI.value = 0.55 + 0.35 * c
      s.beam.material.uniforms.uTime.value = t
      s.pool.position.copy(s.aim)
      s.pool.position.z = 0.2
      s.pool.scale.setScalar(Math.tan(0.075) * dist * 2.6)
      s.pool.material.opacity = 0.12 + 0.16 * c
      if (s.lamp) {
        s.lamp.position.copy(s.from)
        s.lamp.target.position.copy(s.aim)
        s.lamp.intensity = 2.4 + 1.6 * c
      }
      if (s.head) s.head.lookAt(s.aim)
    })
    // yokes pan toward their beams
    for (const f of fixtures) {
      const a = Math.atan2(f.spot.aim.x - f.spot.from.x, f.spot.aim.z - f.spot.from.z)
      f.yoke.rotation.y = a
    }
  }

  /* ---------- layout */
  let W = 1
  let H = 1
  let halfH = 1
  let halfW = 1
  const fit = () => {
    W = canvas.clientWidth || 1
    H = canvas.clientHeight || 1
    renderer.setSize(W, H, false)
    camera.aspect = W / H
    camera.updateProjectionMatrix()
    halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z
    halfW = halfH * camera.aspect
  }
  fit()
  const seedFlake = (f: F | null, top: boolean): F => {
    const z = -8 + Math.random() * 9
    const spread = (camera.position.z - z) / camera.position.z
    const p = v3((Math.random() * 2 - 1) * halfW * spread * 1.1, top ? halfH * spread + 0.6 : (Math.random() * 2 - 1) * halfH * spread, z)
    const out = f ?? ({} as F)
    out.p = p
    out.r = new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6)
    out.dr = v3((Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.6)
    out.v = 0.35 + Math.random() * 0.45
    out.s = 0.055 + Math.random() * 0.075
    out.sway = 0.2 + Math.random() * 0.4
    out.ph = Math.random() * 6
    return out
  }
  for (let i = 0; i < FLAKES; i++) flakes.push(seedFlake(null, false))
  placeSpots()
  const hang = (o: (typeof ornaments)[number]) => {
    const k = (camera.position.z - o.z) / camera.position.z
    o.g.position.set(o.x * halfW * k, halfH * k + 0.3, o.z)
  }
  ornaments.forEach(hang)

  // logo box -> logo space transform (the logo sits on the z = 0 plane)
  const placeLogoSpace = () => {
    const el = getLogo()
    if (!el) return false
    const r = el.getBoundingClientRect()
    const box = canvas.getBoundingClientRect()
    if (r.width < 2) return false
    const k = (2 * halfH) / H // world units per css pixel at z = 0
    const left = r.left - box.left
    const top = r.top - box.top
    logoSpace.position.set((left - W / 2) * k, (H / 2 - top) * k, 0)
    logoSpace.scale.setScalar(r.width * k)
    // fade with the logo when the intro animates it away
    logoSpace.visible = parseFloat(getComputedStyle(el).opacity || '1') > 0.05
    return true
  }

  /* ---------- animation */
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const sc = new THREE.Vector3()
  const pointer = new THREE.Vector2()
  const onPointer = (e: PointerEvent) => pointer.set((e.clientX / window.innerWidth) * 2 - 1, (e.clientY / window.innerHeight) * 2 - 1)
  window.addEventListener('pointermove', onPointer)
  const parallax = new THREE.Vector2()

  const update = (t: number, dt: number) => {
    // hat sways, bobble lags behind it
    hatPivot.rotation.z = 0.22 + Math.sin(t * 1.25) * 0.06
    hatPivot.rotation.x = 0.32 + Math.sin(t * 0.9 + 1) * 0.03
    bobble.position.y = 1.63 + Math.sin(t * 2.5) * 0.06
    // snowman hops gently and waves
    man.position.y = Math.abs(Math.sin(t * 1.6)) * 0.06
    wave.rotation.z = -0.9 - 0.45 * (0.5 + 0.5 * Math.sin(t * 3.2))
    manPivot.rotation.y = -0.45 + Math.sin(t * 0.7) * 0.12
    // light chase: each bulb fades softly, never blinks
    for (const b of bulbs) {
      const k = 0.55 + 0.45 * (0.5 + 0.5 * Math.sin(t * 1.7 - b.ph))
      b.mat.emissiveIntensity = 0.5 + 1.6 * k
      b.halo.material.opacity = 0.18 + 0.5 * k
    }
    for (const s of swings) s.g.rotation.z = Math.sin(t * s.f + s.ph) * s.amp
    for (const s of sparks) {
      const k = Math.max(0, Math.sin(t * s.f + s.ph))
      const e = k * k * (3 - 2 * k)
      s.s.scale.setScalar(s.size * e + 0.0001)
      s.s.material.rotation = t * 0.4 + s.ph
      s.s.material.opacity = e
    }
    // world: ornaments swing, flakes tumble down, bokeh drifts; all with a little parallax
    parallax.lerp(pointer, Math.min(1, dt * 2))
    world.position.set(-parallax.x * 0.35, parallax.y * 0.2, 0)
    world.rotation.y = parallax.x * 0.03
    for (const o of ornaments) {
      o.g.rotation.z = Math.sin(t * o.f + o.ph) * o.amp
      o.g.rotation.x = Math.sin(t * o.f * 0.7 + o.ph) * o.amp * 0.4
      o.body.rotation.y = t * 0.22 + o.ph
    }
    // wind: the flakes drift sideways with the gusts and tumble faster in them
    const wind = windAt(t)
    flakes.forEach((f, i) => {
      f.p.y -= f.v * dt
      f.p.x += wind * (1.4 + f.v * 1.5) * dt
      const spread = (camera.position.z - f.p.z) / camera.position.z
      if (f.p.y < -halfH * spread - 0.8) seedFlake(f, true)
      const lim = halfW * spread * 1.15 + 0.6
      if (f.p.x > lim) f.p.x -= 2 * lim
      else if (f.p.x < -lim) f.p.x += 2 * lim
      const spin = 1 + Math.max(0, wind) * 1.2
      f.r.x += f.dr.x * dt * spin
      f.r.y += f.dr.y * dt * spin
      f.r.z += f.dr.z * dt * spin
      q.setFromEuler(f.r)
      sc.setScalar(f.s)
      m4.compose(v3(f.p.x + Math.sin(t * 0.6 + f.ph) * f.sway, f.p.y, f.p.z), q, sc)
      flakeMesh.setMatrixAt(i, m4)
    })
    flakeMesh.instanceMatrix.needsUpdate = true
    for (const b of bokeh) b.s.position.set(b.base.x + Math.sin(t * 0.12 + b.ph) * 0.8, b.base.y + Math.cos(t * 0.1 + b.ph) * 0.5, b.base.z)
    updateSpots(t)
  }

  let raf = 0
  let last = performance.now()
  let stopped = false
  const frame = (now: number) => {
    if (stopped) return
    raf = requestAnimationFrame(frame)
    if (!isVisible()) return
    const dt = Math.min(0.05, (now - last) / 1000)
    last = now
    placeLogoSpace()
    update(now / 1000, dt)
    renderer.render(scene, camera)
  }
  const onResize = () => {
    fit()
    ornaments.forEach(hang)
    placeSpots()
  }
  window.addEventListener('resize', onResize)

  if (calm) {
    // one still frame, redrawn on resize only
    const still = () => {
      placeLogoSpace()
      update(2, 0)
      renderer.render(scene, camera)
    }
    still()
    window.addEventListener('resize', still)
    disposables.push({ dispose: () => window.removeEventListener('resize', still) })
  } else {
    raf = requestAnimationFrame(frame)
  }

  return {
    stop() {
      stopped = true
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('pointermove', onPointer)
      scene.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.geometry) m.geometry.dispose()
        const mat = (m as { material?: THREE.Material | THREE.Material[] }).material
        if (mat) (Array.isArray(mat) ? mat : [mat]).forEach((x) => x.dispose())
      })
      disposables.forEach((d) => d.dispose())
      renderer.dispose()
    },
  }
}
