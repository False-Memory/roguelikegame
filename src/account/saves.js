// saves.js - keeping progress across game updates: save to a file, load from a file, a linked save file that the
// game keeps up to date (File System Access API, where the browser has it), a save code, a first-run hint and
// storage warnings. The lobby page "Save" (hallExt.pages), plus a Courtyard chip only when something needs the
// player. Prefix: sav. The storage keys themselves never change; this file only copies them.
//
// File format (format 1), a readable JSON file:
//   {app:'wuxia-survivors-save', format:1, saved:'ISO time', summary:{rank,renown,jade,heroes,runs,play},
//    data:{'mistbound.survival.v1':{account}, 'mistbound.gfx.v1':{…}, 'mistbound.audio.v1':{…},
//          'mistbound.survival.v1.unreadable':'text'}}
// The app id has no game title in it on purpose (the title may change; the file must stay loadable).
// A file is untrusted: savCheck() refuses anything odd and runs the account through metaRestore(), the game's own
// cleaning and migration path (which also runs every metaExt clean()). Keys of data this copy does not know (a newer
// version's) are left out, not taken as damage; an account of a newer save version (meta.js account.v) is refused.

const savApp='wuxia-survivors-save',savFormat=1,savMaxBytes=2e6
const savKeyAcc=saveKey,savKeyBad=saveKey+'.unreadable'
const savKeyGfx=typeof r3Key==='string'?r3Key:'mistbound.gfx.v1'
const savKeySnd=typeof sndKey==='string'?sndKey:'mistbound.audio.v1'
const savKeys=[savKeyAcc,savKeyGfx,savKeySnd,savKeyBad]
const savOwnKey='mistbound.saves.v1',savUndoKey='mistbound.saves.undo'
const savCanLink=typeof showSaveFilePicker==='function'&&typeof showOpenFilePicker==='function'&&typeof indexedDB==='object'
const savLink={handle:null,name:'',state:'off',last:0,err:'',timer:0,busy:false,dirty:false}
// own settings: first = the first-run card was dismissed; loaded = time of the last load from a file (undo notice)
const savSet=(()=>{try{const o=JSON.parse(localStorage.getItem(savOwnKey)||'{}');return {first:o?.first===true,loaded:metaInt(o?.loaded)}}catch{return {first:false,loaded:0}}})()
function savSetSave(){try{localStorage.setItem(savOwnKey,JSON.stringify(savSet))}catch{}}

// ---- the save stamp on the account: lineage id, save counter, last save time, play time (seconds) ----
metaExt('sav',()=>({id:'',n:0,at:0,play:0}),raw=>({id:typeof raw?.id==='string'&&/^[a-z0-9]{1,24}$/.test(raw.id)?raw.id:'',
 n:metaInt(raw?.n),at:metaInt(raw?.at),play:metaInt(raw?.play)}))
// Called by meta.js metaWrite() right before every save is written.
function savOnWrite(a){
 if(!a||typeof a!=='object'||!a.sav)return
 if(!a.sav.id)a.sav.id=Math.random().toString(36).slice(2,12)
 a.sav.n++;a.sav.at=metaNow()
 if(a===account)savLinkSoon()
}
gameOn('end',()=>{if(account.sav)account.sav.play+=Math.round(time||0)})
const savFirstAtLoad=!savSet.first&&savEmpty(account)

// ---- summaries ----
function savEmpty(a){
 return !(a&&(a.fame>0||a.jade>0||a.totals?.runs>0||a.bag?.length>0||a.tree?.length>0))
}
function savSummary(a){
 const fame=metaInt(a.fame),top=Math.max(0,realms.findLastIndex(r=>fame>=r[0]))
 let owned=0
 for(let i=0;i<heroes.length;i++)if(i<2||(i===2?top>=1:!!a.heroes?.[i]?.recruited))owned++
 return {rank:'Rank '+(top+1)+' · '+realms[top][1],renown:fame,jade:metaInt(a.jade),heroes:owned,runs:metaInt(a.totals?.runs),play:metaInt(a.sav?.play)}
}
const savNum=n=>Number(n).toLocaleString('en-US')
function savWhen(ms){
 if(!(ms>0))return 'unknown'
 const d=new Date(ms)
 return isNaN(d)?'unknown':d.toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'})
}
function savPlay(s){
 if(!(s>0))return '—'
 const h=Math.floor(s/3600),m=Math.floor(s%3600/60)
 return h?h+' h '+m+' min':m+' min'
}

// ---- "Which save is ahead?" (the rule) ----
// savCompare(a, b) → 1 when a is ahead of b, -1 when b is ahead, 0 when they count as the same.
//  1. A save with progress is always ahead of one without (savEmpty: no Renown, Jade, runs, gear or meridians).
//  2. More runs played is ahead, then more Renown (both only ever grow in play). This comes first even within one
//     lineage: a second tab or browser with stale progress can have a higher save counter than the file.
//  3. Same progress, same lineage (both carry the same sav.id: one began as a copy of the other): the higher save
//     counter sav.n is ahead (every save() adds one), then the later save time sav.at.
//  4. Same progress, different lineages (or saves from before this file existed): the later save time sav.at.
//     Equal on all → the same.
// An empty local save can therefore never be counted ahead of a file that holds progress, which is what stops a
// fresh copy of the game from overwriting a linked save file.
const savCmp=(x,y)=>x>y?1:x<y?-1:0
const savProgress=(a,b)=>savCmp(metaInt(a.totals?.runs),metaInt(b.totals?.runs))||savCmp(metaInt(a.fame),metaInt(b.fame))
function savCompare(a,b){
 const ea=savEmpty(a),eb=savEmpty(b)
 if(ea!==eb)return ea?-1:1
 const sa=a.sav||{},sb=b.sav||{},p=savProgress(a,b)
 if(p)return p
 if(sa.id&&sa.id===sb.id)return savCmp(sa.n|0,sb.n|0)||savCmp(sa.at|0,sb.at|0)
 return savCmp(metaInt(sa.at),metaInt(sb.at))
}

