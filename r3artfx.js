// r3artfx.js (prefix r3v): arts.js visual effects (artRun.vfx) rendered natively in 3D.
// Everything is written into two pooled, dynamic vertex-colour batches (additive glow + solid), so the whole
// effect list costs 2 draw calls and no per-frame allocation. Plus 2 pooled point lights for flashes.
const r3vTau=Math.PI*2
const r3vCap={add:44000,sol:30000,dark:12000}
let r3vA=null,r3vD=null,r3vS=null,r3vAs=1,r3vDual=true,r3vLit=[],r3vQm=1
let r3vCr=1,r3vCg=1,r3vCb=1
const r3vCols=new Map()
let r3vCx=0,r3vCy=0,r3vCz=0,r3vRx=1,r3vRy=0,r3vRz=0,r3vUx=0,r3vUy=1,r3vUz=0
const r3vPX=new Float32Array(80),r3vPY=new Float32Array(80),r3vPZ=new Float32Array(80)
const r3vL=new Float32Array(240),r3vR=new Float32Array(240)
const r3vTmpC=window.THREE?new THREE.Color():null

r3Native.artfx=true

function r3vC(s){
 let v=r3vCols.get(s)
 if(!v){r3vTmpC.set(s);v=[r3vTmpC.r,r3vTmpC.g,r3vTmpC.b];r3vCols.set(s,v)}
 r3vCr=v[0];r3vCg=v[1];r3vCb=v[2]
}
function r3vH(i,seed){const s=Math.sin(i*127.1+seed*311.7)*43758.5453;return s-Math.floor(s)}
function r3vSeg(r){return Math.max(r3vQm<.6?32:48,Math.min(96,(r>150?64:48)+((r*.12*r3vQm)|0)))}

