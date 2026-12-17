// Mistbound 3D sky layer (prefix r3k): gradient sky dome with sun/moon, ink-wash mountain rings,
// drifting mist sheets and GPU-animated ambient particles (leaves, petals, embers, ash, snow, fireflies).
// Everything animated lives in shaders or in a handful of per-frame transforms: no per-frame allocation.

const r3kLook=[
 // 0 Bamboo Court: hazy jade dusk, pale gold sun
 {top:'#9cc4b8',mid:'#b9d6c4',bot:'#5f8582',haze:'#8fb3a8',
  sunDir:[-.35,.30,-.88],sunCol:'#ffe3a8',sunR:.055,hk:1,halo:.55,haloPow:14,stars:0,
  ink:'#2f4e50',mist:'#cfe6dc',mistA:.11,
  mount:[{f:.62,g:.09,n:'#2f4e50'},{f:.74,g:.12,n:'#46696a'},{f:.86,g:.15,n:'#6b8f8c'},{f:.97,g:.18,n:'#9ab9b0'}],sunN:[.62,.72,.2]},
 // 1 Ember Pass: huge low red sun, smoky ridges
 {top:'#3b1c33',mid:'#d2693d',bot:'#6a2f26',haze:'#e0794a',
  sunDir:[.45,.14,-.88],sunCol:'#ff4f22',sunR:.17,hk:1,halo:.9,haloPow:7,stars:0,
  ink:'#3a1a1d',mist:'#e9a07a',mistA:.11,
  mount:[{f:.62,g:.09,n:'#5e2a28'},{f:.74,g:.12,n:'#84402f'},{f:.86,g:.15,n:'#b0603d'},{f:.97,g:.18,n:'#e08a55'}],sunN:[.45,.8,.5]},
 // 2 Moon Shrine: deep indigo night, haloed moon
 {top:'#070b1f',mid:'#27345c',bot:'#1a2444',haze:'#33446e',
  sunDir:[.3,.42,-.85],sunCol:'#dfe9ff',sunR:.06,hk:1,halo:.75,haloPow:30,stars:1,
  ink:'#10163a',mist:'#8fa6dc',mistA:.11,
  mount:[{f:.62,g:.09,n:'#232d5e'},{f:.74,g:.12,n:'#304081'},{f:.86,g:.15,n:'#475a98'},{f:.97,g:.18,n:'#6b82b8'}],sunN:[-.5,.8,.26]}
]
// Particle recipes per stage. shape: 0 leaf, 1 petal, 2 glow (additive), 3 soft disc.
// vel = world units/s (x, up, z); sway = lateral wobble amplitude; size in world units.
const r3kParts=[
 [{shape:0,n:200,vel:[-18,-34,8],sway:50,size:[12,19],cols:["#8fc07a","#d8c76a"],op:.8,box:[1500,520,1300]},
  {shape:1,n:60,vel:[-12,-22,6],sway:60,size:[12,18],cols:['#ffc3d0','#fff0f2'],op:.95,box:[1500,520,1300]}],
 [{shape:2,n:240,vel:[14,70,-8],sway:30,size:[11,22],cols:['#ff8a3d','#ffd27a'],op:.9,add:1,box:[1500,520,1300]},
  {shape:3,n:90,vel:[24,10,-6],sway:34,size:[8,14],cols:['#7e6a66','#a88f86'],op:.5,box:[1500,420,1300]},
  {shape:1,n:40,vel:[-26,-30,10],sway:60,size:[12,18],cols:['#d8452a','#f08a3a'],op:.95,box:[1500,520,1300]}],
 [{shape:3,n:170,vel:[-9,-30,5],sway:26,size:[7,12],cols:['#ffffff','#d6e6ff'],op:.9,box:[1500,520,1300]},
  {shape:2,n:46,vel:[3,3,-2],sway:70,size:[7,12],cols:['#c8ff8a','#ffe79a'],op:.9,add:1,blink:1,box:[1300,170,1100]},
  {shape:1,n:26,vel:[-14,-24,8],sway:60,size:[8,12],cols:['#ffb7cf','#ffe4ee'],op:.9,box:[1500,520,1300]}]
]

