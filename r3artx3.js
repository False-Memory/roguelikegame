// r3artx3.js (prefix r3x3) - wave 8: native 3D effects for Group 3, Lu Mo (hero 5): Cinnabar Circle (loop),
// Writ of Judgment (writ), Never-Dry Inkstone (passive, no art), Encircling Sea of Ink (inksea), Ledger of Life and
// Death (ledger). Every top-level name starts with r3x3.
// - vfx looks loopseal / verdict / acquit / bookclose: r3vLooks entries, drawn into r3artfx's pooled vertex batches.
// - zones loopfire / inksea: r3zones is told to skip them (look id 13 = hidden there); this layer draws the real
//   closed shape (fan fill + fire curtain / ink + embers) into the same batches.
// - held art: the cinnabar path ribbon (loop / inksea), the case rings over the accused (writ / ledger), a cinnabar
//   glint in the hero's brush hand (r3hHand) while a line is being drawn.
// - glyph cards: ONE InstancedMesh with a canvas atlas drawn once at init (tablets 判 簿, seals 勾 墨 判 簿, the ink
//   tag, the shut ledger). Per-instance atlas cell + alpha in one small attribute. 1 draw call, hidden when unused.
// The trail / flicks of the unions are brush ink (zones 'ink*', shots 'inkdot'): already native in r3zones / r3shots.
// No per-frame allocation, no texture upload after init, no material change after init.
const r3x3Tau=Math.PI*2
const r3x3Cap=288
const r3x3={ok:false,mesh:null,iD:null,n:0,cam:null,used:false}

