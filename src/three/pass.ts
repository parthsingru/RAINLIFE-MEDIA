/**
 * Your pass for the night, and the hand that takes it. The box office crew member holds
 * the ticket and wristband out across the counter; your own (first-person) hand comes up,
 * takes them from her, and lifts them so you can read the ticket. At the gate the same
 * hand holds the wristband's tag up to the scanner.
 *
 * Everything here is built in code: a printed ticket (high-resolution, foil strip, QR stub,
 * die-cut notches), a woven festival wristband with a slider lock and an RFID tag, and a
 * stylised hand and sleeve. Only the original logo file is placed on them, never redrawn.
 */
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

type DrawLogo = (g: CanvasRenderingContext2D, x: number, y: number, w: number) => void
const LIME = '#B9F36A'

function tex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, list: THREE.Texture[]) {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  draw(c.getContext('2d')!)
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 16
  list.push(t)
  return t
}

/** a soft studio "matcap": the lighting baked into a sphere image, so no scene lights are needed */
function matcap(hi: string, mid: string, lo: string, rim: string, list: THREE.Texture[]) {
  return tex(
    256,
    256,
    (g) => {
      g.fillStyle = lo
      g.fillRect(0, 0, 256, 256)
      const base = g.createRadialGradient(96, 84, 6, 128, 128, 128)
      base.addColorStop(0, hi)
      base.addColorStop(0.45, mid)
      base.addColorStop(1, lo)
      g.fillStyle = base
      g.beginPath()
      g.arc(128, 128, 128, 0, Math.PI * 2)
      g.fill()
      // warm rim from the booth's light behind the window
      const r = g.createRadialGradient(128, 128, 96, 128, 128, 128)
      r.addColorStop(0, 'rgba(0,0,0,0)')
      r.addColorStop(1, rim)
      g.fillStyle = r
      g.beginPath()
      g.arc(128, 128, 128, 0, Math.PI * 2)
      g.fill()
    },
    list,
  )
}

