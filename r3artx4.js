// r3artx4.js (prefix r3x4) - wave 8: native 3D effects for Group 4, Yan Zhaoxue (hero 6): Road-Opening Charge (ram),
// Road-Barring Guard (parry), Escort Banner (passive), Nine Rings Open the Road (gallop), One Blade Holds the Pass (gate).
// Every top-level name starts with r3x4.
// - vfx looks riposte / ramhit: r3vLooks entries, drawn into r3artfx's pooled vertex batches (no extra draw call).
// - aura / held art, drawn into the same batches by this layer (order 94, after artfx has filled and finished them):
//   momentum wedge (ram pale green / gallop lime) with a standing bow-wave, speed streaks and pooled dust puffs;
//   the guard arc of blade light raised before her (parry, two arcs while two blocks are left) with a glint in her
//   right hand (r3hHand); the bronze ring-shields orbiting her (gate guards); the lit-ring row at her feet (gallop 6,
//   gate 9); the Escort Banner pennant on a pole behind her while the surge lasts; a fury ring (gate).
// - shots 'crescent', vfx 'cleave' / 'roar' already exist natively (r3shots / r3artfx).
// - the hero model's blade rings read artRun.ws.ringdao.rings; r3hero6 falls back to ws.gallop / ws.gate (one Edit).
// No meshes, materials or textures of its own: 0 draw calls added, nothing in the shadow pass, no texture upload,
// no allocation per frame (module-level scratch arrays), nothing when no Group 4 art is in the build.
const r3x4Tau=Math.PI*2
const r3x4DustN=28
const r3x4={ok:false,lx:0,ly:0,lt:-1,emit:0,
 dx:new Float32Array(r3x4DustN),dz:new Float32Array(r3x4DustN),dage:new Float32Array(r3x4DustN),
 dlife:new Float32Array(r3x4DustN),dsz:new Float32Array(r3x4DustN),dvx:new Float32Array(r3x4DustN),dvz:new Float32Array(r3x4DustN)}
// outline scratch of the wedge (x,z pairs)
const r3x4OX=new Float32Array(40),r3x4OZ=new Float32Array(40)

// Billboard ring (in the camera plane) through the shared strip helper.
function r3x4BRing(B,x,y,z,R,w,a,segs){
 const n=Math.min(segs||14,78)
 for(let i=0;i<=n;i++){
  const t=i/n*r3x4Tau,c=Math.cos(t)*R,s=Math.sin(t)*R
  r3vPX[i]=x+r3vRx*c+r3vUx*s;r3vPY[i]=y+r3vRy*c+r3vUy*s;r3vPZ[i]=z+r3vRz*c+r3vUz*s
 }
 const dual=r3vDual;r3vDual=false
 r3vStrip(B,n+1,w,0,false,a,a)
 r3vDual=dual
}
function r3x4Disc(B,x,y,z,R,a,segs){r3vFan(B,x,y,z,r3vRx,r3vRy,r3vRz,r3vUx,r3vUy,r3vUz,R,a,a,segs||14)}