// ---- export ----
function savReadKey(k){try{return localStorage.getItem(k)}catch{return null}}
// While meta.js holds a 'newer' or 'broken' save, the stored text is the progress (the copy in memory is cut down or
// fresh): it goes into a file exactly as stored and the summaries describe it. null otherwise.
function savHeldRaw(){
 if(metaHold!=='newer'&&metaHold!=='broken')return null
 const raw=savReadKey(savKeyAcc)
 try{return savPlain(JSON.parse(raw))?raw:null}catch{return null}
}
function savShownAcc(){
 const raw=savHeldRaw()
 return raw?JSON.parse(raw):account
}
function savPayload(){
 const data={}
 for(const k of savKeys){
  const raw=savReadKey(k)
  if(raw==null)continue
  if(k===savKeyBad){data[k]=raw;continue}
  try{const v=JSON.parse(raw);if(v&&typeof v==='object')data[k]=v}catch{}
 }
 // storage refused or not written yet: the account in memory is the progress. While 'stale' the stored copy is another
 // tab's (it stays stored anyway), so the file holds this tab's progress, the one its summary and the Save page describe.
 if(!persistent||!data[savKeyAcc]||metaHold==='stale')data[savKeyAcc]=JSON.parse(JSON.stringify(account))
 let sum
 try{sum=savSummary(savShownAcc())}catch{sum=savSummary(account)}
 return {app:savApp,format:savFormat,saved:new Date().toISOString(),summary:sum,data}
}
// A held save is spliced into the file text as it is stored, not parsed and written out again, so not one byte changes.
function savText(){
 const f=savPayload(),raw=savHeldRaw()
 if(!raw)return JSON.stringify(f,null,1)
 const mark='savRaw'+Math.random().toString(36).slice(2)
 f.data[savKeyAcc]=mark
 return JSON.stringify(f,null,1).replace(JSON.stringify(mark),()=>raw)
}
function savFileName(){return 'wuxia-save-'+new Date().toISOString().slice(0,10)+'.json'}
async function savExport(){
 const text=savText()
 if(typeof showSaveFilePicker==='function'){
  try{
   const h=await showSaveFilePicker({suggestedName:savFileName(),types:[{description:'Save file',accept:{'application/json':['.json']}}]})
   const w=await h.createWritable();await w.write(text);await w.close()
   hallFlash('Saved to '+h.name);return
  }catch(e){if(e&&e.name==='AbortError')return}
 }
 const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a')
 a.href=url;a.download=savFileName();document.body.appendChild(a);a.click();a.remove()
 setTimeout(()=>URL.revokeObjectURL(url),4000)
 hallFlash('Save file downloaded')
}

// ---- import: checking an untrusted file ----
const savBadKeys=new Set(['__proto__','constructor','prototype'])
// Walks the parsed file: no prototype keys, no markup in any text, bounded depth and size.
function savSafe(v){
 let nodes=0
 const walk=(x,depth)=>{
  if(++nodes>300000||depth>24)return false
  if(typeof x==='string')return x.length<=100000&&!/[<>]/.test(x)
  if(x===null||typeof x!=='object')return true
  for(const k of Object.keys(x)){if(savBadKeys.has(k)||/[<>]/.test(k)||!walk(x[k],depth+1))return false}
  return true
 }
 return walk(v,0)
}
const savPlain=v=>!!v&&typeof v==='object'&&!Array.isArray(v)
const savNewer='This save file was made by a newer version of the game. Update the game, then load it.'
// Graphics settings: the known ones are checked here (r3core.js trusts what it reads); any other setting a newer
// part of the game added is kept when it is a plain flag, number or short word (r3core.js checks those itself).
function savGfxClean(g){
 const out={}
 for(const [k,v] of Object.entries(g))
  if(typeof v==='boolean'||(typeof v==='number'&&Number.isFinite(v))||(typeof v==='string'&&v.length<=40))out[k]=v
 const keep={mode:v=>v==='3d'||v==='2d',quality:v=>['high','medium','low'].includes(v),shadows:v=>typeof v==='boolean',
  post:v=>typeof v==='boolean',cine:v=>typeof v==='boolean',camera:v=>['far','near','close'].includes(v),
  zoom:v=>typeof v==='number'&&v>=0&&v<=2}
 for(const k in keep)if(k in out&&!keep[k](out[k]))delete out[k]
 return out
}
// → {ok:false, err} or {ok:true, acc (cleaned account), data (what to store, as strings), saved (ms)}
function savCheck(text){
 const no=err=>({ok:false,err})
 if(typeof text!=='string'||!text.trim())return no('The file is empty.')
 if(text.length>savMaxBytes)return no('The file is too large to be a save file.')
 let f
 try{f=JSON.parse(text)}catch{return no('This is not a save file (it could not be read).')}
 if(!savPlain(f)||f.app!==savApp)return no('This is not a save file from this game.')
 if(!Number.isInteger(f.format)||f.format<1)return no('This save file is damaged.')
 if(f.format>savFormat)return no(savNewer)
 if(!savSafe(f))return no('This save file holds something it should not. It was not loaded.')
 const d=f.data
 if(!savPlain(d))return no('This save file is damaged.')
 const a=d[savKeyAcc]
 if(!savPlain(a))return no('This save file holds no progress.')
 // before the type checks: a newer version may have changed a field's type, which is not damage
 if(metaVer(a)>metaV)return no(savNewer)
 const num=['jade','best','fame','wins','stones'],arr=['heroes','bag','tree','peril'],obj=['totals','equip','pages','seen']
 if(num.some(k=>k in a&&typeof a[k]!=='number')||arr.some(k=>k in a&&!Array.isArray(a[k]))||obj.some(k=>k in a&&!savPlain(a[k])))
  return no('This save file is damaged.')
 for(const k of [savKeyGfx,savKeySnd])if(k in d&&!savPlain(d[k]))return no('This save file is damaged.')
 if(savKeyBad in d&&typeof d[savKeyBad]!=='string')return no('This save file is damaged.')
 let acc
 const fails=metaExtFails
 try{acc=metaRestore(a)}catch{return no('This save file is damaged.')}
 // a feature's clean() threw on it (a code bug): loading would put that feature's fresh default in its place
 if(metaExtFails>fails)return no('This version of the game could not read part of this save file.')
 const data={[savKeyAcc]:JSON.stringify(acc)}
 if(d[savKeyGfx])data[savKeyGfx]=JSON.stringify(savGfxClean(d[savKeyGfx]))
 if(d[savKeySnd])data[savKeySnd]=JSON.stringify(d[savKeySnd])     // sound.js sndLoad() cleans it on the reload
 if(typeof d[savKeyBad]==='string')data[savKeyBad]=d[savKeyBad]
 const t=Date.parse(typeof f.saved==='string'?f.saved:'')
 return {ok:true,acc,data,saved:acc.sav?.at||(t>0?t:0)}
}
// Loading is refused while a run is in progress (or its results are up).
const savBusy=()=>state!=='ready'||!$('#hall')||$('#hall').hidden