// ---- glyph card atlas (512x256, 8 cells of 128) ----
// 0 tablet 判, 1 tablet 簿, 2 seal 勾, 3 seal 墨, 4 seal 判, 5 seal 簿, 6 ink tag, 7 shut ledger cover
function r3x3Atlas(){
 const cv=document.createElement('canvas');cv.width=512;cv.height=256
 const g=cv.getContext('2d')
 g.textAlign='center';g.textBaseline='middle'
 const cell=(i,fn)=>{g.save();g.translate((i%4)*128+64,(i>>2)*128+64);fn();g.restore()}
 const tablet=gl=>()=>{
  g.fillStyle='#2a1d14';g.fillRect(-38,-52,76,104)
  g.strokeStyle='#c9a86a';g.lineWidth=7;g.strokeRect(-38,-52,76,104)
  g.fillStyle='#f4e6b8';g.font='bold 60px serif';g.fillText(gl,0,3)
 }
 const seal=gl=>()=>{
  g.fillStyle='#b8321e';g.fillRect(-58,-58,116,116)
  g.strokeStyle='#f4e6b8';g.lineWidth=7;g.strokeRect(-45,-45,90,90)
  g.fillStyle='#f4e6b8';g.font='bold 66px serif';g.fillText(gl,0,4)
 }
 cell(0,tablet('判'));cell(1,tablet('簿'))
 cell(2,seal('勾'));cell(3,seal('墨'));cell(4,seal('判'));cell(5,seal('簿'))
 cell(6,()=>{g.fillStyle='#16120f';g.fillRect(-26,-52,52,104);g.strokeStyle='#f4e6b8';g.lineWidth=9;g.strokeRect(-26,-52,52,104)
  g.fillStyle='#d8553a';g.fillRect(-12,-34,24,24)})
 cell(7,()=>{g.fillStyle='#f4e6b8';g.fillRect(-46,-58,92,116);g.strokeStyle='#5a4630';g.lineWidth=6;g.strokeRect(-46,-58,92,116)
  g.fillStyle='#5a4630';g.fillRect(-46,-58,10,116);g.fillStyle='#b8321e';g.font='bold 62px serif';g.fillText('簿',5,3)})
 const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;t.anisotropy=4
 return t
}
function r3x3Init(){
 if(r3x3.ok||!window.THREE||typeof r3Root==='undefined'||!r3Root)return
 const mat=new THREE.MeshBasicMaterial({map:r3x3Atlas(),transparent:true,depthWrite:false,side:THREE.DoubleSide,fog:false,toneMapped:false})
 mat.onBeforeCompile=sh=>{
  sh.vertexShader='attribute vec3 iD;\nvarying float vA;\n'+sh.vertexShader.replace('#include <uv_vertex>','#include <uv_vertex>\n vUv=vUv*vec2(.25,.5)+iD.xy;vA=iD.z;')
  sh.fragmentShader='varying float vA;\n'+sh.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n diffuseColor.a*=vA;')
 }
 mat.customProgramCacheKey=()=>'r3x3card'
 const m=new THREE.InstancedMesh(new THREE.PlaneGeometry(1,1),mat,r3x3Cap)
 const iD=new THREE.InstancedBufferAttribute(new Float32Array(r3x3Cap*3),3)
 iD.setUsage(THREE.DynamicDrawUsage);m.geometry.setAttribute('iD',iD)
 m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
 m.frustumCulled=false;m.count=0;m.visible=false;m.castShadow=false;m.receiveShadow=false;m.renderOrder=7
 r3Root.add(m)
 r3x3.mesh=m;r3x3.iD=iD;r3x3.ok=true
 r3zLookId.loopfire=13;r3zLookId.inksea=13
}
// One card: cell 0..7, centre (x,y,z), size w x h, alpha a. flat: lies on the ground turned by rot; else billboard.
function r3x3Card(cell,x,y,z,w,h,a,flat,rot){
 if(!r3x3.ok||r3x3.n>=r3x3Cap||a<=.01)return
 const i=r3x3.n++,o=i*16,M=r3x3.mesh.instanceMatrix.array,d=r3x3.iD.array
 if(flat){
  const c=Math.cos(rot),s=Math.sin(rot)
  M[o]=c*w;M[o+1]=0;M[o+2]=s*w;M[o+3]=0
  M[o+4]=s*h;M[o+5]=0;M[o+6]=-c*h;M[o+7]=0
  M[o+8]=0;M[o+9]=1;M[o+10]=0;M[o+11]=0
 }else{
  const e=r3Camera.matrixWorld.elements
  M[o]=e[0]*w;M[o+1]=e[1]*w;M[o+2]=e[2]*w;M[o+3]=0
  M[o+4]=e[4]*h;M[o+5]=e[5]*h;M[o+6]=e[6]*h;M[o+7]=0
  M[o+8]=e[8];M[o+9]=e[9];M[o+10]=e[10];M[o+11]=0
 }
 M[o+12]=x;M[o+13]=y;M[o+14]=z;M[o+15]=1
 d[i*3]=(cell&3)*.25;d[i*3+1]=cell>>2?0:.5;d[i*3+2]=Math.min(1,a)
}
function r3x3CardsUp(){
 if(!r3x3.ok)return
 const m=r3x3.mesh,n=r3x3.n
 m.count=n;m.visible=n>0
 if(n){
  const a=m.instanceMatrix;a.updateRange.offset=0;a.updateRange.count=n*16;a.needsUpdate=true
  const d=r3x3.iD;d.updateRange.offset=0;d.updateRange.count=n*3;d.needsUpdate=true
 }
 r3x3.n=0
}

