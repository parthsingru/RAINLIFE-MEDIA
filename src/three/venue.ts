/**
 * The RAINLIFE MEDIA venue — a real-time 3D "event film".
 *
 * World layout (metres, camera walks toward -z):
 *   z  58 → 42   arrival plaza: branded banners, queue line, box office (ticket + wristband)
 *   z  42 → 22   runway with uplights, door staff, entrance gate with the logo on its header
 *   z  21 →  2   enclosed tunnel of LED arches (light chases toward the stage)
 *   z  -5 → -34  open-air arena: crowd, haze, lasers overhead
 *   z -36 → -43  stage: truss, moving heads, LED wall, side screens, line arrays
 *
 * Driven by two numbers (see lib/venue.ts): `intro` 0→1 walks the first-person
 * camera from the street to the crowd; once the intro hands over (`home` 1), `scroll`
 * 0→1 flies the home page's camera journey, starting on the intro's last aerial frame. Everything else (light show, crowd, lasers, CO2, confetti) runs on a
 * 124 BPM clock.
 */
import * as THREE from 'three'
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js'
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js'
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js'
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js'
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js'
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { venueLoad, venueMeta } from '../lib/venue'
import { testFlags } from '../lib/testflags'
import { addHeadphones, addLogoPatches, bakeBody, dressGuest, dressStaff, dressStaffF, loadCast, makeActor, play, type Actor, type CrowdBody } from './cast'
import { readBeat, SOUNDTRACK } from '../lib/soundtrack'
import { buildGrounds, REFLECT_LAYER, type FireworkLight } from './grounds'
import { buildSky } from './sky'
import { buildGallery, GALLERY_CENTRE } from './gallery'
import { buildHq, hqPose, loadHqAssets } from './hq'
import { K_END } from '../lib/hqPanels'
import { buildSurroundings } from './surroundings'

export type VenueInput = { intro: number; scroll: number; drone?: number; home?: number; hq?: number; fin?: number }
export type Venue = {
  canvas: HTMLCanvasElement
  frame(t: number, dt: number, input: VenueInput, pointer: { x: number; y: number }): void
  resize(w: number, h: number): void
  dispose(): void
}

const BPM = 124
const FOG = new THREE.Color(0x040406)
const FOG_D = 0.017
const LIME = new THREE.Color('#B9F36A')
const WHITE = new THREE.Color('#ffffff')
const VIOLET = new THREE.Color('#7b5cff')
const MAGENTA = new THREE.Color('#ff3d8b')
const SECTION_COLORS = [LIME, VIOLET, LIME, MAGENTA]

/** intro span spent walking up to the box office, then standing at its window */
const BOX_AT = 0.25
const BOX_END = 0.45

const clamp01 = (x: number) => Math.min(1, Math.max(0, x))
const sstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a))
  return t * t * (3 - 2 * t)
}
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const rnd = (a: number, b: number) => a + Math.random() * (b - a)

/** soft round sprite used for lens halos, CO2 puffs */
function haloTexture() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const g = c.getContext('2d')!
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64)
  grd.addColorStop(0, 'rgba(255,255,255,1)')
  grd.addColorStop(0.25, 'rgba(255,255,255,0.45)')
  grd.addColorStop(1, 'rgba(255,255,255,0)')
  g.fillStyle = grd
  g.fillRect(0, 0, 128, 128)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  return t
}

const glow = (c: THREE.Color, k: number) => new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(k), toneMapped: false })

