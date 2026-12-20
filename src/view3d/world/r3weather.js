// Mistbound 3D weather layer (prefix r3e): event-driven and per-run weather.
// Rain streaks + ground splashes, snow, ash, embers, petal gales, drifting fog banks and distant lightning.
// All particles are GPU-animated (vertex shaders, world-anchored, wrapped around the camera focus); the CPU only
// smooths ~12 parameters and writes a handful of uniforms per frame. Lighting is applied as ABSOLUTE values
// (r3Stages base * factor) every frame, so nothing drifts and end() restores the exact stage values.
// Never touches simulation state: reads run.ev, boss, state, stage only.

const r3eQ={high:1,medium:.6,low:.3}
const r3eMax={rain:1600,splash:260,snow:800,ash:520,ember:340,petal:420,sheets:6}
// parameter slots
const r3eP={rain:0,snow:1,ash:2,ember:3,petal:4,fog:5,dark:6,tint:7,flash:8,wind:9,gold:10,N:11}
// kinds: [rain,snow,ash,ember,petal,fog,dark,tint,flashRate,wind,gold], tint colour
const r3eKinds={
 clear:  {v:[0,0,0,0,0,0,1,0,0,.3,0],c:'#ffffff'},
 // ambient variants (mild)
 lrain:  {v:[.38,0,0,0,0,.28,.94,.16,0,.4,0],c:'#566a78'},
 fogb:   {v:[0,0,0,0,0,.95,.97,.12,0,.25,0],c:'#9fb4b0'},
 petals: {v:[0,0,0,0,.8,0,1,.05,0,1.0,0],c:'#e8c0b0'},
 lsnow:  {v:[0,.55,0,0,0,.22,.97,.1,0,.35,0],c:'#9fb0d0'},
 ashfall:{v:[0,0,.5,.4,0,.25,.95,.12,0,.5,0],c:'#7a4a3a'},
 embers: {v:[0,0,.12,.75,0,.1,1,.06,0,.5,0],c:'#a05a3a'},
 // event / boss weather
 storm:  {v:[1,0,0,0,0,.4,.78,.34,1,.95,0],c:'#34485e'},
 ashstorm:{v:[0,0,1,.7,0,.5,.82,.4,.4,1.1,0],c:'#7a2c1c'},
 blizzard:{v:[0,1,0,0,0,.6,.9,.32,0,1.2,0],c:'#8fa6d0'},
 gale:   {v:[0,0,0,0,1,.12,.96,.1,0,1.3,0],c:'#cfa86a'},
 dread:  {v:[0,0,.35,.25,0,.4,.8,.42,.1,.25,0],c:'#3a1a4c'},
 glitter:{v:[0,0,0,.5,.3,0,1,.16,0,.25,1],c:'#ffd27a'},
 spirit: {v:[0,.5,0,.2,.15,.5,.92,.3,0,.3,0],c:'#6fd8b8'},
 blood:  {v:[0,0,.22,.65,0,.45,.82,.55,0,.4,0],c:'#8a1410'},
 drizzle:{v:[.62,0,0,0,0,.32,.88,.26,.3,.45,0],c:'#4a5c68'},
 snowfall:{v:[0,.75,0,0,0,.3,.95,.2,0,.5,0],c:'#9fb0d8'},
 bossdread:{v:[0,0,.2,.3,0,.3,.88,.3,0,.3,0],c:'#601820'}
}
// event id -> kind per stage
const r3eEv={
 ambush:['storm','ashstorm','blizzard'],
 stampede:['gale','ashstorm','gale'],
 encircle:['dread','dread','dread'],
 thief:['glitter','glitter','glitter'],
 shrine:['spirit','spirit','blizzard'],
 moon:['blood','blood','blood'],
 rival:['drizzle','ashfall','snowfall']
}
// per-stage particle styling: [size range], colour a, colour b
const r3eSty=[
 {snow:[[3.5,6.5],'#ffffff','#d6e6ff'],ash:[[6,12],'#8a8272','#b0a894'],ember:[[6,11],'#ff8a3d','#ffd27a'],petal:[[11,19],'#d58144','#e8b0a0']},
 {snow:[[3.5,6.5],'#ffe0cc','#ffffff'],ash:[[6,13],'#7a6258','#a88878'],ember:[[6,12],'#ff6a2a','#ffb347'],petal:[[11,19],'#b1392a','#e88a3a']},
 {snow:[[3.5,6.5],'#ffffff','#cfe0ff'],ash:[[6,12],'#8a90a8','#b8c0d8'],ember:[[5,10],'#9cdcff','#e0f4ff'],petal:[[10,17],'#f3b6cf','#fff0f5']}
]
// Stage tables resolve through the stage contract (r3world.js r3wStageLook): stages past 2 use art.weather.* or their
// base stage's entry. evOv = art.weather.ev ({eventId: kind}), evBase = the base stage index into r3eEv rows.
function r3eLook(stage,path,table){return typeof r3wStageLook==='function'?r3wStageLook(stage,path,table):table[stage]||table[0]}
// ambient variant tables per stage: [kind, weight]
const r3eAmb=[
 [['clear',3],['lrain',2],['fogb',2],['petals',2],['lsnow',.5]],
 [['clear',3],['ashfall',2],['fogb',1.5],['embers',2]],
 [['clear',2],['lsnow',3],['fogb',2],['petals',1.5],['lrain',1]]
]

