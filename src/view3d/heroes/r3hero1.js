// r3hero1.js — Mistbound 3D wave 6: Mei Lan "the Peony Wind" (silk fan dancer), high-detail model. Prefix r3h1.
// HERO CONTRACT (SPEC3D wave 6): r3Art.heroes[1](opts) -> THREE.Group ~70 tall, feet y=0, facing +Z.
//   opts.dark (rival "Withered Peony"), opts.lod 'hi' (lobby) | 'run' (in-run) | 'lo' (rival / far).
//   userData: pose(t,mode,dt) poseSelf strike(dur) update(dt,t) fx(flash,shimmer) fade(a) dispose() makeGhost() syncGhost(gh)
//   mode, hand (right-hand bone that holds the fan), fan (fan pivot Object3D). Mirrors flash/fade/dispose on the group.
// Build: every static/skinned part is baked into a few SkinnedMeshes on one kit rig (one per material bucket; 'run'
// collapses to body + gold), all verlet cloth (water sleeves, hair fall, locks, bun ribbon, sash streamers, fan
// tassel) is written into ONE two-tone dynamic mesh (outer colour front, lining colour back), and the floating shawl
// is one transparent ribbon (a lagging spring bezier over the shoulders + two verlet tails). Fan = one mesh with a
// "closed" morph target (snap-open flick). Draw calls 'run': body, ink, gold, fan, cloth, shawl.
const r3h1On=!!(window.THREE&&typeof r3Art==='object')
const r3h1Live=true   // registration gate (r3Art.heroes[1])
const r3h1Pal={
 light:{skin:'#e6bd98',hair:'#1c1418',hairHi:'#3a2c30',wrap:'#f3dcc0',tier:['#773249','#b8506a','#ea8695'],hem:'#5e2638',jacket:'#c75a70',collar:'#f3dcc0',
  lining:'#ffcfa8',band:'#5e2638',girdle:'#5e2638',gold:'#e0b860',thread:'#cdb27a',sash:'#e0a878',sashIn:'#c98a5e',shawl:'#ffd9a8',slipper:'#a63445',
  sock:'#f1e9de',lacq:'#b02a3e',jade:'#6fb894',leaf:'#a63445',rib:'#5a1a22',steel:'#d9d4cc',back:'#ffcfa8',swallow:'#e8c078',moon:'#ffdaac',
  peony:['#c0485e','#f3a3ad'],leafG:'#4a6a4a',iris:'#8a4a3a',mark:'#c2353f',lip:'#b84a4a',rim:'#ffd0c2',glow:'#ffac92',ghost:'#ffac92',
  flash:'#ff5a4a',ribbon:'#c75a70',tassel:'#d0506a',dark:false},
 dark:{skin:'#c09a82',hair:'#0e0a0c',hairHi:'#2a1a1e',wrap:'#5a5054',tier:['#2a0c12','#3a1018','#561622'],hem:'#1a080c',jacket:'#6a1a26',collar:'#5a5054',
  lining:'#5a5054',band:'#1a080c',girdle:'#1f0a0e',gold:'#3a3436',thread:'#8a2a2a',sash:'#4a1a20',sashIn:'#3a1218',shawl:'#1a1014',slipper:'#3a1018',
  sock:'#6a6266',lacq:'#2a0a0e',jade:'#5a1a1a',leaf:'#17090c',rib:'#1a0a0c',steel:'#6a6266',back:'#5a5054',swallow:'#ff3b30',moon:'#3a1a1e',
  peony:['#4a121c','#7a2a36'],leafG:'#2a2a26',iris:'#ff3b30',mark:'#ff3b30',lip:'#6a2a2a',rim:'#ff5a4a',glow:'#ff3b30',ghost:'#ff3b30',
  flash:'#ffffff',ribbon:'#4a1a20',tassel:'#c0281f',dark:true}
}
const r3h1TexC=new Map()   // painted canvases (fan leaf, chest peony): built once per palette+size, kept like kit textures
let r3h1Dummy=null,r3h1Dbg=null   // r3h1Dbg: test-only pose override {joint:[x,y,z], E:[...]}
function r3h1SS(a,b,x){const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}

// ---------- painted textures ----------
function r3h1Swallow(g,x,y,s,rot){ // a swallow in flight (wings swept, forked tail), centred at x,y, span s
 g.save();g.translate(x,y);g.rotate(rot);g.scale(s,s)
 g.beginPath()
 g.moveTo(.5,0);g.quadraticCurveTo(.3,-.08,.1,-.06)
 g.quadraticCurveTo(-.15,-.45,-.5,-.55);g.quadraticCurveTo(-.2,-.2,-.12,-.02)
 g.lineTo(-.45,.12);g.lineTo(-.22,.06);g.lineTo(-.48,.26);g.lineTo(-.12,.08)
 g.quadraticCurveTo(-.2,.3,-.42,.5);g.quadraticCurveTo(-.05,.32,.12,.06)
 g.quadraticCurveTo(.3,.08,.5,0);g.closePath();g.fill()
 g.restore()
}
function r3h1FanEdge(th,R){ // scalloped leaf edge radius at angle th (13 ribs, 140 deg)
 const A=140*Math.PI/180,gap=A/12,f=((th+A/2)/gap)%1
 return R*(1-.045*(1-Math.sin(Math.PI*Math.max(0,Math.min(1,f)))))
}
function r3h1FanTex(P,N){
 const key='fan|'+P.dark+'|'+N
 let T=r3h1TexC.get(key);if(T)return T
 const W=N*2,H=N,cv=document.createElement('canvas'),ce=document.createElement('canvas')
 cv.width=ce.width=W;cv.height=ce.height=H
 const g=cv.getContext('2d'),e=ce.getContext('2d'),R=1,ppu=H/1.02
 const X=x=>W*.5+x*ppu,Y=y=>H-y*ppu
 const A=140*Math.PI/180,a0=-A/2,gap=A/12,r0=.42
 g.fillStyle=P.leaf;g.fillRect(0,0,W,H)
 e.fillStyle='#000';e.fillRect(0,0,W,H)
 // pleat shading: alternate light/dark wedges (24 pleat faces)
 for(let i=0;i<24;i++){
  const t0=a0+i*gap/2,t1=t0+gap/2
  g.fillStyle=i%2?'rgba(0,0,0,.16)':'rgba(255,230,210,.06)'
  g.beginPath();g.moveTo(X(Math.sin(t0)*r0),Y(Math.cos(t0)*r0));g.lineTo(X(Math.sin(t0)*1.1),Y(Math.cos(t0)*1.1))
  g.lineTo(X(Math.sin(t1)*1.1),Y(Math.cos(t1)*1.1));g.lineTo(X(Math.sin(t1)*r0),Y(Math.cos(t1)*r0));g.closePath();g.fill()
 }
 // silk grain
 g.globalAlpha=.06;g.strokeStyle='#000'
 for(let i=0;i<H;i+=3){g.beginPath();g.moveTo(0,i);g.lineTo(W,i+H*.1);g.stroke()}
 g.globalAlpha=1
 // pale moon arc
 g.strokeStyle=P.moon;g.lineWidth=.07*ppu;g.globalAlpha=.85
 g.beginPath();g.arc(X(-.1),Y(.38),.5*ppu,-Math.PI*.95,-Math.PI*.2);g.stroke()
 g.globalAlpha=.35;g.lineWidth=.02*ppu;g.beginPath();g.arc(X(-.1),Y(.38),.44*ppu,-Math.PI*.9,-Math.PI*.25);g.stroke()
 g.globalAlpha=1
 // a flight of five swallows
 const sw=[[-.62,.58,.17,-.4],[-.36,.8,.15,-.15],[-.05,.68,.19,.05],[.3,.84,.14,.25],[.55,.6,.16,.45]]
 g.fillStyle=P.swallow;e.fillStyle='#fff'
 for(const s of sw){r3h1Swallow(g,X(s[0]),Y(s[1]),s[2]*ppu,s[3]);if(P.dark)r3h1Swallow(e,X(s[0]),Y(s[1]),s[2]*ppu,s[3])}
 // scalloped gold rim + inner gold line
 const edge=(ctx,k)=>{ctx.beginPath();for(let i=0;i<=120;i++){const th=a0+A*i/120,r=r3h1FanEdge(th,1)*k;const x=X(Math.sin(th)*r),y=Y(Math.cos(th)*r);i?ctx.lineTo(x,y):ctx.moveTo(x,y)}}
 g.strokeStyle=P.dark?'#5a3a36':'#e7c27a';g.lineWidth=.06*ppu;edge(g,1);g.stroke()
 g.strokeStyle=P.dark?'#3a2226':'#c99a52';g.lineWidth=.012*ppu;edge(g,.955);g.stroke()
 g.lineWidth=.02*ppu;g.beginPath();g.arc(X(0),Y(0),r0*ppu*1.02,-Math.PI/2-A/2,-Math.PI/2+A/2);g.stroke()
 e.strokeStyle='#fff';e.lineWidth=.05*ppu;edge(e,1);e.stroke()
 // white patch for ribs / back face (tinted by vertex colour)
 g.fillStyle='#ffffff';g.fillRect(W*.42,H*.93,W*.16,H*.07)
 e.fillStyle='#000';e.fillRect(W*.42,H*.93,W*.16,H*.07)
 const mk=c=>{const t=new THREE.CanvasTexture(c);t.encoding=THREE.sRGBEncoding;t.anisotropy=4;return t}
 T={map:mk(cv),em:mk(ce)}
 r3h1TexC.set(key,T)
 return T
}
function r3h1PeonyTex(P,N){ // chest wrap: cream silk, one big embroidered peony at the front, gilt top border
 const key='peony|'+P.dark+'|'+N
 let T=r3h1TexC.get(key);if(T)return T
 const W=N*2,H=N/2,cv=document.createElement('canvas');cv.width=W;cv.height=H
 const g=cv.getContext('2d')
 g.fillStyle=P.wrap;g.fillRect(0,0,W,H)
 g.globalAlpha=.05;g.fillStyle='#000';for(let i=0;i<W;i+=2)g.fillRect(i,0,1,H);g.globalAlpha=1
 // units: circumference ~33 over W, height 13 over H
 const ux=W/33,uy=H/13
 g.fillStyle=P.dark?'#3a3034':'#d8b468';g.fillRect(0,0,W,.5*uy);g.fillRect(0,H-.35*uy,W,.35*uy)
 g.save();g.translate(W*.5,H*(1-.72));g.scale(ux,uy)
 const petal=(a,len,wid,c0,c1)=>{g.save();g.rotate(a);const gr=g.createLinearGradient(0,0,0,-len);gr.addColorStop(0,c0);gr.addColorStop(1,c1)
  g.fillStyle=gr;g.beginPath();g.moveTo(0,0);g.bezierCurveTo(wid,-len*.3,wid*.9,-len*.9,0,-len);g.bezierCurveTo(-wid*.9,-len*.9,-wid,-len*.3,0,0);g.fill()
  g.strokeStyle='rgba(255,255,255,.18)';g.lineWidth=.06;for(let k=-3;k<=3;k++){g.beginPath();g.moveTo(0,-.2);g.lineTo(k*wid*.22,-len*.85);g.stroke()}
  g.restore()}
 // leaves
 g.fillStyle=P.leafG
 for(const s of [-1,1]){g.save();g.rotate(s*2.2);g.beginPath();g.moveTo(0,0);g.quadraticCurveTo(1.2*s,-2,0,-3.6);g.quadraticCurveTo(-1.0*s,-2,0,0);g.fill();g.restore()}
 const droop=P.dark?.5:0
 g.rotate(droop)
 for(let i=0;i<7;i++)petal(i/7*Math.PI*2,2.8,1.5,P.peony[0],P.peony[1])
 for(let i=0;i<5;i++)petal(i/5*Math.PI*2+.4,1.8,1.0,P.peony[0],P.peony[1])
 g.fillStyle=P.dark?'#5a3a36':'#e8c060'
 for(let i=0;i<9;i++){const a=i*2.4,r=.25+.35*(i%3);g.beginPath();g.arc(Math.cos(a)*r,Math.sin(a)*r,.14,0,6.283);g.fill()}
 g.restore()
 if(P.dark){g.save();g.translate(W*.5,H*.62);g.scale(ux,uy);for(let i=0;i<3;i++){g.save();g.translate(.8+i*.5,1.6+i*1.4);g.rotate(i);petal(0,1.0,.6,P.peony[0],P.peony[1]);g.restore()}g.restore()}
 T={map:new THREE.CanvasTexture(cv)};T.map.encoding=THREE.sRGBEncoding;T.map.anisotropy=4
 r3h1TexC.set(key,T)
 return T
}

// ---------- geometry helpers ----------
// pleated skirt band: same fold law for a tier and its hem band so they nest; front hem lifted by `front`
function r3h1Skirt(o){
 const segs=o.segs,rows=o.rows,pos=[],uv=[],idx=[],v0=o.v0||0,v1=o.v1==null?1:o.v1
 for(let r=0;r<=rows;r++){
  const v=v0+(v1-v0)*r/rows
  for(let s=0;s<=segs;s++){
   const u=s/segs,a=u*Math.PI*2
   const R=o.rTop+(o.rBot-o.rTop)*Math.pow(v,o.bell||1)+Math.sin(a*o.folds+(o.ph||0))*o.dep*v+(o.dr||0)
   const cz=Math.cos(a),y=o.y-v*o.h+(o.front||0)*Math.max(0,cz)*Math.max(0,cz)*v*v
   pos.push(Math.sin(a)*R,y,cz*R*(o.sz||1));uv.push(u*(o.ur||1),1-r/rows)
  }
 }
 for(let r=0;r<rows;r++)for(let s=0;s<segs;s++){const a=r*(segs+1)+s,b=a+segs+1;idx.push(a,b,a+1,b,b+1,a+1)}
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals()
 const nr=g.attributes.normal,v=new THREE.Vector3(),w=new THREE.Vector3()
 for(let r=0;r<=rows;r++){const a=r*(segs+1),b=a+segs;v.fromBufferAttribute(nr,a).add(w.fromBufferAttribute(nr,b)).normalize();nr.setXYZ(a,v.x,v.y,v.z);nr.setXYZ(b,v.x,v.y,v.z)}
 return g
}
// parametric grid surface fn(u,v,out[3])
function r3h1Grid(cols,rows,fn){
 const pos=[],uv=[],idx=[],o=[0,0,0]
 for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){fn(c/cols,r/rows,o);pos.push(o[0],o[1],o[2]);uv.push(c/cols,r/rows)}
 for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const a=r*(cols+1)+c,b=a+cols+1;idx.push(a,a+1,b,b,a+1,b+1)}
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals();return g
}
// torso-style ring profile [[y, rx, rz], ...] -> closed surface around Y (front +Z, u seam at the back)
function r3h1Ring(prof,segs,open){
 return r3h1Grid(segs,prof.length-1,(u,v,o)=>{
  const f=v*(prof.length-1),i=Math.min(prof.length-2,Math.floor(f)),t=f-i,A=prof[i],B=prof[i+1]
  const y=A[0]+(B[0]-A[0])*t,rx=A[1]+(B[1]-A[1])*t,rz=A[2]+(B[2]-A[2])*t
  const h=open?open(y):0,a=h+(Math.PI*2-2*h)*u   // angle from the front (+Z); open(y) = half-width of the front gap
  o[0]=Math.sin(a)*rx;o[1]=y;o[2]=Math.cos(a)*rz
 })
}

// ---------- the fan: pivot at origin, opens in the XY plane toward +Y (140 deg, 13 ribs), front face +Z ----------
function r3h1FanGeo(K,P,lod,R){
 const parts=[],A=140*Math.PI/180,a0=-A/2,gap=A/12,r0=.42*R,hi=lod==='hi',lo=lod==='lo'
 const col=new THREE.Color(),U0=.5,V0=.035
 const finish=(g,c,thFn)=>{ // vertex colour + closed morph (rotate each vertex toward the centre line)
  const p=g.attributes.position,n=p.count,ca=new Float32Array(n*3),cl=new Float32Array(n*3);col.set(c)
  for(let i=0;i<n;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i),th=thFn?thFn(x,y):Math.atan2(x,y),d=th*.04-th,cs=Math.cos(d),sn=Math.sin(d)
   ca[i*3]=col.r;ca[i*3+1]=col.g;ca[i*3+2]=col.b
   cl[i*3]=x*cs+y*sn;cl[i*3+1]=-x*sn+y*cs;cl[i*3+2]=z*.35
  }
  g.setAttribute('color',new THREE.BufferAttribute(ca,3));g.userData.closed=cl;parts.push(g);return g
 }
 // leaf: pleated sector (front painted, back plain)
 const cols=24,rows=hi?6:lo?2:3,pl=.035*R
 const leafPos=(c,r,o)=>{const th=a0+A*c/cols,rr=r0+(r3h1FanEdge(th,R)-r0)*r/rows,z=(c%2?-pl:pl)*(.35+.65*rr/R)
  o[0]=Math.sin(th)*rr;o[1]=Math.cos(th)*rr;o[2]=z}
 for(const side of [1,-1]){
  const pos=[],uv=[],idx=[],o=[0,0,0]
  for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){leafPos(c,r,o);pos.push(o[0],o[1],o[2]-(side<0?.04:0))
   if(side>0)uv.push(.5+o[0]/(2.04*R),o[1]/(1.02*R));else uv.push(U0,V0)}
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const a=r*(cols+1)+c,b=a+cols+1;if(side>0)idx.push(a,a+1,b,b,a+1,b+1);else idx.push(a,b,a+1,b,b+1,a+1)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  g.setIndex(idx);g.computeVertexNormals();finish(g,side>0?'#ffffff':P.back)
 }
 const flatUV=g=>{const u=g.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,U0,V0);return g}
 // ribs: 11 lacquered bamboo inner ribs (behind the leaf) + 2 steel guard ribs with sharpened tips
 for(let i=0;i<13;i++){
  const th=a0+gap*i,guard=i===0||i===12
  let g
  if(guard){
   g=K.lathe([[0,0],[.55,.5],[.6,R*.5],[.45,R*.97],[0,R*1.07]],lo?4:6,{sx:1.25,sz:.55})
  }else{
   const L=r0+(R-r0)*.88;g=new THREE.BoxGeometry(.5,L,.26);g.translate(0,L/2,-.3)
  }
  g.rotateZ(-th);flatUV(g);finish(g,guard?P.steel:P.rib,()=>th)
  if(guard&&!lo){ // gilt openwork lozenges along the guard
   for(let k=0;k<(hi?5:2);k++){const rr=R*(.18+.16*k),b=new THREE.OctahedronGeometry(.5,0);b.scale(1,1.5,.6);b.translate(0,rr,.3);b.rotateZ(-th);flatUV(b);finish(b,P.gold,()=>th)}
  }
 }
 // rivet with a peony cap
 const rv=new THREE.CylinderGeometry(.95,.95,1.5,lo?6:10);rv.rotateX(Math.PI/2);flatUV(rv);finish(rv,P.gold,()=>0)
 const cap=new THREE.SphereGeometry(.75,lo?5:8,lo?4:6);cap.scale(1,1,.5);cap.translate(0,0,.8);flatUV(cap);finish(cap,P.lacq,()=>0)
 // merge (positions + closed morph in the same order)
 const geo=K.merge(parts)
 const cl=new Float32Array(geo.attributes.position.count*3);let o=0
 for(const g of parts){cl.set(g.userData.closed,o);o+=g.userData.closed.length;g.dispose()}
 geo.morphAttributes.position=[new THREE.BufferAttribute(cl,3)]
 return geo
}