export async function createVenue({ mobile, logoUrl }: { mobile: boolean; logoUrl: string }): Promise<Venue> {
  // no canvas MSAA: on desktop the bloom composer renders off-screen (where MSAA never applies)
  // and an FXAA pass smooths the final image; on mobile it costs more than it gives
  const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' })
  /** every animated person's root: a hidden one skips its ~80 bones' matrix updates */
  const actorRoots: THREE.Object3D[] = []
  const mkActor: typeof makeActor = (src, h) => {
    const a = makeActor(src, h)
    const o = a.obj
    const base = o.updateMatrixWorld.bind(o)
    // three still walks every bone of a hidden person: skip the whole subtree
    o.updateMatrixWorld = (force?: boolean) => {
      if (!o.userData.offstage) base(force)
    }
    actorRoots.push(o)
    return a
  }
  const MAX_DPR = Math.min(window.devicePixelRatio || 1, mobile ? 1 : 1.5)
  // never drop below the screen's own resolution on desktop: under 1.0 the neon signs go soft
  const MIN_DPR = mobile ? 0.75 : Math.min(1, MAX_DPR)
  let dpr = MAX_DPR
  let pendingDpr = dpr
  let drops = 0
  renderer.setPixelRatio(dpr)
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1
  const canvas = renderer.domElement

  const scene = new THREE.Scene()
  scene.background = FOG.clone()
  scene.fog = new THREE.FogExp2(FOG.getHex(), FOG_D)
  const camera = new THREE.PerspectiveCamera(52, 1, 0.1, 600)
  // character models load while the rest of the venue is built
  const castPromise = loadCast(import.meta.env.BASE_URL)
  // and the HQ's pictures, in parallel rather than after everything else
  const hqAssetsPromise = loadHqAssets(import.meta.env.BASE_URL)
  venueLoad.p = Math.max(venueLoad.p, 0.3)

  // the ORIGINAL logo file (white wordmark on black). It is only displayed —
  // light-emitting, so its black background disappears — never redrawn.
  const logoTex = await new THREE.TextureLoader().loadAsync(logoUrl)
  logoTex.colorSpace = THREE.SRGBColorSpace
  logoTex.anisotropy = 8
  const logoCrop = logoTex.clone() // framed on the wordmark (bbox 51,179 → 453,314 of 500²)
  logoCrop.repeat.set(402 / 500, 135 / 500)
  logoCrop.offset.set(51 / 500, 1 - 314 / 500)
  logoCrop.needsUpdate = true
  const halo = haloTexture()
  const textures = [logoTex, logoCrop, halo]

  /* ------------------------------------------------------------------ sky */
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: { uGlow: { value: new THREE.Color() } },
    vertexShader: /* glsl */ `varying vec3 vDir;
      void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `uniform vec3 uGlow; varying vec3 vDir;
      void main(){
        float h = vDir.y;
        vec3 c = mix(vec3(0.016, 0.017, 0.026), vec3(0.002, 0.002, 0.004), smoothstep(0.0, 0.55, h));
        // the dusk glow sits low over the city all round the horizon, strongest behind the
        // stage (-z) and the HQ (+x); it varies smoothly with direction, never in a hard edge
        float dusk = max(max(pow(max(0.0, -vDir.z), 5.0), 0.85 * pow(max(0.0, vDir.x), 5.0)), 0.5);
        c += uGlow * dusk * smoothstep(0.45, 0.0, h);
        gl_FragColor = vec4(c, 1.0);
        #include <colorspace_fragment>
      }`,
  })
  const sky = new THREE.Mesh(new THREE.SphereGeometry(450, 32, 16), skyMat)
  sky.frustumCulled = false
  sky.layers.enable(REFLECT_LAYER)
  scene.add(sky)
  // stars, the moon and drifting clouds, in 3D
  const skyFx = buildSky(scene, mobile, REFLECT_LAYER)
  const skyGlow = new THREE.Color()
  // the gallery chapter's flown screens
  const gallery = buildGallery(scene)

  /* --------------------------------------------------------------- ground */
  const POOLS = 20
  const groundMat = new THREE.ShaderMaterial({
    uniforms: {
      uPools: { value: Array.from({ length: POOLS }, () => new THREE.Vector4()) },
      uPoolCol: { value: Array.from({ length: POOLS }, () => new THREE.Color()) },
      uWall: { value: new THREE.Color() },
      uTunnel: { value: new THREE.Color() },
      uFogCol: { value: FOG },
      uFogD: { value: FOG_D },
    },
    vertexShader: /* glsl */ `varying vec3 vW; varying float vDepth;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vec4 mv = viewMatrix * w; vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      #define POOLS ${POOLS}
      uniform vec4 uPools[POOLS]; uniform vec3 uPoolCol[POOLS];
      uniform vec3 uWall; uniform vec3 uTunnel; uniform vec3 uFogCol; uniform float uFogD;
      varying vec3 vW; varying float vDepth;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5453); }
      float vnoise(vec2 p){ vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
      void main(){
        // moonlit grass instead of a flat black floor: soft patches of darker and lighter
        // green, fading back to plain dark far out toward the horizon
        float gn = vnoise(vW.xz * 0.07) * 0.6 + vnoise(vW.xz * 0.45) * 0.4;
        vec3 c = mix(vec3(0.011, 0.017, 0.012), vec3(0.03, 0.05, 0.028), gn * gn);
        c = mix(c, vec3(0.009), smoothstep(110.0, 200.0, length(vW.xz)));
        // runway carpet with lit edges outside the gate
        float walk = step(abs(vW.x), 2.0) * step(2.0, vW.z);
        c = mix(c, vec3(0.017, 0.015, 0.016), walk);
        float edge = smoothstep(0.07, 0.0, abs(abs(vW.x) - 2.05)) * step(21.0, vW.z) * step(vW.z, 70.0);
        c += vec3(0.75) * edge;
        // pools of light where the moving heads hit the floor
        for (int i = 0; i < POOLS; i++) {
          vec2 d = vW.xz - uPools[i].xz;
          c += uPoolCol[i] * uPools[i].w * exp(-dot(d, d) / 6.0) * 0.5;
        }
        // wet floor: streaky reflection of the LED wall toward the viewer
        float streak = 0.55 + 0.45 * hash(floor(vW.xz * vec2(5.0, 0.7)));
        c += uWall * exp(-abs(vW.x) / 8.0) * smoothstep(-2.0, -40.0, vW.z) * streak * 0.2;
        // spill from the tunnel arches: soft, fading out at its sides and both ends (a hard-edged
        // patch read as a lit slab on the ground beside the carpet, cut off where it ends)
        c += uTunnel * smoothstep(3.4, 1.4, abs(vW.x)) * smoothstep(2.0, 7.0, vW.z) * smoothstep(21.0, 16.0, vW.z) * 0.08;
        float f = exp(-uFogD * uFogD * vDepth * vDepth);
        gl_FragColor = vec4(mix(uFogCol, c, f), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  })
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), groundMat)
  ground.rotation.x = -Math.PI / 2
  scene.add(ground)

  /* ------------------------------------------------------------- lighting */
  scene.add(new THREE.HemisphereLight(0x2a2f45, 0x000000, 0.35))
  const stageKey = new THREE.DirectionalLight(0xffffff, 0.9)
  stageKey.position.set(0, 14, -46)
  stageKey.target.position.set(0, 0, -10)
  scene.add(stageKey, stageKey.target)
  const gateLight = new THREE.PointLight(LIME, 8, 14, 1.8)
  gateLight.position.set(0, 4, 26)
  scene.add(gateLight)
  const washA = new THREE.PointLight(LIME, 60, 40, 1.4)
  const washB = new THREE.PointLight(VIOLET, 60, 40, 1.4)
  washA.position.set(-9, 6, -30)
  washB.position.set(9, 6, -30)
  scene.add(washA, washB)

  const metal = new THREE.MeshStandardMaterial({ color: 0x141416, metalness: 0.85, roughness: 0.38 })
  const matte = new THREE.MeshStandardMaterial({ color: 0x0b0b0c, metalness: 0.3, roughness: 0.6 })
  const fabric = new THREE.MeshStandardMaterial({ color: 0x040404, roughness: 1 })

  const box = (w: number, h: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat)
    m.position.set(x, y, z)
    m.userData.batch = true // merged into instanced draws once the scene is built
    scene.add(m)
    return m
  }

  /* ------------------------------------------------------- entrance gate */
  const GATE_Z = 22
  const BOOTH_Z = 41.5
  // The gate's neon strips: a crisp core kept just under the bloom threshold, plus a soft
  // halo drawn as a smooth falloff on a panel in front of it. (Driving the thin cores into
  // the bloom instead smeared them into grainy, uneven lime haze, worst on lower-res screens.)
  const neonCore = glow(LIME, 1.15)
  const neonHalo = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: { uColor: { value: LIME.clone() }, uFogD: { value: FOG_D } },
    vertexShader: /* glsl */ `varying vec2 vUv; varying vec2 vSize; varying float vDepth;
      attribute vec2 size;
      void main(){ vUv = uv; vSize = size; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uFogD;
      varying vec2 vUv; varying vec2 vSize; varying float vDepth;
      void main(){
        float d = (vUv.x - 0.5) * vSize.x; // metres across the strip
        float a = vUv.y * vSize.y;         // metres along it
        float ends = smoothstep(0.0, 0.4, a) * smoothstep(0.0, 0.4, vSize.y - a);
        float g = exp(-d * d / 0.0098) * 0.34 + exp(-d * d / 0.1) * 0.15;
        g *= smoothstep(0.02, 0.05, abs(d)); // nothing on top of the core itself
        // fade to exactly zero before the panel's edge: on a dark background even a faint
        // leftover glow shows up as a hard rectangle
        g *= smoothstep(0.5 * vSize.x, 0.25 * vSize.x, abs(d));
        float f = exp(-uFogD * uFogD * vDepth * vDepth);
        gl_FragColor = vec4(uColor * g * ends * f, 1.0);
        #include <colorspace_fragment>
      }`,
  })
  const NEON_W = 1.0
  const neon = (x: number, y: number, z: number, len: number, vertical: boolean) => {
    box(vertical ? 0.07 : len, vertical ? len : 0.07, 0.07, neonCore, x, y, z)
    const g = new THREE.PlaneGeometry(NEON_W, len + 0.8)
    const sz = new Float32Array(8)
    for (let i = 0; i < 4; i++) sz.set([NEON_W, len + 0.8], i * 2)
    g.setAttribute('size', new THREE.BufferAttribute(sz, 2))
    const h = new THREE.Mesh(g, neonHalo)
    h.position.set(x, y, z + 0.06)
    if (!vertical) h.rotation.z = Math.PI / 2
    scene.add(h)
  }
  for (const sx of [-1, 1]) {
    box(1.3, 7.4, 1.3, matte, sx * 4.4, 3.7, GATE_Z)
    neon(sx * 3.72, 3.6, GATE_Z + 0.66, 6.8, true)
    neon(sx * 5.08, 3.6, GATE_Z + 0.66, 6.8, true)
    // scrim wall hiding the arena from the street
    box(40, 5, 0.3, fabric, sx * (5.05 + 20), 2.5, GATE_Z)
  }
  box(10.4, 2.4, 1.1, matte, 0, 8.6, GATE_Z)
  neon(0, 7.42, GATE_Z + 0.58, 10.4, false)
  neon(0, 9.78, GATE_Z + 0.58, 10.4, false)
  const gateLogo = new THREE.Mesh(
    new THREE.PlaneGeometry(5.8, (5.8 * 135) / 402),
    new THREE.MeshBasicMaterial({
      map: logoCrop,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      // just under the bloom threshold: the wordmark stays crisp instead of haloing
      color: new THREE.Color(0.92, 0.92, 0.92),
    }),
  )
  gateLogo.position.set(0, 8.6, GATE_Z + 0.56)
  scene.add(gateLogo)

  // runway uplights
  const upGeo = new THREE.BoxGeometry(0.22, 0.12, 0.22)
  const upMat = glow(WHITE, 1.35)
  const haloWarm = new THREE.SpriteMaterial({ map: halo, color: new THREE.Color(0.45, 0.43, 0.4), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true })
  for (let z = 63; z >= 24; z -= 2.6) {
    for (const sx of [-1, 1]) {
      if (sx > 0 && Math.abs(z - BOOTH_Z) < 2.4) continue // the box office stands here
      const u = new THREE.Mesh(upGeo, upMat)
      u.position.set(sx * 2.45, 0.06, z)
      scene.add(u)
      const s = new THREE.Sprite(haloWarm)
      s.position.set(sx * 2.45, 0.25, z)
      s.scale.setScalar(0.7)
      scene.add(s)
    }
  }

  /* -------------------------------------------------------- arrival plaza */
  const logoImg = logoTex.image as CanvasImageSource
  const canvasTex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
    const c = document.createElement('canvas')
    c.width = w
    c.height = h
    draw(c.getContext('2d')!)
    const t = new THREE.CanvasTexture(c)
    t.colorSpace = THREE.SRGBColorSpace
    t.anisotropy = 8
    textures.push(t)
    return t
  }
  const FONT = "'Inter', 'Helvetica Neue', Arial, sans-serif"
  /** the original logo, framed on its wordmark and placed as-is (never redrawn) */
  const drawLogo = (g: CanvasRenderingContext2D, x: number, y: number, w: number) =>
    g.drawImage(logoImg, 51, 179, 402, 135, x, y, w, (w * 135) / 402)

  // vertical banners on poles lining the approach
  const bannerTex = canvasTex(256, 1024, (g) => {
    g.fillStyle = '#000'
    g.fillRect(0, 0, 256, 1024)
    g.fillStyle = '#B9F36A'
    g.fillRect(0, 0, 256, 10)
    g.fillRect(0, 1014, 256, 10)
    drawLogo(g, 28, 120, 200)
    g.fillStyle = '#B9F36A'
    g.fillRect(28, 230, 40, 4)
    g.fillStyle = 'rgba(245,244,239,0.85)'
    g.font = `600 26px ${FONT}`
    g.textAlign = 'left'
    ;['EVENTS', 'EXPERIENCES', 'PRODUCTION', 'LIVE'].forEach((w, i) => g.fillText(w, 28, 300 + i * 40))
  })
  const bannerMat = new THREE.MeshBasicMaterial({ map: bannerTex, side: THREE.DoubleSide, color: new THREE.Color(0.8, 0.8, 0.8) })
  const bannerGeo = new THREE.PlaneGeometry(1.1, 4.4)
  for (let z = 60; z >= 27; z -= 6.5) {
    for (const sx of [-1, 1]) {
      if (sx > 0 && Math.abs(z - BOOTH_Z) < 3) continue
      if (Math.abs(z - 47) < 1) continue // the arrival arch's LED screens stand here
      box(0.09, 7.4, 0.09, metal, sx * 5.6, 3.7, z)
      const b = new THREE.Mesh(bannerGeo, bannerMat)
      b.position.set(sx * 5.0, 4.7, z)
      b.rotation.y = sx * 0.35 // angled toward the walkway
      scene.add(b)
      box(1.2, 0.05, 0.05, glow(LIME, 1.4), sx * 5.0, 6.95, z)
    }
  }
  // the red carpet: from the far end of the plaza, past the box office, through the gate and
  // down the tunnel to the arena, brass-edged and softly lit so it reads at night
  {
    const z0 = 2.2
    const z1 = 63
    const cw = 3.2
    const zc = (z0 + z1) / 2
    const carpet = new THREE.MeshStandardMaterial({ color: 0x8c111b, emissive: 0x2a0306, roughness: 0.95, metalness: 0 })
    const brass = new THREE.MeshStandardMaterial({ color: 0xb8955c, emissive: 0x1c140a, metalness: 0.9, roughness: 0.3 })
    box(cw, 0.016, z1 - z0, carpet, 0, 0.008, zc)
    for (const sx of [-1, 1]) box(0.07, 0.02, z1 - z0, brass, sx * (cw / 2 + 0.03), 0.01, zc)
    // a warm glow down its length
    const pool = new THREE.Mesh(
      new THREE.PlaneGeometry(cw + 2.4, z1 - z0),
      new THREE.MeshBasicMaterial({ map: halo, color: new THREE.Color(0.32, 0.12, 0.1), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
    )
    pool.rotation.x = -Math.PI / 2
    pool.position.set(0, 0.03, zc)
    scene.add(pool)

    // the queue line along its left: brass stanchions, red velvet ropes hanging between them
    const velvet = new THREE.MeshStandardMaterial({ color: 0x6a0c16, emissive: 0x1a0205, roughness: 0.85 })
    const posts: number[] = []
    for (let z = 57; z >= 25; z -= 2) posts.push(z)
    const x = -(cw / 2 + 0.35)
    for (const z of posts) {
      box(0.05, 0.94, 0.05, brass, x, 0.49, z)
      box(0.3, 0.04, 0.3, brass, x, 0.02, z)
      box(0.09, 0.09, 0.09, brass, x, 0.98, z)
    }
    for (let n = 0; n < posts.length - 1; n++) {
      const a = new THREE.Vector3(x, 0.92, posts[n] - 0.05)
      const b = new THREE.Vector3(x, 0.92, posts[n + 1] + 0.05)
      const mid = a.clone().lerp(b, 0.5)
      mid.y -= 0.3
      scene.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 14, 0.024, 6, false), velvet))
    }
  }

  /* ------------------------------------------------------------ box office */
  const BX = 3.5 // booth centre; its front (window) faces the walkway at x = 2.4
  {
    const wall = (w: number, h: number, d: number, x: number, y: number, z: number) => box(w, h, d, matte, x, y, z)
    wall(0.1, 1.1, 3.4, 2.4, 0.55, BOOTH_Z) // below the window
    wall(0.1, 0.75, 3.4, 2.4, 2.43, BOOTH_Z) // above
    wall(0.1, 1.0, 1.0, 2.4, 1.6, BOOTH_Z + 1.2) // either side
    wall(0.1, 1.0, 1.0, 2.4, 1.6, BOOTH_Z - 1.2)
    wall(0.1, 2.8, 3.4, 4.6, 1.4, BOOTH_Z) // back
    wall(2.2, 2.8, 0.1, BX, 1.4, BOOTH_Z + 1.65) // sides
    wall(2.2, 2.8, 0.1, BX, 1.4, BOOTH_Z - 1.65)
    wall(2.7, 0.12, 3.9, BX - 0.05, 2.86, BOOTH_Z) // roof
    wall(1.3, 0.06, 3.9, 1.8, 2.96, BOOTH_Z) // canopy over the counter
    box(0.07, 0.07, 3.9, glow(LIME, 1.15), 1.16, 2.94, BOOTH_Z)
    box(0.5, 0.06, 1.5, metal, 2.2, 1.12, BOOTH_Z) // counter
    box(0.06, 1.0, 0.06, glow(LIME, 1.0), 2.36, 1.6, BOOTH_Z + 0.7) // window frame glow
    box(0.06, 1.0, 0.06, glow(LIME, 1.0), 2.36, 1.6, BOOTH_Z - 0.7)
    // lit back wall with the logo, seen through the window
    const back = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 2.6),
      new THREE.MeshBasicMaterial({
        map: canvasTex(512, 416, (g) => {
          const grd = g.createLinearGradient(0, 0, 0, 416)
          grd.addColorStop(0, '#2b2a24')
          grd.addColorStop(1, '#0d0d0c')
          g.fillStyle = grd
          g.fillRect(0, 0, 512, 416)
          g.fillStyle = '#000'
          g.fillRect(96, 60, 320, 120)
          drawLogo(g, 106, 70, 300)
        }),
      }),
    )
    back.position.set(4.54, 1.45, BOOTH_Z)
    back.rotation.y = -Math.PI / 2
    scene.add(back)
    // signs: one you read while approaching, one above the window
    // RAINLIFE MEDIA box office signage: the original logo, then "BOX OFFICE"
    const signTex = (sub: string) =>
      canvasTex(1200, 260, (g) => {
        g.fillStyle = '#000'
        g.fillRect(0, 0, 1200, 260)
        g.strokeStyle = '#B9F36A'
        g.lineWidth = 5
        g.strokeRect(8, 8, 1184, 244)
        drawLogo(g, 48, 58, 420)
        g.fillStyle = 'rgba(185,243,106,0.6)'
        g.fillRect(512, 46, 4, 168)
        g.fillStyle = '#B9F36A'
        g.font = `800 92px ${FONT}`
        g.textAlign = 'left'
        g.fillText('BOX OFFICE', 556, 140)
        g.fillStyle = 'rgba(245,244,239,0.85)'
        g.font = `600 34px ${FONT}`
        g.fillText(sub, 560, 196)
      })
    const signMat = (sub: string) =>
      new THREE.MeshBasicMaterial({ map: signTex(sub), toneMapped: false, color: new THREE.Color(0.9, 0.9, 0.9) })
    // big header on the booth's roof, read while walking up
    const front = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.78), signMat('TICKETS  ·  WRISTBANDS'))
    front.position.set(3.0, 3.55, BOOTH_Z + 1.97)
    scene.add(front)
    box(3.7, 0.08, 0.08, glow(LIME, 1.1), 3.0, 3.97, BOOTH_Z + 1.97)
    // the same sign, facing the walkway above the window
    const over = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.52), signMat('COLLECT YOUR PASS HERE'))
    over.position.set(2.33, 2.45, BOOTH_Z)
    over.rotation.y = -Math.PI / 2
    scene.add(over)
    const warm = new THREE.PointLight(0xffe2b8, 5, 5, 1.6)
    warm.position.set(BX, 2.3, BOOTH_Z)
    const spill = new THREE.PointLight(0xfff1dc, 2.2, 4.5, 1.6)
    spill.position.set(1.7, 2.6, BOOTH_Z)
    scene.add(warm, spill)
  }
  const boothCrew = { x: BX + 0.1, z: BOOTH_Z + 0.5 } // placed once figureGeo exists (below)

  /* --------------------------------------------------------------- tunnel */
  const T0 = 21.2
  const T1 = 2.2
  const TL = T0 - T1
  const TZ = (T0 + T1) / 2
  for (const sx of [-1, 1]) box(0.2, 5.2, TL, fabric, sx * 3.45, 2.6, TZ)
  box(7.1, 0.2, TL, fabric, 0, 5.2, TZ)
  const ARCHES = 9
  const archMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ toneMapped: false }), ARCHES * 3)
  {
    const m = new THREE.Matrix4()
    for (let i = 0; i < ARCHES; i++) {
      const z = 20 - i * 2.2
      m.compose(new THREE.Vector3(-3.1, 2.35, z), new THREE.Quaternion(), new THREE.Vector3(0.09, 4.7, 0.09))
      archMesh.setMatrixAt(i * 3, m)
      m.compose(new THREE.Vector3(3.1, 2.35, z), new THREE.Quaternion(), new THREE.Vector3(0.09, 4.7, 0.09))
      archMesh.setMatrixAt(i * 3 + 1, m)
      m.compose(new THREE.Vector3(0, 4.7, z), new THREE.Quaternion(), new THREE.Vector3(6.29, 0.09, 0.09))
      archMesh.setMatrixAt(i * 3 + 2, m)
      for (let k = 0; k < 3; k++) archMesh.setColorAt(i * 3 + k, LIME)
    }
  }
  scene.add(archMesh)

  /* ---------------------------------------------------------------- stage */
  const STAGE_Z = -41
  box(30, 1.8, 10, matte, 0, 0.9, STAGE_Z)
  box(30, 0.05, 0.05, glow(LIME, 2.5), 0, 1.82, STAGE_Z + 5)
  // white blinders along the stage lip, facing the crowd: dark until the drop, then they
  // flood the haze white and hit on the beat (two groups so they can alternate)
  const blinderMats = [0, 1].map(() => new THREE.MeshBasicMaterial({ color: 0x333333, toneMapped: false }))
  const blinderHalos = [0, 1].map(
    () => new THREE.SpriteMaterial({ map: halo, color: 0x000000, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true }),
  )
  const blinderSprites: THREE.Sprite[][] = [[], []]
  for (let i = 0; i < 12; i++) {
    const x = -13.2 + i * 2.4
    const g = i % 2
    box(0.95, 0.42, 0.2, blinderMats[g], x, 2.15, STAGE_Z + 5.15)
    const s = new THREE.Sprite(blinderHalos[g])
    s.position.set(x, 2.15, STAGE_Z + 5.4)
    scene.add(s)
    blinderSprites[g].push(s)
  }

  // DJ booth at centre stage, facing the crowd: a black riser and console, two decks with
  // lime platter rings, a mixer between them, and the original logo on the front panel
  const DJ_Z = STAGE_Z + 2.2
  box(4.2, 0.3, 2.6, matte, 0, 1.95, DJ_Z - 0.4) // riser
  box(2.7, 0.95, 0.85, matte, 0, 2.58, DJ_Z + 0.55) // console
  box(2.8, 0.05, 0.95, metal, 0, 3.08, DJ_Z + 0.55) // console top
  box(2.7, 0.06, 0.06, glow(LIME, 1.0), 0, 3.03, DJ_Z + 1.0) // lip strip
  for (const sx of [-1, 1]) {
    // decks: a platter with a lime ring
    const plat = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.03, 24), metal)
    plat.position.set(sx * 0.82, 3.12, DJ_Z + 0.5)
    scene.add(plat)
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.205, 0.012, 6, 32).rotateX(Math.PI / 2), glow(LIME, 0.9))
    ring.position.set(sx * 0.82, 3.13, DJ_Z + 0.5)
    scene.add(ring)
    box(0.55, 0.06, 0.6, matte, sx * 0.82, 3.1, DJ_Z + 0.5) // deck body
  }
  box(0.5, 0.08, 0.6, matte, 0, 3.11, DJ_Z + 0.5) // mixer
  for (let k = 0; k < 4; k++) box(0.04, 0.012, 0.18, glow(k % 2 ? VIOLET : LIME, 0.9), -0.15 + k * 0.1, 3.16, DJ_Z + 0.55) // channel meters
  {
    // front panel: the original logo, lit from behind
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5 * (135 / 402)), new THREE.MeshBasicMaterial({ map: logoCrop, toneMapped: false }))
    panel.position.set(0, 2.62, DJ_Z + 0.98)
    scene.add(panel)
  }

  // truss: one instanced mesh of thin bars
  const bars: [THREE.Vector3, THREE.Vector3][] = []
  const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
  const trussX = (x0: number, x1: number, y: number, z: number, s = 0.5) => {
    const corners = [v3(0, 0, 0), v3(0, s, 0), v3(0, 0, s), v3(0, s, s)]
    corners.forEach((c) => bars.push([v3(x0, y + c.y, z + c.z), v3(x1, y + c.y, z + c.z)]))
    for (let x = x0; x < x1 - 0.01; x += s) {
      bars.push([v3(x, y, z), v3(x + s, y + s, z)], [v3(x, y, z + s), v3(x + s, y + s, z + s)])
      bars.push([v3(x, y, z), v3(x + s, y, z + s)], [v3(x, y + s, z), v3(x + s, y + s, z + s)])
    }
  }
  const trussY = (x: number, y0: number, y1: number, z: number, s = 0.5) => {
    ;[v3(0, 0, 0), v3(s, 0, 0), v3(0, 0, s), v3(s, 0, s)].forEach((c) => bars.push([v3(x + c.x, y0, z + c.z), v3(x + c.x, y1, z + c.z)]))
    for (let y = y0; y < y1 - 0.01; y += s) {
      bars.push([v3(x, y, z), v3(x + s, y + s, z)], [v3(x, y, z + s), v3(x + s, y + s, z + s)])
      bars.push([v3(x, y, z), v3(x, y + s, z + s)], [v3(x + s, y, z), v3(x + s, y + s, z + s)])
    }
  }
  trussX(-15.5, 15.5, 12.6, -36.3)
  trussX(-15.5, 15.5, 13.2, -43.5)
  for (const x of [-15.5, 15]) {
    trussY(x, 1.8, 12.6, -36.3)
    trussY(x, 1.8, 13.2, -43.5)
  }
  {
    const trussMesh = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.028, 0.028, 1, 5), metal, bars.length)
    const m = new THREE.Matrix4()
    const q = new THREE.Quaternion()
    const up = new THREE.Vector3(0, 1, 0)
    const d = new THREE.Vector3()
    bars.forEach(([a, b], i) => {
      d.subVectors(b, a)
      const len = d.length()
      q.setFromUnitVectors(up, d.normalize())
      m.compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, len, 1))
      trussMesh.setMatrixAt(i, m)
    })
    scene.add(trussMesh)
  }

  // line arrays hanging either side
  for (const sx of [-1, 1]) {
    for (let k = 0; k < 8; k++) {
      const cab = box(1.2, 0.44, 0.95, matte, sx * 13.2, 11.4 - k * 0.46, -36.8)
      cab.rotation.x = k * 0.035
    }
  }

  // LED wall + side screens
  /* Optional video for the LED rig: drop a clip at public/video/ledwall.mp4 and it plays,
   * muted and looping, across the pixel-mapped wall and on the side screens; without the
   * file the generated loops run as before. `from`/`to` (seconds) loop just a part of it. */
  const LED_VIDEO = { src: '/video/ledwall.mp4', from: 0, to: Infinity }
  const ledVideo = { tex: null as THREE.VideoTexture | null, el: null as HTMLVideoElement | null, on: 0 }
  const blankTex = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1)
  blankTex.needsUpdate = true
  fetch(LED_VIDEO.src, { method: 'HEAD' })
    .then((r) => {
      if (!r.ok || !(r.headers.get('content-type') || '').startsWith('video')) return
      const v = document.createElement('video')
      v.src = LED_VIDEO.src
      v.muted = true
      v.loop = true
      v.playsInline = true
      v.crossOrigin = 'anonymous'
      v.preload = 'auto'
      v.addEventListener('loadedmetadata', () => {
        if (LED_VIDEO.from > 0) v.currentTime = LED_VIDEO.from
      })
      v.addEventListener('timeupdate', () => {
        if (v.currentTime >= LED_VIDEO.to) v.currentTime = LED_VIDEO.from
      })
      const tex = new THREE.VideoTexture(v)
      tex.colorSpace = THREE.SRGBColorSpace
      ledVideo.el = v
      ledVideo.tex = tex
      void v.play().catch(() => {})
    })
    .catch(() => {})
  const wallUniforms = () => ({
    uVideo: { value: blankTex as THREE.Texture },
    uVideoOn: { value: 0 },
    uVideoAspect: { value: 16 / 9 },
    uTime: { value: 0 },
    uBeat: { value: 0 },
    uLogo: { value: 0 },
    uFlash: { value: 0 },
    uE: { value: 1 },
    uA: { value: LIME.clone() },
    uB: { value: VIOLET.clone() },
    uAspect: { value: 22 / 9.5 },
    uLogoTex: { value: logoTex },
    uWorld: { value: 0 },
  })
  const wallShader = {
    // uWorld: pixel-mapped across the whole stage, as a real LED rig is. Every panel and
    // pillar reads its piece of one big picture from its position (framed so the old 22 m
    // wall area still spans 0..1); the side screens keep their own picture
    vertexShader: /* glsl */ `uniform float uWorld; varying vec2 vUv;
      void main(){
        vec4 w = modelMatrix * vec4(position, 1.0);
        vUv = mix(uv, (w.xy - vec2(-11.0, 2.25)) / vec2(22.0, 9.5), uWorld);
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: /* glsl */ `
      uniform float uTime, uBeat, uLogo, uFlash, uE, uAspect; uniform vec3 uA, uB; uniform sampler2D uLogoTex;
      uniform sampler2D uVideo; uniform float uVideoOn, uVideoAspect;
      varying vec2 vUv;
      // the LED show, made here rather than played from files: six original concert loops
      // (neon tunnel, synthwave horizon, liquid chrome, aurora, spectrum, warp) with the
      // abyss between them. Each runs 24 beats and crossfades into the next over three.
      // Lines are anti-aliased against the pixel grid and nothing strobes
      vec3 pal(float t) { return 0.5 + 0.5 * cos(6.2831853 * (t + vec3(0.0, 0.33, 0.67))); }
      float hash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
      float noise(vec2 q) {
        vec2 i = floor(q), f = fract(q);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
      }
      float fbm(vec2 q) { float v = 0.0, a = 0.5; for (int k = 0; k < 4; k++) { v += a * noise(q); q = q * 2.02 + 3.1; a *= 0.5; } return v; }
      float fbm3(vec2 q) { float v = 0.0, a = 0.5; for (int k = 0; k < 3; k++) { v += a * noise(q); q = q * 2.03 + 1.7; a *= 0.5; } return v; }
      const vec3 C_LIME = vec3(0.62, 1.0, 0.25);
      const vec3 C_VIO = vec3(0.45, 0.28, 1.0);
      const vec3 C_MAG = vec3(1.0, 0.18, 0.55);
      /** a soft line where v crosses a whole number, as wide as w plus a screen pixel */
      float gridLine(float v, float w) {
        float d = abs(fract(v + 0.5) - 0.5);
        return 1.0 - smoothstep(w, w + fwidth(v) * 1.5, d);
      }

      // neon tunnel: lime and violet frames rushing toward you, rails in the corners
      vec3 neonTunnel(vec2 p, float t) {
        vec2 c = p - vec2(0.0, -0.05);
        float d = max(abs(c.x) * 0.6, abs(c.y));
        float z = 0.14 / max(d, 0.003);
        float zz = z * 0.5 + t * 0.22;
        float fade = exp(-z * 0.16) * smoothstep(0.01, 0.05, d);
        // near frames would be fat bands across the screen: keep them thin, fading out as
        // they reach the edge
        float ring = gridLine(zz, 0.012 + 0.05 * smoothstep(0.6, 3.5, z)) * fade * smoothstep(0.3, 0.9, z);
        // panels along the walls, lit by the frames passing
        float along = abs(c.x) * 0.6 > abs(c.y) ? c.y / max(abs(c.x) * 0.6, 0.001) : c.x * 0.6 / max(abs(c.y), 0.001);
        float stripe = gridLine(along * 3.0, 0.03) * fade * 0.12;
        float id = floor(zz + 0.5);
        vec3 fc = mod(id, 3.0) < 1.0 ? C_LIME : (mod(id, 3.0) < 2.0 ? C_VIO : C_MAG);
        float diag = abs(abs(c.x) * 0.6 - abs(c.y));
        float rail = exp(-diag * 70.0) * fade;
        vec3 col = vec3(0.004, 0.002, 0.014) + fc * 0.02 * fade;
        col += fc * ring * 1.3 + C_VIO * rail * 0.35 + mix(C_VIO, fc, 0.5) * stripe;
        col += vec3(0.8, 0.9, 1.0) * exp(-d * 28.0) * 0.35;
        return col;
      }

      // synthwave horizon: a sliced sunset sun over mountains and a scrolling grid floor
      vec3 synth(vec2 p, float t) {
        float hz = -0.1;
        // everything that needs screen derivatives is worked out before branching
        vec2 sc = p - vec2(0.0, hz + 0.24);
        float sr = length(sc);
        float sunAA = fwidth(sr) * 1.5;
        float d = hz - p.y;
        float z = 0.22 / max(d, 0.002);
        float lx = gridLine(p.x * z * 0.9, 0.03);
        float lz = gridLine(z * 0.5 + t * 0.35, 0.035);
        if (p.y > hz) {
          float h = p.y - hz;
          vec3 col = mix(vec3(0.42, 0.05, 0.35), vec3(0.02, 0.008, 0.08), smoothstep(0.0, 0.65, h));
          float sun = 1.0 - smoothstep(0.27, 0.27 + sunAA, sr);
          // slices drifting down through the lower half of the sun
          float band = fract(sc.y * 14.0 + t * 0.12);
          float gap = clamp((0.04 - sc.y) * 3.2, 0.0, 0.75);
          sun *= smoothstep(gap - 0.06, gap, band) + step(gap, 0.001);
          vec3 sunC = mix(vec3(1.0, 0.82, 0.22), vec3(1.0, 0.16, 0.55), smoothstep(0.24, -0.24, sc.y));
          col += vec3(0.9, 0.15, 0.5) * exp(-sr * 4.0) * 0.35;
          col = mix(col, sunC * 1.3, sun);
          // mountains with a lime rim
          float m = hz + 0.035 + 0.1 * fbm3(vec2(p.x * 2.6 + 4.0, 1.7)) * smoothstep(0.0, 0.7, abs(p.x));
          float inM = 1.0 - smoothstep(m - 0.003, m + 0.003, p.y);
          float rim = exp(-abs(p.y - m) * 160.0);
          col = mix(col, vec3(0.03, 0.01, 0.07), inM);
          col += C_LIME * rim * 0.6;
          return col;
        }
        float fade = exp(-z * 0.16) * smoothstep(0.0, 0.02, d);
        vec3 col = vec3(0.025, 0.0, 0.05) + vec3(0.6, 0.06, 0.5) * exp(-d * 9.0) * 0.6;
        col += mix(C_MAG, C_VIO, smoothstep(0.0, 0.5, d)) * max(lx, lz) * fade * 1.3;
        return col;
      }

      // liquid chrome: a slowly flowing mirror surface with iridescent edges
      vec3 chrome(vec2 p, float t) {
        vec2 q = p * 1.5;
        vec2 w = vec2(fbm3(q + vec2(t * 0.07, 0.0)), fbm3(q + vec2(3.7, -t * 0.06)));
        vec2 r = q + w * 1.6;
        float e = 0.02;
        float h = fbm3(r);
        float hx = fbm3(r + vec2(e, 0.0));
        float hy = fbm3(r + vec2(0.0, e));
        vec3 n = normalize(vec3((h - hx) * 9.0, (h - hy) * 9.0, 1.0));
        vec3 rf = reflect(vec3(0.0, 0.0, -1.0), n);
        // a studio environment: dark floor, bright soft-box sky, a hard horizon line
        float env = smoothstep(-0.1, 0.7, rf.y);
        vec3 sky = mix(C_VIO * 0.55, vec3(0.95, 0.96, 1.0), smoothstep(0.35, 0.9, rf.y));
        vec3 col = mix(vec3(0.008, 0.006, 0.018), sky, env);
        col += C_LIME * exp(-abs(rf.y - 0.02) * 12.0) * 0.7;
        col += C_MAG * exp(-abs(rf.x + 0.45) * 12.0) * smoothstep(0.0, 0.4, rf.y) * 0.5;
        // thin-film colour at the steep edges
        float edge = 1.0 - n.z;
        col = mix(col, pal(edge * 2.5 + h + t * 0.03) * 1.1, smoothstep(0.02, 0.2, edge) * 0.65);
        col += pow(max(dot(n, normalize(vec3(0.4, 0.6, 1.0))), 0.0), 20.0) * 0.6;
        return col;
      }

      // aurora: lime, teal and violet curtains drifting over a starfield
      vec3 aurora(vec2 p, float t) {
        vec3 col = mix(vec3(0.0, 0.012, 0.03), vec3(0.01, 0.0, 0.03), smoothstep(-0.5, 0.6, p.y));
        vec2 sg = floor(p * 70.0);
        float st = hash(sg);
        col += vec3(0.8, 0.85, 1.0) * step(0.985, st) * (0.5 + 0.5 * sin(t * (0.5 + st) + st * 30.0)) * 0.5;
        for (int k = 0; k < 3; k++) {
          float fk = float(k);
          float y0 = 0.12 - fk * 0.13 + 0.1 * sin(p.x * 1.2 + t * 0.22 + fk * 2.1) + 0.07 * fbm3(vec2(p.x * 1.8 + t * 0.08, fk * 3.0));
          float d = p.y - y0;
          float curtain = exp(-max(d, 0.0) * 6.0) * smoothstep(-0.012, 0.03, d);
          float rays = 0.55 + 0.45 * noise(vec2(p.x * 14.0 + fk * 9.0, t * 0.25));
          vec3 base = k == 0 ? C_LIME : (k == 1 ? vec3(0.2, 0.95, 0.85) : C_VIO);
          vec3 c = mix(base, C_VIO * 0.9, smoothstep(0.02, 0.35, d));
          col += c * curtain * rays * 0.7;
        }
        return col;
      }

      // spectrum: a mirrored equaliser that moves with the music
      vec3 spectrum(vec2 p, float t, float pulse) {
        float x = clamp(p.x / (0.5 * uAspect) * 0.5 + 0.5, 0.0, 1.0);
        float B = 40.0;
        float idx = floor(x * B);
        float fx = fract(x * B);
        float centre = 1.0 - abs(idx / B - 0.5) * 2.0;
        // one smooth wave per bar (noise octaves made the tops jitter)
        float sd = hash(vec2(idx, 7.3));
        float wave = 0.5 + 0.5 * sin(t * (0.5 + 0.6 * sd) + sd * 40.0) * (0.6 + 0.4 * sin(t * 0.21 + idx * 0.4));
        float lvl = 0.12 + 0.6 * wave * (0.55 + 0.45 * centre) + pulse * 0.04 * centre;
        float dy = abs(p.y + 0.05);
        float top = lvl * 0.46;
        float bar = (1.0 - smoothstep(top - 0.025, top + 0.02, dy)) * smoothstep(0.1, 0.2, fx) * smoothstep(0.9, 0.8, fx);
        float seg = 0.7 + 0.3 * smoothstep(0.12, 0.3, fract(dy * 34.0));
        vec3 c = mix(C_LIME, C_MAG, smoothstep(0.02, 0.4, dy));
        vec3 col = vec3(0.01, 0.006, 0.02) + C_VIO * exp(-dy * 6.0) * 0.08;
        col += c * bar * seg * 1.3;
        // peak caps floating just above each bar
        float cap = exp(-abs(dy - top - 0.03) * 90.0) * smoothstep(0.1, 0.2, fx) * smoothstep(0.9, 0.8, fx);
        col += vec3(1.0) * cap * 0.8;
        return col;
      }

      // warp: streaks of light racing out of the centre
      vec3 warp(vec2 p, float t) {
        vec2 c = p - vec2(0.0, -0.05);
        float r = length(c);
        float a = atan(c.y, c.x) / 6.2831853 + 0.5;
        float lanes = 110.0;
        float ai = floor(a * lanes);
        float af = fract(a * lanes);
        float sd = hash(vec2(ai, 3.1));
        float z = fract(sd * 7.0 + t * (0.08 + 0.1 * sd));
        float head = z * z * 1.5;
        float len = 0.04 + 0.3 * z;
        float on = smoothstep(head - len, head, r) * (1.0 - smoothstep(head, head + 0.012, r));
        float thin = 1.0 - smoothstep(0.12, 0.45, abs(af - 0.5));
        vec3 sc = sd > 0.75 ? C_LIME : (sd > 0.55 ? C_VIO : vec3(0.75, 0.85, 1.0));
        vec3 col = vec3(0.005, 0.004, 0.02) + sc * on * thin * z * 1.8;
        col += vec3(0.6, 0.7, 1.0) * exp(-r * 10.0) * 0.4 + C_VIO * exp(-r * 3.0) * 0.08;
        return col;
      }
      // abyss: an original cold, cinematic look for the big drops: a dark indigo void,
      // slow light rays from a breathing core and glowing blue-white tendrils drifting
      // through it. Mood only; nothing is copied from any show
      vec3 abyss(vec2 p, float t) {
        vec2 c = p - vec2(0.0, 0.04);
        float r = length(c);
        float a = atan(c.y, c.x);
        vec3 col = mix(vec3(0.004, 0.006, 0.03), vec3(0.015, 0.02, 0.09), smoothstep(0.6, -0.5, p.y));
        // rays: noise around the circle (seamless) sets which directions shine
        vec2 ring = vec2(cos(a), sin(a)) * 2.2;
        float rn = fbm(ring + vec2(t * 0.06, -t * 0.04));
        float rays = smoothstep(0.48, 0.78, rn) * exp(-r * 1.3) * smoothstep(0.02, 0.2, r);
        col += vec3(0.16, 0.26, 0.95) * rays * 1.1;
        // tendrils: thin glowing contours of slowly warped noise
        vec2 q = p * 1.8;
        vec2 w = vec2(fbm(q + vec2(0.0, t * 0.07)), fbm(q + vec2(4.1, -t * 0.05)));
        float f = fbm(q + w * 1.6 + vec2(t * 0.03, 0.0));
        float line = exp(-abs(f - 0.5) * 22.0);
        float fade = smoothstep(1.25, 0.25, r);
        col += vec3(0.35, 0.7, 1.0) * line * 0.75 * fade;
        // the core, breathing slowly
        float br = 0.8 + 0.2 * sin(t * 0.6);
        col += vec3(0.7, 0.82, 1.0) * exp(-r * r * 55.0) * 0.9 * br + vec3(0.2, 0.3, 0.9) * exp(-r * 5.0) * 0.25;
        return col;
      }
      vec3 clip(int i, vec2 p, float t, float pulse) {
        if (i == 0) return neonTunnel(p, t);
        if (i == 1) return synth(p, t);
        if (i == 2) return chrome(p, t);
        if (i == 3) return aurora(p, t);
        if (i == 5) return spectrum(p, t, pulse);
        if (i == 6) return warp(p, t);
        return abyss(p, t);
      }
      // the running order: the abyss after every second loop
      int pick(float s) {
        float k = mod(s, 9.0);
        if (k < 0.5) return 0;
        if (k < 1.5) return 2;
        if (k < 2.5) return 4;
        if (k < 3.5) return 1;
        if (k < 4.5) return 5;
        if (k < 5.5) return 4;
        if (k < 6.5) return 3;
        if (k < 7.5) return 6;
        return 4;
      }
      void main(){
        vec2 uv = vUv;
        vec2 p = (uv - 0.5) * vec2(uAspect, 1.0);
        float bf = fract(uBeat);
        // the beat as a smooth breath (a sharp kick-shaped pulse stepped the whole bright
        // wall up every beat, which reads as flicker)
        float pulse = 0.5 + 0.5 * cos(bf * 6.2831853);
        float t = uTime;
        // which loop: 24 beats each, crossfading over the last three (the next loop is
        // only drawn while it fades in)
        float slot = uBeat / 24.0;
        int cur = pick(floor(slot));
        float x = smoothstep(21.0 / 24.0, 1.0, fract(slot));
        vec3 col = clip(cur, p, t, pulse);
        if (x > 0.0) col = mix(col, clip(pick(floor(slot) + 1.0), p, t, pulse), x);
        // a gentle swell on the beat (never a flash)
        col *= 0.9 + 0.1 * pulse;
        // the supplied video, cover-fitted to this screen (or to the whole rig), when loaded
        if (uVideoOn > 0.0) {
          vec2 vuv = uv - 0.5;
          if (uAspect > uVideoAspect) vuv.y *= uVideoAspect / uAspect;
          else vuv.x *= uAspect / uVideoAspect;
          vec3 v = texture2D(uVideo, clamp(vuv + 0.5, 0.0, 1.0)).rgb;
          col = mix(col, v * (0.92 + 0.08 * pulse) * 1.15, uVideoOn);
        }
        // original logo, centred, at its own aspect ratio
        vec2 lp = (uv - vec2(0.2, 0.267)) / vec2(0.6, 0.466);
        float inL = step(0.0, lp.x) * step(lp.x, 1.0) * step(0.0, lp.y) * step(lp.y, 1.0);
        vec2 tuv = vec2(0.102 + lp.x * 0.804, 0.372 + lp.y * 0.27);
        float lum = dot(texture2D(uLogoTex, tuv).rgb, vec3(0.299, 0.587, 0.114)) * inL;
        col = mix(col, col * 0.12 + vec3(lum) * 1.0, uLogo);
        col += vec3(uFlash) * 0.6;
        // LED pixel grid
        // pixel grid, faded to its average brightness where cells shrink below a screen pixel
        // (otherwise it aliases into a flickering moire as the camera moves)
        vec2 cell = uv * vec2(260.0, 112.0);
        vec2 g = fract(cell) - 0.5;
        float fw = max(fwidth(cell.x), fwidth(cell.y));
        float dots = 0.3 + 0.95 * smoothstep(0.5, 0.22, length(g));
        col *= mix(dots, 0.68, smoothstep(0.25, 0.7, fw));
        gl_FragColor = vec4(col * uE, 1.0);
        #include <colorspace_fragment>
      }`,
  }
  const wallMat = new THREE.ShaderMaterial({ uniforms: { ...wallUniforms(), uWorld: { value: 1 } }, ...wallShader })
  const sideMat = new THREE.ShaderMaterial({ uniforms: { ...wallUniforms(), uAspect: { value: 5.5 / 8 } }, ...wallShader })
  // the LED production: a wide centre screen behind the DJ, a crown of short pillars above
  // it and tall pillars of stepped heights either side, each a dark cabinet with its LED
  // face on the front and a pair of lamps on top
  {
    const LED_Z = -42.4
    const lampMat = glow(new THREE.Color(0xdfe8ff), 0.9)
    const panel = (x: number, y0: number, y1: number, w: number, z: number, lamps = true) => {
      const h = y1 - y0
      box(w + 0.12, h + 0.12, 0.35, matte, x, y0 + h / 2, z - 0.2)
      const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), wallMat)
      face.position.set(x, y0 + h / 2, z)
      scene.add(face)
      if (lamps) for (const k of [-1, 1]) box(0.2, 0.16, 0.2, lampMat, x + k * w * 0.28, y1 + 0.14, z - 0.1)
    }
    panel(0, 3.2, 9.6, 13, LED_Z, false)
    // crown above the centre screen
    const crown = [12.4, 13.9, 12.9, 14.8, 12.9, 13.9, 12.4]
    crown.forEach((top, i) => panel((i - 3) * 1.6, 10.0, top, 0.9, LED_Z - 0.3))
    // stepped pillars either side, alternating forward and back
    const sides: [number, number][] = [[7.6, 11.6], [8.9, 14.2], [10.2, 10.6], [11.5, 13.2], [12.9, 9.8], [14.2, 12.2]]
    for (const sx of [-1, 1])
      sides.forEach(([x, top], i) => panel(sx * x, 1.8, top, 1.0, LED_Z + (i % 2 ? -0.5 : 0.35)))
  }
  for (const sx of [-1, 1]) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(5.5, 8), sideMat)
    s.position.set(sx * 18.4, 7.2, -39.5)
    s.rotation.y = -sx * 0.38
    scene.add(s)
  }

  /* ------------------------------------------------------ moving heads */
  const beamGeo = new THREE.ConeGeometry(1, 1, 36, 1, true)
  beamGeo.translate(0, -0.5, 0) // apex at the origin, opening toward -y
  const beamMat = (fogScale: number) =>
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uColor: { value: new THREE.Color() }, uI: { value: 1 }, uFogD: { value: FOG_D * fogScale } },
      vertexShader: /* glsl */ `varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vDepth;
        void main(){
          vUv = uv;
          vec4 w = modelMatrix * vec4(position, 1.0);
          vN = normalize(mat3(modelMatrix) * normal);
          vV = normalize(cameraPosition - w.xyz);
          vec4 mv = viewMatrix * w; vDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `uniform vec3 uColor; uniform float uI; uniform float uFogD;
        varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vDepth;
        void main(){
          float core = pow(abs(dot(normalize(vN), normalize(vV))), 1.8);
          // vUv.y is 0 at the open end; interpolation can land a hair below it, and
          // pow() of a negative is NaN, which bloom smears into a whole black frame
          float along = pow(max(vUv.y, 0.0), 2.2);
          float f = exp(-uFogD * uFogD * vDepth * vDepth);
          gl_FragColor = vec4(uColor, core * along * uI * f * 0.5);
          #include <colorspace_fragment>
        }`,
    })
  type Head = { pos: THREE.Vector3; beam: THREE.Mesh; mat: THREE.ShaderMaterial; halo: THREE.Sprite; kind: 'truss' | 'floor' | 'sky' | 'arrive'; i: number; dir: THREE.Vector3; aim: THREE.Vector3; radius: number }
  const heads: Head[] = []
  const DOWN = new THREE.Vector3(0, -1, 0)
  const addHead = (kind: Head['kind'], pos: THREE.Vector3, i: number, radius: number, fogScale: number) => {
    const mat = beamMat(fogScale)
    const beam = new THREE.Mesh(beamGeo, mat)
    beam.position.copy(pos)
    beam.frustumCulled = false
    scene.add(beam)
    const haloMat = new THREE.SpriteMaterial({ map: halo, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true })
    const h = new THREE.Sprite(haloMat)
    h.position.copy(pos)
    scene.add(h)
    if (kind !== 'sky') box(0.42, 0.42, 0.42, matte, pos.x, pos.y + (kind === 'floor' ? -0.28 : 0.28), pos.z)
    heads.push({ pos, beam, mat, halo: h, kind, i, dir: new THREE.Vector3(0, -1, 0), aim: new THREE.Vector3(0, -1, 0), radius })
  }
  const TRUSS_N = mobile ? 8 : 12
  for (let i = 0; i < TRUSS_N; i++) addHead('truss', v3(lerp(-13.2, 13.2, i / (TRUSS_N - 1)), 12.2, -36), i, 0.09, 0.55)
  const FLOOR_X = [-11, -6.6, -2.2, 2.2, 6.6, 11]
  FLOOR_X.forEach((x, i) => addHead('floor', v3(x, 2.1, -36.6), i, 0.07, 0.6))
  ;[-34, -12, 12, 34].forEach((x, i) => addHead('sky', v3(x, 0, -70), i, 0.06, 0.12))

  /* ------------------------------------- arrival production (the walk in) */
  // two truss arches over the walkway, each with a pair of moving heads whose beams cross
  // over your head, LED screens either side of the first one, pixel chases along the
  // headers and cold-spark fountains at the arches and the gate. Everything moves smoothly
  // (no strobes), so the opening never flickers.
  // a full arch where you start, then two towers by the gate (no header there: it would
  // cross in front of the gate's logo)
  const ARCH_Z = [47, 31]
  const ARCH_X = 3.6
  const ARCH_H = 7
  // The truss is drawn as a lattice texture on its four faces, not as real thin bars: hairline
  // tubes and 1-px lines crawl and twinkle between pixels as you walk (that was the
  // flicker at the start). A mipmapped texture averages out with distance instead.
  const latticeTex = canvasTex(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128)
    // pre-blurred: soft-edged bars can't crawl between pixels as the camera moves
    g.filter = 'blur(2px)'
    g.strokeStyle = g.fillStyle = 'rgb(170,175,186)'
    g.fillRect(0, 0, 11, 128) // chords along both edges
    g.fillRect(117, 0, 11, 128)
    g.fillRect(0, 0, 128, 7) // rung
    g.lineWidth = 7
    g.beginPath()
    g.moveTo(8, 4)
    g.lineTo(120, 124)
    g.stroke()
  })
  latticeTex.wrapS = latticeTex.wrapT = THREE.RepeatWrapping
  const lat = { pos: [] as number[], uv: [] as number[], idx: [] as number[] }
  /** an axis-aligned box truss from a to b, section s */
  const truss = (a: THREE.Vector3, b: THREE.Vector3, s = 0.42) => {
    const dir = b.clone().sub(a)
    const bays = dir.length() / s
    dir.normalize()
    const u = Math.abs(dir.y) > 0.9 ? v3(1, 0, 0) : v3(0, 1, 0)
    const w = dir.clone().cross(u).normalize()
    for (const [off, span] of [
      [u, w],
      [u.clone().negate(), w],
      [w, u],
      [w.clone().negate(), u],
    ]) {
      const o = off.clone().multiplyScalar(s / 2)
      const h = span.clone().multiplyScalar(s / 2)
      const base = lat.pos.length / 3
      for (const [p, cu, cv] of [
        [a.clone().add(o).sub(h), 0, 0],
        [a.clone().add(o).add(h), 1, 0],
        [b.clone().add(o).add(h), 1, bays],
        [b.clone().add(o).sub(h), 0, bays],
      ] as [THREE.Vector3, number, number][]) {
        lat.pos.push(p.x, p.y, p.z)
        lat.uv.push(cu, cv)
      }
      lat.idx.push(base, base + 1, base + 2, base, base + 2, base + 3)
    }
  }
  for (const z of ARCH_Z) {
    for (const sx of [-1, 1]) {
      truss(v3(sx * ARCH_X, 0, z), v3(sx * ARCH_X, ARCH_H - 0.21, z))
      box(0.9, 0.05, 0.9, metal, sx * ARCH_X, 0.025, z) // base plate
      box(0.6, 0.6, 0.6, matte, sx * ARCH_X, ARCH_H, z) // corner block
    }
  }
  truss(v3(-ARCH_X + 0.3, ARCH_H, ARCH_Z[0]), v3(ARCH_X - 0.3, ARCH_H, ARCH_Z[0]))
  const latGeo = new THREE.BufferGeometry()
  latGeo.setAttribute('position', new THREE.Float32BufferAttribute(lat.pos, 3))
  latGeo.setAttribute('uv', new THREE.Float32BufferAttribute(lat.uv, 2))
  latGeo.setIndex(lat.idx)
  const latMesh = new THREE.Mesh(
    latGeo,
    new THREE.MeshBasicMaterial({ map: latticeTex, color: new THREE.Color(0.2, 0.21, 0.23), transparent: true, side: THREE.DoubleSide, depthWrite: false }),
  )
  scene.add(latMesh)

  // moving heads hung under the headers: left one lights the right of the path and vice
  // versa, so the beams cross above head height and never sweep through the camera
  const ARRIVE_FIRST = heads.length
  for (const sx of [-1, 1]) addHead('arrive', v3(sx * 2.5, ARCH_H - 0.55, ARCH_Z[0]), heads.length - ARRIVE_FIRST, 0.085, 0.55)
  // the gate towers carry theirs on top, lighting the path on their own side
  for (const sx of [-1, 1]) addHead('arrive', v3(sx * ARCH_X, ARCH_H + 0.25, ARCH_Z[1]), heads.length - ARRIVE_FIRST, 0.085, 0.55)

  // pixel chase along the front of each header
  const PIX = 28
  // (the header's two rows; the gate towers get continuous LED tubes instead, below)
  const PIX_ROWS = 2
  const pixels = new THREE.InstancedMesh(new THREE.BoxGeometry(0.09, 0.09, 0.09), new THREE.MeshBasicMaterial({ toneMapped: false }), PIX * PIX_ROWS)
  {
    const m = new THREE.Matrix4()
    let k = 0
    for (const row of [ARCH_H + 0.12, ARCH_H - 0.12])
      for (let i = 0; i < PIX; i++) {
        m.makeTranslation(lerp(-ARCH_X + 0.45, ARCH_X - 0.45, i / (PIX - 1)), row, ARCH_Z[0] + 0.24)
        pixels.setMatrixAt(k, m)
        pixels.setColorAt(k++, LIME)
      }
  }
  scene.add(pixels)

  // the gate towers: one continuous LED tube up each inner face, with a soft swell of light
  // rolling up it. (Rows of separate pixel dots here blurred into fuzzy specks under the
  // glow; a solid tube with a smooth gradient glows evenly.)
  const tubeMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFogD: { value: FOG_D } },
    vertexShader: /* glsl */ `varying float vY; varying float vDepth;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vY = w.y; vec4 mv = viewMatrix * w; vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform float uTime; uniform float uFogD; varying float vY; varying float vDepth;
      void main(){
        float w = 0.5 + 0.5 * sin(vY * 1.1 - uTime * 2.2); // a ~6 m wave, rising
        w = w * w * (3.0 - 2.0 * w);
        vec3 c = vec3(0.725, 0.953, 0.416) * (0.95 + 0.4 * w) + vec3(0.07) * w * w;
        float f = exp(-uFogD * uFogD * vDepth * vDepth);
        gl_FragColor = vec4(c * f, 1.0);
        #include <colorspace_fragment>
      }`,
  })
  const tubes: THREE.Mesh[] = []
  for (const sx of [-1, 1]) {
    const tube = new THREE.Mesh(new THREE.BoxGeometry(0.07, ARCH_H - 0.9, 0.07), tubeMat)
    tube.position.set(sx * (ARCH_X - 0.26), 0.45 + (ARCH_H - 0.9) / 2, ARCH_Z[1])
    scene.add(tube)
    tubes.push(tube)
  }

  // LED screens either side of the first arch: falling lime "rain" behind the original logo
  const screenMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uLogo: { value: logoTex }, uFogD: { value: FOG_D } },
    vertexShader: /* glsl */ `varying vec2 vUv; varying float vDepth;
      void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `uniform float uTime; uniform sampler2D uLogo; uniform float uFogD;
      varying vec2 vUv; varying float vDepth;
      float h1(float x){ return fract(sin(x * 91.7) * 43758.5453); }
      void main(){
        vec2 grid = vec2(16.0, 64.0);
        vec2 cell = floor(vUv * grid);
        // rain: each column has a drop falling at its own speed, trailing a fading streak
        float sp = 0.25 + 0.5 * h1(cell.x);
        float head = fract(-uTime * sp * 0.35 + h1(cell.x + 7.0));
        float d = fract(vUv.y - head);
        // soft at both ends (a hard leading edge sparkled as it slid down the pixels)
        float rain = smoothstep(0.35, 0.03, d) * smoothstep(1.0, 0.97, d) * step(0.35, h1(cell.x + 3.0));
        rain *= smoothstep(0.5, 0.12, abs(fract(vUv.x * grid.x) - 0.5)); // soft-edged streaks
        // a slow sweep of light down the panel
        // squared by hand: pow() of a negative base is NaN (a whole black frame under bloom)
        float sw = (fract(vUv.y + uTime * 0.12) - 0.5) * 6.0;
        float sweep = exp(-sw * sw) * 0.35;
        vec3 c = vec3(0.725, 0.953, 0.416) * (rain * 0.9 + sweep) + vec3(0.012, 0.014, 0.012);
        // (no LED pixel-pitch grid: walking toward it, a fine grid turns into a crawling
        // moire, which read as flicker)
        // the original logo, as-is, framed on its wordmark, centred across the panel
        vec2 lp = (vUv - vec2(0.5, 0.56)) / vec2(0.84, 0.84 * 135.0 / 402.0 * 36.0 / 64.0 * 1.75) + 0.5;
        if (lp.x > 0.0 && lp.x < 1.0 && lp.y > 0.0 && lp.y < 1.0) {
          vec3 logo = texture2D(uLogo, vec2((51.0 + lp.x * 402.0) / 500.0, 1.0 - (314.0 - lp.y * 135.0) / 500.0)).rgb;
          c = max(c * (1.0 - logo.r * 0.85), logo * 0.92);
        }
        float fo = exp(-uFogD * uFogD * vDepth * vDepth);
        gl_FragColor = vec4(c * fo, 1.0);
        #include <colorspace_fragment>
      }`,
  })
  const screens: THREE.Mesh[] = []
  for (const sx of [-1, 1]) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 3.1), screenMat)
    screens.push(s)
    s.position.set(sx * (ARCH_X + 1.2), 3.6, ARCH_Z[0] + 0.05)
    s.rotation.y = -sx * 0.32 // angled toward the walkway
    scene.add(s)
    const frameBox = box(1.85, 3.2, 0.12, matte, sx * (ARCH_X + 1.2), 3.6, ARCH_Z[0] - 0.05)
    frameBox.rotation.y = s.rotation.y
    box(0.08, 2.0, 0.08, metal, sx * (ARCH_X + 1.2), 1.0, ARCH_Z[0] - 0.1) // stand
  }

  // cold-spark fountains: at both arches and either side of the gate
  const SPARK_SRC = [v3(-3.0, 0.15, 47.7), v3(3.0, 0.15, 47.7), v3(-3.0, 0.15, 23.4), v3(3.0, 0.15, 23.4)]
  for (const s of SPARK_SRC) box(0.34, 0.3, 0.34, matte, s.x, 0.15, s.z)
  const SPARKS = mobile ? 220 : 480
  const spPos = new Float32Array(SPARKS * 3)
  const spVel = new Float32Array(SPARKS * 3)
  const spCol = new Float32Array(SPARKS * 3)
  const spLife = new Float32Array(SPARKS)
  const spGeo = new THREE.BufferGeometry()
  spGeo.setAttribute('position', new THREE.BufferAttribute(spPos, 3))
  spGeo.setAttribute('color', new THREE.BufferAttribute(spCol, 3))
  const sparks = new THREE.Points(
    spGeo,
    new THREE.PointsMaterial({ size: 0.16, map: halo, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false }),
  )
  sparks.frustumCulled = false
  scene.add(sparks)
  const sparkGlow = new THREE.SpriteMaterial({ map: halo, color: new THREE.Color(1, 0.78, 0.45).multiplyScalar(0.4), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true })
  const sparkGlows: THREE.Sprite[] = []
  for (const s of SPARK_SRC) {
    const g = new THREE.Sprite(sparkGlow)
    sparkGlows.push(g)
    g.position.set(s.x, 0.55, s.z)
    g.scale.setScalar(0.9)
    scene.add(g)
  }
  let spNext = 0
  const pixCol = new THREE.Color()
  const updateArrival = (t: number, dt: number) => {
    screenMat.uniforms.uTime.value = t
    tubeMat.uniforms.uTime.value = t
    // pixel chase: a soft wave of white rolling over lime, opposite ways on the two rows
    let k = 0
    for (let r = 0; r < PIX_ROWS; r++)
        for (let i = 0; i < PIX; i++) {
          const ph = (r % 2 ? -1 : 1) * i * 0.32 - t * 3.2 + (r >> 1)
          const wave = Math.pow(0.5 + 0.5 * Math.cos(ph), 6)
          pixels.setColorAt(k++, pixCol.copy(LIME).multiplyScalar(0.3 + 0.6 * wave).lerp(WHITE, wave * 0.45))
        }
    pixels.instanceColor!.needsUpdate = true
    // sparks: a steady fountain from each source
    const emit = Math.min(SPARKS, Math.floor(dt * SPARKS * 1.1)) + (Math.random() < (dt * SPARKS * 1.1) % 1 ? 1 : 0)
    for (let e = 0; e < emit; e++) {
      const i = spNext
      spNext = (spNext + 1) % SPARKS
      const src = SPARK_SRC[i % SPARK_SRC.length]
      const o = i * 3
      spPos[o] = src.x + rnd(-0.05, 0.05)
      spPos[o + 1] = 0.32
      spPos[o + 2] = src.z + rnd(-0.05, 0.05)
      spVel[o] = rnd(-0.45, 0.45)
      spVel[o + 1] = rnd(4.2, 6.2)
      spVel[o + 2] = rnd(-0.45, 0.45)
      spLife[i] = rnd(0.7, 1.05)
    }
    for (let i = 0; i < SPARKS; i++) {
      const o = i * 3
      if (spLife[i] <= 0) {
        spCol[o] = spCol[o + 1] = spCol[o + 2] = 0
        continue
      }
      spLife[i] -= dt
      spVel[o + 1] -= 9.8 * dt
      spPos[o] += spVel[o] * dt
      spPos[o + 1] = Math.max(0.02, spPos[o + 1] + spVel[o + 1] * dt)
      spPos[o + 2] += spVel[o + 2] * dt
      const b = Math.min(1, spLife[i] * 1.6) * 0.7
      spCol[o] = b
      spCol[o + 1] = b * 0.8
      spCol[o + 2] = b * 0.5
    }
    spGeo.attributes.position.needsUpdate = true
    spGeo.attributes.color.needsUpdate = true
  }

  /* --------------------------------------------------------------- lasers */
  // a soft core across the beam's width: hard-edged hairlines shimmer and blink between
  // pixels as they sweep (worse under bloom); a wider soft beam stays steady
  const laserTex = (() => {
    const c = document.createElement('canvas')
    c.width = 64
    c.height = 1
    const g = c.getContext('2d')!
    const gr = g.createLinearGradient(0, 0, 64, 0)
    gr.addColorStop(0, 'rgba(0,0,0,1)')
    gr.addColorStop(0.3, 'rgba(70,70,70,1)')
    gr.addColorStop(0.5, 'rgba(255,255,255,1)')
    gr.addColorStop(0.7, 'rgba(70,70,70,1)')
    gr.addColorStop(1, 'rgba(0,0,0,1)')
    g.fillStyle = gr
    g.fillRect(0, 0, 64, 1)
    const t = new THREE.CanvasTexture(c)
    textures.push(t)
    return t
  })()
  const laserGeo = (() => {
    const a = new THREE.PlaneGeometry(0.11, 1)
    a.translate(0, 0.5, 0)
    const b = a.clone().rotateY(Math.PI / 2)
    return mergeGeometries([a, b])
  })()
  const LASER_SRC = [v3(-7, 2.5, -36.2), v3(7, 2.5, -36.2), v3(0, 12.0, -36)]
  const PER_SRC = 9
  // far away a beam is thinner than a pixel and breaks into crawling dots; so each beam is
  // widened to at least ~1.6 px on screen and dimmed by the same factor (same total light)
  const laserPx = { value: 0.001 }
  const laserMat = new THREE.MeshBasicMaterial({ map: laserTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false })
  laserMat.onBeforeCompile = (sh) => {
    sh.uniforms.uPx = laserPx
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
uniform float uPx; varying float vLaserFade;`)
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        vec4 lc = modelViewMatrix * instanceMatrix * vec4(0.0, position.y, 0.0, 1.0);
        float lw = max(1.0, -lc.z * uPx * 1.6 / 0.11);
        transformed.xz *= lw;
        vLaserFade = 1.0 / lw;`,
      )
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying float vLaserFade;`)
      .replace('#include <opaque_fragment>', `outgoingLight *= vLaserFade;
#include <opaque_fragment>`)
  }
  const lasers = new THREE.InstancedMesh(laserGeo, laserMat, LASER_SRC.length * PER_SRC)
  lasers.frustumCulled = false
  for (let i = 0; i < lasers.count; i++) lasers.setColorAt(i, LIME)
  scene.add(lasers)

  /* ---------------------------------------------------------------- crowd */
  const N = mobile ? 460 : 1300
  const personGeo = (() => {
    const body = new THREE.CapsuleGeometry(0.2, 0.75, 4, 8)
    body.translate(0, 0.6, 0)
    const head = new THREE.SphereGeometry(0.13, 10, 8)
    head.translate(0, 1.35, 0)
    return mergeGeometries([body, head])
  })()
  const armGeo = new THREE.CapsuleGeometry(0.045, 0.55, 3, 6)
  armGeo.translate(0, 0.3, 0)
  const crowdMat = new THREE.MeshStandardMaterial({ color: 0x070707, roughness: 0.8, metalness: 0.15 })
  type Person = { x: number; z: number; ph: number; s: number; arms: number; phone: boolean; jump: number; ry: number; v: number; slot: number; actor?: Actor }
  const people: Person[] = []
  for (let i = 0; i < N; i++) {
    const z = -34 + Math.pow(Math.random(), 1.35) * 27 // denser near the stage
    const r = Math.random()
    people.push({
      x: rnd(-19, 19) * (0.75 + 0.25 * ((z + 34) / 27)),
      z,
      ph: rnd(0, Math.PI * 2),
      s: rnd(0.9, 1.08),
      arms: r < 0.2 ? 2 : r < 0.55 ? 1 : 0,
      phone: Math.random() < 0.06,
      jump: rnd(0.04, 0.16),
      ry: Math.PI + rnd(-0.35, 0.35), // facing the stage (the models face +z)
      v: 0,
      slot: 0,
    })
  }
  const crowd = new THREE.InstancedMesh(personGeo, crowdMat, N)
  const armCount = people.reduce((a, p) => a + p.arms, 0)
  const arms = new THREE.InstancedMesh(armGeo, crowdMat, Math.max(1, armCount))
  const phones = new THREE.InstancedMesh(new THREE.SphereGeometry(0.035, 6, 4), glow(WHITE, 4), Math.max(1, people.filter((p) => p.phone).length))
  scene.add(crowd, arms, phones)

  /* -------------------------------------- the walk-in: guests and door staff */
  // other guests heading in ahead of you — silhouettes against the gate light
  const G = mobile ? 8 : 14
  const guests = Array.from({ length: G }, (_, i) => ({
    x: (i % 2 ? 1 : -1) * rnd(0.5, 1.9),
    lead: 2.6 + i * (14 / G) + rnd(0, 0.8),
    pull: rnd(1, 6),
    ph: rnd(0, Math.PI * 2),
    s: rnd(0.92, 1.06),
  }))
  // seen up close, so they get a proper figure: torso, shoulders, head, swinging limbs
  const figureGeo = (() => {
    const torso = new THREE.CapsuleGeometry(0.2, 0.55, 4, 10)
    torso.scale(1, 1, 0.7)
    torso.translate(0, 1.15, 0)
    const shoulders = new THREE.CapsuleGeometry(0.1, 0.36, 3, 8)
    shoulders.rotateZ(Math.PI / 2)
    shoulders.translate(0, 1.47, 0)
    const neck = new THREE.CylinderGeometry(0.05, 0.06, 0.12, 6)
    neck.translate(0, 1.6, 0)
    const head = new THREE.SphereGeometry(0.115, 12, 10)
    head.scale(0.92, 1.08, 1)
    head.translate(0, 1.74, 0)
    return mergeGeometries([torso, shoulders, neck, head])
  })()
  const limbGeo = new THREE.CapsuleGeometry(1, 1, 3, 6) // unit; scaled per limb, hangs down from its pivot
  limbGeo.translate(0, -1, 0)
  const guestMesh = new THREE.InstancedMesh(figureGeo, crowdMat, G)
  const guestLimbs = new THREE.InstancedMesh(limbGeo, crowdMat, G * 4)
  guestMesh.frustumCulled = guestLimbs.frustumCulled = false
  scene.add(guestMesh, guestLimbs)
  // security either side of the way in; the right one scans your wristband
  const doorFigures: THREE.Mesh[] = []
  for (const sx of [-1, 1]) {
    const s = new THREE.Mesh(figureGeo, crowdMat)
    s.position.set(sx * 2.55, 0, GATE_Z + 1.2)
    s.scale.set(1.3, 1.05, 1.3)
    scene.add(s)
    doorFigures.push(s)
    for (const lx of [-0.12, 0.12]) {
      const leg = new THREE.Mesh(limbGeo, crowdMat)
      leg.position.set(sx * 2.55 + lx * 1.3, 0.84, GATE_Z + 1.2)
      leg.scale.set(0.09, 0.4, 0.09)
      scene.add(leg)
      doorFigures.push(leg)
    }
  }
  // box office crew member behind the window, off to one side of the logo
  const crew = new THREE.Mesh(figureGeo, new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.7 }))
  crew.position.set(boothCrew.x, -0.05, boothCrew.z)
  crew.rotation.y = -Math.PI / 2
  scene.add(crew)
  const crewArm = new THREE.Mesh(limbGeo, crew.material)
  crewArm.position.set(boothCrew.x, 1.42, boothCrew.z - 0.28)
  crewArm.scale.set(0.055, 0.3, 0.055)
  scene.add(crewArm)

  /* ------------------------------------- character models (Quaternius, CC0) */
  // the nearest crowd rows, the guests walking in, door staff and box office crew become
  // real animated people; everyone further back stays a code-built silhouette
  venueLoad.p = Math.max(venueLoad.p, 0.5)
  const cast = await castPromise
  venueLoad.p = Math.max(venueLoad.p, 0.65)
  const guestActors: Actor[] = []
  const crowdActors: Actor[] = []
  const staffActors: Actor[] = []
  let crewActor: Actor | null = null
  let crewFActor: Actor | null = null
  let djActor: Actor | null = null
  // the Suit character also comes to the show as a guest: charcoal suit, violet tie
  const GUEST_SUIT = { Suit: new THREE.Color(0x24262d), Tie: VIOLET.clone() }
  let bodyMeshes: THREE.InstancedMesh[] | null = null
  let bodyHands: THREE.Vector3[] = []
  if (cast) {
    dressStaff(cast.staff, LIME)
    // every character you supplied is in the crowd: all five, in turn
    const crowdSrc = [...cast.guests, cast.staff]
    const SUIT = crowdSrc.length - 1
    // the far crowd: each character baked as a still body in two poses (standing, and an
    // arm up waving), drawn instanced. Everyone with a phone or raised arms gets the wave.
    try {
      if (!testFlags.crowd) throw new Error('crowd test switch off')
      const ratio = mobile ? 0.12 : 0.2
      const baked: CrowdBody[] = []
      for (let c = 0; c < crowdSrc.length; c++) {
        const recolor = c === SUIT ? GUEST_SUIT : {}
        baked.push(await bakeBody(crowdSrc[c], c % 2 ? 'Idle' : 'Idle_Neutral', 0.35, ratio, recolor))
        baked.push(await bakeBody(crowdSrc[c], 'Wave', 0.3, ratio, recolor))
      }
      venueLoad.p = Math.max(venueLoad.p, 0.78)
      const counts = baked.map(() => 0)
      people.forEach((p, i) => {
        p.v = (i % crowdSrc.length) * 2 + (p.arms > 0 || p.phone ? 1 : 0)
        p.slot = counts[p.v]++
      })
      const bodyMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0.05 })
      bodyMeshes = baked.map((b, k) => {
        const im = new THREE.InstancedMesh(b.geo, bodyMat, Math.max(1, counts[k]))
        im.frustumCulled = false
        scene.add(im)
        return im
      })
      bodyHands = baked.map((b) => b.hand)
      crowd.visible = arms.visible = false
    } catch {
      bodyMeshes = null // keep the silhouettes
    }
    const K = mobile ? 16 : 48
    const near = people
      .map((p, i) => ({ i, d: Math.hypot(p.x, p.z + 4.6) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, K)
    near.forEach(({ i }, n) => {
      const p = people[i]
      const c = n % crowdSrc.length
      const a = mkActor(crowdSrc[c], 1.75 * p.s)
      if (c === SUIT) dressGuest(a, GUEST_SUIT)
      a.obj.position.set(p.x, 0, p.z)
      a.obj.rotation.y = Math.PI + rnd(-0.3, 0.3) // facing the stage (models face +z)
      play(a, p.arms > 0 ? 'Wave' : n % 2 ? 'Idle' : 'Idle_Neutral', { offset: rnd(0, 3), speed: rnd(0.9, 1.15) })
      scene.add(a.obj)
      p.actor = a
      crowdActors.push(a)
    })
    guests.forEach((g, i) => {
      const a = mkActor(cast.guests[(i + 1) % 4], 1.75 * g.s)
      a.obj.rotation.y = Math.PI // walking toward the gate
      play(a, 'Walk', { offset: rnd(0, 1), speed: 1 })
      scene.add(a.obj)
      guestActors.push(a)
    })
    guestMesh.visible = guestLimbs.visible = false
    for (const sx of [-1, 1]) {
      const a = mkActor(cast.staff, 1.86)
      addLogoPatches(a, logoCrop)
      a.obj.position.set(sx * 2.55, 0, GATE_Z + 1.2)
      a.obj.rotation.y = -sx * 0.35 // facing the arrivals
      play(a, 'Idle', { offset: rnd(0, 2) })
      scene.add(a.obj)
      staffActors.push(a)
    }
    doorFigures.forEach((m) => (m.visible = false))
    crewActor = mkActor(cast.staff, 1.78)
    addLogoPatches(crewActor, logoCrop)
    crewActor.obj.position.set(boothCrew.x + 0.15, 0, boothCrew.z - 0.1)
    crewActor.obj.rotation.y = -Math.PI / 2 // facing out of the window
    play(crewActor, 'Idle')
    scene.add(crewActor.obj)
    // his colleague at the window: she hands over your ticket and wristband
    dressStaffF(cast.staffF, LIME)
    crewFActor = mkActor(cast.staffF, 1.68)
    addLogoPatches(crewFActor, logoCrop, { y: 1.2, front: [0.06, 0.18], back: -0.035 })
    crewFActor.obj.position.set(BX - 0.35, 0, BOOTH_Z - 0.3)
    crewFActor.obj.rotation.y = -Math.PI / 2
    play(crewFActor, 'Idle', { offset: 0.8 })
    scene.add(crewFActor.obj)
    // the DJ behind the decks, headphones on, facing the crowd (models face +z)
    djActor = mkActor(cast.guests[0], 1.78)
    addHeadphones(djActor, LIME)
    djActor.obj.position.set(0, 2.1, DJ_Z - 0.05)
    play(djActor, 'Interact')
    scene.add(djActor.obj)
    crew.visible = crewArm.visible = false
  }
  const scannerMat = glow(LIME, 1)
  scannerMat.userData.live = true // changes every frame: keep its box separate
  const scanner = box(0.12, 0.18, 0.05, scannerMat, 2.2, 1.12, GATE_Z + 1.45)
  scanner.rotation.y = 0.5
  // the scanner's own light: a soft cool white, so the guard's face reads in it (a lime
  // flash only turned him into a green silhouette)
  const scanLight = new THREE.PointLight(0xe8f4ff, 0, 3.2, 2)
  scanLight.position.set(2.0, 1.55, GATE_Z + 2.2)
  scene.add(scanLight)
  // a warm key from the arrivals' side on each door guard: against the gate's lime pillars
  // they were black shapes; now you see who scans your wristband
  for (const sx of [-1, 1]) {
    const key = new THREE.SpotLight(0xffe2c0, 22, 9, 0.42, 0.85, 1.6)
    key.position.set(sx * 1.4, 3.9, GATE_Z + 4.6)
    key.target.position.set(sx * 2.55, 1.35, GATE_Z + 1.2)
    scene.add(key, key.target)
  }

  /* ------------------------------------------------------------- confetti */
  const CONF = mobile ? 220 : 600
  const confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.08, 0.13), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, toneMapped: false }), CONF)
  confetti.frustumCulled = false
  const cPal = [LIME, WHITE, MAGENTA, VIOLET, LIME]
  const cPos = new Float32Array(CONF * 3)
  const cVel = new Float32Array(CONF * 3)
  const cRot = new Float32Array(CONF * 3)
  const cLife = new Float32Array(CONF)
  for (let i = 0; i < CONF; i++) {
    confetti.setColorAt(i, cPal[i % cPal.length].clone().multiplyScalar(1.4))
    cLife[i] = 0
  }
  scene.add(confetti)

  /* ------------------------------------------------------------------ CO2 */
  const JETS = [-12, -8, -4, 4, 8, 12]
  const CO2 = mobile ? 240 : 540
  const co2Geo = new THREE.BufferGeometry()
  const co2Pos = new Float32Array(CO2 * 3)
  const co2Col = new Float32Array(CO2 * 3)
  const co2Vel = new Float32Array(CO2 * 3)
  const co2Life = new Float32Array(CO2)
  co2Geo.setAttribute('position', new THREE.BufferAttribute(co2Pos, 3))
  co2Geo.setAttribute('color', new THREE.BufferAttribute(co2Col, 3))
  const co2 = new THREE.Points(
    co2Geo,
    new THREE.PointsMaterial({ size: 2.8, map: halo, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  )
  co2.frustumCulled = false
  scene.add(co2)

  /* --------------------------------------------------------------- flames */
  // flame jets along the stage lip, concert style: tall roaring columns with a white-hot
  // core that billow into a fireball at the top, fired in chases (sweeps, centre-out,
  // alternating) and full volleys, throwing embers up into the night. Each jet rises fast,
  // holds and dies away smoothly: no hard flash, never more than one volley every 2 s
  const FLAME_X = [-14.2, -11.4, -8.6, -5.8, 5.8, 8.6, 11.4, 14.2]
  const FLAME_Z = STAGE_Z + 4.7
  const FLAME_H = 5.2 // tops out near 7.5 m, well clear of the truss at 12.6 m
  for (const x of FLAME_X) {
    box(0.55, 0.38, 0.55, metal, x, 1.99, FLAME_Z)
    box(0.22, 0.12, 0.22, matte, x, 2.24, FLAME_Z) // nozzle
  }
  const flameGeo = new THREE.PlaneGeometry(2.2, FLAME_H).translate(0, FLAME_H / 2, 0)
  const flameTime = { value: 0 }
  const flames = FLAME_X.map((x, i) => {
    const mat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      side: THREE.DoubleSide,
      uniforms: { uTime: flameTime, uK: { value: 0 }, uSeed: { value: i * 7.13 } },
      vertexShader: /* glsl */ `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        uniform float uTime, uK, uSeed; varying vec2 vUv;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p);
          vec2 u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1, 0)), u.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), u.x), u.y);
        }
        float fbm(vec2 p) { float v = 0.0, a = 0.5; for (int k = 0; k < 5; k++) { v += a * noise(p); p *= 2.02; a *= 0.5; } return v; }
        void main() {
          if (uK < 0.002) discard;
          float h = vUv.y;
          float x = (vUv.x - 0.5) * 2.0;
          // the column shoots up as it fires, then holds at full height
          float top = mix(0.12, 1.0, smoothstep(0.0, 0.85, uK));
          float hn = h / top;
          // turbulence rising up the column (domain-warped noise)
          vec2 q = vec2(x * 1.3, h * 3.2 - uTime * 4.2) + uSeed;
          float w = fbm(q);
          float w2 = fbm(q * 2.1 + vec2(w * 1.6, -uTime * 2.4));
          float xd = x + (w - 0.5) * 0.8 * hn + (w2 - 0.5) * 0.3 * hn;
          // narrow at the nozzle, widening as it rises, a billowing fireball near the top
          float r = 0.08 + 0.26 * hn + 0.34 * smoothstep(0.5, 0.92, hn) * (1.0 - smoothstep(0.98, 1.2, hn));
          r *= 0.7 + 0.6 * w2;
          float body = smoothstep(r, r * 0.2, abs(xd));
          float cap = 1.0 - smoothstep(0.72, 1.06, hn + (w2 - 0.5) * 0.45);
          float heat = body * cap * smoothstep(0.0, 0.025, h);
          // hottest in the core and low down, cooling into deep orange and red licks
          float temp = heat * (1.2 - 0.65 * hn) * (0.55 + 0.9 * w2);
          vec3 c = vec3(0.5, 0.03, 0.0);
          c = mix(c, vec3(1.0, 0.3, 0.02), smoothstep(0.12, 0.5, temp));
          c = mix(c, vec3(1.0, 0.68, 0.22), smoothstep(0.5, 0.9, temp));
          c = mix(c, vec3(1.0, 0.93, 0.75), smoothstep(0.9, 1.3, temp));
          float a = smoothstep(0.03, 0.3, temp);
          gl_FragColor = vec4(c * a * 1.45 * smoothstep(0.0, 0.2, uK), 1.0);
          #include <colorspace_fragment>
        }`,
    })
    const m = new THREE.Mesh(flameGeo, mat)
    m.position.set(x, 2.28, FLAME_Z)
    m.frustumCulled = false
    m.renderOrder = 3
    scene.add(m)
    const glowS = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: halo, color: 0x000000, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true }),
    )
    glowS.position.set(x, 3.6, FLAME_Z + 0.3)
    glowS.scale.setScalar(6)
    scene.add(glowS)
    // the fire lighting up the haze above it
    const smoke = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: halo, color: 0x000000, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true }),
    )
    smoke.position.set(x, 7.8, FLAME_Z - 0.5)
    smoke.scale.setScalar(9)
    scene.add(smoke)
    return { m, mat, glowS, smoke, at: -100, emit: 0 }
  })
  // embers: thrown up by each jet, drifting on the wind and fading as they cool
  const EMB = mobile ? 260 : 600
  const embPos = new Float32Array(EMB * 3)
  const embVel = new Float32Array(EMB * 3)
  const embLife = new Float32Array(EMB)
  const embMax = new Float32Array(EMB).fill(1)
  for (let i = 0; i < EMB; i++) embPos[i * 3 + 1] = -100
  const embGeo = new THREE.BufferGeometry()
  embGeo.setAttribute('position', new THREE.BufferAttribute(embPos, 3))
  embGeo.setAttribute('aLife', new THREE.BufferAttribute(embLife, 1))
  const embers = new THREE.Points(
    embGeo,
    new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: { uScale: { value: 1 } },
      vertexShader: /* glsl */ `
        attribute float aLife; varying float vL; uniform float uScale;
        void main() {
          vL = aLife;
          vec4 mv = modelViewMatrix * vec4(position, 1.0);
          // never smaller than 2.5 px, so they don't twinkle on and off
          gl_PointSize = max(2.5, 70.0 * uScale / -mv.z);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vL;
        void main() {
          if (vL <= 0.0) discard;
          float d = length(gl_PointCoord - 0.5);
          float a = smoothstep(0.5, 0.0, d) * vL;
          vec3 c = mix(vec3(1.0, 0.25, 0.02), vec3(1.0, 0.75, 0.35), vL);
          gl_FragColor = vec4(c * a * 1.3, 1.0);
          #include <colorspace_fragment>
        }`,
    }),
  )
  embers.frustumCulled = false
  scene.add(embers)
  let embNext = 0
  const spawnEmber = (x: number) => {
    const i = embNext
    embNext = (embNext + 1) % EMB
    embPos[i * 3] = x + (Math.random() - 0.5) * 0.6
    embPos[i * 3 + 1] = 3 + Math.random() * 3.5
    embPos[i * 3 + 2] = FLAME_Z + (Math.random() - 0.5) * 0.6
    embVel[i * 3] = (Math.random() - 0.5) * 1.2
    embVel[i * 3 + 1] = 1.2 + Math.random() * 1.5
    embVel[i * 3 + 2] = (Math.random() - 0.5) * 1.6
    embMax[i] = 1.6 + Math.random() * 1.8
    embLife[i] = 1
  }
  // warm light the fire throws over the stage and the front rows
  const fireLight = new THREE.PointLight(0xff7a2a, 0, 38, 1.6)
  fireLight.position.set(0, 5, FLAME_Z + 2)
  scene.add(fireLight)
  let lastFlames = -100
  // between shows the cannons still go off on their own every 9-12 s
  let nextIdleFlames = -1
  let idleFlameN = 0
  /** how much fire is burning (0..1), for the orange haze */
  let fireK = 0
  type FlamePattern = 'all' | 'sweepL' | 'sweepR' | 'out' | 'in' | 'alt'
  const FLAME_PATTERNS: FlamePattern[] = ['sweepL', 'out', 'sweepR', 'alt', 'in']
  /** fire the jets in a pattern */
  const fireFlames = (t: number, which: FlamePattern) => {
    if (t - lastFlames < 2) return
    lastFlames = t
    const n = FLAME_X.length
    flames.forEach((f, i) => {
      const fromCentre = Math.abs(i - (n - 1) / 2) - 0.5 // 0 inner … 3 outer
      let d = 0
      if (which === 'all') d = Math.abs(i - (n - 1) / 2) * 0.03
      else if (which === 'sweepL') d = i * 0.09
      else if (which === 'sweepR') d = (n - 1 - i) * 0.09
      else if (which === 'out') d = fromCentre * 0.12
      else if (which === 'in') d = (3 - fromCentre) * 0.12
      else if (which === 'alt') d = (i % 2) * 0.45
      f.at = t + d
    })
  }
  /** rise 0.16 s, hold, die away by 1.6 s */
  const flameEnv = (age: number) =>
    age < 0 || age > 1.6 ? 0 : age < 0.16 ? sstep(0, 0.16, age) : age < 0.9 ? 1 : 1 - sstep(0.9, 1.6, age)
  let lastFlameT = 0
  // dev only: fire a volley from the console, e.g. __three.scene.userData.fire('sweepL')
  if (import.meta.env.DEV) {
    scene.userData.fire = (p: FlamePattern = 'all') => ((lastFlames = -100), fireFlames(lastFlameT, p))
  }
  const updateFlames = (t: number) => {
    const dt = Math.min(0.05, Math.max(0, t - lastFlameT))
    lastFlameT = t
    flameTime.value = t
    let total = 0
    for (const f of flames) {
      const k = flameEnv(t - f.at)
      f.mat.uniforms.uK.value = k
      f.m.visible = k > 0.002
      // stand the flame up facing the camera
      f.m.rotation.y = Math.atan2(camera.position.x - f.m.position.x, camera.position.z - f.m.position.z)
      f.glowS.material.color.setRGB(1, 0.42, 0.1).multiplyScalar(k * 0.75)
      // the haze glow lingers a little after the jet dies
      const ks = flameEnv(t - f.at - 0.3)
      f.smoke.material.color.setRGB(1, 0.32, 0.06).multiplyScalar(ks * 0.4)
      // embers while it burns
      if (k > 0.5) {
        f.emit += dt * 45
        while (f.emit >= 1) {
          spawnEmber(f.m.position.x)
          f.emit -= 1
        }
      }
      total += k
    }
    let live = false
    for (let i = 0; i < EMB; i++) {
      if (embLife[i] <= 0) continue
      live = true
      embLife[i] = Math.max(0, embLife[i] - dt / embMax[i])
      embVel[i * 3 + 1] -= dt * 1.2 // they slow as they cool
      embVel[i * 3] += dt * 0.6 // carried by the breeze
      embPos[i * 3] += embVel[i * 3] * dt
      embPos[i * 3 + 1] += Math.max(0.4, embVel[i * 3 + 1]) * dt
      embPos[i * 3 + 2] += embVel[i * 3 + 2] * dt
    }
    embers.visible = live
    if (live) {
      embGeo.attributes.position.needsUpdate = true
      embGeo.attributes.aLife.needsUpdate = true
    }
    fireK = Math.min(1, total / 4)
    fireLight.intensity = fireK * 70
  }

  /* -------------------------------------------------------------- camera */
  // two legs: up the plaza to the box office window, then on through the gate
  const WIN = v3(1.05, 1.65, BOOTH_Z)
  const approachPath = new THREE.CatmullRomCurve3([v3(-0.2, 1.65, 57), v3(0, 1.65, 50), v3(0.6, 1.65, 45), WIN])
  const walkPath = new THREE.CatmullRomCurve3([WIN, v3(0.6, 1.66, 36.5), v3(0, 1.66, 30), v3(0, 1.66, 22), v3(0, 1.66, 12), v3(0, 1.7, 2.5), v3(0, 1.84, -4.6)])
  // closing drone shot: lifts off from your spot in the crowd, climbs and swings out over
  // the audience, ending high and wide on the whole stage with the sky above it
  const dronePath = new THREE.CatmullRomCurve3([
    v3(0, 1.84, -4.6),
    v3(1.5, 6, -2),
    v3(9, 17, 10),
    v3(4, 30, 30),
    v3(-8, 38, 45),
  ])
  const droneLook = new THREE.Vector3()
  /* home page journey: scroll flies the camera through the show, chapter by chapter.
   * Key 0 is exactly where the drone shot ends, so the intro's last frame is the page's
   * first. [scroll, camera position, look target] */
  const JOURNEY: [number, THREE.Vector3, THREE.Vector3][] = [
    [0, v3(-8, 38, 45), v3(-7, 18, -46)], // the aerial the intro closes on (hero headline)
    [0.12, v3(9, 16, 12), v3(-3, 7, -42)], // diving in over the crowd (statement)
    [0.26, v3(2, 3.4, -8), v3(0, 4.5, -42)], // skimming in over the heads
    [0.39, v3(-2.5, 2.7, -17), v3(0.5, 4.3, -40)], // in the crowd: connections
    [0.55, v3(4.2, 3.5, -31), v3(-0.6, 5.2, -41.5)], // the DJ and the LED rig: experiences
    [0.71, v3(-17, 5.5, -25), v3(3, 6.5, -39)], // side-stage, the flame line: impact
    [0.84, v3(-19, 10, -4), GALLERY_CENTRE.clone()], // up to the flown screens: gallery
    [0.93, v3(18, 13, -5), GALLERY_CENTRE.clone()], // circling them
    [0.96, v3(14, 27, 24), v3(56, 4, -2)], // up over the whole grounds, turning to the HQ
    [0.985, v3(34, 12, 10), v3(63, 5.2, 1)], // diving toward its glass front
    [1, v3(48, 3.4, 2), v3(62, 5, 2)], // the drone lands on the HQ walk's first frame, exactly
  ]
  const jPosCurve = new THREE.CatmullRomCurve3(JOURNEY.map((k) => k[1]), false, 'centripetal')
  const jLookCurve = new THREE.CatmullRomCurve3(JOURNEY.map((k) => k[2]), false, 'centripetal')
  const jPos = new THREE.Vector3()
  const jLook = new THREE.Vector3()
  /** camera pose on the journey for a scroll value (no drift) */
  const journeyPose = (s: number) => {
    let i = 0
    while (i < JOURNEY.length - 2 && s > JOURNEY[i + 1][0]) i++
    const u = clamp01((s - JOURNEY[i][0]) / (JOURNEY[i + 1][0] - JOURNEY[i][0]))
    // ease in and out of each chapter so the camera settles a little on every caption
    const e = lerp(u, u * u * (3 - 2 * u), 0.55)
    const p = (i + e) / (JOURNEY.length - 1)
    jPosCurve.getPoint(p, jPos)
    jLookCurve.getPoint(p, jLook)
  }
  const approachLen = approachPath.getLength()
  const walkLen = walkPath.getLength()
  const camPos = new THREE.Vector3()
  const look = new THREE.Vector3()
  const stageFocus = v3(0, 6.2, -42)
  const boothLook = v3(2.6, 1.42, BOOTH_Z - 0.05)
  /** camera position for an intro value; returns metres walked (drives the stride) */
  const placeCamera = (intro: number, out: THREE.Vector3) => {
    if (intro < BOX_AT) {
      const k = intro / BOX_AT
      // already walking at the start (a brisk pace, not a sprint), easing to a stop at the window
      const u = 1.2 * k + 0.6 * k * k - 0.8 * k * k * k
      approachPath.getPointAt(u, out)
      return u * approachLen
    }
    if (intro < BOX_END) {
      out.copy(WIN)
      return approachLen
    }
    const k = (intro - BOX_END) / (1 - BOX_END)
    const u = k < 0.5 ? 2 * k * k * (1.5 - k) : 1 - 2 * (1 - k) * (1 - k) * (0.5 + k) // smooth start + gentle stop
    walkPath.getPointAt(clamp01(u), out)
    return approachLen + clamp01(u) * walkLen
  }
  // measure the story beats from the path itself, so overlay timing always matches
  const crossing = (z: number) => {
    const p = new THREE.Vector3()
    for (let i = BOX_END; i <= 1; i += 0.0005) {
      placeCamera(i, p)
      if (p.z <= z) return i
    }
    return 1
  }
  const SCAN_AT = crossing(GATE_Z + 4.4)
  const scannerAt = v3(2.2, 1.15, GATE_Z + 1.45)
  const DROP_AT = crossing(1.4)
  Object.assign(venueMeta, { boxAt: BOX_AT, boxEnd: BOX_END, scanAt: SCAN_AT, dropAt: DROP_AT })

  /* --------------------------------------- your pass: ticket + wristband */
  // held in front of the camera (first person), so they live in camera space
  scene.add(camera)
  const ticketTex = canvasTex(1024, 470, (g) => {
    const W = 1024
    const H = 470
    g.fillStyle = '#000'
    g.beginPath()
    g.roundRect(0, 0, W, H, 28)
    g.fill()
    // lime spine + hairline border
    g.fillStyle = '#B9F36A'
    g.fillRect(0, 0, 22, H)
    g.strokeStyle = 'rgba(185,243,106,0.55)'
    g.lineWidth = 3
    g.beginPath()
    g.roundRect(8, 8, W - 16, H - 16, 22)
    g.stroke()
    drawLogo(g, 70, 54, 330)
    g.fillStyle = 'rgba(245,244,239,0.55)'
    g.font = `600 22px ${FONT}`
    g.fillText('PRESENTS AN OPEN-AIR PRODUCTION', 72, 210)
    g.fillStyle = '#B9F36A'
    g.font = `800 92px ${FONT}`
    g.fillText('ALL ACCESS', 66, 318)
    g.fillStyle = 'rgba(245,244,239,0.8)'
    g.font = `600 26px ${FONT}`
    g.fillText('ADMIT ONE   ·   GATE A   ·   NO RE-ENTRY', 72, 380)
    g.fillStyle = 'rgba(245,244,239,0.4)'
    g.font = `500 20px ${FONT}`
    g.fillText('Nº RLM-0001-0427', 72, 425)
    // perforation + stub with barcode
    g.strokeStyle = 'rgba(245,244,239,0.35)'
    g.setLineDash([10, 10])
    g.beginPath()
    g.moveTo(770, 24)
    g.lineTo(770, H - 24)
    g.stroke()
    g.setLineDash([])
    let x = 812
    let s = 7
    while (x < 980) {
      s = (s * 9301 + 49297) % 233280
      const w = 2 + (s % 5)
      g.fillStyle = 'rgba(245,244,239,0.85)'
      g.fillRect(x, 70, w, 250)
      x += w + 3 + ((s >> 3) % 4)
    }
    g.save()
    g.translate(900, 410)
    g.fillStyle = '#B9F36A'
    g.font = `700 24px ${FONT}`
    g.textAlign = 'center'
    g.fillText('RAINLIFE MEDIA', 0, 0)
    g.restore()
  })
  const ticket = new THREE.Mesh(
    new THREE.PlaneGeometry(0.17, 0.078),
    new THREE.MeshBasicMaterial({ map: ticketTex, transparent: true, toneMapped: false, color: new THREE.Color(0.82, 0.82, 0.82), side: THREE.DoubleSide, fog: false }),
  )
  const bandTex = canvasTex(1024, 64, (g) => {
    g.fillStyle = '#B9F36A'
    g.fillRect(0, 0, 1024, 64)
    g.fillStyle = '#0a0a0a'
    g.font = `800 30px ${FONT}`
    g.textBaseline = 'middle'
    let x = 12
    for (let i = 0; i < 4; i++) {
      g.fillText('RAINLIFE MEDIA', x, 33)
      x += g.measureText('RAINLIFE MEDIA').width + 18
      g.fillText('•  ALL ACCESS  •', x, 33)
      x += g.measureText('•  ALL ACCESS  •').width + 18
    }
  })
  bandTex.wrapS = THREE.RepeatWrapping
  const band = new THREE.Group()
  {
    const loop = new THREE.Mesh(
      new THREE.CylinderGeometry(0.034, 0.034, 0.021, 48, 1, true, 0, Math.PI * 2),
      new THREE.MeshBasicMaterial({ map: bandTex, side: THREE.DoubleSide, toneMapped: false, color: new THREE.Color(0.8, 0.8, 0.8), fog: false }),
    )
    // the clasp / tag
    const tag = new THREE.Mesh(new THREE.BoxGeometry(0.018, 0.026, 0.006), new THREE.MeshBasicMaterial({ color: 0x111111, fog: false }))
    tag.position.set(0, 0, 0.036)
    band.add(loop, tag)
  }
  ticket.visible = band.visible = false
  ticket.renderOrder = band.renderOrder = 10
  camera.add(ticket, band)
  const pA = new THREE.Vector3()
  const pB = new THREE.Vector3()
  const qA = new THREE.Quaternion()
  const qB = new THREE.Quaternion()
  /** pose an item in camera space between a start and end pose */
  const pose = (o: THREE.Object3D, k: number, from: number[], to: number[]) => {
    pA.set(from[0], from[1], from[2])
    pB.set(to[0], to[1], to[2])
    qA.setFromEuler(e4.set(from[3], from[4], from[5]))
    qB.setFromEuler(e4.set(to[3], to[4], to[5]))
    o.position.lerpVectors(pA, pB, k)
    o.quaternion.slerpQuaternions(qA, qB, k)
  }

  /* ------------------------------------------------------------ fireworks */
  // one pool of glowing points: rising shells, then bursts of sparks that arc and fade
  const FW = mobile ? 900 : 1800
  const fwPos = new Float32Array(FW * 3)
  const fwVel = new Float32Array(FW * 3)
  const fwCol = new Float32Array(FW * 3)
  const fwBase = new Float32Array(FW * 3)
  const fwLife = new Float32Array(FW)
  const fwMax = new Float32Array(FW)
  const fwShell = new Uint8Array(FW) // 1 = a rising shell that will burst
  let fwNext = 0
  for (let i = 0; i < FW; i++) fwPos[i * 3 + 1] = -100
  const fwGeo = new THREE.BufferGeometry()
  fwGeo.setAttribute('position', new THREE.BufferAttribute(fwPos, 3))
  fwGeo.setAttribute('color', new THREE.BufferAttribute(fwCol, 3))
  const fireworks = new THREE.Points(
    fwGeo,
    new THREE.PointsMaterial({
      size: mobile ? 2.0 : 1.6,
      map: halo,
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      fog: false,
    }),
  )
  fireworks.frustumCulled = false
  fireworks.layers.enable(REFLECT_LAYER)
  scene.add(fireworks)
  const FW_COLORS = [LIME, WHITE, VIOLET, new THREE.Color('#ffd27a')]
  const fwRecent: FireworkLight[] = Array.from({ length: 8 }, () => ({ x: 0, y: 0, z: 0, c: WHITE, t: -99 }))
  let fwRecentNext = 0
  const fwSlot = () => {
    const i = fwNext
    fwNext = (fwNext + 1) % FW
    return i
  }
  const launchShell = () => {
    const i = fwSlot()
    const c = FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)]
    // fired from barges on the lake behind the venue, so the bursts light up the water
    fwPos.set([rnd(-45, 45), 1, rnd(-128, -96)], i * 3)
    fwVel.set([rnd(-2, 2), rnd(26, 34), rnd(-1, 1)], i * 3)
    fwBase.set([c.r * 2.2, c.g * 2.2, c.b * 2.2], i * 3)
    fwLife[i] = fwMax[i] = rnd(1.1, 1.5) // bursts at the top of the climb
    fwShell[i] = 1
  }
  const burstAt = (o: number, c: THREE.Color) => {
    const n = mobile ? 70 : 130
    const speed = rnd(13, 19)
    // remembered for the lake: each burst glows on the water below it for a few seconds
    fwRecent[fwRecentNext] = { x: fwPos[o], y: fwPos[o + 1], z: fwPos[o + 2], c, t: fwClock }
    fwRecentNext = (fwRecentNext + 1) % fwRecent.length
    for (let k = 0; k < n; k++) {
      const i = fwSlot()
      // even-ish sphere of directions
      const u = rnd(-1, 1)
      const a = rnd(0, Math.PI * 2)
      const r = Math.sqrt(1 - u * u)
      const s = speed * rnd(0.85, 1.05)
      fwPos.set([fwPos[o], fwPos[o + 1], fwPos[o + 2]], i * 3)
      fwVel.set([Math.cos(a) * r * s, u * s + 2, Math.sin(a) * r * s], i * 3)
      fwBase.set([c.r * 2.6, c.g * 2.6, c.b * 2.6], i * 3)
      fwLife[i] = fwMax[i] = rnd(1.6, 2.4)
      fwShell[i] = 0
    }
  }
  let fwTimer = 0
  let fwClock = 0
  let fwFinale = false
  let fwLive = true
  const updateFireworks = (dt: number, active: number, spacing = 1) => {
    fwClock += dt
    // a steady volley while the drone is up, and one big finale near the top of the climb
    if (active > 0.12) {
      fwTimer -= dt
      if (fwTimer <= 0) {
        launchShell()
        fwTimer = rnd(0.28, 0.6) * spacing
      }
      if (!fwFinale && active > 0.6) {
        fwFinale = true
        for (let k = 0; k < 6; k++) launchShell()
      }
    } else if (active === 0) fwFinale = false
    if (!fwLive && active <= 0.12) return // nothing in the sky: skip the work and the upload
    fwLive = false
    for (let i = 0; i < FW; i++) {
      if (fwLife[i] <= 0) continue
      fwLive = true
      const o = i * 3
      fwLife[i] -= dt
      if (fwLife[i] <= 0) {
        if (fwShell[i]) {
          const c = FW_COLORS[Math.floor(Math.random() * FW_COLORS.length)]
          burstAt(o, c)
        }
        fwPos[o + 1] = -100
        fwCol[o] = fwCol[o + 1] = fwCol[o + 2] = 0
        continue
      }
      const drag = fwShell[i] ? 1 : Math.exp(-dt * 1.4)
      fwVel[o] *= drag
      fwVel[o + 1] = fwVel[o + 1] * drag - 9.8 * dt * (fwShell[i] ? 1 : 0.55)
      fwVel[o + 2] *= drag
      fwPos[o] += fwVel[o] * dt
      fwPos[o + 1] += fwVel[o + 1] * dt
      fwPos[o + 2] += fwVel[o + 2] * dt
      // sparks fade out smoothly (no twinkle: no flicker); shells glow steadily on the way up
      const f = fwLife[i] / fwMax[i]
      const k = fwShell[i] ? 0.6 : Math.min(1, f * 1.6) ** 1.4
      fwCol[o] = fwBase[o] * k
      fwCol[o + 1] = fwBase[o + 1] * k
      fwCol[o + 2] = fwBase[o + 2] * k
    }
    fwGeo.attributes.position.needsUpdate = true
    fwGeo.attributes.color.needsUpdate = true
  }

  /* ------------------------------------- festival grounds (car park, food...) */
  const grounds = buildGrounds(scene, { mobile, halo, textures })
  // the RAINLIFE MEDIA HQ beside the grounds: the very building the site walks into after
  // "Step inside" (src/three/hq.ts), its glass front facing the show, its lobby lit inside
  const hqGroup = new THREE.Group()
  hqGroup.position.set(62, 0.02, 2)
  hqGroup.rotation.y = -Math.PI / 2 // its front (+z) faces the venue (−x); the rooms run away (+x)
  scene.add(hqGroup)
  const hqP = new THREE.Vector3()
  const hqL = new THREE.Vector3()
  const hqBldg = buildHq(hqGroup, { aniso: 8, mobile, assets: await hqAssetsPromise, rooms: 1, lights: 2 })
  hqBldg.setLights(0.6)
  // (only now: the build merges its parts in the group's own space)
  hqGroup.updateMatrixWorld(true)
  const around = buildSurroundings(scene, { mobile, halo })

  /* ------------------------------------------------------- post (desktop) */
  let composer: EffectComposer | null = null
  let bloom: UnrealBloomPass | null = null
  let fxaa: ShaderPass | null = null
  if (!mobile) {
    composer = new EffectComposer(renderer)
    composer.addPass(new RenderPass(scene, camera))
    // tight, moderate glow: a wide radius / low threshold smears the signs into a white haze
    if (testFlags.bloom) {
      bloom = new UnrealBloomPass(new THREE.Vector2(512, 512), 0.45, 0.22, 1.0)
      composer.addPass(bloom)
    }
    composer.addPass(new OutputPass())
    fxaa = new ShaderPass(FXAAShader)
    composer.addPass(fxaa)
  }

  /* ---------------------------------------------------------- simulation */
  let frameNo = 0
  let actorsWereOn = true
  // adaptive resolution: if frames run slow for a while, render fewer pixels; recover when fast
  let slowFor = 0
  let fastFor = 0
  let lastW = 1280
  let lastH = 720
  let lastIntro = -1
  let lastScroll = 0
  let flash = 0
  let laserAmt = 0
  // drop show state
  const hazeCol = FOG.clone()
  groundMat.uniforms.uFogCol.value = hazeCol // the floor fades into the same lit haze
  let flood = 0
  let introDropT: number | null = null
  let lastDropT = -999
  let lastHits = -1
  let chaseP = 0
  let strobeP = 0
  let hazeFlood = 0
  let lastBurst = -100
  const sectionColor = LIME.clone()
  const tunnelCol = new THREE.Color()
  const tmpC = new THREE.Color()
  const m4 = new THREE.Matrix4()
  const q4 = new THREE.Quaternion()
  const e4 = new THREE.Euler()
  const one = new THREE.Vector3(1, 1, 1)
  const vv = new THREE.Vector3()
  const vs = new THREE.Vector3()
  const UP = new THREE.Vector3(0, 1, 0)
  const zero = new THREE.Vector3(0, 0, 0)

  const burst = (t: number, confettiToo: boolean) => {
    lastBurst = t
    flash = 1
    fireFlames(t, 'all')
    // CO2 jets fire straight up from the stage lip
    for (let i = 0; i < CO2; i++) {
      const jx = JETS[i % JETS.length]
      co2Pos.set([jx + rnd(-0.2, 0.2), 1.9, -36 + rnd(-0.2, 0.2)], i * 3)
      co2Vel.set([rnd(-0.8, 0.8), rnd(9, 15), rnd(-0.4, 1.2)], i * 3)
      co2Life[i] = rnd(1.1, 1.9) + (i / CO2) * 0.25
    }
    if (!confettiToo) return
    // confetti cannons shoot out over the crowd
    for (let i = 0; i < CONF; i++) {
      const side = i % 2 ? 1 : -1
      cPos.set([side * rnd(4, 12), 2.2, -36], i * 3)
      cVel.set([rnd(-3, 3) - side * 1.2, rnd(9, 15), rnd(5, 12)], i * 3)
      cRot.set([rnd(0, 6), rnd(0, 6), rnd(0, 6)], i * 3)
      cLife[i] = rnd(6, 10)
    }
  }

  let lastWalked = 0
  let bodiesWereOn = true
  let walkSpeed = 0
  let stepPh = 0
  const frame = (t: number, dt: number, input: VenueInput, pointer: { x: number; y: number }) => {
    if (import.meta.env.DEV) Object.assign(window, { __three: { frame, scene, camera, renderer } }) // dev-only inspection hook
    const intro = clamp01(input.intro)
    const scroll = clamp01(input.scroll)
    const home = clamp01(input.home ?? 0)
    const droneIn = clamp01(input.drone ?? 0)
    // up in the air: the intro's drone shot, the top of the home journey that continues it,
    // and its close, where the camera rises out over the grounds into the fireworks again
    const air = Math.max(droneIn, home * Math.max(1 - sstep(0.03, 0.24, scroll), sstep(0.93, 0.96, scroll) * (1 - sstep(0.965, 0.995, scroll))))
    const beat = (t * BPM) / 60
    const bf = beat - Math.floor(beat)
    // with the soundtrack on, lights hit on the music's real kicks instead of the 124 BPM clock
    const music = readBeat()
    const pulse = music.active ? 0.35 + 0.65 * music.kick : Math.exp(-bf * 5)
    const section = Math.max(0, Math.floor(beat / 16))

    /* ---- the drop show ----
     * With the soundtrack on it follows the track itself: a violet build for the last
     * ~12 s before 5:46 (beams pull together, everything dims, the blinders strobe faster
     * and faster), then at the drop the blinders flood the haze white and keep hitting on
     * the real kicks, every fourth one harder. Without music the same show runs off the
     * walk-in: the build plays in the tunnel and the drop lands as you step out. */
    let dropT = 999
    if (music.active && music.time > 0) dropT = music.time - SOUNDTRACK.dropAt
    else if (introDropT !== null) dropT = t - introDropT
    const build = music.active
      ? dropT < 0 && dropT > -12 ? sstep(-12, -0.15, dropT) : 0
      : intro < DROP_AT ? sstep(DROP_AT - 0.1, DROP_AT, intro) : 0
    const showOn = dropT >= 0 && dropT < 45
    // a breath of near-darkness right before the drop, so the white-out lands harder
    const blackout = music.active
      ? dropT < 0 ? sstep(-1.4, -0.35, dropT) : 0
      : intro < DROP_AT ? sstep(DROP_AT - 0.02, DROP_AT - 0.004, intro) : 0
    if (music.active && lastDropT < 0 && dropT >= 0 && dropT < 1) {
      burst(t, true)
      flood = 1
    }
    lastDropT = dropT
    // hits: the music's real kicks, or the 124 BPM clock without music
    const hits = music.active ? music.kicks : Math.floor(beat)
    if (hits !== lastHits) {
      if (showOn && dropT > 1.2) flood = Math.max(flood, hits % 4 === 0 ? 0.7 : 0.3)
      // flames every eighth hit: outer, middle, inner pair in turn; a volley every 32
      if (showOn && dropT > 2 && hits % 8 === 0) fireFlames(t, hits % 32 === 0 ? 'all' : FLAME_PATTERNS[(hits / 8) % FLAME_PATTERNS.length])
      lastHits = hits
    }
    // idle ignitions: once the walk-in is over and outside the drop show and its build
    const idleFire = intro >= 0.999 && !showOn && !(dropT > -14 && dropT < 0)
    if (!idleFire) nextIdleFlames = -1
    else if (nextIdleFlames < 0) nextIdleFlames = t + 3
    else if (t >= nextIdleFlames) {
      fireFlames(t, idleFlameN % 3 === 0 ? 'all' : FLAME_PATTERNS[idleFlameN % FLAME_PATTERNS.length])
      idleFlameN++
      nextIdleFlames = t + 9 + Math.random() * 3
    }
    // the first second and a half after the drop is one long white-out
    if (showOn && dropT < 1.6) flood = Math.max(flood, 1 - dropT / 1.6)
    flood = Math.max(0, flood - dt * 2.6)
    // riser: in the last part of the build the blinders swell and pulse faster into the
    // drop. A soft wave, never a hard on/off strobe, and never more than ~2.5 pulses a
    // second (fast hard flashing reads as flicker and is unsafe for photosensitive viewers)
    const riseK = sstep(0.55, 1, build)
    strobeP += dt * lerp(1, 2.5, riseK)
    const riser = riseK > 0 ? riseK * 0.55 * (0.35 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(strobeP * Math.PI * 2), 2)) : 0

    tmpC.copy(build > 0 || showOn ? VIOLET : SECTION_COLORS[section % SECTION_COLORS.length])
    sectionColor.lerp(tmpC, Math.min(1, dt * (build > 0 ? 3 : 1.5)))
    // arena energy: subdued until you step out of the tunnel, held down through the build
    const reveal = sstep(DROP_AT - 0.08, DROP_AT + 0.04, intro)
    const energy =
      lerp(0.3, 1, reveal) * (1 + scroll * 0.25) * (1 + music.level * 0.35) * (1 - 0.55 * build) * (1 - 0.8 * blackout) * (1 + flood * 0.35)

    // blinders and lit haze
    const bl = Math.max(flood, riser)
    blinderMats.forEach((m, g) => {
      // after the white-out the two groups alternate hit to hit
      const k = showOn && dropT > 1.6 && (hits + g) % 2 ? bl * 0.35 : bl
      m.color.setScalar(0.12 + k * 3.2)
      blinderHalos[g].color.setScalar(k * 1.1)
      for (const s of blinderSprites[g]) s.scale.setScalar(1.6 + k * 6)
    })
    hazeCol.copy(FOG).lerp(tmpC.copy(VIOLET).multiplyScalar(0.11), Math.max(build, showOn ? 0.6 : 0))
    // only the drop's white-out floods the whole haze; the kick hits after it stay on the
    // blinders, so the full screen doesn't flash white on every beat
    hazeFlood = Math.max(showOn && dropT < 1.6 ? flood : 0, hazeFlood - dt * 1.2)
    hazeCol.lerp(tmpC.copy(WHITE).multiplyScalar(0.5), hazeFlood * 0.9 + flood * 0.08)
    // up in the drone the sky goes back to night so the fireworks read
    // (fully: the far ground fades into this colour and must meet the sky without a seam)
    // the flames warm the haze orange while they burn (smooth: it follows their envelope)
    hazeCol.lerp(tmpC.setRGB(0.32, 0.08, 0.015), fireK * 0.35)
    hazeCol.lerp(FOG, sstep(0, 0.3, air))
    ;(scene.fog as THREE.FogExp2).color.copy(hazeCol)
    ;(scene.background as THREE.Color).copy(hazeCol)
    // the music only nudges the glow; big swings read as flicker
    if (bloom) bloom.strength = 0.45 + music.kick * 0.08 + music.level * 0.05

    // the drop: once on the way in, again at the second hero caption, CO2 now and then
    if (lastIntro >= 0 && lastIntro < DROP_AT && intro >= DROP_AT) {
      if (!music.active) {
        burst(t, true)
        introDropT = t
      }
    }
    if (lastScroll < 0.66 && scroll >= 0.66) burst(t, true)
    if (intro >= 1 && t - lastBurst > 24) burst(t, false)
    lastIntro = intro
    lastScroll = scroll
    flash = Math.max(0, flash - dt * 1.6)
    renderer.toneMappingExposure = 1 + flash * 0.25 + hazeFlood * 0.12

    /* camera */
    const walked = placeCamera(intro, camPos)
    // standing still at the window and once settled in the crowd
    const atWindow = sstep(BOX_AT - 0.04, BOX_AT, intro) * (1 - sstep(BOX_END, BOX_END + 0.04, intro))
    const walking = (1 - atWindow) * (1 - sstep(0.9, 0.98, intro))
    // head bob: a smooth sway at a real walking cadence, as big as the pace. (It used to
    // follow distance with a sharp |sin| bounce, and at the start's speed that jolted the
    // whole view up and down ~5 times a second: the flicker at the start of the intro.)
    const rawSpeed = dt > 0 ? Math.min(6, Math.abs(walked - lastWalked) / dt) : 0
    lastWalked = walked
    walkSpeed = lerp(walkSpeed, rawSpeed, Math.min(1, dt * 4))
    const pace = testFlags.bob ? Math.min(1, walkSpeed / 1.4) : 0
    stepPh += dt * Math.PI * 2 * (0.85 + 0.12 * Math.min(walkSpeed, 4))
    camPos.y += Math.sin(stepPh * 2) * 0.018 * walking * pace
    camPos.x += Math.sin(stepPh) * 0.02 * walking * pace
    // idle breathing while you wait at the counter
    camPos.y += Math.sin(t * 1.6) * 0.006 * atWindow
    // gaze: up at the banners and gate, level in the tunnel, then the stage
    const z = camPos.z
    const gazeY = lerp(lerp(3.9, 2.0, sstep(27, 19, z)), stageFocus.y, sstep(8, -1, z))
    look.set(0, gazeY, z - 14)
    // turn to the box office window
    const face = sstep(BOX_AT - 0.08, BOX_AT - 0.01, intro) * (1 - sstep(BOX_END - 0.01, BOX_END + 0.06, intro))
    look.lerp(boothLook, face)
    // glance down-right at the scanner as the wristband is checked
    const glance = sstep(SCAN_AT - 0.04, SCAN_AT, intro) * (1 - sstep(SCAN_AT + 0.025, SCAN_AT + 0.065, intro))
    look.lerp(scannerAt, glance * 0.85)
    look.lerp(stageFocus, sstep(5, -3.5, z))
    // desktop hero: frame the stage to the right of the headline
    const settled = sstep(Math.max(DROP_AT, 0.9), 1, intro)
    if (camera.aspect > 1.1) look.x += -7.5 * settled * (1 - scroll * 0.6)
    look.x += pointer.x * 2.4 * settled
    look.y += pointer.y * 1.2 * settled
    const drone = droneIn
    if (drone > 0) {
      const k = drone * drone * (3 - 2 * drone)
      dronePath.getPointAt(k, vv)
      camPos.lerp(vv, sstep(0, 0.12, drone)) // ease off the ground
      // slow drift so the aerial never freezes
      camPos.x += Math.sin(t * 0.25) * 1.2 * k
      // from the stage up to the sky over it, where the fireworks burst
      droneLook.set(lerp(0, -7, k), lerp(stageFocus.y, 18, k), lerp(stageFocus.z, -46, k))
      look.lerp(droneLook, sstep(0, 0.35, drone))
    }
    if (home > 0) {
      journeyPose(scroll)
      // the same slow drift as the drone, fading out as you leave the sky, then a gentle float
      const hi = 1 - sstep(0, 0.2, scroll)
      jPos.x += Math.sin(t * 0.25) * 1.2 * hi
      const settle = 1 - sstep(0.965, 1, scroll) // the dive lands exactly on the HQ's first frame
      jPos.y += Math.sin(t * 0.5) * 0.12 * (1 - hi) * settle
      jLook.x += pointer.x * 1.6 * settle
      jLook.y += pointer.y * 0.8 * settle
      // past the dive, the walk into the HQ's plaza: the HQ walk's own camera path, so its
      // scene can take over mid-step without a cut
      const walkIn = Math.max(0, input.hq ?? 0)
      const onPath = sstep(0.985, 1, scroll) // the dive's end IS the path's first frame
      if (walkIn > 0 && onPath > 0) {
        hqPose(walkIn, hqP, hqL)
        jPos.lerp(hqGroup.localToWorld(hqP), onPath)
        jLook.lerp(hqGroup.localToWorld(hqL), onPath)
      }
      camPos.lerp(jPos, home)
      look.lerp(jLook, home)
    }
    // the site's finale: the HQ walk's flight off the roof, in this world, landing on the
    // frame above (its last key is the drone's end); the drift and sway come back as it lands
    const fin = input.fin ?? 0
    let alive = 1
    if (fin > 0) {
      hqPose(fin, hqP, hqL)
      alive = sstep(K_END - 0.2, K_END, fin)
      const dx = camPos.x - (-8) // the drone's own drift, measured off its resting point
      camPos.copy(hqGroup.localToWorld(hqP))
      camPos.x += dx * alive
      look.copy(hqGroup.localToWorld(hqL))
    }
    ;(scene.fog as THREE.FogExp2).density = FOG_D * (1 - 0.7 * air)
    camera.position.copy(camPos)
    camera.lookAt(look)
    camera.rotateZ(Math.sin(stepPh) * 0.003 * walking * pace + Math.sin(t * 0.4) * 0.025 * air * alive)
    sky.position.copy(camPos)

    /* your pass: handed through the window, held, scanned, put away */
    const hp = clamp01((intro - BOX_AT) / (BOX_END - BOX_AT))
    const sway = (k: THREE.Object3D) => {
      k.position.x += Math.sin(t * 1.3) * 0.003
      k.position.y += Math.sin(t * 1.7) * 0.002 + (0.5 + 0.5 * Math.sin(stepPh * 2)) * 0.005 * walking * pace
    }
    // ticket: slides across the counter toward you, you lift it to read, then pocket it
    ticket.visible = intro > BOX_AT + 0.02 && intro < SCAN_AT && intro < 1
    if (ticket.visible) {
      const k = sstep(0.12, 0.5, hp)
      pose(ticket, k, [0.32, -0.34, -1.25, -1.35, 0.4, 0.1], [-0.035, -0.072, -0.36, -0.26, 0.08, 0.05])
      const away = sstep(BOX_END + 0.02, BOX_END + 0.09, intro)
      ticket.position.y -= away * 0.35
      ticket.rotation.x -= away * 0.6
      sway(ticket)
    }
    // wristband: follows the ticket, then raised to the scanner at the gate
    band.visible = intro > BOX_AT + 0.08 && intro < SCAN_AT + 0.09 && intro < 1
    if (band.visible) {
      const k = sstep(0.45, 0.8, hp)
      pose(band, k, [0.36, -0.36, -1.2, 0.2, 0, 0.2], [0.085, -0.098, -0.37, 0.95, 0.3, -0.35])
      const lift = glance
      band.position.x += lift * 0.03
      band.position.y += lift * 0.06
      band.rotation.x += lift * 0.3
      const done = sstep(SCAN_AT + 0.03, SCAN_AT + 0.08, intro)
      band.position.y -= done * 0.3
      sway(band)
    }

    /* walk-in: guests ahead, wristband scan */
    for (let i = 0; i < G; i++) {
      const g = guests[i]
      const z = camPos.z - g.lead - g.pull * intro
      const gone = z < -7 // they've merged into the crowd
      // stride phase follows distance travelled, so feet don't skate
      const ph = (36 - z) * 2.4 + g.ph
      const bob = Math.abs(Math.cos(ph)) * 0.04
      const x = g.x + Math.sin(ph) * 0.03
      vv.set(x, gone ? -10 : bob, z)
      q4.setFromEuler(e4.set(0, Math.PI + Math.sin(ph) * 0.06, Math.sin(ph) * 0.025))
      vs.setScalar(gone ? 0.0001 : g.s)
      m4.compose(vv, q4, vs)
      guestMesh.setMatrixAt(i, m4)
      const ga = guestActors[i]
      if (ga) {
        ga.obj.visible = !gone && intro < 1
        ga.obj.position.set(g.x, 0, z)
        if (ga.obj.visible) ga.mixer.update(dt)
      }
      const sw = Math.sin(ph)
      // legs (hip at 0.84) and arms (shoulder at 1.44), opposite phase
      const limbs: [number, number, number, number, number][] = [
        [-0.11, 0.84, sw * 0.5, 0.085, 0.4],
        [0.11, 0.84, -sw * 0.5, 0.085, 0.4],
        [-0.3, 1.44, -sw * 0.4, 0.055, 0.28],
        [0.3, 1.44, sw * 0.4, 0.055, 0.28],
      ]
      limbs.forEach(([lx, ly, rot, r, len], k) => {
        vv.set(x + lx * g.s, (gone ? -10 : bob) + ly * g.s, z)
        q4.setFromEuler(e4.set(rot, 0, lx > 0 ? 0.06 : -0.06))
        vs.set(r * g.s, len * g.s, r * g.s)
        if (gone) vs.setScalar(0.0001)
        m4.compose(vv, q4, vs)
        guestLimbs.setMatrixAt(i * 4 + k, m4)
      })
    }
    guestMesh.instanceMatrix.needsUpdate = true
    guestLimbs.instanceMatrix.needsUpdate = true
    const scan = sstep(SCAN_AT - 0.012, SCAN_AT, intro) * (1 - sstep(SCAN_AT + 0.04, SCAN_AT + 0.1, intro))
    // a steady glow while it reads (no fast pulse: gentle on the eyes)
    scannerMat.color.copy(LIME).multiplyScalar(0.5 + scan * 2.2)
    scanLight.intensity = scan * 4

    /* tunnel chase */
    tunnelCol.setRGB(0, 0, 0)
    // the chase runs every two beats, and races faster and faster through the build
    chaseP += dt * (BPM / 120) * (1 + 3 * build)
    for (let i = 0; i < ARCHES; i++) {
      // a pulse of light runs from the entrance toward the stage every two beats
      const ph = (((chaseP - i / ARCHES) % 1) + 1) % 1
      const k = 0.12 + Math.exp(-ph * 5) * 1.1
      tmpC.copy(i > ARCHES - 3 ? WHITE : LIME).lerp(WHITE, build * 0.6).multiplyScalar(k * 1.5)
      for (let j = 0; j < 3; j++) archMesh.setColorAt(i * 3 + j, tmpC)
      tunnelCol.r += tmpC.r / ARCHES
      tunnelCol.g += tmpC.g / ARCHES
      tunnelCol.b += tmpC.b / ARCHES
    }
    archMesh.instanceColor!.needsUpdate = true
    groundMat.uniforms.uTunnel.value.copy(tunnelCol)

    /* LED wall */
    // the screens breathe with the beat; a kick-shaped jump read as flicker on the bright loops
    const wallE = energy * (0.9 + 0.1 * (0.5 + 0.5 * Math.cos(bf * Math.PI * 2)))
    for (const mat of [wallMat, sideMat]) {
      const u = mat.uniforms
      u.uTime.value = t
      u.uBeat.value = beat
      u.uFlash.value = Math.max(flash, flood * 0.5)
      u.uE.value = wallE
      u.uA.value.copy(sectionColor)
    }
    // the supplied video fades in once it is actually playing
    const vEl = ledVideo.el
    const vReady = !!vEl && vEl.readyState >= 2 && !vEl.paused
    ledVideo.on = Math.min(1, Math.max(0, ledVideo.on + (vReady ? dt : -dt) * 0.8))
    if (vEl && vEl.paused && vEl.readyState >= 2 && !document.hidden) void vEl.play().catch(() => {})
    for (const mat of [wallMat, sideMat]) {
      const u = mat.uniforms
      u.uVideoOn.value = ledVideo.on * ledVideo.on * (3 - 2 * ledVideo.on)
      if (ledVideo.tex && u.uVideo.value !== ledVideo.tex) {
        u.uVideo.value = ledVideo.tex
        if (vEl!.videoWidth) u.uVideoAspect.value = vEl!.videoWidth / vEl!.videoHeight
      }
    }
    wallMat.uniforms.uLogo.value = sstep(DROP_AT - 0.05, DROP_AT + 0.02, intro) * (1 - sstep(0.985, 1, intro))
    groundMat.uniforms.uWall.value.copy(sectionColor).multiplyScalar(wallE * (0.6 + 0.4 * pulse) + flash * 0.4)
    // from the air the whole view faces the stage, so its sky glow would wash the horizon
    skyMat.uniforms.uGlow.value.copy(sectionColor).multiplyScalar(0.12 * energy * (1 - 0.85 * air))
    // the sky clears up in the air and hazes over in the build and the white-out
    skyGlow.copy(sectionColor).multiplyScalar(0.1 * energy)
    gallery.update(t, scroll, home)
    skyFx.update(t, dt, camPos, skyGlow, clamp01(1 - 0.9 * hazeFlood - 0.4 * build))
    washA.color.copy(sectionColor)
    washA.intensity = 60 * energy * (0.7 + 0.3 * pulse)
    washB.color.copy(VIOLET).lerp(WHITE, flood)
    washB.intensity = 50 * energy + 260 * flood

    /* moving heads */
    const pattern = showOn ? hits % 3 : section % 3
    let pool = 0
    for (const h of heads) {
      const n = h.i
      if (h.kind === 'truss') {
        const f = n / (TRUSS_N - 1) - 0.5
        let pan = 0
        let tilt = 0.6
        if (pattern === 0) {
          pan = f * 1.3 * Math.sin((beat * Math.PI) / 8)
          tilt = 0.55 + 0.25 * Math.sin((beat * Math.PI) / 4 + n * 0.3)
        } else if (pattern === 1) {
          pan = Math.sin((beat * Math.PI) / 4 + n * 0.55) * 0.5
          tilt = 0.75 + 0.3 * Math.cos((beat * Math.PI) / 4 + n * 0.55)
        } else {
          pan = (n % 2 ? 1 : -1) * 0.65 * Math.sin((beat * Math.PI) / 8)
          tilt = 0.45 + 0.15 * Math.sin(beat * Math.PI)
        }
        h.aim.set(Math.sin(pan) * Math.sin(tilt), -Math.cos(tilt), Math.cos(pan) * Math.sin(tilt))
      } else if (h.kind === 'arrive') {
        // cross to the far side of the path, sweeping slowly along it
        const side = h.pos.x > 0 ? -1 : 1
        const sw = Math.sin(t * 0.55 + n * 1.3)
        if (n < 2) h.aim.set(side * (0.62 + 0.12 * Math.sin(t * 0.8 + n)), -1, 0.32 * sw).normalize()
        else h.aim.set(side * (0.25 + 0.06 * Math.sin(t * 0.8 + n)), -1, 0.5 + 0.2 * sw).normalize()
      } else if (h.kind === 'floor') {
        const sw = Math.sin((beat * Math.PI) / 8 + n * 0.9)
        h.aim.set(sw * 0.55, 1, 0.25 + 0.2 * Math.cos((beat * Math.PI) / 4 + n)).normalize()
      } else {
        h.aim.set(Math.sin(t * 0.17 + n * 1.7) * 0.45, 1, -0.15 + Math.cos(t * 0.13 + n) * 0.25).normalize()
      }
      // build: every beam pulls in to one point over the stage
      if (build > 0 && h.kind !== 'sky' && h.kind !== 'arrive') h.aim.lerp(vv.set(-h.pos.x * 0.04, h.kind === 'floor' ? 1 : -1, 0.2).normalize(), build).normalize()
      h.dir.lerp(h.aim, Math.min(1, dt * (showOn ? 9 : 5))).normalize()
      h.beam.quaternion.setFromUnitVectors(DOWN, h.dir)
      let len = h.kind === 'sky' ? 220 : 46
      if (h.dir.y < -0.05) len = Math.min(len, h.pos.y / -h.dir.y)
      const rad = h.radius * len
      h.beam.scale.set(rad, len, rad)

      // pattern 2 is a chase: alternate fixtures swell up and down with the beat (a smooth
      // wave rather than a hard blink, which read as flicker)
      const chasing = pattern === 2 && h.kind === 'truss'
      const chaseOn = chasing ? 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.cos((beat + n) * Math.PI), 2) : 1
      const intensity =
        h.kind === 'arrive' ? 0.85 + 0.15 * Math.sin(t * 1.3 + n) : h.kind === 'sky' ? lerp(1.3, 0.55, reveal) : energy * (0.55 + 0.45 * pulse) * chaseOn + flash * 0.3
      const color = h.kind === 'arrive' ? (n % 2 ? WHITE : LIME) : h.kind === 'sky' || n % 2 ? WHITE : sectionColor
      h.mat.uniforms.uColor.value.copy(color)
      h.mat.uniforms.uI.value = intensity
      ;(h.halo.material as THREE.SpriteMaterial).color.copy(color).multiplyScalar(1.3 * intensity)
      h.halo.scale.setScalar(h.kind === 'sky' ? 0 : h.kind === 'arrive' ? 0.45 + intensity * 0.2 : (h.kind === 'floor' ? 0.6 : 0.9) + intensity * 0.5)

      if ((h.kind === 'truss' || h.kind === 'arrive') && h.beam.visible && pool < POOLS && h.dir.y < -0.05) {
        const tt = h.pos.y / -h.dir.y
        groundMat.uniforms.uPools.value[pool].set(h.pos.x + h.dir.x * tt, 0, h.pos.z + h.dir.z * tt, intensity)
        groundMat.uniforms.uPoolCol.value[pool].copy(color)
        pool++
      }
    }
    for (; pool < POOLS; pool++) groundMat.uniforms.uPools.value[pool].w = 0

    /* lasers: on after the drop, then alternating sections */
    const laserTarget = reveal * (1 - build) * (showOn || Math.floor(beat / 32) % 2 === 0 || t - lastBurst < 8 ? 1 : 0)
    laserAmt = lerp(laserAmt, laserTarget, Math.min(1, dt * 3))
    // never before the drop: in the walk-in they wait for it (the music's own drop, or the
    // step out of the tunnel without music); later, with the music on, they rest through
    // the half minute building up to the track's drop each time round
    const preDrop = intro < 1 ? (music.active ? dropT < 0 : intro < DROP_AT) : music.active && dropT < 0 && dropT > -30
    if (preDrop) laserAmt = 0
    const spread = 0.9 + 0.5 * Math.sin((beat * Math.PI) / 16)
    LASER_SRC.forEach((src, s) => {
      for (let j = 0; j < PER_SRC; j++) {
        const idx = s * PER_SRC + j
        const yaw = (j / (PER_SRC - 1) - 0.5) * spread + Math.sin((beat * Math.PI) / 8 + s) * 0.35
        // the low lasers always aim up and over the crowd: aimed into it, heads chopped each
        // beam into dashes that blinked as everyone bounced
        const pitch = s === 2 ? -0.1 - 0.06 * Math.sin((beat * Math.PI) / 4) : 0.17 + 0.1 * Math.sin((beat * Math.PI) / 4 + s * 1.3)
        vv.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
        q4.setFromUnitVectors(UP, vv)
        const on = laserAmt > 0.02 ? 1 : 0
        // long enough to fly over the crowd, short enough to stop before the gate; a beam
        // that meets one of the gallery's flown screens ends on its face instead of passing through
        vs.set(on, on ? gallery.blockAt(src, vv, 52) : 0, on)
        m4.compose(src, q4, vs)
        lasers.setMatrixAt(idx, m4)
        tmpC.copy(s === 2 ? WHITE : LIME).multiplyScalar(laserAmt * (0.9 + 0.8 * pulse) * 1.6)
        lasers.setColorAt(idx, tmpC)
      }
    })
    lasers.instanceMatrix.needsUpdate = true
    lasers.instanceColor!.needsUpdate = true

    /* staff models: only animated while you can see them */
    const onPlaza = camPos.z > 14 && intro < 1
    for (const s of staffActors) if (onPlaza) s.mixer.update(dt)
    // she reaches across the counter while your ticket and band are handed over; he waves you
    // on once you have them
    const handing = intro > BOX_AT + 0.01 && intro < BOX_AT + (BOX_END - BOX_AT) * 0.75
    const sendOff = intro > BOX_AT + (BOX_END - BOX_AT) * 0.6 && intro < BOX_END + 0.04
    if (crewFActor && onPlaza) {
      play(crewFActor, handing ? 'Interact' : 'Idle', { fade: 0.35 })
      crewFActor.mixer.update(dt)
    }
    if (crewActor && onPlaza) {
      play(crewActor, sendOff ? 'Wave' : 'Idle', { fade: 0.4 })
      crewActor.mixer.update(dt)
    }
    // the DJ works the decks, and throws a fist up while the flames fire
    if (djActor && (camPos.z < 24 || air > 0)) {
      const hype = t - lastFlames < 2.4 && t - lastFlames >= 0
      play(djActor, hype ? 'Wave' : 'Interact', { fade: 0.4 })
      djActor.mixer.update(dt)
    }
    updateFlames(t)

    /* crowd */
    const inArena = camPos.z < 12
    // from the street the crowd is a far glimpse through the tunnel: plain silhouettes
    // stand in for the animated people there (they cost a draw call per body part)
    const actorsOn = camPos.z < 24
    if (actorsOn !== actorsWereOn) {
      actorsWereOn = actorsOn
      for (const ca of crowdActors) ca.obj.visible = actorsOn
    }
    // the modelled bodies inside the venue and from the drone; from the street, where the
    // crowd is a dark glimpse through the tunnel, the light silhouettes do
    const bodiesOn = !!bodyMeshes && (actorsOn || air > 0)
    if (bodyMeshes && bodiesOn !== bodiesWereOn) {
      bodiesWereOn = bodiesOn
      for (const bm of bodyMeshes) bm.visible = bodiesOn
      crowd.visible = arms.visible = !bodiesOn
    }
    frameNo++
    let a = 0
    let ph = 0
    const hype = lerp(0.35, 1, reveal) + flash * 0.6
    for (let i = 0; i < N; i++) {
      const p = people[i]
      const bounce = Math.pow(Math.abs(Math.sin(beat * Math.PI + p.ph * 0.15)), 3) * p.jump * hype
      if (bodyMeshes && bodiesOn) {
        const bm = bodyMeshes[p.v]
        if (p.actor && actorsOn) {
          p.actor.obj.position.y = bounce * 0.6
          if (inArena && (i + frameNo) % 2 === 0) p.actor.mixer.update(dt * 2)
          bm.setMatrixAt(p.slot, m4.compose(zero, q4.identity(), zero))
          continue
        }
        e4.set(0, p.ry, 0)
        q4.setFromEuler(e4)
        vv.set(p.x, bounce, p.z)
        vs.set(p.s, p.s, p.s)
        m4.compose(vv, q4, vs)
        bm.setMatrixAt(p.slot, m4)
        if (p.phone) {
          vv.copy(bodyHands[p.v]).applyMatrix4(m4)
          phones.setMatrixAt(ph++, m4.compose(vv, q4.identity(), one))
        }
        continue
      }
      if (p.actor && actorsOn) {
        // a modelled person: animation from the clip, plus the same bounce on the beat
        p.actor.obj.position.y = bounce * 0.6
        if (inArena && (i + frameNo) % 2 === 0) p.actor.mixer.update(dt * 2)
        crowd.setMatrixAt(i, m4.compose(zero, q4.identity(), zero))
        for (let k = 0; k < p.arms; k++) arms.setMatrixAt(a++, m4)
        continue
      }
      vv.set(p.x, bounce, p.z)
      vs.set(p.s, p.s, p.s)
      m4.compose(vv, q4.identity(), vs)
      crowd.setMatrixAt(i, m4)
      for (let k = 0; k < p.arms; k++) {
        const side = k === 0 ? 1 : -1
        const sway = 0.12 + 0.36 * (0.5 + 0.5 * Math.sin(beat * Math.PI * 0.5 + p.ph))
        e4.set(0, 0, -side * sway) // arm leans outward from the shoulder, waving to the beat
        q4.setFromEuler(e4)
        vv.set(p.x + side * 0.2 * p.s, 1.15 * p.s + bounce, p.z)
        m4.compose(vv, q4, vs)
        arms.setMatrixAt(a++, m4)
        if (k === 0 && p.phone) {
          vv.set(p.x + side * 0.2 * p.s - Math.sin(e4.z) * 0.6, 1.15 * p.s + bounce + Math.cos(e4.z) * 0.6, p.z)
          m4.compose(vv, q4.identity(), one)
          phones.setMatrixAt(ph++, m4)
        }
      }
    }
    for (; ph < phones.count; ph++) phones.setMatrixAt(ph, m4.compose(zero, q4.identity(), zero))
    crowd.instanceMatrix.needsUpdate = true
    if (bodyMeshes && bodiesOn) for (const bm of bodyMeshes) bm.instanceMatrix.needsUpdate = true
    arms.instanceMatrix.needsUpdate = true
    phones.instanceMatrix.needsUpdate = true

    /* confetti */
    for (let i = 0; i < CONF; i++) {
      if (cLife[i] <= 0) {
        m4.compose(zero, q4.identity(), zero)
        confetti.setMatrixAt(i, m4)
        continue
      }
      cLife[i] -= dt
      const o = i * 3
      cVel[o + 1] -= 9.8 * 0.55 * dt
      cVel[o] *= 1 - 1.6 * dt
      cVel[o + 1] = Math.max(cVel[o + 1], -1.4 - (i % 5) * 0.12) // flutter terminal velocity
      cVel[o + 2] *= 1 - 1.2 * dt
      cPos[o] += (cVel[o] + Math.sin(t * 3 + i) * 0.6) * dt
      cPos[o + 1] += cVel[o + 1] * dt
      cPos[o + 2] += cVel[o + 2] * dt
      if (cPos[o + 1] < 0.02) {
        cPos[o + 1] = 0.02
        cLife[i] = Math.min(cLife[i], 1.2)
      }
      cRot[o] += dt * 4
      cRot[o + 1] += dt * 3
      e4.set(cRot[o], cRot[o + 1], cRot[o + 2])
      q4.setFromEuler(e4)
      vv.set(cPos[o], cPos[o + 1], cPos[o + 2])
      m4.compose(vv, q4, one)
      confetti.setMatrixAt(i, m4)
    }
    confetti.instanceMatrix.needsUpdate = true

    /* CO2 */
    for (let i = 0; i < CO2; i++) {
      const o = i * 3
      if (co2Life[i] <= 0) {
        co2Col[o] = co2Col[o + 1] = co2Col[o + 2] = 0
        continue
      }
      co2Life[i] -= dt
      co2Vel[o + 1] *= 1 - 1.8 * dt
      co2Vel[o] += rnd(-1, 1) * dt * 4
      co2Pos[o] += co2Vel[o] * dt
      co2Pos[o + 1] += co2Vel[o + 1] * dt
      co2Pos[o + 2] += co2Vel[o + 2] * dt
      const fade = Math.min(1, co2Life[i] * 0.9) * 0.055
      co2Col[o] = co2Col[o + 1] = co2Col[o + 2] = fade
    }
    co2Geo.attributes.position.needsUpdate = true
    co2Geo.attributes.color.needsUpdate = true
    // after the drone shot the volley over the page's opening aerial is sparser
    updateFireworks(dt, air, droneIn > 0 ? 1 : 2.4)
    grounds.update(t, dt, air, fwRecent, fwClock)
    hqBldg.update(t, dt)
    if (testFlags.extras) updateArrival(t, dt)

    // resize BEFORE drawing: resizing a canvas clears it, and doing that after the
    // render showed a black frame on screen (the flicker)
    if (pendingDpr !== dpr || sizeDirty) {
      dpr = pendingDpr
      sizeDirty = false
      applySize()
    }
    // world size of one screen pixel at 1 m away (for the lasers' minimum width)
    laserPx.value = (2 * Math.tan((camera.fov * Math.PI) / 360)) / Math.max(1, lastH * dpr)
    // three updates the matrices of hidden objects too: a hidden person's whole skeleton was
    // recomputed every frame (over 90% of the bones on the home page). Skip them until seen.
    for (const o of actorRoots) {
      let on = o.visible
      for (let p = o.parent; on && p; p = p.parent) on = p.visible
      o.userData.offstage = !on
    }
    if (composer) composer.render(dt)
    else renderer.render(scene, camera)

    // dt is clamped at 0.05 upstream; ~>22 ms means we are missing 60 fps
    if (dt > 0.022) {
      slowFor += dt
      fastFor = 0
    } else if (dt < 0.0175) {
      fastFor += dt
      slowFor = 0
    }
    // hysteresis: step down after 2 s of slow frames, back up only after 10 s of fast ones,
    // and stop stepping up once it has had to step down twice (no resolution see-saw)
    // a resolution change is a visible jump in sharpness: during the walk-in only step down
    // when frames have been slow for a good while, and never step back up until it's over
    const walkingIn = intro > 0 && intro < 1
    if (!testFlags.autores) {
      slowFor = fastFor = 0
    } else if (slowFor > (walkingIn ? 3.5 : 2) && dpr > MIN_DPR) {
      pendingDpr = Math.max(MIN_DPR, +(dpr - 0.15).toFixed(2))
      slowFor = 0
      drops++
    } else if (!walkingIn && fastFor > 10 && dpr < MAX_DPR && drops < 2) {
      pendingDpr = Math.min(MAX_DPR, +(dpr + 0.1).toFixed(2))
      fastFor = 0
    }
  }

  const applySize = () => {
    renderer.setPixelRatio(dpr)
    renderer.setSize(lastW, lastH, false)
    if (composer) {
      composer.setPixelRatio(dpr)
      composer.setSize(lastW, lastH)
    }
    if (fxaa) fxaa.material.uniforms['resolution'].value.set(1 / (lastW * dpr), 1 / (lastH * dpr))
  }

  // only record the new size: it is applied inside frame(), right before drawing, so a
  // resize between two frames never leaves a cleared (black) canvas on screen
  let sizeDirty = false
  const resize = (w: number, h: number) => {
    lastW = w
    lastH = h
    sizeDirty = true
    camera.aspect = w / h
    camera.fov = camera.aspect < 0.8 ? 68 : camera.aspect < 1.2 ? 60 : 52
    camera.updateProjectionMatrix()
  }

  const dispose = () => {
    scene.traverse((o) => {
      const mesh = o as THREE.Mesh
      mesh.geometry?.dispose()
      const mat = mesh.material as THREE.Material | THREE.Material[] | undefined
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
      else mat?.dispose()
    })
    textures.forEach((t) => t.dispose())
    grounds.dispose()
    hqBldg.dispose()
    around.dispose()
    skyFx.dispose()
    gallery.dispose()
    if (ledVideo.el) {
      ledVideo.el.pause()
      ledVideo.el.removeAttribute('src')
      ledVideo.el.load()
    }
    ledVideo.tex?.dispose()
    blankTex.dispose()
    composer?.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
  }

  // batch the static boxes: one instanced draw per look instead of one draw per box
  // (glow() makes a fresh material each call, so identical-looking ones are grouped too)
  {
    blinderMats.forEach((m) => (m.userData.live = true))
    const groups = new Map<string, THREE.Mesh[]>()
    for (const o of scene.children) {
      const m = o as THREE.Mesh
      const mat = m.material as THREE.Material
      if (!m.userData.batch || mat.userData.live) continue
      const b = mat as THREE.MeshBasicMaterial
      const key =
        b.isMeshBasicMaterial && !b.map
          ? `b|${b.color.r.toFixed(4)}|${b.color.g.toFixed(4)}|${b.color.b.toFixed(4)}|${b.toneMapped}|${b.transparent}|${b.side}`
          : mat.uuid
      const list = groups.get(key)
      if (list) list.push(m)
      else groups.set(key, [m])
    }
    const unit = new THREE.BoxGeometry(1, 1, 1)
    const bm = new THREE.Matrix4()
    const bs = new THREE.Matrix4()
    for (const list of groups.values()) {
      if (list.length < 2) continue
      const mat = list[0].material as THREE.Material
      const inst = new THREE.InstancedMesh(unit, mat, list.length)
      list.forEach((m, i) => {
        m.updateMatrix()
        const p = (m.geometry as THREE.BoxGeometry).parameters
        inst.setMatrixAt(i, bm.copy(m.matrix).multiply(bs.makeScale(p.width, p.height, p.depth)))
        scene.remove(m)
        m.geometry.dispose()
        if (m.material !== mat) (m.material as THREE.Material).dispose()
      })
      inst.computeBoundingSphere()
      scene.add(inst)
    }
  }

  // test switches (see lib/testflags.ts): hide a suspect entirely
  if (!testFlags.extras) {
    for (const o of [sparks, pixels, latMesh, ...screens, ...sparkGlows, ...tubes]) o.visible = false
    for (const h of heads) if (h.kind === 'arrive') h.beam.visible = h.halo.visible = false
  }
  if (!testFlags.lights) {
    lasers.visible = false
    for (const h of heads) h.beam.visible = h.halo.visible = false
  }

  // compile every shader up front so the walk-in never hitches on first sight of the stage
  resize(canvas.clientWidth || 1280, canvas.clientHeight || 720)
  venueLoad.p = Math.max(venueLoad.p, 0.85)
  // compiled off the main thread where the browser can (parallel shader compile), so the
  // entry screen keeps animating while the GPU programs build
  // including what starts hidden (the ticket, the wristband, the crowd variants...): a
  // program first built mid-walk froze it for a quarter of a second
  const hidden: THREE.Object3D[] = []
  // (never a light: the light count is part of every program, so a different count here
  // would only build programs the show never uses)
  scene.traverse((o) => {
    let lit = false
    if (!o.visible) o.traverse((c) => (lit ||= !!(c as THREE.Light).isLight))
    if (!o.visible && !lit) {
      hidden.push(o)
      o.visible = true
    }
  })
  // the show is drawn into the bloom composer's buffer, not the canvas, and that is part of
  // every program's key: build them for the target they will actually be drawn into
  const warmTarget = composer ? composer.readBuffer : null
  renderer.setRenderTarget(warmTarget)
  await renderer.compileAsync(scene, camera)
  renderer.setRenderTarget(warmTarget)
  // and upload every texture now rather than on first sight
  const seenTex = new Set<THREE.Texture>()
  scene.traverse((o) => {
    const mat = (o as THREE.Mesh).material
    if (!mat) return
    for (const m of Array.isArray(mat) ? mat : [mat])
      for (const v of Object.values(m))
        if (v instanceof THREE.Texture && !seenTex.has(v)) {
          seenTex.add(v)
          renderer.initTexture(v)
        }
  })
  // draw everything once, nothing culled, so every buffer is on the GPU before the walk
  const culled: THREE.Object3D[] = []
  scene.traverse((o) => {
    if (o.frustumCulled) {
      culled.push(o)
      o.frustumCulled = false
    }
  })
  camera.position.set(0, 1.8, 0)
  camera.lookAt(0, 3, -30)
  renderer.render(scene, camera)
  for (const o of culled) o.frustumCulled = true
  for (const o of hidden) o.visible = false
  renderer.setRenderTarget(null)
  venueLoad.p = Math.max(venueLoad.p, 0.95)
  // and draw the arena once while still behind the loading cover (camera at the crowd,
  // facing the stage), so the crowd's buffers are on the GPU before the walk reaches them
  // instead of hitching the moment it switches on in the tunnel
  camera.position.set(0, 1.8, 0)
  camera.lookAt(0, 3, -30)
  // through the composer, so the bloom and output passes are built here too
  if (composer) composer.render(1 / 60)
  else renderer.render(scene, camera)

  return { canvas, frame, resize, dispose }
}