// ---- polygon helpers (pts = flat [x0,y0,x1,y1,...] of a closed shape) ----
function r3x3Fill(B,pts,cx,cz,y,aC,aE){
 const n=pts.length>>1
 if(n<3||B.n+n*3>B.max)return
 let px=pts[2*n-2],pz=pts[2*n-1]
 for(let i=0;i<n;i++){
  const x=pts[2*i],z=pts[2*i+1]
  r3vT(B,cx,y,cz,aC,px,y,pz,aE,x,y,z,aE)
  px=x;pz=z
 }
}
// Closed ribbon along the shape's edge (flat on the ground).
function r3x3Edge(B,pts,y,w,a){
 const n=Math.min(79,pts.length>>1)
 if(n<3)return
 for(let i=0;i<=n;i++){const j=(i%n)*2;r3vPX[i]=pts[j];r3vPY[i]=y;r3vPZ[i]=pts[j+1]}
 r3vStrip(B,n+1,w,0,true,a,a)
}
// Curtain standing on the edge: alpha aB at the ground fading to 0 at height h (flickering per edge if fl).
function r3x3Curtain(B,pts,h,aB,fl){
 const n=pts.length>>1
 if(n<3||B.n+n*6>B.max)return
 let px=pts[2*n-2],pz=pts[2*n-1],ph=h*(fl?.7+.3*Math.sin(time*13+n):1)
 for(let i=0;i<n;i++){
  const x=pts[2*i],z=pts[2*i+1],hh=h*(fl?.7+.3*Math.sin(time*13+i*1.9):1)
  r3vQ(B,px,1,pz,aB,px,ph,pz,0,x,1,z,aB,x,hh,z,0)
  px=x;pz=z;ph=hh
 }
}

