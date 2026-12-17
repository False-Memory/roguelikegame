// r3boss5.js — Iron Banner Marshal Yan Tieshan, "the General Who Never Went Home" (stage-5 boss, look 'boss5'),
// high-detail model. Prefix r3b5. Registers r3Art.bosses.boss5 = {build, pose, update, fx, fade, dispose} per the BOSS ART
// CONTRACT in r3bosses.js (rig joints body > chest > head / armR > weapon / armL, pose channels; flash, stun, charge and
// the death timing stay in r3bosses.js). Model units = rig units (100 tall, feet y 0, +Z forward, armR = glaive arm at +X).
// Design (EXPANSION-STAGES.md 5.5): frontier marshal, ~50, sun-dark, square black beard with grey streaks, scar over the
// left brow, faint turquoise eyes. Deep crimson war robe falling to the shins under a full iron lamellar cuirass laced in
// crimson, gilded bronze heart-mirror with a turquoise stone, beast-head bronze-rimmed pauldrons (5 lames), lamellar
// tassets to the knees, studded leather bracers, greaves; dark leather belt with 7 bronze plaques and a tiger buckle,
// sheathed dao, seal pouch and drum stick; long faded-crimson campaign cloak dusted with sand (3 verlet panels, torn
// hem); TWO black command banners with a turquoise border and a gold 关 on poles rising from a back frame (the
// silhouette key); tall iron helmet with turquoise enamel bands, crimson horsehair plume, lamellar neck guard, cheek
// guards open. Weapon: the crescent glaive "Gatekeeper" (dark shaft, bronze ferrules, cloud-scroll guard, red tassel,
// broad curved steel blade with a turquoise fuller line, spike butt). Emissive only in the boss colour.
// Motion: idle — glaive grounded, banners rippling, scans the horizon; charge — two-handed levelled glaive, lean 18 deg;
// cavalry wind-up — glaive raised straight up, war-drum glow pulses (k .5 / .85), 4 spectral rider banners gather;
// release — sweeps the glaive down the lanes and the banners dash away. Enrage (<50% hp): one cloak panel torn away,
// eyes brighter, turquoise flames lick the banner edges. Death: plants the glaive and stays standing, dissolving into
// blown sand, the banners last.
const r3b5On=true   // gate: false = the generic tinted general from r3bosses.js
const r3b5Tex={}
let r3b5Tmp=null
function r3b5T(){
 if(!r3b5Tmp)r3b5Tmp={q:new THREE.Quaternion(),up:new THREE.Vector3(0,1,0),c:new THREE.Color(),c2:new THREE.Color(),v:new THREE.Vector3(),
  n:new THREE.Vector3(),s:new THREE.Vector3(),a:new THREE.Vector3(),b:new THREE.Vector3(),m:new THREE.Matrix4(),e:new THREE.Euler(),
  q2:new THREE.Quaternion(),q3:new THREE.Quaternion(),p3:[0,0,0],n3:[0,0,0]}
 return r3b5Tmp
}
const r3b5R=i=>{const s=Math.sin(i*12.9898+4.17)*43758.5453;return s-Math.floor(s)}
// ---------- geometry helpers (build time only) ----------
function r3b5Paint(g,col){
 const p=g.attributes.position,n=p.count,a=new Float32Array(n*3),c=r3b5T().c
 if(typeof col==='string')c.set(col)
 for(let i=0;i<n;i++){
  if(typeof col==='function')col(p.getX(i),p.getY(i),p.getZ(i),c)
  a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b
 }
 g.setAttribute('color',new THREE.BufferAttribute(a,3))
 return g
}
// part list per (anchor, material) -> one merged mesh each at the end
function r3b5Put(B,an,mat,g,col,ink){
 if(col!=null)r3b5Paint(g,col)
 if(g.attributes.uv===undefined)g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2))
 const k=an.uuid+'|'+mat.uuid
 let e=B.get(k);if(!e){e={an,mat,list:[],ink:false};B.set(k,e)}
 e.list.push(g);if(ink)e.ink=true
 return g
}
function r3b5Flush(B,D,ink){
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
const r3b5Ell=(rx,ry,rz,w=10,h=8)=>new THREE.SphereGeometry(1,w,h).scale(rx,ry,rz)
const r3b5Cyl=(rt,rb,h,s=10,open=false)=>new THREE.CylinderGeometry(rt,rb,h,s,1,open)
// ring shell around +Y; prof [[r,y]...] bottom -> top; a0/a1 angle range (0 = +Z front, PI/2 = +X)
function r3b5Shell(prof,seg,a0,a1,sx=1,sz=1){
 const rows=prof.length,pos=[],uv=[],idx=[]
 for(let j=0;j<rows;j++){
  const r=prof[j][0],y=prof[j][1]
  for(let i=0;i<=seg;i++){const u=i/seg,a=a0+(a1-a0)*u;pos.push(Math.sin(a)*r*sx,y,Math.cos(a)*r*sz);uv.push(u,j/(rows-1))}
 }
 for(let j=0;j<rows-1;j++)for(let i=0;i<seg;i++){const a=j*(seg+1)+i,b=a+seg+1;idx.push(a,a+1,b,b,a+1,b+1)}
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals()
 if(Math.abs(a1-a0)>6.28){const nr=g.attributes.normal,T=r3b5T()
  for(let j=0;j<rows;j++){const a=j*(seg+1),b=a+seg;T.a.fromBufferAttribute(nr,a).add(T.b.fromBufferAttribute(nr,b)).normalize();nr.setXYZ(a,T.a.x,T.a.y,T.a.z);nr.setXYZ(b,T.a.x,T.a.y,T.a.z)}}
 return g
}
// flat band along a path: width across, thickness along `out` (fn(p,outVec), default radial from the Y axis)
function r3b5Band(pts,w,th,out){
 const T=r3b5T(),n=pts.length,pos=[],idx=[],uv=[]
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
// rod from a to b (radii r0 at a, r1 at b); flat squashes the local X before orienting
function r3b5Rod(a,b,r0,r1,sides=8,flat=1){
 const T=r3b5T()
 T.a.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]);const len=T.a.length();T.a.multiplyScalar(1/len)
 T.q.setFromUnitVectors(T.up,T.a)
 const g=r3b5Cyl(r1,r0,len,sides).scale(flat,1,1)
 T.m.compose(T.v.set((a[0]+b[0])/2,(a[1]+b[1])/2,(a[2]+b[2])/2),T.q,T.s.set(1,1,1))
 return g.applyMatrix4(T.m)
}
// ---------- cached canvases (session caches, like the kit's own textures) ----------
function r3b5Canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
// Command banner: black-brown silk, turquoise border with a thin gold line, gold 关, flame-cut lower edge (alpha).
function r3b5BannerTex(){
 if(r3b5Tex.banner)return r3b5Tex.banner
 const W=160,H=480,cv=r3b5Canvas(W,H),g=cv.getContext('2d')
 g.fillStyle='#1e1a18';g.fillRect(0,0,W,H)
 for(let i=0;i<260;i++){g.fillStyle=`rgba(${r3b5R(i)>.5?60:8},${r3b5R(i)>.5?52:6},44,.12)`;g.fillRect(0,r3b5R(i*3.1)*H,W,1+r3b5R(i*7.7)*2)}
 const bw=15,cut=H-58
 g.fillStyle='#24a898';g.fillRect(0,0,W,bw);g.fillRect(0,0,bw,cut);g.fillRect(W-bw,0,bw,cut)
 g.strokeStyle='#c8a04a';g.lineWidth=3;g.strokeRect(bw+5,bw+5,W-2*bw-10,cut-bw-10)
 g.fillStyle='#d8b050';g.textAlign='center';g.textBaseline='middle'
 g.font='bold 112px "KaiTi","STKaiti","Microsoft YaHei","SimSun",serif'
 g.fillText('关',W/2,H*.36)
 g.fillStyle='#8a1a1a';g.beginPath();g.arc(W/2,H*.64,14,0,6.283);g.fill()
 // flame-tongue lower edge: turquoise teeth with dark centres, the gaps between them cut away (alpha)
 g.fillStyle='#24a898';g.fillRect(0,cut,W,10)
 g.clearRect(0,cut+10,W,H-cut-10)
 const n=5
 for(let i=0;i<n;i++){const x0=i*W/n,x1=(i+1)*W/n
  g.save();g.beginPath();g.moveTo(x0+3,cut+9);g.quadraticCurveTo(x0+W/n*.2,H-8,(x0+x1)/2,H-2);g.quadraticCurveTo(x1-W/n*.2,H-8,x1-3,cut+9);g.closePath();g.clip()
  g.fillStyle='#24a898';g.fillRect(x0,cut,x1-x0,H-cut);g.fillStyle='#1e1a18';g.fillRect(x0+W/n*.32,cut+12,W/n*.36,(H-cut)*.45);g.restore()}
 const t=r3Art.kit.canvasTex(cv,true);t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping
 return r3b5Tex.banner=t
}
// Campaign cloak: faded crimson, fold streaks, sand-dusted lower third, torn hem (alpha). One panel = full u range.
function r3b5CloakTex(){
 if(r3b5Tex.cloak)return r3b5Tex.cloak
 const W=128,H=320,cv=r3b5Canvas(W,H),g=cv.getContext('2d')
 const gr=g.createLinearGradient(0,0,0,H);gr.addColorStop(0,'#4a2420');gr.addColorStop(.5,'#5a2c24');gr.addColorStop(.7,'#6a4430');gr.addColorStop(.9,'#8a6a48');gr.addColorStop(1,'#9a7a54')
 g.fillStyle=gr;g.fillRect(0,0,W,H)
 for(let i=0;i<22;i++){const x=r3b5R(i*5.3)*W,w=3+r3b5R(i*2.2)*8;g.fillStyle=`rgba(20,8,6,${.08+r3b5R(i)*.12})`;g.fillRect(x,0,w,H)}
 for(let i=0;i<160;i++){const x=r3b5R(i*1.7)*W,y=H*(.55+r3b5R(i*9.1)*.45);g.fillStyle=`rgba(200,170,120,${.05+r3b5R(i*3.3)*.12})`;g.fillRect(x,y,2+r3b5R(i)*6,1+r3b5R(i*4.4)*3)}
 g.fillStyle='rgba(30,10,8,.35)';g.fillRect(0,0,W,6)
 // torn hem
 g.globalCompositeOperation='destination-out';g.beginPath();g.moveTo(0,H)
 for(let x=0;x<=W;x+=8){const d=10+r3b5R(x*.37)*34+(r3b5R(x*.91)>.8?26:0);g.lineTo(x,H-d)}
 g.lineTo(W,H);g.closePath();g.fill()
 for(let i=0;i<5;i++){g.beginPath();g.ellipse(r3b5R(i*6.1)*W,H*(.62+r3b5R(i*2.9)*.25),2+r3b5R(i)*3,3+r3b5R(i*8)*5,0,0,6.283);g.fill()}
 g.globalCompositeOperation='source-over'
 const t=r3Art.kit.canvasTex(cv,true);t.wrapS=t.wrapT=THREE.ClampToEdgeWrapping
 return r3b5Tex.cloak=t
}
// Spectral rider's banner (sprite): a soft glowing pennant on a pole.
function r3b5FlagTex(){
 if(r3b5Tex.flag)return r3b5Tex.flag
 const W=64,H=128,cv=r3b5Canvas(W,H),g=cv.getContext('2d')
 g.shadowColor='#ffffff';g.shadowBlur=10
 g.strokeStyle='rgba(255,255,255,.9)';g.lineWidth=3;g.beginPath();g.moveTo(18,8);g.lineTo(18,124);g.stroke()
 g.fillStyle='rgba(255,255,255,.75)';g.beginPath();g.moveTo(19,12);g.lineTo(54,16);g.lineTo(46,34);g.lineTo(56,52);g.lineTo(19,56);g.closePath();g.fill()
 const t=new THREE.CanvasTexture(cv)
 return r3b5Tex.flag=t
}
// back-face ink shell that fades with the set (as in r3boss0)
function r3b5Ink(S,color,thick){
 const m=new THREE.MeshBasicMaterial({color:new THREE.Color(color),side:THREE.BackSide})
 m.onBeforeCompile=sh=>{
  sh.uniforms.r3rFade=S.u.fade
  sh.vertexShader=sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\n transformed+=normalize(normal)*'+thick.toFixed(2)+';')
  sh.fragmentShader=sh.fragmentShader.replace('void main() {','uniform float r3rFade;\nvoid main() {\n if(r3rFade<0.999){ float r3rN=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(0.06711056,0.00583715)))); if(r3rN>=r3rFade) discard; }')
 }
 m.customProgramCacheKey=()=>'r3b5Ink'+thick
 return m
}
// sprite material (own, disposed by r3b5Dispose)
function r3b5Sprite(map,color,opacity,add){
 return new THREE.SpriteMaterial({map,color:new THREE.Color(color),transparent:true,opacity,depthWrite:false,fog:false,toneMapped:false,
  blending:add?THREE.AdditiveBlending:THREE.NormalBlending})
}

