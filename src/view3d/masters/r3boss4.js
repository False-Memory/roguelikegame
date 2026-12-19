// r3boss4.js — Frostbell Abbot Huiyan, "the Bell that Silences" (stage-4 boss, wave 7). Prefix r3b4.
// Registers r3Art.bosses.boss4 = {build, pose, update, fx, fade, dispose} per the BOSS ART CONTRACT in r3bosses.js
// (rig joints body > chest > head / armR > weapon / armL; pose channels, flash/stun/charge/death stay in r3bosses.js).
// Model units = rig units (100 tall, feet y 0, +Z forward, armR = spade arm at +X). Design: EXPANSION-STAGES.md 5.4.
// A huge old snow-peak abbot: charcoal-indigo inner robe, smoke-grey wool haiqing with maroon-bordered cuffs and hem,
// a maroon/saffron patchwork kasaya over the left shoulder and under the right arm (bronze ring clasp), a snow-leopard
// fur shoulder cape, iron prayer beads with a violet crystal, felt boots; bald scarred head, heavy grey brows, short
// grey beard, long ear lobes, frost-violet eyes. A bronze temple bell floats behind his shoulders (rises and glows on
// the wind-up, rings on the release, drops over him when he dies). Weapon: the crescent monk's spade "Snowfall Spade".
// Kit materials (matte wool, linen kasaya, hammered bronze/iron, steel), emissive only in the boss colour #a98bff.

