/**
 * The venue's people: CC0 characters from Quaternius' "Ultimate Modular Men Pack"
 * (public/models/crowd, slimmed by scripts/slim-models.mjs). Four casual guests are cloned
 * for the crowd and the walk-in; the Suit character is dressed as RAINLIFE MEDIA crew, and the
 * women's suit character from the "Ultimate Modular Women Pack" works the box office with him.
 * If the files fail to load in time the venue keeps its code-built silhouettes.
 */
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js'
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js'
import { MeshoptSimplifier } from 'meshoptimizer/simplifier'

const FILES = ['Casual_2', 'Casual_Hoodie', 'Punk', 'Beach', 'Suit', 'CrewF'] as const
/** staffF: the women's suit character (Quaternius "Ultimate Modular Women Pack"), box office crew */
export type CastLib = { guests: GLTF[]; staff: GLTF; staffF: GLTF }

export async function loadCast(base: string, timeoutMs = 12000): Promise<CastLib | null> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const all = Promise.all(FILES.map((n) => loader.loadAsync(`${base}models/crowd/${n}.glb`)))
  try {
    const res = await Promise.race([all, new Promise<null>((r) => setTimeout(() => r(null), timeoutMs))])
    if (!res) return null
    res.forEach(unifySkeleton)
    return { guests: res.slice(0, 4), staff: res[4], staffF: res[5] }
  } catch {
    return null
  }
}

/**
 * Each character is split into parts (body, head, legs, feet) that animate on the same bones
 * but were each exported with their own bind pose, so every part carried its own skeleton:
 * the same bones were recomputed and uploaded to the GPU four times per person, per frame.
 * Where a part's bind pose differs from the first part's by one fixed transform, bake that
 * transform into the part's geometry once so all parts can share a single skeleton.
 */
function unifySkeleton(gltf: GLTF) {
  const parts: THREE.SkinnedMesh[] = []
  gltf.scene.traverse((o) => {
    if ((o as THREE.SkinnedMesh).isSkinnedMesh) parts.push(o as THREE.SkinnedMesh)
  })
  const ref = parts[0]
  if (!ref) return
  const inv = new THREE.Matrix4()
  const c = new THREE.Matrix4()
  for (const m of parts.slice(1)) {
    const a = ref.skeleton
    const b = m.skeleton
    if (a.bones.length !== b.bones.length || !a.bones.every((bone, i) => bone === b.bones[i])) continue
    if (!m.bindMatrix.equals(ref.bindMatrix)) continue
    // C such that inverse_part = inverse_ref · C, and it must be the same for every bone
    c.copy(inv.copy(a.boneInverses[0]).invert()).multiply(b.boneInverses[0])
    const same = a.boneInverses.every((ai, i) => {
      const ci = inv.copy(ai).invert().multiply(b.boneInverses[i])
      return ci.elements.every((v, k) => Math.abs(v - c.elements[k]) < 1e-4)
    })
    if (!same) continue
    // the models are quantised (16-bit positions, their scale kept in the bind pose), so
    // unpack to floats first: baking the transform into 16-bit values would clip them
    const geo = m.geometry
    unpack(geo)
    geo.applyMatrix4(c)
    m.geometry.boundingSphere = null
    m.geometry.boundingBox = null
    m.bind(a, m.bindMatrix)
  }

  // parts that now share the skeleton AND a material become one mesh: one draw per person
  const groups = new Map<THREE.Material, THREE.SkinnedMesh[]>()
  for (const m of parts) {
    if (m.skeleton !== ref.skeleton || Array.isArray(m.material) || Object.keys(m.geometry.morphAttributes).length) continue
    const list = groups.get(m.material) ?? []
    list.push(m)
    groups.set(m.material, list)
  }
  for (const [mat, list] of groups) {
    if (list.length < 2) continue
    const names = Object.keys(list[0].geometry.attributes).sort().join()
    if (!list.every((m) => Object.keys(m.geometry.attributes).sort().join() === names)) continue
    list.forEach((m) => unpack(m.geometry, true))
    const geo = mergeGeometries(list.map((m) => m.geometry))
    if (!geo) continue
    const merged = new THREE.SkinnedMesh(geo, mat)
    merged.name = list[0].name
    list[0].parent!.add(merged)
    merged.bind(ref.skeleton, ref.bindMatrix)
    for (const m of list) m.removeFromParent()
  }
}

/**
 * Plain float (and 16-bit index) copies of a geometry's attributes: the quantised originals
 * can't take a transform, and parts can only be merged when their attribute types match.
 */
