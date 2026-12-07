/**
 * Gallery chapter of the home journey: six flown LED screens rise out of the crowd one
 * after another, unfold into a slowly turning ring over the arena while the camera
 * circles it, then lift away into the sky. Each shows a slot from lib/gallery.ts: a
 * clearly labelled placeholder until a real photo or video is supplied.
 */
import * as THREE from 'three'
import { GALLERY, type GallerySlot } from '../lib/gallery'

export const GALLERY_CENTRE = new THREE.Vector3(0, 11, -18)
const RING_R = 7.4
const W = 4.6
const H = (W * 9) / 16

const sstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

/** the placeholder card: dark panel, lime corner marks, the slot's category, a clear label */
function placeholder(slot: GallerySlot, i: number) {
  const c = document.createElement('canvas')
  c.width = 1024
  c.height = 576
  const g = c.getContext('2d')!
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 4
  const draw = () => {
  const bg = g.createLinearGradient(0, 0, 1024, 576)
  bg.addColorStop(0, '#15161a')
  bg.addColorStop(1, '#0a0a0c')
  g.fillStyle = bg
  g.fillRect(0, 0, 1024, 576)
  // faint diagonal hatch, so it reads as "empty frame", not a black screen
  g.strokeStyle = 'rgba(255,255,255,0.045)'
  g.lineWidth = 2
  for (let x = -576; x < 1024; x += 36) {
    g.beginPath()
    g.moveTo(x, 576)
    g.lineTo(x + 576, 0)
    g.stroke()
  }
  // lime corner marks
  g.strokeStyle = '#B9F36A'
  g.lineWidth = 6
  const m = 40
  const l = 70
  for (const [x, y, dx, dy] of [
    [m, m, 1, 1],
    [1024 - m, m, -1, 1],
    [m, 576 - m, 1, -1],
    [1024 - m, 576 - m, -1, -1],
  ]) {
    g.beginPath()
    g.moveTo(x, y + dy * l)
    g.lineTo(x, y)
    g.lineTo(x + dx * l, y)
    g.stroke()
  }
  g.textAlign = 'center'
  g.fillStyle = '#B9F36A'
  g.font = '600 30px Inter, system-ui, sans-serif'
  g.fillText(`${String(i + 1).padStart(2, '0')}  ·  ${slot.label.toUpperCase()}`, 512, 200)
  g.fillStyle = '#f2f1ec'
  g.font = '800 66px Manrope, system-ui, sans-serif'
  g.fillText('PROJECT PHOTO', 512, 300)
  g.fillText('COMING SOON', 512, 372)
  g.fillStyle = 'rgba(242,241,236,0.5)'
  g.font = '500 26px Inter, system-ui, sans-serif'
  g.fillText('Placeholder', 512, 440)
  tex.needsUpdate = true
  }
  draw()
  // redraw in the site's own fonts once they have loaded
  document.fonts?.ready.then(draw)
  return tex
}

/** real media for a slot, when one is set: an image, or a muted looping video */
function media(src: string, onReady: (t: THREE.Texture) => void): (() => void) | null {
  if (/\.(mp4|webm|mov)$/i.test(src)) {
    const v = document.createElement('video')
    v.src = src
    v.muted = true
    v.loop = true
    v.playsInline = true
    v.crossOrigin = 'anonymous'
    v.addEventListener('canplay', () => {
      const t = new THREE.VideoTexture(v)
      t.colorSpace = THREE.SRGBColorSpace
      onReady(t)
      void v.play().catch(() => {})
    }, { once: true })
    return () => {
      v.pause()
      v.removeAttribute('src')
      v.load()
    }
  }
  new THREE.TextureLoader().load(src, (t) => {
    t.colorSpace = THREE.SRGBColorSpace
    onReady(t)
  })
  return null
}

