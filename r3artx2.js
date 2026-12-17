// r3artx2.js (prefix r3x2) - wave 8: native 3D effects for Group 2, Su Wanqing (hero 4): Held Chord (chord),
// Dome of Silence (hush), Quiet Mind (calm), High Mountain, Flowing Water (duet) and Hall of Echoes (echo).
// - vfx looks chordring / hushbreak / hushpop / echoflash: added to r3vLooks, so they go into r3artfx's two pooled
//   vertex-colour batches (no extra draw call).
// - auras and held art, this layer: the two domes (hush, echo; one shared hemisphere geometry, one fresnel program,
//   1 draw call each while up), one ground disc shader for the Quiet Mind ring + Held Chord charge arc (1 call), the
//   duet notes as one InstancedMesh (1 call, <= 2 KB upload). Only uniforms change per frame; hidden when unused.
//   The glint of the chord in her hand (r3hHand) is appended to r3artfx's batch (this layer runs right after it).
// Shots of these weapons use the existing native 'wave' look (r3shots.js). 2D aura/held painters never run in 3D
// (r3Native.auras / r3Native.held), so nothing of Group 2 is painted on the paint planes.
const r3x2Tau=Math.PI*2
const r3x2DomeH=.45                       // dome height / radius
const r3x2={g:null,hush:null,echo:null,uTime:{value:0},on:false}

function r3x2H(i,s){const v=Math.sin(i*127.1+s*311.7)*43758.5453;return v-Math.floor(v)}

// ---- vfx looks (drawn inside r3artfx's frame) ----
function r3x2Looks(){
 // One sharp ring racing out to r (or contracting: inv), seven radial strings standing on it, a short sound wall.
 r3vLooks.chordring=function(f,k,u){
  const A=r3vA,e=1-(1-u)*(1-u),r=f.inv?f.r*(1-.8*e):f.r*(.2+.8*e)
  const a=(f.echo?.6:1)*(.65+.35*Math.min(1,f.c||0)),gold=!!f.gold,col=gold?'#ffd36b':'#7fb0ff',s=r3vSeg(r)
  r3vC(col);r3vGlowFlat(A,f.x,f.y,2,r,.1*k*a)
  r3vRing(A,f.x,f.y,3,r,9,.45*k*a)
  r3vWall(A,f.x,f.y,0,r,r*1.02,(gold?30:20)*k,.32*k*a,0,s)
  r3vC(gold?'#fff4d0':'#eef5ff');r3vArc(A,f.x,f.y,4,r,0,r3vTau,3,0,k*a,k*a,s)
  r3vC(gold?'#fff1c0':'#dce9ff')
  const sp=f.x*.013
  for(let i=0;i<7;i++){
   const b=sp+i*r3vTau/7,cb=Math.cos(b),sb=Math.sin(b),x=f.x+cb*r,z=f.y+sb*r
   r3vLine(A,f.x+cb*(r-18),4,f.y+sb*(r-18),f.x+cb*(r+8),4,f.y+sb*(r+8),2.6,1,true,k*a,k*a)
   // the string itself, plucked: a thin vertical stroke that shivers
   const q=Math.sin(u*40+i)*3*k
   r3vLine(A,x,2,z,x+q*sb,16+10*k,z-q*cb,2,2,false,.8*k*a,.8*k*a)
  }
  if(!f.echo&&u<.3)r3vFlash(f.x,46,f.y,col,(gold?2.2:1.2)*(1-u/.3)*Math.min(1,f.c||1))
 }
 // The dome shatters: a fading shell, a white ring and twelve pale shards flying outward and falling.
 r3vLooks.hushbreak=function(f,k,u){
  const A=r3vA,S=r3vS,col=f.big?'#e0ecff':'#cfe0f5'
  if(f.weak){r3vC(col);r3vRing(A,f.x,f.y,3,f.r*(1+.15*u),2,.4*k);r3vWall(A,f.x,f.y,0,f.r,f.r*1.05,10*k,.18*k,0,r3vSeg(f.r));return}
  const R=f.r/1.2,sp=f.spin||0
  r3vC(col);r3vDome(A,f.x,f.y,R*(1+.35*u),R*r3x2DomeH*(1-.5*u),.22*k,.04*k,3,r3vSeg(R))
  r3vC('#ffffff');r3vRing(A,f.x,f.y,3,f.r*(.8+.3*u),4,.6*k)
  r3vC(col);r3vGlowFlat(A,f.x,f.y,2,f.r,.12*k)
  for(let i=0;i<12;i++){
   const b=sp+i*r3vTau/12,ph=.15+1.1*r3x2H(i,3.1),cb=Math.cos(b),sb=Math.sin(b)
   const d=R*(.85+.55*u)*(.7+.3*Math.cos(ph)),h=R*r3x2DomeH*Math.sin(ph)*(1-u*u)+6
   const w=.12,L=Math.max(14,R*.09),hl=4+L*.3*(1-u)
   const lx=f.x+Math.cos(b-w)*d,lz=f.y+Math.sin(b-w)*d,rx=f.x+Math.cos(b+w)*d,rz=f.y+Math.sin(b+w)*d
   const tx=f.x+cb*(d+L),tz=f.y+sb*(d+L),bx=f.x+cb*(d-L*.4),bz=f.y+sb*(d-L*.4)
   r3vC(col)
   r3vT(S,lx,h,lz,.85*k,tx,h+hl,tz,.85*k,bx,h-2,bz,.85*k)
   r3vT(S,rx,h,rz,.85*k,bx,h-2,bz,.85*k,tx,h+hl,tz,.85*k)
   r3vC('#ffffff')
   r3vLine(A,lx,h,lz,tx,h+hl,tz,2.2,0,false,k,k)
   r3vLine(A,tx,h+hl,tz,rx,h,rz,2.2,0,false,k,k)
  }
  if(u<.25)r3vFlash(f.x,50,f.y,col,(f.big?2.4:1.8)*(1-u/.25))
 }
 // A foe's arrow dissolving inside the dome: a small white puff at arrow height.
 r3vLooks.hushpop=function(f,k,u){
  const A=r3vA,r=5+14*u
  r3vC('#ffffff');r3vGlowBill(A,f.x,22,f.y,r*1.2,.7*k)
  r3vC('#cfe0f5');r3vRing(A,f.x,f.y,20,r,2,k)
 }
 // A wave rebounds off the echo dome: the rim flashes there, a bright line runs up the dome's meridian.
 r3vLooks.echoflash=function(f,k,u){
  const A=r3vA,R=f.r,H=R*r3x2DomeH
  r3vC('#ffffff');r3vArc(A,f.x,f.y,3,R,f.a-.28,f.a+.28,5,2,k,k,10)
  r3vC('#bcd4ff');r3vArc(A,f.x,f.y,3,R+6,f.a-.42,f.a+.42,4,0,.5*k,.5*k,10)
  const ca=Math.cos(f.a),sa=Math.sin(f.a)
  for(let i=0;i<6;i++){const ph=i/5*1.1;r3vPX[i]=f.x+ca*R*Math.cos(ph);r3vPY[i]=H*Math.sin(ph)+1;r3vPZ[i]=f.y+sa*R*Math.cos(ph)}
  r3vC('#e0ecff');r3vStrip(A,6,7*k+2,2,false,k,.1*k)
  r3vGlowBill(A,f.x+ca*R,10,f.y+sa*R,26,.7*k)
 }
}

