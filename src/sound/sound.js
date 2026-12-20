// sound.js - Mistbound wave 8: WebAudio engine, procedural sound effects, ambience and audio settings (prefix snd).
// No audio files: every sound is synthesised in code into an AudioBuffer (lazily, cached) and played with cheap
// buffer sources. The game hears itself through the event bus (W8-SPEC 1). Public API: W8-SPEC "Sound API".
// Everything here is optional: with no WebAudio (or audio blocked) every call is a cheap no-op and never throws.

// ---------------------------------------------------------------- settings
const sndKey='mistbound.audio.v1'
const sndSet={master:.7,music:.55,effects:.7,mute:false}
function sndLoad(){
 try{
  const o=JSON.parse(localStorage.getItem(sndKey)||'null')
  if(!o||typeof o!=='object')return
  for(const k of ['master','music','effects'])if(Number.isFinite(o[k]))sndSet[k]=Math.min(1,Math.max(0,o[k]))
  sndSet.mute=o.mute===true
 }catch(e){}
}
function sndSave(){try{localStorage.setItem(sndKey,JSON.stringify(sndSet))}catch(e){}}
sndLoad()

// ---------------------------------------------------------------- engine state
let sndAC=null,sndFailed=false
const sndN={sfx:null,ui:null,amb:null,music:null,mix:null,out:null}
const sndDefs={}                 // name -> def (see sndRegister)
const sndReadyFns=[]
const sndCap=28                  // simultaneous buffer voices (whole engine, music notes played with sndPlay included)
const sndVoices=[]               // fixed slots {src,end,prio,def,start}
for(let i=0;i<sndCap;i++)sndVoices.push({src:null,gn:null,end:0,prio:0,def:null,start:0})
let sndDirtyA=[],sndDirtyB=[]    // sounds with queued requests (swapped each frame, no allocation)
const sndDuckList=[]             // {bus,level,until,release}
const sndStats={frames:0,ms:0,listenMs:0,renderMs:0,plays:0,merged:0,dropped:0,stolen:0,capStolen:0,maxVoices:0,errors:0}
// stolen = all cut voices (mostly a sound's own oldest voice past its poly); capStolen = cut because all sndCap slots were busy
let sndDensN=0,sndDensT=0,sndDens=0 // sfx voices started since last sndApply / when / smoothed sfx starts per second
let sndSR=32000                  // buffer sample rate (resampled on playback; 16 kHz bandwidth is plenty here)

const sndClamp=(v,a,b)=>v<a?a:v>b?b:v
const sndNow=()=>sndAC?sndAC.currentTime:0
function sndCtx(){return sndAC}
function sndBus(name){return sndN[name]||null}
function sndOnReady(fn){if(sndAC){try{fn(sndAC)}catch(e){console.warn('snd ready',e)}}else sndReadyFns.push(fn)}

// The context is made (or resumed) on the first user gesture; browsers block audio before that.
function sndInit(){
 if(sndAC||sndFailed)return sndAC
 try{
  const AC=window.AudioContext||window.webkitAudioContext
  if(!AC){sndFailed=true;return null}
  const ac=new AC({latencyHint:'interactive'})
  const mix=ac.createGain()
  const comp=ac.createDynamicsCompressor()
  comp.threshold.value=-14;comp.knee.value=10;comp.ratio.value=8;comp.attack.value=.003;comp.release.value=.18
  // Soft clipper after the compressor: the output can never pass 0.94 whatever piles up.
  const clip=ac.createWaveShaper(),n=1025,curve=new Float32Array(n)
  for(let i=0;i<n;i++){const x=i/(n-1)*2-1,a=Math.abs(x);curve[i]=Math.sign(x)*(a<.6?a:.6+.34*Math.tanh((a-.6)/.34))}
  clip.curve=curve
  const out=ac.createGain()
  mix.connect(comp);comp.connect(clip);clip.connect(out);out.connect(ac.destination)
  for(const b of ['sfx','ui','amb','music']){const g=ac.createGain();g.connect(mix);sndN[b]=g}
  sndN.mix=mix;sndN.out=out
  sndAC=ac;sndSR=Math.min(32000,ac.sampleRate)
  sndApply(true)
  requestAnimationFrame(sndFrame)
  for(const fn of sndReadyFns.splice(0)){try{fn(ac)}catch(e){console.warn('snd ready',e)}}
  sndWarmStart()
  return ac
 }catch(e){sndFailed=true;sndAC=null;console.warn('Mistbound: no audio',e);return null}
}
function sndGesture(){
 const ac=sndInit()
 if(ac&&ac.state==='suspended'&&!document.hidden){try{ac.resume().catch(()=>{})}catch(e){}}
}
for(const ev of ['pointerdown','keydown','touchend'])addEventListener(ev,sndGesture,{capture:true,passive:true})

// ---------------------------------------------------------------- bus levels, ducking, pause and visibility
const sndLvl={sfx:-1,ui:-1,amb:-1,music:-1,out:-1}
function sndTarget(node,key,v,tc,force){
 if(!node||(!force&&Math.abs(sndLvl[key]-v)<.001))return
 sndLvl[key]=v
 try{node.gain.setTargetAtTime(v,sndAC.currentTime,tc)}catch(e){node.gain.value=v}
}
// Ducks a bus ('music', 'amb', 'sfx', 'ui') to level (0..1) for hold seconds, then lets it back over release s.
function sndDuck(bus,level=.4,hold=1.5,release=.8){
 if(!sndAC)return
 const t=sndAC.currentTime
 for(const d of sndDuckList)if(d.bus===bus&&d.level===level){d.until=Math.max(d.until,t+hold);return}
 sndDuckList.push({bus,level,until:t+hold,release})
}
function sndDuckOf(bus,t){
 let v=1
 for(let i=sndDuckList.length-1;i>=0;i--){
  const d=sndDuckList[i]
  if(t>d.until+d.release){sndDuckList.splice(i,1);continue}
  if(d.bus!==bus)continue
  const k=t<=d.until?d.level:d.level+(1-d.level)*(t-d.until)/d.release
  if(k<v)v=k
 }
 return v
}
// What the game is doing: 'run' (playing), 'paused', 'choosing', 'lobby'.
function sndPhase(){
 const s=typeof state==='string'?state:'ready'
 return s==='running'?'run':s==='paused'?'paused':s==='choosing'?'choosing':'lobby'
}
function sndApply(force){
 if(!sndAC)return
 const t=sndAC.currentTime,ph=sndPhase(),fx=sndSet.effects
 const vis=document.hidden?0:1
 sndTarget(sndN.out,'out',sndSet.mute?0:sndSet.master*vis,document.hidden?.05:.08,force)
 // Density leveller: past ~14 sfx starts/s the sfx bus eases down (to -5 dB at most) so the music stays audible
 // in big fights instead of sinking 15 dB under the hits and being squashed by the compressor.
 const ddt=t-sndDensT;if(ddt>=.05){sndDens+=(sndDensN/ddt-sndDens)*Math.min(1,ddt/1.5);sndDensN=0;sndDensT=t}
 const lev=sndDens>14?Math.max(.56,Math.sqrt(14/sndDens)):1
 sndTarget(sndN.sfx,'sfx',fx*lev*(ph==='paused'?0:1)*sndDuckOf('sfx',t),.05,force)
 sndTarget(sndN.ui,'ui',fx*sndDuckOf('ui',t),.05,force)
 sndTarget(sndN.amb,'amb',fx*.9*(ph==='run'?1:ph==='choosing'?.55:ph==='paused'?.3:0)*sndDuckOf('amb',t),.35,force)
 sndTarget(sndN.music,'music',sndSet.music*(ph==='paused'?.45:ph==='choosing'?.8:1)*sndDuckOf('music',t),.25,force)
}
document.addEventListener('visibilitychange',()=>{try{sndApply()}catch(e){}})

// ---------------------------------------------------------------- procedural synthesis
// A sound def: {bus:'sfx'|'ui'|'amb'|'music', vol (playback gain), min (min seconds between two plays; requests in
// between merge into the next play), prio 0..3 (voice stealing), poly (max voices of this sound), pitch (random
// playback-rate spread), var (pre-rendered variants), len (seconds), peak (buffer is normalised to this peak),
// layers:[...] or render(sr,rnd,variant)->Float32Array, loop}. Layer kinds (times in seconds, f in Hz):
//  tone  {f,f1,gl,w:'sine'|'tri'|'saw'|'sq',vib:[rate,depth]}  pluck {f,d,bright}  bell {f,d,parts:[[ratio,amp,decay]]}
//  noise {c:'white'|'pink'|'brown'}  crack {n,dur}  jingle {f,n,dur}
//  common: t (start), a (attack), d (decay time constant), dur (hard length), g (gain), flt:'lp'|'hp'|'bp',
//  ff (filter Hz), ff1 (filter sweep end), q.
function sndRng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const sndBellParts=[[1,1,1],[2.76,.5,.55],[5.4,.28,.35],[8.93,.16,.22],[.5,.3,1.4]]
const sndGongParts=[[1,1,1],[1.48,.7,.8],[2.12,.5,.6],[2.9,.35,.45],[3.8,.2,.3],[.52,.5,1.3]]
const sndRingParts=[[1,1,1],[2.4,.6,.6],[3.9,.4,.4],[5.6,.25,.3]]
let sndTmp=new Float32Array(1)

