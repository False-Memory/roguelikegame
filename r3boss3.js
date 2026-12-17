// r3boss3.js — Lotus Tide Mistress Wan, "the Ferrywoman of No Return" (stage-3 boss, attack 'whirl'), high-detail model.
// Prefix r3b3. Registers r3Art.bosses.boss3 = {build, pose, update, fx, fade, dispose} per the BOSS ART CONTRACT in
// r3bosses.js (rig joints body > chest > head / armR > weapon / armL, pose channels, flash/stun/charge/death stay there).
// Model units = rig units (100 tall, feet y 0, +Z forward, armR = oar arm at +X). Design: EXPANSION-STAGES.md 5.3.
// A tall lake-bandit chief of about forty: white inner robe with a dark-teal crossed collar (right over left), a grey-teal
// gauze ruqun dip-dyed to deep lake blue at the hem with gold-pink current lines and three open lotus, wide sleeves lined
// in lotus pink (left sleeve knotted back to the elbow), a four-tier straw rain-cape (suoyi), a dark-red sash knotted at
// the left hip with long tails, a jade fish token and a coiled rope with an iron hook, a wide bamboo hat hung on her back,
// black hair in a high double-looped bun with a long silver lotus-bud hairpin and two long side locks. Weapon: the ferry
// oar-glaive "Last Crossing" (120 long, black lacquer, silver ferrules, steel-edged oar blade with a lotus-pink inlay).
// Five lotus petals of water circle the oar head; on the whirl wind-up they spiral down into the locked spot.
// Matte kit materials (r3Art.kit set): the only emissive is the boss colour (inlay, petals, eyes, bud).
const r3b3On=true   // gate: false = the generic armoured master tinted #ff8fc8 is shown instead (window.r3b3Force tests it)
const r3b3Tex={}
let r3b3Tmp=null
function r3b3T(){
 if(!r3b3Tmp)r3b3Tmp={q:new THREE.Quaternion(),dn:new THREE.Vector3(0,-1,0),c:new THREE.Color(),c2:new THREE.Color(),o:new THREE.Object3D(),
  v:new THREE.Vector3(),n:new THREE.Vector3(),s:new THREE.Vector3(),a:new THREE.Vector3(),b:new THREE.Vector3(),h:new THREE.Vector3()}
 return r3b3Tmp
}
// ---------- geometry helpers (build time only) ----------
function r3b3Paint(g,col){
 const p=g.attributes.position,n=p.count,a=new Float32Array(n*3),c=r3b3T().c
 if(typeof col==='string')c.set(col)
 for(let i=0;i<n;i++){
  if(typeof col==='function')col(p.getX(i),p.getY(i),p.getZ(i),c)
  a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b
 }
 g.setAttribute('color',new THREE.BufferAttribute(a,3))
 return g
}
// Part lists per (anchor, material), merged into one mesh each at the end.
function r3b3Put(B,an,mat,g,col,ink){
 if(col!=null)r3b3Paint(g,col)
 const k=an.uuid+'|'+mat.uuid
 let e=B.get(k);if(!e){e={an,mat,list:[],ink:false};B.set(k,e)}
 e.list.push(g);if(ink)e.ink=true
 return g
}
function r3b3Flush(B,D,ink){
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
const r3b3Ell=(rx,ry,rz,w=10,h=8)=>new THREE.SphereGeometry(1,w,h).scale(rx,ry,rz)
const r3b3Cyl=(rt,rb,h,s=10,open=false)=>new THREE.CylinderGeometry(rt,rb,h,s,1,open)
// Profile radius at y (prof [[r,y]...] bottom -> top).
function r3b3R(prof,y){
 if(y<=prof[0][1])return prof[0][0]
 for(let i=1;i<prof.length;i++)if(y<=prof[i][1]){const a=prof[i-1],b=prof[i],f=(y-a[1])/(b[1]-a[1]);return a[0]+(b[0]-a[0])*f}
 return prof[prof.length-1][0]
}
// Ring shell around +Y; a0/a1 angle range (number or fn(y)); 0 = +Z front, PI/2 = +X.
function r3b3Shell(prof,seg,a0,a1,sx=1,sz=1){
 const rows=prof.length,pos=[],uv=[],idx=[]
 for(let j=0;j<rows;j++){
  const r=prof[j][0],y=prof[j][1],A0=typeof a0==='function'?a0(y):a0,A1=typeof a1==='function'?a1(y):a1
  for(let i=0;i<=seg;i++){const u=i/seg,a=A0+(A1-A0)*u;pos.push(Math.sin(a)*r*sx,y,Math.cos(a)*r*sz);uv.push(u,j/(rows-1))}
 }
 for(let j=0;j<rows-1;j++)for(let i=0;i<seg;i++){const a=j*(seg+1)+i,b=a+seg+1;idx.push(a,a+1,b,b,a+1,b+1)}
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals()
 if(typeof a0==='number'&&typeof a1==='number'&&Math.abs(a1-a0)>6.28){const nr=g.attributes.normal,T=r3b3T()
  for(let j=0;j<rows;j++){const a=j*(seg+1),b=a+seg;T.a.fromBufferAttribute(nr,a).add(T.b.fromBufferAttribute(nr,b)).normalize();nr.setXYZ(a,T.a.x,T.a.y,T.a.z);nr.setXYZ(b,T.a.x,T.a.y,T.a.z)}}
 return g
}
// Flat band along a path: width across (tangent x outward), thickness along `out` (fn(p,outVec) or radial from Y).
function r3b3Band(pts,w,th,out){
 const T=r3b3T(),n=pts.length,pos=[],idx=[],uv=[]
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
// Straw fringe tier: N tapered strips hanging from a ring (yT,rT) to (yB,rB) over the angle range a0..a1 (both sides drawn).
function r3b3Fringe(n,yT,rT,yB,rB,a0,a1,sz,rnd,cA,cB,cTip){
 const pos=[],col=[],idx=[],uv=[],C=r3b3T().c,C2=r3b3T().c2
 for(let i=0;i<n;i++){
  const u=(i+.5)/n,a=a0+(a1-a0)*u+(rnd()-.5)*.03,wd=(a1-a0)/n*1.7,len=1+(rnd()-.5)*.16
  const yb=yT+(yB-yT)*len,rb=rT+(rB-rT)*len+(rnd()-.3)*.6
  C.set(rnd()<.5?cA:cB).multiplyScalar(.86+rnd()*.24);C2.set(cTip).lerp(C,.35)
  const q=pos.length/3
  for(const [aa,yy,rr,cc,vv] of [[a-wd*.5,yT,rT,C,1],[a+wd*.5,yT,rT,C,1],[a-wd*.32,yb,rb,C2,0],[a+wd*.32,yb,rb,C2,0]]){
   pos.push(Math.sin(aa)*rr,yy,Math.cos(aa)*rr*sz);col.push(cc.r,cc.g,cc.b);uv.push(0,vv)}
  idx.push(q,q+2,q+1,q+1,q+2,q+3)
 }
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3))
 g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(idx);g.computeVertexNormals()
 return g
}
// Oar blade along +Z from z0 (length L): lens section (thin steel edges), dark blued body, bright edge.
function r3b3Blade(z0,L,hwMax,th,nz,nx){
 const pos=[],col=[],idx=[],C=r3b3T().c,dark=new THREE.Color('#34363a'),edge=new THREE.Color('#d8e0e4'),mid=new THREE.Color('#585c62')
 const hw=f=>f<.22?1.4+(hwMax-1.4)*r3bEase(f/.22):f<.78?hwMax*(1+.04*Math.sin((f-.22)/.56*Math.PI)):hwMax*Math.sqrt(Math.max(0,1-Math.pow((f-.78)/.22,2)))*1.04
 for(const side of [1,-1]){
  const base=pos.length/3
  for(let j=0;j<=nz;j++){const f=j/nz,z=z0+L*f,w=Math.max(.05,hw(f))
   for(let i=0;i<=nx;i++){const u=i/nx*2-1,x=u*w,t=th*.5*(1-u*u)*(1-.55*f)+.04
    pos.push(x,side*t,z)
    const e=Math.abs(u);C.copy(e>.8?edge:e>.66?mid:dark);if(e<.12)C.lerp(mid,.5);col.push(C.r,C.g,C.b)}}
  for(let j=0;j<nz;j++)for(let i=0;i<nx;i++){const a=base+j*(nx+1)+i,b=a+nx+1
   if(side>0)idx.push(a,b,a+1,a+1,b,b+1);else idx.push(a,a+1,b,a+1,b+1,b)}
 }
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('color',new THREE.Float32BufferAttribute(col,3))
 g.setIndex(idx);g.computeVertexNormals()
 return g
}
// Back-face ink shell that fades with the material set.
function r3b3Ink(S,color,thick){
 const m=new THREE.MeshBasicMaterial({color:new THREE.Color(color),side:THREE.BackSide})
 m.onBeforeCompile=sh=>{
  sh.uniforms.r3rFade=S.u.fade
  sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n transformed+=normalize(normal)*'+thick.toFixed(2)+';')
  sh.fragmentShader=sh.fragmentShader.replace('void main() {','uniform float r3rFade;\nvoid main() {\n if(r3rFade<0.999){ float r3rN=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))); if(r3rN>=r3rFade) discard; }')
 }
 m.customProgramCacheKey=()=>'r3b3Ink'+thick
 return m
}
// ---------- cached canvas: the outer ruqun skirt (u around from the front, v 1 waist -> 0 hem) ----------
function r3b3HemTex(){
 const lo=r3Art.kit.quality()==='low',W=lo?512:1024,H=lo?256:512,key='hem'+W
 if(r3b3Tex[key])return r3b3Tex[key]
 const cv=document.createElement('canvas');cv.width=W;cv.height=H
 const g=cv.getContext('2d'),rnd=r3Art.kit.rng(33),sx=W/1024,sy=H/512
 // gauze over silver: grey-teal, lighter streaks down the folds, dip-dyed to deep lake blue over the lower third
 const gr=g.createLinearGradient(0,0,0,H)
 gr.addColorStop(0,'#8aa4a1');gr.addColorStop(.48,'#7f9a98');gr.addColorStop(.6,'#6f8c8e');gr.addColorStop(.72,'#4a6672');gr.addColorStop(.84,'#34505e');gr.addColorStop(1,'#2a4654')
 g.fillStyle=gr;g.fillRect(0,0,W,H)
 for(let i=0;i<90;i++){const x=rnd()*W,w=(2+rnd()*10)*sx;g.globalAlpha=.05+rnd()*.06;g.fillStyle=rnd()<.6?'#e8ece6':'#3a5258';g.fillRect(x,0,w,H*(.5+rnd()*.5))}
 g.globalAlpha=1
 // feathered dye line
 g.globalAlpha=.25;g.fillStyle='#3a5866'
 for(let x=0;x<W;x+=6*sx){const y=H*(.6+.03*Math.sin(x/W*6.283*5)+.02*rnd());g.fillRect(x,y,6*sx,H)}
 g.globalAlpha=1
 // current lines: rows of gold-pink wave arcs
 g.lineCap='round'
 for(let r=0;r<5;r++){
  const y0=H*(.68+r*.055),amp=H*(.012+r*.002),per=W/(14+r*2)
  g.strokeStyle=r%2?'#e8a0b8':'#d9b48a';g.globalAlpha=.55+r*.06;g.lineWidth=(1.6+r*.25)*sx
  g.beginPath()
  for(let x=-per;x<=W+per;x+=per){g.moveTo(x,y0);g.quadraticCurveTo(x+per*.25,y0-amp*2.2,x+per*.5,y0);g.quadraticCurveTo(x+per*.68,y0+amp*1.2,x+per*.82,y0-amp*.3)}
  g.stroke()
 }
 g.globalAlpha=1
 // hem band: dark teal with a thin pink line
 g.fillStyle='#1e3a3a';g.fillRect(0,H*.955,W,H*.045)
 g.fillStyle='#e8a0b8';g.fillRect(0,H*.948,W,Math.max(1,2*sy))
 // three open lotus at the front (u 0 wraps, .1, .9)
 const lotus=(cx,cy,s)=>{
  g.save();g.translate(cx,cy);g.scale(s,s)
  g.fillStyle='#2f5a4c';g.strokeStyle='#1e3a34';g.lineWidth=1.2
  for(const d of [-1,1]){g.beginPath();g.ellipse(d*30,22,26,8,d*.18,0,6.283);g.fill();g.stroke()}
  g.strokeStyle='#3f6a54';g.lineWidth=2.4;g.beginPath();g.moveTo(0,40);g.quadraticCurveTo(-4,22,0,8);g.stroke()
  const petal=(a,len,wid,c1,c2)=>{g.save();g.rotate(a);const pg=g.createLinearGradient(0,0,0,-len);pg.addColorStop(0,c1);pg.addColorStop(1,c2)
   g.fillStyle=pg;g.beginPath();g.moveTo(0,0);g.bezierCurveTo(wid,-len*.35,wid*.7,-len*.8,0,-len);g.bezierCurveTo(-wid*.7,-len*.8,-wid,-len*.35,0,0);g.fill()
   g.strokeStyle='#b85a86';g.lineWidth=1;g.stroke();g.restore()}
  for(const a of [-1.25,1.25,-.85,.85])petal(a,30,11,'#e07aa8','#fbe4ee')
  for(const a of [-.42,.42,0])petal(a,36,12,'#ec8cb6','#fff2f6')
  g.fillStyle='#e8c860';g.beginPath();g.ellipse(0,-4,7,3.4,0,0,6.283);g.fill()
  g.restore()
 }
 const ly=H*.86,ls=1.15*sx
 for(const u of [0,1,.1,.9])lotus(u*W,ly,ls*(u===.1||u===.9?.85:1))
 const t=r3Art.kit.canvasTex(cv,true);t.wrapT=THREE.ClampToEdgeWrapping
 r3b3Tex[key]=t
 return t
}
// ---------- build ----------
function r3b3Build(rig){
 const K=r3Art.kit
 if(!K||!K.headKit||!K.hand)throw new Error('r3kit v2 missing')
 const q=(typeof r3Gfx==='object'&&r3Gfx.quality)||'high',lo=q==='low',hi=q==='high'
 const sc=rig.scale,pink='#ff8fc8',lod=hi?'hi':'run'
 rig.kind='boss3'
 rig.em=[0,0,0];rig.glowK=.42;rig.flashK=.1;rig.pulseK=.06;rig.hover=0
 const S=K.set({rim:'#ffd0e6',lod:'run',rimStrength:.5,rimPower:2.8})
 const D={S,rimHot:new THREE.Color(pink),meshes:[],cloths:[],eR:-.5,eL:-.9,zL:1.2,fadeA:1,ht:0,hs:1,hsc:1,fl:false,glow:-1}
 rig.b3=D
 const M={
  silk:S.mat('matte',{color:'#ffffff',vc:true,side:'double'}),
  hem:S.mat('matte',{color:'#ffffff',map:r3b3HemTex(),side:'double'}),
  straw:S.mat('linen',{color:'#ffffff',vc:true,side:'double',repeat:3}),
  strawV:S.mat('linen',{color:'#ffffff',vc:true,side:'double',tex:false}),
  sashV:S.mat('matte',{color:'#ffffff',vc:true,side:'double',tex:false}),
  lac:S.mat('lacquer',{color:'#ffffff',vc:true,satin:true,rough:.42}),
  steel:S.mat('metal',{color:'#ffffff',vc:true,finish:'polished',rough:.3,env:.8}),
  iron:S.mat('metal',{color:'#ffffff',vc:true,finish:'hammered',rough:.6,env:.4}),
  jade:S.mat('jade',{color:'#7fb898',vc:true}),
  leather:S.mat('leather',{color:'#ffffff',vc:true}),
  glow:S.mat('glow',{color:pink,emissive:pink,glow:.8}),
  bud:S.mat('gem',{color:'#ffffff',vc:true,emissive:pink,glow:.35,rough:.3}),
  hair:S.mat('hair',{color:'#1a1414',rough:.55}),
  hairC:S.mat('hair',{color:'#1d1717',cards:true,rough:.55,side:'double'}),
  skin:S.mat('skin',{color:'#e6c8b0'})
 }
 D.M=M
 const ink=lo?null:r3b3Ink(S,'#141014',.36)
 D.ink=ink
 const B=new Map()
 const white='#f2eee8',teal='#7f9a98',tealD='#5e7a7a',tealK='#1e3a3a',lake='#2e4a58',lining='#f4b8d0',silver='#dfe4df',sashC='#6a1e2a'
 // ---- joints ----
 rig.skirt=new THREE.Group();rig.body.add(rig.skirt)
 rig.chest.position.set(0,52,0)
 rig.head.position.set(0,31.6,.5);rig.head.scale.setScalar(1)
 rig.armR.position.set(11.4,24.2,-.4);rig.armL.position.set(-11.4,24.2,-.4)
 const foreR=new THREE.Group();foreR.position.set(0,-16.8,0);rig.armR.add(foreR);D.foreR=foreR
 const foreL=new THREE.Group();foreL.position.set(0,-16.8,0);rig.armL.add(foreL);D.foreL=foreL
 const slvR=new THREE.Group();foreR.add(slvR);D.slvR=slvR;slvR.userData.r3rAnchor=true
 // ---- skirt (counter-leans): white inner robe, the dip-dyed outer ruqun, cloth boots + straw sandals ----
 {
  const gi=K.skirt({rTop:8.2,rBot:16.4,h:47,segs:lo?18:28,rows:5,folds:7,depth:.45,bell:1.3,sz:.8})
  r3b3Put(B,rig.skirt,M.silk,gi.translate(0,47.6,0),(x,y,z,c)=>c.set(y<1.6?'#d8d2c8':white))
  const go=K.skirt({rTop:8.6,rBot:17.6,h:45,segs:lo?28:52,rows:lo?8:14,folds:12,depth:.95,bell:1.25,sz:.8})
  r3b3Put(B,rig.skirt,M.hem,go.translate(0,48,0),null,true)
  for(const s of [1,-1]){
   r3b3Put(B,rig.skirt,M.leather,r3b3Ell(2.2,1.7,3.8,10,6).translate(s*3.8,1.5,11.8),'#2a3034')
   r3b3Put(B,rig.skirt,M.straw,new THREE.BoxGeometry(4.6,.6,9,2,1,3).translate(s*3.8,.3,11.6),'#a89060')
   r3b3Put(B,rig.skirt,M.leather,r3b3Cyl(.18,.18,4.8,5).rotateZ(Math.PI/2).translate(s*3.8,1.6,13.4),'#8a7444')
  }
 }
 // ---- chest: gauze robe top with the crossed collar, straw cape, sash, token, rope, hat ----
 const prof=[[8.0,-9],[7.3,-4],[7.0,0],[7.4,5],[8.6,10],[9.3,14],[9.4,18],[10.2,21.5],[11.0,24],[10.2,26.2],[7.6,28.2],[4.6,29.6],[3.6,30.4]]
 const SZ=.72
 const bump=(x,y)=>1.5*Math.exp(-Math.pow((y-14)/3.6,2))*Math.exp(-Math.pow((Math.abs(x)-3.8)/2.8,2))
 const surfZ=(x,y,off)=>{const r=r3b3R(prof,y)+(off||0);return SZ*Math.sqrt(Math.max(0,r*r-x*x))+bump(x,y)}
 const y1=x=>4+(x+8)/11.6*26,y2=x=>30-(x+3.6)/5.6*12
 {
  const C=rig.chest
  const tg=r3b3Shell(prof,lo?18:32,0,6.2832,1,SZ)
  {const p=tg.attributes.position;for(let i=0;i<p.count;i++){const z=p.getZ(i);if(z>0)p.setZ(i,z+bump(p.getX(i),p.getY(i)))}tg.computeVertexNormals()}
  r3b3Put(B,C,M.silk,tg,(x,y,z,c)=>{
   if(z>0&&y>y1(x)&&y>y2(x))c.set(white)
   else{c.set(teal).lerp(r3b3T().c2.set(silver),.1+.08*Math.max(0,Math.min(1,(y-10)/14)));if(y<0)c.multiplyScalar(.9)}
  },true)
  // collar bands: silver lapel edges (outer panel over, inner panel under) + the inner robe's dark-teal collar inside the V
  const lap=(x0,x1,yf,n,dy,off)=>{const pts=[];for(let i=0;i<=n;i++){const x=x0+(x1-x0)*i/n,y=yf(x)+dy;pts.push([x,y,surfZ(x,y,off)])}return pts}
  r3b3Put(B,C,M.silk,r3b3Band(lap(3.6,-6.6,y1,12,-.9,.25),2.4,.38,(p,o)=>o.set(p[0]*.5,0,1)),silver,true)
  r3b3Put(B,C,M.silk,r3b3Band(lap(-3.6,.1,y2,6,-.7,.15),2.0,.3,(p,o)=>o.set(p[0]*.5,0,1)),silver)
  r3b3Put(B,C,M.silk,r3b3Band(lap(3.4,.1,y1,6,1.05,.12),1.9,.22,(p,o)=>o.set(p[0]*.5,0,1)),tealK)
  r3b3Put(B,C,M.silk,r3b3Band(lap(-3.4,.1,y2,6,1.0,.12),1.9,.22,(p,o)=>o.set(p[0]*.5,0,1)),tealK)
  {const pts=[];for(let i=0;i<=10;i++){const a=.62+i/10*(6.2832-1.24);pts.push([Math.sin(a)*4.05,30.2+Math.abs(Math.cos(a))*.2,Math.cos(a)*4.05*.92])}
   r3b3Put(B,C,M.silk,r3b3Band(pts,1.9,.35,(p,o)=>o.set(p[0],.15,p[2])),tealK)}
  // straw rain-cape (suoyi): a collar over the shoulders and three tiers down the back, ending at y 55
  const rnd=K.rng(303),sA='#a89060',sB='#7a6440',sT='#5e4c30',n=lo?.55:1
  r3b3Put(B,C,M.straw,r3b3Shell([[13.0,19.6],[11.8,24.4],[8.4,27.8],[5.0,29.6]],lo?14:24,.78,6.2832-.78,1,.8),sB,true)
  r3b3Put(B,C,M.straw,r3b3Fringe(Math.round(84*n),29.7,5.2,18.4,14.4,.74,6.2832-.74,.8,rnd,sA,sB,sT),null,true)
  r3b3Put(B,C,M.straw,r3b3Fringe(Math.round(60*n),26.5,9.6,16.6,14.8,.95,6.2832-.95,.8,rnd,sB,sA,sT),null,true)
  r3b3Put(B,C,M.straw,r3b3Fringe(Math.round(44*n),23.5,11.9,13.2,13.6,1.55,6.2832-1.55,.8,rnd,sA,sB,sT),null,true)
  r3b3Put(B,C,M.straw,r3b3Fringe(Math.round(40*n),16.5,11.2,7.4,12.9,1.65,6.2832-1.65,.8,rnd,sA,sB,sT),null,true)
  r3b3Put(B,C,M.straw,r3b3Fringe(Math.round(36*n),10.5,10.4,3.0,12.0,1.75,6.2832-1.75,.8,rnd,sA,sB,sT),null,true)
  // the hat cord across the collarbones
  r3b3Put(B,C,M.straw,r3b3Band([[-8.6,24.6,-4],[-5,26.2,3.6],[0,25.4,6.6],[5,26.2,3.6],[8.6,24.6,-4]],.55,.4,(p,o)=>o.set(p[0],.3,p[2])),'#6a5434')
  // sash: wide dark red, darker edges, knot at the left hip (-X front)
  r3b3Put(B,C,M.silk,r3b3Shell([[8.55,-8.7],[8.85,-8.2],[8.5,-4.8],[8.25,-1.6],[7.85,-.8]],lo?18:32,0,6.2832,1,.76),(x,y,z,c)=>c.set(y<-8||y>-1.5?'#4a1420':sashC),true)
  {const a=-.62,r=9.2,kx=Math.sin(a)*r,kz=Math.cos(a)*r*.76
   r3b3Put(B,C,M.silk,r3b3Ell(2.1,2.3,1.7,10,8).translate(kx,-4.6,kz+.3),'#7a2432',true)
   for(const s of [1,-1])r3b3Put(B,C,M.silk,new THREE.TorusGeometry(2.4,.95,6,12,Math.PI*1.25).rotateZ(s>0?-.2:Math.PI+.2).rotateY(a).translate(kx+s*1.8,-4.2,kz),sashC,true)
   const piv=new THREE.Group();piv.position.set(kx,-5.8,kz+.6);piv.rotation.set(-.2,a*.6,0);C.add(piv);D.tailPiv=piv
   r3bCape(rig,piv,{x:.6,y:0,z:0,len:33,wTop:3.0,wBot:2.6,cols:2,rows:lo?5:8,belly:0,top:sashC,bottom:'#5a1824',hem:'#2a0c12',swing:.05,sw:.32,amp:.55})
   r3bCape(rig,piv,{x:-1.4,y:-.4,z:-.6,len:27,wTop:2.8,wBot:2.4,cols:2,rows:lo?4:7,belly:0,top:sashC,bottom:'#5a1824',hem:'#2a0c12',swing:.05,sw:.36,amp:.6})}
  // jade fish token at the front right
  {const a=.5,r=8.9,x=Math.sin(a)*r,z=Math.cos(a)*r*.76+.5
   r3b3Put(B,C,M.silk,r3b3Band([[x,-8.4,z],[x+.1,-11,z+.3],[x+.15,-13.4,z+.4]],.45,.3,(p,o)=>o.set(0,0,1)),'#c83a4a')
   r3b3Put(B,C,M.jade,r3b3Ell(1.25,2.5,.55,10,8).translate(x+.15,-15.6,z+.45),'#7fb898')
   const fin=new THREE.ConeGeometry(1.3,1.8,3).scale(1,1,.3).rotateZ(Math.PI).translate(x+.15,-18.6,z+.45)
   r3b3Put(B,C,M.jade,fin,'#6aa486')
   r3b3Put(B,C,M.silk,K.tassel(3.4,.45,8).translate(x+.15,-19.4,z+.45),lining)}
  // coiled rope with an iron hook at the right hip
  {const a=1.55,r=9.6,x=Math.sin(a)*r,z=Math.cos(a)*r*.76
   for(let i=0;i<3;i++)r3b3Put(B,C,M.straw,new THREE.TorusGeometry(2.6-i*.15,.42,6,16).rotateY(Math.PI/2).translate(x+.2+i*.35,-11.5+i*.25,z-.6+i*.2),'#8a7650')
   r3b3Put(B,C,M.iron,K.tube([[x+.9,-13.8,z-.6],[x+1.1,-16.6,z-.6],[x+1.1,-18.4,z+.4],[x+1.0,-17.8,z+1.6],[x+1.0,-16.6,z+1.8]],.32,{sides:6,segs:12}),'#3a3838')}
 }
 // ---- the wide bamboo hat (douli) hung on the back: reads as a disc behind the shoulders from above ----
 {
  const hat=new THREE.Group();hat.position.set(0,12,-12.2);hat.rotation.x=.3;rig.chest.add(hat);D.hat=hat;hat.userData.r3rAnchor=true
  const hp=K.lathe([[21.6,-.45],[22.1,0],[18.6,1.4],[12,3.4],[5,5.3],[1.4,6.2],[0,6.45]],lo?20:36)
  r3b3Put(B,hat,M.straw,hp.rotateX(-Math.PI/2),(x,y,z,c)=>{const r=Math.hypot(x,y);c.set(r>21?'#4a3a24':Math.floor(r/1.4)%2?'#b8a070':'#a08a5a')},true)
  r3b3Put(B,hat,M.straw,new THREE.TorusGeometry(22,.42,5,lo?20:40).translate(0,0,.2),'#4a3a24')
  r3b3Put(B,hat,M.lac,r3b3Ell(1.2,1.2,.9,8,6).translate(0,0,-6.5),'#3a2a1c')
 }
 // ---- head: neck, sculpted face (kit head2), hair cap, double-looped bun, silver lotus-bud hairpin ----
 const HK=K.headKit({set:S,lod,sex:'f',age:.42,build:.3,skin:'#e6c8b0',iris:'#2a1418',brow:'#1a1414',lip:'#a04050',blush:'#d89a8e',
  open:.36,tilt:.21,hollow:.22,cheek:1.08,chin:.8,eyes:'paint',seed:31,
  // wave 8 face: phoenix eyes, arched brows, a knowing smirk, red lip tint, beauty mole, a lotus-petal huadian
  eye:'phoenix',wing:1.2,browStyle:'arched',expr:'smirk',makeup:'red',mole:'L',mark:'#ff8fc8',markStyle:'petal',
  hair:'#1a1414',hairline:'round',fringe:'curtain',sideburns:.5})
 D.HK=HK
 {
  const Hd=rig.head,hs=1.42,G=HK.group
  G.scale.setScalar(hs);G.position.set(0,0,0);Hd.add(G)
  for(const m of [HK.head,HK.eyes,HK.lids])if(m){m.castShadow=true;D.meshes.push(m)}
  r3b3Put(B,Hd,M.skin,r3b3Cyl(2.05,2.45,7.4,12).translate(0,-1.2,-.6))
  const geo=HK.geo,P=geo.userData.P
  const cap=K.fringe?K.merge([K.hairCap(geo,{lod}),K.fringe(geo,{lod,seed:31,len:.8})],{dispose:true}):K.hairCap(geo,{line:'mid',lod})
  const hairG=new THREE.Group();hairG.scale.setScalar(hs);Hd.add(hairG);hairG.userData.r3rAnchor=true
  r3b3Put(B,hairG,M.hair,cap,'#ffffff',true)
  const top=P.h*1.0
  // bun base + two standing loops, a little back from the crown
  r3b3Put(B,hairG,M.hair,K.topknot({r:1.9,style:'bun',h:2.4,segs:lo?12:20}).translate(0,top-.6,-1.1),'#ffffff',true)
  for(const s of [1,-1])r3b3Put(B,hairG,M.hair,new THREE.TorusGeometry(2.25,.82,lo?6:10,lo?12:22).rotateY(Math.PI/2+s*.5).rotateZ(s*.32).translate(s*1.15,top+3.6,-1.3),'#ffffff',true)
  r3b3Put(B,hairG,M.hair,r3b3Ell(1.15,1.0,1.15,10,8).translate(0,top+1.5,-1.2),'#ffffff')
  // the hairpin through the loops: silver rod, lotus-bud tip, a short pink tassel
  const pin=new THREE.Group();pin.position.set(0,top+2.0,-1.2);pin.rotation.set(0,.25,-.18);hairG.add(pin);pin.userData.r3rAnchor=true
  r3b3Put(B,pin,M.steel,K.hairpin({len:10.5,r:.17,head:'plain'}).translate(-.6,0,0),'#e4e8ec')
  r3b3Put(B,pin,M.bud,K.lathe([[0,-1],[.55,-.5],[.7,.3],[.4,1.1],[0,1.6]],10).rotateZ(Math.PI/2).translate(-6.9,0,0),(x,y,z,c)=>c.set(x<-7.6?'#ffe0ee':'#f48cbc'))
  r3b3Put(B,pin,M.silk,K.tassel(2.4,.32,6).translate(-6.4,-.2,0),lining)
  // two side locks: dynamic ribbons from the temples (static on low quality)
  if(lo){
   const roots=[]
   for(const s of [1,-1])roots.push({p:[s*P.w*.48,P.h*.62,P.d*.12],d:[s*.08,-1,.12],len:P.h*2.2,w:1.1})
   r3b3Put(B,hairG,M.hairC,K.strands({roots,segs:5,gravity:.05,taper:.35,center:[0,P.h*.5,0]}),'#ffffff')
  }else D.locks=[[1,P],[-1,P]]
  D.hsc=hs
 }
 // ---- oar arm (+X): wide sleeve lined in lotus pink, white inner cuff, gripping hand ----
 {
  const A=rig.armR,Fr=foreR
  r3b3Put(B,A,M.silk,new THREE.SphereGeometry(4.6,14,8,0,6.2832,0,Math.PI*.55).scale(1,.7,1).translate(0,.3,0),teal,true)
  r3b3Put(B,A,M.silk,r3b3Shell([[5.6,-17.4],[5.1,-11],[4.6,-4],[4.3,.4]],lo?12:18,0,6.2832),teal,true)
  r3b3Put(B,Fr,M.silk,r3b3Cyl(2.05,2.35,13,10).translate(0,-6.6,0),white)
  r3b3Put(B,Fr,M.silk,r3b3Cyl(2.15,2.15,2.4,10).translate(0,-12.6,0),tealK)
  const bag=(rT,rB,h)=>{const g=K.skirt({rTop:rT,rBot:rB,h,segs:lo?14:24,rows:lo?4:8,folds:7,depth:.6,bell:.9,sx:.55,sz:1})
   const p=g.attributes.position;for(let i=0;i<p.count;i++){const z=p.getZ(i),y=p.getY(i),v=-y/h;p.setY(i,y-v*v*(4.2-z*.42))}
   g.computeVertexNormals();return g}
  r3b3Put(B,slvR,M.silk,bag(5.8,10,18),(x,y,z,c)=>c.set(y<-17.2+z*.3?tealK:y<-13+z*.3?lake:teal),true)
  r3b3Put(B,slvR,M.silk,bag(5.5,9.6,17.6),lining)
  const hg=K.hand({side:'L',pose:'grip',len:8.6,female:true,lod,gripR:1.15})
  const gp=hg.userData&&hg.userData.grip?hg.userData.grip.p:[-2.2,-5.2,0]
  r3b3Put(B,Fr,M.skin,hg.translate(0,-13.4,0))
  Fr.add(rig.weapon);rig.weapon.position.set(gp[0],gp[1]-13.4,gp[2])
 }
 // ---- left arm (-X): the sleeve knotted back to the elbow, bare-cuffed forearm with a dark wrap, relaxed hand ----
 {
  const A=rig.armL,Fl=foreL
  r3b3Put(B,A,M.silk,new THREE.SphereGeometry(4.6,14,8,0,6.2832,0,Math.PI*.55).scale(1,.7,1).translate(0,.3,0),teal,true)
  r3b3Put(B,A,M.silk,r3b3Shell([[5.4,-16.6],[6.3,-14.2],[5.6,-9],[4.7,-3],[4.3,.4]],lo?12:18,0,6.2832),(x,y,z,c)=>c.set(y<-15.6?lining:teal),true)
  r3b3Put(B,A,M.silk,r3b3Ell(2.6,2.1,2.2,10,8).translate(-3.6,-13.6,1.6),tealD,true)
  r3b3Put(B,A,M.silk,K.panel({w:4.2,h:9,sw:3,sh:4,folds:2,depth:.5,flare:.5}).rotateY(-1.2).translate(-5.4,-14.2,1.4),(x,y,z,c)=>c.set(y<-7?lining:teal))
  r3b3Put(B,Fl,M.silk,r3b3Cyl(1.95,2.3,12,10).translate(0,-6,0),white,true)
  r3b3Put(B,Fl,M.leather,r3b3Cyl(2.1,2.2,4.6,10).translate(0,-10.6,0),tealK)
  for(const y of [-9,-10.6,-12.2])r3b3Put(B,Fl,M.leather,new THREE.TorusGeometry(2.18,.16,4,14).rotateX(Math.PI/2).translate(0,y,0),'#3a2a24')
  r3b3Put(B,Fl,M.skin,K.hand({side:'R',pose:'relaxed',len:8.4,female:true,lod}).translate(0,-13,0))
 }
 // ---- the oar-glaive "Last Crossing" (grip at the origin, blade toward +Z) ----
 {
  const W=rig.weapon
  r3b3Put(B,W,M.lac,r3b3Cyl(1.05,1.15,84,lo?8:12).rotateX(Math.PI/2).translate(0,0,-28),'#1e1a18',true)
  for(const z of [-69.4,-40,-9,10.6])r3b3Put(B,W,M.steel,r3b3Cyl(1.42,1.42,z<-60?1.6:1.1,lo?8:12).rotateX(Math.PI/2).translate(0,0,z),'#cdd4d8')
  r3b3Put(B,W,M.steel,new THREE.ConeGeometry(1.2,2.6,lo?8:12).rotateX(-Math.PI/2).translate(0,0,-71.4),'#cdd4d8')
  for(let i=0;i<6;i++)r3b3Put(B,W,M.silk,new THREE.TorusGeometry(1.2,.3,5,12).translate(0,0,11.6+i*.55),'#a01e26')
  r3b3Put(B,W,M.silk,K.tassel(5,.6,8).translate(0,-1.2,12.4),'#a01e26')
  r3b3Put(B,W,M.steel,r3b3Blade(13.6,36.4,6.2,1.5,lo?10:18,lo?6:10),null,true)
  for(const s of [1,-1])r3b3Put(B,W,M.glow,new THREE.BoxGeometry(.5,.12,27).translate(0,s*.62,31.5),'#ffffff')
  const mk=new THREE.Object3D();mk.position.set(0,0,32);W.add(mk);D.oarHead=mk
 }
 r3b3Flush(B,D,ink)
 // straw strips at the back of the cape (rig.capes: fast short wave) — kit material instead of the toon cloth
 for(const x of [-3.2,3.2])r3bCape(rig,rig.chest,{x,y:4.6,z:-10.6,len:11,wTop:6.2,wBot:7,cols:3,rows:lo?3:4,belly:.6,jag:1.2,
  top:'#a89060',bottom:'#7a6440',hem:'#5e4c30',swing:.08,sw:.8,amp:.7})
 for(const cp of rig.capes){cp.mesh.material=cp.cols===3?M.strawV:M.sashV;cp.mesh.userData.noInk=true}
 // ---- verlet side locks (anchored on the head; the kit simulates in world space, so lengths scale by rig.scale) ----
 if(D.locks){
  const P=D.locks[0][1],hs=D.hsc,colC=[{obj:rig.chest,r:9.4*sc,a:[0,10,1],b:[0,22,1]}]
  for(const [s] of D.locks){
   const C=K.cloth({anchor:rig.head,cols:1,rows:6,material:M.hairC,width:1.05,taper:.7,gravity:540,damp:.9,stiff:.08,wind:.5,colliders:colC,side:[1,0,0],
    rest:(c,r,out)=>{const v=r/6;out[0]=s*(P.w*.5*hs+.2+v*1.4);out[1]=P.h*.58*hs-v*24;out[2]=.4+v*3.4}})
   for(let i=0;i<C.cL.length;i++)C.cL[i]*=sc
   C.width*=sc;C.snap*=sc
   if(C.mesh){C.mesh.castShadow=false;C.mesh.userData.noInk=true}
   D.cloths.push(C)
  }
 }
 // ---- five lotus petals of water (one instanced draw under rig.fx, world units) ----
 {
  const g=new THREE.SphereGeometry(1,10,6,0,Math.PI*2,0,Math.PI*.5).scale(1.5,.45,3.2).translate(0,0,1.6)
  const mat=new THREE.MeshBasicMaterial({color:new THREE.Color(pink),transparent:true,opacity:.5,depthWrite:false,fog:false,toneMapped:false,
   blending:THREE.AdditiveBlending,side:THREE.DoubleSide})
  const inst=new THREE.InstancedMesh(g,mat,5);inst.frustumCulled=false;inst.renderOrder=3
  rig.fx.add(inst);D.pet=inst;D.petMat=mat;D.petGeo=g
 }
 D.ready=true
}

