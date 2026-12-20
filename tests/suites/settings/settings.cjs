// Settings rows, the measured display rate and the automatic quality level.
//  1. The rows of the Settings dialog and the pause menu: a choice, a toggle and a slider work. The "Frame rate" row
//     offers rates that follow the measured display rate: an open row is drawn again when that rate changes, a button
//     sets the rate it shows wherever that rate is in the list now, and a rate that is no longer offered sets nothing.
//  2. The display rate is told apart near 48 and 72 Hz, which lie on the edge of the 4% around 50 and 75.
//  3. A new run starts with the short wait before the game tries higher quality again.
//  4. Attack effects drop to the detail of Low quality while the game has lowered quality by itself: from level 4,
//     until the level is back at 2.
// usage: node settings.cjs      The display rate is pretended, so the result does not depend on the display.
const T=require('../../lib/paths.cjs'),B=require('../../lib/browser.cjs')
const page=T.pageUrl()
let fails=0
const ok=(name,cond,info)=>{if(!cond)fails++;console.log((cond?'ok   ':'FAIL ')+name+(info!==undefined?'  '+JSON.stringify(info):''))}
;(async()=>{
 const b=await B.launch({args:['--ignore-gpu-blocklist','--enable-unsafe-swiftshader','--mute-audio']})
 const ctx=await b.newContext({viewport:{width:1280,height:800}}),pg=await ctx.newPage()
 const errs=[];pg.on('pageerror',e=>errs.push('pageerror: '+String(e).slice(0,300)));pg.on('console',m=>{if(m.type()==='error'&&!/Failed to load resource|ERR_FILE_NOT_FOUND|CORS|net::/.test(m.text()))errs.push('console: '+m.text().slice(0,300))})
 await pg.goto(page);await pg.waitForFunction(()=>typeof r3Pace==='object'&&r3Pace.hz>0,null,{timeout:20000});await pg.waitForTimeout(800)
 // the buttons of a settings row as text, the pressed one marked with *
 const row=(sel,id='fpsCap')=>pg.evaluate(([sel,id])=>{const r=document.querySelector(sel+' [data-set-row="'+id+'"]');return r?[...r.querySelectorAll('button')].map(x=>x.textContent+(x.getAttribute('aria-pressed')==='true'?'*':'')):null},[sel,id])
 const plain=r=>(r||[]).map(t=>t.replace('*','')).join()
 const now=()=>pg.evaluate(()=>({fps:r3Gfx.fps,hz:r3Pace.hz,choices:r3PaceChoices().map(o=>o[1])}))
 // Presses the button of a row that shows this text, with the mouse or with a key while it has the focus.
 // A row without such a button is a FAIL line, not a wait.
 const press=async(sel,id,text,key)=>{
  const btn=pg.locator(sel+' [data-set-row="'+id+'"] button').filter({hasText:new RegExp('^'+text.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')+'$')})
  if(await btn.count()!==1){ok('the '+id+' row shows a "'+text+'" button to press',false,await row(sel,id));return false}
  if(key){await btn.focus();await pg.keyboard.press(key)}else await btn.click({timeout:5000})
  return true
 }
 // Makes the game measure another display rate: batches of frame intervals of that rate go through its own measuring
 // (r3PaceMeasure). The measuring of real frames is switched off for the rest of this page's life, or the real rate
 // would be back within a second or two. quiet = the settings panels are not told, so a row stays as it was drawn.
 const pretend=(hz,quiet)=>pg.evaluate(([hz,quiet])=>{
  window.settingsMeasure=window.settingsMeasure||r3PaceMeasure
  r3PaceMeasure=()=>{r3Pace.cdN=0}
  const tell=typeof hudSetRefresh==='function'?hudSetRefresh:null
  if(quiet&&tell)hudSetRefresh=()=>{}
  for(let k=0;k<3&&r3Pace.hz!==hz;k++){r3Pace.cd.fill(1000/hz);settingsMeasure()}
  if(quiet&&tell)hudSetRefresh=tell
  return r3Pace.hz
 },[hz,quiet])

 // 1. the lobby Settings dialog
 await pg.evaluate(()=>{r3SetGfx({mode:'3d',fps:'auto'});hallSettings()})
 await pg.waitForSelector('#hallDialog [data-set-row="fpsCap"] button',{timeout:10000})
 const drawn=await row('#hallDialog'),s0=await now()
 console.log('lobby row as drawn',JSON.stringify(drawn),JSON.stringify(s0))
 // the display rate changes while the dialog is open (a rate this display is not running at)
 const other=Math.round(s0.hz)===240?144:240
 await pretend(other)
 const s1=await now(),r1=await row('#hallDialog')
 ok('the offered rates changed with the display',s1.hz===other&&s1.choices.join()!==s0.choices.join(),s1)
 ok('the open row was drawn again with the rates offered now, without a press',plain(r1)===s1.choices.join(),r1)
 // a rate that is no longer offered: the row is as drawn for 240 Hz (Auto, Display, 120, 80, 60), the display is at 60
 await pretend(240);await pretend(60,true)
 const a0=await row('#hallDialog')
 await press('#hallDialog','fpsCap','120')
 const a1=await now(),ar=await row('#hallDialog')
 ok('a press on a rate that is no longer offered sets nothing',a1.fps==='auto',{drawn:a0,fps:a1.fps})
 ok('and the row is drawn again with the rates offered now',plain(ar)===a1.choices.join(),ar)
 // a rate whose place changed: "60" is the fifth button as drawn for 240 Hz and the third option at 120 Hz
 await pretend(240);await pretend(120,true)
 await press('#hallDialog','fpsCap','60')
 const b1=await now(),br=await row('#hallDialog')
 ok('a press sets the rate the button shows, wherever that rate is in the list now',b1.fps===60&&br.includes('60*')&&plain(br)===b1.choices.join(),{fps:b1.fps,row:br})
 // only a label changed: "Display (75)" as drawn, the display is at 72
 await pretend(75);await pretend(72,true)
 await press('#hallDialog','fpsCap','Display (75)')
 const c1=await now(),cr=await row('#hallDialog')
 ok('a press on an option of which only the label changed still sets it',c1.fps==='display'&&cr.join()==='Auto,Display (72)*',{fps:c1.fps,row:cr})
 // keyboard: the focus stays in the row when the row is drawn again under it
 const focus=()=>pg.evaluate(()=>{const a=document.activeElement;return {inRow:!!a?.closest?.('#hallDialog [data-set-row="fpsCap"]'),text:a?.textContent,fps:r3Gfx.fps}})
 await pg.evaluate(()=>r3SetGfx({fps:'auto'}));await pretend(240);await pretend(60,true)
 await press('#hallDialog','fpsCap','80','Enter')
 const k1=await focus()
 ok('keyboard: a rate that is no longer offered sets nothing, the focus goes to the option in force',k1.inRow&&k1.fps==='auto'&&k1.text==='Auto',k1)
 await pretend(240);await pretend(120,true)
 await press('#hallDialog','fpsCap','60','Enter')
 const k2=await focus()
 ok('keyboard: a rate whose place changed is set and keeps the focus',k2.inRow&&k2.fps===60&&k2.text==='60',k2)
 // a row that is up to date works at the first press
 await press('#hallDialog','fpsCap','Auto')
 ok('a press on a row that is up to date works at once',(await now()).fps==='auto',(await now()).fps)
 // other rows: a toggle and a slider
 const showWas=await pg.evaluate(()=>r3Gfx.fpsShow===true)
 await press('#hallDialog','fpsShow',showWas?'Off':'On')
 ok('a toggle row works',(await pg.evaluate(()=>r3Gfx.fpsShow===true))===!showWas,await row('#hallDialog','fpsShow'))
 await press('#hallDialog','fpsShow',showWas?'On':'Off')
 const sl=await pg.evaluate(()=>{const i=document.querySelector('#hallDialog [data-set-row="sndMusic"] input');if(!i)return null;i.value=.35;i.dispatchEvent(new Event('input',{bubbles:true}));return {set:sndSet.music,out:i.closest('[data-set-row]').querySelector('output').textContent}})
 ok('a slider row works',!!sl&&Math.abs(sl.set-.35)<1e-9&&sl.out==='35%',sl)
 // pause on unfocus toggle in lobby Settings dialog
 ok('pause on unfocus defaults to On',(await pg.evaluate(()=>hudPrefs.pauseOnUnfocus===true))&&(await row('#hallDialog','pauseOnUnfocus'))?.join()==='On*,Off',await row('#hallDialog','pauseOnUnfocus'))
 await press('#hallDialog','pauseOnUnfocus','Off')
 ok('pause on unfocus toggles Off and saves to prefs',await pg.evaluate(()=>hudPrefs.pauseOnUnfocus===false&&JSON.parse(localStorage.getItem('mistbound.prefs.v1')||'{}').pauseOnUnfocus===false),await row('#hallDialog','pauseOnUnfocus'))
 await press('#hallDialog','pauseOnUnfocus','On')
 ok('pause on unfocus toggles back On',await pg.evaluate(()=>hudPrefs.pauseOnUnfocus===true&&JSON.parse(localStorage.getItem('mistbound.prefs.v1')||'{}').pauseOnUnfocus===true),await row('#hallDialog','pauseOnUnfocus'))
 await pg.evaluate(()=>hallCloseDialog())

 // 2. the measured display rate near 48 and 72 Hz
 const snap=await pg.evaluate(()=>[[47.99,48],[48.01,48],[49.5,50],[50,50],[59.94,60],[60,60],[71.99,72],[72.01,72],[73.4,72],[73.6,75],[75,75],[85,85],
  [119.88,120],[143.86,144],[165,165],[240,240]].map(([hz,want])=>[hz,want,r3PaceSnap(1000/hz)]).filter(x=>x[1]!==x[2]))
 ok('measured rates snap to the nearest common display rate (listed: measured, wanted, got)',snap.length===0,snap)
 // 300 measurements of a 72 Hz display whose frame intervals jitter by 0.2%
 const flips=await pg.evaluate(()=>{
  let seed=20261219,changes=0,was=0;const rates=new Set(),rnd=()=>(seed=seed*48271%2147483647)/2147483647
  for(let n=0;n<300;n++){
   for(let i=0;i<60;i++)r3Pace.cd[i]=1000/72*(1+(rnd()-.5)*.004)
   settingsMeasure()
   if(n>=2){rates.add(r3Pace.hz);if(was&&r3Pace.hz!==was)changes++;was=r3Pace.hz}
  }
  return {changes,rates:[...rates]}
 })
 ok('a 72 Hz display is measured as 72 Hz and stays there',flips.changes===0&&flips.rates.join()==='72',flips)
 await pretend(s0.hz)

 // 3. a run: the wait before the game tries higher quality starts short
 await pg.evaluate(()=>{r3Gov.probeWait=80})
 await pg.click('#begin');await pg.waitForFunction(()=>state==='running'&&r3On&&!r3Warm.on,null,{timeout:40000})
 const pw=await pg.evaluate(()=>r3Gov.probeWait)
 ok('a new run starts with the short wait before trying higher quality (10)',pw===10,pw)
 // the pause menu has the same rows
 await pg.evaluate(()=>pauseGame());await pg.waitForSelector('#overlay [data-set-row="fpsCap"] button',{timeout:10000})
 await pretend(s0.hz===240?120:240)
 const q0=await now(),qr0=await row('#overlay')
 ok('pause menu: the open row follows the display rate',plain(qr0)===q0.choices.join(),qr0)
 await pretend(240);await pretend(60,true)
 await press('#overlay','fpsCap','120')
 const q1=await now(),qr1=await row('#overlay')
 ok('pause menu: a rate that is no longer offered sets nothing, and the row is drawn again',q1.fps==='auto'&&plain(qr1)===q1.choices.join(),{row:qr1,fps:q1.fps})
 await press('#overlay','fpsCap','30')
 const q2=await now()
 ok('pause menu: the next press sets what the button shows',q2.fps===30,q2.fps)
 await press('#overlay','pauseOnUnfocus','Off')
 await pretend(s0.hz)
 await pg.evaluate(()=>{r3SetGfx({fps:'auto'});resume()});await pg.waitForFunction(()=>state==='running',null,{timeout:10000})
 const blurOff=await pg.evaluate(()=>{keys.add('w');window.dispatchEvent(new Event('blur'));return {state,keys:keys.size}})
 ok('with pause on unfocus Off, window blur clears inputs without pausing',blurOff.state==='running'&&blurOff.keys===0,blurOff)
 await pg.evaluate(()=>pauseGame());await pg.waitForSelector('#overlay [data-set-row="pauseOnUnfocus"] button',{timeout:10000})
 await press('#overlay','pauseOnUnfocus','On')
 await pg.evaluate(()=>resume());await pg.waitForFunction(()=>state==='running',null,{timeout:10000})
 const blurOn=await pg.evaluate(()=>{window.dispatchEvent(new Event('blur'));return state})
 ok('with pause on unfocus On, window blur pauses the run',blurOn==='paused',blurOn)
 await pg.evaluate(()=>resume());await pg.waitForFunction(()=>state==='running',null,{timeout:10000})

 // 4. effect detail by quality setting and automatic level, and the vertices three heavy effects draw
 const fx=await pg.evaluate(()=>{
  const out={},has=typeof r3vDetail==='function',hyst=[]
  const count=()=>{r3vA.n=r3vS.n=r3vD.n=0;for(const lk of ['wheel','chime','qinring'])r3vLooks[lk]({x:p.x,y:p.y,r:120,a:.5,half:1,spin:.3,seed:1.2,life:.7,max:1,color:'#ff6a3d'},.7,.3);const n=r3vA.n+r3vS.n+r3vD.n;r3vA.n=r3vS.n=r3vD.n=0;return n}
  const was=r3Gfx.quality,pin=r3GovOpts.pin
  for(const q of ['high','medium','low'])for(const lv of [0,3,4,7]){
   r3Gfx.quality=q;r3GovSet(lv,false)
   const d=has?r3vDetail():null
   r3vQm=has?d:(q==='low'?.5:q==='medium'?.75:1)
   out[q+'@'+lv]={detail:d,verts:count()}
  }
  // down to level 4 and back up, on High
  r3Gfx.quality='high'
  if(has)for(const lv of [0,3,4,3,2,3]){r3GovSet(lv,false);hyst.push(r3vDetail())}
  r3Gfx.quality=was;r3GovSet(0,false);if(has)r3vDetail();r3GovOpts.pin=pin
  return {has,out,hyst,full:was==='low'?.5:was==='medium'?.75:1}
 })
 console.log('effect detail and vertices of wheel+chime+qinring by quality@automatic level',JSON.stringify(fx.out))
 if(fx.has){
  const o=fx.out
  ok('High follows the automatic level from level 4',o['high@0'].detail===1&&o['high@3'].detail===1&&o['high@4'].detail===.5&&o['high@7'].detail===.5)
  ok('Medium follows the automatic level from level 4',o['medium@0'].detail===.75&&o['medium@3'].detail===.75&&o['medium@4'].detail===.5&&o['medium@7'].detail===.5)
  ok('Low is unchanged',['0','3','4','7'].every(l=>o['low@'+l].detail===.5))
  ok('on the way back up the effects stay at Low detail at level 3 and are full again at level 2 (levels 0 3 4 3 2 3)',fx.hyst.join()==='1,1,0.5,0.5,1,1',fx.hyst)
  ok('fewer vertices at level 4 than at level 0 on High',o['high@4'].verts<o['high@0'].verts,[o['high@0'].verts,o['high@4'].verts])
  ok('level 4 draws what Low draws',o['high@4'].verts===o['low@0'].verts&&o['medium@4'].verts===o['low@0'].verts)
 }else ok('attack effects follow the automatic quality level (r3vDetail)',false)
 // in play: the frame loop itself sets the detail (r3vQm is spoiled first, so a value found there was written by a frame)
 const live=async level=>{
  await pg.evaluate(level=>{r3vQm=-1;r3GovOpts.pin=level},level)
  const timeout=await pg.waitForFunction(level=>r3Gov.level===level&&r3vQm!==-1,level,{timeout:15000}).then(()=>false,()=>true)
  return pg.evaluate(timeout=>({level:r3Gov.level,qm:r3vQm,state,timeout}),timeout)
 }
 const l5=await live(5)
 ok('in play at automatic level 5 the frame loop draws effects at Low detail',l5.level===5&&l5.qm===.5,l5)
 const l0=await live(0)
 ok('and at the detail of the quality setting again at level 0',l0.level===0&&l0.qm===fx.full,l0)
 await pg.evaluate(()=>{r3GovOpts.pin=-1;hudSetPauseOnUnfocus(false)})
 await pg.reload();await pg.waitForFunction(()=>typeof hudPrefs==='object',null,{timeout:20000})
 await pg.evaluate(()=>hallSettings());await pg.waitForSelector('#hallDialog [data-set-row="pauseOnUnfocus"] button',{timeout:10000})
 ok('pause on unfocus Off persists across reload',(await pg.evaluate(()=>hudPrefs.pauseOnUnfocus===false))&&(await row('#hallDialog','pauseOnUnfocus'))?.join()==='On,Off*',await row('#hallDialog','pauseOnUnfocus'))
 await press('#hallDialog','pauseOnUnfocus','On')
 ok('no page errors',errs.length===0,errs.slice(0,5))
 await b.close()
 console.log(fails?fails+' SETTINGS CHECKS FAILED':'ALL SETTINGS CHECKS PASSED')
 process.exit(fails?1:0)
})().catch(e=>{console.error(e);process.exit(2)})
