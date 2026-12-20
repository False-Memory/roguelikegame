// r3boss0.js — Summit Master Qing, "the White Pine General" (stage 0 boss), high-detail model. Prefix r3b0.
// Registers r3Art.bosses.qing = {build, pose, update, fx, fade, dispose} per the BOSS ART CONTRACT in r3bosses.js:
// the rig joints (body > chest > head / armR > weapon / armL), pose channels, flash/stun/charge/death logic stay in
// r3bosses.js. Model units = rig units (100 tall, feet y 0, +Z forward, armR = sword arm at +X).
// Design (CHARACTERS.md 2.0): scholar's robe over a general's armour, robe slipped off the right (sword) shoulder:
// shanwen cuirass + jade mirror, lacquered crane-wing pauldron, fish-scale mail, jade bracer; black-green belt with
// white-jade plaques; dip-dyed hem with ink pine embroidery; floor-length white mantle (2 cloth panels) with dark pine
// border and crane roundels; gaunt old face with nearly closed glowing eyes, long drooping brows, white hair swept
// into a lacquered guan crown-cap with a jade crosspin and two ribbons; three-strand beard; slim jian held in a
// reverse grip along the forearm; a fan of 5 jade spirit swords behind the shoulders that aim on the volley wind-up.
// Canvases (hem embroidery, mantle, face, shanwen) are cached for the session like the kit's own textures.