// ---- confirm screen: "this file" against "your progress now" ----
function savCompareHtml(r,label){
 const f=savSummary(r.acc),n=savSummary(account)
 const row=(name,x,y)=>'<tr><th scope="row">'+name+'</th><td>'+hallEsc(x)+'</td><td>'+hallEsc(y)+'</td></tr>'
 const ahead=savCompare(r.acc,account)
 return '<table class="sav-cmp"><thead><tr><th></th><th scope="col">'+hallEsc(label)+'</th><th scope="col">Your progress now</th></tr></thead><tbody>'+
  row('Saved',savWhen(r.saved),savWhen(account.sav?.at))+row('Rank',f.rank,n.rank)+row('Renown',savNum(f.renown),savNum(n.renown))+
  row('Jade',savNum(f.jade),savNum(n.jade))+row('Heroes',f.heroes,n.heroes)+row('Runs',savNum(f.runs),savNum(n.runs))+
  row('Play time (since saves were added)',savPlay(f.play),savPlay(n.play))+'</tbody></table>'+
  '<p class="sav-verdict">'+(ahead>0?'The file is ahead of your progress now.':ahead<0?'<b>Your progress now is ahead of the file.</b> Loading it goes back.':
   JSON.stringify(f)===JSON.stringify(n)?'They hold the same progress.':'They are close: check the rows above.')+'</p>'
}
function savAskLoad(r,label,extra=[]){
 const keep=savUndoKeep()
 hallDialog('Save','Load this progress?',savCompareHtml(r,label)+
  '<p>Loading replaces your progress now. '+(keep?'Undo will go back to the progress you had before your last load, not to what you have now.':'You can undo it afterwards.')+'</p>',
  [['Load it',()=>savApply(r),'primary'],...extra,['Cancel',null,'ghost']])
}
function savRefuse(err){
 if(!$('#hall')||$('#hall').hidden)return       // during a run the lobby (and its dialog) is not shown
 hallDialog('Save','Not loaded','<p>'+hallEsc(err)+'</p><p>Nothing was changed.</p>',[['OK',null,'primary']])
}
function savImportText(text,label){
 if(savBusy()){savRefuse('Finish the run first: progress can only be loaded in the Sect Hall.');return false}
 const r=savCheck(text)
 if(!r.ok){savRefuse(r.err);return false}
 savAskLoad(r,label)
 return true
}
async function savImportFile(file){
 if(!file)return
 if(file.size>savMaxBytes){savRefuse('The file is too large to be a save file.');return}
 let text=''
 try{text=await file.text()}catch{savRefuse('The file could not be read.');return}
 savImportText(text,'This file')
}
// Replaces the stored progress with a checked file, keeping what it replaced for one Undo, then reloads.
// The undo copy remembers which progress the load put in place ("after"). When the player loads again before playing
// a run, the older undo copy is kept, so Undo still reaches the progress from before the first of those loads.
const savAfter=a=>({id:a.sav?.id||'',runs:metaInt(a.totals?.runs),fame:metaInt(a.fame)})
function savUndoKeep(){
 const u=savUndoRead(),now=savAfter(account)
 return !!(u&&u.after&&u.after.id===now.id&&u.after.runs===now.runs&&u.after.fame===now.fame)
}
function savApply(r,onStored){
 if(savBusy()){savRefuse('Finish the run first: progress can only be loaded in the Sect Hall.');return}
 const before={},undoWas=savReadKey(savUndoKey),old=savUndoKeep()?savUndoRead():null
 for(const k of savKeys)before[k]=savReadKey(k)
 if(before[savKeyAcc]==null)before[savKeyAcc]=JSON.stringify(account)
 try{
  localStorage.setItem(savUndoKey,JSON.stringify({at:old?old.at:Date.now(),keys:old?old.keys:before,after:savAfter(r.acc)}))
  for(const k in r.data)if(k!==savKeyAcc)localStorage.setItem(k,r.data[k])
  // the account last, through meta.js metaStore so metaLast stays right (a stray save() before the reload is no 'stale')
  if(!metaStore.set(r.data[savKeyAcc]))throw 0
 }catch{
  // storage full or refused part-way: put back everything as it was, so nothing is half loaded
  for(const k of savKeys)try{k===savKeyAcc?metaStore.set(before[k]):before[k]==null?localStorage.removeItem(k):localStorage.setItem(k,before[k])}catch{}
  try{undoWas==null?localStorage.removeItem(savUndoKey):localStorage.setItem(savUndoKey,undoWas)}catch{}
  if(persistent){savRefuse('The browser could not store it (its storage may be full).');return}
  // storage refused altogether: use it for this visit only
  account=r.acc;hallChanged()
  hallFlash('Loaded for this visit only: this browser is not keeping progress');return
 }
 account=r.acc        // a stray save() before the reload writes the same thing
 savSet.loaded=Date.now();savSetSave()
 if(typeof onStored==='function')onStored()
 location.reload()
}
function savUndoRead(){
 try{
  const u=JSON.parse(savReadKey(savUndoKey)||'null')
  if(!savPlain(u)||!savPlain(u.keys)||typeof u.keys[savKeyAcc]!=='string')return null
  const acc=JSON.parse(u.keys[savKeyAcc]),af=u.after
  const after=savPlain(af)?{id:typeof af.id==='string'?af.id:'',runs:metaInt(af.runs),fame:metaInt(af.fame)}:null
  return savPlain(acc)?{at:metaInt(u.at),keys:u.keys,acc:metaRestore(acc),after}:null
 }catch{return null}
}
// The Undo line on the Save page: only for a week, and only until a run has been played since the load.
function savUndoShown(u){
 return !!u&&Date.now()-u.at<7*864e5&&(!u.after||metaInt(account.totals?.runs)<=u.after.runs)
}
// Undo swaps: the progress it replaces becomes the next undo, so an undo can itself be undone.
function savUndo(){
 const u=savUndoRead()
 if(!u||savBusy())return
 hallDialog('Save','Undo the last load?',savCompareHtml({acc:u.acc,saved:u.acc.sav?.at},'Before the load')+
  '<p>This puts back the progress you had before you loaded a save.</p>',
  [['Undo',()=>{
   const now={}
   for(const k of savKeys)now[k]=savReadKey(k)
   try{
    for(const k of savKeys){
     const v=typeof u.keys[k]==='string'?u.keys[k]:null
     if(k===savKeyAcc){if(!metaStore.set(v))throw 0}else v==null?localStorage.removeItem(k):localStorage.setItem(k,v)
    }
    localStorage.setItem(savUndoKey,JSON.stringify({at:Date.now(),keys:now}))
   }catch{hallFlash('Could not undo: this browser is not keeping progress');return}
   account=u.acc;savSet.loaded=0;savSetSave();location.reload()
  },'primary'],['Cancel',null,'ghost']])
}

