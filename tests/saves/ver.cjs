// ver.cjs - the save-version checks (stage 1, piece 1d of docs/saves/plan.md). Node only, no browser: meta.js is loaded
// in a vm the way progression/selftest.cjs loads it (data.js, tree.js, meta.js), and for most checks also with the
// feature files that own a saved field through metaExt (arts.js + artsx0-4.js, ranks.js, vows.js, ascent.js) and stubs
// for the page. saves.js is NOT loaded (its `sav` field is left out of the gold compare); a stub savOnWrite counts calls.
// Each vm context gets its own Math (seeded random) and its own localStorage (a Map that logs every write).
// usage: node ver.cjs            run every check; last line "ALL VERSION CHECKS PASSED", or the failures and exit 1
//        node ver.cjs --add-order  append new content to fix/order.json (see RULE 2); refuses a reorder or removal
//
// ============================== RULES FOR EVERY LATER BUILD ==============================
// RULE 1 (fixtures). Every build that raises metaV (meta.js) adds, in the same change:
//   - fix/old-metaV<N>.json: a save written by the PREVIOUS build (the last one with metaV=N), made by playing that build
//     (or by its own code paths, as fix/make.cjs does), never typed by hand;
//   - fix/gold-old-metaV<N>.json: that build's own metaRestore output for it (fix/capture.cjs, run on the previous build);
//   - the new name in OLD below, and in EXPECT what the new step must turn the gold into.
//   Old fixture and gold files are NEVER edited, remade or deleted: they are the proof that saves from every past build
//   still load. Their SHA-256 sums are in fix/order.json "frozenFiles" and this file fails if one changes. A new step
//   (metaSteps[n]) is appended; an existing step is never edited (its source text is frozen in order.json too).
// RULE 2 (order). Everything saved by position or by id is append-only (fix/order.json; check 7 below):
//   heroes, stages, realms, the old `ranks` refund table and the steps are POSITIONAL (save fields index into them: an
//   entry may only be added at the END); slots, uniques, bounty types, rolled stats, Meridian Chart nodes, vows, arts,
//   unions and manuals are ID SETS (saved by id: an id may be added anywhere, never removed or renamed).
//   When content is added, run `node ver.cjs --add-order`: it appends the new entries and refuses if anything was
//   reordered or removed. Never edit order.json by hand to make a reorder pass: a reorder or removal needs a new
//   metaSteps entry that moves the saved values, plus a fixture (RULE 1). A pure display rename of a hero/stage/realm
//   (same meaning, same position) is the one hand edit allowed: change that one string, and say why in the commit.
// =========================================================================================
const fs=require('fs'),path=require('path'),vm=require('vm'),crypto=require('crypto')
const GAME=require('../lib/paths.cjs').GAME
const FIX=path.join(__dirname,'fix')
const ORIG_META=path.join(FIX,'meta-before-v1.js')  // meta.js before stage 1 (byte-identical to commit 98ccdd5's meta.js)
const KEY='mistbound.survival.v1'
const OLD=['old-v1','old-v2','old-v3pre','old-v3final','old-v4pre','old-v5pre']   // saves from builds before wave 8
const NAMES=OLD.concat('now','empty')
const KEEP=['spirit','ribbon','quake','shade','thread','rhythm','goldbell','mark','myriad','vermilion','pillar','eclipse']
const FEATURES=['arts.js','artsx0.js','artsx1.js','artsx2.js','artsx3.js','artsx4.js','ranks.js','vows.js','ascent.js']
// VER_META=<file> tests another meta.js (used to check that this suite catches a broken one).
const META_NOW=fs.readFileSync(process.env.VER_META||require('../lib/paths.cjs').findIn(GAME,'meta.js'),'utf8')
const fixText=n=>fs.readFileSync(path.join(FIX,n+'.json'),'utf8')
const fixJson=n=>JSON.parse(fixText(n))

let fails=0,passes=0,section=''
const ok=(c,m)=>{if(c)passes++;else{fails++;console.log('FAIL ['+section+']: '+m)}}
const sec=s=>{section=s;console.log('== '+s)}
function diff(a,b,p='',out=[]){
 if(a===b||Number.isNaN(a)&&Number.isNaN(b))return out
 const t=x=>Array.isArray(x)?'array':x===null?'null':typeof x
 if(t(a)!==t(b)||t(a)!=='object'&&t(a)!=='array'){out.push((p||'.')+': '+JSON.stringify(a)+' -> '+JSON.stringify(b));return out}
 if(t(a)==='array'){for(let i=0;i<Math.max(a.length,b.length);i++)diff(a[i],b[i],p+'['+i+']',out);return out}
 for(const k of new Set([...Object.keys(a),...Object.keys(b)]))diff(a[k],b[k],p+'.'+k,out)
 return out
}
// saves.js is not loaded, so a fixture that already has `sav` passes it through raw: it is left out of the compare.
const noSav=o=>{o=Object.assign({},o);delete o.sav;return o}
const show=d=>d.length?' ('+d.length+' diffs: '+d.slice(0,4).join('; ')+')':''

