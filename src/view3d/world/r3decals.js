// r3decals.js: ground trails (footprints, leaves, hoofprints, dash skids) and lingering battle scars (scorch,
// quake cracks, frost rime, ink stains) that fade away (prefix r3d). Two instanced quad meshes, one atlas painted at
// init, one shader. Everything lies at y=.45, under the 'under' paint plane (y=.6, renderOrder 1) so telegraphs,
// zones and the paint layer always stay on top. Reads game state only.
const r3dTrailN=560,r3dScarN=200
const r3dTile={foot:0,hoof:1,leaf:2,skid:3,scorch:4,crack:5,ink:6,rime:7,scorch2:8,crack2:9,leaf2:10,scuff:11}
// per stage: dark print colour, light rim/rime colour, scar soot, ink, fresh-scorch glow, leaf colours
const r3dPal=[
 {dark:'#0d2220',light:'#a9cdb8',soot:'#0a0807',ink:'#0b1719',glow:'#ff7a30',leaves:['#6fa05a','#8fb35a','#b8ac52','#4f8348','#a08a46'],print:.62},
 {dark:'#0a0504',light:'#8a6350',soot:'#070403',ink:'#1a0c09',glow:'#ff5a1a',leaves:['#5a3a24','#7a4524'],print:.6},
 {dark:'#1a2046',light:'#e2ecff',soot:'#05060f',ink:'#0a0c20',glow:'#8ab4ff',leaves:[],print:.75}
]
let r3dTrail=null,r3dScar=null,r3dMat=null,r3dTex=null,r3dGroup=null,r3dBase=null
let r3dT=0,r3dTi=0,r3dSi=0,r3dPal0=r3dPal[0]
// The run's palette (stage contract, SPEC3D Wave 7: art.decals over the base stage's, colour-shifted) and whether the
// hero tramples leaves (base stage 0 or art.decals.trample). Resolved once in begin.
let r3dPalNow=r3dPal[0],r3dTrample=true
let r3dCols=null
const r3dC=new THREE.Color()
// hero trail state
let r3dHx=0,r3dHz=0,r3dHa=0,r3dHs=1,r3dHok=false,r3dKx=0,r3dKz=0,r3dKa=0,r3dKok=false
const r3dSeenV=new WeakSet(),r3dSeenZ=new WeakSet(),r3dSeenH=new WeakSet(),r3dFrozen=new WeakSet(),r3dDead=new WeakSet()
const r3dWalk=new Map()
const r3dElites=[]
let r3dFrame=0,r3dScarsNow=0
const r3dRecent=[]   // last scars {x,z,tile,t}
let r3dDirtyT=false,r3dDirtyS=false

function r3dRng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s>>>=0;s^=s>>>17;s^=s<<5;s>>>=0;return s/4294967296}}