// ---- batch primitives ----
function r3vV(B,x,y,z,a){
 const i=B.n++,j=i*3,k=i*4
 B.pos[j]=x;B.pos[j+1]=y;B.pos[j+2]=z
 B.col[k]=r3vCr;B.col[k+1]=r3vCg;B.col[k+2]=r3vCb;B.col[k+3]=a*r3vAs
}
function r3vQ(B,ax,ay,az,aa,bx,by,bz,ba,cx,cy,cz,ca,dx,dy,dz,da){
 if(B.n+6>B.max)return
 r3vV(B,ax,ay,az,aa);r3vV(B,bx,by,bz,ba);r3vV(B,cx,cy,cz,ca)
 r3vV(B,bx,by,bz,ba);r3vV(B,dx,dy,dz,da);r3vV(B,cx,cy,cz,ca)
}
function r3vT(B,ax,ay,az,aa,bx,by,bz,ba,cx,cy,cz,ca){
 if(B.n+3>B.max)return
 r3vV(B,ax,ay,az,aa);r3vV(B,bx,by,bz,ba);r3vV(B,cx,cy,cz,ca)
}
// Ribbon through the scratch points r3vPX/Y/Z[0..n-1]. flat: lies in the XZ plane, else faces the camera.
// prof: 0 constant, 1 soft ends, 2 wide->point, 3 point->wide, 4 leaf.
function r3vStrip(B,n,w,prof,flat,a0,a1){
 if(B===r3vA&&r3vDual){r3vAs=.8;r3vStrip(r3vS,n,w,prof,flat,a0,a1);r3vAs=1}
 if(B.n+(n-1)*6>B.max)return
 for(let i=0;i<n;i++){
  const i0=i>0?i-1:0,i1=i<n-1?i+1:n-1
  const tx=r3vPX[i1]-r3vPX[i0],ty=r3vPY[i1]-r3vPY[i0],tz=r3vPZ[i1]-r3vPZ[i0]
  let sx,sy,sz
  if(flat){sx=-tz;sy=0;sz=tx}
  else{
   const vx=r3vCx-r3vPX[i],vy=r3vCy-r3vPY[i],vz=r3vCz-r3vPZ[i]
   sx=ty*vz-tz*vy;sy=tz*vx-tx*vz;sz=tx*vy-ty*vx
  }
  let l=Math.sqrt(sx*sx+sy*sy+sz*sz)
  if(l<1e-4){sx=1;sy=0;sz=0;l=1}
  const u=n>1?i/(n-1):0
  let m
  switch(prof){
   case 1:m=.25+.75*Math.sin(Math.PI*u);break
   case 2:m=Math.max(.03,1-u);break
   case 3:m=.03+u*.97;break
   case 4:m=Math.max(.03,Math.sin(Math.PI*u));break
   default:m=1
  }
  const h=w*m*.5/l,j=i*3
  r3vL[j]=r3vPX[i]+sx*h;r3vL[j+1]=r3vPY[i]+sy*h;r3vL[j+2]=r3vPZ[i]+sz*h
  r3vR[j]=r3vPX[i]-sx*h;r3vR[j+1]=r3vPY[i]-sy*h;r3vR[j+2]=r3vPZ[i]-sz*h
 }
 const da=n>1?(a1-a0)/(n-1):0
 for(let i=0;i<n-1;i++){
  const j=i*3,k=j+3,aa=a0+da*i,ab=aa+da
  r3vQ(B,r3vL[j],r3vL[j+1],r3vL[j+2],aa,r3vR[j],r3vR[j+1],r3vR[j+2],aa,r3vL[k],r3vL[k+1],r3vL[k+2],ab,r3vR[k],r3vR[k+1],r3vR[k+2],ab)
 }
}
function r3vLine(B,x0,y0,z0,x1,y1,z1,w,prof,flat,a0,a1){
 r3vPX[0]=x0;r3vPY[0]=y0;r3vPZ[0]=z0;r3vPX[1]=x1;r3vPY[1]=y1;r3vPZ[1]=z1
 r3vStrip(B,2,w,prof,flat,a0,a1)
}
// Band along a circle arc (radial width w, outer edge raised by lift); alpha ramps al0 -> al1 along the arc.
function r3vArc(B,x,z,y,r,a0,a1,w,lift,al0,al1,segs){
 if(B===r3vA&&r3vDual){r3vAs=.8;r3vArc(r3vS,x,z,y,r,a0,a1,w,lift,al0,al1,segs);r3vAs=1}
 if(B.n+segs*6>B.max)return
 const ri=Math.max(.5,r-w*.5),ro=r+w*.5
 let pa=a0,pc=Math.cos(pa),ps=Math.sin(pa),pal=al0
 for(let i=1;i<=segs;i++){
  const t=i/segs,a=a0+(a1-a0)*t,cc=Math.cos(a),ss=Math.sin(a),al=al0+(al1-al0)*t
  r3vQ(B,x+pc*ri,y,z+ps*ri,pal,x+pc*ro,y+lift,z+ps*ro,pal,x+cc*ri,y,z+ss*ri,al,x+cc*ro,y+lift,z+ss*ro,al)
  pc=cc;ps=ss;pal=al
 }
}
// Crisp ring band plus a soft additive falloff just outside it (no fat solid bands).
function r3vRing(B,x,z,y,r,w,a){
 const s=r3vSeg(r)
 r3vArc(B,x,z,y,r,0,r3vTau,w,0,a,a,s)
 if(B===r3vA&&w>2.5){
  const fw=Math.min(20,w*2.2),ri=r+w*.5
  if(B.n+s*6>B.max)return
  let pc=1,ps=0
  for(let i=1;i<=s;i++){
   const an=i/s*r3vTau,cc=Math.cos(an),ss=Math.sin(an)
   r3vQ(B,x+pc*ri,y,z+ps*ri,a*.3,x+pc*(ri+fw),y,z+ps*(ri+fw),0,x+cc*ri,y,z+ss*ri,a*.3,x+cc*(ri+fw),y,z+ss*(ri+fw),0)
   pc=cc;ps=ss
  }
 }
}
// Soft disc (alpha aC centre -> aE edge) in the plane spanned by (u, v).
function r3vFan(B,cx,cy,cz,ux,uy,uz,vx,vy,vz,r,aC,aE,segs){
 if(B.n+segs*3>B.max)return
 let pc=1,ps=0
 for(let i=1;i<=segs;i++){
  const a=i/segs*r3vTau,cc=Math.cos(a),ss=Math.sin(a)
  r3vT(B,cx,cy,cz,aC,
   cx+(ux*pc+vx*ps)*r,cy+(uy*pc+vy*ps)*r,cz+(uz*pc+vz*ps)*r,aE,
   cx+(ux*cc+vx*ss)*r,cy+(uy*cc+vy*ss)*r,cz+(uz*cc+vz*ss)*r,aE)
  pc=cc;ps=ss
 }
}
function r3vGlowFlat(B,x,z,y,r,aC){r3vFan(B,x,y,z,1,0,0,0,0,1,r,aC,0,r3vSeg(r)>24?24:r3vSeg(r))}
function r3vGlowBill(B,x,y,z,r,aC,aE){r3vFan(B,x,y,z,r3vRx,r3vRy,r3vRz,r3vUx,r3vUy,r3vUz,r,aC,aE||0,14)}
// Open cylinder / cone wall: radius r0 at y0, r1 at y0+h; alpha aB (bottom) -> aT (top).
function r3vWall(B,x,z,y0,r0,r1,h,aB,aT,segs){
 if(B.n+segs*6>B.max)return
 let pc=1,ps=0
 for(let i=1;i<=segs;i++){
  const a=i/segs*r3vTau,cc=Math.cos(a),ss=Math.sin(a)
  r3vQ(B,x+pc*r0,y0,z+ps*r0,aB,x+pc*r1,y0+h,z+ps*r1,aT,x+cc*r0,y0,z+ss*r0,aB,x+cc*r1,y0+h,z+ss*r1,aT)
  pc=cc;ps=ss
 }
}
// Hemisphere shell (shock dome).
function r3vDome(B,x,z,r,h,aB,aT,lat,lon){
 for(let j=0;j<lat;j++){
  const p0=j/lat*Math.PI/2,p1=(j+1)/lat*Math.PI/2
  r3vWall2(B,x,z,Math.sin(p0)*h,Math.cos(p0)*r,Math.sin(p1)*h,Math.cos(p1)*r,aB+(aT-aB)*j/lat,aB+(aT-aB)*(j+1)/lat,lon)
 }
}
function r3vWall2(B,x,z,y0,r0,y1,r1,aB,aT,segs){
 if(B.n+segs*6>B.max)return
 let pc=1,ps=0
 for(let i=1;i<=segs;i++){
  const a=i/segs*r3vTau,cc=Math.cos(a),ss=Math.sin(a)
  r3vQ(B,x+pc*r0,y0,z+ps*r0,aB,x+pc*r1,y1,z+ps*r1,aT,x+cc*r0,y0,z+ss*r0,aB,x+cc*r1,y1,z+ss*r1,aT)
  pc=cc;ps=ss
 }
}
// Jagged 3D lightning bolt (glow ribbon + hot core); optional forks.
function r3vBolt(B,x0,y0,z0,x1,y1,z1,segs,jit,seed,w,a,forks,coreCol,glowCol){
 const n=segs+1
 let dx=x1-x0,dy=y1-y0,dz=z1-z0
 for(let i=0;i<n;i++){
  const t=i/segs,e=(i===0||i===segs)?0:1,j=jit*e
  r3vPX[i]=x0+dx*t+(r3vH(i,seed)-.5)*2*j
  r3vPY[i]=y0+dy*t+(r3vH(i+40,seed)-.5)*j
  r3vPZ[i]=z0+dz*t+(r3vH(i+80,seed)-.5)*2*j
 }
 r3vC(glowCol);r3vStrip(B,n,w*2.2,1,false,a*.5,a*.5)
 r3vC(coreCol);r3vStrip(B,n,w,1,false,a,a)
 for(let f=0;f<forks;f++){
  const m=1+((r3vH(f,seed+9)*(segs-2))|0)
  const sx=r3vPX[m],sy=r3vPY[m],sz=r3vPZ[m]
  const side=(r3vH(f+5,seed)<.5?-1:1)
  r3vBolt(B,sx,sy,sz,sx+dx*.18+side*jit*2.2,sy+dy*.22,sz+dz*.18+(r3vH(f+7,seed)-.5)*jit*3,3,jit*.6,seed+f+3,w*.6,a*.8,0,coreCol,glowCol)
 }
}
// Faceted spike (pyramid) with painted-toon face shading.
function r3vSpike(B,x,z,y0,br,h,col,sides,a,tilt){
 r3vC(col)
 const br0=r3vCr,bg=r3vCg,bb=r3vCb
 let pc=Math.cos(tilt),ps=Math.sin(tilt)
 for(let i=1;i<=sides;i++){
  const an=tilt+i/sides*r3vTau,cc=Math.cos(an),ss=Math.sin(an)
  const mid=an-Math.PI/sides,sh=.55+.55*Math.max(0,Math.cos(mid+.9))
  r3vCr=Math.min(1,br0*sh);r3vCg=Math.min(1,bg*sh);r3vCb=Math.min(1,bb*sh)
  r3vT(B,x+pc*br,y0,z+ps*br,a,x+cc*br,y0,z+ss*br,a,x,y0+h,z,a)
  pc=cc;ps=ss
 }
}
function r3vFlash(x,y,z,col,I){
 if(!r3vLit.length||r3vQm<.6)return
 let best=r3vLit[0]
 for(const l of r3vLit)if(l.intensity<best.intensity)best=l
 if(I<=best.intensity)return
 // cached colour lookup (no string parse per call); keep the current draw colour
 const r0=r3vCr,g0=r3vCg,b0=r3vCb
 r3vC(col);best.intensity=I;best.position.set(x,y,z);best.color.setRGB(r3vCr,r3vCg,r3vCb)
 r3vCr=r0;r3vCg=g0;r3vCb=b0
}