// ---- vfx looks ----
function r3x3SealPop(t,big){return t<.15?(big?1.8-t*5.3:1.7-t*4.7):1}
function r3x3LoopSeal(f,k,u){
 const A=r3vA,S=r3vS,pts=f.pts,a2=Math.min(1,k*2)
 const closed=!f.ink&&!f.fire&&p.awake?.loop
 // The awakened fire already paints the enclosure during the first stamp.
 if(!closed&&pts&&pts.length>=6){
  if(f.ink){r3vC('#2a120c');r3x3Fill(r3vD,pts,f.x,f.y,1.2,.55*a2,.4*a2)}
  else{r3vC('#d8553a');r3x3Fill(A,pts,f.x,f.y,1.2,.1*a2,.4*a2)}
  r3vC(f.fire?'#ffb070':'#ff7a52');r3x3Edge(A,pts,1.6,3+4*k,k)
  r3x3Curtain(A,pts,30*k,.45*k,false)
 }
 r3vC('#ff6a3d');r3vGlowFlat(A,f.x,f.y,2,46,.4*k)
 const s=r3x3SealPop(u,false)*(closed?26:19)
 r3x3Card(f.ink?3:2,f.x,2.4,f.y,s*2.2,s*2.2,a2,true,.12)
 if(u<.2)r3vFlash(f.x,30,f.y,'#ff6a3d',1.4*(1-u/.2))
}
// Double Docket: eight trigrams spin out from the stamped verdict.
// The solid lacquer underneath keeps the gold leaf readable on sand.
function r3x3Docket(x,z,r,u,k){
 const A=r3vA,S=r3vS,angle=.12+.92*k*k,opacity=Math.min(1,2*k)
 r3vC('#39111a')
 r3vFan(S,x,1.8,z,1,0,0,0,0,1,r,.65*opacity,.43*opacity,32)
 r3vC('#bf3014');r3vArc(S,x,z,2,r*.66,0,r3x3Tau,r*.23,0,opacity,opacity,32)
 r3vC('#ffbd5f');r3vArc(A,x,z,3,r*.49,0,r3x3Tau,2,0,opacity,opacity,32)
 for(let i=0;i<8;i++){
  const b=angle+i*r3x3Tau/8,c=Math.cos(b),s=Math.sin(b)
  r3vC('#ffc45e')
  for(let j=0;j<3;j++){
   const d=r*(.58+j*.077),w=d*.19,cx=x+c*d,cz=z+s*d
   const gap=((i>>j)&1) ? .23 : 0
   if(gap){
    r3vLine(A,cx-s*w,3,cz+c*w,cx-s*w*gap,3,cz+c*w*gap,r*.035,0,true,opacity,opacity)
    r3vLine(A,cx+s*w,3,cz-c*w,cx+s*w*gap,3,cz-c*w*gap,r*.035,0,true,opacity,opacity)
   }else r3vLine(A,cx-s*w,3,cz+c*w,cx+s*w,3,cz-c*w,r*.035,0,true,opacity,opacity)
  }
  r3vC('#ff8f3d');r3vArc(A,x,z,3,r*.82,b-.31,b+.31,2.5,1,opacity,.3*opacity,6)
  const d=r*.92,h=(38+12*Math.cos(i*4))*Math.sin(u*Math.PI),cx=x+c*d,cz=z+s*d
  for(let j=0;j<=6;j++){
   const t=j/6,a=b+t*t*.44,dist=d+6*Math.sin(t*4)
   r3vPX[j]=x+Math.cos(a)*dist;r3vPZ[j]=z+Math.sin(a)*dist;r3vPY[j]=1+h*t
  }
  r3vC('#ff4722');r3vStrip(A,7,11,4,false,.76*opacity,.22*opacity)
  r3vC('#ffdd76');r3vStrip(A,7,3,2,false,opacity,.25*opacity)
  r3vGlowBill(A,cx,2,cz,11,.87*opacity)
 }
}
function r3x3Verdict(f,k,u){
 const A=r3vA,S=r3vS,x=f.x,z=f.y,e=Math.min(1,u*2.5),R=f.r||130
 if(f.glyph!=='簿'&&p.awake?.writ)r3x3Docket(x,z,R*(.25+.75*e),u,k)
 r3vC('#d8553a');r3vGlowFlat(A,x,z,2,R*.7,.3*k)
 r3vC('#e0402a');r3vRing(A,x,z,2.5,R*(.25+.75*e),1+5*k,.9*k)
 r3vWall(A,x,z,0,R*(.25+.75*e),R*(.25+.75*e),26*k,.35*k,0,r3vSeg(R))
 r3vC('#f4e6b8');r3vArc(S,x,z,2.6,R*(.15+.75*e),0,r3x3Tau,2,0,.5*k,.5*k,r3vSeg(R))
 if(u<.3){const g=1-u/.3;r3vC('#ffd9b0');r3vLine(A,x,2,z,x,70*g+10,z,14*g,1,false,.8*g,0);r3vFlash(x,40,z,'#ff5a3a',2*g)}
 const s=r3x3SealPop(u,true)*24
 r3x3Card(f.glyph==='簿'?5:4,x,2.8,z,s*2.2,s*2.2,Math.min(1,k*1.8),true,.12)
}
function r3x3Acquit(f,k,u){
 const S=r3vS,r=(f.r||14)*(.6+1.2*u)
 r3vC('#cfcac0')
 for(let i=0;i<6;i++){
  const a=i*r3x3Tau/6+f.x*.01
  r3vGlowBill(S,f.x+Math.cos(a)*r*.7,10+14*u+Math.sin(a)*r*.3,f.y+Math.sin(a)*r*.5,r*.5,.55*k,.05*k)
 }
}
function r3x3Book(f,k,u){
 const A=r3vA,S=r3vS,x=f.x,z=f.y,sh=Math.min(1,u/.35),th=sh*Math.PI/2
 r3vC('#f4e6b8');r3vRing(A,x,z,2,(f.r||520)*Math.min(1,.4+u*1.5),3,.3*k)
 const e=r3Camera.matrixWorld.elements,rx=e[0],ry=e[1],rz=e[2],ux=e[4],uy=e[5],uz=e[6],fx=e[8],fy=e[9],fz=e[10]
 const cy=92,H=22,W=34,a=Math.min(1,k*2),ct=Math.cos(th),st=Math.sin(th),lift=6*(1-sh)
 r3vC('#f4e6b8');r3vGlowBill(A,x,cy,z,64,.35*k)
 const bx=x-ux*H,by=cy-uy*H,bz=z-uz*H,tx=x+ux*H,ty=cy+uy*H,tz=z+uz*H
 for(let s=-1;s<=1;s+=2){
  const ox=(rx*s*ct+fx*st)*W+ux*lift,oy=(ry*s*ct+fy*st)*W+uy*lift,oz=(rz*s*ct+fz*st)*W+uz*lift
  r3vC('#f4e6b8');r3vQ(S,bx,by,bz,a,tx,ty,tz,a,bx+ox,by+oy,bz+oz,a,tx+ox,ty+oy,tz+oz,a)
  r3vC('#5a4630');r3vLine(S,tx+ox,ty+oy,tz+oz,bx+ox,by+oy,bz+oz,2,0,false,a,a)
 }
 r3vC('#5a4630');r3vLine(S,bx,by,bz,tx,ty,tz,2.5,0,false,a,a)
 if(sh>=1)r3x3Card(7,x+fx*4,cy+fy*4,z+fz*4,48,48,a,false,0)
}
if(typeof r3vLooks==='object'){
 r3vLooks.loopseal=r3x3LoopSeal
 r3vLooks.verdict=r3x3Verdict
 r3vLooks.acquit=r3x3Acquit
 r3vLooks.bookclose=r3x3Book
}

