/**
 * The RAINLIFE MEDIA office: a long, glass-fronted building on the open ground to the
 * right of the venue, lit from inside at night. From the home page's "Step inside" on,
 * the camera flies over to it, in through the glass, and on room by room as you scroll:
 *
 *   lobby (About) → studio (Expertise) → screening room (Work) → IP hall (IPs)
 *   → events room (Events) → workshop (Approach) → up to the roof terrace (Contact),
 *   which looks back across the grounds at the show.
 *
 * A stylised concept of the office, not a copy of a real floor plan. Every word on its
 * walls comes from the site's own content (lib/site.ts); the logo is the original file.
 *
 * Built cheaply like the grounds: boxes with their lighting baked into vertex colours,
 * merged into a few draws; glowing parts are separate (they feed the bloom); text and
 * screens are canvas textures.
 *
 * World layout (metres, as venue.ts): glass front at x = 62 facing the venue, back wall
 * at x = 78, rooms in a row from the north end (z = 9) to the south end (z = -44).
 */
import * as THREE from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { APPROACH, EVENTS, IPS, SERVICES, WORK_CATEGORIES } from '../lib/site'

type DrawLogo = (g: CanvasRenderingContext2D, x: number, y: number, w: number) => void
type Opts = { drawLogo: DrawLogo; font: string; textures: THREE.Texture[]; mobile: boolean }

const X0 = 62
const X1 = 78
const ZN = 9
const ROOM = 8.8
const ROOMS = 6
const ZS = ZN - ROOM * ROOMS
const H = 4.6
const LIME = '#B9F36A'
const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z)
const zTop = (k: number) => ZN - k * ROOM
const zMid = (k: number) => zTop(k) - ROOM / 2

/** office camera keys: [office value, position, look target]. Key 0 is filled in by the venue. */
export type OfficeKey = [number, THREE.Vector3, THREE.Vector3]

export function officeKeys(start: { pos: THREE.Vector3; look: THREE.Vector3 }): OfficeKey[] {
  const keys: OfficeKey[] = [
    [0, start.pos.clone(), start.look.clone()],
    [0.55, v3(44, 10, 26), v3(70, 3, 2)], // across the grounds toward the glowing glass
    [0.88, v3(58.5, 2.3, 7.4), v3(70, 2.1, 3)], // at the entrance
  ]
  for (let k = 0; k < ROOMS; k++) {
    const t = zTop(k)
    const b = t - ROOM
    keys.push([1 + k, v3(63.3, 1.72, t - 1.4), v3(77.5, 2.15, t - 5.4)])
    keys.push([1 + k + 0.6, v3(64.4, 1.72, b + 2.6), v3(77.5, 2.15, t - 3.6)])
    if (k < ROOMS - 1) keys.push([1 + k + 0.84, v3(63.7, 1.72, b - 0.2), v3(71, 1.95, b - 4.6)])
  }
  // up the stairs at the south end to the roof, then out over the grounds to the show
  keys.push([6.84, v3(69, 2.4, ZS + 1.6), v3(74, 6, ZS + 2.2)])
  keys.push([7, v3(73.5, 6.5, ZS + 8), v3(0, 7, -38)])
  keys.push([7.6, v3(70.5, 6.9, ZS + 20), v3(0, 9, -40)])
  return keys
}

/* ------------------------------------------------------------- helpers */
const FACE_K = [0.72, 0.62, 1.0, 0.3, 0.84, 0.55] // +x, -x, +y, -y, +z, -z (baked light)

function bakedBox(w: number, h: number, d: number, c: THREE.Color) {
  const g = new THREE.BoxGeometry(w, h, d).toNonIndexed()
  const n = g.attributes.normal
  const col = new Float32Array(n.count * 3)
  for (let i = 0; i < n.count; i++) {
    const nx = n.getX(i)
    const ny = n.getY(i)
    const nz = n.getZ(i)
    const f = nx > 0.5 ? 0 : nx < -0.5 ? 1 : ny > 0.5 ? 2 : ny < -0.5 ? 3 : nz > 0.5 ? 4 : 5
    const k = FACE_K[f]
    col[i * 3] = c.r * k
    col[i * 3 + 1] = c.g * k
    col[i * 3 + 2] = c.b * k
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3))
  g.deleteAttribute('uv')
  return g
}

