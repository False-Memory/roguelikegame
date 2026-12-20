// Captures the gold outputs: gold-<name>.json = JSON.stringify(metaRestore(JSON.parse(<name>.json))) as a build computes it.
// Two ways, both recorded:
//  page: a headless Edge page of the whole game (every metaExt cleaner registered: arsenal, renown, vows, ascent, sav,
//        and the hero roster gated by figures.js). This is the authoritative gold: gold-<name>.json.
//  vm:   a Node vm with data.js, tree.js, meta.js only, loaded the way progression/selftest.cjs does (no metaExt cleaners,
//        feature fields pass through as they are). For vm-based tests: gold-vm-<name>.json.
// It also checks: idempotence (metaRestore of its own output changes nothing), that the input is not mutated, which
// fields change under another clock and another Math.random, and what today's code does to future.json.
// usage: node capture.cjs [--game DIR] [--out DIR] [--force]
//   --game: the build to load (default the game folder from tests/lib/paths.cjs). To capture on an older build,
//           export it read-only first, e.g. `git archive <commit> | tar -x -C tests/out/saves/head`, and pass that folder
//   --out:  where gold files go (default this folder). An existing gold file is never overwritten without --force:
//           the run compares against it and prints SAME or the differing paths.
const fs=require('fs'),path=require('path'),vm=require('vm')
const {launch}=require('../../lib/browser.cjs'),paths=require('../../lib/paths.cjs')
const arg=(k,d)=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:d}
const GAME=path.resolve(arg('--game',paths.GAME))
const OUT=path.resolve(arg('--out',__dirname)),FORCE=process.argv.includes('--force')
const FIX=__dirname
const NAMES=['old-v1','old-v2','old-v3pre','old-v3final','old-v4pre','old-v5pre','now','empty']
const raw=n=>fs.readFileSync(path.join(FIX,n+'.json'),'utf8')

// ---- structural diff: every path where b differs from a ----
function diff(a,b,p='',out=[]){
 if(a===b)return out
 const ta=Array.isArray(a)?'array':a===null?'null':typeof a,tb=Array.isArray(b)?'array':b===null?'null':typeof b
 if(ta!==tb||ta!=='object'&&ta!=='array'){out.push(p+': '+JSON.stringify(a)+' -> '+(b===undefined?'(dropped)':JSON.stringify(b)));return out}
 if(ta==='array'){for(let i=0;i<Math.max(a.length,b.length);i++)if(i>=b.length)out.push(p+'['+i+']: '+JSON.stringify(a[i])+' -> (dropped)');else if(i>=a.length)out.push(p+'['+i+']: (added) '+JSON.stringify(b[i]));else diff(a[i],b[i],p+'['+i+']',out);return out}
 for(const k of Object.keys(a))if(!(k in b))out.push(p+'.'+k+': '+JSON.stringify(a[k])+' -> (dropped)');else diff(a[k],b[k],p+'.'+k,out)
 for(const k of Object.keys(b))if(!(k in a))out.push(p+'.'+k+': (added) '+JSON.stringify(b[k]))
 return out
}
const keyOrder=(a,b)=>{const ka=Object.keys(a).join(),kb=Object.keys(b).join();return ka===kb?'':'key order '+ka+' | '+kb}

// ---- vm, as progression/selftest.cjs load() ----
function vmRun(){
 const store=new Map()
 const ctx=vm.createContext({console,Math,JSON,Date,Set,Map,Object,Array,Number,String,Symbol,Error,
  document:{querySelector:()=>null},localStorage:{getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)}})
 for(const f of ['stats.js','data.js','tree.js','meta.js'])if(fs.existsSync(paths.findIn(GAME,f)))vm.runInContext(fs.readFileSync(paths.findIn(GAME,f),'utf8'),ctx,{filename:f})
 vm.runInContext("var manualIds=['iron','lotus','knives','palm','eye','shield']",ctx)
 ctx.__in=JSON.stringify
 const res={}
 for(const n of NAMES.concat('future')){
  ctx.__raw=raw(n)
  res[n]=vm.runInContext(`(()=>{const o=JSON.parse(__raw),g=JSON.stringify(metaRestore(o));
   return {g,again:JSON.stringify(metaRestore(JSON.parse(g))),mutated:JSON.stringify(o)!==JSON.stringify(JSON.parse(__raw))}})()`,ctx)
 }
 return {res,stored:store.size}
}