const r3kDomeV=`varying vec3 vD;
void main(){vD=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
const r3kDomeF=`varying vec3 vD;
uniform vec3 uTop,uMid,uBot,uHaze,uSunCol,uSunDir;
uniform float uSunCos,uHalo,uHaloPow,uStars;
float hs(vec3 p){return fract(sin(dot(p,vec3(12.9898,78.233,37.719)))*43758.5453);}
void main(){
 vec3 d=normalize(vD);float h=d.y;
 vec3 col=h>0.?mix(uMid,uTop,pow(h,.55)):mix(uMid,uBot,clamp(-h*2.5,0.,1.));
 col=mix(col,uHaze,exp(-abs(h)*5.)*.55);
 float sd=max(dot(d,normalize(uSunDir)),0.);
 float disc=smoothstep(uSunCos-.0008,uSunCos+.0004,sd);
 col+=uSunCol*(disc*1.6+pow(sd,uHaloPow)*uHalo+pow(sd,3.)*uHalo*.18);
 if(uStars>0.&&h>.02){vec3 g=floor(d*260.);float s=hs(g);if(s>.9965)col+=vec3(.8,.85,1.)*(s-.9965)*260.*smoothstep(.02,.25,h);}
 gl_FragColor=vec4(col,1.);
 #include <tonemapping_fragment>
 #include <encodings_fragment>
}`
const r3kPartV=`attribute vec4 aA;attribute vec3 aC;
uniform float uTime,uSway,uScale,uBlink;uniform vec2 uCenter;uniform vec3 uBox,uVel;
varying vec3 vC;varying float vFade,vAng,vFlip;
void main(){
 float t=uTime*(.65+aA.w*.7);
 vec3 p=vec3(position.x*uBox.x,position.y*uBox.y,position.z*uBox.z)+uVel*t;
 p.x+=sin(t*.7+aA.x*6.283)*uSway;p.z+=cos(t*.6+aA.x*5.1)*uSway;
 p.x=mod(p.x-uCenter.x+uBox.x*.5,uBox.x)-uBox.x*.5;
 p.z=mod(p.z-uCenter.y+uBox.z*.5,uBox.z)-uBox.z*.5;
 float yy=mod(p.y,uBox.y)/uBox.y;
 float fx=abs(p.x)/uBox.x,fz=abs(p.z)/uBox.z;
 vFade=(1.-smoothstep(.34,.5,max(fx,fz)))*smoothstep(0.,.08,yy)*(1.-smoothstep(.82,1.,yy));
 if(uBlink>0.)vFade*=.1+.9*pow(.5+.5*sin(t*2.6*aA.z+aA.x*40.),2.);
 p.x+=uCenter.x;p.z+=uCenter.y;p.y=yy*uBox.y;
 vec4 mv=viewMatrix*vec4(p,1.);
 gl_Position=projectionMatrix*mv;
 gl_PointSize=min(aA.y*uScale/max(-mv.z,1.),48.);
 vAng=aA.x*6.283+t*aA.z*1.6;vFlip=.25+.75*abs(cos(t*aA.z*1.3+aA.x*9.));
 vC=aC;
}`
const r3kPartF=`varying vec3 vC;varying float vFade,vAng,vFlip;
uniform float uOp;uniform int uShape;
void main(){
 vec2 q=(gl_PointCoord-.5)*2.;
 float cs=cos(vAng),sn=sin(vAng);q=vec2(cs*q.x-sn*q.y,sn*q.x+cs*q.y);
 float a;vec3 col=vC;
 if(uShape==0){
  q.x/=max(vFlip,.3);float w=.34*(1.-q.y*q.y)+.001;
  a=(1.-smoothstep(.75,1.,abs(q.x)/w))*step(abs(q.y),.98);
  col*=.78+.3*step(abs(q.x),.07);
 }else if(uShape==1){
  q.x/=max(vFlip,.3);float d=q.x*q.x/.38+q.y*q.y/.9;a=1.-smoothstep(.7,1.,d);
 }else if(uShape==2){
  float l=length(q);a=clamp(1.-l,0.,1.);a=a*a;col=mix(col,vec3(1.,.95,.8),smoothstep(.55,.95,a)*.7);
 }else{
  float l=length(q);a=1.-smoothstep(.35,1.,l);
 }
 a*=uOp*vFade;
 if(a<.01)discard;
 gl_FragColor=vec4(col,a);
 #include <tonemapping_fragment>
 #include <encodings_fragment>
}`

let r3kDome=null,r3kSky=null,r3kGroup=null,r3kMounts=[],r3kSheets=[],r3kPoints=[],r3kMistTex=null,r3kLookNow=null,r3kSun=null,r3kSunTex=null,r3kV=null,r3kDtop=600

function r3kRng(seed){let s=seed>>>0||1;return()=>{s=(s*1664525+1013904223)>>>0;return s/4294967296}}

function r3kInit(scene){
 r3kGroup=new THREE.Group()
 r3kGroup.name='r3k'
 scene.add(r3kGroup)
 r3kSky={top:new THREE.Color(),mid:new THREE.Color(),bot:new THREE.Color(),haze:new THREE.Color(),sunCol:new THREE.Color(),sunDir:new THREE.Vector3()}
 const mat=new THREE.ShaderMaterial({
  uniforms:{uTop:{value:r3kSky.top},uMid:{value:r3kSky.mid},uBot:{value:r3kSky.bot},uHaze:{value:r3kSky.haze},
   uSunCol:{value:r3kSky.sunCol},uSunDir:{value:r3kSky.sunDir},uSunCos:{value:.99},uHalo:{value:.5},uHaloPow:{value:12},uStars:{value:0}},
  vertexShader:r3kDomeV,fragmentShader:r3kDomeF,side:THREE.BackSide,depthWrite:false,depthTest:false,fog:false
 })
 r3kDome=new THREE.Mesh(new THREE.SphereGeometry(6000,32,16),mat)
 r3kDome.renderOrder=-100
 r3kDome.frustumCulled=false
 r3kGroup.add(r3kDome)
 // Soft mist texture: a few fat blobs, edges fade to zero alpha so wrapped sheets never show a border.
 const cv=document.createElement('canvas');cv.width=cv.height=256
 const g=cv.getContext('2d'),rnd=r3kRng(77)
 for(let i=0;i<14;i++){
  const x=40+rnd()*176,y=40+rnd()*176,r=34+rnd()*54,gr=g.createRadialGradient(x,y,0,x,y,r)
  gr.addColorStop(0,'rgba(255,255,255,.55)');gr.addColorStop(1,'rgba(255,255,255,0)')
  g.fillStyle=gr;g.fillRect(0,0,256,256)
 }
 g.globalCompositeOperation='destination-in'
 const em=g.createRadialGradient(128,128,10,128,128,128)
 em.addColorStop(0,'rgba(0,0,0,1)');em.addColorStop(.6,'rgba(0,0,0,.8)');em.addColorStop(1,'rgba(0,0,0,0)')
 g.fillStyle=em;g.fillRect(0,0,256,256)
 r3kMistTex=new THREE.CanvasTexture(cv)
 r3kMistTex.encoding=THREE.sRGBEncoding
}

function r3kBuildMountain(L,idx,seed){
 // Unit ring (radius 1, peak height ~1), scaled every frame to the camera. Base rows fade to alpha 0 so the ridge dissolves into the ground fog.
 const rnd=r3kRng(seed),seg=160,ph=[],fr=[3,5,8,13,22,37],am=[1,.8,.55,.4,.25,.15]
 for(let k=0;k<fr.length;k++)ph.push(rnd()*6.283)
 const pos=new Float32Array((seg+1)*3*3),col=new Float32Array((seg+1)*3*4),idxs=[]
 const c=new THREE.Color(L.n)
 const al=[0,.8,1]
 for(let i=0;i<=seg;i++){
  const th=i/seg*Math.PI*2
  let v=0,tot=0
  for(let k=0;k<fr.length;k++){v+=am[k]*Math.pow(1-Math.abs(Math.sin(fr[k]*th+ph[k])),1.4);tot+=am[k]}
  const h=.3+.7*v/tot*1.35
  const x=Math.sin(th),z=-Math.cos(th),hs=[-.05,h*.35,h],bw=Math.max(0,Math.min(1,(-z-.05)/.45))
  for(let r=0;r<3;r++){
   const o=(i*3+r)*3,o4=(i*3+r)*4
   pos[o]=x;pos[o+1]=hs[r];pos[o+2]=z
   col[o4]=c.r;col[o4+1]=c.g;col[o4+2]=c.b;col[o4+3]=al[r]*bw
  }
  if(i<seg){const a=i*3,b=(i+1)*3;idxs.push(a,b,a+1,b,b+1,a+1,a+1,b+1,a+2,b+1,b+2,a+2)}
 }
 const geo=new THREE.BufferGeometry()
 geo.setAttribute('position',new THREE.BufferAttribute(pos,3))
 geo.setAttribute('color',new THREE.BufferAttribute(col,4))
 geo.setIndex(idxs)
 const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,side:THREE.DoubleSide,depthWrite:false,fog:true}))
 m.renderOrder=-50+idx
 m.frustumCulled=false
 const g=new THREE.Group();g.add(m);g.userData={mesh:m,L}
 return g
}

function r3kBuildPoints(cfg,qmul){
 const n=Math.max(8,Math.round(cfg.n*qmul)),rnd=r3kRng(1234+cfg.shape*77+n)
 const pos=new Float32Array(n*3),aA=new Float32Array(n*4),aC=new Float32Array(n*3)
 const c0=new THREE.Color(cfg.cols[0]),c1=new THREE.Color(cfg.cols[1]),tmp=new THREE.Color()
 for(let i=0;i<n;i++){
  pos[i*3]=rnd();pos[i*3+1]=rnd();pos[i*3+2]=rnd()
  aA[i*4]=rnd();aA[i*4+1]=cfg.size[0]+rnd()*(cfg.size[1]-cfg.size[0]);aA[i*4+2]=.5+rnd()*1.5;aA[i*4+3]=rnd()
  tmp.copy(c0).lerp(c1,rnd())
  aC[i*3]=tmp.r;aC[i*3+1]=tmp.g;aC[i*3+2]=tmp.b
 }
 const geo=new THREE.BufferGeometry()
 geo.setAttribute('position',new THREE.BufferAttribute(pos,3))
 geo.setAttribute('aA',new THREE.BufferAttribute(aA,4))
 geo.setAttribute('aC',new THREE.BufferAttribute(aC,3))
 const mat=new THREE.ShaderMaterial({
  uniforms:{uTime:{value:0},uSway:{value:cfg.sway},uScale:{value:800},uBlink:{value:cfg.blink?1:0},
   uCenter:{value:new THREE.Vector2()},uBox:{value:new THREE.Vector3(cfg.box[0],cfg.box[1],cfg.box[2])},
   uVel:{value:new THREE.Vector3(cfg.vel[0],cfg.vel[1],cfg.vel[2])},uOp:{value:cfg.op},uShape:{value:cfg.shape}},
  vertexShader:r3kPartV,fragmentShader:r3kPartF,transparent:true,depthWrite:false,fog:false,
  blending:cfg.add?THREE.AdditiveBlending:THREE.NormalBlending
 })
 const pts=new THREE.Points(geo,mat)
 pts.frustumCulled=false
 pts.renderOrder=cfg.add?8:6
 return pts
}

function r3kClear(){
 for(const m of r3kMounts){r3kGroup.remove(m);const q=m.userData.mesh;q.geometry.dispose();q.material.dispose()}
 if(r3kSun){r3kGroup.remove(r3kSun);r3kSun.material.dispose();r3kSun=null}
 for(const s of r3kSheets){r3kGroup.remove(s.mesh);s.mesh.geometry.dispose();s.mesh.material.dispose()}
 for(const p of r3kPoints){r3kGroup.remove(p);p.geometry.dispose();p.material.dispose()}
 r3kMounts=[];r3kSheets=[];r3kPoints=[]
}

function r3kBegin(stage){
 if(!r3kGroup)return
 r3kClear()
 // Stage looks resolve through the stage contract (r3world.js r3wStageLook: art.sky / art.parts, else the base stage shifted).
 const SL=typeof r3wStageLook==='function'
 const L=SL?r3wStageLook(stage,'sky',r3kLook):r3kLook[stage]||r3kLook[0],st=r3Stages[stage]||r3Stages[0]
 r3kLookNow=L
 const q=r3Gfx.quality==='low'?.35:r3Gfx.quality==='medium'?.65:1
 r3kSky.top.set(L.top);r3kSky.mid.set(st.fog).lerp(r3kSky.haze.set(L.mid),.6);r3kSky.bot.set(L.bot);r3kSky.haze.set(L.haze)
 r3kSky.sunCol.set(L.sunCol);r3kSky.sunDir.set(L.sunDir[0],L.sunDir[1],L.sunDir[2]).normalize()
 const u=r3kDome.material.uniforms
 u.uSunCos.value=Math.cos(L.sunR);u.uHalo.value=L.halo;u.uHaloPow.value=L.haloPow;u.uStars.value=L.stars
 r3Scene.background=new THREE.Color(L.haze)
 // Mountains: far layers first so near ridges overlap them.
 for(let i=L.mount.length-1;i>=0;i--){
  const m=r3kBuildMountain(L.mount[i],i,501+i*97+stage*13)
  r3kGroup.add(m);r3kMounts.push(m)
 }
 if(!r3kSunTex){
  const cv=document.createElement('canvas');cv.width=cv.height=256;const g=cv.getContext('2d')
  const gr=g.createRadialGradient(128,128,0,128,128,128)
  gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.2,'rgba(255,255,255,1)');gr.addColorStop(.23,'rgba(255,255,255,.55)');gr.addColorStop(.4,'rgba(255,255,255,.2)');gr.addColorStop(1,'rgba(255,255,255,0)')
  g.fillStyle=gr;g.fillRect(0,0,256,256)
  r3kSunTex=new THREE.CanvasTexture(cv);r3kSunTex.encoding=THREE.sRGBEncoding
 }
 r3kSun=new THREE.Sprite(new THREE.SpriteMaterial({map:r3kSunTex,color:L.sunCol,transparent:true,depthWrite:false,depthTest:false,fog:false,toneMapped:false,opacity:L.sunOp!=null?L.sunOp:L.sunR>.1?1:.95}))
 r3kSun.renderOrder=-60;r3kSun.frustumCulled=false
 r3kGroup.add(r3kSun)
 // Mist sheets.
 const rnd=r3kRng(9+stage),ns=r3Gfx.quality==='low'?4:7
 for(let i=0;i<ns;i++){
  const size=900+rnd()*500
  const mat=new THREE.MeshBasicMaterial({map:r3kMistTex,color:new THREE.Color(L.mist),transparent:true,opacity:L.mistA,depthWrite:false,fog:true})
  const mesh=new THREE.Mesh(new THREE.PlaneGeometry(size,size),mat)
  mesh.rotation.x=-Math.PI/2
  mesh.rotation.z=rnd()*6.283
  mesh.renderOrder=3
  mesh.frustumCulled=false
  r3kGroup.add(mesh)
  r3kSheets.push({mesh,ox:(rnd()-.5)*2000,oz:(rnd()-.5)*2000,vx:8+rnd()*14,vz:(rnd()-.5)*10,h:6+rnd()*40,rot:(rnd()-.5)*.02,base:L.mistA*(.7+rnd()*.6)})
 }
 for(const cfg of (SL?r3wStageLook(stage,'parts',r3kParts):r3kParts[stage])||r3kParts[0]){
  const pts=r3kBuildPoints(cfg,q);r3kGroup.add(pts);r3kPoints.push(pts)
 }
}

function r3kFrame(dt,t){
 if(!r3kGroup||!r3kLookNow)return
 const cx=r3Cam.x,cz=r3Cam.y
 r3kDome.position.set(r3Camera.position.x,0,r3Camera.position.z)
 // Mountains: an elliptical backdrop at the far edge of the visible ground (where the screen-top ray meets the floor).
 {const pa=r3Cam.pitch-r3Cam.fov*Math.PI/360,D=r3Cam.dist,dtop=Math.max(300,Math.sin(r3Cam.pitch)*D/Math.tan(pa)-Math.cos(r3Cam.pitch)*D)
  r3kDtop=dtop
  const asp=r3Camera.aspect||1.6,kx=Math.max(1.8,asp*1.7)
  const slide=(cx*.00022+cz*.00007)
  for(let i=0;i<r3kMounts.length;i++){
   const g=r3kMounts[i],L=g.userData.L,k=r3kMounts.length-i
   g.position.set(cx,0,cz)
   g.scale.set(dtop*1.1*L.f*kx,dtop*L.g*r3kLookNow.hk,dtop*1.1*L.f)
   g.userData.mesh.rotation.y=-slide*(1+k*.5)
  }
  // Sun / moon: a billboard pinned to the top of the screen, drawn behind the ridges.
  if(r3kSun){
   const n=r3kLookNow.sunN,v=r3kV||(r3kV=new THREE.Vector3())
   v.set(n[0],n[1],.9).unproject(r3Camera)
   r3kSun.position.copy(v)
   const dd=v.distanceTo(r3Camera.position),sz=dd*Math.tan(r3Cam.fov*Math.PI/360)*2*n[2]
   r3kSun.scale.set(sz,sz,1)
  }
 }
 const S=1800
 for(const s of r3kSheets){
  let dx=s.ox+s.vx*t-cx,dz=s.oz+s.vz*t-cz
  dx=((dx%S)+S*1.5)%S-S*.5;dz=((dz%S)+S*1.5)%S-S*.5
  s.mesh.position.set(cx+dx,s.h,cz+dz)
  s.mesh.rotation.z+=s.rot*dt
  const d=Math.max(Math.abs(dx),Math.abs(dz))/(S*.5)
  const rr=Math.hypot(dx,dz),hole=Math.min(1,Math.max(0,(rr-420)/380))
  s.mesh.material.opacity=s.base*Math.min(1,Math.max(0,(1-d)*3))*hole
 }
 const dbh=r3Renderer.domElement.height||760
 const scale=dbh/(2*Math.tan(r3Cam.fov*Math.PI/360))
 for(const p of r3kPoints){
  const u=p.material.uniforms
  u.uTime.value=t;u.uCenter.value.set(cx,cz);u.uScale.value=scale
 }
}

r3Layer({name:'sky',order:-10,init:r3kInit,begin:r3kBegin,frame:r3kFrame,end:()=>{if(r3kGroup)r3kClear()}})