/* ------------------------------------------------------------------ ticket */
function ticketFront(drawLogo: DrawLogo, font: string, list: THREE.Texture[]) {
  const W = 2048
  const H = 940
  return tex(
    W,
    H,
    (g) => {
      // stock: deep charcoal with a faint lime bloom on the left
      const bg = g.createLinearGradient(0, 0, W, H)
      bg.addColorStop(0, '#16181a')
      bg.addColorStop(1, '#070708')
      g.fillStyle = bg
      g.beginPath()
      g.roundRect(0, 0, W, H, 54)
      g.fill()
      const bloom = g.createRadialGradient(260, 300, 0, 260, 300, 900)
      bloom.addColorStop(0, 'rgba(185,243,106,0.16)')
      bloom.addColorStop(1, 'rgba(185,243,106,0)')
      g.fillStyle = bloom
      g.fillRect(0, 0, 1540, H)
      // holographic foil strip
      const foil = g.createLinearGradient(1180, 0, 1460, H)
      for (const [o, c] of [
        [0, 'rgba(185,243,106,0.0)'],
        [0.2, 'rgba(185,243,106,0.55)'],
        [0.42, 'rgba(120,230,255,0.5)'],
        [0.62, 'rgba(150,120,255,0.55)'],
        [0.8, 'rgba(255,90,170,0.45)'],
        [1, 'rgba(255,90,170,0.0)'],
      ] as const)
        foil.addColorStop(o, c)
      g.save()
      g.beginPath()
      g.moveTo(1230, 0)
      g.lineTo(1330, 0)
      g.lineTo(1250, H)
      g.lineTo(1150, H)
      g.closePath()
      g.fillStyle = foil
      g.fill()
      g.restore()
      // lime spine
      g.fillStyle = LIME
      g.fillRect(0, 0, 34, H)
      // the original logo
      drawLogo(g, 120, 96, 620)
      g.fillStyle = 'rgba(245,244,239,0.55)'
      g.font = `600 38px ${font}`
      g.fillText('PRESENTS  ·  AN OPEN-AIR PRODUCTION', 126, 380)
      g.fillStyle = LIME
      g.font = `800 176px ${font}`
      g.fillText('ALL ACCESS', 112, 560)
      // details grid
      const cells: [string, string][] = [
        ['DATE', 'TONIGHT'],
        ['GATE', 'A'],
        ['ADMIT', 'ONE'],
        ['AREA', 'FLOOR + PIT'],
      ]
      cells.forEach(([k, v], i) => {
        const x = 126 + i * 290
        g.fillStyle = 'rgba(245,244,239,0.42)'
        g.font = `600 30px ${font}`
        g.fillText(k, x, 680)
        g.fillStyle = '#f5f4ef'
        g.font = `700 48px ${font}`
        g.fillText(v, x, 740)
      })
      g.fillStyle = 'rgba(245,244,239,0.35)'
      g.font = `500 30px ${font}`
      g.fillText('Nº RLM-0001-0427   ·   NON-TRANSFERABLE   ·   NO RE-ENTRY', 126, 850)
      // perforation
      g.fillStyle = 'rgba(245,244,239,0.4)'
      for (let y = 70; y < H - 60; y += 36) {
        g.beginPath()
        g.arc(1540, y, 6, 0, Math.PI * 2)
        g.fill()
      }
      // stub: QR block, bold modules (no fine lines that would shimmer)
      const qx = 1640
      const qy = 150
      const m = 26
      const N = 13
      g.fillStyle = '#f5f4ef'
      g.fillRect(qx - 22, qy - 22, N * m + 44, N * m + 44)
      g.fillStyle = '#0a0a0b'
      let s = 11
      for (let i = 0; i < N; i++)
        for (let j = 0; j < N; j++) {
          const finder = (i < 4 && j < 4) || (i < 4 && j > N - 5) || (i > N - 5 && j < 4)
          if (finder) continue
          s = (s * 9301 + 49297) % 233280
          if (s % 3 === 0) g.fillRect(qx + i * m, qy + j * m, m, m)
        }
      for (const [fx, fy] of [
        [0, 0],
        [N - 4, 0],
        [0, N - 4],
      ]) {
        g.fillRect(qx + fx * m, qy + fy * m, m * 4, m * 4)
        g.fillStyle = '#f5f4ef'
        g.fillRect(qx + fx * m + m * 0.7, qy + fy * m + m * 0.7, m * 2.6, m * 2.6)
        g.fillStyle = '#0a0a0b'
        g.fillRect(qx + fx * m + m * 1.3, qy + fy * m + m * 1.3, m * 1.4, m * 1.4)
      }
      g.textAlign = 'center'
      g.fillStyle = LIME
      g.font = `800 44px ${font}`
      g.fillText('RAINLIFE MEDIA', 1810, 640)
      g.fillStyle = 'rgba(245,244,239,0.5)'
      g.font = `600 30px ${font}`
      g.fillText('SCAN AT GATE A', 1810, 700)
      g.fillText('0001-0427', 1810, 760)
      g.textAlign = 'left'
      // die-cut notches either side of the perforation
      g.globalCompositeOperation = 'destination-out'
      for (const y of [0, H]) {
        g.beginPath()
        g.arc(1540, y, 44, 0, Math.PI * 2)
        g.fill()
      }
      g.globalCompositeOperation = 'source-over'
    },
    list,
  )
}

function ticketBack(drawLogo: DrawLogo, font: string, list: THREE.Texture[]) {
  return tex(
    1024,
    470,
    (g) => {
      g.fillStyle = LIME
      g.beginPath()
      g.roundRect(0, 0, 1024, 470, 27)
      g.fill()
      g.fillStyle = '#0a0a0b'
      g.fillRect(0, 380, 1024, 90)
      // the logo needs a dark ground (white wordmark): a black plate
      g.fillRect(332, 120, 360, 160)
      drawLogo(g, 352, 140, 320)
      g.fillStyle = LIME
      g.font = `700 22px ${font}`
      g.textAlign = 'center'
      g.fillText('WE MAKE IDEAS MOVE PEOPLE', 512, 432)
    },
    list,
  )
}