const r3b4On=true    // gate: false falls back to the generic tinted boss
const r3b4Col='#a98bff',r3b4Rim='#d8ccff'
const r3b4Tex={}
let r3b4Tmp=null
function r3b4T(){
 if(!r3b4Tmp)r3b4Tmp={q:new THREE.Quaternion(),dn:new THREE.Vector3(0,-1,0),c:new THREE.Color(),c2:new THREE.Color(),v:new THREE.Vector3(),
  n:new THREE.Vector3(),s:new THREE.Vector3(),a:new THREE.Vector3(),b:new THREE.Vector3(),o:{x:0,y:0,z:0,u:0,v:0},
  q2:new THREE.Quaternion(),q3:new THREE.Quaternion(),X:new THREE.Vector3(1,0,0)}
 return r3b4Tmp
}
const r3b4Hs=(x,y,z)=>{const s=Math.sin(x*12.9898+y*78.233+z*37.719)*43758.5453;return s-Math.floor(s)}
const r3b4Nz=(x,y,z)=>.5+.25*Math.sin(x*.9+y*1.7+Math.sin(z*1.3))+.25*Math.sin(z*1.1-x*.6+Math.sin(y*1.9))
const r3b4Lerp=(a,b,f)=>a+(b-a)*f
// ---------- geometry helpers (build time only) ----------
function r3b4Paint(g,col){
 const p=g.attributes.position,n=p.count,a=new Float32Array(n*3),c=r3b4T().c
 if(typeof col==='string')c.set(col)
 for(let i=0;i<n;i++){
  if(typeof col==='function')col(p.getX(i),p.getY(i),p.getZ(i),c)
  a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b
 }
 g.setAttribute('color',new THREE.BufferAttribute(a,3))
 return g
}
// flat per-triangle colours (crisp borders along grid rows): fn(x,y,z,c) at each triangle centroid
function r3b4PaintFaces(g,fn){
 if(g.index){const n=g.toNonIndexed();g.dispose();g=n}
 const p=g.attributes.position,n=p.count,a=new Float32Array(n*3),c=r3b4T().c
 for(let i=0;i<n;i+=3){
  fn((p.getX(i)+p.getX(i+1)+p.getX(i+2))/3,(p.getY(i)+p.getY(i+1)+p.getY(i+2))/3,(p.getZ(i)+p.getZ(i+1)+p.getZ(i+2))/3,c)
  for(let j=0;j<3;j++){a[(i+j)*3]=c.r;a[(i+j)*3+1]=c.g;a[(i+j)*3+2]=c.b}
 }
 g.setAttribute('color',new THREE.BufferAttribute(a,3))
 return g
}
// part lists per (anchor, material), merged into one mesh each at the end
function r3b4Put(B,an,mat,g,col,ink){
 if(col!=null)r3b4Paint(g,col)
 if(!g.attributes.uv){const n=g.attributes.position.count;g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(n*2).fill(.3),2))}
 const k=an.uuid+'|'+mat.uuid
 let e=B.get(k);if(!e){e={an,mat,list:[],ink:false};B.set(k,e)}
 e.list.push(g);if(ink)e.ink=true
 return g
}
function r3b4Flush(B,D,ink){
 const K=r3Art.kit
 for(const e of B.values()){
  const g=K.merge(e.list,{dispose:true});g.computeBoundingSphere()
  const m=new THREE.Mesh(g,e.mat);m.castShadow=true
  e.an.add(m)
  if(ink&&e.ink){const s=new THREE.Mesh(g,ink);s.userData.r3rInk=true;m.add(s)}
  D.meshes.push(m)
 }
 B.clear()
}
const r3b4Ell=(rx,ry,rz,w=10,h=8)=>new THREE.SphereGeometry(1,w,h).scale(rx,ry,rz)
const r3b4Cyl=(rt,rb,h,s=10,open=false)=>new THREE.CylinderGeometry(rt,rb,h,s,1,open)
// Parametric grid fn(u,v,o) -> o.x,o.y,o.z (+ o.u,o.v uv). Faces are oriented so normals point away from the Y axis
// (out=true) or toward it (out=false). Seam normals are welded when the grid wraps fully round (wrap=true).
function r3b4Surf(nu,nv,fn,out=true,wrap=false){
 const n=(nu+1)*(nv+1),pos=new Float32Array(n*3),uv=new Float32Array(n*2),o=r3b4T().o
 for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
  const q=j*(nu+1)+i;o.u=i/nu;o.v=j/nv;fn(i/nu,j/nv,o)
  pos[q*3]=o.x;pos[q*3+1]=o.y;pos[q*3+2]=o.z;uv[q*2]=o.u;uv[q*2+1]=o.v
 }
 // orientation test on the middle cell
 const i0=nu>>1,j0=nv>>1,A=j0*(nu+1)+i0,Bq=A+1,C=A+nu+1
 const ax=pos[Bq*3]-pos[A*3],ay=pos[Bq*3+1]-pos[A*3+1],az=pos[Bq*3+2]-pos[A*3+2]
 const bx=pos[C*3]-pos[A*3],by=pos[C*3+1]-pos[A*3+1],bz=pos[C*3+2]-pos[A*3+2]
 const nx=ay*bz-az*by,nz=ax*by-ay*bx
 let flip=(nx*pos[A*3]+nz*pos[A*3+2])<0
 if(!out)flip=!flip
 const idx=[]
 for(let j=0;j<nv;j++)for(let i=0;i<nu;i++){const a=j*(nu+1)+i,b=a+1,c=a+nu+1,d=c+1
  if(flip)idx.push(a,b,c,b,d,c);else idx.push(a,c,b,b,c,d)}
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.BufferAttribute(pos,3));g.setAttribute('uv',new THREE.BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals()
 if(wrap){const nr=g.attributes.normal,T=r3b4T()
  for(let j=0;j<=nv;j++){const a=j*(nu+1),b=a+nu;T.a.fromBufferAttribute(nr,a).add(T.b.fromBufferAttribute(nr,b)).normalize();nr.setXYZ(a,T.a.x,T.a.y,T.a.z);nr.setXYZ(b,T.a.x,T.a.y,T.a.z)}}
 return g
}
// Ring shell around +Y from a profile [[r,y]..] (bottom -> top). a0/a1: angle range (numbers or fn(y)); 0 = +Z front,
// +PI/2 = +X. sz squashes depth. uv: u = angle/2PI*ur, v = y*vr (so textures keep their scale on partial shells).
function r3b4Ring(prof,seg,a0,a1,sz=1,ur=1,vr=.04){
 const rows=prof.length-1,full=typeof a0==='number'&&typeof a1==='number'&&Math.abs(a1-a0)>6.28
 return r3b4Surf(seg,rows,(u,v,o)=>{
  const p=prof[Math.round(v*rows)],r=p[0],y=p[1],A0=typeof a0==='function'?a0(y):a0,A1=typeof a1==='function'?a1(y):a1,a=A0+(A1-A0)*u
  o.x=Math.sin(a)*r;o.y=y;o.z=Math.cos(a)*r*sz;o.u=a/6.2832*ur;o.v=y*vr
 },true,full)
}
// radius of a profile at height y
function r3b4ProfR(prof,y){
 if(y<=prof[0][1])return prof[0][0]
 for(let j=0;j<prof.length-1;j++)if(y>=prof[j][1]&&y<=prof[j+1][1]){const f=(y-prof[j][1])/(prof[j+1][1]-prof[j][1]);return prof[j][0]+(prof[j+1][0]-prof[j][0])*f}
 return prof[prof.length-1][0]
}
// ---------- cached canvases (session) ----------
function r3b4Canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
// Kasaya: seven columns of stitched maroon patches on saffron field strips, a saffron border, darker stitch lines.
function r3b4KasayaTex(){
 if(r3b4Tex.kas)return r3b4Tex.kas
 const N=256,cv=r3b4Canvas(N,N),g=cv.getContext('2d')
 g.fillStyle='#8a5c2a';g.fillRect(0,0,N,N)
 const cols=7,cw=N/cols,gap=3,pats=[['#5e2024','#68262a','#561c20'],['#62222a','#6c2a2a','#5a1e22']]
 for(let c=0;c<cols;c++){
  const cuts=c%2?[0,.16,.58,1]:[0,.42,.84,1]
  for(let r=0;r<3;r++){
   const x=c*cw+gap/2,y=cuts[r]*N+gap/2,w=cw-gap,h=(cuts[r+1]-cuts[r])*N-gap
   g.fillStyle=pats[c%2][r];g.fillRect(x,y,w,h)
   // weave mottling
   for(let i=0;i<40;i++){g.fillStyle=Math.random()<.5?'rgba(0,0,0,.08)':'rgba(255,220,180,.05)';g.fillRect(x+Math.random()*w,y+Math.random()*h,1+Math.random()*3,1)}
   g.strokeStyle='rgba(40,12,12,.55)';g.lineWidth=1;g.setLineDash([3,2]);g.strokeRect(x+2.5,y+2.5,w-5,h-5)
  }
 }
 g.setLineDash([])
 g.strokeStyle='#a06c30';g.lineWidth=5;g.strokeRect(2.5,2.5,N-5,N-5)
 g.strokeStyle='rgba(60,30,10,.5)';g.lineWidth=1;g.setLineDash([3,2]);g.strokeRect(7,7,N-14,N-14);g.setLineDash([])
 const t=r3Art.kit.canvasTex(cv,true);t.wrapS=t.wrapT=THREE.RepeatWrapping
 r3b4Tex.kas=t
 return t
}
// Snow-leopard fur: pale grey with combed streaks and open dark rosettes.
function r3b4FurTex(){
 if(r3b4Tex.fur)return r3b4Tex.fur
 const W=256,Hh=128,cv=r3b4Canvas(W,Hh),g=cv.getContext('2d')
 g.fillStyle='#d8dce4';g.fillRect(0,0,W,Hh)
 for(let i=0;i<900;i++){const x=Math.random()*W,y=Math.random()*Hh,l=3+Math.random()*7
  g.strokeStyle=Math.random()<.5?'rgba(120,124,136,.22)':'rgba(255,255,255,.35)';g.lineWidth=1;g.beginPath();g.moveTo(x,y);g.lineTo(x+(Math.random()-.5)*2,y+l);g.stroke()}
 for(let i=0;i<22;i++){
  const cx=Math.random()*W,cy=Math.random()*Hh,R=5+Math.random()*5
  g.fillStyle='rgba(176,172,170,.6)';g.beginPath();g.ellipse(cx,cy,R*.8,R*.7,0,0,6.283);g.fill()
  const n=4+(Math.random()*3|0)
  for(let j=0;j<n;j++){const a=j/n*6.283+Math.random()*.4;g.fillStyle='rgba(98,102,116,.9)';g.beginPath()
   for(const dx of [0,W,-W])g.ellipse(cx+dx+Math.cos(a)*R,cy+Math.sin(a)*R*.85,2.6,1.8,a,0,6.283);g.fill()}
 }
 const t=r3Art.kit.canvasTex(cv,true);t.wrapS=t.wrapT=THREE.RepeatWrapping
 r3b4Tex.fur=t
 return t
}
// Frost creeping out on the ground: radial crack lines and rime, transparent background.
function r3b4FrostTex(){
 if(r3b4Tex.frost)return r3b4Tex.frost
 const N=256,cv=r3b4Canvas(N,N),g=cv.getContext('2d'),c=N/2
 const gr=g.createRadialGradient(c,c,8,c,c,c);gr.addColorStop(0,'rgba(255,255,255,.0)');gr.addColorStop(.45,'rgba(240,240,255,.22)')
 gr.addColorStop(.85,'rgba(230,226,255,.12)');gr.addColorStop(1,'rgba(230,226,255,0)');g.fillStyle=gr;g.fillRect(0,0,N,N)
 g.strokeStyle='rgba(255,255,255,.85)';g.lineCap='round'
 const crack=(x,y,a,len,w,d)=>{if(d>3||len<6)return;let px=x,py=y;g.lineWidth=w;g.beginPath();g.moveTo(px,py)
  const n=4+(Math.random()*3|0);for(let i=0;i<n;i++){a+=(Math.random()-.5)*.7;px+=Math.cos(a)*len/n;py+=Math.sin(a)*len/n;g.lineTo(px,py)
   if(Math.random()<.4)crack(px,py,a+(Math.random()<.5?.7:-.7),len*.45,w*.6,d+1)}g.stroke()}
 for(let i=0;i<14;i++){const a=i/14*6.283+Math.random()*.2;crack(c+Math.cos(a)*18,c+Math.sin(a)*18,a,c*.8,2.2,0)}
 const t=r3Art.kit.canvasTex(cv,true);t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping
 r3b4Tex.frost=t
 return t
}
// ---------- build ----------
function r3b4Build(rig){
 const K=r3Art.kit
 if(!K||!K.headKit)throw new Error('r3kit v2 missing')
 const q=(typeof r3Gfx==='object'&&r3Gfx.quality)||'high',lo=q==='low',hi=q==='high'
 const sc=rig.scale,TAU=6.2832
 rig.em=[0,0,0];rig.glowK=.45;rig.flashK=.1;rig.pulseK=.06;rig.hover=0;rig.dieLen=2.3
 const S=K.set({rim:r3b4Rim,lod:'run',rimStrength:.5,rimPower:3})
 const D={S,rimHot:new THREE.Color(r3b4Col),meshes:[],cloths:[],eR:-.75,eL:-1.5,zL:.2,fadeA:1,glow:0,fl:false,sh:0,ring:0,click:0,
  bellY:0,bellZ:0,bellRX:0,bellRZ:0,wasRel:false,slide:0,gx:0,gy:0}
 rig.b4=D
 const M={
  wool:S.mat('cloth',{color:'#ffffff',vc:true,side:'double',normal:.9,repeat:3}),
  linen:S.mat('linen',{color:'#ffffff',vc:true,side:'double'}),
  kas:S.mat('linen',{color:'#ffffff',map:r3b4KasayaTex(),side:'double',normal:.8}),
  fur:S.mat('cloth',{color:'#ffffff',map:r3b4FurTex(),side:'double',normal:1.6,rough:1}),
  bronze:S.mat('metal',{color:'#ffffff',vc:true,finish:'engraved',rough:.62,metal:.85,env:.55}),
  iron:S.mat('metal',{color:'#ffffff',vc:true,finish:'hammered',rough:.78,metal:.7,env:.4}),
  steel:S.mat('metal',{color:'#ffffff',vc:true,finish:'polished',rough:.42,env:.9}),
  leather:S.mat('leather',{color:'#ffffff',vc:true}),
  skin:S.mat('skin',{color:'#c8a888',tex:false}),
  hair:S.mat('hair',{color:'#aaa6a0',rough:.9}),
  gem:S.mat('gem',{color:'#7a5ac8',emissive:r3b4Col,glow:.45,rough:.15,env:.8}),
  glow:S.mat('glow',{color:r3b4Col,emissive:r3b4Col,glow:.7}),
  bellIn:S.mat('glow',{color:'#6a52c0',emissive:r3b4Col,glow:.35,side:'double'})
 }
 D.M=M
 const ink=lo?null:r3b4Ink(S,'#15131a',.5)
 D.ink=ink
 const B=new Map()
 const grey='#4c505c',greyD='#3c404c',inner='#2a2e40',maroon='#5a1e26',bronzeC='#8a6a3a',verd='#5a8a78',ironC='#3a3a40'
 // ---- joints ----
 rig.skirt=new THREE.Group();rig.body.add(rig.skirt)
 rig.chest.position.set(0,54,0)
 rig.head.position.set(0,32.4,1.6);rig.head.scale.setScalar(1)
 rig.armR.position.set(15.6,25,-.6);rig.armL.position.set(-15.6,25,-.6)
 const foreR=new THREE.Group();foreR.position.set(0,-17,0);rig.armR.add(foreR);D.foreR=foreR
 const foreL=new THREE.Group();foreL.position.set(0,-17,0);rig.armL.add(foreL);D.foreL=foreL
 const slvR=new THREE.Group();foreR.add(slvR);D.slvR=slvR
 const slvL=new THREE.Group();foreL.add(slvL);D.slvL=slvL
 const HL=9.6   // hand length
 foreR.add(rig.weapon);rig.weapon.position.set(-.13*HL,-15-.6*HL,0);D.gx=-.13*HL;D.gy=-15-.6*HL
 // ---- skirt: smoke-grey haiqing over the charcoal inner robe, maroon hem border, kasaya apron, felt boots ----
 {
  const top=52
  const go=r3b4PaintFaces(K.skirt({rTop:14.6,rBot:25.5,h:top-5,segs:lo?28:46,rows:16,folds:13,depth:1.15,bell:1.3,open:.36,sz:.82}).translate(0,top,0),
   (x,y,z,c)=>{if(y<8)c.set(maroon);else c.set(grey).lerp(r3b4T().c2.set(greyD),Math.max(0,Math.min(1,(30-y)/26))*.6)})
  r3b4Put(B,rig.skirt,M.wool,go,null,true)
  const gi=K.skirt({rTop:13.8,rBot:23.6,h:top-1.6,segs:lo?16:26,rows:6,folds:8,depth:.55,bell:1.3,sz:.8})
  r3b4Put(B,rig.skirt,M.wool,gi.translate(0,top,0),(x,y,z,c)=>c.set(y<3?'#1e2030':inner))
  // kasaya apron over the front-left, diagonal hem (low on the left, high at the front-right)
  const rS=y=>14.6+(25.5-14.6)*Math.pow(Math.max(0,(top-y)/(top-5)),1.25)+1.9
  const A0=.4,A1=2.55
  const ap=r3b4Surf(lo?14:24,lo?5:8,(u,v,o)=>{const a=A0+(A1-A0)*u,hem=27-11*u+1.5*Math.sin(u*9),y=top-1-(top-1-hem)*v,r=rS(y)
   o.x=Math.sin(a)*r;o.y=y;o.z=Math.cos(a)*r*.83;o.u=a/TAU*2.2;o.v=y*.035},true)
  r3b4Put(B,rig.skirt,M.kas,ap,null,true)
  // felt boots peeking out under the hem, bound with cord
  for(const s of [1,-1]){
   r3b4Put(B,rig.skirt,M.linen,r3b4Ell(3.3,2.2,5.2,12,8).translate(s*6.8,1.5,15),'#2e2626')
   r3b4Put(B,rig.skirt,M.linen,new THREE.TorusGeometry(3.1,.42,5,14).rotateX(Math.PI/2).scale(1,1,1.4).translate(s*6.8,2.6,14.2),'#8a7a60')
  }
 }
 // ---- chest: barrel torso, crossed collar, kasaya over the left shoulder, ring clasp, belt, fur cape, beads ----
 const prof=[[13.9,-7],[14.2,-2],[15.1,4],[16.6,10],[17.4,15],[17.3,19],[16,23],[12.8,26.4],[8.8,28.8],[6.4,29.8]],SZ=.8
 {
  const C=rig.chest
  r3b4Put(B,C,M.wool,r3b4Ring(prof,lo?18:34,0,TAU,SZ),grey,true)
  // crossed collar: outer lapel edge from the left of the neck to the right hip (right over left), maroon band;
  // the charcoal inner robe's collar shows in the V above it.
  const aC=y=>r3b4Lerp(-.95,.18,Math.max(0,Math.min(1,(y+2)/31)))
  const edge=[];for(let i=0;i<=10;i++){const y=-2+i*3.1,r=r3b4ProfR(prof,y)+.35,a=aC(y);edge.push([Math.sin(a)*r,y,Math.cos(a)*r*SZ])}
  r3b4Put(B,C,M.wool,r3b4BandOn(edge,3.4,.5),maroon)
  r3b4Put(B,C,M.wool,r3b4Ring([[r3b4ProfR(prof,19)+.2,19],[r3b4ProfR(prof,24)+.2,24],[r3b4ProfR(prof,28.4)+.2,28.4]],10,-.55,.55,SZ),inner)
  {const e2=[];for(let i=0;i<=5;i++){const y=17+i*2.4,r=r3b4ProfR(prof,y)+.45,a=-aC(y)*.9;e2.push([Math.sin(a)*r,y,Math.cos(a)*r*SZ])}
   r3b4Put(B,C,M.wool,r3b4BandOn(e2,2.6,.4),'#1e2232')}
  // kasaya: covers the left shoulder, crosses the chest diagonally to under the right arm, wraps the back
  const kp=prof.map(p=>[p[0]+1.05,p[1]]).filter(p=>p[1]>=-6.5)
  const aF=y=>r3b4Lerp(-1.55,.62,Math.max(0,Math.min(1,(y+6)/35))),aB=y=>r3b4Lerp(4.45,2.55,Math.max(0,Math.min(1,(y+6)/35)))
  const kps=[];for(let y=-6;y<=29.6;y+=lo?4:2.2)kps.push([r3b4ProfR(kp,y),y])
  r3b4Put(B,C,M.kas,r3b4Ring(kps,lo?14:26,aF,aB,SZ,2.4,.035),null,true)
  // saffron edge binding along the kasaya's front diagonal
  const ke=[];for(let i=0;i<=10;i++){const y=-6+i*3.5,r=r3b4ProfR(kp,y)+.25,a=aF(y)+.03;ke.push([Math.sin(a)*r,y,Math.cos(a)*r*SZ])}
  r3b4Put(B,C,M.linen,r3b4BandOn(ke,1.6,.45),'#c88a3a')
  // bronze ring clasp at the left chest with the kasaya corner looped through
  {const y=12.5,a=aF(y)+.42,r=r3b4ProfR(kp,y)+1.0,x=Math.sin(a)*r,z=Math.cos(a)*r*SZ
   r3b4Put(B,C,M.bronze,new THREE.TorusGeometry(2.5,.62,8,20).rotateY(a*.8).translate(x,y,z),bronzeC)
   r3b4Put(B,C,M.linen,r3b4Ell(1.6,2.4,.8,8,6).rotateY(a*.8).translate(x-.6,y-2.6,z+.3),'#b07a34')}
  // belt cord at the waist (seam cover), knotted at the front-right with two short ends
  r3b4Put(B,C,M.linen,r3b4Ring([[15.2,-7.4],[15.6,-6.6],[15.6,-4.4],[15.2,-3.6]],lo?18:32,0,TAU,.8),'#3a2a24',true)
  r3b4Put(B,C,M.linen,r3b4Ell(1.9,1.6,1.4,8,6).translate(-Math.sin(.55)*15.8,-5.5,Math.cos(.55)*15.8*.8+.4),'#4a342a')
  for(const d of [-.7,.6])r3b4Put(B,C,M.linen,r3b4Cyl(.55,.4,9,6).translate(0,-4.5,0).rotateZ(d*.25).translate(-Math.sin(.55)*15.9+d,-6.2,Math.cos(.55)*15.9*.8+.6),'#4a342a')
  // snow-leopard fur shoulder cape: thick ring over the shoulders, open in a V at the front, jagged lower edge
  const fp=[[14.6,19.4],[16.4,17.8],[17.5,20],[17.6,22.4],[16.5,25.2],[13.8,27.8],[10.6,29.7],[8,30.7],[6.9,31.1]]
  const fa0=y=>.55*(1-Math.max(0,Math.min(1,(y-17.5)/13)))+.12,fa1=y=>TAU-fa0(y)
  const fg=r3b4Ring(fp,lo?22:44,fa0,fa1,.84,3,.03)
  {const p=fg.attributes.position,seg=(lo?22:44)+1
   for(let i=0;i<p.count;i++){const row=(i/seg)|0,col=i%seg
    if(row===1){const j=r3b4Hs(col,1,7);p.setY(i,p.getY(i)-j*2.6);const k=1+j*.04;p.setX(i,p.getX(i)*k);p.setZ(i,p.getZ(i)*k)}
    else if(row>1&&row<fp.length-1){const k=1+(r3b4Hs(col,row,3)-.5)*.05;p.setX(i,p.getX(i)*k);p.setZ(i,p.getZ(i)*k)}}
   fg.computeVertexNormals()}
  r3b4Put(B,C,M.fur,fg,null,true)
  // iron prayer beads over the fur, hanging in a U to the chest; a violet crystal at the bottom
  {const cp=[[-8.6,30.6,4.4],[-12.2,26.4,12.2],[-11.4,20.6,16.6],[-7.8,14.2,16.2],[-3.6,10.2,15.6],[0,9.2,15.5]]
   const pts=[];for(let i=0;i<cp.length;i++)pts.push(new THREE.Vector3(cp[i][0],cp[i][1],cp[i][2]))
   for(let i=cp.length-2;i>=0;i--)pts.push(new THREE.Vector3(-cp[i][0],cp[i][1],cp[i][2]))
   const cu=new THREE.CatmullRomCurve3(pts),n=lo?19:25
   for(let i=0;i<n;i++){const t=(i+.5)/(n+1)*(1-.06)+(i>=n/2?.06:0),P=cu.getPointAt(Math.min(1,t))
    r3b4Put(B,C,M.iron,r3b4Ell(1.6,1.6,1.6,lo?8:10,lo?6:8).translate(P.x,P.y,P.z),'#4a4a52')}
   const P=cu.getPointAt(.5)
   r3b4Put(B,C,M.gem,new THREE.IcosahedronGeometry(2.5,1).scale(1,1.25,.9).translate(P.x,P.y-1.4,P.z+.5),null)
   r3b4Put(B,C,M.bronze,r3b4Cyl(1.1,1.4,1.6,8).translate(P.x,P.y+2.6,P.z+.2),bronzeC)
   r3b4Put(B,C,M.linen,r3b4Cyl(.5,.9,5,6).translate(P.x,P.y-6.6,P.z+.4),'#5a1e26')}
 }
 // ---- head: sculpted old face (kit head2), bald with 6 ordination scars, heavy grey brows, short beard, long lobes ----
 {
  const hk=K.headKit({set:S,lod:'run',sex:'m',age:.85,build:1,skin:'#c8a888',iris:r3b4Col,eyeGlow:r3b4Col,brow:'#9c978f',lip:'#8a5a4c',blush:'#b88270',
   stubble:.55,beardColor:'#b8b4b0',eyes:'paint',ridge:1.75,hollow:.95,jaw:1.02,w:7.5,d:8.3,seed:4,
   // wave 8 face: lowered narrow eyes, soft heavy brows, serene sorrow (not anger); shaven head, so no hair option
   eye:'narrow',eyeSize:.9,browStyle:'thick',browThick:1.1,browTilt:-.15,expr:'serene'})
  const hg=new THREE.Group();hg.scale.setScalar(1.42);hg.position.set(0,-1.3,.2);rig.head.add(hg)
  hg.add(hk.group);D.hk=hk
  const ud=hk.anchors,surf=ud.surf,o=[0,0,0],nn=[0,0,0]
  const at=(a,fy,push)=>{surf(a,fy,o,nn);return [o[0]+nn[0]*push,o[1]+nn[1]*push,o[2]+nn[2]*push]}
  // thick neck rising from the collar into the jaw
  {const nk=ud.neck||{y:1.2,z:-.6,r:2.6};r3b4Put(B,hg,M.skin,r3b4Cyl(nk.r*.86,nk.r*1.3,5.2,14).translate(0,nk.y-2.2,nk.z),null)}
  // ordination scars: two rows of three on the crown
  for(let r=0;r<2;r++)for(let i=0;i<3;i++){const p=at((i-1)*.42,.9+r*.05,.02)
   r3b4Put(B,hg,M.skin,r3b4Ell(.32,.32,.32,6,4).scale(1,.4,1).translate(p[0],p[1],p[2]),null)}
  // ear lobes
  for(const s of [1,-1]){const p=at(s*1.5,.34,.25);r3b4Put(B,hg,M.skin,r3b4Ell(.5,1.15,.38,8,6).translate(p[0],p[1],p[2]),null)}
  // heavy grey brows (short combed cards) over the painted ones
  const br=[]
  // long soft elder's brows: a few broad locks combed out, the tails drooping past the eye corners
  for(const s of [1,-1])for(let i=0;i<3;i++){const p=at(s*(.14+i*.17),.648-i*.012,.05);br.push({p,d:[s*1,-.08-.1*i,.12],len:1.3+i*.55,w:.62-i*.06})}
  r3b4Put(B,hg,M.hair,K.strands({roots:br,segs:3,gravity:.55,taper:.45,center:[0,ud.P.h*.55,0]}))
  // short grey beard: chin and jaw, a trimmed moustache
  const bd=[]
  for(let r=0;r<2;r++)for(let i=0;i<13;i++){const u=i/12*2-1,p=at(u*1.1,.1+r*.07+Math.abs(u)*.17,.04-r*.02);bd.push({p,d:[u*.18,-1,.3-r*.15],len:(2.1-Math.abs(u)*.8)*(1-r*.25),w:.95})}
  r3b4Put(B,hg,M.hair,r3b4Ell(2.3,1.5,1.6,12,8).translate(0,ud.P.h*.1,(ud.chin?ud.chin[2]:3.6)-.9),'#a8a49e')
  for(const s of [1,-1]){const p=at(s*.16,.27,.12);bd.push({p,d:[s*.9,-.5,.25],len:1.5,w:.7})}
  r3b4Put(B,hg,M.hair,K.strands({roots:bd,segs:3,gravity:.4,taper:.35,center:[0,ud.P.h*.4,0]}))
 }
 // ---- arms: grey wool upper sleeves (kasaya cap on the left), charcoal under-sleeves, huge hanging cuffs, hands ----
 const sleeveBag=(cuff)=>{const h=30,g0=K.skirt({rTop:7.6,rBot:12.2,h,segs:lo?14:24,rows:10,folds:8,depth:.7,bell:.9,sx:.62,sz:1})
  const g=r3b4PaintFaces(g0,(x,y,z,c)=>c.set(cuff&&y<-h+3.1?maroon:cuff?grey:inner))
  const p=g.attributes.position;for(let i=0;i<p.count;i++){const z=p.getZ(i),y=p.getY(i),v=-y/h;p.setY(i,y-v*v*(4-z*.35))}
  g.computeVertexNormals();return g}
 for(const side of [1,-1]){
  const A=side>0?rig.armR:rig.armL,F=side>0?foreR:foreL,Sl=side>0?slvR:slvL
  r3b4Put(B,A,M.wool,K.lathe([[0,3.2],[3.6,2.7],[6.4,.4],[7.1,-4],[7.4,-11],[7.2,-17.5]],lo?12:20),grey,true)
  if(side>0)r3b4Put(B,A,M.kas,new THREE.SphereGeometry(8.1,lo?12:20,8,0,TAU,0,Math.PI*.42).scale(1,.75,1).translate(0,.4,0),null,true)
  r3b4Put(B,F,M.wool,r3b4Cyl(3.4,4.4,15,12).translate(0,-7.5,0),inner)
  r3b4Put(B,Sl,M.wool,sleeveBag(true),null,true)
  r3b4Put(B,Sl,M.wool,sleeveBag(false).scale(.94,1,.94),null)
  Sl.userData.r3rAnchor=true
  const hand=K.hand({side:side>0?'L':'R',pose:side>0?'grip':'pinch',gripR:1.5,len:HL,lod:'run'})
  r3b4Put(B,F,M.skin,hand.translate(0,-15,0),null)
 }
 // prayer-bead string wrapped round the left wrist, and a counting loop hanging from the left hand
 for(let i=0;i<12;i++){const a=i/12*TAU;r3b4Put(B,foreL,M.iron,r3b4Ell(.8,.8,.8,6,5).translate(Math.cos(a)*3.9,-12.8+Math.sin(a*2)*.3,Math.sin(a)*3.9),ironC)}
 {
  const mala=new THREE.Group();mala.position.set(.5*HL*.0,-15-.55*HL,.4);foreL.add(mala);D.mala=mala
  for(let i=0;i<14;i++){const a=i/14*TAU;r3b4Put(B,mala,M.iron,r3b4Ell(1.05,1.05,1.05,7,5).translate(0,-5.2-Math.cos(a)*5,Math.sin(a)*3.2),ironC)}
  r3b4Put(B,mala,M.linen,r3b4Cyl(.35,.7,3.6,6).translate(0,-12.6,0),maroon)
 }
 // ---- the Snowfall Spade (grip at the origin, shaft along +Z: spade head up at rest, crescent near the ground) ----
 {
  const W=rig.weapon,z0=-24,z1=80
  r3b4Put(B,W,M.iron,r3b4Cyl(1.35,1.35,z1-z0,lo?8:12).rotateX(Math.PI/2).translate(0,0,(z0+z1)/2),(x,y,z,c)=>c.set('#2a2a30'),true)
  r3b4Put(B,W,M.linen,r3b4Cyl(1.75,1.75,22,lo?8:12,true).rotateX(Math.PI/2),(x,y,z,c)=>c.set(Math.sin(z*2.2+Math.atan2(y,x))>0?maroon:'#3a1218'))
  for(const z of [-11.5,11.5,z0+1,z1-1])r3b4Put(B,W,M.bronze,r3b4Cyl(2.05,2.05,1.8,12).rotateX(Math.PI/2).translate(0,0,z),bronzeC)
  r3b4Put(B,W,M.bronze,r3b4Cyl(1.3,2.1,5,12).rotateX(Math.PI/2).translate(0,0,z1+2.4),bronzeC)
  // spade head: widening blade with a convex edge, frost crust along the edge
  {const sh=new THREE.Shape(),pts=[[2.2,0],[3,3],[10.5,7.2],[12,16.2]]
   sh.moveTo(-pts[0][0],pts[0][1]);for(let i=1;i<pts.length;i++)sh.lineTo(-pts[i][0],pts[i][1])
   for(let i=0;i<=8;i++){const u=i/8*2-1;sh.lineTo(u*12,16.2+2.4*(1-u*u))}
   for(let i=pts.length-1;i>=0;i--)sh.lineTo(pts[i][0],pts[i][1])
   const g=new THREE.ExtrudeGeometry(sh,{depth:1.1,bevelEnabled:true,bevelThickness:.35,bevelSize:.55,bevelSegments:1,curveSegments:4})
   g.translate(0,0,-.55).rotateX(Math.PI/2).translate(0,0,z1+4)
   r3b4Put(B,W,M.steel,g,(x,y,z,c)=>{const s=z-(z1+4),f=r3b4Nz(x*1.7,y*3,z*1.3);c.set('#c8ccd4');if(s>12.5+f*3||f>.86)c.lerp(r3b4T().c2.set('#f2f6ff'),.75)},true)
   const ed=[];for(let i=0;i<=12;i++){const u=i/12*2-1;ed.push([u*11.4,0,z1+4+15.6+2.4*(1-u*u)])}
   r3b4Put(B,W,M.glow,K.tube(ed,.34,{sides:5,segs:16}),null)}
  // crescent blade at the butt, horns pointing away from the shaft, four iron rings
  {const sh=new THREE.Shape(),n=14
   sh.moveTo(15.8,17.6)
   for(let i=0;i<=n;i++){const ph=-.2-(Math.PI-.4)*i/n;sh.lineTo(15*Math.cos(ph),15+15*Math.sin(ph))}
   sh.lineTo(-15.8,17.6)
   for(let i=0;i<=n;i++){const ph=-Math.PI+.27+(Math.PI-.54)*i/n;sh.lineTo(12.4*Math.cos(ph),19.4+12.4*Math.sin(ph))}
   const g=new THREE.ExtrudeGeometry(sh,{depth:.9,bevelEnabled:true,bevelThickness:.3,bevelSize:.45,bevelSegments:1,curveSegments:4})
   g.translate(0,0,-.45).rotateX(-Math.PI/2).translate(0,0,z0-1.5)
   r3b4Put(B,W,M.steel,g,(x,y,z,c)=>{const f=r3b4Nz(x*1.3,y*2,z*1.7);c.set('#c4c8d0');if(f>.8)c.lerp(r3b4T().c2.set('#eef2ff'),.7)},true)
   const ie=[];for(let i=0;i<=12;i++){const ph=-Math.PI+.36+(Math.PI-.72)*i/12;ie.push([12.9*Math.cos(ph),0,z0-1.5-(19.4+12.9*Math.sin(ph))])}
   r3b4Put(B,W,M.glow,K.tube(ie,.3,{sides:5,segs:16}),null)
   for(const [x,w] of [[6.4,4.2],[-6.4,4.2],[11.4,8.6],[-11.4,8.6]])
    r3b4Put(B,W,M.iron,new THREE.TorusGeometry(2.3,.38,6,14).rotateY(Math.PI/2).translate(x,-1.6,z0-1.5-w),ironC)}
 }
 // ---- the floating bronze bell (pivot at its crown loop; hangs down 34) ----
 {
  const bell=new THREE.Group();rig.model.add(bell);D.bell=bell
  const bp=[[18.4,-34],[17.6,-31.5],[16.9,-26],[16.2,-18],[15.9,-10],[15.7,-5.5],[14.6,-2.6],[11.2,-.7],[5,0],[0,.15]]
  const g=K.lathe(bp,lo?20:36)
  // wavy (lotus-leaf) mouth: the lowest rows undulate in eight lobes
  {const p=g.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i);if(y<-30){const a=Math.atan2(p.getX(i),p.getZ(i)),f=(-30-y)/4;p.setY(i,y+1.3*Math.cos(a*8)*f)}}
   g.computeVertexNormals()}
  const bcol=(x,y,z,c)=>{const n=r3b4Nz(x*.35,y*.5,z*.35),rec=Math.abs(y+12)<1.6||Math.abs(y+24)<1.6||y<-31||y>-3.4
   c.set(bronzeC);if(n>.68||rec&&n>.4)c.lerp(r3b4T().c2.set(verd),.75)}
  r3b4Put(B,bell,M.bronze,g,bcol,true)
  const gi=K.lathe([[16.6,-33.2],[15.4,-25],[14.6,-12],[12.8,-4],[0,-2.6]],lo?16:28);gi.scale(-1,1,1)   // inner wall, faces inward
  r3b4Put(B,bell,M.bellIn,gi,null)
  // raised bands: rim, waist, shoulder; four vertical ribs
  for(const [y,r] of [[-31.2,17.9],[-24,16.8],[-12,16.15],[-4.4,15.3]])r3b4Put(B,bell,M.bronze,new THREE.TorusGeometry(r,.62,5,lo?24:40).rotateX(Math.PI/2).translate(0,y,0),bcol)
  for(let i=0;i<4;i++){const a=i/4*TAU+.785;r3b4Put(B,bell,M.bronze,new THREE.BoxGeometry(1.3,19.6,.9).rotateX(-.035).translate(0,-14.2,16.25).rotateY(a),bcol)}
  // nipple bosses in the four upper panels (3x2 each)
  if(!lo)for(let i=0;i<4;i++)for(let r=0;r<2;r++)for(let j=0;j<3;j++){const a=i/4*TAU+.785+(j-1)*.3+.785,y=-7.4-r*3.1
   r3b4Put(B,bell,M.bronze,new THREE.SphereGeometry(.85,6,4,0,TAU,0,Math.PI/2).rotateX(Math.PI/2).translate(0,y,15.85+.1*r).rotateY(a),bcol)}
  // lotus striking seats front and back
  for(const a of [0,Math.PI]){r3b4Put(B,bell,M.bronze,r3b4Cyl(3.4,3.4,.9,16).rotateX(Math.PI/2).translate(0,-19,16.6).rotateY(a),bcol)
   for(let k=0;k<8;k++){const b=k/8*TAU;r3b4Put(B,bell,M.bronze,r3b4Ell(1.2,.6,.5,6,4).rotateZ(b).translate(Math.cos(b)*3.6,-19+Math.sin(b)*3.6,16.7).rotateY(a),bcol)}}
  // crown loop (a coiled beast handle) and its two feet
  r3b4Put(B,bell,M.bronze,new THREE.TorusGeometry(4.6,1.45,8,16,Math.PI).translate(0,.4,0),bronzeC)
  for(const s of [1,-1])r3b4Put(B,bell,M.bronze,r3b4Ell(2.2,1.7,2.6,8,6).translate(s*4.6,.9,0),bronzeC)
  // violet glow inside the mouth (a disc facing down) + glow sprite under the bell
  r3b4Put(B,bell,M.glow,new THREE.CircleGeometry(14,lo?16:28).rotateX(Math.PI/2).translate(0,-22,0),null)
  // death cracks (zig-zag glowing lines), hidden until the bell lands
  const cr=new THREE.Group();cr.visible=false;bell.add(cr);D.crack=cr
  for(let i=0;i<5;i++){const a=i/5*TAU+.3,pts=[];let y=-33.6,x=0
   for(let k=0;k<7;k++){pts.push([Math.sin(a+x)*17.2,y,Math.cos(a+x)*17.2]);y+=3.4+r3b4Hs(i,k,2)*2;x+=(r3b4Hs(k,i,5)-.5)*.16}
   r3b4Put(B,cr,M.glow,K.tube(pts.map(p=>{const r=r3b4ProfR(bp,p[1])+.3,h=Math.hypot(p[0],p[2])||1;return [p[0]/h*r,p[1],p[2]/h*r]}),.32,{sides:4,segs:12}),null)}
 }
 r3b4Flush(B,D,ink)
 // ---- cloth (verlet; the kit simulates in world space: lengths/widths are scaled by rig.scale) ----
 const body=rig.body,cols=[{obj:body,r:22*sc,a:[0,10,-1.5],b:[0,42,-1.5]},{obj:body,r:17*sc,a:[0,50,-1],b:[0,76,-1]}]
 const cloth=(o,cast)=>{
  const C=K.cloth(o)
  for(let i=0;i<C.cL.length;i++)C.cL[i]*=sc
  C.width*=sc;C.snap*=sc
  if(C.mesh){C.mesh.castShadow=!!cast&&hi;C.mesh.userData.noInk=true}
  D.cloths.push(C)
  return C
 }
 // the kasaya's long end, falling from the left shoulder down the back
 {const n=lo?2:3,rows=lo?4:6,len=44
  cloth({anchor:rig.chest,cols:n,rows,material:M.kas,colliders:cols,gravity:700,damp:.9,stiff:.08,iters:lo?2:3,wind:.35,
   rest:(c,r,out)=>{const u=c/(n-1),v=r/rows;out[0]=4+u*13;out[1]=26.5-v*len;out[2]=-14.4-v*5-u*1.5}},true)}
 if(!lo){
  // belt cord ends at the front-right knot
  for(const d of [-.6,.7])cloth({anchor:rig.chest,cols:1,rows:4,material:M.linen,width:1.1,taper:.6,gravity:620,damp:.88,wind:.6,side:[1,0,0],
   colliders:[cols[0]],rest:(c,r,out)=>{out[0]=-Math.sin(.55)*16+d;out[1]=-9.5-r*3.4;out[2]=Math.cos(.55)*16*.8+1.4}})
 }
 // ---- ground frost (wind-up decal) and rising frost flakes ----
 {
  const mat=new THREE.MeshBasicMaterial({map:r3b4FrostTex(),color:new THREE.Color('#e4dcff'),transparent:true,opacity:0,depthWrite:false,fog:false,toneMapped:false})
  const m=new THREE.Mesh(new THREE.PlaneGeometry(1,1),mat);m.rotation.x=-Math.PI/2;m.position.y=1.6;m.renderOrder=2;m.visible=false
  rig.fx.add(m);rig.mats.push(mat);D.frost=m;D.frostMat=mat
  const fm=r3Glow(r3b4Rim,.6),n=lo?4:8;D.flakes=[]
  for(let i=0;i<n;i++){const s=new THREE.Sprite(fm);s.renderOrder=3;s.visible=false;rig.fx.add(s);D.flakes.push(s)}
 }
 D.ready=true
}
// Ink shell (back faces pushed out along the normal attribute; dithered fade with the set). The kit's S.ink reads
// objectNormal, which MeshBasicMaterial only declares for skinned / env-mapped meshes, so rigid parts use this one.
function r3b4Ink(S,color,thick){
 const m=new THREE.MeshBasicMaterial({color:new THREE.Color(color),side:THREE.BackSide})
 m.onBeforeCompile=sh=>{
  sh.uniforms.r3rFade=S.u.fade
  sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n transformed+=normalize(normal)*'+thick.toFixed(2)+';')
  sh.fragmentShader=sh.fragmentShader.replace('void main() {','uniform float r3rFade;\nvoid main() {\n if(r3rFade<0.999){ float r3rN=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))); if(r3rN>=r3rFade) discard; }')
 }
 m.customProgramCacheKey=()=>'r3b4Ink'+thick
 return m
}
// Band along a path lying on a body around +Y: width across, thickness radially outward.
function r3b4BandOn(pts,w,th){
 const T=r3b4T(),n=pts.length,pos=[],idx=[],uv=[]
 for(let i=0;i<n;i++){
  const p=pts[i],q0=pts[Math.max(0,i-1)],q1=pts[Math.min(n-1,i+1)]
  T.v.set(q1[0]-q0[0],q1[1]-q0[1],q1[2]-q0[2]).normalize()
  T.n.set(p[0],0,p[2]);T.n.addScaledVector(T.v,-T.n.dot(T.v)).normalize()
  T.s.crossVectors(T.v,T.n).normalize()
  const h=w/2
  for(const [sa,na] of [[-h,0],[h,0],[h,th],[-h,th]]){pos.push(p[0]+T.s.x*sa+T.n.x*na,p[1]+T.s.y*sa+T.n.y*na,p[2]+T.s.z*sa+T.n.z*na);uv.push(sa>0?1:0,i/(n-1))}
 }
 for(let i=0;i<n-1;i++)for(let f=0;f<4;f++){const a=i*4+f,b=i*4+(f+1)%4,c=a+4,d=b+4;idx.push(a,c,b,b,c,d)}
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals()
 return g
}