// ---- momentum wedge (ram / gallop) ----
function r3x4Quad(n0,ax,az,bx,bz,cx,cz,steps){
 // quadratic a->c with control b, points 1..steps written from index n0
 for(let i=1;i<=steps;i++){
  const t=i/steps,u=1-t
  r3x4OX[n0+i-1]=u*u*ax+2*u*t*bx+t*t*cx;r3x4OZ[n0+i-1]=u*u*az+2*u*t*bz+t*t*cz
 }
 return n0+steps
}
// Thousand-Li Road: a pair of painted, swept-back wings folded over
// the bow wave. Their tips flutter as strips of air shear off behind.
function r3x4Wind(hx,hy,tip,r){
 const A=r3vA,S=r3vS,lines=r3vQm<.6?3:5,steps=r3vQm<.6?12:20
 const dual=r3vDual;r3vDual=false
 for(let side=-1;side<=1;side+=2){
  for(let j=0;j<lines;j++){
   const v=j/(lines-1),length=tip*(1.79-.5*v),phase=time*10-v*4
   for(let i=0;i<=steps;i++){
    const t=i/steps,d=tip-t*length,bend=.11*t*Math.sin(phase-9*t)
    const lat=side*r*(.06+(.98-.46*v)*Math.sin(2.12*t)+bend)
    r3vPX[i]=p.x+hx*d-hy*lat;r3vPZ[i]=p.y+hy*d+hx*lat
    r3vPY[i]=7+(1-v)*30*Math.sin(t*Math.PI*.83)+7*t*Math.cos(phase-t*5)
   }
   r3vC(j===0?'#064534':'#164840');r3vStrip(S,steps+1,16-6*v,4,false,.88,.4)
   r3vC(j===0?'#ffac26':'#23ebb2');r3vStrip(A,steps+1,9-4*v,4,false,.76,.1)
   r3vC('#fffdc5');r3vStrip(A,steps+1,2.4,4,false,.95,.42)
  }
  for(let j=0;j<7;j++){
   const t=(time*1.55+j*.273)%1,lat=side*r*(.32+.71*t+.15*Math.cos(j*4))
   const d=tip*(.79-1.65*t),x=p.x+hx*d-hy*lat,z=p.y+hy*d+hx*lat,h=12+5*j
   r3vC(j%2?'#9fffe3':'#ffdb82')
   r3vLine(A,x,h,z,x-hx*23,h+3,z-hy*23,3,2,false,Math.sin(t*Math.PI),0)
  }
 }
 r3vDual=dual
}
function r3x4Wedge(w,R,fill,edge,wind,gallop=false){
 const m=w.m
 if(!(m>.05))return
 const A=r3vA,S=r3vS,px=p.x,pz=p.y
 let hx=w.hx,hy=w.hy
 const hl=Math.hypot(hx,hy)
 if(!(hl>1e-3)){hx=1;hy=0}else{hx/=hl;hy/=hl}
 const nx=-hy,ny=hx,r=R*(.45+.55*m)+8,tip=r+16
 const tx=px+hx*tip,tz=pz+hy*tip
 const lx=px-hx*6+nx*r*.8,lz=pz-hy*6+ny*r*.8,rx=px-hx*6-nx*r*.8,rz=pz-hy*6-ny*r*.8
 // outline: tip -> left back (curve), right back (curve) -> tip
 r3x4OX[0]=tx;r3x4OZ[0]=tz
 r3x4Quad(1,tx,tz,px+hx*r*.6+nx*r,pz+hy*r*.6+ny*r,lx,lz,9) // 1..9 (9 = left back)
 r3x4OX[10]=rx;r3x4OZ[10]=rz                                  // 10 = right back
 const n=r3x4Quad(11,rx,rz,px+hx*r*.6-nx*r,pz+hy*r*.6-ny*r,tx,tz,9) // 11..19 (19 = tip again): n = 20, closed
 const cx=px+hx*r*.25,cz=pz+hy*r*.25,y=1.6,wings=wind&&!gallop
 // fill: a tinted (normal blend) body so it reads on snow and sand too, plus a light additive sheen
 r3vC(fill)
 for(let i=0;i<n-1;i++){
  // Fade the back edge to the ground beneath the wings.
  const a=wings?Math.max(0,1-Math.min(i,n-1-i)/9):1,b=wings?Math.max(0,1-Math.min(i+1,n-2-i)/9):1
  r3vT(S,cx,y,cz,.05+.1*m,r3x4OX[i],y,r3x4OZ[i],a*(.14+.26*m),r3x4OX[i+1],y,r3x4OZ[i+1],b*(.14+.26*m))
  r3vT(A,cx,y+.1,cz,.04+.06*m,r3x4OX[i],y+.1,r3x4OZ[i],a*(.1+.18*m),r3x4OX[i+1],y+.1,r3x4OZ[i+1],b*(.1+.18*m))
 }
 // Keep the base wedge closed. Start and finish the winged stroke at the tail.
 const rim=wings?n-1:n
 for(let i=0;i<rim;i++){
  const j=wings?(i+10)%rim:i
  r3vPX[i]=r3x4OX[j];r3vPY[i]=y+.3;r3vPZ[i]=r3x4OZ[j]
 }
 r3vC(edge);r3vStrip(A,rim,3.2,wings?4:0,true,.4+.55*m,.4+.55*m)
 // standing bow-wave along the front half (tip outward both sides), fading up
 if(m>.25){
  const h=(8+16*m)*(wind?1.5:1),aB=.45*m
  r3vC(edge)
  for(let i=0;i<6;i++){
   const j0=i,j1=i+1,k0=n-1-i,k1=n-2-i,fl=.8+.2*Math.sin(time*17+i)
   r3vQ(A,r3x4OX[j0],y,r3x4OZ[j0],aB,r3x4OX[j0],h*fl,r3x4OZ[j0],0,r3x4OX[j1],y,r3x4OZ[j1],aB,r3x4OX[j1],h*fl,r3x4OZ[j1],0)
   r3vQ(A,r3x4OX[k0],y,r3x4OZ[k0],aB,r3x4OX[k0],h*fl,r3x4OZ[k0],0,r3x4OX[k1],y,r3x4OZ[k1],aB,r3x4OX[k1],h*fl,r3x4OZ[k1],0)
  }
  r3vC(fill);r3vGlowBill(A,tx,10,tz,18+12*m,.35*m)
 }
 // awakened wind: two curling white gusts along the sides
 if(wings)r3x4Wind(hx,hy,tip,r)
 else if(wind){
  r3vC('#f6fbe8')
  for(let s=-1;s<=1;s+=2){
   for(let i=0;i<9;i++){
    const t=i/8,ph=(time*3+t)%1,d=tip*(1-t)-6*t,lat=s*r*(.15+.75*t),hh=14+10*Math.sin(t*3.1+time*9)
    r3vPX[i]=px+hx*d+nx*lat;r3vPY[i]=hh;r3vPZ[i]=pz+hy*d+ny*lat
   }
   r3vStrip(A,9,5,4,false,.7,.1)
  }
 }
 // three speed streaks behind her (camera-facing ribbons at body height)
 if(m>=.2){
  r3vC('#eef6dc')
  for(let i=-1;i<=1;i++){
   const len=(16+38*m*(i?.75:1)+6*Math.sin(time*23+i*2))*1.4,bx=px-hx*14+nx*i*10,bz=pz-hy*14+ny*i*10,hh=24+i*i*-8+i*4
   if(wings){
    const curl=5*Math.sin(time*11+i*3)
    for(let j=0;j<=6;j++){
     const t=j/6,bend=i*12*t*t+curl*Math.sin(t*Math.PI)
     r3vPX[j]=bx-hx*len*t+nx*bend;r3vPZ[j]=bz-hy*len*t+ny*bend
     r3vPY[j]=hh+t*6
    }
    r3vC(i?'#5ee8b6':'#fff6bc');r3vStrip(A,7,3.7,4,false,.8,0)
   }else r3vLine(A,bx,hh,bz,bx-hx*len,hh+2,bz-hy*len,4,2,false,.8*m,0)
  }
 }
}