const r3b0On=true   // gate: set false to fall back to the built-in toon Qing
const r3b0Tex={}
let r3b0Tmp=null
function r3b0T(){
 if(!r3b0Tmp)r3b0Tmp={q:new THREE.Quaternion(),dn:new THREE.Vector3(0,-1,0),c:new THREE.Color(),o:new THREE.Object3D(),v:new THREE.Vector3(),n:new THREE.Vector3(),s:new THREE.Vector3(),
  a:new THREE.Vector3(),b:new THREE.Vector3()}
 return r3b0Tmp
}
// ---------- geometry helpers (build time only) ----------
// Vertex colours: hex, or fn(x,y,z,outColor) evaluated in the geometry's current (local) space.
function r3b0Paint(g,col){
 const p=g.attributes.position,n=p.count,a=new Float32Array(n*3),c=r3b0T().c
 if(typeof col==='string')c.set(col)
 for(let i=0;i<n;i++){
  if(typeof col==='function')col(p.getX(i),p.getY(i),p.getZ(i),c)
  a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b
 }
 g.setAttribute('color',new THREE.BufferAttribute(a,3))
 return g
}
// A part list per (anchor, material): merged into one mesh at the end (few draw calls, one per material per joint).
function r3b0Put(B,an,mat,g,col,ink){
 if(col!=null)r3b0Paint(g,col)
 const k=an.uuid+'|'+mat.uuid
 let e=B.get(k);if(!e){e={an,mat,list:[],ink:false};B.set(k,e)}
 e.list.push(g);if(ink)e.ink=true
 return g
}
function r3b0Flush(B,D,ink){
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
const r3b0Ell=(rx,ry,rz,w=10,h=8)=>new THREE.SphereGeometry(1,w,h).scale(rx,ry,rz)
const r3b0Cyl=(rt,rb,h,s=10,open=false)=>new THREE.CylinderGeometry(rt,rb,h,s,1,open)
// Ring shell around +Y. prof [[r,y]...] bottom -> top; a0/a1 = angle range (number or fn(y)); 0 = +Z front, PI/2 = +X.
function r3b0Shell(prof,seg,a0,a1,sx=1,sz=1,inward=false){
 const rows=prof.length,pos=[],uv=[],idx=[]
 for(let j=0;j<rows;j++){
  const r=prof[j][0],y=prof[j][1],A0=typeof a0==='function'?a0(y):a0,A1=typeof a1==='function'?a1(y):a1
  for(let i=0;i<=seg;i++){const u=i/seg,a=A0+(A1-A0)*u;pos.push(Math.sin(a)*r*sx,y,Math.cos(a)*r*sz);uv.push(u,j/(rows-1))}
 }
 for(let j=0;j<rows-1;j++)for(let i=0;i<seg;i++){const a=j*(seg+1)+i,b=a+seg+1;inward?idx.push(a,b,a+1,b,b+1,a+1):idx.push(a,a+1,b,b,a+1,b+1)}
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals()
 const full=typeof a0==='number'&&typeof a1==='number'&&Math.abs(a1-a0)>6.28
 if(full){const nr=g.attributes.normal,T=r3b0T()
  for(let j=0;j<rows;j++){const a=j*(seg+1),b=a+seg;T.a.fromBufferAttribute(nr,a).add(T.b.fromBufferAttribute(nr,b)).normalize();nr.setXYZ(a,T.a.x,T.a.y,T.a.z);nr.setXYZ(b,T.a.x,T.a.y,T.a.z)}}
 return g
}
// Band along a path: width across (tangent x outward), thickness along `out` (fn(p,outVec) or radial from the Y axis).
function r3b0Band(pts,w,th,out){
 const T=r3b0T(),n=pts.length,pos=[],idx=[],uv=[]
 for(let i=0;i<n;i++){
  const p=pts[i],q0=pts[Math.max(0,i-1)],q1=pts[Math.min(n-1,i+1)]
  T.v.set(q1[0]-q0[0],q1[1]-q0[1],q1[2]-q0[2]).normalize()
  if(out)out(p,T.n);else T.n.set(p[0],0,p[2])
  T.n.addScaledVector(T.v,-T.n.dot(T.v)).normalize()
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
// Jian blade along +Z from z=0: diamond section (edges on X, ridges on Y), crisp facets, point over the last `tip`.
function r3b0Blade(len,w,th,tip,ridgeCol,edgeCol){
 const N=8,pos=[],col=[],T=r3b0T(),cR=T.c.set(ridgeCol).toArray([]),cE=new THREE.Color(edgeCol).toArray([])
 const ring=z=>{const f=z/len,tp=Math.max(0,(z-(len-tip))/tip),k=(1-.12*f)*(1-tp)
  return [w*.5*Math.max(0,k),th*.5*Math.max(.05,1-tp)]}
 for(let i=0;i<N;i++){
  const z0=len*i/N,z1=len*(i+1)/N,[w0,t0]=ring(z0),[w1,t1]=ring(z1)
  for(const [sx,sy] of [[1,1],[-1,1],[-1,-1],[1,-1]]){
   // facet between edge (sx*w,0) and ridge (0,sy*t)
   const A=[sx*w0,0,z0],B=[0,sy*t0,z0],C=[sx*w1,0,z1],Dd=[0,sy*t1,z1]
   const tri=sx*sy>0?[A,B,C,B,Dd,C]:[A,C,B,B,C,Dd]
   for(const v of tri){pos.push(v[0],v[1],v[2]);const c=v[0]===0?cR:cE;col.push(c[0],c[1],c[2])}
  }
 }
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3))
 g.computeVertexNormals()
 return g
}
// ---------- cached canvases ----------
function r3b0Canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
function r3b0TexOf(cv,srgb,rep){const t=r3Art.kit.canvasTex(cv,srgb);if(rep)t.repeat.set(rep[0],rep[1]);return t}
// A pine branch in ink wash: a crooked bough with side twigs, each ending in a fan of dark needles.
function r3b0Pine(g,x,y,len,ang,sc,rnd){
 g.save();g.translate(x,y);g.rotate(ang)
 g.strokeStyle='#3a3a30';g.lineCap='round';g.lineJoin='round'
 let px=0,py=0
 const tips=[]
 g.lineWidth=3.2*sc;g.beginPath();g.moveTo(0,0)
 for(let i=1;i<=6;i++){px+=len/6;py+=(rnd()-.5)*len*.12;g.lineTo(px,py);if(i>1)tips.push([px,py,i%2?1:-1])}
 g.stroke()
 for(const [tx,ty,s] of tips){
  const ex=tx+len*.12,ey=ty+s*len*(.12+rnd()*.08)
  g.lineWidth=1.6*sc;g.beginPath();g.moveTo(tx-len*.05,ty);g.quadraticCurveTo(tx+len*.03,ty+s*len*.03,ex,ey);g.stroke()
  r3b0Needles(g,ex,ey,11*sc,Math.atan2(ey-ty,ex-tx),rnd)
 }
 r3b0Needles(g,px,py,12*sc,0,rnd)
 g.restore()
}
function r3b0Needles(g,x,y,r,a,rnd){
 g.strokeStyle='#2a4a38';g.lineWidth=Math.max(1,r*.09)
 for(let i=0;i<11;i++){const b=a-1.05+i*.21+(rnd()-.5)*.08,l=r*(.75+rnd()*.35)
  g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(b)*l,y+Math.sin(b)*l);g.stroke()}
}
// Outer robe skirt: bone white dipped to misty green in the lower third, pine boughs climbing from the hem (thick on
// the left side), dark pine edge bands on the front opening and a dark hem line. u = around (front gap at u 0/1).
function r3b0HemTex(){
 if(r3b0Tex.hem)return r3b0Tex.hem
 const W=1024,H=512,cv=r3b0Canvas(W,H),g=cv.getContext('2d'),rnd=r3Art.kit.rng(7)
 const gr=g.createLinearGradient(0,0,0,H)
 gr.addColorStop(0,'#eef2ea');gr.addColorStop(.5,'#e9efe6');gr.addColorStop(.7,'#d3e0d2');gr.addColorStop(.9,'#9fc2a8');gr.addColorStop(1,'#8fb89a')
 g.fillStyle=gr;g.fillRect(0,0,W,H)
 // faint ink wash cloud behind the boughs
 for(let i=0;i<14;i++){const x=rnd()*W,y=H*(.72+rnd()*.25),r=40+rnd()*70,rg=g.createRadialGradient(x,y,0,x,y,r)
  rg.addColorStop(0,'rgba(70,104,84,.22)');rg.addColorStop(1,'rgba(70,104,84,0)');g.fillStyle=rg;g.fillRect(x-r,y-r,2*r,2*r)}
 const boughs=[[.80,1.0,170,-1.25],[.72,.98,120,-1.7],[.88,.99,110,-1.0],[.30,1.0,120,-1.45],[.52,.99,95,-1.9],[.12,.99,80,-1.2],[.64,.99,70,-1.4]]
 for(const [u,v,l,a] of boughs)r3b0Pine(g,u*W,v*H,l,a,1,rnd)
 g.fillStyle='#1f3a2c';g.fillRect(0,H-9,W,9)
 g.fillStyle='#2a4a38';g.fillRect(0,H-15,W,3)
 g.fillStyle='#1f3a2c';g.fillRect(0,0,16,H);g.fillRect(W-16,0,16,H)
 return r3b0Tex.hem=r3b0TexOf(cv,true)
}
// Mantle panel: white with a dark pine border on both long edges and the hem, sparse gold-green crane roundels.
function r3b0MantleTex(){
 if(r3b0Tex.mantle)return r3b0Tex.mantle
 const W=256,H=1024,cv=r3b0Canvas(W,H),g=cv.getContext('2d')
 g.fillStyle='#f2f5ee';g.fillRect(0,0,W,H)
 const gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,'rgba(180,200,186,0)');gr.addColorStop(1,'rgba(150,180,160,.35)')
 g.fillStyle=gr;g.fillRect(0,0,W,H)
 g.fillStyle='#1f3a2c';g.fillRect(0,0,30,H);g.fillRect(W-30,0,30,H);g.fillRect(0,H-40,W,40)
 g.fillStyle='#b8c48a';g.fillRect(30,0,4,H-40);g.fillRect(W-34,0,4,H-40);g.fillRect(30,H-44,W-60,4)
 const crane=(cx,cy)=>{
  g.save();g.translate(cx,cy);g.scale(1,.78)
  g.strokeStyle='#a9b87a';g.lineWidth=4;g.beginPath();g.arc(0,0,72,0,6.283);g.stroke()
  g.lineWidth=2;g.beginPath();g.arc(0,0,64,0,6.283);g.stroke()
  g.fillStyle='#b8c48a';g.strokeStyle='#b8c48a';g.lineCap='round'
  g.beginPath();g.ellipse(0,8,18,9,-.3,0,6.283);g.fill()                                    // body
  g.lineWidth=4;g.beginPath();g.moveTo(14,2);g.quadraticCurveTo(34,-30,18,-44);g.stroke()      // neck
  g.beginPath();g.arc(18,-46,5,0,6.283);g.fill();g.beginPath();g.moveTo(22,-46);g.lineTo(40,-40);g.stroke() // head + bill
  for(const s of [1,-1]){g.beginPath();g.moveTo(-4,4);g.quadraticCurveTo(-30,-40*s+8,-58,-22*s+10);g.quadraticCurveTo(-30,-14*s+8,-4,10);g.fill()} // wings
  g.lineWidth=2;g.beginPath();g.moveTo(-8,14);g.lineTo(-30,44);g.moveTo(-2,15);g.lineTo(-20,48);g.stroke() // legs
  g.restore()
 }
 crane(W/2,H*.3);crane(W/2,H*.64)
 return r3b0Tex.mantle=r3b0TexOf(cv,true)
}
// Shanwen ("mountain pattern") armour: interlocking Y-stars on a hex lattice -> albedo + normal map.
function r3b0ShanTex(){
 if(r3b0Tex.shan)return r3b0Tex.shan
 const N=256,cv=r3b0Canvas(N,N),g=cv.getContext('2d',{willReadFrequently:true}),K=r3Art.kit // CPU canvas: read back below (cold start)
 g.fillStyle='#000';g.fillRect(0,0,N,N);g.filter='blur(1.5px)'
 g.strokeStyle='#fff';g.lineCap='round';g.lineWidth=N*.045
 const cols=4,rows=4,dx=N/cols,dy=N/rows,L=dx*.45
 for(let r=-1;r<=rows;r++)for(let c=-1;c<=cols;c++){
  const x=(c+(r&1?.5:0))*dx,y=r*dy
  for(const a of [Math.PI/2,Math.PI/2+2.0944,Math.PI/2+4.1888]){g.beginPath();g.moveTo(x,y);g.lineTo(x+Math.cos(a)*L,y+Math.sin(a)*L);g.stroke()}
 }
 const d=g.getImageData(0,0,N,N).data,h=new Float32Array(N*N)
 for(let i=0;i<N*N;i++)h[i]=d[i*4]/255
 const nrm=K.canvasTex(K.normalFromHeight(h,N,4),false)
 const ac=r3b0Canvas(N,N),ag=ac.getContext('2d'),img=ag.createImageData(N,N)
 for(let i=0;i<N*N;i++){const k=h[i];img.data[i*4]=120+k*90;img.data[i*4+1]=126+k*88;img.data[i*4+2]=116+k*84;img.data[i*4+3]=255}
 ag.putImageData(img,0,0)
 const map=K.canvasTex(ac,true)
 map.repeat.set(7,3);nrm.repeat.set(7,3)
 return r3b0Tex.shan={map,normalMap:nrm}
}
// The kit's painted face, then: heavy lids (eyes nearly closed), a glowing slit, hollow cheeks, age lines.
function r3b0FaceTex(jaw){
 if(r3b0Tex.face)return r3b0Tex.face
 const K=r3Art.kit
 const F=K.faceTex({skin:'#d8c0a0',shade:'#9c7f62',blush:'#c99a82',iris:'#9be37a',brow:'#e4e8e0',lid:'#3a2c24',lip:'#9a7262',lip2:'#a88270',
  stubble:.6,stubbleColor:'#d9ded6',jaw})
 const src=F.map.image,W=src.width,H=src.height,cv=r3b0Canvas(W,H),g=cv.getContext('2d')
 g.drawImage(src,0,0)
 const toPx=(x,fy)=>{const js=fy<.52?jaw+(1-jaw)*Math.pow(fy/.52,1.3):1,x0=Math.max(-.49,Math.min(.49,x/(js*.96))),y0=fy-.5
  const rr=Math.sqrt(Math.max(1e-4,.25-y0*y0)),z0=Math.sqrt(Math.max(1e-4,rr*rr-Math.min(rr*rr,x0*x0)))
  return [(.5+Math.atan2(x0,z0)/(Math.PI*2))*W,(1-fy)*H]}
 const path=pts=>{g.beginPath();pts.forEach((q,i)=>{const p=toPx(q[0],q[1]);i?g.lineTo(p[0],p[1]):g.moveTo(p[0],p[1])})}
 const ex=.165,ey=.545,ew=.13,lw=Math.max(1.5,H*.01)
 const ec=r3b0Canvas(W,H),eg=ec.getContext('2d');eg.fillStyle='#000';eg.fillRect(0,0,W,H)
 for(const s of [-1,1]){
  const cx=s*ex
  // upper lid: skin falls over the eye down to a slit just above centre
  const lid=[];for(let i=0;i<=12;i++){const a=i/12*Math.PI;lid.push([cx-s*Math.cos(a)*ew*1.05,ey+Math.sin(a)*.05])}
  for(let i=12;i>=0;i--){const a=i/12*Math.PI;lid.push([cx-s*Math.cos(a)*ew*1.02,ey-.004+Math.sin(a)*.004])}
  path(lid);g.closePath();g.fillStyle='#c8ad8c';g.fill()
  // lash line of the lowered lid, a crease above it, a bag below
  const lash=[];for(let i=0;i<=10;i++){const a=i/10*Math.PI;lash.push([cx-s*Math.cos(a)*ew,ey-.004+Math.sin(a)*.004])}
  path(lash);g.strokeStyle='#2a1e18';g.lineWidth=lw;g.stroke()
  const cr=[];for(let i=0;i<=10;i++){const a=i/10*Math.PI;cr.push([cx-s*Math.cos(a)*ew*.9,ey+.03+Math.sin(a)*.012])}
  path(cr);g.strokeStyle='rgba(110,80,60,.55)';g.lineWidth=lw*.6;g.stroke()
  const bag=[];for(let i=0;i<=8;i++){const a=i/8*Math.PI;bag.push([cx-s*Math.cos(a)*ew*.8,ey-.032-Math.sin(a)*.01])}
  path(bag);g.strokeStyle='rgba(120,88,64,.45)';g.stroke()
  // crow's feet
  for(let k=-1;k<=1;k++){path([[cx+s*ew*1.05,ey+k*.012],[cx+s*ew*1.45,ey+k*.03-.004]]);g.stroke()}
  // nasolabial fold and hollow cheek
  path([[s*.06,.39],[s*.12,.32],[s*.15,.25],[s*.15,.2]]);g.strokeStyle='rgba(110,78,56,.55)';g.lineWidth=lw*.8;g.stroke()
  const p=toPx(s*.27,.33),R=W*.045,rg=g.createRadialGradient(p[0],p[1],0,p[0],p[1],R)
  rg.addColorStop(0,'rgba(120,86,60,.35)');rg.addColorStop(1,'rgba(120,86,60,0)');g.fillStyle=rg;g.fillRect(p[0]-R,p[1]-R,2*R,2*R)
  // the slit glows
  const q=toPx(cx,ey-.002);eg.fillStyle='#fff';eg.beginPath();eg.ellipse(q[0],q[1],W*.016,H*.006,0,0,6.283);eg.fill()
 }
 // forehead lines
 g.strokeStyle='rgba(120,88,64,.4)';g.lineWidth=lw*.6
 for(const fy of [.71,.745,.78]){path([[-.2,fy],[-.07,fy+.006],[.07,fy+.006],[.2,fy]]);g.stroke()}
 const map=K.canvasTex(cv,true);map.wrapS=map.wrapT=THREE.ClampToEdgeWrapping
 const em=K.canvasTex(ec,true);em.wrapS=em.wrapT=THREE.ClampToEdgeWrapping
 return r3b0Tex.face={map,emissiveMap:em}
}