// ---- dome shader (hush and echo share the program) ----
// Low hemisphere, both sides drawn in one pass (forceSinglePass): fresnel rim, a bright line where it meets the
// ground, slow ripples drifting outward, a soft pulse when full. Uniforms only, no uploads.
const r3x2DomeVert=`
varying vec3 vN;varying vec3 vV;varying vec3 vP;
void main(){
 vP=position;
 vec4 mv=modelViewMatrix*vec4(position,1.);
 vN=normalize(normalMatrix*normal);vV=-mv.xyz;
 gl_Position=projectionMatrix*mv;
}`
const r3x2DomeFrag=`
uniform float uTime;uniform float uA;uniform float uR;uniform float uFull;uniform vec3 uCol;uniform vec3 uRim;
varying vec3 vN;varying vec3 vV;varying vec3 vP;
void main(){
 float fr=1.-abs(dot(normalize(vN),normalize(vV)));
 fr=fr*fr;
 float d=length(vP.xz);
 float rp=0.;
 for(int i=0;i<3;i++){
  float t=fract(uTime*.35+float(i)/3.);
  rp+=(1.-t)*(1.-smoothstep(0.,.05,abs(d-(.15+.85*t))));
 }
 float base=pow(clamp(1.-vP.y*2.2,0.,1.),3.);
 float rim=1.-smoothstep(0.,.07,vP.y);
 float pulse=.5+.5*sin(uTime*5.);
 float a=uA*(.025+.035*uR+fr*(.2+.3*uR)+rp*.15*uR+base*.2*uR+rim*(.35+.4*uR))+uFull*(fr*.15+rim*.25)*pulse*uA;
 if(a<.003)discard;
 vec3 col=mix(uCol,uRim,clamp(fr*.8+rp*.5+base*.4+rim,0.,1.));
 gl_FragColor=vec4(col*a,1.);
}`
// ---- aura disc under her: Quiet Mind ring, Held Chord track + charge arc (gold and pulsing when full) ----
const r3x2AuraVert=`
varying vec2 vXZ;
void main(){vXZ=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`
const r3x2AuraFrag=`
uniform float uTime;uniform float uCalm;uniform float uChord;uniform float uC;uniform float uFull;
varying vec2 vXZ;
float ring(float r,float R,float w){return 1.-smoothstep(0.,w,abs(r-R));}
void main(){
 float r=length(vXZ);
 vec3 col=vec3(.72,.82,.93)*ring(r,44.,2.)*.6*uCalm+vec3(.91,.95,1.)*ring(r,51.,1.2)*.35*uCalm;
 if(uChord>0.){
  float ang=atan(vXZ.y,vXZ.x);
  float t=mod(ang+1.5707963,6.2831853)/6.2831853;
  vec3 hue=mix(vec3(.5,.69,1.),vec3(1.,.83,.42),uFull);
  col+=vec3(.5,.69,1.)*ring(r,36.,2.2)*.3*uChord;
  float pulse=mix(.95,.7+.3*sin(uTime*12.),uFull);
  col+=hue*step(t,uC)*ring(r,36.,mix(2.8,3.6,uFull))*pulse*(.55+.6*t/max(uC,.01))*uChord;
  float ha=-1.5707963+6.2831853*uC;
  vec2 hd=vXZ-vec2(cos(ha),sin(ha))*36.;
  col+=mix(vec3(.9,.94,1.),vec3(1.,.96,.82),uFull)*exp(-dot(hd,hd)/40.)*uChord;
  col+=vec3(1.,.83,.42)*uFull*(1.-smoothstep(0.,54.,r))*.18*uChord;
 }
 if(max(col.r,max(col.g,col.b))<.004)discard;
 gl_FragColor=vec4(col,1.);
}`
// ---- duet notes: instanced camera-facing quads drawing a crescent + soft glow ----
const r3x2NoteVert=`
varying vec2 vUv;
void main(){
 vUv=uv;
 vec4 c=modelViewMatrix*instanceMatrix*vec4(0.,0.,0.,1.);
 vec2 off=(instanceMatrix*vec4(position.xy,0.,0.)).xy;
 gl_Position=projectionMatrix*(c+vec4(off,0.,0.));
}`
const r3x2NoteFrag=`
uniform vec3 uCol;
varying vec2 vUv;
void main(){
 vec2 q=vUv-.5;
 float d1=length(q)-.3,d2=length(q-vec2(-.14,0.))-.27;
 float cres=smoothstep(.035,0.,max(d1,-d2));
 float a=cres+exp(-dot(q,q)*20.)*.3;
 if(a<.01)discard;
 gl_FragColor=vec4(mix(uCol,vec3(1.),cres*.4)*a,1.);
}`
const r3x2NoteCap=32
const r3x2M4=window.THREE?new THREE.Matrix4():null,r3x2V3=window.THREE?new THREE.Vector3():null

