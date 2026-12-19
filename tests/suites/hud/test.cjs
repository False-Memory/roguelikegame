// HUD self-test: drives the stub page in headless Edge at desktop and phone sizes, asserts behaviour and
// writes screenshots into tests/out/hud. Usage: node test.cjs
const path=require('path'),fs=require('fs'),T=require('../../lib/paths.cjs'),{launch}=require('../../lib/browser.cjs')
const out=T.out('hud')
fs.mkdirSync(out,{recursive:true})
// The page: the game's real style.css, hud.css, figures.js and hud.js around the stubs in this folder.
// (The scratch original also had a stub-style variant, index.html; only this 'real' variant was ever run by the runner.)
const variant='real'
const here=f=>require('url').pathToFileURL(path.join(__dirname,f)).href
const pagePath=path.join(out,'real.html')
fs.writeFileSync(pagePath,fs.readFileSync(path.join(__dirname,'real.html'),'utf8').replace(/\{GAME\}\/([\w.]+)/g,(m,f)=>T.pageUrl(f)).replace(/\{HERE\}\/([\w.]+)/g,(m,f)=>here(f)))
const url=require('url').pathToFileURL(pagePath).href
const failures=[]
const check=(ok,msg)=>{console.log((ok?'  ok   ':'  FAIL ')+msg);if(!ok)failures.push(msg)}

// A mid-run state with an awakened weapon, a few passives and an event banner.
function midRun(){
 start()
 Object.assign(p,{weapons:{sword:5,bell:5,palm:3},passives:{seal:2,mist:1,thunder:4,fang:1},inscriptions:{flame:2},
  awake:{sword:true,bell:true},level:14,xp:31,goal:72,hp:71,lives:1,charges:0,cool:.9,wardCd:10,ward:true})
 time=95.4;kills=412;run.jade=88;run.elites=2;run.events=1
 run.event={name:'Ambush',desc:'Foes pour in from every side',color:'#df705a',t:2.1,total:3}
 run.loot.stones=14;run.loot.shards=[2,0,0,1];run.loot.pages={iron:1}
 run.loot.items=[{id:1,slot:'charm',rarity:2,tier:3,plus:0,name:'Tiger Talisman'},{id:2,slot:'boots',rarity:4,tier:3,plus:1,name:'Swallow Boots'}]
 run.dmg={sword:18234,bell:9420,palm:3310,flame:2260,gear:840,seal:12}
 toast('<b>Tiger Talisman</b> · Rare','#6aaaff');toast('+2 Lin Yue shards','#81ffe1');toast('Manual page · Iron Shirt','#f4d48f')
 announce('Jade Bell awakened!')
 hud()
}