function unpack(geo: THREE.BufferGeometry, all = false) {
  for (const name of all ? Object.keys(geo.attributes) : ['position', 'normal']) {
    const at = geo.getAttribute(name) as THREE.BufferAttribute | undefined
    if (!at) continue
    const isIndex = name === 'skinIndex'
    if (isIndex ? at.array instanceof Uint16Array : at.array instanceof Float32Array && !at.normalized) continue
    const n = at.itemSize
    const f = isIndex ? new Uint16Array(at.count * n) : new Float32Array(at.count * n)
    for (let i = 0; i < at.count; i++) for (let k = 0; k < n; k++) f[i * n + k] = at.getComponent(i, k)
    geo.setAttribute(name, new THREE.BufferAttribute(f, n))
  }
  if (all && geo.index && !(geo.index.array instanceof Uint32Array)) geo.setIndex(new THREE.BufferAttribute(Uint32Array.from(geo.index.array), 1))
}

export type Actor = {
  obj: THREE.Object3D
  mixer: THREE.AnimationMixer
  actions: Record<string, THREE.AnimationAction>
  current: string
}

/** A posable copy of a character, scaled to `height` metres. The models face +z. */
export function makeActor(src: GLTF, height = 1.75): Actor {
  const obj = SkeletonUtils.clone(src.scene)
  // bones must be posed before measuring: the women's pack scales its armature by 100
  obj.updateMatrixWorld(true)
  const box = new THREE.Box3().setFromObject(obj)
  obj.scale.multiplyScalar(height / Math.max(0.01, box.max.y - box.min.y))
  // skinned bounds don't follow the pose, so give each part a roomy sphere from its bind
  // pose instead of switching culling off: people behind the camera then cost nothing
  // the clone gives every part its own skeleton again: parts that share bones and bind
  // pose (see unifySkeleton) go back to one, so it's updated and uploaded once per frame
  let shared: THREE.Skeleton | null = null
  obj.traverse((o) => {
    const m = o as THREE.SkinnedMesh
    if (!m.isSkinnedMesh) return
    if (!shared) shared = m.skeleton
    else if (
      m.skeleton.bones.every((b, i) => b === shared!.bones[i]) &&
      m.skeleton.boneInverses.every((bi, i) => bi.equals(shared!.boneInverses[i]))
    )
      m.bind(shared, m.bindMatrix)
    // the women's pack puts a 100x scale on its mesh nodes, so a sphere from the raw geometry
    // lands metres away and her hair was culled while in view: measure those through the skin
    const nodeScale = new THREE.Vector3().setFromMatrixScale(m.matrixWorld).x / obj.scale.x
    if (Math.abs(nodeScale - 1) < 0.5) {
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere()
      m.boundingSphere = m.geometry.boundingSphere!.clone()
    } else m.computeBoundingSphere()
    m.boundingSphere!.radius *= 1.6
    m.frustumCulled = true
  })
  const mixer = new THREE.AnimationMixer(obj)
  const actions: Record<string, THREE.AnimationAction> = {}
  for (const clip of src.animations) actions[clip.name] = mixer.clipAction(clip)
  return { obj, mixer, actions, current: '' }
}

/** Switch animation with a short cross-fade (no-op if it's already playing). */
export function play(a: Actor, name: string, opts: { fade?: number; offset?: number; speed?: number } = {}) {
  if (a.current === name) return
  const next = a.actions[name]
  if (!next) return
  next.reset()
  next.timeScale = opts.speed ?? 1
  if (opts.offset !== undefined) next.time = opts.offset % next.getClip().duration
  next.play()
  const prev = a.actions[a.current]
  if (prev) prev.crossFadeTo(next, opts.fade ?? 0.3, false)
  a.current = name
}

/** RAINLIFE MEDIA crew look for the Suit character: black suit, lime tie (shared by every staff clone). */
export function dressStaff(staff: GLTF, lime: THREE.Color) {
  staff.scene.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const std = m as THREE.MeshStandardMaterial
      if (std.name === 'Suit') std.color.set(0x0d0d0f)
      if (std.name === 'Tie') {
        std.color.copy(lime)
        std.emissive = lime.clone().multiplyScalar(0.4)
      }
    }
  })
}

/** RAINLIFE MEDIA crew look for the women's suit character: black suit, lime shirt, dark hair. */
export function dressStaffF(staff: GLTF, lime: THREE.Color) {
  staff.scene.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const std = m as THREE.MeshStandardMaterial
      // her file comes glossy and part metal, which flashes hot specular dots under the
      // booth lights: match the men's matte finish
      std.roughness = 0.6
      std.metalness = 0
      if (std.name === 'Black') std.color.set(0x0d0d0f)
      if (std.name === 'White') {
        std.color.copy(lime)
        std.emissive = lime.clone().multiplyScalar(0.15)
      }
      // dark hair reads as hair under the warm booth light (the blond read as bare skin)
      if (std.name === 'Hair_Blond') std.color.set(0x24180f)
    }
  })
}

