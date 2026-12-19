// r3artx1.js - wave 8, native 3D effects of group 1 (artsx1.js): Shen Wu's Iron Lantern + Daybreak Vanguard,
// Gu Feng's Shrike's Thorns + Night of Thorns. Every top-level name starts with r3x1.
//  - shot `thorn` (dark iron dart; violet when src 'briar'): r3sLooks entries, drawn by r3shots' pooled meshes.
//  - vfx `lanternflare`, `dawnsweep`, `briarburst`, `thornpin` (glint, ring, ticks): r3vLooks, drawn into r3artfx's
//    shared vertex batches (no draw call of their own).
//  - own layer 'artx1': the lantern / dawn beam (one fan mesh each, shape built in the vertex shader from uniforms:
//    no buffer upload ever), the iron lantern hanging from the hero's right hand (r3hHand) + its glow sprite,
//    the pin spikes (one instanced toon mesh) and the briar thorn marks over riddled foes (one instanced mesh).
// Everything is created in init(); frame() only moves things, writes uniforms and instance matrices.
const r3x1Tau=Math.PI*2
const r3x1PinCap=96,r3x1MarkCap=480
let r3x1Ok=false,r3x1BeamL=null,r3x1BeamD=null,r3x1Lamp=null,r3x1Glow=null,r3x1Pin=null,r3x1Mark=null
let r3x1Tx=0,r3x1Ty=0,r3x1Tz=0,r3x1Lean=null
const r3x1K=window.THREE?{m:new THREE.Matrix4(),p:new THREE.Vector3(),s:new THREE.Vector3(),q:new THREE.Quaternion(),
 c:new THREE.Color()}:null

// ---- shots: the thorn dart (r3shots' blade path: ink outline, body, trail, core, glow) ----
if(window.THREE&&typeof r3sLooks==='object'){
 r3sLooks.thornv={t:'b',len:14,w:3.2,col:new THREE.Color('#5b2f86'),tr:new THREE.Color('#d08cff'),trl:34,trw:5,
  glow:new THREE.Color('#d08cff'),gs:26}
 r3sLooks.thorn={t:'b',len:15,w:2.6,col:new THREE.Color('#2c2a36'),tr:new THREE.Color('#aab8e6'),trl:34,trw:3.6,
  glow:new THREE.Color('#7f8fb8'),gs:18,bySrc:{briar:r3sLooks.thornv}}
}

// ---- pin spike geometry helpers ----
// Spike top of a pinned foe (base just in front of the foe, leaning), into r3x1Tx/Ty/Tz. hs = spike height.
function r3x1PinTop(e,hs){
 const L=r3x1Lean
 r3x1Tx=e.x-e.r*.2+L.x*hs;r3x1Ty=-2+L.y*hs;r3x1Tz=e.y+e.r*.75+L.z*hs
}
function r3x1PinH(f){
 const e=f.foe,grow=Math.min(1,((f.max||1)-f.life)/.08),fade=Math.min(1,f.life/.2)
 return Math.max(22,e.r*2.5)*grow*fade
}