// ---- zones ----
function r3x3LoopFire(z,k){
 const A=r3vA,a=Math.min(1,k*3),pts=z.pts,fl=.13+.045*Math.sin(time*11)
 r3vC('#ff6a3d');r3vGlowFlat(A,z.x,z.y,1.5,z.r*1.1,.09*a)
 if(!pts||pts.length<6){r3vC('#ff8a3a');r3vRing(A,z.x,z.y,2,z.r,3,.6*a);return}
 // scorched red ground (solid) under an additive orange heat glow, a burning rim and a curtain of flame tongues
 r3vC('#380612');r3x3Fill(r3vS,pts,z.x,z.y,1.1,.7*a,.79*a)
 const dual=r3vDual;r3vDual=false
 r3vC('#ff2b0f');r3x3Fill(A,pts,z.x,z.y,1.3,fl*.15*a,fl*3.4*a)
 r3vC('#ff7218');r3x3Curtain(A,pts,34,.46*a,true)
 r3vDual=dual
 r3vC('#ff9230');r3x3Edge(A,pts,1.6,4,.79*a)
 // Wind bends the flames along the actual trace, including concave turns.
 const n=pts.length>>1,step=Math.ceil(n/(r3vQm<.6?10:20))
 for(let i=0;i<n;i+=step){
  const j=(i+1)%n,x=pts[2*i],q=pts[2*i+1],dx=pts[2*j]-x,dz=pts[2*j+1]-q
  const len=Math.max(1,Math.hypot(dx,dz)),tx=dx/len,tz=dz/len
  const phase=time*8+i*2.4,h=35+16*Math.sin(phase*.72)+8*Math.cos(i*27)
  for(let l=0;l<=8;l++){
   const t=l/8,sw=t*(24*t+9*Math.sin(phase-t*7))
   r3vPX[l]=x+tx*sw;r3vPZ[l]=q+tz*sw;r3vPY[l]=1+t*h
  }
  r3vC('#b71607');r3vStrip(r3vS,9,14,4,false,.82*a,.36*a)
  r3vC('#ff660f');r3vStrip(A,9,10,4,false,.95*a,.14*a)
  r3vC('#ffe576');r3vStrip(A,7,5,2,false,a,.14*a)
  const t=(time*1.4+i*.717)%1,bx=x+tx*(6+t*21),bz=q+tz*(6+t*21)
  r3vLine(A,bx,12+t*43,bz,bx+tx*5,22+t*43,bz+tz*5,3,2,false,(1-t)*a,0)
 }
 // A moving, broken line of gilt traces the inside of the enclosure.
 r3vC('#ffbd67')
 for(let i=0;i<n;i++){
  if((i+Math.floor(time*6))%4===0)continue
  const j=(i+1)%n
  r3vLine(A,pts[2*i]*.87+z.x*.13,2,pts[2*i+1]*.87+z.y*.13,
   pts[2*j]*.87+z.x*.13,2,pts[2*j+1]*.87+z.y*.13,2.1,0,true,.54*a,.72*a)
 }
 // Swirling flecks trace the loop's second, delayed strike.
 const r=Math.min(56,z.r*.42)
 for(let i=0;i<4;i++){
  const b=i*Math.PI/2+time*.95,c=Math.cos(b),s=Math.sin(b)
  r3vC('#ff3817');r3vArc(A,z.x,z.y,2,r,b-1.4,b,7,1,.0,.65*a,10)
  r3vC('#ffbf51');r3vArc(A,z.x,z.y,3,r+3,b-1.3,b,2,2,.03,a,10)
  r3vGlowBill(A,z.x+c*(r+3),4,z.y+s*(r+3),7,a*.82)
 }
}
function r3x3InkSea(z,k){
 const A=r3vA,Dk=r3vD,a=Math.min(1,k*3,(z.max-z.life)/.25),pts=z.pts
 if(!pts||pts.length<6){r3vC('#120f0d');r3vGlowFlat(Dk,z.x,z.y,1.2,z.r,.6*a);return}
 r3vC('#120f0d');r3x3Fill(Dk,pts,z.x,z.y,1.2,.7*a,.6*a)
 const ph=(time*.6+z.x*.003)%1
 r3vC('#5a4a40');r3vRing(Dk,z.x,z.y,1.4,z.r*(.2+.6*ph),2.5,.45*a*(1-ph))
 // dashed cinnabar rim crawling around the shape
 const n=pts.length>>1,sh=Math.floor(time*6)
 r3vC('#e0704a')
 for(let i=0;i<n;i++){
  if(((i+sh)&1)!==0)continue
  const j=(i+1)%n
  r3vLine(A,pts[2*i],1.8,pts[2*i+1],pts[2*j],1.8,pts[2*j+1],3.4,0,true,.85*a,.85*a)
 }
 r3vC('#ff8a3a');const ea=(.6+.3*Math.sin(time*9))*a
 for(let i=0;i<n;i+=3){
  const x=pts[2*i],q=pts[2*i+1],rise=((time*18+i*3)%14)*2
  r3vGlowBill(A,x,3+rise,q,4.5,ea*(1-rise/30))
 }
}