// ---------------------------------------------------------------- the vm page
// saved: raw text for the account key, or undefined. opts:
//  features  load the feature files (default true); meta: source of meta.js (default the working tree)
//  storage   'ok' | 'refused' (every call throws) | 'full' (setItem throws); store: a Map to share (two tabs);
//            the returned setStorage(mode) switches it later (storage that fills up or comes back)
//  afterData / afterMeta: code run after data.js / after meta.js (before the features); seed: Math.random seed
function load(saved,opts={}){
 const {features=true,meta=META_NOW,afterData='',afterMeta='',seed=1}=opts
 let storage=opts.storage||'ok'
 const store=opts.store||new Map()
 if(saved!==undefined&&!opts.store)store.set(KEY,saved)
 const writes=[]
 const ls={
  getItem(k){if(storage==='refused')throw new Error('denied');return store.has(k)?store.get(k):null},
  setItem(k,v){if(storage!=='ok')throw new Error(storage==='full'?'QuotaExceededError':'denied');writes.push(['set',k]);store.set(k,String(v))},
  removeItem(k){if(storage==='refused')throw new Error('denied');writes.push(['remove',k]);store.delete(k)},
 }
 let s=seed>>>0||1
 const M=Object.create(Math);M.random=()=>{s=(Math.imul(s,1664525)+1013904223)>>>0;return s/4294967296}
 const warns=[],errs=[],on={},stamp={n:0}
 let file=''
 const bag=()=>new Proxy({},{get:(t,k)=>k in t?t[k]:(t[k]=[])})
 const ctx=vm.createContext({
  console:{log:console.log,warn:m=>warns.push(String(m)),error:(...a)=>errs.push(a.map(String).join(' '))},
  Math:M,JSON,Date,Set,Map,Object,Array,Number,String,Symbol,Error,Proxy,Reflect,
  document:{querySelector:()=>null,getElementById:()=>null,addEventListener(){}},localStorage:ls,
  gameOn:(ev,f)=>{(on[ev]=on[ev]||[]).push({file,f})},hudExt:bag(),hallExt:bag(),hallActs:{},hudActions:{},hudGrace:{},
  addEventListener(){},chosen:0,
  savOnWrite:()=>{stamp.n++},          // stands in for saves.js: counts the stamps (must not move while held)
 })
 ctx.window=ctx
 const runFile=(f,src)=>{file=f;vm.runInContext(src??fs.readFileSync(require('../lib/paths.cjs').findIn(GAME,f),'utf8'),ctx,{filename:f})}
 runFile('stats.js');runFile('data.js');if(afterData)vm.runInContext(afterData,ctx)
 runFile('tree.js');runFile('meta.js',meta);if(afterMeta)vm.runInContext(afterMeta,ctx)
 if(features)for(const f of FEATURES)runFile(f)
 else vm.runInContext("var manualIds=['iron','lotus','knives','palm','eye','shield']",ctx)
 const run=c=>vm.runInContext(c,ctx)
 const fire=(ev,...args)=>{for(const h of on[ev]||[])try{h.f(...args)}catch(e){errs.push('handler '+ev+' '+h.file+': '+e.message)}}
 return {run,store,writes,warns,errs,stamp,on,fire,ctx,acc:()=>JSON.parse(run('JSON.stringify(account)')),setStorage:m=>{storage=m}}
}
// The gold a fixture must load to: gold + v:1 (v the first key), and for a pre-wave-8 save the 12 kept arts.
// Page gold (fix/gold-*.json) carries saves.js's `sav`, which is not loaded here; vm gold has no feature fields.
function expect(n,features){
 const g=features?fixJson('gold-'+n):fixJson('gold-vm-'+n)
 delete g.sav
 const e=Object.assign({v:1},g)
 if(OLD.includes(n))e.arsenal=features?Object.assign({},g.arsenal,{keep:KEEP}):{v:1,keep:KEEP,fresh:[]}
 return e
}
const sha=f=>crypto.createHash('sha256').update(fs.readFileSync(f)).digest('hex')