// ---- vfx looks (r3artfx batches) ----
function r3x1ArcWall(B,x,z,r,a0,a1,h,aB,segs){
 if(B.n+segs*6>B.max)return
 let pc=Math.cos(a0),ps=Math.sin(a0)
 for(let i=1;i<=segs;i++){
  const a=a0+(a1-a0)*i/segs,cc=Math.cos(a),ss=Math.sin(a)
  r3vQ(B,x+pc*r,1,z+ps*r,aB,x+pc*r,h,z+ps*r,0,x+cc*r,1,z+ss*r,aB,x+cc*r,h,z+ss*r,0)
  pc=cc;ps=ss
 }
}
function r3x1Flare(f,k,u){
 const A=r3vA,r=f.r*(1.15-k*.6),x=f.x,z=f.y
 const q=f.dawn?.6:1
 r3vC(f.dawn?'#ffc070':'#ff9a3c');r3vGlowFlat(A,x,z,2,r*1.25,.5*k*q);r3vGlowBill(A,x,20,z,r*.85,.45*k*q)
 r3vC(f.dawn?'#fff4d8':'#ffe2a0');r3vRing(A,x,z,3,r,4,k*q);r3vWall(A,x,z,0,r*.96,r,28*k,.3*k*q,0,24)
 const ph=x*.01
 for(let i=0;i<8;i++){
  const b=ph+i*r3vTau/8,cb=Math.cos(b),sb=Math.sin(b)
  r3vLine(A,x+cb*r*.3,6,z+sb*r*.3,x+cb*r*.8,10+26*u,z+sb*r*.8,3.2,2,false,k*q,k*.5*q)
 }
 r3vC('#ffffff');r3vGlowBill(A,x,18,z,8+10*k,k*q)
}
function r3x1Sweep(f,k,u){
 const A=r3vA,r=f.r*(.75+.3*u),from=f.a-f.half,to=f.a+f.half,x=f.x,z=f.y,n=(20+16*r3vQm)|0
 r3vC(f.stun?'#fff6c0':'#ffc878');r3vArc(A,x,z,2,r*.5,from,to,r,0,.12*k,.12*k,n)
 r3x1ArcWall(A,x,z,r,from,to,8+30*k,.3*k,n)
 r3vC('#fff0d0');r3vArc(A,x,z,3,r,from,to,6,2,.8*k,.8*k,n)
 r3vC('#ffb347');r3vArc(A,x,z,3,r*.8,from+.15,to-.15,2.6,0,.6*k,.6*k,n)
}
function r3x1Burst(f,k,u){
 const A=r3vA,r=f.r*(.3+.9*u),n=f.n||8,x=f.x,z=f.y
 r3vC('#d08cff');r3vGlowFlat(A,x,z,2,r*1.15,.38*k);r3vRing(A,x,z,3,r,5,k);r3vWall(A,x,z,0,r,r*1.05,22*k,.35*k,0,24)
 for(let i=0;i<n;i++){
  const b=f.a+i*r3vTau/n,cb=Math.cos(b),sb=Math.sin(b),d=r*.9,y=14
  const tx=x+cb*(d+14),tz=z+sb*(d+14),bx=x+cb*d,bz=z+sb*d
  r3vC('#2a1838');r3vT(r3vD,tx,y,tz,k,bx-sb*3.6,y,bz+cb*3.6,k,bx+sb*3.6,y,bz-cb*3.6,k)
  r3vC('#ecd2ff');r3vLine(A,bx,y+.5,bz,tx,y+.5,tz,1.6,2,true,k,k)
 }
 r3vC('#e9c8ff');r3vGlowBill(A,x,18,z,16+16*k,.7*k)
}
// Shrike's Larder: obsidian barbs erupt outwards, then hook back over
// the pinned target. Each barb has a violet-lit edge and a shorter spur.
function r3x1Cage(e,grow,alpha){
 const x=e.x,z=e.y,R=Math.max(10,e.r),n=r3vQm<.6?4:6,segments=r3vQm<.6?4:7
 const pulse=.7+.25*Math.cos(time*7+x)
 r3vC('#4e124a');r3vGlowFlat(r3vS,x,z,1.2,R*1.68,.66*alpha)
 for(let i=0;i<n;i++){
  const a=i*r3x1Tau/n+.46+x*.04,c=Math.cos(a),s=Math.sin(a)
  const h=R*grow*(i%2?1.98:2.85),w=R*.27*grow
  let px,py,pz,lx,ly,lz
  for(let j=0;j<=segments;j++){
   const u=j/segments,bend=Math.sin(u*Math.PI),d=R*(.85+.75*bend-.15*u)
   const twist=w*(1.1*Math.sin(u*5+1.2)-.55*u)
   const bx=x+d*c-twist*s,by=1+u*h,bz=z+d*s+twist*c
   const thick=w*(1-u)*(.9+1.2*bend)
   const qx=bx+s*thick,qy=by+thick*.35,qz=bz-c*thick
   if(j){
    r3vC('#231034')
    r3vQ(r3vS,px,py,pz,alpha,lx,ly,lz,alpha,bx,by,bz,alpha,qx,qy,qz,alpha)
    r3vC('#b34dde')
    r3vT(r3vS,px,py,pz,alpha,lx,ly,lz,.15*alpha,bx,by,bz,alpha)
    if(j===Math.ceil(segments*.57)){
     r3vC('#591a70')
     r3vT(r3vS,lx,ly,lz,alpha,bx,by,bz,alpha,bx+c*R*.58,by-h*.22,bz+s*R*.58,alpha)
    }
   }
   r3vPX[j]=px=bx;r3vPY[j]=py=by;r3vPZ[j]=pz=bz;lx=qx;ly=qy;lz=qz
  }
  r3vC('#ff4992');r3vStrip(r3vA,segments+1,1.9,1,false,alpha*.25,alpha)
  r3vC('#f764d5');r3vGlowBill(r3vA,px,py,pz,w*1.62,alpha*pulse)
 }
}
// Serrated afterimage of the leaping dart, with the crossbar toward the tip.
function r3x1Leap(s){
 const c=Math.cos(s.a),sn=Math.sin(s.a),x=s.x,z=s.y,d=Math.min(1,s.age*18)
 const al=Math.min(1,s.life*8)
 for(let side=-1;side<=1;side+=2){
  const tx=x-c*57*d-sn*side*8,tz=z-sn*57*d+c*side*8
  const mx=x-c*16*d-sn*side*13,mz=z-sn*16*d+c*side*13
  r3vC('#371848');r3vT(r3vS,x+c*18,24,z+sn*18,al,x-c*4,24,z-sn*4,al,mx,24,mz,al)
  r3vC('#e371ff');r3vLine(r3vA,mx,24,mz,x+c*18,24,z+sn*18,2.7,2,true,al,al)
  r3vC('#ff437f');r3vT(r3vA,x,24,z,al,mx,24,mz,al*.2,tx,24,tz,0)
 }
}
function r3x1PinFx(f,k){
 const e=f.foe
 if(!e||!(e.hp>0)){f.life=0;return}
 f.x=e.x;f.y=e.y
 const fade=Math.min(1,f.life/.2),R=e.r,ring=R+9,rot=time*1.5,x=e.x,z=e.y
 r3vC('#07060a');r3vGlowFlat(r3vD,x,z+R*.2,1.2,R*1.15,.55*fade)
 if(p.weapons.thorn&&p.awake?.thorn){
  const growth=r3x1PinH(f)/Math.max(22,R*2.5)
  r3vC('#b061ff');r3vArc(r3vA,x,z,2,R*1.25,0,r3x1Tau,2,0,.68*fade,.68*fade,20)
  r3x1Cage(e,growth,fade)
  r3x1PinTop(e,r3x1PinH(f))
  r3vC('#ff4d94');r3vGlowBill(r3vA,r3x1Tx,r3x1Ty,r3x1Tz,16*growth,fade)
  r3vC('#fff2ff');r3vGlowBill(r3vA,r3x1Tx,r3x1Ty,r3x1Tz,5*growth,fade)
  return
 }
 r3vC('#b9a2ff');r3vRing(r3vA,x,z,2,R*.95,2.2,.8*fade)
 r3vC('#c9b8ff')
 for(let i=0;i<4;i++){
  const b=rot+i*Math.PI/2,cb=Math.cos(b),sb=Math.sin(b)
  r3vLine(r3vA,x+cb*ring,2.5,z+sb*ring,x+cb*(ring+10),2.5,z+sb*(ring+10),4,1,true,.95*fade,.95*fade)
 }
 r3x1PinTop(e,r3x1PinH(f))
 r3vC('#efe6ff');r3vGlowBill(r3vA,r3x1Tx,r3x1Ty,r3x1Tz,9+3*Math.sin(time*9),.9*fade)
}
if(typeof r3vLooks==='object'){
 r3vLooks.lanternflare=r3x1Flare
 r3vLooks.dawnsweep=r3x1Sweep
 r3vLooks.briarburst=r3x1Burst
 r3vLooks.thornpin=r3x1PinFx
}