// ---------- poses (calm, immense; moves rarely, every blow a ritual) ----------
function r3b4Pose(rig,T,t){
 const mv=rig.speed,k=rig.k,sd=rig.seed,E=r3bEase,X=r3bMix,step=Math.sin(t*3.6+sd)
 T[r3bBOB]=Math.sin(t*.8+sd)*.5-Math.abs(step)*1.8*mv
 T[r3bLEAN]=.03+.07*mv;T[r3bROLL]=step*.03*mv
 T[r3bHX]=.1+Math.sin(t*.45+sd)*.02;T[r3bTW]=step*.05*mv
 T[r3bARX]=-.02*mv;T[r3bARZ]=.42
 T[r3bALX]=-.3;T[r3bALZ]=.1
 T[r3bWA]=-1.57;T[r3bORB]=0;T[r3bGL]=0
 if(rig.mode===1){         // charge wind-up: lowers the spade like a ram, both hands on the shaft
  const q=E(k)
  T[r3bLEAN]=-.08*q;T[r3bBOB]=-4.5*q;T[r3bTW]=.3*q;T[r3bHX]=.1+.06*q
  T[r3bARX]=X(0,-.75,q);T[r3bARZ]=X(.42,.12,q);T[r3bWA]=X(-1.57,.1,q);T[r3bALX]=X(-.3,-1.0,q);T[r3bALZ]=X(.1,-.25,q);T[r3bGL]=.4*q
 }else if(rig.mode===2){   // heavy run-in: leaning 10 deg, spade levelled, the bell trailing
  T[r3bLEAN]=.17;T[r3bBOB]=-2.5+Math.abs(Math.sin(t*9))*-1.5;T[r3bTW]=-.12;T[r3bHX]=.06
  T[r3bARX]=-.95;T[r3bARZ]=.1;T[r3bWA]=.08;T[r3bALX]=-1.05;T[r3bALZ]=-.3;T[r3bGL]=.5
 }else if(rig.mode===3){   // cross wind-up: raises the spade high with both hands, the bell rises and glows
  const q=E(k)
  T[r3bARX]=X(0,-2.6,q);T[r3bALX]=X(-.3,-2.4,q);T[r3bARZ]=X(.42,-.02,q);T[r3bALZ]=X(.1,-.12,q)
  T[r3bWA]=X(-1.57,-1.95,q);T[r3bLEAN]=-.12*q;T[r3bBOB]=2.2*q;T[r3bHX]=.1-.28*q;T[r3bTW]=-.08*q;T[r3bGL]=q;T[r3bORB]=q
 }else if(rig.mode===4){   // release: drives the spade head into the ground; the bell rings
  const f=E(Math.min(1,k/.16)),q=1-k
  T[r3bARX]=X(-2.6,-.8,f);T[r3bALX]=X(-2.4,-.72,f);T[r3bARZ]=X(-.02,.05,f);T[r3bALZ]=-.1
  T[r3bWA]=X(-1.95,1.0,f);T[r3bLEAN]=.44*f*(1-.55*k);T[r3bBOB]=-6*f*(1-.5*k);T[r3bHX]=.18*f;T[r3bGL]=q;T[r3bORB]=1
  if(k>.02&&k<.1){T[r3bSQ]=1.08;T[r3bST]=.92}
 }
}