function sndBiquad(buf,i0,i1,type,f0,f1,q){
 let x1=0,x2=0,y1=0,y2=0,b0=0,b1=0,b2=0,a1=0,a2=0
 const sr=sndSR,n=Math.max(1,i1-i0),ratio=f1/f0
 for(let i=i0;i<i1;i++){
  if(((i-i0)&31)===0){
   const f=Math.min(sr*.45,f0*Math.pow(ratio,(i-i0)/n)),w=2*Math.PI*f/sr,cs=Math.cos(w),al=Math.sin(w)/(2*q),a0=1+al
   if(type==='lp'){b0=(1-cs)/2/a0;b1=(1-cs)/a0;b2=b0}
   else if(type==='hp'){b0=(1+cs)/2/a0;b1=-(1+cs)/a0;b2=b0}
   else{b0=al/a0;b1=0;b2=-al/a0}
   a1=-2*cs/a0;a2=(1-al)/a0
  }
  const x=buf[i],y=b0*x+b1*x1+b2*x2-a1*y1-a2*y2
  x2=x1;x1=x;y2=y1;y1=y;buf[i]=y
 }
}
// A decaying sine by rotation (no sin/exp per sample): adds amp*sin(ph+w*i)*dk^i with a short linear attack.
function sndOsc(buf,i0,i1,w,ph,amp,dk,att){
 let c=Math.cos(ph),s=Math.sin(ph),e=amp
 const cw=Math.cos(w),sw=Math.sin(w)
 for(let i=i0;i<i1;i++){
  const k=i-i0
  buf[i]+=s*e*(k<att?k/att:1)
  const nc=c*cw-s*sw;s=s*cw+c*sw;c=nc;e*=dk
  if(e<1e-5)break
 }
}
function sndEnv(L,tt){const a=L.a??.002;return tt<a?tt/a:(L.d?Math.exp(-(tt-a)/L.d):1)}
function sndLayer(out,L,rnd,jit){
 const sr=sndSR,len=out.length,t0=L.t||0
 const i0=Math.min(len,Math.round(t0*sr))
 const dur=L.dur??(len/sr-t0),i1=Math.min(len,i0+Math.round(dur*sr))
 if(i1<=i0)return
 if(sndTmp.length<len)sndTmp=new Float32Array(len)
 const tmp=sndTmp;tmp.fill(0,i0,i1)
 const k=L.k,f=(L.f||440)*jit,f1=(L.f1||L.f||440)*jit,gl=L.gl??dur
 if(k==='tone'){
  let ph=0;const w=L.w||'sine',vr=L.vib?L.vib[0]:0,vd=L.vib?L.vib[1]:0
  for(let i=i0;i<i1;i++){
   const tt=(i-i0)/sr,fr=f*Math.pow(f1/f,Math.min(1,tt/gl))*(vd?1+vd*Math.sin(6.2832*vr*tt):1)
   ph+=fr/sr;ph-=Math.floor(ph)
   const s=w==='sine'?Math.sin(6.2832*ph):w==='tri'?1-4*Math.abs(ph-.5):w==='saw'?2*ph-1:(ph<.5?1:-1)
   tmp[i]=s*sndEnv(L,tt)
  }
 }else if(k==='noise'){
  const c=L.c||'white';let b0=0,b1=0,b2=0,br=0
  for(let i=i0;i<i1;i++){
   const w=rnd()*2-1;let s=w
   if(c==='pink'){b0=.99765*b0+w*.099;b1=.963*b1+w*.2965;b2=.57*b2+w*1.0527;s=(b0+b1+b2+w*.1848)*.25}
   else if(c==='brown'){br=(br+.02*w)/1.02;s=br*3.5}
   tmp[i]=s*sndEnv(L,(i-i0)/sr)
  }
 }else if(k==='pluck'){
  const N=Math.max(2,Math.round(sr/f)),ring=new Float32Array(N),br=L.bright??.5
  let prev=0
  for(let j=0;j<N;j++){const w=rnd()*2-1;prev=prev+(w-prev)*(.25+.75*br);ring[j]=prev}
  const fb=Math.pow(.001,1/((L.d||1)*sr/N))
  let j=0
  for(let i=i0;i<i1;i++){
   const nj=(j+1)%N,y=ring[j]
   ring[j]=fb*(.5*(y+ring[nj]))
   tmp[i]=y;j=nj
  }
 }else if(k==='bell'){
  const parts=L.parts||sndBellParts,D=L.d||1
  for(const pa of parts){
   const fr=f*pa[0];if(fr>sr*.45)continue
   sndOsc(tmp,i0,i1,6.2832*fr/sr,rnd()*6.28,pa[1],Math.exp(-1/(sr*D*pa[2])),Math.round(sr*.002))
  }
 }else if(k==='crack'||k==='jingle'){
  const n=L.n||8,span=i1-i0
  for(let m=0;m<n;m++){
   const s0=i0+Math.floor(Math.pow(rnd(),L.skew||1)*span*.85),amp=.35+.65*rnd()
   if(k==='crack'){
    const l=Math.round(sr*(.0015+rnd()*.005))
    for(let i=0;i<l&&s0+i<i1;i++)tmp[s0+i]+=(rnd()*2-1)*amp*Math.exp(-i/(l*.3))
   }else{
    const fr=f*(1+rnd()*.35),dd=.05+rnd()*.08,l=Math.min(i1-s0,Math.round(dd*5*sr))
    for(const pa of sndRingParts){
     if(fr*pa[0]>sr*.45)continue
     sndOsc(tmp,s0,s0+l,6.2832*fr*pa[0]/sr,0,amp*pa[1],Math.exp(-1/(sr*dd*pa[2])),8)
    }
   }
  }
  if(L.d)for(let i=i0;i<i1;i++)tmp[i]*=Math.exp(-(i-i0)/sr/L.d)
 }
 if(L.flt)sndBiquad(tmp,i0,i1,L.flt,L.ff||1000,L.ff1||L.ff||1000,L.q||.707)
 const g=L.g??1,fade=Math.min(i1-i0,Math.round(sr*.004))
 for(let i=i0;i<i1;i++){const r=i1-i;out[i]+=tmp[i]*g*(r<fade?r/fade:1)}
}
function sndRenderOne(def,v){
 const rnd=sndRng((def.seed||1)*7919+v*977)
 const len=Math.max(64,Math.round(def.len*sndSR))
 let out
 if(def.render)out=def.render(sndSR,rnd,v,len)
 else{
  out=new Float32Array(len)
  const jit=v?1+(rnd()-.5)*.05:1
  for(const L of def.layers)sndLayer(out,L,rnd,jit)
 }
 if(!def.loop){const f=Math.min(out.length,Math.round(sndSR*.01));for(let i=0;i<f;i++)out[out.length-1-i]*=i/f}
 let pk=0;for(let i=0;i<out.length;i++){const a=Math.abs(out[i]);if(a>pk)pk=a}
 if(pk>1e-6){const s=(def.peak||.8)/pk;for(let i=0;i<out.length;i++)out[i]*=s}
 return out
}
// The variants of a sound as AudioBuffers (rendered on first use, cached). Also used by the offline test.
function sndBuffers(def){
 if(def.bufs)return def.bufs
 if(!sndAC)return null
 const t0=performance.now()
 try{
  const n=def.var||1,bufs=[]
  for(let v=0;v<n;v++){const d=sndRenderOne(def,v),b=sndAC.createBuffer(1,d.length,sndSR);b.getChannelData(0).set(d);bufs.push(b)}
  def.bufs=bufs
 }catch(e){def.bufs=[];if(!sndStats.errors++)console.warn('snd render',def.name,e)}
 sndStats.renderMs+=performance.now()-t0
 return def.bufs
}
const sndDefaults={bus:'sfx',vol:.4,min:.06,prio:1,poly:3,pitch:.04,var:2,peak:.8}
// Register (or replace) a sound. Returns the def. See the def format above.
function sndRegister(name,def){
 const d=Object.assign({},sndDefaults,def)
 d.name=name;d.bufs=null;d.last=-9;d.seed=d.seed||[...name].reduce((s,c)=>s*31+c.charCodeAt(0)>>>0,7)
 if(!d.len)d.len=d.layers?Math.min(3,Math.max(...d.layers.map(L=>(L.t||0)+(L.dur??((L.d||.1)*5+(L.a||0)))))):1
 d.qn=0;d.qg=0;d.qpan=0;d.qrate=0;d.qv=-1;d.qt=0;d.qd=false
 sndDefs[name]=d
 return d
}