const r3eS={ready:false,stage:0,cur:new Float32Array(r3eP.N),tgt:new Float32Array(r3eP.N),
 tint:null,tintT:null,drift:null,variant:'clear',seed:0,gust:0,force:null,flash:0,flashT:99,strikeIn:3,
 hemiC:null,hemiG:null,sunC:null,fogC:null,tmp:null,flashCol:null,evKind:'',boss:false,lastFlashK:0}
let r3eGroup=null,r3eRain=null,r3eSplash=null,r3eBolt=null,r3eSheets=[],r3eKindsPts={},r3eMistTex=null,r3eBoltPos=null,r3eBoltCol=null

function r3eRng(seed){let a=seed>>>0;return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296}}

// ---------- shaders ----------
const r3ePartV=`attribute vec4 aA;attribute vec3 aC;
uniform float uTime,uScale,uAmt,uSway,uOp,uSpin;uniform vec2 uCenter,uDrift;uniform vec3 uBox,uVel;
varying vec4 vC;varying float vRot;
void main(){
 vec3 b=uBox;float ph=aA.w*6.2831,sp=aA.z;
 float y=mod(position.y*b.y+uVel.y*sp*uTime,b.y);
 float lx=position.x*b.x+uDrift.x*sp+sin(uTime*.6*sp+ph)*uSway+uVel.x*uTime*sp;
 float lz=position.z*b.z+uDrift.y*sp+cos(uTime*.5*sp+ph*1.3)*uSway+uVel.z*uTime*sp;
 float wx=mod(lx-uCenter.x+b.x*.5,b.x)-b.x*.5,wz=mod(lz-uCenter.y+b.z*.5,b.z)-b.z*.5;
 float a=clamp((uAmt-aA.x)*8.,0.,1.);
 a*=smoothstep(0.,.14,1.-abs(wx)/(b.x*.5))*smoothstep(0.,.14,1.-abs(wz)/(b.z*.5))*smoothstep(0.,26.,y)*smoothstep(b.y,b.y-70.,y);
 vec4 mv=modelViewMatrix*vec4(vec3(uCenter.x+wx,y+3.,uCenter.y+wz),1.);
 a*=smoothstep(140.,380.,-mv.z);
 vC=vec4(aC,a*uOp);vRot=ph+uTime*uSpin*sp;
 gl_Position=a>.003?projectionMatrix*mv:vec4(2.,2.,2.,1.);
 gl_PointSize=clamp(aA.y*uScale/max(1.,-mv.z),1.6,64.);
}`
const r3ePartF=`varying vec4 vC;varying float vRot;uniform float uShape;
void main(){
 vec2 p=gl_PointCoord*2.-1.;float a;
 if(uShape<.5){a=smoothstep(1.,.45,length(p));}
 else if(uShape<1.5){a=exp(-dot(p,p)*3.2);}
 else{float c=cos(vRot),s=sin(vRot);vec2 q=vec2(c*p.x-s*p.y,s*p.x+c*p.y);q.y*=1.9;a=smoothstep(1.,.6,length(q));}
 if(a<.02)discard;
 gl_FragColor=vec4(vC.rgb,vC.a*a);
}`
const r3eRainV=`attribute vec4 aR;attribute vec2 aK;
uniform float uTime,uAmt,uOp,uLen,uWid;uniform vec2 uCenter,uDrift,uRes;uniform vec3 uBox;uniform vec3 uVel;
varying float vA;
void main(){
 float sp=.85+fract(aR.w*7.31)*.3;
 float y=mod(aR.z*uBox.y+uVel.y*sp*uTime,uBox.y);
 float lx=aR.x*uBox.x+uDrift.x*sp,lz=aR.y*uBox.z+uDrift.y*sp;
 float wx=mod(lx-uCenter.x+uBox.x*.5,uBox.x)-uBox.x*.5,wz=mod(lz-uCenter.y+uBox.z*.5,uBox.z)-uBox.z*.5;
 vec3 head=vec3(uCenter.x+wx,y+2.,uCenter.y+wz);
 vec3 tail=head-vec3(uVel.x,uVel.y*sp,uVel.z)*uLen;
 vec4 ca=projectionMatrix*modelViewMatrix*vec4(head,1.),cb=projectionMatrix*modelViewMatrix*vec4(tail,1.);
 vec2 na=ca.xy/ca.w,nb=cb.xy/cb.w;
 vec2 asp=vec2(uRes.x/uRes.y,1.);
 vec2 d=(nb-na)*asp;float l=length(d);d=l>1e-5?d/l:vec2(0.,-1.);
 vec2 perp=vec2(-d.y,d.x)/asp*(uWid*2./uRes.y)*aK.x;
 vec4 c=aK.y<.5?ca:cb;
 c.xy+=perp*c.w;
 float a=clamp((uAmt-aR.w)*8.,0.,1.);
 a*=smoothstep(0.,22.,y)*smoothstep(uBox.y,uBox.y-60.,y);
 a*=smoothstep(0.,.1,1.-abs(wx)/(uBox.x*.5))*smoothstep(0.,.1,1.-abs(wz)/(uBox.z*.5));
 vA=a*uOp*(aK.y<.5?.25:1.);
 gl_Position=a>.003?c:vec4(2.,2.,2.,1.);
}`
const r3eRainF=`varying float vA;uniform vec3 uCol;void main(){gl_FragColor=vec4(uCol,vA);}`
const r3eSplV=`attribute vec4 aR;attribute vec2 aK;
uniform float uTime,uAmt,uOp,uRate;uniform vec2 uCenter,uDrift,uRes;uniform vec3 uBox;
varying vec2 vU;varying float vA;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
void main(){
 float cyc=uTime*uRate*(.8+aR.z*.5)+aR.w*13.;float k=fract(cyc),id=floor(cyc);
 vec2 hp=vec2(h(vec2(aR.x,id+aR.y)),h(vec2(aR.y+3.1,id+aR.x)));
 vec2 w=uCenter+(hp-.5)*uBox.xz;
 float r=(5.+k*20.)*(.6+aR.z*.7);
 vec3 pos=vec3(w.x+aK.x*r,1.5,w.y+aK.y*r);
 vA=(1.-k)*(1.-k)*uOp*clamp((uAmt-aR.w)*8.,0.,1.)*smoothstep(0.,.12,k);
 vU=aK;
 gl_Position=vA>.004?projectionMatrix*modelViewMatrix*vec4(pos,1.):vec4(2.,2.,2.,1.);
}`
const r3eSplF=`varying vec2 vU;varying float vA;uniform vec3 uCol;
void main(){float r=length(vU);float a=smoothstep(.55,.8,r)*smoothstep(1.,.88,r);if(a<.02)discard;gl_FragColor=vec4(uCol,a*vA);}`