// ---------- the model ----------
function r3h1Make(opts){
 opts=opts||{}
 const K=r3Art.kit
 const lod=opts.lod==='hi'||opts.lod==='lo'?opts.lod:'run',hi=lod==='hi',lo=lod==='lo',run=lod==='run'
 const dark=!!opts.dark,P=dark?r3h1Pal.dark:r3h1Pal.light
 const ex=run?1.3:lo?1.2:1            // in-run exaggeration of sleeves / shawl / streamers
 const S=K.set({rim:P.rim,lod,rimStrength:dark?1.1:hi?.55:.9})
 const R=K.rig({height:70,heads:7.5,shoulders:.8,hips:1.04})
 const J=R.j,root=R.root,names=K.joints
 J.head.position.y+=.5;R.restPos[names.indexOf('head')].y+=.5   // long neck
 root.updateMatrixWorld(true)
 const seg=n=>K.seg(n,lod)
 const col=new THREE.Color(),M=new THREE.Matrix4(),Mq=new THREE.Quaternion(),Me=new THREE.Euler(),Mv=new THREE.Vector3(),Ms=new THREE.Vector3()
 const buckets=new Map()
 const tc=c=>c   // colour passthrough (texture-coloured buckets paint white below)
 const push=(key,geo)=>{let L=buckets.get(key);if(!L){L=[];buckets.set(key,L)}L.push(geo);return geo}
 const paint=(geo,c)=>{
  const p=geo.attributes.position,n=p.count,a=new Float32Array(n*3)
  if(typeof c==='function'){for(let i=0;i<n;i++){col.set(c(p.getX(i),p.getY(i),p.getZ(i)));a[i*3]=col.r;a[i*3+1]=col.g;a[i*3+2]=col.b}}
  else{col.set(c);for(let i=0;i<n;i++){a[i*3]=col.r;a[i*3+1]=col.g;a[i*3+2]=col.b}}
  geo.setAttribute('color',new THREE.BufferAttribute(a,3))
 }
 // rigid part on a bone (local position / euler / scale)
 const part=(key,c,geo,bone,p,r,s)=>{
  Mv.set(p?p[0]:0,p?p[1]:0,p?p[2]:0);Me.set(r?r[0]:0,r?r[1]:0,r?r[2]:0);Mq.setFromEuler(Me)
  if(typeof s==='number')Ms.set(s,s,s);else Ms.set(s?s[0]:1,s?s[1]:1,s?s[2]:1)
  M.compose(Mv,Mq,Ms).premultiply(J[bone].matrixWorld)
  if(geo.index===null&&geo.attributes.position.count>0){}   // non-indexed is fine for K.merge
  geo.applyMatrix4(M)
  const n=geo.attributes.position.count,si=new Float32Array(n*4),sw=new Float32Array(n*4),bi=names.indexOf(bone)
  for(let i=0;i<n;i++){si[i*4]=bi;sw[i*4]=1}
  geo.setAttribute('skinIndex',new THREE.BufferAttribute(si,4));geo.setAttribute('skinWeight',new THREE.BufferAttribute(sw,4))
  paint(geo,c);return push(key,geo)
 }
 // soft part (geometry already in rest/root space): automatic weights from the kit
 if(!r3h1Dummy)r3h1Dummy=new THREE.MeshBasicMaterial()
 const soft=(key,c,geo,bones,power)=>{
  const m=R.skin(geo,r3h1Dummy,{bones,power:power||3});root.remove(m)
  const si=geo.attributes.skinIndex,sf=new Float32Array(si.count*4)
  for(let i=0;i<si.count*4;i++)sf[i]=si.array[i]
  geo.setAttribute('skinIndex',new THREE.BufferAttribute(sf,4))
  paint(geo,c);return push(key,geo)
 }
 const W=v=>{J[v].getWorldPosition(Mv);return Mv}   // rest world position of a joint

 // ===== HEAD =====
 const hs=run?1.08:1
 const headG=K.head({w:6.6,h:9.3,d:7.7,jaw:.62,chin:.72,cheek:1.15,brow:.55,nose:.5,lips:1.05,seg:seg(hi?40:26)})
 const eyes=headG.userData.eyes,eyeR=headG.userData.eyeR
 part('face',hi?'#ffffff':P.skin,headG,'head',[0,-.55,.15])
 if(hi){
  void eyes
 }else{ // painted-in-geometry eyes for the small LODs (dark almond + glint for the rival)
  for(const e of eyes){const g=new THREE.SphereGeometry(.62,6,4);g.scale(1.25,.55,.4);part(dark?'glow':'face',dark?'#ff3b30':'#2a1612',g,'head',[e[0],e[1]-.55,e[2]+.3+.15])}
 }
 // ears
 for(const s of [1,-1]){const g=new THREE.SphereGeometry(1,8,6);g.scale(.35,1.05,.7);part('skin',P.skin,g,'head',[s*3.35,3.9,-.2],[0,s*.3,0])}
 // neck (long)
 {const nb=W('neck').clone(),g=K.lathe([[2.3,-1.6],[1.95,0],[1.8,2.2],[1.85,4.2],[2.0,5.6]],seg(12),{sz:.92});g.translate(nb.x,nb.y,nb.z+.2);soft('skin',P.skin,g,['chest','neck','head'])}

 // ===== HAIR =====
 const hk=hi?'hairS':'body'
 {const g=new THREE.SphereGeometry(1,seg(22),seg(12),0,Math.PI*2,0,Math.PI*.52);g.scale(3.75,4.4,4.25);part(hk,P.hair,g,'head',[0,4.85,-.35],[-.6,0,0])}
 // back of the head (nape volume) so the high camera sees hair, not skull
 {const g=new THREE.SphereGeometry(1,seg(14),seg(8));g.scale(3.5,3.4,3.3);part(hk,P.hair,g,'head',[0,4.6,-1.4])}
 // bun: knot + two swept loops (flying swallow) leaning out 20 deg; rival: one loop broken
 const bunY=9.7,bunZ=-1.8,ls=run?1.12:1
 {const g=new THREE.SphereGeometry(1,seg(14),seg(9));g.scale(2.5,1.7,2.2);part(hk,P.hair,g,'head',[0,bunY-.3,bunZ])}
 for(const s of [1,-1]){
  const broken=dark&&s<0
  const g=new THREE.TorusGeometry(2.35*ls,.95*ls,seg(8),seg(hi?22:14),broken?Math.PI*1.1:Math.PI*2)
  part(hk,P.hair,g,'head',[s*2.15*ls,bunY+2.2*ls,bunZ+.2],[-.55,0,-s*.36+(broken?1.6:0)])
  if(hi)for(let k=0;k<5;k++){const t=new THREE.TorusGeometry(2.35,.16,4,seg(18),Math.PI*1.6);part(hk,P.hairHi,t,'head',[s*2.15,bunY+2.2,bunZ+.2+(k-2)*.32],[-.55,0,-s*.36+k*.5])}
 }
 // hair clumps: strips laid over the skull from the hairline up to the bun (the swept-up style), + side fringe cards
 {
  const nC=hi?16:run?9:5,cx=0,cy=4.85,cz=-.35,ex=3.98,ey=4.62,ez=4.5,top=new THREE.Vector3(0,.92,-.38).normalize(),d=new THREE.Vector3(),q=new THREE.Vector3()
  for(let i=0;i<nC;i++){
   const a=Math.PI*.32+(i+.5)/nC*Math.PI*1.36   // around the back half + sides (front hairline left to the fringe)
   d.set(Math.sin(a)*.95,-.18-.25*Math.max(0,-Math.cos(a)),Math.cos(a)).normalize()
   const pts=[]
   for(let k=0;k<=6;k++){const t=k/6;q.copy(d).lerp(top,t*t*(3-2*t)).normalize();const lift=1.06+.05*Math.sin(t*Math.PI)
    pts.push([cx+q.x*ex*lift,cy+q.y*ey*lift,cz+q.z*ez*lift])}
   const g=K.strap(pts,hi?2.5:3.0,hi?.5:.6,{segs:hi?14:7})
   part(hk,i%3===1&&hi?P.hairHi:P.hair,g,'head',[0,0,0])
  }
  const roots=[{p:[-.6,8.9,3.1],d:[-1,-.35,.35],len:5.6,w:1.7},{p:[-1.4,8.7,3.0],d:[-1,-.6,.3],len:4.6,w:1.5},{p:[-2.9,7.6,2.6],d:[-.2,-1,.25],len:3.4,w:1.2},
   {p:[3.0,7.5,2.5],d:[.15,-1,.2],len:3.0,w:1.1},{p:[-.2,9.1,2.9],d:[-1,-.2,.2],len:5.2,w:1.6}]
  const g=K.strands({roots,center:[0,5,-.4],segs:hi?6:3,gravity:.35,curl:.25,taper:.2})
  if(!hi){const r=g.clone(),ix=r.index.array;for(let i=0;i<ix.length;i+=3){const t=ix[i];ix[i]=ix[i+2];ix[i+2]=t}r.computeVertexNormals();part('body',P.hair,r,'head',[0,0,0])}
  part(hi?'hairC':'body',P.hair,g,'head',[0,0,0])
 }
 // ornaments: gold comb with a red lacquer peony; buyao pins (hi: dangling leaf chains are separate meshes)
 {
  const comb=new THREE.TorusGeometry(2.6,.32,4,seg(14),Math.PI*.9);part('gold',P.gold,comb,'head',[0,bunY-.4,bunZ+2.0],[-.9,0,Math.PI*.05])
  for(let k=0;k<(hi?5:0);k++){const b=new THREE.SphereGeometry(.28,5,4);part('gold',P.gold,b,'head',[(k-2)*1.0,bunY+.75-Math.abs(k-2)*.25,bunZ+2.3])}
  const fl=new THREE.CylinderGeometry(1.25,1.25,.5,seg(10));part(dark?'gold':'lacq',P.lacq,fl,'head',[0,bunY+.9,bunZ+2.6],[1.0,0,0])
  if(!lo)for(let k=0;k<5;k++){const a=k/5*Math.PI*2,pe=new THREE.SphereGeometry(.7,6,4);pe.scale(1,.55,.4)
   part(dark?'gold':'lacq',P.lacq,pe,'head',[Math.cos(a)*1.0,bunY+.9+Math.sin(a)*.62,bunZ+2.9+Math.sin(a)*.4],[1.0,0,a])}
  for(const s of [1,-1]){const pin=K.tube([[0,0,0],[s*2.8,2.4,-.6],[s*5.2,4.2,-1.4]],hi?.2:.35,{sides:4,segs:4})
   part('gold',P.gold,pin,'head',[s*1.2,bunY-.2,bunZ+.6])}
 }

 // ===== TORSO =====
 const ch=W('chest').clone()
 // chest wrap (moxiong): cream silk with the embroidered peony (hi: painted texture)
 {
  const g=r3h1Ring([[41,4.2,3.1],[43.5,3.85,2.9],[46,4.4,3.15],[49,5.5,3.9],[51.5,6.0,4.5],[53.5,6.1,4.55],[55.4,5.85,4.1],[56.3,5.2,3.5]],seg(hi?40:24))
  const p=g.attributes.position
  for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getY(i),z=p.getZ(i);if(z>0){const b=Math.exp(-((y-52.3)**2)/5)*Math.exp(-((Math.abs(x)-2.5)**2)/4.5);p.setZ(i,z+b*1.25)}}
  g.computeVertexNormals()
  // rotate u so the front is u=.5 on the painted map: the ring starts at the front, shift uv by .5
  const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setX(i,(uv.getX(i)+.5)%1.0001)
  soft(hi?'wrap':'body',hi?'#ffffff':(x,y,z)=>y>55.6?(dark?'#3a3034':'#d8b468'):(z>2.5&&Math.abs(x)<1.8&&y>50.5&&y<54.5?P.peony[0]:P.wrap),g,['spine','chest'])
 }
 // upper chest skin above the wrap, under the collar
 {const g=r3h1Ring([[55.6,5.6,3.6],[57.0,4.8,3.0],[58.2,3.2,2.4],[59.0,2.2,2.0]],seg(hi?28:16));soft('skin',P.skin,g,['chest','neck'])}
 // cropped jacket (ru) with a crossed V collar opening, shoulders broad, ends under the bust
 {
  const open=y=>.08+.55*r3h1SS(50.3,58.6,y)
  const g=r3h1Ring([[49.6,6.35,4.75],[51.2,6.6,4.85],[53.2,6.8,4.75],[55.0,7.5,4.6],[56.4,7.9,4.1],[57.5,6.6,3.5],[58.5,3.6,2.7],[59.0,2.6,2.3]],seg(hi?44:26),open)
  soft('silk',P.jacket,g,['spine','chest','neck','armL','armR'],3)
  // collar bands (cream, 1.4 wide) along both edges of the V, crossing at the front
  for(const s of [1,-1]){
   const pts=[]
   for(let k=0;k<=8;k++){const y=49.9+k*(58.7-49.9)/8,h=open(y)+.04,rx=y<55?6.5+(y-49.9)*.18:7.6-(y-55)*1.4,rz=y<56?4.85:4.6-(y-56)*.75
    pts.push([s*Math.sin(h)*Math.max(2.6,rx)*.98,y,Math.cos(h)*Math.max(2.3,rz)+.25])}
   pts.push([s*2.0,59.4,-1.2])
   const g=K.strap(pts,1.4,.32,{segs:hi?24:12});soft('silk',P.collar,g,['chest','neck'])
   const tr=K.strap(pts,.3,.36,{segs:hi?24:12});tr.translate(s*.25,0,.08);soft('gold',P.gold,tr,['chest','neck'])
  }
 }
 // girdle: wine brocade band with gold rims, peach sash under it
 {
  const sp=W('spine').clone()
  const g=K.lathe([[4.75,0],[4.5,1.5],[4.4,3.0],[4.55,4.5],[4.95,5.8]],seg(hi?40:24),{phi0:-Math.PI,sz:.78});g.translate(0,41.4,0)
  soft(hi?'girdle':'body',hi?'#ffffff':P.girdle,g,['hips','spine','chest'])
  for(const [y,r] of [[41.45,4.78],[47.2,4.98]]){const t=new THREE.TorusGeometry(r,.26,4,seg(32));t.rotateX(Math.PI/2);t.scale(1,1,.78);t.translate(0,y,0);soft('gold',P.gold,t,['hips','spine','chest'])}
  const sash=K.lathe([[4.95,0],[5.05,.6],[4.95,1.3]],seg(28),{sz:.8});sash.translate(0,40.3,0);soft('silk',P.sash,sash,['hips','spine'])
  // the big flat bow at the back (loops 7 wide) + knot + two short tails
  for(const s of [1,-1]){
   const lp=new THREE.TorusGeometry(1.9,.62,seg(6),seg(14));lp.scale(1.55,1.0,.4);part('silk',P.sash,lp,'spine',[s*2.7,1.6,-5.0],[0,-s*.3,s*.22])
   const tl=K.panel({w:2.6,h:10,sw:2,sh:5,folds:1,depth:.3,flare:.4});part('silk',P.sashIn,tl,'spine',[s*1.3,.4,-4.9],[.12,Math.PI,s*.2])
  }
  const kn=new THREE.SphereGeometry(1.4,seg(8),seg(6));kn.scale(1,1,.7);part('silk',P.sash,kn,'spine',[0,1.4,-5.0])
  // closed spare fan tucked in the girdle at the back + bells at the right hip
  const sf=new THREE.BoxGeometry(1.4,14,.9);part('lacq',P.rib,sf,'spine',[2.0,3.6,-4.2],[0,0,-.55])
  const sfc=new THREE.CylinderGeometry(.85,.85,1.2,8);part('gold',P.gold,sfc,'spine',[5.6,8.8,-4.2],[0,0,-.55])
  if(!lo)for(let k=0;k<3;k++){const b=new THREE.SphereGeometry(.72,8,6);part('gold',P.gold,b,'hips',[-5.4-k*.35,3.4-k*1.3+(k===2?.9:0),2.6-k*.9])}
  void sp
 }
 // three tiers of pleated skirt (deep rose / rose / blush), hem border; front of the hem lifted so slippers show
 {
  const sk=(o,c,key)=>{const g=r3h1Skirt(Object.assign({segs:seg(hi?64:36),sz:.84},o));soft(key||'silk',c,g,['hips','thighL','shinL','thighR','shinR'],3);return g}
  sk({y:44.2,h:16,rTop:4.25,rBot:8.5,bell:.6,folds:12,dep:.45,rows:hi?8:5},P.tier[0])
  sk({y:33.5,h:18,rTop:6.9,rBot:10.4,bell:.8,folds:14,dep:.6,rows:hi?8:5,ph:.4},P.tier[1])
  sk({y:19.5,h:16.5,rTop:8.8,rBot:12.6,bell:.9,folds:16,dep:.95,rows:hi?8:5,ph:.9,front:3.2},P.tier[2])
  // hem band (same fold law as tier 3, bottom 13%) + inner lining band so the open hem is not see-through
  sk({y:19.5,h:16.5,rTop:8.8,rBot:12.6,bell:.9,folds:16,dep:.95,rows:hi?2:1,ph:.9,front:3.2,v0:.865,v1:1,dr:.14,ur:hi?14:1},hi?'#ffffff':P.hem,hi?'hem':'silk')
  for(const [y,h,rT,rB,c] of [[44.2,16,4.25,8.5,P.tier[0]],[33.5,18,6.9,10.4,P.tier[1]],[19.5,16.5,8.8,12.6,P.tier[2]]]){
   // inner faces: a slightly smaller, reversed shell
   const g=r3h1Skirt({y,h,rTop:rT-.12,rBot:rB-.25,bell:.8,folds:0,dep:0,rows:2,segs:seg(hi?32:18),sz:.84,front:y<25?3.2:0})
   const ix=g.index.array;for(let i=0;i<ix.length;i+=3){const t=ix[i];ix[i]=ix[i+2];ix[i+2]=t};g.computeVertexNormals()
   soft('silk',K.shade(c,-.35),g,['hips','thighL','shinL','thighR','shinR'],3)
  }
 }

 // ===== ARMS =====
 for(const s of ['L','R']){
  const sg=s==='L'?1:-1,a=W('arm'+s).clone(),e=W('fore'+s).clone(),w=W('hand'+s).clone()
  // fitted jacket sleeve shoulder -> wrist (soft: smooth shoulder and elbow)
  const g=K.lathe([[3.55,32.0],[3.45,33.2],[3.0,36],[2.5,39.5],[2.25,a.y-13.3],[2.4,47],[2.65,52],[2.8,56],[2.2,57.6],[0,58.3]],seg(hi?18:12))
  g.translate(a.x,0,a.z)
  soft('silk',y=>0,g,['clav'+s,'arm'+s,'fore'+s,'hand'+s],3)
  // recolour: cuff band
  {const p=g.attributes.position,c=g.attributes.color,cA=new THREE.Color(P.jacket),cB=new THREE.Color(P.band);for(let i=0;i<p.count;i++){const y=p.getY(i),cc=y<33.6?cB:cA;c.setXYZ(i,cc.r,cc.g,cc.b)}}
  {const li=K.lathe([[3.35,32.05],[3.25,33.2],[2.8,36],[2.3,39.5],[2.1,41.5]],seg(hi?18:12));li.translate(a.x,0,a.z)
   const ix=li.index.array;for(let i=0;i<ix.length;i+=3){const t=ix[i];ix[i]=ix[i+2];ix[i+2]=t};li.computeVertexNormals()
   soft('silk',P.lining,li,['arm'+s,'fore'+s,'hand'+s],3)}
  // hand: palm, finger block(s), thumb
  const palm=new THREE.BoxGeometry(1.1,3.0,2.35,1,2,2);palm.translate(0,-1.7,0)
  part('skin',P.skin,palm,'hand'+s,[0,0,0],[0,0,sg*.08])
  if(hi){for(let f=0;f<4;f++){const fg=K.tube([[0,0,0],[0,-1.3,.05],[sg*.15,-2.5,.35]],.3,{sides:5,segs:4});part('skin',P.skin,fg,'hand'+s,[0,-3.1,-.85+f*.57])}}
  else{const fg=new THREE.BoxGeometry(.95,2.8,2.2);fg.translate(0,-1.4,0);part('skin',P.skin,fg,'hand'+s,[0,-3.1,0],[0,0,sg*.35])}
  const th=new THREE.BoxGeometry(.7,2.0,.75);th.translate(0,-1,0);part('skin',P.skin,th,'hand'+s,[sg*-.2,-.7,1.15],[-.5,0,-sg*.3])
  void e;void w
 }

 // ===== LEGS (only what shows under the hem): socks + cloud-toe slippers =====
 for(const s of ['L','R']){
  const sock=K.lathe([[1.55,-15.6],[1.7,-13],[2.0,-8],[1.9,-4]],seg(10));part('silk',P.sock,sock,'shin'+s)
  const sl=new THREE.SphereGeometry(1,seg(12),seg(8));sl.scale(1.75,1.35,4.1);part('silk',P.slipper,sl,'foot'+s,[0,-1.55,2.0])
  const toe=new THREE.TorusGeometry(.8,.45,5,seg(10),Math.PI*1.3);part('silk',P.slipper,toe,'foot'+s,[0,-1.1,5.6],[0,Math.PI/2,0])
  const sole=new THREE.BoxGeometry(3.0,.6,7.6);part('silk',K.shade(P.slipper,-.55),sole,'foot'+s,[0,-2.75,2.1])
  if(!lo){const pe=new THREE.SphereGeometry(.65,6,4);pe.scale(1,.6,1);part('gold',P.gold,pe,'foot'+s,[0,-.35,4.9])}
 }

 // ===== MATERIALS + BAKE =====
 const F=hi?K.faceTex({skin:P.skin,iris:P.iris,female:true,mark:P.mark,brow:dark?'#1a0c0e':'#3a2628',lip:P.lip,lip2:dark?'#5a2020':'#c85a5a',blush:dark?'#8a5050':'#e8907c',eyeGlow:dark?'#ff3b30':undefined,lod}):null
 const fanT=r3h1FanTex(P,hi?512:lo?128:256)
 const MAT={}
 const body=S.mat('silk',{color:'#ffffff',vc:true,repeat:3,lod,normal:run?.5:1,rough:hi?undefined:.62,sheen:dark?'#3a1a20':'#7a4a52',sheenK:.6})
 if(hi){
  MAT.silk=body
  MAT.skin=S.mat('skin',{color:'#ffffff',vc:true,lod})
  MAT.face=S.mat('skin',{color:'#ffffff',map:F.map,emissiveMap:F.emissiveMap||undefined,emissive:F.emissiveMap?'#ff3b30':undefined,lod})
  MAT.eye=S.mat('eye',{color:'#ffffff',map:null,lod,emissive:dark?'#ff3b30':'#000000',glow:dark?1:0})
  MAT.hairS=S.mat('hair',{color:'#ffffff',vc:true,lod,side:'front',sheen:'#2a2026'})
  MAT.hairC=S.mat('hair',{color:'#ffffff',vc:true,cards:true,lod,sheen:'#2a2026'})
  MAT.gold=S.mat('metal',{color:'#ffffff',vc:true,finish:'engraved',rough:.3,lod})
  MAT.lacq=S.mat('lacquer',{color:'#ffffff',vc:true,lod})
  MAT.wrap=S.mat('silk',{color:'#ffffff',map:r3h1PeonyTex(P,512).map,lod})
  MAT.girdle=S.mat('brocade',{color:P.girdle,color2:P.thread,motif:'clouds',repeat:[6,1],lod})
  MAT.hem=S.mat('border',{color:P.hem,color2:P.thread,motif:'clouds',repeat:[1,1],lod})
  MAT.glow=S.mat('glow',{color:P.glow,glow:1.4})
  // eye: painted iris on the kit eye texture
  {const e=K.eye({set:S,r:eyeR,iris:P.iris,glow:dark?'#ff3b30':undefined});MAT.eye=e.material;e.geometry.dispose()}
 }else{
  const gold=S.mat('metal',{color:'#ffffff',vc:true,rough:.38,lod,tex:false})
  MAT.glow=S.mat('glow',{color:P.glow,glow:1.6})
  for(const k of ['silk','skin','face','hairS','hairC','lacq','wrap','girdle','hem','eye','body'])MAT[k]=body
  MAT.gold=lo?body:gold
 }
 // the skeleton (rest pose) and one SkinnedMesh per material
 root.updateMatrixWorld(true)
 if(!R.skeleton)R.skeleton=new THREE.Skeleton(R.bones)
 const byMat=new Map()
 for(const [k,L] of buckets){const m=MAT[k]||body;let A=byMat.get(m);if(!A){A=[];byMat.set(m,A)}for(const g of L)A.push(g)}
 const I4=new THREE.Matrix4(),skinned=[]
 for(const [m,L] of byMat){
  const geo=K.merge(L,{dispose:true})
  const sm=new THREE.SkinnedMesh(geo,m);root.add(sm);sm.bind(R.skeleton,I4);sm.frustumCulled=false
  sm.castShadow=true;sm.receiveShadow=false
  if(m===MAT.gold&&!hi)sm.userData.noInk=true
  if(m===MAT.glow)sm.userData.noInk=true
  skinned.push(sm)
 }

 // ===== FAN =====
 const fanR=run?28:lo?25:20
 const fanG=new THREE.Object3D();fanG.name='r3h1Fan';J.handR.add(fanG);fanG.position.set(0,-3.4,.2)
 const fanMat=S.mat('basic',{color:'#ffffff',vc:true,map:fanT.map,emissiveMap:fanT.em,emissive:P.glow,glow:dark?1:.5,lod,rough:.5,env:.4,side:'front',r3h1:'fan'})
 const fanGeo=r3h1FanGeo(K,P,lod,fanR*(run?1:1))
 const fan=new THREE.Mesh(fanGeo,fanMat);fan.castShadow=true;fan.userData.noInk=true;fanG.add(fan)
 fan.morphTargetInfluences[0]=0
 if(run){fan.scale.set(1,1,1.5)}

 // ===== CLOTH (verlet; one two-tone dynamic mesh) =====
 const colliders=[
  {obj:J.chest,a:[0,-1.5,-.2],b:[0,8,-.4],r:5.0},{obj:J.hips,a:[0,1.5,0],r:6.2},
  {obj:J.hips,a:[0,-12,0],r:9.0},{obj:J.hips,a:[0,-23,0],r:11.0},{obj:root,a:[0,-2000,0],r:2000}]
 const headCol={obj:J.head,a:[0,4.6,-.4],r:4.6}
 const CL=[]
 const cloth=(o,cOut,cIn)=>{const C=R.cloth(Object.assign({material:false,colliders},o));CL.push({C,o:cOut,i:cIn||cOut});return C}
 const sleeveRows=lo?4:5,sleeveCols=lo?4:5
 for(const s of ['L','R']){
  const sg=s==='L'?1:-1,rows=sleeveRows,cols=sleeveCols,len=23*(run?1.08:1),rad1=6.8*(run?1.15:1)
  cloth({anchor:'fore'+s,cols,rows,seg:len/rows,stiff:.012,bend:.3,damp:.93,gravity:420,wind:.8,iters:3,
   rest:(c,r,out)=>{const ph=-sg*(-2.5+5.0*c/(cols-1)),k=r/rows,rad=3.4+(rad1-3.4)*Math.pow(k,.8)
    out[0]=sg*Math.cos(ph)*rad;out[1]=-10.4-k*len*.95;out[2]=Math.sin(ph)*rad}},P.jacket,P.lining)
 }
 const back=cloth({anchor:J.head,rows:lo?3:5,pins:[[0,3.4,-3.6]],seg:4.3,width:4.4*(run?1.15:1),taper:.4,dir:[0,-1,-.25],bend:.5,stiff:.05,gravity:380,side:[1,0,0],colliders:[headCol,colliders[0],colliders[1]]},P.hair,P.hair)
 if(!lo)for(const s of [1,-1])cloth({anchor:J.head,rows:4,pins:[[s*3.45,3.6,1.0]],seg:3.4,width:run?1.6:1.3,taper:.45,dir:[0,-1,.05],bend:.6,stiff:.12,gravity:400,side:[1,0,.4],colliders:[headCol,colliders[0]]},P.hair,P.hair)
 cloth({anchor:J.head,rows:dark?3:5,pins:[[1.4,bunY+.6,bunZ-1.6]],seg:4.4,width:1.5*ex,taper:dark?.9:.55,dir:[.3,-.5,-1],bend:.3,gravity:200,wind:1.5,side:[1,0,0],colliders:[headCol,colliders[0]]},P.ribbon,K.shade(P.ribbon,-.25))
 for(const s of [1,-1])cloth({anchor:J.spine,rows:lo?4:6,pins:[[s*1.35,.8,4.15]],seg:4.3,width:1.2*ex,taper:.75,dir:[0,-1,.12],bend:.4,stiff:.02,gravity:380,wind:1,side:[1,0,0]},P.sash,P.sashIn)
 if(!lo)cloth({anchor:fanG,rows:3,pins:[[0,-.9,0]],seg:3.6,width:run?1.4:1.1,taper:.35,bend:.5,gravity:420,wind:.8,side:[1,0,0],colliders:[colliders[4]]},P.tassel,P.tassel)
 // combined mesh
 let nv=0,ni=0
 for(const e of CL){const C=e.C;e.v0=nv;if(C.cols===1){nv+=(C.rows+1)*2;ni+=C.rows*6}else{nv+=C.cols*(C.rows+1);ni+=(C.cols-1)*C.rows*6}}
 const cGeo=new THREE.BufferGeometry(),cP=new Float32Array(nv*3),cN=new Float32Array(nv*3),cC=new Float32Array(nv*3),cI=new Float32Array(nv*3),cU=new Float32Array(nv*2),cIdx=new Uint16Array(ni)
 {let io=0;const cA=new THREE.Color(),cB=new THREE.Color()
  for(const e of CL){const C=e.C,v0=e.v0;cA.set(e.o);cB.set(e.i)
   if(C.cols===1){for(let r=0;r<=C.rows;r++){cU[(v0+r*2)*2]=0;cU[(v0+r*2)*2+1]=1-r/C.rows;cU[(v0+r*2+1)*2]=1;cU[(v0+r*2+1)*2+1]=1-r/C.rows
     if(r<C.rows){const a=v0+r*2;cIdx[io++]=a;cIdx[io++]=a+2;cIdx[io++]=a+1;cIdx[io++]=a+1;cIdx[io++]=a+2;cIdx[io++]=a+3}}}
   else{for(let r=0;r<=C.rows;r++)for(let c=0;c<C.cols;c++){const i=v0+r*C.cols+c;cU[i*2]=c/(C.cols-1);cU[i*2+1]=1-r/C.rows
     if(r<C.rows&&c<C.cols-1){cIdx[io++]=i;cIdx[io++]=i+C.cols;cIdx[io++]=i+1;cIdx[io++]=i+1;cIdx[io++]=i+C.cols;cIdx[io++]=i+C.cols+1}}}
   const n=C.cols===1?(C.rows+1)*2:C.cols*(C.rows+1)
   for(let k=0;k<n;k++){const i=(v0+k)*3
    // sleeve edge band: darker last row
    const last=C.cols>1&&k>=C.cols*C.rows
    cC[i]=last?cA.r*.45:cA.r;cC[i+1]=last?cA.g*.45:cA.g;cC[i+2]=last?cA.b*.45:cA.b;cI[i]=cB.r;cI[i+1]=cB.g;cI[i+2]=cB.b}
  }}
 cGeo.setAttribute('position',new THREE.BufferAttribute(cP,3).setUsage(THREE.DynamicDrawUsage))
 cGeo.setAttribute('normal',new THREE.BufferAttribute(cN,3).setUsage(THREE.DynamicDrawUsage))
 cGeo.setAttribute('color',new THREE.BufferAttribute(cC,3));cGeo.setAttribute('r3h1In',new THREE.BufferAttribute(cI,3))
 cGeo.setAttribute('uv',new THREE.BufferAttribute(cU,2));cGeo.setIndex(new THREE.BufferAttribute(cIdx,1))
 const clothMat=r3h1TwoTone(S.mat('silk',{color:'#ffffff',vc:true,side:'double',lod,repeat:2,normal:run?.5:1,rough:hi?undefined:.6,sheen:dark?'#3a1a20':'#7a4a52',sheenK:.6,r3h1:'two'}))
 const clothMesh=new THREE.Mesh(cGeo,clothMat);clothMesh.frustumCulled=false;clothMesh.userData.r3rCloth=true;clothMesh.userData.noInk=true
 clothMesh.castShadow=!lo;root.add(clothMesh)

 // ===== SHAWL (pibo): floating arc over the shoulders + two verlet tails, one transparent ribbon =====
 const tails=[]
 for(const s of ['L','R'])tails.push(R.cloth({anchor:'fore'+s,rows:dark?2:5,pins:[[0,-6.5,0]],seg:3.4,material:false,bend:.4,gravity:330,wind:1.3,colliders:[colliders[2],colliders[3],colliders[4]]}))
 const nArc=hi?22:14,nT=tails[0].rows,nSh=nT*2+nArc+1
 const shW=4.5*(run?1.3:1),sGeo=new THREE.BufferGeometry(),sP=new Float32Array(nSh*6),sN=new Float32Array(nSh*6),sU=new Float32Array(nSh*4),sIdx=new Uint16Array((nSh-1)*6)
 for(let i=0;i<nSh;i++){sU[i*4]=0;sU[i*4+1]=i/(nSh-1);sU[i*4+2]=1;sU[i*4+3]=i/(nSh-1);if(i<nSh-1){const a=i*2;sIdx.set([a,a+2,a+1,a+1,a+2,a+3],i*6)}}
 sGeo.setAttribute('position',new THREE.BufferAttribute(sP,3).setUsage(THREE.DynamicDrawUsage))
 sGeo.setAttribute('normal',new THREE.BufferAttribute(sN,3).setUsage(THREE.DynamicDrawUsage))
 sGeo.setAttribute('uv',new THREE.BufferAttribute(sU,2));sGeo.setIndex(new THREE.BufferAttribute(sIdx,1))
 const shMat=S.mat('silk',{color:P.shawl,side:'double',transparent:true,opacity:dark?.6:.72,depthWrite:false,lod,repeat:[1,6],rim:.7,
  emissive:dark?'#000000':'#5a3018',glow:dark?0:.25})
 const shawl=new THREE.Mesh(sGeo,shMat);shawl.frustumCulled=false;shawl.renderOrder=3;shawl.userData.r3rCloth=true;shawl.userData.noInk=true;root.add(shawl)
 const SH={pts:new Float32Array(nSh*3),c1:new THREE.Vector3(),c2:new THREE.Vector3(),v1:new THREE.Vector3(),v2:new THREE.Vector3(),init:false,
  a:new THREE.Vector3(),b:new THREE.Vector3(),t:new THREE.Vector3(),s:new THREE.Vector3(),n:new THREE.Vector3(),up:new THREE.Vector3(),fw:new THREE.Vector3(),
  p0:new THREE.Vector3(),p3:new THREE.Vector3(),inv:new THREE.Matrix4(),lift:0}

 // ===== HI extras: buyao leaf chains (pendulum) =====
 const dangles=[]
 if(hi){
  const gm=MAT.gold
  for(const s of [1,-1]){
   const piv=new THREE.Object3D();piv.position.set(s*6.4,bunY+3.8,bunZ-.8);J.head.add(piv)
   const parts=[]
   for(let k=0;k<3;k++){
    const ch=new THREE.CylinderGeometry(.07,.07,2.2,3);ch.translate((k-1)*.55,-1.1,0);parts.push(ch)
    const lf=new THREE.SphereGeometry(.42,5,3);lf.scale(.7,1.2,.25);lf.translate((k-1)*.55,-2.5,0);parts.push(lf)
   }
   const dm=new THREE.Mesh(K.merge(parts,{dispose:true}),gm);piv.add(dm);dangles.push({piv,s})
  }
 }

 // ===== INK (run / lo) =====
 if(!hi)K.outline(root,S,'#0c1418',lo?.6:.55)

 // ================= ANIMATION =================
 const NJ=names.length,T=new Float32Array(NJ*3),Cc=new Float32Array(NJ*3),E=new Float32Array(11),EC=new Float32Array(11)
 const JI={};names.forEach((n,i)=>{JI[n]=i*3})
 const s3=(n,x,y,z)=>{const i=JI[n];T[i]=x;T[i+1]=y;T[i+2]=z}
 const a3=(n,x,y,z,k)=>{const i=JI[n];k=k==null?1:k;T[i]+=x*k;T[i+1]+=y*k;T[i+2]+=z*k}
 const l3=(n,x,y,z,k)=>{const i=JI[n];T[i]+=(x-T[i])*k;T[i+1]+=(y-T[i+1])*k;T[i+2]+=(z-T[i+2])*k}
 const A={mode:'',t0:0,posed:false,strT:0,strD:.3,hurt:0,lastF:0,lastT:0}
 const hipRest=R.restPos[0].clone(),TAU=Math.PI*2
 // E: 0..2 hips offset, 3 fan open, 4..6 fan centre line (chest space), 7..9 fan face normal (chest space), 10 shawl lift
 const fy=(x,y,z)=>{E[4]=x;E[5]=y;E[6]=z},fz=(x,y,z)=>{E[7]=x;E[8]=y;E[9]=z}
 function base(mode,t,mt){
  const br=Math.sin(t*Math.PI*.8)
  if(mode==='run'){
   const ph=t*3.3*TAU,s=Math.sin(ph),c=Math.cos(ph)
   s3('thighL',-.42*s-.08,0,.03);s3('thighR',.42*s-.08,0,-.03)
   s3('shinL',.25+.85*Math.max(0,c),0,0);s3('shinR',.25+.85*Math.max(0,-c),0,0)
   s3('footL',.35-.25*s,0,0);s3('footR',.35+.25*s,0,0)
   E[1]=-.6+1.1*Math.abs(s);s3('hips',0,.12*s,0);s3('spine',.14,-.04*s,0);s3('chest',.02,-.06*s,0);s3('neck',-.05,0,0);s3('head',-.06,.05*s,.06)
   // fan arm out to the side like a wing (fan face up: a crimson half-disc from above), free arm trailing back
   s3('clavR',0,0,-.06);s3('armR',-.25,0,-1.1);s3('foreR',-.55,0,0)
   s3('armL',.5+.08*s,0,.75);s3('foreL',-.35,0,0);s3('handL',.3,0,.2)
   E[3]=1;fy(-1,.12,-.25);fz(.05,1,.12+.06*Math.sin(t*9));E[10]=.6
  }else if(mode==='dash'){
   s3('spine',.3,0,0);s3('chest',.05,0,-.05);s3('head',-.15,0,.1)
   s3('thighL',-.35,0,.08);s3('shinL',.7,0,0);s3('footL',.6,0,0);s3('thighR',.25,0,-.05);s3('shinR',.5,0,0);s3('footR',.5,0,0)
   s3('armL',-.15,0,1.35);s3('foreL',-.3,0,0);s3('armR',-.15,0,-1.35);s3('foreR',-.3,0,0)
   E[1]=-.8;E[3]=.75;fy(-.8,.45,-.3);fz(0,.7,.7);E[10]=1
  }else if(mode==='victory'){
   // the open fan screens the lower face (eyes over the top edge), a small bow
   const bow=r3h1SS(.25,.8,mt)*(1-r3h1SS(1.4,2.2,mt))
   s3('spine',.06+.3*bow,0,.03);s3('chest',.04+.12*bow,-.1,0);s3('neck',.05+.12*bow,0,0);s3('head',.1,-.12,.1)
   s3('armR',.12,.55,-.04);s3('foreR',-1.8,0,0);s3('handR',-.2,0,0)
   s3('armL',-.1,0,.28);s3('foreL',-1.45,0,0);s3('handL',.2,0,-.3)
   s3('thighL',-.12,0,-.07);s3('shinL',.25,0,0);s3('footL',.35,0,0);s3('thighR',.03,0,-.04)
   s3('hips',0,.1,-.05);E[0]=-1.0;E[1]=-.4*bow
   E[3]=1;fy(.8,.55,.15);fz(-.1,.05,1);E[10]=.4
  }else if(mode==='defeat'){
   s3('thighL',-1.2,0,.14);s3('shinL',2.7,0,0);s3('footL',1.1,0,0)
   s3('thighR',-1.15,0,-.12);s3('shinR',2.72,0,0);s3('footR',1.1,0,0)
   s3('spine',.18,0,.06);s3('chest',.12,.1,0);s3('neck',.25,0,0);s3('head',.3,-.15,.1)
   s3('armL',-.55,0,.08);s3('foreL',-.75,0,0);s3('handL',0,0,-.3);s3('armR',-.6,0,-.06);s3('foreR',-.8,0,0);s3('handR',.2,0,.4)
   E[1]=-26.5;E[2]=-2.5;E[3]=0;fy(.35,-.25,1);fz(0,1,.2);E[10]=-.6
  }else{
   // idle / stance: S-curve, weight shifting hip to hip every 3 s, fan open at the chest with a figure-8 flutter
   const st=mode==='stance'?1:0,w=Math.max(-1,Math.min(1,Math.sin(t*TAU/6)*1.8))*(st?.35:1)+(st?.65:0),kL=(1+w)/2,kR=1-kL
   s3('hips',0,.07*w,-.06*w);E[0]=-1.0*w;E[1]=-.3+.05*br
   s3('spine',.02,0,.04*w);s3('chest',.03*br,-.05*w,.07*w);s3('neck',0,0,-.04*w);s3('head',.04,.12*Math.sin(t*.35)-.1*w,-.08*w)
   s3('thighL',-.16*kL,0,.04+.03*kL);s3('shinL',.32*kL,0,0);s3('footL',.45*kL,0,0)
   s3('thighR',-.16*kR,0,-.04-.03*kR);s3('shinR',.32*kR,0,0);s3('footR',.45*kR,0,0)
   s3('clavR',0,0,-.04);s3('armR',.05,.5,-.06);s3('foreR',-2.0,0,0);s3('handR',-.15+.1*Math.sin(TAU*.5*t),0,.08*Math.sin(TAU*t))
   s3('armL',-.3,0,.36);s3('foreL',-.75,0,0);s3('handL',.35,0,-.35)
   E[3]=1;fy(-.6,.75,.25);fz(-.2,.55,.85);E[10]=.5
   if(st){ // lobby showcase: fan raised out beside the head, the free sleeve swept out low
    l3('clavR',0,0,-.08,1);l3('armR',-.75,0,-1.0,1);l3('foreR',-.35,.2,0,1);l3('handR',0,0,0,1)
    l3('clavL',0,0,.12,1);l3('armL',-2.55,0,.35,1);l3('foreL',-.55,0,0,1);l3('handL',.3,0,.2,1)
    l3('thighL',-.38,0,.08,1);l3('shinL',.18,0,0,1);l3('footL',.62,0,0,1)
    l3('head',-.02,-.32,-.1,1);l3('chest',.02,-.18,.06,1)
    fy(-.92,.38,.3);fz(-.3,.3,.9)
   }
  }
 }
 function attack(ph,a){
  const wind=r3h1SS(0,.14,ph)*(1-r3h1SS(.14,.24,ph)),hit=r3h1SS(.16,.26,ph)*(1-r3h1SS(.6,1,ph)),closed=r3h1SS(0,.05,ph)*(1-r3h1SS(.15,.2,ph))
  a3('hips',0,.35*wind-.4*hit,0,a);a3('chest',0,.65*wind-.95*hit,0,a);a3('spine',.06*hit,0,0,a)
  l3('clavR',0,0,-.1,a)
  l3('armR',-.5*wind-1.45*hit-.3*(1-wind-hit),0,-1.25*wind+.45*hit-.6*(1-wind-hit),a)
  l3('foreR',-.9*wind-.2*hit-.5*(1-wind-hit),0,0,a);l3('handR',0,0,0,a)
  l3('armL',-.25,0,.75+.3*hit,a*.8);l3('foreL',-.4,0,0,a*.8)
  a3('thighL',-.28*hit,0,.04,a);a3('shinL',.22*hit,0,0,a)
  const k=a
  E[3]+=(1-closed-E[3])*k
  E[4]+=(-.9*wind+.55*hit-.7*(1-wind-hit)-E[4])*k;E[5]+=(.25*wind+.1*hit+.2*(1-wind-hit)-E[5])*k;E[6]+=(-.4*wind+1*hit+.3*(1-wind-hit)-E[6])*k
  E[7]+=(0-E[7])*k;E[8]+=(1-E[8])*k;E[9]+=(.2-E[9])*k
 }
 const qC=new THREE.Quaternion(),qH=new THREE.Quaternion(),mB=new THREE.Matrix4(),vX=new THREE.Vector3(),vY=new THREE.Vector3(),vZ=new THREE.Vector3()
 function pose(t,mode,dt){
  mode=mode||'idle';t=+t||0;dt=dt>0?Math.min(dt,.1):0
  if(mode!==A.mode){if(mode==='dash'&&A.mode!=='dash')A.spin0=t;A.mode=mode;A.t0=t}
  let mt=t-A.t0;if(mt<0){A.t0=t;mt=0}
  T.fill(0);E.fill(0)
  base(mode,t,mt)
  let a=0,ph=0
  if(A.strT>0){ph=1-A.strT/A.strD;a=Math.min(1,ph/.06,(1-ph)/.3);A.strT-=dt}
  else if(mode==='attack'){ph=(mt*1.6)%1;a=1}
  if(a>0)attack(ph,a)
  const DB=root.userData.dbg||r3h1Dbg
  if(DB){for(const n in DB){const v=DB[n];if(n==='E'){for(let i=0;i<v.length;i++)if(v[i]!=null)E[i]=v[i]}else if(JI[n]!=null)s3(n,v[0],v[1],v[2])}}
  const rate=mode==='defeat'?2.6:mode==='victory'?6:a>0?28:mode==='dash'?18:10
  const k=!A.posed?1:dt>0?1-Math.exp(-dt*rate):0,kf=!A.posed?1:dt>0?1-Math.exp(-dt*(a>0?60:14)):0
  A.posed=true
  for(let i=0;i<T.length;i++)Cc[i]+=(T[i]-Cc[i])*k
  for(let i=0;i<11;i++)EC[i]+=(E[i]-EC[i])*(i===3?kf:k)
  const B=R.bones
  for(let i=0;i<NJ;i++)B[i].rotation.set(Cc[i*3],Cc[i*3+1],Cc[i*3+2])
  J.hips.position.set(hipRest.x+EC[0],hipRest.y+EC[1],hipRest.z+EC[2])
  if(mode==='dash'){const sp=r3h1SS(0,.36,t-A.spin0)*TAU;J.hips.rotation.y+=sp<TAU-.001?sp:0}
  // hurt flinch (from fx flash rising edge)
  if(A.hurt>0){const h=Math.sin(Math.min(1,A.hurt/.3)*Math.PI);J.spine.rotation.x-=.16*h;J.chest.rotation.x-=.18*h;J.head.rotation.x-=.22*h
   J.armL.rotation.z+=.25*h;J.armR.rotation.z-=.25*h;A.hurt-=dt}
  fan.morphTargetInfluences[0]=Math.max(0,Math.min(1,1-EC[3]))
  // aim the fan in chest space (centre line + face normal), independent of the wrist chain; idle flutter in its plane
  root.updateWorldMatrix(true,true)
  vY.set(EC[4],EC[5],EC[6]);if(vY.lengthSq()<1e-6)vY.set(0,1,0);vY.normalize()
  vZ.set(EC[7],EC[8],EC[9]);vZ.addScaledVector(vY,-vY.dot(vZ));if(vZ.lengthSq()<1e-6)vZ.set(0,0,1);vZ.normalize()
  vX.crossVectors(vY,vZ)
  const fl=mode==='idle'||mode==='stance'?.14*Math.sin(t*TAU*2):mode==='run'?.05*Math.sin(t*7):0
  vY.addScaledVector(vX,fl).normalize();vX.crossVectors(vY,vZ).normalize();vZ.crossVectors(vX,vY)
  mB.makeBasis(vX,vY,vZ);qC.setFromRotationMatrix(mB)
  J.chest.getWorldQuaternion(qH);qC.premultiply(qH)
  J.handR.getWorldQuaternion(qH);qH.invert();fanG.quaternion.copy(qH).multiply(qC)
  R.update(dt)
  shawlUpdate(t,dt)
  clothWrite()
  for(const d of dangles){d.piv.rotation.z=d.s*.1+Math.sin(t*5.3+d.s)*.12-J.chest.rotation.y*.3;d.piv.rotation.x=Math.sin(t*4.1)*.1+Cc[JI.spine]*.4}
 }
 // ----- cloth writer (all verlet pieces into the one mesh, root space) -----
 const V1=new THREE.Vector3(),V2=new THREE.Vector3(),V3=new THREE.Vector3(),V4=new THREE.Vector3(),VS=new THREE.Vector3(),inv=new THREE.Matrix4()
 function clothWrite(){
  inv.copy(root.matrixWorld).invert()
  for(const e of CL){
   const C=e.C,Pp=C.pos,v0=e.v0
   if(C.cols===1){
    VS.copy(C.side).transformDirection(C.anchor.matrixWorld)
    for(let r=0;r<=C.rows;r++){
     const i3=r*3,j=r<C.rows?r+1:r,k=r<C.rows?r:r-1
     V1.set(Pp[j*3]-Pp[k*3],Pp[j*3+1]-Pp[k*3+1],Pp[j*3+2]-Pp[k*3+2]).normalize()
     V2.copy(VS).addScaledVector(V1,-VS.dot(V1));if(V2.lengthSq()<1e-8)V2.set(1,0,0);V2.normalize()
     const w=C.width*.5*(1-(1-C.taper)*r/C.rows)
     V3.crossVectors(V2,V1).normalize().transformDirection(inv)
     V4.set(Pp[i3]-V2.x*w,Pp[i3+1]-V2.y*w,Pp[i3+2]-V2.z*w).applyMatrix4(inv)
     const o=(v0+r*2)*3
     cP[o]=V4.x;cP[o+1]=V4.y;cP[o+2]=V4.z
     V4.set(Pp[i3]+V2.x*w,Pp[i3+1]+V2.y*w,Pp[i3+2]+V2.z*w).applyMatrix4(inv)
     cP[o+3]=V4.x;cP[o+4]=V4.y;cP[o+5]=V4.z
     cN[o]=cN[o+3]=V3.x;cN[o+1]=cN[o+4]=V3.y;cN[o+2]=cN[o+5]=V3.z
    }
   }else{
    const cols=C.cols,rows=C.rows
    for(let r=0;r<=rows;r++)for(let c=0;c<cols;c++){
     const i=r*cols+c,i3=i*3,cl=c>0?i-1:i,cr=c<cols-1?i+1:i,ru=r>0?i-cols:i,rd=r<rows?i+cols:i
     V1.set(Pp[cr*3]-Pp[cl*3],Pp[cr*3+1]-Pp[cl*3+1],Pp[cr*3+2]-Pp[cl*3+2])
     V2.set(Pp[rd*3]-Pp[ru*3],Pp[rd*3+1]-Pp[ru*3+1],Pp[rd*3+2]-Pp[ru*3+2])
     V3.crossVectors(V2,V1);if(V3.lengthSq()<1e-10)V3.set(0,0,1);V3.normalize().transformDirection(inv)
     V4.set(Pp[i3],Pp[i3+1],Pp[i3+2]).applyMatrix4(inv)
     const o=(v0+i)*3
     cP[o]=V4.x;cP[o+1]=V4.y;cP[o+2]=V4.z;cN[o]=V3.x;cN[o+1]=V3.y;cN[o+2]=V3.z
    }
   }
  }
  cGeo.attributes.position.needsUpdate=true;cGeo.attributes.normal.needsUpdate=true
 }
 // ----- shawl: spring-lagged bezier arc above the shoulders between the forearms + two verlet tails -----
 function shawlUpdate(t,dt){
  const H=SH,cm=J.chest.matrixWorld,Pt=H.pts
  H.lift+=((EC[10]||0)-H.lift)*(dt>0?1-Math.exp(-dt*4):1)
  // targets (chest space): above and behind the shoulders; rises with the mode, flutters
  H.a.set(8.5,15+5*H.lift+1.2*Math.sin(t*1.7),-8.5-2*H.lift).applyMatrix4(cm)
  H.b.set(-8.5,15+5*H.lift+1.2*Math.sin(t*1.9+1),-8.5-2*H.lift).applyMatrix4(cm)
  if(!H.init||dt>.09||H.c1.distanceToSquared(H.a)>4e4){H.c1.copy(H.a);H.c2.copy(H.b);H.v1.set(0,0,0);H.v2.set(0,0,0);H.init=true}
  else if(dt>0){
   const ks=55,kd=9
   H.v1.addScaledVector(H.t.subVectors(H.a,H.c1),ks*dt).multiplyScalar(Math.exp(-kd*dt));H.c1.addScaledVector(H.v1,dt)
   H.v2.addScaledVector(H.t.subVectors(H.b,H.c2),ks*dt).multiplyScalar(Math.exp(-kd*dt));H.c2.addScaledVector(H.v2,dt)
  }
  H.p0.set(0,-6.5,0).applyMatrix4(J.foreL.matrixWorld);H.p3.set(0,-6.5,0).applyMatrix4(J.foreR.matrixWorld)
  const tl=tails[0],tr=tails[1];let n=0
  for(let r=nT;r>=1;r--){Pt[n*3]=tl.pos[r*3];Pt[n*3+1]=tl.pos[r*3+1];Pt[n*3+2]=tl.pos[r*3+2];n++}
  for(let i=0;i<=nArc;i++){
   const s=i/nArc,u=1-s,b0=u*u*u,b1=3*u*u*s,b2=3*u*s*s,b3=s*s*s
   Pt[n*3]=b0*H.p0.x+b1*H.c1.x+b2*H.c2.x+b3*H.p3.x;Pt[n*3+1]=b0*H.p0.y+b1*H.c1.y+b2*H.c2.y+b3*H.p3.y;Pt[n*3+2]=b0*H.p0.z+b1*H.c1.z+b2*H.c2.z+b3*H.p3.z;n++
  }
  for(let r=1;r<=nT;r++){Pt[n*3]=tr.pos[r*3];Pt[n*3+1]=tr.pos[r*3+1];Pt[n*3+2]=tr.pos[r*3+2];n++}
  H.inv.copy(root.matrixWorld).invert()
  H.up.set(0,1,0);H.fw.set(0,0,1).transformDirection(cm)
  for(let i=0;i<nSh;i++){
   const j=Math.min(nSh-1,i+1),k=Math.max(0,i-1)
   H.t.set(Pt[j*3]-Pt[k*3],Pt[j*3+1]-Pt[k*3+1],Pt[j*3+2]-Pt[k*3+2]).normalize()
   const ty=Math.abs(H.t.y)
   H.n.copy(H.up).multiplyScalar(1-ty).addScaledVector(H.fw,ty)
   H.s.crossVectors(H.t,H.n);if(H.s.lengthSq()<1e-8)H.s.set(1,0,0);H.s.normalize()
   const end=Math.min(i,nSh-1-i),w=shW*.5*(end<2?.55+.22*end:1)*(1+.12*Math.sin(t*3+i*.7))
   H.n.crossVectors(H.s,H.t).normalize().transformDirection(H.inv)
   H.a.set(Pt[i*3]-H.s.x*w,Pt[i*3+1]-H.s.y*w,Pt[i*3+2]-H.s.z*w).applyMatrix4(H.inv)
   H.b.set(Pt[i*3]+H.s.x*w,Pt[i*3+1]+H.s.y*w,Pt[i*3+2]+H.s.z*w).applyMatrix4(H.inv)
   const o=i*6
   sP[o]=H.a.x;sP[o+1]=H.a.y;sP[o+2]=H.a.z;sP[o+3]=H.b.x;sP[o+4]=H.b.y;sP[o+5]=H.b.z
   sN[o]=sN[o+3]=H.n.x;sN[o+1]=sN[o+4]=H.n.y;sN[o+2]=sN[o+5]=H.n.z
  }
  sGeo.attributes.position.needsUpdate=true;sGeo.attributes.normal.needsUpdate=true
 }

 // ================= CONTRACT =================
 const ud=root.userData
 ud.mode=opts.game||dark?'idle':'stance'
 ud.hand=J.handR;ud.fan=fanG
 ud.pose=(t,mode,dt)=>pose(t,mode,dt)
 ud.poseSelf=ud.pose
 ud.update=(dt,t)=>pose(t,ud.mode||'idle',dt)
 ud.strike=dur=>{A.strD=Math.max(.14,dur||.3);A.strT=A.strD}
 ud.fx=(f,sh)=>{
  f=f||0;sh=sh||0
  if(f>.5&&A.lastF<=.5)A.hurt=.3
  A.lastF=f
  S.flash(Math.max(f*.85,sh*.28),f>0?P.flash:P.glow)
 }
 ud.fade=a=>S.fade(a)
 ud.makeGhost=()=>K.makeGhost(root,{color:P.ghost,opacity:.42})
 ud.syncGhost=gh=>K.syncGhost(gh)
 let gone=false
 ud.dispose=()=>{if(gone)return;gone=true;K.free(root,S,R)}
 root.flash=f=>ud.fx(f,0);root.fade=ud.fade;root.dispose=ud.dispose
 root.name='r3h1MeiLan'
 pose(0,ud.mode,0)
 return root
}
// two-tone double-sided cloth: front faces use the vertex colour, back faces the r3h1In lining colour
function r3h1TwoTone(m){
 if(m.userData.r3h1Two)return m
 m.userData.r3h1Two=true
 const ob=m.onBeforeCompile,ck=m.customProgramCacheKey
 m.onBeforeCompile=(sh,r)=>{
  if(ob)ob(sh,r)
  sh.vertexShader=sh.vertexShader.replace('void main() {','attribute vec3 r3h1In;\nvarying vec3 vR3h1In;\nvoid main() {\n vR3h1In=r3h1In;')
  sh.fragmentShader=sh.fragmentShader.replace('void main() {','varying vec3 vR3h1In;\nvoid main() {')
   .replace('#include <color_fragment>','diffuseColor.rgb*=gl_FrontFacing?vColor:vR3h1In;')
 }
 m.customProgramCacheKey=()=>(ck?ck():'')+'|h1two'
 return m
}