// ---------- poses (channels as in r3bosses.js; personality: amused, unhurried, weight on one hip) ----------
function r3b3Pose(rig,T,t){
 const mv=rig.speed,k=rig.k,sd=rig.seed,E=r3bEase,X=r3bMix
 const tap=Math.pow(Math.max(0,Math.sin(t*2.3+sd)),14)
 T[r3bBOB]=Math.sin(t*1.1+sd)*.7+Math.abs(Math.sin(t*4.4+sd))*1.1*mv
 T[r3bLEAN]=.1*mv;T[r3bROLL]=.045*(1-mv)+Math.sin(t*.7+sd)*.014
 T[r3bHX]=.04+Math.sin(t*.5+sd)*.03;T[r3bTW]=-.1+Math.sin(t*.41+sd)*.05
 T[r3bARX]=-.22+mv*.12;T[r3bARZ]=.2
 T[r3bALX]=.06;T[r3bALZ]=.26
 T[r3bWA]=1.12-mv*.18+tap*.07;T[r3bORB]=0;T[r3bGL]=0
 if(rig.mode===1){         // charge wind-up: the oar levelled like a lance, coiled back
  const q=E(k)
  T[r3bLEAN]=-.08*q;T[r3bBOB]=-3*q;T[r3bTW]=X(-.1,.38,q);T[r3bROLL]=0
  T[r3bARX]=X(-.22,-1.05,q);T[r3bARZ]=X(.2,.08,q);T[r3bWA]=X(1.12,.03,q);T[r3bALX]=X(.08,-.7,q);T[r3bALZ]=X(.44,.2,q);T[r3bGL]=.45*q
 }else if(rig.mode===2){   // lunge: lean 14 degrees, the blade straight out, cape streaming
  T[r3bLEAN]=.245;T[r3bBOB]=-2.5;T[r3bTW]=-.2;T[r3bROLL]=0
  T[r3bARX]=-1.4;T[r3bARZ]=.04;T[r3bWA]=0;T[r3bALX]=.75;T[r3bALZ]=.4;T[r3bGL]=.6
 }else if(rig.mode===3){   // whirl wind-up: two big circles with the oar overhead, then it rises blade-up (k > .7)
  const q=E(k),up=E(Math.max(0,Math.min(1,(k-.62)/.3)))
  T[r3bSPIN]=12.566*q
  T[r3bARX]=X(X(-.22,-2.2,E(Math.min(1,k/.25))),-2.95,up);T[r3bARZ]=X(.55,.12,up)
  T[r3bWA]=X(X(1.12,-.18,E(Math.min(1,k/.25))),-1.5,up)
  T[r3bALX]=X(-1.0,-.5,up)*E(Math.min(1,k/.25));T[r3bALZ]=X(.75,.4,up)
  T[r3bBOB]=2.4*q;T[r3bLEAN]=-.08*q;T[r3bROLL]=-.06*q*(1-up);T[r3bTW]=0;T[r3bHX]=-.1*q
  T[r3bORB]=q;T[r3bGL]=q
 }else if(rig.mode===4){   // release: the blade slams into the water before her
  const f=E(Math.min(1,k/.2)),q=1-k
  T[r3bARX]=X(-2.95,-1.25,f);T[r3bARZ]=.1;T[r3bWA]=X(-1.5,1.3,f)
  T[r3bALX]=X(-.5,.5,f);T[r3bALZ]=.45
  T[r3bLEAN]=.3*f*q+.05;T[r3bBOB]=-5*f*q;T[r3bTW]=-.25*q;T[r3bHX]=.12*f
  T[r3bORB]=1;T[r3bGL]=q
 }
}