// ---------- atlas (4x4 tiles of 128; R = dark mask, G = light mask, B = glow mask) ----------
function r3dPaintAtlas(){
 const S=128,cv=document.createElement('canvas');cv.width=cv.height=S*4
 const g=cv.getContext('2d')
 g.fillStyle='#000';g.fillRect(0,0,S*4,S*4)
 g.globalCompositeOperation='lighter'
 const RC=['255,0,0','0,255,0','0,0,255']
 const blob=(cx,cy,rx,ry,ch,a,rot)=>{
  g.save();g.translate(cx,cy);g.rotate(rot||0);g.scale(1,ry/rx)
  const gr=g.createRadialGradient(0,0,0,0,0,rx)
  gr.addColorStop(0,'rgba('+RC[ch]+','+a+')');gr.addColorStop(.55,'rgba('+RC[ch]+','+a*.55+')');gr.addColorStop(1,'rgba('+RC[ch]+',0)')
  g.fillStyle=gr;g.beginPath();g.arc(0,0,rx,0,6.2832);g.fill();g.restore()
 }
 const tile=(i,fn,blur)=>{
  const ox=(i%4)*S,oy=Math.floor(i/4)*S
  g.save();g.beginPath();g.rect(ox+2,oy+2,S-4,S-4);g.clip();g.translate(ox+S/2,oy+S/2)
  if(blur)g.filter='blur('+blur+'px)'
  fn();g.restore()
 }
 const R=r3dRng(7)
 // 0 footprint: soft cloth boot sole (toe up)
 tile(0,()=>{
  const sole=(sc,ch,a,dx,dy)=>{
   g.fillStyle='rgba('+RC[ch]+','+a+')';g.beginPath()
   g.moveTo(dx,-46*sc+dy)
   g.bezierCurveTo(16*sc+dx,-40*sc+dy,19*sc+dx,-12*sc+dy,12*sc+dx,6*sc+dy)
   g.bezierCurveTo(10*sc+dx,22*sc+dy,15*sc+dx,36*sc+dy,7*sc+dx,46*sc+dy)
   g.bezierCurveTo(0*sc+dx,50*sc+dy,-9*sc+dx,48*sc+dy,-10*sc+dx,38*sc+dy)
   g.bezierCurveTo(-13*sc+dx,22*sc+dy,-9*sc+dx,6*sc+dy,-13*sc+dx,-10*sc+dy)
   g.bezierCurveTo(-18*sc+dx,-30*sc+dy,-10*sc+dx,-42*sc+dy,dx,-46*sc+dy);g.fill()
  }
  g.filter='blur(1.2px)';sole(1.1,1,.75,2.4,2.4)
  g.globalCompositeOperation='source-over';g.fillStyle='#000';g.filter='blur(.6px)';sole(1.0,0,1,0,0)
  g.globalCompositeOperation='lighter';g.filter='blur(1.4px)';sole(1,0,.95,0,0)
  g.filter='blur(3px)';sole(.8,0,.35,0,0)
 })
 // 1 hoof: horseshoe imprint (toe up, opening at the back)
 tile(1,()=>{
  g.filter='blur(1.4px)'
  g.lineCap='round'
  g.strokeStyle='rgba(0,255,0,.7)';g.lineWidth=9;g.beginPath();g.ellipse(2,2,19,24,0,.7,2.45,true);g.stroke()
  g.strokeStyle='rgba(255,0,0,.95)';g.lineWidth=11;g.beginPath();g.ellipse(0,0,19,24,0,.7,2.45,true);g.stroke()
  g.filter='blur(4px)';g.fillStyle='rgba(255,0,0,.4)';g.beginPath();g.ellipse(0,-6,14,16,0,0,6.3);g.fill()
 })
 // 2,10 leaves
 const leaf=(i,w,bend)=>tile(i,()=>{
  g.filter='blur(.8px)'
  g.fillStyle='rgba(255,0,0,.95)';g.beginPath();g.moveTo(0,-54)
  g.quadraticCurveTo(w+bend,-8,bend*.4,50);g.quadraticCurveTo(-w+bend,-8,0,-54);g.fill()
  g.strokeStyle='rgba(0,255,0,.55)';g.lineWidth=2.4;g.beginPath();g.moveTo(0,-46);g.quadraticCurveTo(bend*.8,0,bend*.3,52);g.stroke()
 })
 leaf(2,17,4);leaf(10,25,-8)
 // 3 skid: two drag grooves with a dust smear
 tile(3,()=>{
  const gr=g.createLinearGradient(0,-60,0,60)
  gr.addColorStop(0,'rgba(255,0,0,0)');gr.addColorStop(.25,'rgba(255,0,0,.9)');gr.addColorStop(1,'rgba(255,0,0,.55)')
  g.filter='blur(2.2px)';g.fillStyle=gr
  g.fillRect(-22,-56,7,114);g.fillRect(15,-56,7,114)
  g.filter='blur(7px)';blob(0,12,24,52,0,.35)
  g.filter='blur(1.2px)'
  for(let i=0;i<46;i++){const x=(R()-.5)*54,y=-30+R()*80;blob(x,y,1.6+R()*2.6,1.6+R()*2.6,R()<.4?1:0,.7,0)}
 })
 // 4,8 scorch
 const scorch=(i,seed)=>tile(i,()=>{
  const r=r3dRng(seed);g.filter='blur(4px)'
  blob(0,0,60,60,0,.55,0)
  for(let k=0;k<16;k++){const a=r()*6.283,d=14+r()*28;blob(Math.cos(a)*d,Math.sin(a)*d,10+r()*18,8+r()*14,0,.5,r()*3)}
  g.filter='blur(1px)'
  for(let k=0;k<20;k++){const a=r()*6.283,d=30+r()*26;g.strokeStyle='rgba(255,0,0,'+(.2+r()*.3)+')';g.lineWidth=1+r()*2.4
   g.beginPath();g.moveTo(Math.cos(a)*d*.55,Math.sin(a)*d*.55);g.lineTo(Math.cos(a+.1)*d,Math.sin(a+.1)*d);g.stroke()}
  g.filter='blur(3px)'
  blob(0,0,38,38,0,.5,0)
  blob(0,0,34,34,2,.9,0)
  for(let k=0;k<7;k++){const a=r()*6.283,d=6+r()*22;blob(Math.cos(a)*d,Math.sin(a)*d,6+r()*10,6+r()*10,2,.55,0)}
  g.filter='blur(1.4px)'
  for(let k=0;k<40;k++){const a=r()*6.283,d=8+r()*38;blob(Math.cos(a)*d,Math.sin(a)*d,1.3+r()*2.2,1.3+r()*2.2,1,.3+r()*.25,0)}
 })
 scorch(4,11);scorch(8,29)
 // 5,9 radial cracks
 const crack=(i,seed,n)=>tile(i,()=>{
  const r=r3dRng(seed)
  const line=(ch,off,wm,am)=>{
   const rr=r3dRng(seed)
   for(let k=0;k<n;k++){
    let a=k*6.283/n+(rr()-.5)*.5,x=0,y=0,w=(3.6+rr()*1.6)*wm
    const len=36+rr()*24;let d=0
    while(d<len){
     const st=7+rr()*8;a+=(rr()-.5)*.7;const nx=x+Math.cos(a)*st,ny=y+Math.sin(a)*st
     g.strokeStyle='rgba('+RC[ch]+','+am*(1-d/len*.55)+')';g.lineWidth=Math.max(.7,w*(1-d/len));g.lineCap='round'
     g.beginPath();g.moveTo(x+off,y+off);g.lineTo(nx+off,ny+off);g.stroke()
     if(rr()<.3&&d>8){ // branch
      const ba=a+(rr()<.5?-1:1)*(.6+rr()*.6),bl=10+rr()*16
      g.lineWidth=Math.max(.6,w*.45*(1-d/len));g.beginPath();g.moveTo(nx+off,ny+off);g.lineTo(nx+off+Math.cos(ba)*bl,ny+off+Math.sin(ba)*bl);g.stroke()
     }
     x=nx;y=ny;d+=st
    }
   }
  }
  g.filter='blur(.7px)';line(1,1.3,.8,.14);line(0,0,1.3,.98)
  g.filter='blur(5px)';blob(0,0,17,17,0,.75,0)
  g.filter='blur(2px)';blob(0,0,34,34,0,.25,0)
 })
 crack(5,41,9);crack(9,77,6)
 // 6 ink stain
 tile(6,()=>{
  g.filter='blur(2.5px)'
  for(let k=0;k<9;k++){const a=R()*6.283,d=R()*20;blob(Math.cos(a)*d,Math.sin(a)*d,14+R()*20,12+R()*16,0,.85,R()*3)}
  g.filter='blur(1.1px)'
  for(let k=0;k<26;k++){const a=R()*6.283,d=30+R()*28;blob(Math.cos(a)*d,Math.sin(a)*d,1.8+R()*5,1.8+R()*5,0,.85,0)}
  for(let k=0;k<12;k++){const a=R()*6.283,d=22+R()*30;g.strokeStyle='rgba(255,0,0,.75)';g.lineWidth=1.5+R()*3
   g.beginPath();g.moveTo(Math.cos(a)*18,Math.sin(a)*18);g.lineTo(Math.cos(a+.06)*d,Math.sin(a+.06)*d);g.stroke()}
 })
 // 7 frost rime: six feathered arms in the light channel
 tile(7,()=>{
  g.filter='blur(5px)';blob(0,0,52,52,1,.28,0)
  g.filter='blur(.9px)';g.lineCap='round'
  for(let k=0;k<6;k++){
   g.save();g.rotate(k*Math.PI/3+.2)
   g.strokeStyle='rgba(0,255,0,.9)';g.lineWidth=3;g.beginPath();g.moveTo(0,0);g.lineTo(0,-54);g.stroke()
   for(let j=1;j<5;j++){
    const y=-j*10.5,l=15-j*2.2;g.lineWidth=1.8
    g.beginPath();g.moveTo(0,y);g.lineTo(l,y-l*.8);g.moveTo(0,y);g.lineTo(-l,y-l*.8);g.stroke()
   }
   g.restore()
  }
  g.filter='blur(1px)'
  for(let k=0;k<30;k++){const a=R()*6.283,d=R()*54;blob(Math.cos(a)*d,Math.sin(a)*d,1.4+R()*2,1.4+R()*2,1,.6,0)}
 })
 // 11 scuff: soft ash/dust smudge with specks
 tile(11,()=>{
  g.filter='blur(6px)';blob(0,0,40,30,0,.45,.3)
  g.filter='blur(1.2px)'
  for(let k=0;k<30;k++){const a=R()*6.283,d=R()*40;blob(Math.cos(a)*d,Math.sin(a)*d*.7,1.4+R()*3,1.4+R()*3,R()<.3?1:0,.6,0)}
 })
 const tx=new THREE.CanvasTexture(cv)
 tx.encoding=THREE.LinearEncoding;tx.generateMipmaps=true;tx.minFilter=THREE.LinearMipmapLinearFilter;tx.magFilter=THREE.LinearFilter
 tx.anisotropy=4;tx.needsUpdate=true
 return tx
}