// ---------------------------------------------------------------- playing
// Queue a request (no allocation: safe in hot listeners). x = world x for stereo pan (NaN = centre).
function sndQ(name,x,g,rate,v){
 if(!sndAC||sndAC.state!=='running')return
 const d=sndDefs[name];if(!d)return
 let pan=0
 if(x===x&&x!=null&&typeof p==='object'&&p)pan=sndClamp((x-p.x)/480,-1,1)*.75
 if(d.qn===0){d.qt=sndAC.currentTime;d.qpan=0;d.qg=0;d.qrate=0;d.qv=-1;if(!d.qd){d.qd=true;sndDirtyA.push(d)}}
 d.qn++;d.qpan+=pan;const gg=g??1;if(gg>d.qg)d.qg=gg
 if(rate)d.qrate=rate
 if(v!=null&&v>=0)d.qv=v
}
// Public: sndPlay(name,{x,pan,gain,rate,v,delay}). With delay (s) it is scheduled at once (no merging).
function sndPlay(name,o){
 try{
  if(!sndAC||sndAC.state!=='running')return
  if(o&&(o.delay>0||o.pan!=null)){
   const d=sndDefs[name];if(!d)return
   sndVoice(d,d.vol*(o.gain??1),o.pan??0,(o.rate||1)*(1+(Math.random()-.5)*2*d.pitch),o.v??-1,sndAC.currentTime+(o.delay||0))
   return
  }
  sndQ(name,o?.x,o?.gain,o?.rate,o?.v)
 }catch(e){if(!sndStats.errors++)console.warn('sndPlay',e)}
}
function sndActive(t){let n=0;for(const s of sndVoices)if(s.end>t)n++;return n}
function sndVoice(d,gain,pan,rate,v,when){
 const bufs=sndBuffers(d);if(!bufs||!bufs.length)return false
 const ac=sndAC,t=ac.currentTime
 // Per-sound polyphony, then the global cap with priority stealing.
 let mine=0,oldMine=null,free=null,victim=null
 for(const s of sndVoices){
  if(s.end<=t){if(!free)free=s;continue}
  // Only voices already sounding count against poly: a burst scheduled ahead (the results tally) must not steal itself.
  if(s.def===d&&s.start<=t){mine++;if(!oldMine||s.start<oldMine.start)oldMine=s}
  if(!victim||s.prio<victim.prio||(s.prio===victim.prio&&s.start<victim.start))victim=s
 }
 let slot=free
 if(mine>=d.poly&&oldMine)slot=oldMine
 else if(!slot){if(victim&&victim.prio<=d.prio){slot=victim;sndStats.capStolen++}else{sndStats.dropped++;return false}}
 // Stolen voice: 5 ms fade then stop, so the cut tail does not click.
 if(slot.end>t){try{slot.gn.gain.setTargetAtTime(0,t,.005);slot.src.stop(t+.03)}catch(e){}sndStats.stolen++}
 const buf=bufs[v>=0?v%bufs.length:(Math.random()*bufs.length)|0]
 const src=ac.createBufferSource();src.buffer=buf;src.playbackRate.value=rate;src.loop=false
 const gn=ac.createGain();gn.gain.value=gain
 src.connect(gn)
 const bus=sndN[d.bus]||sndN.sfx
 if(pan&&ac.createStereoPanner){const pn=ac.createStereoPanner();pn.pan.value=pan;gn.connect(pn);pn.connect(bus)}
 else gn.connect(bus)
 src.start(Math.max(t,when))
 if(d.bus==='sfx')sndDensN++
 slot.src=src;slot.gn=gn;slot.def=d;slot.prio=d.prio;slot.start=Math.max(t,when);slot.end=slot.start+buf.duration/rate+.02
 sndStats.plays++
 return true
}
// Plays the queued requests: one voice per sound per frame at most; n merged hits play slightly louder.
function sndFlush(t){
 const A=sndDirtyA;sndDirtyA=sndDirtyB;sndDirtyB=A
 for(let i=0;i<A.length;i++){
  const d=A[i]
  if(d.qn===0){d.qd=false;continue}
  if(t-d.last<d.min){
   if(t-d.qt>.25){sndStats.merged+=d.qn;d.qn=0;d.qd=false}
   else sndDirtyA.push(d)
   continue
  }
  const n=d.qn,gain=d.vol*d.qg*Math.min(1.7,1+.22*Math.log2(n)),pan=d.qpan/n
  const rate=(d.qrate||1)*(1+(Math.random()-.5)*2*d.pitch)*(n>3?.97:1)
  if(sndVoice(d,gain,pan,rate,d.qv,t))d.last=t
  sndStats.merged+=n-1
  d.qn=0;d.qd=false
 }
 A.length=0
}

// ---------------------------------------------------------------- per-frame work
let sndLast=0
function sndFrame(){
 requestAnimationFrame(sndFrame)
 if(!sndAC)return
 const t0=performance.now()
 try{
  const t=sndAC.currentTime
  if(sndAC.state==='running'){
   sndGame(t)
   sndFlush(t)
   const a=sndActive(t);if(a>sndStats.maxVoices)sndStats.maxVoices=a
  }
  if(t0-sndLast>100){sndLast=t0;sndApply()}
  sndWarmStep()
 }catch(e){if(!sndStats.errors++)console.error('snd frame',e)}
 sndStats.frames++;sndStats.ms+=performance.now()-t0
}
// Warm-up: render the common sounds a few per frame after the context starts, so first plays do not hitch.
let sndWarmList=null
function sndWarmStart(){const all=Object.values(sndDefs);sndWarmList=all.filter(d=>d.loop).concat(all.filter(d=>!d.loop))}
function sndWarmStep(){
 if(!sndWarmList||!sndWarmList.length||sndWarmBusy)return
 sndWarmBusy=true
 const go=dl=>{sndWarmBusy=false;const t0=performance.now()
  while(sndWarmList.length&&performance.now()-t0<(dl?Math.min(4,dl.timeRemaining()):1)){const d=sndWarmList.pop();if(!d.bufs)sndBuffers(d)}}
 if(window.requestIdleCallback)requestIdleCallback(go,{timeout:400});else setTimeout(go,30)
}
let sndWarmBusy=false

// ---------------------------------------------------------------- the sound library
const sndPenta=[0,2,4,7,9,12,14,16,19,21,24]
const sndHz=s=>293.66*Math.pow(2,s/12)        // D4 based
const sndR=(name,def)=>sndRegister(name,def)