// ---- beam: fan mesh whose shape comes from uniforms (angle, half, radius) ----
const r3x1BeamVS=`
uniform float uA,uHalf,uR;
varying vec2 vS,vFan;varying float vD;
void main(){
 float an=uA+position.x*uHalf,d=position.y*uR;
 vS=position.xy;vD=d;
 vFan=position.y*vec2(cos(position.x*uHalf),sin(position.x*uHalf));
 gl_Position=projectionMatrix*modelViewMatrix*vec4(cos(an)*d,0.,sin(an)*d,1.);
}`
const r3x1BeamFS=`
uniform vec3 uIn,uMid,uEdge;uniform float uAl,uFl,uT,uHalf,uSun;
varying vec2 vS,vFan;varying float vD;
float r3x1h(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);}
void main(){
 float r=vS.y,e=abs(vS.x),fl=1.+2.5*uFl;
 vec3 col=mix(uIn,uMid,smoothstep(0.,.6,r));
 float body=(1.-smoothstep(.4,1.,r))*.8+.2*(1.-r);
 body*=(1.-.6*smoothstep(.5,1.,e))*smoothstep(0.,.06,r);
 float ray=.78+.22*sin(vS.x*uHalf*24.+uT*.9)*sin(vS.x*uHalf*9.-uT*.5+r*3.);
 float edge=smoothstep(.88,.995,e)*(1.-.6*r)*smoothstep(.04,.12,r);
 float rim=smoothstep(.9,.985,r)*(1.-smoothstep(.985,1.,r));
 vec2 g=vec2(vS.x*uHalf*vD/13.,vD/13.-uT*1.4);
 vec2 c=floor(g),f=fract(g)-.5,o=vec2(r3x1h(c+3.1),r3x1h(c+7.7))-.5;
 float m=step(.82,r3x1h(c))*(1.-smoothstep(.03,.17,length(f-o*.6)))*(1.-r)*smoothstep(.05,.15,r);
 vec3 outc=col*body*ray*uAl*fl+uEdge*(edge*(.5+.4*uFl)+rim*(.4+.4*uFl))*min(1.,uAl*2.6)+vec3(1.,.96,.86)*m*.85;
 // Premultiplied output. Zero coverage retains the original additive
 // beam. Dawn's red lacquer masks bright ground under the gold details.
 float coverage=0.;
 if(uSun>.5){
  float angle=atan(vFan.y,max(.0001,vFan.x));
  vec2 p=vFan-vec2(.34,0.);
  float d=length(p),aa=clamp(fwidth(d),.002,.018);
  float disc=1.-smoothstep(.103-aa,.103+aa,d);
  float ring=1.-smoothstep(.003,.003+aa,abs(d-.129));
  float halo=exp(-16.*abs(d-.09));
  float rayA=sin(angle*17.+uT*1.3+.3*sin(9.*r-uT));
  float rayB=sin(angle*64.-uT*.86);
  float gold=pow(.5+.5*rayA,5.)+.52*pow(.5+.5*rayB,12.);
  float reach=smoothstep(.09,.46,r)*(1.-smoothstep(.5,.99,r));
  float tide=.16+.75*fract(uT*.42);
  float front=(1.-smoothstep(.002,.017,abs(r-tide)))*sin(3.14159*fract(uT*.42));
  // Segmented gold filigree just inside the range limit.
  float tooth=1.-abs(sin(angle*17.));
  float points=1.-smoothstep(.0,.014,abs(r-.953)+.062*(1.-tooth));
  float trim=1.-smoothstep(.002,.008,abs(r-.96+.103*tooth));
  coverage=min(.86,.25*body+.19*reach+.61*disc+.34*rim+.18*trim);
  vec3 sun=mix(vec3(1.,.045,.0),vec3(1.,.88,.26),smoothstep(-.07,.10,p.x));
  float haloArc=1.-smoothstep(.001,.003+aa,abs(d-.18));
  float feathers=sin(8.*angle+uT*.3);
  float veil=1.-smoothstep(.003,.016,abs(r-.71+.055*feathers));
  outc=outc*.76*(1.-disc)+disc*sun+vec3(1.,.65,.18)*(halo*.56+ring+.71*trim+.33*front+points);
  outc+=vec3(1.,.58,.06)*(.38*haloArc+.24*veil*gold);
  outc+=vec3(1.,.34,.032)*(reach*(.19+.48*gold)+body*.28*(1.-disc))*(1.+uFl);
 }
 gl_FragColor=vec4(outc,coverage);
}`
function r3x1BeamGeo(){
 const NA=40,NR=10,pos=new Float32Array((NA+1)*(NR+1)*3),idx=[]
 for(let j=0;j<=NR;j++)for(let i=0;i<=NA;i++){const k=(j*(NA+1)+i)*3;pos[k]=-1+2*i/NA;pos[k+1]=j/NR;pos[k+2]=0}
 for(let j=0;j<NR;j++)for(let i=0;i<NA;i++){
  const a=j*(NA+1)+i,b=a+1,c=a+NA+1,d=c+1
  idx.push(a,c,b,b,c,d)
 }
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setIndex(idx)
 return g
}
function r3x1BeamMesh(geo,inner,mid,edge){
 const mat=new THREE.ShaderMaterial({vertexShader:r3x1BeamVS,fragmentShader:r3x1BeamFS,transparent:true,depthWrite:false,
  premultipliedAlpha:true,side:THREE.DoubleSide,fog:false,
  uniforms:{uSun:{value:0},uA:{value:0},uHalf:{value:.5},uR:{value:100},uIn:{value:new THREE.Color(inner)},uMid:{value:new THREE.Color(mid)},
   uEdge:{value:new THREE.Color(edge)},uAl:{value:.3},uFl:{value:0},uT:{value:0}}})
 mat.forceSinglePass=true
 const m=new THREE.Mesh(geo,mat)
 m.frustumCulled=false;m.renderOrder=4;m.visible=false;m.castShadow=false;m.receiveShadow=false
 r3Root.add(m)
 return m
}