// ---- page ----
// shift: run with the clock moved by that many days and a different Math.random, set before any game file loads.
async function pageRun(b,shift){
 const ctx=await b.newContext(),pg=await ctx.newPage(),errs=[]
 pg.on('pageerror',e=>errs.push(String(e)));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,200))})
 if(shift)await ctx.addInitScript(days=>{
  const D=Date,off=days*864e5
  window.Date=class extends D{constructor(...a){a.length?super(...a):super(D.now()+off)}static now(){return D.now()+off}}
  let s=12345;Math.random=()=>((s=(s*16807)%2147483647)-1)/2147483646
 },shift)
 await pg.goto(require('url').pathToFileURL(path.join(GAME,'index.html')).href)
 await pg.waitForFunction(()=>typeof state!=='undefined'&&state==='ready',null,{timeout:30000})
 await pg.waitForTimeout(1500)
 const files={};for(const n of NAMES.concat('future'))files[n]=raw(n)
 const res=await pg.evaluate(files=>{
  const out={}
  for(const n in files){
   const o=JSON.parse(files[n]),g=JSON.stringify(metaRestore(o))
   out[n]={g,again:JSON.stringify(metaRestore(JSON.parse(g))),mutated:JSON.stringify(o)!==JSON.stringify(JSON.parse(files[n]))}
  }
  return {out,today:today(),exts:metaExts.map(x=>x.key),heroes:heroes.length,stages:stages.length}
 },files)
 await ctx.close()
 return Object.assign(res,{errs})
}

function writeGold(name,text){
 const f=path.join(OUT,name+'.json')
 if(fs.existsSync(f)&&!FORCE){
  const old=fs.readFileSync(f,'utf8')
  if(old===text)return 'SAME'
  const d=diff(JSON.parse(old),JSON.parse(text)),ko=keyOrder(JSON.parse(old),JSON.parse(text))
  return 'DIFFERENT from stored gold: '+(d.length?d.join('; '):ko||'(same values, other key order or spacing)')
 }
 fs.writeFileSync(f,text);return 'written'
}

;(async()=>{
 fs.mkdirSync(OUT,{recursive:true})
 console.log('game:',GAME)
 const b=await launch()
 const A=await pageRun(b,0),B=await pageRun(b,40),C=await pageRun(b,0)
 await b.close()
 const V=vmRun()
 console.log('page: today '+A.today+', metaExt keys '+A.exts.join(',')+', heroes '+A.heroes+', stages '+A.stages+', page errors '+JSON.stringify(A.errs.concat(B.errs,C.errs).slice(0,3)))
 console.log('page shifted run: today '+B.today)
 console.log('vm: storage writes during load '+V.stored)
 let bad=0
 for(const n of NAMES){
  const a=A.out[n],v=V.res[n]
  const idem=a.again===a.g,videm=v.again===v.g
  const varB=diff(JSON.parse(a.g),JSON.parse(B.out[n].g)),varC=diff(JSON.parse(a.g),JSON.parse(C.out[n].g))
  if(!idem||!videm||a.mutated||v.mutated||varB.length||varC.length)bad++
  console.log('\n== '+n)
  console.log(' gold (page): '+writeGold('gold-'+n,a.g))
  console.log(' gold (vm):   '+writeGold('gold-vm-'+n,v.g))
  console.log(' idempotent: page '+idem+(idem?'':' '+diff(JSON.parse(a.g),JSON.parse(a.again)).join('; '))+' | vm '+videm+(videm?'':' '+diff(JSON.parse(v.g),JSON.parse(v.again)).join('; ')))
  console.log(' input mutated: page '+a.mutated+' vm '+v.mutated)
  console.log(' varies, second page same clock: '+(varC.length?varC.join('; '):'none'))
  console.log(' varies, clock +40 days and another Math.random: '+(varB.length?varB.join('; '):'none'))
  const pv=diff(JSON.parse(v.g),JSON.parse(a.g))
  console.log(' page vs vm (what the metaExt cleaners and the roster gate add): '+(pv.length?pv.length+' paths: '+pv.slice(0,12).join('; ')+(pv.length>12?' ...':''):'none'))
 }
 // today's damage to a save from a newer version
 const fut=JSON.parse(raw('future')),fa=A.out.future,fv=V.res.future
 const dmg=diff(fut,JSON.parse(fa.g))
 fs.writeFileSync(path.join(OUT,'today-future.json'),fa.g)
 console.log('\n== future.json under this build (page; written to today-future.json): '+dmg.length+' changes')
 for(const d of dmg)console.log('  '+d)
 const dv=diff(fut,JSON.parse(fv.g))
 console.log('  vm: '+dv.length+' changes'+(dv.length?': '+dv.join('; '):''))
 console.log('  idempotent on its own output: page '+(fa.again===fa.g)+' vm '+(fv.again===fv.g))
 console.log(bad?'\nCAPTURE: '+bad+' fixture(s) not idempotent, mutated or varying (see above)':'\nCAPTURE DONE: every fixture idempotent, unmutated and stable')
})()
