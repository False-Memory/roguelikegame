'use strict'
// Writes godot/data/sound/sounds.json and music.json from the JavaScript game's sound engine (src/sound/sound.js): every sound
// effect as data (bus, level, polyphony, the layers it is made of), the six ambience beds, and the tables that say
// which sound an event plays (weapon classes, pickups, interface kinds, storm looks), plus the settings' defaults.
// A new sound is added to that file as data; the port's renderer (godot/view/audio/sound_synth.gd) reads it.
//
//   node tests/godot/ref/sound_data.cjs [root of a JavaScript checkout] [--check]
//
// sndRegister fills in each sound's defaults, its seed (from its name) and its length; they are written out as
// numbers so the port does not recompute them. music.json holds the music (src/sound/music.js): the recorded tracks
// and which piece plays them, and for the music made in code its modes, instruments, pieces and rhythms. With --check it writes nothing and fails when the file differs.
const vm = require('vm'), fs = require('fs'), path = require('path')
const args = process.argv.slice(2), check = args.includes('--check')
const root = path.resolve(args.find(a => !a.startsWith('--')) || path.join(__dirname, '../../..'))
const out = path.join(__dirname, '../../../godot/data/sound/sounds.json')
const outMusic = path.join(__dirname, '../../../godot/data/sound/music.json')

exports.load = function load(rootDir) {
  const ctx = { console, Math, Object, Array, Set, Map, JSON, Number, String, Infinity, NaN, Float32Array,
    setTimeout() {}, addEventListener() {}, requestAnimationFrame() {}, performance: { now: () => 0 },
    localStorage: { getItem() { return null }, setItem() {} }, document: { addEventListener() {}, hidden: false } }
  ctx.window = ctx
  vm.createContext(ctx)
  vm.runInContext(fs.readFileSync(path.join(rootDir, 'src/sound/sound.js'), 'utf8'), ctx, { filename: 'sound.js' })
  return { ctx, src: vm.runInContext(`({sndDefs,sndDefaults,sndAmbs,sndClassOf,sndPickNames,sndUiNames,sndStormLook,
    sndPenta,sndBellParts,sndGongParts,sndRingParts,sndSet,sndCap,sndSR,sndRenderOne})`, ctx) }
}
if (require.main !== module) return

const { src } = exports.load(root)
const KEYS = ['bus', 'vol', 'min', 'prio', 'poly', 'pitch', 'var', 'peak', 'len', 'seed', 'loop']
const sounds = {}
for (const [name, d] of Object.entries(src.sndDefs)) {
  const s = {}
  for (const k of KEYS) if (d[k] !== undefined) s[k] = d[k]
  if (d.layers) s.layers = JSON.parse(JSON.stringify(d.layers))
  sounds[name] = s
}
src.sndAmbs.forEach((a, i) => { sounds['amb' + i].bed = JSON.parse(JSON.stringify(a.bed)) })
const data = {
  about: 'Written by tests/godot/ref/sound_data.cjs from the JavaScript game (src/sound/sound.js). Do not edit by hand: run it again.',
  sample_rate: src.sndSR,
  voices: src.sndCap,
  settings: JSON.parse(JSON.stringify(src.sndSet)),
  parts: { bell: src.sndBellParts, gong: src.sndGongParts, ring: src.sndRingParts },
  sounds,
  ambience: src.sndAmbs.map((a, i) => ({ sound: 'amb' + i, every: a.every, details: a.det })),
  weapon_class: Object.assign({}, src.sndClassOf),
  pick: Object.assign({}, src.sndPickNames),
  ui: Object.assign({}, src.sndUiNames),
  storm_look: Object.assign({}, src.sndStormLook),
  penta: src.sndPenta.slice(),
  guqin: ['w_gq0', 'w_gq1', 'w_gq2', 'w_gq3', 'w_gq4', 'w_gq5', 'w_gq6'],
}
const mctx = { console, Math, Object, Array, Set, Map, JSON, Number, String, Infinity, NaN, Float32Array, performance: { now: () => 0 } }
vm.createContext(mctx)
vm.runInContext(fs.readFileSync(path.join(root, 'src/sound/music.js'), 'utf8'), mctx, { filename: 'music.js' })
const m = JSON.parse(vm.runInContext(`JSON.stringify({musSR,musModes,musIns,musTrials,musBase,musRh,musSteps,musAccIns,musMaps,musTfs,musCap,musAhead,musCompose})`, mctx))
const lobbyTrack = vm.runInContext('musRecording("lobby")', mctx)
const musicData = {
  about: 'Written by tests/godot/ref/sound_data.cjs from the JavaScript game (src/sound/music.js). Do not edit by hand: run it again.',
  tracks: { lobby: lobbyTrack, stages: m.musMaps,
    masters: Array.from(vm.runInContext('musMaps.map((_, i) => musRecording("master:" + i))', mctx)),
    bloodmoon: vm.runInContext('musRecording("bloodmoon")', mctx) },
  sample_rate: m.musSR, voices: m.musCap, ahead: m.musAhead, compose: m.musCompose,
  modes: m.musModes, instruments: m.musIns, pitched: ['qin', 'zheng', 'pipa', 'dizi', 'xiao', 'erhu', 'bell'],
  stages: m.musTrials, base: m.musBase, rhythms: m.musRh, steps: m.musSteps, acc_instrument: m.musAccIns, transforms: m.musTfs,
}
const pitched = Object.keys(vm.runInContext('musPitched', mctx))
if (pitched.join() !== musicData.pitched.join()) throw new Error('musPitched changed: ' + pitched.join())
let bad = 0
for (const [file, obj] of [[out, data], [outMusic, musicData]]) {
  const text = JSON.stringify(obj, null, 1) + '\n'
  if (check) {
    const now = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : ''
    if (now !== text) { console.log('FAIL ' + path.basename(file) + ' differs from the game: run node tests/godot/ref/sound_data.cjs'); bad++ }
    else console.log('OK ' + path.basename(file) + ' matches the game')
  } else {
    fs.writeFileSync(file, text)
    console.log('wrote ' + file)
  }
}
if (bad) process.exit(1)
