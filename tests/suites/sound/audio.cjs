// Real run with sound: 220 foes, maxed build, 20 s recorded at the output. Plus settings persistence and no-audio runs.
const path=require('path')
const T=require('../../lib/paths.cjs'),{launch}=require('../../lib/browser.cjs')
const PAGE=T.pageUrl()
const SEC=+(process.argv[2]||20),STAGE=+(process.argv[3]||5)
const sleep=ms=>new Promise(r=>setTimeout(r,ms))
async function page(browser,errors,init){
 const pg=await browser.newPage({viewport:{width:1280,height:800}})
 pg.on('pageerror',e=>errors.push('pageerror: '+e))
 pg.on('console',m=>{if(m.type()==='error'||(m.type()==='warning'&&/snd|audio/i.test(m.text())))errors.push(m.type()+': '+m.text().slice(0,200))})
 if(init)await pg.addInitScript(init)
 await pg.goto(PAGE,{waitUntil:'commit'})
 await pg.waitForFunction(()=>typeof start==='function'&&typeof artGrant==='function'&&document.readyState==='complete',null,{timeout:60000})
 await sleep(300)
 return pg
}
const startRun=(pg,o)=>pg.evaluate(o=>{stage=o.stage;chosen=0;start()
 if(o.maxed){const ids=[...Object.keys(arts),...fusions.map(f=>f.id)];for(let pass=0;pass<3;pass++)for(const id of ids)for(let k=0;k<6;k++)artGrant(id)}
 return state},o)
const keep=(pg,n)=>pg.evaluate(n=>{
 if(state==='choosing'){const b=document.querySelector('#overlay button.choice:not([disabled])');if(b)b.click()}
 if(state!=='running')return state
 if(p.hp<p.max*.5)p.hp=p.max
 const kinds=['bandit','bandit','scout','archer','guard','bandit','warden'];let g=0
 while(foes.length<n&&g++<60){const a=Math.random()*6.283,d=160+Math.random()*340;spawn(kinds[g%7],{x:p.x+Math.cos(a)*d,y:p.y+Math.sin(a)*d,elite:g%25===0})}
 return state},n)
