// Micro-benchmarks, twin of ../proj/micro.gd: one operation 1e6 times. Works in Node (require) and in a page.
'use strict'
function microRun(label, now) {
  const N = 1000000
  const arr = new Float64Array(1024), iarr = new Int32Array(1024), varr = [], objs = []
  for (let i = 0; i < 1024; i++) { arr[i] = i * 0.5; iarr[i] = i; varr.push(i * 0.5) }
  for (let i = 0; i < 256; i++) objs.push({ x: 1.5, y: 2.5 })
  const self = { arr, m_f: 1.0, dict: { x: 1.5 }, map: new Map([['x', 1.5]]) }
  function f_add(v) { return v + 1.0 }
  const lam = v => v + 1.0
  const T = {
    empty() { let s = 0; for (let i = 0; i < N; i++) {} return s },
    empty_while() { let s = 0, i = 0; while (i < N) i++; return s },
    empty_range() { let s = 0; for (let i = 0; i < N; i++) {} return s },
    local_add() { let s = 0; for (let i = 0; i < N; i++) s += 1.0; return s },
    madd() { let s = 0; for (let i = 0; i < N; i++) s = s * 0.999 + 1.0; return s },
    int_and() { let k = 0; for (let i = 0; i < N; i++) k += i & 1023; return k },
    pread_local() { let s = 0; const a = self.arr; for (let i = 0; i < N; i++) s += a[i & 1023]; return s },
    pread_member() { let s = 0; for (let i = 0; i < N; i++) s += self.arr[i & 1023]; return s },
    pwrite_member() { let s = 0; for (let i = 0; i < N; i++) { self.arr[i & 1023] = s; s += 1.0 } return s },
    pwrite_local_detached() { let s = 0; const a = self.arr; for (let i = 0; i < N; i++) { a[i & 1023] = s; s += 1.0 } return s },
    pint_read() { let k = 0; for (let i = 0; i < N; i++) k += iarr[i & 1023]; return k },
    member_float() { let s = 0; for (let i = 0; i < N; i++) s += self.m_f; return s },
    typed_call() { let s = 0; for (let i = 0; i < N; i++) s += f_add(1.0); return s },
    static_call() { let s = 0; for (let i = 0; i < N; i++) s += f_add(1.0); return s },
    lambda_call() { let s = 0; for (let i = 0; i < N; i++) s += lam(1.0); return s },
    dict_read() { let s = 0; for (let i = 0; i < N; i++) s += self.dict['x']; return s },
    tdict_read() { let s = 0; for (let i = 0; i < N; i++) s += self.map.get('x'); return s },
    obj_field() { let s = 0; for (let i = 0; i < N; i++) s += objs[i & 255].x; return s },
    obj_field_local() { let s = 0; const o = objs; for (let i = 0; i < N; i++) { const e = o[i & 255]; s += e.x } return s },
    varray_read() { let s = 0; for (let i = 0; i < N; i++) s += varr[i & 1023]; return s },
    tarray_read() { let s = 0; for (let i = 0; i < N; i++) s += varr[i & 1023]; return s },
    sqrt() { let s = 0; for (let i = 0; i < N; i++) s += Math.sqrt(i); return s },
    absf() { let s = 0; for (let i = 0; i < N; i++) s += Math.abs(i - 5.0); return s },
    floori() { let k = 0; for (let i = 0; i < N; i++) k += Math.floor(i * 0.37); return k },
    branch() { let s = 0; for (let i = 0; i < N; i++) { if ((i & 3) === 0) s += 1.0; else s -= 0.5 } return s },
    dist2() { let s = 0; const a = self.arr, px = 3.0, py = 4.0; for (let i = 0; i < N; i++) { const dx = a[i & 1023] - px, dy = a[(i + 7) & 1023] - py; if (dx * dx + dy * dy < 400.0) s += 1.0 } return s },
    vec2() { let s = 0; const v = { x: 1, y: 2 }; for (let i = 0; i < N; i++) { const w = { x: v.x * 0.5 + 1, y: v.y * 0.5 + 1 }; s += w.x } return s },
  }
  let out = '', base = 0
  for (let rep = 0; rep < 2; rep++) for (const nm of Object.keys(T)) { // first pass warms the JIT; second is printed
    const t0 = now(), r = T[nm](), ms = now() - t0
    if (nm === 'empty') base = ms
    if (rep === 1) out += `${label} micro ${nm.padEnd(22)} total_ms=${ms.toFixed(2).padStart(8)} ns_per_op_minus_loop=${((ms - base) * 1e6 / N).toFixed(2).padStart(7)} (r=${Math.round(r)})\n`
  }
  return out
}
if (typeof module !== 'undefined') module.exports = { microRun }
if (typeof module !== 'undefined' && require.main === module) process.stdout.write(microRun('NODE', () => performance.now()))