// ---------- construction (once) ----------
function r3eMakePoints(n,shape,add){
 const rnd=r3eRng(9000+n+shape*31)
 const pos=new Float32Array(n*3),aA=new Float32Array(n*4),aC=new Float32Array(n*3)
 for(let i=0;i<n;i++){
  pos[i*3]=rnd();pos[i*3+1]=rnd();pos[i*3+2]=rnd()
  aA[i*4]=rnd();aA[i*4+1]=0;aA[i*4+2]=.55+rnd()*1.2;aA[i*4+3]=rnd()
  aC[i*3]=rnd() // colour mix factor, resolved on stage begin
 }
 const geo=new THREE.BufferGeometry()
 geo.setAttribute('position',new THREE.BufferAttribute(pos,3))
 geo.setAttribute('aA',new THREE.BufferAttribute(aA,4))
 geo.setAttribute('aC',new THREE.BufferAttribute(aC,3))
 geo.userData.mix=Float32Array.from({length:n},(_,i)=>aC[i*3])
 const mat=new THREE.ShaderMaterial({
  uniforms:{uTime:{value:0},uScale:{value:800},uAmt:{value:0},uSway:{value:30},uOp:{value:.8},uSpin:{value:0},
   uCenter:{value:new THREE.Vector2()},uDrift:{value:new THREE.Vector2()},uBox:{value:new THREE.Vector3(1700,640,1500)},
   uVel:{value:new THREE.Vector3()},uShape:{value:shape}},
  vertexShader:r3ePartV,fragmentShader:r3ePartF,transparent:true,depthWrite:false,fog:false,
  blending:add?THREE.AdditiveBlending:THREE.NormalBlending})
 const pts=new THREE.Points(geo,mat)
 pts.frustumCulled=false;pts.renderOrder=add?9:7;pts.visible=false
 return pts
}
// Recolour/resize a point set for a stage: size range, two colours blended per particle.
function r3eStyle(pts,size,c0,c1){
 const geo=pts.geometry,aA=geo.attributes.aA,aC=geo.attributes.aC,mix=geo.userData.mix,n=mix.length
 const a=new THREE.Color(c0),b=new THREE.Color(c1),t=r3eS.tmp
 const rnd=r3eRng(4242+n)
 for(let i=0;i<n;i++){
  aA.array[i*4+1]=size[0]+rnd()*(size[1]-size[0])
  t.copy(a).lerp(b,mix[i]);aC.array[i*3]=t.r;aC.array[i*3+1]=t.g;aC.array[i*3+2]=t.b
 }
 aA.needsUpdate=true;aC.needsUpdate=true
}