// Weapon classes (new weapons pick one with sound:'<class>' on their def).
sndR('w_blade',{vol:.3,min:.07,var:3,layers:[{k:'noise',flt:'bp',ff:2200,ff1:6500,q:1.4,a:.012,d:.05,dur:.18,g:1},{k:'tone',f:3300,f1:3150,a:.002,d:.07,dur:.25,g:.12}]})
sndR('w_blunt',{vol:.36,min:.09,layers:[{k:'noise',flt:'lp',ff:700,ff1:160,a:.03,d:.07,dur:.22},{k:'tone',f:120,f1:48,t:.05,a:.002,d:.07,dur:.25,g:.9}]})
sndR('w_string',{vol:.3,min:.08,var:3,layers:[{k:'pluck',f:440,d:.9,bright:.55,dur:.6}]})
sndR('w_ink',{vol:.3,min:.08,layers:[{k:'noise',c:'pink',flt:'bp',ff:1400,ff1:600,q:1.2,a:.04,d:.09,dur:.3},{k:'tone',f:700,f1:1500,t:.12,a:.002,d:.03,dur:.12,g:.25}]})
sndR('w_fire',{vol:.32,min:.09,layers:[{k:'noise',c:'pink',flt:'lp',ff:2600,ff1:700,a:.03,d:.16,dur:.5},{k:'crack',n:10,dur:.4,g:.5,flt:'hp',ff:1500}]})
sndR('w_thunder',{vol:.34,min:.12,var:3,layers:[{k:'crack',n:30,dur:.08,g:1,skew:2},{k:'noise',c:'brown',flt:'lp',ff:300,a:.02,d:.25,dur:.8,g:.9},{k:'noise',flt:'hp',ff:3000,a:.001,d:.02,dur:.1,g:.6}]})
sndR('w_bell',{vol:.3,min:.25,layers:[{k:'bell',f:587,d:.8,dur:2},{k:'tone',f:1174,a:.002,d:.3,dur:1,g:.1}]})
sndR('w_paper',{vol:.28,min:.08,layers:[{k:'crack',n:14,dur:.14,g:.9,flt:'bp',ff:3200,q:.8},{k:'noise',flt:'hp',ff:2500,a:.02,d:.05,dur:.2,g:.4}]})
sndR('w_wind',{vol:.28,min:.08,var:3,layers:[{k:'noise',c:'pink',flt:'bp',ff:500,ff1:2400,q:1.6,a:.07,d:.09,dur:.4}]})
sndR('w_water',{vol:.28,min:.09,var:3,layers:[{k:'tone',f:380,f1:950,gl:.05,a:.002,d:.03,dur:.1,g:.6},{k:'tone',f:520,f1:1200,gl:.05,t:.06,a:.002,d:.03,dur:.1,g:.4},{k:'noise',flt:'bp',ff:900,q:1,a:.02,d:.08,dur:.3,g:.5}]})
// Signature weapons and the rest of the arsenal.
sndR('w_sword',{vol:.3,min:.07,var:3,layers:[{k:'noise',flt:'bp',ff:2600,ff1:7000,q:1.6,a:.01,d:.045,dur:.16},{k:'bell',f:2637,d:.18,dur:.6,g:.16,parts:sndRingParts}]})
sndR('w_fan',{vol:.26,min:.08,var:3,layers:[{k:'noise',c:'pink',flt:'bp',ff:900,ff1:3600,q:1.1,a:.05,d:.07,dur:.3},{k:'crack',t:.05,n:6,dur:.1,g:.25,flt:'hp',ff:3000}]})
sndR('w_staff',{vol:.34,min:.09,layers:[{k:'noise',flt:'lp',ff:900,ff1:250,a:.04,d:.06,dur:.2,g:.7},{k:'tone',f:620,t:.07,a:.001,d:.025,dur:.12,g:.6},{k:'tone',f:1240,t:.07,a:.001,d:.012,dur:.06,g:.3},{k:'tone',f:110,f1:70,t:.07,a:.002,d:.06,dur:.2,g:.6}]})
sndR('w_daggers',{vol:.26,min:.06,var:3,layers:[{k:'noise',flt:'bp',ff:3200,ff1:7200,q:1.8,a:.006,d:.03,dur:.1},{k:'noise',t:.05,flt:'bp',ff:3600,ff1:8000,q:1.8,a:.006,d:.03,dur:.1,g:.8}]})
for(let i=0;i<7;i++)sndR('w_gq'+i,{vol:.32,min:.05,poly:4,pitch:.002,var:1,layers:[{k:'pluck',f:sndHz(sndPenta[i]),d:1.4,bright:.45,dur:1.1},{k:'tone',f:sndHz(sndPenta[i])*2,a:.003,d:.25,dur:.8,g:.06}]})
sndR('w_brush',{vol:.3,min:.08,var:3,layers:[{k:'noise',c:'pink',flt:'bp',ff:1800,ff1:700,q:1.4,a:.05,d:.08,dur:.3},{k:'noise',flt:'hp',ff:4000,a:.01,d:.02,dur:.08,g:.2},{k:'tone',f:900,f1:1700,t:.14,a:.001,d:.025,dur:.1,g:.2}]})
sndR('w_ringdao',{vol:.32,min:.1,var:3,layers:[{k:'noise',flt:'bp',ff:1500,ff1:4500,q:1.2,a:.02,d:.07,dur:.25},{k:'jingle',f:2600,n:7,t:.02,dur:.25,g:.55}]})
sndR('w_spirit',{vol:.26,min:.08,var:3,layers:[{k:'noise',flt:'bp',ff:3000,ff1:7000,q:2,a:.01,d:.04,dur:.14},{k:'tone',f:1760,f1:2350,a:.02,d:.12,dur:.4,g:.2,vib:[11,.01]}]})
sndR('w_ribbon',{vol:.24,min:.1,var:3,layers:[{k:'noise',c:'pink',flt:'bp',ff:700,ff1:2800,q:1.8,a:.1,d:.12,dur:.5}]})
sndR('w_quake',{vol:.42,min:.2,layers:[{k:'tone',f:80,f1:38,a:.002,d:.16,dur:.6},{k:'noise',c:'brown',flt:'lp',ff:220,a:.005,d:.2,dur:.7,g:.9},{k:'crack',n:12,t:.02,dur:.25,g:.3,flt:'lp',ff:1200}]})
sndR('w_shade',{vol:.26,min:.1,var:3,layers:[{k:'noise',c:'pink',flt:'bp',ff:300,ff1:900,q:2,a:.12,d:.04,dur:.3},{k:'tone',f:220,f1:150,a:.08,d:.06,dur:.3,g:.25,w:'tri'}]})
sndR('w_knives',{vol:.24,min:.06,var:3,layers:[{k:'noise',flt:'bp',ff:4000,ff1:8000,q:2,a:.004,d:.025,dur:.08},{k:'tone',f:4200,a:.001,d:.03,dur:.1,g:.1}]})
sndR('w_palm',{vol:.34,min:.12,var:3,layers:[{k:'crack',n:40,dur:.1,g:1,skew:2.5},{k:'noise',flt:'hp',ff:2500,a:.001,d:.03,dur:.15,g:.6},{k:'noise',c:'brown',flt:'lp',ff:260,t:.02,a:.02,d:.3,dur:.9,g:1}]})
sndR('w_gourd',{vol:.3,min:.12,layers:[{k:'tone',f:210,f1:120,a:.01,d:.06,dur:.18,g:.5,w:'tri'},{k:'noise',c:'pink',flt:'lp',ff:3000,ff1:900,t:.06,a:.04,d:.18,dur:.55},{k:'crack',t:.1,n:10,dur:.4,g:.4,flt:'hp',ff:1800}]})
sndR('w_spear',{vol:.3,min:.08,var:3,layers:[{k:'noise',flt:'bp',ff:900,ff1:2600,q:1.5,a:.03,d:.04,dur:.16},{k:'tone',f:2100,t:.06,a:.001,d:.05,dur:.2,g:.15}]})
sndR('w_talisman',{vol:.26,min:.08,var:3,layers:[{k:'crack',n:10,dur:.12,g:.8,flt:'bp',ff:3500},{k:'tone',f:1300,f1:2600,t:.05,a:.005,d:.05,dur:.15,g:.25}]})
sndR('w_hammer',{vol:.36,min:.12,layers:[{k:'jingle',f:900,n:6,dur:.2,g:.4},{k:'noise',flt:'lp',ff:600,ff1:200,a:.06,d:.05,dur:.2,g:.6},{k:'tone',f:95,f1:45,t:.16,a:.002,d:.09,dur:.35}]})
// Unions.
sndR('u_tribulation',{vol:.4,min:.4,layers:[{k:'bell',f:440,d:1,dur:2},{k:'crack',t:.05,n:40,dur:.15,g:.8,skew:2},{k:'noise',c:'brown',flt:'lp',ff:250,t:.05,a:.02,d:.4,dur:1.2,g:.9}]})
sndR('u_wildfire',{vol:.34,min:.12,layers:[{k:'noise',c:'pink',flt:'bp',ff:1500,ff1:3500,q:.7,a:.03,d:.2,dur:.6},{k:'crack',n:16,dur:.5,g:.6,flt:'hp',ff:2000}]})
sndR('u_halberd',{vol:.4,min:.2,layers:[{k:'noise',flt:'bp',ff:500,ff1:3000,q:1,a:.12,d:.08,dur:.45},{k:'tone',f:90,f1:40,t:.3,a:.002,d:.12,dur:.5},{k:'bell',f:1900,t:.3,d:.25,dur:.8,g:.25,parts:sndRingParts}]})
sndR('u_tempest',{vol:.34,min:.1,var:3,layers:[{k:'noise',flt:'bp',ff:1800,ff1:5000,q:1.2,a:.02,d:.06,dur:.25},{k:'jingle',f:1800,n:9,dur:.3,g:.5}]})
sndR('u_myriad',{vol:.34,min:.12,var:3,layers:[{k:'noise',flt:'bp',ff:2500,ff1:7000,q:1.4,a:.03,d:.08,dur:.3},{k:'jingle',f:2900,n:10,dur:.35,g:.45}]})
sndR('u_vermilion',{vol:.32,min:.14,layers:[{k:'noise',c:'pink',flt:'lp',ff:3000,ff1:900,a:.05,d:.2,dur:.6},{k:'tone',f:1500,f1:2600,a:.02,d:.08,dur:.25,g:.3,vib:[18,.03]}]})
sndR('u_pillar',{vol:.36,min:.2,layers:[{k:'noise',c:'brown',flt:'lp',ff:400,a:.05,d:.3,dur:.9},{k:'bell',f:330,t:.02,d:.7,dur:1.5,g:.5,parts:sndGongParts}]})
sndR('u_eclipse',{vol:.3,min:.1,var:3,layers:[{k:'noise',c:'pink',flt:'bp',ff:400,ff1:1200,q:2,a:.08,d:.05,dur:.25},{k:'noise',t:.12,flt:'bp',ff:3500,ff1:7000,q:2,a:.005,d:.03,dur:.1}]})

// Combat.
sndR('hit',{vol:.2,min:.045,poly:4,pitch:.12,var:4,prio:0,layers:[{k:'noise',flt:'lp',ff:1600,ff1:500,a:.001,d:.025,dur:.1},{k:'tone',f:180,f1:90,a:.001,d:.035,dur:.12,g:.7}]})
sndR('crit',{vol:.26,min:.08,poly:3,pitch:.08,var:3,prio:1,layers:[{k:'noise',flt:'hp',ff:2400,a:.001,d:.018,dur:.08},{k:'bell',f:1900,d:.08,dur:.3,g:.35,parts:sndRingParts},{k:'tone',f:150,f1:70,a:.001,d:.04,dur:.12,g:.6}]})
sndR('kill',{vol:.2,min:.06,poly:3,pitch:.1,var:3,prio:0,layers:[{k:'noise',c:'pink',flt:'bp',ff:900,ff1:300,q:1,a:.004,d:.06,dur:.25},{k:'tone',f:240,f1:110,a:.002,d:.05,dur:.15,g:.4}]})
sndR('killmany',{vol:.3,min:.22,poly:2,var:3,prio:1,layers:[{k:'noise',c:'pink',flt:'lp',ff:1400,ff1:300,a:.01,d:.18,dur:.6},{k:'crack',n:22,dur:.3,g:.4,flt:'bp',ff:1200},{k:'tone',f:90,f1:50,a:.002,d:.08,dur:.25,g:.5}]})
sndR('elite',{vol:.45,min:.6,prio:2,var:1,layers:[{k:'tone',f:65,f1:45,a:.002,d:.15,dur:.5},{k:'tone',f:65,f1:45,t:.22,a:.002,d:.15,dur:.5},{k:'bell',f:147,t:.22,d:1,dur:1.6,g:.7,parts:sndGongParts}]})
sndR('elitedie',{vol:.42,min:.3,prio:2,layers:[{k:'bell',f:196,d:.7,dur:1.4,parts:sndGongParts},{k:'noise',c:'pink',flt:'lp',ff:2000,ff1:400,a:.005,d:.25,dur:.8,g:.5},{k:'jingle',f:2200,t:.05,n:6,dur:.4,g:.3}]})
sndR('hurt',{vol:.42,min:.28,prio:3,poly:1,pitch:.06,layers:[{k:'tone',f:170,f1:75,a:.002,d:.08,dur:.25,w:'tri'},{k:'noise',flt:'lp',ff:900,a:.001,d:.05,dur:.15,g:.7}]})
sndR('ward',{vol:.38,min:.15,prio:3,poly:1,layers:[{k:'bell',f:1250,d:.3,dur:.9},{k:'noise',flt:'hp',ff:3000,a:.001,d:.01,dur:.04,g:.3}]})
sndR('revive',{vol:.5,min:1,prio:3,var:1,layers:[{k:'tone',f:220,f1:880,gl:.8,a:.3,d:.5,dur:1.6,w:'tri',g:.4},{k:'bell',f:880,t:.7,d:.8,dur:1.4,g:.6},{k:'noise',c:'pink',flt:'bp',ff:600,ff1:4000,q:1,a:.6,d:.2,dur:1.2,g:.3}]})
sndR('heal',{vol:.22,min:.7,prio:1,var:1,bus:'ui',layers:[{k:'bell',f:sndHz(19),d:.25,dur:.8,g:.6},{k:'bell',f:sndHz(24),t:.08,d:.3,dur:.8,g:.5}]})
sndR('dash',{vol:.32,min:.12,prio:2,poly:1,var:3,layers:[{k:'noise',c:'pink',flt:'bp',ff:400,ff1:2600,q:1.3,a:.04,d:.09,dur:.4}]})
sndR('lowhp',{vol:.34,min:.5,prio:3,poly:1,pitch:0,var:1,layers:[{k:'tone',f:58,f1:44,a:.004,d:.06,dur:.2},{k:'tone',f:52,f1:40,t:.2,a:.004,d:.07,dur:.22,g:.7}]})

