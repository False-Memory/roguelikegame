// Static scanner: lists call sites of given patterns in the rules files with the enclosing named-function chain.
// Usage: node scan.cjs <regex> [dir | --game dir] > out.tsv   (default dir: the game folder from tests/lib/paths.cjs)
//     (heuristic tokenizer: strings, templates, comments, regex literals)
'use strict'
const fs = require('fs'), path = require('path')
const gi = process.argv.indexOf('--game')
const DIR = gi > 0 ? process.argv[gi + 1] : process.argv[3] || require('../lib/paths.cjs').GAME
const FILES = (process.env.FILES || 'land.js peaks.js stats.js data.js tree.js meta.js arts.js artsx0.js artsx1.js artsx2.js artsx3.js artsx4.js game.js ranks.js terrain.js vows.js ascent.js').split(' ')
const RE = new RegExp(process.argv[2], 'g')
function scan(file) {
  const s = fs.readFileSync(require('../lib/paths.cjs').findIn(DIR, file), 'utf8')
  // mask strings/comments/regex with spaces (keep length), keep code; tracks template ${ } nesting
  const out = s.split('')
  let i = 0, n = s.length
  const tplStack = []   // brace depth counters for ${ }
  let lastSig = ''
  const blank = (a, b) => { for (let k = a; k < b; k++) if (out[k] !== '\n') out[k] = ' ' }
  while (i < n) {
    const c = s[i], d = s[i + 1]
    if (c === '/' && d === '/') { const e = s.indexOf('\n', i); const j = e < 0 ? n : e; blank(i, j); i = j; continue }
    if (c === '/' && d === '*') { const e = s.indexOf('*/', i + 2); blank(i, e + 2); i = e + 2; continue }
    if (c === '"' || c === "'") { let j = i + 1; while (j < n && s[j] !== c) { if (s[j] === '\\') j++; j++ } blank(i + 1, j); i = j + 1; lastSig = 'x'; continue }
    if (c === '`' || (c === '}' && tplStack.length && tplStack[tplStack.length - 1] === 0)) {
      if (c === '}') tplStack.pop()
      let j = i + 1
      while (j < n && s[j] !== '`') { if (s[j] === '\\') { j += 2; continue } if (s[j] === '$' && s[j + 1] === '{') break; j++ }
      blank(i + 1, j)
      if (s[j] === '$') { tplStack.push(0); i = j + 2; lastSig = '('; continue }
      i = j + 1; lastSig = 'x'; continue
    }
    if (c === '/') {
      // regex literal if previous significant char is an operator or keyword
      const prevWord = s.slice(Math.max(0, i - 7), i).match(/(return|typeof|case|in|of)\s*$/)
      if ('(,=:[!&|?{};+-*%<>~^'.includes(lastSig) || lastSig === '' || prevWord) {
        let j = i + 1, cls = false
        while (j < n) { if (s[j] === '\\') { j += 2; continue } if (s[j] === '[') cls = true; else if (s[j] === ']') cls = false; else if (s[j] === '/' && !cls) break; else if (s[j] === '\n') break; j++ }
        blank(i + 1, j); i = j + 1; while (/[a-z]/.test(s[i] || '')) i++; lastSig = 'x'; continue
      }
    }
    if (c === '{' && tplStack.length) tplStack[tplStack.length - 1]++
    if (c === '}' && tplStack.length) tplStack[tplStack.length - 1]--
    if (!/\s/.test(c)) lastSig = /[\w$)\]]/.test(c) ? 'x' : c
    i++
  }
  const code = out.join('')
  // brace stack with names
  const stack = [], res = []
  const lineOf = []; { let l = 1; for (let k = 0; k < n; k++) { lineOf[k] = l; if (s[k] === '\n') l++ } }
  const hits = []; RE.lastIndex = 0; let m
  while ((m = RE.exec(code))) hits.push(m.index)
  let h = 0
  for (let k = 0; k < n; k++) {
    while (h < hits.length && hits[h] === k) {
      const names = stack.filter(x => x).join('>')
      res.push([file, lineOf[k], names || '(top)', s.slice(k, k + 70).replace(/\s+/g, ' ')])
      h++
    }
    const c = code[k]
    if (c === '{') {
      const pre = code.slice(Math.max(0, k - 160), k)
      let nm = null, mm
      if ((mm = pre.match(/function\s*\*?\s*([\w$]+)\s*\([^()]*(?:\([^()]*\)[^()]*)*\)\s*$/))) nm = mm[1]
      else if ((mm = pre.match(/([\w$]+)\s*[:=]\s*(?:async\s*)?function\s*\*?\s*[\w$]*\s*\([^()]*(?:\([^()]*\)[^()]*)*\)\s*$/))) nm = mm[1]
      else if ((mm = pre.match(/([\w$]+)\s*[:=]\s*(?:async\s*)?(?:\([^()]*(?:\([^()]*\)[^()]*)*\)|[\w$]+)\s*=>\s*$/))) nm = mm[1]
      else if ((mm = pre.match(/(?:^|[\s,{;])([\w$]+)\s*\([^()]*(?:\([^()]*\)[^()]*)*\)\s*$/)) && !/^(if|for|while|switch|catch|function|with)$/.test(mm[1])) nm = mm[1]
      else if ((mm = pre.match(/(?:^|[^\w$])([\w$]+)\s*:\s*$/))) nm = null
      stack.push(nm)
    } else if (c === '}') stack.pop()
  }
  return res
}
for (const f of FILES) for (const r of scan(f)) console.log(r.join('\t'))
