'use strict'
// Writes godot/data/fight/arts.json from the JavaScript game's arsenal (src/weapons/arts.js and artsx0-4.js):
// every weapon, passive and inscription in the game's own order (the order decides the card pool), the unions,
// the boons, and what each passive changes on the hero, with the stat names the port uses.
//
//   node tests/godot/ref/arts_data.cjs [root of a JavaScript checkout] [--check]
//
// Not read from the game, so --check cannot see them change: Golden Shield's ward rule, Dew of Life's heal, the
// boons' payouts and the deal's weights below are copied by hand from artPassiveMods.shield, artPassiveAfter,
// artBoonList and artWeight. Compare them by eye when those change.
//
// With --check it writes nothing and fails when the file in the port differs from what the game says now.
const vm = require('vm'), fs = require('fs'), path = require('path')
const args = process.argv.slice(2), check = args.includes('--check')
const root = path.resolve(args.find(a => !a.startsWith('--')) || path.join(__dirname, '../../..'))
const out = path.join(__dirname, '../../../godot/data/fight/arts.json')

const ctx = { console, Math, Object, Array, Set, Map, JSON, Number, String, Infinity, NaN, setTimeout() {}, addEventListener() {},
  localStorage: { getItem() { return null } }, document: {} }
ctx.window = ctx
vm.createContext(ctx)
for (const f of ['arts.js', 'artsx0.js', 'artsx1.js', 'artsx2.js', 'artsx3.js', 'artsx4.js'])
  vm.runInContext(fs.readFileSync(path.join(root, 'src/weapons', f), 'utf8'), ctx, { filename: f })

const snake = s => s.replace(/[A-Z]/g, c => '_' + c.toLowerCase())
const mods = list => list.map(([stat, op, value]) => [snake(stat), op, value])
const plain = o => { const r = {}; for (const k in o) if (typeof o[k] !== 'function') r[k] = o[k]; return r }
const src = vm.runInContext('({arts,fusions,artPassiveMods,artPassiveAfter,artBoonList,artWardArts})', ctx)

// A passive's change: the same list at every level ("each"), one list per level ("levels"), or the ward rule.
const passives = {}
for (const [id, m] of Object.entries(src.artPassiveMods)) {
  if (Array.isArray(m)) passives[id] = { each: mods(m) }
  else if (id === 'shield') passives[id] = { ward: { start: 17, per_level: -2, none: 99, keep: 0.85 } }
  else {
    const levels = []
    for (let lv = 1; lv <= src.arts[id].max; lv++) levels.push(mods(m(lv)))
    passives[id] = { levels }
  }
}
// What a passive does besides its stats, as data the port reads (artPassiveAfter).
const after = Object.keys(src.artPassiveAfter)
if (after.join() !== 'dew,shield') throw new Error('artPassiveAfter changed: ' + after.join())
passives.dew.heal = 45
for (const a of Object.values(src.arts)) if (a.kind === 'passive' && !passives[a.id]) throw new Error('no passive entry for ' + a.id)

const data = {
  about: 'Written by tests/godot/ref/arts_data.cjs from the JavaScript game. Do not edit by hand: run it again.',
  arts: Object.values(src.arts).map(plain),
  unions: src.fusions.map(plain),
  boons: src.artBoonList.map(plain),
  boon_gain: { ginseng: { heal: 30 }, pouch: { jade: 5 }, stone: { stones: 1 } },
  passives,
  ward_arts: [...src.artWardArts],
  deal: { hand: 3, owned: 3, new_inscription: 1.2, new_hero_only: 1.6, new: 1, awaits: 3, awakener_owned: 1.5,
    awakener_new: 1, union_part: 1.5 }
}
const text = JSON.stringify(data, null, 1) + '\n'
if (check) {
  const now = fs.existsSync(out) ? fs.readFileSync(out, 'utf8') : ''
  if (now !== text) { console.log('arts.json differs from the JavaScript game: run tests/godot/ref/arts_data.cjs'); process.exit(1) }
  console.log('arts.json matches the JavaScript game')
} else {
  fs.writeFileSync(out, text)
  console.log('wrote', out, data.arts.length, 'arts,', data.unions.length, 'unions')
}
