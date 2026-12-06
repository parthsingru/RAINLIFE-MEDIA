/**
 * The venue's people: CC0 characters from Quaternius' "Ultimate Modular Men Pack"
 * (public/models/crowd, slimmed by scripts/slim-models.mjs). Four casual guests are cloned
 * for the crowd and the walk-in; the Suit character is dressed as RAINLIFE MEDIA crew.
 * If the files fail to load in time the venue keeps its code-built silhouettes.
 */
import * as THREE from 'three'
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js'

const FILES = ['Casual_2', 'Casual_Hoodie', 'Punk', 'Beach', 'Suit'] as const
export type CastLib = { guests: GLTF[]; staff: GLTF }

export async function loadCast(base: string, timeoutMs = 12000): Promise<CastLib | null> {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder)
  const all = Promise.all(FILES.map((n) => loader.loadAsync(`${base}models/crowd/${n}.glb`)))
  try {
    const res = await Promise.race([all, new Promise<null>((r) => setTimeout(() => r(null), timeoutMs))])
    if (!res) return null
    return { guests: res.slice(0, 4), staff: res[4] }
  } catch {
    return null
  }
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
  const box = new THREE.Box3().setFromObject(obj)
  obj.scale.multiplyScalar(height / Math.max(0.01, box.max.y - box.min.y))
  // skinned bounds don't follow the pose, so give each part a roomy sphere from its bind
  // pose instead of switching culling off: people behind the camera then cost nothing
  obj.traverse((o) => {
    const m = o as THREE.SkinnedMesh
    if (!m.isSkinnedMesh) return
    if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere()
    m.boundingSphere = m.geometry.boundingSphere!.clone()
    m.boundingSphere.radius *= 1.6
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

/**
 * Original logo patches on the chest and back, parented to the chest bone so they move with
 * the body. Call on a fresh actor (still at the origin, unrotated).
 */
export function addLogoPatches(a: Actor, logo: THREE.Texture) {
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
  a.obj.add(front, back)
  a.obj.updateMatrixWorld(true)
  ;(chest as THREE.Bone).attach(front)
  ;(chest as THREE.Bone).attach(back)
}