// Growth and loot (ui bus: they still sound while a card panel is open).
sndR('qi',{bus:'ui',vol:.15,min:.035,poly:3,pitch:.004,var:1,prio:0,layers:[{k:'bell',f:1175,d:.06,dur:.25,parts:[[1,1,1],[2,.3,.6],[3,.12,.4]]}]})
sndR('jade',{bus:'ui',vol:.28,min:.08,var:2,layers:[{k:'bell',f:2350,d:.07,dur:.3,parts:sndRingParts},{k:'bell',f:2790,t:.06,d:.09,dur:.3,g:.8,parts:sndRingParts}]})
sndR('chest',{bus:'ui',vol:.42,min:.3,prio:2,var:1,layers:[{k:'noise',c:'brown',flt:'bp',ff:250,ff1:450,q:3,a:.08,d:.12,dur:.35,g:.8},{k:'tone',f:150,t:.25,a:.002,d:.05,dur:.2,g:.5,w:'tri'},{k:'pluck',f:sndHz(12),t:.3,d:.8,dur:.9,g:.5},{k:'pluck',f:sndHz(16),t:.38,d:.8,dur:.9,g:.5},{k:'pluck',f:sndHz(19),t:.46,d:.9,dur:.9,g:.5},{k:'bell',f:sndHz(24),t:.54,d:.5,dur:1,g:.4}]})
for(let r=0;r<5;r++){
 const L=[{k:'bell',f:sndHz(12+sndPenta[r]),d:.2+r*.08,dur:1,g:.6}]
 for(let j=1;j<=r;j++)L.push({k:'bell',f:sndHz(12+sndPenta[r+j]),t:j*.07,d:.25+r*.08,dur:1,g:.45})
 if(r>=2)L.push({k:'noise',flt:'hp',ff:5000,a:.15,d:.2,dur:.8,g:.12*r})
 sndR('gear'+r,{bus:'ui',vol:.26+r*.05,min:.12,prio:1+(r>2?1:0),var:1,layers:L})
}
sndR('shard',{bus:'ui',vol:.28,min:.1,var:2,layers:[{k:'bell',f:3135,d:.18,dur:.6,parts:sndRingParts},{k:'bell',f:4700,t:.04,d:.15,dur:.5,g:.5,parts:sndRingParts}]})
sndR('page',{bus:'ui',vol:.32,min:.2,var:2,layers:[{k:'crack',n:16,dur:.2,g:.6,flt:'bp',ff:2800,q:.7},{k:'pluck',f:sndHz(9),t:.12,d:.7,dur:.8,g:.6}]})
sndR('pick',{bus:'ui',vol:.22,min:.1,var:2,layers:[{k:'pluck',f:sndHz(7),d:.4,dur:.5,bright:.4},{k:'bell',f:sndHz(19),t:.03,d:.1,dur:.4,g:.3}]})
sndR('vortex',{bus:'ui',vol:.34,min:.5,var:1,layers:[{k:'noise',c:'pink',flt:'bp',ff:3000,ff1:400,q:2,a:.3,d:.3,dur:1.1}]})
sndR('levelup',{bus:'ui',vol:.4,min:.3,prio:2,var:1,layers:[0,2,4,7,12].map((s,i)=>({k:'pluck',f:sndHz(s+7),t:i*.06,d:.9,dur:1,g:.55,bright:.5})).concat([{k:'bell',f:sndHz(31),t:.3,d:.45,dur:1,g:.3}])})
sndR('card',{bus:'ui',vol:.36,min:.15,var:1,layers:[{k:'noise',flt:'bp',ff:1500,ff1:4000,q:1,a:.02,d:.04,dur:.12,g:.5},{k:'pluck',f:sndHz(12),t:.03,d:.6,dur:.45,g:.6},{k:'pluck',f:sndHz(19),t:.09,d:.7,dur:.45,g:.5}]})
sndR('reroll',{bus:'ui',vol:.3,min:.12,var:2,layers:[{k:'crack',n:24,dur:.28,g:.8,flt:'bp',ff:2600},{k:'noise',c:'pink',flt:'bp',ff:900,ff1:2200,q:1,a:.05,d:.08,dur:.3,g:.5}]})
sndR('banish',{bus:'ui',vol:.32,min:.15,var:1,layers:[{k:'noise',c:'pink',flt:'lp',ff:3000,ff1:500,a:.02,d:.2,dur:.6},{k:'crack',n:12,dur:.4,g:.4,flt:'hp',ff:2000},{k:'tone',f:220,f1:110,a:.01,d:.15,dur:.4,g:.3,w:'tri'}]})
sndR('awaken',{bus:'ui',vol:.5,min:1,prio:3,var:1,layers:[{k:'noise',c:'pink',flt:'bp',ff:300,ff1:5000,q:1.2,a:.9,d:.25,dur:1.4,g:.5},{k:'bell',f:sndHz(12),t:.9,d:.9,dur:1.4,g:.6},{k:'bell',f:sndHz(19),t:.9,d:.9,dur:1.4,g:.5},{k:'bell',f:sndHz(24),t:.95,d:.8,dur:1.3,g:.4}]})
sndR('union',{bus:'ui',vol:.55,min:1,prio:3,var:1,len:2.6,layers:[{k:'bell',f:98,d:1.4,dur:2.6,parts:sndGongParts},{k:'tone',f:55,f1:40,a:.002,d:.2,dur:.6,g:.8},
 ...[0,4,7,12,16].map((s,i)=>({k:'pluck',f:sndHz(s),t:.35+i*.09,d:1.4,dur:1.8,g:.45})),{k:'bell',f:sndHz(24),t:.85,d:1,dur:1.7,g:.4}]})

