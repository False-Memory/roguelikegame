// stress.cjs - 300 varied saves (damaged fields, full-precision numbers, Unicode, unknown fields, integer-like keys,
// wrong types) made from the frozen fixtures, with today's JS metaRestore output for each (snapshot code, as jsvm.cjs).
// node stress.cjs [outdir=trials/godot/out/saves/stress]   (SEED=777 by default; the trial ran two seeds)
const fs=require('fs'),path=require('path')
process.argv[2]=process.argv[2]
const out=process.argv[2]||path.join(__dirname,'..','out','saves','stress');fs.mkdirSync(out,{recursive:true})
const FIX=path.join(__dirname,'fixtures')
const names=['old-v1','old-v2','old-v3pre','old-v3final','old-v4pre','old-v5pre','now','empty','future']
let s=+(process.env.SEED||777);const r=()=>(s=(Math.imul(s,1664525)+1013904223)>>>0)/4294967296
const pick=a=>a[Math.floor(r()*a.length)]
const weird=()=>pick([null,true,false,0,-1,1.5,r()*1e6,r()*2,'x','',[],{},[1,2],{a:1},'1',1e300,-0,'铁😀',2**53+2,0.1+0.2])
const mutate=o=>{
 const k=pick(Object.keys(o).concat(['ranks','v','zzz','7','01']))
 const t=r()
 if(t<.3)o[k]=weird()
 else if(t<.5&&o.bag&&Array.isArray(o.bag)&&o.bag.length){const it=pick(o.bag);if(it&&typeof it==='object'){it[pick(['id','slot','rarity','tier','plus','affixes','name','unique','locked','fresh','extra'])]=weird();if(Array.isArray(it.affixes)&&it.affixes.length)it.affixes[0]=[pick(['crit','luck','nope',5]),r()*3]}}
 else if(t<.65&&o.daily&&typeof o.daily==='object'){o.daily.stats=Object.assign(o.daily.stats||{},{seconds:r()*5000,kills:Math.floor(r()*9000),'3':r()})}
 else if(t<.8&&Array.isArray(o.heroes)&&o.heroes.length){const h=pick(o.heroes);if(h&&typeof h==='object')h[pick(['level','stars','xp','shards','recruited','title'])]=weird()}
 else if(t<.9){o.pages=Object.assign(typeof o.pages==='object'&&o.pages||{},{'10':r()*7,'2':3,'shield':r(),'b':-1})}
 else{o.vows={on:{iron:pick([1,2,3,9]),silk:3,thunder:2,swift:2,beggar:2,twin:2,bowl:2,rain:2,pond:2,wrath:2,incense:2,blade:2,hunted:2,breath:1,ember:2},best:[r()*80,2,'x'],seals:{iron:1.7}}}
}
const vm=require('vm')
const L=(()=>{const src=fs.readFileSync(path.join(__dirname,'jsvm.cjs'),'utf8');return null})()
// reuse jsvm's loader by spawning it would be slow; inline the same load
const SNAP=path.join(__dirname,'snap')
const ctx=vm.createContext({console:{log(){},warn(){},error(){}},Math,JSON,Date,Set,Map,Object,Array,Number,String,Symbol,Error,Proxy,Reflect,
 document:{querySelector:()=>null,getElementById:()=>null,addEventListener(){}},localStorage:{getItem:()=>null,setItem(){},removeItem(){}},
 gameOn(){},hudExt:new Proxy({},{get:(t,k)=>k in t?t[k]:(t[k]=[])}),hallExt:new Proxy({},{get:(t,k)=>k in t?t[k]:(t[k]=[])}),hallActs:{},hudActions:{},hudGrace:{},addEventListener(){},chosen:0})
ctx.window=ctx
for(const f of ['data.js','tree.js','meta.js','arts.js','artsx0.js','artsx1.js','artsx2.js','artsx3.js','artsx4.js','ranks.js','vows.js','ascent.js'])vm.runInContext(fs.readFileSync(path.join(SNAP,f),'utf8'),ctx,{filename:f})
vm.runInContext("metaExt('sav',()=>({id:'',n:0,at:0,play:0}),raw=>({id:typeof raw?.id==='string'&&/^[a-z0-9]{1,24}$/.test(raw.id)?raw.id:'',n:metaInt(raw?.n),at:metaInt(raw?.at),play:metaInt(raw?.play)}))",ctx)
let n=0
for(let i=0;i<300;i++){
 const o=JSON.parse(fs.readFileSync(path.join(FIX,pick(names)+'.json'),'utf8'))
 for(let m=0;m<1+Math.floor(r()*6);m++)mutate(o)
 const text=JSON.stringify(o)
 ctx.__t=text
 let res
 try{res=vm.runInContext('JSON.stringify(metaRestore(JSON.parse(__t)))',ctx)}catch(e){res='THREW '+e.message}
 fs.writeFileSync(path.join(out,'in-'+i+'.json'),text);fs.writeFileSync(path.join(out,'js-'+i+'.json'),res);n++
}
console.log('wrote '+n+' cases')
