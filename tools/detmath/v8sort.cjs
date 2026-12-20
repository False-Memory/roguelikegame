// V8's Array.prototype.sort for short arrays (third_party/v8/builtins/array-sort.tq: TimSort; arrays shorter than
// 64 are one run: CountAndMakeRun, then BinaryInsertionSort). Written out so a random comparator consumes the same
// draws in the same order as V8. Test: 200,000 sorts of length 2..8 with a seeded random comparator.
// That file of V8 comes from Python's list sort. The notices this code has to carry: THIRD_PARTY_NOTICES.md here.
'use strict'
function v8ShortSort(a, cmp) {
  const n = a.length
  if (n < 2) return a
  // CountAndMakeRun(0, n)
  let run = 2
  let order = cmp(a[1], a[0])
  const desc = order < 0
  let prev = a[1]
  for (let i = 2; i < n; i++) {
    const cur = a[i]
    order = cmp(cur, prev)
    if (desc) { if (order >= 0) break } else if (order < 0) break
    prev = cur; run++
  }
  if (desc) for (let lo = 0, hi = run - 1; lo < hi; lo++, hi--) { const t = a[lo]; a[lo] = a[hi]; a[hi] = t }
  // BinaryInsertionSort(0, run, n)
  for (let start = run; start < n; start++) {
    const pivot = a[start]
    let left = 0, right = start
    while (left < right) {
      const mid = left + ((right - left) >> 1)
      if (cmp(pivot, a[mid]) < 0) right = mid; else left = mid + 1
    }
    for (let p = start; p > left; p--) a[p] = a[p - 1]
    a[left] = pivot
  }
  return a
}
const mk = s => () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
let bad = 0, drawsBad = 0, N = 0
for (let trial = 0; trial < 200000; trial++) {
  const n = 2 + trial % 7, base = Array.from({ length: n }, (_, i) => i - 2)
  const r1 = mk(trial), r2 = mk(trial); let d1 = 0, d2 = 0
  const A = base.slice().sort(() => { d1++; return r1() - .5 })
  const B = v8ShortSort(base.slice(), () => { d2++; return r2() - .5 })
  N++; if (A.join() !== B.join()) bad++; if (d1 !== d2) drawsBad++
}
console.log('V8 sort vs written-out short TimSort, random comparator:', N, 'sorts, order differences', bad, ', draw-count differences', drawsBad)
module.exports = { v8ShortSort }