// Danger cues.
sndR('warn_fire',{vol:.38,min:.8,prio:2,var:1,layers:[{k:'noise',c:'pink',flt:'bp',ff:400,ff1:2400,q:1,a:1,d:.15,dur:1.3},{k:'crack',n:18,dur:1.2,g:.4,skew:.5,flt:'hp',ff:1500}]})
sndR('warn_spout',{vol:.38,min:.8,prio:2,var:1,layers:[{k:'noise',c:'brown',flt:'lp',ff:200,ff1:900,a:1,d:.15,dur:1.3},{k:'tone',f:200,f1:500,a:.9,d:.2,dur:1.3,g:.2,vib:[9,.06]}]})
sndR('warn_ice',{vol:.34,min:.8,prio:2,var:1,layers:[{k:'tone',f:1400,f1:2800,a:1,d:.15,dur:1.3,g:.3,vib:[13,.02]},{k:'jingle',f:3000,n:12,dur:1.2,g:.35,skew:.6}]})
sndR('warn_arrows',{vol:.38,min:.8,prio:2,var:1,layers:[{k:'tone',f:90,f1:130,a:.9,d:.2,dur:1.2,w:'saw',g:.5,flt:'lp',ff:500},{k:'noise',c:'brown',flt:'bp',ff:300,ff1:600,q:4,a:.9,d:.2,dur:1.2,g:.6}]})
sndR('burst_fire',{vol:.42,min:.15,prio:2,poly:2,var:3,layers:[{k:'noise',c:'pink',flt:'lp',ff:2500,ff1:300,a:.003,d:.2,dur:.7},{k:'tone',f:90,f1:40,a:.002,d:.1,dur:.3,g:.6},{k:'crack',n:16,dur:.5,g:.4,flt:'hp',ff:1500}]})
sndR('burst_spout',{vol:.42,min:.15,prio:2,poly:2,var:3,layers:[{k:'noise',flt:'bp',ff:1200,ff1:400,q:.7,a:.005,d:.18,dur:.6},{k:'tone',f:400,f1:900,gl:.05,t:.08,a:.002,d:.03,dur:.1,g:.3},{k:'tone',f:300,f1:800,gl:.05,t:.17,a:.002,d:.03,dur:.1,g:.25},{k:'tone',f:80,f1:45,a:.002,d:.1,dur:.3,g:.5}]})
sndR('burst_ice',{vol:.4,min:.15,prio:2,poly:2,var:3,layers:[{k:'crack',n:20,dur:.06,g:.8,skew:2},{k:'jingle',f:2800,n:10,dur:.4,g:.6},{k:'tone',f:100,f1:60,a:.002,d:.08,dur:.25,g:.4}]})
sndR('burst_arrows',{vol:.4,min:.15,prio:2,poly:2,var:3,layers:[{k:'noise',flt:'bp',ff:2000,ff1:800,q:2,a:.05,d:.05,dur:.15,g:.4},...[.12,.17,.21,.28].map(t=>({k:'tone',f:160,f1:90,t,a:.001,d:.03,dur:.1,g:.6})),{k:'crack',t:.12,n:8,dur:.2,g:.3}]})
sndR('quake',{vol:.48,min:.4,prio:3,var:2,layers:[{k:'tone',f:60,f1:30,a:.004,d:.3,dur:1},{k:'noise',c:'brown',flt:'lp',ff:300,a:.01,d:.45,dur:1.4},{k:'crack',n:30,dur:.6,g:.3,flt:'lp',ff:1500}]})
sndR('whirl',{vol:.44,min:.4,prio:3,var:1,layers:[{k:'noise',c:'pink',flt:'bp',ff:300,ff1:1800,q:1.5,a:.15,d:.4,dur:1.3},{k:'tone',f:70,f1:40,a:.01,d:.3,dur:.9,g:.4}]})
sndR('fissure',{vol:.42,min:.3,prio:2,var:2,layers:[{k:'crack',n:35,dur:.3,g:.9,flt:'lp',ff:2500},{k:'noise',c:'brown',flt:'lp',ff:250,a:.01,d:.35,dur:1,g:.8}]})
sndR('missile',{vol:.22,min:.09,prio:1,poly:3,pitch:.1,var:3,layers:[{k:'noise',flt:'bp',ff:1800,ff1:3200,q:3,a:.01,d:.05,dur:.18}]})
sndR('evwarn',{vol:.45,min:1,prio:3,var:1,layers:[...[0,.18,.5,.68].map(t=>({k:'tone',f:75,f1:45,t,a:.002,d:.09,dur:.3,g:.9})),{k:'tone',f:110,t:.4,a:.2,d:.5,dur:1.2,w:'saw',g:.25,flt:'lp',ff:700}]})
sndR('evbegin',{vol:.45,min:1,prio:3,var:1,layers:[{k:'bell',f:131,d:1.1,dur:2,parts:sndGongParts},{k:'tone',f:65,f1:40,a:.002,d:.15,dur:.4,g:.7}]})
sndR('bossin',{vol:.55,min:2,prio:3,var:1,len:3,layers:[...[0,.25,.5,.62,.74].map(t=>({k:'tone',f:62,f1:40,t,a:.002,d:.12,dur:.4,g:.9})),{k:'bell',f:82,t:.9,d:1.6,dur:2.1,g:1,parts:sndGongParts},{k:'noise',c:'pink',flt:'lp',ff:2500,ff1:400,t:.9,a:.005,d:.5,dur:1.5,g:.4}]})
sndR('bossdown',{vol:.55,min:2,prio:3,var:1,len:3,layers:[{k:'bell',f:98,d:1.6,dur:3,parts:sndGongParts},{k:'noise',c:'pink',flt:'lp',ff:4000,ff1:500,a:.005,d:.6,dur:2,g:.4},{k:'jingle',f:2400,t:.1,n:14,dur:1.2,g:.3}]})
sndR('cast_volley',{vol:.4,min:.8,prio:3,var:1,layers:[{k:'noise',c:'brown',flt:'bp',ff:250,ff1:700,q:5,a:.7,d:.2,dur:.9},{k:'tone',f:120,f1:200,a:.7,d:.2,dur:.9,w:'saw',g:.25,flt:'lp',ff:600}]})
sndR('cast_quake',{vol:.42,min:.8,prio:3,var:1,layers:[{k:'noise',c:'brown',flt:'lp',ff:120,ff1:500,a:1,d:.2,dur:1.2},{k:'tone',f:40,f1:70,a:1,d:.2,dur:1.2,g:.5}]})
sndR('cast_blink',{vol:.36,min:.8,prio:3,var:1,layers:[{k:'tone',f:600,f1:2400,a:.8,d:.1,dur:.9,g:.4,vib:[7,.03]},{k:'noise',flt:'bp',ff:2000,ff1:6000,q:2,a:.8,d:.1,dur:.9,g:.4}]})
sndR('cast_whirl',{vol:.4,min:.8,prio:3,var:1,layers:[{k:'noise',c:'pink',flt:'bp',ff:200,ff1:1200,q:2,a:1,d:.15,dur:1.2},{k:'tone',f:150,f1:400,a:1,d:.2,dur:1.2,g:.25,vib:[6,.1]}]})
sndR('cast_cross',{vol:.4,min:.8,prio:3,var:1,layers:[{k:'bell',f:233,d:1.2,dur:1.3,g:.5,parts:sndGongParts},{k:'tone',f:466,f1:932,a:1,d:.15,dur:1.2,g:.3,vib:[14,.02]}]})
sndR('cast_cavalry',{vol:.44,min:.8,prio:3,var:1,len:1.6,layers:[{k:'tone',f:98,f1:110,a:.15,d:.8,dur:1.2,w:'saw',g:.5,flt:'lp',ff:900},...[0,.3,.6,.8,1,1.15,1.3].map(t=>({k:'tone',f:70,f1:45,t,a:.002,d:.07,dur:.2,g:.7}))]})
sndR('hit_volley',{vol:.36,min:.5,prio:3,var:1,layers:[{k:'pluck',f:110,d:.4,dur:.5,bright:.9},{k:'noise',flt:'bp',ff:1500,ff1:3000,q:2,t:.02,a:.02,d:.08,dur:.3,g:.5}]})
sndR('hit_blink',{vol:.4,min:.5,prio:3,var:1,layers:[{k:'noise',flt:'hp',ff:3000,a:.001,d:.03,dur:.15},{k:'tone',f:2400,f1:600,a:.002,d:.12,dur:.4,g:.5}]})
sndR('hit_cross',{vol:.46,min:.5,prio:3,var:1,layers:[{k:'crack',n:30,dur:.1,g:.9,skew:2},{k:'bell',f:233,d:.8,dur:1.4,g:.6,parts:sndGongParts},{k:'noise',c:'brown',flt:'lp',ff:300,a:.005,d:.3,dur:.9,g:.6}]})
sndR('hit_cavalry',{vol:.46,min:.5,prio:3,var:1,layers:[{k:'noise',c:'brown',flt:'lp',ff:250,a:.05,d:.5,dur:1.5},...[0,.09,.2,.28,.4,.5,.6].map(t=>({k:'tone',f:80,f1:50,t,a:.002,d:.04,dur:.12,g:.6}))]})
sndR('gust',{vol:.36,min:3,prio:2,var:1,len:3,layers:[{k:'noise',c:'pink',flt:'bp',ff:300,ff1:900,q:2.5,a:1,d:1,dur:3},{k:'tone',f:700,f1:950,a:1.2,d:.8,dur:2.6,g:.08,vib:[.7,.05]}]})

// Interface.
sndR('ui_click',{bus:'ui',vol:.24,min:.03,var:2,prio:2,layers:[{k:'tone',f:1800,a:.001,d:.008,dur:.04},{k:'tone',f:900,a:.001,d:.015,dur:.06,g:.6}]})
sndR('ui_page',{bus:'ui',vol:.2,min:.05,var:2,prio:2,layers:[{k:'noise',c:'pink',flt:'bp',ff:1500,ff1:3500,q:1,a:.03,d:.04,dur:.15}]})
sndR('ui_open',{bus:'ui',vol:.24,min:.05,var:1,prio:2,layers:[{k:'noise',c:'pink',flt:'bp',ff:800,ff1:2500,q:1.4,a:.05,d:.05,dur:.18},{k:'pluck',f:sndHz(12),t:.05,d:.4,dur:.5,g:.5}]})
sndR('ui_close',{bus:'ui',vol:.22,min:.05,var:1,prio:2,layers:[{k:'noise',c:'pink',flt:'bp',ff:2500,ff1:800,q:1.4,a:.03,d:.05,dur:.18},{k:'pluck',f:sndHz(7),t:.03,d:.35,dur:.45,g:.5}]})
sndR('ui_buy',{bus:'ui',vol:.3,min:.08,var:2,prio:2,layers:[{k:'jingle',f:2200,n:6,dur:.25,g:.7},{k:'bell',f:sndHz(24),t:.05,d:.15,dur:.5,g:.4}]})
sndR('ui_upgrade',{bus:'ui',vol:.32,min:.08,var:1,prio:2,layers:[{k:'pluck',f:sndHz(7),d:.6,dur:.7,g:.6},{k:'pluck',f:sndHz(12),t:.07,d:.6,dur:.7,g:.6},{k:'bell',f:sndHz(24),t:.14,d:.3,dur:.6,g:.35}]})
sndR('ui_equip',{bus:'ui',vol:.3,min:.08,var:2,prio:2,layers:[{k:'bell',f:820,d:.08,dur:.3,parts:sndRingParts},{k:'tone',f:140,a:.001,d:.03,dur:.1,g:.6,w:'tri'}]})
sndR('ui_error',{bus:'ui',vol:.26,min:.15,var:1,prio:2,layers:[{k:'tone',f:196,a:.002,d:.05,dur:.12,w:'tri'},{k:'tone',f:165,t:.1,a:.002,d:.06,dur:.15,w:'tri'}]})
sndR('ui_star',{bus:'ui',vol:.36,min:.2,var:1,prio:3,layers:[0,4,7,12,16].map((s,i)=>({k:'bell',f:sndHz(s+12),t:i*.07,d:.4,dur:1,g:.5}))})
sndR('ui_claim',{bus:'ui',vol:.32,min:.1,var:1,prio:2,layers:[{k:'jingle',f:2400,n:5,dur:.2,g:.5},{k:'pluck',f:sndHz(12),t:.05,d:.6,dur:.7,g:.6},{k:'bell',f:sndHz(19),t:.12,d:.35,dur:.6,g:.4}]})
sndR('rankup',{bus:'ui',vol:.5,min:1,var:1,prio:3,len:2.6,layers:[{k:'bell',f:110,d:1.4,dur:2.6,parts:sndGongParts},...[0,2,4,7,9,12].map((s,i)=>({k:'pluck',f:sndHz(s+5),t:.3+i*.08,d:1.2,dur:1.6,g:.5})),{k:'bell',f:sndHz(29),t:.8,d:.8,dur:1.6,g:.4}]})
sndR('runstart',{bus:'ui',vol:.42,min:1,var:1,prio:3,layers:[{k:'tone',f:70,f1:42,a:.002,d:.15,dur:.5},{k:'bell',f:147,t:.12,d:1,dur:1.6,g:.6,parts:sndGongParts},{k:'noise',c:'pink',flt:'bp',ff:600,ff1:3000,q:1.2,t:.1,a:.2,d:.2,dur:.7,g:.3}]})
sndR('victory',{bus:'ui',vol:.5,min:2,var:1,prio:3,len:3,layers:[{k:'bell',f:147,d:1.5,dur:3,g:.7,parts:sndGongParts},...[0,4,7,12,16,19,24].map((s,i)=>({k:'pluck',f:sndHz(s),t:.2+i*.1,d:1.6,dur:2,g:.45})),{k:'bell',f:sndHz(24),t:.9,d:1.2,dur:2,g:.4},{k:'bell',f:sndHz(28),t:.9,d:1.2,dur:2,g:.3}]})
sndR('defeat',{bus:'ui',vol:.45,min:2,var:1,prio:3,len:3,layers:[...[12,9,7,4,0,-3].map((s,i)=>({k:'pluck',f:sndHz(s),t:i*.18,d:1.4,dur:1.8,g:.45,bright:.3})),{k:'bell',f:73,t:1.1,d:1.4,dur:1.9,g:.7,parts:sndGongParts}]})
sndR('tally',{bus:'ui',vol:.16,min:.04,pitch:0,var:1,prio:2,layers:[{k:'bell',f:1568,d:.04,dur:.15,parts:sndRingParts},{k:'tone',f:700,a:.001,d:.01,dur:.03,g:.4}]})