// ---- the iron lantern (origin = top of its chain, hangs down) ----
function r3x1LampGeo(){
 const parts=[],L=new THREE.Vector3(.45,.8,.5).normalize(),iron='#34323a',dark='#24232a'
 const add=(g,col,x,y,z,glow)=>{g.translate(x,y,z);parts.push([g,col,glow])}
 add(new THREE.BoxGeometry(.8,9,.8),'#5a5650',0,-4.5,0)
 add(new THREE.TorusGeometry(1.6,.45,4,8),'#5a5650',0,-.6,0)
 const roof=new THREE.ConeGeometry(6.6,4.4,4);roof.rotateY(Math.PI/4);add(roof,iron,0,-11.2,0)
 add(new THREE.SphereGeometry(1.1,6,4),'#8a6a3a',0,-8.8,0)
 add(new THREE.BoxGeometry(9,1.2,9),dark,0,-13.8,0)
 add(new THREE.BoxGeometry(6.8,8.8,6.8),'#ffd27a',0,-18.8,0,true)
 for(const sx of[-1,1])for(const sz of[-1,1])add(new THREE.BoxGeometry(1.3,10,1.3),iron,sx*3.7,-18.8,sz*3.7)
 add(new THREE.BoxGeometry(7.4,.8,7.4),dark,0,-18.6,0)
 add(new THREE.BoxGeometry(9.4,1.6,9.4),iron,0,-24,0)
 add(new THREE.BoxGeometry(5.6,1.2,5.6),dark,0,-25.4,0)
 let n=0
 const gs=parts.map(q=>{const g=q[0].index?q[0].toNonIndexed():q[0];g.computeVertexNormals();n+=g.attributes.position.count;return g})
 const pos=new Float32Array(n*3),col=new Float32Array(n*3),c=new THREE.Color()
 let o=0
 gs.forEach((g,i)=>{
  const a=g.attributes.position,nm=g.attributes.normal
  c.set(parts[i][1])
  for(let k=0;k<a.count;k++){
   const sh=parts[i][2]?1:.5+.62*Math.max(0,nm.getX(k)*L.x+nm.getY(k)*L.y+nm.getZ(k)*L.z)
   pos[(o+k)*3]=a.getX(k);pos[(o+k)*3+1]=a.getY(k);pos[(o+k)*3+2]=a.getZ(k)
   col[(o+k)*3]=Math.min(1,c.r*sh);col[(o+k)*3+1]=Math.min(1,c.g*sh);col[(o+k)*3+2]=Math.min(1,c.b*sh)
  }
  o+=a.count;g.dispose()
 })
 const geo=new THREE.BufferGeometry()
 geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('color',new THREE.BufferAttribute(col,3))
 return geo
}
function r3x1GlowTex(){
 const cv=document.createElement('canvas');cv.width=cv.height=64
 const g=cv.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32)
 gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.3,'rgba(255,255,255,.45)');gr.addColorStop(1,'rgba(255,255,255,0)')
 g.fillStyle=gr;g.fillRect(0,0,64,64)
 const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;return t
}
function r3x1Inst(geo,mat,cap){
 const m=new THREE.InstancedMesh(geo,mat,cap)
 m.frustumCulled=false;m.count=0;m.visible=false;m.castShadow=false;m.receiveShadow=false;m.renderOrder=6
 m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
 r3Root.add(m)
 return m
}
function r3x1Init(){
 if(r3x1Ok||!window.THREE||!r3Root)return
 const bg=r3x1BeamGeo()
 r3x1BeamL=r3x1BeamMesh(bg,'#fff2c4','#ffb347','#ffd27a')
 r3x1BeamD=r3x1BeamMesh(bg,'#fffaf0','#ffd9a0','#fff1c0')
 r3x1Lamp=new THREE.Mesh(r3x1LampGeo(),new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false}))
 r3x1Lamp.frustumCulled=false;r3x1Lamp.visible=false;r3x1Lamp.castShadow=false;r3x1Lamp.rotation.order='YXZ'
 r3Root.add(r3x1Lamp)
 r3x1Glow=new THREE.Mesh(new THREE.PlaneGeometry(1,1),new THREE.MeshBasicMaterial({map:r3x1GlowTex(),color:0xffb347,
  transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false,toneMapped:false}))
 r3x1Glow.frustumCulled=false;r3x1Glow.visible=false;r3x1Glow.renderOrder=7
 r3Root.add(r3x1Glow)
 const sp=new THREE.ConeGeometry(1,1,4);sp.translate(0,.5,0)
 r3x1Pin=r3x1Inst(sp,r3Toon('#5d6180'),r3x1PinCap)
 r3x1Mark=r3x1Inst(sp,new THREE.MeshBasicMaterial({color:'#d08cff',toneMapped:false}),r3x1MarkCap)
 r3x1Lean=new THREE.Vector3(.5,.8,-.3).normalize()
 r3x1K.q.setFromUnitVectors(new THREE.Vector3(0,1,0),r3x1Lean)
 r3x1Ok=true
}
function r3x1Hide(){
 if(!r3x1Ok)return
 r3x1BeamL.visible=r3x1BeamD.visible=r3x1Lamp.visible=r3x1Glow.visible=false
 r3x1Pin.count=0;r3x1Pin.visible=false;r3x1Mark.count=0;r3x1Mark.visible=false
}
function r3x1Up(m,n){
 m.count=n;m.visible=n>0
 if(n){const a=m.instanceMatrix;a.updateRange.offset=0;a.updateRange.count=n*16;a.needsUpdate=true}
}
function r3x1SetBeam(m,w,al,t){
 const u=m.material.uniforms
 u.uSun.value=m===r3x1BeamL&&p.awake?.lantern?1:0
 u.uA.value=w.a;u.uHalf.value=w.half;u.uR.value=w.r;u.uAl.value=al;u.uT.value=t
 u.uFl.value=w.flash>0?w.flash/.3:0
 m.position.set(p.x,1.4,p.y);m.visible=true
}
function r3x1Frame(dt,t){
 if(!r3x1Ok)return
 const ar=typeof artRun!=='undefined'?artRun:null
 if(!ar||!ar.ws||typeof p==='undefined'||!p||!p.weapons){r3x1Hide();return}
 const ws=ar.ws,wl=p.weapons.lantern&&ws.lantern&&ws.lantern.r?ws.lantern:null,wd=p.fused.dawn&&ws.dawn&&ws.dawn.r?ws.dawn:null
 // beams + the lantern
 r3x1BeamL.visible=false;r3x1BeamD.visible=false
 const wb=wd||wl
 if(wb){
  r3x1SetBeam(wd?r3x1BeamD:r3x1BeamL,wb,wd?.26:.34,t)
  const H=typeof r3hHand!=='undefined'&&r3hHand.ok&&r3hHand.tick>=r3hTick-1?r3hHand:null
  const ca=Math.cos(wb.a),sa=Math.sin(wb.a)
  let x,h,z
  if(H){x=p.x+H.x;h=Math.max(30,Math.min(70,H.h));z=p.y+H.z}
  else{x=p.x+ca*6-sa*20;h=36;z=p.y+sa*6+ca*20}
  const sc=wd?1.45:1.3
  const L=r3x1Lamp,mv=Math.min(1,Math.hypot(p.dx||0,p.dy||0))
  h=Math.max(h,26*sc+3);L.position.set(x,h,z);L.rotation.set(Math.sin(t*5)*.16,-wb.a,Math.sin(t*3.1)*.1+mv*.12*Math.sin(t*9))
  L.scale.set(sc,sc,sc);L.visible=true
  const G=r3x1Glow,pulse=1+.06*Math.sin(t*7)+(wb.flash>0?wb.flash*2:0),gs=(wd?46:38)*pulse
  G.position.set(x,h-19*sc,z+2);G.quaternion.copy(r3Camera.quaternion);G.scale.set(gs,gs,1)
  G.material.color.set(wd?0x9a8a60:0xa0682a);G.visible=true
 }else{r3x1Lamp.visible=false;r3x1Glow.visible=false}
 // pin spikes (thorn and briar pins)
 let np=0
 const K=r3x1K,vfx=ar.vfx
 if(vfx&&(p.weapons.thorn||p.fused.briar))for(let i=0;i<vfx.length&&np<r3x1PinCap;i++){
  const f=vfx[i]
  if(f.look!=='thornpin'||!(f.life>0))continue
  const e=f.foe
  if(!e||!(e.hp>0)||!artVisible(e.x,e.y,60))continue
  const hs=r3x1PinH(f),th=Math.max(4.2,e.r*.3)
  K.p.set(e.x-e.r*.2,-2,e.y+e.r*.75);K.s.set(th,hs,th)
  K.m.compose(K.p,K.q,K.s);r3x1Pin.setMatrixAt(np++,K.m)
 }
 r3x1Up(r3x1Pin,np)
 if(ar.shots&&p.awake?.thorn&&r3vA){
  const a0=r3vA.n,s0=r3vS.n
  for(let i=0;i<ar.shots.length;i++){
   const s=ar.shots[i]
   if(s.src==='thorn'&&s.fresh&&artVisible(s.x,s.y,80))r3x1Leap(s)
  }
  if(r3vA.n!==a0)r3vFinish(r3vA)
  if(r3vS.n!==s0)r3vFinish(r3vS)
 }
 // briar: one small violet thorn per stack over each riddled foe (translation + scale only: written directly)
 let nm=0
 if(p.fused.briar){
  const arr=r3x1Mark.instanceMatrix.array
  for(let i=0;i<foes.length;i++){
   const e=foes[i],fx=e.fx
   if(!fx||!(fx.th>0)||!(e.hp>0)||!artVisible(e.x,e.y,40))continue
   const n=Math.min(6,fx.th),y=(e.boss?3.42:2.72)*e.r+5+Math.sin(t*4+e.x*.05),x0=e.x-(n-1)*5
   for(let j=0;j<n&&nm<r3x1MarkCap;j++){
    const o=nm*16
    arr[o]=3.4;arr[o+1]=0;arr[o+2]=0;arr[o+3]=0
    arr[o+4]=0;arr[o+5]=13;arr[o+6]=0;arr[o+7]=0
    arr[o+8]=0;arr[o+9]=0;arr[o+10]=3.4;arr[o+11]=0
    arr[o+12]=x0+j*10;arr[o+13]=y;arr[o+14]=e.y;arr[o+15]=1
    nm++
   }
  }
 }
 r3x1Up(r3x1Mark,nm)
}
if(window.THREE&&typeof r3Layer==='function'){
 r3Layer({name:'artx1',order:92,init:r3x1Init,begin:r3x1Hide,frame:r3x1Frame,end:r3x1Hide})
}
