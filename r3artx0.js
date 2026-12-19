// r3artx0.js (prefix r3x0) - wave 8: native 3D effects of Group 0 (artsx0.js): Lin Yue's Heron's Needle (needle) and
// its union Heaven's Loom (loom), Mei Lan's Plum-Rain Parasol (parasol) and its union Blossom Rain Waltz (waltz).
//  - shots `needle` (jade needle-sword), `shuttle` (gold-white blade), and the pink `petal`/`bloom` of src parasol /
//    waltz: r3sLooks entries, drawn by r3shots' pooled instanced meshes (no draw call of their own).
//  - vfx `needleplant`, `needletoss`, `parasoltoss`, `parasnap`: r3vLooks, drawn into r3artfx's shared batches.
//  - own layer 'artx0' (order 93, after r3artfx filled its batches): the standing needles (two instanced meshes, jade
//    and gold, one draw call each while up), the parasols (one instanced mesh: open zones, the waltz pair, tossed and
//    closing ones), and the threads, rain, swirls, shadows and cut sparks appended to r3artfx's batches (no extra call).
//  - the parasol zone is skipped by r3zones (r3zLookId.parasol=-1) and drawn here.
// The 2D held/aura/zone/shot/fx painters never run in 3D (r3Native flags), so nothing of Group 0 reaches a paint plane.
// Everything is created in init(); frame() only writes instance matrices and appends batch vertices.
const r3x0Tau=Math.PI*2
const r3x0PinCap=32,r3x0ParCap=16,r3x0DecCap=48
let r3x0Ok=false,r3x0PinJ=null,r3x0PinG=null,r3x0Par=null,r3x0Dec=null,r3x0DecN=0
let r3x0Hx=0,r3x0Hh=30,r3x0Hz=0,r3x0Ax=0,r3x0Ay=0,r3x0Az=0
const r3x0K=window.THREE?{m:new THREE.Matrix4(),p:new THREE.Vector3(),s:new THREE.Vector3(),q:new THREE.Quaternion(),
 e:new THREE.Euler(0,0,0,'XZY'),d:new THREE.Vector3(),down:new THREE.Vector3(0,-1,0)}:null

// ---- shots (r3shots' blade and petal paths) ----
if(window.THREE&&typeof r3sLooks==='object'){
 const C=s=>new THREE.Color(s)
 r3sLooks.needle={t:'b',len:19,w:3,col:C('#effff8'),tr:C('#81ffe1'),trl:40,trw:4.4,glow:C('#81ffe1'),gs:26,hilt:C('#4f9a80')}
 r3sLooks.shuttle={t:'b',len:17,w:4,col:C('#fffaf0'),tr:C('#ffd98a'),trl:40,trw:5,glow:C('#ffd98a'),gs:32,hilt:C('#e0b04a')}
 if(r3sLooks.bloom)r3sLooks.bloom.bySrc=Object.assign(r3sLooks.bloom.bySrc||{},{waltz:{t:'p',col:C('#ff8fb5'),glow:C('#ffc2d6'),gs:34}})
 if(r3sLooks.petal)r3sLooks.petal.bySrc=Object.assign(r3sLooks.petal.bySrc||{},{parasol:{t:'p',col:C('#f7a8b8'),glow:C('#ffe3ea'),gs:18}})
}
// ---- the parasol zone is drawn by this layer, not by r3zones' generic ground shader ----
if(typeof r3zLookId==='object')r3zLookId.parasol=-1

