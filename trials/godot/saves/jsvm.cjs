// jsvm.cjs - today's JavaScript save code (snapshot copies in ./snap, taken 17 Dec 2026 at the start of this trial)
// loaded in a Node vm the way saves/ver.cjs does: data.js, tree.js, meta.js, arts.js+artsx0-4, ranks.js, vows.js,
// ascent.js, plus the one `sav` cleaner line of saves.js (saves.js itself needs the page).
//  node jsvm.cjs ref <outdir>        writes JSON.stringify(metaRestore(JSON.parse(fixture))) for the 8 fixtures and
//                                    checks each against the frozen gold (+v:1, +12 kept arts for old saves), values
//  node jsvm.cjs accept <file>...    loads each file's text as the stored save (as the page does at start), then
//                                    reports hold, diffs account vs the text, save()s and checks the bytes stayed equal
//  node jsvm.cjs numfmt              prints JSON.stringify of number probes (to compare with the Godot writer)
const fs=require('fs'),path=require('path'),vm=require('vm')
const SNAP=path.join(__dirname,'snap'),FIX=path.join(__dirname,'fixtures')
const KEY='mistbound.survival.v1'
const KEEP=['spirit','ribbon','quake','shade','thread','rhythm','goldbell','mark','myriad','vermilion','pillar','eclipse']
const OLD=['old-v1','old-v2','old-v3pre','old-v3final','old-v4pre','old-v5pre'],NAMES=OLD.concat('now','empty')
const FEATURES=['arts.js','artsx0.js','artsx1.js','artsx2.js','artsx3.js','artsx4.js','ranks.js','vows.js','ascent.js']
const SAVLINE="metaExt('sav',()=>({id:'',n:0,at:0,play:0}),raw=>({id:typeof raw?.id==='string'&&/^[a-z0-9]{1,24}$/.test(raw.id)?raw.id:'',n:metaInt(raw?.n),at:metaInt(raw?.at),play:metaInt(raw?.play)}))"
function diff(a,b,p='',out=[]){
 if(a===b||Number.isNaN(a)&&Number.isNaN(b))return out
 const t=x=>Array.isArray(x)?'array':x===null?'null':typeof x
 if(t(a)!==t(b)||t(a)!=='object'&&t(a)!=='array'){out.push((p||'.')+': '+JSON.stringify(a)+' -> '+JSON.stringify(b));return out}
 if(t(a)==='array'){for(let i=0;i<Math.max(a.length,b.length);i++)diff(a[i],b[i],p+'['+i+']',out);return out}
 for(const k of new Set([...Object.keys(a),...Object.keys(b)]))diff(a[k],b[k],p+'.'+k,out)
 return out
}
function load(saved){
 const store=new Map();if(saved!==undefined)store.set(KEY,saved)
 const writes=[]
 const ls={getItem:k=>store.has(k)?store.get(k):null,setItem(k,v){writes.push(k);store.set(k,String(v))},removeItem(k){writes.push('rm '+k);store.delete(k)}}
 const bag=()=>new Proxy({},{get:(t,k)=>k in t?t[k]:(t[k]=[])})
 const errs=[]
 const ctx=vm.createContext({console:{log(){},warn(){},error:(...a)=>errs.push(a.map(String).join(' '))},Math,JSON,Date,Set,Map,Object,Array,Number,String,Symbol,Error,Proxy,Reflect,
  document:{querySelector:()=>null,getElementById:()=>null,addEventListener(){}},localStorage:ls,
  gameOn(){},hudExt:bag(),hallExt:bag(),hallActs:{},hudActions:{},hudGrace:{},addEventListener(){},chosen:0})
 ctx.window=ctx
 const run=c=>vm.runInContext(c,ctx)
 for(const f of ['data.js','tree.js','meta.js'].concat(FEATURES))vm.runInContext(fs.readFileSync(path.join(SNAP,f),'utf8'),ctx,{filename:f})
 run(SAVLINE)
 return {run,store,writes,errs}
}
const fixText=n=>fs.readFileSync(path.join(FIX,n+'.json'),'utf8')
function expectGold(n){const g=JSON.parse(fixText('gold-'+n));const e=Object.assign({v:1},g);if(OLD.includes(n))e.arsenal=Object.assign({},g.arsenal,{keep:KEEP});return e}
const [mode,...args]=process.argv.slice(2)
let bad=0
if(mode==='ref'){
 const out=args[0];fs.mkdirSync(out,{recursive:true})
 for(const n of NAMES){
  const L=load(undefined);L.run('__t='+JSON.stringify(fixText(n)))
  const text=L.run('JSON.stringify(metaRestore(JSON.parse(__t)))')
  fs.writeFileSync(path.join(out,n+'.json'),text)
  const d=diff(expectGold(n),JSON.parse(text))
  if(d.length)bad++
  console.log(n+': snapshot JS vs frozen gold(+v:1,+keep): '+(d.length?d.length+' DIFFS '+d.slice(0,5).join('; '):'SAME VALUES')+(L.errs.length?' errs '+L.errs[0]:''))
 }
 console.log(bad?'REF HAS DIFFS':'REF OK')
}else if(mode==='accept'){
 for(const f of args){
  const text=fs.readFileSync(f,'utf8')
  const L=load(text)
  const hold=L.run('metaHold'),acc=JSON.parse(L.run('JSON.stringify(account)'))
  const d=diff(JSON.parse(text),acc)
  const writesAtLoad=L.writes.slice()
  const saved=L.run('save()'),after=L.store.get(KEY)
  const same=after===text
  if(hold||d.length||!same||writesAtLoad.length||L.errs.length)bad++
  console.log(path.basename(f)+': hold="'+hold+'" diffs(text->account)='+d.length+(d.length?' '+d.slice(0,5).join('; '):'')+' writesAtLoad='+JSON.stringify(writesAtLoad)+' save()='+saved+' bytesIdenticalAfterSave='+same+(same?'':' len '+text.length+' vs '+(after||'').length)+(L.errs.length?' errs '+L.errs[0]:''))
 }
 console.log(bad?'ACCEPT FAILED ('+bad+')':'ACCEPT OK: today\'s JS loads every file with nothing lost or changed')
}else if(mode==='numfmt'){
 const xs=JSON.parse(fs.readFileSync(args[0],'utf8'))
 console.log(JSON.stringify(xs))
}
process.exit(bad?1:0)