// ---------- build ----------
function r3b5Build(rig){
 const K=r3Art.kit
 if(!K||!K.headKit)throw new Error('r3kit v2 missing')
 const q=(typeof r3Gfx==='object'&&r3Gfx.quality)||'high',lo=q==='low',hi=q==='high'
 const sc=rig.scale,turq='#40e8d0',T=r3b5T()
 rig.kind='boss5'
 rig.em=[0,0,0];rig.glowK=.45;rig.flashK=.1;rig.pulseK=.07;rig.hover=0
 const S=K.set({rim:'#c8fff4',lod:'run',rimStrength:.7,rimPower:2.8})   // 1.4x: reads on the bright stage-5 sand
 const SB=K.set({rim:'#c8fff4',lod:'run',rimStrength:.35,rimPower:2.8})   // banners: fade last on death
 const D={S,SB,meshes:[],cloths:[],cloaks:[],banners:[],eR:-.5,eL:-.35,fadeA:1,ht:0,fl:false,glow:-1,enr:false,laneTw:0,lx:1,lz:0,
  hotRim:new THREE.Color(turq),coolRim:new THREE.Color('#c8fff4')}
 rig.b5=D
 const PT=K.tex('plate',{color:'#3c3c44',color2:'#8a1a1a',color3:'#a82a24',lod:'run'})
 const M={
  robe:S.mat('matte',{color:'#ffffff',vc:true,side:'double'}),
  plate:S.mat('metal',{color:'#ffffff',map:PT.map,normalMap:PT.normalMap,rough:.62,metal:.55,env:.55,normal:1.1}),
  iron:S.mat('metal',{color:'#ffffff',vc:true,finish:'hammered',rough:.55,metal:.8,env:.6}),
  bronze:S.mat('metal',{color:'#ffffff',vc:true,finish:'engraved',rough:.42,metal:.9,env:.75}),
  steel:S.mat('metal',{color:'#ffffff',vc:true,finish:'polished',rough:.36,metal:.85,env:1}),
  leather:S.mat('leather',{color:'#ffffff',vc:true}),
  wood:S.mat('lacquer',{color:'#ffffff',vc:true,satin:true,rough:.5,env:.4}),
  glaze:S.mat('lacquer',{color:'#2aa898',satin:true,rough:.3,env:.6,emissive:turq,glow:.05}),
  gem:S.mat('gem',{color:'#ffffff',vc:true,emissive:turq,glow:.4,rough:.25,env:.6}),
  glow:S.mat('glow',{color:turq,emissive:turq,glow:1}),
  skin:S.mat('skin',{color:'#b08060'}),
  hair:S.mat('hair',{color:'#ffffff',vc:true,rough:.62}),
  red:S.mat('matte',{color:'#9a1a18',side:'double'}),
  cloak:S.mat('linen',{color:'#ffffff',map:r3b5CloakTex(),side:'double'}),
  banner:SB.mat('matte',{color:'#ffffff',map:r3b5BannerTex(),side:'double',sheenK:.25})
 }
 M.cloak.alphaTest=.5;M.banner.alphaTest=.5
 D.M=M
 const ink=lo?null:r3b5Ink(S,'#120c0a',.55)
 D.ink=ink
 const B=new Map()
 // ---- joints ----
 rig.skirt=new THREE.Group();rig.body.add(rig.skirt)
 rig.chest.position.set(0,56,0)
 rig.head.position.set(0,26.6,.7);rig.head.scale.setScalar(1.3)
 rig.armR.position.set(14.4,22.2,-.4);rig.armL.position.set(-14.4,22.2,-.4)
 const foreR=new THREE.Group();foreR.position.set(0,-17,0);rig.armR.add(foreR);rig.foreR=foreR
 const foreL=new THREE.Group();foreL.position.set(0,-17,0);rig.armL.add(foreL);D.foreL=foreL
 foreR.add(rig.weapon);rig.weapon.position.set(0,-15.2,0)
 const crim='#6a1a1a',crimD='#3e0e0e',ironC='#34343a',bronzeC='#b08a48',gild='#c8a050',leatherC='#2a1e18',woodC='#2a1e18'
 const robePaint=(x,y,z,c)=>{c.set(crim);if(y<20)c.lerp(T.c2.set('#7a5a40'),Math.min(1,(20-y)/10)*.45);if(y<12.6)c.multiplyScalar(.62)}
 // ---- skirt (counter-leans): crimson war robe to the shins, lamellar tassets to the knees, greaves and boots ----
 {
  const g=K.skirt({rTop:10.2,rBot:15.6,h:40,segs:lo?24:40,rows:lo?6:10,folds:10,depth:.9,bell:1.3,sz:.8})
  r3b5Put(B,rig.skirt,M.robe,g.translate(0,50,0),robePaint,true)
  const rows=lo?4:hi?6:5,cols=lo?18:hi?30:24
  for(const [a0,a1] of [[.16,1.5],[-1.5,-.16],[1.78,4.5]]){
   const pl=K.plates({rows,cols,rTop:11.3,rBot:14.8,h:21,a0,a1,sz:.8,t:.42,bulge:.5,detail:lo?0:1,tilt:.08})
   r3b5Put(B,rig.skirt,M.plate,pl.translate(0,48.6,0),null,true)
   r3b5Put(B,rig.skirt,M.bronze,r3b5Shell([[11.55,47.4],[11.7,49.3]],12,a0,a1,1,.8),bronzeC)
  }
  r3b5Put(B,rig.skirt,M.bronze,r3b5Shell([[11.2,48.8],[11.25,50.4]],lo?16:28,0,6.2832,1,.8),'#8a6a38')
  for(const s of [1,-1]){
   const x=s*6.6
   r3b5Put(B,rig.skirt,M.robe,r3b5Cyl(2.5,2.3,11,10).translate(x,8.5,.6),crimD)
   r3b5Put(B,rig.skirt,M.iron,r3b5Shell([[2.75,4.2],[3.05,8.5],[3.0,13.2]],10,-1.35,1.35).translate(x,0,.9),ironC)
   for(const y of [4.4,13])r3b5Put(B,rig.skirt,M.bronze,r3b5Shell([[3.12,y-.5],[3.12,y+.5]],10,-1.4,1.4).translate(x,0,.9),bronzeC)
   const boot=r3b5Ell(2.7,2.5,4.6,12,8).rotateY(s*.14).translate(x+s*.3,2.1,2.4)
   r3b5Put(B,rig.skirt,M.leather,boot,(px,py,pz,c)=>c.set(py<.7?'#120c0a':leatherC))
   r3b5Put(B,rig.skirt,M.leather,r3b5Ell(1.3,1.1,1.6,8,6).rotateX(-.5).rotateY(s*.14).translate(x+s*.9,2.3,6.6),'#3a2a20')
  }
 }
 // ---- chest: under-robe, lamellar cuirass, iron yoke, heart mirrors, straps, belt, dao, pouch, back frame ----
 {
  const C=rig.chest
  const prof=[[9.4,-6.5],[9.6,-2],[10.8,4],[12.2,10],[13.1,16],[13.3,20],[12.2,23.2],[9.6,25.4],[6.2,26.9],[3.9,27.9]]
  r3b5Put(B,C,M.robe,r3b5Shell(prof,lo?16:28,0,6.2832,1,.72),crim)
  const pl=K.plates({rows:lo?6:hi?10:8,cols:lo?18:hi?30:24,rTop:13.5,rBot:10.4,h:23,t:.42,bulge:.55,detail:lo?0:1,tilt:.06,sz:.74})
  r3b5Put(B,C,M.plate,pl.translate(0,17.8,0),null,true)
  r3b5Put(B,C,M.iron,r3b5Shell([[13.7,17.2],[13.85,20],[12.7,23.4],[10.1,25.6],[6.9,27.0]],lo?16:28,0,6.2832,1,.74),ironC,true)
  r3b5Put(B,C,M.bronze,r3b5Shell([[13.9,16.7],[14.05,18.1]],lo?16:28,0,6.2832,1,.745),gild)
  // crossed collar of the war robe folded out over the yoke (right over left), stand collar at the neck
  r3b5Put(B,C,M.robe,K.lathe([[5.0,25.8],[4.9,27.8],[4.5,29.4]],lo?12:18),crim)
  const lap=(pts,w)=>r3b5Put(B,C,M.robe,r3b5Band(pts,w,.55,(p,o)=>o.set(p[0]*.5,.35,p[2]+2)),(x,y,z,c)=>c.set(crim))
  lap([[4.8,28.6,-1.6],[4.8,27.8,2.6],[2.6,26.4,6.6],[-1.2,24.2,9.5],[-4.8,21.8,10.4]],2.6)
  lap([[-4.8,28.6,-1.6],[-4.8,27.8,2.6],[-2.6,26.4,6.4],[-.3,24.7,8.9]],2.2)
  // heart mirrors (huxinjing): gilded bronze, engraved rings and a tiger-stripe ray band, turquoise stone in front
  for(const f of [1,-1]){
   const z=f*10.05,M4=T.m.makeRotationX(f*-.12+(f<0?Math.PI:0)).setPosition(0,11.5,z)
   const put=(m,g,c)=>r3b5Put(B,C,m,g.applyMatrix4(M4),c)
   put(M.bronze,r3b5Cyl(5,5,.8,lo?16:28).rotateX(Math.PI/2),gild)
   put(M.bronze,new THREE.TorusGeometry(4.6,.38,6,lo?16:28).translate(0,0,.4),'#d8b868')
   put(M.bronze,new THREE.TorusGeometry(2.9,.24,5,lo?12:20).translate(0,0,.4),'#a07a3a')
   if(!lo)for(let i=0;i<10;i++){const a=i/10*6.2832;put(M.bronze,new THREE.BoxGeometry(.5,1.3,.35).rotateZ(a+.4).translate(Math.cos(a)*3.75,Math.sin(a)*3.75,.45),'#8a6430')}
   if(f>0)put(M.gem,r3b5Ell(1.7,1.7,.8,12,8).translate(0,0,.5),'#7ff0dc')
  }
  // leather straps: rib band and over-the-shoulder straps to the mirrors
  r3b5Put(B,C,M.leather,r3b5Shell([[13.0,10.9],[13.0,12.1]],lo?16:28,0,6.2832,1,.745),'#3a2418')
  for(const s of [1,-1]){
   const pts=[[s*2.8,15.8,9.9],[s*5.2,22.4,8.6],[s*7.2,26.4,3.4],[s*7.6,26.6,-2.8],[s*5.6,22.4,-8.8],[s*2.8,15.8,-10.2]]
   r3b5Put(B,C,M.leather,r3b5Band(pts,1.7,.45,(p,o)=>o.set(p[0]*.6,Math.max(0,p[1]-21)*.6,p[2])),'#3a2418')
   if(!lo)r3b5Put(B,C,M.bronze,r3b5Ell(.8,.8,.4,8,6).translate(s*5.2,22.4,9.1),bronzeC)
  }
  // belt: dark leather, 7 bronze plaques with turquoise inlay, tiger-head buckle
  r3b5Put(B,C,M.leather,r3b5Shell([[10.55,-7.2],[10.9,-6.6],[10.95,-2.6],[10.5,-2.0]],lo?16:28,0,6.2832,1,.76),leatherC,true)
  for(let i=0;i<8;i++){if(i===0)continue
   const a=i/8*6.2832,x=Math.sin(a)*11.2,z=Math.cos(a)*11.2*.76
   r3b5Put(B,C,M.bronze,K.roundBox(2.6,2.9,.7,.3,1).rotateY(Math.atan2(x/.58,z)).translate(x,-4.8,z),bronzeC)
   if(!lo)r3b5Put(B,C,M.glaze,new THREE.BoxGeometry(1.1,1.4,.3).rotateY(Math.atan2(x/.58,z)).translate(x*1.035,-4.8,z*1.045))}
  {const z=8.55
   r3b5Put(B,C,M.bronze,K.roundBox(4.8,4.4,1.3,.6,2).translate(0,-4.6,z),gild)
   for(const s of [1,-1]){
    r3b5Put(B,C,M.bronze,r3b5Ell(1.0,1.0,.6,8,6).translate(s*2.1,-2.3,z+.2),gild)
    r3b5Put(B,C,M.bronze,new THREE.BoxGeometry(1.7,.5,.6).rotateZ(-s*.25).translate(s*1.1,-3.5,z+.75),'#8a6430')
    r3b5Put(B,C,M.gem,r3b5Ell(.38,.3,.25,6,4).translate(s*1.1,-4.1,z+.8),'#9ff8e8')
    r3b5Put(B,C,M.bronze,new THREE.ConeGeometry(.35,1.2,5).rotateZ(Math.PI).translate(s*.7,-6.9,z+.7),'#e8d8b0')}
   r3b5Put(B,C,M.bronze,r3b5Ell(1.4,1.1,.9,8,6).translate(0,-5.3,z+.75),'#9a7238')}
  // sheathed dao at the left hip, hilt forward
  {const a=[-10.6,-3.4,4.2],b=[-13.4,-33,-9.6],d=[a[0]-b[0],a[1]-b[1],a[2]-b[2]],l=Math.hypot(d[0],d[1],d[2]),h=[a[0]+d[0]/l*9,a[1]+d[1]/l*9,a[2]+d[2]/l*9]
   r3b5Put(B,C,M.wood,r3b5Rod(a,b,1.35,1.1,8,.55),'#2a1612')
   for(const f of [.04,.5,.96]){const p=[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f,a[2]+(b[2]-a[2])*f],p2=[p[0]+(b[0]-a[0])*.04,p[1]+(b[1]-a[1])*.04,p[2]+(b[2]-a[2])*.04]
    r3b5Put(B,C,M.bronze,r3b5Rod(p,p2,1.5,1.5,8,.62),bronzeC)}
   r3b5Put(B,C,M.bronze,r3b5Rod(a,[a[0]+d[0]/l*.8,a[1]+d[1]/l*.8,a[2]+d[2]/l*.8],2.4,2.4,10,.8),gild)
   r3b5Put(B,C,M.leather,r3b5Rod(a,h,.75,.7,6),'#3a2418')
   r3b5Put(B,C,M.bronze,new THREE.TorusGeometry(1.2,.32,5,12).rotateY(1.2).translate(h[0]+d[0]/l*1.1,h[1]+d[1]/l*1.1,h[2]+d[2]/l*1.1),gild)}
  // seal pouch (right hip) and the war-drum stick tucked at the back
  r3b5Put(B,C,M.leather,r3b5Ell(2.1,3.0,1.4,10,8).rotateY(.9).translate(10.4,-9.6,3.8),'#4a3020')
  r3b5Put(B,C,M.bronze,r3b5Ell(.7,.7,.4,6,4).rotateY(.9).translate(11.3,-8.4,4.8),gild)
  r3b5Put(B,C,M.wood,r3b5Rod([4.6,-1.5,-9.6],[11.6,-17,-6.8],.55,.5,6),'#5a3a24')
  r3b5Put(B,C,M.red,r3b5Ell(1.5,1.5,1.5,8,6).translate(4.2,-.6,-9.8))
  // back frame: two banner poles (wood, bronze sockets and spear finials) on a cross bar
  r3b5Put(B,C,M.wood,r3b5Rod([-6.4,20,-12.8],[6.4,20,-12.8],.65,.65,6),woodC)
  for(const s of [1,-1]){
   const a=[s*4.2,8,-12.6],b=[s*8.6,71,-15.2]
   r3b5Put(B,C,M.wood,r3b5Rod(a,b,.62,.5,lo?6:8),woodC)
   r3b5Put(B,C,M.bronze,r3b5Rod([s*4.9,18.6,-12.8],[s*5.1,21.4,-12.95],.95,.95,8),bronzeC)
   r3b5Put(B,C,M.wood,r3b5Rod([s*8.3,67.4,-15.1],[s*19.4,67.4,-15.1],.38,.34,6),woodC)
   r3b5Put(B,C,M.steel,new THREE.ConeGeometry(.75,3.8,6).translate(b[0]+s*.1,b[1]+2.1,b[2]),'#c8d0d4')
   r3b5Put(B,C,M.red,r3b5Ell(1.25,1.0,1.25,8,6).translate(b[0],b[1]-.3,b[2]))
  }
  // rolled cloak collar across the shoulders
  r3b5Put(B,C,M.robe,K.tube([[-13,23.4,-6.8],[-9,25.6,-10.8],[0,26.4,-12.4],[9,25.6,-10.8],[13,23.4,-6.8]],2.0,{sides:lo?6:8,segs:lo?10:16}),'#4a2420')
  r3b5Put(B,C,M.skin,r3b5Cyl(2.9,3.2,7,lo?8:12).translate(0,27.6,.3))
 }
 // ---- arms: beast-head pauldrons (5 bronze-rimmed lames), crimson sleeves, studded leather bracers, hands ----
 for(const s of [1,-1]){
  const A=s>0?rig.armR:rig.armL,F=s>0?foreR:foreL,c=s*Math.PI/2
  r3b5Put(B,A,M.plate,K.plates({rows:lo?3:5,cols:lo?14:20,rTop:6.3,rBot:8.7,h:15,a0:c-1.95,a1:c+1.95,t:.4,bulge:.5,detail:lo?0:1,tilt:.12}).translate(0,2.4,0),null,true)
  r3b5Put(B,A,M.bronze,r3b5Shell([[9.25,-13.9],[9.05,-12.5]],lo?8:12,c-1.98,c+1.98),bronzeC)
  r3b5Put(B,A,M.bronze,r3b5Shell([[8.1,-7.0],[7.95,-6.1]],lo?8:12,c-1.96,c+1.96),'#8a6a38')
  // beast head over the shoulder cap: bronze dome, brows, turquoise eyes, snout, fangs, swept horns
  r3b5Put(B,A,M.bronze,new THREE.SphereGeometry(1,lo?10:14,lo?6:8,0,6.2832,0,1.75).scale(6.6,4.6,6.2).translate(s*.6,1.2,0),bronzeC,true)
  r3b5Put(B,A,M.bronze,r3b5Ell(1.7,1.4,2.5,8,6).rotateY(c).translate(s*6.4,.2,0),'#c89a54')
  for(const z of [1.7,-1.7]){
   r3b5Put(B,A,M.gem,r3b5Ell(.55,.5,.55,6,4).translate(s*6.1,2.2,z),'#9ff8e8')
   r3b5Put(B,A,M.bronze,new THREE.BoxGeometry(.8,.7,2.2).rotateX(z>0?-.3:.3).translate(s*6.0,3.0,z),'#8a6430')
   r3b5Put(B,A,M.bronze,new THREE.ConeGeometry(.42,1.8,5).rotateZ(Math.PI).translate(s*7.0,-1.8,z*.55),'#e8d8b0')
   if(!lo)r3b5Put(B,A,M.bronze,new THREE.ConeGeometry(.6,3.4,6).rotateZ(-s*.9).rotateX(z>0?.3:-.3).translate(s*4.6,4.8,z*1.4),'#9a7238')
  }
  // sleeve and bracer
  r3b5Put(B,A,M.robe,K.lathe([[4.7,-1],[4.9,-5],[4.5,-11],[4.0,-15.5],[3.9,-17.8]],lo?10:14),crim)
  r3b5Put(B,F,M.robe,r3b5Ell(4.2,3.4,4.2,10,8).translate(0,-.6,0),crim)
  r3b5Put(B,F,M.leather,K.lathe([[3.8,-1.6],[3.95,-4],[3.6,-9.5],[3.1,-13.6],[3.25,-14.6]],lo?10:14),'#3a2418')
  for(const y of [-1.8,-14])r3b5Put(B,F,M.bronze,new THREE.TorusGeometry(y<-5?3.3:3.95,.35,5,lo?12:16).rotateX(Math.PI/2).translate(0,y,0),bronzeC)
  if(!lo)for(let r=0;r<3;r++)for(let i=0;i<5;i++){const a=c+(i-2)*.55,y=-4.2-r*3.6,rr=3.85-r*.25
   r3b5Put(B,F,M.bronze,r3b5Ell(.42,.42,.42,6,4).translate(Math.sin(a)*rr,y,Math.cos(a)*rr),'#d8b868')}
 }
 // hands: the glaive hand is built in weapon space (wrist = weapon origin, the shaft passes through the grip line)
 const hR=K.hand({side:'L',pose:'grip',gripR:1.05,len:8.2,lod:'run'}),gp=hR.userData.grip.p,gx=gp[0],gy=gp[1]
 r3b5Put(B,rig.weapon,M.skin,hR)
 r3b5Put(B,foreL,M.skin,K.hand({side:'R',pose:'fist',len:8.2,lod:'run'}).translate(0,-14.6,0))
 // ---- the crescent glaive "Gatekeeper" (along weapon +Z, edge toward -Y) ----
 {
  const W=rig.weapon,at=(g,x=0,y=0)=>g.translate(gx+x,gy+y,0)
  r3b5Put(B,W,M.wood,at(r3b5Cyl(1.05,1.05,110,lo?8:10).rotateX(Math.PI/2).translate(0,0,9)),woodC)
  r3b5Put(B,W,M.leather,at(r3b5Cyl(1.18,1.18,14,lo?8:10).rotateX(Math.PI/2).translate(0,0,1)),'#3a2418')
  for(const z of [-45,-7,9,30,61])r3b5Put(B,W,M.bronze,at(r3b5Cyl(1.38,1.38,z===61?3.2:2,lo?8:10).rotateX(Math.PI/2).translate(0,0,z)),bronzeC)
  r3b5Put(B,W,M.steel,at(new THREE.ConeGeometry(1.15,7,8).rotateX(-Math.PI/2).translate(0,0,-49.5)),'#a8b0b4')
  r3b5Put(B,W,M.bronze,at(K.lathe([[1.4,62.5],[1.9,64.2],[2.2,65.6],[1.6,66.6]],lo?8:12).rotateX(Math.PI/2).rotateZ(Math.PI)),gild)
  r3b5Put(B,W,M.bronze,at(new THREE.TorusGeometry(1.6,.5,5,12,4.7).rotateY(Math.PI/2).translate(0,3.0,63.6)),gild)
  r3b5Put(B,W,M.bronze,at(new THREE.TorusGeometry(2.1,.55,5,12,4.7).rotateY(Math.PI/2).rotateX(Math.PI).translate(0,-3.4,63.8)),gild)
  r3b5Put(B,W,M.red,at(r3b5Ell(1.2,1.4,1.2,8,6).translate(0,-5.4,63.4)))
  const sh=new THREE.Shape()
  sh.moveTo(0,2.4);sh.lineTo(8,2.6);sh.lineTo(9.6,4.9);sh.lineTo(12.6,5.3);sh.lineTo(12.1,3.0)
  sh.quadraticCurveTo(26,3.4,34,6.2);sh.quadraticCurveTo(38.6,8.4,41.6,11.4)
  sh.quadraticCurveTo(40.6,2.0,35,-5.6);sh.quadraticCurveTo(27,-12.6,16,-11.4);sh.quadraticCurveTo(6,-10.2,0,-2.4);sh.closePath()
  const bl=new THREE.ExtrudeGeometry(sh,{depth:.8,bevelEnabled:true,bevelThickness:.42,bevelSize:.5,bevelSegments:1,curveSegments:lo?5:9})
  bl.translate(0,0,-.4).rotateY(-Math.PI/2)
  r3b5Put(B,W,M.steel,at(bl.translate(0,0,66.4)),(x,y,z,c)=>{const d=y-gy;c.set(d>1.8?'#7a8288':Math.abs(x-gx)>.75?'#c8d0d4':'#e4eaec')})
  for(const s of [1,-1])r3b5Put(B,W,M.glow,at(K.tube([[0,-1,70],[0,-2.6,80],[0,-2.0,90],[0,.6,98],[0,3.6,103.4]].map(p=>[s*.86,p[1],p[2]]),.3,{sides:5,segs:lo?8:14})))
 }
 // ---- head: sculpted face (kit), square beard, helmet with enamel bands, plume, neck guard, open cheek guards ----
 const hk=K.headKit({set:S,lod:'run',sex:'m',age:.55,build:.9,skin:'#b08060',iris:'#2a2018',brow:'#1a1614',browThick:1.4,stubble:.85,
  beardColor:'#1a1614',scar:true,eyeGlow:turq,browH:1.25,square:.8,seed:51,
  // wave 8: sharp eyes, sword brows, stern; a brow scar; hairline painted under the helmet
  eye:'sharp',eyeSize:.92,browStyle:'sword',expr:'stern',hair:'#1a1614',hairline:'square',sideburns:.8})
 rig.head.add(hk.group);D.hk=hk;D.skinH=hk.head.material
 {
  const Hd=rig.head,ud=hk.anchors
  hk.geo.computeBoundingBox()
  const bb=hk.geo.boundingBox,crown=ud.P&&ud.P.h||bb.max.y,cz=(bb.min.z+bb.max.z)/2-.35
  const rx=(ud.P&&ud.P.w?ud.P.w/2:3.5)+.75,rz=(ud.P&&ud.P.d?ud.P.d/2:4)+.65,rimY=crown*.66
  // square-trimmed full beard: one sheet that lies on the jaw (kit surf) and hangs below the chin to a level cut;
  // moustache: two tapered tubes from under the nose past the mouth corners
  {
   const p=T.p3,n=T.n3,chin=ud.chin||[0,.66,3.4],NC=lo?10:16,NS=lo?3:5,NH=lo?2:4,pos=[],uv=[],idx=[],W=NC+1
   for(let i=0;i<=NC;i++){const u=i/NC,a=-1.22+2.44*u,side=Math.abs(a)
    const top=side>1.0?.3:side>.6?.2+.1*(side-.6)/.4:.2,yEnd=chin[1]-3.1+Math.max(0,side-.8)*3.6
    let bx=0,by=0,bz=0
    for(let r=0;r<=NS;r++){const fy=top+(.055-top)*r/NS,th=.18+.5*r/NS
     ud.surf(a,fy,p,n);bx=p[0]+n[0]*th;by=p[1]+n[1]*th;bz=p[2]+n[2]*th;pos.push(bx,by,bz);uv.push(u,r/(NS+NH)*1.6)}
    const drop=Math.max(0,by-yEnd)
    for(let r=1;r<=NH;r++){const f=r/NH;pos.push(bx*(1-.18*f),by-drop*f,bz+(2.9-Math.max(0,side-.6)*2.4)*f);uv.push(u,(NS+r)/(NS+NH)*1.6)}}
   const rows=NS+NH+1
   for(let i=0;i<NC;i++)for(let r=0;r<rows-1;r++){const a=i*rows+r,b=a+rows;idx.push(a,a+1,b,b,a+1,b+1)}
   const g=new THREE.BufferGeometry()
   g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
   g.setIndex(idx);g.computeVertexNormals()
   r3b5Put(B,Hd,M.hair,g,(x,y,z,c)=>{const v=r3b5R(Math.floor(x*4.1+7)+Math.floor(y*1.3+9)*11);c.set(v>.8?'#5a5650':v>.55?'#2a2420':'#161210')})
   for(const s of [1,-1]){const pts=[]
    for(const [a,fy] of [[.04,.29],[.2,.275],[.36,.25],[.46,.2],[.5,.14]]){ud.surf(s*a,fy,p,n);pts.push([p[0]+n[0]*.3,p[1]+n[1]*.3,p[2]+n[2]*.3])}
    r3b5Put(B,Hd,M.hair,K.tube(pts,t=>.34*(1-t*.55),{sides:5,segs:8}),'#1a1614')}
   // hair at the temples / nape under the helmet
  }
  // iron bowl, bronze ribs and rim, two turquoise enamel bands, brow peak, finial spike and horsehair plume
  const bowl=[[1,0],[1.03,.12],[1,.28],[.9,.44],[.72,.58],[.44,.68],[0,.72]].map(v=>[v[0],v[1]*(crown*.62)])
  r3b5Put(B,Hd,M.iron,K.lathe(bowl,lo?12:20,{sx:rx,sz:rz}).translate(0,rimY,cz),ironC)
  r3b5Put(B,Hd,M.glaze,K.lathe([[1.012,.05],[1.04,.12],[1.012,.2]].map(v=>[v[0],v[1]*crown*.62]),lo?12:20,{sx:rx,sz:rz}).translate(0,rimY,cz))
  r3b5Put(B,Hd,M.glaze,K.lathe([[.86,.48],[.82,.52],[.7,.6]].map(v=>[v[0]*1.03,v[1]*crown*.62]),lo?12:20,{sx:rx,sz:rz}).translate(0,rimY,cz))
  r3b5Put(B,Hd,M.bronze,K.lathe([[1.0,-.06],[1.07,-.02],[1.07,.04],[1.0,.06]].map(v=>[v[0],v[1]*crown*.62]),lo?12:20,{sx:rx,sz:rz}).translate(0,rimY,cz),gild)
  if(!lo)for(let i=0;i<8;i++){const a=i/8*6.2832+.39,pts=[];for(let j=0;j<=6;j++){const v=j/6,ry=bowl[Math.min(6,Math.round(v*6))]
    const r=ry[0]+.035,y=ry[1];pts.push([Math.sin(a)*r*rx,rimY+y,cz+Math.cos(a)*r*rz])}
   r3b5Put(B,Hd,M.bronze,K.tube(pts,.2,{sides:4,segs:8}),bronzeC)}
  const top=rimY+crown*.62*.72
  r3b5Put(B,Hd,M.bronze,K.lathe([[1.5,0],[1.6,.5],[.8,1.1],[1.1,1.6],[.45,2.2],[.3,4.6],[0,5.6]],lo?8:12).translate(0,top-.2,cz),gild)
  r3b5Put(B,Hd,M.bronze,new THREE.ConeGeometry(.9,1.4,4).rotateZ(Math.PI).scale(1,1,.35).translate(0,rimY-.35,cz+rz+.12),gild)
  {const tz=K.skirt({rTop:.4,rBot:3.1,h:4.6,segs:lo?14:24,rows:lo?4:6,folds:lo?7:12,depth:.45,bell:2.4,jag:.5,jagN:lo?10:20})
   r3b5Put(B,Hd,M.robe,tz.translate(0,top+5.0,cz),(x,y,z,c)=>c.set(y>top+2.4?'#a41e1a':'#6a100e'))}
  // flaring lamellar neck guard round the back and sides, bronze top edge
  const ng=K.plates({rows:lo?2:3,cols:lo?14:20,rTop:1,rBot:1.3,h:crown*.5,a0:1.25,a1:6.2832-1.25,t:.1,bulge:.35,detail:lo?0:1,tilt:.18})
  ng.scale(rx*1.0,1,rz*1.0);r3b5Put(B,Hd,M.plate,ng.translate(0,rimY-.15,cz))
  // open cheek guards: hinged at the temples, swung out so the face shows
  for(const s of [1,-1]){
   const g=K.roundBox(.4,crown*.36,crown*.24,.15,1).translate(0,-crown*.18,0).rotateZ(s*.1).rotateY(s*.2).translate(s*(rx-.3),rimY+.1,cz+rz*.25)
   r3b5Put(B,Hd,M.iron,g,ironC)
   r3b5Put(B,Hd,M.bronze,K.roundBox(.5,crown*.05,crown*.26,.1,1).translate(0,-crown*.35,0).rotateZ(s*.1).rotateY(s*.2).translate(s*(rx-.3),rimY+.1,cz+rz*.25),gild)
  }
  D.rimY=rimY
 }
 r3b5Flush(B,D,ink)
 // ---- cloth (verlet; the kit simulates in world space, so lengths/widths/radii are scaled by rig.scale) ----
 const body=rig.body,cols=[{obj:body,r:12.4*sc,a:[0,8,-1],b:[0,36,-1]},{obj:body,r:10.4*sc,a:[0,44,-1],b:[0,74,-1]}]
 const cloth=(o,castShadow)=>{
  const C=K.cloth(o)
  for(let i=0;i<C.cL.length;i++)C.cL[i]*=sc
  C.width*=sc;C.snap*=sc
  if(C.mesh){C.mesh.castShadow=!!castShadow&&hi;C.mesh.userData.noInk=true}
  D.cloths.push(C)
  return C
 }
 // campaign cloak: three floor-length panels from the shoulder line, strong wave
 for(const j of [-1,0,1]){
  const n=lo?2:3,rows=lo?5:8,len=68
  D.cloaks.push(cloth({anchor:rig.chest,cols:n,rows,material:M.cloak,colliders:cols,gravity:600,damp:.94,stiff:.04,iters:lo?2:3,wind:1.1,
   rest:(c,r,out)=>{const u=c/(n-1),x=(j+u-.5)*9.4,v=r/rows;out[0]=x*(1+v*.34);out[1]=23.6-v*len*.97;out[2]=-12.6-v*9-Math.abs(x)*.07+Math.max(0,Math.abs(x)-11)*.5}},true))
 }
 // two command banners hanging from the pole cross bars
 for(const s of [1,-1]){
  const n=lo?2:3,rows=lo?4:6
  D.banners.push(cloth({anchor:rig.chest,cols:n,rows,material:M.banner,gravity:300,damp:.95,stiff:.22,iters:2,wind:1.3,
   rest:(c,r,out)=>{const u=c/(n-1),v=r/rows;out[0]=s*(9.4+u*9.6);out[1]=67-v*29;out[2]=-15.4-v*.8}}))
 }
 // red glaive tassel
 if(!lo)cloth({anchor:rig.weapon,cols:1,rows:4,material:M.red,width:2.0,taper:.35,gravity:480,damp:.9,wind:.8,side:[1,0,0],
  rest:(c,r,out)=>{out[0]=gx;out[1]=gy-6-r*3.2;out[2]=63.4}})
 // ---- sprites: spectral rider banners (cavalry call), banner flames (enrage), blown sand (death) ----
 if(typeof r3Glow==='function')r3Glow(turq,.5)
 const gt=typeof r3GlowTex!=='undefined'?r3GlowTex:null
 D.flagMat=r3b5Sprite(r3b5FlagTex(),'#5af0dc',0,false);D.fireMat=r3b5Sprite(gt,turq,.8,true);D.sandMat=r3b5Sprite(gt,'#c8a070',.6,false)
 D.flags=[];D.fires=[];D.sand=[]
 for(let i=0;i<4;i++){const s=new THREE.Sprite(D.flagMat);s.visible=false;s.renderOrder=3;rig.fx.add(s);D.flags.push(s)}
 for(let i=0;i<(lo?4:8);i++){const s=new THREE.Sprite(D.fireMat);s.visible=false;s.renderOrder=3;rig.fx.add(s);D.fires.push(s)}
 for(let i=0;i<(lo?8:16);i++){const s=new THREE.Sprite(D.sandMat);s.visible=false;s.renderOrder=3;rig.fx.add(s);D.sand.push(s)}
 // ---- ground ring in the data colour: eight turquoise lamellar arcs on his blob shadow, slowly turning, so he reads at
 //      Far on bright sand (broken + turning so it never reads as the hero's own solid halo; radius ~.36H, just inside
 //      the orange charge-telegraph ring at 51-56) ----
 {const H=rig.height,mat=new THREE.MeshBasicMaterial({color:new THREE.Color(turq),transparent:true,opacity:.55,depthWrite:false,fog:false,toneMapped:false})
  const arcs=[];for(let i=0;i<8;i++)arcs.push(new THREE.RingGeometry(H*.335,H*.385,lo?3:6,1,i*.7854+.13,.52))
  const rg=K.merge(arcs,{dispose:true});rg.rotateX(-Math.PI/2)
  const m=new THREE.Mesh(rg,mat);m.position.y=1.8;m.renderOrder=2;rig.fx.add(m);D.ring=m;D.ringMat=mat;D.ringK=.55}
 D.ready=true
}