// ---- dust puffs (own tiny pool, drawn as soft billboards in the solid batch) ----
function r3x4DustEmit(hx,hy,m){
 const D=r3x4
 let j=-1
 for(let i=0;i<r3x4DustN;i++)if(D.dage[i]>=D.dlife[i]){j=i;break}
 if(j<0)return
 const side=(Math.random()-.5)*22
 D.dx[j]=p.x-hx*10-hy*side;D.dz[j]=p.y-hy*10+hx*side
 D.dvx[j]=-hx*(20+30*m)+(Math.random()-.5)*20;D.dvz[j]=-hy*(20+30*m)+(Math.random()-.5)*20
 D.dage[j]=0;D.dlife[j]=.45+Math.random()*.35;D.dsz[j]=7+6*m
}
function r3x4Dust(dt){
 const D=r3x4,S=r3vS
 let any=false
 r3vC('#c9bc96')
 for(let i=0;i<r3x4DustN;i++){
  if(D.dage[i]>=D.dlife[i])continue
  D.dage[i]+=dt
  const u=D.dage[i]/D.dlife[i]
  if(u>=1)continue
  D.dx[i]+=D.dvx[i]*dt;D.dz[i]+=D.dvz[i]*dt
  any=true
  r3vFan(S,D.dx[i],5+12*u,D.dz[i],r3vRx,r3vRy,r3vRz,r3vUx,r3vUy,r3vUz,D.dsz[i]*(1+1.6*u),.42*(1-u)*(u<.15?u/.15:1),0,8)
 }
 return any
}
function r3x4DustClear(){r3x4.dage.fill(1);r3x4.dlife.fill(0)}