// =====================================================================================================================
// WAVE 7 REDESIGN (EXPANSION-HEROES §4.1 "Mei Lan — the Plum Wind"): traditional ruqun on the fidelity kit (K.version 2).
// Layers: ivory cross-collar jacket (ru, 3 stacked collar edges) · high-waisted plum-grey skirt tied under the bust
// (8 pleated panels, hem pooling behind) · translucent open-front gauze robe + trailing gauze sleeves · ivory sash with
// long ends · safflower-rose stole (pibo) over both forearms sagging behind the back · jade-disc skirt weight on a cord.
// Head: K.headKit (sculpted, calm, small eyes, madder huadian), hair cap + one tall swept bun + gold buyao pin with
// pearl strands + rose silk flower, loose lower hair as a verlet sheet. Fan: 15 sandalwood ribs + 2 guards, ivory leaf
// painted in ink with a plum branch (5 rose blossoms), opens 150 deg, closed in idle.
// Draw calls 'run': body (all opaque cloth/skin/ornaments baked into ONE vertex-coloured SkinnedMesh), head, hair,
// hair cards, gauze, cloth (stole + sash ends + hair sheet + cord + fan tassel in one dynamic mesh), fan = 7. No ink.
const r3h1Pal2={
 light:{skin:'#f2d3bc',hair:'#15110f',hairSh:'#4a4652',jacket:'#efe6d6',trim:'#dccfb8',inner:'#f8f3ea',skirt:'#5e4450',skirtHem:'#543c48',
  sash:'#ece4d2',gauze:'#e9d6d0',gauzeE:'#d4bcb6',stole:'#c0607c',shoe:'#5e4450',gold:'#c8a45a',pearl:'#efe7da',jade:'#b8d0b4',cord:'#dccfb8',
  wood:'#4a3024',leaf:'#ece4d2',ink:'#231d1e',bloom:'#c0607c',iris:'#2b1d15',brow:'#3a2b25',lip:'#b85a5a',blush:'#e0a08e',mark:'#b03048',
  ghost:'#f2bccb',flash:'#ff5a4a',glow:'#ffc4cf',dark:false},
 dark:{skin:'#d0b19c',hair:'#0d0a0a',hairSh:'#3a2c2e',jacket:'#4a4442',trim:'#3a3533',inner:'#585250',skirt:'#141110',skirtHem:'#1e1816',
  sash:'#3a3533',gauze:'#3a3533',gauzeE:'#2a2624',stole:'#6e1a1c',shoe:'#141110',gold:'#2a2624',pearl:'#4a4442',jade:'#3a2a28',cord:'#3a3533',
  wood:'#1c1412',leaf:'#141012',ink:'#0a0808',bloom:'#a8282a',iris:'#5a1010',brow:'#0e0a0a',lip:'#6a3434',blush:'#9a6e6a',mark:'#8a1a1a',
  ghost:'#ff3b30',flash:'#ffffff',glow:'#ff3b30',rim:'#8a2024',dark:true}
}
const r3h1FanA2=150*Math.PI/180,r3h1FanN2=17   // 15 ribs + 2 guard sticks
function r3h1FanEdge2(th,R){const gap=r3h1FanA2/(r3h1FanN2-1),f=((th+r3h1FanA2/2)/gap)%1;return R*(1-.03*(1-Math.sin(Math.PI*Math.max(0,Math.min(1,f)))))}
// ivory leaf painted in ink: a gnarled plum branch with five rose blossoms and buds, a small red seal
function r3h1FanTex2(P,N){
 const key='fan2|'+P.dark+'|'+N
 let T=r3h1TexC.get(key);if(T)return T
 const W=N*2,Hh=N,cv=document.createElement('canvas');cv.width=W;cv.height=Hh
 const g=cv.getContext('2d'),ppu=Hh/1.02,X=x=>W*.5+x*ppu,Y=y=>Hh-y*ppu
 const A=r3h1FanA2,a0=-A/2,gap=A/(r3h1FanN2-1),r0=.42
 g.fillStyle=P.leaf;g.fillRect(0,0,W,Hh)
 // paper grain + faint aged warmth toward the edge
 const rg=g.createRadialGradient(X(0),Y(0),r0*ppu,X(0),Y(0),ppu);rg.addColorStop(0,'rgba(120,90,60,0)');rg.addColorStop(1,'rgba(120,90,60,.10)')
 g.fillStyle=rg;g.fillRect(0,0,W,Hh)
 let s=97;const rnd=()=>{s=(s*16807)%2147483647;return s/2147483647}
 for(let i=0;i<W*Hh/90;i++){g.fillStyle=rnd()<.5?'rgba(0,0,0,.035)':'rgba(255,255,255,.05)';g.fillRect(rnd()*W,rnd()*Hh,1+rnd()*2,1)}
 // pleat shading: alternate faces (two per gap)
 for(let i=0;i<(r3h1FanN2-1)*2;i++){const t0=a0+i*gap/2,t1=t0+gap/2
  g.fillStyle=i%2?'rgba(40,20,10,.10)':'rgba(255,248,235,.06)'
  g.beginPath();g.moveTo(X(Math.sin(t0)*r0),Y(Math.cos(t0)*r0));g.lineTo(X(Math.sin(t0)*1.1),Y(Math.cos(t0)*1.1))
  g.lineTo(X(Math.sin(t1)*1.1),Y(Math.cos(t1)*1.1));g.lineTo(X(Math.sin(t1)*r0),Y(Math.cos(t1)*r0));g.closePath();g.fill()}
 // ink branch (fan space: x right, y up from the rivet, leaf between r .42 and 1)
 const ink=P.ink,stroke=(pts,w0,w1)=>{ // dry-brush stroke: several offset thin passes
  for(let k=0;k<5;k++){g.strokeStyle=ink;g.globalAlpha=k?.28:.85;g.lineCap='round';g.lineJoin='round'
   for(let i=0;i<pts.length-1;i++){const t=i/(pts.length-1);g.lineWidth=(w0+(w1-w0)*t)*ppu*(k?.55:1)
    const o=k?(k-2.5)*.004*ppu:0;g.beginPath();g.moveTo(X(pts[i][0])+o,Y(pts[i][1])-o);g.lineTo(X(pts[i+1][0])+o,Y(pts[i+1][1])+o);g.stroke()}}
  g.globalAlpha=1}
 const main=[[-.93,.36],[-.78,.44],[-.62,.47],[-.5,.56],[-.33,.6],[-.18,.68],[-.02,.7],[.14,.78],[.3,.8],[.45,.86]]
 stroke(main,.03,.008)
 stroke([[-.5,.56],[-.46,.68],[-.38,.76],[-.34,.86]],.016,.005)
 stroke([[-.18,.68],[-.1,.6],[.02,.56],[.1,.5]],.014,.005)
 stroke([[.14,.78],[.2,.88],[.24,.93]],.011,.004)
 stroke([[-.78,.44],[-.82,.58],[-.76,.7]],.012,.004)
 const bloom=(x,y,r,rot)=>{ // five rounded petals, darker heart, ink stamens
  g.save();g.translate(X(x),Y(y));g.rotate(rot)
  for(let k=0;k<5;k++){const a=k/5*Math.PI*2;g.fillStyle=P.bloom;g.globalAlpha=.88
   g.beginPath();g.ellipse(Math.cos(a)*r*.52*ppu,Math.sin(a)*r*.52*ppu,r*.5*ppu,r*.44*ppu,a,0,Math.PI*2);g.fill()}
  g.globalAlpha=1;g.fillStyle='rgba(90,20,40,.55)';g.beginPath();g.arc(0,0,r*.28*ppu,0,Math.PI*2);g.fill()
  g.strokeStyle=ink;g.lineWidth=Math.max(1,.004*ppu)
  for(let k=0;k<7;k++){const a=k/7*Math.PI*2+.3;g.beginPath();g.moveTo(0,0);g.lineTo(Math.cos(a)*r*.42*ppu,Math.sin(a)*r*.42*ppu);g.stroke()}
  g.restore()}
 bloom(-.6,.5,.055,.2);bloom(-.34,.78,.05,.9);bloom(-.02,.74,.058,.4);bloom(.1,.52,.045,1.3);bloom(.3,.84,.05,.1)
 g.fillStyle=P.bloom;for(const b of [[-.45,.62],[.2,.9],[-.8,.62],[.44,.88],[-.12,.64]]){g.beginPath();g.arc(X(b[0]),Y(b[1]),.014*ppu,0,Math.PI*2);g.fill()}
 // seal + two lines of faint script at the right
 g.fillStyle='rgba(168,40,42,.85)';g.fillRect(X(.62),Y(.66),.045*ppu,.045*ppu)
 g.fillStyle='rgba(30,25,25,.55)';for(let k=0;k<7;k++){g.fillRect(X(.7)+(k%2)*.002*ppu,Y(.78-k*.035),.02*ppu,.008*ppu)}
 // thin tonal border along the outer edge
 g.strokeStyle='rgba(60,40,30,.25)';g.lineWidth=.012*ppu;g.beginPath();g.arc(X(0),Y(0),.975*ppu,-Math.PI/2-A/2,-Math.PI/2+A/2);g.stroke()
 g.fillStyle='#ffffff';g.fillRect(W*.42,Hh*.93,W*.16,Hh*.07)   // white patch: ribs / back face (vertex colour)
 T=r3h1CvTex(cv);r3h1TexC.set(key,T);return T
}
function r3h1CvTex(cv){const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;t.anisotropy=8;t.userData={r3rShared:true};return t}
// fan geometry: pivot at the origin, opens in the XY plane toward +Y, front face +Z; morph 0 = closed
function r3h1FanGeo2(K,P,lod,R){
 const parts=[],A=r3h1FanA2,NR=r3h1FanN2,a0=-A/2,gap=A/(NR-1),r0=.4*R,hi=lod==='hi',lo=lod==='lo'
 const col=new THREE.Color(),U0=.5,V0=.035
 const finish=(g,c,thFn)=>{
  const p=g.attributes.position,n=p.count,ca=new Float32Array(n*3),cl=new Float32Array(n*3);col.set(c)
  for(let i=0;i<n;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i),th=thFn?thFn(x,y):Math.atan2(x,y),d=th*.03-th,cs=Math.cos(d),sn=Math.sin(d)
   ca[i*3]=col.r;ca[i*3+1]=col.g;ca[i*3+2]=col.b
   cl[i*3]=x*cs+y*sn;cl[i*3+1]=-x*sn+y*cs;cl[i*3+2]=z*.3
  }
  g.setAttribute('color',new THREE.BufferAttribute(ca,3));g.userData.closed=cl;parts.push(g);return g
 }
 const cols=(NR-1)*2,rows=hi?6:lo?2:3,pl=.03*R
 const leafPos=(c,r,o)=>{const th=a0+A*c/cols,rr=r0+(r3h1FanEdge2(th,R)-r0)*r/rows,z=(c%2?-pl:pl)*(.35+.65*rr/R)
  o[0]=Math.sin(th)*rr;o[1]=Math.cos(th)*rr;o[2]=z}
 for(const side of [1,-1]){
  const pos=[],uv=[],idx=[],o=[0,0,0]
  for(let r=0;r<=rows;r++)for(let c=0;c<=cols;c++){leafPos(c,r,o);pos.push(o[0],o[1],o[2]-(side<0?.04:0))
   if(side>0)uv.push(.5+o[0]/(2.04*R),o[1]/(1.02*R));else uv.push(U0,V0)}
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const a=r*(cols+1)+c,b=a+cols+1;if(side>0)idx.push(a,a+1,b,b,a+1,b+1);else idx.push(a,b,a+1,b,b+1,a+1)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  g.setIndex(idx);g.computeVertexNormals();finish(g,side>0?'#ffffff':P.leaf)
 }
 const flatUV=g=>{const u=g.attributes.uv;for(let i=0;i<u.count;i++)u.setXY(i,U0,V0);return g}
 // ribs: thin sandalwood sticks behind the leaf (visible below it), two broad guard sticks with a carved taper
 const ribs=lo?7:NR
 for(let k=0;k<ribs;k++){
  const i=lo?Math.round(k*(NR-1)/(ribs-1)):k,th=a0+gap*i,guard=i===0||i===NR-1
  let g
  if(guard)g=K.lathe([[0,0],[.42,.4],[.5,R*.45],[.4,R*.96],[0,R*1.02]],lo?4:6,{sx:1.5,sz:.45})
  else{const L=r0+(R-r0)*.9;g=new THREE.BoxGeometry(.32,L,.16);g.translate(0,L/2,-.22)}
  g.rotateZ(-th);flatUV(g);finish(g,guard?K.shade(P.wood,.08):P.wood,()=>th)
 }
 const rv=new THREE.CylinderGeometry(.55,.55,1.1,lo?6:10);rv.rotateX(Math.PI/2);flatUV(rv);finish(rv,P.gold,()=>0)
 const geo=K.merge(parts)
 const cl=new Float32Array(geo.attributes.position.count*3);let o=0
 for(const g of parts){cl.set(g.userData.closed,o);o+=g.userData.closed.length;g.dispose()}
 geo.morphAttributes.position=[new THREE.BufferAttribute(cl,3)]
 return geo
}
function r3h1Make2(opts){
 opts=opts||{}
 const K=r3Art.kit
 const lod=opts.lod==='hi'||opts.lod==='lo'?opts.lod:'run',hi=lod==='hi',lo=lod==='lo',run=lod==='run'
 const dark=!!opts.dark,P=dark?r3h1Pal2.dark:r3h1Pal2.light
 const ex=hi?1:1.3                        // in-run exaggeration of the stole / sash ends (read at 50-90 px)
 const S=K.set({lod,style:'wuxia'})
 if(dark)S.rim(P.rim,hi?.45:.75,2.6)
 const R=K.rig({height:70,heads:8,shoulders:.84,hips:1})
 const J=R.j,root=R.root,H=70,names=K.joints
 root.updateMatrixWorld(true)
 const Y=n=>K.restPos(R,n).y
 const yChest=Y('chest'),yHips=Y('hips'),yNeck=Y('neck'),yTie=yChest-.03*H
 const tmp=S.mat('basic',{color:'#ffffff',tex:false,r3h1:'tmp'})
 // ---------- bake buckets: every opaque part -> vertex-coloured geometry in rest space, skinned ----------
 const col=new THREE.Color(),M4=new THREE.Matrix4(),Mq=new THREE.Quaternion(),Me=new THREE.Euler(),Mv=new THREE.Vector3(),Ms=new THREE.Vector3()
 const BK=new Map(),push=(k,g)=>{let L=BK.get(k);if(!L){L=[];BK.set(k,L)}L.push(g);return g}
 const paint=(g,c)=>{const p=g.attributes.position,n=p.count,a=new Float32Array(n*3)
  if(typeof c==='function'){for(let i=0;i<n;i++){c(p.getX(i),p.getY(i),p.getZ(i),col);a[i*3]=col.r;a[i*3+1]=col.g;a[i*3+2]=col.b}}
  else{col.set(c);for(let i=0;i<n;i++){a[i*3]=col.r;a[i*3+1]=col.g;a[i*3+2]=col.b}}
  g.setAttribute('color',new THREE.BufferAttribute(a,3));return g}
 const take=(k,sm,c)=>{if(!sm)return;sm.parent&&sm.parent.remove(sm);if(c!=null)paint(sm.geometry,c);push(k,sm.geometry)}
 const rigid=(k,c,geo,bone,obj,p,r,s)=>{
  Mv.set(p?p[0]:0,p?p[1]:0,p?p[2]:0);Me.set(r?r[0]:0,r?r[1]:0,r?r[2]:0);Mq.setFromEuler(Me)
  if(typeof s==='number')Ms.set(s,s,s);else Ms.set(s?s[0]:1,s?s[1]:1,s?s[2]:1)
  M4.compose(Mv,Mq,Ms).premultiply((obj||J[bone]).matrixWorld);geo.applyMatrix4(M4)
  if(!geo.attributes.normal)geo.computeVertexNormals()
  const n=geo.attributes.position.count,si=new Float32Array(n*4),sw=new Float32Array(n*4),bi=names.indexOf(bone)
  for(let i=0;i<n;i++){si[i*4]=bi;sw[i*4]=1}
  geo.setAttribute('skinIndex',new THREE.BufferAttribute(si,4));geo.setAttribute('skinWeight',new THREE.BufferAttribute(sw,4))
  paint(geo,c);return push(k,geo)}
 const meshes=[]
 const flush=(k,mat,sh)=>{const L=BK.get(k);if(!L||!L.length)return null;BK.delete(k)
  const g=K.merge(L,{dispose:true}),sm=new THREE.SkinnedMesh(g,mat);root.add(sm);sm.updateMatrixWorld(true);sm.bind(R.skeleton,sm.matrixWorld)
  sm.frustumCulled=false;sm.castShadow=sh!==false;sm.receiveShadow=hi;meshes.push(sm);return sm}

 // ---------- jacket (ru): crossed collar right-over-left, three stacked edges ----------
 const rb=K.robe(R,{material:tmp,collar:tmp,inner:tmp,hem:(yHips-.05*H)/H,tie:yTie+.6,shoulders:.9,chest:.95,waist:.9,folds:10,collarW:.028,lod})
 const Sh=rb.shape
 take('robe',rb.body,P.jacket);take('robe',rb.collar,P.trim);take('robe',rb.inner,P.inner)
 // ---------- high-waisted skirt: 8 pleated panels from under the bust to the floor, hem pooling behind ----------
 const skTop=yTie,skBot=.45,rxT=Sh.rx(skTop)+.45,rzT=Sh.rz(skTop)+.45,rxB=.2*H,rzB=.158*H,dep=.011*H
 const skBase=(y,o)=>{const t=Math.max(0,Math.min(1,(skTop-y)/(skTop-skBot))),e=Math.pow(t,1.55)
  o[0]=Math.max(rxT+(rxB-rxT)*e,Sh.rx(y)+.6);o[1]=Math.max(rzT+(rzB-rzT)*e,Sh.rz(y)+.6);o[2]=t;return o}
 const sb=[0,0,0]
 {const cols=hi?64:run?40:20,rows=hi?30:run?16:8,pos=[],uv=[],idx=[]
  for(let r=0;r<=rows;r++){const y=skBot+(skTop-skBot)*r/rows;skBase(y,sb);const t=sb[2]
   for(let c=0;c<=cols;c++){const ang=-Math.PI+c/cols*Math.PI*2,back=Math.max(0,-Math.cos(ang))
    const k=dep*(.15+.85*t)*(Math.pow(Math.abs(Math.sin(ang*4)),.55)-.5)+dep*.35*t*t*Math.sin(ang*16+1.3)+1.1*back*back*Math.pow(t,6)
    const yy=r===0?y-.4*back:y
    pos.push(Math.sin(ang)*(sb[0]+k),yy,Sh.zc(y)+Math.cos(ang)*(sb[1]+k));uv.push(c/cols*4,r/rows*3)}}
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const a=r*(cols+1)+c,b=a+cols+1;idx.push(a,a+1,b,a+1,b+1,b)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  g.setIndex(idx);g.computeVertexNormals()
  const nn=g.attributes.normal;for(let r=0;r<=rows;r++){const a=r*(cols+1),b=a+cols;const x=nn.getX(a)+nn.getX(b),y=nn.getY(a)+nn.getY(b),z=nn.getZ(a)+nn.getZ(b),l=Math.hypot(x,y,z)||1;nn.setXYZ(a,x/l,y/l,z/l);nn.setXYZ(b,x/l,y/l,z/l)}
  const cA=new THREE.Color(P.skirt),cB=new THREE.Color(P.skirtHem)
  take('skirt',R.skin(g,tmp,{bones:['hips','spine','thighL','shinL','thighR','shinR'],power:3}),(x,y,z,c)=>{const t=(y-skBot)/(skTop-skBot),band=t>.035&&t<.06?1:0
   c.copy(cA).lerp(cB,Math.max(0,1-t*6)*.8+band*.6)})}
 // ---------- sash under the bust (ends are verlet ribbons in the cloth mesh) ----------
 const sa=K.sash(R,{material:tmp,y:yTie+.25,w:.03,thick:.75,knotAng:-.1,tails:0,lod})
 take('robe',sa.band,P.sash);take('robe',sa.knot,P.sash)
 // ---------- sleeves (ivory, to the knuckles) + inner cuffs ----------
 for(const s of ['L','R']){
  take('robe',K.sleeve(R,{side:s,material:tmp,r0:.043,cuff:.078,drop:.13,post:.03,folds:6,lod}),P.jacket)
  take('robe',K.limb(R,{chain:['fore'+s,'hand'+s],r:[[0,1.55],[.75,1.42],[1,1.38]],post:.5,material:tmp,lod}),P.inner)
 }
 // ---------- neck, hands, slippers ----------
 // wave 8 (faces-a): slim skinned neck on hi; run/lo carry a rigid neck on the head itself (skin material, not cloth)
 if(hi||!K.neck)take('skin',K.neck?K.neck(R,{sex:'f',r:1.22,material:tmp,lod}):K.limb(R,{chain:['chest','neck','head'],r:[[0,2.6],[.45,1.85],[.7,1.78],[1,1.7]],sz:.92,post:1.1,bones:['chest','neck','head'],material:tmp,lod}),P.skin)
 const handR=K.hand({side:'R',pose:'fan',female:true,len:6.2,lod}),grip=handR.userData.grip
 rigid('skin',P.skin,handR,'handR')
 rigid('skin',P.skin,K.hand({side:'L',pose:'relaxed',female:true,len:6.2,lod}),'handL')
 for(const s of ['L','R']){
  rigid('robe',P.shoe,K.roundBox(2.3,1.5,5.8,.7,lo?2:3),'foot'+s,null,[0,-3.15,1.3])
  rigid('robe',P.trim,new THREE.SphereGeometry(.62,8,6),'foot'+s,null,[0,-2.55,4.05],[0,0,0],[1,.8,1.1])
 }
 // ---------- head ----------
 const HK=K.headKit({set:S,lod,sex:'f',age:.08,build:.32,skin:P.skin,iris:P.iris,brow:P.brow,lip:P.lip,blush:P.blush,mark:P.mark,
  eyeGlow:dark?'#ff3b30':undefined,seed:21,
  // wave 8 (faces-a, W8/FACES.md): youngest heroine - round peach eyes, lifted arched brows, gentle half-smile, rose tint,
  // plum-blossom huadian; painted round hairline + wispy fringe + temple hair; rigid slim neck on run/lo
  eye:'peach',browStyle:'arched',expr:'gentle',makeup:dark?'plum':'rose',markStyle:'plum',hair:P.hair,hairline:'round',fringe:'whiskers',sideburns:.5,
  neck:!hi&&K.neck?{r:1.22,len:4.0}:undefined})
 const hg=HK.group,PH=HK.anchors.P;hg.position.set(0,-1.35,.3);J.head.add(hg)
 HK.head.castShadow=true
 root.updateMatrixWorld(true)
 const hairM=S.mat('hair',{color:P.hair,sheen:P.hairSh,lod})
 hg.add(new THREE.Mesh(K.fringe?K.merge([K.hairCap(HK.geo,{lod})].concat(lo?[]:[K.fringe(HK.geo,{lod,seed:21,w:1.3,len:.45,lift:1.15}),K.templeHair(HK.geo,{lod}),K.sideLocks(HK.geo,{lod,len:1.6,w:.5,curl:.3})]),{dispose:true})
  :K.hairCap(HK.geo,{line:'mid',grooves:36,depth:.1,lod}),hairM))
 const bun=new THREE.Mesh(K.topknot({r:2.6,h:4.4,style:'bun',twist:1.2,grooves:13}),hairM)
 bun.position.set(0,PH.h*.86,-3.2);bun.rotation.set(-.95,0,0);bun.scale.set(1.12,.92,1.12);hg.add(bun)   // wave 8: narrower than the skull (read as a second head)
 if(!lo){const fl=new THREE.Mesh(K.hairFlow(HK.geo,{count:hi?40:20,len:PH.h*1.35,from:.6,spread:1.0,w:PH.w*.24,lod}),S.mat('hair',{color:P.hair,sheen:P.hairSh,cards:true,lod}))
  fl.castShadow=!lo;hg.add(fl)}
 // ornaments: gold buyao pin through the bun with three pearl strands, rose silk flower on the other side
 const pinPos=[1.0,PH.h+.3,-3.4],dangles=[]
 const orn=(k,c,geo,p,r,s)=>{if(hi){const m=new THREE.Mesh(geo,k==='gold'?S.mat('metal',{color:P.gold,finish:'polished',lod}):k==='pearl'?S.mat('gem',{color:P.pearl,rough:.25}):S.mat('matte',{color:c,lod}))
   m.position.set(p[0],p[1],p[2]);if(r)m.rotation.set(r[0],r[1],r[2]);if(s)m.scale.set(s[0],s[1],s[2]);hg.add(m);return m}
  rigid('robe',c,geo,'head',hg,p,r,s);return null}
 orn('gold',P.gold,K.hairpin({len:5.6,r:.12,head:'cloud'}),pinPos,[0,Math.PI+.25,.35])
 if(!lo){
  const fp=[-2.5,PH.h*.86,-1.1]
  const pet=[];for(let k=0;k<5;k++){const a=k/5*Math.PI*2,b=new THREE.SphereGeometry(.62,8,6);b.scale(1,.75,.4);b.translate(Math.cos(a)*.6,Math.sin(a)*.6,0);pet.push(b)}
  orn('flower',P.stole,K.merge(pet,{dispose:true}),fp,[0,-1.2,0])
  orn('gold',P.gold,new THREE.SphereGeometry(.3,8,6),[fp[0]-.18,fp[1],fp[2]+.05])
  // pearl strands hanging from the pin's ornament end (pendulums on 'hi', static otherwise)
  for(let k=0;k<3;k++){
   const strand=[],th=new THREE.CylinderGeometry(.05,.05,3.4,3);th.translate(0,-1.7,0);strand.push(th)
   for(let q=0;q<3;q++){const pr=new THREE.SphereGeometry(q===2?.34:.22,8,6);pr.translate(0,-1.1-q*1.05,0);strand.push(pr)}
   const geo=K.merge(strand,{dispose:true}),pp=[pinPos[0]+2.7+(k-1)*.5,pinPos[1]+.8,pinPos[2]+(k-1)*.3]
   if(hi){const piv=new THREE.Object3D();piv.position.set(pp[0],pp[1],pp[2]);hg.add(piv)
    const m=new THREE.Mesh(geo,S.mat('gem',{color:P.pearl,rough:.25}));m.userData.r3rKeep=true;piv.add(m);dangles.push({piv,s:k-1})}
   else rigid('robe',P.pearl,geo,'head',hg,pp)
  }
 }
 // ---------- bake + materials ----------
 if(hi){
  flush('robe',S.mat('matte',{color:'#ffffff',vc:true,side:'double',repeat:3,lod,sheen:'#efe4d8',sheenK:.35,r3h1:'robe'}))
  flush('skirt',S.mat('matte',{color:'#ffffff',vc:true,side:'double',repeat:[4,3],lod,sheen:dark?'#3a2c30':'#9a7c8a',sheenK:.45,r3h1:'skirt'}))
  flush('skin',S.mat('skin',{color:'#ffffff',vc:true,lod,r3h1:'skin'}))
 }else{
  for(const k of ['skirt','skin'])for(const g of BK.get(k)||[])push('robe',g)
  BK.delete('skirt');BK.delete('skin')
  flush('robe',S.mat('matte',{color:'#ffffff',vc:true,side:'double',repeat:3,lod,sheen:dark?'#2a2224':'#b8a8a8',sheenK:.3,r3h1:'body'}))
 }
 // ---------- translucent gauze outer robe (open front, ankle) + trailing gauze sleeves ----------
 const q=[0,0,0],qn=[0,0,0]
 if(!lo){
  const cols=hi?48:26,rows=hi?30:14,top=yNeck-.012*H,bot=1.1,pos=[],uv=[],idx=[],cc=[],cG=new THREE.Color(P.gauze),cE=new THREE.Color(P.gauzeE)
  for(let r=0;r<=rows;r++){const y=bot+(top-bot)*r/rows,t=(top-y)/(top-bot)
   const gp=.42+.36*Math.min(1,Math.max(0,(top-y)/(top-yTie)))
   let rx,rz;if(y>=yTie){rx=Sh.rx(y)+.85;rz=Sh.rz(y)+.85}else{skBase(y,sb);rx=sb[0]+dep*.6+.9;rz=sb[1]+dep*.6+.9}
   for(let c=0;c<=cols;c++){const u=c/cols,ang=gp+(Math.PI*2-2*gp)*u,back=Math.max(0,-Math.cos(ang)),k=.4*t*Math.sin(ang*9+.7)
    pos.push(Math.sin(ang)*(rx+k),r===0?y-.6*back:y,Sh.zc(y)+Math.cos(ang)*(rz+k));uv.push(u*4,r/rows*3)
    const e=c<2||c>cols-2?1:0;col.copy(cG).lerp(cE,e);cc.push(col.r,col.g,col.b)}}
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){const a=r*(cols+1)+c,b=a+cols+1;idx.push(a,a+1,b,a+1,b+1,b)}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  g.setAttribute('color',new THREE.Float32BufferAttribute(cc,3));g.setIndex(idx);g.computeVertexNormals()
  take('gauze',R.skin(g,tmp,{bones:['hips','spine','chest','neck','thighL','shinL','thighR','shinR'],power:3}),null)
  for(const s of ['L','R'])take('gauze',K.sleeve(R,{side:s,material:tmp,r0:.05,cuff:.1,drop:.2,post:.085,folds:7,lod}),P.gauze)
  const gm=flush('gauze',S.mat('matte',{color:'#ffffff',vc:true,side:'double',transparent:true,opacity:hi?.45:.36,depthWrite:false,lod,repeat:4,
   sheen:dark?'#4a4040':'#fff0ea',sheenK:.5,r3h1:'gauze'}),false)
  gm.renderOrder=2;gm.receiveShadow=false
 }
 // ---------- FAN ----------
 const fanR=hi?13:run?17:16
 const fanG=new THREE.Object3D();fanG.name='r3h1Fan';J.handR.add(fanG);fanG.position.set(grip.p[0],grip.p[1],grip.p[2])
 const fanT=r3h1FanTex2(P,hi?1024:lo?256:512)
 const fan=new THREE.Mesh(r3h1FanGeo2(K,P,lod,fanR),S.mat('basic',{color:'#ffffff',vc:true,map:fanT,lod,rough:.62,env:.35,side:'front',r3h1:'fan2'}))
 fan.castShadow=true;fan.userData.r3rKeep=true;fanG.add(fan);fan.morphTargetInfluences[0]=1
 // ---------- CLOTH: verlet ribbons/sheets + the stole, all written into ONE vertex-coloured dynamic mesh ----------
 const colliders=[
  {obj:J.chest,a:[0,-1.5,-.4],b:[0,7,-.6],r:5.2},{obj:J.hips,a:[0,2,0],r:6.8},
  {obj:J.hips,a:[0,-12,0],r:8.6},{obj:J.hips,a:[0,-25,0],r:10.8},{obj:root,a:[0,-2000,0],r:2000}]
 const headCol={obj:J.head,a:[0,4.4,-.4],r:4.6}
 const CL=[],cloth=(o,c)=>{const C=R.cloth(Object.assign({material:false,colliders},o));CL.push({C,c});return C}
 const loc=(bone,x,y,z)=>{const v=new THREE.Vector3(x,y,z);J[bone].worldToLocal(v);return [v.x,v.y,v.z]}
 const y0=yTie+.25,kx=Math.sin(-.1)*(Sh.rx(y0)+.75),kz=Sh.zc(y0)+Math.cos(-.1)*(Sh.rz(y0)+.75)
 {const rows=hi?10:run?7:4;for(const s of [1,-1])cloth({anchor:'spine',rows,pins:[loc('spine',kx+s*.55,y0-.7,kz+.35)],len:(s>0?27:23),width:1.5*ex,taper:.65,dir:[0,-1,.1],bend:.45,gravity:400,wind:.9,side:[1,0,0]},P.sash)}
 // loose lower hair: tapered verlet locks from the nape (strand-like, not a solid curtain)
 {const n=hi?5:run?4:3,rows=hi?7:lo?3:5
  for(let c=0;c<n;c++){const u=c/(n-1)-.5,a=Math.PI+u*1.7;HK.anchors.surf(a,.42,q,qn)
   cloth({anchor:'head',rows,pins:[[q[0]+qn[0]*.55+hg.position.x,q[1]+hg.position.y,q[2]+qn[2]*.55+hg.position.z]],len:19-Math.abs(u)*5,width:(hi?2.5:3.1)*(1-Math.abs(u)*.5),taper:.3,
    dir:[u*.35,-1,-.12],bend:.5,damp:.95,gravity:380,wind:.6,side:[1,0,0],colliders:[headCol,colliders[0],colliders[1]]},P.hair)}}
 let pend=null
 if(!lo){const cord=cloth({anchor:'spine',rows:hi?8:5,pins:[loc('spine',kx-1.5,y0-.9,kz+.3)],len:21,width:hi?.28:.45,taper:1,gravity:420,wind:.35,side:[1,0,0]},P.cord)
  if(hi){pend=new THREE.Group();const d=new THREE.Mesh(K.jadeDisc(1.25),S.mat('jade',{color:P.jade}));pend.add(d);d.userData.r3rKeep=true
   const ts=new THREE.Mesh(K.tassel(4.2,.36,9),S.mat('matte',{color:P.pearl,side:'double',lod}));ts.position.y=-2.4;ts.userData.r3rKeep=true;pend.add(ts)
   root.add(pend);const v=new THREE.Vector3(),w=new THREE.Vector3(),inv=new THREE.Matrix4(),last=cord.n-1
   R.follow.push(()=>{cord.point(last,v);cord.point(last-1,w);inv.copy(root.matrixWorld).invert();v.applyMatrix4(inv);w.applyMatrix4(inv);pend.position.copy(v)
    const dx=v.x-w.x,dz=v.z-w.z,dy=(w.y-v.y)||1e-3;pend.rotation.set(Math.atan2(dz,dy)*.8,root.rotation.y*0,-Math.atan2(dx,dy)*.8)})}}
 if(!lo)cloth({anchor:fanG,rows:3,pins:[[0,-.7,0]],len:6.5,width:hi?.9:1.3,taper:.35,bend:.5,gravity:420,wind:.8,side:[1,0,0],colliders:[colliders[4]]},P.stole)
 // stole: two verlet tails from the forearms + a spring-lagged bezier sagging behind the back between them
 const tails=[]
 for(const s of ['L','R'])tails.push(R.cloth({anchor:'fore'+s,rows:hi?8:run?6:4,pins:[[0,-5.8,0]],len:hi?30:32,material:false,bend:.4,gravity:330,wind:1.3,colliders:[colliders[2],colliders[3],colliders[4]]}))
 const nArc=hi?26:lo?10:16,nT=tails[0].rows,nSh=nT*2+nArc+1,shW=2.5*ex
 let nv=0,ni=0
 for(const e of CL){const C=e.C;e.v0=nv;if(C.cols===1){nv+=(C.rows+1)*2;ni+=C.rows*6}else{nv+=C.cols*(C.rows+1);ni+=(C.cols-1)*C.rows*6}}
 const sV0=nv;nv+=nSh*2;ni+=(nSh-1)*6
 const cGeo=new THREE.BufferGeometry(),cP=new Float32Array(nv*3),cN=new Float32Array(nv*3),cC=new Float32Array(nv*3),cU=new Float32Array(nv*2),cIdx=new Uint16Array(ni)
 {let io=0;const cA=new THREE.Color()
  for(const e of CL){const C=e.C,v0=e.v0;cA.set(e.c)
   if(C.cols===1){for(let r=0;r<=C.rows;r++){cU[(v0+r*2)*2]=0;cU[(v0+r*2)*2+1]=1-r/C.rows;cU[(v0+r*2+1)*2]=1;cU[(v0+r*2+1)*2+1]=1-r/C.rows
     if(r<C.rows){const a=v0+r*2;cIdx[io++]=a;cIdx[io++]=a+2;cIdx[io++]=a+1;cIdx[io++]=a+1;cIdx[io++]=a+2;cIdx[io++]=a+3}}}
   else{for(let r=0;r<=C.rows;r++)for(let c=0;c<C.cols;c++){const i=v0+r*C.cols+c;cU[i*2]=c/(C.cols-1);cU[i*2+1]=1-r/C.rows
     if(r<C.rows&&c<C.cols-1){cIdx[io++]=i;cIdx[io++]=i+C.cols;cIdx[io++]=i+1;cIdx[io++]=i+1;cIdx[io++]=i+C.cols;cIdx[io++]=i+C.cols+1}}}
   const n=C.cols===1?(C.rows+1)*2:C.cols*(C.rows+1)
   for(let k=0;k<n;k++){const i=(v0+k)*3;cC[i]=cA.r;cC[i+1]=cA.g;cC[i+2]=cA.b}}
  cA.set(P.stole);const cB=new THREE.Color(K.shade(P.stole,-.18))
  for(let i=0;i<nSh;i++){const a=sV0+i*2;cU[a*2]=0;cU[a*2+1]=i/(nSh-1)*8;cU[a*2+2]=1;cU[a*2+3]=i/(nSh-1)*8
   for(const v of [a,a+1]){const ed=v===a?cB:cA;cC[v*3]=ed.r;cC[v*3+1]=ed.g;cC[v*3+2]=ed.b}
   if(i<nSh-1){cIdx[io++]=a;cIdx[io++]=a+2;cIdx[io++]=a+1;cIdx[io++]=a+1;cIdx[io++]=a+2;cIdx[io++]=a+3}}}
 cGeo.setAttribute('position',new THREE.BufferAttribute(cP,3).setUsage(THREE.DynamicDrawUsage))
 cGeo.setAttribute('normal',new THREE.BufferAttribute(cN,3).setUsage(THREE.DynamicDrawUsage))
 cGeo.setAttribute('color',new THREE.BufferAttribute(cC,3));cGeo.setAttribute('uv',new THREE.BufferAttribute(cU,2));cGeo.setIndex(new THREE.BufferAttribute(cIdx,1))
 const clothMesh=new THREE.Mesh(cGeo,S.mat('matte',{color:'#ffffff',vc:true,side:'double',lod,repeat:2,sheen:dark?'#2a1a1c':'#806870',sheenK:.3,r3h1:'cloth'}))
 clothMesh.frustumCulled=false;clothMesh.userData.r3rCloth=true;clothMesh.castShadow=!lo;root.add(clothMesh)
 const SH={pts:new Float32Array(nSh*3),c1:new THREE.Vector3(),c2:new THREE.Vector3(),v1:new THREE.Vector3(),v2:new THREE.Vector3(),init:false,
  a:new THREE.Vector3(),b:new THREE.Vector3(),t:new THREE.Vector3(),s:new THREE.Vector3(),n:new THREE.Vector3(),up:new THREE.Vector3(),fw:new THREE.Vector3(),
  p0:new THREE.Vector3(),p3:new THREE.Vector3(),inv:new THREE.Matrix4(),lift:0}
 K.compact(root)
 // ================= ANIMATION =================
 const NJ=names.length,T=new Float32Array(NJ*3),Cc=new Float32Array(NJ*3),E=new Float32Array(11),EC=new Float32Array(11)
 const JI={};names.forEach((n,i)=>{JI[n]=i*3})
 const s3=(n,x,y,z)=>{const i=JI[n];T[i]=x;T[i+1]=y;T[i+2]=z}
 const a3=(n,x,y,z,k)=>{const i=JI[n];k=k==null?1:k;T[i]+=x*k;T[i+1]+=y*k;T[i+2]+=z*k}
 const l3=(n,x,y,z,k)=>{const i=JI[n];T[i]+=(x-T[i])*k;T[i+1]+=(y-T[i+1])*k;T[i+2]+=(z-T[i+2])*k}
 const A={mode:'',t0:0,posed:false,strT:0,strD:.3,hurt:0,lastF:0,spin0:0}
 const hipRest=R.restPos[0].clone(),TAU=Math.PI*2
 // E: 0..2 hips offset, 3 fan open, 4..6 fan centre line (chest space), 7..9 fan face normal (chest space), 10 stole lift
 const fy=(x,y,z)=>{E[4]=x;E[5]=y;E[6]=z},fz=(x,y,z)=>{E[7]=x;E[8]=y;E[9]=z}
 function base(mode,t,mt){
  const br=Math.sin(t*Math.PI*.5)   // 0.25 Hz breathing
  if(mode==='run'){
   // qinggong glide: small quick steps hidden by the skirt, light forward lean, fan open out to the side
   const ph=t*3.7*TAU,s=Math.sin(ph),c=Math.cos(ph)
   s3('thighL',-.3*s-.1,0,.02);s3('thighR',.3*s-.1,0,-.02)
   s3('shinL',.2+.6*Math.max(0,c),0,0);s3('shinR',.2+.6*Math.max(0,-c),0,0)
   s3('footL',.25-.2*s,0,0);s3('footR',.25+.2*s,0,0)
   E[1]=-.5+.6*Math.abs(s);s3('hips',0,.08*s,0);s3('spine',.16,-.03*s,0);s3('chest',.03,-.05*s,0);s3('neck',-.06,0,0);s3('head',-.07,.04*s,.04)
   s3('clavR',0,0,-.05);s3('armR',-.3,0,-.85);s3('foreR',-.5,0,0)
   s3('armL',.45+.06*s,0,.55);s3('foreL',-.4,0,0);s3('handL',.25,0,.15)
   E[3]=1;fy(-1,.2,-.2);fz(.05,1,.15+.05*Math.sin(t*9));E[10]=.75
  }else if(mode==='dash'){
   s3('spine',.32,0,0);s3('chest',.05,0,-.05);s3('head',-.15,0,.1)
   s3('thighL',-.4,0,.1);s3('shinL',.7,0,0);s3('footL',.6,0,0);s3('thighR',.25,0,-.06);s3('shinR',.5,0,0);s3('footR',.5,0,0)
   s3('armL',-.15,0,1.3);s3('foreL',-.3,0,0);s3('armR',-.15,0,-1.3);s3('foreR',-.3,0,0)
   E[1]=-1.4;E[3]=.8;fy(-.8,.45,-.3);fz(0,.7,.7);E[10]=1
  }else if(mode==='victory'){
   // the open fan screens the lower face, then lowers into a small bow
   const bow=r3h1SS(.25,.8,mt)*(1-r3h1SS(1.4,2.2,mt)),low=r3h1SS(1.6,2.4,mt)
   s3('spine',.05+.28*bow,0,.03);s3('chest',.04+.1*bow,-.1,0);s3('neck',.05+.12*bow,0,0);s3('head',.08+.1*bow,-.1,.08)
   s3('armR',.12-.3*low,.55-.4*low,-.04-.2*low);s3('foreR',-1.8+.6*low,0,0);s3('handR',-.2,0,0)
   s3('armL',-.1,0,.26);s3('foreL',-1.4,0,0);s3('handL',.2,0,-.3)
   s3('thighL',-.12,0,-.07);s3('shinL',.25,0,0);s3('footL',.35,0,0);s3('thighR',.03,0,-.04)
   s3('hips',0,.1,-.05);E[0]=-1.0;E[1]=-.5*bow
   E[3]=1;fy(.8-.5*low,.55,.15+.4*low);fz(-.1,.05+.5*low,1);E[10]=.35
  }else if(mode==='defeat'){
   // sinks to the ground, side-sitting, fan closed in the lap
   s3('thighL',-1.25,0,.35);s3('shinL',2.6,0,0);s3('footL',1.0,0,0)
   s3('thighR',-1.1,0,.25);s3('shinR',2.65,0,0);s3('footR',1.1,0,0)
   s3('hips',0,.25,-.12);s3('spine',.16,0,.12);s3('chest',.1,.12,0);s3('neck',.25,0,0);s3('head',.3,-.15,.12)
   s3('armL',-.4,0,.05);s3('foreL',-.8,0,0);s3('handL',0,0,-.3);s3('armR',-.55,0,-.05);s3('foreR',-.9,0,0);s3('handR',.2,0,.4)
   E[0]=-2;E[1]=-27;E[2]=-2;E[3]=0;fy(.35,-.25,1);fz(0,1,.2);E[10]=-.6
  }else{
   // idle: still, weight on one hip (slow shift), fan closed upright at the chest; lobby 'stance': fan open, raised
   const st=mode==='stance'?1:0,w=Math.max(-1,Math.min(1,Math.sin(t*TAU/9)*1.6))*(st?.25:.8)+(st?.6:0),kL=(1+w)/2,kR=1-kL
   s3('hips',0,.05*w,-.045*w);E[0]=-.8*w;E[1]=-.25+.04*br
   s3('spine',.02,0,.03*w);s3('chest',.02*br,-.04*w,.05*w);s3('neck',0,0,-.03*w);s3('head',.05,.06*Math.sin(t*.3)-.08*w,-.05*w)
   s3('thighL',-.12*kL,0,.03+.02*kL);s3('shinL',.26*kL,0,0);s3('footL',.36*kL,0,0)
   s3('thighR',-.12*kR,0,-.03-.02*kR);s3('shinR',.26*kR,0,0);s3('footR',.36*kR,0,0)
   s3('clavR',0,0,-.03);s3('armR',.08,.45,-.05);s3('foreR',-2.05,0,0);s3('handR',-.1,0,.05)
   s3('armL',-.28,0,.3);s3('foreL',-.8,0,0);s3('handL',.3,0,-.3)
   E[3]=0;fy(-.05,1,.12);fz(0,0,1);E[10]=.35+.08*br
   if(st){ // lobby showcase: the open fan raised beside the face, the free hand low holding the stole
    E[3]=1
    l3('clavR',0,0,-.06,1);l3('armR',-.2,.2,-1.0,1);l3('foreR',-1.05,.35,0,1);l3('handR',.05,0,.1,1)
    l3('armL',-.2,0,.32,1);l3('foreL',-.6,0,0,1);l3('handL',.25,0,-.2,1)
    l3('head',.02,-.22,-.06,1);l3('chest',.02,-.14,.05,1)
    fy(-.75,.62,.2);fz(-.25,.2,.95)
   }
  }
 }
 function attack(ph,a){
  // the fan snaps open in a flat horizontal sweep; the sleeves arrive late (cloth)
  const wind=r3h1SS(0,.14,ph)*(1-r3h1SS(.14,.24,ph)),hit=r3h1SS(.16,.26,ph)*(1-r3h1SS(.6,1,ph)),closed=r3h1SS(0,.05,ph)*(1-r3h1SS(.15,.2,ph))
  a3('hips',0,.3*wind-.35*hit,0,a);a3('chest',0,.6*wind-.9*hit,0,a);a3('spine',.06*hit,0,0,a)
  l3('clavR',0,0,-.1,a)
  l3('armR',-.5*wind-1.4*hit-.3*(1-wind-hit),0,-1.2*wind+.45*hit-.6*(1-wind-hit),a)
  l3('foreR',-.9*wind-.2*hit-.5*(1-wind-hit),0,0,a);l3('handR',0,0,0,a)
  l3('armL',-.25,0,.7+.3*hit,a*.8);l3('foreL',-.4,0,0,a*.8)
  a3('thighL',-.25*hit,0,.04,a);a3('shinL',.2*hit,0,0,a)
  const k=a
  E[3]+=(1-closed-E[3])*k
  E[4]+=(-.9*wind+.55*hit-.7*(1-wind-hit)-E[4])*k;E[5]+=(.25*wind+.1*hit+.2*(1-wind-hit)-E[5])*k;E[6]+=(-.4*wind+1*hit+.3*(1-wind-hit)-E[6])*k
  E[7]+=(0-E[7])*k;E[8]+=(1-E[8])*k;E[9]+=(.2-E[9])*k
 }
 const qC=new THREE.Quaternion(),qH=new THREE.Quaternion(),mB=new THREE.Matrix4(),vX=new THREE.Vector3(),vY=new THREE.Vector3(),vZ=new THREE.Vector3()
 function pose(t,mode,dt){
  mode=mode||'idle';t=+t||0;dt=dt>0?Math.min(dt,.1):0
  if(mode!==A.mode){if(mode==='dash'&&A.mode!=='dash')A.spin0=t;A.mode=mode;A.t0=t}
  let mt=t-A.t0;if(mt<0){A.t0=t;mt=0}
  T.fill(0);E.fill(0)
  base(mode,t,mt)
  let a=0,ph=0
  if(A.strT>0){ph=1-A.strT/A.strD;a=Math.min(1,ph/.06,(1-ph)/.3);A.strT-=dt}
  else if(mode==='attack'){ph=(mt*1.6)%1;a=1}
  if(a>0)attack(ph,a)
  const DB=root.userData.dbg||r3h1Dbg
  if(DB){for(const n in DB){const v=DB[n];if(n==='E'){for(let i=0;i<v.length;i++)if(v[i]!=null)E[i]=v[i]}else if(JI[n]!=null)s3(n,v[0],v[1],v[2])}}
  const rate=mode==='defeat'?2.6:mode==='victory'?6:a>0?28:mode==='dash'?18:8
  const k=!A.posed?1:dt>0?1-Math.exp(-dt*rate):0,kf=!A.posed?1:dt>0?1-Math.exp(-dt*(a>0?60:14)):0
  A.posed=true
  for(let i=0;i<T.length;i++)Cc[i]+=(T[i]-Cc[i])*k
  for(let i=0;i<11;i++)EC[i]+=(E[i]-EC[i])*(i===3?kf:k)
  const B=R.bones
  for(let i=0;i<NJ;i++)B[i].rotation.set(Cc[i*3],Cc[i*3+1],Cc[i*3+2])
  J.hips.position.set(hipRest.x+EC[0],hipRest.y+EC[1],hipRest.z+EC[2])
  if(mode==='dash'){const sp=r3h1SS(0,.4,t-A.spin0)*TAU;J.hips.rotation.y+=sp<TAU-.001?sp:0}
  if(A.hurt>0){const h=Math.sin(Math.min(1,A.hurt/.3)*Math.PI);J.spine.rotation.x-=.14*h;J.chest.rotation.x-=.16*h;J.head.rotation.x-=.2*h
   J.armL.rotation.z+=.22*h;J.armR.rotation.z-=.22*h;A.hurt-=dt}
  fan.morphTargetInfluences[0]=Math.max(0,Math.min(1,1-EC[3]))
  root.updateWorldMatrix(true,true)
  vY.set(EC[4],EC[5],EC[6]);if(vY.lengthSq()<1e-6)vY.set(0,1,0);vY.normalize()
  vZ.set(EC[7],EC[8],EC[9]);vZ.addScaledVector(vY,-vY.dot(vZ));if(vZ.lengthSq()<1e-6)vZ.set(0,0,1);vZ.normalize()
  vX.crossVectors(vY,vZ)
  const fl=mode==='stance'?.05*Math.sin(t*TAU*.4):mode==='run'?.04*Math.sin(t*7):0
  vY.addScaledVector(vX,fl).normalize();vX.crossVectors(vY,vZ).normalize();vZ.crossVectors(vX,vY)
  mB.makeBasis(vX,vY,vZ);qC.setFromRotationMatrix(mB)
  J.chest.getWorldQuaternion(qH);qC.premultiply(qH)
  J.handR.getWorldQuaternion(qH);qH.invert();fanG.quaternion.copy(qH).multiply(qC)
  R.update(dt)
  stoleUpdate(t,dt)
  clothWrite()
  for(let i=0;i<dangles.length;i++){const d=dangles[i];d.piv.rotation.z=Math.sin(t*4.7+d.s)*.12-J.chest.rotation.y*.3-Cc[JI.hips+1]*.2;d.piv.rotation.x=Math.sin(t*3.9+d.s*.7)*.1+Cc[JI.spine]*.5}
 }
 const V1=new THREE.Vector3(),V2=new THREE.Vector3(),V3=new THREE.Vector3(),V4=new THREE.Vector3(),VS=new THREE.Vector3(),inv=new THREE.Matrix4()
 function clothWrite(){
  inv.copy(root.matrixWorld).invert()
  for(let q=0;q<CL.length;q++){
   const e=CL[q],C=e.C,Pp=C.pos,v0=e.v0
   if(C.cols===1){
    VS.copy(C.side).transformDirection(C.anchor.matrixWorld)
    for(let r=0;r<=C.rows;r++){
     const i3=r*3,j=r<C.rows?r+1:r,k=r<C.rows?r:r-1
     V1.set(Pp[j*3]-Pp[k*3],Pp[j*3+1]-Pp[k*3+1],Pp[j*3+2]-Pp[k*3+2]).normalize()
     V2.copy(VS).addScaledVector(V1,-VS.dot(V1));if(V2.lengthSq()<1e-8)V2.set(1,0,0);V2.normalize()
     const w=C.width*.5*(1-(1-C.taper)*r/C.rows)
     V3.crossVectors(V2,V1).normalize().transformDirection(inv)
     V4.set(Pp[i3]-V2.x*w,Pp[i3+1]-V2.y*w,Pp[i3+2]-V2.z*w).applyMatrix4(inv)
     const o=(v0+r*2)*3
     cP[o]=V4.x;cP[o+1]=V4.y;cP[o+2]=V4.z
     V4.set(Pp[i3]+V2.x*w,Pp[i3+1]+V2.y*w,Pp[i3+2]+V2.z*w).applyMatrix4(inv)
     cP[o+3]=V4.x;cP[o+4]=V4.y;cP[o+5]=V4.z
     cN[o]=cN[o+3]=V3.x;cN[o+1]=cN[o+4]=V3.y;cN[o+2]=cN[o+5]=V3.z
    }
   }else{
    const cols=C.cols,rows=C.rows
    for(let r=0;r<=rows;r++)for(let c=0;c<cols;c++){
     const i=r*cols+c,i3=i*3,cl=c>0?i-1:i,cr=c<cols-1?i+1:i,ru=r>0?i-cols:i,rd=r<rows?i+cols:i
     V1.set(Pp[cr*3]-Pp[cl*3],Pp[cr*3+1]-Pp[cl*3+1],Pp[cr*3+2]-Pp[cl*3+2])
     V2.set(Pp[rd*3]-Pp[ru*3],Pp[rd*3+1]-Pp[ru*3+1],Pp[rd*3+2]-Pp[ru*3+2])
     V3.crossVectors(V2,V1);if(V3.lengthSq()<1e-10)V3.set(0,0,1);V3.normalize().transformDirection(inv)
     V4.set(Pp[i3],Pp[i3+1],Pp[i3+2]).applyMatrix4(inv)
     const o=(v0+i)*3
     cP[o]=V4.x;cP[o+1]=V4.y;cP[o+2]=V4.z;cN[o]=V3.x;cN[o+1]=V3.y;cN[o+2]=V3.z
    }
   }
  }
  cGeo.attributes.position.needsUpdate=true;cGeo.attributes.normal.needsUpdate=true
 }
 // stole: a spring-lagged bezier between the forearms sagging behind the back (rises in run / dash) + two tails
 function stoleUpdate(t,dt){
  const Hs=SH,cm=J.chest.matrixWorld,Pt=Hs.pts
  Hs.lift+=((EC[10]||0)-Hs.lift)*(dt>0?1-Math.exp(-dt*4):1)
  const L=Hs.lift
  Hs.a.set(10,-15+14*L+.8*Math.sin(t*1.3),-8.5-5*L).applyMatrix4(cm)
  Hs.b.set(-10,-15+14*L+.8*Math.sin(t*1.5+1),-8.5-5*L).applyMatrix4(cm)
  if(!Hs.init||dt>.09||Hs.c1.distanceToSquared(Hs.a)>4e4){Hs.c1.copy(Hs.a);Hs.c2.copy(Hs.b);Hs.v1.set(0,0,0);Hs.v2.set(0,0,0);Hs.init=true}
  else if(dt>0){
   const ks=45,kd=8
   Hs.v1.addScaledVector(Hs.t.subVectors(Hs.a,Hs.c1),ks*dt).multiplyScalar(Math.exp(-kd*dt));Hs.c1.addScaledVector(Hs.v1,dt)
   Hs.v2.addScaledVector(Hs.t.subVectors(Hs.b,Hs.c2),ks*dt).multiplyScalar(Math.exp(-kd*dt));Hs.c2.addScaledVector(Hs.v2,dt)
  }
  Hs.p0.set(0,-5.8,0).applyMatrix4(J.foreL.matrixWorld);Hs.p3.set(0,-5.8,0).applyMatrix4(J.foreR.matrixWorld)
  const tl=tails[0],tr=tails[1];let n=0
  for(let r=nT;r>=1;r--){Pt[n*3]=tl.pos[r*3];Pt[n*3+1]=tl.pos[r*3+1];Pt[n*3+2]=tl.pos[r*3+2];n++}
  for(let i=0;i<=nArc;i++){
   const s=i/nArc,u=1-s,b0=u*u*u,b1=3*u*u*s,b2=3*u*s*s,b3=s*s*s
   Pt[n*3]=b0*Hs.p0.x+b1*Hs.c1.x+b2*Hs.c2.x+b3*Hs.p3.x;Pt[n*3+1]=b0*Hs.p0.y+b1*Hs.c1.y+b2*Hs.c2.y+b3*Hs.p3.y;Pt[n*3+2]=b0*Hs.p0.z+b1*Hs.c1.z+b2*Hs.c2.z+b3*Hs.p3.z;n++
  }
  for(let r=1;r<=nT;r++){Pt[n*3]=tr.pos[r*3];Pt[n*3+1]=tr.pos[r*3+1];Pt[n*3+2]=tr.pos[r*3+2];n++}
  Hs.inv.copy(root.matrixWorld).invert()
  Hs.up.set(0,1,0);Hs.fw.set(0,0,1).transformDirection(cm)
  for(let i=0;i<nSh;i++){
   const j=Math.min(nSh-1,i+1),k=Math.max(0,i-1)
   Hs.t.set(Pt[j*3]-Pt[k*3],Pt[j*3+1]-Pt[k*3+1],Pt[j*3+2]-Pt[k*3+2]).normalize()
   const tz=Math.abs(Hs.t.dot(Hs.fw))
   Hs.n.copy(Hs.fw).multiplyScalar(1-tz).addScaledVector(Hs.up,tz)
   Hs.s.crossVectors(Hs.t,Hs.n);if(Hs.s.lengthSq()<1e-8)Hs.s.set(1,0,0);Hs.s.normalize()
   const end=Math.min(i,nSh-1-i),w=shW*.5*(end<2?.6+.2*end:1)*(1+.08*Math.sin(t*3+i*.7))
   Hs.n.crossVectors(Hs.s,Hs.t).normalize().transformDirection(Hs.inv)
   Hs.a.set(Pt[i*3]-Hs.s.x*w,Pt[i*3+1]-Hs.s.y*w,Pt[i*3+2]-Hs.s.z*w).applyMatrix4(Hs.inv)
   Hs.b.set(Pt[i*3]+Hs.s.x*w,Pt[i*3+1]+Hs.s.y*w,Pt[i*3+2]+Hs.s.z*w).applyMatrix4(Hs.inv)
   const o=(sV0+i*2)*3
   cP[o]=Hs.a.x;cP[o+1]=Hs.a.y;cP[o+2]=Hs.a.z;cP[o+3]=Hs.b.x;cP[o+4]=Hs.b.y;cP[o+5]=Hs.b.z
   cN[o]=cN[o+3]=Hs.n.x;cN[o+1]=cN[o+4]=Hs.n.y;cN[o+2]=cN[o+5]=Hs.n.z
  }
 }
 // ================= CONTRACT =================
 const ud=root.userData
 ud.mode=opts.game||dark?'idle':'stance'
 ud.hand=J.handR;ud.fan=fanG
 ud.pose=(t,mode,dt)=>pose(t,mode,dt)
 ud.poseSelf=ud.pose
 ud.update=(dt,t)=>pose(t,ud.mode||'idle',dt)
 ud.strike=dur=>{A.strD=Math.max(.14,dur||.3);A.strT=A.strD}
 ud.fx=(f,sh)=>{
  f=f||0;sh=sh||0
  if(f>.5&&A.lastF<=.5)A.hurt=.3
  A.lastF=f
  S.flash(Math.max(f*.85,sh*.25),f>0?P.flash:P.glow)
 }
 ud.fade=a=>S.fade(a)
 ud.makeGhost=()=>K.makeGhost(root,{color:P.ghost,opacity:.42})
 ud.syncGhost=gh=>K.syncGhost(gh)
 let gone=false
 ud.dispose=()=>{if(gone)return;gone=true;K.free(root,S,R)}
 root.flash=f=>ud.fx(f,0);root.fade=ud.fade;root.dispose=ud.dispose
 root.name='r3h1MeiLan'
 pose(0,ud.mode,0)
 return root
}
const r3h1V2=true    // wave-7 redesign gate: true = r3h1Make2 (needs kit v2), false = the wave-6 model
if(r3h1On&&r3h1Live&&r3Art.kit)r3Art.heroes[1]=r3h1V2&&r3Art.kit.headKit?r3h1Make2:r3h1Make