export function buildGallery(scene: THREE.Scene) {
  const root = new THREE.Group()
  root.position.copy(GALLERY_CENTRE)
  root.visible = false
  scene.add(root)
  const disposables: { dispose(): void }[] = []
  const stops: (() => void)[] = []

  const frameGeo = new THREE.BoxGeometry(W + 0.22, H + 0.22, 0.18)
  const frameMat = new THREE.MeshBasicMaterial({ color: 0x0c0c0e })
  const edgeGeo = new THREE.PlaneGeometry(W + 0.22, 0.05)
  const edgeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color('#B9F36A').multiplyScalar(1.6), transparent: true })
  const faceGeo = new THREE.PlaneGeometry(W, H)
  disposables.push(frameGeo, frameMat, edgeGeo, edgeMat, faceGeo)

  const frames: THREE.Mesh[] = []
  const ray = new THREE.Raycaster()
  const hits: THREE.Intersection[] = []
  const screens = GALLERY.map((slot, i) => {
    const pivot = new THREE.Group() // its place on the ring
    const body = new THREE.Group() // its own fly-in motion
    pivot.add(body)
    root.add(pivot)
    const a = (i / GALLERY.length) * Math.PI * 2
    pivot.position.set(Math.sin(a) * RING_R, 0, Math.cos(a) * RING_R)
    pivot.rotation.y = a // facing outward
    const frame = new THREE.Mesh(frameGeo, frameMat)
    frame.position.z = -0.1
    frames.push(frame)
    const ph = placeholder(slot, i)
    disposables.push(ph)
    const faceMat = new THREE.MeshBasicMaterial({ map: ph, transparent: true, toneMapped: true })
    faceMat.color.setScalar(0.92)
    disposables.push(faceMat)
    const face = new THREE.Mesh(faceGeo, faceMat)
    face.position.z = 0.005
    // the back is a screen too (so the ring never shows a blank side)
    const back = new THREE.Mesh(faceGeo, faceMat)
    back.rotation.y = Math.PI
    back.position.z = -0.2
    const edge = new THREE.Mesh(edgeGeo, edgeMat)
    edge.position.set(0, -H / 2 - 0.16, 0.0)
    body.add(frame, face, back, edge)
    if (slot.src) {
      const stop = media(slot.src, (t) => {
        disposables.push(t)
        faceMat.map = t
        faceMat.needsUpdate = true
      })
      if (stop) stops.push(stop)
    }
    return { body, faceMat, seed: Math.random() * 6.28 }
  })

  return {
    /** s: journey scroll; home: 0–1 whether the journey drives the camera */
    update(t: number, s: number, home: number) {
      const show = home * (1 - sstep(0.95, 0.985, s))
      root.visible = show > 0.001 && s > 0.74
      if (!root.visible) return
      root.rotation.y = t * 0.06 + s * 2.4
      const out = sstep(0.93, 0.985, s)
      screens.forEach((sc, i) => {
        // staggered fly-in: up from the crowd, unfolding from edge-on
        const k = sstep(0.75 + i * 0.012, 0.81 + i * 0.012, s)
        const b = sc.body
        b.position.y = (1 - k) * -9 + out * (14 + i * 1.5) + Math.sin(t * 0.7 + sc.seed) * 0.18
        b.rotation.x = (1 - k) * -1.2
        b.rotation.z = (1 - k) * 0.5 * (i % 2 ? 1 : -1)
        b.scale.setScalar(Math.max(0.001, k * (1 - out * 0.6)))
        const fade = k * (1 - out)
        sc.faceMat.opacity = fade
      })
      edgeMatOpacity(show)
      root.updateMatrixWorld(true) // lasers test against this frame's positions
    },
    /** how far a beam from origin along dir (unit) travels before it meets a screen */
    blockAt(origin: THREE.Vector3, dir: THREE.Vector3, far: number) {
      if (!root.visible) return far
      ray.set(origin, dir)
      ray.far = far
      hits.length = 0
      for (const f of frames) if (f.parent!.scale.x > 0.01) f.raycast(ray, hits)
      let d = far
      for (const h of hits) d = Math.min(d, h.distance)
      return d
    },
    dispose() {
      stops.forEach((s) => s())
      scene.remove(root)
      disposables.forEach((d) => d.dispose())
    },
  }

  function edgeMatOpacity(v: number) {
    edgeMat.opacity = v
  }
}