// ---- held: path ribbon, case rings, tags ----
function r3x3Path(pts){
 const n=pts.length
 if(!n)return
 const A=r3vA,S=r3vS,m=Math.min(n,78)
 // core line (solid batch, full resolution) from the tail to the brush tip at the hero
 for(let i=0;i<m;i++){const q=pts[n-m+i];r3vPX[i]=q.x;r3vPY[i]=1.6;r3vPZ[i]=q.y}
 r3vPX[m]=p.x;r3vPY[m]=1.6;r3vPZ[m]=p.y
 r3vC('#b8200e');r3vStrip(S,m+1,5,0,true,.3,1)
 // soft additive halo at half resolution (no dual copy)
 let j=0
 for(let i=0;i<m;i+=2){const q=pts[n-m+i];r3vPX[j]=q.x;r3vPY[j]=1.4;r3vPZ[j]=q.y;j++}
 r3vPX[j]=p.x;r3vPY[j]=1.4;r3vPZ[j]=p.y;j++
 const dual=r3vDual;r3vDual=false
 r3vC('#ff7a4a');r3vStrip(A,j,16,0,true,.06,.45)
 r3vDual=dual
 r3vC('#ff6a3d');r3vGlowFlat(A,p.x,p.y,2,16,.5)
 r3vC('#ffe0c8');r3vGlowBill(A,p.x,4,p.y,5,.9)
 const H=typeof r3hHand!=='undefined'&&r3hHand.ok&&r3hHand.tick>=r3hTick-1?r3hHand:null
 if(H){r3vC('#ff6a3d');r3vGlowBill(A,p.x+H.x,Math.max(8,H.h),p.y+H.z,7+2*Math.sin(time*10),.65)}
}
function r3x3Cases(cases,ledger){
 const A=r3vA,S=r3vS
 for(let i=0;i<cases.length;i++){
  const k=cases[i],e=k.foe
  if(!e||!(e.hp>0)||!artVisible(e.x,e.y,80))continue
  const r=e.r+12,f=Math.max(0,Math.min(1,(k.hp0-e.hp)/k.need)),top=-Math.PI/2
  r3vC('#2a1d14');r3vArc(r3vD,e.x,e.y,1.8,r,0,r3x3Tau,5,0,.5,.5,40)
  if(f>0){r3vC('#e0402a');r3vArc(S,e.x,e.y,2.2,r,top,top+r3x3Tau*f,4.5,0,.95,.95,Math.max(3,(f*40)|0))}
  const c=Math.max(0,k.t/(k.T||4))
  if(c>0){r3vC('#f4e6b8');r3vArc(A,e.x,e.y,2.4,r+7,top,top+r3x3Tau*c,1.8,0,.7,.7,Math.max(3,(c*40)|0))}
  const ty=(e.boss?3.42:2.72)*e.r+20+Math.sin(time*4+i)*2.5
  if(f>.75){r3vC('#e0402a');r3vGlowBill(A,e.x,ty,e.y,24,.5+.3*Math.sin(time*18))}
  if(!ledger&&p.awake?.writ){
   // Two vermilion streamers below each charged tablet.
   for(let side=-1;side<=1;side+=2){
    for(let j=0;j<=5;j++){
     const t=j*.2
     r3vPX[j]=e.x+side*(10+10*t)+5*t*Math.sin(time*8-t*5+i)
     r3vPY[j]=ty-3-26*t;r3vPZ[j]=e.y-t*4
    }
    r3vC('#c12a13');r3vStrip(S,6,7,2,false,1,.66)
    r3vC('#ffbd52');r3vStrip(A,6,2,2,false,.95,.4)
   }
  }
  r3x3Card(ledger?1:0,e.x,ty+6,e.y,46,46,1,false,0)
 }
}
function r3x3Tags(){
 for(let i=0;i<foes.length;i++){
  const e=foes[i],fx=e.fx
  if(!fx||!(fx.ind>time)||!(e.hp>0)||!artVisible(e.x,e.y,40))continue
  r3x3Card(6,e.x+e.r*.6,(e.boss?3.42:2.72)*e.r+4,e.y,11,11,.95,false,0)
 }
}