export function makeTicket(drawLogo: DrawLogo, font: string, list: THREE.Texture[]) {
  const W = 0.17
  const H = (W * 940) / 2048
  const geo = new THREE.PlaneGeometry(W, H)
  const front = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ map: ticketFront(drawLogo, font, list), transparent: true, toneMapped: false, color: new THREE.Color(0.86, 0.86, 0.86), fog: false }),
  )
  const back = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ map: ticketBack(drawLogo, font, list), transparent: true, toneMapped: false, color: new THREE.Color(0.7, 0.7, 0.7), fog: false }),
  )
  back.rotation.y = Math.PI
  back.position.z = -0.0006
  const t = new THREE.Group()
  t.add(front, back)
  return t
}

/* --------------------------------------------------------------- wristband */
/** a flat ribbon following a closed loop (the band), UVs along its length */
function ribbon(a: number, b: number, width: number, seg = 96) {
  const pos: number[] = []
  const uv: number[] = []
  const idx: number[] = []
  for (let i = 0; i <= seg; i++) {
    const u = i / seg
    const th = u * Math.PI * 2
    const x = Math.cos(th) * a
    const z = Math.sin(th) * b
    pos.push(x, -width / 2, z, x, width / 2, z)
    uv.push(u * 3, 0, u * 3, 1)
    if (i < seg) {
      const k = i * 2
      idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3)
    }
  }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2))
  g.setIndex(idx)
  g.computeVertexNormals()
  return g
}

export function makeBand(drawLogo: DrawLogo, font: string, list: THREE.Texture[], shade: THREE.Texture) {
  // woven jacquard: lime weave, hemmed edges, the name woven in black
  const weave = tex(
    2048,
    160,
    (g) => {
      g.fillStyle = '#a9e35c'
      g.fillRect(0, 0, 2048, 160)
      // soft weave texture: wide, low-contrast bands (no hairlines)
      for (let x = 0; x < 2048; x += 16) {
        g.fillStyle = x % 32 ? 'rgba(0,0,0,0.05)' : 'rgba(255,255,255,0.06)'
        g.fillRect(x, 0, 8, 160)
      }
      // hems
      g.fillStyle = '#0d0d0e'
      g.fillRect(0, 0, 2048, 16)
      g.fillRect(0, 144, 2048, 16)
      g.fillStyle = 'rgba(185,243,106,0.6)'
      g.fillRect(0, 20, 2048, 5)
      g.fillRect(0, 135, 2048, 5)
      g.fillStyle = '#0d0d0e'
      g.font = `800 64px ${font}`
      g.textBaseline = 'middle'
      let x = 30
      while (x < 2048) {
        g.fillText('RAINLIFE MEDIA', x, 82)
        x += g.measureText('RAINLIFE MEDIA').width + 40
        g.fillText('ALL ACCESS', x, 82)
        x += g.measureText('ALL ACCESS').width + 40
      }
    },
    list,
  )
  weave.wrapS = THREE.RepeatWrapping
  const band = new THREE.Group()
  const loop = new THREE.Mesh(
    ribbon(0.036, 0.027, 0.016),
    new THREE.MeshMatcapMaterial({ matcap: shade, map: weave, side: THREE.DoubleSide, fog: false }),
  )
  band.add(loop)
  // the slider lock where the two ends meet, and a short tail
  const lock = new THREE.Mesh(
    new RoundedBoxGeometry(0.016, 0.02, 0.012, 2, 0.003),
    new THREE.MeshMatcapMaterial({ matcap: shade, color: 0x1a1a1c, fog: false }),
  )
  lock.position.set(0, 0, 0.029)
  band.add(lock)
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.0032, 20), new THREE.MeshBasicMaterial({ color: LIME, toneMapped: false, fog: false }))
  dot.position.set(0, 0, 0.0352)
  band.add(dot)
  const tail = new THREE.Mesh(
    new THREE.PlaneGeometry(0.016, 0.05),
    new THREE.MeshMatcapMaterial({ matcap: shade, map: weave, side: THREE.DoubleSide, fog: false }),
  )
  tail.rotation.set(Math.PI / 2 - 0.5, 0, Math.PI / 2)
  tail.position.set(0.0, -0.01, 0.05)
  band.add(tail)
  // RFID tag: a printed card on the band, the part that is scanned at the gate
  const tagTex = tex(
    512,
    360,
    (g) => {
      g.fillStyle = '#0b0b0c'
      g.beginPath()
      g.roundRect(0, 0, 512, 360, 48)
      g.fill()
      g.strokeStyle = LIME
      g.lineWidth = 10
      g.beginPath()
      g.roundRect(14, 14, 484, 332, 38)
      g.stroke()
      drawLogo(g, 86, 70, 340)
      g.fillStyle = LIME
      g.font = `800 52px ${font}`
      g.textAlign = 'center'
      g.fillText('ALL ACCESS', 256, 262)
      g.fillStyle = 'rgba(245,244,239,0.55)'
      g.font = `600 26px ${font}`
      g.fillText('TAP TO ENTER', 256, 312)
    },
    list,
  )
  const tag = new THREE.Group()
  const tagBody = new THREE.Mesh(
    new RoundedBoxGeometry(0.034, 0.024, 0.004, 2, 0.0015),
    new THREE.MeshMatcapMaterial({ matcap: shade, color: 0x111113, fog: false }),
  )
  const tagFace = new THREE.Mesh(
    new THREE.PlaneGeometry(0.032, 0.0225),
    new THREE.MeshBasicMaterial({ map: tagTex, transparent: true, toneMapped: false, color: new THREE.Color(0.85, 0.85, 0.85), fog: false }),
  )
  tagFace.position.z = 0.0021
  tag.add(tagBody, tagFace)
  tag.position.set(0, 0, -0.03)
  tag.rotation.y = Math.PI
  band.add(tag)
  return band
}