// ---- guard arc (parry), ring-shields (gate), ring row, banner ----
// Wall of Nine Rings. The medallions stay attached to the outermost
// blade, stepping in as the first block is spent.
function r3x4Wall(n,a){
 const S=r3vS,A=r3vA,r=46+(n-1)*10
 const gleam=(Math.sin(time*2.5)*.5+.5)*8
 for(let i=0;i<=16;i++){
  const t=(i-8)*.125,b=a+t*1.1
  r3vPX[i]=p.x+Math.cos(b)*r;r3vPZ[i]=p.y+Math.sin(b)*r
  r3vPY[i]=27+14*(1-t*t)+1.2*Math.sin(time*5+.5*i)
 }
 r3vC('#71441c');r3vStrip(S,17,5,0,false,.95,.95)
 r3vC('#f3bb69');r3vStrip(S,17,2,0,false,1,1)
 for(let i=0;i<9;i++){
  const t=(i-4)*.25,b=a+t*1.1,c=Math.cos(b),s=Math.sin(b)
  const h=27+14*(1-t*t)+1.2*Math.sin(time*5+i),x=p.x+c*r,z=p.y+s*r
  const size=i===4?8.5:i%2?4.1:5.6,pulse=Math.max(0,1-Math.abs(i-gleam))
  // Bronze inlay and jade centres with a glint passing from ring to ring.
  r3vC('#311c11');r3x4Disc(S,x,h,z,size+2,.98,16)
  r3vC('#b88026');r3x4BRing(S,x,h,z,size,2.8,1,16)
  r3vC('#03755b');r3x4Disc(S,x,h,z,size*.5,1,10)
  r3vC('#ffe9aa');r3x4BRing(A,x,h,z,size,1.3,.49+.51*pulse,16)
  r3vC('#89ffca');r3vGlowBill(A,x,h,z,size*.65,.43+.57*pulse)
  if(i%2===0){
   const base=h-size,tip=base-(i===4?26:18),dx=3*Math.sin(time*6+i)
   r3vC('#084034');r3vLine(S,x,base,z,x+dx,tip,z,7,2,false,1,.4)
   r3vC('#97fac8');r3vLine(A,x,base,z,x+dx,tip,z,2.2,2,false,.93,.17)
   const peak=(i===4?85:68)-t*t*9
   r3vC('#00634b');r3vLine(S,x,h+size,z,x+c*5,peak,z+s*5,7,2,false,1,.9)
   r3vC('#ffdd82');r3vLine(A,x,h+size,z,x+c*5,peak,z+s*5,2.5,2,false,.4,1)
   r3vGlowBill(A,x+c*5,peak,z+s*5,6,.66)
  }
 }
}
function r3x4Guard(n){
 const A=r3vA,dx=p.dx??1,dy=p.dy??0,a=Math.atan2(dy,dx),pulse=.75+.25*Math.sin(time*6)
 const awake=!!p.awake?.parry
 r3vC('#d9e6a8');r3vGlowBill(A,p.x+Math.cos(a)*26,26,p.y+Math.sin(a)*26,34,.3*pulse)
 for(let g=0;g<n;g++){
  const r=38+g*10,y0=4,y1=54+g*6,segs=14,a0=a-.85,a1=a+.85
  // standing curved sheet of blade light, brightest at the top edge (leans out a little)
  r3vC(awake?'#118065':'#d9e6a8')
  let pc=Math.cos(a0),ps=Math.sin(a0)
  for(let i=1;i<=segs;i++){
   const t=a0+(a1-a0)*i/segs,cc=Math.cos(t),ss=Math.sin(t),ro=r+8
   r3vQ(A,p.x+pc*r,y0,p.y+ps*r,.12*pulse,p.x+pc*ro,y1,p.y+ps*ro,.6*pulse,p.x+cc*r,y0,p.y+ss*r,.12*pulse,p.x+cc*ro,y1,p.y+ss*ro,.6*pulse)
   pc=cc;ps=ss
  }
  // bright blade edge along the top, and its foot on the ground
  for(let i=0;i<=segs;i++){const t=a0+(a1-a0)*i/segs;r3vPX[i]=p.x+Math.cos(t)*(r+8);r3vPY[i]=y1+Math.sin(Math.PI*i/segs)*8;r3vPZ[i]=p.y+Math.sin(t)*(r+8)}
  if(awake){
   r3vC('#064a46');r3vStrip(r3vS,segs+1,10,1,false,.9,.9)
   r3vC('#5ff5ba');r3vStrip(A,segs+1,6,1,false,.9,pulse)
   r3vC('#ffee9d');r3vStrip(A,segs+1,2,1,false,pulse,1)
  }else{r3vC('#fbfff0');r3vStrip(A,segs+1,7,1,false,pulse,pulse)}
  const dual=r3vDual;r3vDual=false
  r3vC(awake?'#58ecb5':'#d9e6a8');r3vArc(A,p.x,p.y,1.8,r,a0,a1,awake?3:7,0,.7*pulse,.7*pulse,segs)
  r3vDual=dual
 }
 if(awake)r3x4Wall(n,a)
 const H=typeof r3hHand!=='undefined'&&r3hHand.ok&&r3hHand.tick>=r3hTick-1?r3hHand:null
 if(H){r3vC('#f4ffd8');r3vGlowBill(A,p.x+H.x,Math.max(8,H.h),p.y+H.z,9+2*Math.sin(time*8),.75)}
}
function r3x4Shields(g){
 const A=r3vA,S=r3vS
 for(let i=0;i<g;i++){
  const b=time*2.4+i*Math.PI,x=p.x+Math.cos(b)*46,z=p.y+Math.sin(b)*46,y=32+4*Math.sin(time*3+i*2)
  r3vC('#e3c58a');r3vGlowBill(A,x,y,z,22,.45)
  r3vC('#8a6a3a');r3x4Disc(S,x,y,z,14,1)
  r3vC('#f0d9a6');r3x4BRing(S,x,y,z,14,3.4,1,16)
  r3vC('#2b2218');r3x4Disc(S,x,y,z,4.6,1,8)
  r3vC('#b9d6a0');r3x4BRing(S,x,y,z,8.5,2,1,12)
  r3vC('#e3c58a');r3vFan(A,x,1.6,z,1,0,0,0,0,1,16,.3,0,10)
 }
}
function r3x4Rings(lit,total){
 const A=r3vA,S=r3vS,z=p.y+34,x0=p.x-(total-1)*6.5
 const dual=r3vDual;r3vDual=false
 r3vC('#f4ffc8')
 for(let i=0;i<lit&&i<total;i++)r3vArc(A,x0+i*13,z,2.1,5.5,0,r3x4Tau,2.8,0,1,1,8)
 r3vC('#d4f07a')
 for(let i=0;i<lit&&i<total;i++)r3vFan(A,x0+i*13,2,z,1,0,0,0,0,1,11,.45,0,8)
 r3vC('#4a5638')
 for(let i=lit;i<total;i++)r3vArc(S,x0+i*13,z,2.1,5.5,0,r3x4Tau,2.6,0,.95,.95,8)
 r3vDual=dual
}
// Gallop at rest: the nine rings circle her at waist height (lit ones bright), so the union reads while standing.
function r3x4Orbit(lit){
 const A=r3vA,R=44,sp=time*1.6
 r3vC('#d4f07a');r3vArc(A,p.x,p.y,3,R,0,r3x4Tau,1.6,0,.35,.35,28)
 for(let i=0;i<9;i++){
  const a=sp+i*r3x4Tau/9,x=p.x+Math.cos(a)*R,z=p.y+Math.sin(a)*R
  r3vC(i<lit?'#f4ffc8':'#b8c98a');r3vArc(A,x,z,26+4*Math.sin(sp*2+i),5.5,0,r3x4Tau,2.6,0,i<lit?1:.6,i<lit?1:.6,8)
 }
}
function r3x4Banner(){
 const left=4-(time-artRun.roared)
 if(!(left>0))return
 const A=r3vA,S=r3vS,k=Math.min(1,left*2),dx=p.dx??1,dual=r3vDual,dy=p.dy??0,bx=p.x-dx*14,bz=p.y-dy*14,top=84
 r3vC('#5b4a2f');r3vLine(S,bx,4,bz,bx,top,bz,3.6,0,false,k,k)
 r3vC('#d9c28a');r3vGlowBill(S,bx,top+1,bz,2.6,k,k)
 const n=8,sx=Math.abs(dx)>.35?-Math.sign(dx):-.85,sz=-dy*.45,sl=Math.hypot(sx,sz)
 for(let i=0;i<n;i++){
  const t=i/(n-1),d=t*40/sl
  r3vPX[i]=bx+sx*d;r3vPY[i]=top-7+Math.sin(time*11-t*4)*3*t-3*t;r3vPZ[i]=bz+sz*d
 }
 r3vDual=false
 r3vC('#8fbf4a');r3vStrip(S,n,20,2,false,k,k)
 r3vC('#e4f5c0');r3vStrip(A,n,4,2,false,.6*k,.25*k)
 // the green streak of the surge behind her and a faint ring at her feet
 r3vC('#8fbf4a');r3vLine(A,p.x-dx*10,top-14,p.y-dy*10,p.x-dx*44,top-10+Math.sin(time*9)*3,p.y-dy*44,5,2,false,.45*k,0)
 r3vArc(A,p.x,p.y,1.5,24,0,r3x4Tau,2,0,.3*k,.3*k,24)
 r3vDual=dual
}