/**
 * Original logo patches on the chest and back, parented to the chest bone so they move with
 * the body. Call on a fresh actor (still at the origin, unrotated).
 */
export function addLogoPatches(
  a: Actor,
  logo: THREE.Texture,
  /** where the patches go, in the character's own units, for a body the bounds misjudge */
  fit?: { y: number; front: [number, number]; back: number },
) {
  a.obj.updateMatrixWorld(true)
  let chest: THREE.Bone | null = null
  a.obj.traverse((o) => {
    if ((o as THREE.Bone).isBone && o.name === 'Chest') chest = o as THREE.Bone
  })
  if (!chest) return
  const box = new THREE.Box3().setFromObject(a.obj)
  const h = box.max.y - box.min.y
  const y = box.min.y + h * 0.71
  const mat = new THREE.MeshBasicMaterial({ map: logo, toneMapped: false })
  const aspect = 135 / 402
  const front = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.12 * aspect), mat)
  front.position.set(0.07, y + 0.03, box.max.z - (box.max.z - box.min.z) * 0.2) // models face +z
  const back = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 0.3 * aspect), mat)
  back.position.set(0, y - 0.03, box.min.z + (box.max.z - box.min.z) * 0.2)
  back.rotation.y = Math.PI
  if (fit) {
    front.position.set(fit.front[0], fit.y, fit.front[1])
    back.position.set(0, fit.y + 0.06, fit.back)
  }
  a.obj.add(front, back)
  a.obj.updateMatrixWorld(true)
  ;(chest as THREE.Bone).attach(front)
  ;(chest as THREE.Bone).attach(back)
}

/**
 * Over-ear DJ headphones: a band over the crown and a cup on each ear with a lime ring,
 * parented to the head bone. Sized from the head itself. Call on a fresh actor (at the
 * origin, unrotated).
 */
export function addHeadphones(a: Actor, lime: THREE.Color) {
  a.obj.updateMatrixWorld(true)
  let head: THREE.Bone | null = null
  a.obj.traverse((o) => {
    if ((o as THREE.Bone).isBone && o.name === 'Head') head = o as THREE.Bone
  })
  if (!head) return
  // the head's extent, from the skinned vertices near the top of the body
  const box = new THREE.Box3().setFromObject(a.obj)
  const v = new THREE.Vector3()
  const hb = new THREE.Box3()
  a.obj.traverse((o) => {
    const m = o as THREE.SkinnedMesh
    if (!m.isSkinnedMesh) return
    const p = m.geometry.attributes.position
    for (let i = 0; i < p.count; i += 2) {
      m.getVertexPosition(i, v).applyMatrix4(m.matrixWorld)
      if (v.y > box.max.y - 0.3) hb.expandByPoint(v)
    }
  })
  if (hb.isEmpty()) return
  const c = hb.getCenter(new THREE.Vector3())
  const half = (hb.max.x - hb.min.x) / 2
  const dark = new THREE.MeshStandardMaterial({ color: 0x111113, roughness: 0.5, metalness: 0.2 })
  const ring = new THREE.MeshBasicMaterial({ color: lime.clone().multiplyScalar(0.9), toneMapped: false })
  const g = new THREE.Group()
  // band: a half ring over the crown, from ear to ear
  const band = new THREE.Mesh(new THREE.TorusGeometry(half + 0.02, 0.022, 6, 24, Math.PI), dark)
  band.position.set(c.x, c.y - 0.01, c.z)
  g.add(band)
  for (const sx of [-1, 1]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.06, 16).rotateZ(Math.PI / 2), dark)
    cup.position.set(c.x + sx * (half + 0.02), c.y - 0.04, c.z)
    const glow = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 6, 20).rotateY(Math.PI / 2), ring)
    glow.position.set(c.x + sx * (half + 0.055), c.y - 0.04, c.z)
    g.add(cup, glow)
  }
  a.obj.add(g)
  a.obj.updateMatrixWorld(true)
  for (const part of [...g.children]) (head as THREE.Bone).attach(part)
  g.removeFromParent()
}

/** Guest look for a clone of the Suit character: its own materials, recoloured so it never reads as crew. */
export function dressGuest(a: Actor, recolor: Record<string, THREE.Color>) {
  a.obj.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (!mesh.isMesh) return
    const mats = (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).map((m) => {
      const c = recolor[m.name]
      if (!c) return m
      const std = (m as THREE.MeshStandardMaterial).clone()
      std.color.copy(c)
      std.emissive?.set(0)
      return std
    })
    mesh.material = Array.isArray(mesh.material) ? mats : mats[0]
  })
}

