// music.js - streamed ACE scores with generative transitions and fallback music (prefix mus). Original, synthesised in code, traditional Chinese idiom.
// Instruments are rendered per pitch into small mono buffers (lazily, cached), phrases are composed from seeded motifs
// in pentatonic modes and scheduled ahead on the audio clock. Plays into sndBus('music') of sound.js.
// Works without sound.js / WebAudio (no-op) and loads in node for the offline tests (no DOM needed at load time).

const musSR=22050
const musModes={gong:[0,2,4,7,9],shang:[0,2,5,7,10],jue:[0,3,5,8,10],zhi:[0,2,5,7,9],yu:[0,3,5,7,10]}
// Instruments. g: gain, len: buffer seconds, sus: sustained (released by an envelope at the note's end), lo/hi: range
const musIns={
 qin:  {i:0,kind:'ks',len:2.4,dec:2.6,c:.5, br:.35,body:[[110,1.4,.55],[235,2,.4],[520,2.5,.22]],lp:2600,g:.95,lo:38,hi:74},
 zheng:{i:1,kind:'ks',len:1.6,dec:1.5,c:.38,br:.7, body:[[190,2,.3],[430,2.5,.3],[1150,3,.2]],lp:6000,g:.75,lo:43,hi:88},
 pipa: {i:2,kind:'pipa',len:1.8,dec:.55,c:.28,br:.9,body:[[300,2,.3],[900,3,.25]],lp:7000,g:.62,lo:50,hi:86,sus:1},
 dizi: {i:3,kind:'wind',len:2.2,g:.5,harm:[1,.55,.42,.24,.15,.09,.05,.03],breath:.06,buzz:.3,vib:[5.6,.2],at:.04,lo:67,hi:93,sus:1},
 xiao: {i:4,kind:'wind',len:2.3,g:.62,harm:[1,.22,.1,.05,.02],breath:.14,buzz:0,vib:[4.8,.14],at:.09,lo:55,hi:81,sus:1},
 erhu: {i:5,kind:'bow',len:2.2,g:.46,vib:[6,.38],lo:55,hi:86,sus:1},
 bell: {i:6,kind:'bell',len:1.7,g:.34,lo:72,hi:100},
 fdrum:{i:7,kind:'fdrum',len:.5,g:.5},
 bdrum:{i:8,kind:'bdrum',len:.9,g:.62},
 wood: {i:9,kind:'wood',len:.22,g:.36},
 gong: {i:10,kind:'gong',len:3.6,g:.45}
}
const musInsList=Object.keys(musIns)
const musPitched={qin:1,zheng:1,pipa:1,dizi:1,xiao:1,erhu:1,bell:1}