// ---- vfx looks ----
function r3x4Riposte(f,k,u){
 const A=r3vA,S=r3vS,x=f.x,z=f.y,r=f.r*(1.05-k*.3)
 r3vC('#d9e6a8');r3vGlowFlat(A,x,z,2,r,.25*k)
 r3vC('#fbfff0');r3vRing(A,x,z,2.6,r,1+6*k,k)
 r3vC('#8fbf4a');r3vRing(A,x,z,2.4,r*.9,2.2,.8*k)
 r3vC('#d9e6a8');r3vWall(A,x,z,0,r,r*1.02,28*k,.4*k,0,r3vSeg(r))
 for(let i=0;i<9;i++){
  const b=i*r3x4Tau/9-(1-k)*2,gx=x+Math.cos(b)*r*.78,gz=z+Math.sin(b)*r*.78
  r3vC('#f6f0c8');r3x4BRing(A,gx,16,gz,6,2,k,8)
  r3vC('#ffffff');r3vFan(A,gx,16,gz,r3vRx,r3vRy,r3vRz,r3vUx,r3vUy,r3vUz,5,k*k,0,8)
 }
 if(u<.25){const g=1-u/.25;r3vC('#f4ffd8');r3vGlowBill(A,x,36,z,60,.5*g);r3vFlash(x,40,z,'#d9e6a8',1.5*g)}
}
function r3x4RamHit(f,k,u){
 const A=r3vA,s=(1+(1-k)*.7)*1.35,c=Math.cos(f.a),sn=Math.sin(f.a),x=f.x,z=f.y
 r3vC(f.color||'#e6f2c8')
 for(let j=0;j<2;j++){
  const o=j*9
  // local (lx,ly) -> world: x+lx*c-ly*sn, z+lx*sn+ly*c
  const ax=(-8+o)*s,ay=-9*s,bx=(2+o)*s,cy=9*s
  r3vPX[0]=x+ax*c-ay*sn;r3vPY[0]=16;r3vPZ[0]=z+ax*sn+ay*c
  r3vPX[1]=x+bx*c;r3vPY[1]=16;r3vPZ[1]=z+bx*sn
  r3vPX[2]=x+ax*c-cy*sn;r3vPY[2]=16;r3vPZ[2]=z+ax*sn+cy*c
  r3vStrip(A,3,4,0,false,k,k)
  r3vPY[0]=2;r3vPY[1]=2;r3vPY[2]=2
  r3vStrip(A,3,3,0,true,.6*k,.6*k)
 }
 r3vGlowBill(A,x,14,z,14,.35*k)
}
if(typeof r3vLooks==='object'){
 r3vLooks.riposte=r3x4Riposte
 r3vLooks.ramhit=r3x4RamHit
}