// ---------- per-frame (after r3bApply wrote the joints; zero allocation) ----------
function r3b4Update(rig,dt,t){
 const D=rig.b4;if(!D)return
 const P=rig.pose,mode=rig.mode,k=rig.k,dying=rig.dying>=0,E=r3bEase,X=r3bMix,H=rig.height,Tm=r3b4T()
 // elbows (eased like the pose channels)
 let eR=-.75,eL=-1.5,zL=.2
 if(mode===1){const q=E(k);eR=X(-.75,-.35,q);eL=X(-1.5,-.7,q);zL=X(.2,.45,q)}
 else if(mode===2){eR=-.2;eL=-.45;zL=.5}
 else if(mode===3){const q=E(k);eR=X(-.75,-.4,q);eL=X(-1.5,-.5,q);zL=X(.2,.35,q)}
 else if(mode===4){eR=-.25;eL=-.3;zL=.4}
 const a=dt>0?Math.min(1,dt*(mode===4?22:10)):1
 D.eR+=(eR-D.eR)*a;D.eL+=(eL-D.eL)*a;D.zL+=(zL-D.zL)*a
 const fR=D.foreR,fL=D.foreL
 fR.rotation.set(D.eR,0,0);fL.rotation.set(D.eL,0,D.zL)
 // spade: exact model-space pitch WA (0 forward, -1.57 upright), whatever the arm chain does
 fR.updateWorldMatrix(true,false);fR.getWorldQuaternion(Tm.q2);rig.model.getWorldQuaternion(Tm.q3)
 Tm.q.setFromAxisAngle(Tm.X,P[r3bWA]);Tm.q2.invert().multiply(Tm.q3).multiply(Tm.q);rig.weapon.quaternion.copy(Tm.q2)
 {const sl=mode===3?24*E(k):mode===4?24-10*k:0;D.slide+=(sl-D.slide)*(dt>0?Math.min(1,dt*12):1)
  Tm.v.set(0,0,D.slide).applyQuaternion(Tm.q2);rig.weapon.position.set(D.gx+Tm.v.x,D.gy+Tm.v.y,Tm.v.z)}
 // the big sleeves hang from the elbows toward the ground (slide down as the forearms rise)
 for(let s=0;s<2;s++){const F=s?fL:fR,Sl=s?D.slvL:D.slvR
  F.updateWorldMatrix(true,false);F.getWorldQuaternion(Tm.q)
  Tm.v.set(0,-1,0).applyQuaternion(Tm.q).normalize().multiplyScalar(.7);Tm.v.y-=1;Tm.v.normalize()
  Tm.q.invert();Tm.v.applyQuaternion(Tm.q)
  Sl.quaternion.setFromUnitVectors(Tm.dn,Tm.v)}
 // the counting beads: one bead clicks along every ~0.9 s at rest
 if(D.mala){D.click+=dt*(mode===0?1:0);const st=Math.floor(D.click/.9),f=Math.min(1,(D.click/.9-st)*5)
  D.mala.rotation.x=(st+E(f))*(6.2832/14)}
 // hit: no reaction, but the bell shudders (rising edge of the hit flash)
 if(rig.flashT>0&&!D.fl){D.fl=true;D.sh=.4}
 if(!(rig.flashT>0))D.fl=false
 if(D.sh>0)D.sh-=dt
 // ---- bell ----
 const gl=Math.max(0,P[r3bGL]),bell=D.bell
 {
  let ty=126+P[r3bBOB]*.5,tz=-29,rx=Math.sin(t*1.05+rig.seed)*.045+rig.speed*.16,rz=Math.sin(t*.8+rig.seed*1.3)*.04,s=1
  if(mode===3){const q=E(k);ty+=13*q;rz+=Math.sin(t*9)*.02*q}
  if(mode===2){tz-=7;rx+=.25}
  if(mode===4){const f=Math.sin(Math.min(1,k/.35)*Math.PI);s=1+.15*f;rz+=Math.sin(t*38)*.07*(1-k);ty+=13*(1-E(Math.min(1,k/.6)))}
  if(D.sh>0)rz+=Math.sin(t*64)*.08*(D.sh/.4)
  const ea=dt>0?Math.min(1,dt*(mode===4?16:5)):1
  D.bellY+=(ty-D.bellY)*ea;D.bellZ+=(tz-D.bellZ)*ea
  if(D.bellY===0)D.bellY=ty
  D.bellRX+=(rx-D.bellRX)*Math.min(1,ea*1.5);D.bellRZ=rz
  let by=D.bellY,bz=D.bellZ,bs=s
  if(dying){
   // the bell falls over the seated abbot, grows to cover him, lands, cracks
   const dk=Math.min(1,rig.dying/rig.dieLen),fall=Math.min(1,dk/.42),ff=fall*fall
   bs=1+1.35*E(Math.min(1,dk/.36))
   by=X(D.bellY,34*bs-1+(dk>.42&&dk<.5?Math.sin((dk-.42)/.08*Math.PI)*3:0),ff);bz=X(D.bellZ,0,E(fall))
   D.bellRX*=.9;D.bellRZ=dk>.42?Math.sin(t*50)*.03*Math.max(0,1-(dk-.42)*6):D.bellRZ*(1-fall)
   D.crack.visible=dk>.5
   rig.weapon.visible=dk<.4
  }
  bell.position.set(0,by,bz);bell.rotation.set(D.bellRX,0,D.bellRZ);bell.scale.setScalar(bs)
 }
 // ---- death: settles into a seated lotus posture (upright), hands in the lap; the robe pools ----
 if(dying){
  const dk=Math.min(1,rig.dying/rig.dieLen),fall=E(Math.min(1,dk/.4))
  rig.body.rotation.x=X(rig.body.rotation.x,.06,fall);rig.body.rotation.z*=1-fall
  rig.head.rotation.x=X(rig.head.rotation.x,.32,fall)
  rig.armR.rotation.x=X(rig.armR.rotation.x,-.35,fall);rig.armL.rotation.x=X(rig.armL.rotation.x,-.35,fall)
  fR.rotation.set(X(D.eR,-1.25,fall),0,X(0,-.35,fall));fL.rotation.set(X(D.eL,-1.25,fall),0,X(D.zL,.35,fall))
  const bob=P[r3bBOB],sy=Math.max(.42,(52+bob)/52),wide=1+.4*(1-sy)
  rig.skirt.position.y=-bob*.15;rig.skirt.scale.set(wide,sy,wide)
 }
 // ---- ground frost under him on the wind-up, a burst on the release ----
 {
  const fr=D.frost,m=D.frostMat
  let op=0,sz=0
  if(mode===3){const q=E(k);op=.55*q;sz=H*(.7+.9*q)}
  else if(mode===4){op=.6*(1-k);sz=H*(1.6+.7*E(k))}
  fr.visible=op>.01&&!dying
  if(fr.visible){fr.scale.set(sz,sz,1);fr.rotation.z=rig.seed;m.opacity=op*D.fadeA}
 }
 // ---- frost flakes: drift up round the bell when it glows, and off the body when he dies ----
 {
  const fl=D.flakes,n=fl.length,on=gl>.05||dying,dk=dying?Math.min(1,rig.dying/rig.dieLen):0,sc=rig.scale
  for(let i=0;i<n;i++){const s=fl[i];s.visible=on
   if(!on)continue
   const ph=(t*(.35+(i%3)*.08)+i/n+rig.seed)%1,ang=i*2.4+rig.seed+ph*2.5,rr=H*(dying?.3+ph*.25:.2+.06*Math.sin(t+i))
   const cy=dying?H*(.1+ph*1.1):(D.bellY-16)*sc+ph*H*.35
   const yaw=rig.model.rotation.y,bx=dying?0:Math.sin(yaw)*D.bellZ*sc,bz=dying?0:Math.cos(yaw)*D.bellZ*sc
   s.position.set(bx+Math.cos(ang)*rr,cy,bz+Math.sin(ang)*rr)
   s.scale.setScalar(H*.05*Math.sin(ph*3.1416)*(dying?1.2*(1-dk*.5):.4+gl))}
 }
 for(let i=0;i<D.cloths.length;i++)D.cloths[i].update(dt)
}
// Hit flash (rising edge from r3bosses: 70 ms) = a pale-violet mix <= .32, frost tint while slowed; rim, crystal,
// spade edges and the bell's mouth swell with the telegraph glow.
function r3b4Fx(rig,f,chill,glow){
 const D=rig.b4;if(!D)return
 const S=D.S,M=D.M
 if(f>0)S.flash(f*.32,'#e6dcff');else if(chill>0)S.flash(.14,'#a8d8ff');else S.flash(0)
 if(Math.abs(glow-D.glow)>.004||glow===0&&D.glow!==0){
  D.glow=glow
  const c=r3b4T().c.set(r3b4Rim).lerp(D.rimHot,glow*.7);S.rim(c,.5+glow*.6)
  M.gem.emissiveIntensity=.5+glow*1.1;M.glow.emissiveIntensity=.7+glow*.9;M.bellIn.emissiveIntensity=.35+glow*1.6
 }
}
function r3b4Fade(rig,a){const D=rig.b4;if(!D)return;D.fadeA=a;D.S.fade(a)}
function r3b4Dispose(rig){
 const D=rig.b4;if(!D)return
 for(const C of D.cloths)C.dispose()
 D.cloths.length=0
 D.S.dispose();if(D.ink)D.ink.dispose()
 rig.b4=null
}
const r3b4Art={build:r3b4Build,pose:r3b4Pose,update:r3b4Update,fx:r3b4Fx,fade:r3b4Fade,dispose:r3b4Dispose}
if(r3b4On&&typeof r3Art==='object'&&window.THREE)r3Art.bosses.boss4=r3b4Art