// Ambience: one looping bed per trial (8 s, seamless) plus sparse details.
function sndBed(sr,rnd,len,o){
 const xf=Math.round(sr*.5),n=len+xf,a=new Float32Array(n),L=len/sr
 let b0=0,b1=0,b2=0,br=0
 for(let i=0;i<n;i++){const w=rnd()*2-1;b0=.99765*b0+w*.099;b1=.963*b1+w*.2965;b2=.57*b2+w*1.0527;br=(br+.02*w)/1.02
  a[i]=o.brown?br*3.5:(b0+b1+b2+w*.1848)*.25}
 // Slow swells with whole cycles per loop, so the loop stays seamless.
 const env=new Float32Array(len).fill(1)
 for(const sw of o.swell){const w=6.2832*sw[0]/L/sr;for(let i=0;i<len;i++)env[i]+=sw[1]*Math.sin(w*i+sw[2])}
 for(let i=0;i<n;i++)a[i]*=Math.max(.05,env[i%len])
 if(o.lp)sndBiquad(a,0,n,'lp',o.lp,o.lp,.7)
 if(o.bp)sndBiquad(a,0,n,'bp',o.bp,o.bp,o.q||.8)
 if(o.hp)sndBiquad(a,0,n,'hp',o.hp,o.hp,.7)
 const out=a.slice(0,len)
 for(let i=0;i<xf;i++){const k=i/xf;out[i]=a[i]*k+a[len+i]*(1-k)}
 return out
}
const sndAmbs=[
 {bed:{bp:520,q:.6,hp:150,swell:[[1,.35,0],[3,.2,1],[5,.12,2]]},vol:.28,every:[1.5,4],det:['a_knock','a_leaves']},
 {bed:{brown:true,lp:380,swell:[[1,.25,0],[2,.15,1]]},vol:.32,every:[.4,1.6],det:['a_ember','a_ember','a_pop']},
 {bed:{lp:900,hp:200,swell:[[1,.15,0],[2,.1,2]]},vol:.12,every:[.6,2.2],det:['a_cricket','a_cricket','a_owl']},
 {bed:{lp:700,hp:90,swell:[[2,.35,0],[3,.25,1],[7,.1,3]]},vol:.3,every:[.8,2.5],det:['a_drip','a_reed','a_drip']},
 {bed:{bp:850,q:.5,swell:[[1,.45,0],[2,.3,2],[5,.15,1]]},vol:.3,every:[2,5],det:['a_whistle','a_ice']},
 {bed:{bp:320,q:.7,swell:[[1,.5,0],[3,.25,1.5]]},vol:.3,every:[2,5],det:['a_sand','a_whistle']}
]
sndAmbs.forEach((a,i)=>sndR('amb'+i,{bus:'amb',vol:a.vol,loop:true,var:1,len:8,peak:.6,render:(sr,rnd,v,len)=>sndBed(sr,rnd,len,a.bed)}))
sndR('a_knock',{bus:'amb',vol:.22,min:.3,var:3,pitch:.1,prio:0,layers:[{k:'tone',f:520,a:.001,d:.03,dur:.12},{k:'tone',f:1340,a:.001,d:.012,dur:.06,g:.4},{k:'tone',f:700,t:.11,a:.001,d:.025,dur:.1,g:.6}]})
sndR('a_leaves',{bus:'amb',vol:.16,min:.3,var:3,prio:0,layers:[{k:'crack',n:30,dur:.9,g:.8,flt:'bp',ff:3500,q:.6,skew:.8}]})
sndR('a_ember',{bus:'amb',vol:.16,min:.1,var:4,pitch:.2,prio:0,layers:[{k:'crack',n:4,dur:.15,g:1,flt:'hp',ff:1200}]})
sndR('a_pop',{bus:'amb',vol:.2,min:.4,var:3,prio:0,layers:[{k:'noise',flt:'bp',ff:1800,q:1.5,a:.001,d:.015,dur:.08},{k:'tone',f:220,f1:120,a:.001,d:.02,dur:.06,g:.5}]})
sndR('a_cricket',{bus:'amb',vol:.08,min:.2,var:3,pitch:.06,prio:0,layers:[0,.05,.1,.15,.3,.35,.4,.45].map(t=>({k:'tone',f:4300,t,a:.004,d:.012,dur:.035,g:.8}))})
sndR('a_owl',{bus:'amb',vol:.1,min:4,var:1,prio:0,layers:[{k:'tone',f:420,f1:380,a:.05,d:.15,dur:.4,g:.7},{k:'tone',f:400,f1:360,t:.55,a:.06,d:.25,dur:.7,g:.8}]})
sndR('a_drip',{bus:'amb',vol:.14,min:.2,var:4,pitch:.15,prio:0,layers:[{k:'tone',f:700,f1:1600,gl:.03,a:.001,d:.025,dur:.08}]})
sndR('a_reed',{bus:'amb',vol:.14,min:.5,var:3,prio:0,layers:[{k:'noise',c:'pink',flt:'bp',ff:1200,ff1:2400,q:1.2,a:.4,d:.4,dur:1.4}]})
sndR('a_whistle',{bus:'amb',vol:.08,min:1.5,var:3,pitch:.1,prio:0,layers:[{k:'tone',f:900,f1:1250,a:.7,d:.6,dur:2,vib:[.8,.04]},{k:'noise',c:'pink',flt:'bp',ff:1000,q:3,a:.7,d:.6,dur:2,g:.6}]})
sndR('a_ice',{bus:'amb',vol:.1,min:1,var:3,prio:0,layers:[{k:'jingle',f:3400,n:4,dur:.4,g:.7}]})
sndR('a_sand',{bus:'amb',vol:.14,min:1,var:3,prio:0,layers:[{k:'noise',flt:'hp',ff:3000,a:.5,d:.4,dur:1.6},{k:'crack',n:30,dur:1.4,g:.3,flt:'hp',ff:4000}]})

let sndAmbSrc=null,sndAmbGain=null,sndAmbIdx=-1,sndAmbNext=0
function sndAmbStart(i){
 if(!sndAC)return
 sndAmbStop()
 const d=sndDefs['amb'+i];if(!d)return
 const bufs=sndBuffers(d);if(!bufs||!bufs.length)return
 const t=sndAC.currentTime,src=sndAC.createBufferSource(),g=sndAC.createGain()
 src.buffer=bufs[0];src.loop=true;src.connect(g);g.connect(sndN.amb)
 g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(d.vol,t+2.5)
 src.start(t,Math.random()*7)
 sndAmbSrc=src;sndAmbGain=g;sndAmbIdx=i;sndAmbNext=t+2
}
function sndAmbStop(){
 if(!sndAmbSrc)return
 const t=sndAC.currentTime
 try{sndAmbGain.gain.cancelScheduledValues(t);sndAmbGain.gain.setTargetAtTime(0,t,.5);sndAmbSrc.stop(t+2.5)}catch(e){}
 sndAmbSrc=null;sndAmbGain=null;sndAmbIdx=-1
}
// Ambience for a trial could also be prepared ahead of time (rendering a bed takes a few ms).
function sndAmbDetails(t){
 if(sndAmbIdx<0||t<sndAmbNext||sndPhase()!=='run')return
 const a=sndAmbs[sndAmbIdx]
 sndAmbNext=t+a.every[0]+Math.random()*(a.every[1]-a.every[0])
 const d=sndDefs[a.det[(Math.random()*a.det.length)|0]]
 if(d)sndVoice(d,d.vol*(.6+Math.random()*.5),(Math.random()*2-1)*.8,1+(Math.random()-.5)*2*d.pitch,-1,t)
}

// ---------------------------------------------------------------- hearing the game
const sndClassOf={guqin:'w_gq2',sword:'w_sword',fan:'w_fan',staff:'w_staff',daggers:'w_daggers',brush:'w_brush',ringdao:'w_ringdao',
 spirit:'w_spirit',ribbon:'w_ribbon',quake:'w_quake',shade:'w_shade',bell:'w_bell',knives:'w_knives',palm:'w_palm',
 gourd:'w_gourd',spear:'w_spear',talisman:'w_talisman',hammer:'w_hammer',tribulation:'u_tribulation',
 wildfire:'u_wildfire',halberd:'u_halberd',tempest:'u_tempest',myriad:'u_myriad',vermilion:'u_vermilion',
 pillar:'u_pillar',eclipse:'u_eclipse'}