// Back-face ink shell (the kit's S.ink reads objectNormal, which MeshBasicMaterial lacks unless skinned); fades with S.
function r3b0Ink(S,color,thick){
 const m=new THREE.MeshBasicMaterial({color:new THREE.Color(color),side:THREE.BackSide})
 m.onBeforeCompile=sh=>{
  sh.uniforms.r3rFade=S.u.fade
  sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n transformed+=normalize(normal)*'+thick.toFixed(2)+';')
  sh.fragmentShader=sh.fragmentShader.replace('void main() {','uniform float r3rFade;\nvoid main() {\n if(r3rFade<0.999){ float r3rN=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))); if(r3rN>=r3rFade) discard; }')
 }
 m.customProgramCacheKey=()=>'r3b0Ink'+thick
 return m
}
// ---------- build ----------
function r3b0Build(rig){
 const K=r3Art.kit
 if(!K)throw new Error('r3kit missing')
 const q=(typeof r3Gfx==='object'&&r3Gfx.quality)||'high',lo=q==='low',hi=q==='high'
 const sc=rig.scale,jade='#9be37a'
 rig.kind='qing'
 rig.em=[0,0,0];rig.glowK=.45;rig.flashK=.08;rig.pulseK=.07;rig.hover=0
 const S=K.set({rim:'#d8ffc4',lod:'run',rimStrength:.55,rimPower:2.8})
 const D={S,rimHot:new THREE.Color('#7fdc5a'),meshes:[],cloths:[],eR:-.32,eL:-.3,zL:1.3,wz:.12,fadeA:1,ht:0,hs:1,fl:false,glow:0}
 rig.b0=D
 const M={
  silk:S.mat('silk',{color:'#ffffff',vc:true,side:'double',normal:.6}),
  hem:S.mat('silk',{color:'#ffffff',map:r3b0HemTex(),normal:.6}),
  lac:S.mat('lacquer',{color:'#ffffff',vc:true,rough:.34,env:.55,side:'double'}),
  metal:S.mat('metal',{color:'#ffffff',vc:true,finish:'engraved',rough:.42,env:.6}),
  steel:S.mat('metal',{color:'#ffffff',vc:true,finish:'polished',rough:.3,env:.75}),
  leather:S.mat('leather',{color:'#ffffff',vc:true}),
  gem:S.mat('gem',{color:'#ffffff',vc:true,emissive:jade,glow:.32,rough:.22,env:.6}),
  glow:S.mat('glow',{color:jade,emissive:jade,glow:1}),
  hair:S.mat('hair',{color:'#e6eae2',rough:.6}),
  hairC:S.mat('hair',{color:'#eef0ea',cards:true,rough:.6}),
  mantle:S.mat('silk',{color:'#ffffff',map:r3b0MantleTex(),side:'double',normal:.5}),
  ribbon:S.mat('silk',{color:'#eef2ea',side:'double'})
 }
 {const sh=r3b0ShanTex();M.cuir=S.mat('metal',{color:'#ffffff',map:sh.map,normalMap:sh.normalMap,rough:.45,metal:.72,env:.6,normal:1.2})}
 const F=r3b0FaceTex(.66)
 M.skin=S.mat('skin',{color:'#ffffff',map:F.map,emissiveMap:F.emissiveMap,emissive:jade,glow:.9})
 D.M=M
 const ink=lo?null:r3b0Ink(S,'#0c1418',.6)
 D.ink=ink
 const B=new Map()
 // ---- joints ----
 rig.skirt=new THREE.Group();rig.body.add(rig.skirt)
 rig.chest.position.set(0,56,0)
 rig.head.position.set(0,27.4,.7);rig.head.scale.setScalar(1)
 rig.armR.position.set(12.2,24.2,-.3);rig.armL.position.set(-12.2,24.2,-.3)
 const foreR=new THREE.Group();foreR.position.set(0,-16.5,0);rig.armR.add(foreR);rig.foreR=foreR
 const foreL=new THREE.Group();foreL.position.set(0,-16.5,0);rig.armL.add(foreL);D.foreL=foreL
 const slvL=new THREE.Group();foreL.add(slvL);D.slvL=slvL
 foreR.add(rig.weapon);rig.weapon.position.set(0,-17.1,-.6)
 const white='#e9efe6',bone='#f2f5ee',pine='#1f3a2c',pineD='#16241c',celadon='#cfdccb',lining='#a8d8b0',steelC='#c4c9bd'
 // ---- skirt (counter-leans): outer robe with a front opening over the celadon inner robe; shoe tips ----
 {
  const g=K.skirt({rTop:8.7,rBot:19.5,h:54.5,segs:lo?28:44,rows:lo?7:12,folds:11,depth:1.15,bell:1.5,open:.55,sz:.84})
  r3b0Put(B,rig.skirt,M.hem,g.translate(0,56,0),null,true)
  const gi=K.skirt({rTop:8.2,rBot:17.6,h:54,segs:lo?16:24,rows:5,folds:6,depth:.5,bell:1.4,sz:.8})
  r3b0Put(B,rig.skirt,M.silk,gi.translate(0,56,0),(x,y,z,c)=>c.set(y<2.6?pine:y<9?'#a9bfae':celadon))
  for(const s of [1,-1]){
   r3b0Put(B,rig.skirt,M.leather,r3b0Ell(2.3,1.6,3.6,10,6).translate(s*3.6,.9,13.2),'#161a18')
   r3b0Put(B,rig.skirt,M.leather,r3b0Ell(1.2,1.1,1.6,8,5).rotateX(-.5).translate(s*3.6,1.6,16.6),'#2a3a30')
  }
 }
 // ---- chest: robe over the left side, shanwen cuirass on the right, belt, tied sleeve, mantle yoke ----
 {
  const C=rig.chest
  const prof=[[8.6,-3],[8.9,2],[10.1,8],[11.5,14],[12.0,18],[11.4,21.5],[9.2,24.3],[5.4,26.6],[3.5,27.6]]
  r3b0Put(B,C,M.cuir,r3b0Shell(prof,lo?16:28,0,6.2832,1,.74),null,true)
  r3b0Put(B,C,M.metal,r3b0Shell([[8.4,-3.4],[8.95,-2.6],[8.95,-1.2]],24,0,6.2832,1,.75),'#8f948a')
  // robe: from the back-right round the left to a crossing edge that runs from the left of the neck to the right hip
  const a1=y=>6.2832+.6-1.05*Math.max(0,Math.min(1,(y+3)/30))
  const rp=prof.map(p=>[p[0]+.55,p[1]])
  r3b0Put(B,C,M.silk,r3b0Shell(rp,lo?14:24,Math.PI*.8,a1,1,.76),(x,y,z,c)=>c.set(white),true)
  // collar band along the robe edge (dark pine) + the inner robe's crossed celadon collar
  const edge=[];for(let i=0;i<=9;i++){const y=-3+i*(30.6/9)
   let rr=rp[rp.length-1][0];for(let j=0;j<rp.length-1;j++)if(y>=rp[j][1]&&y<=rp[j+1][1]){const f=(y-rp[j][1])/(rp[j+1][1]-rp[j][1]);rr=rp[j][0]+(rp[j+1][0]-rp[j][0])*f}
   const a=a1(y);edge.push([Math.sin(a)*(rr+.2),y,Math.cos(a)*(rr+.2)*.76])}
  r3b0Put(B,C,M.silk,r3b0Band(edge,2.6,.55),pine)
  for(const s of [1,-1]){
   const pts=[[0,27.4,-4.4],[s*3.9,27,-.5],[s*2.6,24.5,4.9],[-s*.8,20.5,7.4]]
   r3b0Put(B,C,M.silk,r3b0Band(pts,2.0,.5,(p,o)=>o.set(p[0]*.6,.4,p[2]+1.5)),pine)
  }
  r3b0Put(B,C,M.silk,r3b0Shell([[12.3,19.5],[9.9,24],[5.0,27]],10,-.45,.45,1,.76),celadon)
  // mirror plate at the heart: steel rim, jade disc, raised boss
  {const a=.38,y=14.2,r=11.7,px=Math.sin(a)*r,pz=Math.cos(a)*r*.74+.3
   r3b0Put(B,C,M.metal,new THREE.TorusGeometry(4.5,.5,6,24).rotateY(a*.8).translate(px,y,pz),'#b9bca8')
   r3b0Put(B,C,M.gem,r3b0Cyl(4.2,4.2,.6,24).rotateX(Math.PI/2).rotateY(a*.8).translate(px,y,pz-.1),jade)
   r3b0Put(B,C,M.gem,r3b0Ell(1.3,1.3,.7,10,6).rotateY(a*.8).translate(px+Math.sin(a)*.3,y,pz+.35),'#d4ffc0')
   for(let i=0;i<8;i++){const b=i/8*6.283;r3b0Put(B,C,M.metal,r3b0Ell(.42,.42,.3,6,4).translate(Math.cos(b)*3.3,Math.sin(b)*3.3,0).rotateY(a*.8).translate(px,y,pz+.35),'#d8dccf')}}
  // belt: black-green leather, 7 white-jade plaques, bronze buckle
  r3b0Put(B,C,M.leather,r3b0Shell([[9.1,-4.7],[9.55,-4.3],[9.65,1.3],[9.2,1.8]],lo?16:28,0,6.2832,1,.77),pineD,true)
  for(let i=0;i<7;i++){const a=(i-3)*.42+(i>=3?.18:-.18)*(i===3?0:1),r=9.85
   if(i===3)continue
   r3b0Put(B,C,M.gem,new THREE.BoxGeometry(2.6,2.8,.55).rotateY(a).translate(Math.sin(a)*r,-1.5,Math.cos(a)*r*.77+.15),'#e4eee0')}
  r3b0Put(B,C,M.metal,new THREE.BoxGeometry(3.6,3.6,.9).translate(0,-1.5,7.75),'#9a6a34')
  r3b0Put(B,C,M.gem,r3b0Ell(1.1,1.1,.6,8,6).translate(0,-1.5,8.3),jade)
  // pendant: cord, jade bi disc and a folded scroll at the left hip
  r3b0Put(B,C,M.silk,r3b0Band([[-4.6,-4.4,7.4],[-4.9,-9,7.6],[-5.1,-13,7.5]],.7,.4,(p,o)=>o.set(0,0,1)),'#eef0e6')
  r3b0Put(B,C,M.gem,new THREE.TorusGeometry(1.8,.75,6,18).scale(1,1,.35).translate(-5.1,-15.4,7.6),'#bfe8b0')
  r3b0Put(B,C,M.silk,r3b0Cyl(1.0,1.0,7,10).rotateZ(1.2).translate(-9.3,-4.8,3.4),'#d9d2bc')
  for(const s of [1,-1])r3b0Put(B,C,M.metal,r3b0Cyl(1.15,1.15,.7,10).translate(0,s*3.5,0).rotateZ(1.2).translate(-9.3,-4.8,3.4),'#2a2420')
  // the slipped-off right sleeve, rolled round the waist and knotted at the right hip, its cuff hanging
  {const pts=[];for(let i=0;i<=8;i++){const a=.15+i*.27;pts.push([Math.sin(a)*10.4,1.9+Math.sin(i*.9)*.3,Math.cos(a)*10.4*.8])}
   r3b0Put(B,C,M.silk,K.tube(pts,1.7,{sides:8,segs:24}),white)
   r3b0Put(B,C,M.silk,r3b0Ell(2.6,2.3,2.2,10,8).translate(Math.sin(.95)*10.6,1.4,Math.cos(.95)*10.6*.8),white)
   const pn=K.panel({w:6.5,h:21,sw:4,sh:8,folds:2,depth:.8,flare:.5})
   r3b0Put(B,C,M.silk,pn.rotateY(.95).rotateX(.05).translate(Math.sin(.95)*11.2,.4,Math.cos(.95)*11.2*.8),(x,y,z,c)=>c.set(y<-18.5?pine:white))}
  // mantle yoke over the shoulders and upper back
  r3b0Put(B,C,M.silk,r3b0Shell([[12.6,16.5],[13.3,19.5],[12.6,22.6],[9.8,25.4],[6.4,27.2]],lo?12:20,Math.PI*.56,Math.PI*1.44,1,.86),
   (x,y,z,c)=>c.set(y<17.6?pine:bone),true)
 }
 // ---- head: neck, sculpted gaunt face, ears, hair swept into the guan crown-cap, brows, moustache, beard base ----
 {
  const Hd=rig.head,hy=2
  // wave 8: the painted kit face (phoenix eyes with a faint jade glow that flares on the volley, silver sword brows,
  // stern, silver goatee) on a slim neck; without kit v3 the old sculpted head with its own face texture
  const KF=K.version>=3&&K.headKit
  r3b0Put(B,Hd,M.skin,KF?r3b0Cyl(1.95,2.7,6.2,12).translate(0,-.2,-.5):r3b0Cyl(2.55,3.2,7,12).translate(0,-.5,-.7))
  if(KF){
   const hk=K.headKit({set:S,lod:'run',sex:'m',age:.75,build:.35,w:8.1,h:11.6,d:9.4,skin:K.skinTones?K.skinTones.warm:'#e2b48e',
    eye:'phoenix',eyeSize:.92,iris:'#3c6a3a',eyeGlow:jade,browStyle:'sword',brow:'#d8d4cc',browThick:1.1,expr:'stern',
    beard:'goatee',beardColor:'#e4e6e0',stubble:.35,hair:'#e6eae2',hairline:'high',sideburns:.5,lip:'#a07868',seed:3})
   hk.group.position.set(0,hy,.2);Hd.add(hk.group);D.hk=hk;hk.head.material.emissiveIntensity=.08
  }else{
  const hg=K.head({w:8.1,h:11.6,d:9.4,jaw:.66,chin:1.25,cheek:1.4,brow:1.5,nose:1.25,seg:lo?20:30})
  r3b0Put(B,Hd,M.skin,hg.translate(0,hy,.2))
  }
  r3b0Put(B,Hd,M.lac,new THREE.TorusGeometry(3.7,.75,6,lo?14:20).rotateX(Math.PI/2).scale(1,1,1.1).translate(0,-2.1,-.5),'#26332c')
  const skinUV=g=>{const n=g.attributes.position.count,u=new Float32Array(n*2);for(let i=0;i<n;i++){u[i*2]=.02;u[i*2+1]=.45}g.setAttribute('uv',new THREE.BufferAttribute(u,2));return g}
  for(const s of [1,-1])r3b0Put(B,Hd,M.skin,skinUV(r3b0Ell(.6,1.5,1.0,8,6).rotateY(s*.35).translate(s*4.05,hy+6.1,-.4)))
  // skull cap of white hair, tilted back so the hairline sits high
  if(KF){
   // kit hair cap on the painted (high) hairline, a few broad locks combed back to the crown, swept temple hair
   r3b0Put(B,Hd,M.hair,K.hairCap(D.hk.geo,{lod:lo?'lo':'run'}).translate(0,hy,.2))
   const rb=[]
   for(let i=0;i<5;i++){const u=i/4*2-1;rb.push({p:[u*2.9,hy+10.1-Math.abs(u)*1.1,3.2-Math.abs(u)*1.3],d:[u*.12,.35,-1],len:5.5,w:2.0})}
   for(const s of [1,-1])rb.push({p:[s*3.9,hy+8.2,1.0],d:[s*.05,-.1,-1],len:4.5,w:1.5})
   r3b0Put(B,Hd,M.hair,K.strands({roots:rb,segs:4,gravity:.02,taper:.5,center:[0,hy+5,0]}))
  }else{
  r3b0Put(B,Hd,M.hair,new THREE.SphereGeometry(1,24,12,0,6.2832,0,Math.PI*.56).scale(4.45,5.9,5.2).rotateX(-.2).translate(0,hy+5.5,-.45))
  const roots=[]
  for(let i=0;i<9;i++){const u=i/8*2-1;roots.push({p:[u*3.4,hy+9.6-Math.abs(u)*1.5,3.75-Math.abs(u)*1.6],d:[u*.2,.55,-1],len:8.5,w:2.4})}
  for(const s of [1,-1]){roots.push({p:[s*3.9,hy+8.4,1.2],d:[s*.15,-.15,-1],len:6.5,w:2.1});roots.push({p:[s*4.1,hy+7.2,-.8],d:[s*.1,-.3,-1],len:6,w:2})}
  r3b0Put(B,Hd,M.hair,K.strands({roots,segs:4,gravity:.03,taper:.35,center:[0,hy+5,0]}))
  }
  // long drooping brows, moustache, the beard's root mass along the jaw
  const fz=4.6,br=[],mo=[],bd=[]
  for(const s of [1,-1]){br.push({p:[s*.7,hy+7.25,fz-.1],d:[s*1,-.08,.1],len:3,w:.9},{p:[s*2.1,hy+7.3,fz-.5],d:[s*1,-.55,.05],len:5.5,w:.8})
   mo.push({p:[s*.5,hy+3.25,fz+.15],d:[s*.7,-.6,.3],len:4,w:1.3},{p:[s*1.6,hy+2.6,fz-.3],d:[s*.15,-1,.25],len:14,w:1.25})}
  for(let i=0;i<9;i++){const u=i/8*2-1;bd.push({p:[u*2.9,hy+1.3+Math.abs(u)*2.4,3.7-Math.abs(u)*2.4],d:[u*.12,-1,.45],len:6+2*(1-Math.abs(u)),w:2.2})}
  r3b0Put(B,Hd,M.hair,K.strands({roots:br,segs:3,gravity:.25,taper:.2,center:[0,hy+6,0]}))
  r3b0Put(B,Hd,M.hair,K.strands({roots:mo.concat(bd),segs:4,gravity:.5,taper:.25,center:[0,hy+4,0]}))
  // guan crown-cap: silver-edged band, white lacquer body with a ridge, jade front gem, jade crosspin with pine-cone tips
  const cap=new THREE.Group();cap.position.set(0,hy+10.3,-1.3);cap.rotation.x=-.14;Hd.add(cap);cap.userData.r3rAnchor=true
  r3b0Put(B,cap,M.lac,K.lathe([[3.05,0],[3.3,.4],[3.3,1.7],[3.05,2.1]],18,{sx:.86,sz:1.2}),'#9a9a88',true)
  r3b0Put(B,cap,M.lac,K.lathe([[3.0,1.9],[3.0,4],[2.8,6.3],[2.2,8.0],[1.2,8.9],[0,9.15]],18,{sx:.64,sz:1.18}),'#6a7064',true)
  r3b0Put(B,cap,M.gem,K.lathe([[3.12,1.7],[3.22,2.0],[3.22,3.0],[3.12,3.3]],18,{sx:.66,sz:1.2}),'#c9a24a')
  r3b0Put(B,cap,M.lac,new THREE.BoxGeometry(.55,1.3,8.2).translate(0,8.6,0),'#d8dccf')
  r3b0Put(B,cap,M.gem,r3b0Ell(.8,.8,.4,10,6).translate(0,3.3,3.5),jade)
  r3b0Put(B,cap,M.gem,r3b0Cyl(.42,.42,12.4,8).rotateZ(Math.PI/2).translate(0,4.6,.2),'#bfe8b0')
  for(const s of [1,-1])r3b0Put(B,cap,M.gem,K.lathe([[0,-1.3],[.7,-.7],[.85,0],[.6,.8],[0,1.4]],8).rotateZ(-s*Math.PI/2).translate(s*7.2,4.6,.2),'#7fbf6a')
  D.cap=cap
 }
 // ---- right arm (sword arm, +X): lacquered crane-wing pauldron, fish-scale mail, jade bracer, fist ----
 {
  const A=rig.armR,lacW='#e6ebe0',edgeC='#9a9a88'
  r3b0Put(B,A,M.lac,new THREE.SphereGeometry(5.0,16,8,0,6.2832,0,Math.PI*.5).scale(1,.55,1).translate(.4,.3,0),lacW,true)
  for(let i=0;i<4;i++){
   const y0=-.4-i*2.3,r0=4.6+i*.3
   r3b0Put(B,A,M.lac,r3b0Shell([[r0+1.0,y0-3.0],[r0+.45,y0-1.3],[r0,y0+.2]],12,.55+i*.06,2.6-i*.06,1,.92),(x,y,z,c)=>c.set(y<y0-2.75?edgeC:lacW),true)
  }
  // crane-wing crest plate rising off the outside of the shoulder
  {const sh=new THREE.Shape();sh.moveTo(0,0);sh.quadraticCurveTo(3,4.6,8.6,4.2)
   for(let i=0;i<4;i++){const x=8.6-i*2.1;sh.lineTo(x-.9,2.4-i*.35);if(i<3)sh.lineTo(x-1.9,3.4-i*.5)}
   sh.quadraticCurveTo(1.6,.6,0,0)
   const wg=new THREE.ExtrudeGeometry(sh,{depth:.35,bevelEnabled:false,curveSegments:4})
   r3b0Put(B,A,M.steel,wg.translate(0,0,-.17).rotateZ(.55).rotateY(-.12).translate(4.4,1.2,0),'#c9ccc0',true)}
  const mail=K.plates({rows:lo?5:8,cols:lo?8:11,rTop:3.35,rBot:3.05,h:13,t:.35,bulge:.5,detail:lo?0:1})
  r3b0Put(B,A,M.steel,mail.translate(0,-2.6,0),(x,y,z,c)=>c.set(((y/1.6)|0)%2?'#a8ada4':'#949a90'),true)
  r3b0Put(B,A,M.metal,r3b0Cyl(2.9,2.6,15,10).translate(0,-9,0),'#3a4038')
  r3b0Put(B,A,M.metal,r3b0Ell(2.8,2.8,2.8,10,8).translate(0,-16.5,0),'#4a5048')
  const Fr=rig.foreR
  r3b0Put(B,Fr,M.lac,r3b0Shell([[2.25,-12.6],[2.5,-11.9],[2.65,-6],[2.8,-2],[2.6,-.6]],16,0,6.2832),(x,y,z,c)=>c.set(y<-11.6||y>-1.2?edgeC:lacW),true)
  r3b0Put(B,Fr,M.gem,new THREE.BoxGeometry(.45,8.6,1.0).translate(2.7,-6.4,0),jade)
  for(const y of [-2.4,-10.4])r3b0Put(B,Fr,M.gem,r3b0Ell(.55,.55,.55,8,6).translate(2.75,y,0),'#d4ffc0')
  r3b0Put(B,Fr,M.leather,r3b0Cyl(2.1,2.0,2.2,10).translate(0,-13.6,0),'#2a2622')
  r3b0Put(B,Fr,M.skin,skinFist())
 }
 function skinFist(){
  const L=[r3b0Ell(1.5,2.3,2.1,10,8).translate(0,-15.6,0),r3b0Ell(1.8,1.55,2.3,10,8).translate(.2,-17.3,0),r3b0Ell(.8,.8,1.7,8,6).translate(-1.15,-16.4,1.4)]
  const g=K.merge(L,{dispose:true}),n=g.attributes.position.count,u=new Float32Array(n*2)
  for(let i=0;i<n;i++){u[i*2]=.02;u[i*2+1]=.45}
  g.setAttribute('uv',new THREE.BufferAttribute(u,2))
  return g
 }
 // ---- left arm (-X): enormous white sleeve with a pale jade lining, sword-fingers hand ----
 {
  const A=rig.armL,Fl=D.foreL,Sl=D.slvL
  r3b0Put(B,A,M.silk,new THREE.SphereGeometry(4.9,14,8,0,6.2832,0,Math.PI*.55).scale(1,.72,1).translate(0,.2,0),white,true)
  r3b0Put(B,A,M.silk,r3b0Shell([[7.0,-17],[6.0,-10],[5.2,-4],[4.8,.4]],16,0,6.2832),white,true)
  // the sleeve bag: deep front-to-back, narrow across, its hem dipping low behind the wrist
  const bag=(rT,rB,col)=>{const g=K.skirt({rTop:rT,rBot:rB,h:15,segs:lo?14:22,rows:lo?4:7,folds:7,depth:.65,bell:.9,sx:.5,sz:1})
   const p=g.attributes.position;for(let i=0;i<p.count;i++){const z=p.getZ(i),y=p.getY(i),v=-y/15;p.setY(i,y-v*v*(3.5-z*.4))}
   g.computeVertexNormals();return g}
  r3b0Put(B,Sl,M.silk,bag(6.4,8.8),(x,y,z,c)=>c.set(y<-14.4+z*.3?pine:white),true)
  r3b0Put(B,Sl,M.silk,bag(6.1,8.4),lining)
  Sl.userData.r3rAnchor=true
  r3b0Put(B,Fl,M.silk,r3b0Cyl(2.1,2.4,15,10).translate(0,-7,0),celadon)
  // sword-fingers: index + middle straight, ring + little curled under the thumb
  const L=[r3b0Ell(1.15,1.85,1.6,10,8).translate(0,-16.2,0),r3b0Ell(.46,2.5,.46,8,6).translate(0,-19.3,.45),r3b0Ell(.45,2.4,.45,8,6).translate(0,-19.2,-.45),
   r3b0Ell(.9,.85,1.0,8,6).translate(.3,-17.9,-.9),r3b0Ell(.5,.5,1.2,8,6).rotateX(.5).translate(.85,-17.6,.2)]
  const g=K.merge(L,{dispose:true}),n=g.attributes.position.count,u=new Float32Array(n*2)
  for(let i=0;i<n;i++){u[i*2]=.02;u[i*2+1]=.45}
  g.setAttribute('uv',new THREE.BufferAttribute(u,2))
  r3b0Put(B,Fl,M.skin,g)
 }
 // ---- the jian "Needle of the Summit" (weapon: grip at the origin, blade along +Z) ----
 {
  const W=rig.weapon
  r3b0Put(B,W,M.silk,r3b0Cyl(.8,.85,9,10).rotateX(Math.PI/2).translate(0,0,-.6),(x,y,z,c)=>c.set(Math.sin(z*3.2+Math.atan2(y,x)*2)>0?'#eef0e6':'#c9d0c4'))
  r3b0Put(B,W,M.steel,new THREE.BoxGeometry(5.2,.9,1.3,4,1,1).translate(0,0,4.4),'#d8dccf')
  r3b0Put(B,W,M.gem,r3b0Ell(.75,.75,.75,8,6).translate(0,0,4.4),jade)
  r3b0Put(B,W,M.steel,r3b0Blade(52,1.9,.6,8,'#fbfff6','#dfe6da').translate(0,0,5),null,false)
  r3b0Put(B,W,M.glow,new THREE.BoxGeometry(.22,.72,42).translate(0,0,27),null)
  r3b0Put(B,W,M.gem,new THREE.TorusGeometry(.9,.34,6,14).rotateY(Math.PI/2).translate(0,0,-6),'#bfe8b0')
 }
 r3b0Flush(B,D,ink)
 // ---- cloth & hair (verlet; the kit simulates in world space, so lengths/widths/radii are scaled by rig.scale) ----
 const body=rig.body,cols=[{obj:body,r:15.8*sc,a:[0,8,-1.5],b:[0,32,-1.5]},{obj:body,r:11.2*sc,a:[0,40,-1.5],b:[0,74,-1.5]}]
 const cloth=(o,castShadow)=>{
  const C=K.cloth(o)
  for(let i=0;i<C.cL.length;i++)C.cL[i]*=sc
  C.width*=sc;C.snap*=sc
  if(C.mesh){C.mesh.castShadow=!!castShadow&&hi;C.mesh.userData.noInk=true}
  D.cloths.push(C)
  return C
 }
 // mantle: two floor-length panels from behind the shoulders, flaring out over the robe
 for(const s of [-1,1]){
  const n=lo?2:3,rows=lo?5:7,len=74
  cloth({anchor:rig.chest,cols:n,rows,material:M.mantle,colliders:cols,gravity:620,damp:.93,stiff:.05,iters:lo?2:3,wind:.5,
   rest:(c,r,out)=>{const u=c/(n-1),x=s*(1.2+u*11.6),v=r/rows;out[0]=x*(1+v*.42);out[1]=21.4-v*len*.97;out[2]=-9.2-v*9.5-Math.abs(x)*.12}},true)
 }
 // long back hair: one 5-strand sheet from the occiput down to the shoulder blades
 cloth({anchor:rig.head,cols:lo?3:5,rows:lo?4:6,material:M.hairC,colliders:[cols[1]],gravity:560,damp:.92,stiff:.06,wind:.7,
  rest:(c,r,out)=>{const n=lo?3:5,u=c/(n-1)-.5,v=r/(lo?4:6);out[0]=u*8.6*(1+v*.3);out[1]=7.4-v*41;out[2]=-4.6-v*3.6-Math.cos(u*3)*.4}})
 // three-strand beard: the long centre strand (to chest level) rides on the chest
 cloth({anchor:rig.head,cols:1,rows:lo?4:6,material:M.hairC,width:4.8,taper:.22,gravity:520,damp:.9,stiff:.08,wind:.6,
  colliders:[{obj:rig.chest,r:9.2*sc,a:[0,12,-.5],b:[0,23,-.5]}],side:[1,0,0],
  rest:(c,r,out)=>{const v=r/(lo?4:6);out[0]=0;out[1]=2.6-v*25;out[2]=4.2+v*2.6}})
 if(!lo){
  // two white crown ribbons streaming from the cap
  for(const s of [1,-1])cloth({anchor:D.cap,cols:1,rows:6,material:M.ribbon,width:1.9,taper:.8,gravity:460,damp:.93,wind:1.2,colliders:[cols[1]],side:[1,0,0],
   rest:(c,r,out)=>{const v=r/6;out[0]=s*(2.2+v*2);out[1]=1-v*36;out[2]=-3.8-v*4}})
  // the sword's long white tassel
  cloth({anchor:rig.weapon,cols:1,rows:5,material:M.ribbon,width:1.5,taper:.5,gravity:480,damp:.9,wind:.8,side:[1,0,0],
   rest:(c,r,out)=>{out[0]=0;out[1]=-r*3.6;out[2]=-6.6}})
 }
 // ---- five jade spirit swords fanned behind the shoulders (one instanced draw) ----
 {
  const parts=[r3b0Blade(22,1.7,.5,5,'#f2ffe8','#5fcf48').translate(0,0,5),new THREE.BoxGeometry(3.6,.6,.9).translate(0,0,4.4),r3b0Cyl(.5,.5,5,6).rotateX(Math.PI/2).translate(0,0,1.6)]
  r3b0Paint(parts[1],'#bff7a8');r3b0Paint(parts[2],'#7fdc5a')
  const g=K.merge(parts,{dispose:true}).rotateX(-Math.PI/2)   // blade along +Y (tip up)
  g.scale(1.25,1.25,1.25)
  const mat=new THREE.MeshBasicMaterial({color:new THREE.Color('#c8ffb0'),vertexColors:true,transparent:true,opacity:.8,depthWrite:false,
   fog:false,toneMapped:false,side:THREE.DoubleSide})
  const inst=new THREE.InstancedMesh(g,mat,5);inst.frustumCulled=false;inst.renderOrder=3
  rig.model.add(inst)
  D.sw=inst;D.swMat=mat;D.swGeo=g
 }
 // green qi wisps (animated by r3bosses' qing branch)
 const wn=lo?4:8,wm=r3Glow(jade,.5)
 for(let i=0;i<wn;i++){const s=new THREE.Sprite(wm);s.userData.i=i;s.renderOrder=3;rig.fx.add(s);rig.wisps.push(s)}
 D.ready=true
}