// ---- linked save file (File System Access API) ----
function savIdb(mode,fn){
 return new Promise((res,rej)=>{
  const q=indexedDB.open('mistbound-saves',1)
  q.onupgradeneeded=()=>q.result.createObjectStore('kv')
  q.onerror=()=>rej(q.error)
  q.onsuccess=()=>{
   const db=q.result,t=db.transaction('kv',mode)
   let req
   try{req=fn(t.objectStore('kv'))}catch(e){db.close();rej(e);return}      // e.g. DataCloneError
   t.oncomplete=()=>{db.close();res(req?.result)}
   t.onerror=t.onabort=()=>{db.close();rej(t.error)}
  }
 })
}
// Where the linked file's handle is remembered (an object so a test can swap it).
const savStore={get:k=>savIdb('readonly',s=>s.get(k)),set:(k,v)=>savIdb('readwrite',s=>s.put(v,k)),del:k=>savIdb('readwrite',s=>s.delete(k))}
function savLinkShow(){if(!savBusy())hallRefresh()}
// Reads the linked file: {empty:true} | {ok:true,…savCheck} | {ok:false,err}
async function savLinkRead(h){
 const file=await h.getFile()
 if(file.size>savMaxBytes)return {ok:false,err:'The file is too large to be a save file.'}
 const text=await file.text()
 if(!text.trim())return {empty:true}
 return savCheck(text)
}
const savInRun=()=>state==='running'||state==='paused'||state==='choosing'
// force: only from the player's own "Keep mine" / "Replace the file" click, which skips the "file is ahead" check once.
async function savLinkWriteNow(force=false){
 const h=savLink.handle
 if(!h||savLink.state!=='ok'||savLink.busy)return
 // a held save writes nothing anywhere (meta.js metaHold), the linked file included; say so (a "Replace the file" click
 // lands here too), and the next real write clears it
 if(metaHold){savLink.err='Nothing is written to the file while your progress is not being saved.';return}
 if(savInRun()){savLink.dirty=true;return}        // never during a run: the 'end' and 'lobby' hooks flush it
 savLink.busy=true;savLink.dirty=false
 try{
  const cur=await savLinkRead(h)
  // A file the game cannot read (made by a newer version, too large, damaged or half written) is never overwritten.
  if(!cur.empty&&!cur.ok){
   savLink.state='error'
   savLink.err=/newer version/.test(cur.err)?'This save file was made by a newer version of the game. Update this copy of the game; nothing is written to the file meanwhile.':
    cur.err+' Nothing is written to it until this is solved.'
   savLinkShow();return
  }
  // Never overwrite a file that is ahead (progress made elsewhere): hold and ask instead.
  if(!force&&cur.ok&&savCompare(cur.acc,account)>0){savLink.state='hold';savLinkShow();return}
  if(savInRun()){savLink.dirty=true;return}
  const w=await h.createWritable();await w.write(savText());await w.close()
  savLink.last=Date.now();savLink.err=''
 }catch(e){
  savLink.err=e&&e.name==='NotAllowedError'?'The browser took back permission.':'Could not write the file.'
  if(e&&e.name==='NotAllowedError')savLink.state='prompt'
  savLinkShow()
 }finally{savLink.busy=false}
 if(savLink.dirty)savLinkSoon()
}
// After a save: write the linked file soon, in idle time and never during a run (the next lobby flushes it).
function savLinkSoon(){
 if(!savLink.handle||savLink.state!=='ok')return
 savLink.dirty=true
 clearTimeout(savLink.timer)
 savLink.timer=setTimeout(()=>{
  if(savInRun())return
  const go=()=>savLinkWriteNow()
  typeof requestIdleCallback==='function'?requestIdleCallback(go,{timeout:3000}):go()
 },1200)
}
gameOn('lobby',()=>{if(savLink.dirty)savLinkSoon()})
gameOn('end',()=>{if(savLink.dirty)savLinkSoon()})
// Takes a handle the player chose (or reconnected): read it FIRST, then link, load or ask; never blindly write.
async function savLinkAdopt(h,fresh){
 let cur
 try{cur=await savLinkRead(h)}catch{cur={ok:false,err:'The file could not be read.'}}
 if(!cur.empty&&!cur.ok){
  savLink.err=cur.err+' Pick another file, or make a new one.'
  if(fresh){savLinkShow();savRefuse(cur.err+' It was not linked.');return}
  savLink.state='error';savLinkShow();return
 }
 savLink.handle=h;savLink.name=h.name||'save file';savLink.err=''
 if(fresh)try{await savStore.set('link',h)}catch{savLink.err='The game cannot remember this file: you will pick it again next visit.'}
 const ahead=cur.ok?savCompare(cur.acc,account):-1
 const other=cur.ok&&ahead<0&&!savEmpty(cur.acc)&&(!cur.acc.sav?.id||cur.acc.sav.id!==account.sav?.id)
 if(ahead>0){
  // the critical case: the file holds more progress (for example after an update into a new folder)
  savLink.state='hold';savLinkShow()
  savAskLoad(cur,'Your save file',savEmpty(account)?[]:[['Keep mine, replace the file',()=>{savLink.state='ok';savLinkWriteNow(true).then(savLinkShow)},'danger']])
  return
 }
 if(other){
  savLink.state='hold';savLinkShow()
  hallDialog('Save','This save file holds other progress',savCompareHtml(cur,'Your save file')+
   '<p>Keeping it up to date replaces what is in it with your progress now.</p>',
   [['Replace the file',()=>{savLink.state='ok';savLinkWriteNow(true).then(savLinkShow)},'danger'],['Load it instead',()=>savApply(cur)],['Cancel',null,'ghost']])
  return
 }
 savLink.state='ok';await savLinkWriteNow();savLinkShow()
}
async function savLinkNew(){
 try{
  const h=await showSaveFilePicker({suggestedName:savFileName(),types:[{description:'Save file',accept:{'application/json':['.json']}}]})
  await savLinkAdopt(h,true)
 }catch(e){if(!(e&&e.name==='AbortError')){savLink.err='Could not open the file.';savLinkShow()}}
}
async function savLinkOpen(){
 try{
  const [h]=await showOpenFilePicker({types:[{description:'Save file',accept:{'application/json':['.json']}}]})
  if(!h)return
  if(await h.requestPermission({mode:'readwrite'})!=='granted'){savLink.err='The game needs permission to update that file.';savLinkShow();return}
  await savLinkAdopt(h,true)
 }catch(e){if(!(e&&e.name==='AbortError')){savLink.err='Could not open the file.';savLinkShow()}}
}
// The "Reconnect save file" chip: permission is asked only here, on the player's click.
async function savLinkReconnect(){
 const h=savLink.handle
 if(!h)return
 try{
  if(await h.requestPermission({mode:'readwrite'})!=='granted'){savLink.err='Permission was not given.';savLinkShow();return}
  await savLinkAdopt(h,false)
 }catch{savLink.err='Could not reach the file. It may have been moved or deleted.';savLink.state='error';savLinkShow()}
}
// The file is ahead (hold): show the comparison again.
async function savLinkResolve(){
 const h=savLink.handle
 if(!h)return
 try{await savLinkAdopt(h,false)}catch{}
}
async function savUnlink(){
 clearTimeout(savLink.timer)
 Object.assign(savLink,{handle:null,name:'',state:'off',err:'',last:0,dirty:false})
 try{await savStore.del('link')}catch{}
 hallRefresh()
}
// On load: find the remembered file; never ask for permission without a click.
async function savLinkBoot(){
 if(!savCanLink)return
 let h=null
 try{h=await savStore.get('link')}catch{}
 if(!h||typeof h.queryPermission!=='function')return
 savLink.handle=h;savLink.name=h.name||'save file'
 let p='prompt'
 try{p=await h.queryPermission({mode:'readwrite'})}catch{}
 if(p==='granted')await savLinkAdopt(h,false)
 else{savLink.state='prompt';savLinkShow()}
}

