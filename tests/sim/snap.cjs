// Section D: what a second screen needs. Called from fight.cjs at chosen moments.
// Counts the live objects, records which fields the 2D draw() reads from each kind (by wrapping them in
// recording proxies for one draw() call), and sizes one plain update: full JSON, JSON of drawn fields with
// numbers rounded, and a packed binary estimate (4 bytes per number, 1 per short string/enum/bool).
module.exports = function snapshot(ctx, run) {
  const kinds = {
    foes: 'foes', drops: 'drops', effects: 'effects', hazards: 'hazards',
    shots: 'artRun.shots', zones: 'artRun.zones', vfx: 'artRun.vfx',
  }
  const reads = {}
  ctx.__wrap = (name, o) => {
    if (!o || typeof o !== 'object') return o
    const set = reads[name] || (reads[name] = new Set())
    return new Proxy(o, { get(t, k) { if (typeof k === 'string') set.add(k); return t[k] } })
  }
  const counts = {}
  for (const [n, expr] of Object.entries(kinds)) counts[n] = run(`(${expr}||[]).length`)
  // swap in proxies, draw once, swap back
  run('__saved={}')
  for (const [n, expr] of Object.entries(kinds)) run(`__saved.${n}=${expr}.slice();for(let i=0;i<${expr}.length;i++)${expr}[i]=__wrap('${n}',${expr}[i])`)
  run(`__saved.p=p;p=__wrap('hero',p);__saved.boss=boss;if(boss){const bi=foes.indexOf(boss);boss=__wrap('boss',__saved.boss);if(bi>=0)foes[bi]=boss}`)
  let drawErr = null
  try { run('draw()') } catch (e) { drawErr = e.message }
  run('p=__saved.p;boss=__saved.boss')
  for (const [n, expr] of Object.entries(kinds)) run(`for(let i=0;i<__saved.${n}.length;i++)${expr}[i]=__saved.${n}[i]`)
  const readKeys = Object.fromEntries(Object.entries(reads).map(([k, s]) => [k, [...s].sort()]))
  // sizes
  const sizes = run(`(function(R){
   const out={},round=v=>typeof v==='number'?Math.round(v*10)/10:v
   const pick=(o,keys)=>{const r={};for(const k of keys){const v=o[k];if(v===undefined||typeof v==='function')continue;
     r[k]=(v&&typeof v==='object')?(v instanceof Set?[...v]:Array.isArray(v)?v.length:Object.keys(v).length):round(v)}return r}
   const full=o=>{try{return JSON.stringify(o,(k,v)=>v instanceof Set?[...v]:typeof v==='function'?undefined:(k==='sepK'||k==='target'||k==='src2')?undefined:v).length}catch(e){return -1}}
   const kinds=${JSON.stringify(kinds)}
   let totalFull=0,totalDrawn=0,totalBin=0,objs=0
   for(const n in kinds){
    const list=eval(kinds[n])||[],keys=R[n]||[]
    let f=0,d=0,b=0
    for(const o of list){
     let fl=0;try{fl=JSON.stringify(o,(k,v)=>v instanceof Set?[...v]:typeof v==='function'?undefined:(v&&typeof v==='object'&&k&&k!=='fx')?undefined:v).length}catch(e){fl=-1}
     f+=fl
     const pk=pick(o,keys);d+=JSON.stringify(pk).length
     for(const k in pk){const v=pk[k];b+=typeof v==='number'?4:typeof v==='boolean'?1:typeof v==='string'?1:Array.isArray(v)?1+2*v.length:4}
     b+=2 // id
    }
    objs+=list.length;totalFull+=f;totalDrawn+=d;totalBin+=b
    out[n]={n:list.length,fieldsDrawn:keys.length,jsonFull:f,jsonDrawn:d,binary:b,perObjDrawn:list.length?Math.round(d/list.length):0}
   }
   const hp=pick(p,R.hero||[]);out.hero={fieldsDrawn:(R.hero||[]).length,jsonDrawn:JSON.stringify(hp).length}
   totalDrawn+=out.hero.jsonDrawn;totalBin+=(R.hero||[]).length*4
   out.total={objects:objs,jsonFull:totalFull,jsonDrawn:totalDrawn,binary:totalBin}
   return out})(__R)`.replace('__R', JSON.stringify(readKeys)))
  return { t: run('time'), counts, drawErr, readKeys, sizes }
}