export function buildOffice(scene: THREE.Scene, { drawLogo, font, textures, mobile }: Opts) {
  const root = new THREE.Group()
  scene.add(root)
  const solid: THREE.BufferGeometry[] = []
  const glow: THREE.BufferGeometry[] = []
  const m4 = new THREE.Matrix4()
  const q = new THREE.Quaternion()
  const up = new THREE.Vector3(0, 1, 0)
  const put = (list: THREE.BufferGeometry[], g: THREE.BufferGeometry, x: number, y: number, z: number, ry = 0) => {
    q.setFromAxisAngle(up, ry)
    m4.compose(v3(x, y, z), q, v3(1, 1, 1))
    g.applyMatrix4(m4)
    list.push(g)
  }
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.Color, ry = 0) =>
    put(solid, bakedBox(w, h, d, c), x, y, z, ry)
  /** a glowing (unlit, bloom-feeding) box */
  const lamp = (w: number, h: number, d: number, x: number, y: number, z: number, c: THREE.Color, ry = 0) => {
    const g = new THREE.BoxGeometry(w, h, d).toNonIndexed()
    g.deleteAttribute('uv')
    const n = g.attributes.position.count
    const col = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3)
    g.setAttribute('color', new THREE.BufferAttribute(col, 3))
    put(glow, g, x, y, z, ry)
  }
  const C = (hex: string, k = 1) => new THREE.Color(hex).multiplyScalar(k)
  const lime = (k: number) => C(LIME, k)
  const warm = (k: number) => C('#ffd29a', k)

  const tex = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void) => {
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
  const panels: THREE.Mesh[] = []
  /** a printed / screen surface facing -x (the back wall), +x or along z */
  const panel = (t: THREE.Texture, w: number, h: number, x: number, y: number, z: number, ry = -Math.PI / 2, k = 0.9) => {
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: t, toneMapped: false, color: new THREE.Color(k, k, k), transparent: true }),
    )
    m.position.set(x, y, z)
    m.rotation.y = ry
    root.add(m)
    panels.push(m)
    return m
  }
  /** a wall sign: big white type with a lime kicker */
  const sign = (kicker: string, title: string, w = 1024, h = 256) =>
    tex(w, h, (g) => {
      g.clearRect(0, 0, w, h)
      g.fillStyle = LIME
      g.font = `700 ${Math.round(h * 0.16)}px ${font}`
      g.fillText(kicker.toUpperCase(), 8, h * 0.28)
      g.fillStyle = '#f5f4ef'
      g.font = `800 ${Math.round(h * 0.42)}px ${font}`
      g.fillText(title, 4, h * 0.82)
    })

  /* --------------------------------------------------------- the shell */
  const FLOOR = C('#2a2b30')
  const WALL = C('#3a3b42')
  const DARK = C('#151519')
  const WOOD = C('#6b5440')
  const FABRIC = C('#2c3a26')
  const L = ZN - ZS
  const zc = (ZN + ZS) / 2
  box(X1 - X0 + 0.6, 0.2, L + 0.6, (X0 + X1) / 2, -0.1, zc, FLOOR) // floor slab
  box(X1 - X0 + 1.4, 0.45, L + 1.4, (X0 + X1) / 2, H + 0.22, zc, DARK) // roof slab
  box(0.3, H, L, X1, H / 2, zc, WALL) // back wall
  box(X1 - X0, H, 0.3, (X0 + X1) / 2, H / 2, ZN, WALL) // north wall
  box(X1 - X0, H, 0.3, (X0 + X1) / 2, H / 2, ZS, WALL) // south wall
  // the front: a glass curtain wall with slim posts at each room line and a deep sill
  for (let k = 0; k <= ROOMS; k++) box(0.32, H, 0.32, X0, H / 2, zTop(k), DARK)
  box(0.5, 0.35, L, X0, 0.17, zc, DARK)
  box(0.5, 0.4, L, X0, H - 0.2, zc, DARK)
  const glass = new THREE.Mesh(
    new THREE.PlaneGeometry(L, H - 0.7),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 0.7, 0.85), transparent: true, opacity: 0.09, depthWrite: false, side: THREE.DoubleSide }),
  )
  glass.position.set(X0, H / 2, zc)
  glass.rotation.y = Math.PI / 2
  root.add(glass)
  // ceiling light lines running the length of the building (seen through the glass at night)
  for (const x of [64.5, 70, 75.5]) lamp(0.22, 0.05, L - 1, x, H - 0.06, zc, warm(1.05))
  // lime line under the roof edge, the building's signature from across the grounds
  lamp(0.18, 0.2, L + 1.4, X0 - 0.72, H + 0.1, zc, lime(1.6))
  // entrance canopy at the north-west corner
  box(4.5, 0.25, 3.4, X0 - 1.2, 3.2, ZN - 2.0, DARK)
  lamp(4.3, 0.04, 3.2, X0 - 1.2, 3.06, ZN - 2.0, warm(0.9))

  // interior partitions: glass with dark frames, open at the corridor along the front
  for (let k = 1; k < ROOMS; k++) {
    const z = zTop(k)
    box(X1 - 67, 0.12, 0.12, (67 + X1) / 2, H - 0.06, z, DARK)
    box(0.14, H, 0.14, 67, H / 2, z, DARK)
    const p = new THREE.Mesh(
      new THREE.PlaneGeometry(X1 - 67, H),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 0.75, 0.9), transparent: true, opacity: 0.07, depthWrite: false, side: THREE.DoubleSide }),
    )
    p.position.set((67 + X1) / 2, H / 2, z)
    root.add(p)
  }

  /* ------------------------------------------------- 0 · lobby (About) */
  {
    const z = zMid(0)
    // logo wall: a black slab with the original logo, a lime line under it
    box(0.25, 3.0, 6.4, X1 - 0.3, 2.3, z, C('#050506'))
    const logo = tex(1024, 344, (g) => {
      g.fillStyle = '#000'
      g.fillRect(0, 0, 1024, 344)
      drawLogo(g, 32, 0, 960)
    })
    panel(logo, 5.6, 1.88, X1 - 0.44, 2.5, z, -Math.PI / 2, 1)
    lamp(0.06, 0.06, 6.2, X1 - 0.46, 0.95, z, lime(1.5))
    // reception desk
    box(1.1, 1.05, 4.6, 72.6, 0.52, z, C('#d9d6cc', 0.6))
    box(1.3, 0.06, 4.8, 72.6, 1.07, z, C('#f0ede4', 0.75))
    lamp(0.04, 0.05, 4.4, 72.03, 0.12, z, lime(1.3))
    // sofas and a low table by the glass
    for (const dz of [-2.6, 2.6]) {
      box(1.0, 0.45, 2.6, 66.2, 0.23, z + dz, FABRIC)
      box(0.3, 0.55, 2.6, 65.75, 0.6, z + dz, FABRIC)
    }
    box(1.0, 0.35, 1.6, 67.6, 0.18, z, WOOD)
    // pendant rings over the desk
    for (const dz of [-1.4, 1.4]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.035, 6, 40), new THREE.MeshBasicMaterial({ color: warm(1.3), toneMapped: false }))
      ring.rotation.x = Math.PI / 2
      ring.position.set(72.6, 3.3, z + dz)
      root.add(ring)
      box(0.02, H - 3.35, 0.02, 72.6, (H + 3.35) / 2, z + dz - 0.55, DARK)
    }
    panel(sign('About', 'Ideas in motion'), 2.4, 0.6, X1 - 0.2, 4.15, zMid(0) + 2.2)
  }

  /* ---------------------------------------------- 1 · studio (Expertise) */
  {
    const t = zTop(1)
    SERVICES.forEach((s, i) => {
      const row = i < 3 ? 0 : 1
      const col = i < 3 ? i : i - 3
      const x = row === 0 ? 75.6 : 71.2
      const z = t - 1.8 - col * 2.6 - (row ? 1.3 : 0)
      box(0.85, 0.06, 1.9, x, 0.76, z, C('#e7e2d6', 0.65)) // desk top
      box(0.8, 0.72, 0.06, x, 0.37, z - 0.9, DARK)
      box(0.8, 0.72, 0.06, x, 0.37, z + 0.9, DARK)
      box(0.55, 0.5, 0.55, x - 0.95, 0.45, z, C('#202024')) // chair
      // the monitor shows the discipline
      const scr = tex(512, 300, (g) => {
        const gr = g.createLinearGradient(0, 0, 512, 300)
        gr.addColorStop(0, '#13151a')
        gr.addColorStop(1, '#07080a')
        g.fillStyle = gr
        g.fillRect(0, 0, 512, 300)
        g.fillStyle = LIME
        g.font = `700 34px ${font}`
        g.fillText(s.no, 28, 62)
        g.fillStyle = '#f5f4ef'
        g.font = `800 40px ${font}`
        const words = s.title.split(' ')
        let line = ''
        let y = 140
        for (const w of words) {
          if (g.measureText(line + w).width > 450) {
            g.fillText(line.trim(), 28, y)
            line = ''
            y += 48
          }
          line += w + ' '
        }
        g.fillText(line.trim(), 28, y)
        g.fillStyle = 'rgba(185,243,106,0.6)'
        g.fillRect(28, 256, 160, 6)
      })
      box(0.05, 0.62, 1.02, x + 0.2, 1.17, z, DARK)
      panel(scr, 0.96, 0.56, x + 0.165, 1.17, z, -Math.PI / 2, 1)
    })
    panel(sign('Expertise', 'Five disciplines, one team', 1400, 256), 5.4, 0.99, X1 - 0.2, 3.3, t - ROOM / 2)
    lamp(0.05, 0.05, 6, X1 - 0.2, 2.62, t - ROOM / 2, lime(1.2))
  }

  /* ------------------------------------------- 2 · screening room (Work) */
  {
    const z = zMid(2)
    box(0.2, 3.6, 7.6, X1 - 0.25, 2.1, z, C('#050506'))
    WORK_CATEGORIES.forEach((cat, i) => {
      const r = Math.floor(i / 2)
      const c = i % 2
      const ph = tex(800, 450, (g) => {
        g.fillStyle = '#111215'
        g.fillRect(0, 0, 800, 450)
        g.strokeStyle = LIME
        g.lineWidth = 8
        for (const [x, y, dx, dy] of [
          [24, 24, 1, 1],
          [776, 24, -1, 1],
          [24, 426, 1, -1],
          [776, 426, -1, -1],
        ]) {
          g.beginPath()
          g.moveTo(x, y + dy * 50)
          g.lineTo(x, y)
          g.lineTo(x + dx * 50, y)
          g.stroke()
        }
        g.textAlign = 'center'
        g.fillStyle = LIME
        g.font = `700 30px ${font}`
        g.fillText(cat.toUpperCase(), 400, 150)
        g.fillStyle = '#f5f4ef'
        g.font = `800 56px ${font}`
        g.fillText('PROJECT FILM', 400, 240)
        g.fillText('COMING SOON', 400, 306)
        g.fillStyle = 'rgba(242,241,236,0.5)'
        g.font = `500 26px ${font}`
        g.fillText('Placeholder', 400, 370)
      })
      panel(ph, 3.4, 1.62, X1 - 0.37, 2.95 - r * 1.75, z - 1.8 + c * 3.6, -Math.PI / 2, 0.95)
    })
    // tiered benches facing the screens
    for (let r = 0; r < 3; r++) {
      box(1.2, 0.3 + r * 0.32, 6.6, 70.6 - r * 1.3, (0.3 + r * 0.32) / 2, z, C('#1d1d22'))
      box(0.8, 0.12, 6.4, 70.6 - r * 1.3, 0.36 + r * 0.32, z, C('#3b2f45'))
      lamp(0.04, 0.04, 6.4, 71.21 - r * 1.3, 0.05 + r * 0.32, z, C('#7b5cff', 1.2))
    }
    panel(sign('Work', 'Our work, in lights'), 2.4, 0.6, X1 - 0.2, 4.15, zMid(2) + 2.2)
  }

  /* ------------------------------------------------ 3 · IP hall (IPs) */
  {
    const t = zTop(3)
    IPS.forEach((ip, i) => {
      const z = t - 1.7 - i * 2.7
      const [a, b] = ip.tones
      const poster = tex(512, 870, (g) => {
        const gr = g.createLinearGradient(0, 0, 512, 870)
        gr.addColorStop(0, a)
        gr.addColorStop(1, b)
        g.fillStyle = '#0a0a0b'
        g.fillRect(0, 0, 512, 870)
        g.globalAlpha = 0.85
        g.fillStyle = gr
        g.fillRect(24, 24, 464, 600)
        g.globalAlpha = 1
        g.fillStyle = '#f5f4ef'
        g.font = `800 56px ${font}`
        const words = ip.name.toUpperCase().split(' ')
        words.forEach((w, k) => g.fillText(w, 36, 700 + k * 62 - (words.length - 1) * 31))
        g.fillStyle = 'rgba(245,244,239,0.6)'
        g.font = `600 30px ${font}`
        g.fillText(`@${ip.handle}`, 36, 836)
      })
      box(0.18, 3.5, 2.1, X1 - 0.3, 2.05, z, C('#050506'))
      panel(poster, 1.9, 3.23, X1 - 0.42, 2.05, z, -Math.PI / 2, 0.95)
      // plinth and floor wash
      box(1.4, 0.5, 1.4, X1 - 1.4, 0.25, z, C('#2a2a2f'))
      lamp(0.9, 0.02, 1.9, X1 - 0.95, 0.01, z, C(a, 0.6))
    })
    panel(sign('Our IPs', 'Built in-house'), 2.4, 0.6, X1 - 0.2, 4.15, zMid(3) + 2.2)
  }

  /* -------------------------------------------- 4 · events room (Events) */
  {
    const z = zMid(4)
    const board = tex(1400, 560, (g) => {
      g.fillStyle = '#08090b'
      g.fillRect(0, 0, 1400, 560)
      g.fillStyle = LIME
      g.font = `700 40px ${font}`
      g.fillText('UPCOMING', 56, 92)
      g.fillStyle = 'rgba(245,244,239,0.2)'
      g.fillRect(56, 120, 1288, 3)
      const fmt = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Kolkata' }).toUpperCase()
      const list = EVENTS.length ? EVENTS : []
      list.slice(0, 3).forEach((e, i) => {
        const y = 230 + i * 120
        const end = new Date(new Date(e.end).getTime() - 1).toISOString()
        g.fillStyle = '#f5f4ef'
        g.font = `800 64px ${font}`
        g.fillText(e.name, 56, y)
        g.fillStyle = 'rgba(245,244,239,0.6)'
        g.font = `600 36px ${font}`
        g.fillText(`${fmt(e.start)} – ${fmt(end)}   ·   ${e.city.toUpperCase()}`, 56, y + 52)
      })
      if (!list.length) {
        g.fillStyle = 'rgba(245,244,239,0.6)'
        g.font = `700 56px ${font}`
        g.fillText('Next nights coming soon', 56, 260)
      }
    })
    box(0.2, 3.0, 7.0, X1 - 0.25, 2.2, z, C('#050506'))
    panel(board, 6.6, 2.64, X1 - 0.37, 2.25, z, -Math.PI / 2, 1)
    // long table with chairs
    box(1.6, 0.06, 5.2, 71.5, 0.76, z, WOOD)
    box(0.12, 0.72, 0.12, 71.5, 0.37, z - 2.3, DARK)
    box(0.12, 0.72, 0.12, 71.5, 0.37, z + 2.3, DARK)
    for (let k = 0; k < 4; k++)
      for (const sx of [-1, 1]) box(0.5, 0.5, 0.5, 71.5 + sx * 1.15, 0.45, z - 1.9 + k * 1.27, C('#202024'))
    for (const dz of [-1.6, 0, 1.6]) lamp(0.6, 0.04, 0.6, 71.5, 3.3, z + dz, warm(1.2))
    panel(sign('Events', 'Where to find us'), 2.4, 0.6, X1 - 0.2, 4.15, zMid(4) + 2.2)
  }

  /* --------------------------------------------- 5 · workshop (Approach) */
  {
    const t = zTop(5)
    APPROACH.forEach((s, i) => {
      const z = t - 1.1 - i * 1.45
      const wb = tex(360, 520, (g) => {
        g.fillStyle = '#eceae3'
        g.fillRect(0, 0, 360, 520)
        g.fillStyle = '#121214'
        g.font = `800 40px ${font}`
        g.fillText(`0${i + 1}`, 24, 64)
        g.font = `800 46px ${font}`
        g.fillText(s.title, 24, 124)
        // sticky notes
        const notes = ['#B9F36A', '#ffd166', '#7b5cff', '#ff8fb1']
        for (let k = 0; k < 5; k++) {
          g.fillStyle = notes[(i + k) % notes.length]
          g.fillRect(24 + (k % 3) * 108, 180 + Math.floor(k / 3) * 120, 92, 92)
        }
        g.strokeStyle = '#121214'
        g.lineWidth = 6
        g.beginPath()
        g.moveTo(24, 470)
        g.lineTo(300, 470)
        g.stroke()
      })
      box(0.08, 1.95, 1.28, X1 - 0.25, 1.75, z, DARK)
      panel(wb, 1.2, 1.73, X1 - 0.3, 1.75, z, -Math.PI / 2, 0.85)
    })
    box(2.2, 0.08, 3.6, 71.8, 0.92, t - 3.4, WOOD) // standing table
    box(1.8, 0.88, 0.1, 71.8, 0.45, t - 3.4, DARK)
    for (const dz of [-1.2, 0, 1.2]) lamp(0.06, 0.06, 0.06, 71.8, 3.6, t - 3.4 + dz, warm(1.4))
    panel(sign('Approach', 'How an idea moves'), 2.4, 0.6, X1 - 0.2, 4.15, zMid(5) + 2.2)
    // stairs up to the roof at the south end
    for (let s = 0; s < 12; s++) box(0.42, 0.38 * (s + 1), 2.2, 68 + s * 0.42, 0.19 * (s + 1), ZS + 1.4, C('#2d2e34', 0.9))
    lamp(5.0, 0.04, 0.04, 70.3, 1.0, ZS + 2.52, lime(0.9))
  }

  /* ------------------------------------------------ roof terrace (Contact) */
  {
    const y = H + 0.45
    // railing glow along the edges
    lamp(0.06, 0.06, L, X0 - 0.3, y + 1.0, zc, lime(1.2))
    lamp(X1 - X0, 0.06, 0.06, (X0 + X1) / 2, y + 1.0, ZS - 0.3, lime(1.2))
    for (let k = 0; k < 18; k++) box(0.06, 1.0, 0.06, X0 - 0.3, y + 0.5, ZS + k * (L / 17), DARK)
    // decking strips, loungers and planters
    for (let k = 0; k < 6; k++) box(1.2, 0.6, 2.4, 66.5, y + 0.3, ZS + 6 + k * 3.4, C('#2b2f2a'))
    for (let k = 0; k < 6; k++) box(0.7, 0.9, 0.7, 75.5, y + 0.45, ZS + 5 + k * 4.5, C('#2e3b2a'))
    // festoon lights over the terrace
    const bulbs: number[] = []
    for (let r = 0; r < 4; r++)
      for (let k = 0; k <= 24; k++) {
        const z = ZS + 3 + k * 1.6
        bulbs.push(64 + r * 3.6, y + 2.9 - Math.sin((k / 24) * Math.PI) * 0.6, z)
      }
    const bg = new THREE.BufferGeometry()
    bg.setAttribute('position', new THREE.Float32BufferAttribute(bulbs, 3))
    const bulbMat = new THREE.PointsMaterial({ color: warm(1.6), size: mobile ? 5 : 6, sizeAttenuation: false, toneMapped: false })
    root.add(new THREE.Points(bg, bulbMat))
    // the rooftop sign: the original logo, facing the venue
    const signTex = tex(1024, 344, (g) => {
      g.fillStyle = '#000'
      g.fillRect(0, 0, 1024, 344)
      drawLogo(g, 32, 0, 960)
    })
    box(0.35, 3.6, 11, X0 + 1.2, y + 2.4, ZN - 7, C('#050506'))
    panel(signTex, 10.2, 3.42, X0 + 1.0, y + 2.4, ZN - 7, -Math.PI / 2, 1.1)
    lamp(0.1, 0.1, 10.6, X0 + 0.95, y + 0.5, ZN - 7, lime(1.6))
  }

  /* ----------------------------------------------------- grounds around it */
  {
    // lawn, and a path from the festival fence to the entrance
    const lawn = new THREE.Mesh(new THREE.PlaneGeometry(70, 110), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.03, 0.045, 0.035) }))
    lawn.rotation.x = -Math.PI / 2
    lawn.position.set(82, 0.008, -15)
    root.add(lawn)
    box(15, 0.02, 2.4, 53, 0.02, 7.4, C('#5a5a5e', 0.6))
    for (let k = 0; k < 5; k++) lamp(0.12, 0.7, 0.12, 47.5 + k * 3, 0.35, 9.0, warm(1.3))
  }

  /* ------------------------------------------------------------- assemble */
  const solidMat = new THREE.MeshBasicMaterial({ vertexColors: true })
  const glowMat = new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })
  const solidMesh = new THREE.Mesh(mergeGeometries(solid), solidMat)
  const glowMesh = new THREE.Mesh(mergeGeometries(glow), glowMat)
  solid.forEach((g) => g.dispose())
  glow.forEach((g) => g.dispose())
  root.add(solidMesh, glowMesh)

  return {
    root,
    dispose() {
      scene.remove(root)
      root.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.geometry) m.geometry.dispose()
        const mat = m.material as THREE.Material | THREE.Material[] | undefined
        if (Array.isArray(mat)) mat.forEach((x) => x.dispose())
        else mat?.dispose()
      })
    },
  }
}