function r3eMakeQuads(n,seed,withIdx){
 const rnd=r3eRng(seed)
 const pos=new Float32Array(n*12),aR=new Float32Array(n*16),aK=new Float32Array(n*8),idx=new Uint32Array(n*6)
 const K=[[-1,0],[1,0],[1,1],[-1,1]]
 for(let i=0;i<n;i++){
  const r=[rnd(),rnd(),rnd(),rnd()]
  for(let j=0;j<4;j++){
   aR.set(r,(i*4+j)*4)
   if(withIdx==='rain'){aK[(i*4+j)*2]=j%2?1:-1;aK[(i*4+j)*2+1]=j<2?0:1}
   else{const kx=[-1,1,1,-1][j],ky=[-1,-1,1,1][j];aK[(i*4+j)*2]=kx;aK[(i*4+j)*2+1]=ky}
  }
  idx.set([i*4,i*4+1,i*4+2,i*4,i*4+2,i*4+3],i*6)
 }
 const geo=new THREE.BufferGeometry()
 geo.setAttribute('position',new THREE.BufferAttribute(pos,3))
 geo.setAttribute('aR',new THREE.BufferAttribute(aR,4))
 geo.setAttribute('aK',new THREE.BufferAttribute(aK,2))
 geo.setIndex(new THREE.BufferAttribute(idx,1))
 return geo
}

