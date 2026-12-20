// Finds repeated code in the game's scripts. Read-only; prints a report.
//   node tools/dupes.cjs [repo] [--min N] [--json out.json]
// Two passes over a token stream with comments removed:
//   exact  : identical tokens
//   shape  : names -> I, numbers -> N, strings -> S (copy-paste-then-rename)
// plus: top-level functions declared in more than one script (one global scope, so the later one wins),
// and small functions whose bodies are identical under different names.
'use strict';
const fs = require('fs'), path = require('path');
const argv = process.argv.slice(2);
const root = argv[0] && !argv[0].startsWith('--') ? argv[0] : '.';
const MIN = +(argv[argv.indexOf('--min') + 1]) || 80;
const jsonOut = argv.includes('--json') ? argv[argv.indexOf('--json') + 1] : null;

const files = [];
(function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true })) {
  const p = path.join(d, e.name);
  if (e.isDirectory()) walk(p); else if (e.name.endsWith('.js')) files.push(p);
} })(path.join(root, 'src'));

const KW = new Set(('break case catch class const continue debugger default delete do else export extends finally for ' +
  'function if import in instanceof let new return super switch this throw try typeof var void while with yield ' +
  'true false null undefined of async await Math').split(' '));

function tokenize(src) {
  const out = []; let i = 0, line = 1; const n = src.length;
  const re = /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|`(?:\\[\s\S]|[^`\\])*`|'(?:\\.|[^'\\\n])*'|"(?:\\.|[^"\\\n])*"|0x[0-9a-fA-F]+|\d*\.?\d+(?:e[+-]?\d+)?|[A-Za-z_$][\w$]*|=>|===|!==|\*\*|&&|\|\||\?\?|\?\.|[+\-*/%&|^<>=!]=?|\+\+|--|\S/y;
  let prev = null;
  while (i < n) {
    re.lastIndex = i; const m = re.exec(src); if (!m) break;
    const t = m[0]; i = re.lastIndex;
    const nl = (t.match(/\n/g) || []).length;
    if (/^\s/.test(t) || t.startsWith('//') || t.startsWith('/*')) { line += nl; continue; }
    // regex literal: crude, after ( , = : [ ! & | ? { } ; return
    if (t === '/' && (prev === null || /^[(,=:[!&|?{};]$|^return$/.test(prev))) {
      const rx = /\/(?:\\.|\[(?:\\.|[^\]\\])*\]|[^/\\\n])+\/[gimsuy]*/y; rx.lastIndex = i - 1;
      const r = rx.exec(src); if (r) { i = rx.lastIndex; out.push({ t: r[0], s: 'S', line }); prev = 'S'; continue; }
    }
    let s;
    if (/^[`'"]/.test(t)) s = 'S';
    else if (/^(0x|\d|\.\d)/.test(t)) s = 'N';
    else if (/^[A-Za-z_$]/.test(t)) s = KW.has(t) ? t : 'I';
    else s = t;
    out.push({ t, s, line }); prev = t; line += nl;
  }
  return out;
}

const F = files.map(f => {
  const src = fs.readFileSync(f, 'utf8');
  return { f: path.relative(root, f).replace(/\\/g, '/'), src, toks: tokenize(src), lines: src.split('\n').length };
});

function clones(key, K) {
  // index K-grams by hash of normalized tokens
  const all = []; // [fileIdx, pos]
  const seq = F.map(x => x.toks.map(t => t[key]));
  const H = new Map();
  for (let fi = 0; fi < F.length; fi++) {
    const s = seq[fi];
    for (let p = 0; p + K <= s.length; p++) {
      const h = s.slice(p, p + K).join('\u0001');
      let a = H.get(h); if (!a) H.set(h, a = []); a.push(fi * 1e7 + p);
    }
  }
  // seeds -> maximal extension, dedupe by covering
  const seen = new Set(); const res = [];
  for (const arr of H.values()) {
    if (arr.length < 2 || arr.length > 40) continue;
    for (let a = 0; a < arr.length; a++) for (let b = a + 1; b < arr.length; b++) {
      let fa = Math.floor(arr[a] / 1e7), pa = arr[a] % 1e7, fb = Math.floor(arr[b] / 1e7), pb = arr[b] % 1e7;
      if (fa === fb && Math.abs(pa - pb) < K) continue;
      // only start at the left edge of a maximal run
      if (pa > 0 && pb > 0 && seq[fa][pa - 1] === seq[fb][pb - 1]) continue;
      let L = K; while (pa + L < seq[fa].length && pb + L < seq[fb].length && seq[fa][pa + L] === seq[fb][pb + L]) {
        if (fa === fb && pa + L >= pb) break; L++; }
      const id = `${fa}:${pa}:${fb}:${pb}`; if (seen.has(id)) continue; seen.add(id);
      const A = F[fa].toks, B = F[fb].toks;
      // exact share inside the shape match
      let same = 0; for (let k = 0; k < L; k++) if (A[pa + k].t === B[pb + k].t) same++;
      res.push({ a: F[fa].f, al: [A[pa].line, A[pa + L - 1].line], b: F[fb].f, bl: [B[pb].line, B[pb + L - 1].line],
        toks: L, exact: +(same / L).toFixed(2) });
    }
  }
  return res.sort((x, y) => y.toks - x.toks);
}