const sndWeapCache={}
// Which sound a weapon or union plays: its own tuning, else its def's sound:'<class>' (or snd:'<class>'), else a blade.
function sndWeapon(id){
 let n=sndWeapCache[id]
 if(n)return n
 n=sndClassOf[id]
 if(!n){
  let def=null
  try{def=(typeof arts==='object'&&arts[id])||(typeof fusions==='object'&&fusions.find(f=>f.id===id))||null}catch(e){}
  let c=def?(typeof def.sound==='string'?def.sound:typeof def.snd==='string'?def.snd:''):''
  if(!c&&typeof artSnd==='function'){try{c=artSnd(id)||''}catch(e){}}
  n=sndDefs['w_'+c]?'w_'+c:sndDefs[c]?c:'w_blade'
 }
 return sndWeapCache[id]=n
}
const sndGq=['w_gq0','w_gq1','w_gq2','w_gq3','w_gq4','w_gq5','w_gq6']
let sndGqStep=2
const sndG={kills:0,killX:0,eliteDie:0,qiStreak:0,qiT:-9,healSum:0,lowBeats:0,lowNext:0,gust:false,castAt:-1,
 cast:'',rank:-1,tallyAt:-1,inRun:false}
const sndStormLook={fire:'fire',spout:'spout',ice:'ice',arrows:'arrows'}
const sndUiNames={click:'ui_click',open:'ui_open',close:'ui_close',page:'ui_page',buy:'ui_buy',equip:'ui_equip',
 upgrade:'ui_upgrade',error:'ui_error',star:'ui_star',claim:'ui_claim'}
const sndPickNames={jade:'jade',shard:'shard',page:'page',stone:'pick',bun:'pick',talisman:'pick',vortex:'vortex'}

// Per-frame game watching: merged kills, low health, the desert gust, boss special impacts, the results tally.
function sndGame(t){
 const G=sndG
 if(G.kills){sndQ(G.kills>=6?'killmany':'kill',G.killX,G.kills>=6?Math.min(1.4,.8+G.kills*.03):1);G.kills=0}
 sndAmbDetails(t)
 if(G.tallyAt>0&&t>=G.tallyAt){G.tallyAt=-1;for(let i=0;i<10;i++)sndPlay('tally',{delay:i*.085,rate:1+i*.06,pan:0})}
 if(sndPhase()!=='run'||!run||!p)return
 // Low health: three heartbeats when it gets low, then one every 9 s while it stays low.
 const low=p.max>0&&p.hp>0&&p.hp/p.max<.25
 if(!low){if(p.hp/p.max>.4)G.lowBeats=0}
 else if(t>=G.lowNext){
  if(G.lowBeats<3){G.lowBeats++;G.lowNext=t+1.1;sndQ('lowhp',NaN,1)}
  else{G.lowNext=t+9;sndQ('lowhp',NaN,.7)}
 }
 const g=!!run.gust
 if(g&&!G.gust)sndQ('gust',NaN,1)
 G.gust=g
 if(G.castAt>=0&&typeof time==='number'&&time>=G.castAt){G.castAt=-1;if(sndDefs['hit_'+G.cast])sndQ('hit_'+G.cast,boss?boss.x:NaN,1)}
}
function sndListen(){
 if(typeof gameOn!=='function')return
 const on=(ev,fn)=>gameOn(ev,(a,b,c,d)=>{const t0=performance.now();try{fn(a,b,c,d)}finally{sndStats.listenMs+=performance.now()-t0}})
 on('fire',id=>{
  if(id==='guqin'){sndGqStep=sndClamp(sndGqStep+((Math.random()*5)|0)-2,0,6);sndQ(sndGq[sndGqStep],NaN,1);return}
  sndQ(sndWeapon(id),NaN,1)
 })
 on('hit',(e,dmg,crit)=>{if(crit)sndQ('crit',e.x,1);else sndQ('hit',e.x,1)})
 on('kill',(e)=>{
  if(e.boss)return
  if(e.elite){sndQ('elitedie',e.x,1);return}
  sndG.kills++;sndG.killX=e.x
 })
 on('elite',e=>sndQ('elite',e.x,1))
 on('boss',b=>{sndQ('bossin',NaN,1);sndDuck('music',.35,2.5,1.5);sndDuck('amb',.4,3,2)})
 on('bossdown',()=>{sndQ('bossdown',NaN,1);sndDuck('music',.3,2.5,2)})
 on('hurt',()=>sndQ('hurt',NaN,1))
 on('ward',()=>sndQ('ward',NaN,1))
 on('revive',()=>{sndQ('revive',NaN,1);sndDuck('music',.4,1.5,1)})
 on('heal',n=>{sndG.healSum+=n||0;if(sndG.healSum>=8){sndG.healSum=0;sndQ('heal',NaN,1)}})
 on('dash',()=>sndQ('dash',NaN,1))
 on('levelup',()=>{if(sndPhase()!=='lobby')sndQ('levelup',NaN,1)})
 on('picked',()=>sndQ('card',NaN,1))
 on('reroll',()=>sndQ('reroll',NaN,1))
 on('banish',()=>sndQ('banish',NaN,1))
 on('awaken',()=>{sndQ('awaken',NaN,1);sndDuck('music',.5,1.5,1)})
 on('union',()=>{sndQ('union',NaN,1);sndDuck('music',.35,2.2,1.5)})
 on('pickup',(kind,o)=>{
  if(kind==='qi'){
   const t=sndNow()
   sndG.qiStreak=t-sndG.qiT<.6?Math.min(sndG.qiStreak+1,20):0;sndG.qiT=t
   sndQ('qi',o?o.x:NaN,1,Math.pow(2,sndPenta[Math.min(sndG.qiStreak>>1,7)]/12))
   return
  }
  if(kind==='gear'){const r=sndClamp((o&&o.item&&o.item.rarity)|0,0,4);sndQ('gear'+r,o?o.x:NaN,1);return}
  const n=sndPickNames[kind];if(n)sndQ(n,o?o.x:NaN,1)
 })
 on('chest',()=>sndQ('chest',NaN,1))
 on('storm',()=>{const l=sndStormLook[runMod?.storm?.look]||'fire';sndQ('warn_'+l,NaN,1)})
 on('hazard',(type,h)=>{
  if(type==='storm'){sndQ('burst_'+(sndStormLook[h&&h.look]||'fire'),h?h.x:NaN,1);return}
  if(type==='stormCatch'){sndQ('ward',h?h.x:NaN,.85);return}
  if(type==='quake'||type==='whirl'||type==='fissure'){sndQ(type,h?h.x:NaN,1);return}
  if(type==='missile')sndQ('missile',h?h.x:NaN,1)
 })
 on('cast',b=>{
  const a=b&&b.special&&b.special.attack
  if(sndDefs['cast_'+a])sndQ('cast_'+a,b.x,1)
  sndG.cast=a||'';sndG.castAt=(typeof time==='number'?time:0)+(b&&b.wind||0)
 })
 on('event',(ph)=>{if(ph==='warn')sndQ('evwarn',NaN,1);else if(ph==='begin')sndQ('evbegin',NaN,1)})
 on('ui',kind=>{const n=sndUiNames[kind];if(n)sndQ(n,NaN,1)})
 on('pause',()=>sndQ('ui_open',NaN,1))
 on('resume',from=>{if(from==='paused')sndQ('ui_close',NaN,1)})
 on('prestart',()=>{try{sndG.rank=typeof rankIndex==='function'?rankIndex():-1}catch(e){sndG.rank=-1}})
 on('start',()=>{
  sndG.inRun=true;sndG.lowBeats=0;sndG.gust=false;sndG.castAt=-1;sndG.kills=0;sndG.healSum=0
  sndQ('runstart',NaN,1)
  sndAmbStart(sndClamp(typeof stage==='number'?stage:0,0,sndAmbs.length-1))
 })
 on('end',r=>{
  sndG.inRun=false;sndAmbStop()
  if(!sndAC)return
  sndQ(r&&r.won?'victory':'defeat',NaN,1);sndDuck('music',.3,3,2)
  sndG.tallyAt=sndAC.currentTime+1.6
  let rk=-1;try{rk=typeof rankIndex==='function'?rankIndex():-1}catch(e){}
  if(sndG.rank>=0&&rk>sndG.rank)sndPlay('rankup',{delay:2.8,pan:0})
 })
 on('lobby',()=>{if(sndAmbSrc)sndAmbStop()})
}
sndListen()

// ---------------------------------------------------------------- settings rows (pause menu and lobby settings)
function sndSetVol(k,v){sndSet[k]=sndClamp(+v||0,0,1);sndSave();sndApply()}
function sndMute(m){sndSet.mute=!!m;sndSave();sndApply()}
if(typeof hudExt==='object'&&hudExt.settings){
 hudExt.settings.push(
  {id:'sndOn',group:'Sound',label:'Sound',kind:'toggle',get:()=>!sndSet.mute,set:on=>sndMute(!on)},
  {id:'sndMaster',group:'Sound',label:'Master volume',kind:'slider',min:0,max:1,step:.05,get:()=>sndSet.master,set:v=>sndSetVol('master',v)},
  {id:'sndMusic',group:'Sound',label:'Music',kind:'slider',min:0,max:1,step:.05,get:()=>sndSet.music,set:v=>sndSetVol('music',v)},
  {id:'sndFx',group:'Sound',label:'Effects',kind:'slider',min:0,max:1,step:.05,get:()=>sndSet.effects,set:v=>{sndSetVol('effects',v);sndPlay('ui_click')}})
}