// ---------------------------------------------------------------- small DSP helpers
function musRng(seed){let a=seed>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
function musHash(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return h>>>0}
// RBJ biquad run over src; adds g*filtered into dst (dst may be src only when g replaces: use musFiltIn)
function musBq(type,f,q){
 const w=2*Math.PI*Math.min(f,musSR*.45)/musSR,cs=Math.cos(w),al=Math.sin(w)/(2*q)
 let b0,b1,b2;const a0=1+al,a1=-2*cs,a2=1-al
 if(type==='bp'){b0=al;b1=0;b2=-al}else if(type==='lp'){b0=(1-cs)/2;b1=1-cs;b2=b0}else{b0=(1+cs)/2;b1=-(1+cs);b2=b0}
 return [b0/a0,b1/a0,b2/a0,a1/a0,a2/a0]
}
function musFilt(src,dst,c,g,replace){
 let x1=0,x2=0,y1=0,y2=0
 for(let i=0;i<src.length;i++){const x=src[i];let y=c[0]*x+c[1]*x1+c[2]*x2-c[3]*y1-c[4]*y2;if(y<1e-18&&y>-1e-18)y=0;x2=x1;x1=x;y2=y1;y1=y;if(replace)dst[i]=y*g;else dst[i]+=y*g}
}
const musTabs={}
function musTab(key,harm){
 if(musTabs[key])return musTabs[key]
 const N=2048,t=new Float32Array(N+1)
 for(let i=0;i<N;i++){let s=0;for(let k=0;k<harm.length;k++)s+=harm[k]*Math.sin(2*Math.PI*(k+1)*i/N);t[i]=s}
 let pk=0;for(let i=0;i<N;i++)pk=Math.max(pk,Math.abs(t[i]));for(let i=0;i<N;i++)t[i]/=pk;t[N]=t[0]
 return musTabs[key]=t
}
const musHz=m=>440*Math.pow(2,(m-69)/12)
// Karplus-Strong string with optional slide (gl=[fromSemis,start,time]) and vibrato (vb=[rate,depth,start]).
function musKS(o,f,d,rnd,gl,vb){
 const sr=musSR,n=o.length,M=4095,ring=new Float32Array(4096)
 const P0=sr/f,c=d.c,g=Math.pow(10,-3/(f*d.dec))
 let ex=Math.ceil(P0*(gl?Math.pow(2,-gl[0]/12):1)),lp=0,prev=0,w=0,P=P0
 const br=d.br
 for(let i=0;i<n;i++){
  if((gl||vb)&&!(i&15)){
   const t=i/sr;let s=0
   if(gl){const [s0,ts,tg]=gl;if(t<ts)s=s0;else if(t<ts+tg){const u=(t-ts)/tg;s=s0*(1-u*u*(3-2*u))}}
   if(vb&&t>vb[2])s+=vb[1]*Math.min(1,(t-vb[2])/.4)*Math.sin(2*Math.PI*vb[0]*(t-vb[2]))
   P=P0*Math.pow(2,-s/12)
  }
  let x=0
  if(i<ex){x=rnd()*2-1;lp+=br*(x-lp);x=lp}
  const rp=w-(P-c),i0=Math.floor(rp),fr=rp-i0,a=ring[i0&M],s=a+(ring[(i0+1)&M]-a)*fr
  let y=x+g*((1-c)*s+c*prev);if(y<1e-18&&y>-1e-18)y=0;prev=s
  ring[w&M]=y;w++;o[i]=y
 }
}
function musBody(o,d){
 const t=new Float32Array(o.length)
 for(let i=0;i<o.length;i++)t[i]=o[i]*.6
 for(const [f,q,g] of d.body)musFilt(o,t,musBq('bp',f,q),g*2)
 musFilt(t,o,musBq('lp',d.lp,.7),1,true)
}
// Sum of fixed sinusoid partials with exponential decay (recursive oscillators: cheap).
function musPartials(o,parts,at,t0){
 const sr=musSR
 for(const [f,a,dec] of parts){
  if(f>=sr*.45)continue
  const w=2*Math.PI*f/sr,k=2*Math.cos(w),dk=Math.exp(-1/(dec*sr))
  let s1=0,s2=-Math.sin(w),amp=a
  const na=at?Math.min(o.length,Math.ceil(at*sr)):0
  for(let i=0;i<na;i++){const s=k*s1-s2;s2=s1;s1=s;amp*=dk;o[i]+=s*amp*i/na}
  for(let i=na;i<o.length;i++){const s=k*s1-s2;s2=s1;s1=s;amp*=dk;o[i]+=s*amp;if(amp<1e-5)break}
 }
}

// ---------------------------------------------------------------- one buffer per (instrument, pitch, variant)
// Variants. ks: 0 plain, 1 slide up from a whole tone below, 2 vibrato (rou), 3 harmonic (fanyin).
// pipa: 0 single pluck, 1 tremolo. bow: v-5 = portamento start in semitones (-4..4). drums: 0/1 strokes.
function musRender(ins,m,v){
 const d=musIns[ins],sr=musSR,n=Math.floor(d.len*sr),o=new Float32Array(n),rnd=musRng(m*131+v*7+d.i*1009+17)
 const f=musHz(m)
 if(d.kind==='ks'){
  if(v===3){musPartials(o,[[f,1,.9],[f*2,.25,.35],[f*3,.08,.2]],.004)}
  else{musKS(o,f,d,rnd,v===1?[-2,.06,.16]:null,v===2?[4.8,.22,.35]:null);musBody(o,d)}
 }else if(d.kind==='pipa'){
  const pl=new Float32Array(Math.floor(.5*sr));musKS(pl,f,d,rnd);musBody(pl,d)
  if(v===0){o.set(pl.subarray(0,Math.min(pl.length,n)))}
  else{
   let t=0
   while(t<d.len-.1){
    const at=Math.floor(t*sr),a=.65+.35*rnd()
    for(let i=0;i<pl.length&&at+i<n;i++)o[at+i]+=pl[i]*a*(i<pl.length-400?1:(pl.length-i)/400)
    t+=1/(12.5+2*rnd())
   }
  }
 }else if(d.kind==='wind'||d.kind==='bow'){
  const bow=d.kind==='bow',tab=bow?musTab('saw',[1,.5,.33,.25,.2,.17,.14,.12,.11,.1]):musTab(ins,d.harm)
  const vr=d.vib[0],vd=d.vib[1],gl=bow?v-5:0,at=bow?.08:d.at
  let ph=0,wob=0
  const nz=new Float32Array(n)
  for(let i=0;i<n;i++)nz[i]=rnd()*2-1
  const nb=new Float32Array(n);musFilt(nz,nb,musBq('bp',bow?2500:f*2.1,bow?.8:1.3),1,true)
  let inc=0,env=0,br=0,bz=d.buzz||0
  for(let i=0;i<n;i++){
   if(!(i&15)){ // control rate: pitch, vibrato, envelope, breath
    const t=i/sr
    let s=bow?(t<.16&&gl?gl*(1-(t/.16)*(t/.16)*(3-2*t/.16)):0):-.35*Math.max(0,1-t/.07)
    const grow=Math.min(1,Math.max(0,(t-.28)/.8))
    s+=vd*grow*(1+.25*Math.sin(.9*t))*Math.sin(2*Math.PI*vr*t+.4*Math.sin(1.3*t))
    inc=f*(1+s*.05776)/sr
    wob+=(rnd()-.5)*.08;wob*=.98
    env=Math.min(1,t/at)*(.82+.18*Math.min(1,t/.9))*(1+wob)
    br=(bow?.05:d.breath*(1+2.5*Math.exp(-t/.06)))*4
   }
   ph+=inc;if(ph>=1)ph-=1
   const p=ph*2048,i0=p|0
   let x=tab[i0]+(tab[i0+1]-tab[i0])*(p-i0)
   if(bz){const y=2.4*x,y2=y*y;x=x*(1-bz)+bz*Math.max(-1,Math.min(1,y*(27+y2)/(27+9*y2)))}
   o[i]=(x+nb[i]*br)*env
  }
  if(bow){const t=new Float32Array(n);for(let i=0;i<n;i++)t[i]=o[i]*.3
   musFilt(o,t,musBq('bp',720,2.2),1.1);musFilt(o,t,musBq('bp',1550,3),.8);musFilt(o,t,musBq('bp',2700,4),.45)
   musFilt(t,o,musBq('lp',5200,.7),1,true)}
 }else if(d.kind==='bell'){
  musPartials(o,[[f,1,1.1],[f*2.76,.45,.5],[f*5.4,.22,.3],[f*8.93,.1,.18],[f*.5,.12,1.4]],.002)
  for(let i=0;i<300;i++)o[i]+=(rnd()*2-1)*.15*(1-i/300)
 }else if(d.kind==='gong'){
  const b=v?140:92
  musPartials(o,[[b,1,2.2],[b*1.47,.6,1.6],[b*1.98,.5,1.3],[b*2.61,.38,1.1],[b*3.2,.3,.9],[b*3.96,.24,.8],[b*4.7,.18,.7],[b*5.63,.14,.6],[b*6.7,.1,.5],[b*.51,.4,2.6]],.06)
  const nz=new Float32Array(n);for(let i=0;i<4000;i++)nz[i]=(rnd()*2-1)*Math.exp(-i/900)
  musFilt(nz,o,musBq('bp',600,1),.5)
 }else if(d.kind==='fdrum'||d.kind==='bdrum'){
  const big=d.kind==='bdrum',f0=big?(v?120:52):(v?170:88),sw=big?(v?60:55):(v?90:95),dec=big?(v?.12:.45):(v?.08:.2)
  let ph=0
  for(let i=0;i<n;i++){const t=i/sr,fr=f0+sw*Math.exp(-t/.035);ph+=fr/sr;o[i]=Math.sin(2*Math.PI*ph)*Math.exp(-t/dec)}
  const nz=new Float32Array(n);for(let i=0;i<n;i++)nz[i]=(rnd()*2-1)*Math.exp(-i/sr/(big?.06:.03))
  musFilt(nz,o,musBq(big?'lp':'bp',big?(v?1800:500):(v?2200:1300),1),big?.6:(v?.8:.45))
 }else if(d.kind==='wood'){
  musPartials(o,v?[[760,1,.04],[1240,.5,.025]]:[[1150,1,.035],[1830,.45,.02]])
  for(let i=0;i<40;i++)o[i]+=(rnd()*2-1)*.4*(1-i/40)
 }
 let pk=0;for(let i=0;i<n;i++){const a=Math.abs(o[i]);if(a>pk)pk=a}
 const k=pk>0?.9/pk:0,fd=Math.min(n,Math.floor(.03*sr))
 for(let i=0;i<n;i++)o[i]*=k
 for(let i=0;i<fd;i++)o[n-1-i]*=i/fd
 return o
}

// ---------------------------------------------------------------- pieces
// lead/ans: call and response instruments; acc: accompaniment style; perc: base percussion; rh: rhythm family.
const musTrials=[
 {name:'Bamboo Court',mode:'zhi',tonic:55,bpm:80,lead:'dizi',ans:'zheng',acc:'arp',perc:'wood',rh:'flow',orn:.35,rest:.1},
 {name:'Ember Pass',mode:'shang',tonic:52,bpm:96,lead:'pipa',ans:'erhu',acc:'pulse',perc:'drum',rh:'flow',orn:.3,rest:.08},
 {name:'Moon Shrine',mode:'yu',tonic:57,bpm:58,lead:'xiao',ans:'qin',acc:'sparse',perc:'bells',rh:'calm',orn:.4,rest:.15},
 {name:'Reedmist Ferry',mode:'jue',tonic:50,bpm:72,lead:'zheng',ans:'xiao',acc:'arp',perc:'none',rh:'flow',orn:.3,rest:.12},
 {name:'Frostbell Monastery',mode:'gong',tonic:53,bpm:54,lead:'qin',ans:'bell',acc:'drone',perc:'temple',rh:'calm',orn:.25,rest:.15},
 {name:'Jade Gate Frontier',mode:'yu',tonic:48,bpm:84,lead:'erhu',ans:'dizi',acc:'drone',perc:'march',rh:'flow',orn:.4,rest:.1}
]
const musBase={
 lobby:{name:'Hall of Mist',mode:'gong',tonic:50,bpm:64,lead:'qin',ans:'dizi',acc:'arp',perc:'none',rh:'calm',orn:.3,rest:.12},
 bloodmoon:{name:'Crimson Eclipse',mode:'yu',tonic:48,bpm:142,lead:'erhu',ans:'pipa',acc:'ost',perc:'battle',rh:'fast',orn:.3,rest:.04,floorI:.8},
 results:{name:'Still Water',mode:'yu',tonic:45,bpm:52,lead:'qin',ans:'xiao',acc:'sparse',perc:'none',rh:'calm',orn:.3,rest:.25,quiet:1}
}
// Piece by key: lobby, results, bloodmoon, trial:s, master:s, ascent:s, win:s, lose:s
function musPiece(key){
 const [k,a]=key.split(':'),s=((+a||0)%6+6)%6,T=musTrials[s]
 if(musBase[k])return Object.assign({key},musBase[k])
 if(k==='trial')return Object.assign({key},T)
 if(k==='master'){
  const lead=T.lead==='qin'||T.lead==='zheng'||T.lead==='xiao'?'erhu':T.lead
  return Object.assign({},T,{key,name:T.name+' - Master',bpm:Math.max(112,Math.round(T.bpm*1.4)),lead,ans:lead==='pipa'?'erhu':'pipa',acc:'ost',perc:'battle',rh:'fast',orn:.25,rest:.04,floorI:.65})
 }
 if(k==='ascent')return Object.assign({},T,{key,name:T.name+' - Ascent',tonic:T.tonic+2,bpm:Math.round(T.bpm*1.15),lead:T.ans==='bell'?'dizi':T.ans,ans:T.lead,rh:T.rh==='calm'?'flow':T.rh,asc:1})
 if(k==='win'||k==='lose')return Object.assign({},T,{key,once:k})
 return Object.assign({key},musBase.lobby)
}
const musRh={
 calm:{m:[[2,2],[3,1],[1,1,2],[2,1,1],[1.5,.5,2],[1,1,1,1]],c:[[2,2],[1,1,2],[1.5,.5,2],[4]]},
 flow:{m:[[1,1,1,1],[1.5,.5,1,1],[.5,.5,1,2],[1,.5,.5,2],[2,1,1],[1,1,.5,.5,1]],c:[[1,1,2],[.5,.5,1,2],[1.5,.5,2],[2,2]]},
 fast:{m:[[.5,.5,.5,.5,1,1],[1,.5,.5,1,1],[.5,.5,1,.5,.5,1],[1.5,.5,1,1],[.5,.5,.5,.5,2]],c:[[.5,.5,1,2],[1,1,2],[.5,.5,.5,.5,2]]}
}
const musSteps=[-2,-1,-1,-1,1,1,1,2,2,-3,3,0]
const musAccIns={arp:'zheng',pulse:'zheng',sparse:'zheng',drone:'qin',ost:'pipa'}

function musMidi(P,idx){const md=musModes[P.mode],o=Math.floor(idx/5);return P.tonic+12*o+md[idx-5*o]}
// Scale index of the tonic nearest below an instrument's centre.
function musHome(P,ins){const d=musIns[ins],c=(d.lo+d.hi)/2-4;return 5*Math.round((c-P.tonic)/12)}
function musClampIdx(P,ins,idx){const d=musIns[ins];while(musMidi(P,idx)>d.hi)idx-=5;while(musMidi(P,idx)<d.lo)idx+=5;return idx}

// A deck: one piece playing from start time t0. Composition is deterministic for (key, seed).
function musDeck(key,t0,seed){
 const P=musPiece(key),sd=seed==null?musHash(key):seed>>>0
 const r=musRng(sd),RH=musRh[P.rh]
 const motifs=[]
 for(let k=0;k<3;k++){
  const rh=RH.m[r()*RH.m.length|0],st=[]
  for(let j=1;j<rh.length;j++)st.push(musSteps[r()*musSteps.length|0])
  motifs.push({rh,st,start:[0,2,3,1,4][r()*5|0]})
 }
 const dk={key,P,seed:sd,motifs,beat:60/P.bpm,t0,barT:t0,bar:0,cycle:0,plan:[],pi:0,left:0,slot:null,
  q:[],I:P.floorI||0,low:0,fl:0,prev:{},done:false,gain:null,pans:null,src:[],dead:0,rng:musRng(sd^0x9e3779b9)}
 dk.home={};for(const i in musPitched)dk.home[i]=musHome(P,i)
 musPlan(dk)
 return dk
}
const musTfs=['inv','seq','aug','orn','ret','seq','orn']
function musPlan(dk){
 const P=dk.P,c=dk.cycle,r=musRng(dk.seed*31+c*7919+1),tf=()=>musTfs[r()*musTfs.length|0],pl=[]
 if(P.once==='win')pl.push({k:'win',bars:3})
 else if(P.once==='lose')pl.push({k:'lose',bars:4})
 else{
  pl.push({k:'intro',bars:c?2:(P.acc==='ost'?2:4)})
  pl.push({k:'mel',bars:2,who:0,m:0,tf:0,end:'half'},{k:'mel',bars:2,who:1,m:0,tf:c?tf():0,end:'tonic'},
   {k:'mel',bars:2,who:0,m:1,tf:0,end:'half'},{k:'mel',bars:2,who:1,m:1,tf:c?'orn':0,end:'tonic'},{k:'rest',bars:1})
  const reg=c%3===1?-1:2
  pl.push({k:'mel',bars:2,who:1,m:2,tf:tf(),end:'open',reg},{k:'mel',bars:2,who:0,m:0,tf:tf(),end:'half',reg},
   {k:'mel',bars:2,who:1,m:2,tf:tf(),end:'half'},{k:'mel',bars:2,who:0,m:1,tf:tf(),end:'tonic'},{k:'rest',bars:1})
  pl.push({k:'mel',bars:2,who:0,m:0,tf:c%2?'orn':0,end:'half'},{k:'mel',bars:2,who:1,m:0,tf:c?'seq':0,end:'half'},
   {k:'mel',bars:2,who:0,m:1,tf:0,end:'tonic',cad:1},{k:'rest',bars:P.quiet?3:2})
 }
 dk.plan=pl;dk.pi=0;dk.left=0
}
// ---------------------------------------------------------------- composition (events: {t,ins,m,v,var,dur,pan,pr})
function musEv(dk,t,ins,m,v,vr,dur,pan,pr){dk.q.push({t,ins,m,v,vr:vr|0,dur:dur||0,pan:pan|0,pr:pr|0})}
function musPhrase(dk,sl,t0){
 const P=dk.P,r=dk.rng,beat=dk.beat,mo=dk.motifs[sl.m],ins=sl.who?P.ans:P.lead,home=dk.home[ins]
 const RH=musRh[P.rh],notes=[]
 let rh=mo.rh,st=mo.st.slice()
 if(sl.tf==='inv')st=st.map(x=>-x)
 if(sl.tf==='ret')st=st.slice().reverse().map(x=>-x)
 let idx=home+mo.start+(sl.reg||0)+(sl.tf==='seq'?2:0)
 if(sl.tf==='aug'){rh=rh.map(x=>x*2);let s=0,k=0;for(;k<rh.length&&s+rh[k]<=6;k++)s+=rh[k];rh=rh.slice(0,Math.max(1,k))}
 let pos=0
 for(let k=0;k<rh.length;k++){if(k)idx+=st[k-1];notes.push([pos,rh[k],idx]);pos+=rh[k]}
 // second half: walk to the target and land on it with a long note
 const cr=RH.c[r()*RH.c.length|0],off=8-pos
 const tgt=sl.end==='tonic'?0:sl.end==='half'?3:(r()<.5?2:1)
 let T=home+tgt;for(const o of [5,-5])if(Math.abs(home+tgt+o-idx)<Math.abs(T-idx))T=home+tgt+o
 let crs=cr;{const s=cr.reduce((a,b)=>a+b,0);if(s!==off)crs=off>=4?cr.map(x=>x*off/s):[off]}
 pos=8-crs.reduce((a,b)=>a+b,0)
 for(let k=0;k<crs.length;k++){
  const rem=crs.length-1-k
  if(!rem)idx=T
  else{const dlt=T-idx,sg=Math.sign(dlt)||(r()<.5?1:-1);idx+=Math.abs(dlt)>rem?sg*Math.min(2,Math.ceil(Math.abs(dlt)/(rem+1))):(r()<.6?sg:-sg)}
  notes.push([pos,crs[k],idx]);pos+=crs[k]
 }
 // ornament ('orn'): split long notes into note + neighbour
 if(sl.tf==='orn'){for(let k=notes.length-2;k>=0;k--){const n=notes[k];if(n[1]>=1){n[1]/=2;notes.splice(k+1,0,[n[0]+n[1],n[1],n[2]+(r()<.5?1:-1)])}}}
 const d=musIns[ins],sus=!!d.sus,ks=d.kind==='ks'
 const pan=sl.who?1:-1,vb=P.quiet?.55:.72
 let prevM=dk.prev[ins]||0
 for(let k=0;k<notes.length;k++){
  const [b,len,i0]=notes[k],last=k===notes.length-1
  if(!last&&k&&r()<P.rest)continue
  const i=musClampIdx(P,ins,i0),m=musMidi(P,i),t=t0+b*beat
  let v=vb+.18*Math.sin(Math.PI*(b+len/2)/8)+(r()-.5)*.08;if(last)v*=.85
  let vr=0,dur=Math.min(d.len-.5,len*beat*(last?1.15:.92))
  if(ks){vr=len>=1.5&&r()<.45?2:r()<P.orn*.5?1:0}
  else if(d.kind==='bow'){const iv=prevM?prevM-m:0;vr=iv&&Math.abs(iv)<=4&&r()<.55?iv+5:5}
  else if(d.kind==='pipa')vr=len*beat>=.7?1:0
  if((d.kind==='wind'||d.kind==='bow')&&len>=1&&r()<P.orn){
   const gi=musClampIdx(P,ins,i+(r()<.7?1:-1));musEv(dk,t-.07,ins,musMidi(P,gi),v*.55,d.kind==='bow'?5:0,.08,pan,1)
  }
  if(d.kind==='bell'&&len>=2)musEv(dk,t+beat,ins,musMidi(P,musClampIdx(P,ins,i+5)),v*.35,0,0,-pan,0)
  musEv(dk,t,ins,m,v,vr,dur,pan,2);prevM=m
 }
 dk.prev[ins]=prevM
}
function musAcc(dk,t0,kind,barN){
 const P=dk.P,r=dk.rng,beat=dk.beat,ins=musAccIns[P.acc],home=dk.home[ins]-5,I=dk.I
 const roots=[0,0,-2,0,3,0,-1,0],root=kind==='cad'?0:roots[barN%8],v=(P.quiet?.3:.38)+.12*I
 const N=(j)=>musMidi(P,musClampIdx(P,ins,home+root+j))
 if(P.acc==='arp'){
  const pat=[0,3,5,3,7,5,3,1],step=I>.3||P.rh==='flow'?.5:1
  for(let b=0;b<4;b+=step){const j=pat[(b/step|0)%8];musEv(dk,t0+b*beat,ins,N(j),v*(b===0?1:.75),0,0,(b/step|0)%2?1:-1,b?0:1)}
 }else if(P.acc==='pulse'){
  for(let b=0;b<4;b++)musEv(dk,t0+b*beat,ins,N(b%2?5:0),v*(b?.7:1),0,0,0,b?0:1)
  if(I>.4)musEv(dk,t0+3.5*beat,ins,N(3),v*.6,0,0,1,0)
 }else if(P.acc==='sparse'){
  if(barN%2===0)musEv(dk,t0,ins,N(0),v,2,0,-1,1)
  if(barN%4===1)musEv(dk,t0+2*beat,ins,N(r()<.5?8:10),v*.7,3,0,1,0)
 }else if(P.acc==='drone'){
  musEv(dk,t0,ins,N(0),v*1.1,2,0,0,1)
  if(r()<.6)musEv(dk,t0+2*beat,ins,N(r()<.5?3:5),v*.7,r()<.3?3:0,0,1,0)
 }else if(P.acc==='ost'){
  const pa=barN%2?[0,0,3,2]:[0,0,3,5]
  for(let b=0;b<4;b++)musEv(dk,t0+b*beat,ins,N(pa[b]),v*(b?.7:1),b===3?1:0,b===3?beat*.95:beat*.5,b%2?1:-1,b?0:1)
 }
}
// Base percussion of the piece plus the battle layer that grows with dk.I (0..1), dk.low (low health), dk.fl (floor).
function musPerc(dk,t0,barN,kind){
 const P=dk.P,b=dk.beat,I=dk.I,r=dk.rng,E=(t,ins,v,vr,pr)=>musEv(dk,t0+t*b,ins,36,v,vr,0,0,pr||0)
 const pc=P.perc
 if(pc==='wood'){E(0,'wood',.28,0,1);if(barN%2)E(2,'wood',.18)}
 else if(pc==='drum'){E(0,'fdrum',.32,0,1);E(2.5,'fdrum',.2);E(3,'fdrum',.16,1)}
 else if(pc==='bells'){if(barN%2===0){const h=dk.home.bell;musEv(dk,t0,'bell',musMidi(P,musClampIdx(P,'bell',h+[0,2,3][r()*3|0])),.3,0,0,1,0)}}
 else if(pc==='temple'){for(let k=0;k<4;k++)E(k,'wood',k?.14:.22,1);if(barN%8===0)E(0,'gong',.32,1,1)}
 else if(pc==='march'){E(0,'bdrum',.42,0,1);E(2,'bdrum',.28);E(3.5,'bdrum',.18,1)}
 else if(pc==='battle'){
  E(0,'bdrum',.62,0,2);E(1.5,'bdrum',.4);E(2,'bdrum',.55,0,1);E(3,'bdrum',.4)
  for(let k=0;k<8;k++)E(k*.5,'fdrum',k%2?.24:.16,k%4===3?1:0)
  E(0,'wood',.26);E(1.5,'wood',.22);E(3,'wood',.22)
  if(barN%8===0)E(0,'gong',.5,0,2)
  if(barN%4===3)for(let k=0;k<8;k++)E(2+k*.25,'fdrum',.15+.03*k,1)
 }
 if(kind==='intro'&&barN===0&&P.acc==='ost')E(0,'gong',.55,0,2)
 if(pc!=='battle'){
  // battle layer
  if(I>.12){E(0,'fdrum',.25+.3*I,0,1);E(2,'fdrum',.2+.25*I)}
  if(I>.3&&pc!=='march'){E(0,'bdrum',.3+.25*I,0,1);E(1.5,'bdrum',.22+.18*I)}
  if(I>.3){for(let k=1;k<8;k+=2)if(r()<I)E(k*.5,'wood',.12+.1*I)}
  if(I>.5){E(3,'fdrum',.25,1);E(3.5,'fdrum',.22,1)
   if(barN%2===0){const pi=musClampIdx(dk.P,'pipa',musHome(P,'pipa')-5);musEv(dk,t0,'pipa',musMidi(P,pi),.22+.2*I,1,b*1.9,-1,1)}}
  if(I>.75){if(barN%4===0)E(0,'gong',.3+.2*I,0,1);if(barN%4===3)for(let k=0;k<4;k++)E(3+k*.25,'fdrum',.18+.05*k,1)}
 }
 if(dk.low){E(.3,'bdrum',.26,1);E(2.3,'bdrum',.22,1);if(I<=.3){E(0,'bdrum',.32,0,1);E(2,'bdrum',.28)}}
 if(P.asc){
  const f=dk.fl
  if(f>=3&&barN%2===1){const h=dk.home.bell;musEv(dk,t0+3*b,'bell',musMidi(P,musClampIdx(P,'bell',h+((barN>>1)%5))),.18+.02*Math.min(f,8),0,0,-1,0)}
  if(f>=6)for(let k=1;k<4;k+=2)E(k,'bdrum',.16+.015*Math.min(f,12),1)
  if(f>=10&&barN%4===0)E(0,'gong',.35,1,1)
 }
}
function musCadence(dk,t0,kind,bi){
 const P=dk.P,b=dk.beat
 if(kind==='win'){
  if(bi===0){
   const h=dk.home.zheng-5
   for(let k=0;k<=10;k++)musEv(dk,t0+k*b*.25,'zheng',musMidi(P,musClampIdx(P,'zheng',h+k)),.3+.03*k,0,0,k%2?1:-1,1)
   musEv(dk,t0+3*b,'bell',musMidi(P,musClampIdx(P,'bell',dk.home.bell)),.45,0,0,1,2)
  }else if(bi===1){
   musEv(dk,t0,'gong',36,.5,0,0,0,2)
   musEv(dk,t0,'qin',musMidi(P,musClampIdx(P,'qin',dk.home.qin-5)),.6,2,0,-1,2)
   const L=P.lead==='bell'?'dizi':P.lead
   musEv(dk,t0,L,musMidi(P,musClampIdx(P,L,dk.home[L])),.6,L==='erhu'?5:L==='pipa'?1:0,Math.min(1.7,b*4),0,2)
   musEv(dk,t0+2*b,'bell',musMidi(P,musClampIdx(P,'bell',dk.home.bell+5)),.3,0,0,1,1)
  }
 }else{
  const E=P.lead==='erhu'||P.ans==='erhu'?'erhu':'xiao',h=musHome(P,E)
  if(bi<3){const seq=[[4,3],[3,2],[1,0]][bi]
   musEv(dk,t0,E,musMidi(P,musClampIdx(P,E,h+seq[0])),.5,E==='erhu'?5:0,b*1.9,0,2)
   musEv(dk,t0+2*b,E,musMidi(P,musClampIdx(P,E,h+seq[1])),.45,E==='erhu'?(bi===2?6:5):0,b*(bi===2?3.6:1.9),0,2)
   musEv(dk,t0,'qin',musMidi(P,musClampIdx(P,'qin',musHome(P,'qin')-5+(bi===1?-2:0))),.45,2,0,-1,1)}
  if(bi===2)musEv(dk,t0+2*b,'gong',36,.28,0,0,0,1)
 }
}
// Composes one bar at dk.barT.
function musBar(dk){
 if(!dk.left){
  if(dk.pi>=dk.plan.length){if(dk.P.once){dk.done=true;dk.barT=Infinity;return}dk.cycle++;dk.rng=musRng(dk.seed^(dk.cycle*0x85ebca6b));musPlan(dk)}
  dk.slot=dk.plan[dk.pi++];dk.left=dk.slot.bars;dk.si=0
 }
 const sl=dk.slot,t=dk.barT
 if(sl.k==='win'||sl.k==='lose')musCadence(dk,t,sl.k,dk.si)
 else{
  if(sl.k==='mel'&&dk.si===0)musPhrase(dk,sl,t)
  const kind=sl.k==='intro'?'intro':sl.cad&&dk.si===1?'cad':'mel'
  musAcc(dk,t,kind,dk.bar)
  if(sl.k==='intro'&&dk.bar%2===0&&!dk.P.quiet&&dk.P.acc!=='ost')musEv(dk,t+2*dk.beat,'qin',musMidi(dk.P,musClampIdx(dk.P,'qin',dk.home.qin)),.35,3,0,1,0)
  if(sl.cad&&dk.si===1&&dk.P.perc!=='battle')musEv(dk,t,'bell',musMidi(dk.P,musClampIdx(dk.P,'bell',dk.home.bell)),.22,0,0,1,0)
  musPerc(dk,t,dk.bar,sl.k)
 }
 dk.si++;dk.left--;dk.bar++;dk.barT+=4*dk.beat
}
// Composes until the next bar would start at or after horizon.
function musFill(dk,horizon){let g=0;while(dk.barT<horizon&&!dk.done&&g++<64)musBar(dk)}

// ---------------------------------------------------------------- live engine (browser)
const musStats={ms:0,ticks:0,notes:0,skipped:0,renders:0,renderMs:0,voices:0,maxVoices:0,piece:'',switches:0,errors:0,cacheSamples:0}
const musCache=new Map()       // key -> AudioBuffer (LRU by insertion order)
const musCacheMax=3500000      // samples (~14 MB)
let musAC=null,musOut=null,musVerb=null,musDecks=[],musTimer=0,musWant='',musI=0,musEvOn=0,musLow=0,musEndKey='',musPollT=0,musBloodMoon='',musResume={},musPending=null
const musCap=18,musAhead=.45,musCompose=2.2
function musKey(ins,m,v){return musIns[ins].i*100000+m*100+v}
function musBuf(ins,m,v,sync){
 const k=musKey(ins,m,v);let b=musCache.get(k)
 if(b){musCache.delete(k);musCache.set(k,b);return b}
 if(!sync)return null
 const t=performance.now(),a=musRender(ins,m,v)
 b=musAC.createBuffer(1,a.length,musSR);b.copyToChannel?b.copyToChannel(a,0):b.getChannelData(0).set(a)
 musCache.set(k,b);musStats.cacheSamples+=a.length;musStats.renders++;musStats.renderMs+=performance.now()-t
 while(musStats.cacheSamples>musCacheMax&&musCache.size>8){const [k0,b0]=musCache.entries().next().value;musCache.delete(k0);musStats.cacheSamples-=b0.length}
 return b
}
function musSetup(ac){
 musAC=ac
 musOut=ac.createGain();musOut.gain.value=.55;musOut.connect(sndBus('music'))
 // small hall: procedural stereo impulse response
 const n=Math.floor(ac.sampleRate*2.2),ir=ac.createBuffer(2,n,ac.sampleRate),r=musRng(77)
 for(let c=0;c<2;c++){const d=ir.getChannelData(c);for(let i=0;i<n;i++){const t=i/ac.sampleRate;d[i]=(r()*2-1)*Math.exp(-t/.55)*(t<.012?t/.012:1)}}
 const cv=ac.createConvolver();cv.buffer=ir;const wet=ac.createGain();wet.gain.value=.2
 musOut.connect(cv);cv.connect(wet);wet.connect(sndBus('music'));musVerb=cv
 musPollT=-Infinity
 musTick() // start playback inside the first user gesture
 musTimer=setInterval(musTick,90)
}
// One stream per active deck: calm lobby, chill stage tracks, highest-energy boss cuts, and Blood Moon.
const musMaps=['bamboo-court','ember-pass','moon-shrine','reedmist-ferry','frostbell-monastery','jade-gate-frontier']
function musRecording(key){
 const [kind,index]=key.split(':')
 if(kind==='lobby')return 'sect-hall'
 if(kind==='bloodmoon')return 'blood-moon'
 if(kind==='master')return musMaps[index]?musMaps[index]+'-boss':null
 if(kind==='trial'||kind==='ascent')return musMaps[index]||null
 return null
}
function musMaxFreq(){return musAC?Math.min(18000,musAC.sampleRate*.45):18000}
function musRampGain(param,to,t0,dur,fromVal){
 try{
  if(typeof param.cancelAndHoldAtTime==='function')param.cancelAndHoldAtTime(t0)
  else param.cancelScheduledValues(t0)
  const from=fromVal!=null?fromVal:param.value
  if(dur<=.02){param.setValueAtTime(to,t0);return}
  if(typeof param.setValueCurveAtTime==='function'){
   try{
    const n=24,c=new Float32Array(n)
    for(let i=0;i<n;i++){
     const u=i/(n-1),s=to>from?Math.sin(u*Math.PI*.5):Math.cos(u*Math.PI*.5)
     c[i]=to>from?from+(to-from)*s:to+(from-to)*s
    }
    param.setValueCurveAtTime(c,t0,dur)
    return
   }catch(e){}
  }
  param.setValueAtTime(from,t0)
  param.linearRampToValueAtTime(to,t0+dur)
 }catch(e){}
}
function musRampFilter(dk,freq,t0,dur){
 if(!dk||!dk.filter)return
 try{
  const f=dk.filter.frequency,hi=musMaxFreq(),tgt=Math.max(100,Math.min(hi,freq))
  if(typeof f.cancelAndHoldAtTime==='function')f.cancelAndHoldAtTime(t0)
  else{f.cancelScheduledValues(t0);f.setValueAtTime(Math.max(100,Math.min(hi,f.value)),t0)}
  if(dur<=.02)f.setValueAtTime(tgt,t0)
  else f.exponentialRampToValueAtTime(tgt,t0+dur)
 }catch(e){}
}
function musCancelPending(){
 if(!musPending)return
 clearTimeout(musPending.id)
 if(musPending.pre){
  try{musPending.pre.pause();musPending.pre.removeAttribute('src');musPending.pre.load()}catch(e){}
 }
 musPending=null
}
function musRelease(dk){
 const a=dk.audio
 if(!a)return
 dk.audio=null
 a.onerror=null
 a.onloadedmetadata=null
 a.pause()
 a.removeAttribute('src')
 a.load()
 if(dk.node){try{dk.node.disconnect()}catch(e){};dk.node=null}
}
function musStream(dk,name,resumeAt,preAudio){
 const a=dk.audio=preAudio||new Audio()
 a.loop=true
 a.onerror=()=>{
  if(dk.audio!==a)return
  musRelease(dk)
  try{dk.gain.disconnect();dk.gain.connect(musOut)}catch(e){}
  dk.barT=musAC.currentTime+.08 // resume the procedural score on playback failure
 }
 if(resumeAt>0){
  const seek=()=>{try{if(isFinite(a.duration)&&a.duration>2)a.currentTime=Math.min(resumeAt,a.duration-1)}catch(e){}}
  if(a.readyState>=1)seek()
  else a.onloadedmetadata=()=>{a.onloadedmetadata=null;seek()}
 }
 try{
  // file:// media can be silenced by Web Audio's cross-origin checks.
  if(location.protocol==='file:')a.volume=0
  else{
   dk.node=musAC.createMediaElementSource(a)
   dk.node.connect(dk.filter||dk.gain)
  }
  if(!preAudio)a.src='assets/music/'+name+'.mp3'
  a.play().catch(()=>{if(dk.audio===a)a.onerror()})
 }catch(e){a.onerror()}
}
function musDeckOpen(key,fade,opts){
 musCancelPending()
 const o=opts||{},ac=musAC,t=ac.currentTime+.04,dk=musDeck(key,t)
 dk.rec=musRecording(key)
 dk.gain=ac.createGain()
 dk.gain.gain.value=0
 musRampGain(dk.gain.gain,1,t,fade,0)
 if(ac.createBiquadFilter){
  const hi=musMaxFreq(),f0=Math.min(hi,o.fromFreq||hi)
  dk.filter=ac.createBiquadFilter()
  dk.filter.type='lowpass'
  dk.filter.Q.value=.8
  dk.filter.frequency.value=f0
  if(f0<hi)musRampFilter(dk,hi,t,Math.max(.05,fade))
  dk.filter.connect(dk.gain)
 }
 dk.gain.connect(dk.rec?sndBus('music'):musOut)
 const resumeAt=o.resume&&dk.rec&&musResume[dk.rec]?musResume[dk.rec]:0
 if(resumeAt&&dk.rec)delete musResume[dk.rec]
 if(dk.rec&&typeof Audio!=='undefined')musStream(dk,dk.rec,resumeAt,o.preAudio)
 const dst=dk.filter||dk.gain
 dk.pans=[-.42,0,.42].map(x=>{const pn=ac.createStereoPanner?ac.createStereoPanner():null;if(!pn)return dst;pn.pan.value=x;pn.connect(dst);return pn})
 for(const old of musDecks)if(!old.dead)musDeckClose(old,o.closeFade!=null?o.closeFade:fade,o.closeFreq)
 musDecks.push(dk);musStats.piece=key;musStats.switches++
 return dk
}
function musDeckClose(dk,fade,endFreq){
 if(dk.dead)return
 const t=musAC.currentTime;dk.dead=t+fade+.12
 musRampGain(dk.gain.gain,0,t,fade)
 if(endFreq)musRampFilter(dk,endFreq,t,fade)
 for(const s of dk.src)if(s.t>t+fade){try{s.s.stop()}catch(e){}}
 dk.q.length=0
}
function musSilent(){
 return (musAC&&musAC.state!=='running')||(typeof sndSet!=='undefined'&&(sndSet.mute||sndSet.music<=.001))||(typeof document!=='undefined'&&document.hidden)
}
function musStartBossGong(key){
 if(!musAC)return
 musCancelPending()
 if(musSilent()){musDeckOpen(key,.05);return}
 // Sync with sound.js bossin: 5 war drums (0-0.74s) sweep current track dark, then Boss Peak slams on the 0.90s gong.
 for(const dk of musDecks)if(!dk.dead)musDeckClose(dk,.85,650)
 const rec=musRecording(key)
 let pre=null
 if(rec&&typeof Audio!=='undefined'){
  try{pre=new Audio();pre.preload='auto';pre.loop=true;pre.src='assets/music/'+rec+'.mp3';pre.load()}catch(e){pre=null}
 }
 const id=setTimeout(()=>{
  if(!musPending||musPending.id!==id)return
  const preAudio=musPending.pre;musPending=null
  if(!musAC||musTarget()!==key){
   if(preAudio)try{preAudio.pause();preAudio.removeAttribute('src');preAudio.load()}catch(e){}
   return
  }
  musDeckOpen(key,.12,{preAudio})
 },900)
 musPending={id,key,pre}
}
function musPlay(dk,e,now,b){
 const ac=musAC,d=musIns[e.ins]
 const src=ac.createBufferSource(),g=ac.createGain(),t=Math.max(e.t,now)
 src.buffer=b;const v=e.v*d.g
 g.gain.setValueAtTime(v,t)
 let end=t+b.duration
 src.connect(g);g.connect(dk.pans[e.pan+1]);src.start(t)
 if(d.sus&&e.dur&&e.dur<b.duration-.4){g.gain.setTargetAtTime(0,t+e.dur,.07);end=t+e.dur+.4;src.stop(end)}
 dk.src.push({s:src,t,end});musStats.notes++
}
// Which piece the game wants now.
function musTarget(){
 const st=typeof state==='string'?state:'ready',s=typeof stage==='number'?stage:0
 if(st==='running'||st==='paused'||st==='choosing'){
  if(typeof boss!=='undefined'&&boss)return 'master:'+s
  if(musBloodMoon==='active'||(typeof evMoon==='function'&&evMoon()))return 'bloodmoon'
  if(typeof ascOnNow==='function'&&ascOnNow())return 'ascent:'+s
  return 'trial:'+s
 }
 if(st==='over')return musEndKey||'results'
 return 'lobby'
}
function musDanger(){
 if(typeof p==='undefined'||!p||typeof foes==='undefined')return 0
 let el=0;for(let i=0;i<foes.length;i++)if(foes[i].elite)el++
 musLow=p.max>0&&p.hp/p.max<.3&&p.hp>0?1:0
 return Math.min(1,Math.min(1,foes.length/70)*.6+Math.min(.3,el*.12)+(musEvOn?.2:0)+(musLow?.25:0))
}
function musTick(){
 if(!musAC)return
 const t0=performance.now()
 try{
  const now=musAC.currentTime,silent=musSilent()
  // state
  if(t0-musPollT>240){
   musPollT=t0
   let want=musTarget()
   const cur=musDecks.length?musDecks[musDecks.length-1]:null
   if(cur&&cur.P.once&&cur.done&&want===cur.key){musEndKey='results';want='results'}
   if(musPending&&musPending.key!==want)musCancelPending()
   const pendingMatch=musPending&&musPending.key===want
   if(!pendingMatch&&(!cur||cur.dead||(cur.key!==want&&!(cur.audio&&musRecording(cur.key)===musRecording(want))))){
    const fromBlood=cur&&cur.key==='bloodmoon'&&/^(trial|ascent):/.test(want)
    const toBlood=want==='bloodmoon'
    if(toBlood&&cur&&cur.audio&&cur.rec&&/^(trial|ascent):/.test(cur.key))musResume[cur.rec]=cur.audio.currentTime||0
    const fade=silent?.05:toBlood?.6:fromBlood?2:want.startsWith('master')?.85:/^(win|lose)/.test(want)?.5:want==='results'?2.5:2
    musDeckOpen(want,fade,{resume:fromBlood,fromFreq:fromBlood?750:18000})
   }
   const ph=typeof sndPhase==='function'?sndPhase():'run'
   if(ph==='run'){const d=musDanger();musI+=(d-musI)*(d>musI?.35:.12)}else if(ph==='lobby'){musI=0;musLow=0}
   const top=musDecks[musDecks.length-1]
   if(top){top.I=Math.max(top.P.floorI||0,top.P.asc?Math.min(.9,.15+.05*musAscFloor()):0,/^(trial|ascent|master|bloodmoon)/.test(top.key)?musI:0);top.low=musLow&&ph==='run'?1:0;top.fl=musAscFloor()}
  }
  let voices=0
  for(let di=musDecks.length-1;di>=0;di--){
   const dk=musDecks[di]
   for(let i=dk.src.length-1;i>=0;i--)if(dk.src[i].end<now){dk.src[i]=dk.src[dk.src.length-1];dk.src.pop()}
   if(dk.dead&&now>dk.dead){
    musRelease(dk)
    if(dk.pans)for(const pn of dk.pans)if(pn&&pn!==dk.filter&&pn!==dk.gain)try{pn.disconnect()}catch(e){}
    if(dk.filter)try{dk.filter.disconnect()}catch(e){}
    try{dk.gain.disconnect()}catch(e){}
    musDecks.splice(di,1);continue
   }
   if(dk.audio&&!dk.node){
    dk.audio.volume=silent?0:Math.max(0,Math.min(1,dk.gain.gain.value*sndBus('music').gain.value*sndN.out.gain.value))
   }
   voices+=dk.src.length
  }
  musStats.voices=voices;if(voices>musStats.maxVoices)musStats.maxVoices=voices
  for(const dk of musDecks){
   if(dk.dead||dk.audio)continue
   if(silent||dk.barT<now-1){ // muted, hidden or the timer was throttled: skip ahead on the beat grid
    if(dk.barT<now+.1){const k=Math.ceil((now+.1-dk.barT)/(4*dk.beat));for(let j=0;j<k&&!dk.done;j++){musBar(dk)};dk.q.length=0}
    continue
   }
   musFill(dk,now+musCompose)
   // warm buffers for queued events (bounded work per tick), then play what is due
   let budget=performance.now()+2.5,synced=0
   for(let i=dk.q.length-1;i>=0;i--){const e=dk.q[i];if(e.t<now+musAhead){
     if(e.t<now-.06){dk.q[i]=dk.q[dk.q.length-1];dk.q.pop();musStats.skipped++;continue}
     // a missing buffer is rendered now (~1-3 ms); at most one per tick for accompaniment and drums
     const had=musCache.has(musKey(e.ins,e.m,e.vr))
     const b=voices>=musCap&&e.pr<2||voices>=musCap+4?null:musBuf(e.ins,e.m,e.vr,e.pr>=2||!synced)
     if(b&&!had)synced=1
     if(!b)musStats.skipped++;else{musPlay(dk,e,now,b);voices++}
     dk.q[i]=dk.q[dk.q.length-1];dk.q.pop()
    }else if(performance.now()<budget&&!musCache.has(musKey(e.ins,e.m,e.vr)))musBuf(e.ins,e.m,e.vr,true)}
  }
 }catch(e){musStats.errors++;if(musStats.errors<3)console.warn('music',e)}
 musStats.ms+=performance.now()-t0;musStats.ticks++
}
function musAscFloor(){try{return typeof ascS!=='undefined'&&typeof ascOnNow==='function'&&ascOnNow()?ascS.n|0:0}catch(e){return 0}}
// Stops all music cleanly (fade). The next state poll starts the wanted piece again.
function musStop(fade=.4){musCancelPending();if(!musAC)return;for(const dk of musDecks)musDeckClose(dk,fade)}
if(typeof sndOnReady==='function'&&typeof gameOn==='function'){
 sndOnReady(ac=>{try{if(sndBus('music'))musSetup(ac)}catch(e){console.warn('music setup',e)}})
 gameOn('end',r=>{musCancelPending();musBloodMoon='';musEndKey=(r&&r.won?'win:':'lose:')+(typeof stage==='number'?stage:0)})
 gameOn('lobby',()=>{musCancelPending();musBloodMoon='';musResume={};musEndKey=''})
 gameOn('start',()=>{musCancelPending();musBloodMoon='';musResume={};musEndKey='';musI=0;musEvOn=0})
 gameOn('boss',()=>{
  musBloodMoon=''
  const s=typeof stage==='number'?stage:0
  musStartBossGong('master:'+s)
 })
 gameOn('event',(ph,ev,why)=>{
  const isMoon=ev&&ev.id==='moon'
  if(isMoon){
   const cur=musDecks.length?musDecks[musDecks.length-1]:null
   if(ph==='warn'){
    musBloodMoon='warn'
    if(musAC&&cur&&!cur.dead){
     const t=musAC.currentTime
     musRampFilter(cur,750,t,2.4)
     musRampGain(cur.gain.gain,.28,t,1.6)
    }
   }else if(ph==='begin'){
    musBloodMoon='active';musEvOn=1
    if(musAC){
     if(cur&&!cur.dead&&cur.audio&&cur.rec&&/^(trial|ascent):/.test(cur.key))musResume[cur.rec]=cur.audio.currentTime||0
     musDeckOpen('bloodmoon',musSilent()?.05:.6)
    }
   }else if(ph==='finish'){
    const wasWarn=musBloodMoon==='warn'
    musBloodMoon='';musEvOn=0
    if(musAC&&why!=='boss'&&cur&&cur.key==='bloodmoon'){
     const want=musTarget()
     musDeckOpen(want,musSilent()?.05:2,{resume:true,fromFreq:750})
    }else if(wasWarn&&musAC&&cur&&!cur.dead&&cur.key!=='bloodmoon'){
     const t=musAC.currentTime
     musRampFilter(cur,musMaxFreq(),t,1)
     musRampGain(cur.gain.gain,1,t,1)
    }
   }
   return
  }
  if(ph==='begin'){musEvOn=1;if(typeof sndDuck==='function')sndDuck('music',.62,1,1)}
  else if(ph==='finish')musEvOn=0
 })
}