// ---------- instanced meshes ----------
const r3dVert=`
attribute vec4 aPD;
attribute vec2 aSz;
attribute vec4 aInfo;
attribute vec4 aTint;
uniform float uT;
varying vec2 vUv;
varying vec3 vTint;
varying float vA;
varying float vGlow;
#include <fog_pars_vertex>
void main(){
 float age=uT-aInfo.x;
 float k=age/aInfo.y;
 float a=aInfo.z*(1.-smoothstep(.35,1.,k))*min(1.,age*9.);
 if(k<0.||k>=1.||a<.004){gl_Position=vec4(2.,2.,2.,1.);vA=0.;vUv=vec2(0.);vTint=vec3(0.);vGlow=0.;return;}
 vec2 f=aPD.zw;vec2 r=vec2(-f.y,f.x);
 vec2 loc=position.xy*aSz;loc.x*=aTint.w;
 vec2 w=aPD.xy+r*loc.x+f*loc.y;
 vec4 mvPosition=modelViewMatrix*vec4(w.x,0.,w.y,1.);
 gl_Position=projectionMatrix*mvPosition;
 float t=aInfo.w;float col=mod(t,4.);float row=floor(t/4.);
 vec2 uvq=clamp(uv,.01,.99);
 vUv=vec2((col+uvq.x)*.25,(3.-row+uvq.y)*.25);
 vTint=aTint.rgb;vA=a;
 vGlow=(t==4.||t==8.)?clamp(1.-age/2.6,0.,1.):0.;
 #include <fog_vertex>
}`
const r3dFrag=`
uniform sampler2D uAtlas;
uniform vec3 uLight;
uniform vec3 uGlow;
varying vec2 vUv;
varying vec3 vTint;
varying float vA;
varying float vGlow;
#include <fog_pars_fragment>
void main(){
 if(vA<=0.)discard;
 vec3 m=texture2D(uAtlas,vUv).rgb;
 float aD=m.r,aL=m.g;
 float a=clamp(aD+aL,0.,1.);
 vec3 col=(vTint*aD+uLight*aL)/max(aD+aL,.001);
 float gl=m.b*vGlow;
 col=mix(col,uGlow,clamp(gl*.8,0.,.7));
 a=max(a,gl*.5);
 gl_FragColor=vec4(col,a*vA);
 if(gl_FragColor.a<.004)discard;
 #include <tonemapping_fragment>
 #include <encodings_fragment>
 #include <fog_fragment>
}`
function r3dMake(n,order){
 const geo=new THREE.InstancedBufferGeometry()
 geo.index=r3dBase.index
 geo.setAttribute('position',r3dBase.attributes.position)
 geo.setAttribute('uv',r3dBase.attributes.uv)
 const mk=(sz,name)=>{const a=new THREE.InstancedBufferAttribute(new Float32Array(n*sz),sz);a.setUsage(THREE.DynamicDrawUsage);geo.setAttribute(name,a);return a}
 const o={n,geo,pd:mk(4,'aPD'),sz:mk(2,'aSz'),info:mk(4,'aInfo'),tint:mk(4,'aTint')}
 o.info.array.fill(0)
 for(let i=0;i<n;i++)o.info.array[i*4]=-1e6
 geo.instanceCount=n
 o.mesh=new THREE.Mesh(geo,r3dMat)
 o.mesh.frustumCulled=false;o.mesh.renderOrder=.5;o.mesh.position.y=.45
 r3dGroup.add(o.mesh)
 return o
}
function r3dInit(){
 r3dBase=new THREE.PlaneGeometry(1,1)
 r3dTex=r3dPaintAtlas()
 r3dMat=new THREE.ShaderMaterial({
  uniforms:THREE.UniformsUtils.merge([THREE.UniformsLib.fog,{uT:{value:0},uAtlas:{value:r3dTex},
   uLight:{value:new THREE.Color('#ffffff')},uGlow:{value:new THREE.Color('#ff7a30')}}]),
  vertexShader:r3dVert,fragmentShader:r3dFrag,fog:true,transparent:true,depthWrite:false,depthTest:true,
  polygonOffset:true,polygonOffsetFactor:-4,polygonOffsetUnits:-4
 })
 r3dGroup=new THREE.Group();r3dGroup.name='r3d'
 r3Root.add(r3dGroup)
 r3dTrail=r3dMake(r3dTrailN);r3dScar=r3dMake(r3dScarN)
}