// ---- looks ----
function r3vLash(f,k,u,cols,width){
 const t=Math.min(1,u*2.2),from=f.a-f.spin*f.half,to=from+f.spin*2*f.half*t
 if(Math.abs(to-from)<.03)return
 const A=r3vA,n=Math.max(8,(Math.abs(to-from)*10*r3vQm)|0)
 for(let i=0;i<cols.length;i++){
  r3vC(cols[i])
  r3vArc(A,f.x,f.y,20,f.r*(.92-i*.1),from,to,width*(1-i*.12),11,.1*k,.85*k,n)
 }
 r3vC('#ffe6ee');r3vArc(A,f.x,f.y,24,f.r*.92,from,to,3,5,.1*k,k,n)
 r3vC(cols[0]);r3vGlowBill(A,f.x+Math.cos(to)*f.r*.92,24,f.y+Math.sin(to)*f.r*.92,26,.6*k)
}
function r3vQuake(f,k,u,col,crack,n){
 const A=r3vA,r=f.r*(1-k*.6)
 r3vC(col);r3vGlowFlat(A,f.x,f.y,2,r,.3*k);r3vRing(A,f.x,f.y,3,r,9,k*.9)
 r3vWall(A,f.x,f.y,0,r,r*1.04,16*k,.32*k,0,r3vSeg(r))
 for(let i=0;i<n;i++){
  const b=f.seed+i*r3vTau/n,mid=b+Math.sin(i*3.1)*.15
  r3vPX[0]=f.x+Math.cos(b)*20;r3vPY[0]=2.2;r3vPZ[0]=f.y+Math.sin(b)*20
  r3vPX[1]=f.x+Math.cos(mid)*f.r*.5;r3vPY[1]=2.2;r3vPZ[1]=f.y+Math.sin(mid)*f.r*.5
  r3vPX[2]=f.x+Math.cos(b)*f.r*.85*(.5+.5*Math.min(1,u*3));r3vPY[2]=2.2;r3vPZ[2]=f.y+Math.sin(b)*f.r*.85*(.5+.5*Math.min(1,u*3))
  r3vC(crack);r3vStrip(r3vD,3,6,1,true,k*.9,k*.9)
  r3vC(col);r3vStrip(A,3,2.5,1,true,k*.7,k*.7)
 }
}
function r3vSpear(f,k,u,col,width){
 const A=r3vA,reach=f.r*Math.min(1,u*3+.25),ca=Math.cos(f.a),sa=Math.sin(f.a)
 const x0=f.x,z0=f.y,y=24
 r3vC(col);r3vLine(A,x0,y,z0,x0+ca*reach,y,z0+sa*reach,width*1.2,2,true,.6*k,.6*k)
 r3vLine(A,x0,y+6,z0,x0+ca*reach,y+6,z0+sa*reach,width*.8,2,false,.25*k,.25*k)
 r3vC('#f2fbff');r3vLine(A,x0,y,z0,x0+ca*(reach-14),y,z0+sa*(reach-14),5,1,true,k,k)
 const hx=x0+ca*(reach+12),hz=z0+sa*(reach+12),bx=x0+ca*(reach-14),bz=z0+sa*(reach-14)
 r3vT(A,hx,y,hz,k,bx-sa*8,y,bz+ca*8,k,bx+sa*8,y,bz-ca*8,k)
 r3vC(col);r3vGlowBill(A,hx,y,hz,30,.7*k)
 r3vFlash(hx,40,hz,col,k*1.4)
}
function r3vBoltFx(f,k,glow,core,w,segs,heavy){
 const A=r3vA,sd=(f.seed||0)+Math.floor(time*26)*.37
 r3vBolt(A,f.x+24,400,f.y,f.x,1,f.y,segs,24,sd,w*1.05,k,heavy?3:1,core,glow)
 r3vC(glow);r3vGlowFlat(A,f.x,f.y,2,50,.7*k);r3vGlowBill(A,f.x,16,f.y,48,.55*k)
 r3vC(core);r3vRing(A,f.x,f.y,3,38*(1.3-k*.6),4,k*.8)
 r3vC(glow);r3vWall(A,f.x,f.y,0,34,40,30*k,.4*k,0,14)
 r3vFlash(f.x,70,f.y,glow,k*(heavy?2.6:2))
}
const r3vStone=[['#2b3a3a','#5e6a64','#8a8f86','#c9cfc0'],['#24100e','#5a3428','#7a4a38','#c9a28a'],['#1a1e3a','#4a5078','#6f7594','#b9c0e0']]
const r3vLooks={
 bell(f,k){
  const A=r3vA,r=f.r*(1-k*.85),s=r3vSeg(r)
  r3vC('#dffef4');r3vRing(A,f.x,f.y,3,r,5,k*.75);r3vC('#a7fbe0');r3vGlowFlat(A,f.x,f.y,2,r,.14*k)
  r3vWall(A,f.x,f.y,0,r,r,26*k,.4*k,0,s)
  r3vC('#effff8');r3vArc(A,f.x,f.y,4,r*.9,0,r3vTau,1.6,0,k,k,s)
 },
 chime(f,k){
  const A=r3vA,r=f.r*(1-k*.85),s=r3vSeg(r)
  r3vC('#ffda79');r3vGlowFlat(A,f.x,f.y,2,r,.2*k);r3vRing(A,f.x,f.y,3,r,7,k)
  r3vWall(A,f.x,f.y,0,r,r,34*k,.5*k,0,s)
  r3vC('#fff6d8');r3vRing(A,f.x,f.y,4,r*.86,2.4,k)
  r3vC('#ffe9a0')
  for(let i=0;i<12;i++){
   const b=i*r3vTau/12+time,c0=Math.cos(b),s0=Math.sin(b)
   r3vLine(A,f.x+c0*r*.6,10,f.y+s0*r*.6,f.x+c0*r*.8,26,f.y+s0*r*.8,3,1,false,k*.9,k*.3)
  }
  r3vFlash(f.x,50,f.y,'#ffda79',k*2)
 },
 tribulation(f,k){
  const A=r3vA,r=f.r*(1-k*.8),s=r3vSeg(r)
  r3vC('#8d6bff');r3vGlowFlat(A,f.x,f.y,2,r,.25*k)
  r3vC('#c3a6ff');r3vRing(A,f.x,f.y,3,r,7,k);r3vWall(A,f.x,f.y,0,r,r,44*k,.45*k,0,s)
  r3vC('#ffe9a0');r3vRing(A,f.x,f.y,4,r*.9,2.4,k)
  const sd=Math.floor(time*20)
  for(let i=0;i<10;i++){
   const b=i*r3vTau/10+time*.5,b2=b+.35
   r3vBolt(A,f.x+Math.cos(b)*r,10,f.y+Math.sin(b)*r,f.x+Math.cos(b2)*r,34,f.y+Math.sin(b2)*r,4,9,i+sd*.1,3.2,k,0,'#efe6ff','#8d6bff')
  }
  r3vFlash(f.x,60,f.y,'#a98bff',k*2.5)
 },
 sweep(f,k,u){
  const A=r3vA,r=f.r,lead=f.spin+u*r3vTau*1.1
  r3vC(f.stun?'#fff1a0':'#ffda79');r3vArc(A,f.x,f.y,20,r*.88,lead-2.4,lead,15,10,0,.85*k,16)
  r3vC('#fff6d8');r3vArc(A,f.x,f.y,24,r*.88,lead-1.2,lead,3,5,0,k,10)
  const ca=Math.cos(lead),sa=Math.sin(lead)
  r3vC('#8a5a2b');r3vLine(r3vD,f.x,22,f.y,f.x+ca*r,22,f.y+sa*r,5,0,true,k,k)
  r3vC(f.stun?'#fff1a0':'#ffda79');r3vGlowBill(A,f.x+ca*r*.88,24,f.y+sa*r*.88,30,.6*k)
 },
 wheel(f,k){
  const A=r3vA,r=f.r*(1.05-k*.25),rot=f.spin+time*6,s=r3vSeg(r)
  r3vC('#ff9a3c');r3vGlowFlat(A,f.x,f.y,2,r,.34*k)
  r3vC('#ffb347');r3vRing(A,f.x,f.y,3,r,9,k);r3vWall(A,f.x,f.y,0,r,r,30*k,.45*k,0,s)
  r3vC('#fff1a8');r3vRing(A,f.x,f.y,4,r*.78,2.4,k)
  r3vC('#ffd36b')
  for(let i=0;i<8;i++){const b=rot+i*r3vTau/8,ca=Math.cos(b),sa=Math.sin(b);r3vLine(A,f.x+ca*r*.25,5,f.y+sa*r*.25,f.x+ca*r,5,f.y+sa*r,4,2,true,k,k*.7)}
  r3vFlash(f.x,50,f.y,'#ff9a3c',k*2.2)
 },
 ribbon(f,k,u){r3vLash(f,k,u,['#ff6f8e'],16)},
 aurora(f,k,u){r3vLash(f,k,u,['#ff6f8e','#ffd36b','#86dfbd'],13)},
 stomp(f,k,u){r3vQuake(f,k,u,'#d9a066','#2c2218',8)},
 collapse(f,k,u){r3vQuake(f,k,u,'#ffcf6a','#3a2a10',10)},
 after(f,k){
  const r=f.r*(1-k*.3)
  r3vC('#d9a066');r3vRing(r3vA,f.x,f.y,3,r,5,k*.8)
  r3vC('#fff1d0');r3vRing(r3vA,f.x,f.y,4,r-6,1.8,k*.8)
 },
 peak(f,k,u){
  const h=f.r*1.1*Math.sin(Math.PI*Math.min(1,u*1.6)),a=Math.min(1,k*3),S=r3vD
  const pal=r3vStone[r3StageNo]||r3vStone[0]
  r3vC(pal[0]);r3vRing(S,f.x,f.y,1.5,30,18,.35*a)
  const set=[[-16,6,.7,pal[0],.3],[14,8,.8,pal[1],1.1],[0,0,1,pal[2],.7]]
  for(const [ox,oz,s,col,tl] of set){
   r3vSpike(S,f.x+ox,f.y+oz,0,17*s,h*s*1.2,col,5,a,tl)
   if(h>8)r3vSpike(S,f.x+ox,f.y+oz,h*s*1.2*.68,17*s*.32,h*s*1.2*.32,pal[3],5,a,tl)
  }
  r3vC('#ffe9b0');r3vGlowFlat(r3vA,f.x,f.y,2,40,.18*a)
 },
 thrust(f,k,u){r3vSpear(f,k,u,'#7fd4ff',26)},
 azure(f,k,u){r3vSpear(f,k,u,'#3f9dff',34)},
 crescent(f,k,u){
  const A=r3vA,r=f.r*(1.1-k*.2),a=f.spin+u*r3vTau,n=18
  r3vC('#ffd36b');r3vGlowFlat(A,f.x,f.y,2,r,.2*k)
  for(let i=0;i<n;i++){
   const an=a-2.6+2.6*i/(n-1);r3vPX[i]=f.x+Math.cos(an)*(r-8);r3vPY[i]=24+i*.2;r3vPZ[i]=f.y+Math.sin(an)*(r-8)
  }
  r3vC('#ffe9a0');r3vStrip(A,n,26,4,true,.15*k,.95*k)
  r3vC('#fff6d8');r3vArc(A,f.x,f.y,25,r,a-2.6,a,3,5,0,k,18)
  r3vC('#ffd36b');r3vGlowBill(A,f.x+Math.cos(a)*r,26,f.y+Math.sin(a)*r,34,.6*k)
 },
 split(f,k){
  const A=r3vA,ca=Math.cos(f.a),sa=Math.sin(f.a),x1=f.x+ca*f.r,z1=f.y+sa*f.r
  r3vC('#ffd36b');r3vLine(A,f.x,3,f.y,x1,3,z1,40*k,1,true,.3*k,.3*k)
  r3vQ(A,f.x,0,f.y,.4*k,x1,0,z1,.4*k,f.x,70*k,f.y,0,x1,70*k,z1,0)
  r3vC('#fffbe0');r3vLine(A,f.x,26,f.y,x1,26,z1,5*k+1.5,1,true,k,k)
  r3vFlash(f.x+ca*f.r*.5,40,f.y+sa*f.r*.5,'#ffd36b',k*2)
 },
 bolt(f,k){r3vBoltFx(f,k,'#b48cff','#ffffff',3,7,false)},
 heavens(f,k){
  r3vBoltFx(f,k,f.color||'#b48cff','#ffffff',4.2,8,true)
  const r=48*(1.2-k*.4);r3vC('#ffe9a0')
  for(let i=0;i<9;i++){const b=i*r3vTau/9;r3vLine(r3vA,f.x,5,f.y,f.x+Math.cos(b)*r,5,f.y+Math.sin(b)*r*.8,3,2,true,k,0)}
 },
 chain(f,k){
  const sd=f.x+Math.floor(time*28)*.41
  const dl=Math.hypot(f.x2-f.x,f.y2-f.y),jt=Math.max(5,Math.min(16,dl*.1))
  r3vBolt(r3vA,f.x,28,f.y,f.x2,28,f.y2,dl>140?7:5,jt,sd,3.4,k,dl>90?1:0,'#ffffff',f.color||'#9fd0ff')
  r3vC(f.color||'#9fd0ff');r3vGlowBill(r3vA,f.x2,28,f.y2,28,.55*k);r3vGlowBill(r3vA,f.x,28,f.y,18,.4*k)
  r3vC('#ffffff');r3vGlowBill(r3vA,f.x2,28,f.y2,10,.8*k)
  r3vFlash(f.x2,40,f.y2,f.color||'#9fd0ff',k*1.2)
 },
 leap(f,k){
  const A=r3vA,n=14
  for(let i=0;i<n;i++){
   const t=i/(n-1);r3vPX[i]=f.x+(f.x2-f.x)*t;r3vPZ[i]=f.y+(f.y2-f.y)*t;r3vPY[i]=14+4*t*(1-t)*70
  }
  r3vC('#7fe3ff');r3vStrip(A,n,9,1,false,.25*k,k)
  r3vC('#e8fbff');r3vStrip(A,n,3,1,false,.4*k,k)
  r3vGlowBill(A,f.x2,14,f.y2,30,.5*k)
 },
 boom(f,k){
  const A=r3vA,r=f.r*(1.1-k*.6),s=r3vSeg(r),col=f.color||'#ffe08a'
  r3vC(col);r3vGlowFlat(A,f.x,f.y,2,r,.55*k);r3vRing(A,f.x,f.y,3,r,5,k)
  r3vDome(A,f.x,f.y,r*.9,r*.55,.5*k,.04*k,5,Math.max(10,s>>1))
  r3vGlowBill(A,f.x,r*.22,f.y,r*.8,.6*k)
  r3vFlash(f.x,r*.4+10,f.y,col,k*1.8)
 },
 bloomBurst(f,k,u){
  const A=r3vA,r=f.r*(1.1-k*.6),col=f.color||'#ff9264',rot=f.x*.1+u*2
  r3vC(col);r3vGlowFlat(A,f.x,f.y,2,r,.42*k);r3vRing(A,f.x,f.y,3,r*.9,3,k*.7)
  for(let i=0;i<6;i++){
   const b=rot+i*r3vTau/6,ca=Math.cos(b),sa=Math.sin(b)
   for(let j=0;j<6;j++){const t=j/5;r3vPX[j]=f.x+ca*r*(.08+.42*t);r3vPZ[j]=f.y+sa*r*(.08+.42*t);r3vPY[j]=4+Math.sin(t*2.2)*r*.18}
   r3vC(col);r3vStrip(A,6,r*.34,4,true,k*.85,k*.85)
   r3vC('#fff0e0');r3vStrip(A,6,r*.1,4,true,k*.9,k*.5)
  }
  r3vFlash(f.x,30,f.y,col,k*1.8)
 },
 splash(f,k,u){
  const r=f.r*(1.2-k*.7),A=r3vA;r3vC(f.color||'#ff9b5e')
  for(let i=0;i<10;i++){
   const b=i*r3vTau/10+f.x,hh=4+16*Math.sin(Math.PI*u)*(.6+.4*r3vH(i,f.x))
   r3vGlowBill(A,f.x+Math.cos(b)*r,hh,f.y+Math.sin(b)*r*.9,6,.95*k,.35*k)
  }
  r3vGlowFlat(A,f.x,f.y,2,r,.25*k)
 },
 meteor(f,k,u){
  const A=r3vA,r=f.r*(1.1-k*.5),s=r3vSeg(r)
  r3vC('#ff7a2a');r3vGlowFlat(A,f.x,f.y,2,r,.65*k)
  r3vC('#ffd36b');r3vRing(A,f.x,f.y,3,r,7,k)
  r3vC('#ff7a2a');r3vDome(A,f.x,f.y,r*.85,r*.6,.55*k,.05*k,5,Math.max(10,s>>1))
  r3vC('#ffb040');r3vGlowBill(A,f.x,r*.3,f.y,r*.9,.8*k)
  r3vC('#ffe9a0');r3vGlowBill(A,f.x,r*.3,f.y,r*.35,.9*k)
  for(let i=0;i<6;i++){
   const b=i*r3vTau/6+f.y,ca=Math.cos(b),sa=Math.sin(b)
   r3vPX[0]=f.x+ca*r*.3;r3vPY[0]=2.2;r3vPZ[0]=f.y+sa*r*.3
   r3vPX[1]=f.x+ca*r*.55+sa*5;r3vPY[1]=2.2;r3vPZ[1]=f.y+sa*r*.55-ca*5
   r3vPX[2]=f.x+ca*r*.85;r3vPY[2]=2.2;r3vPZ[2]=f.y+sa*r*.85
   r3vC('#3a2316');r3vStrip(r3vD,3,6,1,true,k*.9,k*.9)
   r3vC('#ff8a3a');r3vStrip(A,3,2.2,1,true,k*.8,k*.8)
  }
  r3vFlash(f.x,r*.5,f.y,'#ff8a3a',k*2.6)
 },
 pillarFall(f,k,u){
  const A=r3vA
  r3vC('#ffe9a0');r3vRing(A,f.x,f.y,3,f.r*(.4+.6*u),3,.8)
  r3vWall(A,f.x,f.y,0,4.5,4.5,720,.55,.1,8)
 },
 pillar(f,k){
  const A=r3vA,w=f.r*.7*k,s=r3vSeg(f.r)
  r3vC('#ffd36b');r3vWall(A,f.x,f.y,0,w*.4,w*.3,560,.5*k,0,16)
  r3vC('#fff6d8');r3vWall(A,f.x,f.y,0,w*.16,w*.12,560,.7*k,0,10)
  r3vC('#ffcf4a');r3vGlowFlat(A,f.x,f.y,2,f.r*1.2,.6*k);r3vGlowBill(A,f.x,18,f.y,f.r*.9,.55*k)
  r3vC('#fff1a8');r3vRing(A,f.x,f.y,3,f.r*(1.2-k*.4),5,k)
  r3vWall(A,f.x,f.y,0,f.r*(1.2-k*.4),f.r*.7,60*k,.4*k,0,s)
  r3vFlash(f.x,60,f.y,'#ffd36b',k*2.4)
 },
 eclipse(f,k,u){
  const A=r3vA,S=r3vD,r=f.r,hy=64
  r3vC('#9a6bff');r3vGlowBill(A,f.x,hy,f.y,r*1.5,.55*k)
  r3vC('#07040d');r3vFan(S,f.x,hy,f.y,r3vRx,r3vRy,r3vRz,r3vUx,r3vUy,r3vUz,r*.55,k,k,20)
  for(let i=0;i<24;i++){
   const b=i/23*r3vTau,ca=Math.cos(b)*r*.6,sa=Math.sin(b)*r*.6
   r3vPX[i]=f.x+r3vRx*ca+r3vUx*sa;r3vPY[i]=hy+r3vRy*ca+r3vUy*sa;r3vPZ[i]=f.y+r3vRz*ca+r3vUz*sa
  }
  r3vC('#cbb2ff');r3vStrip(A,24,3,0,false,k,k)
  r3vC('#efe6ff');r3vArc(A,f.x,f.y,4,r,-.9+u*1.2,.9+u*1.2,4,0,k,k,16)
  r3vLine(A,f.x-r*.8,4,f.y-r*.8*u,f.x+r*.8,4,f.y+r*.8*u,4,1,true,k,k)
  r3vC('#9a6bff');r3vWall(A,f.x,f.y,0,5,3,hy,.0,.5*k,6)
  r3vFlash(f.x,hy,f.y,'#9a6bff',k*2.5)
 },
 goldbell(f,k){
  const A=r3vA
  r3vC('#f7c948');r3vArc(A,f.x,f.y,22,40,f.a-.7,f.a+.7,6,10,.5*k,k,12)
  r3vC('#fff3b0');r3vArc(A,f.x,f.y,26,40,f.a-.7,f.a+.7,1.8,4,.5*k,k,12)
 }
}