// ---- small helpers (no allocation) ----
// Point on a toss arc into r3x0Ax/Ay/Az: from (x,y) at height h0 to (x2,y2) at h1, lifted by sin(pi t)*lift.
function r3x0Arc(f,t,h0,h1,lift){
 r3x0Ax=f.x+(f.x2-f.x)*t;r3x0Az=f.y+(f.y2-f.y)*t;r3x0Ay=h0+(h1-h0)*t+Math.sin(Math.PI*t)*lift
}
// A thread of sword light: wide soft glow + thin bright core (camera-facing, a faint shimmer), and its trace on the ground.
function r3x0Thread(x0,y0,z0,x1,y1,z1,glow,core,fl,ph,t,al,stitched){
 const A=r3vA,n=6
 for(let i=0;i<n;i++){
  const u=i/(n-1),w=Math.sin(Math.PI*u)*1.3*Math.sin(t*13+ph+u*9)
  r3vPX[i]=x0+(x1-x0)*u;r3vPY[i]=y0+(y1-y0)*u+w;r3vPZ[i]=z0+(z1-z0)*u
 }
 if(stitched){r3vC('#043e49');r3vStrip(r3vS,n,5,0,false,.92,.92)}
 r3vC(glow);r3vStrip(A,n,7+4*fl,1,false,(.32+.3*fl)*al,(.32+.3*fl)*al)
 r3vC(core);r3vStrip(r3vS,n,1.7+.9*fl,0,false,.9*al,.9*al)
 r3vC(glow);r3vLine(A,x0,1.3,z0,x1,1.3,z1,6,1,true,(.1+.1*fl)*al,(.1+.1*fl)*al)
 if(stitched)r3x0Stitch(x0,y0,z0,x1,y1,z1,t,ph,fl)
}
// Heaven-Stitching Needle: a gold shuttle sews a loose helix around the taut
// cutting line. Endpoints stay attached to the same pins as the combat test.
function r3x0Stitch(x,y,z,tx,ty,tz,t,phase,flash){
 const dx=tx-x,dy=ty-y,dz=tz-z,d=Math.hypot(dx,dz)
 if(d<15)return
 const n=r3vQm<.6?12:26,r=Math.min(8,d*.063),a=phase+t*4
 for(let i=0;i<=n;i++){
  const u=i/n,w=Math.sin(u*Math.PI)*r,b=u*4*Math.PI-a,bend=w*Math.sin(b)/d
  r3vPX[i]=x+u*dx-dz*bend;r3vPY[i]=y+u*dy+w*Math.cos(b);r3vPZ[i]=z+u*dz+dx*bend
 }
 r3vC('#8d5118');r3vStrip(r3vS,n+1,2.6,1,false,.84,.84)
 r3vC('#ffd989');r3vStrip(r3vA,n+1,1.55,1,false,.86,.86)
 const u=(t*.74+phase)%1,h=y+u*dy,w=3+flash*1.7,len=Math.min(d*.15,13)
 const px=x+u*dx,pz=z+u*dz,nx=dx/d,nz=dz/d
 r3vC('#45fff1');r3vGlowBill(r3vA,px,h,pz,14+flash*9,.45)
 r3vC('#ffef9e');r3vQ(r3vA,px-nx*len,h,pz-nz*len,.2,
  px-nz*w,h+2,pz+nx*w,1,px+nz*w,h-2,pz-nx*w,1,px+nx*len,h,pz+nz*len,.8)
}
// A split jade-and-gold seal floats under each awakened needle.
function r3x0Seal(x,z,alpha,t){
 for(let i=0;i<3;i++){
  const b=t*.92+i*r3x0Tau/3,c=Math.cos(b),s=Math.sin(b)
  r3vC('#075253');r3vArc(r3vS,x,z,2,22,b+.14,b+1.98,5,0,alpha*.86,alpha*.86,9)
  r3vC('#63ffdf');r3vArc(r3vA,x,z,2.3,22,b+.14,b+1.98,2.5,0,alpha,alpha*.4,9)
  r3vC('#ffcb68');r3vQ(r3vS,x+c*16,2,z+s*16,alpha,x+c*22-s*3,3,z+s*22+c*3,alpha,
   x+c*22+s*3,3,z+s*22-c*3,alpha,x+c*30,4,z+s*30,alpha)
 }
 r3vC('#69e7dc');r3vLine(r3vA,x,17,z,x,72,z,13,2,false,.61*alpha,0)
 r3vC('#ffdc78')
 r3vLine(r3vA,x-8,47,z,x+8,47,z,1.5,0,false,.7*alpha,.7*alpha)
 r3vLine(r3vA,x,42,z,x,62,z,2.4,2,false,alpha,0)
}
// Ground mark of a standing needle: dark contact shadow, soft glow, thin ring, a glint on the pommel.
function r3x0PinDeco(x,z,a,warm,s,t){
 r3vC('#07191c');r3vFan(r3vD,x,.8,z,1,0,0,0,0,1,10,.38*a,0,10)
 r3vC(warm?'#ffd98a':'#9fe7c8');r3vFan(r3vA,x,37.5*s,z,r3vRx,r3vRy,r3vRz,r3vUx,r3vUy,r3vUz,5+1.5*Math.sin(t*6+x),.6*a,0,8)
 r3vLine(r3vA,x,0,z,x,30*s,z,9*s,1,false,.35*a,.15*a)
 // ground decal (soft glow + crisp ring): one instance of the shared decal mesh, tinted, no vertex writes
 if(r3x0DecN<r3x0DecCap){
  const o=r3x0DecN*16,M=r3x0Dec.instanceMatrix.array,S=40
  M[o]=S;M[o+5]=S;M[o+10]=S;M[o+12]=x;M[o+13]=1.3;M[o+14]=z;M[o+15]=1
  const C=r3x0Dec.instanceColor.array,c=r3x0DecN*3,k=a*(warm?1:.95)
  C[c]=(warm?1:.62)*k;C[c+1]=(warm?.86:1)*k;C[c+2]=(warm?.55:.86)*k
  r3x0DecN++
 }
}
// Needle rain under a parasol: short pale strokes falling from the canopy, a tiny splash ring where each lands.
function r3x0Rain(x,z,r,top,al,col,seed,cnt){
 const A=r3vA,tm=time
 r3vC(col)
 for(let i=0;i<cnt;i++){
  const ph=tm*2.4+i*.37+seed,cyc=Math.floor(ph),f=ph-cyc,a=i*2.4+cyc*1.7,d=r*(.2+.75*((i*.61+cyc*.29)%1))
  const px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d,h=top*(1-f)
  r3vLine(A,px,h+11,pz,px,h,pz,1.7,0,false,.15*al,.9*al)
  if(f>.8)r3vArc(A,px,pz,1,2+9*(f-.8)/.2,0,r3x0Tau,1.2,0,.6*al*(1-f)/.2,.6*al*(1-f)/.2,8)
 }
}
// The pull under a parasol: an outer ring, a soft disc and two ribbons spiralling inward.
function r3x0Swirl(x,z,r,al,col,t){
 const A=r3vA
 r3vC(col)
 r3vFan(A,x,1,z,1,0,0,0,0,1,r,.1*al,0,16)
 r3vArc(A,x,z,1.5,r,0,r3x0Tau,1.6,0,.22*al,.22*al,32)
 for(let k=0;k<2;k++){
  const a0=-t*2.2+k*Math.PI,n=12
  for(let i=0;i<n;i++){
   const s=i/(n-1),a=a0+s*2.2,d=r*(.95-.55*s)
   r3vPX[i]=x+Math.cos(a)*d;r3vPY[i]=2+3*s;r3vPZ[i]=z+Math.sin(a)*d
  }
  r3vStrip(A,n,6,4,true,.05*al,.55*al)
 }
}
// Two folded halves catch the light separately as each blossom turns.
function r3x0Petal(x,y,z,a,size,tilt,alpha){
 const dx=Math.cos(a)*size,dz=Math.sin(a)*size
 const w=Math.cos(tilt)*.51,h=Math.sin(tilt)*size*.52
 for(let side=-1;side<=1;side+=2){
  r3vC(side<0?'#e63e79':'#ff9ca8')
  r3vQ(r3vS,x-dx,y,z-dz,alpha,x+dx*.24-dz*w*side,y+h*side,z+dz*.24+dx*w*side,alpha,
   x+dx*.56,y+size*.22,z+dz*.56,alpha,x+dx*.93-dz*w*side*.58,y+size*.26+h*side*.58,z+dz*.93+dx*w*side*.58,alpha)
 }
 r3vC('#ffe7bf')
 r3vLine(r3vA,x-dx*.82,y,z-dz*.82,x+dx*.58,y+size*.22,z+dz*.58,1.7,2,false,alpha,.16*alpha)
}
// Blossoms After Rain. Eight curling silk streamers wind under the parasol
// and unfurl in the eight launch directions when the canopy closes.
function r3x0Bloom(x,z,r,alpha,rot,u){
 const snap=u>=0,n=r3vQm<.6?8:16
 for(let j=0;j<8;j++){
  const base=j*Math.PI/4,turn=snap?base+(1-u)*.39:base+rot*.42
  let px,py,pz
  for(let i=0;i<=n;i++){
   const s=i/n,a=turn+(s-1)*(snap?1-u*.7:1.22)
   const d=r*(snap?.14+.56*s+u*(.27+.24*s):.45+.5*s)
   px=x+Math.cos(a)*d;pz=z+Math.sin(a)*d
   py=snap?9+s*55*Math.sin(u*Math.PI):12+19*(1-s)+8*Math.sin(rot+j*2+s*4)
   r3vPX[i]=px;r3vPY[i]=py;r3vPZ[i]=pz
  }
  r3vC('#b5235e');r3vStrip(r3vS,n+1,snap?13:7,4,true,.08*alpha,.82*alpha)
  r3vC(j%2?'#ffe6ab':'#ff6b9f');r3vStrip(r3vA,n+1,snap?6:2.8,1,true,.16*alpha,.94*alpha)
  r3x0Petal(px,py,pz,turn+1.05,(snap?14:9)*(j%2?.8:1),Math.sin(j+rot)*1.24,alpha)
  if(r3vQm>=.6){
   const k=(n*.61)|0
   r3x0Petal(r3vPX[k],r3vPY[k]+10,r3vPZ[k],turn+.6,6,j+rot,.91*alpha)
  }
 }
}
// Gold piping and alternating silk pendants. The canopy's own matrix
// keeps each hanging cord on its rib while the paper spins and tilts.
function r3x0Fringe(rot,alpha){
 const K=r3x0K,v=K.d,A=r3vA
 for(let i=0;i<10;i++){
  for(let j=0;j<=4;j++){
   const a=(i+j*.25)*r3x0Tau/10,r=1-.12*Math.sin(j*Math.PI*.25)
   v.set(Math.cos(a)*r,-.01,Math.sin(a)*r).applyMatrix4(K.m)
   r3vPX[j]=v.x;r3vPY[j]=v.y;r3vPZ[j]=v.z
  }
  r3vC('#8b381e');r3vStrip(r3vS,5,2.9,0,true,alpha,.88*alpha)
  r3vC('#ffda79');r3vStrip(A,5,1.7,0,true,.95*alpha,.7*alpha)
  const x=v.x,h=v.y,z=v.z,a=(i+1)*r3x0Tau/10+rot
  const dx=6*Math.sin(a),dz=-6*Math.cos(a),l=11+Math.sin(2*rot+i)*1.5
  r3vC('#ffdf8f');r3vGlowBill(A,x,h,z,6,alpha*.8)
  if(i%2===0&&r3vQm>=.6){
   r3vLine(A,x,h,z,x+dx,h-l,z+dz,1.45,0,false,alpha,.76*alpha)
   r3vC('#ad1045');r3vLine(r3vS,x+dx,h-l,z+dz,x+2*dx,h-l-12,z+2*dz,5,3,false,alpha,.91*alpha)
   r3vC('#ff6982');r3vLine(A,x+dx,h-l,z+dz,x+2*dx,h-l-12,z+2*dz,3.6,3,false,alpha,.68*alpha)
   r3vC('#ffe1a7');r3vGlowBill(A,x+dx,h-l,z+dz,4,alpha)
  }
 }
}
// One parasol instance: centre (x,h,z), canopy radius rad, spin rot, fold 1 open -> 0 shut.
function r3x0PutPar(i,x,h,z,rad,rot,fold,tilt){
 const K=r3x0K,f=Math.max(.06,fold)
 K.p.set(x,h,z);K.e.set(tilt*Math.sin(rot*.7),-rot,tilt*Math.cos(rot*.7));K.q.setFromEuler(K.e)
 K.s.set(rad*f,rad*(1+.9*(1-f)),rad*f)
 K.m.compose(K.p,K.q,K.s);r3x0Par.setMatrixAt(i,K.m)
}