// ---------- poses (pose channels as in r3bosses.js; personality: never hurries, perfectly upright) ----------
function r3b0Pose(rig,T,t){
 const mv=rig.speed,k=rig.k,sd=rig.seed,E=r3bEase,X=r3bMix
 T[r3bBOB]=Math.sin(t*1.05+sd)*.6+Math.sin(t*4.6+sd)*.45*mv
 T[r3bLEAN]=.06*mv;T[r3bROLL]=Math.sin(t*.8+sd)*.012
 T[r3bHX]=.07+Math.sin(t*.6+sd)*.03;T[r3bTW]=Math.sin(t*.37+sd)*.05
 T[r3bARX]=.05+mv*.1;T[r3bARZ]=.17
 T[r3bALX]=.42;T[r3bALZ]=.04
 T[r3bWA]=-1.64+mv*.18;T[r3bORB]=0;T[r3bGL]=0
 if(rig.mode===1){         // charge wind-up: sinks, turns the sword over and levels it at the target
  const q=E(k)
  T[r3bLEAN]=-.1*q;T[r3bBOB]=-3.2*q;T[r3bTW]=.32*q;T[r3bHX]=.07+.1*q
  T[r3bARX]=X(.05,-.95,q);T[r3bARZ]=X(.17,.05,q);T[r3bWA]=X(-1.64,.05,q);T[r3bALX]=X(.42,.62,q);T[r3bALZ]=.2*q;T[r3bGL]=.45*q
 }else if(rig.mode===2){   // lunge: leaning in 10 deg, the jian held straight out, left arm trailing
  T[r3bLEAN]=.17;T[r3bBOB]=-2;T[r3bTW]=-.22;T[r3bHX]=.02
  T[r3bARX]=-1.5;T[r3bARZ]=.02;T[r3bWA]=0;T[r3bALX]=.7;T[r3bALZ]=.42;T[r3bGL]=.6
 }else if(rig.mode===3){   // volley wind-up: left sword-fingers rise before the brow, he rises, the spirit swords aim
  const q=E(k)
  T[r3bALX]=X(.42,-1.75,q);T[r3bALZ]=X(.04,-.28,q);T[r3bTW]=-.16*q;T[r3bBOB]=2.6*q;T[r3bLEAN]=-.05*q;T[r3bHX]=.07-.13*q
  T[r3bORB]=q;T[r3bGL]=q
 }else if(rig.mode===4){   // release: a small downward flick of the two fingers towards the target
  const q=1-k,f=E(Math.min(1,k/.25))
  T[r3bALX]=X(-1.75,-1.2,f);T[r3bALZ]=-.12;T[r3bTW]=-.12*q;T[r3bLEAN]=.07*q;T[r3bBOB]=1.2*q;T[r3bORB]=1;T[r3bGL]=q
 }
}