// Wave 7: broadsword cleave, nine-ring roar, guqin ring song.
r3vLooks.cleave=function(f,k,u){
 const A=r3vA,t=Math.min(1,u*3),from=f.a-f.half,to=from+2*f.half*t
 if(to-from<.03)return
 const n=Math.max(8,((to-from)*10*r3vQm)|0)
 r3vC('#c3e070');r3vArc(A,f.x,f.y,18,f.r*.78,from,to,f.r*.45,8,.05*k,.5*k,n)
 r3vC('#eef3e8');r3vArc(A,f.x,f.y,24,f.r*.95,from,to,3.5,5,.1*k,k,n)
 r3vC('#c3e070');r3vGlowBill(A,f.x+Math.cos(to)*f.r*.95,24,f.y+Math.sin(to)*f.r*.95,28,.6*k)
}
r3vLooks.roar=function(f,k,u){
 const A=r3vA,r=f.r*(1.05-k*.45)
 r3vC('#c3e070');r3vGlowFlat(A,f.x,f.y,2,r,.2*k)
 r3vC('#dfe8c8');r3vRing(A,f.x,f.y,3,r,7,k*.9)
 r3vC('#6f8f2f');r3vRing(A,f.x,f.y,4,r*.86,2.5,k*.8)
 r3vWall(A,f.x,f.y,0,r,r,22*k,.35*k,0,r3vSeg(r))
 r3vC('#e8e2d0')
 for(let i=0;i<9;i++){
  const b=i*r3vTau/9+u*3,x=f.x+Math.cos(b)*r*.7,z=f.y+Math.sin(b)*r*.7
  r3vRing(A,x,z,12,6,2,k)
 }
 r3vFlash(f.x,50,f.y,'#c3e070',k*1.6)
}
r3vLooks.qinring=function(f,k,u){
 const el=u*.4
 r3vC('#cfe3ff')
 for(let i=0;i<4;i++){
  const t=(el-i*.1)/.25
  if(t<0||t>1)continue
  r3vRing(r3vA,f.x,f.y,3+i*.2,f.r*(i+1)/4,3.5,(1-t)*.85)
 }
}