// ---- vfx looks (r3artfx batches) ----
function r3x0Plant(f,k,u){
 const A=r3vA,x=f.x,z=f.y,r=f.r*(.45+.65*u),col=f.warm?'#ffe7a0':'#c9f2dc'
 r3vC(col);r3vGlowFlat(A,x,z,1.5,r*1.1,.3*k);r3vRing(A,x,z,2.5,r,3,k)
 r3vWall(A,x,z,0,r,r*1.02,16*k,.35*k,0,32)
 r3vC('#ffffff');r3vArc(A,x,z,3,r*.8,0,r3x0Tau,1.2,0,k,k,32)
 r3vLine(A,x,0,z,x,(f.warm?22:44)*k+6,z,3*k+1,2,false,.6*k,0)
 if(u<.2)r3vFlash(x,30,z,f.warm?'#ffd98a':'#81ffe1',.9*(1-u/.2))
}
function r3x0TossNeedle(f,k,u){
 r3vC('#c9f2dc')
 for(let i=1;i<=5;i++){
  const v=u-i*.06
  if(v<=0)break
  r3x0Arc(f,v,30,4,55);r3vGlowBill(r3vA,r3x0Ax,r3x0Ay,r3x0Az,3.2-i*.4,.55)
 }
}
function r3x0TossPar(f,k,u){
 r3vC('#07191c');r3vGlowFlat(r3vD,f.x+(f.x2-f.x)*u,f.y+(f.y2-f.y)*u,.8,f.r*.45*u+8,.35)
 r3vC('#ff8fb5')
 for(let i=1;i<=4;i++){
  const v=u-i*.07
  if(v<=0)break
  r3x0Arc(f,v,30,56,80);r3vGlowBill(r3vA,r3x0Ax,r3x0Ay,r3x0Az,7-i,.4-.07*i)
 }
}
function r3x0Snap(f,k,u){
 const A=r3vA,x=f.x,z=f.y,R=f.r*.8,r1=R*(.55+.6*u),r2=R*(.45+.6*u)
 r3vC('#ff8fb5');r3vGlowFlat(A,x,z,1.5,R*1.1,.22*k);r3vRing(A,x,z,3,r1,6*k+1,k)
 r3vWall(A,x,z,0,r1,r1*1.03,26*k,.35*k,0,40)
 r3vC('#fff4f6');r3vArc(A,x,z,3.5,r2,0,r3x0Tau,2,0,k,k,40)
 if(!f.land&&p.awake?.parasol)r3x0Bloom(x,z,f.r,k,(f.rot||0)+u*3,u)
 const d=f.r*(.3+.7*u),h=6+34*Math.sin(Math.PI*Math.min(1,u*1.2)),rot=f.rot||0
 for(let i=0;i<10;i++){
  const a=i*r3x0Tau/10+rot+u*.8,px=x+Math.cos(a)*d,pz=z+Math.sin(a)*d,ca=Math.cos(a*3+u*9),sa=Math.sin(a*3+u*9)
  r3vC('#ffd0da');r3vGlowBill(A,px,h,pz,7,.6*k)
  r3vC('#ff9fbb');r3vQ(r3vS,px+ca*4,h,pz+sa*4,k,px-sa*2.4,h+1,pz+ca*2.4,k,px+sa*2.4,h-1,pz-ca*2.4,k,px-ca*4,h,pz-sa*4,k)
 }
 if(u<.22)r3vFlash(x,44,z,'#ff8fb5',1.4*(1-u/.22))
}
if(typeof r3vLooks==='object'){
 r3vLooks.needleplant=r3x0Plant
 r3vLooks.needletoss=r3x0TossNeedle
 r3vLooks.parasoltoss=r3x0TossPar
 r3vLooks.parasnap=r3x0Snap
}