function r3eBoltBuild(){
 // jagged vertical ribbon: 2 strips (glow, core) of N segments, rewritten per strike (not per frame)
 const N=14,geo=new THREE.BufferGeometry()
 r3eBoltPos=new Float32Array(N*2*2*3*2);r3eBoltCol=new Float32Array(r3eBoltPos.length)
 const idx=[]
 for(let s=0;s<2;s++)for(let i=0;i<N-1;i++){const o=(s*N+i)*2;idx.push(o,o+1,o+2,o+1,o+3,o+2)}
 geo.setAttribute('position',new THREE.BufferAttribute(r3eBoltPos,3))
 geo.setAttribute('color',new THREE.BufferAttribute(r3eBoltCol,3))
 geo.setIndex(idx);geo.userData.N=N
 const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:0,blending:THREE.AdditiveBlending,
  depthWrite:false,fog:false,toneMapped:false,side:THREE.DoubleSide}))
 m.frustumCulled=false;m.renderOrder=-30;m.visible=false
 return m
}
function r3eStrike(){
 const g=r3eBolt.geometry,N=g.userData.N,rnd=Math.random
 const D=r3Cam.dist||1200
 // base: a point on the ground that projects into the upper band of the screen, so the bolt rises past the top edge
 const nx=(rnd()<.5?-1:1)*(.25+rnd()*.6),ny=.62+rnd()*.2,cp=r3Camera.position
 const v=r3eS.v||(r3eS.v=new THREE.Vector3());v.set(nx,ny,.5).unproject(r3Camera)
 const dy=v.y-cp.y,tt=dy<-1e-4?-cp.y/dy:1
 const bx=cp.x+(v.x-cp.x)*tt,bz=cp.z+(v.z-cp.z)*tt
 const dist=Math.hypot(bx-cp.x,bz-cp.z)
 const top=dist*.55,len=top/(N-1)
 let x=bx
 const P=r3eBoltPos,C=r3eBoltCol
 const W=[dist*.03,dist*.008]
 const col=[[.35,.45,.8],[1,1,1]]
 for(let s=0;s<2;s++){
  x=bx;let jr=r3eRng((rnd()*1e9)|0)
  if(s===0)r3eS.lastX=0
  for(let i=0;i<N;i++){
   const y=top-i*len
   if(s===0){x+=(jr()-.5)*dist*.12;r3eS.bx=r3eS.bx||[];r3eS.bx[i]=x}else x=r3eS.bx[i]
   const o=(s*N+i)*2*3,w=W[s]*(1-i/N*.5)*(i===0?.3:1)
   P[o]=x-w;P[o+1]=y;P[o+2]=bz;P[o+3]=x+w;P[o+4]=y;P[o+5]=bz
   const f=i===N-1?.2:1
   for(let k=0;k<2;k++){C[o+k*3]=col[s][0]*f;C[o+k*3+1]=col[s][1]*f;C[o+k*3+2]=col[s][2]*f}
  }
 }
 g.attributes.position.needsUpdate=true;g.attributes.color.needsUpdate=true
 r3eS.flashT=0;r3eBolt.visible=true
}

function r3eInit(scene){
 if(r3eGroup)return
 r3eS.tint=new THREE.Color();r3eS.tintT=new THREE.Color();r3eS.drift=new THREE.Vector2()
 r3eS.hemiC=new THREE.Color();r3eS.hemiG=new THREE.Color();r3eS.sunC=new THREE.Color();r3eS.fogC=new THREE.Color()
 r3eS.tmp=new THREE.Color();r3eS.flashCol=new THREE.Color('#cfe0ff')
 r3eGroup=new THREE.Group();r3eGroup.name='weather';r3eGroup.visible=false
 r3Root.add(r3eGroup)
 // rain
 r3eRain=new THREE.Mesh(r3eMakeQuads(r3eMax.rain,777,'rain'),new THREE.ShaderMaterial({
  uniforms:{uTime:{value:0},uAmt:{value:0},uOp:{value:.42},uLen:{value:.05},uWid:{value:1.3},uCenter:{value:new THREE.Vector2()},
   uDrift:{value:new THREE.Vector2()},uRes:{value:new THREE.Vector2(1280,760)},uBox:{value:new THREE.Vector3(1800,700,1600)},
   uVel:{value:new THREE.Vector3(120,-1000,60)},uCol:{value:new THREE.Color('#c4d6e6')}},
  vertexShader:r3eRainV,fragmentShader:r3eRainF,transparent:true,depthWrite:false,fog:false,side:THREE.DoubleSide}))
 r3eRain.frustumCulled=false;r3eRain.renderOrder=10;r3eRain.visible=false
 r3eSplash=new THREE.Mesh(r3eMakeQuads(r3eMax.splash,555,'spl'),new THREE.ShaderMaterial({
  uniforms:{uTime:{value:0},uAmt:{value:0},uOp:{value:.55},uRate:{value:1.7},uCenter:{value:new THREE.Vector2()},
   uDrift:{value:new THREE.Vector2()},uRes:{value:new THREE.Vector2(1280,760)},uBox:{value:new THREE.Vector3(1500,0,1300)},
   uCol:{value:new THREE.Color('#d6e6f2')}},
  vertexShader:r3eSplV,fragmentShader:r3eSplF,transparent:true,depthWrite:false,fog:false,side:THREE.DoubleSide}))
 r3eSplash.frustumCulled=false;r3eSplash.renderOrder=5;r3eSplash.visible=false
 r3eGroup.add(r3eRain,r3eSplash)
 // flake kinds
 const mk=(key,n,shape,add)=>{const p=r3eMakePoints(n,shape,add);r3eKindsPts[key]=p;r3eGroup.add(p)}
 mk('snow',r3eMax.snow,0,false);mk('ash',r3eMax.ash,0,false);mk('ember',r3eMax.ember,1,true);mk('petal',r3eMax.petal,2,false)
 r3eBolt=r3eBoltBuild();r3eGroup.add(r3eBolt)
 // fog banks
 const cv=document.createElement('canvas');cv.width=cv.height=128
 const g=cv.getContext('2d'),rnd=r3eRng(31)
 for(let i=0;i<9;i++){
  const x=24+rnd()*80,y=24+rnd()*80,r=26+rnd()*30,gr=g.createRadialGradient(x,y,0,x,y,r)
  gr.addColorStop(0,'rgba(255,255,255,.55)');gr.addColorStop(1,'rgba(255,255,255,0)')
  g.fillStyle=gr;g.fillRect(0,0,128,128)
 }
 r3eMistTex=new THREE.CanvasTexture(cv)
 const pg=new THREE.PlaneGeometry(1500,1500);pg.rotateX(-Math.PI/2)
 for(let i=0;i<r3eMax.sheets;i++){
  const m=new THREE.Mesh(pg,new THREE.MeshBasicMaterial({map:r3eMistTex,transparent:true,opacity:0,depthWrite:false,fog:false,color:0xffffff}))
  m.renderOrder=4;m.visible=false;m.frustumCulled=false
  r3eSheets.push({mesh:m,ox:rnd()*4000,oz:rnd()*4000,vx:(rnd()-.3)*22,vz:(rnd()-.5)*14,h:14+rnd()*40,rot:(rnd()-.5)*.03,base:.5+rnd()*.5})
  r3eGroup.add(m)
 }
 r3eS.ready=true
}