/* -------------------------------------------------------------------- hand */
/**
 * Your right hand, palm down, fingers forward (−z), pinching at the origin: whatever it
 * holds is placed at the origin. The sleeve runs back from the wrist to a shoulder point
 * the caller sets each frame (off screen, bottom right).
 */
export function makeHand(list: THREE.Texture[]) {
  const skin = new THREE.MeshMatcapMaterial({ matcap: matcap('#f0c3a0', '#b98060', '#4a2818', 'rgba(255,170,90,0.55)', list), fog: false })
  const cloth = new THREE.MeshMatcapMaterial({ matcap: matcap('#5a5d66', '#2a2c32', '#0b0b0d', 'rgba(185,243,106,0.25)', list), fog: false })
  const cuffMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(LIME).multiplyScalar(0.85), toneMapped: false, fog: false })
  const hand = new THREE.Group()
  // palm (back of the hand)
  const palm = new THREE.Mesh(new RoundedBoxGeometry(0.082, 0.026, 0.088, 3, 0.011), skin)
  palm.position.set(0.004, 0.014, 0.078)
  palm.rotation.x = 0.08
  hand.add(palm)
  // fingers: two segments each, curling down to pinch at the origin
  const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 4, 10).rotateX(Math.PI / 2).translate(0, 0, -l / 2)
  const FINGERS: [number, number, number, number][] = [
    // x, proximal length, distal length, radius
    [-0.026, 0.044, 0.03, 0.0088],
    [-0.008, 0.048, 0.032, 0.009],
    [0.011, 0.045, 0.03, 0.0086],
    [0.029, 0.036, 0.025, 0.0078],
  ]
  FINGERS.forEach(([x, l1, l2, r], i) => {
    const base = new THREE.Group()
    base.position.set(x, 0.012, 0.036)
    base.rotation.x = -0.18 - i * 0.12 // the ring and little fingers curl further in
    const p1 = new THREE.Mesh(cap(r, l1), skin)
    const joint = new THREE.Group()
    joint.position.z = -l1
    joint.rotation.x = -0.55 - i * 0.18
    const p2 = new THREE.Mesh(cap(r * 0.92, l2), skin)
    joint.add(p2)
    base.add(p1, joint)
    hand.add(base)
  })
  // thumb, tucked under toward the index fingertip
  const thumb = new THREE.Group()
  thumb.position.set(-0.04, -0.002, 0.07)
  thumb.rotation.set(0.25, 0.55, 0.3)
  const t1 = new THREE.Mesh(cap(0.0105, 0.04), skin)
  const tj = new THREE.Group()
  tj.position.z = -0.04
  tj.rotation.set(0.15, 0.5, 0)
  tj.add(new THREE.Mesh(cap(0.0095, 0.03), skin))
  thumb.add(t1, tj)
  hand.add(thumb)
  // wrist
  const wrist = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.06, 18).rotateX(Math.PI / 2), skin)
  wrist.position.set(0.004, 0.012, 0.135)
  hand.add(wrist)
  // sleeve: a unit cylinder along +z from the cuff, stretched to the shoulder each frame
  const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.038, 1, 20, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), cloth)
  sleeve.material.side = THREE.DoubleSide
  const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.0305, 0.0305, 0.008, 20, 1, true).rotateX(Math.PI / 2), cuffMat)
  cuff.material.side = THREE.DoubleSide
  const cuffAt = new THREE.Vector3(0.004, 0.012, 0.16)
  cuff.position.copy(cuffAt).z += 0.006
  hand.add(cuff)
  const root = new THREE.Group()
  root.add(hand, sleeve)
  const a = new THREE.Vector3()
  const b = new THREE.Vector3()
  return {
    root,
    hand,
    /** hold the sleeve between the cuff and a shoulder point (both in root space) */
    reach(shoulder: THREE.Vector3) {
      hand.updateMatrix()
      a.copy(cuffAt).applyMatrix4(hand.matrix)
      b.copy(shoulder)
      // all in this group's own space (lookAt would want world coordinates)
      sleeve.position.copy(a)
      const len = a.distanceTo(b)
      sleeve.quaternion.setFromUnitVectors(Z, b.sub(a).normalize())
      sleeve.scale.set(1, 1, len)
    },
    dispose() {
      root.traverse((o) => {
        const m = o as THREE.Mesh
        if (m.isMesh) m.geometry.dispose()
      })
      skin.dispose()
      cloth.dispose()
      cuffMat.dispose()
    },
  }
}