// ---------- poses (pose channels as in r3bosses.js; personality: stern, planted, weary) ----------
function r3b5Pose(rig,T,t){
 const mv=rig.speed,k=rig.k,sd=rig.seed,E=r3bEase,X=r3bMix,D=rig.b5
 T[r3bBOB]=Math.sin(t*1.1+sd)*.5+Math.abs(Math.sin(t*4.4+sd))*1.6*mv
 T[r3bLEAN]=.09*mv;T[r3bROLL]=Math.sin(t*2.2+sd)*.02*mv
 T[r3bHX]=.05+Math.sin(t*.5+sd)*.03;T[r3bTW]=Math.sin(t*.23+sd)*.1*(1-mv)
 T[r3bARX]=-.12+mv*.06;T[r3bARZ]=.2
 T[r3bALX]=.1+Math.sin(t*4.4+sd)*.18*mv;T[r3bALZ]=.14
 T[r3bWA]=-1.57+mv*.22;T[r3bORB]=0;T[r3bGL]=D&&D.enr?.3:0
 if(rig.mode===1){         // charge wind-up: levels the glaive, both hands, sinks into the stance
  const q=E(k)
  T[r3bARX]=X(-.12,-.7,q);T[r3bARZ]=X(.2,.06,q);T[r3bWA]=X(-1.57,.1,q);T[r3bALX]=X(.1,-1.05,q);T[r3bALZ]=X(.14,-.3,q)
  T[r3bTW]=.32*q;T[r3bLEAN]=-.06*q;T[r3bBOB]=-4*q;T[r3bHX]=.05+.06*q;T[r3bGL]=Math.max(T[r3bGL],.5*q)
 }else if(rig.mode===2){   // lunge: two-handed glaive charge, lean 18 deg
  T[r3bLEAN]=.31;T[r3bBOB]=-3.5;T[r3bTW]=.26;T[r3bHX]=-.12
  T[r3bARX]=-1.05;T[r3bARZ]=.05;T[r3bWA]=-.04;T[r3bALX]=-1.25;T[r3bALZ]=-.36;T[r3bGL]=.65
 }else if(rig.mode===3){   // cavalry call: the glaive raised straight up, two war-drum glow pulses
  const q=E(Math.min(1,k/.35)),p1=Math.max(0,1-Math.abs(k-.5)/.08),p2=Math.max(0,1-Math.abs(k-.85)/.08)
  T[r3bARX]=X(-.12,-2.5,q);T[r3bARZ]=X(.2,.1,q);T[r3bWA]=-1.57;T[r3bALX]=X(.1,-.35,q);T[r3bALZ]=X(.14,.6,q)
  T[r3bBOB]=2*q-2.5*(p1+p2);T[r3bLEAN]=-.08*q;T[r3bHX]=.05-.14*q;T[r3bORB]=q
  T[r3bGL]=Math.min(1,.4*q+.6*(p1+p2))
 }else if(rig.mode===4){   // release: sweeps the glaive forward and down the lanes
  const f=E(Math.min(1,k/.28)),tw=D?D.laneTw:.6
  T[r3bARX]=X(-2.5,-1.2,f);T[r3bARZ]=.1;T[r3bWA]=X(-1.57,.05,f);T[r3bTW]=tw*(1-k*.6)
  T[r3bALX]=X(-.35,.3,f);T[r3bALZ]=.45;T[r3bLEAN]=.12*f*(1-k);T[r3bBOB]=X(2,-2,f)*(1-k);T[r3bORB]=1;T[r3bGL]=1-k
 }
}