// ---------- run ----------
function r3eSetTarget(kind,out,k0,w){ // out = tgt array; blend toward kind by w
 const K=r3eKinds[kind]||r3eKinds.clear
 for(let i=0;i<r3eP.N;i++)out[i]=k0?(i===r3eP.dark?1:0)+(K.v[i]-(i===r3eP.dark?1:0))*w:K.v[i]
}

function r3eBegin(stage){
 if(!r3eS.ready)return
 r3eS.stage=stage
 // seeded ambient variant for this run
 r3eS.seed=(Date.now()^(Math.random()*1e9))>>>0
 const rnd=r3eRng(r3eS.seed),tbl=r3eLook(stage,'weather.amb',r3eAmb)||r3eAmb[0]
 r3eS.evBase=typeof r3wStageBase==='function'?r3wStageBase(stage):stage
 r3eS.evOv=typeof r3wStageGet==='function'?r3wStageGet(stage,'weather.ev')||null:null
 let tot=0;for(const e of tbl)tot+=e[1]
 let x=rnd()*tot,pick=tbl[0][0]
 for(const e of tbl){x-=e[1];if(x<=0){pick=e[0];break}}
 r3eS.variant=pick
 r3eS.force=null;r3eS.flash=0;r3eS.flashT=99;r3eS.strikeIn=3+rnd()*4;r3eS.drift.set(0,0);r3eS.gust=0
 // snap to ambient straight away (no fade-in at run start)
 if(!r3eKinds[pick])pick="clear"
 r3eS.variant=pick
 const K=r3eKinds[pick];r3eS.cur.set(K.v);r3eS.tgt.set(K.v);r3eS.tint.set(K.c);r3eS.tintT.set(K.c)
 // per-stage particle styling
 const ps=r3eKindsPts
 const sty=r3eLook(stage,'weather.style',r3eSty)||{}
 for(const k in sty)if(ps[k]&&sty[k])r3eStyle(ps[k],sty[k][0],sty[k][1],sty[k][2])
 const L=typeof r3kLook!=='undefined'&&r3eLook(stage,'sky',r3kLook)
 const mc=new THREE.Color(L?L.mist:'#cfe6dc')
 for(const s of r3eSheets)s.mesh.material.color.copy(mc)
 // cache stage base lighting
 const st=r3Stages[stage]||r3Stages[0]
 r3eS.hemiC.set(st.hemiSky);r3eS.hemiG.set(st.hemiGround);r3eS.sunC.set(st.sun);r3eS.fogC.set(st.fog)
 r3eGroup.visible=true
 r3eS.dbg=window.r3eDebug=window.r3eDebug||{}
 window.r3eDebug.variant=pick;window.r3eDebug.seed=r3eS.seed
}