// ================================================================ 7 (first: it also builds order.json)
function orderNow(){
 const L=load(undefined)
 return JSON.parse(L.run(`JSON.stringify({
  positional:{
   heroes:heroes.map(h=>h.name+'|'+h.weaponId),
   stages:stages.slice(),
   realms:realms.map(r=>r[1]),
   metaOldRanks:metaOldRanks.map(([top,price])=>top+':'+Array.from({length:top},(_,r)=>price(r)).join(',')),
   metaHeroBase:metaHeroBase.map(o=>JSON.stringify(o)),
   metaSteps:metaSteps.map(f=>f.toString()),
  },
  ids:{
   slots:slotIds.slice(),
   uniques:Object.entries(uniques).flatMap(([s,l])=>l.map(u=>s+':'+u.id)),
   bountyTypes:bountyTypes.map(b=>b.id),
   rolledStats:Object.keys(STATS).filter(k=>STATS[k].roll),
   treeNodes:treeNodes.map(n=>n.id),
   vows:vowIds.slice(),
   arts:Object.keys(arts),
   unions:fusions.map(f=>f.id),
   manuals:manualIds.slice(),
   keptArts:artArsOld.slice(),
  },
  metaV})`))
}
const ORDER=path.join(FIX,'order.json')
const FROZEN=fs.readdirSync(FIX).filter(f=>/^(old-|gold-|v1-|now\.json|empty\.json|future\.json)/.test(f)).sort()
function orderCheck(rec,cur){
 const bad=[]
 for(const [k,list] of Object.entries(rec.positional)){
  const now=cur.positional[k]||[]
  list.forEach((x,i)=>{if(now[i]!==x)bad.push('positional '+k+'['+i+'] was '+JSON.stringify(x).slice(0,80)+', now '+JSON.stringify(now[i]).slice(0,80))})
 }
 for(const [k,list] of Object.entries(rec.ids)){
  const now=new Set(cur.ids[k]||[])
  for(const x of list)if(!now.has(x))bad.push('id '+k+' "'+x+'" removed or renamed')
 }
 if(cur.metaV<rec.metaV)bad.push('metaV went down: '+rec.metaV+' -> '+cur.metaV)
 return bad
}
try{
 const cur=orderNow()
 const frozenNow=Object.fromEntries(FROZEN.map(f=>[f,sha(path.join(FIX,f))]))
 if(!fs.existsSync(ORDER)){
  fs.writeFileSync(ORDER,JSON.stringify(Object.assign({note:'Append-only record of everything saved by position or by id, '+
   'and the sums of the frozen fixtures. Update ONLY with `node ver.cjs --add-order` (see the rules at the top of ver.cjs).'},cur,{frozenFiles:frozenNow}),null,1)+'\n')
  console.log('order.json written (first run): '+ORDER)
 }
 const rec=JSON.parse(fs.readFileSync(ORDER,'utf8'))
 if(process.argv.includes('--add-order')){
  const bad=orderCheck(rec,cur)
  if(bad.length){console.log('REFUSED: order.json not updated, because:\n '+bad.join('\n '));process.exit(1)}
  const out=Object.assign({},rec,{positional:cur.positional,ids:{},metaV:cur.metaV})
  for(const [k,list] of Object.entries(cur.ids))out.ids[k]=(rec.ids[k]||[]).concat(list.filter(x=>!(rec.ids[k]||[]).includes(x)))
  // New fixture files are added to the frozen list; a changed old one is not taken over (RULE 1).
  out.frozenFiles=Object.assign({},frozenNow,rec.frozenFiles)
  fs.writeFileSync(ORDER,JSON.stringify(out,null,1)+'\n');console.log('order.json updated (appended only)');process.exit(0)
 }
 sec('7 append-only order (fix/order.json)')
 for(const b of orderCheck(rec,cur))ok(false,b)
 for(const k of Object.keys(cur.positional))ok(k in rec.positional,'positional list '+k+' recorded (run --add-order)')
 for(const k of Object.keys(cur.ids))ok(k in rec.ids,'id list '+k+' recorded (run --add-order)')
 for(const [f,h] of Object.entries(rec.frozenFiles))ok(fs.existsSync(path.join(FIX,f))&&sha(path.join(FIX,f))===h,'frozen fixture '+f+' unchanged (RULE 1: never edit an old fixture or gold file)')
 for(const f of FROZEN)ok(f in rec.frozenFiles,'fixture '+f+' is in frozenFiles (run --add-order)')
 ok(cur.metaV===cur.positional.metaSteps.length,'metaSteps has exactly metaV steps ('+cur.positional.metaSteps.length+' / '+cur.metaV+')')
 ok(JSON.stringify(cur.ids.keptArts)===JSON.stringify(KEEP),'arts.js artArsOld is the 12 kept arts of step 0')
 ok(KEEP.every(id=>cur.ids.arts.includes(id)||cur.ids.unions.includes(id)),'all 12 kept arts exist (as arts or unions)')
 ok(cur.positional.heroes.length===7&&cur.positional.stages.length===6,'7 heroes, 6 stages as recorded')
 // The guard itself must catch a reorder and a removal and allow an append.
 const mut=JSON.parse(JSON.stringify(cur));[mut.positional.heroes[1],mut.positional.heroes[2]]=[mut.positional.heroes[2],mut.positional.heroes[1]]
 ok(orderCheck(rec,mut).length>0,'guard catches two heroes swapped')
 const rm=JSON.parse(JSON.stringify(cur));rm.ids.slots.pop()
 ok(orderCheck(rec,rm).length>0,'guard catches a slot removed')
 const add=JSON.parse(JSON.stringify(cur));add.positional.stages.push('New Stage');add.ids.slots.unshift('ring')
 ok(orderCheck(rec,add).length===0,'guard allows a stage added at the end and a new slot id')
}catch(e){sec("7 append-only order (fix/order.json)");ok(false,"threw: "+e.message)}

// ================================================================ 1 fixtures
sec('1 every old fixture loads to its gold + v:1 (+ 12 kept arts)')
for(const n of NAMES)try{
 const raw=fixText(n),isOld=OLD.includes(n)
 for(const features of [false,true]){
  const tag=n+(features?' (with feature cleaners)':' (meta.js alone)')
  const L=load(undefined,{features})
  L.run('__t='+JSON.stringify(raw))
  const got=JSON.parse(L.run('JSON.stringify(metaRestore(JSON.parse(__t)))'))
  ok(!diff(expect(n,features),noSav(got)).length,tag+': metaRestore = gold+v:1'+(isOld?'+keep':'')+show(diff(expect(n,features),noSav(got))))
  ok(Object.keys(got)[0]==='v'&&got.v===1,tag+': v:1 is the first key')
  const again=L.run('JSON.stringify(metaRestore(metaRestore(JSON.parse(__t))))')
  ok(again===JSON.stringify(got),tag+': restoring the result again changes nothing (byte-identical)')
  ok(L.run('JSON.stringify(JSON.parse(__t))===JSON.stringify(JSON.parse(__t))')&&L.run('__t')===raw,tag+': input text untouched')
  ok(L.run('metaHold')===''&&!L.errs.length,tag+': no hold, no console errors '+L.errs.slice(0,2).join(' | '))
 }
 // Through storage, as the page loads it (features on), then saved, then loaded again.
 const L=load(raw),want=expect(n,true),hasRanks='ranks' in JSON.parse(raw)
 ok(L.run('metaHold')==='',n+' stored: no hold at load ('+L.run('metaHold')+')')
 ok(L.run('rankUi.pending.length')===0,n+' stored: no rank gift owed at load')
 ok(!diff(want,noSav(L.acc())).length,n+' stored: account = gold+v:1'+show(diff(want,noSav(L.acc()))))
 const allowed=[KEY+'.v0'].concat(hasRanks?[KEY]:[])
 ok(JSON.stringify(L.writes.map(w=>w[1]).sort())===JSON.stringify(allowed.sort()),n+' stored: load writes only '+allowed.join(' + ')+' (wrote '+JSON.stringify(L.writes)+')')
 ok(hasRanks?L.store.get(KEY)!==raw:L.store.get(KEY)===raw,n+' stored: account key '+(hasRanks?'migrated once (old ranks refund)':'untouched until the first save'))
 const st0=L.stamp.n;ok(L.run('save()')===true&&L.stamp.n===st0+1,n+' stored: save() writes and stamps once')
 const text1=L.store.get(KEY),acc1=L.acc()
 ok(JSON.parse(text1).v===1&&text1.startsWith('{"v":1,'),n+' stored: written text starts {"v":1,')
 const L2=load(text1)
 ok(L2.run('metaHold')===''&&!diff(acc1,L2.acc()).length,n+' reload of the written save: same account, no hold'+show(diff(acc1,L2.acc())))
 ok(L2.writes.length===0,n+' reload: nothing written at load (no .v1 copy, no write-back) '+JSON.stringify(L2.writes))
 ok(L2.run('save()')===true&&L2.store.get(KEY)===text1,n+' reload + save(): byte-identical text')
}catch(e){ok(false,n+" threw: "+e.message)}