export type CrowdBody = {
  /** plain (non-skinned) geometry, colours baked in as vertex colours, about 1.75 m tall, facing +z */
  geo: THREE.BufferGeometry
  /** the raised hand (for a phone), in the same space */
  hand: THREE.Vector3
}

const texPixels = new WeakMap<object, ImageData>()
function pixels(tex: THREE.Texture): ImageData | null {
  const img = tex.image as CanvasImageSource & { width: number; height: number }
  if (!img?.width) return null
  let d = texPixels.get(img)
  if (!d) {
    const c = document.createElement('canvas')
    c.width = img.width
    c.height = img.height
    const g = c.getContext('2d', { willReadFrequently: true })!
    g.drawImage(img, 0, 0)
    d = g.getImageData(0, 0, c.width, c.height)
    texPixels.set(img, d)
  }
  return d
}

/**
 * A still copy of a character held in one frame of a clip, for the far crowd: the pose is
 * baked into the vertices, the colours into vertex colours (so every body shares one
 * material), and the mesh is simplified to `ratio` of its triangles — at crowd distance
 * the difference doesn't show, and a thousand of them stay cheap to draw.
 */
export async function bakeBody(src: GLTF, clip: string, at: number, ratio: number, recolor: Record<string, THREE.Color> = {}): Promise<CrowdBody> {
  const a = makeActor(src, 1.75)
  const action = a.actions[clip]
  if (action) {
    action.play()
    action.time = at * action.getClip().duration
  }
  a.mixer.update(0)
  a.obj.updateMatrixWorld(true)

  const pos: number[] = []
  const col: number[] = []
  const idx: number[] = []
  const v = new THREE.Vector3()
  const c = new THREE.Color()
  a.obj.traverse((o) => {
    const m = o as THREE.SkinnedMesh
    if (!m.isSkinnedMesh) return
    const mat = (Array.isArray(m.material) ? m.material[0] : m.material) as THREE.MeshStandardMaterial
    const geo = m.geometry
    const p = geo.attributes.position
    const uv = geo.attributes.uv
    const px = mat.map && uv ? pixels(mat.map) : null
    const base = pos.length / 3
    for (let i = 0; i < p.count; i++) {
      m.getVertexPosition(i, v)
      v.applyMatrix4(m.matrixWorld)
      pos.push(v.x, v.y, v.z)
      if (recolor[mat.name]) c.copy(recolor[mat.name])
      else if (px) {
        const x = Math.min(px.width - 1, Math.floor((((uv.getX(i) % 1) + 1) % 1) * px.width))
        const y = Math.min(px.height - 1, Math.floor((((uv.getY(i) % 1) + 1) % 1) * px.height))
        const o4 = (y * px.width + x) * 4
        c.setRGB(px.data[o4] / 255, px.data[o4 + 1] / 255, px.data[o4 + 2] / 255, THREE.SRGBColorSpace).multiply(mat.color)
      } else c.copy(mat.color)
      col.push(c.r, c.g, c.b)
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) idx.push(base + geo.index.getX(i))
    else for (let i = 0; i < p.count; i++) idx.push(base + i)
  })

  // weld first: the models are split along texture seams, which the simplifier won't
  // collapse; with only position and colour left, most of those seams disappear
  const raw = new THREE.BufferGeometry()
  raw.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3))
  raw.setAttribute('color', new THREE.BufferAttribute(new Float32Array(col), 3))
  raw.setIndex(new THREE.BufferAttribute(new Uint32Array(idx), 1))
  const geo = mergeVertices(raw, 1e-4)
  raw.dispose()
  const P = geo.attributes.position.array as Float32Array
  const C = geo.attributes.color.array as Float32Array
  const I = Uint32Array.from(geo.index!.array)
  await MeshoptSimplifier.ready
  const target = Math.max(3, Math.floor((I.length * ratio) / 3) * 3)
  const [kept] = MeshoptSimplifier.simplifyWithAttributes(I, P, 3, C, 3, [0.5, 0.5, 0.5], null, target, 0.03, ['Permissive'])
  geo.setIndex(new THREE.BufferAttribute(kept, 1))
  geo.deleteAttribute('normal')
  geo.computeVertexNormals()
  geo.computeBoundingSphere()

  // the higher wrist is the raised hand
  const hand = new THREE.Vector3(0.2, 1.3, 0)
  let best = -Infinity
  a.obj.traverse((o) => {
    if ((o as THREE.Bone).isBone && /^Wrist/.test(o.name)) {
      o.getWorldPosition(v)
      if (v.y > best) {
        best = v.y
        hand.copy(v)
      }
    }
  })
  return { geo, hand }
}