function r3eEnd(){
 if(!r3eS.ready)return
 r3eGroup.visible=false
 r3eBolt.visible=false
 // restore the exact stage lighting and fog colour
 try{
  const st=r3Stages[r3eS.stage]||r3Stages[0]
  r3Hemi.color.set(st.hemiSky);r3Hemi.groundColor.set(st.hemiGround);r3Hemi.intensity=st.hemi
  r3Sun.color.set(st.sun);r3Sun.intensity=st.sunI
  if(r3Scene&&r3Scene.fog)r3Scene.fog.color.set(st.fog)
 }catch(e){}
 for(const k in r3eKindsPts)r3eKindsPts[k].visible=false
 r3eRain.visible=false;r3eSplash.visible=false
 r3eS.cur.fill(0);r3eS.cur[r3eP.dark]=1;r3eS.flash=0
}

// Test / debug hook: force a weather kind ('storm', 'blizzard', ...) or null for the normal logic.
function r3eForce(kind){r3eS.force=kind||null}

function r3eKindNow(){
 // returns [kind,weight] for the current game state
 const st=r3eS.stage<=2?r3eS.stage:r3eS.evBase|0
 if(r3eS.force)return [r3eS.force,1]
 let ev=null
 try{ev=run&&run.ev}catch(e){}
 if(ev&&r3eS.evOv&&r3eS.evOv[ev.id]&&r3eKinds[r3eS.evOv[ev.id]])return [r3eS.evOv[ev.id],ev.phase==='warn'?.5:1]
 if(ev&&r3eEv[ev.id]){return [r3eEv[ev.id][st]||r3eEv[ev.id][0],ev.phase==='warn'?.5:1]}
 let b=null
 try{b=typeof boss!=='undefined'&&boss&&!boss.dead}catch(e){}
 if(b)return ['bossdread',1]
 return ['',0]
}