// ================================================================ 2 version values
sec('2 what counts as version 0; v:1 does not run the step again')
try{
 const base=fixJson('old-v3final')
 for(const v of [undefined,'"1"','-1','1.5','null','{}','true','[]','"abc"','0','-0','1e400']){
  const raw=v===undefined?JSON.stringify(base):JSON.stringify(Object.assign({v:'__V__'},base)).replace('"__V__"',v)
  const L=load(raw)
  ok(L.run('metaHold')===''&&L.run('metaHoldV')===0,'v '+v+': read as version 0, no hold')
  ok(L.run('account.v')===1&&JSON.stringify(L.run('account.arsenal.keep'))===JSON.stringify(KEEP),'v '+v+': upgraded to v:1 with the 12 kept arts')
  ok(L.store.get(KEY+'.v0')===raw,'v '+v+': the old text kept under .v0')
  ok(L.run('save()')===true&&JSON.parse(L.store.get(KEY)).v===1,'v '+v+': saved as v:1')
 }
 const L=load(undefined,{features:false})
 L.run('__n=0;metaSteps[0]=(f=>o=>{__n++;f(o)})(metaSteps[0])')
 ok(L.run('JSON.stringify(metaUp({v:1,jade:3}))')==='{"v":1,"jade":3}','metaUp({v:1}) runs no step')
 ok(L.run('metaUp({v:1,arsenal:{v:1,keep:null,fresh:[]}}).arsenal.keep')===null,'v:1 with keep:null: the step does not touch it')
 L.run('__n=0;metaRestore({v:1,jade:3})');ok(L.run('__n')===0,'metaRestore of a v:1 save: step 0 ran 0 times')
 L.run('__n=0;metaRestore(metaRestore({jade:3}))');ok(L.run('__n')===1,'v0 restored twice: step 0 ran once')
 ok(L.run('metaUp({v:0,arsenal:{keep:["x"],fresh:["y"]}}).arsenal.keep[0]')==='x','v0 with an array keep: kept as is')
 ok(L.run('JSON.stringify(metaUp({arsenal:{keep:"bad",fresh:["y"]}}).arsenal)')===JSON.stringify({v:1,keep:KEEP,fresh:['y']}),'v0 with keep not an array: 12 arts, fresh kept')
 const src={jade:1,arsenal:{keep:null,fresh:[]}};L.run('__s='+JSON.stringify(src)+';metaUp(__s)')
 ok(L.run('JSON.stringify(__s)')===JSON.stringify(src),'metaUp does not change the object it is given')
 ok(L.run('metaRestore({v:7}).v')===7&&L.run('metaUp({v:7}).v')===7,'a higher version is never lowered by metaRestore/metaUp')
 const L3=load(JSON.stringify(Object.assign({v:2},base)))
 ok(L3.run('metaHold')==='newer'&&L3.run('metaHoldV')===2,'v:2 (just one above) is newer')
 const L4=load(JSON.stringify(Object.assign({v:1},fixJson('gold-now'))))
 ok(L4.run('metaHold')===''&&L4.writes.length===0,'a v:1 save: no hold, no .v0 copy, nothing written at load')
}catch(e){ok(false,"threw: "+e.message)}