// ---- layer ----
function r3vMakeBatch(max,additive,order){
 const geo=new THREE.BufferGeometry(),pos=new Float32Array(max*3),col=new Float32Array(max*4)
 const pa=new THREE.BufferAttribute(pos,3),ca=new THREE.BufferAttribute(col,4)
 pa.setUsage(THREE.DynamicDrawUsage);ca.setUsage(THREE.DynamicDrawUsage)
 geo.setAttribute('position',pa);geo.setAttribute('color',ca)
 geo.setDrawRange(0,0)
 const mat=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,depthWrite:false,side:THREE.DoubleSide,forceSinglePass:true,
  blending:additive?THREE.AdditiveBlending:THREE.NormalBlending,fog:false,toneMapped:false})
 const mesh=new THREE.Mesh(geo,mat)
 mesh.frustumCulled=false;mesh.renderOrder=order;mesh.visible=false
 r3Root.add(mesh)
 return {geo,pos,col,pa,ca,mesh,n:0,max}
}
function r3vFinish(B){
 B.geo.setDrawRange(0,B.n)
 B.pa.updateRange.offset=0;B.pa.updateRange.count=B.n*3;B.pa.needsUpdate=true
 B.ca.updateRange.offset=0;B.ca.updateRange.count=B.n*4;B.ca.needsUpdate=true
 B.mesh.visible=B.n>0
}
function r3vHideAll(){
 for(const l of r3vLit)l.intensity=0
 if(r3vA){r3vA.n=0;r3vA.mesh.visible=false}
 if(r3vD){r3vD.n=0;r3vD.mesh.visible=false}
 if(r3vS){r3vS.n=0;r3vS.mesh.visible=false}
}
r3Layer({
 name:'artfx',order:90,
 init(){
  r3vA=r3vMakeBatch(r3vCap.add,true,6)
  r3vS=r3vMakeBatch(r3vCap.sol,false,5)
  r3vD=r3vMakeBatch(r3vCap.dark,false,8)
  for(let i=0;i<2;i++){
   const l=new THREE.PointLight(0xffffff,0,520,1.4)
   l.castShadow=false;r3Root.add(l);r3vLit.push(l)
  }
  // No render here: r3Prewarm (lobby warm-up / r3Begin) draws every hidden pool once, compiling and uploading them.
  r3vHideAll()
 },
 begin(){
  r3vQm=r3Gfx.quality==='low'?.5:r3Gfx.quality==='medium'?.75:1
  r3vHideAll()
 },
 frame(dt,t){
  if(!r3vA)return
  r3vHideAll()
  if(typeof artRun==='undefined'||!artRun||!artRun.vfx||!p)return
  r3vQm=r3Gfx.quality==='low'?.5:r3Gfx.quality==='medium'?.75:1
  r3Camera.updateMatrixWorld()
  const e=r3Camera.matrixWorld.elements
  r3vRx=e[0];r3vRy=e[1];r3vRz=e[2];r3vUx=e[4];r3vUy=e[5];r3vUz=e[6]
  r3vCx=r3Camera.position.x;r3vCy=r3Camera.position.y;r3vCz=r3Camera.position.z
  const list=artRun.vfx
  for(let i=0;i<list.length;i++){
   const f=list[i],fn=r3vLooks[f.look]
   if(!fn)continue
   if(f.follow){f.x=p.x;f.y=p.y}
   if(!artVisible(f.x,f.y,(f.r||0)+220))continue
   const k=Math.max(0,Math.min(1,f.life/f.max))
   try{fn(f,k,1-k)}catch(err){if(!r3vLooks.errs){r3vLooks.errs=1;console.error('r3v look '+f.look,err)}}
  }
  r3vFinish(r3vA);r3vFinish(r3vS);r3vFinish(r3vD)
 },
 end(){r3vHideAll()}
})
