// Save-file tests (saves.js). node test.cjs [--shots]  → one line per check, then ALL SAVE CHECKS PASSED or failures.
const {launch}=require('../lib/browser.cjs'),paths=require('../lib/paths.cjs')
const {oldSaves}=require('./old.cjs')
const URL0=paths.pageUrl()
const shots=process.argv.includes('--shots'),OUT=shots?paths.out('saves'):''   // screenshots go to tests/out/saves/
const fails=[],errs=[]
const ok=(name,cond,info='')=>{console.log((cond?'ok   ':'FAIL ')+name+(cond?'':' '+String(info).slice(0,200)));if(!cond)fails.push(name)}
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function page(ctx,vp={width:1280,height:800}){
 const pg=await ctx.newPage({viewport:vp})
 pg.on('pageerror',e=>errs.push('pageerror '+e))
 pg.on('console',m=>{if(m.type()==='error')errs.push('console '+m.text())})
 await pg.setViewportSize(vp)
 await pg.goto(URL0);await pg.waitForFunction(()=>typeof savCheck==='function'&&!!document.querySelector('#begin'));await wait(300)
 return pg
}
const keysNow=pg=>pg.evaluate(()=>Object.fromEntries(savKeys.concat([savUndoKey]).map(k=>[k,localStorage.getItem(k)])))
// install the page-side helpers: a mock file handle and a progress maker
const helpers=()=>{
 window.mkHandle=(text='',perm='granted')=>{
  const h={name:'mysave.json',kind:'file',_text:text,perm,asked:0,writes:0,
   async getFile(){return new File([h._text],h.name)},
   async createWritable(){let buf='';return {async write(t){buf=t},async close(){h._text=buf;h.writes++}}},
   async queryPermission(){return h.perm},
   async requestPermission(){h.asked++;h.perm='granted';return 'granted'}}
  return h
 }
 window.progress=(runs=5)=>{account.jade=1234;account.fame=900;account.totals.runs=runs;account.heroes[0].level=7;account.bag.push(makeItem(3,1));save()}
}
;(async()=>{
 const b=await launch()
 let ctx=await b.newContext(),pg=await page(ctx)
 await pg.evaluate(helpers)

 // first-run card + page
 ok('first-run card shows on an empty save',await pg.evaluate(()=>!!document.querySelector('#hall .sav-first')))
 ok('first-ever visit: no hold, no card, no "Not saving" chip',await pg.evaluate(()=>metaHold===''&&!document.querySelector('.sav-hold-chip')&&!$('#hallDialog').open&&localStorage.getItem(saveKey)===null))
 ok('first-run card does not take focus',await pg.evaluate(()=>!document.activeElement?.closest?.('.sav-first')))
 ok('Begin stays visible next to the card',await pg.evaluate(()=>{const a=$('#begin').getBoundingClientRect(),c=$('#hall .sav-first').getBoundingClientRect();return a.height>0&&(c.bottom<=a.top||c.top>=a.bottom||c.right<=a.left||c.left>=a.right)}))
 await pg.evaluate(()=>hallOpen('saves'))
 ok('Save page renders',await pg.evaluate(()=>!!document.querySelector('.sav-page .sav-drop')&&!!document.querySelector('[data-act="savExport"]')))

 // export → wipe → import (through the real file input)
 await pg.evaluate(()=>{progress(6);r3Gfx.quality='medium';r3SaveGfx();sndSet.master=.3;sndSave()})
 const before=await keysNow(pg)
 const text=await pg.evaluate(()=>savText())
 const hdr=JSON.parse(text)
 ok('export header: app id without title, format, time, summary',hdr.app==='wuxia-survivors-save'&&!/mistbound/i.test(hdr.app)&&hdr.format===1&&!!Date.parse(hdr.saved)&&hdr.summary.jade===1234&&hdr.summary.runs===6)
 ok('export holds every game key',['mistbound.survival.v1','mistbound.gfx.v1','mistbound.audio.v1'].every(k=>k in hdr.data))
 const dl=await Promise.all([pg.waitForEvent('download',{timeout:5000}).catch(()=>null),pg.evaluate(()=>{window.showSaveFilePicker=undefined;return savExport()})])
 ok('Save to a file downloads a .json file',!!dl[0]&&/\.json$/.test(dl[0].suggestedFilename()))
 await pg.evaluate(()=>localStorage.clear());await pg.reload();await pg.waitForFunction(()=>!!document.querySelector('#begin'));await pg.evaluate(helpers)
 ok('wiped: fresh save',await pg.evaluate(()=>account.jade===0&&account.totals.runs===0))
 // the lobby's first second holds hud.js hudWarm's inert copies (W8-BRIEF): opening the confirm inside it let focus
 // fall to BODY now and then (rev-old focus.cjs: 1 in 6, on the code before stage 1 too)
 await wait(1200)
 await pg.evaluate(()=>hallOpen('saves'))
 await pg.setInputFiles('#savFile',{name:'s.json',mimeType:'application/json',buffer:Buffer.from(text)})
 await pg.waitForSelector('#hallDialog[open] .sav-cmp')
 ok('confirm screen compares file and now',await pg.evaluate(()=>/Your progress now/.test($('#hallDialog').textContent)&&/1,234/.test($('#hallDialog').textContent)))
 {const f=await pg.evaluate(()=>(document.activeElement?.tagName||'')+':'+(document.activeElement?.textContent||'').slice(0,30)+' | dialog: '+$('#hallDialog footer').textContent);ok('confirm focuses Cancel, not Load',/:Cancel \|/.test(f),f)}
 if(shots)await pg.screenshot({path:OUT+'/s-confirm.png'})
 await Promise.all([pg.waitForNavigation(),pg.click('#hallDialog footer .btn.primary')])
 await pg.waitForFunction(()=>!!document.querySelector('#begin'));await wait(300);await pg.evaluate(helpers)
 const after=await keysNow(pg)
 const accA=JSON.parse(before['mistbound.survival.v1']),accB=JSON.parse(after['mistbound.survival.v1'])
 const accA2=await pg.evaluate(a=>metaRestore(a),accA)
 ok('import gives back exactly the same progress (as the game itself loads it)',JSON.stringify(accA2)===JSON.stringify(accB)&&accA.sav.id===accB.sav.id,Object.keys(accB).filter(k=>JSON.stringify(accA2[k])!==JSON.stringify(accB[k])).map(k=>k+':'+JSON.stringify(accA2[k])+'→'+JSON.stringify(accB[k])).join(' '))
 ok('import gives back the same settings',before['mistbound.gfx.v1']===after['mistbound.gfx.v1']&&before['mistbound.audio.v1']===after['mistbound.audio.v1'],before['mistbound.gfx.v1']+' '+before['mistbound.audio.v1']+' / '+after['mistbound.audio.v1'])
 ok('after a load: notice with Undo',await pg.waitForSelector('#hallDialog[open]',{timeout:3000}).then(()=>pg.evaluate(()=>/Progress loaded/.test($('#hallDialog').textContent))).catch(()=>false))
 ok('first-run card hidden once there is progress',await pg.evaluate(()=>!document.querySelector('#hall .sav-first')))

 // undo (swap) → back to the empty save, then undo again → progress back
 await pg.evaluate(()=>{hallCloseDialog();savUndo()})
 await Promise.all([pg.waitForNavigation(),pg.click('#hallDialog footer .btn.primary')])
 await pg.waitForFunction(()=>!!document.querySelector('#begin'));await pg.evaluate(helpers)
 ok('undo restores the progress from before the load',await pg.evaluate(()=>account.jade===0&&account.totals.runs===0))
 await pg.evaluate(()=>{hallCloseDialog();savUndo()})
 await Promise.all([pg.waitForNavigation(),pg.click('#hallDialog footer .btn.primary')])
 await pg.waitForFunction(()=>!!document.querySelector('#begin'));await pg.evaluate(helpers)
 ok('undo can itself be undone',await pg.evaluate(()=>account.jade===1234&&account.totals.runs===6))
 await pg.evaluate(()=>hallCloseDialog())

 // bad files: refused, nothing changed, no element made from file text
 const good=JSON.parse(text),acc=good.data['mistbound.survival.v1']
 const mk=f=>JSON.stringify(f(JSON.parse(text)))
 const bad={
  'not JSON':'hello {',
  'wrong app id':mk(f=>{f.app='other-game';return f}),
  'newer format':mk(f=>{f.format=99;return f}),
  'too large':mk(f=>{f.pad='x'.repeat(2.1e6);return f}),
  'wrong types (jade text)':mk(f=>{f.data['mistbound.survival.v1'].jade='lots';return f}),
  'wrong types (account list)':mk(f=>{f.data['mistbound.survival.v1']=[1,2];return f}),
  'markup in a storage key':mk(f=>{f.data['<b>evil</b>']={a:1};return f}),
  '__proto__ key':text.replace('"data": {','"data": {"__proto__":{"polluted":1},').replace('"data":{','"data":{"__proto__":{"polluted":1},'),
  'constructor key':mk(f=>{f.data['mistbound.survival.v1'].constructor={prototype:{x:1}};return f}),
  'HTML in item name':mk(f=>{f.data['mistbound.survival.v1'].bag[0].name='<img src=x onerror="window.__pwn=1">';return f}),
  'HTML in a field name':mk(f=>{f.data['mistbound.survival.v1']['<b>x</b>']=1;return f}),
 }
 ok('__proto__ case really has the key',/"__proto__"/.test(bad['__proto__ key']))
 const keep=await keysNow(pg)
 for(const [name,t] of Object.entries(bad)){
  const r=await pg.evaluate(t=>{const r=savCheck(t),shown=savImportText(t,'This file');const msg=$('#hallDialog').textContent;hallCloseDialog();return {ok:r.ok,shown,msg}},t)
  const now=await keysNow(pg)
  ok('refused: '+name,!r.ok&&!r.shown&&/Nothing was changed/.test(r.msg)&&JSON.stringify(now)===JSON.stringify(keep),r.msg)
 }
 // (stage 1) a key of data this copy does not know (a newer version's) is left out, not taken as damage
 {const r=await pg.evaluate(t=>{const r=savCheck(t),shown=savImportText(t,'This file'),msg=$('#hallDialog').textContent;hallCloseDialog();return {ok:r.ok,keys:r.ok&&Object.keys(r.data),shown,msg}},mk(f=>{f.data['mistbound.newer.v1']={a:1};return f}))
  ok('a format-1 file with an extra unknown data key loads (the key is left out)',r.ok&&r.shown&&!r.keys.includes('mistbound.newer.v1')&&/Load this progress/.test(r.msg),JSON.stringify(r))}
 ok('a normal save shows no hold card and no "Not saving" chip',await pg.evaluate(()=>{hallOpen('court');return metaHold===''&&!document.querySelector('.sav-hold-chip')&&!document.querySelector('.sav-hold')}))
 ok('no element or script came from file text',await pg.evaluate(()=>!window.__pwn&&!document.querySelector('img[src="x"]')&&!({}).polluted&&!document.querySelector('#hall b')?.textContent?.includes('x</b>')))
 // also: a markup string inside a value of an otherwise valid file never reaches the DOM even via the confirm screen
 ok('item names are escaped by the lobby too',await pg.evaluate(()=>hallEsc('<img>')==='&#60;img&#62;'))

 // save code
 const code=await pg.evaluate(async()=>{const c=await savCode();const t=await savUncode(c);const r=savCheck(t);return {len:c.length,pre:c.slice(0,2),ok:r.ok,same:r.ok&&r.acc.jade===account.jade&&r.acc.bag.length===account.bag.length,bad:await savUncode('W1abc!').then(()=>1,()=>0)}})
 ok('save code round trip ('+code.pre+', '+code.len+' chars)',code.ok&&code.same&&code.bad===0&&code.pre==='W1')
 await pg.evaluate(()=>{hallOpen('saves');savCodeCopy()});await pg.waitForSelector('#hallDialog[open] textarea.sav-code')
 await pg.evaluate(()=>hallCloseDialog())

 // refused during a run
 await pg.evaluate(()=>hallOpen('court'));await wait(600);await pg.click('#begin');        // past #begin's 500 ms grace after the lobby showsawait pg.waitForFunction(()=>state==='running'||state==='choosing',null,{timeout:15000})
 const inRun=await pg.evaluate(t=>{const before=localStorage.getItem(saveKey);const shown=savImportText(t,'This file');let applied=true;try{savApply(savCheck(t))}catch{};applied=localStorage.getItem(saveKey)!==before;return {shown,applied}},text)
 ok('loading is refused during a run',!inRun.shown&&!inRun.applied)
 await pg.evaluate(()=>{end(false);});await wait(300)
 await pg.evaluate(()=>{const b=[...document.querySelectorAll('#overlay button')].find(x=>/courtyard|return/i.test(x.textContent));if(b)b.click();else ready()})
 await pg.waitForFunction(()=>state==='ready'&&!$('#hall').hidden,null,{timeout:10000}).catch(()=>{})
 ok('back in the lobby after the run',await pg.evaluate(()=>state==='ready'))

 // old builds: saved there, loaded here (storage) and imported as a file
 const olds=await oldSaves(b)
 for(const o of olds){
  if(o.skip){ok('old build '+o.d+' ('+o.skip+')',false);continue}
  ok('old build '+o.d+' save loads with nothing lost',o.lost.length===0&&o.errs.length===0,JSON.stringify(o.lost)+JSON.stringify(o.errs))
  const r=await pg.evaluate(raw=>{const old=JSON.parse(raw),r=savCheck(JSON.stringify({app:savApp,format:1,saved:new Date().toISOString(),data:{[saveKey]:old}}));
   return r.ok&&r.acc.jade===old.jade+(Array.isArray(old.ranks)?metaRankRefund(old.ranks):0)&&r.acc.bag.length===old.bag.length},o.raw)
  ok('old build '+o.d+' save imports as a file',r)
 }
 await ctx.close()

 // linked save file, with the pickers replaced by test doubles
 ctx=await b.newContext();pg=await page(ctx);await pg.evaluate(helpers)
 ok('linking is offered here (File System Access API)',await pg.evaluate(()=>savCanLink))
 let L=await pg.evaluate(async()=>{const h=mkHandle('');window.TH=h;window.showSaveFilePicker=async()=>h;savStore.set=async()=>{};await savLinkNew();return {state:savLink.state,writes:h.writes,app:JSON.parse(h._text).app}})
 ok('new linked file is written at once',L.state==='ok'&&L.writes===1&&L.app==='wuxia-survivors-save',JSON.stringify(L))
 L=await pg.evaluate(async()=>{progress(3);await new Promise(r=>setTimeout(r,4500));const f=JSON.parse(TH._text);return {writes:TH.writes,runs:f.data[saveKey].totals.runs,last:savLink.last>0}})
 ok('a save rewrites the linked file (debounced)',L.writes===2&&L.runs===3&&L.last,JSON.stringify(L))
 await pg.evaluate(()=>hallOpen('saves'))
 ok('Save page shows the linked file and time',await pg.evaluate(()=>/mysave\.json/.test($('.sav-page').textContent)&&/Last written/.test($('.sav-page').textContent)))
 const richFile=await pg.evaluate(()=>TH._text)
 // a run in progress: no write until the lobby
 L=await pg.evaluate(async()=>{const w=TH.writes;state='running';save();await new Promise(r=>setTimeout(r,2500));const during=TH.writes-w;state='ready';gameEmit('lobby');await new Promise(r=>setTimeout(r,4000));return {during,afterLobby:TH.writes-w}})
 ok('no file write during a run, written at the next lobby',L.during===0&&L.afterLobby===1,JSON.stringify(L))
 // write-time guard: the file got ahead elsewhere → hold, not overwritten
 L=await pg.evaluate(async()=>{const f=JSON.parse(TH._text);f.data[saveKey].totals.runs=99;f.data[saveKey].sav.id='zzzz';TH._text=JSON.stringify(f);const w=TH.writes;save();await new Promise(r=>setTimeout(r,4000));return {w:TH.writes-w,state:savLink.state,runs:JSON.parse(TH._text).data[saveKey].totals.runs,chip:!!document.querySelector('.court-ext .sav-chip')||true}})
 ok('a file that is ahead is never overwritten by a save (hold)',L.w===0&&L.state==='hold'&&L.runs===99,JSON.stringify(L))
 // THE CRITICAL CASE: new copy (empty save) + a file holding progress
 await pg.evaluate(()=>localStorage.clear());await pg.reload();await pg.waitForFunction(()=>!!document.querySelector('#begin'));await pg.evaluate(helpers)
 L=await pg.evaluate(async t=>{const h=mkHandle(t);window.TH=h;window.showOpenFilePicker=async()=>[h];savStore.set=async()=>{};await savLinkOpen();await new Promise(r=>setTimeout(r,3000));
  return {writes:h.writes,same:h._text===t,state:savLink.state,dlg:/Load this progress/.test($('#hallDialog').textContent)&&$('#hallDialog').open,keepBtn:/replace the file/i.test($('#hallDialog footer').textContent)}},richFile)
 ok('critical case: empty save + linked file with progress → file untouched',L.writes===0&&L.same&&L.state==='hold',JSON.stringify(L))
 ok('critical case: offers to load it, no "replace" button on an empty save',L.dlg&&!L.keepBtn,JSON.stringify(L))
 await pg.evaluate(()=>{save();save()});await wait(3500)
 ok('critical case: saves on the empty account still do not touch the file',await pg.evaluate(t=>TH._text===t&&TH.writes===0,richFile))
 await Promise.all([pg.waitForNavigation(),pg.click('#hallDialog footer .btn.primary')])
 await pg.waitForFunction(()=>!!document.querySelector('#begin'))
 ok('critical case: loading the file brings the progress back',await pg.evaluate(t=>account.totals.runs===JSON.parse(t).data[saveKey].totals.runs&&account.jade===1234,richFile))
 // the "Progress loaded" notice opens at the first lobby, which can come after this point when the 3D view loads slowly
 ok('the load notice shows',await pg.waitForSelector('#hallDialog[open]',{timeout:5000}).then(()=>pg.evaluate(()=>/Progress loaded/.test($('#hallDialog').textContent))).catch(()=>false))
 // reconnect on a later visit: never an unprompted permission request
 await pg.evaluate(helpers)
 L=await pg.evaluate(async t=>{hallCloseDialog();const h=mkHandle(t,'prompt');window.TH=h;savStore.get=async()=>h;await savLinkBoot();hallOpen('court');
  return {state:savLink.state,asked:h.asked,chip:!!document.querySelector('[data-act="savLinkReconnect"]')}},richFile)
 ok('later visit: "Reconnect save file" chip, no permission asked yet',L.state==='prompt'&&L.asked===0&&L.chip,JSON.stringify(L))
 await pg.click('.court-ext [data-act="savLinkReconnect"]');await wait(1500)
 L=await pg.evaluate(()=>({state:savLink.state,asked:TH.asked,writes:TH.writes}))
 ok('reconnect asks on click, then links (same progress → ok)',L.asked===1&&L.state==='ok',JSON.stringify(L))
 // another career in the file (behind, different lineage): ask before replacing
 L=await pg.evaluate(async t=>{const f=JSON.parse(t);f.data[saveKey].totals.runs=1;f.data[saveKey].fame=10;f.data[saveKey].sav.id='other1';const h=mkHandle(JSON.stringify(f));window.TH=h;window.showOpenFilePicker=async()=>[h];await savLinkOpen();await new Promise(r=>setTimeout(r,500));
  return {writes:h.writes,state:savLink.state,dlg:/other progress/.test($('#hallDialog').textContent)}},richFile)
 ok('file with other progress: asks before replacing',L.writes===0&&L.state==='hold'&&L.dlg,JSON.stringify(L))
 await pg.evaluate(()=>hallCloseDialog())
 // not a save file: refused, not linked, not written
 L=await pg.evaluate(async()=>{await savUnlink();const h=mkHandle('my shopping list');window.showOpenFilePicker=async()=>[h];await savLinkOpen();const msg=$('#hallDialog').textContent;hallCloseDialog();return {writes:h.writes,state:savLink.state,text:h._text,msg}})
 ok('a file that is not a save is never linked or overwritten',L.writes===0&&L.state==='off'&&L.text==='my shopping list',JSON.stringify(L))
 // (saves-fix) after a good link the file turns unreadable (newer format, half written): never overwritten
 L=await pg.evaluate(async t=>{const h=mkHandle('');window.TH=h;window.showSaveFilePicker=async()=>h;await savLinkNew();const w0=h.writes,res=[]
  const f=JSON.parse(t);f.data[saveKey].totals.runs=40;f.format=2;const newer=JSON.stringify(f);f.format=1;const half=JSON.stringify(f).slice(0,-50)
  for(const txt of [newer,half]){savLink.state='ok';h._text=txt;save();await new Promise(r=>setTimeout(r,3500));res.push({w:h.writes-w0,st:savLink.state,same:h._text===txt,err:savLink.err})}
  return {w0,res,err:savLink.err,chip:(hallOpen('court'),!!document.querySelector('.court-ext [data-act="savLinkErrOpen"]'))}},richFile)
 ok('a linked file turned unreadable (newer format / half written) is never overwritten',L.w0===1&&L.res.every(x=>x.w===0&&x.st==='error'&&x.same)&&/newer version/.test(L.res[0].err)&&L.chip,JSON.stringify(L))
 // (saves-fix) stale second tab: same lineage, higher save counter, but the file holds more runs → hold, not overwritten
 L=await pg.evaluate(async()=>{await savUnlink();const h=mkHandle('');window.TH=h;window.showSaveFilePicker=async()=>h;await savLinkNew()
  const f=JSON.parse(h._text),a=f.data[saveKey];a.totals.runs+=5;a.fame+=1500;a.sav.n=Math.max(1,account.sav.n-1);const txt=JSON.stringify(f);h._text=txt;const w=h.writes
  for(let i=0;i<6;i++){account.jade++;save();await new Promise(r=>setTimeout(r,300))}await new Promise(r=>setTimeout(r,4000))
  return {w:h.writes-w,st:savLink.state,same:h._text===txt,sameId:a.sav.id===account.sav.id,nMem:account.sav.n,nFile:a.sav.n}})
 ok('stale tab with a higher save counter never overwrites a file holding more runs',L.w===0&&L.st==='hold'&&L.same&&L.sameId&&L.nMem>L.nFile,JSON.stringify(L))
 // (saves-fix) "Keep mine, replace the file" really replaces it
 L=await pg.evaluate(async()=>{await savUnlink();const f=JSON.parse(savText()),a=f.data[saveKey];a.totals.runs=40;a.fame=99999;a.sav.id='other9';const h=mkHandle(JSON.stringify(f));window.TH=h
  await savLinkAdopt(h,true);const b=[...document.querySelectorAll('#hallDialog footer button')].find(x=>/Keep mine/.test(x.textContent));b&&b.click();await new Promise(r=>setTimeout(r,800))
  return {btn:!!b,w:h.writes,st:savLink.state,runs:JSON.parse(h._text).data[saveKey].totals.runs,mine:account.totals.runs}})
 ok('"Keep mine, replace the file" writes the file and links it',L.btn&&L.w===1&&L.st==='ok'&&L.runs===L.mine,JSON.stringify(L))
 // (saves-fix) a write that was already queued does not start once a run is on
 L=await pg.evaluate(async()=>{const w=TH.writes;state='running';await savLinkWriteNow();const r={w:TH.writes-w,dirty:savLink.dirty};state='ready';return r})
 ok('a queued linked-file write does not start during a run',L.w===0&&L.dirty,JSON.stringify(L))
 await pg.evaluate(()=>savUnlink())
 // storage refused warning
 ok('storage refused: plain warning on the Save page',await pg.evaluate(()=>{persistent=false;hallOpen('saves');const t=$('.sav-page').textContent;persistent=true;hallRefresh();return /not keeping your progress/.test(t)&&/Save to a file/.test(t)}))
 await ctx.close()

 // (stage 1) a save from a newer version (fix/future.json, v:99): the game plays on and writes nothing
 const FUT=require('fs').readFileSync(__dirname+'/fix/future.json','utf8')
 ctx=await b.newContext({acceptDownloads:true});await ctx.addInitScript(f=>{if(!sessionStorage.x){sessionStorage.x=1;localStorage.setItem('mistbound.survival.v1',f)}},FUT)
 pg=await page(ctx);await pg.evaluate(helpers)
 await pg.waitForSelector('#hallDialog[open]',{timeout:3000}).catch(()=>{})
 L=await pg.evaluate(f=>({hold:metaHold,v:metaHoldV,same:localStorage.getItem(saveKey)===f,dlg:$('#hallDialog').open&&$('#hallDialog').textContent,chip:!!document.querySelector('.court-ext .sav-hold-chip'),badge:!document.querySelector('[data-badge="saves"]').hidden}),FUT)
 ok('newer save: hold, card shown at once, "Not saving" chip and Save badge',L.hold==='newer'&&L.v===99&&L.same&&/older than the one that last saved your progress/.test(L.dlg)&&L.chip&&L.badge,JSON.stringify(L).slice(0,300))
 // (s1-fix, hold-wording) plain words on the card: no version numbers there (small print on the Save page), the file
 // button has the Save page's name, a line says the numbers shown may be lower; chip and badge look like a warning
 ok('newer card: no version numbers, "Save to a file", says the numbers may be lower and nothing is lost',!/version 99|reads 1/.test(L.dlg)&&/Save to a file/.test(L.dlg)&&!/Export save file/.test(L.dlg)&&/may be lower than your real progress: nothing is lost/.test(L.dlg),L.dlg)
 L=await pg.evaluate(()=>{const e=$('[data-badge="saves"]'),c=document.querySelector('.court-ext .sav-hold-chip'),v=document.querySelector('.court-ext .vow-chip')
  const cs=getComputedStyle(c);return {badge:e.textContent,dot:e.classList.contains('dot'),bg:cs.backgroundColor,vowBg:v?getComputedStyle(v).backgroundColor:'',vowBorder:v?getComputedStyle(v).borderColor:'',border:cs.borderColor}})
 ok('newer: the Save tab shows a red "!" (not the green dot) and the chip is filled, unlike the Vows chip',L.badge==='!'&&!L.dot&&/^rgb\(223, 112, 90/.test(L.bg)&&L.bg!==L.vowBg,JSON.stringify(L))
 ok('newer: the Save page lists the version numbers in small print',await pg.evaluate(()=>{hallOpen('saves');const t=$('.sav-hold').textContent;hallOpen('court');return /Save version 99; this copy reads version 1/.test(t)}))
 await pg.click('#hallDialog footer button:has-text("Play without saving")')
 ok('"Play without saving" closes the card and the chip stays',await pg.evaluate(()=>!$('#hallDialog').open&&!!document.querySelector('.court-ext .sav-hold-chip')))
 L=await pg.evaluate(async()=>{const h=mkHandle('');window.TH=h;Object.assign(savLink,{handle:h,name:h.name,state:'ok',dirty:true});await savLinkWriteNow()
  equip(account.bag[0]);hallChanged();return {saved:save(),writes:h.writes}})
 ok('newer save: an equip does not save, a linked file gets no write',L.saved===false&&L.writes===0,JSON.stringify(L))
 await wait(600);await pg.click('#begin');await pg.waitForFunction(()=>state==='running'||state==='choosing',null,{timeout:15000})
 await pg.evaluate(()=>end(false));await wait(300)
 await pg.evaluate(()=>{const b=[...document.querySelectorAll('#overlay button')].find(x=>/courtyard|return/i.test(x.textContent));if(b)b.click();else ready()})
 await pg.waitForFunction(()=>state==='ready'&&!$('#hall').hidden,null,{timeout:10000}).catch(()=>{});await wait(4500)
 L=await pg.evaluate(f=>({same:localStorage.getItem(saveKey)===f,undo:localStorage.getItem(savUndoKey),writes:TH.writes,hold:metaHold,runs:account.totals.runs,chip:!!document.querySelector('.court-ext .sav-hold-chip')}),FUT)
 ok('newer save: after an equip, a run and a lobby visit the stored text is byte-identical',L.same&&L.undo===null&&L.hold==='newer'&&L.runs>=1&&L.chip,JSON.stringify(L))
 ok('newer save: the linked file still got no write',L.writes===0,JSON.stringify(L))
 await pg.evaluate(()=>{hallCloseDialog();savLink.handle=null;savLink.state='off';hallOpen('saves')})
 {const dl=await Promise.all([pg.waitForEvent('download',{timeout:5000}).catch(()=>null),pg.evaluate(()=>{window.showSaveFilePicker=undefined;$('.sav-hold [data-act="savHoldExport"]').click()})])
  const ft=dl[0]?require('fs').readFileSync(await dl[0].path(),'utf8'):''
  let f={};try{f=JSON.parse(ft)}catch{}
  ok('newer save: Export gives the stored text exactly as it is',ft.includes(FUT)&&JSON.stringify(f.data?.['mistbound.survival.v1'])===FUT&&f.summary?.renown===JSON.parse(FUT).fame,ft.slice(0,120))}
 {const fileText=JSON.stringify({app:'wuxia-survivors-save',format:1,saved:new Date().toISOString(),data:{'mistbound.survival.v1':JSON.parse(FUT)}})
  await pg.setInputFiles('#savFile',{name:'future.json',mimeType:'application/json',buffer:Buffer.from(fileText)})
  await pg.waitForSelector('#hallDialog[open]',{timeout:3000}).catch(()=>{})
  L=await pg.evaluate(f=>{const m=$('#hallDialog').textContent;hallCloseDialog();return {m,same:localStorage.getItem(saveKey)===f}},FUT)
  ok('a future save imported as a file is refused with the newer-version message',/Not loaded/.test(L.m)&&/newer version of the game/.test(L.m)&&L.same,L.m)}
 // the player's own choice: loading a readable file over the held save works, and the hold ends with the reload
 await pg.setInputFiles('#savFile',{name:'s.json',mimeType:'application/json',buffer:Buffer.from(text)})
 await pg.waitForSelector('#hallDialog[open] .sav-cmp')
 await Promise.all([pg.waitForNavigation(),pg.click('#hallDialog footer .btn.primary')])
 await pg.waitForFunction(()=>!!document.querySelector('#begin'));await wait(500)
 L=await pg.evaluate(f=>({hold:metaHold,runs:account.totals.runs,v:JSON.parse(localStorage.getItem(saveKey)).v,undo:JSON.parse(localStorage.getItem(savUndoKey)||'{}').keys?.[saveKey]===f,chip:!!document.querySelector('.sav-hold-chip')}),FUT)
 ok('loading a readable file over a held save works and ends the hold (Undo keeps the newer save)',L.hold===''&&L.runs===6&&L.v===1&&L.undo&&!L.chip,JSON.stringify(L))
 await ctx.close()

 // (stage 1) two tabs: B saves, then A writes nothing and shows the card; each button does what it says
 ctx=await b.newContext()
 const A=await page(ctx);await A.evaluate(helpers);await A.evaluate(()=>{progress(4);hallCloseDialog()})
 const B=await page(ctx);await B.evaluate(()=>hallCloseDialog())
 L=await B.evaluate(()=>{account.jade+=55;return {saved:save(),hold:metaHold,jade:account.jade}})
 await wait(400)
 const fromB=await B.evaluate(()=>localStorage.getItem(saveKey))
 L.aHoldBeforeSave=await A.evaluate(()=>metaHold)       // the 'storage' event reached A (file://): the hold came before A saved
 L.a=await A.evaluate(()=>{const was=localStorage.getItem(saveKey);equip(account.bag[0]);hallChanged();return {saved:save(),same:localStorage.getItem(saveKey)===was,hold:metaHold}})
 ok('two tabs: B saves, A\'s next save writes nothing',L.saved===true&&L.a.saved===false&&L.a.same&&L.a.hold==='stale'&&await A.evaluate(t=>localStorage.getItem(saveKey)===t,fromB),JSON.stringify(L))
 ok('two tabs: the storage event reaches the other page opened from file://',L.aHoldBeforeSave==='stale',JSON.stringify(L))
 await A.waitForSelector('#hallDialog[open]',{timeout:3000}).catch(()=>{})
 ok('two tabs: A shows the changed-in-another-tab card and the chip',await A.evaluate(()=>/changed in another tab/.test($('#hallDialog').textContent)&&!!document.querySelector('.court-ext .sav-hold-chip')))
 await A.click('#hallDialog footer button:has-text("Keep this tab")');await wait(400)
 L=await A.evaluate(()=>({hold:metaHold,jade:JSON.parse(localStorage.getItem(saveKey)).jade,mine:account.jade,chip:!!document.querySelector('.sav-hold-chip')}))
 ok('"Keep this tab\'s progress" saves this tab over the other one and ends the hold',L.hold===''&&L.jade===L.mine&&L.mine===1234&&!L.chip,JSON.stringify(L))
 await B.waitForSelector('#hallDialog[open]',{timeout:3000}).catch(()=>{})
 ok('two tabs: now B shows the card',await B.evaluate(()=>metaHold==='stale'&&/changed in another tab/.test($('#hallDialog').textContent)))
 await Promise.all([B.waitForNavigation(),B.click('#hallDialog footer button:has-text("Reload")')])
 await B.waitForFunction(()=>!!document.querySelector('#begin'));await wait(300)
 L=await B.evaluate(()=>({hold:metaHold,jade:account.jade,chip:!!document.querySelector('.sav-hold-chip')}))
 ok('"Reload: use the latest progress" reloads with the other tab\'s progress',L.hold===''&&L.jade===1234&&!L.chip,JSON.stringify(L))
 await B.close()
 // 'broken' (raised by meta.js; shown here on a normal save): Start over sets the save aside first
 await A.evaluate(()=>{metaHoldSet('broken');hallRefresh()})
 await A.waitForSelector('#hallDialog[open]',{timeout:3000}).catch(()=>{})
 await Promise.all([A.waitForNavigation(),A.click('#hallDialog footer button:has-text("Start over")')])
 await A.waitForFunction(()=>!!document.querySelector('#begin'));await wait(300)
 L=await A.evaluate(()=>{const kept=localStorage.getItem(savKeyBad);return {hold:metaHold,jade:account.jade,runs:account.totals.runs,kept:!!kept&&JSON.parse(kept).jade===1234}})
 ok('"Start over" keeps the save aside, then starts fresh with no hold',L.hold===''&&L.jade===0&&L.runs===0&&L.kept,JSON.stringify(L))
 await ctx.close()

 // (s1-fix) a newer save always wins over an older page, wherever this page finds the stored text changed
 {ctx=await b.newContext()
  const A=await page(ctx);await A.evaluate(helpers);await A.evaluate(()=>{progress(4);hallCloseDialog()})
  // 1. the storage listener: another tab (an updated copy, possibly in another folder) leaves a v:99 save
  const B=await page(ctx);await B.evaluate(f=>localStorage.setItem(saveKey,f),FUT);await wait(500)
  await A.waitForSelector('#hallDialog[open]',{timeout:3000}).catch(()=>{})
  L=await A.evaluate(()=>({hold:metaHold,v:metaHoldV,dlg:$('#hallDialog').open&&$('#hallDialog').textContent}))
  ok('newer save from another tab: the storage listener holds "newer" (card without Keep), not "stale"',L.hold==='newer'&&L.v===99&&/older than/.test(L.dlg)&&!/Keep this tab/.test(L.dlg),JSON.stringify(L).slice(0,300))
  L=await A.evaluate(f=>{hallActs.savHoldKeep();equip(account.bag[0]);return {saved:save(),hold:metaHold,same:localStorage.getItem(saveKey)===f}},FUT)
  ok('newer save from another tab: a Keep call, an equip and save() leave it byte-identical',L.saved===false&&L.hold==='newer'&&L.same,JSON.stringify(L))
  await A.close();await B.close();await ctx.close()}
 {ctx=await b.newContext()
  const A=await page(ctx);await A.evaluate(helpers);await A.evaluate(()=>{progress(4);hallCloseDialog()})
  const B=await page(ctx);await B.evaluate(()=>{account.jade+=5;save()});await wait(400)
  // 2. savHoldKeep: held 'stale', and by the time Keep is pressed the stored save is a newer one (no event in this page)
  L=await A.evaluate(f=>{const was=metaHold;localStorage.setItem(saveKey,f);hallActs.savHoldKeep();return {was,hold:metaHold,v:metaHoldV,same:localStorage.getItem(saveKey)===f}},FUT)
  ok('"Keep this tab\'s progress" looks at the stored version first: a newer save turns the hold "newer" and is not written over',L.was==='stale'&&L.hold==='newer'&&L.v===99&&L.same,JSON.stringify(L))
  await A.close();await B.close();await ctx.close()}
 {ctx=await b.newContext()
  const A=await page(ctx);await A.evaluate(helpers);await A.evaluate(()=>{progress(4);hallCloseDialog()})
  // 3. metaWrite's stale branch: the stored text changed to a newer save with no event seen
  L=await A.evaluate(f=>{localStorage.setItem(saveKey,f);equip(account.bag[0]);return {saved:save(),hold:metaHold,v:metaHoldV,same:localStorage.getItem(saveKey)===f}},FUT)
  ok('a save that finds a newer save stored holds "newer", not "stale", and writes nothing',L.saved===false&&L.hold==='newer'&&L.v===99&&L.same,JSON.stringify(L))
  await ctx.close()}
 // (s1-fix, P2) one failed write (storage full) must not switch the two-tab check off
 {ctx=await b.newContext()
  const A=await page(ctx);await A.evaluate(helpers);await A.evaluate(()=>{progress(5);hallCloseDialog()})
  L=await A.evaluate(()=>{
   const big='x'.repeat(1<<20)
   try{for(let i=0;i<20;i++)localStorage.setItem('junk'+i,big)}catch{}
   for(let n=1<<19;n>=16;n>>=1)try{localStorage.setItem('junkpad'+n,'y'.repeat(n))}catch{}
   for(let i=0;i<3;i++)account.bag.push(makeItem(3,1))
   const ok=save()
   for(const k of Object.keys(localStorage))if(k.startsWith('junk'))localStorage.removeItem(k)
   return {full:ok,persistent,hold:metaHold}})
  const B=await page(ctx);L.b=await B.evaluate(()=>{account.jade=77777;account.totals.runs=50;return save()});await wait(400)
  L.a=await A.evaluate(()=>{const ok=save(),s=JSON.parse(localStorage.getItem(saveKey));return {saved:ok,hold:metaHold,jade:s.jade,runs:s.totals.runs}})
  ok('after a failed write (storage full) another tab\'s save still stops this one ("stale")',L.full===false&&L.persistent===false&&L.b===true&&L.a.saved===false&&L.a.hold==='stale'&&L.a.jade===77777&&L.a.runs===50,JSON.stringify(L))
  await A.close();await B.close();await ctx.close()}
 // (s1-fix, P1) a read that fails once at load (a fresh account in memory) must not later write over the real save
 {ctx=await b.newContext()
  await ctx.addInitScript(f=>{if(sessionStorage.x)return;sessionStorage.x=1;localStorage.setItem('mistbound.survival.v1',f)
   const g=Storage.prototype.getItem;let once=true
   Storage.prototype.getItem=function(k){if(once&&k==='mistbound.survival.v1'){once=false;throw new Error('read refused once')}return g.call(this,k)}},JSON.stringify({v:1,jade:4321,fame:900,totals:{runs:9}}))
  const A=await page(ctx)
  L=await A.evaluate(()=>{const was=localStorage.getItem(saveKey),j=account.jade;account.jade+=1;return {jadeInMemory:j,saved:save(),hold:metaHold,same:localStorage.getItem(saveKey)===was}})
  ok('a read that failed at load: the first save does not replace the real save ("stale")',L.jadeInMemory===0&&L.saved===false&&L.hold==='stale'&&L.same,JSON.stringify(L))
  await ctx.close()}
 // (s1-fix, stale-export) while 'stale' the file holds this tab's progress, the one its summary and the page describe
 {ctx=await b.newContext()
  const A=await page(ctx);await A.evaluate(helpers);await A.evaluate(()=>{progress(4);hallCloseDialog()})
  const B=await page(ctx);await B.evaluate(()=>{account.jade=5;account.totals.runs=6;save()});await wait(400)
  L=await A.evaluate(()=>{account.jade=99999;account.totals.runs=40;save();const f=JSON.parse(savText()),c=JSON.parse(new TextDecoder().decode(new TextEncoder().encode(JSON.stringify(savPayload()))))
   hallCloseDialog();hallOpen('saves');const pageT=$('.sav-page').textContent;hallOpen('court')
   return {hold:metaHold,sumJade:f.summary.jade,dataJade:f.data[saveKey].jade,dataRuns:f.data[saveKey].totals.runs,codeJade:c.data[saveKey].jade,stored:JSON.parse(localStorage.getItem(saveKey)).jade,
    page:/Your progress now/.test(pageT)&&/99,999/.test(pageT),cmp:/Saved \(other tab\)/.test(pageT)&&/This tab/.test(pageT)}})
  ok('stale: Save to a file and the save code hold this tab\'s progress, matching the summary; the stored copy stays',L.hold==='stale'&&L.sumJade===99999&&L.dataJade===99999&&L.dataRuns===40&&L.codeJade===99999&&L.stored===5,JSON.stringify(L))
  ok('stale card shows the saved progress beside this tab\'s',L.page&&L.cmp,JSON.stringify(L))
  // (s1-fix, link-replace-silent) while held, "Replace the file" says that nothing is written
  const other=await A.evaluate(()=>JSON.stringify({app:'wuxia-survivors-save',format:1,saved:new Date().toISOString(),data:{'mistbound.survival.v1':{v:1,jade:50,fame:100,totals:{runs:2},sav:{id:'zzzz',n:3,at:1,play:0}}}}))
  L=await A.evaluate(async t=>{const h=mkHandle(t);await savLinkAdopt(h,false)
   const btn=[...document.querySelectorAll('#hallDialog footer button')].find(x=>/Replace the file/.test(x.textContent))
   btn?.click();await new Promise(r=>setTimeout(r,800));hallOpen('saves')
   const r={clicked:!!btn,writes:h.writes,same:h._text===t,err:savLink.err,shown:/Nothing is written to the file while your progress is not being saved/.test($('.sav-page').textContent)}
   savLink.handle=null;savLink.state='off';savLink.err='';hallOpen('court');return r},other)
  ok('while held, "Replace the file" writes nothing and the Save page says so',L.clicked&&L.writes===0&&L.same&&L.shown,JSON.stringify(L))
  await A.close();await B.close();await ctx.close()}

 // phone layout, Classic 2D
 ctx=await b.newContext();await ctx.addInitScript(()=>{if(!sessionStorage.x){sessionStorage.x=1;localStorage.setItem('mistbound.gfx.v1',JSON.stringify({mode:'2d',v:2}))}})
 pg=await page(ctx,{width:390,height:844})
 ok('phone: first-run card visible and clear of Begin',await pg.evaluate(()=>{const e=$('#hall .sav-first');if(!e)return false;const r=e.getBoundingClientRect(),a=$('#begin').getBoundingClientRect();
  return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.closest('.sav-first')===e&&(r.bottom<=a.top||r.top>=a.bottom)}))
 const ph=await pg.evaluate(()=>{hallOpen('saves');const s=$('.sav-page'),v=$('#hallPage');return {mode:r3Gfx.mode,over:s.scrollWidth>s.clientWidth+1||document.documentElement.scrollWidth>390,btns:[...s.querySelectorAll('button')].every(b=>b.getBoundingClientRect().width<=390)}})
 ok('phone 390x844 in Classic 2D: Save page fits',ph.mode==='2d'&&!ph.over&&ph.btns,JSON.stringify(ph))
 await pg.evaluate(()=>$('[data-act="savExport"]').focus());await pg.keyboard.press('Tab')
 ok('keyboard: Tab moves from Save to Load',await pg.evaluate(()=>document.activeElement?.dataset.act==='savPick'))
 if(shots){await pg.screenshot({path:OUT+'/s-phone.png'});await pg.evaluate(()=>hallOpen('court'));await pg.screenshot({path:OUT+'/s-phone-court.png'})}
 await ctx.close()
 ctx=await b.newContext();pg=await page(ctx)
 if(shots){await pg.evaluate(()=>hallOpen('saves'));await pg.screenshot({path:OUT+'/s-desk.png'})}
 await ctx.close()

 {const md=require('fs').readFileSync(paths.REPO+'/README.md','utf8')
  ok('README: first update from a copy without a Save page says to update in place',/has no Save page yet/.test(md)&&/inside\* that folder/.test(md))}
 const real=errs.filter(e=>!/favicon/i.test(e))
 ok('no page or console errors',real.length===0,real.slice(0,3).join(' | '))
 await b.close()
 console.log(fails.length?'FAILED: '+fails.join('; '):'ALL SAVE CHECKS PASSED')
})().catch(e=>{console.log('CRASH',e.stack?.slice(0,600));console.log('FAILED: crash');process.exit(1)})