// ---------- per-frame (after r3bApply wrote the joints; zero allocation) ----------
function r3b0Update(rig,dt,t){
 const D=rig.b0;if(!D)return
 const P=rig.pose,mode=rig.mode,k=rig.k,dying=rig.dying>=0,E=r3bEase
 // elbows + sleeve: eased like the pose channels
 let eR=-.32,eL=-.3,zL=1.3,wz=.12
 if(mode===1){const q=E(k);eR=-.32+.24*q;wz=.12*(1-q)}
 else if(mode===2){eR=-.04;eL=-.25;zL=.3;wz=0}
 else if(mode===3){const q=E(k);eL=-.3-1.45*q;zL=1.3-.95*q}
 else if(mode===4){const f=E(Math.min(1,k/.25));eL=-1.75+1.4*f;zL=.35-.2*f}
 const a=dt>0?Math.min(1,dt*(mode===4?22:11)):1
 D.eR+=(eR-D.eR)*a;D.eL+=(eL-D.eL)*a;D.zL+=(zL-D.zL)*a;D.wz+=(wz-D.wz)*a
 const fR=rig.foreR,fL=D.foreL
 fR.rotation.set(D.eR,0,0);fL.rotation.set(D.eL,0,D.zL)
 rig.weapon.rotation.x-=D.eR;rig.weapon.rotation.z+=D.wz
 // the big sleeve hangs from the elbow between the forearm and the ground (slides down as the forearm rises)
 {const Tm=r3b0T();fL.updateWorldMatrix(true,false);fL.getWorldQuaternion(Tm.q)
  Tm.v.set(0,-1,0).applyQuaternion(Tm.q).normalize().multiplyScalar(.8);Tm.v.y-=1;Tm.v.normalize()
  Tm.q.invert();Tm.v.applyQuaternion(Tm.q)
  D.slvL.quaternion.setFromUnitVectors(Tm.dn,Tm.v)}
 // hit: only the head turns (rising edge of the hit flash)
 if(rig.flashT>0&&!D.fl){D.fl=true;D.ht=.45;D.hs=-D.hs}
 if(!(rig.flashT>0))D.fl=false
 if(D.ht>0){D.ht-=dt;const u=1-Math.max(0,D.ht)/.45;rig.head.rotation.y+=D.hs*.32*Math.sin(Math.min(1,u*4)*1.5708)*(1-u)}
 // death: kneels, plants the jian point-down before him, left hand on the knee; the robe pools on the floor
 let dk=0
 if(dying){
  dk=Math.min(1,rig.dying/rig.dieLen);const fall=E(Math.min(1,dk/.45))
  rig.armR.rotation.x=r3bMix(rig.armR.rotation.x,-.75,fall);rig.armR.rotation.z=r3bMix(rig.armR.rotation.z,.08,fall)
  fR.rotation.x=r3bMix(D.eR,-.5,fall)
  rig.weapon.rotation.set(1.5-rig.armR.rotation.x-fR.rotation.x-rig.body.rotation.x,0,0)
  rig.armL.rotation.x=r3bMix(rig.armL.rotation.x,-.35,fall);fL.rotation.set(r3bMix(D.eL,-.55,fall),0,r3bMix(D.zL,.25,fall))
  const bob=P[r3bBOB],sy=Math.max(.4,(56+bob)/56),wide=1+.35*(1-sy)
  rig.skirt.position.y=-bob;rig.skirt.scale.set(wide,sy,wide)
 }
 // spirit swords: rest fan behind the shoulders -> aimed fan above them on the wind-up -> launched on release
 {
  const O=r3b0T().o,gl=Math.max(0,P[r3bGL])
  let aim=0
  if(rig.e.aim!==undefined&&mode>=3){aim=Math.atan2(Math.cos(rig.e.aim),Math.sin(rig.e.aim))-rig.yaw;aim-=Math.round(aim/6.2832)*6.2832}
  const w=mode===3?E(k):0,fly=mode===4?Math.min(1,k/.4):0,re=mode===4?(k<.5?0:E((k-.5)/.5)):1
  for(let i=0;i<5;i++){
   const j=i-2,th=j*.38,bob=Math.sin(t*1.5+i*1.3+rig.seed)*1.1,ct=Math.cos(th)*9
   const rx=Math.sin(th)*9,ry=75+ct*.77+bob,rz=-15-ct*.64-Math.abs(j)*.8
   const ph=aim+j*.225,ax=Math.sin(j*.55)*17,ay=104-Math.abs(j)*2.4+bob*.4,az=-4-Math.abs(j)*1.5
   let x,y,z,ex,ey,ez,s
   if(mode===4&&k<.5){const d=fly*55;x=ax+Math.sin(ph)*d;y=ay-fly*4;z=az+Math.cos(ph)*d;ex=1.5708;ey=ph;ez=0;s=1.18*(1-fly*.6)}
   else{x=rx+(ax-rx)*w;y=ry+(ay-ry)*w;z=rz+(az-rz)*w;ex=-.7+2.27*w;ey=ph*w;ez=-th*(1-w);s=(1+.15*w)*Math.max(.001,re)}
   if(dying){y-=dk*34;ez+=dk*(j+.5)*1.2;s*=Math.max(.001,1-dk)}
   O.position.set(x,y,z);O.rotation.set(ex,ey,ez,'YXZ');O.scale.setScalar(s);O.updateMatrix()
   D.sw.setMatrixAt(i,O.matrix)
  }
  D.sw.instanceMatrix.needsUpdate=true
  const burst=mode===4&&k<.12?.45*(1-k/.12):0
  D.swMat.opacity=Math.min(1,.72+.28*gl+burst)*(mode===4&&k<.5?1-fly*fly:1)*D.fadeA*(dying?1-dk:1)
 }
 // secondary motion
 for(let i=0;i<D.cloths.length;i++)D.cloths[i].update(dt)
}
// Hit flash (rising edge from r3bosses: 70 ms, at most every 250 ms) = a pale-jade mix <= .3, never white-out;
// frost tint while slowed; the rim and the jade emissives swell with the telegraph glow.
function r3b0Fx(rig,f,chill,glow){
 const D=rig.b0;if(!D)return
 const S=D.S,M=D.M
 if(f>0)S.flash(f*.36,'#c4ffa8');else if(chill>0)S.flash(.16,'#9fd8ff');else S.flash(0)
 if(Math.abs(glow-D.glow)>.004||glow===0&&D.glow!==0){
  D.glow=glow
  const c=r3b0T().c.set('#d8ffc4').lerp(D.rimHot,glow*.85);S.rim(c,.55+glow*.6)
  M.gem.emissiveIntensity=.32+glow*.9;M.glow.emissiveIntensity=1+glow*.2;M.skin.emissiveIntensity=.9+glow*1.6
  if(D.hk)D.hk.head.material.emissiveIntensity=.08+glow*.6
 }
}
function r3b0Fade(rig,a){const D=rig.b0;if(!D)return;D.fadeA=a;D.S.fade(a)}
function r3b0Dispose(rig){
 const D=rig.b0;if(!D)return
 for(const C of D.cloths)C.dispose()
 D.cloths.length=0
 if(D.sw){D.sw.parent&&D.sw.parent.remove(D.sw);D.swGeo.dispose();D.swMat.dispose();if(D.sw.dispose)D.sw.dispose()}
 D.S.dispose();if(D.ink)D.ink.dispose()
 rig.b0=null
}
const r3b0Art={build:r3b0Build,pose:r3b0Pose,update:r3b0Update,fx:r3b0Fx,fade:r3b0Fade,dispose:r3b0Dispose}
if(r3b0On&&typeof r3Art==='object'&&window.THREE)r3Art.bosses.qing=r3b0Art
