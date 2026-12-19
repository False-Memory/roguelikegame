// r3hero3.js — Mistbound 3D wave 6: GU FENG "the Night Shrike" (hero 3, twin daggers). Prefix r3h3.
// r3Art.heroes[3](opts) -> THREE.Group per the HERO CONTRACT (SPEC3D wave 6): ~70 tall (crouched ~66), feet y=0, faces +Z.
// opts.lod 'hi' (lobby, per-material textures) | 'run' (in-run: 6 draw calls = soft/hard/metal/glow skinned meshes + one
// ribbon mesh for every cloth chain + one merged ink hull) | 'lo' (rival: body/glow/ribbons/ink). opts.dark = "Bloodshrike".
// Built on r3Art.kit (rig, head, materials, verlet chains). Everything is skinned to ONE skeleton (the kit rig + 4 extra
// bones: bladeR/bladeL carry Thorn/Talon so they can flip, sheathe and pulse; tipR/tipL carry the twin glints).
// userData: pose/poseSelf(t,mode,dt) modes idle|run|dash|attack|victory|defeat (+ hurt flinch from fx), update(dt,t),
// fx(flash,shimmer), fade(a), strike(dur), makeGhost()/syncGhost(gh) (one skinned silhouette, shares geometry),
// dispose(), hand (= right hand bone), anchors {handR,handL,head,chest,bladeR,bladeL}. Mirrored: group.flash/fade/dispose.