// ---------- per-frame (after r3bApply wrote the joints; zero allocation) ----------
function r3b5Update(rig,dt,t){
 const D=rig.b5;if(!D)return
 const e=rig.e,P=rig.pose,mode=rig.mode,k=rig.k,dying=rig.dying>=0,E=r3bEase,sc=rig.scale,H=rig.height
 if(D.ring)D.ring.rotation.y+=dt*.35
 // lane direction while the cavalry is called (the release twists toward it)
 if(e.lanes&&e.lanes[0]){const L=e.lanes[0];D.lx=L.dx;D.lz=L.dy
  let d=Math.atan2(L.dx,L.dy)-rig.yaw;d-=Math.round(d/6.2832)*6.2832;D.laneTw=(d>0?1:-1)*.6}
 // enrage: one cloak panel torn away, eyes brighter, flames on the banners
 const enr=!dying&&e.max>0&&e.hp<e.max*.5
 if(enr!==D.enr){D.enr=enr;const cp=D.cloaks[2];if(cp&&cp.mesh)cp.mesh.visible=!enr;D.glow=-1}
 // elbows (eased like the pose channels); the glaive hand compensates so WA stays a world pitch
 let eR=-.5,eL=-.35
 if(mode===1){const q=E(k);eR=-.5+.3*q;eL=-.35-.55*q}
 else if(mode===2){eR=-.15;eL=-.5}
 else if(mode===3){const q=E(Math.min(1,k/.35));eR=-.5+.35*q;eL=-.35-.85*q}
 else if(mode===4){eR=-.25;eL=-.6}
 const a=dt>0?Math.min(1,dt*(mode===4?20:10)):1
 D.eR+=(eR-D.eR)*a;D.eL+=(eL-D.eL)*a
 rig.foreR.rotation.set(D.eR,0,0);D.foreL.rotation.set(D.eL,0,0)
 // idle: slow scan of the horizon
 if(mode===0&&!dying)rig.head.rotation.y+=Math.sin(t*.31+rig.seed)*.28*(1-rig.speed)
 // hit: a half-step back (rising edge of the hit flash)
 if(rig.flashT>0&&!D.fl){D.fl=true;D.ht=.32}
 if(!(rig.flashT>0))D.fl=false
 let back=0
 if(D.ht>0){D.ht-=dt;back=Math.sin(Math.max(0,1-D.ht/.32)*Math.PI)*3.2}
 rig.body.position.z=-back
 // death: plants the glaive and stays standing (overrides the kneel), dissolving into blown sand
 let dk=0
 if(dying){
  dk=Math.min(1,rig.dying/rig.dieLen);const pl=E(Math.min(1,dk/.3))
  rig.model.scale.setScalar(sc);rig.body.position.y=rig.hover+Math.sin(Math.min(1,dk/.2)*Math.PI)*-1.5
  rig.body.rotation.x=.04*pl;rig.body.rotation.z=0;rig.skirt.rotation.x=0;rig.skirt.rotation.z=0
  rig.armR.rotation.set(r3bMix(rig.armR.rotation.x,-.32,pl),0,r3bMix(rig.armR.rotation.z,.16,pl))
  rig.foreR.rotation.x=r3bMix(D.eR,-.45,pl)
  rig.armL.rotation.set(r3bMix(rig.armL.rotation.x,.05,pl),0,r3bMix(rig.armL.rotation.z,-.2,pl))
  rig.head.rotation.x=.3*pl;rig.head.rotation.y=0
 }
 // glaive: WA is a pitch in model space (0 forward, -1.57 up) turned with the chest twist; written as a quaternion so
 // the shoulder spread and the elbow cannot tilt it sideways (planted upright on death)
 {const Tm=r3b5T()
  rig.foreR.getWorldQuaternion(Tm.q);rig.model.getWorldQuaternion(Tm.q2)
  Tm.e.set(dying?-1.57:P[r3bWA],dying?0:P[r3bTW]*.8,0,'YXZ');Tm.q3.setFromEuler(Tm.e)
  rig.weapon.quaternion.copy(Tm.q.invert()).multiply(Tm.q2).multiply(Tm.q3)}
 // spectral rider banners: circle at r 40 on the call, gather behind him, dash down the lanes on the release
 {
  const fs=D.flags,orb=Math.max(0,P[r3bORB]),on=!dying&&(mode===3||mode===4)&&orb>.02
  const fy=Math.sin(rig.yaw),fz=Math.cos(rig.yaw)
  for(let i=0;i<fs.length;i++){
   const s=fs[i];s.visible=on
   if(!on)continue
   let x,y,z,op
   const ang=t*1.8+i*1.5708+rig.seed
   if(mode===3){const g=E(Math.max(0,(k-.55)/.45)),r=40*(1-.45*g)
    x=Math.cos(ang)*r-fy*22*g;z=Math.sin(ang)*r-fz*22*g;y=58+Math.sin(t*3+i)*3+g*14;op=.7*orb}
   else{const r=40*.55,d=E(k)*420
    x=Math.cos(ang)*r-fy*22+D.lx*d*(i&1?1:-1);z=Math.sin(ang)*r-fz*22+D.lz*d*(i&1?1:-1);y=72-k*20;op=.75*(1-k)}
   s.position.set(x*sc,y*sc,z*sc);s.scale.set(17*sc,34*sc,1)
  }
  D.flagMat.opacity=mode===3?.75*orb:mode===4?.8*(1-k):0
 }
 // banner flames (enrage): flicker along the free edges of both banners
 {
  const fs=D.fires,on=D.enr&&!dying,v=r3b5T().v,G=rig.group.position
  for(let i=0;i<fs.length;i++){
   const s=fs[i];s.visible=on
   if(!on)continue
   const C=D.banners[i&1],cols=C.cols,rows=C.rows,pick=(i>>1)%4
   const idx=pick===0?rows*cols-1:pick===1?rows*cols-1-(cols-1):pick===2?Math.max(0,(rows-1)*cols+cols-1):Math.floor(rows/2)*cols+cols-1
   C.point(Math.min(C.n-1,idx),v)
   const fl=.6+.4*Math.sin(t*13+i*2.3)
   s.position.set(v.x-G.x,v.y-G.y+H*.02*fl,v.z-G.z)
   s.scale.set(H*.07*fl,H*.12*fl,1)
  }
 }
 // blown sand on death: grains peel off the figure and blow downwind (+X)
 {
  const ss=D.sand,on=dying&&dk>.2
  for(let i=0;i<ss.length;i++){
   const s=ss[i],ph=on?Math.min(1,Math.max(0,(dk-.2)*1.8-r3b5R(i*7.1)*.5)):0
   s.visible=ph>0&&ph<1
   if(!s.visible)continue
   const y0=(10+r3b5R(i*3.3)*95)*sc,x0=(r3b5R(i*1.9)-.5)*26*sc,z0=(r3b5R(i*5.7)-.5)*14*sc
   s.position.set(x0+ph*ph*H*.9,y0+ph*H*.18,z0+Math.sin(ph*4+i)*H*.04)
   const w=Math.sin(ph*Math.PI)
   s.scale.set(H*(.06+.1*ph)*w+.01,H*(.04+.06*ph)*w+.01,1)
  }
  D.sandMat.opacity=.55
 }
 // secondary motion (the torn cloak panel stops simulating)
 for(let i=0;i<D.cloths.length;i++){const C=D.cloths[i];if(C.mesh&&!C.mesh.visible)continue;C.update(dt)}
}
// Hit flash (pale turquoise mix, never white-out); frost while slowed; rim and turquoise emissives swell with the glow.
function r3b5Fx(rig,f,chill,glow){
 const D=rig.b5;if(!D)return
 const S=D.S,M=D.M
 if(f>0){S.flash(f*.34,'#d8fff6');D.SB.flash(f*.2,'#d8fff6')}else if(chill>0){S.flash(.16,'#9fd8ff');D.SB.flash(0)}else{S.flash(0);D.SB.flash(0)}
 if(Math.abs(glow-D.glow)>.004||glow===0&&D.glow!==0){
  D.glow=glow
  const c=r3b5T().c.copy(D.coolRim).lerp(D.hotRim,glow*.8);S.rim(c,.7+glow*.6)
  M.gem.emissiveIntensity=.4+glow*1.1;M.glow.emissiveIntensity=1+glow*.5;M.glaze.emissiveIntensity=.05+glow*.25
  D.ringK=.55+glow*.35;if(D.ringMat)D.ringMat.opacity=D.ringK*D.fadeA
  if(D.skinH)D.skinH.emissiveIntensity=.25+glow*1.5+(D.enr?.45:0)
 }
}
function r3b5Fade(rig,a){const D=rig.b5;if(!D)return;D.fadeA=a;D.S.fade(a);D.SB.fade(Math.min(1,a*2.6));if(D.ringMat)D.ringMat.opacity=D.ringK*a}
function r3b5Dispose(rig){
 const D=rig.b5;if(!D)return
 for(const C of D.cloths)C.dispose()
 D.cloths.length=0
 for(const m of [D.flagMat,D.fireMat,D.sandMat])if(m)m.dispose()
 D.S.dispose();D.SB.dispose();if(D.ink)D.ink.dispose()
 rig.b5=null
}
const r3b5Art={build:r3b5Build,pose:r3b5Pose,update:r3b5Update,fx:r3b5Fx,fade:r3b5Fade,dispose:r3b5Dispose}
if((r3b5On||window.r3b5Test)&&typeof r3Art==='object'&&window.THREE)r3Art.bosses.boss5=r3b5Art