function r3dPut(set,x,z,dx,dz,w,h,life,alpha,tile,col,flip){
 const i=set===r3dTrail?(r3dTi=(r3dTi+1)%set.n):(r3dSi=(r3dSi+1)%set.n)
 const l=Math.hypot(dx,dz)||1
 const pd=set.pd.array,sz=set.sz.array,inf=set.info.array,tn=set.tint.array
 pd[i*4]=x;pd[i*4+1]=z;pd[i*4+2]=dx/l;pd[i*4+3]=dz/l
 sz[i*2]=w;sz[i*2+1]=h
 inf[i*4]=r3dT;inf[i*4+1]=life;inf[i*4+2]=alpha;inf[i*4+3]=tile
 tn[i*4]=col.r;tn[i*4+1]=col.g;tn[i*4+2]=col.b;tn[i*4+3]=flip
 if(set===r3dTrail)r3dDirtyT=true;else r3dDirtyS=true
}
function r3dScarPut(x,z,size,life,alpha,tile,col,rot){
 // merge duplicate scars of the same kind that land almost on top of each other within a second
 for(let i=0;i<r3dRecent.length;i++){
  const q=r3dRecent[i]
  if(q.tile===tile&&r3dT-q.t<1.2&&Math.abs(q.x-x)<size*.25&&Math.abs(q.z-z)<size*.25)return
 }
 const q=r3dRecent[r3dScarsNow%12]||(r3dRecent[r3dScarsNow%12]={x:0,z:0,tile:0,t:0})
 q.x=x;q.z=z;q.tile=tile;q.t=r3dT;r3dScarsNow++
 r3dPut(r3dScar,x,z,Math.cos(rot),Math.sin(rot),size,size,life,alpha,tile,col,Math.random()<.5?-1:1)
}
function r3dResetSet(set){
 const inf=set.info.array
 for(let i=0;i<set.n;i++){inf[i*4]=-1e6;inf[i*4+1]=1}
 set.info.needsUpdate=true
}

