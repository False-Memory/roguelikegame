// r3boss2.js: Moonveil Abbess high-detail model (prefix r3b2). "The Hundred-Night Veil": a floating bell of indigo silk with
// twelve real folds and five pointed tails, an open periwinkle vest edged with moon phases, a four-lobed cloud collar with pearl
// strands, a rigid lacquer hat with a gauze veil that lags and blows open on the blink, a crescent staff "Tide-Caller", and a
// ring of moon-phase beads that fill to full during the wind-up. Registers r3Art.bosses.abbess = {build,pose,update,fade,dispose}.
// Vertex-coloured toon meshes on the rig's own materials, so flash / stun / death / fade of r3bosses.js keep working as is.
const r3b2On=true
const r3b2C=new THREE.Color(),r3b2C2=new THREE.Color()
const r3b2V=[new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3(),new THREE.Vector3()]
function r3b2Tab(tab,y){
 if(y>=tab[0][0])return tab[0][1]
 for(let i=1;i<tab.length;i++)if(y>=tab[i][0]){const a=tab[i-1],b=tab[i],f=(y-b[0])/(a[0]-b[0]);return b[1]+(a[1]-b[1])*f}
 return tab[tab.length-1][1]
}
// o.c = colour a lerped to b by t, times shade
function r3b2Col(o,a,b,t,sh){o.c.set(a);if(b)o.c.lerp(r3b2C2.set(b),t);if(sh!==undefined)o.c.multiplyScalar(sh)}
// Parametric surface with per-vertex colour. fn(u,v,o) sets o.x o.y o.z o.c. Triangles wind so the normal is -(du x dv).
function r3b2Surf(nu,nv,wrap,fn){
 const n=(nu+1)*(nv+1),pos=new Float32Array(n*3),col=new Float32Array(n*3),o={x:0,y:0,z:0,c:r3b2C}
 for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
  const q=(j*(nu+1)+i)*3
  o.c.setRGB(1,1,1);fn(i/nu,j/nv,o)
  pos[q]=o.x;pos[q+1]=o.y;pos[q+2]=o.z;col[q]=o.c.r;col[q+1]=o.c.g;col[q+2]=o.c.b
 }
 const idx=[]
 for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+1,c=a+nu+1,d=c+1;idx.push(a,c,b,b,c,d)}
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('color',new THREE.BufferAttribute(col,3));g.setIndex(idx)
 g.computeVertexNormals()
 if(wrap){
  const nr=g.attributes.normal.array
  for(let j=0;j<=nv;j++){
   const a=j*(nu+1)*3,b=(j*(nu+1)+nu)*3
   for(let k=0;k<3;k++){const m=nr[a+k]+nr[b+k];nr[a+k]=nr[b+k]=m}
  }
  g.attributes.normal.needsUpdate=true
 }
 return g
}
// Tapered tube along points (Vector3 list), radius rf(t), colour c0 -> c1.
function r3b2Tube(pts,rf,sides,c0,c1){
 const n=pts.length,pos=[],col=[],idx=[],T=r3b2V[0],N=r3b2V[1],B=r3b2V[2],ref=r3b2V[3]
 for(let i=0;i<n;i++){
  const a=pts[Math.max(0,i-1)],b=pts[Math.min(n-1,i+1)]
  T.subVectors(b,a).normalize()
  ref.set(0,1,0);if(Math.abs(T.y)>.9)ref.set(1,0,0)
  N.crossVectors(T,ref).normalize();B.crossVectors(T,N)
  const t=i/(n-1),r=rf(t);r3b2C.set(c0);if(c1)r3b2C.lerp(r3b2C2.set(c1),t)
  for(let s=0;s<=sides;s++){
   const an=s/sides*6.2832,cx=Math.cos(an)*r,cy=Math.sin(an)*r
   pos.push(pts[i].x+N.x*cx+B.x*cy,pts[i].y+N.y*cx+B.y*cy,pts[i].z+N.z*cx+B.z*cy);col.push(r3b2C.r,r3b2C.g,r3b2C.b)
  }
 }
 for(let i=0;i<n-1;i++)for(let s=0;s<sides;s++){const a=i*(sides+1)+s,b=a+1,c=a+sides+1,d=c+1;idx.push(a,c,b,b,c,d)}
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3));g.setIndex(idx)
 g.computeVertexNormals()
 // self-correct the winding: normals must point away from the path
 const nr=g.attributes.normal,p=g.attributes.position,k=Math.min(n-2,Math.floor(n/2))*(sides+1)
 const dx=p.getX(k)-pts[Math.floor(n/2)].x,dy=p.getY(k)-pts[Math.floor(n/2)].y,dz=p.getZ(k)-pts[Math.floor(n/2)].z
 if(nr.getX(k)*dx+nr.getY(k)*dy+nr.getZ(k)*dz<0){
  for(let i=0;i<idx.length;i+=3){const t=idx[i+1];idx[i+1]=idx[i+2];idx[i+2]=t}
  g.setIndex(idx);g.computeVertexNormals()
 }
 return g
}
function r3b2Arc(cx,cy,cz,r,a0,a1,n,plane){
 const L=[]
 for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n,c=Math.cos(a)*r,s=Math.sin(a)*r;L.push(plane==='xz'?new THREE.Vector3(cx+c,cy,cz+s):new THREE.Vector3(cx+c,cy+s,cz))}
 return L
}
// Moon-phase disc in the XY plane facing +Z. k: terminator -1 (full) .. 1 (new); lit on the right unless mirror.
function r3b2Moon(r,k,mirror,lit,dark,seg=10){
 const pos=[],col=[]
 const push=(x,y,z,c)=>{pos.push(mirror?-x:x,y,z);col.push(c.r,c.g,c.b)}
 const cd=new THREE.Color(dark),cl=new THREE.Color(lit)
 for(let i=0;i<seg*2;i++){
  const a0=i/(seg*2)*6.2832,a1=(i+1)/(seg*2)*6.2832
  push(0,0,0,cd);push(Math.cos(a0)*r,Math.sin(a0)*r,0,cd);push(Math.cos(a1)*r,Math.sin(a1)*r,0,cd)
 }
 for(let i=0;i<seg;i++){
  const a0=-1.5708+i/seg*3.1416,a1=-1.5708+(i+1)/seg*3.1416
  const l0=[Math.cos(a0)*r,Math.sin(a0)*r],l1=[Math.cos(a1)*r,Math.sin(a1)*r],t0=[k*Math.cos(a0)*r,Math.sin(a0)*r],t1=[k*Math.cos(a1)*r,Math.sin(a1)*r]
  push(l0[0],l0[1],.05,cl);push(l1[0],l1[1],.05,cl);push(t0[0],t0[1],.05,cl)
  push(l1[0],l1[1],.05,cl);push(t1[0],t1[1],.05,cl);push(t0[0],t0[1],.05,cl)
 }
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3))
 g.computeVertexNormals()
 return g
}
function r3b2Rev(a){const o=[];for(let i=a.length-2;i>=0;i-=2)o.push(a[i],a[i+1]);return o}
const r3b2Phase=[1,.45,0,-.45,-1,-.45,0,.45]
// A silver moth (flat, XY plane facing +Z), about 2*w wide.
function r3b2Moth(w,color,color2){
 const T=[[0,.5,-3.6,2.4,-3.5,-.5],[0,.5,-3.5,-.5,0,-.6],[0,-.5,-3,-.8,-2,-2.8],[0,-.5,-2,-2.8,0,-1.6]]
 const pos=[],col=[],c=new THREE.Color(color),c2=new THREE.Color(color2||color)
 for(const m of [1,-1])for(const t of T){
  const o=m>0?[0,1,2]:[0,2,1]
  for(const k of o){pos.push(t[k*2]*-m*w/3.6,t[k*2+1]*w/3.6,0);const cc=Math.abs(t[k*2])<.1?c2:c;col.push(cc.r,cc.g,cc.b)}
 }
 pos.push(0,.9*w/3.6,.01,.18*w/3.6,-.2*w/3.6,.01,-.18*w/3.6,-.2*w/3.6,.01,0,-1.9*w/3.6,.01,-.18*w/3.6,-.2*w/3.6,.01,.18*w/3.6,-.2*w/3.6,.01)
 for(let i=0;i<6;i++)col.push(c2.r*.7,c2.g*.7,c2.b*.9)
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3))
 g.computeVertexNormals()
 return g
}
// Merge like r3bMerge, but a part that carries its own colour attribute keeps it.
function r3b2Merge(L){
 let n=0
 for(const part of L)n+=part.g.attributes.position.count
 const pos=new Float32Array(n*3),nor=new Float32Array(n*3),col=new Float32Array(n*3),c1=r3b2C,c2=r3b2C2
 let o=0
 for(const part of L){
  const a=part.g.attributes.position,b=part.g.attributes.normal,vc=part.g.attributes.color,cnt=a.count
  pos.set(a.array.subarray(0,cnt*3),o*3)
  if(b)nor.set(b.array.subarray(0,cnt*3),o*3)
  if(vc)col.set(vc.array.subarray(0,cnt*3),o*3)
  else{
   c1.set(part.color)
   let lo=1e9,hi=-1e9
   if(part.color2){c2.set(part.color2);for(let i=0;i<cnt;i++){const y=a.getY(i);if(y<lo)lo=y;if(y>hi)hi=y}}
   for(let i=0;i<cnt;i++){
    const j=(o+i)*3
    if(part.color2){const f=Math.min(1,Math.max(0,(a.getY(i)-lo)/Math.max(.001,hi-lo)));col[j]=c2.r+(c1.r-c2.r)*f;col[j+1]=c2.g+(c1.g-c2.g)*f;col[j+2]=c2.b+(c1.b-c2.b)*f}
    else{col[j]=c1.r;col[j+1]=c1.g;col[j+2]=c1.b}
   }
  }
  o+=cnt
  part.g.dispose()
 }
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('normal',new THREE.BufferAttribute(nor,3));g.setAttribute('color',new THREE.BufferAttribute(col,3))
 g.computeBoundingSphere()
 return g
}
function r3b2Mesh(rig,L,parent,mat,ink){
 const g=r3b2Merge(L),m=new THREE.Mesh(g,mat||rig.mat)
 m.castShadow=!!ink
 if(ink){const sh=new THREE.Mesh(g,rig.ink);sh.userData.shell=true;m.add(sh)}
 parent.add(m)
 return m
}
// L helper: add a pre-coloured geometry (no colour arg).
function r3b2Put(L,geo,px,py,pz,rx,ry,rz,sx,sy,sz){return r3bAdd(L,geo,'#fff',px,py,pz,rx||0,ry||0,rz||0,sx||1,sy||sx||1,sz||sx||1)}

