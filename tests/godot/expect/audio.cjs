'use strict'
// Node side of the suite "audio" (the sound effects and the music made in code).
//   prepare(genDir)  renders every sound effect (every variant) with the JavaScript game's own sndRenderOne and
//                    writes them as 16-bit samples into gen/snd/<name>.<variant>.pcm, and the same for a set of
//                    music notes (musRender) into gen/mus/, and the notes a few pieces compose (musDeck, musFill)
//                    into gen/mus/<piece>.txt. godot/tests/audio/ renders its own and compares them sample by sample.
//   expect()         the CHECK values: how many renders were compared.
const fs = require('fs'), path = require('path'), vm = require('vm')
const ROOT = path.resolve(__dirname, '..', '..', '..')

const q16 = a => { const b = Buffer.alloc(a.length * 2); for (let i = 0; i < a.length; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, a[i])) * 32767), i * 2); return b }

// The music notes the test renders: every instrument at a few pitches and every variant it has.
const NOTES = [['qin', 50, 0], ['qin', 57, 1], ['qin', 62, 2], ['qin', 45, 3], ['zheng', 62, 0], ['zheng', 74, 1],
  ['pipa', 64, 0], ['pipa', 69, 1], ['dizi', 79, 0], ['xiao', 67, 0], ['erhu', 69, 5], ['erhu', 64, 3], ['bell', 86, 0],
  ['fdrum', 36, 0], ['fdrum', 36, 1], ['bdrum', 36, 0], ['bdrum', 36, 1], ['wood', 36, 0], ['wood', 36, 1],
  ['gong', 36, 0], ['gong', 36, 1]]
// The pieces whose composition is compared, and for how long (seconds).
const PIECES = [['results', 120], ['win:0', 20], ['lose:3', 20], ['win:5', 20], ['lose:1', 20], ['trial:2', 90], ['master:4', 60], ['ascent:1', 60], ['lobby', 90]]

function music() {
  const ctx = { console, Math, Object, Array, Set, Map, JSON, Number, String, Infinity, NaN, Float32Array, performance: { now: () => 0 } }
  vm.createContext(ctx)
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/sound/music.js'), 'utf8'), ctx, { filename: 'music.js' })
  return ctx
}

exports.prepare = dir => {
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(path.join(dir, 'snd'), { recursive: true })
  fs.mkdirSync(path.join(dir, 'mus'), { recursive: true })
  const { src } = require('../ref/sound_data.cjs').load(ROOT)
  const list = []
  for (const [name, d] of Object.entries(src.sndDefs)) {
    for (let v = 0; v < (d.var || 1); v++) {
      fs.writeFileSync(path.join(dir, 'snd', `${name}.${v}.pcm`), q16(src.sndRenderOne(d, v)))
      list.push(`${name}\t${v}`)
    }
  }
  fs.writeFileSync(path.join(dir, 'snd', 'list.txt'), list.join('\n'))
  const m = music()
  m.__notes = NOTES
  const notes = []
  for (const [ins, mi, v] of NOTES) {
    m.__n = [ins, mi, v]
    const a = vm.runInContext('musRender(__n[0],__n[1],__n[2])', m)
    fs.writeFileSync(path.join(dir, 'mus', `${ins}.${mi}.${v}.pcm`), q16(a))
    notes.push(`${ins}\t${mi}\t${v}`)
  }
  fs.writeFileSync(path.join(dir, 'mus', 'notes.txt'), notes.join('\n'))
  const pieces = []
  for (const [key, secs] of PIECES) {
    m.__k = [key, secs]
    const lines = vm.runInContext(`(()=>{const dk=musDeck(__k[0],0),out=[];let g=0
      while(dk.barT<__k[1]&&!dk.done&&g++<500){musBar(dk);for(const e of dk.q)out.push([e.t.toFixed(6),e.ins,e.m,e.v.toFixed(6),e.vr,e.dur.toFixed(6),e.pan,e.pr].join(' '));dk.q.length=0}
      return out})()`, m)
    fs.writeFileSync(path.join(dir, 'mus', key.replace(':', '_') + '.txt'), lines.join('\n'))
    pieces.push(`${key}\t${secs}`)
  }
  fs.writeFileSync(path.join(dir, 'mus', 'pieces.txt'), pieces.join('\n'))
}

exports.expect = () => {
  const { src } = require('../ref/sound_data.cjs').load(ROOT)
  let n = 0
  for (const d of Object.values(src.sndDefs)) n += d.var || 1
  return { 'sound_renders': String(n), 'music_notes': String(NOTES.length), 'music_pieces': String(PIECES.length) }
}
