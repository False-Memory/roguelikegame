// Run with node tools/check-model-seams.cjs. Only the body must be closed.
// UV seams need separate vertices, but both sides must follow the same bones.
const fs = require('node:fs')
const path = require('node:path')
const assert = require('node:assert/strict')
const THREE = require('../vendor/three.min.js')
global.window = { THREE }
global.self = global
require('../vendor/GLTFLoader.js')

async function check(file, budget) {
  const data = fs.readFileSync(file)
  // Skip browser image decoding while exercising the game's geometry and animation loader.
  const loader = new THREE.GLTFLoader()
  loader.register(parser => ({
    name: 'SkipMaterials',
    beforeRoot() {
      for (const mesh of parser.json.meshes) {
        for (const primitive of mesh.primitives) delete primitive.material
      }
    }
  }))
  const { scene, animations } = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.length), '')
  const mesh = scene.getObjectByProperty('isSkinnedMesh', true)
  const { index, attributes } = mesh.geometry
  const { position, skinIndex, skinWeight } = attributes
  const triangles = index.count / 3
  assert(triangles > 0 && triangles <= budget, file + ' triangle budget')

  const vertices = new Map()
  const ids = []
  for (let i = 0; i < position.count; i++) {
    const key = new THREE.Vector3().fromBufferAttribute(position, i).toArray().join(',')
    if (!vertices.has(key)) vertices.set(key, i)
    const first = vertices.get(key)
    ids.push(first)
    if (first === i) continue
    for (const attribute of [skinIndex, skinWeight]) {
      const read = j => new THREE.Vector4().fromBufferAttribute(attribute, j)
      assert(read(first).equals(read(i)), file + ' mismatched skin at ' + key)
    }
  }

  const edges = new Map()
  for (let i = 0; i < index.count; i += 3) {
    for (let j = 0; j < 3; j++) {
      const a = ids[index.getX(i + j)]
      const b = ids[index.getX(i + (j + 1) % 3)]
      const edge = Math.min(a, b) * position.count + Math.max(a, b)
      edges.set(edge, (edges.get(edge) || 0) + 1)
    }
  }
  const open = [...edges.values()].filter(count => count === 1).length
  assert.equal(open, 0, file + ' open edges')

  const mixer = new THREE.AnimationMixer(scene)
  const point = new THREE.Vector3()
  assert(animations.length > 0)
  for (const clip of animations) {
    mixer.clipAction(clip).play()
    mixer.update(clip.duration / 2)
    scene.updateMatrixWorld(true)
    for (let i = 0; i < position.count; i += 97) {
      mesh.boneTransform(i, point.fromBufferAttribute(position, i))
      assert(Number.isFinite(point.lengthSq()), file + ' invalid pose in ' + clip.name)
    }
    mixer.stopAllAction()
  }
  console.log(path.basename(file), triangles, 'triangles,', animations.length, 'clips checked')
}

async function main() {
  for (const [folder, pattern, budget] of [
    ['heroes', /\.glb$/, 29000],
    ['bosses/models', /^boss-.*\.glb$/, 42000]
  ]) {
    const dir = path.join(__dirname, '..', 'assets', folder)
    for (const file of fs.readdirSync(dir).filter(name => pattern.test(name))) {
      await check(path.join(dir, file), budget)
    }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