function r3x2Mat(vs,fs,uni,side){
 const m=new THREE.ShaderMaterial({uniforms:uni,vertexShader:vs,fragmentShader:fs,transparent:true,depthWrite:false,
  blending:THREE.AdditiveBlending,side:side||THREE.FrontSide,fog:false})
 if(side===THREE.DoubleSide)m.forceSinglePass=true
 return m
}
function r3x2Add(mesh,order){
 mesh.frustumCulled=false;mesh.renderOrder=order;mesh.visible=false;mesh.castShadow=false;mesh.receiveShadow=false
 r3x2.g.add(mesh)
 return mesh
}
function r3x2MakeDome(geo,col,rim){
 return r3x2Add(new THREE.Mesh(geo,r3x2Mat(r3x2DomeVert,r3x2DomeFrag,{uTime:r3x2.uTime,uA:{value:0},uR:{value:0},uFull:{value:0},
  uCol:{value:new THREE.Color(col)},uRim:{value:new THREE.Color(rim)}},THREE.DoubleSide)),6)
}
function r3x2Hide(){
 r3x2.on=false
 if(r3x2.hush){r3x2.hush.visible=false;r3x2.echo.visible=false;r3x2.aura.visible=false;r3x2.notes.visible=false}
}
function r3x2Init(scene){
 if(r3x2.g||!window.THREE)return
 r3x2.g=new THREE.Group();r3x2.g.name='r3x2';scene.add(r3x2.g)
 const geo=new THREE.SphereGeometry(1,48,10,0,r3x2Tau,0,Math.PI/2)
 r3x2.hush=r3x2MakeDome(geo,'#9fbde6','#eef5ff')
 r3x2.echo=r3x2MakeDome(geo,'#8fb2f0','#f2f7ff')
 r3x2.aura=r3x2Add(new THREE.Mesh(new THREE.PlaneGeometry(120,120).rotateX(-Math.PI/2),r3x2Mat(r3x2AuraVert,r3x2AuraFrag,
  {uTime:r3x2.uTime,uCalm:{value:0},uChord:{value:0},uC:{value:0},uFull:{value:0}})),5)
 r3x2.notes=r3x2Add(new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),r3x2Mat(r3x2NoteVert,r3x2NoteFrag,
  {uCol:{value:new THREE.Color('#a8ccff')}}),r3x2NoteCap),9)
 r3x2.notes.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
 r3x2.gold=new THREE.Color('#ffe9a0');r3x2.blue=new THREE.Color('#a8ccff')
}
// One dome: mesh position/scale and uniforms from the weapon state (artRun.ws.hush / .echo: r, R, x, y).
function r3x2Dome(mesh,w){
 if(!w||!(w.r>0)||!(w.R>0)||!artVisible(w.x,w.y,w.R+40)){mesh.visible=false;return}
 const R=w.R,r=Math.min(1,w.r),u=mesh.material.uniforms
 mesh.visible=true
 mesh.position.set(w.x,0,w.y);mesh.scale.set(R,R*r3x2DomeH,R)
 u.uA.value=Math.min(1,r*3);u.uR.value=r;u.uFull.value=r>=1?1:0
}
function r3x2Frame(dt,t){
 if(!r3x2.g)return
 const live=typeof artRun!=='undefined'&&artRun&&artRun.ws&&p&&p.weapons&&p.hero===4
 if(!live){if(r3x2.on)r3x2Hide();return}
 const ws=artRun.ws,hush=p.weapons.hush&&ws.hush,echo=p.fused.echo&&ws.echo
 const chord=p.weapons.chord&&ws.chord&&ws.chord.c>0,duet=p.fused.duet&&ws.duet&&ws.duet.notes>=1
 const calm=p.passives.calm&&(ax2S.still>=.5||artRun.calm>0)
 if(!hush&&!echo&&!chord&&!duet&&!calm){if(r3x2.on)r3x2Hide();return}
 r3x2.on=true
 r3x2.uTime.value=time
 if(hush)r3x2Dome(r3x2.hush,ws.hush);else r3x2.hush.visible=false
 if(echo)r3x2Dome(r3x2.echo,ws.echo);else r3x2.echo.visible=false
 const x=p.x,z=p.y,au=r3x2.aura
 if(calm||chord){
  const u=au.material.uniforms,ch=chord?Math.min(1,ws.chord.c):0
  au.visible=true;au.position.set(x,2.5,z)
  u.uCalm.value=calm?(ax2S.still>=.5?1:Math.min(1,artRun.calm/.25)):0
  u.uChord.value=chord?1:0;u.uC.value=ch;u.uFull.value=ch>=1?1:0
  // the held chord in her hand: a small glint that swells as the chord charges (2 strips in r3artfx's batch)
  if(chord&&typeof r3hHand!=='undefined'&&r3hHand.ok&&typeof r3vA!=='undefined'&&r3vA){
   const A=r3vA,n0=A.n,s0=r3vS.n
   r3vC(ch>=1?'#ffe9a0':'#a8ccff');r3vGlowBill(A,x+r3hHand.x,Math.max(8,r3hHand.h),z+r3hHand.z,6+8*ch,.35+.45*ch)
   if(A.n!==n0)r3vFinish(A)
   if(r3vS.n!==s0)r3vFinish(r3vS)
  }
 }else au.visible=false
 const nm=r3x2.notes
 if(duet){
  // the stored notes circle her as small crescents at chest height
  const n=Math.min(r3x2NoteCap,Math.floor(ws.duet.notes)),R=40+n*1.5,M=r3x2M4
  nm.material.uniforms.uCol.value.copy(n>=12?r3x2.gold:r3x2.blue)
  r3x2V3.set(26,26,26)
  for(let i=0;i<n;i++){
   const a=time*2.6+i*r3x2Tau/n
   M.makeRotationZ(a);M.scale(r3x2V3);M.setPosition(x+Math.cos(a)*R,30+5*Math.sin(time*3+i*1.7),z+Math.sin(a)*R)
   nm.setMatrixAt(i,M)
  }
  nm.count=n;nm.visible=n>0
  const im=nm.instanceMatrix;im.updateRange.offset=0;im.updateRange.count=n*16;im.needsUpdate=true
 }else nm.visible=false
}

if(typeof r3vLooks!=='undefined')r3x2Looks()
if(window.THREE&&typeof r3Layer==='function'){
 r3Layer({name:'artx2',order:91,init:r3x2Init,begin:r3x2Hide,frame:r3x2Frame,end:r3x2Hide})
}