// ================================================================ 3 future.json
sec('3 future.json: plays, holds newer, stored text byte-identical')
try{
 const fut=fixText('future')
 const check=(L,what)=>{
  ok(L.store.get(KEY)===fut,'future: stored text byte-identical after '+what)
  ok(L.writes.length===0,'future: no write to any key after '+what+' '+JSON.stringify(L.writes))
  ok(L.stamp.n===0,'future: the save stamp (savOnWrite) never ran after '+what)
  ok(L.run('metaHold')==='newer','future: still newer after '+what)
 }
 const L=load(fut)
 ok(L.run('metaHold')==='newer'&&L.run('metaHoldV')===99,'future: hold newer, version 99')
 ok(L.run('account.v')===99,'future: in memory v stays 99')
 ok(L.run('typeof account.guild==="object"&&account.heroes.length===8'),'future: unknown key and 8th hero kept in memory')
 check(L,'load')
 ok(L.run('save()')===false,'future: save() returns false');check(L,'save()')
 L.run('account.jade+=1e7;account.stones+=1e5;account.heroes[1].shards+=999;account.heroes[3].shards+=99')
 ok(L.run('ascend(1)')===true,'future: ascend works in memory');check(L,'ascend')
 ok(L.run('enhance(account.bag.find(it=>it.plus<10))')===true,'future: enhance works in memory');check(L,'enhance')
 L.run('equip(account.bag[2]);salvage(account.bag.find(it=>!isEquipped(it)&&!it.locked));recruit(4);treeBuy(treeNodes.find(n=>treeState(n.id)==="open").id);treeRespec();daily()')
 check(L,'equip, salvage, recruit, treeBuy, treeRespec, daily')
 L.fire('end',{});L.fire('lobby');check(L,'the end and lobby handlers')
 ok(!L.errs.length,'future: no console errors '+L.errs.slice(0,2).join(' | '))
 // ranks.js saves while loading when a gift is owed: make it owed (paid 6) and check that save is refused too.
 const owed=JSON.parse(fut);owed.renown={paid:6,echo:0};const owedText=JSON.stringify(owed)
 const R=load(owedText)
 ok(R.run('account.renown.paid')>6&&R.run('rankUi.pending.length')>0,'future, gift owed: ranks.js settled at load (the save it makes ran)')
 ok(R.store.get(KEY)===owedText&&R.writes.length===0&&R.stamp.n===0,'future, gift owed: the ranks.js save at load wrote nothing')
 // Control: the code before stage 1 loses data from the same save on its first save (why the hold exists).
 const O=load(fut,{meta:fs.readFileSync(ORIG_META,'utf8')})
 O.run('save()')
 const lost=diff(JSON.parse(fut),JSON.parse(O.store.get(KEY)))
 ok(lost.some(d=>d.startsWith('.heroes[0].stars'))&&lost.some(d=>d.startsWith('.equip.ring')),'control: the code before stage 1 cuts the future save on save() ('+lost.length+' diffs, e.g. '+lost.slice(0,2).join('; ')+')')
}catch(e){ok(false,"threw: "+e.message)}

// ================================================================ 4 broken
sec('4 a cleaner that throws: broken, storage untouched, no gift paid twice')
try{
 const nowRaw=fixText('now'),now=JSON.parse(nowRaw)
 // Wraps every metaExt cleaner: the one named by __thrKey throws while __thr is true.
 const thrower=key=>`var __thr=true,__thrKey=${JSON.stringify(key)};const __me=metaExt;
  metaExt=function(k,f,c){return __me(k,f,k===__thrKey?r=>{if(__thr)throw new Error('test throw '+k);return c(r)}:c)}`
 // The code before stage 1: a throwing renown cleaner gives {paid:6}, rankSettle pays ranks 7.. again, save() writes it.
 const O=load(nowRaw,{meta:fs.readFileSync(ORIG_META,'utf8'),afterMeta:thrower('renown')})
 const oSaved=JSON.parse(O.store.get(KEY))
 ok(O.store.get(KEY)!==nowRaw&&oSaved.jade>now.jade&&oSaved.renown.paid===now.renown.paid,
  'control (before stage 1): gifts of ranks 7..'+now.renown.paid+' paid a second time and written: jade '+now.jade+' -> '+oSaved.jade+', stones '+now.stones+' -> '+oSaved.stones)
 const O2=load(O.store.get(KEY),{meta:fs.readFileSync(ORIG_META,'utf8')})
 ok(O2.run('account.jade')===oSaved.jade&&O2.run('rankUi.pending.length')===0,'control: after a reload the double payment stays for good')
 for(const key of ['renown','arsenal','vows','ascent']){
  const L=load(nowRaw,{afterMeta:thrower(key)})
  ok(L.run('metaHold')==='broken','cleaner '+key+' throws: hold broken ('+L.run('metaHold')+')')
  ok(L.store.get(KEY)===nowRaw,'cleaner '+key+' throws: stored text untouched')
  ok(L.writes.every(w=>w[1]===KEY+'.v0'),'cleaner '+key+' throws: nothing written but the .v0 copy '+JSON.stringify(L.writes))
  L.run('account.jade+=1e6;account.heroes[1].shards+=999');L.run('ascend(1)');L.run('save()');L.fire('end',{});L.fire('lobby')
  ok(L.store.get(KEY)===nowRaw&&L.stamp.n===0,'cleaner '+key+' throws: still untouched after ascend, save, end, lobby')
  // The same text loaded by code whose cleaner works: nothing lost, no gift owed.
  const R=load(L.store.get(KEY))
  ok(R.run('metaHold')===''&&R.run('rankUi.pending.length')===0&&R.run('account.jade')===now.jade&&
   !diff(expect('now',true),noSav(R.acc())).length,'cleaner '+key+' fixed: same save loads as gold, no gift paid twice')
 }
 // A throw on another object (saves.js checking a file) is counted, but does not stop this tab saving.
 const N=load(nowRaw,{afterMeta:thrower('renown').replace('var __thr=true','var __thr=false')})
 ok(N.run('metaHold')===''&&N.run('metaExtFails')===0,'thrower switched off: loads normally')
 N.run('__thr=true;__t='+JSON.stringify(nowRaw));N.run('metaRestore(JSON.parse(__t))')
 ok(N.run('metaExtFails')===1&&N.run('metaHold')==='','throw while restoring another object: counted in metaExtFails, no hold')
 ok(N.run('save()')===true,'... and this tab still saves')
 // metaRestore itself throws (a core cleaning bug): broken, a fresh account in memory, nothing set aside.
 const B=load(nowRaw,{afterData:'slots.find=function(){throw new Error("test throw in metaRestore")}',afterMeta:'delete slots.find'})
 ok(B.run('metaHold')==='broken'&&B.run('account.jade')===0,'metaRestore throws: broken, fresh account in memory')
 ok(B.store.get(KEY)===nowRaw&&!B.store.has(KEY+'.unreadable'),'metaRestore throws: stored text untouched, not set aside as unreadable')
 B.run('save()');ok(B.store.get(KEY)===nowRaw&&B.stamp.n===0,'metaRestore throws: save() writes nothing')
}catch(e){ok(false,"threw: "+e.message)}