// ---------- silhouette tables ----------
const r3b2RobeR=[[51,7.1],[44,8.4],[34,11.4],[24,15.2],[14,19.4],[5,22.8],[-10,21.4]]
const r3b2TorsoR=[[31,3.2],[28.5,5.6],[25,8.4],[16,7.9],[6,6.5],[-1,6.9]]
const r3b2Fold=(th,v,n,a0,a1)=>1+(a0+a1*v)*Math.cos(n*th)
const r3b2Tail=th=>{const f=.5+.5*Math.cos(5*th);return 12-21*Math.pow(f,2.1)}

// ---------- build ----------
function r3b2Build(rig){
 const Q=typeof r3Gfx==='object'&&r3Gfx.quality||'high',lo=Q==='low',sg=lo?.7:1
 rig.kind='abbess';rig.hover=10
 rig.em=[.012,.014,.03];rig.glowK=.7;rig.flashK=.13
 const ink='#16204a',indigo='#343c78',indigoD='#1f2658',peri='#7d8fd6',periD='#56649f',periL='#a9bdf8',silver='#cfdcff',white='#e3e9fb',
  skin='#d3d6ea',skinD='#b4b9d6',lip='#7a6a9a',hair='#0e1020',glow='#9cdcff',pearl='#f4f8ff'
 const B=rig.b2={veil:[],ribbons:[],orbs:[],t:0}
 rig.b2Decal=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,toneMapped:false})
 rig.veilMat=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.46,side:THREE.DoubleSide,depthWrite:false})
 rig.veilFront=new THREE.MeshBasicMaterial({vertexColors:true,transparent:true,opacity:.2,side:THREE.DoubleSide,depthWrite:false})
 rig.mats.push(rig.b2Decal,rig.veilMat,rig.veilFront)
 let L=[],D=[]
 // ---- robe: 12 real folds, 5 long tails, white gown strip down the front ----
 const NU=Math.round(60*sg/5)*5,NV=22
 rig.skirt=new THREE.Group();rig.body.add(rig.skirt)
 const robe=r3b2Surf(NU,NV,true,(u,v,o)=>{
  const th=u*6.2832,yb=r3b2Tail(th),y=51-v*(51-yb),R=r3b2Tab(r3b2RobeR,y)*r3b2Fold(th,v,12,.012,.06)
  o.x=Math.sin(th)*R;o.y=y;o.z=Math.cos(th)*R
  const fs=.8+.2*(.5+.5*Math.cos(12*th)),thf=Math.abs(th>3.1416?th-6.2832:th)
  if(thf<.2&&v>.04){r3b2Col(o,white,'#b9c6ee',v,fs)}
  else r3b2Col(o,indigo,indigoD,v,fs*(.82+.18*v))
  if(v>.955)r3b2Col(o,'#9fb0ea',null,0,fs)
  else if(v>.9&&v<.93)r3b2Col(o,'#6f82cc',null,0,fs)
 })
 L.push({g:robe.toNonIndexed()});robe.dispose()
 r3b2Mesh(rig,L,rig.skirt,rig.cloth,false);L=[]
 // lower vest: open in front, scalloped hem, silver front band
 const vest=r3b2Surf(Math.round(36*sg),10,false,(u,v,o)=>{
  const th=.36+u*(6.2832-.72),yb=19-7*(.5-.5*Math.cos(4*th)),y=51-v*(51-yb),R=r3b2Tab(r3b2RobeR,y)*r3b2Fold(th,v,10,.01,.035)+1.35
  o.x=Math.sin(th)*R;o.y=y;o.z=Math.cos(th)*R
  const fs=.84+.16*(.5+.5*Math.cos(10*th)),e=Math.min(u,1-u)
  if(e<.04||v>.93)r3b2Col(o,silver,null,0,fs)
  else r3b2Col(o,periD,peri,v,fs)
 })
 L.push({g:vest.toNonIndexed()});vest.dispose()
 r3b2Mesh(rig,L,rig.skirt,rig.cloth,true);L=[]
 // moon-phase band on the vest fronts, moths and star stitches on the robe
 for(const sd of [1,-1])for(let i=0;i<8;i++){
  const y=48-i*3.7,th=sd*.36,R=r3b2Tab(r3b2RobeR,y)+2.1,ph=(i+(sd<0?4:0))%8
  r3b2Put(D,r3b2Moon(1.25,r3b2Phase[ph],sd<0,'#f2f8ff','#2f3a78',8),Math.sin(th)*R,y,Math.cos(th)*R,0,th,0)
 }
 const mg=[r3b2Moth(3.2,silver,white),r3b2Moth(2.4,silver,white),r3b2Moth(1.7,silver,white)]
 let mi=0
 for(let ring=0;ring<4;ring++){
  const y=7+ring*8,cnt=[10,8,6,5][ring]*(lo?.6:1)|0,m=mg[ring<1?0:ring<3?1:2]
  for(let i=0;i<cnt;i++){
   const th=(i+.5*(ring&1))/cnt*6.2832+ring*.3,yy=Math.min(y,45)-Math.abs(Math.sin(i*2.7))*2
   const thf=Math.abs(th%6.2832>3.1416?th%6.2832-6.2832:th%6.2832);if(thf<.62)continue
   const R=r3b2Tab(r3b2RobeR,yy)*(1+.06*.2)+.55
   if(R>r3b2Tab(r3b2RobeR,yy)+.4&&ring>-1)r3b2Put(D,m,Math.sin(th)*(R+1.6),yy,Math.cos(th)*(R+1.6),0,th,0);mi++
  }
 }
 for(let i=0;i<(lo?20:46);i++){
  const th=i*2.399,y=4+((i*7.3)%40),R=r3b2Tab(r3b2RobeR,y)+.5
  const thf=Math.abs(th%6.2832>3.1416?th%6.2832-6.2832:th%6.2832);if(thf<.5)continue
  r3b2Put(D,r3b2Moon(.55,-1,false,'#e8f0ff','#e8f0ff',4),Math.sin(th)*(R+.2),y,Math.cos(th)*(R+.2),0,th,0)
 }
 if(D.length)r3b2Mesh(rig,D,rig.skirt,rig.b2Decal,false);D=[]
 // ---- torso: inner gown, standing collar with frog knots, yoke, girdle ----
 const torso=r3b2Surf(24,8,true,(u,v,o)=>{
  const th=u*6.2832,y=30-v*31,R=r3b2Tab(r3b2TorsoR,y)
  o.x=Math.sin(th)*R*1.04;o.y=y;o.z=Math.cos(th)*R*.9
  r3b2Col(o,white,"#b4c0e8",v,1)
 })
 L.push({g:torso.toNonIndexed()});torso.dispose()
 // upper vest over the torso, open at the front
 const vu=r3b2Surf(Math.round(24*sg),6,false,(u,v,o)=>{
  const th=.34+u*(6.2832-.68),y=26-v*27,R=r3b2Tab(r3b2TorsoR,y)+1
  o.x=Math.sin(th)*R*1.04;o.y=y;o.z=Math.cos(th)*R*.9
  const e=Math.min(u,1-u)
  if(e<.05)r3b2Col(o,silver,null,0,1);else r3b2Col(o,periL,periD,v,.85+.15*Math.cos(th*7))
 })
 const tor=r3b2Mesh(rig,L,rig.chest,rig.cloth,false);L=[]
 L.push({g:vu.toNonIndexed()});vu.dispose()
 r3b2Mesh(rig,L,rig.chest,rig.cloth,false);L=[]
 r3bAdd(L,r3bSph(9,10,8),white,0,25.5,0,0,0,0,1.3,.42,.82,'#a9b6e4')
 r3bAdd(L,r3bCyl(4.3,5.6,6.5,12),silver,0,28,0,0,0,0,1,1,1,white)       // standing collar
 r3bAdd(L,r3bCyl(2.7,2.9,6,8),skin,0,30,0,0,0,0,1,1,1,skinD)
 r3bAdd(L,r3bCyl(8.2,8.2,3,16),silver,0,6,0,0,0,0,1,1,.92,'#98a8de')     // girdle
 r3bAdd(L,r3bCyl(8.5,8.5,.5,16),'#e8f0ff',0,7.6,0,0,0,0,1,1,.92)
 r3bAdd(L,r3bCyl(8.5,8.5,.5,16),'#7d8fd6',0,4.4,0,0,0,0,1,1,.92)
 for(let i=0;i<3;i++){r3bAdd(L,r3bSph(.95,6,5),silver,0,24.5-i*5.2,8.8-i*.1,0,0,0,1.2,1,.7);r3bAdd(L,new THREE.TorusGeometry(1.1,.28,4,8),'#8fa0e0',0,24.5-i*5.2-1.3,8.9-i*.1,0,0,0)}
 r3b2Mesh(rig,L,rig.chest,rig.mat,false);L=[]
 r3b2Put(D,r3b2Moon(1.9,-1,false,'#ffffff','#dfe8ff',10),0,6,8.35,0,0,0)
 // ---- cloud collar: four lobes, pearl strands on the tips ----
 const lobeR=ph=>8.8+8.4*Math.pow(.5+.5*Math.cos(4*ph),1.5)
 const collar=r3b2Surf(Math.round(48*sg),6,true,(u,v,o)=>{
  const ph=u*6.2832,r=v*lobeR(ph),y=26-.012*r*r
  o.x=Math.sin(ph)*r;o.y=y;o.z=Math.cos(ph)*r*.92
  if(v>.93)r3b2Col(o,'#ffffff');else if(v>.5&&v<.62)r3b2Col(o,'#8fa2e6');else if(v>.7&&v<.76)r3b2Col(o,'#b9c8f4');else r3b2Col(o,'#eef2ff','#c4d0f6',v)
 })
 L.push({g:collar.toNonIndexed()});collar.dispose()
 const under=r3b2Surf(Math.round(36*sg),2,true,(u,v,o)=>{const ph=u*6.2832,r=v*lobeR(ph)*1.03;o.x=Math.sin(ph)*r;o.y=25.3-.012*r*r;o.z=Math.cos(ph)*r*.95;r3b2Col(o,'#5a68a8')})
 L.push({g:under.toNonIndexed()});under.dispose()
 const col0=r3b2Mesh(rig,L,rig.chest,rig.cloth,false);L=[]
 for(let k=0;k<4;k++){
  const ph=k*1.5708,r=lobeR(ph)*.97,x=Math.sin(ph)*r,z=Math.cos(ph)*r*.92,y=26-.012*r*r
  for(let i=0;i<5;i++)r3bAdd(L,r3bSph(.62,5,4),pearl,x,y-1.3-i*1.25,z)
  r3bAdd(L,r3bCyl(.1,.1,6.4,3),'#9fb0ea',x,y-4.4,z)
 }
 r3bGlowMesh(rig,L,rig.chest);L=[]
 // pendant: five graduated moon discs on a cord, swinging from the girdle
 B.pend=new THREE.Group();B.pend.position.set(0,6,9.4);B.pend.rotation.x=.2;rig.chest.add(B.pend)
 r3bAdd(L,r3bCyl(.22,.22,27,4),'#9fb0ea',0,-13.5,0)
 for(let i=0;i<5;i++){
  const rr=2.2-i*.3,yy=-6-i*5
  r3b2Put(D,r3b2Moon(rr,r3b2Phase[(i*2)%8]*(i%2?-1:1),i%2===1,'#fbfdff','#6a7ec8',9),0,yy,.2,0,0,0)
  r3bAdd(L,r3bSph(.6,4,3),silver,0,yy+rr+.5,.1)
 }
 r3bAdd(L,r3bCone(1.1,3,4),silver,0,-28.5,0,3.1416,0,0)
 r3bGlowMesh(rig,L,B.pend);L=[]
 r3b2Mesh(rig,D,B.pend,rig.b2Decal,false);D=[]
 // ---- head ----
 const sk=new THREE.SphereGeometry(8,lo?12:18,lo?9:14),pp=sk.attributes.position
 for(let i=0;i<pp.count;i++){
  let x=pp.getX(i),y=pp.getY(i),z=pp.getZ(i)
  x*=.9;y*=1.05;z*=.96
  if(y<0){const f=Math.pow(-y/8.4,1.3);x*=1-.38*f;z*=1-.16*f;if(y<-6)z+= .8*(-y-6)/2.4}
  pp.setXYZ(i,x,y,z)
 }
 sk.computeVertexNormals()
 // wave 8: a painted kit face (cool porcelain, narrow lowered eyes, soft brows, serene, plum, pale moon mark) under a hair
 // cap that follows its hairline; without kit v3 the old sculpted sphere face
 const KF=r3Art.kit&&r3Art.kit.version>=3&&r3Art.kit.headKit
 if(KF){
  const K=r3Art.kit,FS=K.set({lod:'run',rim:'#bfe4ff',rimStrength:.6,rimPower:2.4})
  const hk=K.headKit({set:FS,lod:'run',sex:'f',age:.3,build:.3,skin:'#efe2e0',eye:'narrow',eyeSize:1.05,iris:'#6f8fc8',lid:'#2a2440',
   browStyle:'soft',brow:'#2a2c44',expr:'serene',makeup:'plum',lip:'#8a5a86',mark:'#e8f2ff',markStyle:'moon',blush:'#d8b4c4',blushK:.5,
   hair:hair,hairline:'round',fringe:'none',sideburns:.3,seed:22})
  hk.group.scale.setScalar(1.9);hk.group.position.set(0,-8.4,.6);rig.head.add(hk.group)
  const hm=new THREE.Mesh(K.hairCap(hk.geo,{lod:'run'}),FS.mat('hair',{color:'#141830',rough:.5}));hm.castShadow=true;hk.group.add(hm)
  B.S=FS;B.hk=hk
 }else{
 r3bAdd(L,sk,skin,0,0,0,0,0,0,1,1,1,skinD)
 r3bAdd(L,new THREE.ConeGeometry(.85,2.6,4),'#c3c8e2',0,-1.6,7.3,1.4,0,0)
 r3bAdd(L,r3bSph(1,6,4),'#7a6a9a',0,-4.15,6.55,0,0,0,1.5,.42,.7)
 r3bAdd(L,r3bSph(1,6,4),'#6a5a8a',0,-4.9,6.35,0,0,0,1.3,.5,.7)
 r3bAdd(L,r3bCyl(.22,.22,3,4),'#3a3358',2.2,1.9,7.4,0,0,1.35);r3bAdd(L,r3bCyl(.22,.22,3,4),'#3a3358',-2.2,1.9,7.4,0,0,1.79)
 r3bAdd(L,r3bSph(8.9,12,9),hair,0,1.3,-1.8)
 }
 for(const sx of [1,-1]){r3bAdd(L,r3bSph(1,6,5),hair,sx*7.7,-1.8,.6,0,0,0,1.5,4.2,2.2);r3bAdd(L,r3bCyl(.5,.25,15,4),'#c9d6ff',sx*8.3,-6,1.2,0,0,0)}
 for(const sx of [1,-1]){
  const pts=[[sx*7.6,-3,3],[sx*9,-11,5],[sx*9.4,-19,8.6],[sx*8.6,-26,10]].map(a=>new THREE.Vector3(a[0],a[1],a[2]))
  L.push({g:r3b2Tube(pts,t=>.75-.45*t,5,hair).toNonIndexed()})
 }
 r3b2Mesh(rig,L,rig.head,rig.mat,false);L=[]
 // brow ornament: silver moth across the forehead
 if(KF)r3b2Put(D,r3b2Moth(2.2,'#e8f0ff','#ffffff'),0,5.0,6.9,-.32,0,0)
 else r3b2Put(D,r3b2Moth(4.6,'#e8f0ff','#ffffff'),0,4.6,7.7,-.18,0,0)
 r3b2Mesh(rig,D,rig.head,rig.b2Decal,false);D=[]
 if(!KF)r3bEyes(rig,'#d8f2ff',.4,7.5,3,1.15)
 // hair falling behind inside the veil, two silver cord wraps
 r3bCape(rig,rig.head,{wTop:12,wBot:16,len:38,y:-2,z:-7.5,top:'#171d3c',bottom:'#0a0c1c',hem:'#272f5a',belly:2.2,cols:4,rows:7,sw:.8,amp:.9})
 r3bAdd(L,r3bCyl(7.6,7.6,.9,8),silver,0,-12,-8,.18,0,0,1,1,.6);r3bAdd(L,r3bCyl(7.8,7.8,.9,8),silver,0,-22,-9.6,.22,0,0,1,1,.6)
 r3b2Mesh(rig,L,rig.head,rig.mat,false);L=[]
 // ---- hat: flat lacquer dome, silver rim and moon inlay, crescent finial; pearls along the brim ----
 B.hat=new THREE.Group();B.hat.position.set(0,KF?7.6:5.9,-1.6);B.hat.rotation.x=KF?-.44:-.33;rig.head.add(B.hat);B.hat.scale.setScalar(.8);B.hat.userData.y0=B.hat.position.y;B.hat.userData.rx=B.hat.rotation.x
 r3bAdd(L,r3bLathe(r3b2Rev([0,6.7,3.2,6.5,5.6,5.9,7.1,4.2,7.5,2.1,12,1.7,16.5,.7,19.2,.05,19.5,-.55,18.4,-.6,12,-.3,6.5,.4,0,.4]),lo?16:28),'#2d3676',0,0,0,0,0,0,1,1,1,'#161b3e')
 r3bAdd(L,new THREE.TorusGeometry(19.3,.5,4,lo?20:32),silver,0,-.25,0,1.5708,0,0)
 r3bAdd(L,new THREE.TorusGeometry(7.5,.55,4,16),silver,0,2.4,0,1.5708,0,0)
 r3bAdd(L,r3bCyl(7.55,7.7,1.1,16),'#8fa0e0',0,3.9,0)
 L.push({g:r3b2Tube(r3b2Arc(0,6.9,0,3.7,-.65,3.8,14,'xy'),t=>.2+.85*Math.sin(t*3.1416),5,silver).toNonIndexed()})
 r3bAdd(L,r3bSph(1.1,6,5),glow,0,7.3,0)
 r3b2Mesh(rig,L,B.hat,rig.mat,true);L=[]
 for(let i=0;i<8;i++){const a=i/8*6.2832;r3b2Put(D,r3b2Moon(1.9,r3b2Phase[i],false,'#f2f8ff','#222a66',10),Math.sin(a)*13.4,1.55-.1*Math.abs(Math.cos(a*.5)),Math.cos(a)*13.4,-1.5708,0,0)}
 for(let i=0;i<8;i++){const a=i/8*6.2832;r3b2Put(D,r3b2Moon(1.1,-1,false,silver,silver,6),Math.sin(a+.39)*9.6,3.3,Math.cos(a+.39)*9.6,-1.2,a+.39,0)}
 r3b2Mesh(rig,D,B.hat,rig.b2Decal,false);D=[]
 for(let i=0;i<24;i++){const a=i/24*6.2832;r3bAdd(L,r3bSph(.5,4,3),pearl,Math.sin(a)*19.1,-1.4,Math.cos(a)*19.1)}
 r3bGlowMesh(rig,L,B.hat);L=[]
 // ---- gauze veil: sides + two front panels with a gap, hem bead row, lags and blows open ----
 const mk=(a0,a1,nu,mat,col0,col1,y0=4.8,len=26)=>{
  const nv=lo?4:6,g=r3b2Surf(nu,nv,false,(u,v,o)=>{
   const th=a0+(a1-a0)*u,y=y0-v*len,R=17.4+v*2.2
   o.x=Math.sin(th)*R;o.y=y;o.z=Math.cos(th)*R
   r3b2Col(o,col0,col1,v>.95?1:v*.3)
  })
  const m=new THREE.Mesh(g,mat);m.frustumCulled=false;m.renderOrder=4
  const pa=g.attributes.position.array
  m.userData.base=Float32Array.from(pa);m.userData.nu=nu;m.userData.nv=nv;m.userData.a0=a0;m.userData.a1=a1
  rig.head.add(m);B.veil.push(m);return m
 }
 mk(1.0,6.2832-1.0,lo?10:18,rig.veilMat,'#d4e2ff','#a9bce9')
 // wave 8 fix: the front panels hang from below the chin and leave a wider gap, so the face stays clear from -35 to 35 deg
 mk(.3,1.0,3,rig.veilFront,'#e6efff','#a9bce9',-9,12.2);mk(-1.0,-.3,3,rig.veilFront,'#e6efff','#a9bce9',-9,12.2)
 // ---- crescent halo behind the head (rig.halo) ----
 L=[]
 L.push({g:r3b2Tube(r3b2Arc(0,0,0,23,-.6,3.75,28,'xy'),t=>.25+1.2*Math.pow(Math.abs(Math.sin(t*3.1416)),.7),5,'#f0fbff').toNonIndexed()})
 L.push({g:r3b2Tube(r3b2Arc(0,0,0,26.5,-.2,3.35,24,'xy'),t=>.12+.5*Math.sin(t*3.1416),4,glow).toNonIndexed()})
 for(let i=0;i<14;i++){const a=-.5+i/13*4.1;r3bAdd(L,r3bSph(.55,4,3),'#ffffff',Math.cos(a)*18,Math.sin(a)*18,0)}
 rig.halo=r3bGlowMesh(rig,L,rig.chest);rig.halo.position.set(0,32,-14);L=[]
 // ---- arms: slim inner sleeve, silver cuffs, hands; the banner sleeve hangs from the wrist ----
 B.sl=[]
 for(const [arm,sx] of [[rig.armR,1],[rig.armL,-1]]){
  arm.position.set(sx*12.5,24,0)
  r3bAdd(L,r3bSph(4.6,10,8),indigo,0,0,0,0,0,0,1,1.05,1)
  r3bAdd(L,r3bCyl(4,3.1,15,10),indigo,0,-9,0,0,0,0,1,1,.95,indigoD)
  r3bAdd(L,r3bCyl(3.2,2.4,13,8),white,0,-21,0,0,0,0,1,1,.95,'#b9c6ee')
  r3bAdd(L,r3bCyl(3.4,3.4,2.2,8),silver,0,-27.2,0,0,0,0,1,1,.95)
  r3bAdd(L,r3bSph(2.2,6,5),skin,0,-30.4,.6,0,0,0,1,1.25,.9)
  if(sx>0){ // grip: four fingers curled round the staff, thumb over
   for(let i=0;i<4;i++)r3bAdd(L,r3bSph(.95,5,4),skin,(i-1.5)*.9,-30.5,2.7,0,0,0,.9,1,1.1)
   r3bAdd(L,r3bSph(.9,5,4),skin,-1.8,-29.3,2.4)
  }else{ // sword-finger mudra: two fingers extended, two curled
   r3bAdd(L,r3bCyl(.55,.42,5.4,5),skin,-.5,-34.5,.8);r3bAdd(L,r3bCyl(.55,.42,5,5),skin,.5,-34.3,.8)
   r3bAdd(L,r3bSph(.6,4,3),skin,-1.4,-31.5,1.9);r3bAdd(L,r3bSph(.6,4,3),skin,1.4,-31.5,1.9);r3bAdd(L,r3bCyl(.45,.4,3,5),skin,1.7,-30.3,-.3,0,0,.5)
  }
  r3b2Mesh(rig,L,arm,rig.mat,false);L=[]
  const sl=new THREE.Group();sl.position.set(0,-27,0);arm.add(sl);B.sl.push(sl)
  r3bCape(rig,sl,{wTop:7,wBot:15,len:52,y:0,z:0,x:0,top:'#3a4486',bottom:'#b8c8ff',hem:'#e8f0ff',belly:2,cols:3,rows:7,sw:1.2,amp:1.3,swing:.1})
  const cp=rig.capes[rig.capes.length-1];B.sl.push(cp)
  // silver crescent charm on the sleeve tip is a static bead pair on the cape corners (cheap): skipped, the hem is bright
 }
 // ---- staff "Tide-Caller" ----
 rig.weapon.position.set(0,-30,2.2)
 r3bAdd(L,r3bCyl(1.05,1.05,84,6),'#d8def0',0,0,18,1.5708,0,0)
 r3bAdd(L,r3bCyl(1.5,1.5,13,6),'#26306a',0,0,0,1.5708,0,0,1,1,1)
 for(const z of [19,48])r3bAdd(L,r3bCyl(1.8,1.8,1.4,8),silver,0,0,z,1.5708,0,0)
 const hp=[];for(let i=0;i<=44;i++){const z=-4+i*1.65,a=i*.7;hp.push(new THREE.Vector3(Math.cos(a)*1.25,Math.sin(a)*1.25,z))}
 L.push({g:r3b2Tube(hp,()=>.34,4,'#2b3578').toNonIndexed()})
 r3bAdd(L,r3bCone(1.1,5,6),silver,0,0,-27,-1.5708,0,0)
 for(let i=0;i<5;i++){const a=i/5*6.2832;r3bAdd(L,r3bSph(1,5,4),'#b9c8f8',Math.cos(a)*1.4,Math.sin(a)*1.4,-23.6,0,0,0,.55,.55,1.6)}
 // crescent head in the XZ plane, opening toward the tip, pearl in its jaws, collar of four bells
 L.push({g:r3b2Tube(r3b2Arc(0,0,72,10,-3.75,.61,30,'xz').map(v=>v),t=>.25+1.65*Math.pow(Math.abs(Math.sin(t*3.1416)),.8),6,'#e8efff','#cfdcff').toNonIndexed()})
 r3bAdd(L,r3bCyl(2.3,1.5,5,8),silver,0,0,61,1.5708,0,0)
 for(let i=0;i<4;i++){const a=i/4*6.2832+.8;r3bAdd(L,r3bSph(.9,5,4),'#f0f4ff',Math.cos(a)*2.4,Math.sin(a)*2.4,58.5,0,0,0,1,1,1.2)}
 r3b2Mesh(rig,L,rig.weapon,rig.mat,false);L=[]
 r3bAdd(L,r3bSph(3.4,10,8),'#f2fbff',0,0,73.5);r3bAdd(L,r3bSph(4.1,8,6),'#bfe8ff',0,0,73.5,0,0,0,1,1,1)
 r3bGlowMesh(rig,L,rig.weapon);L=[]
 B.pearlGlow=new THREE.Sprite(r3Glow(glow,.75));B.pearlGlow.scale.setScalar(30);B.pearlGlow.position.set(0,0,73.5);rig.weapon.add(B.pearlGlow)
 // staff ribbons: two strips under the head, waved in update()
 for(const sx of [1,-1]){
  const nv=7,g=r3b2Surf(1,nv,false,(u,v,o)=>{o.x=(u-.5)*2.2+sx*1.6;o.y=0;o.z=58-v*12;r3b2Col(o,'#3a4486','#b8c8ff',v)})
  const m=new THREE.Mesh(g,rig.cloth);m.frustumCulled=false;m.userData.base=Float32Array.from(g.attributes.position.array);m.userData.nv=nv;m.userData.nu=1;m.userData.sx=sx
  rig.weapon.add(m);B.ribbons.push(m)
 }
 // sash tails and a mantle ribbon behind
 r3bCape(rig,rig.chest,{wTop:5,wBot:3,len:44,y:6,z:-8,x:3,top:silver,bottom:'#5f78c8',hem:'#c8ecff',belly:0,cols:1,rows:7,sw:1.3,amp:1.5})
 r3bCape(rig,rig.chest,{wTop:5,wBot:3,len:38,y:6,z:-8,x:-3,top:silver,bottom:'#5f78c8',hem:'#c8ecff',belly:0,cols:1,rows:7,sw:1.5,amp:1.7})
 // ---- moon-phase beads (rig.orb): the wind-up fills them to full one by one ----
 rig.orbNode=new THREE.Group();rig.model.add(rig.orbNode)
 const n=lo?6:8,full=new THREE.SphereGeometry(3.45,8,6)
 for(let i=0;i<n;i++){
  const ph=Math.round(i*8/n)%8,sa=ph/8*6.2832,s=new THREE.SphereGeometry(3.1,10,8),pa=s.attributes.position,ca=new Float32Array(pa.count*3)
  const lx=Math.sin(sa+3.1416),lz=-Math.cos(sa+3.1416)*-1
  for(let k=0;k<pa.count;k++){
   const d=(pa.getX(k)*Math.sin(sa)*-1+pa.getZ(k)*-Math.cos(sa))/3.1
   const c=d>.05?r3b2C.set('#f4f9ff'):d>-.12?r3b2C.set('#a9bff0'):r3b2C.set('#3a4a8e')
   ca[k*3]=c.r;ca[k*3+1]=c.g;ca[k*3+2]=c.b
  }
  s.setAttribute('color',new THREE.BufferAttribute(ca,3))
  const m=new THREE.Mesh(s,rig.lit);m.userData.i=i
  const f=new THREE.Mesh(full,rig.b2Decal);f.visible=false;f.geometry.setAttribute?0:0
  m.add(f);rig.orbNode.add(m);rig.orb.push(m);B.orbs.push(f)
 }
 // full-moon child geometry needs a colour attribute for the vertex-coloured materials
 {const pa=full.attributes.position,ca=new Float32Array(pa.count*3).fill(1);full.setAttribute('color',new THREE.BufferAttribute(ca,3))}
 B.nOrb=n
}
// ---------- per-frame secondary motion (no allocation) ----------
function r3b2Update(rig,dt,t){
 const B=rig.b2;if(!B)return
 const sp=rig.speed,seed=rig.seed,w3=rig.mode===3,still=w3?1-rig.k*.92:1,open=rig.burst>0?Math.min(1,rig.burst/.6):0
 for(let m=0;m<B.veil.length;m++){
  const M=B.veil[m],ud=M.userData,base=ud.base,pa=M.geometry.attributes.position.array,nu=ud.nu,nv=ud.nv,a0=ud.a0,a1=ud.a1
  for(let j=0;j<=nv;j++){
   const v=j/nv,f=v*v
   for(let i=0;i<=nu;i++){
    const q=(j*(nu+1)+i)*3,th=a0+(a1-a0)*i/nu
    const sw=Math.sin(t*1.7+th*2+seed)*.045*still+Math.sin(t*3.3+th*5+v*3)*.012*(.4+sp)*still
    const rs=1+f*(.95*open+.1*sp)+f*sw
    pa[q]=base[q]*rs;pa[q+2]=base[q+2]*rs-f*sp*6*still;pa[q+1]=base[q+1]+f*open*4
   }
  }
  M.geometry.attributes.position.needsUpdate=true
 }
 for(let m=0;m<B.ribbons.length;m++){
  const M=B.ribbons[m],ud=M.userData,base=ud.base,pa=M.geometry.attributes.position.array,nv=ud.nv
  for(let j=0;j<=nv;j++){
   const v=j/nv,f=v*v
   for(let i=0;i<2;i++){
    const q=(j*2+i)*3
    pa[q]=base[q]+Math.sin(t*2.6-v*4+seed+ud.sx)*1.7*f+ud.sx*f*2.2
    pa[q+1]=base[q+1]+Math.sin(t*2.1-v*3.4+seed*2)*1.5*f-f*(1+sp*3)
    pa[q+2]=base[q+2]
   }
  }
  M.geometry.attributes.position.needsUpdate=true
 }
 // banner sleeves hang from the wrist: cancel the arm's rotation
 B.sl[0].quaternion.copy(rig.armR.quaternion).invert();B.sl[2].quaternion.copy(rig.armL.quaternion).invert()
 B.pend.rotation.x=.2+Math.sin(t*1.3+seed)*.05+sp*.35-rig.pose[r3bLEAN]*.6
 B.pend.rotation.z=Math.sin(t*.9+seed*2)*.05
 if(rig.halo)rig.halo.rotation.z+=rig.flash*Math.sin(t*46)*.16
 // wind-up: the beads turn full one by one
 const cnt=w3?Math.floor(rig.k*B.nOrb*1.15+.2):0
 for(let i=0;i<B.orbs.length;i++)B.orbs[i].visible=i<cnt
 // death: the hat drops
 if(rig.dying>=0){
  const k=Math.min(1,rig.dying/.9)
  B.hat.position.y=B.hat.userData.y0-k*k*58;B.hat.rotation.x=B.hat.userData.rx+k*.7;B.hat.rotation.z=k*.35
 }else if(B.hat.position.y!==B.hat.userData.y0){B.hat.position.y=B.hat.userData.y0;B.hat.rotation.set(B.hat.userData.rx,0,0)}
}
function r3b2Fade(rig,a){const B=rig.b2;if(B&&B.pearlGlow)B.pearlGlow.scale.setScalar(30*Math.max(.01,a));if(B&&B.S)B.S.fade(a)}
// wave 8: the kit face/hair materials take the hit flash / chill tint from here (the toon mats are handled by r3bosses.js)
function r3b2Fx(rig,f,chill){const B=rig.b2;if(!B||!B.S)return;if(f>0)B.S.flash(f*.4,'#eef6ff');else if(chill>0)B.S.flash(.16,'#9fd8ff');else B.S.flash(0)}
function r3b2Dispose(rig){const B=rig.b2;if(B&&B.S){B.S.dispose();B.S=null}}
// ---------- pose ----------
function r3b2Pose(rig,T,t){
 const mv=rig.speed,k=rig.k,s=Math.sin(t*3.1416+rig.seed)
 // frictionless: turns as a whole, bob is slow and independent of movement
 T[r3bBOB]=s*3;T[r3bLEAN]=.07*mv;T[r3bROLL]=Math.sin(t*1.1+rig.seed)*.025;T[r3bTW]=Math.sin(t*.5+rig.seed)*.06
 T[r3bHX]=-.04
 T[r3bARX]=-.5;T[r3bARZ]=.42;T[r3bALX]=-1.05+Math.sin(t*.8)*.04;T[r3bALZ]=-.42
 T[r3bWA]=-1.5+mv*.15;T[r3bGL]=0;T[r3bORB]=0
 if(rig.mode===1){
  const q=r3bEase(k)
  T[r3bLEAN]=-.14*q;T[r3bARX]=r3bMix(-.5,.5,q);T[r3bWA]=r3bMix(-1.5,.04,q);T[r3bTW]=.45*q;T[r3bGL]=.5*q;T[r3bHX]=.1*q
 }else if(rig.mode===2){
  T[r3bLEAN]=.5;T[r3bARX]=-1.25;T[r3bWA]=0;T[r3bTW]=-.4;T[r3bALX]=.9;T[r3bALZ]=.2;T[r3bGL]=.6
 }else if(rig.mode===3){
  // sleeves are drawn in across the body, then both arms rise
  const q=r3bEase(k),c=r3bEase(Math.min(1,k*2.5)),u=r3bEase(Math.max(0,(k-.35)/.65))
  T[r3bARX]=r3bMix(r3bMix(-.5,-1.15,c),-2.85,u);T[r3bALX]=r3bMix(r3bMix(-1.05,-1.2,c),-2.85,u)
  T[r3bARZ]=r3bMix(r3bMix(.42,-.45,c),.3,u);T[r3bALZ]=r3bMix(r3bMix(-.42,.45,c),-.3,u);T[r3bWA]=-1.57;T[r3bHX]=-.2*u
  T[r3bSPIN]=k*k*k*20;T[r3bSQ]=1-.72*k*k;T[r3bST]=1+.45*k*k;T[r3bBOB]=s*3+k*k*16;T[r3bGL]=q;T[r3bORB]=q
 }else if(rig.mode===4){
  const q=1-k
  T[r3bSQ]=1-.72*q*q;T[r3bST]=1+.45*q*q;T[r3bSPIN]=-q*q*7;T[r3bARX]=-1.6;T[r3bALX]=-1.6;T[r3bARZ]=.9;T[r3bALZ]=-.9
  T[r3bGL]=q;T[r3bORB]=-q
 }
}
const r3b2Art={build:r3b2Build,pose:r3b2Pose,update:r3b2Update,fade:r3b2Fade,fx:r3b2Fx,dispose:r3b2Dispose}
if(r3b2On&&!window.r3b2Off&&typeof r3Art==='object')r3Art.bosses.abbess=r3b2Art