// ---------- per-frame (after r3bApply wrote the joints; zero allocation) ----------
function r3b3Update(rig,dt,t){
 const D=rig.b3;if(!D||!D.ready)return
 const P=rig.pose,mode=rig.mode,k=rig.k,dying=rig.dying>=0,E=r3bEase,Tm=r3b3T()
 // elbows: eased like the pose channels; the weapon pitch compensates for the forearm
 let eR=-.5,eL=-.85,zL=1.05
 if(mode===1){const q=E(k);eR=-.5+.28*q;eL=-.95+.4*q;zL=1.25-.8*q}
 else if(mode===2){eR=-.08;eL=-.3;zL=.3}
 else if(mode===3){const q=E(Math.min(1,k/.25));eR=-.5+.38*q;eL=-.95+.5*q;zL=1.25-.85*q}
 else if(mode===4){eR=-.3;eL=-.6;zL=.6}
 const a=dt>0?Math.min(1,dt*(mode===4?22:11)):1
 D.eR+=(eR-D.eR)*a;D.eL+=(eL-D.eL)*a;D.zL+=(zL-D.zL)*a
 const fR=D.foreR,fL=D.foreL
 fR.rotation.set(D.eR,0,0);fL.rotation.set(D.eL,0,D.zL)
 rig.weapon.rotation.x-=D.eR
 // the wide sleeve hangs from the elbow toward the ground
 {fR.updateWorldMatrix(true,false);fR.getWorldQuaternion(Tm.q)
  Tm.v.set(0,-1,0).applyQuaternion(Tm.q).normalize().multiplyScalar(.7);Tm.v.y-=1;Tm.v.normalize()
  Tm.q.invert();Tm.v.applyQuaternion(Tm.q)
  D.slvR.quaternion.setFromUnitVectors(Tm.dn,Tm.v)}
 // hit: the head tilts (rising edge of the hit flash) — she is amused
 if(rig.flashT>0&&!D.fl){D.fl=true;D.ht=.5;D.hs=-D.hs}
 if(!(rig.flashT>0))D.fl=false
 if(D.ht>0){D.ht-=dt;const u=1-Math.max(0,D.ht)/.5,w=Math.sin(Math.min(1,u*4)*1.5708)*(1-u);rig.head.rotation.z=D.hs*.22*w;rig.head.rotation.y+=D.hs*.15*w}
 else rig.head.rotation.z=0
 // death: kneels into the water, the robe pools, the hat slips off her back
 let dk=0
 if(dying){
  dk=Math.min(1,rig.dying/rig.dieLen);const fall=E(Math.min(1,dk/.45))
  const bob=P[r3bBOB],sy=Math.max(.42,(48+bob)/48),wide=1+.4*(1-sy)
  rig.skirt.position.y=-bob;rig.skirt.scale.set(wide,sy,wide)
  D.hat.position.set(0,12-30*fall,-12.2-8*fall);D.hat.rotation.set(.3+1.0*fall,0,.4*fall)
  rig.weapon.rotation.x=r3bMix(rig.weapon.rotation.x,1.45-rig.armR.rotation.x-fR.rotation.x-rig.body.rotation.x,fall)
 }
 // lotus petals: orbit the oar head -> spiral down into the locked spot on the wind-up -> spread on release
 {
  const O=Tm.o,H=rig.height,sc=rig.scale,gp=rig.group.position,e=rig.e
  D.oarHead.updateWorldMatrix(true,false);Tm.h.setFromMatrixPosition(D.oarHead.matrixWorld).sub(gp)
  let tx=0,tz=0
  if(e.to&&mode>=3){tx=e.to.x-gp.x;tz=e.to.y-gp.z}
  else{const yw=rig.yaw;tx=Math.sin(yw)*H;tz=Math.cos(yw)*H}
  const core=46*.8
  for(let i=0;i<5;i++){
   const ph=i/5*6.2832
   let x,y,z,s=sc*1.15,yaw=0,tilt=.5
   const ra=t*1.7+ph,rr=14*sc
   const ox=Tm.h.x+Math.cos(ra)*rr,oy=Tm.h.y+Math.sin(t*2.1+ph)*2*sc,oz=Tm.h.z+Math.sin(ra)*rr
   if(mode===3){
    const u=E(Math.max(0,Math.min(1,(k-.1-i*.05)/.55))),sa=t*5+ph,sr=core*(.35+.65*u)+(1-u)*30*sc
    const cx=Tm.h.x+(tx-Tm.h.x)*u,cz=Tm.h.z+(tz-Tm.h.z)*u
    x=ox+(cx+Math.cos(sa)*sr-ox)*u;z=oz+(cz+Math.sin(sa)*sr-oz)*u;y=oy+(2+Math.sin(u*3.1416)*24*sc-oy)*u
    yaw=-sa;tilt=.5-u*.45;s=sc*(1.15+u*.9)
   }else if(mode===4){
    const sa=t*3+ph,sr=core*(1+k*1.6)
    x=tx+Math.cos(sa)*sr;z=tz+Math.sin(sa)*sr;y=2+k*8;yaw=-sa;tilt=.05;s=sc*2*(1-k*.5)
   }else{x=ox;y=oy;z=oz;yaw=-ra;tilt=.5}
   if(dying){x+=Math.cos(ph+t)*dk*60;z+=Math.sin(ph+t)*dk*60;y+=dk*40;s*=1+dk}
   O.position.set(x,y,z);O.rotation.set(tilt,yaw,0,'YXZ');O.scale.setScalar(Math.max(.001,s));O.updateMatrix()
   D.pet.setMatrixAt(i,O.matrix)
  }
  D.pet.instanceMatrix.needsUpdate=true
  const gl=Math.max(0,P[r3bGL])
  D.petMat.opacity=Math.min(.85,(.42+.3*gl)*(mode===4?1-k*k:1))*D.fadeA*(dying?1-dk*.8:1)
 }
 for(let i=0;i<D.cloths.length;i++)D.cloths[i].update(dt)
}
// Hit flash = a pale-pink mix <= .36 (never a white-out); frost tint while slowed; rim and pink emissives swell with the cast.
function r3b3Fx(rig,f,chill,glow){
 const D=rig.b3;if(!D)return
 const S=D.S,M=D.M
 if(f>0)S.flash(f*.36,'#ffe0ee');else if(chill>0)S.flash(.16,'#9fd8ff');else S.flash(0)
 if(Math.abs(glow-D.glow)>.004||glow===0&&D.glow!==0){
  D.glow=glow
  const c=r3b3T().c.set('#ffd0e6').lerp(D.rimHot,glow*.8);S.rim(c,.5+glow*.6)
  M.glow.emissiveIntensity=.8+glow*.9;M.bud.emissiveIntensity=.35+glow*.8
  const hm=D.HK&&D.HK.head&&D.HK.head.material;if(hm&&hm.emissive)hm.emissiveIntensity=.9+glow*1.4
  const em=D.HK&&D.HK.eyes&&D.HK.eyes.material;if(em&&em.emissive)em.emissiveIntensity=1.2+glow*1.4
 }
}
function r3b3Fade(rig,a){const D=rig.b3;if(!D)return;D.fadeA=a;D.S.fade(a)}
function r3b3Dispose(rig){
 const D=rig.b3;if(!D)return
 for(const C of D.cloths)C.dispose()
 D.cloths.length=0
 if(D.pet){D.pet.parent&&D.pet.parent.remove(D.pet);D.petGeo.dispose();D.petMat.dispose();if(D.pet.dispose)D.pet.dispose()}
 D.S.dispose();if(D.ink)D.ink.dispose()
 rig.b3=null
}
const r3b3Art={build:r3b3Build,pose:r3b3Pose,update:r3b3Update,fx:r3b3Fx,fade:r3b3Fade,dispose:r3b3Dispose}
if((r3b3On||window.r3b3Force)&&!window.r3b3Off&&typeof r3Art==='object'&&window.THREE)r3Art.bosses.boss3=r3b3Art