// ================================================================ 5 stale
sec('5 stale: text changed behind the page; first visit, refused storage and ordinary play raise no hold')
try{
 const nowRaw=fixText('now')
 const L=load(nowRaw);ok(L.run('save()')===true,'stale: first save writes')
 const other=L.store.get(KEY).replace('"jade":','"jade":1') // another tab's save
 L.store.set(KEY,other);const w0=L.writes.length,s0=L.stamp.n
 ok(L.run('equip(account.bag[0])')!==undefined&&L.run('metaHold')==='stale','stale: an equip after the change raises stale')
 ok(L.store.get(KEY)===other&&L.writes.length===w0&&L.stamp.n===s0,'stale: nothing written, stamp not moved')
 ok(L.run('save()')===false&&L.store.get(KEY)===other,'stale: later saves refused')
 // two pages in one browser, sharing storage
 const S=new Map([[KEY,nowRaw]])
 const A=load(undefined,{store:S,seed:3}),B=load(undefined,{store:S,seed:4})
 ok(A.run('metaHold')===''&&B.run('metaHold')==='','two tabs: both load with no hold')
 B.run('account.jade+=1e6;account.heroes[1].shards+=999');ok(B.run('ascend(1)')===true&&B.run('metaHold')==='','two tabs: B saves')
 const bText=S.get(KEY);A.run('equip(account.bag[0])')
 ok(A.run('metaHold')==='stale'&&S.get(KEY)===bText,"two tabs: A's equip does not overwrite B's save")
 ok(B.run('save()')===true&&B.run('metaHold')==='','two tabs: B keeps saving')
 // writes through metaStore.set (saves.js loading a file) do not raise stale
 const W=load(nowRaw);W.run('metaStore.set('+JSON.stringify(nowRaw)+')');ok(W.run('save()')===true&&W.run('metaHold')==='','metaStore.set(text) then save(): no stale')
 W.run('metaStore.set(null)');ok(W.run('save()')===true&&W.run('metaHold')==='','metaStore.set(null) then save(): no stale')
 // first-ever visit
 const F=load(undefined)
 ok(F.run('metaHold')===''&&F.run('metaLast')===null&&F.writes.length===0,'first visit: no hold, nothing written at load')
 ok(F.run('save()')===true&&F.run('metaHold')==='','first visit: first save writes')
 // refused and full storage
 const R=load(undefined,{storage:'refused'})
 ok(R.run('metaHold')===''&&R.run('persistent')===false,'storage refused: no hold, not persistent')
 let allFalse=true;for(let i=0;i<300;i++)allFalse=R.run('save()')===false&&allFalse
 ok(allFalse&&R.run('metaHold')==='','storage refused: 300 saves return false, never a hold')
 const Q=load(nowRaw,{storage:'full'})
 ok(Q.run('metaHold')===''&&Q.run('save()')===false&&Q.run('persistent')===false&&Q.run('metaHold')==='','storage full: save() false, persistent off, no hold')
 // ordinary play: hundreds of saves through the game's own actions, from a first visit and from every fixture
 const play=(L,n)=>{
  let saves=0,okAll=true
  L.run('account.jade+=1e6;account.stones+=1e5')
  for(let i=0;i<n;i++){
   const k=i%9
   const r=L.run([
    'save()',
    'ascend(i=Math.floor(Math.random()*heroes.length))||save()',
    'enhance(account.bag.length?account.bag[Math.floor(Math.random()*account.bag.length)]:makeItem(3))||save()',
    'storeItem(makeItem(1+Math.floor(Math.random()*9)))&&save()',
    'account.bag.length?equip(account.bag[Math.floor(Math.random()*account.bag.length)]):save()',
    'salvage(account.bag.find(it=>!isEquipped(it)&&!it.locked)||{})||save()',
    '(()=>{const o=treeNodes.find(n=>treeState(n.id)==="open"&&n.cost<=account.jade);return o?treeBuy(o.id):treeRespec()})()',
    'daily()&&save()',
    'account.heroes[0].shards+=20;recruit(3+Math.floor(Math.random()*4))||save()',
   ][k])
   if(i%25===0){L.fire('end',{});L.fire('lobby')}
   saves++
   if(L.run('metaHold')!==''){okAll=false;break}
  }
  return okAll&&L.run('metaHold')===''&&L.run('save()')===true
 }
 const P=load(undefined,{seed:7});ok(play(P,600),'ordinary play from a first visit: 600 actions, never a hold ('+P.run('metaHold')+')')
 ok(P.stamp.n>300,'ordinary play: hundreds of saves actually written ('+P.stamp.n+')')
 for(const n of NAMES){const G=load(fixText(n),{seed:11});ok(play(G,300)&&!G.errs.length,n+': 300 actions of ordinary play, no hold, no errors '+G.errs.slice(0,1))}
 const D=load('{bad json');ok(D.run('metaHold')===''&&play(D,200),'damaged save: set aside, then 200 actions with no hold')
}catch(e){ok(false,"threw: "+e.message)}