// ---------- spawning logic ----------
function r3dQ(){return r3Gfx.quality==='low'?0:r3Gfx.quality==='medium'?1:2}
function r3dHero(dt){
 const q=r3dQ();if(q===0||typeof p==='undefined'||!p)return
 const x=p.x,z=p.y
 if(!r3dHok||Math.hypot(x-r3dHx,z-r3dHz)>320){r3dHx=x;r3dHz=z;r3dHok=true;r3dHa=0;return}
 const dx=x-r3dHx,dz=z-r3dHz,d=Math.hypot(dx,dz)
 if(d<.5||dt<=0)return
 const ux=dx/d,uz=dz/d
 const dash=p.dash>0
 const pal=r3dPalNow
 const stride=(q===2?30:46)
 if(dash){
  // long drag marks, one per ~22 units
  r3dHa+=d
  while(r3dHa>=22){
   r3dHa-=22
   const f=1-r3dHa/d,px=r3dHx+dx*Math.min(1,f),pz=r3dHz+dz*Math.min(1,f)
   r3dC.set(pal.dark)
   r3dPut(r3dTrail,px-ux*18,pz-uz*18,ux,uz,50,74,2.4,.42,r3dTile.skid,r3dC,1)
   r3dC.set(pal.dark)
   if(Math.random()<.7)r3dPut(r3dTrail,px+(Math.random()-.5)*26,pz+(Math.random()-.5)*26,ux,uz,40,34,2.0,.4,r3dTile.scuff,r3dC,1)
  }
 }else{
  r3dHa+=d
  while(r3dHa>=stride){
   r3dHa-=stride
   const f=Math.min(1,1-r3dHa/d),px=r3dHx+dx*f,pz=r3dHz+dz*f
   r3dHs=-r3dHs
   const ox=-uz*7*r3dHs,oz=ux*7*r3dHs
   const jx=(Math.random()-.5)*.25,rx=ux-uz*jx,rz=uz+ux*jx
   if(r3dTrample&&pal.leaves.length){
    // damp prints (faint) plus trampled leaves scattered to the sides
    r3dC.set(pal.dark)
    r3dPut(r3dTrail,px+ox,pz+oz,rx,rz,20,38,3.8,.58,r3dTile.foot,r3dC,r3dHs)
    const nl=q===2?1+(Math.random()<.5?1:0):(Math.random()<.5?1:0)
    for(let k=0;k<nl;k++){
     r3dC.set(pal.leaves[(Math.random()*pal.leaves.length)|0])
     const a=Math.random()*6.283,s=9+Math.random()*7
     r3dPut(r3dTrail,px+(Math.random()-.5)*34,pz+(Math.random()-.5)*34,Math.cos(a),Math.sin(a),s*1.1,s*2.6,4.2+Math.random()*1.4,.85,Math.random()<.5?r3dTile.leaf:r3dTile.leaf2,r3dC,Math.random()<.5?-1:1)
    }
   }else{
    r3dC.set(pal.dark)
    r3dPut(r3dTrail,px+ox,pz+oz,rx,rz,21,40,4.3,pal.print,r3dTile.foot,r3dC,r3dHs)
   }
  }
 }
 r3dHx=x;r3dHz=z
}
function r3dFoes(dt){
 const q=r3dQ();if(q===0||typeof foes==='undefined'||dt<=0)return
 r3dFrame++
 const pal=r3dPalNow
 let budget=q===2?8:4
 const cx=r3Cam.x,cz=r3Cam.y
 for(let i=0;i<foes.length;i++){
  const e=foes[i]
  if(!e||e.dead)continue
  // elites and bosses leave ink on death: track them
  if((e.elite||e.boss)&&!r3dDead.has(e)){r3dDead.add(e);if(r3dElites.length<24)r3dElites.push(e)}
  const rider=e.kind==='rider'
  if(!rider&&(q<2||e.boss||e.flying))continue
  if(rider&&e.boss)continue
  const dxc=e.x-cx,dzc=e.y-cz
  if(dxc*dxc+dzc*dzc>640000)continue
  let w=r3dWalk.get(e)
  if(!w){
   if(!rider&&(r3dWalk.size>=26||((e.seed|0)%4!==0)))continue
   if(rider&&r3dWalk.size>=60)continue
   w={x:e.x,z:e.y,a:0,s:1,f:r3dFrame};r3dWalk.set(e,w);continue
  }
  w.f=r3dFrame
  const dx=e.x-w.x,dz=e.y-w.z,d=Math.hypot(dx,dz)
  if(d<.5)continue
  if(d>200){w.x=e.x;w.z=e.y;continue}
  const ux=dx/d,uz=dz/d
  w.a+=d
  const stride=rider?46:44
  while(w.a>=stride&&budget>0){
   w.a-=stride;budget--
   const f=Math.min(1,1-w.a/d),px=w.x+dx*f,pz=w.z+dz*f
   w.s=-w.s
   r3dC.set(pal.dark)
   if(rider){
    const ox=-uz*9*w.s,oz=ux*9*w.s
    r3dPut(r3dTrail,px+ox,pz+oz,ux,uz,26,28,2.8,pal.print*.9,r3dTile.hoof,r3dC,1)
    r3dPut(r3dTrail,px-ox-ux*16,pz-oz-uz*16,ux,uz,26,28,2.8,pal.print*.9,r3dTile.hoof,r3dC,1)
   }else{
    const r=Math.min(20,(e.r||16)*.7)
    r3dPut(r3dTrail,px-uz*5*w.s,pz+ux*5*w.s,ux,uz,r*.8,r*1.5,3,pal.print*.55,r3dTile.foot,r3dC,w.s)
   }
  }
  if(w.a>=stride)w.a=0
  w.x=e.x;w.z=e.y
 }
 // forget foes not seen this frame
 if(r3dWalk.size){for(const [k,v] of r3dWalk)if(v.f!==r3dFrame&&(k.dead||(r3dFrame-v.f)>2))r3dWalk.delete(k)}
 // ink stains from elites and bosses
 for(let i=r3dElites.length-1;i>=0;i--){
  const e=r3dElites[i]
  if(e.dead&&!e.gone){
   r3dC.set(pal.ink)
   const s=Math.min(360,(e.r||20)*(e.boss?7.5:5))
   r3dScarPut(e.x,e.y,s,e.boss?26:18,e.boss?.7:.55,r3dTile.ink,r3dC,Math.random()*6.28)
   r3dElites.splice(i,1)
  }else if(e.dead||e.hp<=0&&e.gone){r3dElites.splice(i,1)}
 }
}
const r3dFire={wine:1,dragonfire:1,embers:.7,scorch:1,sigil:.8,samadhi:.8}
const r3dStormHits=[]
if(typeof gameOn==='function')gameOn('hazard',(type,h)=>{if(type==='storm'&&h&&r3dStormHits.length<16)r3dStormHits.push({x:h.x,y:h.y,r:h.r||70})})
function r3dScars(dt){
 if(typeof artRun==='undefined'||!artRun||dt<=0)return
 const pal=r3dPalNow
 const q=r3dQ(),k=q===1?.7:1
 let budget=5
 const vf=artRun.vfx
 if(vf)for(let i=0;i<vf.length&&budget>0;i++){
  const f=vf[i]
  if(r3dSeenV.has(f))continue
  r3dSeenV.add(f)
  const L=f.look,r=f.r||60
  r3dC.set(pal.soot)
  if(L==='stomp'||L==='collapse'||L==='after'||L==='peak'){
   const s=Math.max(110,Math.min(480,r*2.5))*(L==='peak'?.75:1)
   r3dScarPut(f.x,f.y,s,L==='after'?12:20,L==='after'?.5:.8,Math.random()<.5?r3dTile.crack:r3dTile.crack2,r3dC,Math.random()*6.28);budget--
  }else if(L==='meteor'||L==='pillarFall'||L==='splash'||L==='eclipse'||L==='boom'){
   if(L==='boom'&&f.color==='#7fe3ff')continue
   const s=Math.max(90,Math.min(400,r*(L==='boom'?1.6:2.1)))
   r3dScarPut(f.x,f.y,s,L==='boom'?10:16,L==='boom'?.5:L==='eclipse'?.45:.75,Math.random()<.5?r3dTile.scorch:r3dTile.scorch2,r3dC,Math.random()*6.28);budget--
   if(L==='meteor'||L==='pillarFall'){r3dC.set(pal.soot);r3dScarPut(f.x,f.y,s*1.5,22,.55,r3dTile.crack2,r3dC,Math.random()*6.28)}
  }
 }
 const zs=artRun.zones
 if(zs)for(let i=0;i<zs.length&&budget>0;i++){
  const z=zs[i]
  if(r3dSeenZ.has(z))continue
  r3dSeenZ.add(z)
  const a=r3dFire[z.look]
  if(!a)continue
  r3dC.set(pal.soot)
  r3dScarPut(z.x,z.y,Math.max(70,Math.min(380,(z.r||40)*2.3)),(z.life||2)+10,.62*a*k,Math.random()<.5?r3dTile.scorch:r3dTile.scorch2,r3dC,Math.random()*6.28);budget--
 }
 if(typeof hazards!=='undefined'&&hazards)for(let i=0;i<hazards.length&&budget>0;i++){
  const h=hazards[i]
  if(h.type==='quake'){
   if(r3dSeenH.has(h))continue
   r3dSeenH.add(h);r3dC.set(pal.soot)
   r3dScarPut(h.x,h.y,Math.max(170,Math.min(420,(h.r||40)*5)),24,.85,r3dTile.crack,r3dC,Math.random()*6.28);budget--
  }
 }
 // Mortar ground impacts (queued on actual ground detonation so dome-caught mortars leave no ground scorch).
 while(r3dStormHits.length&&budget>0){
  const h=r3dStormHits.shift()
  r3dC.set(pal.soot)
  r3dScarPut(h.x,h.y,Math.max(70,(h.r||70)*1.6),14,.7,r3dTile.scorch,r3dC,Math.random()*6.28);budget--
 }
 // frost rime under newly frozen foes
 const sick=artRun.sick
 if(sick&&sick.size)for(const e of sick){
  const ice=e.fx&&e.fx.iceT>0
  if(!ice){if(r3dFrozen.has(e))r3dFrozen.delete(e);continue}
  if(r3dFrozen.has(e)||budget<=0)continue
  r3dFrozen.add(e);r3dC.set(pal.light)
  r3dScarPut(e.x,e.y,Math.max(100,(e.r||20)*4.2),12,.75,r3dTile.rime,r3dC,Math.random()*6.28);budget--
 }
}