// ---- top-level function names declared in more than one file, and identical small bodies
function topFns(fx) {
  const out = []; const t = fx.toks; let depth = 0;
  for (let i = 0; i < t.length; i++) {
    const x = t[i].t;
    if (x === '{') depth++; else if (x === '}') depth--;
    if (depth !== 0) continue;
    let name = null, start = -1;
    if (x === 'function' && t[i + 1] && /^[A-Za-z_$]/.test(t[i + 1].t)) { name = t[i + 1].t; start = i; }
    else if ((x === 'const' || x === 'let' || x === 'var') && t[i + 2] && t[i + 2].t === '=' &&
      t[i + 3] && (t[i + 3].t === 'function' || t[i + 3].t === '(' )) { name = t[i + 1].t; start = i; }
    if (!name) continue;
    // body: from first '{' after start to its match (skip arrow without braces)
    let j = start; while (j < t.length && t[j].t !== '{' && t[j].t !== ';' && !(t[j].t === '=>' && t[j + 1] && t[j + 1].t !== '{')) j++;
    if (!t[j] || t[j].t !== '{') continue;
    let d = 0, k = j; for (; k < t.length; k++) { if (t[k].t === '{') d++; else if (t[k].t === '}' && --d === 0) break; }
    const body = t.slice(j, k + 1);
    out.push({ name, file: fx.f, line: t[start].line, n: body.length,
      shape: body.map(z => z.s).join(' '), exact: body.map(z => z.t).join(' ') });
  }
  return out;
}
const fns = F.flatMap(topFns);
const byName = new Map(); for (const f of fns) { (byName.get(f.name) || byName.set(f.name, []).get(f.name)).push(f); }
const redeclared = [...byName.entries()].filter(([, v]) => new Set(v.map(x => x.file)).size > 1 || v.length > 1)
  .map(([k, v]) => ({ name: k, at: v.map(x => `${x.file}:${x.line}`), sameBody: new Set(v.map(x => x.exact)).size === 1 }));
const byBody = new Map(); for (const f of fns) if (f.n >= 12) { (byBody.get(f.exact) || byBody.set(f.exact, []).get(f.exact)).push(f); }
const twins = [...byBody.values()].filter(v => v.length > 1).map(v => v.map(x => `${x.name}@${x.file}:${x.line}`));

const exact = clones('t', MIN), shape = clones('s', MIN);

// per-file-pair totals (shape), lines covered per file
function pairs(list) {
  const m = new Map();
  for (const c of list) { const k = c.a < c.b ? `${c.a} <> ${c.b}` : `${c.b} <> ${c.a}`;
    const v = m.get(k) || { n: 0, toks: 0 }; v.n++; v.toks += c.toks; m.set(k, v); }
  return [...m.entries()].sort((x, y) => y[1].toks - x[1].toks);
}
function covered(list) {
  const cov = new Map(); const add = (f, [s, e]) => { let set = cov.get(f); if (!set) cov.set(f, set = new Set()); for (let l = s; l <= e; l++) set.add(l); };
  for (const c of list) { add(c.a, c.al); add(c.b, c.bl); }
  return F.map(x => ({ f: x.f, lines: x.lines, dup: (cov.get(x.f) || new Set()).size }))
    .filter(x => x.dup).sort((a, b) => b.dup - a.dup);
}

const totalLines = F.reduce((s, x) => s + x.lines, 0);
const covS = covered(shape), covE = covered(exact);
const sum = l => l.reduce((s, x) => s + x.dup, 0);
console.log(`files ${F.length}, lines ${totalLines}, window ${MIN} tokens`);
console.log(`exact clones ${exact.length}, lines inside them ${sum(covE)}`);
console.log(`shape clones ${shape.length}, lines inside them ${sum(covS)}`);
console.log('\n== file pairs by shared tokens (shape) ==');
for (const [k, v] of pairs(shape).slice(0, 45)) console.log(String(v.toks).padStart(7), String(v.n).padStart(4), k);
console.log('\n== files by lines inside a shape clone ==');
for (const x of covS.slice(0, 45)) console.log(String(x.dup).padStart(6), '/', String(x.lines).padEnd(5), x.f);
console.log('\n== top-level names declared more than once ==');
for (const r of redeclared) console.log(r.sameBody ? 'same' : 'DIFF', r.name, r.at.join('  '));
console.log('\n== identical function bodies under different names (>=12 tokens) ==');
for (const t of twins.slice(0, 60)) console.log(' ', t.join('  =  '));
if (jsonOut) fs.writeFileSync(jsonOut, JSON.stringify({ exact, shape, redeclared, twins }, null, 1));