function r3eFrame(dt,t){
 if(!r3eS.ready||!r3On)return
 const S=r3eS,P=r3eP,cur=S.cur,tgt=S.tgt
 const q=r3eQ[r3Gfx.quality]||1
 // ----- target
 const K0=r3eKinds[S.variant]||r3eKinds.clear
 const [ek,ew]=r3eKindNow()
 tgt.set(K0.v);S.tintT.set(K0.c)
 if(ek){
  const K=r3eKinds[ek]
  for(let i=0;i<P.N;i++)tgt[i]=tgt[i]+(K.v[i]-tgt[i])*ew
  S.tintT.set(K0.c).lerp(S.tmp.set(K.c),ew)
  // a storm kind that is already ambient keeps the stronger one
 }
 const k=1-Math.exp(-dt*2.4)
 for(let i=0;i<P.N;i++)cur[i]+=(tgt[i]-cur[i])*k
 S.tint.lerp(S.tintT,k)
 // ----- wind (slow gusts)
 S.gust+=dt
 const gust=.75+.25*Math.sin(S.gust*.37)+.2*Math.sin(S.gust*1.31+1.7)
 const wind=cur[P.wind]*gust
 S.drift.x+=wind*260*dt;S.drift.y+=wind*70*dt
 // ----- lightning
 if(cur[P.flash]>.05&&dt>0){
  if((S.strikeIn-=dt*cur[P.flash])<=0){S.strikeIn=4+Math.random()*7;r3eStrike()}
 }
 if(S.flashT<5){
  S.flashT+=dt
  const ft=S.flashT,e1=Math.exp(-ft*16),e2=ft>.13?Math.exp(-(ft-.13)*6)*.8:0
  S.flash=Math.max(e1,e2)*(ft<2?1:0)
  if(ft>1.4){S.flash=0;S.flashT=99;r3eBolt.visible=false}
  r3eBolt.material.opacity=Math.min(1,S.flash*1.4)
 }else S.flash=0
 // ----- lighting (absolute, from the cached stage base)
 const st=r3Stages[S.stage]||r3Stages[0],dk=cur[P.dark],ti=cur[P.tint],fl=S.flash
 r3Hemi.intensity=st.hemi*dk*(1+fl*1.7)
 r3Sun.intensity=st.sunI*dk*(1+fl*.9)
 r3Hemi.color.copy(S.hemiC).lerp(S.tint,Math.min(1,ti*.55)).lerp(S.flashCol,fl*.4)
 r3Hemi.groundColor.copy(S.hemiG)
 r3Sun.color.copy(S.sunC).lerp(S.tint,Math.min(1,ti*.4))
 const fg=r3Scene.fog
 if(fg){
  fg.color.copy(S.fogC).lerp(S.tint,Math.min(.85,ti*1.1)).lerp(S.flashCol,fl*.3)
  const fb=cur[P.fog]
  fg.near*=1-fb*.22;fg.far*=1-fb*.3
 }
 // ----- particles
 const cx=r3Cam.x,cz=r3Cam.y
 const dbh=r3Renderer.domElement.height||760,scale=dbh/(2*Math.tan(r3Cam.fov*Math.PI/360))
 const rain=cur[P.rain],tm=r3Time
 // rain + splashes
 {const on=rain>.01&&q>0
  r3eRain.visible=on;r3eSplash.visible=on&&r3Gfx.quality!=='low'
  if(on){
   const u=r3eRain.material.uniforms
   u.uTime.value=tm;u.uAmt.value=rain*q;u.uCenter.value.set(cx,cz);u.uDrift.value.copy(S.drift)
   u.uVel.value.set(wind*260,-1000,wind*70);u.uRes.value.set(r3Renderer.domElement.width,dbh)
   u.uWid.value=Math.max(1,dbh/760*1.5)
   u.uOp.value=.3+.22*Math.min(1,rain)
   const us=r3eSplash.material.uniforms
   us.uTime.value=tm;us.uAmt.value=rain*q;us.uCenter.value.set(cx,cz)
   us.uRes.value.set(r3Renderer.domElement.width,dbh)
  }
 }
 // flake kinds
 const setPts=(key,amt,vel,sway,op,spin)=>{
  const p=r3eKindsPts[key],on=amt>.01
  p.visible=on
  if(!on)return
  const u=p.material.uniforms
  u.uTime.value=tm;u.uAmt.value=amt*q;u.uScale.value=scale;u.uCenter.value.set(cx,cz);u.uDrift.value.copy(S.drift)
  u.uVel.value.set(vel[0],vel[1],vel[2]);u.uSway.value=sway;u.uOp.value=op;u.uSpin.value=spin
 }
 setPts('snow',cur[P.snow],[0,-85,0],24+wind*16,.9,0)
 setPts('ash',cur[P.ash],[0,-26,0],70+cur[P.ash]*60,.55,0)
 setPts('ember',cur[P.ember],[0,70,0],40,.7,0)
 setPts('petal',cur[P.petal],[0,-50,0],55,.9,2.2)
 // gold shimmer for thief: tint ember colours via material colour is per-attribute; handled by tint of glow
 // fog banks
 const fb=cur[P.fog],S2=1500,nSheets=r3Gfx.quality==='low'?3:r3eSheets.length
 for(let i=0;i<r3eSheets.length;i++){
  const s=r3eSheets[i],m=s.mesh
  if(i>=nSheets||fb<.03){m.visible=false;continue}
  m.visible=true
  let dx=s.ox+s.vx*tm+S.drift.x*.15-cx,dz=s.oz+s.vz*tm+S.drift.y*.15-cz
  dx=((dx%S2)+S2*1.5)%S2-S2*.5;dz=((dz%S2)+S2*1.5)%S2-S2*.5
  m.position.set(cx+dx,s.h,cz+dz);m.rotation.y+=s.rot*dt
  const d=Math.max(Math.abs(dx),Math.abs(dz))/(S2*.5),rr=Math.hypot(dx,dz)
  const hole=Math.min(1,Math.max(0,(rr-300)/420))
  m.material.opacity=Math.min(.4,fb*.4)*s.base*Math.min(1,Math.max(0,(1-d)*3))*hole
 }
}

r3Layer({name:'weather',order:-50,init:r3eInit,begin:r3eBegin,frame:r3eFrame,end:r3eEnd})