// ---- save code (text) ----
function savB64(bytes){
 let s=''
 for(let i=0;i<bytes.length;i+=0x8000)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+0x8000))
 return btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')
}
function savUnB64(s){
 const bin=atob(s.replace(/-/g,'+').replace(/_/g,'/'))
 const out=new Uint8Array(bin.length)
 for(let i=0;i<bin.length;i++)out[i]=bin.charCodeAt(i)
 return out
}
async function savPipe(bytes,stream){
 return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(stream)).arrayBuffer())
}
async function savCode(){
 const bytes=new TextEncoder().encode(JSON.stringify(savPayload()))
 if(typeof CompressionStream==='function')return 'W1'+savB64(await savPipe(bytes,new CompressionStream('gzip')))
 return 'W0'+savB64(bytes)
}
async function savUncode(code){
 const c=String(code||'').replace(/\s+/g,'')
 if(c.length>savMaxBytes*2||!/^W[01][A-Za-z0-9_-]+$/.test(c))throw new Error('code')
 const bytes=savUnB64(c.slice(2))
 if(c[1]==='0')return new TextDecoder().decode(bytes)
 if(typeof DecompressionStream!=='function')throw new Error('code')
 return new TextDecoder().decode(await savPipe(bytes,new DecompressionStream('gzip')))
}
async function savCodeCopy(){
 let code=''
 try{code=await savCode()}catch{hallFlash('Could not make a save code');return}
 hallDialog('Save','Your save code','<p>Keep this text somewhere safe, or send it to yourself. Paste it into the game to get this progress back.</p>'+
  '<textarea id="savCodeOut" class="sav-code" readonly rows="5" aria-label="Save code">'+hallEsc(code)+'</textarea>'+
  '<div class="sav-row">'+hallBtn('Copy','savCodeCopyNow','','btn primary')+'</div>',
  [['Close',null,'ghost']])
}
// The Copy button sits in the dialog body, so the dialog (and the text) stays open if copying fails.
async function savCodeCopyNow(){
 const ta=$('#savCodeOut')
 if(!ta)return
 let done=false
 try{if(navigator.clipboard?.writeText){await navigator.clipboard.writeText(ta.value);done=true}}catch{}
 if(!done){ta.focus();ta.select();try{done=document.execCommand('copy')}catch{}}
 if(done)hallFlash('Save code copied')
 else{ta.focus();ta.select();hallFlash('Copying was refused: the text is selected, copy it with Ctrl+C or a long press')}
}
function savCodePaste(){
 if(savBusy()){savRefuse('Finish the run first: progress can only be loaded in the Sect Hall.');return}
 hallDialog('Save','Paste a save code','<label class="kicker" for="savCodeIn">Save code</label><textarea id="savCodeIn" class="sav-code" rows="5" spellcheck="false"></textarea>',
  [['Load',null,'primary'],['Cancel',null,'ghost']])
 // the footer closes the dialog before running its action, so read the text first
 const d=$('#hallDialog'),btn=d&&d.querySelector('footer .btn.primary'),ta=$('#savCodeIn')
 if(btn)btn.addEventListener('click',async e=>{
  const v=ta?ta.value:''
  e.stopPropagation();hallCloseDialog()
  let text=''
  try{text=await savUncode(v)}catch{savRefuse('That is not a save code from this game.');return}
  savImportText(text,'This code')
 },{once:true})
 if(ta)ta.focus()
}