/** a neutral matcap for objects that bring their own colour */
export const neutralShade = (list: THREE.Texture[]) => matcap('#ffffff', '#c9c9c9', '#3c3c3e', 'rgba(255,190,120,0.35)', list)

/**
 * Turn an animated arm so the hand points toward a target, blended by k. Works in world
 * space, so it needs no knowledge of the rig's bone axes: the whole arm is swung as one.
 */
export function aimArm(upper: THREE.Object3D, wrist: THREE.Object3D, target: THREE.Vector3, k: number) {
  if (k <= 0.001 || !upper.parent) return
  const S = upper.getWorldPosition(_s)
  const W = wrist.getWorldPosition(_w)
  _d1.subVectors(W, S).normalize()
  _d2.subVectors(target, S).normalize()
  _q.setFromUnitVectors(_d1, _d2)
  _q.slerp(_id, 1 - k)
  upper.getWorldQuaternion(_qu)
  upper.parent.getWorldQuaternion(_qp).invert()
  upper.quaternion.copy(_qp.multiply(_q).multiply(_qu))
  upper.updateMatrixWorld(true)
}
const _s = new THREE.Vector3()
const _w = new THREE.Vector3()
const _d1 = new THREE.Vector3()
const _d2 = new THREE.Vector3()
const _q = new THREE.Quaternion()
const _qu = new THREE.Quaternion()
const _qp = new THREE.Quaternion()
const _id = new THREE.Quaternion()
const Z = new THREE.Vector3(0, 0, 1)
