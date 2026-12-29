'use strict'
// The shapes of the Meridian Chart's six branches (the owner, 21 December 2026: "keep the unique pathing of each
// branch ... but have it all fit within a certain large arbitrary hexagonal region", and fill it "with out much gaps",
// after the Path of Exile's passive tree). Used by make_chart.cjs.
//
// The chart lies on a triangular lattice inside one large hexagon whose corners point along the six branches. Each
// branch owns the kite-shaped sixth of the hexagon around its axis (its corner, and half of each edge beside it);
// the lines between two kites are left empty but for the points the two branches share. On the lattice every link
// joins two neighbouring places, so no two links ever cross and every link is the same length.
//
// A branch is drawn in its own frame: x' along its axis from the origin (in lattice steps), and a lane: 0 is the
// axis, +1, +2 ... the lanes towards the next branch (clockwise), -1, -2 ... towards the one before. Lane l holds
// places at x' = whole numbers on even lanes, halves on odd ones, from just past 1.5 |l| out to N - |l| / 2. A place
// is written c(x', lane). The moves between neighbours: f forward (x' + 1), b back, d and D to the next lane
// (x' + 1/2 and x' - 1/2), u and U to the lane before (x' + 1/2 and x' - 1/2).

// The hexagon: N steps from the origin to a corner; a step is S chart units (pixels at zoom 1).
const N = 13, S = 50
const MOVES = { f: [1, 0], b: [-1, 0], d: [0.5, 1], D: [-0.5, 1], u: [0.5, -1], U: [-0.5, -1] }
// Around a place, in turn (each next to the one before): forward, the next lane forward, the next lane back, back,
// the lane before back, the lane before forward.
const RING = ['f', 'd', 'D', 'b', 'U', 'u']

const key = (x, l) => x + ',' + l
const inside = (x, l) => { const k = Math.abs(l); return x > 1.5 * k && x <= N - k / 2 && Number.isInteger(x - l / 2) }
// The line between this branch and the next (lane > 0) or the one before (lane < 0): x' = 1.5 |lane|.
const onEdge = (x, l) => l !== 0 && x === 1.5 * Math.abs(l) && x <= N - Math.abs(l) / 2

// One branch's drawing: its places (kind 'o' a minor point, 'M' a major point, 'K' the keystone) and links.
function Shape(name) {
  const cells = new Map(), links = []
  const sh = {
    name, cells, links,
    c: (x, l) => {
      if (!inside(x, l)) throw new Error(name + ': c(' + x + ', ' + l + ') is outside the branch')
      const k = key(x, l)
      if (!cells.has(k)) cells.set(k, { x, l, kind: 'o' })
      return k
    },
    kind: (k, kind) => { cells.get(k).kind = kind; return k },
    link: (p, q) => {
      const a = cells.get(p), b = cells.get(q)
      if (!a || !b) throw new Error(name + ': link to an unknown place ' + p + ' ' + q)
      if (!Object.values(MOVES).some(([dx, dl]) => a.x + dx === b.x && a.l + dl === b.l)) throw new Error(name + ': ' + p + ' and ' + q + ' are not neighbours')
      if (!links.some(([s, t]) => (s === p && t === q) || (s === q && t === p))) links.push([p, q])
    },
    // A path of moves from place k; each place it reaches is linked to the one before. The last place.
    path: (k, moves) => {
      let at = k
      for (const m of moves) {
        const p = cells.get(at), [dx, dl] = MOVES[m]
        const next = sh.c(p.x + dx, p.l + dl)
        sh.link(at, next)
        at = next
      }
      return at
    },
    // A wheel: the six places round centre k (a major point), linked in a ring (but for the link after `open`, a
    // move from the centre), the centre linked to the places of the ring at the moves in `hub`; entry (a place next
    // to the ring) is linked to the first of the ring it touches. The ring's places, in RING's order.
    wheel: (k, entry, hub, open) => {
      const p = cells.get(k) || cells.get(sh.c(...k.split(',').map(Number)))
      sh.kind(k, 'M')
      const ring = RING.map(m => sh.c(p.x + MOVES[m][0], p.l + MOVES[m][1]))
      ring.forEach((r, i) => { if (RING[i] !== open) sh.link(r, ring[(i + 1) % 6]) })
      for (const h of hub) sh.link(k, ring[RING.indexOf(h)])
      if (entry) {
        const e = cells.get(entry)
        const near = ring.find(r => { const q = cells.get(r); return Object.values(MOVES).some(([dx, dl]) => e.x + dx === q.x && e.l + dl === q.l) })
        if (!near) throw new Error(name + ': ' + entry + ' does not touch the wheel at ' + k)
        sh.link(entry, near)
      }
      return ring
    },
  }
  return sh
}