// ---- holds: meta.js metaHold is set, so the game plays on and saves nothing ----
// meta.js decides a hold while it loads the account, before this file exists, so nothing here waits for an event:
// the Courtyard chip, the Save-page badge and the card read metaHold on every lobby redraw, and the card also opens
// once per hold as a dialog (at the first redraw with the lobby free, or as soon as another dialog closes).
const savHoldUi={told:'',timer:0}
// Plain words for players: no version numbers on the card (the Save page lists them in small print), and the button
// that writes a file has the Save page's own name for it. x: extra html under the text.
function savHoldText(){
 if(metaHold==='newer')return {title:'This copy of the game is older than your save',
  p:'This copy of the game is older than the one that last saved your progress. To protect your progress, this copy '+
   'saves nothing. Update the game to keep playing. The numbers shown here may be lower than your real progress: nothing is lost.',
  acts:[['Save to a file','savHoldExport',''],['Play without saving','savHoldPlay','ghost']]}
 if(metaHold==='broken')return {title:'Your progress could not be read',
  p:'This version could not read your progress. Nothing was changed. Until you choose, nothing you do is saved.',
  acts:[['Save to a file','savHoldExport',''],['Start over (your save is kept aside)','savHoldFresh','danger']]}
 return {title:'Progress changed in another tab',
  p:'Your progress was changed in another tab. To protect it, this tab saves nothing until you choose: '+
   'reload to carry on from the saved progress (what was played in this tab since is dropped), or keep this tab’s progress (it replaces the saved one).',
  x:savHoldCmp(),
  acts:[['Reload: use the latest progress','savHoldReload','primary'],['Keep this tab’s progress','savHoldKeep','']]}
}
// 'stale': what each choice keeps, the saved progress beside this tab's.
function savHoldCmp(){
 let s
 try{s=savSummary(metaObj(JSON.parse(savReadKey(savKeyAcc))))}catch{return ''}
 const n=savSummary(account),row=(name,x,y)=>'<tr><th scope="row">'+name+'</th><td>'+hallEsc(x)+'</td><td>'+hallEsc(y)+'</td></tr>'
 return '<table class="sav-cmp"><thead><tr><th></th><th scope="col">Saved (other tab)</th><th scope="col">This tab</th></tr></thead><tbody>'+
  row('Rank',s.rank,n.rank)+row('Jade',savNum(s.jade),savNum(n.jade))+row('Runs',savNum(s.runs),savNum(n.runs))+'</tbody></table>'
}
// The card: on the Save page, in the warning panel (its buttons reach hallActs like every other).
function savHoldHtml(){
 if(!metaHold)return ''
 const t=savHoldText()
 return '<h3>'+t.title+'</h3><p>'+hallEsc(t.p)+'</p>'+(t.x||'')+'<div class="sav-row">'+t.acts.map(([label,act,cls])=>hallBtn(hallEsc(label),act,'','btn '+cls)).join('')+'</div>'+
  (metaHold==='newer'?'<p class="sav-hint">Save version '+metaHoldV+'; this copy reads version '+metaV+'.</p>':'')
}
function savHoldNote(){
 if(!metaHold||savHoldUi.told===metaHold||savHoldUi.timer)return
 savHoldUi.timer=setTimeout(()=>{
  savHoldUi.timer=0
  const d=$('#hallDialog')
  if(!metaHold||savHoldUi.told===metaHold||savBusy()||!d||d.open)return
  savHoldUi.told=metaHold
  const t=savHoldText()
  hallDialog('Save',t.title,'<p>'+hallEsc(t.p)+'</p>'+(t.x||''),t.acts.map(([label,act,cls])=>[hallEsc(label),()=>hallActs[act](),cls]))
 },60)
}
// Start over from a broken save: the stored text is set aside first (meta.js metaSetAside, kept in every save file),
// then the account key is cleared and the page reloads as on a first visit. Nothing is cleared if setting aside failed.
function savHoldFresh(){
 if(metaHold!=='broken'||savBusy())return
 const raw=savReadKey(savKeyAcc)
 // a newer copy of the game saved since: its save wins and is not cleared (the hold turns 'newer')
 if(raw!==metaLast){metaHoldChanged(raw);if(metaHold==='newer'){hallChanged();return}}
 if(raw!=null){metaSetAside(raw);if(savReadKey(savKeyBad)!==raw){hallFlash('Could not keep your save aside: nothing was changed');return}}
 if(!metaStore.set(null)){hallFlash('Could not start over: nothing was changed');return}
 location.reload()
}
// Keep this tab's progress ('stale'): take the stored text as read, then save over it. The stored text is looked at
// first (meta.js metaHoldChanged): a save of a higher version always wins, so the hold turns 'newer' and nothing is written.
function savHoldKeep(){
 if(metaHold!=='stale')return
 const now=metaStore.get()
 metaHoldChanged(now)
 if(metaHold!=='stale'){hallChanged();return}
 metaLast=now;metaHold='';savHoldUi.told=''
 if(!save())hallFlash('Could not save: this browser is not keeping progress')
 hallChanged()
}
// Another tab saved: hold at once, not at this tab's next save, so the card shows before more is played unsaved.
// (The 'storage' event reaches the other pages of the same browser, pages opened from file:// included: checked in Edge.)
addEventListener('storage',e=>{
 // also while held 'stale' or 'broken' (a newer save turns the hold 'newer'), and after a failed write (persistent false)
 if(e.storageArea!==localStorage||(e.key!==null&&e.key!==savKeyAcc)||metaHold==='newer')return
 const now=savReadKey(savKeyAcc),was=metaHold
 if(now===metaLast)return
 metaHoldChanged(now)
 if(metaHold!==was&&!savBusy())hallRefresh()
})
document.addEventListener('close',e=>{if(e.target&&e.target.id==='hallDialog')savHoldNote()},true)