r3Layer({name:'decals',order:12,
 init(){r3dInit()},
 begin(stage){
  if(!r3dGroup)return
  r3dResetSet(r3dTrail);r3dResetSet(r3dScar)
  r3dT=0;r3dTi=0;r3dSi=0;r3dHok=false;r3dHa=0;r3dScarsNow=0;r3dRecent.length=0;r3dStormHits.length=0
  r3dWalk.clear();r3dElites.length=0
  const SL=typeof r3wStageLook==='function'
  const pal=r3dPalNow=(SL?r3wStageLook(stage,'decals',r3dPal):r3dPal[stage])||r3dPal[0]
  if(!Array.isArray(pal.leaves))pal.leaves=[]
  const tr=SL?r3wStageGet(stage,'decals.trample'):undefined
  r3dTrample=tr!=null?!!tr:(SL?r3wStageBase(stage):stage)===0
  r3dMat.uniforms.uLight.value.set(pal.light);r3dMat.uniforms.uGlow.value.set(pal.glow)
  r3dMat.uniforms.uT.value=0
  r3dGroup.visible=true
  r3dTrail.mesh.visible=r3Gfx.quality!=='low'
 },
 frame(dt,t){
  if(!r3dGroup)return
  const q=r3dQ()
  r3dTrail.mesh.visible=q>0
  if(dt>0)r3dT+=dt
  r3dMat.uniforms.uT.value=r3dT
  r3dDirtyT=r3dDirtyS=false
  if(typeof state!=='undefined'&&state==='running'){
   r3dHero(dt);r3dFoes(dt);r3dScars(dt)
  }
  if(r3dDirtyT){r3dTrail.pd.needsUpdate=r3dTrail.sz.needsUpdate=r3dTrail.info.needsUpdate=r3dTrail.tint.needsUpdate=true}
  if(r3dDirtyS){r3dScar.pd.needsUpdate=r3dScar.sz.needsUpdate=r3dScar.info.needsUpdate=r3dScar.tint.needsUpdate=true}
 },
 end(){
  if(!r3dGroup)return
  r3dGroup.visible=false
  r3dWalk.clear();r3dElites.length=0;r3dHok=false
  r3dResetSet(r3dTrail);r3dResetSet(r3dScar)
 }
})