function r3x3Hide(){
 if(!r3x3.ok)return
 r3x3.n=0;r3x3.mesh.count=0;r3x3.mesh.visible=false;r3x3.used=false
}
function r3x3Frame(dt,t){
 if(!r3x3.ok)return
 const live=typeof artRun!=='undefined'&&artRun&&artRun.ws&&typeof p!=='undefined'&&p&&p.weapons&&r3vA
 if(live&&(p.weapons.loop||p.weapons.writ||p.fused.inksea||p.fused.ledger||artRun.zones.length)){
  const ws=artRun.ws,A=r3vA,S=r3vS,Dk=r3vD,a0=A.n,s0=S.n,d0=Dk.n
  const zs=artRun.zones
  for(let i=0;i<zs.length;i++){
   const z=zs[i]
   if(z.look!=='loopfire'&&z.look!=='inksea')continue
   if(!artVisible(z.x,z.y,z.r+60))continue
   const k=Math.max(0,z.life/z.max)
   if(z.look==='loopfire')r3x3LoopFire(z,k);else r3x3InkSea(z,k)
  }
  if(p.weapons.loop&&ws.loop&&ws.loop.pts)r3x3Path(ws.loop.pts)
  if(p.fused.inksea&&ws.inksea&&ws.inksea.pts)r3x3Path(ws.inksea.pts)
  if(p.weapons.writ&&ws.writ&&ws.writ.cases)r3x3Cases(ws.writ.cases,false)
  if(p.fused.ledger&&ws.ledger){r3x3Tags();if(ws.ledger.cases)r3x3Cases(ws.ledger.cases,true)}
  if(A.n!==a0)r3vFinish(A)
  if(S.n!==s0)r3vFinish(S)
  if(Dk.n!==d0)r3vFinish(Dk)
 }
 if(r3x3.n||r3x3.used){r3x3.used=r3x3.n>0;r3x3CardsUp()}
}
if(window.THREE&&typeof r3Layer==='function'){
 r3Layer({name:'artx3',order:93,init:r3x3Init,begin:r3x3Hide,frame:r3x3Frame,end:r3x3Hide})
}