// The mirror of a move across the axis.
const FLIP = { f: 'f', b: 'b', d: 'u', u: 'd', D: 'U', U: 'D' }
const flip = moves => moves.split('').map(m => FLIP[m]).join('')

// ---- The six branches ----
// Each is built from the origin's neighbour c(1, 0), the branch's first place. s is a side (1 or -1).
const DRAW = [
  // Blade: a straight blade, its guard near the hilt, and paired wheels along it like the rings of a sword's tassel.
  sh => {
    const t = [sh.c(1, 0)]
    for (let i = 2; i <= 13; i++) t.push(sh.path(t[t.length - 1], 'f'))
    sh.kind(t[12], 'K')
    for (const s of [1, -1]) {
      const m = s > 0 ? x => x : flip
      sh.kind(sh.path(t[2], m('dd')), 'M')
      sh.path(t[1], m('d'))
      const a = sh.wheel(sh.c(6, 2 * s), t[5], m('D'))
      sh.path(a[s > 0 ? 1 : 5], m('df'))
      const e = sh.path(t[8], m('d'))
      const w = sh.wheel(sh.c(9.5, 3 * s), e, m('d'))
      sh.path(w[s > 0 ? 1 : 5], m('dD'))
      sh.path(t[11], m('d'))
      sh.path(sh.c(9.5, s), m('f'))
      sh.path(sh.c(4, 2 * s), m('f'))
    }
  },
  // Wind: three gusts streaming out side by side and curling the same way, eddies (wheels) spun off the outer one.
  sh => {
    const t = sh.path(sh.c(1, 0), 'fff')
    sh.kind(sh.path(t, 'dfdfdfdf'), 'K')
    sh.path(t, 'fffdfdfdf')
    sh.path(sh.c(3, 0), 'ufffffffdff')
    sh.wheel(sh.c(7.5, -3), sh.c(7.5, -1), 'U')
    sh.wheel(sh.c(10.5, -3), sh.c(10.5, -1), 'U')
    sh.path(sh.c(10, -4), 'U')
    sh.path(sh.c(4.5, -1), 'uf')
    sh.path(sh.c(6, -2), 'U')
    sh.path(sh.c(6, 2), 'D')
    sh.path(sh.c(7, 0), 'fff')
    sh.path(sh.c(9, 0), 'df')
    sh.path(sh.c(9, 4), 'd')
  },
  // Fortune: a string of coins (wheels, the cord through each coin's centre) winding to and fro, more coins hung
  // beside it.
  sh => {
    sh.wheel(sh.c(3, 0), sh.c(1, 0), 'bf')
    sh.wheel(sh.c(5.5, 1), sh.c(4, 0), 'bf')
    sh.wheel(sh.c(8, 0), sh.c(6.5, 1), 'Df')
    sh.wheel(sh.c(10.5, -1), sh.c(9, 0), 'Df')
    sh.kind(sh.path(sh.c(11.5, -1), 'df'), 'K')
    sh.wheel(sh.c(9.5, 3), sh.c(8.5, 1), 'U')
    sh.wheel(sh.c(6, -2), sh.c(5, 0), 'd')
    sh.wheel(sh.c(8.5, -3), sh.c(8.5, -1), 'd')
    sh.kind(sh.path(sh.c(6, 2), 'dd'), 'M')
    sh.path(sh.c(4.5, 1), 'D')
    sh.path(sh.c(5, -2), 'D')
    sh.kind(sh.path(sh.c(9, -4), 'U'), 'M')
  },
  // Sect: a staff leaning to one side, banners (major points) hung on its outer side, halls (wheels) on the other.
  sh => {
    sh.kind(sh.path(sh.c(1, 0), 'ffuffuffuffu'), 'K')
    sh.kind(sh.path(sh.c(4.5, -1), 'U'), 'M')
    sh.kind(sh.path(sh.c(7, -2), 'Uu'), 'M')
    sh.kind(sh.path(sh.c(9.5, -3), 'U'), 'M')
    sh.path(sh.c(9, -4), 'U')
    sh.path(sh.c(6, -2), 'U')
    sh.path(sh.c(10.5, -3), 'UU')
    sh.path(sh.c(8, -2), 'dff')
    sh.path(sh.c(10.5, -3), 'df')
    sh.wheel(sh.c(4.5, 1), sh.c(3, 0), 'b')
    sh.wheel(sh.c(7.5, 1), sh.c(5.5, 1), 'b')
    sh.wheel(sh.c(10, 2), sh.c(8.5, 1), 'b')
    sh.kind(sh.path(sh.c(7, 2), 'Dd'), 'M')
    sh.kind(sh.path(sh.c(9.5, 3), 'Dd'), 'M')
    sh.kind(sh.path(sh.c(10.5, 1), 'uf'), 'M')
    sh.path(sh.c(2, 0), 'd')
  },
  // Body: a sturdy trunk three lanes thick, its sides tied to the middle like rungs, broad wheels in pairs beside it.
  sh => {
    const t = [sh.c(1, 0)]
    for (let i = 2; i <= 13; i++) t.push(sh.path(t[t.length - 1], 'f'))
    sh.kind(t[12], 'K')
    for (const s of [1, -1]) {
      let at = sh.path(sh.c(2, 0), s > 0 ? 'd' : 'u')
      for (let x = 3.5; x <= 11.5; x++) { const n = sh.c(x, s); sh.link(at, n); at = n; if ((x - 0.5) % 2 === 0) sh.link(n, sh.c(x + 0.5, 0)) }
      sh.wheel(sh.c(7.5, 3 * s), sh.c(7.5, s), s > 0 ? 'D' : 'U')
      sh.wheel(sh.c(10.5, 3 * s), sh.c(10.5, s), s > 0 ? 'D' : 'U')
    }
  },
  // Spirit: a rising wisp: a wavering stem, a tendril curling away on either side and smaller curls inside them.
  sh => {
    const stem = sh.path(sh.c(1, 0), 'ffff')
    sh.kind(sh.path(stem, 'fufddfuufdf'), 'K')
    sh.kind(sh.path(sh.c(8, 0), 'f'), 'M')
    for (const s of [1, -1]) {
      const m = s > 0 ? x => x : flip
      sh.kind(sh.path(sh.c(4, 0), m('dddfdfdfuU')), 'M')
      sh.path(sh.c(5, 2 * s), m('ffdf'))
      sh.path(sh.c(9.5, 3 * s), m('Ub'))
      sh.path(sh.c(9.5, 5 * s), m('fD'))
    }
    sh.path(sh.c(6, 0), 'df')
    sh.path(sh.c(11.5, -1), 'f')
    sh.path(sh.c(9.5, 1), 'ff')
  },
]