async function scenario(browser,size,tag){
 const page=await browser.newPage({viewport:size})
 const errors=[]
 page.on('pageerror',e=>errors.push('pageerror: '+e.message))
 page.on('console',m=>m.type()==='error'&&errors.push('console: '+m.text()))
 const shot=name=>page.screenshot({path:path.join(out,(variant==='real'?'real-':'')+tag+'-'+name+'.png')})
 const ev=(fn,arg)=>page.evaluate(fn,arg)
 await page.goto(url);await page.waitForTimeout(300)
 console.log(`[${tag}] ${size.width}x${size.height}`)

 check(await ev(()=>state==='ready'&&$('#hud').hidden&&!modal.open),'lobby: HUD hidden, overlay closed')
 check(await ev(()=>{const before=JSON.stringify(hudUi.seen);hud();return JSON.stringify(hudUi.seen)===before}),'hud() is a no-op in the lobby')

 // Help from the lobby.
 await ev(()=>hudHelp());await page.waitForTimeout(250)
 check(await ev(()=>modal.open&&modal.classList.contains('ov-help')),'hudHelp opens in the lobby')
 await shot('help')
 await page.keyboard.press('Escape');await page.waitForTimeout(100)
 check(await ev(()=>!modal.open),'Esc closes help')

 // HUD mid-run.
 await ev(midRun);await page.waitForTimeout(450)
 check(await ev(()=>!$('#hud').hidden&&state==='running'),'hudStart shows the HUD')
 check(await ev(()=>{const el=document.elementFromPoint(innerWidth/2,innerHeight/2);return el===canvas}),'screen centre passes through to the canvas')
 check(await ev(()=>{const el=document.elementFromPoint(innerWidth/2,innerHeight*.3);return el===canvas}),'upper middle passes through to the canvas')
 check(await ev(()=>$('#hud .hud-build').querySelectorAll('.hud-slot').length===3+4+2),'build bar shows every slot (3+4+2)')
 check(await ev(()=>$('#hud .hud-build').querySelectorAll('.hud-slot.empty').length===1),'one empty slot (inscriptions 1/2)')
 check(await ev(()=>$('#hud .hud-build .glyph.awake')!==null),'awakened weapon styled')
 await shot('hud')
 // Writes happen only on change.
 check(await ev(()=>{
  let writes=0
  const obs=new MutationObserver(list=>writes+=list.length)
  obs.observe($('#hud'),{subtree:true,childList:true,attributes:true,characterData:true})
  hud();hud();hud()
  return new Promise(r=>setTimeout(()=>{obs.disconnect();r(writes===0)},0))
 }),'repeated hud() with no change writes nothing to the DOM')
 check(await ev(()=>{p.passives.fang=2;hud();return $('#hud .hud-build').querySelectorAll('.pips i.on').length>0}),'build bar refreshes when a level changes')

 // Dash and pause buttons.
 await ev(()=>{p.charges=1;p.cool=0;hudLog.length=0});await page.click('#dash')
 check(await ev(()=>hudLog.filter(x=>x==='dash').length===1),'#dash press calls dash() once')
 await ev(()=>{p.charges=1;p.cool=0;hudLog.length=0;$('#dash').click()})
 check(await ev(()=>hudLog.join()==='dash'),'scripted #dash click() calls dash()')

 // Boss.
 await ev(()=>{time=186;boss={name:'Summit Master',hp:1400,max:2300};run.event=null;hud()});await page.waitForTimeout(250)
 check(await ev(()=>!$('#hud .hud-boss').hidden&&$('#hud .hud-boss-name').textContent==='Summit Master'),'boss bar shows name')
 await shot('boss')
 await ev(()=>{boss=null;time=95.4;hud()})

 // Level-up with a fusion card.
 await ev(()=>{p.weapons.palm=5;p.awake.palm=true;hudStubDeck.push(['tribulation','spear','frost']);state='choosing';hudLog.length=0;hudChoices()})
 await page.waitForTimeout(500)
 check(await ev(()=>modal.querySelectorAll('button.choice').length===3),'three choice cards')
 check(await ev(()=>modal.querySelector('.choice[data-kind=fusion]')!==null),'fusion card present')
 await shot('levelup')
 await page.hover('#overlay .choice >> nth=1');await page.waitForTimeout(250)
 await shot('levelup-hover')
 await page.keyboard.press('2')
 check(await ev(()=>hudLog.join()==='artChoices,apply:spear,resume'&&state==='running'&&!modal.open),'key 2 picks the second card (apply then resume)')
 check(await ev(()=>!hudLog.includes('gamekey:2')),'the game key handler does not see overlay keys')

 // Click: apply then resume, synchronously.
 check(await ev(()=>{
  hudStubDeck.push(['fang','thunder','dew']);state='choosing';hudChoices();hudLog.length=0
  modal.querySelector('#overlay button.choice').click()
  return hudLog.join()==='apply:fang,resume'&&state==='running'&&!modal.open
 }),'clicking .choice calls apply() then resume() synchronously')
 for(const n of ['1','3']){
  await ev(()=>{hudStubDeck.push(['fang','thunder','dew']);state='choosing';hudChoices();hudLog.length=0})
  await page.waitForTimeout(300);await page.keyboard.press(n)
  const want='apply:'+['fang','thunder','dew'][n-1]+',resume'
  check(await ev(w=>hudLog.join()===w,want),'key '+n+' picks card '+n)
 }

 // Reroll and banish.
 await ev(()=>{hudStubDeck.push(['fang','thunder','dew'],['spear','gourd','frost'],['hammer']);p.rerolls=2;p.banishes=1;state='choosing';hudChoices();hudLog.length=0})
 await page.waitForTimeout(350)
 await shot('levelup-extras')
 await page.keyboard.press('r')
 check(await ev(()=>p.rerolls===1&&[...modal.querySelectorAll('.ov-name')].map(e=>e.textContent).join()==='Dragon Spear,Drunkard’s Gourd,Frost Sutra'),'R rerolls the hand')
 await page.keyboard.press('b');await page.waitForTimeout(300)
 check(await ev(()=>modal.classList.contains('banishing')),'B enters banish mode')
 await shot('banish')
 await page.keyboard.press('Escape')
 check(await ev(()=>!modal.classList.contains('banishing')&&modal.open&&state==='choosing'),'Esc leaves banish mode, cards stay')
 await page.keyboard.press('b');await page.waitForTimeout(300);await page.keyboard.press('1')
 check(await ev(()=>hudLog.includes('banish:spear')&&p.banishes===0&&[...modal.querySelectorAll('.ov-name')].map(e=>e.textContent).join()==='Meteor Hammer,Drunkard’s Gourd,Frost Sutra'),'banishing card 1 replaces only that card')
 await page.keyboard.press('Escape')
 check(await ev(()=>modal.open&&state==='choosing'),'Esc is ignored on choices')
 await page.waitForTimeout(300);await page.keyboard.press('3')
 check(await ev(()=>state==='running'&&!modal.open),'pick after banish resumes')

 // Blessings: custom choices, no reroll.
 await ev(()=>{state='choosing';hudLog.length=0;hudChoices({title:'Shrine blessing',kicker:'SPIRIT SHRINE',allowReroll:true,choices:[
  {id:'b1',kind:'blessing',name:'Iron Will',glyph:'志',color:'#ffd27a',desc:'+15% damage reduction for the rest of the run',apply(){hudLog.push('apply:b1')}},
  {id:'b2',kind:'blessing',name:'Swift Current',glyph:'流',color:'#86dfbd',desc:'+20% move speed',apply(){hudLog.push('apply:b2')}},
  {id:'b3',kind:'boon',name:'Ginseng Root',glyph:'参',color:'#8ef09a',desc:'Restore 30 health',apply(){hudLog.push('apply:b3')}}]})})
 await page.waitForTimeout(350)
 check(await ev(()=>!modal.querySelector('[data-act=reroll]')),'custom choices offer no reroll')
 await shot('blessing')
 await page.keyboard.press('2')
 check(await ev(()=>hudLog.join()==='apply:b2,resume'),'blessing picked with key 2')

 // Pause: Esc from the game opens it and it stays open.
 await ev(()=>hudLog.length=0)
 await page.locator('canvas').focus().catch(()=>{})
 await page.keyboard.press('Escape');await page.waitForTimeout(350)
 check(await ev(()=>state==='paused'&&modal.open&&modal.classList.contains('ov-pause')),'Esc in play opens pause and it stays open')
 await shot('pause')
 await page.keyboard.press('Escape');await page.waitForTimeout(100)
 check(await ev(()=>state==='running'&&!modal.open),'Esc resumes from pause')
 await page.keyboard.press('p');await page.waitForTimeout(150)
 check(await ev(()=>state==='paused'),'P pauses')
 await page.keyboard.press('p');await page.waitForTimeout(150)
 check(await ev(()=>state==='running'&&!modal.open),'P resumes without re-pausing')
 await page.click('#pause');await page.waitForTimeout(150)
 check(await ev(()=>state==='paused'),'#pause button pauses')
 await page.click('#overlay [data-act=resume]')
 check(await ev(()=>state==='running'&&!modal.open),'Resume button resumes')

 // Results.
 await ev(()=>pauseGame())
 await page.click('#overlay [data-act=end]');await page.waitForTimeout(450)
 check(await ev(()=>state==='over'&&modal.classList.contains('ov-results')),'End run opens results')
 await shot('results-loss')
 await ev(()=>{start();Object.assign(p,{weapons:{bell:5},passives:{mist:3,thunder:5},inscriptions:{volt:3,flame:1},awake:{bell:true},fused:{myriad:true}})
  time=301;kills=1288;run.elites=6;run.events=4;run.jade=180;run.loot.stones=38;run.loot.shards=[3,0,2,0];run.loot.pages={iron:2}
  run.loot.items=[{id:1,slot:'charm',rarity:2,tier:3,plus:0,name:'Tiger Talisman'},{id:2,slot:'boots',rarity:4,tier:3,plus:1,name:'Swallow Boots'},{id:3,slot:'robe',rarity:1,tier:3,plus:0,name:'Silk Robe'}]
  run.dmg={myriad:64012,bell:21877,volt:9833,flame:4120,gear:1630,tribulation:0,sword:5210,spirit:2210,fang:4,thunder:3,palm:2,dew:1}
  end(true)})
 await page.waitForTimeout(500)
 await shot('results-win')
 await page.keyboard.press('Escape');await page.waitForTimeout(100)
 check(await ev(()=>modal.open&&state==='over'),'Esc is ignored on results')
 check(await ev(()=>modal.querySelectorAll('.ov-dmg-row').length===9),'damage breakdown: top 8 plus the rest')
 check(await ev(()=>!!modal.querySelector('[data-act=home]')&&!!modal.querySelector('[data-act=armory]')&&!!modal.querySelector('[data-act=heroes]')&&!!modal.querySelector('[data-act=tree]')),'results offer home and shortcuts')
 await ev(()=>hudLog.length=0)
 await page.click('#overlay [data-act=tree]')
 check(await ev(()=>hudLog.join()==='ready,hall:tree'&&!modal.open&&$('#hud').hidden),'shortcut calls ready() then hallOpen(page)')
 await ev(()=>{start();end(false);hudLog.length=0})
 await page.waitForTimeout(550);await page.click('#overlay [data-act=home]')
 check(await ev(()=>hudLog.join()==='ready'&&!modal.open),'home button calls ready()')

 // Fused weapon in the build bar, toasts capped, notices replaced.
 await ev(()=>{start();p.weapons={bell:5};p.fused={myriad:true};hud();for(let i=0;i<8;i++)toast('Loot '+i);announce('One');announce('Two')})
 check(await ev(()=>$('#hud .hud-build .glyph.fused')!==null),'fused weapon styled in the build bar')
 check(await ev(()=>$('#hud .hud-feed').children.length===5&&$('#hud .hud-feed').firstChild.textContent==='Loot 7'),'toast feed keeps the 5 newest')
 check(await ev(()=>$('#hud .hud-notice').textContent==='Two'),'announce replaces the previous notice')

 // A browser-forced close: pause resumes, choices reopen.
 await ev(()=>{pauseGame();hudLog.length=0;modal.close()});await page.waitForTimeout(100)
 check(await ev(()=>state==='running'&&!modal.open&&hudLog.join()==='resume'),'pause closed by the browser resumes the run')
 await ev(()=>{state='choosing';hudChoices();modal.close()});await page.waitForTimeout(100)
 check(await ev(()=>state==='choosing'&&modal.open&&modal.querySelectorAll('.choice').length>0),'choices closed by the browser reopen')
 await ev(()=>modal.querySelector('.choice').click())

 // Overlays still open when another file's data is broken.
 const errCount=errors.length
 await ev(()=>{window.hudKeep=[artSummary,artChoices];artSummary=()=>{throw new Error('broken summary')};pauseGame()})
 check(await ev(()=>state==='paused'&&modal.open&&!!modal.querySelector('[data-act=resume]')),'pause opens with Resume even if artSummary throws')
 await ev(()=>{resume();artChoices=()=>{throw new Error('broken choices')};state='choosing';hudChoices()})
 check(await ev(()=>modal.querySelectorAll('.choice').length===1),'choices fall back to one card if artChoices throws')
 await ev(()=>modal.querySelector('.choice').click())
 await ev(()=>{end(false)})
 check(await ev(()=>state==='over'&&modal.open&&!!modal.querySelector('[data-act=home]')),'results open with home even if artSummary throws')
 await ev(()=>{hudClose();state='paused';hudResults({won:true,hero:0,stage:0,peril:0,time:200,kills:5,dmg:{},build:null,items:[],shards:[0,0,0,0],pages:{},learned:[],salvaged:[]})})
 check(await ev(()=>!!modal.querySelector('.ov-tally')),'results render with build:null')
 await ev(()=>{[artSummary,artChoices]=window.hudKeep;ready()})
 errors.splice(errCount,errors.length-errCount,...errors.slice(errCount).filter(e=>!/broken (summary|choices)/.test(e)))

 check(errors.length===0,'no console errors'+(errors.length?': '+errors.join(' | '):''))
 await page.close()
}

;(async()=>{
 const browser=await launch()
 try{
  await scenario(browser,{width:1280,height:760},'desk')
  await scenario(browser,{width:390,height:844},'phone')
  await scenario(browser,{width:844,height:390},'land')
 }finally{await browser.close()}
 console.log(failures.length?failures.length+' FAILED':'ALL OK')
 process.exitCode=failures.length?1:0
})()