// ---- lobby UI ----
function savPage(){
 const shown=savShownAcc(),s=savSummary(shown),u=savUndoRead()
 const warn=metaHold?'<div class="panel sav-warn sav-hold" role="alert">'+savHoldHtml()+'</div>':
  persistent?'':'<div class="panel sav-warn" role="alert"><h3>This browser is not keeping your progress</h3>'+
  '<p>Your progress will be lost when this page closes. Use <b>Save to a file</b> before you leave, and load it next time.</p></div>'
 const now='<div class="panel"><h3>'+(shown===account?'Your progress now':'Your saved progress')+'</h3><dl class="sav-sum">'+
  '<dt>Rank</dt><dd>'+hallEsc(s.rank)+'</dd><dt>Renown</dt><dd>'+savNum(s.renown)+'</dd><dt>Jade</dt><dd>'+savNum(s.jade)+'</dd><dt>Heroes</dt><dd>'+s.heroes+'</dd>'+
  '<dt>Runs</dt><dd>'+savNum(s.runs)+'</dd>'+(s.play>0?'<dt>Play time</dt><dd>'+savPlay(s.play)+' <small>(since saves were added)</small></dd>':'')+
  '<dt>Last saved</dt><dd>'+hallEsc(shown.sav?.at>0?savWhen(shown.sav.at):'not since this update')+'</dd></dl></div>'
 const file='<div class="panel sav-drop" data-ref="savDrop"><h3>Save file</h3>'+
  '<p>Your progress lives in this browser. Before you update the game, move it, or switch browsers, save it to a file, then load that file in the new copy.</p>'+
  '<div class="sav-row">'+hallBtn('Save to a file','savExport','','btn primary')+hallBtn('Load from a file','savPick','','btn')+'</div>'+
  '<input type="file" id="savFile" accept=".json,application/json" hidden tabindex="-1">'+
  '<p class="sav-hint">Or drop a save file here.</p>'+
  (savUndoShown(u)?'<p class="sav-undo">You loaded a save on '+hallEsc(savWhen(u.at))+'. '+hallBtn('Undo','savUndo','','btn sm')+'</p>':'')+'</div>'
 let link=''
 if(savCanLink){
  const st=savLink.state,on=!!savLink.handle
  const line=!on?'<p>Pick a file once and the game keeps it up to date after every save. After an update, link the same file again to carry on.</p>':
   '<p class="sav-state">Linked file: <b>'+hallEsc(savLink.name)+'</b><br>'+
   (st==='ok'?'Last written: '+hallEsc(savLink.last?savWhen(savLink.last):'not yet'):
    st==='prompt'?'The browser needs your permission again.':st==='hold'?'The file holds more progress than this game. Nothing is written until you choose.':'Nothing is written to it until this is solved.')+'</p>'
  link='<div class="panel"><h3>Keep a save file up to date</h3>'+line+
   (savLink.err?'<p class="sav-err" role="status">'+hallEsc(savLink.err)+'</p>':'')+'<div class="sav-row">'+
   (!on?hallBtn('Make a new save file','savLinkNew','','btn')+hallBtn('Use an existing save file','savLinkOpen','','btn'):
    (st==='prompt'?hallBtn('Reconnect save file','savLinkReconnect','','btn primary'):'')+
    (st==='hold'?hallBtn('Compare and choose','savLinkResolve','','btn primary'):'')+
    (st==='error'?hallBtn('Try again','savLinkResolve','','btn primary'):'')+
    hallBtn('Stop updating the file','savUnlink','','btn ghost'))+'</div></div>'
 }
 const code='<div class="panel"><h3>Save code</h3><p>The same progress as a piece of text, handy on phones or to send to yourself.</p>'+
  '<div class="sav-row">'+hallBtn('Copy save code','savCodeCopy','','btn')+hallBtn('Paste save code','savCodePaste','','btn')+'</div></div>'
 return hallHead('Keep your progress','Save')+'<div class="sav-page">'+warn+now+(typeof cloudPanel==='function'?cloudPanel():'')+file+link+code+'</div>'
}
// badge() runs on every lobby redraw, which is where a hold raised by a save (or before this file loaded) first shows.
hallExt.pages.push({id:'saves',name:'Save',glyph:'存',view:savPage,
 // a hold shows the red "!" badge, not the green dot of "something new"
 badge:()=>{savHoldNote();return metaHold?'!':!persistent||savLink.state==='prompt'||savLink.state==='hold'||savLink.state==='error'}})
