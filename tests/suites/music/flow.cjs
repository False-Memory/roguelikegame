// Real simulated session: lobby -> run -> master -> victory -> results -> lobby, with audio. Logs music state changes.
const path=require('path')
const T=require('../../lib/paths.cjs'),{launch}=require('../../lib/browser.cjs')
const PAGE=T.pageUrl()
const STAGE=+(process.argv[2]||1),MODE=process.argv[3]||'3d'
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
;(async()=>{
 const errors=[],browser=await launch({args:['--autoplay-policy=no-user-gesture-required']})
 const pg=await browser.newPage({viewport:{width:1280,height:800}})
 pg.on('pageerror',e=>errors.push('pageerror: '+e))
 pg.on('console',m=>{if(m.type()==='error'||(m.type()==='warning'&&/mus|snd|audio/i.test(m.text())))errors.push(m.type()+': '+m.text().slice(0,200))})
 if(MODE==='2d')await pg.addInitScript(()=>{try{localStorage.setItem('mistbound.gfx.v1',JSON.stringify({mode:'2d'}))}catch(e){}})
 await pg.goto(PAGE,{waitUntil:'commit'})
 await pg.waitForFunction(()=>typeof start==='function'&&document.readyState==='complete',null,{timeout:60000})
 await sleep(300);await pg.mouse.click(5,5);await sleep(400)
 await pg.evaluate(()=>{
  const L=window.__mus={log:[],t0:performance.now(),peak:0,ss:0,n:0,lvl:{}}
  const an=sndCtx().createAnalyser();an.fftSize=2048;sndBus('music').connect(an);const buf=new Float32Array(2048)
  let last=''
  setInterval(()=>{const k=musStats.piece;if(k!==last){last=k;L.log.push(((performance.now()-L.t0)/1000).toFixed(1)+'s '+k+' ('+state+')')}
   an.getFloatTimeDomainData(buf);let pk=0,s=0;for(const x of buf){const a=Math.abs(x);if(a>pk)pk=a;s+=x*x}
   L.peak=Math.max(L.peak,pk);L.ss+=s;L.n+=buf.length;const r=Math.sqrt(s/2048);(L.lvl[k]=L.lvl[k]||[]).push(r)},100)
 })
 const snap=async tag=>console.log(tag,JSON.stringify(await pg.evaluate(()=>{const d=musDecks[musDecks.length-1];return {st:state,ph:sndPhase(),piece:musStats.piece,decks:musDecks.length,I:d?+d.I.toFixed(2):null,low:d?d.low:0,voices:musStats.voices,notes:musStats.notes,cache:musCache.size,MB:+(musStats.cacheSamples*4/1e6).toFixed(1)}})))
 await sleep(6000);await snap('lobby')
 await pg.evaluate(s=>{stage=s;chosen=0;start()},STAGE);await sleep(6000);await snap('run calm')
 for(let i=0;i<20;i++){await pg.evaluate(()=>{if(state==='choosing'){const b=document.querySelector('#overlay button.choice:not([disabled])');if(b)b.click()}
  if(state!=='running')return;p.hp=p.max;const kinds=['bandit','scout','archer','guard'];let g=0
  while(foes.length<70&&g++<40){const a=Math.random()*6.283,d=200+Math.random()*300;spawn(kinds[g%4],{x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d,elite:g%10===0})}});await sleep(300)}
 await pg.evaluate(()=>{p.hp=p.max*.25});await sleep(700);await snap('run danger+low hp');await pg.evaluate(()=>{p.hp=p.max})
 await pg.evaluate(()=>{p.hp=p.max;runSummonBoss()});await sleep(5000);await snap('master')
 await pg.evaluate(()=>{for(const f of foes.slice())if(f!==boss)f.hp=0;end(true)});await sleep(1500);await snap('victory')
 await sleep(9000);await snap('results')
 // volume 0: no new notes
 const n0=await pg.evaluate(()=>{sndSet.music=0;return musStats.notes});await sleep(2000)
 const n1=await pg.evaluate(()=>{const n=musStats.notes;sndSet.music=.55;return n});console.log('music volume 0: notes scheduled in 2 s =',n1-n0)
 await pg.evaluate(()=>{ready();hallShow()});await sleep(4000);await snap('lobby again')
 const r=await pg.evaluate(()=>{const L=window.__mus,el=(performance.now()-L.t0)/1000,lv={}
  for(const k in L.lvl){const a=L.lvl[k];lv[k]=+(a.reduce((s,x)=>s+x,0)/a.length).toFixed(4)}
  return {log:L.log,busPeak:+L.peak.toFixed(3),busRms:+Math.sqrt(L.ss/L.n).toFixed(4),rmsByPiece:lv,tickMsAvg:+(musStats.ms/musStats.ticks).toFixed(3),
   msPerFrame60:+(musStats.ms/(el*60)).toFixed(4),renders:musStats.renders,renderMs:Math.round(musStats.renderMs),skipped:musStats.skipped,maxVoices:musStats.maxVoices,errors:musStats.errors,state}})
 console.log(JSON.stringify(r,null,1))
 console.log('errors',errors.length,errors.slice(0,5).join('\n'))
 await browser.close()
})().catch(e=>{console.error('FAIL',e);process.exit(1)})
