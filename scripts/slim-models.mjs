// Turns the Quaternius source characters (models-src/quaternius/*.gltf, CC0, plus the
// women's suit from models-src/quaternius-women) into small GLBs
// for the venue intro: keeps only the animations the intro uses, removes unused data and
// compresses geometry + animation with meshopt.  Run: node scripts/slim-models.mjs
import { NodeIO } from '@gltf-transform/core'
import { ALL_EXTENSIONS } from '@gltf-transform/extensions'
import { dedup, joinPrimitives, meshopt, palette, prune, resample, weld } from '@gltf-transform/functions'
import { MeshoptEncoder } from 'meshoptimizer'
import { mkdirSync, copyFileSync, appendFileSync, statSync } from 'node:fs'

const SRC = 'models-src/quaternius'
const OUT = 'public/models/crowd'
const KEEP = new Set(['Idle', 'Idle_Neutral', 'Wave', 'Walk', 'Interact'])
const FILES = ['Casual_2', 'Casual_Hoodie', 'Punk', 'Beach', 'Suit', 'CrewF']
// where each source lives, when not models-src/quaternius/<name>.gltf
const SOURCES = { CrewF: 'models-src/quaternius-women/WomanSuit.glb' }
// characters whose named materials the venue recolours (they skip the palette merge)
const NAMED = new Set(['Suit', 'CrewF'])

// gltf-transform's join() skips skinned meshes; join each skinned mesh's primitives that
// share a material ourselves (safe: same node, same skin)
const joinSkinned = () => (doc) => {
  for (const mesh of doc.getRoot().listMeshes()) {
    const byMat = new Map()
    for (const p of mesh.listPrimitives()) {
      const k = p.getMaterial()
      if (!byMat.has(k)) byMat.set(k, [])
      byMat.get(k).push(p)
    }
    for (const prims of byMat.values()) {
      if (prims.length < 2) continue
      const common = prims[0].listSemantics().filter((s) => prims.every((p) => p.getAttribute(s)))
      for (const p of prims) for (const s of p.listSemantics()) if (!common.includes(s)) p.setAttribute(s, null)
      const joined = joinPrimitives(prims)
      for (const p of prims) {
        mesh.removePrimitive(p)
        p.dispose()
      }
      mesh.addPrimitive(joined)
    }
  }
}

await MeshoptEncoder.ready
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder })
mkdirSync(OUT, { recursive: true })
for (const name of FILES) {
  const doc = await io.read(SOURCES[name] ?? `${SRC}/${name}.gltf`)
  for (const anim of doc.getRoot().listAnimations()) {
    anim.setName(anim.getName().replace(/^.*\|/, '')) // the women's pack names them "CharacterArmature|Idle"
    if (!KEEP.has(anim.getName())) anim.dispose()
  }
  // no props: the pack's Suit character carries a pistol, which has no place at a RAINLIFE door
  for (const node of doc.getRoot().listNodes()) if (/pistol|gun|weapon/i.test(node.getName())) node.dispose()
  // palette: one small colour texture per character, so its parts share a material and can be joined into fewer draw calls
  // (the Suit keeps its named materials: the venue recolours them into the RAINLIFE crew look)
  const merge = NAMED.has(name) ? [] : [palette({ min: 2 }), joinSkinned()]
  await doc.transform(weld(), resample(), ...merge, dedup(), prune(), meshopt({ encoder: MeshoptEncoder, level: 'medium' }))
  await io.write(`${OUT}/${name}.glb`, doc)
  console.log(name, (statSync(`${OUT}/${name}.glb`).size / 1024).toFixed(0) + ' KB')
}
copyFileSync(`${SRC}/LICENSE.txt`, `${OUT}/LICENSE.txt`)
appendFileSync(
  `${OUT}/LICENSE.txt`,
  '\nCrewF: the "Suit" character from "Ultimate Modular Women Pack" by Quaternius (quaternius.com), April 2022.\n' +
    'Released CC0 by Quaternius; downloaded from Poly Pizza (https://poly.pizza/m/sOUciDsoVV), which lists it\n' +
    'under Creative Commons Attribution: credit Quaternius.\n',
)