// Courtyard: a chip only when the linked file needs the player (or while nothing is saved: a hold, lasting until it
// ends), and the first-run card for a fresh save.
hallExt.court.push(()=>{
 let out=''
 if(metaHold)out+=hallBtn('<b>存</b> Not saving','savHoldOpen','','chip sav-chip sav-hold-chip',false,' title="Your progress is not being saved: open Save to see why"')
 if(savLink.state==='prompt')out+=hallBtn('<b>存</b> Reconnect save file','savLinkReconnect','','chip sav-chip')
 else if(savLink.state==='hold')out+=hallBtn('<b>存</b> Your save file has more progress','savLinkResolve','','chip sav-chip')
 else if(savLink.state==='error')out+=hallBtn('<b>存</b> Save file problem','savLinkErrOpen','','chip sav-chip')
 if(savFirstAtLoad&&!savSet.first&&savEmpty(account)&&!metaHold)
  out+='<span class="sav-first" role="note">Played before? '+hallBtn('Load your save','savFirstOpen','','chip sav-chip')+
   hallBtn('×','savFirstNo','','chip sav-x',false,' aria-label="Dismiss" title="Dismiss"')+'</span>'
 return out
})
Object.assign(hallActs,{
 savExport:()=>{savExport()},
 savPick:()=>{if(savBusy())return;const i=$('#savFile');if(i){i.value='';i.click()}},
 savUndo:()=>savUndo(),
 savLinkNew:()=>{savLinkNew()},savLinkOpen:()=>{savLinkOpen()},savLinkReconnect:()=>{savLinkReconnect()},
 savLinkResolve:()=>{savLinkResolve()},savUnlink:()=>{savUnlink()},
 savCodeCopy:()=>{savCodeCopy()},savCodeCopyNow:()=>{savCodeCopyNow()},savLinkErrOpen:()=>hallOpen('saves'),savCodePaste:()=>savCodePaste(),
 savFirstOpen:()=>{savSet.first=true;savSetSave();hallOpen('saves')},
 savFirstNo:()=>{savSet.first=true;savSetSave();hallRefresh();$('#begin')?.focus()},
 savHoldOpen:()=>hallOpen('saves'),savHoldExport:()=>{savExport()},savHoldFresh:()=>savHoldFresh(),savHoldKeep:()=>savHoldKeep(),
 savHoldReload:()=>location.reload(),
 savHoldPlay:()=>{hallCloseDialog();if(hallUi.page==='saves')hallOpen('court')}
})
document.addEventListener('change',e=>{if(e.target&&e.target.id==='savFile'&&e.target.files?.[0])savImportFile(e.target.files[0])})
document.addEventListener('dragover',e=>{
 const z=e.target.closest?.('.sav-drop')
 if(!z)return
 e.preventDefault();z.classList.add('over')
})
document.addEventListener('dragleave',e=>{e.target.closest?.('.sav-drop')?.classList.remove('over')})
document.addEventListener('drop',e=>{
 const z=e.target.closest?.('.sav-drop')
 if(!z)return
 e.preventDefault();z.classList.remove('over')
 savImportFile(e.dataTransfer?.files?.[0])
})
// After a load from a file: one notice with Undo, at the first lobby.
gameOn('lobby',()=>{
 if(!savSet.loaded)return
 const fresh=Date.now()-savSet.loaded<6e5
 savSet.loaded=0;savSetSave()
 if(!fresh||!savUndoRead())return
 setTimeout(()=>{
  const d=$('#hallDialog')
  if(d&&d.open)return
  hallDialog('Save','Progress loaded','<p>Your progress was loaded from the save.</p>',[['OK',null,'primary'],['Undo',()=>savUndo()]])
 },50)
})
addEventListener('load',()=>{savLinkBoot()})