;(async()=>{
 const out={}
 // 1. Real run with audio.
 {const errors=[];const browser=await launch({args:['--autoplay-policy=no-user-gesture-required']})
  const pg=await page(browser,errors)
  await pg.mouse.click(5,5)
  await sleep(2500)
  out.ctx=await pg.evaluate(()=>({state:sndCtx()?.state,sr:sndCtx()?.sampleRate,renderMs:Math.round(sndStats.renderMs),warmLeft:sndWarmList?.length}))
  await startRun(pg,{stage:STAGE,maxed:true})
  for(let i=0;i<8;i++){await keep(pg,220);await sleep(250)}
  await pg.evaluate(()=>{
   for(const k in sndStats)sndStats[k]=0
   const an=sndCtx().createAnalyser();an.fftSize=2048;sndN.out.connect(an)
   const buf=new Float32Array(an.fftSize),R=window.__rec={peak:0,ss:0,n:0,frames:0,gameMs:0,loud:[]}
   let last=performance.now()
   const loop=()=>{if(R.stop)return;an.getFloatTimeDomainData(buf);let pk=0,s=0;for(const x of buf){const a=Math.abs(x);if(a>pk)pk=a;s+=x*x}
    R.peak=Math.max(R.peak,pk);R.ss+=s;R.n+=buf.length;R.frames++;if(R.frames%30===0)R.loud.push(Math.round(Math.sqrt(s/buf.length)*1000)/1000);requestAnimationFrame(loop)}
   requestAnimationFrame(loop)
  })
  const t0=Date.now();let bossDone=false
  while(Date.now()-t0<SEC*1000){await keep(pg,220);if(!bossDone&&Date.now()-t0>SEC*500){bossDone=true;await pg.evaluate(()=>{runSummonBoss();runStorm()})}await sleep(250)}
  out.run=await pg.evaluate(()=>{const R=window.__rec;R.stop=true;const S=sndStats
   return {state,foes:foes.length,time:Math.round(time),peak:+R.peak.toFixed(3),rms:+Math.sqrt(R.ss/R.n).toFixed(4),rmsSamples:R.loud.slice(0,40).join(' '),
    frames:S.frames,msPerFrame:+((S.ms+S.listenMs)/S.frames).toFixed(4),frameMs:+(S.ms/S.frames).toFixed(4),listenMsPerFrame:+(S.listenMs/S.frames).toFixed(4),
    renderMs:Math.round(S.renderMs),plays:S.plays,playsPerSec:Math.round(S.plays/((S.frames||1)/60)),merged:S.merged,dropped:S.dropped,stolen:S.stolen,maxVoices:S.maxVoices,cap:sndCap,errors:S.errors,amb:sndAmbIdx,
    played:Object.values(sndDefs).filter(d=>d.last>0).map(d=>d.name).join(' ')}})
  // 1b. Every weapon, union and event kind maps to a sound and plays without errors.
  out.cover=await pg.evaluate(async()=>{
   const ids=[...Object.keys(arts).filter(k=>arts[k].kind==='weapon'),...fusions.map(f=>f.id)]
   const map={};for(const id of ids)map[id]=sndWeapon(id)
   const fallback=ids.filter(id=>map[id]==='w_blade')
   const asked=new Set(),q0=window.sndQ;window.sndQ=function(n,...a){asked.add(n);return q0(n,...a)}
   sndStats.errors=0
   const em=(...a)=>{gameEmit(...a);sndFrame&&sndFlush(sndCtx().currentTime)}
   for(const id of ids)em('fire',id)
   for(const k of ['qi','jade','gear','shard','page','stone','bun','vortex','talisman'])em('pickup',k,{x:p.x,item:{rarity:3}})
   for(const look of ['fire','spout','ice','arrows'])em('hazard','storm',{x:p.x,look})
   for(const t of ['quake','whirl','fissure','missile'])em('hazard',t,{x:p.x})
   for(const a of ['volley','quake','blink','whirl','cross','cavalry'])em('cast',{x:p.x,special:{attack:a},wind:0})
   for(const k of ['click','open','close','page','buy','equip','upgrade','error','star','claim'])em('ui',k)
   for(const e of ['ward','revive','dash','chest','storm','reroll','awaken','union'])em(e)
   const ev={id:'ambush',def:{name:'Ambush'}};em('event','warn',ev);em('event','begin',ev);em('banish','x');em('picked','x','weapon');em('heal',20)
   await new Promise(r=>setTimeout(r,300))
   window.sndQ=q0
   const never=Object.values(sndDefs).filter(d=>!asked.has(d.name)&&!d.loop&&!/^a_|^w_gq|^gear[0-24]|^(hit|crit|kill|killmany|elite|elitedie|hurt|qi|card|bossin|tally|rankup|victory|defeat|lowhp|gust|runstart|bossdown|w_(blade|blunt|string|ink|fire|thunder|bell|paper|wind|water))$/.test(d.name)).map(d=>d.name)
   return {weapons:ids.length,fallback,neverPlayed:never,errors:sndStats.errors}
  })
  // 2. Settings persist across a reload.
  await pg.evaluate(()=>{sndSetVol('master',.35);sndMute(true)})
  await pg.reload();await pg.waitForFunction(()=>typeof sndSet==='object');out.persist=await pg.evaluate(()=>({...sndSet,rows:hudExt.settings.filter(s=>s.id.startsWith('snd')).length}))
  await pg.evaluate(()=>localStorage.removeItem('mistbound.audio.v1'))
  out.errors1=errors;await browser.close()}
 // 3. No WebAudio at all, and 4. audio blocked (no gesture, default autoplay policy).
 for(const [name,init] of [['noWebAudio',()=>{delete window.AudioContext;delete window.webkitAudioContext}],['blocked',null]]){
  const errors=[];const browser=await launch()
  const pg=await page(browser,errors,init)
  if(name==='noWebAudio')await pg.mouse.click(5,5)
  const st=await startRun(pg,{stage:1,maxed:true})
  for(let i=0;i<12;i++){await keep(pg,120);await sleep(250)}
  out[name]={startState:st,...await pg.evaluate(()=>({state,time:Math.round(time),ctx:sndCtx()?sndCtx().state:null,failed:sndFailed})),errors}
  await browser.close()
 }
 console.log(JSON.stringify(out,null,1))
})().catch(e=>{console.error('FAIL',e);process.exit(1)})