// ---- layer ----
function r3x4Hide(){r3x4DustClear();r3x4.lt=-1}
function r3x4Init(){r3x4DustClear();r3x4.ok=true}
function r3x4Frame(dt,t){
 if(!r3x4.ok||!r3vA)return
 if(typeof artRun==='undefined'||!artRun||!artRun.ws||typeof p==='undefined'||!p||!p.weapons)return
 const ws=artRun.ws,W=p.weapons,F=p.fused||{}
 const ram=W.ram&&ws.ram&&ws.ram.m!==undefined?ws.ram:null,gal=F.gallop&&ws.gallop&&ws.gallop.m!==undefined?ws.gallop:null
 const par=W.parry&&ws.parry&&ws.parry.up?ws.parry:null,gate=F.gate&&ws.gate&&ws.gate.rings!==undefined?ws.gate:null
 const ban=p.passives&&p.passives.banner&&time-artRun.roared<4
 const D=r3x4
 if(!ram&&!gal&&!par&&!gate&&!ban&&D.lt<0)return
 const A=r3vA,S=r3vS,a0=A.n,s0=S.n
 const vis=artVisible(p.x,p.y,120)
 // dust emission from real displacement (not hasted, not when standing)
 const mv=ram||gal
 if(mv&&D.lt>=0&&dt>0){
  const sp=Math.hypot(p.x-D.lx,p.y-D.ly)/dt
  if(sp>20&&mv.m>=.5){D.emit-=dt;if(D.emit<=0){D.emit=.06/(.5+mv.m);r3x4DustEmit(mv.hx||1,mv.hy||0,mv.m)}}
 }
 D.lx=p.x;D.ly=p.y;D.lt=1
 let dust=false
 if(vis){
  if(ram&&typeof ax4RamR==='function')r3x4Wedge(ram,ax4RamR(ram.m,W.ram,!!p.awake.ram),'#a8c95a','#dff0b0',!!p.awake.ram&&ram.m>=.95)
  if(gal&&typeof ax4GallopR==='function')r3x4Wedge(gal,ax4GallopR(gal.m),'#d4f07a','#f4ffd0',gal.m>=.95,true)
  if(par)r3x4Guard(Math.max(1,par.left|0))
  if(gate){
   if(gate.g>0)r3x4Shields(Math.min(2,gate.g|0))
   r3x4Rings(gate.rings|0,9)
   if(gate.fury>0){r3vC('#e3c58a');r3vArc(A,p.x,p.y,2,36,0,r3x4Tau,3,0,.6*Math.min(1,gate.fury*2),.6*Math.min(1,gate.fury*2),28)}
  }
  if(gal&&gal.rings!==undefined)r3x4Rings(gal.rings|0,6)
  if(gal&&gal.m<.5)r3x4Orbit(gal.rings|0)
  if(ban)r3x4Banner()
  dust=r3x4Dust(dt)
 }else dust=r3x4Dust(0)
 if(!mv&&!dust&&!par&&!gate&&!ban)D.lt=-1
 if(A.n!==a0)r3vFinish(A)
 if(S.n!==s0)r3vFinish(S)
}
if(window.THREE&&typeof r3Layer==='function'){
 r3Layer({name:'artx4',order:94,init:r3x4Init,begin:r3x4Hide,frame:r3x4Frame,end:r3x4Hide})
}