// ---- geometry ----
// Bakes a list [[geometry, colour, flat?]] into one non-indexed vertex-colour geometry (soft fixed light).
function r3x0Bake(parts){
 const L=new THREE.Vector3(.45,.8,.5).normalize(),c=new THREE.Color()
 let n=0
 const gs=parts.map(q=>{const g=q[0].index?q[0].toNonIndexed():q[0];g.computeVertexNormals();n+=g.attributes.position.count;return g})
 const pos=new Float32Array(n*3),col=new Float32Array(n*3)
 let o=0
 gs.forEach((g,i)=>{
  const a=g.attributes.position,nm=g.attributes.normal
  c.set(parts[i][1])
  for(let k=0;k<a.count;k++){
   const sh=parts[i][2]?1:.62+.5*Math.max(0,nm.getX(k)*L.x+nm.getY(k)*L.y+nm.getZ(k)*L.z)
   pos[(o+k)*3]=a.getX(k);pos[(o+k)*3+1]=a.getY(k);pos[(o+k)*3+2]=a.getZ(k)
   col[(o+k)*3]=Math.min(1,c.r*sh);col[(o+k)*3+1]=Math.min(1,c.g*sh);col[(o+k)*3+2]=Math.min(1,c.b*sh)
  }
  o+=a.count;g.dispose()
 })
 const geo=new THREE.BufferGeometry()
 geo.setAttribute('position',new THREE.BufferAttribute(pos,3));geo.setAttribute('color',new THREE.BufferAttribute(col,3))
 return geo
}
// A needle-sword standing point-down: origin on the ground, tip 3 under it, pommel at 37.5.
function r3x0PinGeo(blade,guard,grip,pom){
 const b=new THREE.ConeGeometry(2.4,30,4);b.rotateX(Math.PI);b.scale(1,1,.42);b.translate(0,12,0)
 const e=new THREE.ConeGeometry(.9,29,4);e.rotateX(Math.PI);e.scale(1,1,1.2);e.translate(0,12.4,0)
 const g=new THREE.BoxGeometry(10,1.8,3);g.translate(0,27.6,0)
 const h=new THREE.CylinderGeometry(1,1.15,8,6);h.translate(0,32.5,0)
 const s=new THREE.SphereGeometry(1.9,6,4);s.translate(0,37.4,0)
 return r3x0Bake([[b,blade],[e,'#ffffff',true],[g,guard],[h,grip],[s,pom]])
}
// Oil-paper parasol, canopy radius 1: ten scalloped rose panels (alternate shades), a pale sheen ring, dark ribs,
// a plum branch in blossom on top, a crown knob, the shaft and handle below.
function r3x0ParGeo(){
 const P=[],C=[],c=new THREE.Color()
 const RR=[0,.12,.3,.38,.44,.6,.8,.93,1]
 const yOf=r=>.3*(1-Math.pow(r,1.8))-.02
 const pt=(a,r,ph)=>{const s=1-.12*Math.sin(Math.PI*ph)*r;return [Math.cos(a)*r*s,yOf(r),Math.sin(a)*r*s]}
 const tri=(a,b,d,col)=>{P.push(...a,...b,...d);c.set(col);for(let i=0;i<3;i++)C.push(c.r,c.g,c.b)}
 const shade=(col,r)=>{c.set(col);const sh=.78+.28/Math.sqrt(1+Math.pow(.54*Math.pow(r,.8),2));return '#'+c.multiplyScalar(sh).getHexString()}
 for(let pn=0;pn<10;pn++){
  const base=pn%2?'#e891a6':'#f7a8b8'
  for(let j=0;j<RR.length-1;j++){
   const r0=RR[j],r1=RR[j+1]
   let col=r0>=.38&&r1<=.44?'#ffe3ea':r1<=.12?'#8a3646':j===RR.length-2?'#d97a92':base
   col=shade(col,(r0+r1)/2)
   for(let i=0;i<4;i++){
    const f0=i/4,f1=(i+1)/4,a0=(pn+f0)*r3x0Tau/10,a1=(pn+f1)*r3x0Tau/10
    const A=pt(a0,r0,f0),B=pt(a1,r0,f1),D=pt(a0,r1,f0),E=pt(a1,r1,f1)
    tri(A,D,B,col);tri(B,D,E,col)
   }
  }
 }
 // ribs: thin dark strips riding just above the paper
 for(let k=0;k<10;k++){
  const a=k*r3x0Tau/10,ca=Math.cos(a),sa=Math.sin(a),w=.014
  for(let j=0;j<8;j++){
   const r0=.08+.89*j/8,r1=.08+.89*(j+1)/8,y0=yOf(r0)+.008,y1=yOf(r1)+.008
   const A=[ca*r0-sa*w,y0,sa*r0+ca*w],B=[ca*r0+sa*w,y0,sa*r0-ca*w],D=[ca*r1-sa*w,y1,sa*r1+ca*w],E=[ca*r1+sa*w,y1,sa*r1-ca*w]
   tri(A,D,B,'#6b2434');tri(B,D,E,'#6b2434')
  }
 }
 // plum branch: quadratic curves in the canopy plane (canvas x,y -> x,z), drawn as flat strips on the surface
 const strip=(x0,z0,cx,cz,x1,z1,w,col,n)=>{
  let px=x0,pz=z0
  for(let i=1;i<=n;i++){
   const t=i/n,qx=(1-t)*(1-t)*x0+2*(1-t)*t*cx+t*t*x1,qz=(1-t)*(1-t)*z0+2*(1-t)*t*cz+t*t*z1
   const dx=qx-px,dz=qz-pz,l=Math.hypot(dx,dz)||1,nx=-dz/l*w,nz=dx/l*w
   const ya=yOf(Math.hypot(px,pz))+.014,yb=yOf(Math.hypot(qx,qz))+.014
   tri([px+nx,ya,pz+nz],[qx+nx,yb,qz+nz],[px-nx,ya,pz-nz],col);tri([px-nx,ya,pz-nz],[qx+nx,yb,qz+nz],[qx-nx,yb,qz-nz],col)
   px=qx;pz=qz
  }
 }
 strip(-.78,.35,-.2,.1,.15,-.55,.024,'#4a2a22',10)
 strip(-.3,.15,-.2,.3,-.1,.45,.018,'#4a2a22',4)
 const disc=(x,z,r,dy,col)=>{
  const y=yOf(Math.hypot(x,z))+dy
  for(let i=0;i<6;i++){const a0=i*r3x0Tau/6,a1=(i+1)*r3x0Tau/6;tri([x,y,z],[x+Math.cos(a1)*r,y,z+Math.sin(a1)*r],[x+Math.cos(a0)*r,y,z+Math.sin(a0)*r],col)}
 }
 const BL=[[-.55,.24],[-.12,.02],[.08,-.42],[-.1,.43]],b=.055
 for(const [bx,bz] of BL){
  for(let j=0;j<5;j++){const a=j*r3x0Tau/5;disc(bx+Math.cos(a)*b,bz+Math.sin(a)*b,b,.02,'#fff4f6')}
  disc(bx,bz,b*.7,.026,'#d0344e')
 }
 const geo=new THREE.BufferGeometry()
 geo.setAttribute('position',new THREE.Float32BufferAttribute(P,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(C,3))
 // crown knob, shaft and handle (lit by the fixed bake) merged in
 const knob=new THREE.SphereGeometry(.06,6,4);knob.translate(0,.31,0)
 const shaft=new THREE.CylinderGeometry(.022,.022,.95,5);shaft.translate(0,-.175,0)
 const hand=new THREE.SphereGeometry(.045,6,4);hand.translate(0,-.66,0)
 const rest=r3x0Bake([[knob,'#5a2430'],[shaft,'#6a4430'],[hand,'#7a2c3c']])
 const n1=geo.attributes.position.count,n2=rest.attributes.position.count
 const pos=new Float32Array((n1+n2)*3),col=new Float32Array((n1+n2)*3)
 pos.set(geo.attributes.position.array);pos.set(rest.attributes.position.array,n1*3)
 col.set(geo.attributes.color.array);col.set(rest.attributes.color.array,n1*3)
 geo.dispose();rest.dispose()
 const out=new THREE.BufferGeometry()
 out.setAttribute('position',new THREE.BufferAttribute(pos,3));out.setAttribute('color',new THREE.BufferAttribute(col,3))
 return out
}
function r3x0Inst(geo,cap,side){
 const m=new THREE.InstancedMesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false,side:side||THREE.FrontSide}),cap)
 if(side)Object.assign(m.material,{transparent:true,opacity:.86})
 m.frustumCulled=false;m.count=0;m.visible=false;m.castShadow=false;m.receiveShadow=false;m.renderOrder=3
 m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
 r3Root.add(m)
 return m
}
function r3x0Init(){
 if(r3x0Ok||!window.THREE||!r3Root)return
 r3x0PinJ=r3x0Inst(r3x0PinGeo('#effff8','#4f9a80','#2c5a50','#9fe7c8'),r3x0PinCap)
 r3x0PinG=r3x0Inst(r3x0PinGeo('#fffaf0','#e0b04a','#8a5a1a','#ffd98a'),r3x0PinCap)
 r3x0Par=r3x0Inst(r3x0ParGeo(),r3x0ParCap,THREE.DoubleSide)
 const cv=document.createElement('canvas');cv.width=cv.height=64
 const g=cv.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32)
 gr.addColorStop(0,'rgba(255,255,255,.34)');gr.addColorStop(.75,'rgba(255,255,255,.12)');gr.addColorStop(1,'rgba(255,255,255,0)')
 g.fillStyle=gr;g.fillRect(0,0,64,64);g.strokeStyle='rgba(255,255,255,.85)';g.lineWidth=2.2;g.beginPath();g.arc(32,32,27,0,r3x0Tau);g.stroke()
 const tex=new THREE.CanvasTexture(cv);tex.encoding=THREE.sRGBEncoding
 const dg=new THREE.PlaneGeometry(1,1);dg.rotateX(-Math.PI/2)
 r3x0Dec=new THREE.InstancedMesh(dg,new THREE.MeshBasicMaterial({map:tex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  fog:false,toneMapped:false}),r3x0DecCap)
 r3x0Dec.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(r3x0DecCap*3),3)
 r3x0Dec.instanceColor.setUsage(THREE.DynamicDrawUsage);r3x0Dec.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
 r3x0Dec.frustumCulled=false;r3x0Dec.count=0;r3x0Dec.visible=false;r3x0Dec.castShadow=false;r3x0Dec.renderOrder=4
 r3Root.add(r3x0Dec)
 r3x0Ok=true
}
function r3x0Hide(){
 if(!r3x0Ok)return
 r3x0Dec.count=0;r3x0Dec.visible=false;r3x0PinJ.count=0;r3x0PinJ.visible=false;r3x0PinG.count=0;r3x0PinG.visible=false;r3x0Par.count=0;r3x0Par.visible=false
}
function r3x0Up(m,n){
 m.count=n;m.visible=n>0
 if(n){const a=m.instanceMatrix;a.updateRange.offset=0;a.updateRange.count=n*16;a.needsUpdate=true}
}
// Standing needles of a state into mesh M from index n; returns the new count. Also draws their ground marks.
function r3x0Pins(M,pins,n,warm,t){
 const K=r3x0K,s=warm?.9:1.25
 for(let i=0;i<pins.length&&n<r3x0PinCap;i++){
  const pin=pins[i]
  if(!artVisible(pin.x,pin.y,60))continue
  const age=pin.max-pin.t,a=Math.min(1,pin.t/.3,age/.12+.3),drop=Math.max(0,1-age/.12)
  K.p.set(pin.x,70*drop*drop,pin.y)
  K.e.set(.05*Math.sin(t*5+pin.x),pin.x*.1,.05*Math.cos(t*4+pin.y));K.q.setFromEuler(K.e);K.s.set(s,s,s)
  K.m.compose(K.p,K.q,K.s);M.setMatrixAt(n++,K.m)
  r3x0PinDeco(pin.x,pin.y,a,warm,s,t)
  if(!warm&&p.awake.needle)r3x0Seal(pin.x,pin.y,a,t)
 }
 return n
}
// All threads of a state (hero hand to each pin, optionally pin to pin) and its cut sparks.
function r3x0Threads(w,pins,between,warm,t){
 const tm=time,fl=Math.max(0,1-(tm-(w.k||-9))/.25),glow=warm?'#ffd98a':'#81ffe1',core=warm?'#fffaf0':'#eafff6'
 const hy=warm?21:26,al=warm?Math.min(1,2.2/Math.sqrt(Math.max(1,pins.length))):1
 for(let i=0;i<pins.length;i++){
  const q=pins[i],age=q.max-q.t
  if(age<.1)continue
  r3x0Thread(r3x0Hx,r3x0Hh,r3x0Hz,q.x,hy,q.y,glow,core,fl,i*2.1,t,al,between)
 }
 if(between)for(let i=0;i<pins.length;i++)for(let j=i+1;j<pins.length;j++)
  r3x0Thread(pins[i].x,hy,pins[i].y,pins[j].x,hy,pins[j].y,glow,core,fl,i+j*1.7,t,al,true)
 r3vC(glow);r3vGlowBill(r3vA,r3x0Hx,r3x0Hh,r3x0Hz,5+4*fl,.6+.3*fl)
 if(!w.sp)return
 for(let i=0;i<16;i++){
  const s=w.sp[i],age=tm-s.t
  if(age<0||age>.2)continue
  const k=1-age/.2,r=10*k,x=s.x,z=s.y,y=16
  r3vC(glow);r3vFan(r3vA,x,y,z,r3vRx,r3vRy,r3vRz,r3vUx,r3vUy,r3vUz,14*k,.6*k,0,8)
  r3vC('#ffffff');r3vLine(r3vA,x-r,y,z,x+r,y,z,2.2,2,false,k,k);r3vLine(r3vA,x,y-r,z,x,y+r,z,2.2,1,false,k,k)
 }
}
function r3x0Frame(dt,t){
 if(!r3x0Ok)return
 const ar=typeof artRun!=='undefined'?artRun:null
 if(!ar||!ar.ws||typeof p==='undefined'||!p||!p.weapons||!r3vA){r3x0Hide();return}
 const ws=ar.ws,fu=p.fused||{}
 const nw=p.weapons.needle&&ws.needle&&ws.needle.pins&&ws.needle.pins.length?ws.needle:null
 const lw=fu.loom&&ws.loom&&ws.loom.pins&&ws.loom.pins.length?ws.loom:null
 const ww=fu.waltz&&ws.waltz&&ws.waltz.par?ws.waltz:null
 const any=nw||lw||ww||p.weapons.parasol||p.weapons.needle
 if(!any){r3x0Hide();return}
 const A=r3vA,n0=A.n,s0=r3vS.n,d0=r3vD.n,qm=r3vQm||1
 // the hero's right hand (threads are tied to it)
 const H=typeof r3hHand!=='undefined'&&r3hHand.ok&&r3hHand.tick>=r3hTick-1?r3hHand:null
 if(H){r3x0Hx=p.x+H.x;r3x0Hh=Math.max(14,Math.min(60,H.h));r3x0Hz=p.y+H.z}else{r3x0Hx=p.x;r3x0Hh=30;r3x0Hz=p.y}
 let nJ=0,nG=0,nP=0
 const dl=r3vDual;r3vDual=false;r3x0DecN=0
 if(nw){r3x0Threads(nw,nw.pins,!!p.awake.needle,false,t);nJ=r3x0Pins(r3x0PinJ,nw.pins,nJ,false,t)}
 if(lw){r3x0Threads(lw,lw.pins,false,true,t);nG=r3x0Pins(r3x0PinG,lw.pins,nG,true,t)}
 // open parasol zones: swirl, shadow, rain, the spinning canopy 40 above the ground
 const zs=ar.zones
 if(zs&&(p.weapons.parasol||zs.length))for(let i=0;i<zs.length;i++){
  const z=zs[i]
  if(z.look!=='parasol'||!artVisible(z.x,z.y,z.r))continue
  const age=z.max-z.life,k=z.life/z.max,open=Math.min(1,age/.15),fa=Math.min(1,k*4)
  r3x0Swirl(z.x,z.y,z.r,fa,'#f7a8b8',t)
  if(p.awake?.parasol)r3x0Bloom(z.x,z.y,z.r,fa*open,(z.rot||0)+age*2.4,-1)
  r3vC('#2a0f18');r3vGlowFlat(r3vD,z.x,z.y,.9,z.r*.5*(.6+.4*open),.4*fa)
  r3x0Rain(z.x,z.y,z.r*.85,50,.85*fa,'#ffe9f0',z.x*.01,(12*qm)|0)
  if(nP<r3x0ParCap){
   const rot=(z.rot||0)+age*2.4
   r3x0PutPar(nP++,z.x,56,z.y,z.r*.55*(.6+.4*open),rot,1,.08)
   if(p.awake?.parasol)r3x0Fringe(rot,fa*open)
  }
 }
 // the waltz: two parasols that never close, a faint corridor to each
 if(ww){
  const R=150*p.area
  for(let i=0;i<2;i++){
   const par=ww.par[i]
   if(par.toss>0)continue
   r3vC('#ff8fb5');r3vLine(A,p.x,1.2,p.y,par.x,1.2,par.y,16,1,true,.12,.12)
   if(!artVisible(par.x,par.y,R))continue
   r3x0Swirl(par.x,par.y,R,1,'#ff8fb5',t)
   r3vC('#2a0f18');r3vGlowFlat(r3vD,par.x,par.y,.9,R*.42,.35)
   r3x0Rain(par.x,par.y,R*.85,54,.8,'#ffe9f0',i*3.3,(14*qm)|0)
   if(nP<r3x0ParCap)r3x0PutPar(nP++,par.x,60,par.y,R*.45,par.rot,1,.07)
  }
 }
 // vfx that carry a mesh: the tossed needle, the tossed parasol, the parasol snapping shut
 const vfx=ar.vfx,K=r3x0K
 if(vfx)for(let i=0;i<vfx.length;i++){
  const f=vfx[i],lk=f.look
  if(lk!=='needletoss'&&lk!=='parasoltoss'&&lk!=='parasnap')continue
  if(!(f.life>0)||!(f.max>0))continue
  const u=1-Math.max(0,Math.min(1,f.life/f.max))
  if(lk==='needletoss'){
   if(nJ>=r3x0PinCap)continue
   r3x0Arc(f,u,30,4,55);const x=r3x0Ax,y=r3x0Ay,z=r3x0Az
   r3x0Arc(f,Math.min(1,u+.05),30,4,55)
   K.d.set(r3x0Ax-x,r3x0Ay-y,r3x0Az-z)
   if(K.d.lengthSq()<1e-6)K.d.set(0,-1,0)
   K.d.normalize();K.q.setFromUnitVectors(K.down,K.d)
   K.p.set(x,y,z);K.s.set(.8,.8,.8);K.m.compose(K.p,K.q,K.s);r3x0PinJ.setMatrixAt(nJ++,K.m)
  }else if(lk==='parasoltoss'){
   if(nP>=r3x0ParCap)continue
   r3x0Arc(f,u,30,56,80)
   r3x0PutPar(nP++,r3x0Ax,r3x0Ay,r3x0Az,f.r*.55*(.4+.6*u),t*9,1,.25)
  }else if(!f.land&&u<.45&&nP<r3x0ParCap)r3x0PutPar(nP++,f.x,56,f.y,f.r*.55,f.rot||0,1-u/.45,.05)
 }
 r3vDual=dl
 r3x0Up(r3x0PinJ,nJ);r3x0Up(r3x0PinG,nG);r3x0Up(r3x0Par,nP);r3x0Up(r3x0Dec,r3x0DecN)
 if(r3x0DecN){const c=r3x0Dec.instanceColor;c.updateRange.offset=0;c.updateRange.count=r3x0DecN*3;c.needsUpdate=true}
 if(A.n!==n0)r3vFinish(A)
 if(r3vS.n!==s0)r3vFinish(r3vS)
 if(r3vD.n!==d0)r3vFinish(r3vD)
}
if(window.THREE&&typeof r3Layer==='function'){
 r3Layer({name:'artx0',order:93,init:r3x0Init,begin:r3x0Hide,frame:r3x0Frame,end:r3x0Hide})
}