// Every branch's shape, placed: { cells: [{id: 'b:x,l', b, x, l, kind, px, py}], links: [[id, id]], entry }, and
// the places on the lines between branches (shared(b, m): the place m steps of sqrt(3) out on the line between
// branch b and the next).
function shapes(CX, CY) {
  const out = []
  DRAW.forEach((draw, b) => {
    const sh = Shape('branch ' + b)
    draw(sh)
    const th = (b * 60 - 90) * Math.PI / 180
    const cells = [...sh.cells.entries()].map(([k, c]) => {
      const lx = c.x * S, ly = c.l * S * Math.sqrt(3) / 2
      return { id: b + ':' + k, b, x: c.x, l: c.l, kind: c.kind,
        px: Math.round(CX + lx * Math.cos(th) - ly * Math.sin(th)), py: Math.round(CY + lx * Math.sin(th) + ly * Math.cos(th)) }
    })
    out.push({ cells, links: sh.links.map(([p, q]) => [b + ':' + p, b + ':' + q]), entry: b + ':' + key(1, 0) })
  })
  return out
}
// The place on the line between branch b and the next, m lattice rows out (m * sqrt(3) steps from the origin).
function shared(CX, CY, b, m) {
  const th = (b * 60 - 90) * Math.PI / 180, lx = 1.5 * m * S, ly = m * S * Math.sqrt(3) / 2
  return { px: Math.round(CX + lx * Math.cos(th) - ly * Math.sin(th)), py: Math.round(CY + lx * Math.sin(th) + ly * Math.cos(th)) }
}

module.exports = { N, S, shapes, shared, inside, onEdge }
