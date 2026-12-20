// Completeness check of the port inventory.
// Lists every top-level name declared in each game script and reports the ones
// that no inventory document mentions.
//   node cover.cjs <game folder> <inventory folder> [--all]
const fs = require('fs'), path = require('path');
const game = process.argv[2], inv = process.argv[3], all = process.argv.includes('--all');

function scan(src) {
  // Returns top-level declarations: {name, kind, line, size (lines of the statement)}
  const out = [];
  let i = 0, n = src.length, depth = 0, line = 1;
  let prevSig = '', prevWord = '';
  let stmtStart = true;            // at depth 0, start of a statement
  let atLine = true; let decl = null;                 // {kind, line, expectName, names:[]}
  const isId = c => /[A-Za-z0-9_$]/.test(c);
  const regexOk = () => prevSig === '' || '(,=:[!&|?{};+-*%<>~^'.includes(prevSig) ||
    ['return', 'typeof', 'case', 'in', 'of', 'delete', 'void', 'throw', 'new', 'else', 'do'].includes(prevWord);
  function skipStr(q) {
    i++;
    while (i < n) {
      const c = src[i];
      if (c === '\\') { i += 2; continue; }
      if (c === '\n') line++;
      if (q === '`' && c === '$' && src[i + 1] === '{') {
        i += 2; let d = 1;
        while (i < n && d > 0) {
          const e = src[i];
          if (e === '\n') line++;
          if (e === '{') d++; else if (e === '}') d--;
          else if (e === '"' || e === "'" || e === '`') { skipStr(e); continue; }
          i++;
        }
        continue;
      }
      if (c === q) { i++; return; }
      i++;
    }
  }
  const endDecl = () => { if (decl) { for (const d of decl.names) out.push({ name: d, kind: decl.kind, line: decl.line, size: line - decl.line + 1 }); decl = null; } };
  while (i < n) {
    const c = src[i];
    if (c === '\n') { line++; i++; if (depth === 0) atLine = true; continue; }
    if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
    if (c === '/' && src[i + 1] === '/') { while (i < n && src[i] !== '\n') i++; continue; }
    if (c === '/' && src[i + 1] === '*') { i += 2; while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { if (src[i] === '\n') line++; i++; } i += 2; continue; }
    if (c === '"' || c === "'" || c === '`') { skipStr(c); prevSig = 'x'; prevWord = ''; stmtStart = false; continue; }
    if (c === '/' && regexOk()) {
      i++; let cls = false;
      while (i < n) { const e = src[i]; if (e === '\\') { i += 2; continue; } if (e === '[') cls = true; else if (e === ']') cls = false; else if (e === '/' && !cls) { i++; break; } else if (e === '\n') break; i++; }
      while (i < n && /[a-z]/.test(src[i])) i++;
      prevSig = 'x'; prevWord = ''; stmtStart = false; continue;
    }
    if (isId(c) && !/[0-9]/.test(c)) {
      let j = i; while (j < n && isId(src[j])) j++;
      const w = src.slice(i, j); if (depth === 0 && atLine && ['const','let','var','function','class','async'].includes(w)) stmtStart = true; atLine = false;
      if (depth === 0) {
        if (stmtStart && (w === 'const' || w === 'let' || w === 'var')) { endDecl(); decl = { kind: w, line, expect: true, names: [] }; }
        else if (stmtStart && (w === 'function' || w === 'class')) { endDecl(); decl = { kind: w, line, expect: true, names: [], fn: true }; }
        else if (stmtStart && w === 'async') { i = j; prevWord = w; prevSig = 'x'; continue; }
        else if (decl && decl.expect) { decl.names.push(w); decl.expect = false; }
      }
      i = j; prevSig = 'x'; prevWord = w; stmtStart = false; continue;
    }
    if (c === '(' || c === '[' || c === '{') {
      if (depth === 0 && decl && decl.expect && (c === '[' || c === '{') && !decl.fn) {
        // destructuring: take the identifiers inside
        let d = 0, j = i;
        do { if ('([{'.includes(src[j])) d++; else if (')]}'.includes(src[j])) d--; j++; } while (j < n && d > 0);
        const ids = src.slice(i, j).replace(/:\s*[A-Za-z_$][\w$]*\s*(?==)/g, '').match(/[A-Za-z_$][\w$]*/g) || [];
        decl.names.push(...ids); decl.expect = false;
        for (let k = i; k < j; k++) if (src[k] === '\n') line++;
        i = j; prevSig = 'x'; prevWord = ''; continue;
      }
      depth++; i++; prevSig = c; prevWord = ''; stmtStart = false; continue;
    }
    if (c === ')' || c === ']' || c === '}') {
      depth--; i++; prevSig = 'x'; prevWord = '';
      if (depth === 0 && c === '}') {
        if (decl && decl.fn) { endDecl(); stmtStart = true; }
        else if (!decl) stmtStart = true;
      }
      continue;
    }
    if (depth === 0) {
      if (c === ';') { endDecl(); stmtStart = true; i++; prevSig = ';'; prevWord = ''; continue; }
      if (c === ',' && decl && !decl.fn) { decl.expect = true; i++; prevSig = ','; prevWord = ''; continue; }
    }
    i++; prevSig = c; prevWord = '';
  }
  endDecl();
  return { decls: out, depth };
}

const invText = fs.readdirSync(inv).filter(f => f.endsWith('.md')).map(f => fs.readFileSync(path.join(inv, f), 'utf8')).join('\n');
const words = new Set(invText.match(/[A-Za-z_$][\w$]*/g));
// The game's scripts by file name: in folders under src/, or loose in the folder in an older, flat copy of the game.
const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
const srcDir = path.join(game, 'src');
const where = new Map((fs.existsSync(srcDir) ? walk(srcDir) : fs.readdirSync(game).map(f => path.join(game, f))).filter(f => f.endsWith('.js')).map(f => [path.basename(f), f]));
const files = [...where.keys()].sort();
let tot = 0, miss = 0;
const rows = [];
for (const f of files) {
  const src = fs.readFileSync(where.get(f), 'utf8');
  const { decls, depth } = scan(src);
  const missing = decls.filter(d => !words.has(d.name));
  tot += decls.length; miss += missing.length;
  rows.push({ f, n: decls.length, m: missing.length, depth, missing, mentioned: invText.includes(f) });
}
for (const r of rows) {
  console.log(`${r.f.padEnd(16)} names ${String(r.n).padStart(4)}  not in inventory ${String(r.m).padStart(4)}${r.depth ? '  !! scanner ended at depth ' + r.depth : ''}${r.mentioned ? '' : '  (file never named)'}`);
  if (all || !/^r3/.test(r.f)) for (const d of r.missing) console.log(`      ${d.kind} ${d.name}  line ${d.line}  (${d.size} lines)`);
}
console.log(`\nTOTAL names ${tot}, not mentioned ${miss}`);