// ================================================================ 6 metaKeepOld
sec('6 metaKeepOld: one copy, only for a save that needed an upgrade')
try{
 for(const n of NAMES){
  const raw=fixText(n),L=load(raw)
  ok(L.store.get(KEY+'.v0')===raw,n+': .v0 holds the stored text exactly')
  for(let i=0;i<50;i++)L.run('save()')
  const R=load(undefined,{store:L.store});for(let i=0;i<50;i++)R.run('save()')
  const all=L.writes.concat(R.writes).filter(w=>w[1]!==KEY)
  ok(all.length===1&&all[0][1]===KEY+'.v0'&&L.store.get(KEY+'.v0')===raw,n+': across load, 100 saves and a reload the copy was written once '+JSON.stringify(all))
  ok([...L.store.keys()].sort().join()===[KEY,KEY+'.v0'].join(),n+': no other key ('+[...L.store.keys()].join()+')')
 }
 const v1=JSON.stringify(Object.assign({v:1},fixJson('gold-now')))
 const L=load(v1);for(let i=0;i<20;i++)L.run('save()')
 ok(![...L.store.keys()].some(k=>k!==KEY),'a v:1 save: no copy kept')
 ok(![...load(fixText('future')).store.keys()].some(k=>k!==KEY),'future: no copy kept')
 ok(load(undefined).store.size===0,'first visit: no copy kept')
 const S=new Map([[KEY,fixText('old-v2')],[KEY+'.v0','earlier copy']]);load(undefined,{store:S})
 ok(S.get(KEY+'.v0')==='earlier copy','an existing .v0 copy is never written over')
 const K=load(undefined,{features:false});K.run('metaKeepOld("a",0);metaKeepOld("b",0)')
 ok(K.store.get(KEY+'.v0')==='a','metaKeepOld twice: the first copy stays')
 const KR=load(fixText('old-v2'),{storage:'full'})
 ok(KR.run('metaHold')===''&&!KR.errs.length,'storage full: the copy fails quietly, no hold')
}catch(e){ok(false,"threw: "+e.message)}