const r3h3Live=true
const r3h3Cache=new Map()          // procedural textures shared by every instance (kept for the session, like kit caches)
const r3h3Pal={
 hero:{suit:'#1c172b',jacket:'#2b2340',feather:'#3a2f58',trim:'#7a62a8',lacq:'#221a36',edge:'#b8b0d0',mask:'#3a2d4f',
  belt:'#17131f',pants:'#1a1524',band:'#3b2f5c',splint:'#8a86a0',silver:'#c4bcd8',skin:'#cfa888',hair:'#3a2e36',hood:'#231c36',
  hoodIn:'#0e0b16',scarf:'#d8d2e6',blade:'#e6e3f2',talon:'#3a3650',grip:'#3b2f5c',fuller:'#c7a6ff',iris:'#9a7ad8',rim:'#c9b0ff',
  leather:'#2a2133',pouch:'#262030',rope:'#6a5a6e',slit:'#09070d',eyeK:.45,fullK:1.0,glint:'#efe6ff',brow:'#2a2026'},
 dark:{suit:'#0e0c12',jacket:'#220c10',feather:'#3a161c',trim:'#5a1a1c',lacq:'#141016',edge:'#ff3b30',mask:'#d8cfc0',
  belt:'#0b090d',pants:'#0d0b10',band:'#3a1216',splint:'#3a3438',silver:'#5a5058',skin:'#a88a78',hair:'#141014',hood:'#120d12',
  hoodIn:'#060406',scarf:'#a01a1c',blade:'#1c1a20',talon:'#141218',grip:'#2a0f14',fuller:'#ff3b30',iris:'#ff3b30',rim:'#ff5a4a',
  leather:'#1a1216',pouch:'#160f12',rope:'#3a2a2a',slit:'#050304',eyeK:2.2,fullK:1.0,glint:'#ff8a7a',brow:'#141014'}
}
const r3h3Ok=!!(window.THREE&&typeof r3Art==='object'&&r3Art)
const r3h3M=r3h3Ok?new THREE.Matrix4():null,r3h3Qt=r3h3Ok?new THREE.Quaternion():null,r3h3Eu=r3h3Ok?new THREE.Euler():null
const r3h3V=r3h3Ok?new THREE.Vector3():null,r3h3V2=r3h3Ok?new THREE.Vector3():null,r3h3Sc=r3h3Ok?new THREE.Vector3():null
const r3h3Y=r3h3Ok?new THREE.Vector3(0,1,0):null
function r3h3SS(a,b,x){const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
// in-place transform of a geometry: translate, euler rotate (XYZ), scale (sy/sz default to sx)
function r3h3Xf(g,x,y,z,rx,ry,rz,sx,sy,sz){
 const s=sx==null?1:sx
 r3h3Eu.set(rx||0,ry||0,rz||0);r3h3Qt.setFromEuler(r3h3Eu);r3h3V.set(x||0,y||0,z||0);r3h3Sc.set(s,sy==null?s:sy,sz==null?s:sz)
 r3h3M.compose(r3h3V,r3h3Qt,r3h3Sc);g.applyMatrix4(r3h3M);return g
}
// geometry built along +Y from the origin -> placed from point a toward direction d (unit), optional roll about it
function r3h3Along(g,a,d,roll){
 if(roll)g.rotateY(roll)
 r3h3Qt.setFromUnitVectors(r3h3Y,r3h3V2.copy(d).normalize());r3h3Sc.set(1,1,1);r3h3M.compose(a,r3h3Qt,r3h3Sc);g.applyMatrix4(r3h3M);return g
}
// rounded box (clamp-and-push): w,h,d full sizes, r corner radius, n segments per axis
function r3h3RBox(w,h,d,r,n){
 const g=new THREE.BoxGeometry(w,h,d,n||3,n||3,n||3),p=g.attributes.position,ix=w/2-r,iy=h/2-r,iz=d/2-r
 for(let i=0;i<p.count;i++){
  const x=p.getX(i),y=p.getY(i),z=p.getZ(i),cx=Math.max(-ix,Math.min(ix,x)),cy=Math.max(-iy,Math.min(iy,y)),cz=Math.max(-iz,Math.min(iz,z))
  let dx=x-cx,dy=y-cy,dz=z-cz;const L=Math.hypot(dx,dy,dz)
  if(L>1e-6){dx*=r/L;dy*=r/L;dz*=r/L}
  p.setXYZ(i,cx+dx,cy+dy,cz+dz)
 }
 g.computeVertexNormals();return g
}
// lathe from an absolute [[r,y]..] profile (bottom -> top) around a vertical axis at (x,z)
function r3h3Lathe(K,prof,segs,x,z,sx,sz,phi0,phiLen){
 const g=K.lathe(prof,segs,{phi0,phiLen});if(sx||sz)g.scale(sx||1,1,sz||1);g.translate(x||0,0,z||0);return g
}

// cloth creases on a vertical lathe part: radial ripple around the axis (cx,cz), stronger toward y1
function r3h3Folds(g,cx,cz,amp,n,k,ph){
 const p=g.attributes.position
 for(let i=0;i<p.count;i++){const x=p.getX(i)-cx,z=p.getZ(i)-cz,y=p.getY(i),r=Math.hypot(x,z);if(r<1e-4)continue
  const a=Math.atan2(x,z),d=amp*(Math.sin(a*n+y*k+(ph||0))*.7+Math.sin(a*(n+3)-y*k*1.7+1.3)*.3)
  p.setX(i,cx+x*(1+d/r));p.setZ(i,cz+z*(1+d/r))}
 g.computeVertexNormals();return g
}
// ---------- textures (cached per palette + size) ----------
function r3h3Canvas(w,h){const c=document.createElement('canvas');c.width=w;c.height=h;return c}
// feather brocade: overlapping rows of down-pointing feathers (barbs), tone-on-tone, + height -> normal map
function r3h3FeatherTex(K,pal,N){
 const key='feather|'+pal.jacket+'|'+N
 let T=r3h3Cache.get(key);if(T)return T
 const cv=r3h3Canvas(N,N),g=cv.getContext('2d'),hc=r3h3Canvas(N,N),h=hc.getContext('2d')
 g.fillStyle=pal.jacket;g.fillRect(0,0,N,N);h.fillStyle='#000';h.fillRect(0,0,N,N)
 const rows=4,cols=4,fw=N/cols,fh=N/rows*1.35
 const feather=(ctx,cx,cy,col,shaft,barb)=>{
  ctx.save();ctx.translate(cx,cy)
  ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(0,-fh*.5);ctx.quadraticCurveTo(fw*.46,-fh*.2,0,fh*.5);ctx.quadraticCurveTo(-fw*.46,-fh*.2,0,-fh*.5);ctx.fill()
  ctx.strokeStyle=barb;ctx.lineWidth=Math.max(1,N/256)
  for(let k=-6;k<=6;k++){if(!k)continue;const y=k/6*fh*.38;ctx.beginPath();ctx.moveTo(0,y-fh*.05);ctx.lineTo(Math.sign(k)*fw*.3*(1-Math.abs(k)/8),y+fh*.08);ctx.stroke()
   ctx.beginPath();ctx.moveTo(0,y-fh*.05);ctx.lineTo(-Math.sign(k)*fw*.3*(1-Math.abs(k)/8),y+fh*.08);ctx.stroke()}
  ctx.strokeStyle=shaft;ctx.lineWidth=Math.max(1,N/160);ctx.beginPath();ctx.moveTo(0,-fh*.45);ctx.lineTo(0,fh*.45);ctx.stroke()
  ctx.restore()
 }
 const lite=K.shade(pal.jacket,.045),barb=K.shade(pal.jacket,.09),sh=K.shade(pal.jacket,-.18)
 for(let r=-1;r<=rows;r++)for(let c=-1;c<=cols;c++){
  const cx=(c+(r%2?.5:0))*fw,cy=r*N/rows
  // overlap shadow first, then the feather
  g.globalAlpha=.35;feather(g,cx,cy+fh*.08,sh,sh,sh);g.globalAlpha=1;feather(g,cx,cy,lite,barb,barb)
  feather(h,cx,cy,'#9a9a9a','#ffffff','#d0d0d0')
 }
 const id=h.getImageData(0,0,N,N).data,H=new Float32Array(N*N)
 for(let i=0;i<N*N;i++)H[i]=id[i*4]/255
 const map=K.canvasTex(cv,true),normalMap=K.canvasTex(K.normalFromHeight(H,N,2.2),false)
 T={map,normalMap};r3h3Cache.set(key,T)
 return T
}
// ribbon texture (u across, v along: v=1 root .. 0 tip): soft weave, 5 dark feather marks near the tip, frayed alpha
function r3h3RibbonTex(K,N){
 const key='ribbon|'+N
 let T=r3h3Cache.get(key);if(T)return T
 const W=Math.max(32,N>>2),cv=r3h3Canvas(W,N),g=cv.getContext('2d'),rnd=K.rng(31)
 g.fillStyle='#ffffff';g.fillRect(0,0,W,N)
 for(let y=0;y<N;y+=2){g.fillStyle='rgba(120,110,140,'+(.04+rnd()*.05)+')';g.fillRect(0,y,W,1)}
 g.fillStyle='rgba(40,34,52,.9)'
 for(let k=0;k<5;k++){ // feather marks: little chevrons with a shaft, near the tip
  const cy=N*(.73+k*.045),cx=W*(.3+.4*((k*37)%5)/4),s=W*.16
  g.beginPath();g.moveTo(cx,cy-s*1.3);g.quadraticCurveTo(cx+s,cy-s*.2,cx,cy+s);g.quadraticCurveTo(cx-s,cy-s*.2,cx,cy-s*1.3);g.fill()
 }
 // frayed tip + edge notches: punch alpha holes
 g.globalCompositeOperation='destination-out'
 for(let x=0;x<W;x+=2){const L=N*(.015+rnd()*.05);g.fillRect(x,N-L,1+(rnd()*2|0),L)}
 for(let k=0;k<14;k++){const y=N*(.35+rnd()*.6),L=W*(.04+rnd()*.06);g.fillRect(0,y,L,1+rnd()*2);g.fillRect(W-L,N*(.35+rnd()*.6),L,1+rnd()*2)}
 g.globalCompositeOperation='source-over'
 const map=K.canvasTex(cv,true);map.wrapS=map.wrapT=THREE.ClampToEdgeWrapping
 T={map};r3h3Cache.set(key,T)
 return T
}
// face paint with the vertical scar through the right brow and cheek (drawn once onto the kit's cached face canvas)
function r3h3Face(K,pal,lod,dark){
 const F=K.faceTex({skin:pal.skin,iris:pal.iris,brow:pal.brow,lid:'#140e12',eyeGlow:dark?'#ff3b30':undefined,lod,stubble:.15,stubbleColor:'#2a2026'})
 const img=F.map.image
 if(img&&img.getContext&&!F.map.userData.r3h3Scar){
  F.map.userData.r3h3Scar=true
  const g=img.getContext('2d'),W=img.width,H=img.height
  g.lineCap='round'
  for(const [c,w] of [['rgba(120,70,70,.55)',.009],['rgba(236,196,182,.9)',.004]]){
   g.strokeStyle=c;g.lineWidth=Math.max(1,H*w);g.beginPath();g.moveTo(W*.433,H*.30);g.lineTo(W*.437,H*.37);g.lineTo(W*.432,H*.44);g.stroke()
   g.beginPath();g.moveTo(W*.438,H*.495);g.lineTo(W*.442,H*.56);g.stroke()
  }
  F.map.needsUpdate=true
 }
 return F
}

// ---------- the model ----------
function r3h3Make(opts){
 opts=opts||{}
 const K=r3Art.kit
 if(!K)throw new Error('r3hero3: r3Art.kit missing')
 const lod=opts.lod==='hi'||opts.lod==='lo'?opts.lod:'run',dark=!!opts.dark,HI=lod==='hi',LO=lod==='lo',RUN=lod==='run'
 const pal=dark?r3h3Pal.dark:r3h3Pal.hero
 const sg=n=>Math.max(3,Math.round(n*(HI?2:LO?.6:1)))
 const hx=RUN?1.08:1,wl=RUN?1.15:1,wt=RUN?1.5:LO?1.3:1,sw=RUN?1.3:1   // in-run exaggeration (head, weapon length/thickness, scarf width)
 const S=K.set({rim:pal.rim,lod,rimStrength:HI?.6:dark?.7:1.2,rimPower:2.5})
 const R=K.rig({height:70,heads:7.5,shoulders:.95,arms:1.04})
 const root=new THREE.Group();root.name='r3h3GuFeng';root.add(R.root)
 // extra bones: blades (children of the hands, at the fist) and their tips (glints)
 const mkB=(name,par,x,y,z)=>{const b=new THREE.Bone();b.name=name;b.position.set(x,y,z);R.j[par].add(b);R.j[name]=b;return b}
 const bR=mkB('bladeR','handR',0,-3.0,.25),bL=mkB('bladeL','handL',0,-3.0,.25)
 const thornL=17*wl,talonL=15*wl
 const tR=mkB('tipR','bladeR',0,0,2.2+thornL+.4),tL=mkB('tipL','bladeL',0,.65*(RUN?1.2:1)+.012*talonL*talonL,-(2.0+talonL+.1))
 const bones=R.bones.concat([bR,bL,tR,tL]),BI={}
 bones.forEach((b,i)=>{BI[b.name]=i})
 root.updateMatrixWorld(true)
 const W=n=>R.j[n].getWorldPosition(new THREE.Vector3())
 // rest-pose segments for automatic weights
 const kid={hips:'spine',spine:'chest',chest:'neck',neck:'head',clavL:'armL',armL:'foreL',foreL:'handL',clavR:'armR',armR:'foreR',foreR:'handR',
  thighL:'shinL',shinL:'footL',thighR:'shinR',shinR:'footR'}
 const segA=bones.map(b=>b.getWorldPosition(new THREE.Vector3())),segB=bones.map((b,i)=>{
  const n=b.name,a=segA[i]
  if(kid[n])return W(kid[n])
  if(n==='head')return a.clone().add(new THREE.Vector3(0,9.3,0))
  if(n.startsWith('foot'))return a.clone().add(new THREE.Vector3(0,-2.8,8.4))
  if(n.startsWith('hand'))return a.clone().add(new THREE.Vector3(0,-6,0))
  return a.clone()})
 const parts={}
 const colC=new Map(),cc=h=>{let c=colC.get(h);if(!c){c=new THREE.Color(h);colC.set(h,c)}return c}
 const tmpW=new Float32Array(bones.length),pv=new THREE.Vector3(),ab=new THREE.Vector3(),pt=new THREE.Vector3()
 // add a part (geometry in rest-pose world space) to a material class with a vertex colour (hex, fn(x,y,z)->hex|Color,
 // or k>1 multiplier via {c,k}) and a skin binding (bone name = rigid, array = automatic weights)
 function add(cls,g,col,sk,pw){
  const pos=g.attributes.position,n=pos.count
  if(!g.attributes.normal)g.computeVertexNormals()
  if(!g.attributes.color||col!=null){
   const C=new Float32Array(n*3)
   for(let i=0;i<n;i++){
    let c=col,k=1
    if(typeof col==='function')c=col(pos.getX(i),pos.getY(i),pos.getZ(i))
    if(c&&c.c){k=c.k;c=c.c}
    const q=c&&c.isColor?c:cc(c||'#ff00ff');C[i*3]=q.r*k;C[i*3+1]=q.g*k;C[i*3+2]=q.b*k
   }
   g.setAttribute('color',new THREE.BufferAttribute(C,3))
  }
  const SI=new Float32Array(n*4),SWt=new Float32Array(n*4)
  if(typeof sk==='string'){const b=BI[sk];for(let i=0;i<n;i++){SI[i*4]=b;SWt[i*4]=1}}
  else{
   const ids=sk.map(s=>BI[s]),p=pw||3
   for(let i=0;i<n;i++){
    pv.fromBufferAttribute(pos,i)
    for(let s=0;s<ids.length;s++){
     const A=segA[ids[s]],B=segB[ids[s]];ab.subVectors(B,A);const ll=ab.lengthSq()
     let t=ll>0?pt.subVectors(pv,A).dot(ab)/ll:0;t=t<0?0:t>1?1:t
     pt.copy(A).addScaledVector(ab,t)
     const dx=pv.x-pt.x,dy=(pv.y-pt.y)*.6,dz=pv.z-pt.z
     tmpW[s]=1/Math.pow(Math.sqrt(dx*dx+dy*dy+dz*dz)+1.4,p)
    }
    let tot=0
    for(let k=0;k<3;k++){let best=-1,bw=0;for(let s=0;s<ids.length;s++)if(tmpW[s]>bw){bw=tmpW[s];best=s}
     if(best<0)break;SI[i*4+k]=ids[best];SWt[i*4+k]=bw;tot+=bw;tmpW[best]=0}
    for(let k=0;k<3;k++)SWt[i*4+k]/=tot||1
    for(let s=0;s<ids.length;s++)tmpW[s]=0
   }
  }
  g.setAttribute('skinIndex',new THREE.BufferAttribute(SI,4))
  g.setAttribute('skinWeight',new THREE.BufferAttribute(SWt,4))
  ;(parts[cls]||(parts[cls]=[])).push(g)
  return g
 }
 const pHead=W('head'),pChest=W('chest')
 const sideL=1,sideR=-1

 // ===== torso: suit, jacket (crossed, sleeveless, hip length), collar, belts, half-plate =====
 const suitP=[[0,31.6],[5.0,32],[5.9,34],[6.0,36.6],[5.3,39.6],[4.5,43],[4.7,45],[5.8,48.4],[6.7,51.5],[6.95,54],[6.3,56.4],[4.7,58.1],[2.7,59.1],[2.4,61.2]]
 add('suit',r3h3Folds(r3h3Lathe(K,suitP,sg(16),0,.2,1,.64),0,.2,.12,9,.5),pal.suit,['hips','spine','chest','neck'])
 const jacP=[[6.25,33.0],[6.55,34.2],[6.45,36.6],[5.8,39.6],[5.0,43],[5.2,45],[6.3,48.4],[7.2,51.5],[7.45,54],[6.8,56.4],[5.1,57.9]]
 const jr=y=>{for(let i=0;i<jacP.length-1;i++){const a=jacP[i],b=jacP[i+1];if(y<=b[1]){const t=(y-a[1])/(b[1]-a[1]);return a[0]+(b[0]-a[0])*Math.max(0,Math.min(1,t))}}return jacP[jacP.length-1][0]}
 const jsz=.66,onJ=(a,y,off)=>{const r=jr(y)+off;return new THREE.Vector3(Math.sin(a)*r,y,Math.cos(a)*r*jsz+.2)}
 add(HI?'jacket':'suit',r3h3Lathe(K,jacP,sg(18),0,.2,1,jsz),HI?'#ffffff':pal.jacket,['hips','spine','chest'])
 // crossed lapel (right over left) + hem and armhole bindings
 {const pts=[];for(let i=0;i<=9;i++){const t=i/9;pts.push(onJ(.42-1.3*t,57.6-23.0*t,.18))}
  add('trim',K.strap(pts,.3,.95*(RUN?1.3:1),{segs:sg(18)}),pal.trim,['hips','spine','chest'])
  const pts2=[];for(let i=0;i<=5;i++){const t=i/5;pts2.push(onJ(-.42+.5*t,57.6-11*t,.12))}
  add('trim',K.strap(pts2,.25,.8,{segs:sg(10)}),pal.trim,['spine','chest'])
  const hem=[];for(let i=0;i<24;i++){const a=i/24*Math.PI*2;hem.push(onJ(a,33.25,.08))}
  add('trim',K.tube(hem,.42,{sides:5,segs:sg(32),closed:true,caps:false}),pal.trim,['hips','spine'])}
 // high collar + hood mantle over the shoulders
 add('suit',r3h3Lathe(K,[[3.1,57.4],[2.95,59.5],[2.75,61.4]],sg(14),0,.4,1,.92),pal.suit,['neck','chest'])
 {const m=K.skirt({rTop:3.7*hx,rBot:9.0,h:7.6,segs:sg(28),rows:4,folds:9,depth:.5,bell:.8,sz:.78,jag:.06,jagN:5})
  r3h3Xf(m,0,61.3,.1);add('suit',m,pal.hood,['neck','chest'],4)}
 // wound scarf over the mantle + knot at the back-left where the tails leave
 {for(const [r0,tb,y0,tl,ph] of [[4.3,1.05,60.0,.16,0],[4.0,.95,58.7,-.1,2]]){const t=new THREE.TorusGeometry(r0*hx,tb*sw*.9,sg(6),sg(22)),q=t.attributes.position
   for(let i=0;i<q.count;i++){const a=Math.atan2(q.getY(i),q.getX(i)),k=1+.07*Math.sin(a*5+ph)+.04*Math.sin(a*11);q.setXYZ(i,q.getX(i)*k,q.getY(i)*k,q.getZ(i)*(1+.25*Math.sin(a*3+ph)))}
   t.computeVertexNormals();r3h3Xf(t,0,y0,.15,Math.PI/2+tl,0,0,1,1,.86);add('scarf',t,pal.scarf,['neck','chest'])}
  const k=new THREE.SphereGeometry(1.5*sw*.9,sg(8),sg(6));r3h3Xf(k,1.9,58.6,-3.2,0,0,0,1,.85,.8);add('scarf',k,pal.scarf,'chest')}
 // double belt, slanted second belt, thorn buckle, pouches, rope coil, crossed sheaths at the small of the back
 add('leather',r3h3Lathe(K,[[6.0,39.1],[6.2,39.5],[6.2,41.5],[6.0,41.9]],sg(18),0,.2,1,.7),pal.belt,['hips','spine'])
 {const t=new THREE.TorusGeometry(6.4,.6,4,sg(22));t.rotateX(Math.PI/2);t.scale(1,1,.72);t.rotateZ(-.2);t.translate(0,37.4,.2);add('leather',t,pal.belt,'hips')
  const bk=new THREE.OctahedronGeometry(1,0);r3h3Xf(bk,0,40.5,4.35,0,0,0,.95,1.65,.4);add('metal',bk,pal.silver,'hips')
  const sp=new THREE.ConeGeometry(.32,1.9,4);r3h3Xf(sp,.9,41.3,4.4,0,0,-.9);add('metal',sp,pal.silver,'hips')
  const pouch=(a,y,w,h)=>{const g=r3h3RBox(w,h,1.5,.45,HI?3:2);r3h3Xf(g,Math.sin(a)*6.7,y,Math.cos(a)*6.7*.72+.2,0,a,0);add('leather',g,pal.pouch,'hips')
   if(!LO){const f=r3h3RBox(w*1.02,h*.42,1.62,.3,2);r3h3Xf(f,Math.sin(a)*6.75,y+h*.3,Math.cos(a)*6.75*.72+.2,0,a,0);add('leather',f,K.shade(pal.pouch,-.25),'hips')}}
  pouch(-1.15,38.6,2.4,2.8);pouch(-1.75,38.2,2.0,2.4);pouch(1.5,38.8,2.2,2.6)
  if(!LO){const rc=new THREE.TorusGeometry(1.7,.38,5,sg(14));r3h3Xf(rc,-4.6,36.6,-3.7,0,-.8,0);add('leather',rc,pal.rope,'hips')
   const hk=K.tube([[-5.7,35.2,-4.4],[-6.1,33.6,-4.6],[-5.6,32.8,-4.5],[-5.2,33.3,-4.3]],.22,{sides:4,segs:8});add('metal',hk,pal.silver,'hips')}
  for(const s of [1,-1]){
   const sh=K.lathe([[0,0],[.55,.6],[.95,2],[.95,13.5],[.7,15]],sg(8),{sx:1,sz:.45})
   r3h3Xf(sh,0,0,0,0,0,0);sh.rotateZ(s*(Math.PI/2-.42));sh.translate(s*6.2,36.2,-4.8);add('lacquer',sh,pal.lacq,['hips','spine'])
   const ch=new THREE.ConeGeometry(.75,1.6,sg(6));ch.rotateZ(s*(Math.PI/2-.42)-Math.PI);ch.translate(s*6.25+(-s)*0.05,36.2,-4.85);add('metal',ch,pal.silver,'hips')
  }}
 // chest half-plate over the heart (left), 5 rivets, cross-strap to the right hip, tooled shrike
 {const pl=r3h3Lathe(K,[[6.85,47.2],[7.65,49],[7.95,52],[7.75,55],[7.0,56.4]],sg(10),0,.2,1,jsz,-.05,1.2)
  add('lacquer',pl,pal.lacq,'chest')
  const plE=[];for(let i=0;i<=10;i++){const t=i/10;plE.push(onJ(-.05+1.2*t,47.3,.65))}
  add('metal',K.tube(plE,.2,{sides:4,segs:sg(12),caps:false}),pal.silver,'chest')
  for(let i=0;i<5;i++){const a=.05+i*.26,y=i%2?55.2:48.4,r=new THREE.SphereGeometry(.34,5,4),q=onJ(a,y,.8);r.translate(q.x,q.y,q.z);add('metal',r,pal.silver,'chest')}
  const st=[];for(let i=0;i<=9;i++){const t=i/9;st.push(onJ(.55-1.85*t,55.8-18.5*t,.55+.25*Math.sin(t*Math.PI)))}
  add('leather',K.strap(st,.32,1.35,{segs:sg(16)}),pal.leather,['hips','spine','chest'])
  if(!LO){const sh=new THREE.Shape();sh.moveTo(0,1.1);sh.lineTo(.5,.3);sh.lineTo(1.6,.1);sh.lineTo(.4,-.2);sh.lineTo(.2,-1);sh.lineTo(-.25,-.25);sh.lineTo(-1.3,-.5);sh.lineTo(-.5,.4);sh.lineTo(0,1.1)
   const bg=new THREE.ExtrudeGeometry(sh,{depth:.18,bevelEnabled:false});const q=onJ(.6,51.6,.82);r3h3Xf(bg,q.x,q.y,q.z,0,.6,0,.95)
   add('metal',bg,K.shade(pal.lacq,.35),'chest')}}

 // ===== arms =====
 for(const s of [sideL,sideR]){
  const L=s>0?'L':'R',sh=W('arm'+L),el=W('fore'+L),wr=W('hand'+L)
  const del=new THREE.SphereGeometry(2.55,sg(10),sg(8));r3h3Xf(del,sh.x-s*.45,sh.y-.1,sh.z,0,0,0,1.05,1.1,.95);add('suit',del,pal.suit,['chest','clav'+L,'arm'+L],4)
  const ua=sh.y-el.y
  add('suit',r3h3Folds(r3h3Lathe(K,[[1.95,el.y-.4],[2.05,el.y+ua*.3],[2.45,el.y+ua*.72],[2.5,sh.y-.5],[1.6,sh.y+.6]],sg(12),sh.x,0),sh.x,0,.16,5,.9,s),pal.suit,['arm'+L,'fore'+L])
  const fa=el.y-wr.y
  add('suit',r3h3Lathe(K,[[1.4,wr.y-.3],[1.5,wr.y+fa*.3],[1.9,wr.y+fa*.75],[2.0,el.y+.4]],sg(10),el.x,0),pal.suit,['arm'+L,'fore'+L,'hand'+L])
  // vambrace (leather) + 3 steel splints on the outer face (+ 4 thorn spikes in loops on the left)
  const vb=r3h3Lathe(K,[[1.85,wr.y+.3],[1.95,wr.y+1.2],[2.25,wr.y+fa*.7],[2.3,el.y-1.4],[2.05,el.y-.8]],sg(10),el.x,0,1,.95)
  add('leather',vb,pal.lacq,['fore'+L])
  for(let k=-1;k<=1;k++){const a=s*Math.PI/2+k*.55,g=r3h3RBox(.55,fa-3.2,.3,.12,1),r=2.12
   r3h3Xf(g,el.x+Math.sin(a)*r,wr.y+fa*.48+.6,Math.cos(a)*r,0,a,0);add('metal',g,pal.splint,'fore'+L)}
  const band=new THREE.TorusGeometry(1.95,.28,4,sg(12));r3h3Xf(band,el.x,wr.y+1.4,0,Math.PI/2,0,0,1,1,.95);add('leather',band,pal.band,'fore'+L)
  if(s>0)for(let k=0;k<4;k++){const y=wr.y+2.5+k*2.1,a=Math.PI/2+.35,sp=new THREE.ConeGeometry(.36,2.1,4);r3h3Xf(sp,el.x+Math.sin(a)*2.55,y+.6,Math.cos(a)*2.55,0,0,-.08);add('metal',sp,pal.silver,'foreL')
   if(!LO){const lp=new THREE.TorusGeometry(.42,.12,3,6);r3h3Xf(lp,el.x+Math.sin(a)*2.4,y,Math.cos(a)*2.4,Math.PI/2,0,0);add('leather',lp,pal.belt,'foreL')}}
  // fist (fingerless glove: dark back, skin fingers), thumb
  const fist=r3h3RBox(2.3,3.4,2.7,.8,HI?4:2);r3h3Xf(fist,wr.x-s*.05,wr.y-2.9,.25)
  add('skin',fist,(x,y,z)=>y>wr.y-2.6||Math.abs(x-wr.x)<.4&&z<.6?pal.leather:pal.skin,'hand'+L)
  if(HI)for(let k=0;k<4;k++){const kn=new THREE.SphereGeometry(.42,6,4);kn.scale(1,.8,1);kn.translate(wr.x-s*1.05,wr.y-4.1+(k>1?0:0),-.75+k*.62);add('skin',kn,pal.skin,'hand'+L)}
  const th=r3h3RBox(.9,2.1,.95,.4,2);r3h3Xf(th,wr.x+s*.75,wr.y-2.0,1.35,-.5,0,s*.2);add('skin',th,pal.skin,'hand'+L)
  const wrap=new THREE.CylinderGeometry(1.35,1.45,1.0,sg(8),1,true);r3h3Xf(wrap,wr.x,wr.y-.5,.1,0,0,0,1,1,1.12);add('leather',wrap,pal.leather,'hand'+L)
 }
 // LEFT spaulder: 4 feather-shaped lacquer lames, each backed by a thin silver edge (red-hot on the rival), overlapping down
 {const sh=W('armL'),lame=new THREE.Shape(),L=5.4,Wd=2.6
  lame.moveTo(0,L*.5);lame.quadraticCurveTo(Wd*.62,L*.25,Wd*.42,-L*.12);lame.quadraticCurveTo(Wd*.22,-L*.38,0,-L*.5);lame.quadraticCurveTo(-Wd*.22,-L*.38,-Wd*.42,-L*.12);lame.quadraticCurveTo(-Wd*.62,L*.25,0,L*.5)
  const bend=(g,Rc)=>{const p=g.attributes.position;for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),a=x/Rc;p.setXYZ(i,Math.sin(a)*(Rc+z),p.getY(i),Math.cos(a)*(Rc+z)-Rc)}g.computeVertexNormals();return g}
  for(let i=0;i<4;i++){
   const mk=(sc,dep,bev)=>{const g=new THREE.ExtrudeGeometry(lame,{depth:dep,bevelEnabled:!!bev,bevelThickness:.1,bevelSize:.1,bevelSegments:1,curveSegments:HI?8:LO?3:4,steps:1});g.translate(0,0,-dep/2);g.scale(sc*(1.95-i*.15),sc*1.18,1);return bend(g,3.6)}
   const rz=1.0-i*.2,y=sh.y+2.0-i*2.6,x=sh.x+1.55+i*.3
   const place=g=>{g.rotateY(Math.PI/2);g.rotateZ(rz);g.rotateX(.12*(i-1.5));g.translate(x,y,(i-1.5)*.25);return g}
   add('lacquer',place(mk(1,.42,!LO)),pal.lacq,'armL')
   const e=place(mk(1.09,.18,false));e.translate(-.12,-.06,0)
   add(dark?'glow':'metal',e,dark?{c:pal.edge,k:.9}:pal.edge,'armL')
  }
  const strap=new THREE.TorusGeometry(2.7,.3,4,sg(14));r3h3Xf(strap,sh.x,sh.y-6.2,0,Math.PI/2,0,0,1,1,1);add('leather',strap,pal.leather,'armL')}

 // ===== legs: trousers, kneecaps, calf bulge, mid-calf wrapped boots, greave splints, thigh knife =====
 for(const s of [sideL,sideR]){
  const L=s>0?'L':'R',hp=W('thigh'+L),kn=W('shin'+L),an=W('foot'+L),th=hp.y-kn.y,shn=kn.y-an.y
  add('suit',r3h3Folds(r3h3Lathe(K,[[2.6,kn.y-.6],[2.85,kn.y+th*.2],[3.75,kn.y+th*.65],[3.8,hp.y+.2],[3.2,hp.y+2.2]],sg(14),hp.x-s*.15,.1),hp.x-s*.15,.1,.2,4,.55,s*2),pal.pants,['hips','thigh'+L,'shin'+L],4)
  const kc=new THREE.SphereGeometry(1.15,sg(8),sg(6));r3h3Xf(kc,kn.x,kn.y+.2,1.9,0,0,0,1,1.2,.6);add('suit',kc,pal.pants,['thigh'+L,'shin'+L])
  const sg2=r3h3Lathe(K,[[1.75,an.y+5],[2.05,an.y+shn*.4],[2.6,an.y+shn*.68],[2.7,kn.y-.2],[2.55,kn.y+.8]],sg(12),kn.x,0)
  {const p=sg2.attributes.position;for(let i=0;i<p.count;i++){const y=p.getY(i),z=p.getZ(i);if(z<0)p.setZ(i,z*(1+.32*Math.exp(-Math.pow((y-(kn.y-shn*.35))/3.2,2))))}sg2.computeVertexNormals()}
  add('suit',sg2,pal.pants,['thigh'+L,'shin'+L])
  const boot=r3h3Lathe(K,[[1.95,an.y-1.2],[2.05,an.y+1],[2.15,an.y+5],[2.35,an.y+8.4],[2.15,an.y+9.2]],sg(12),an.x,.1)
  add('leather',boot,pal.belt,['shin'+L,'foot'+L])
  for(let k=0;k<3;k++){const b=new THREE.TorusGeometry(2.2+k*.06,.33,4,sg(12));r3h3Xf(b,an.x,an.y+2.6+k*2.4,.1,Math.PI/2+(k%2?.12:-.12),0,0,1,1,1);add('suit',b,pal.band,'shin'+L)}
  const ft=r3h3RBox(3.3,2.6,8.4,1.1,HI?3:2);r3h3Xf(ft,an.x,1.55,2.1);add('leather',ft,pal.belt,'foot'+L)
  const sole=r3h3RBox(3.45,.8,8.7,.35,1);r3h3Xf(sole,an.x,.4,2.1);add('leather',sole,'#0a080c','foot'+L)
  const gv=r3h3RBox(1.3,8.6,.4,.18,1);r3h3Xf(gv,kn.x,an.y+shn*.55,2.55,-.08,0,0);add('lacquer',gv,pal.lacq,'shin'+L)
  if(!LO){const gv2=r3h3RBox(.35,8.4,.2,.1,1);r3h3Xf(gv2,kn.x,an.y+shn*.55,2.82,-.08,0,0);add('metal',gv2,pal.splint,'shin'+L)}
  if(s<0){const ts=new THREE.TorusGeometry(3.75,.32,4,sg(14));r3h3Xf(ts,hp.x,kn.y+th*.55,.15,Math.PI/2,0,0,1,1,.95);add('leather',ts,pal.leather,'thighR')
   const kf=r3h3RBox(1.1,5.2,.55,.2,1);r3h3Xf(kf,hp.x-3.6,kn.y+th*.5,.4,0,0,.06);add('lacquer',kf,pal.lacq,'thighR')
   const kh=new THREE.CylinderGeometry(.32,.32,2.4,5);r3h3Xf(kh,hp.x-3.6,kn.y+th*.5+3.6,.4);add('metal',kh,pal.silver,'thighR')}
 }

 // ===== head: sculpted face (hi: painted + eyeballs; run/lo: vertex colour + glow irises), mask shell, hair, hood =====
 const HP={w:7.4*hx,h:9.3*hx,d:8.4*hx,jaw:.7,chin:1.15,cheek:1.2,brow:1.3,nose:1.05,seg:HI?44:LO?14:22}
 const hy=60.7,hz=.15
 const headG=K.head(HP);const eyes=headG.userData.eyes,eyeR=headG.userData.eyeR
 headG.translate(0,hy,hz)
 add(HI?'face':'skin',headG,HI?'#ffffff':(x,y,z)=>{const fy=(y-hy)/HP.h;return fy>.5&&fy<.6&&z>2?K.shade(pal.skin,-.35):pal.skin},'head')
 add('skin',K.lathe([[2.0,57.8],[2.1,61.6]],sg(8),{}),pal.skin,['neck','head'])
 if(HI){
  for(const e of eyes){const m=K.eye({set:S,r:eyeR,iris:pal.iris,glow:dark?'#ff3b30':undefined});const g=m.geometry;g.translate(e[0],e[1]+hy,e[2]+hz);(parts.eye||(parts.eye=[]));parts.eyeMat=m.material;add('eye',g,'#ffffff','head')}
 }else for(const e of eyes){const g=new THREE.SphereGeometry(eyeR*(LO?1.5:1.25),6,4);g.scale(1.25,.7,.6);g.translate(e[0],e[1]+hy,e[2]+hz+eyeR*.55);add('glow',g,{c:pal.iris,k:pal.eyeK*(dark?1:1.6)},'head')}
 // mask: an offset shell of the face from the nose bridge to the chin, beak ridge, slits
 {const mg=K.head(HP),p=mg.attributes.position,nr=mg.attributes.normal,idx=mg.index.array,keep=[],ok=new Uint8Array(p.count),hw=HP.w*.5
  const rowH=1/Math.round(HP.seg*.8)
  for(let i=0;i<p.count;i++){const x=p.getX(i),z=p.getZ(i),ax=Math.abs(x)/hw,top=.5-.2*ax*ax;let y=p.getY(i),fy=y/HP.h
   if(fy>=top&&fy<top+rowH*1.6&&z>HP.d*.06){fy=top-.002;y=fy*HP.h;p.setY(i,y)}
   ok[i]=z>HP.d*.06&&fy<top&&fy>.0&&ax<.98?1:0
   const ridge=.38*hx*Math.exp(-Math.pow(x/(.055*HP.w),2))*r3h3SS(.0,.12,fy)*(1-r3h3SS(.42,.5,fy))
   p.setXYZ(i,x+nr.getX(i)*.3,y+nr.getY(i)*.3,z+nr.getZ(i)*.3+ridge)}
  for(let t=0;t<idx.length;t+=3)if(ok[idx[t]]&&ok[idx[t+1]]&&ok[idx[t+2]])keep.push(idx[t],idx[t+1],idx[t+2])
  mg.setIndex(keep);mg.computeVertexNormals();mg.translate(0,hy,hz)
  const crack=(x,y)=>{if(!dark||x<0)return false;const fy=(y-hy)/HP.h;return Math.abs(x-(1.2+Math.sin(fy*40)*.35+fy*3))<.16&&fy>.12&&fy<.47}
  add('lacquer',mg,(x,y)=>crack(x,y)?'#2a2220':pal.mask,'head')
  if(!LO){const near=(tx,ty)=>{let bi=0,bd=1e9;for(let i=0;i<p.count;i++){if(!ok[i])continue;const dx=p.getX(i)-tx,dy=p.getY(i)-ty,d=dx*dx+dy*dy;if(d<bd){bd=d;bi=i}}return bi}
   for(const s of [1,-1])for(let k=0;k<3;k++){const i=near(s*(1.5+k*.38)*hx,hy+(2.0+k*.6)*hx),g=r3h3RBox(.7*hx,.13,.16,.05,1)
    g.rotateZ(s*(.55+k*.1));r3h3Qt.setFromUnitVectors(new THREE.Vector3(0,0,1),new THREE.Vector3(mg.attributes.normal.getX(i),mg.attributes.normal.getY(i),mg.attributes.normal.getZ(i)))
    g.applyQuaternion(r3h3Qt);const nn=mg.attributes.normal;g.translate(p.getX(i)-nn.getX(i)*.04,p.getY(i)-nn.getY(i)*.04,p.getZ(i)-nn.getZ(i)*.04);add('lacquer',g,pal.slit,'head')}}}
 // hair: forelocks out of the hood over the scarred brow
 {const roots=[],n=HI?6:LO?2:3
  for(let i=0;i<n;i++){const u=n>1?i/(n-1):.5,x=(-2.4+2.2*u+(u>.6?1.6:0))*hx;roots.push({p:[x,hy+(7.55-Math.abs(x)*.2)*hx,(3.55-Math.abs(x)*.2)*hx],d:[-.55-u*.3,-.55,.5],len:(2.2+((i*7)%3)*.5)*hx,w:(HI?.55:.9)*hx})}
  const g=K.strands({roots,center:[0,hy+4.6*hx,0],segs:HI?4:2,gravity:.35,curl:.3,taper:.15});add('hair',g,pal.hair,'head')
  const cap=new THREE.SphereGeometry(4.1*hx,sg(12),sg(8),0,Math.PI*2,0,Math.PI*.55);r3h3Xf(cap,0,hy+4.85*hx,-.25*hx,-.25,0,0,1,1,1.06);add('hair',cap,pal.hair,'head')}
 // hood: ellipsoid shell (dir-space deformation) with a face opening whose rim tunnels inward, a forward peak and a
 // pointed back crest; inner shell darker; lilac stitch along the opening
 {const hc=new THREE.Vector3(0,hy+4.65*hx,hz-.05),rx=4.85*hx,ry=5.45*hx,rz=5.35*hx,tip=new THREE.Vector3(0,.7,-.71).normalize()
  const ox=.53,oy=.62,oy0=-.26
  const at=(nx,ny,nz,off,out)=>{
   let x=nx*rx,y=ny*ry,z=nz*rz
   const pk=r3h3SS(.05,.6,ny)*r3h3SS(-.05,.6,nz);z+=1.6*hx*pk;y-=.55*hx*pk
   const d=nx*tip.x+ny*tip.y+nz*tip.z,b=Math.exp(-(1-d)/.05)*4.6*hx;x+=tip.x*b;y+=tip.y*b;z+=tip.z*b
   if(ny<-.2){const k=1+(-.2-ny)*.4;x*=k;z*=k}
   const fold=.16*hx*Math.sin(Math.atan2(nx,nz)*7)*r3h3SS(.1,-.6,ny)*(nz<.2?1:0);x+=nx*fold;z+=nz*fold
   return out.set(hc.x+x+nx*off,hc.y+y+ny*off,hc.z+z+nz*off)}
  const inside=(nx,ny,nz)=>nz>0&&(nx/ox)*(nx/ox)+((ny-oy0)/oy)*((ny-oy0)/oy)<1
  const mkShell=(off,flip)=>{
   const g=new THREE.SphereGeometry(1,HI?40:LO?14:24,HI?26:LO?9:16,0,Math.PI*2,0,Math.PI*.8),p=g.attributes.position,ix=g.index.array,n=p.count,inn=new Uint8Array(n),keep=[]
   for(let i=0;i<n;i++)inn[i]=inside(p.getX(i),p.getY(i),p.getZ(i))?1:0
   for(let t=0;t<ix.length;t+=3){const a=ix[t],b=ix[t+1],c=ix[t+2];if(inn[a]&&inn[b]&&inn[c])continue;flip?keep.push(a,c,b):keep.push(a,b,c)}
   const v=new THREE.Vector3()
   for(let i=0;i<n;i++){let nx=p.getX(i),ny=p.getY(i),nz=p.getZ(i)
    if(inn[i]){const e=Math.sqrt((nx/ox)*(nx/ox)+((ny-oy0)/oy)*((ny-oy0)/oy))||1;nx/=e;ny=(ny-oy0)/e+oy0;nz=Math.sqrt(Math.max(0,1-nx*nx-ny*ny))}
    at(nx,ny,nz,off,v);p.setXYZ(i,v.x,v.y,v.z)}
   g.setIndex(keep);g.computeVertexNormals();return g}
  add('suit',mkShell(0,false),pal.hood,'head')
  add('suit',mkShell(-.42,true),pal.hoodIn,'head')
  const rim=[],v=new THREE.Vector3()
  for(let i=0;i<=40;i++){const a=-Math.PI*.5+(i/40)*Math.PI*2,nx=ox*Math.cos(a)*1.0,ny=oy0+oy*Math.sin(a)
   if(ny<-.78)continue;const nz=Math.sqrt(Math.max(0,1-nx*nx-ny*ny));rim.push(at(nx,ny,nz,.05,v).clone())}
  if(rim.length>3)add('trim',K.tube(rim,.34*(RUN?1.2:1),{sides:5,segs:sg(30),caps:false}),pal.trim,'head')}

 // ===== weapons (blade bones, rest frame = world axes at the fist) =====
 const fR=W('bladeR'),fL=W('bladeL')
 // Thorn (R, forward grip, along +Z): ring pommel + cord, wrapped grip, S-guard, diamond stiletto blade with glowing fuller
 {const at=(g)=>{g.translate(fR.x,fR.y,fR.z);return g}
  const prof=[];const gl=4.6,gr=.6*(RUN?1.25:1)
  for(let i=0;i<=8;i++){const y=-3.0+gl*i/8;prof.push([gr+(i%2?.08:0),y])}
  const grip=K.lathe([[0,-3.05]].concat(prof,[[0,1.6]]),sg(8));grip.rotateX(Math.PI/2);add('metal',at(grip),pal.grip,'bladeR')
  const ring=new THREE.TorusGeometry(.95,.24*(RUN?1.3:1),5,sg(12));ring.rotateY(Math.PI/2);ring.translate(0,0,-4.1);add('metal',at(ring),pal.silver,'bladeR')
  if(!LO)add('leather',at(K.tube([[0,-.9,-4.2],[0,-2.2,-4.7],[0,-3.4,-4.3],[0,-4.2,-4.9]],.17,{sides:4,segs:8})),'#0c0a10','bladeR')
  add('metal',at(K.tube([[0,2.2,2.6],[0,1.5,1.75],[0,0,1.9],[0,-1.5,2.0],[0,-2.2,1.2]],.3*(RUN?1.3:1),{sides:5,segs:sg(10)})),pal.silver,'bladeR')
  const bw=.85*(RUN?1.25:1),bt=.26*wt,b0=2.2,bl=thornL
  // 4-segment lathe = diamond section (edges on x/z); x squashed to the thickness; length Y -> +Z, width Z -> Y
  let bg=K.lathe([[0,0],[bw*.95,.25],[bw,1.2],[bw*.92,bl*.62],[bw*.55,bl*.88],[0,bl]],4);bg=bg.toNonIndexed();bg.scale(bt/bw,1,1);bg.computeVertexNormals()
  bg.rotateX(Math.PI/2);bg.translate(0,0,b0);add(HI?'blade':'metal',at(bg),(x,y,z)=>pal.blade,'bladeR')
  const fu=r3h3RBox(bt*2.08,.32*(RUN?1.2:1),bl*.62,.05,1);fu.translate(0,0,b0+1.4+bl*.31);add('glow',at(fu),{c:pal.fuller,k:pal.fullK},'bladeR')}
 // Talon (L, reverse grip, blade along -Z): crescent guard, wrapped grip + cap, curved clipped-hook blade with a sawback,
 // dark-blued flat with only the edge bright
 {const at=(g)=>{g.translate(fL.x,fL.y,fL.z);return g}
  const gr=.62*(RUN?1.25:1),prof=[[0,-1.3]];for(let i=0;i<=8;i++)prof.push([gr+(i%2?.08:0),-1.2+i*.55]);prof.push([0,3.4])
  const grip=K.lathe(prof,sg(8));grip.rotateX(Math.PI/2);add('metal',at(grip),pal.grip,'bladeL')
  const cap=new THREE.SphereGeometry(.8,sg(6),sg(4));cap.translate(0,0,3.5);add('metal',at(cap),pal.silver,'bladeL')
  const cr=[];for(let i=0;i<=8;i++){const a=-1.25+2.5*i/8;cr.push([0,1.85*Math.sin(a),-1.6-1.05*(1-Math.cos(a))])}
  add('metal',at(K.tube(cr,.3*(RUN?1.3:1),{sides:5,segs:sg(10)})),pal.silver,'bladeL')
  const L=talonL,ws=(RUN?1.2:1),sh=new THREE.Shape(),sp=[[0,-.95],[1,-.95]]
  for(let k=0;k<4;k++)sp.push([1.5+k*1.0,-.5],[2.0+k*1.0,-.95])
  sp.push([L*.72,-.88],[L*.9,-.25],[L,.65],[L*.95,.95],[L*.8,1.22],[L*.5,1.3],[L*.22,1.18],[0,1.0])
  sh.moveTo(sp[0][0],sp[0][1]*ws);for(let i=1;i<sp.length;i++)sh.lineTo(sp[i][0],sp[i][1]*ws);sh.lineTo(sp[0][0],sp[0][1]*ws)
  const th=.34*wt
  let bg=new THREE.ExtrudeGeometry(sh,{depth:th,bevelEnabled:!LO,bevelThickness:.1,bevelSize:.1,bevelSegments:1,steps:1})
  bg.translate(0,0,-th/2)
  // curve the blade (bend toward the edge) and colour: bright edge band, dark-blued flat
  {const p=bg.attributes.position,C=new Float32Array(p.count*3),cE=cc(pal.blade),cF=cc(pal.talon)
   for(let i=0;i<p.count;i++){const s=p.getX(i),w=p.getY(i),edge=w>(1.3*ws-.55)-(s>L*.85?(s-L*.85)*.25:0)||s>L*.93
    const q=edge?cE:cF;C[i*3]=q.r;C[i*3+1]=q.g;C[i*3+2]=q.b
    p.setY(i,w+.012*s*s)}
   bg.setAttribute('color',new THREE.BufferAttribute(C,3));bg.computeVertexNormals()}
  // shape x (length) -> -Z, shape y (width) -> +Y, thickness -> X
  bg.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(0,0,-1),new THREE.Vector3(0,1,0),new THREE.Vector3(1,0,0)))
  bg.translate(0,0,-2.0);add(HI?'blade':'metal',at(bg),null,'bladeL')
  const fp=[];for(let i=0;i<=6;i++){const s=2.4+i*(L*.62-2.4)/6;fp.push([0,.2*ws+.012*s*s,-2.0-s])}
  add('glow',at(K.strap(fp,th+.26,.3,{segs:12})),{c:pal.fuller,k:pal.fullK*.8},'bladeL')}
 // twin glints: tiny 3-axis stars at the tips (scaled per frame)
 for(const [nm,b] of [['tipR',tR],['tipL',tL]]){const p=W(nm),sz=RUN?1.7:LO?1.6:1.1
  for(const ax of [0,1,2]){const g=new THREE.OctahedronGeometry(1,0);g.scale(ax===0?sz:.16,ax===1?sz:.16,ax===2?sz:.16);g.translate(p.x,p.y,p.z);add('glow',g,{c:pal.glint,k:1.6},nm)}}

 // ===== materials per lod and merged skinned meshes =====
 const skel=new THREE.Skeleton(bones);R.skeleton=skel
 const sheenD=dark?'#3a2024':'#463a64'
 const M={}
 if(HI){
  const FT=r3h3FeatherTex(K,pal,Math.min(512,K.texSize('hi')>>1)),FC=r3h3Face(K,pal,'hi',dark)
  FT.map.repeat.set(8,4);FT.normalMap.repeat.set(8,4)
  M.suit=S.mat('cloth',{color:'#ffffff',vc:true,repeat:6,normal:.6})
  M.jacket=S.mat('silk',{color:'#ffffff',vc:true,map:FT.map,normalMap:FT.normalMap,sheen:sheenD,normal:1})
  M.trim=S.mat('silk',{color:'#ffffff',vc:true,sheen:dark?'#5a2024':'#a894d8'})
  M.scarf=S.mat('silk',{color:'#ffffff',vc:true,sheen:dark?'#d04040':'#f4f0fa'})
  M.skin=S.mat('skin',{color:'#ffffff',vc:true})
  M.face=S.mat('skin',{color:'#ffffff',map:FC.map,emissiveMap:FC.emissiveMap||undefined,emissive:FC.emissiveMap?'#ff3b30':undefined})
  M.hair=S.mat('hair',{color:'#ffffff',vc:true,sheen:'#6a5a68'})
  M.leather=S.mat('leather',{color:'#ffffff',vc:true,repeat:2})
  M.lacquer=S.mat('lacquer',{color:'#ffffff',vc:true,rough:.32})
  M.metal=S.mat('metal',{color:'#ffffff',vc:true,finish:'engraved'})
  M.blade=S.mat('metal',{color:'#ffffff',vc:true,finish:'polished',rough:.2,env:1.3})
  if(parts.eyeMat)M.eye=parts.eyeMat
 }else{
  const soft=LO?S.mat('cloth',{color:'#ffffff',vc:true,tex:false,rough:.78,side:'double'}):S.mat('silk',{color:'#ffffff',vc:true,sheen:sheenD,normal:.5,side:'double'})
  const hard=LO?soft:S.mat('lacquer',{color:'#ffffff',vc:true,rough:.36})
  const metal=LO?soft:S.mat('metal',{color:'#ffffff',vc:true,finish:'polished',rough:.3})
  for(const k of ['suit','jacket','trim','scarf','skin','face','hair'])M[k]=soft
  M.leather=M.lacquer=hard;M.metal=M.blade=metal
 }
 // glow: emissive tinted by vertex colour (k>1 allowed) so eyes, fullers, glints and red edges share one draw call
 const glowMat=S.mat('glow',{color:'#000000',emissive:'#ffffff',glow:1,vc:true})
 {const prev=glowMat.onBeforeCompile;glowMat.onBeforeCompile=(sh,r)=>{prev(sh,r);sh.fragmentShader=sh.fragmentShader.replace('#include <emissivemap_fragment>','#include <emissivemap_fragment>\n#ifdef USE_COLOR\n totalEmissiveRadiance*=vColor.rgb;\n#endif')}
  glowMat.customProgramCacheKey=()=>'r3h3glow'}
 M.glow=glowMat
 const groups=new Map()   // material -> geometries
 for(const k of Object.keys(parts)){if(k==='eyeMat')continue;const m=M[k];if(!m)continue;let L=groups.get(m);if(!L){L=[];groups.set(m,L)}L.push(...parts[k])}
 const meshes=[],silList=[]
 R.root.updateMatrixWorld(true)
 for(const [m,L] of groups){
  const g=K.merge(L,{dispose:true})
  const sm=new THREE.SkinnedMesh(g,m);sm.frustumCulled=false
  const isGlow=m===glowMat
  sm.castShadow=!isGlow;sm.receiveShadow=HI&&!isGlow
  R.root.add(sm);sm.updateMatrixWorld(true);sm.bind(skel,sm.matrixWorld)
  if(isGlow)sm.userData.noGhost=true
  else if(m!==M.eye)silList.push(g)
  meshes.push(sm)
 }
 // merged silhouette (ink hull on run/lo, dash afterimages on any lod)
 let silGeo=null,inkMesh=null
 const silhouette=()=>{if(!silGeo)silGeo=K.merge(silList.map(g=>g));return silGeo}
 const bind0=meshes[0].bindMatrix
 if(!HI){
  inkMesh=new THREE.SkinnedMesh(silhouette(),S.ink(dark?'#07060a':'#0c1418',LO?.6:.5))
  inkMesh.frustumCulled=false;inkMesh.userData.r3rInk=true;inkMesh.castShadow=false
  R.root.add(inkMesh);inkMesh.bind(skel,bind0)
 }

 // ===== cloth: scarf tails, three feather-tipped jacket tongues (back-right), nape hair tail -> ONE ribbon mesh =====
 const rib=[],cl=K.lod(lod).chain
 const chain=(anchor,pin,dir,len,rows,width,taper,tipMode,colEdge,colIn,gravity,damp,side)=>{
  const a=W(anchor),dl=Math.hypot(dir[0],dir[1],dir[2])||1
  const C=R.cloth({anchor,pins:[[pin[0]-a.x,pin[1]-a.y,pin[2]-a.z]],dir:[dir[0]/dl,dir[1]/dl,dir[2]/dl],len,rows,width,taper,gravity:gravity||420,damp:damp||.94,material:false,iters:LO?2:3})
  rib.push({C,width,taper,tip:tipMode,ce:cc(colEdge),ci:cc(colIn),side:new THREE.Vector3(...(side||[1,0,0])).normalize()});return C}
 const sr=n=>Math.max(2,Math.round(n*cl))
 const scA=dark?22:40,scB=dark?13:26
 const sgv=HI?300:190,ssw=RUN?1.45:1
 chain('chest',[1.6,58.2,-4.0],[.12,-1,-.45],scA,sr(dark?4:7),4*ssw,.8,'fray',pal.scarf,pal.scarf,sgv,.95)
 chain('chest',[2.9,58.0,-3.4],[.3,-1,-.4],scB,sr(dark?3:5),3.6*ssw,.75,'fray',pal.scarf,pal.scarf,sgv*1.1,.95)
 for(let i=0;i<3;i++){const a=Math.PI+.35+i*.42,q=onJ(a,34.4,.25);chain('hips',[q.x,q.y,q.z],[Math.sin(a)*.25,-1,Math.cos(a)*.3],18.5-i*2.2,sr(4),3.3*(RUN?1.15:1),.55,'point',pal.trim,pal.jacket,380,.93,[Math.cos(a),0,-Math.sin(a)*jsz])}
 chain('head',[0,hy+3.0*hx,hz-4.5*hx],[0,-1,-.35],7*hx,sr(3),1.7*hx,.4,'point',pal.hair,pal.hair)
 const nv=rib.reduce((s,r)=>s+(r.C.rows+1)*4,0),rP=new Float32Array(nv*3),rN=new Float32Array(nv*3),rU=new Float32Array(nv*2),rC=new Float32Array(nv*3),rI=[]
 const XF=[-.5,-.4,.4,.5],UF=[0,.1,.9,1]
 {let v=0
  for(const r of rib){r.v0=v;const rows=r.C.rows;r.f=new Float32Array((rows+1)*4);r.e=new Float32Array((rows+1)*4);r.w=new Float32Array(rows+1)
   for(let j=0;j<=rows;j++){r.w[j]=r.width*(1-(1-r.taper)*j/rows)
    for(let q=0;q<4;q++){let f=XF[q],e=0
     if(j===rows){if(r.tip==='point'){f*=.18;e=(q===1||q===2?.75:.3)*r.width}else e=[.15,.55,-.1,.35][q]*r.width}
     r.f[j*4+q]=f;r.e[j*4+q]=e
     const c=(q===0||q===3)?r.ce:r.ci,i=v+j*4+q;rC[i*3]=c.r;rC[i*3+1]=c.g;rC[i*3+2]=c.b;rU[i*2]=UF[q];rU[i*2+1]=1-j/rows}
    if(j<rows)for(let q=0;q<3;q++){const a=v+j*4+q,b=a+4;rI.push(a,b,a+1,a+1,b,b+1)}}
   v+=(rows+1)*4}}
 const rg=new THREE.BufferGeometry()
 rg.setAttribute('position',new THREE.BufferAttribute(rP,3).setUsage(THREE.DynamicDrawUsage))
 rg.setAttribute('normal',new THREE.BufferAttribute(rN,3).setUsage(THREE.DynamicDrawUsage))
 rg.setAttribute('uv',new THREE.BufferAttribute(rU,2));rg.setAttribute('color',new THREE.BufferAttribute(rC,3));rg.setIndex(rI)
 const RT=r3h3RibbonTex(K,LO?128:256)
 const ribMat=S.mat('silk',{color:'#ffffff',vc:true,side:'double',map:RT.map,sheen:dark?'#3a1012':'#4a4060',normal:LO?0:.6})
 ribMat.alphaTest=.5
 const ribMesh=new THREE.Mesh(rg,ribMat);ribMesh.frustumCulled=false;ribMesh.userData.r3rCloth=true;ribMesh.userData.noGhost=true
 ribMesh.castShadow=HI;R.root.add(ribMesh)
 const RV={s:new THREE.Vector3(),d:new THREE.Vector3(),c:new THREE.Vector3(),n:new THREE.Vector3(),a:new THREE.Vector3(),inv:new THREE.Matrix4()}
 function writeRibbons(){
  const V=RV,inv=V.inv.copy(R.root.matrixWorld).invert()
  for(const r of rib){
   const C=r.C,P=C.pos,rows=C.rows
   V.s.copy(r.side).transformDirection(C.anchor.matrixWorld)
   for(let j=0;j<=rows;j++){
    const a=j<rows?j+1:j,b=j<rows?j:j-1
    V.d.set(P[a*3]-P[b*3],P[a*3+1]-P[b*3+1],P[a*3+2]-P[b*3+2]).normalize()
    V.c.copy(V.s).addScaledVector(V.d,-V.s.dot(V.d));if(V.c.lengthSq()<1e-8)V.c.set(1,0,0);V.c.normalize()
    V.n.crossVectors(V.c,V.d).normalize().transformDirection(inv)
    const w=r.w[j],x=P[j*3],y=P[j*3+1],z=P[j*3+2]
    for(let q=0;q<4;q++){
     const f=r.f[j*4+q]*w,e=r.e[j*4+q],i=(r.v0+j*4+q)*3
     V.a.set(x+V.c.x*f+V.d.x*e,y+V.c.y*f+V.d.y*e,z+V.c.z*f+V.d.z*e).applyMatrix4(inv)
     rP[i]=V.a.x;rP[i+1]=V.a.y;rP[i+2]=V.a.z;rN[i]=V.n.x;rN[i+1]=V.n.y;rN[i+2]=V.n.z
    }
   }
  }
  rg.attributes.position.needsUpdate=true;rg.attributes.normal.needsUpdate=true
 }

 // ===== animation: own targets (kit joint conventions), blended; crouch in every mode =====
 const NB=bones.length,T=new Float32Array(NB*3),Cur=new Float32Array(NB*3),hipT=new THREE.Vector3(),hipC=new THREE.Vector3()
 const rest0=R.restPos[0].clone()
 const st={mode:'',t0:0,posed:false,roll:0,rolling:false,skT:0,skD:.3,skN:0,hurt:0,flash:0,shim:0,sheath:1,fade:1,lastT:0}
 const J=BI
 const set=(n,x,y,z)=>{const i=J[n]*3;T[i]=x;T[i+1]=y;T[i+2]=z}
 const add3=(n,x,y,z,k)=>{const i=J[n]*3,s=k==null?1:k;T[i]+=x*s;T[i+1]+=y*s;T[i+2]+=z*s}
 const mixTo=(n,x,y,z,k)=>{const i=J[n]*3;T[i]+=(x-T[i])*k;T[i+1]+=(y-T[i+1])*k;T[i+2]+=(z-T[i+2])*k}
 const crouch=k=>{
  add3('spine',.13,0,0,k);add3('chest',.11,0,0,k);add3('neck',-.1,0,0,k);add3('head',-.12,0,0,k)
  add3('thighL',-.4,0,.1,k);add3('thighR',-.32,0,-.1,k);add3('shinL',.62,0,0,k);add3('shinR',.6,0,0,k);add3('footL',-.22,0,0,k);add3('footR',-.26,0,0,k)
  add3('armL',0,0,.22,k);add3('armR',0,0,-.22,k);hipT.y-=2.4*k}
 // strike: Thorn thrust (first half), Talon reverse rip (second half), ends lower
 const strikeArms=(ph,w)=>{
  const thr=r3h3SS(0,.14,ph)*(1-r3h3SS(.4,.58,ph)),rp=r3h3SS(.45,.78,ph),rip=r3h3SS(.42,.55,ph)*(1-r3h3SS(.88,1,ph)),low=r3h3SS(.3,.7,ph)
  mixTo('armR',-1.5,0,-.08,thr*w);mixTo('foreR',-.08,0,0,thr*w);mixTo('handR',.25,0,0,thr*w);mixTo('bladeR',1.25,0,0,thr*w)
  add3('chest',0,.42*thr-.5*rip*rp,0,w);add3('spine',.06*thr,.14*thr-.15*rip,0,w)
  mixTo('armL',-1.15+.9*rp,0,-.5+1.75*rp,rip*w);mixTo('foreL',-.45,0,0,rip*w);mixTo('bladeL',1.45,0,0,rip*w)
  hipT.y-=2.2*low*w;hipT.z+=2.5*thr*w;add3('spine',.1*low,0,0,w)
 }
 function animate(t,mode,dt){
  if(mode==='stance'||!mode)mode='idle'
  if(mode!==st.mode){st.mode=mode;st.t0=t}
  let el=t-st.t0;if(!(el>=0)||el>1e5){st.t0=t;el=0}
  T.fill(0);hipT.set(0,0,0)
  const br=Math.sin(t*1.9)
  if(mode==='run'){
   const ph=t*2.9*Math.PI*2,s=Math.sin(ph),c=Math.cos(ph)
   set('thighL',-.5-.85*s,0,.06);set('thighR',-.5+.85*s,0,-.06)
   set('shinL',.45+1.2*Math.max(0,c),0,0);set('shinR',.45+1.2*Math.max(0,-c),0,0)
   set('footL',-.2-.3*s,0,0);set('footR',-.2+.3*s,0,0)
   hipT.y=-4.6+1.3*Math.abs(s);set('hips',.1,.14*s,0)
   set('spine',.34,0,0);set('chest',.2,-.1*s,0);set('neck',-.34,.05*s,0);set('head',-.3,0,0)
   set('armL',.95+.07*s,0,.62);set('foreL',-.3,0,0);set('handL',.25,0,0);set('armR',.95-.07*s,0,-.62);set('foreR',-.3,0,0);set('handR',.25,0,0)
   set('bladeR',1.35,0,0);set('bladeL',-1.35,0,0)
  }else if(mode==='dash'){
   set('hips',1.12,0,0);set('spine',.16,0,0);set('chest',.1,0,0);set('neck',-.6,0,0);set('head',-.45,0,0)
   set('thighL',-.45,0,.1);set('shinL',1.15,0,0);set('thighR',.05,0,-.1);set('shinR',.55,0,0);set('footL',.3,0,0);set('footR',.4,0,0)
   hipT.set(0,-15.5,3.5)
   set('armL',-1.5,0,-.5);set('foreL',-.35,0,0);set('armR',-1.5,0,.5);set('foreR',-.35,0,0);set('bladeR',.5,0,0);set('bladeL',-1.1,0,0)
  }else if(mode==='attack'){
   crouch(1);set('thighL',-.7,0,.14);set('shinL',.7,0,0);set('thighR',-.15,0,-.16);set('shinR',.75,0,0)
   set('armR',-.5,0,-.3);set('foreR',-.8,0,0);set('armL',-.2,0,.35);set('foreL',-1.0,0,0);set('bladeL',1.45,0,0)
   strikeArms((el*2.4)%1,1)
  }else if(mode==='victory'){
   crouch(.7);set('thighL',-.3,0,.12);set('thighR',-.15,0,-.12);add3('shinL',.15,0,0);add3('shinR',.1,0,0)
   const flip=r3h3SS(.05,.3,el)*(1-r3h3SS(.65,.9,el)),sheath=r3h3SS(.85,1.15,el)*(1-r3h3SS(1.55,1.85,el)),hood=r3h3SS(1.85,2.15,el)*(1-r3h3SS(2.7,3.1,el))
   set('armR',-.9*flip+.6*sheath-2.3*hood+.05,0,-.25);set('foreR',-1.3*flip-1.55*sheath-2.0*hood-.25,0,0);set('handR',-.3*sheath,0,0)
   set('bladeR',1.35*(1-flip)*(1-sheath)+r3h3SS(.25,.6,el)*Math.PI*2,0,0)
   set('armL',.55*sheath+.15,0,.25);set('foreL',-1.5*sheath-.35,0,0);set('bladeL',1.45,0,0)
   add3('head',.22*hood,0,0);add3('neck',.1*hood,0,0)
   add3('chest',.025*br,0,0)
  }else if(mode==='defeat'){
   set('thighL',-1.45,0,.18);set('shinL',1.55,0,0);set('footL',-.1,0,0);set('thighR',-.02,0,-.14);set('shinR',1.72,0,0);set('footR',.75,0,0)
   hipT.set(0,-15.5,-1)
   set('spine',.6,0,0);set('chest',.32+.02*br,0,0);set('neck',.25,0,0);set('head',.45,0,0)
   set('armR',-.5,0,-.18);set('foreR',-.15,0,0);set('handR',.3,0,0);set('armL',-1.0,0,.22);set('foreL',-.55,0,0);set('bladeL',-.4,0,0)
  }else{ // idle: crouched, Thorn low forward, Talon behind the back, weight shifts, head snaps
   crouch(1)
   set('thighL',-.62,0,.16);set('shinL',.62,0,0);set('footL',-.05,0,0);set('thighR',-.2,0,-.18);set('shinR',.72,0,0);set('footR',-.5,0,0)
   set('hips',0,.28+.05*Math.sin(t*.55),.035*Math.sin(t*.55));hipT.x=1.1*Math.sin(t*.55)
   set('armR',-.55,0,-.32);set('foreR',-.78,0,0);set('handR',.12,0,0);set('bladeR',.3,0,0)
   set('armL',.42,-.2,.34);set('foreL',-1.15,0,0);set('handL',-.2,0,0);set('bladeL',1.45,0,0)
   const per=4.7,ph=((t%per)+per)%per,side=Math.floor(t/per)%2?1:-1,snap=r3h3SS(0,.07,ph)*(1-r3h3SS(1.0,1.3,ph))
   add3('head',0,side*.6*snap,0);add3('neck',0,side*.14*snap,0);add3('chest',.03*br,-.06,0)
  }
  // a strike over any pose but the dash
  if(st.skT>0&&mode!=='dash'){strikeArms(1-st.skT/st.skD,1);if(dt>0)st.skT=Math.max(0,st.skT-dt)}
  if(st.hurt>0){const w=st.hurt/.25;add3('spine',-.25*w,0,0);add3('chest',-.15*w,0,0);add3('head',.22*w,0,0);add3('armL',0,0,.3*w);add3('armR',0,0,-.3*w);hipT.z-=1.5*w;if(dt>0)st.hurt=Math.max(0,st.hurt-dt)}
  const rate=mode==='dash'?24:mode==='attack'||st.skT>0?22:13
  const k=!st.posed?1:dt>0?1-Math.exp(-dt*rate):0
  st.posed=true
  for(let i=0;i<Cur.length;i++)Cur[i]+=(T[i]-Cur[i])*k
  hipC.lerp(hipT,k)
  for(let i=0;i<NB;i++)bones[i].rotation.set(Cur[i*3],Cur[i*3+1],Cur[i*3+2])
  R.j.hips.position.copy(rest0).add(hipC)
  // barrel roll while dashing (finishes its turn after the dash)
  if(mode==='dash'&&!st.rolling&&st.roll===0)st.rolling=true
  if(st.rolling&&dt>0){st.roll=Math.min(1,st.roll+dt/.32);if(st.roll>=1){st.rolling=false;if(mode!=='dash')st.roll=0}}
  if(!st.rolling&&mode!=='dash')st.roll=0
  if(st.roll>0)R.j.hips.rotation.y+=r3h3SS(0,1,st.roll)*Math.PI*2
  // sheathed in victory, drawn otherwise
  const sh=mode==='victory'?(el>1.5?0:1):1
  st.sheath+=(sh-st.sheath)*(dt>0?Math.min(1,dt*18):sh===st.sheath?0:1)
  const bs=Math.max(.001,st.sheath);bR.scale.setScalar(bs);bL.scale.setScalar(bs)
  // twin glints (offset phases)
  const g1=.55+.45*Math.pow(.5+.5*Math.sin(t*3.1),3)+(st.skT>0?.5:0),g2=.55+.45*Math.pow(.5+.5*Math.sin(t*3.1+2.2),3)+(st.skT>0?.5:0)
  tR.scale.setScalar(g1);tL.scale.setScalar(g2)
  glowMat.emissiveIntensity=(1+.12*Math.sin(t*3)+(st.skT>0?.35:0))*(1+st.shim*.8)
 }
 function pose(t,mode,dt){
  animate(t,mode,dt)
  root.updateWorldMatrix(true,false)
  R.update(dt>0?Math.min(dt,.1):0)
  writeRibbons()
 }
 function fx(flash,shimmer){
  const f=Math.max(0,Math.min(1,flash||0)),s=Math.max(0,Math.min(1,shimmer||0))
  if(f>.5&&st.flash<=.5)st.hurt=.25
  st.flash=f;st.shim=s
  // flash colour is set once at build; per frame only the uniform moves (no colour parsing in the hot path)
  if(S.u&&S.u.flash)S.u.flash.value=f*(dark?.45:.7);else S.flash(f*(dark?.45:.7),dark?'#ffffff':'#ff5a4a')
  S.rim(null,(HI?.6:dark?.7:1.2)*(1+s*1.3))
 }
 function fade(a){a=Math.max(0,Math.min(1,a==null?1:a));st.fade=a;S.fade(a);ribMesh.visible=a>.02}
 const ghosts=new Set()
 function makeGhost(){
  const geo=silhouette()
  const mat=new THREE.MeshBasicMaterial({color:new THREE.Color(pal.fuller),transparent:true,opacity:.4,depthWrite:false,fog:false,blending:THREE.AdditiveBlending})
  const g=new THREE.Group(),rr=new THREE.Group();g.add(rr);g.name='r3h3Ghost'
  const gb=bones.map(b=>{const n=new THREE.Bone();n.name=b.name;n.position.copy(b.position);n.quaternion.copy(b.quaternion);n.scale.copy(b.scale);return n})
  bones.forEach((b,i)=>{const pi=bones.indexOf(b.parent);(pi>=0?gb[pi]:rr).add(gb[i])})
  const sk=new THREE.Skeleton(gb,skel.boneInverses)
  const m=new THREE.SkinnedMesh(geo,mat);m.frustumCulled=false;rr.add(m);m.bind(sk,bind0)
  const gh={g,mat,gb,sk,dispose(){g.parent&&g.parent.remove(g);mat.dispose();sk.dispose();ghosts.delete(gh)}}
  ghosts.add(gh)
  return gh
 }
 function syncGhost(gh){const gb=gh.gb;for(let i=0;i<NB;i++){const a=bones[i],b=gb[i];b.position.copy(a.position);b.quaternion.copy(a.quaternion);b.scale.copy(a.scale)}}
 let gone=false
 function dispose(){
  if(gone)return
  gone=true
  for(const gh of [...ghosts])gh.dispose()
  const sil=silGeo
  K.free(root,S,R)
  if(sil)sil.dispose()
 }
 const ud=root.userData
 ud.pose=pose;ud.poseSelf=pose;ud.mode='idle'
 ud.update=(dt,t)=>pose(t,ud.mode||'idle',dt)
 ud.fx=fx;ud.fade=fade;ud.dispose=dispose;ud.makeGhost=makeGhost;ud.syncGhost=syncGhost
 ud.strike=dur=>{st.skD=Math.max(.14,dur||.3);st.skT=st.skD;st.skN++}
 ud.hand=R.j.handR
 ud.anchors={handR:R.j.handR,handL:R.j.handL,head:R.j.head,chest:R.j.chest,bladeR:bR,bladeL:bL,tipR:tR,tipL:tL}
 ud.rig=R;ud.lod=lod;ud.dark=dark;ud.state=st
 root.flash=f=>fx(f,st.shim);root.fade=fade;root.dispose=dispose
 S.flash(0,dark?'#ffffff':'#ff5a4a')
 pose(0,'idle',0)
 return root
}
if(r3h3Ok&&r3h3Live)r3Art.heroes[3]=opts=>r3h3Make(opts)