// ================================================================ 8 (s1-fix, after the two reviews)
sec('8 every slot distinct; unknown fields kept; the step on the storage path; held write-back; stale/newer edges')
try{
 // fix/old-v5pre-play.json: a v5pre save played through that build's own code (s1-rev-old/oldsaves.cjs), 7 distinct
 // heroes; fix/gold-vm-old-v5pre-play.json: HEAD 98ccdd5 metaRestore of it in a vm (s1-fix/mkfix.cjs). In the older
 // fixtures heroes 5 and 6 are both the default and peril is 0 from entry 2 on, so a wrong index there went unseen.
 const pRaw=fixText('old-v5pre-play'),pGold=Object.assign({v:1},fixJson('gold-vm-old-v5pre-play'),{arsenal:{v:1,keep:KEEP,fresh:[]}})
 const hs=pGold.heroes.map(h=>JSON.stringify(h));ok(new Set(hs).size===hs.length&&hs.length===7,'v5pre-play: the 7 heroes all differ (the fixture can see a swap)')
 const P0=load(undefined,{features:false});P0.run('__t='+JSON.stringify(pRaw))
 const pGot=JSON.parse(P0.run('JSON.stringify(metaRestore(JSON.parse(__t)))'))
 ok(!diff(pGold,noSav(pGot)).length,'v5pre-play (meta.js alone): metaRestore = HEAD gold + v:1 + keep'+show(diff(pGold,noSav(pGot))))
 const PM=load(pRaw,{features:false})
 ok(!diff(pGold,noSav(PM.acc())).length,'v5pre-play stored (meta.js alone): account = HEAD gold + v:1 + keep'+show(diff(pGold,noSav(PM.acc()))))
 // with the feature files ranks.js pays this save its one-time Renown rank gifts at load (as HEAD does too): the same
 // stones and shards added to every hero; everything else, each hero in its own place, is the gold
 const psAcc=load(pRaw).acc(),gift=psAcc.heroes[0].shards-pGold.heroes[0].shards
 psAcc.heroes=psAcc.heroes.map(h=>Object.assign({},h,{shards:h.shards-gift}))
 const core=['jade','best','fame','wins','heroes','bag','equip','pages','nextId','peril','daily','totals','tree','seen','refund']
 ok(gift>=0,'v5pre-play stored (with features): the gift is the same for every hero ('+gift+' shards; checked in the heroes line below)')
 for(const k of core)ok(!diff(pGold[k],psAcc[k]).length,'v5pre-play stored (with features): '+k+' = HEAD gold'+show(diff(pGold[k],psAcc[k])))
 // fix/v1-distinct.json (hand-made from gold-now): 8 heroes that all differ (one past the roster), peril [1,2,3,4,5,6],
 // and fields this code does not know: a top-level key, a hero field, a bag-item field. A v:1 save is already clean.
 const dRaw=fixText('v1-distinct'),dIn=JSON.parse(dRaw)
 const unknown=a=>JSON.stringify([a.guildNote,a.heroes?.[3]?.aura,(a.bag||[]).find(it=>it.id===dIn.bag[0].id)?.engraving])
 const want=unknown(dIn)
 ok(!want.includes('null'),'v1-distinct: the three unknown fields are in the fixture')
 for(const features of [false,true]){
  const L=load(undefined,{features});L.run('__t='+JSON.stringify(dRaw))
  const got=JSON.parse(L.run('JSON.stringify(metaRestore(JSON.parse(__t)))')),tag='v1-distinct'+(features?' (with features)':' (meta.js alone)')
  ok(!diff(noSav(dIn),noSav(got)).length,tag+': a clean v:1 save restores to itself, every hero and peril entry in place'+show(diff(noSav(dIn),noSav(got))))
  ok(unknown(got)===want,tag+': unknown top-level key, hero field and bag-item field kept ('+unknown(got)+')')
 }
 const D=load(dRaw)
 ok(D.run('metaHold')===''&&D.writes.length===0,'v1-distinct stored: no hold, nothing written at load')
 ok(unknown(D.acc())===want&&JSON.stringify(D.acc().peril)==='[1,2,3,4,5,6]'&&D.acc().heroes.length===8,'v1-distinct stored: unknown fields, peril and all 8 heroes in memory')
 ok(D.run('save()')===true&&unknown(JSON.parse(D.store.get(KEY)))===want,'v1-distinct: save() writes the unknown fields byte for byte')
 const D2=load(D.store.get(KEY)),t1=D.store.get(KEY)
 ok(unknown(D2.acc())===want&&D2.run('save()')===true&&D2.store.get(KEY)===t1,'v1-distinct: reload + save() keeps them, byte-identical text')
 // The step on the storage path, with no feature file loaded: arts.js artArsKeep fills keep from localStorage today and
 // hid a skipped step; stage 3 drops that read, so the step alone must give every old save the 12 kept arts.
 for(const n of OLD.concat('old-v5pre-play')){
  const L=load(fixText(n),{features:false})
  ok(JSON.stringify(L.run('account.arsenal&&account.arsenal.keep'))===JSON.stringify(KEEP)&&L.run('account.v')===1,n+' stored, meta.js alone: the 0→1 step ran (12 kept arts, v:1)')
 }
 // A held save that also carries the old `ranks` field: the old-ranks write-back must not write (nor anything else).
 const fr=JSON.parse(fixText('future'));fr.ranks=[2,0,0,0];const frText=JSON.stringify(fr)
 const FR=load(frText)
 ok(FR.run('metaHold')==='newer'&&FR.store.get(KEY)===frText&&FR.writes.length===0&&FR.stamp.n===0,'future + old ranks: held newer, stored text byte-identical, no key written at load '+JSON.stringify(FR.writes))
 // Two-tab check not gated on `persistent` (vertests P1, P2) and metaLast kept as a string (P3).
 const nowRaw=fixText('now'),futRaw=fixText('future')
 const S=new Map([[KEY,nowRaw]]),A=load(undefined,{store:S,seed:3}),B=load(undefined,{store:S,seed:4})
 A.setStorage('full');ok(A.run('save()')===false&&A.run('persistent')===false,'P2: A\'s write fails (storage full), persistent off')
 A.setStorage('ok');B.run('account.jade+=777');ok(B.run('save()')===true,'P2: B saves once space is free')
 const bT=S.get(KEY);A.run('account.jade=1')
 ok(A.run('save()')===false&&A.run('metaHold')==='stale'&&S.get(KEY)===bT,'P2: after its failed write A still refuses to overwrite B ("stale")')
 const F=load(nowRaw,{storage:'refused'})
 ok(F.run('metaHold')===''&&F.run('account.jade')===0&&F.run('persistent')===false,'P1: a read refused at load gives a fresh account, no hold')
 F.setStorage('ok');ok(F.run('save()')===false&&F.run('metaHold')==='stale'&&F.store.get(KEY)===nowRaw,'P1: when storage comes back the fresh account does not write over the real save')
 const R=load(undefined,{storage:'refused'});let rf=true;for(let i=0;i<50;i++)rf=R.run('save()')===false&&rf
 ok(rf&&R.run('metaHold')==='','storage refused throughout: still no hold')
 const N=load(nowRaw);N.run('metaStore.set(12345)')
 ok(N.run('typeof metaLast')==='string'&&N.run('save()')===true&&N.run('metaHold')==='','P3: metaStore.set(a number) keeps metaLast a string: the next save raises no false stale')
 // A newer save always wins over an older page, wherever the change is found.
 const W=load(nowRaw);ok(W.run('save()')===true,'newer wins: first save writes');W.store.set(KEY,futRaw);W.run('equip(account.bag[0])')
 ok(W.run('metaHold')==='newer'&&W.run('metaHoldV')===99&&W.store.get(KEY)===futRaw,'newer wins: metaWrite finding a v:99 save holds "newer" (not "stale"), writes nothing')
 const W2=load(nowRaw);W2.store.set(KEY,nowRaw.replace('"jade":','"jade":1'));W2.run('save()')
 ok(W2.run('metaHold')==='stale','newer wins: a same-version change is "stale"')
 W2.store.set(KEY,futRaw);W2.run('metaHoldChanged(metaStore.get())')
 ok(W2.run('metaHold')==='newer'&&W2.run('metaHoldV')===99,'newer wins: a newer save found later turns "stale" into "newer"')
 const W3=load(nowRaw,{afterMeta:"var __thr=1;const __me=metaExt;metaExt=function(k,f,c){return __me(k,f,k==='vows'?r=>{if(__thr)throw new Error('t');return c(r)}:c)}"})
 ok(W3.run('metaHold')==='broken','newer wins: (a broken page)');W3.run('metaHoldChanged('+JSON.stringify(futRaw)+')')
 ok(W3.run('metaHold')==='newer','newer wins: a newer save also replaces "broken" (whose Start over would clear the key)')
 W3.run('metaHoldChanged('+JSON.stringify(nowRaw)+')');ok(W3.run('metaHold')==='newer','a same-version change never lowers "newer"')
}catch(e){ok(false,"threw: "+e.stack)}

// ================================================================ clock
sec('clock: metaNow is the one clock')
try{
 const L=load(undefined,{features:false})
 L.run('metaNow=()=>new Date(2027,0,5,12).getTime()')
 ok(L.run('today()')==='2027-1-5','today() follows metaNow ('+L.run('today()')+')')
 ok(L.run('daily().day')==='2027-1-5','daily() deals for metaNow\'s day')
}catch(e){ok(false,"threw: "+e.message)}

console.log('checks: '+passes+' passed, '+fails+' failed')
if(fails){console.log('VERSION CHECKS FAILED ('+fails+')');process.exit(1)}
console.log('ALL VERSION CHECKS PASSED')
