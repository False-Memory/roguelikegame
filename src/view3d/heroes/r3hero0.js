// r3hero0.js — Lin Yue "the Jade Heron": high-detail hero 0 (wave 6). Prefix r3h0.
// Registers r3Art.heroes[0]=r3h0Build(opts) -> THREE.Group ~70 tall, feet y=0, facing +Z (HERO CONTRACT, SPEC3D wave 6).
// opts.lod 'hi' (lobby) | 'run' (in-run) | 'lo' (rival); opts.dark = the "Ashen Heron" rival variant.
// Build: kit rig (K.rig) + 7 extra bones (4 hem panels, jade pendant, sword, scabbard-free); every static part is built in
// rest-pose model space, painted with vertex colours, weighted to its bone(s) and merged into ONE SkinnedMesh per
// material slot (run: body / hard / glow = 3 meshes + 2 ink shells + 1 ribbon mesh). Scarf tails, ponytail and tassels
// are kit verlet chains (no meshes of their own) written each frame into one ribbon mesh (hi: cloth + hair ribbons).
// userData: pose/poseSelf(t,mode,dt) update(dt,t) fx(flash,shimmer) fade(a) dispose() makeGhost() syncGhost(gh)
// strike(dur) hand (right hand bone) tip (Object3D at the blade tip) mode (lobby default 'idle').

const r3h0Pal={skin:'#dcb088',iris:'#3f8f80',inner:'#e8e2cf',pipe:'#17363a',robe:'#2c5d5e',robe2:'#356c6a',lining:'#45827b',
 trim:'#17363a',thread:'#cdb27a',lam:'#16302f',splint:'#1d4442',gild:'#bd935d',sash:'#132b2e',cord:'#af3224',jade:'#81ffe1',
 jadeDim:'#3f9f88',leather:'#3a2a22',pants:'#122527',boot:'#1a1716',sole:'#0e0c0b',scarf:'#af3224',hair:'#12161c',steel:'#eef2e6',
 steel2:'#c9d1c8',gold:'#cdb27a',grip:'#2c5d5e',ray:'#e6e1d2',scab:'#14181a',rim:'#a8ffe9',glow:'#81ffe1',lip:'#b84a4a',brow:'#1a1210'}
const r3h0DarkPal=Object.assign({},r3h0Pal,{skin:'#b08a6c',iris:'#ff3b30',inner:'#5a4a4a',pipe:'#1a0a0c',robe:'#2a1216',robe2:'#3d1a20',
 lining:'#4a1c22',trim:'#1a0a0c',thread:'#7a5a4a',lam:'#3a3436',splint:'#2a2426',gild:'#6e5a48',sash:'#140a0c',cord:'#c0281f',
 jade:'#ff3b30',jadeDim:'#5a1a1a',leather:'#241a18',pants:'#120a0c',boot:'#0e0b0b',scarf:'#c0281f',hair:'#0b0d10',steel:'#5a5458',
 steel2:'#48444a',gold:'#7a6450',grip:'#2a1216',ray:'#6a6060',scab:'#0c0c0e',rim:'#ff5a4a',glow:'#ff3b30',lip:'#7a3a3a'})
const r3h0Beta=1.15          // blade angle from the forearm line toward the thumb (rad)
let r3h0TrimTex=null         // embroidered heron-feather chevron band (cached, shared by every instance)
const r3h0T=window.THREE?{v:new THREE.Vector3(),v2:new THREE.Vector3(),v3:new THREE.Vector3(),s:new THREE.Vector3(),
 n:new THREE.Vector3(),d:new THREE.Vector3(),q:new THREE.Quaternion(),q2:new THREE.Quaternion(),m:new THREE.Matrix4(),
 m2:new THREE.Matrix4(),inv:new THREE.Matrix4(),one:new THREE.Vector3(1,1,1),c:new THREE.Color()}:null

function r3h0SS(a,b,x){const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
// ---------- geometry helpers (build time only) ----------
// Loft of elliptical rings: R=[{y,rx,zf,zb,cx,cz}] (zf front +Z half-depth, zb back). o.fold(a,v,ring) radial offset,
// o.us/o.vs uv scales (world units), o.a0/o.a1 partial arc (a=0 front, +a toward +X), o.inner reverses winding.
function r3h0Loft(R,seg,o={}){
 const n=R.length,pos=[],uv=[],idx=[],a0=o.a0==null?0:o.a0,a1=o.a1==null?Math.PI*2:o.a1,full=o.a0==null
 const up=R[n-1].y>R[0].y,flip=!!o.inner!==!up
 for(let i=0;i<n;i++){const r=R[i],v=i/(n-1)
  for(let j=0;j<=seg;j++){const a=a0+(a1-a0)*j/seg,s=Math.sin(a),c=Math.cos(a)
   const f=o.fold?o.fold(a,v,r):0,rz=c>=0?r.zf:r.zb
   pos.push((r.cx||0)+s*(r.rx+f),r.y,(r.cz||0)+c*(rz+f))
   uv.push(o.us?(a-a0)*((r.rx+rz)*.5)*o.us:j/seg,o.vs?r.y*o.vs:v)}}
 for(let i=0;i<n-1;i++)for(let j=0;j<seg;j++){const a=i*(seg+1)+j,b=a+seg+1,c=a+1,d=b+1
  if(flip)idx.push(a,b,c,c,b,d);else idx.push(a,c,b,c,d,b)}
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals()
 if(full){const nr=g.attributes.normal,v=r3h0T.v,w=r3h0T.v2
  for(let i=0;i<n;i++){const a=i*(seg+1),b=a+seg;v.fromBufferAttribute(nr,a).add(w.fromBufferAttribute(nr,b)).normalize();nr.setXYZ(a,v.x,v.y,v.z);nr.setXYZ(b,v.x,v.y,v.z)}}
 return g
}
// Vertical tube (limb) at (x,z): rings [[y,r],...] (+ optional [y,r,dz]); fold(a,v) radial offset.
function r3h0Tube(x,z,rings,seg,o){return r3h0Loft(rings.map(q=>({y:q[0],rx:q[1]*(q[3]||1),zf:q[1],zb:q[1],cx:x,cz:z+(q[2]||0)})),seg,o)}
// Flat band lying on a surface: pts [[x,y,z]..], nf(p,out) = outward normal; width w, thickness th (0 = single card).
// uv: u across 0..1, v along (world length * vk). o.wf(t) width multiplier, o.closed.
function r3h0Band(pts,nf,w,th,o={}){
 const curve=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(p[0],p[1],p[2])),!!o.closed,'centripetal')
 const n=o.segs||Math.max(4,pts.length*4),P=curve.getSpacedPoints(n),pos=[],uv=[],idx=[],T=new THREE.Vector3(),N=new THREE.Vector3(),W=new THREE.Vector3()
 let L=0
 const k=th>0?4:2
 for(let i=0;i<=n;i++){
  const p=P[i],a=P[Math.max(0,i-1)],b=P[Math.min(n,i+1)]
  if(o.closed&&(i===0||i===n)){T.subVectors(P[1],P[n-1])}else T.subVectors(b,a)
  T.normalize();nf(p,N);W.crossVectors(T,N).normalize();N.crossVectors(W,T).normalize()
  if(i>0)L+=p.distanceTo(P[i-1])
  const ww=w*.5*(o.wf?o.wf(i/n):1),v=L*(o.vk||.25)
  pos.push(p.x-W.x*ww,p.y-W.y*ww,p.z-W.z*ww,p.x+W.x*ww,p.y+W.y*ww,p.z+W.z*ww);uv.push(0,v,1,v)
  if(k===4){pos.push(p.x+W.x*ww+N.x*th,p.y+W.y*ww+N.y*th,p.z+W.z*ww+N.z*th,p.x-W.x*ww+N.x*th,p.y-W.y*ww+N.y*th,p.z-W.z*ww+N.z*th);uv.push(1,v,0,v)}
 }
 for(let i=0;i<n;i++){const a=i*k,b=a+k
  if(k===2)idx.push(a,a+1,b,a+1,b+1,b)
  else for(let s=0;s<4;s++){const s2=(s+1)%4;idx.push(a+s,b+s,a+s2,a+s2,b+s,b+s2)}}
 const g=new THREE.BufferGeometry()
 g.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
 g.setIndex(idx);g.computeVertexNormals()
 return g
}
function r3h0Mirror(g){ // mirror x and keep the winding (non-indexed geometry)
 g.scale(-1,1,1)
 for(const k of Object.keys(g.attributes)){const A=g.attributes[k],a=A.array,s=A.itemSize
  for(let i=0;i<A.count;i+=3)for(let c=0;c<s;c++){const t=a[(i+1)*s+c];a[(i+1)*s+c]=a[(i+2)*s+c];a[(i+2)*s+c]=t}}
 g.computeVertexNormals();return g
}
function r3h0Ell(rx,ry,rz,ws,hs){const g=new THREE.SphereGeometry(1,ws||12,hs||8);g.scale(rx,ry,rz);return g}
function r3h0Shape(pts,depth,bevel){
 const s=new THREE.Shape();pts.forEach((p,i)=>i?s.lineTo(p[0],p[1]):s.moveTo(p[0],p[1]))
 const g=new THREE.ExtrudeGeometry(s,{depth,bevelEnabled:bevel>0,bevelThickness:bevel,bevelSize:bevel,bevelSegments:1,curveSegments:4})
 g.translate(0,0,-depth/2);return g
}
// Embroidered trim: dark band, two pale-gold border lines, heron-feather chevrons in satin stitch (band runs along v).
function r3h0Trim(){
 if(r3h0TrimTex)return r3h0TrimTex
 const W=64,H=256,cv=document.createElement('canvas');cv.width=W;cv.height=H
 const g=cv.getContext('2d')
 g.fillStyle='#17363a';g.fillRect(0,0,W,H)
 g.fillStyle='#cdb27a';g.fillRect(4,0,3,H);g.fillRect(W-7,0,3,H)
 g.strokeStyle='#e7cd89';g.lineWidth=1.2
 for(let k=0;k<4;k++){const y0=k*64+8
  // one feather chevron: two vanes built from short parallel stitches across the stroke
  for(let s=-1;s<=1;s+=2)for(let i=0;i<14;i++){const t=i/13,x=32+s*t*20,y=y0+t*26
   g.beginPath();g.moveTo(x,y);g.lineTo(x+s*1.5,y+9-t*4);g.stroke()}
  g.fillStyle='#cdb27a';g.fillRect(31,y0,2,34)
 }
 const map=new THREE.CanvasTexture(cv);map.encoding=THREE.sRGBEncoding;map.wrapS=map.wrapT=THREE.RepeatWrapping;map.anisotropy=4
 r3h0TrimTex={map}
 return r3h0TrimTex
}

function r3h0Build(opts){
 opts=opts||{}
 const K=r3Art.kit
 if(!K)throw new Error('r3h0: kit missing')
 const lod=opts.lod==='hi'||opts.lod==='lo'?opts.lod:'run',hi=lod==='hi',lo=lod==='lo',dark=!!opts.dark
 const P=dark?r3h0DarkPal:r3h0Pal,q=hi?1.5:lo?.6:1,sg=n=>Math.max(3,Math.round(n*q))
 const exL=hi?1:1.15,exT=hi?1:1.5,exW=hi?1:1.3,exH=hi?1:1.08
 const S=K.set({rim:P.rim,lod,rimStrength:dark?1.1:hi?.55:.9,rimPower:2.5})
 S.u.flashC.value.set(dark?'#ffffff':'#ff5a4a')
 const R=K.rig({height:70,heads:7.5,shoulders:.686,hips:.95,legs:1.02,arms:.92})
 const root=new THREE.Group();root.name='r3h0LinYue';root.add(R.root)
 R.root.updateMatrixWorld(true)
 const J={};for(const nm of K.joints){J[nm]=new THREE.Vector3();R.j[nm].getWorldPosition(J[nm])}
 // extra bones: hem panels (front/back/left/right), jade pendant, sword
 const xb={},xbl=[]
 const bone=(name,par,x,y,z)=>{const b=new THREE.Bone();b.name=name;const pp=par?R.j[par]:R.root;pp.add(b)
  const w=par?J[par]:new THREE.Vector3();b.position.set(x-w.x,y-w.y,z-w.z);xb[name]=b;xbl.push(b);return b}
 bone('pF','hips',0,40.5,3.6);bone('pB','hips',0,40.5,-3.6);bone('pL','hips',5.6,40.5,0);bone('pR','hips',-5.6,40.5,0)
 bone('pend','hips',6.4,39.5,2.4)
 const swd=bone('swd',null,0,0,0)
 const allBones=R.bones.concat(xbl)
 const BI={};allBones.forEach((b,i)=>{BI[b.name]=i})
 // sword grip frame in hand space (hand hangs along -Y, palm normal +X for the right hand, thumb +Z)
 const sb=Math.sin(r3h0Beta),cb=Math.cos(r3h0Beta)
 const gripL=new THREE.Matrix4().makeBasis(new THREE.Vector3(0,sb,cb),new THREE.Vector3(0,-cb,sb),new THREE.Vector3(1,0,0)).setPosition(.5,-3.5,.25)
 const swdRest=new THREE.Matrix4().makeTranslation(J.handR.x,J.handR.y,J.handR.z).multiply(gripL)
 swdRest.decompose(swd.position,swd.quaternion,swd.scale)
 R.root.updateMatrixWorld(true)
 const restOf=name=>{const v=new THREE.Vector3();(R.j[name]||xb[name]).getWorldPosition(v);return v}
 const pendRest=restOf('pend')

 // ---------- parts ----------
 const slots={}
 const C=new THREE.Color()
 // weight spec: 'bone' | [[y,'bone'],...] (y keys, any order) | fn(x,y,z,I,W)
 function skinOf(g,spec){
  const p=g.attributes.position,n=p.count,SI=new Float32Array(n*4),SW=new Float32Array(n*4)
  let keys=null
  if(Array.isArray(spec))keys=spec.slice().sort((a,b)=>b[0]-a[0])
  for(let i=0;i<n;i++){
   const x=p.getX(i),y=p.getY(i),z=p.getZ(i),o=i*4
   if(typeof spec==='string'){SI[o]=BI[spec];SW[o]=1}
   else if(keys){
    if(y>=keys[0][0]){SI[o]=BI[keys[0][1]];SW[o]=1}
    else if(y<=keys[keys.length-1][0]){SI[o]=BI[keys[keys.length-1][1]];SW[o]=1}
    else for(let k=0;k<keys.length-1;k++){const A=keys[k],B=keys[k+1]
     if(y<=A[0]&&y>=B[0]){const t=A[0]===B[0]?0:(A[0]-y)/(A[0]-B[0]),s=t*t*(3-2*t);SI[o]=BI[A[1]];SW[o]=1-s;SI[o+1]=BI[B[1]];SW[o+1]=s;break}}
   }else spec(x,y,z,SI,SW,o)
  }
  g.setAttribute('skinIndex',new THREE.BufferAttribute(SI,4));g.setAttribute('skinWeight',new THREE.BufferAttribute(SW,4))
 }
 function paint(g,col){
  const n=g.attributes.position.count,a=new Float32Array(n*3)
  if(typeof col==='function'){const p=g.attributes.position;for(let i=0;i<n;i++){C.set(col(p.getX(i),p.getY(i),p.getZ(i),i));a[i*3]=C.r;a[i*3+1]=C.g;a[i*3+2]=C.b}}
  else{C.set(col);for(let i=0;i<n;i++){a[i*3]=C.r;a[i*3+1]=C.g;a[i*3+2]=C.b}}
  g.setAttribute('color',new THREE.BufferAttribute(a,3))
 }
 // put(slot, geometry, colour|fn, weightSpec, matrix?)
 function put(slot,g,col,w,m){
  if(!g.attributes.normal)g.computeVertexNormals()
  if(!g.attributes.uv)g.setAttribute('uv',new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*2),2))
  for(const k of Object.keys(g.attributes))if(!['position','normal','uv'].includes(k))g.deleteAttribute(k)
  paint(g,col)                 // colour functions see the part's own (pre-matrix) coordinates
  if(m)g.applyMatrix4(m)
  skinOf(g,w)
  ;(slots[slot]||(slots[slot]=[])).push(g)
  return g
 }
 // slot routing per lod: hi keeps each material; run/lo fold everything soft into 'body' and hard into 'hard'
 const SL=s=>{
  if(hi)return s
  if(s==='glow')return 'glow'
  if(s==='lacquer'||s==='metal')return lo?'body':'hard'
  return 'body'
 }
 const M4=new THREE.Matrix4(),E=new THREE.Euler(),Q=new THREE.Quaternion(),V=new THREE.Vector3(),ONE=new THREE.Vector3(1,1,1)
 const mtx=(x,y,z,rx,ry,rz,sx,sy,sz)=>{E.set(rx||0,ry||0,rz||0);Q.setFromEuler(E);V.set(x,y,z);return new THREE.Matrix4().compose(V,Q,new THREE.Vector3(sx||1,sy||sx||1,sz||sx||1))}
 const radial=(cx,cz)=>(p,out)=>out.set(p.x-cx,0,p.z-cz).normalize()

 // ===== HEAD (sculpted) =====
 const HW=7.4,HH=9.3,HD=8.4,chinY=60.45,headZ=.35
 const headM=new THREE.Matrix4().makeTranslation(0,chinY,headZ)
 if(exH!==1)headM.premultiply(new THREE.Matrix4().makeTranslation(0,chinY,0).multiply(new THREE.Matrix4().makeScale(exH,exH,exH)).multiply(new THREE.Matrix4().makeTranslation(0,-chinY,0)))
 const hg=K.head({w:HW,h:HH,d:HD,jaw:.66,chin:.72,cheek:1.1,brow:1.15,nose:.95,seg:hi?40:lo?16:22})
 const eyes=hg.userData.eyes,eyeR=hg.userData.eyeR
 const faceCol=(x,y,z)=>{ // run/lo: paint brows / eye line / lips into vertex colours (head-local, before transform)
  const fx=x/HW,fy=y/HH,ax=Math.abs(fx)
  if(z<HD*.25)return P.skin
  if(Math.abs(fy-.545)<.035&&Math.abs(ax-.165)<.075)return dark?'#ff3b30':'#2a1a16'
  if(Math.abs(fy-.62)<.025&&ax>.05&&ax<.32)return P.brow
  if(Math.abs(fy-.25)<.03&&ax<.1)return P.lip
  return P.skin
 }
 if(hi)put('face',hg,'#ffffff','head',headM)
 else{paint(hg,faceCol);const cc=hg.attributes.color;put('body',hg,(x,y,z,i)=>'#'+C.setRGB(cc.getX(i),cc.getY(i),cc.getZ(i)).getHexString(),'head',headM)}
 // ears
 for(const s of [-1,1]){const e=r3h0Ell(.32,1.05,.62,8,6);put(hi?'skin':'body',e,P.skin,'head',new THREE.Matrix4().copy(headM).multiply(mtx(s*3.62,4.15,-.3,0,s*-.35,0)))}
 // neck
 put(hi?'skin':'body',r3h0Tube(0,.1,[[54.5,2.3],[57,2.05],[59.5,2.0],[61.6,1.9]],sg(12)),P.skin,[[61.6,'head'],[60.2,'neck'],[57.2,'neck'],[55.5,'chest']])
 // eyeballs (hi) / glowing rival eyes (run/lo)
 const headLocal=(p,out)=>out.set(p[0],p[1],p[2]).applyMatrix4(headM)
 if(dark&&!hi)for(const e of eyes){headLocal(e,V);put('glow',r3h0Ell(.5,.32,.3,8,6),P.glow,'head',mtx(V.x,V.y,V.z+.45))}

 // ===== HAIR =====
 // skull cap hugging the cranium; hairline high at the forehead (pulled up), low at the nape; a centre part
 {const cap=new THREE.SphereGeometry(1,sg(26),sg(18),0,Math.PI*2,0,Math.PI*.82),p=cap.attributes.position
  const cy=4.75,rx=HW*.5+.32,ry=HH*.5+.38,rz=HD*.5+.3
  for(let i=0;i<p.count;i++){let x=p.getX(i),y=p.getY(i),z=p.getZ(i)
   const r=Math.hypot(x,z)||1e-6,c=z/r
   const ymin=dark?(c>0?.05+.5*c*c:-.45):(c>0?.08+.45*c*c*c:-.05-.5*c*c)
   if(y<ymin){y=ymin;const rr=Math.sqrt(Math.max(0,1-y*y));x=x/r*rr;z=z/r*rr}
   const part=Math.exp(-x*x/.004)*Math.max(0,z)*(y>.4?1:0)*.05
   p.setXYZ(i,x*rx*(1-part),cy+y*ry-part*2,z*rz)}
  cap.computeVertexNormals()
  put(hi?'hair':'body',cap,P.hair,'head',headM)}
 const headN=(p,out)=>{out.set(p.x,p.y,p.z).applyMatrix4(r3h0T.inv.copy(headM).invert());out.y-=4.6;out.z+=.2;out.transformDirection(headM);return out}
 const onHead=(x,y,z,lift)=>{ // point on the cap surface at head-local direction
  const cy=4.75,rx=HW*.5+.32+lift,ry=HH*.5+.38+lift,rz=HD*.5+.3+lift,l=Math.hypot(x/rx,(y-cy)/ry,z/rz)||1
  V.set(x/l,cy+(y-cy)/l,z/l).applyMatrix4(headM);return [V.x,V.y,V.z]}
 if(!dark){
  // hair clumps swept from the hairline up to the topknot
  if(!lo)for(let k=0;k<(hi?11:6);k++){const a=-2.6+k/((hi?11:6)-1)*5.2,sx=Math.sin(a),cz=Math.cos(a)
   const y0=cz>0?5.6+1.6*cz:3.2+2.6*(1+cz)
   const pts=[];for(let i=0;i<=4;i++){const t=i/4;pts.push(onHead(sx*4*(1-t*.75),y0+(9.6-y0)*t,cz*4*(1-t*.8)-1.4*t,.12+.05*Math.sin(t*3)))}
   put(hi?'hairc':'body',r3h0Band(pts,headN,hi?2.3:2.8,0,{segs:hi?10:5,wf:t=>1-.45*t,vk:.12}),P.hair,'head')}
  // topknot bun (coiled), crown ring, hairpin with a jade bead, red cord at the ponytail base
  const bunC=new THREE.Vector3(0,10.4,-1.3).applyMatrix4(headM)
  {const b=new THREE.SphereGeometry(2.6,sg(14),sg(10)),p=b.attributes.position
   for(let i=0;i<p.count;i++){V.fromBufferAttribute(p,i);const az=Math.atan2(V.x,V.z),el=Math.asin(Math.max(-1,Math.min(1,V.y/2.6)))
    const k=1+.06*Math.sin(az*5+el*6);p.setXYZ(i,V.x*k,V.y*.82*k,V.z*k)}
   b.computeVertexNormals();put(hi?'hair':'body',b,P.hair,'head',mtx(bunC.x,bunC.y,bunC.z,-.35,0,0))}
  put(SL('metal'),new THREE.TorusGeometry(2.25,hi?.36:.45,sg(6),sg(18)),P.gild,'head',mtx(bunC.x,bunC.y-1.35,bunC.z+.2,Math.PI/2-.35,0,0))
  const pinR=hi?.2:.55
  put(SL('metal'),new THREE.CylinderGeometry(pinR,pinR*.7,9,sg(6)),P.gild,'head',mtx(bunC.x+.4,bunC.y+.6,bunC.z+.2,0,0,-(Math.PI/2-.25)))
  put('glow',r3h0Ell(hi?.55:.85,hi?.55:.85,hi?.55:.85,8,6),P.jade,'head',mtx(bunC.x+4.75,bunC.y+1.75,bunC.z+.2))
  put('body',new THREE.TorusGeometry(1.05,.32,5,10),P.cord,'head',mtx(bunC.x,bunC.y-.6,bunC.z-2.5,0,0,0))
  // two face-framing strands
  for(const s of [-1,1]){const pts=[onHead(s*3.1,7.6,2.9,.1),onHead(s*3.9,5.2,2.2,.25),[s*4.25,60.6,headZ+2.0],[s*3.8,58.4,headZ+2.3]]
   put(hi?'hairc':'body',r3h0Band(pts,(p,out)=>out.set(s,0,.4).normalize(),hi?1.6:1.9,0,{segs:8,wf:t=>1-.6*t,vk:.15}),P.hair,[[64,'head'],[60,'head'],[57,'neck']])}
 }else{
  // rival: hair unbound; one strand across the face
  const pts=[onHead(.8,8.4,3.2,.1),[1.2,64.2,headZ+4.6],[-.6,61.5,headZ+4.4],[-1.4,58.8,headZ+3.4]]
  put(hi?'hairc':'body',r3h0Band(pts,(p,out)=>out.set(0,.1,1).normalize(),hi?1.3:1.7,0,{segs:8,wf:t=>1-.5*t}),P.hair,[[63,'head'],[59,'neck']])
 }

 // ===== TORSO: outer robe, crossed collar, inner robe V, lamellar half-cuirass, heron plate =====
 const torsoR=[{y:37.6,rx:6.8,zf:4.7,zb:4.7},{y:40.5,rx:6.6,zf:4.5,zb:4.5},{y:43.5,rx:4.7,zf:3.6,zb:3.7},{y:46,rx:5.0,zf:4.1,zb:3.8},
  {y:49,rx:5.8,zf:5.0,zb:4.0},{y:52,rx:6.3,zf:5.2,zb:4.2},{y:54.6,rx:6.7,zf:4.6,zb:4.1},{y:56.4,rx:7.6,zf:3.9,zb:3.6},
  {y:57.9,rx:6.6,zf:3.3,zb:3.2},{y:58.9,rx:4.0,zf:2.8,zb:2.8},{y:59.6,rx:2.6,zf:2.4,zb:2.4}]
 const tz=(x,y)=>{ // front surface depth of the torso at (x,y)
  let i=0;while(i<torsoR.length-2&&torsoR[i+1].y<y)i++
  const A=torsoR[i],B=torsoR[i+1],t=Math.max(0,Math.min(1,(y-A.y)/(B.y-A.y))),rx=A.rx+(B.rx-A.rx)*t,zf=A.zf+(B.zf-A.zf)*t
  return zf*Math.sqrt(Math.max(0,1-(x/rx)*(x/rx)))}
 const torsoW=[[37.6,'hips'],[40.5,'hips'],[44,'spine'],[46.5,'spine'],[50,'chest'],[58,'chest'],[59.6,'neck']]
 put(SL(hi?'robe':'silk'),r3h0Loft(torsoR,sg(28),{us:.06,vs:.06}),P.robe,torsoW)
 // inner robe V (ivory) + its teal-dark piping, and the outer collar trim band crossing left over right
 const onT=(x,y,lift)=>[x,y,tz(x,y)+lift]
 const frontN=(p,out)=>out.set(p.x*.15,0,1).normalize()
 const colN=(p,out)=>out.set(p.x*(p.z>1.5?.4:1),.15,p.z).normalize()
 put(SL('silk'),r3h0Band([onT(0,59.4,.12),onT(0,57.4,.14),onT(0,55.6,.14)],frontN,2.6,.08,{segs:6}),P.inner,torsoW)
 put(SL('silk'),r3h0Band([[1.3,60.3,-2.3],[2.3,60.1,.2],onT(1.15,59.2,.22),onT(.2,57.2,.26),onT(-.7,55.3,.28)],colN,1.3,.12,{segs:hi?14:8}),P.inner,torsoW)
 put(SL('silk'),r3h0Band([[-1.3,60.3,-2.3],[-2.3,60.1,.2],onT(-1.05,59.2,.2),onT(-.35,57.6,.22),onT(.3,56.2,.24)],colN,1.3,.12,{segs:hi?12:7}),P.inner,torsoW)
 const trimC=hi?'#ffffff':P.trim
 put(hi?'trim':'body',r3h0Band([[1.6,60.5,-2.6],[2.85,60.2,.1],onT(2.1,58.9,.3),onT(1.0,56.6,.4),onT(-.8,53.6,.45),onT(-3.0,50.6,.45),onT(-5.0,47.6,.4)],colN,1.7,.22,{segs:hi?24:12,vk:.06}),trimC,torsoW)
 put(hi?'trim':'body',r3h0Band([[-1.6,60.5,-2.6],[-2.85,60.2,.1],onT(-2.1,58.9,.28),onT(-1.1,57.0,.34),onT(-.1,55.4,.36)],colN,1.6,.2,{segs:hi?14:8,vk:.06}),trimC,torsoW)
 // lamellar half-cuirass on the ribs (front + sides), lacquer teal-black, gilt top edge, heron plate at the sternum
 {const pl=K.plates({rows:5,cols:hi?17:lo?10:14,rTop:6.55,rBot:5.15,h:10,a0:-1.95,a1:1.95,sz:.78,t:.32,bulge:.5,detail:lo?0:1,tilt:.05})
  put(SL('lacquer'),pl,(x,y,z)=>P.lam,(x,y,z,I,W,o)=>{const t=r3h0SS(46,49,y);I[o]=BI.spine;W[o]=1-t;I[o+1]=BI.chest;W[o+1]=t},new THREE.Matrix4().makeTranslation(0,55.4,.2))
  const edge=[];for(let i=0;i<=16;i++){const a=-1.95+i/16*3.9;edge.push([Math.sin(a)*6.7,55.25,Math.cos(a)*6.7*.78+.2])}
  put(SL('metal'),r3h0Band(edge,radial(0,0),.55,.3,{segs:hi?32:16}),P.gild,'chest')
  const low=[];for(let i=0;i<=16;i++){const a=-1.95+i/16*3.9;low.push([Math.sin(a)*5.4,45.1,Math.cos(a)*5.4*.78+.2])}
  put(SL('lacquer'),r3h0Band(low,radial(0,0),.7,.25,{segs:hi?32:16}),P.lam,'spine')
  const heron=[[0,-.2],[-.5,.15],[-1.6,.95],[-1.1,.25],[-.35,-.35],[-.15,-1.0],[0,-.75],[.15,-1.0],[.35,-.35],[1.1,.25],[1.6,.95],[.5,.15],[.15,.45],[.3,.95],[0,1.1],[-.12,.5]]
  put(SL('metal'),r3h0Shape(heron,.25,hi?.06:0),P.gold,'chest',mtx(0,51.4,tz(0,51.4)+.95,-.12,0,0,1.05))
  put(SL('lacquer'),r3h0Shape([[-1.9,-1.6],[1.9,-1.6],[2.1,1.4],[0,2.1],[-2.1,1.4]],.3,hi?.08:0),P.lam,'chest',mtx(0,51.3,tz(0,51.3)+.62,-.12,0,0))}
 // right shoulder jade toggle
 put('glow',r3h0Ell(.55,.9,.55,8,6),P.jade,'chest',mtx(-5.6,57.3,2.6,0,0,.5))

 // ===== SASH (wide wrapped belt) + vermilion cord + knot + jade pendant =====
 {const sr=[];for(const [y,r] of [[38.6,6.95],[39.2,7.15],[43.6,6.0],[44.4,5.3]])sr.push({y,rx:r,zf:r*.7,zb:r*.68})
  put(SL('silk'),r3h0Loft(sr,sg(26),{fold:(a,v)=>.12*Math.sin(a*9+v*4)}),P.sash,[[38,'hips'],[42,'hips'],[44.5,'spine']])
  for(const [y,r,w] of [[40.2,7.25,1.0],[42.4,6.55,.8]]){const pts=[];for(let i=0;i<24;i++){const a=i/24*Math.PI*2;pts.push([Math.sin(a)*r,y-.25*Math.cos(a),Math.cos(a)*r*.7])}
   put(SL('silk'),r3h0Band(pts,radial(0,0),w,.18,{closed:true,segs:sg(24)}),K.shade(P.sash,.25),'hips')}
  const cord=[];for(let i=0;i<24;i++){const a=i/24*Math.PI*2;cord.push([Math.sin(a)*7.3,41.3+.4*Math.sin(a),Math.cos(a)*7.3*.71])}
  put('body',r3h0Band(cord,radial(0,0),.55,.4,{closed:true,segs:sg(24)}),P.cord,'hips')
  put('body',r3h0Ell(1.0,.85,.8,8,6),P.cord,'hips',mtx(6.2,41.0,2.4))
  // pendant: cord + carved jade ring on the swinging bone
  put('body',new THREE.CylinderGeometry(.2,.2,5.2,4),P.cord,'pend',mtx(pendRest.x,pendRest.y-2.6,pendRest.z))
  put('glow',new THREE.TorusGeometry(1.1,.32,sg(6),sg(14)),P.jade,'pend',mtx(pendRest.x,pendRest.y-6.0,pendRest.z,0,.5,0))}

 // ===== HEM PANELS: four split panels, teal outside, lighter lining inside, embroidered hem =====
 const panels=[['pF',-.66,.66],['pL',.74,2.24],['pB',2.32,3.96],['pR',-2.24,-.74]]
 const hemY=12.5,topY=40.6
 for(const [bn,a0,a1] of panels){
  const rows=[];const nr=hi?11:lo?5:8
  for(let i=0;i<=nr;i++){const v=i/nr,y=topY-(topY-hemY)*v,flare=v*v*.9+v*2.4;rows.push({y,rx:6.9+flare,zf:4.9+flare*1.15,zb:4.8+flare*1.1})}
  const fold=(a,v)=>.55*v*Math.sin(a*7+(bn==='pB'?1:0))+.15*v*Math.sin(a*17)
  const wfn=(x,y,z,I,W,o)=>{const v=(topY-y)/(topY-hemY),t=r3h0SS(.03,.42,v);I[o]=BI.hips;W[o]=1-t;I[o+1]=BI[bn];W[o+1]=t}
  const segs=sg(hi?12:8)
  put(SL(hi?'robe':'silk'),r3h0Loft(rows,segs,{a0,a1,fold,us:.06,vs:.06}),(x,y)=>!hi&&y<hemY+1.6?P.trim:P.robe,wfn)
  put(SL('silk'),r3h0Loft(rows.map(r=>({y:r.y,rx:r.rx-.2,zf:r.zf-.2,zb:r.zb-.2})),segs,{a0,a1,fold,inner:true}),P.lining,wfn)
  if(hi){ // hem + slit-edge embroidery (border texture)
   const hem=[];for(let i=0;i<=10;i++){const a=a0+(a1-a0)*i/10,r=rows[nr],f=fold(a,1);hem.push([Math.sin(a)*(r.rx+f+.12),hemY+.85,Math.cos(a)*((Math.cos(a)>=0?r.zf:r.zb)+f+.12)])}
   put('trim',r3h0Band(hem,radial(0,0),1.6,.08,{segs:20,vk:.08}),'#ffffff',wfn)
   for(const a of [a0,a1]){const ed=[];for(let i=0;i<=6;i++){const v=.08+i/6*.86,r=rows[Math.round(v*nr)],f=fold(a,v),y=topY-(topY-hemY)*v
     ed.push([Math.sin(a)*(r.rx+f+.1),y,Math.cos(a)*((Math.cos(a)>=0?r.zf:r.zb)+f+.1)])}
    put('trim',r3h0Band(ed,radial(0,0),1.1,.06,{segs:12,vk:.08}),'#ffffff',wfn)}
  }
 }

 // ===== LEGS: loose trousers, soft knee boots with folded cuff, wrap straps, upturned toe =====
 for(const s of [-1,1]){const L=s>0?'L':'R',x=J['thigh'+L].x,kn=J['shin'+L].y,an=J['foot'+L].y
  const wk=[[36.5,'hips'],[33.5,'thigh'+L],[kn+1.6,'thigh'+L],[kn-1.6,'shin'+L],[an+.8,'shin'+L],[an-.5,'foot'+L]]
  put(SL('cloth'),r3h0Tube(x,0,[[37.2,4.4],[33,4.1],[27,3.7],[kn+2,3.25],[kn,3.15],[kn-2.5,3.0],[16.4,2.9]],sg(12),{fold:(a,v)=>.22*Math.sin(a*5+v*9)}),P.pants,wk)
  put(SL('leather'),r3h0Tube(x,.1,[[17.6,3.15],[16.4,3.35],[15.4,2.75],[11,2.35],[7,2.05],[4.6,1.95],[2.6,2.05]],sg(12)),P.boot,wk)
  put(SL('leather'),r3h0Tube(x,.1,[[18.8,3.45],[17.2,3.6],[16.0,3.1]],sg(12),{fold:(a)=>.18*Math.sin(a*6)}),K.shade(P.boot,.12),wk)
  for(const y of [13.2,9.8,6.6])put(SL('leather'),new THREE.TorusGeometry(1,.17,4,sg(14)),P.leather,wk,mtx(x,y,.1,Math.PI/2+.12*s,0,0,y>12?2.4:y>8?2.18:2.04,y>12?2.4:y>8?2.18:2.04,1))
  // foot: shaped wedge with an upturned toe; darker sole
  const ft=r3h0Loft([{y:-3.2,rx:1.0,zf:.5,zb:.5,cz:0},{y:-2.2,rx:1.55,zf:1.05,zb:.9},{y:0,rx:1.72,zf:1.3,zb:1.0},{y:3,rx:1.6,zf:1.25,zb:1.05},{y:6,rx:1.3,zf:1.0,zb:.95},{y:7.6,rx:.5,zf:.4,zb:.4}],sg(10))
  // the foot loft runs along +y; turn it to point +z, lift the toe
  const fp=ft.attributes.position;for(let i=0;i<fp.count;i++){const a=fp.getX(i),b=fp.getY(i),c=fp.getZ(i);fp.setXYZ(i,-a,1.1+c+(b>4?(b-4)*(b-4)*.08:0),b)}
  ft.computeVertexNormals();put(SL('leather'),ft,(xx,yy)=>yy<.75?P.sole:P.boot,'foot'+L,new THREE.Matrix4().makeTranslation(x,0,-.6))
 }

 // ===== ARMS: archer sleeves, ivory cuffs, stitched bracers with teal splints, hands =====
 for(const s of [-1,1]){const L=s>0?'L':'R',x=J['arm'+L].x,el=J['fore'+L].y,wr=J['hand'+L].y,sh=J['arm'+L].y
  const wk=[[sh+3,'clav'+L],[sh+1,'arm'+L],[el+1.4,'arm'+L],[el-1.4,'fore'+L],[wr+.6,'fore'+L],[wr-.6,'hand'+L]]
  put(SL(hi?'robe':'silk'),r3h0Tube(x,0,[[sh+2.25,.6],[sh+1.9,2.2],[sh+1,2.85],[sh-2,3.05],[sh-7,2.9],[el+2,2.6],[el+.5,2.45],[el-1,2.2]],sg(14),{fold:(a,v)=>.2*v*Math.sin(a*5+v*7)}),P.robe,wk)
  put(SL('silk'),r3h0Tube(x,0,[[el+.8,2.1],[el-2,1.95],[wr+2.5,1.62],[wr+.2,1.55]],sg(10)),P.robe,wk)
  put(SL('silk'),r3h0Tube(x,0,[[wr+2.2,1.72],[wr+.6,1.85],[wr-.2,1.95],[wr-.5,1.6]],sg(12)),P.inner,wk)
  // bracer
  put(SL('leather'),r3h0Tube(x,0,[[el-1.2,2.25],[el-1.8,2.42],[wr+2.0,2.0],[wr+1.2,1.92]],sg(14)),P.leather,wk)
  for(const y of [el-1.7,wr+1.4]){const r=y>wr+4?2.45:1.98;put(SL('metal'),new THREE.TorusGeometry(r,.17,4,sg(16)),P.gild,wk,mtx(x,y,0,Math.PI/2,0,0))}
  const len=(el-1.9)-(wr+1.6)
  for(const k of [-.55,0,.55]){const a=s>0?Math.PI/2+k:-Math.PI/2+k
   put(SL('lacquer'),new THREE.BoxGeometry(.9,len,.36),P.splint,wk,mtx(x+Math.sin(a)*2.28,(el-1.9+wr+1.6)/2,Math.cos(a)*2.28,0,a,0))}
 }
 // left shoulder pauldron: three lacquer lames, gilt edges, a domed cap
 {const x=J.armL.x,y=J.armL.y
  put(SL('lacquer'),new THREE.SphereGeometry(3.45,sg(12),sg(6),0,Math.PI*2,0,Math.PI*.42),P.lam,[[y+3,'clavL'],[y+1,'armL']],mtx(x+.2,y+.35,0,0,0,-.38,1,.8,1))
  for(let k=0;k<3;k++){const r0=3.25+k*.32,yy=y+.6-k*1.85,g=new THREE.CylinderGeometry(r0,r0+.55,2.5,sg(12),1,true,Math.PI*.1,Math.PI*.95)
   put(SL('lacquer'),g,P.lam,'armL',mtx(x+.35,yy,0,0,0,-.22))
   const ed=[];for(let i=0;i<=10;i++){const a=Math.PI*.1+i/10*Math.PI*.95;ed.push([Math.sin(a)*(r0+.6),-1.22,Math.cos(a)*(r0+.6)])}
   put(SL('metal'),r3h0Band(ed,(p,out)=>out.set(p.x,0,p.z).normalize(),.38,.2,{segs:sg(12)}),P.gild,'armL',mtx(x+.35,yy,0,0,0,-.22))}}
 // hands: right = fist on the sword grip (grip space), left = sword-fingers
 {const wr=J.handR,gm=new THREE.Matrix4().makeTranslation(wr.x,wr.y,wr.z).multiply(gripL),gT=.72*exT
  put(hi?'skin':'body',r3h0Ell(.7,1.75,1.25,sg(10),sg(8)),P.skin,'handR',mtx(wr.x+.05,wr.y-1.9,wr.z+.05))
  const fist=K.lathe([[gT+.05,-1.5],[gT+.75,-1.42],[gT+1.05,-.6],[gT+1.1,.4],[gT+.8,1.35],[gT+.05,1.5]],sg(12))
  put(hi?'skin':'body',fist,P.skin,'handR',new THREE.Matrix4().copy(gm).multiply(mtx(0,0,0,0,0,0,1,1,1)))
  put(hi?'skin':'body',r3h0Ell(.42,1.05,.42,6,5),P.skin,'handR',new THREE.Matrix4().copy(gm).multiply(mtx(-gT-.25,1.25,.55,0,0,.5)))
  const wl=J.handL
  put(hi?'skin':'body',r3h0Ell(.68,1.7,1.25,sg(10),sg(8)),P.skin,'handL',mtx(wl.x-.05,wl.y-1.9,wl.z))
  for(const dz of [.62,.02])put(hi?'skin':'body',r3h0Tube(wl.x-.05,wl.z+dz,[[wl.y-2.8,.36],[wl.y-6.2,.3],[wl.y-6.55,.12]],6),P.skin,'handL')
  put(hi?'skin':'body',r3h0Ell(.62,.75,.7,6,5),P.skin,'handL',mtx(wl.x-.45,wl.y-3.6,wl.z-.55))
  put(hi?'skin':'body',r3h0Ell(.36,1.1,.36,6,5),P.skin,'handL',mtx(wl.x-.55,wl.y-3.0,wl.z+.95,.5,0,-.3))}

 // ===== SWORD "Heron's Rest" (sword space: +Y blade, origin = grip centre) on the 'swd' bone =====
 const bl=47*exL,bw=2.6*(hi?1:1.25),bt=.34*exT,b0=5.7
 const swordParts=[]
 {const sp=(slot,g,col)=>{swordParts.push([slot,g,col])}
  // blade: diamond section with a true ridge (faceted), tapering to a keen point
  const rows=[[0,1],[.15,.97],[.55,.86],[.86,.73],[1-5/47,.71],[1,0]],pos=[],nrm=[],uv=[]
  const sec=(t,k)=>{const y=b0+t*bl,w=bw*.5*k,h=bt*Math.max(.25,k);return [[w,y,0],[0,y,h],[-w,y,0],[0,y,-h]]}
  for(let f=0;f<4;f++)for(let i=0;i<rows.length-1;i++){
   const A=sec(rows[i][0],rows[i][1]),B=sec(rows[i+1][0],rows[i+1][1]),a=A[f],b=A[(f+1)%4],c=B[f],d=B[(f+1)%4]
   const tri=(p1,p2,p3)=>{pos.push(...p1,...p2,...p3);uv.push(0,0,1,0,0,1)}
   tri(a,c,b);tri(b,c,d)}
  const blade=new THREE.BufferGeometry();blade.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));blade.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2))
  blade.computeVertexNormals();sp(hi?'metal':'hard',blade,(x,y,z)=>Math.abs(x)>bw*.33?P.steel:P.steel2)
  // engraved bamboo-leaf marks near the guard (jade emissive), alternating on both faces
  for(let k=0;k<7;k++)for(const fz of [-1,1]){const y=b0+2.2+k*1.75,x=(k%2?.42:-.42)*bw*.5/1.3,h=bt*(1-Math.abs(x)/(bw*.5))+.03
   const lf=r3h0Shape([[0,-.62],[.2,-.1],[.12,.4],[0,.66],[-.12,.4],[-.2,-.1]],.06,0)
   const sl=Math.atan2(bt,bw*.5)*(x>0?1:-1)
   sp('glow',lf,P.glow);lf.applyMatrix4(mtx(x,y,fz*h,0,fz>0?sl:Math.PI-sl,k%2?.25:-.25))}
  // guard: two opened heron wings, pale gold, a central block; blade collar
  const wing=[[0,0],[1.1,-.15],[2.3,.15],[3.05,.9],[3.15,1.65],[2.6,1.2],[2.25,1.42],[1.75,1.05],[1.35,1.22],[.85,.85],[.35,.95],[0,.75]]
  for(const s of [-1,1]){const g=r3h0Shape(wing,.75*(hi?1:1.3),hi?.08:0);if(s<0)r3h0Mirror(g)
   g.translate(0,4.55,0);sp(hi?'metal':'hard',g,P.gold)}
  sp(hi?'metal':'hard',new THREE.BoxGeometry(1.7,1.3,1.3),P.gold);swordParts[swordParts.length-1][1].translate(0,5.0,0)
  sp(hi?'metal':'hard',new THREE.CylinderGeometry(bw*.36,bw*.42,.8,sg(8)),P.gold);swordParts[swordParts.length-1][1].translate(0,5.9,0)
  // grip: teal cord wrap over ray skin (diamond wrap by displacement + vertex colour)
  const gr=new THREE.CylinderGeometry(.72*exT,.72*exT,9,sg(12),hi?18:6),gp=gr.attributes.position,gcol=[]
  for(let i=0;i<gp.count;i++){const x=gp.getX(i),y=gp.getY(i),z=gp.getZ(i),a=Math.atan2(x,z),w=Math.abs(Math.sin(a*2+y*1.6))>.55?1:0
   const k=1+.09*w;gp.setX(i,x*k);gp.setZ(i,z*k);gcol.push(w)}
  gr.computeVertexNormals();sp(hi?'leather':'body',gr,(x,y,z,i)=>gcol[i]?P.grip:P.ray)
  for(const y of [-4.6,4.3])sp(hi?'metal':'hard',new THREE.CylinderGeometry(.85*exT,.85*exT,.6,sg(8)),P.gold),swordParts[swordParts.length-1][1].translate(0,y,0)
  // pommel: flattened gold lotus bud
  const pm=K.lathe([[0,-7.1],[.55,-6.95],[1.05,-6.3],[1.1,-5.6],[.8,-5.05],[.6,-4.85]],sg(12)),pp=pm.attributes.position
  for(let i=0;i<pp.count;i++){const x=pp.getX(i),z=pp.getZ(i),a=Math.atan2(x,z),k=(1+.13*Math.cos(a*6))*exT**.5;pp.setX(i,x*k);pp.setZ(i,z*k*.78)}
  pm.computeVertexNormals();sp(hi?'metal':'hard',pm,P.gold)}
 for(const [slot,g,col] of swordParts)put(SL(slot==='hard'?'metal':slot==='body'?'leather':slot),g,col,'swd',swdRest)
 // scabbard on the left hip (black lacquer, 3 gilt bands, jade chape), angled back-down
 const scabM=new THREE.Vector3(6.75,40.4,3.1),scabD=new THREE.Vector3(.15,-.68,-.72).normalize(),scabLen=49
 const scabZ=new THREE.Vector3(1,0,0).addScaledVector(scabD,-scabD.x).normalize(),scabX=new THREE.Vector3().crossVectors(scabD,scabZ).normalize()
 const scabB=new THREE.Matrix4().makeBasis(scabX,scabD,scabZ).setPosition(scabM)
 {const sr=[];for(let i=0;i<=6;i++){const t=i/6,y=t*scabLen,w=1.85-.5*t;sr.push({y,rx:w,zf:w*.48,zb:w*.48})}
  put(SL('lacquer'),r3h0Loft(sr,sg(12)),P.scab,'hips',scabB)
  for(const t of [.02,.3,.66]){const y=t*scabLen,w=1.95-.5*t;put(SL('metal'),r3h0Loft([{y:y-.6,rx:w,zf:w*.52,zb:w*.52},{y:y+.6,rx:w,zf:w*.52,zb:w*.52}],sg(12)),P.gild,'hips',scabB)}
  put(SL('lacquer'),r3h0Loft([{y:scabLen-3.4,rx:1.45,zf:.74,zb:.74},{y:scabLen,rx:1.25,zf:.66,zb:.66},{y:scabLen+.9,rx:.4,zf:.3,zb:.3}],sg(12)),P.jadeDim,'hips',scabB)
  // hanger straps to the sash
  put(SL('leather'),r3h0Band([[scabM.x-.2,scabM.y+2.6,scabM.z-.6],[scabM.x+.3,scabM.y+.2,scabM.z-1.2],[scabM.x+.6,scabM.y-3.2,scabM.z-4.3]],radial(0,0),.9,.18,{segs:6}),P.leather,'hips')}
 // sheathed sword frame (sword space -> hips space): guard at the mouth, blade along the scabbard
 const sheathL=new THREE.Matrix4().makeBasis(new THREE.Vector3().copy(scabX).negate(),scabD,new THREE.Vector3().copy(scabZ).negate())
 sheathL.setPosition(V.copy(scabM).addScaledVector(scabD,-(b0-.2)).sub(J.hips))

 // ---------- materials + skinned meshes ----------
 const shadow=!!(typeof r3Gfx!=='undefined'&&r3Gfx.shadows&&r3Gfx.quality!=='low')
 const F=hi?K.faceTex({jaw:.66,skin:dark?P.skin:'#d2a47c',shade:dark?undefined:'#a87550',iris:P.iris,female:true,lip:P.lip,brow:P.brow,eyeGlow:dark?P.glow:undefined,lod}):null
 const silkSheen=dark?'#5a3a40':'#86a49e'
 const mats={
  body:()=>S.mat('silk',{color:'#ffffff',vc:true,normal:lo?0:.5,sheen:silkSheen,sheenK:.45,rough:lo?.62:undefined,lod}),
  hard:()=>S.mat('lacquer',{color:'#ffffff',vc:true,rough:.32,lod}),
  glow:()=>S.mat('glow',{color:P.glow,emissive:P.glow,glow:.6}),
  face:()=>S.mat('skin',{color:'#ffffff',map:F.map,emissiveMap:F.emissiveMap||undefined,emissive:F.emissiveMap?P.glow:undefined,lod}),
  skin:()=>S.mat('skin',{color:P.skin,lod}),
  silk:()=>S.mat('silk',{color:'#ffffff',vc:true,sheen:silkSheen,sheenK:.5,lod}),
  robe:()=>S.mat('brocade',{color:P.robe,color2:P.robe2,motif:'waves',repeat:[3,3],normal:.7,lod}),
  trim:()=>{const m=S.mat('silk',{color:'#ffffff',vc:true,sheen:'#cdb27a',sheenK:.6,rough:.45,lod,map:r3h0Trim().map});m.normalMap=null;return m},
  cloth:()=>S.mat('cloth',{color:'#ffffff',vc:true,lod}),
  leather:()=>S.mat('leather',{color:'#ffffff',vc:true,lod}),
  lacquer:()=>S.mat('lacquer',{color:'#ffffff',vc:true,lod}),
  metal:()=>S.mat('metal',{color:'#ffffff',vc:true,finish:'polished',lod}),
  hair:()=>S.mat('hair',{color:'#ffffff',vc:true,sheen:'#3a3440',rim:.4,lod}),
  hairc:()=>S.mat('hair',{color:'#ffffff',vc:true,cards:true,sheen:'#3a3440',rim:.35,lod})
 }
 const skel=new THREE.Skeleton(allBones)
 R.skeleton=skel
 R.root.updateMatrixWorld(true)
 const meshes={}
 for(const k of Object.keys(slots)){
  const g=K.merge(slots[k],{dispose:true})
  const m=new THREE.SkinnedMesh(g,mats[k]())
  m.name='r3h0:'+k;R.root.add(m);m.updateMatrixWorld(true);m.bind(skel,m.matrixWorld)
  m.frustumCulled=false;m.castShadow=shadow
  if(k==='glow'){m.userData.noInk=true;m.userData.noGhost=true;m.castShadow=false}
  if(k==='hairc'||k==='trim')m.userData.noInk=true
  meshes[k]=m
 }
 if(hi)for(const e of eyes){const em=K.eye({set:S,r:eyeR*.62,iris:P.iris,glow:dark?P.glow:undefined});headLocal([e[0],e[1],e[2]-.12],V)
  em.position.copy(V).sub(J.head);R.j.head.add(em);em.userData.noInk=true}
 const glowMat=meshes.glow?meshes.glow.material:null

 // ---------- secondary motion: verlet chains -> ribbon meshes ----------
 const chains=[]
 const chain=(o,rb)=>{const Cn=R.cloth(Object.assign({material:false},o));chains.push(Object.assign({C:Cn,rows:o.rows},rb));return Cn}
 const thighCol=R.colliders.slice(0,4)
 const chestL=J.chest,headL=J.head,hipsL=J.hips
 if(!dark){
  chain({anchor:'chest',rows:hi?8:lo?5:7,seg:46/(hi?8:lo?5:7),dir:[.22,-.4,-1],pins:[[2.0,57.6-chestL.y,-3.2]],gravity:250,damp:.955,bend:.35,wind:1.1},
   {w0:5*exW,w1:2.2*exW,col:P.scarf,fork:.55,hem:P.thread,g:'cloth'})
  chain({anchor:'chest',rows:hi?6:lo?4:5,seg:34/(hi?6:lo?4:5),dir:[.5,-.45,-1],pins:[[3.3,57.1-chestL.y,-2.6]],gravity:270,damp:.95,bend:.35,wind:1.1},
   {w0:4.4*exW,w1:2.0*exW,col:P.scarf,fork:.5,hem:P.thread,g:'cloth'})
  chain({anchor:'head',rows:hi?7:lo?4:6,seg:31/(hi?7:lo?4:6),dir:[0,-.35,-1],pins:[[0,70.1-headL.y,-3.6]],gravity:380,damp:.93,bend:.5,wind:.6},
   {w0:3.3,w1:.9,col:P.hair,cross:true,g:'hair'})
 }else{ // rival: three uneven torn tails, loose hair
  const tails=[[46,2.0,.22,7],[30,3.4,.5,5],[22,2.6,.85,4]]
  for(const [len,x,dx,rw] of tails){const rows=lo?Math.max(3,rw-2):rw
   chain({anchor:'chest',rows,seg:len/rows,dir:[dx,-.45,-1],pins:[[x,57.4-chestL.y,-3]],gravity:260,damp:.95,bend:.3,wind:1.2},
    {w0:4.6*exW,w1:1.4*exW,col:P.scarf,fork:.8,rag:true,g:'scarf'})}
  chain({anchor:'head',rows:lo?4:6,seg:30/(lo?4:6),dir:[0,-1,-.45],pins:[[0,63.6-headL.y,-4.0]],gravity:420,damp:.92,bend:.4,wind:.5},
   {w0:7.2,w1:2.4,col:P.hair,cross:true,g:'hair'})
 }
 chain({anchor:'hips',rows:3,seg:4,dir:[.15,-1,.2],pins:[[6.4,40.6-hipsL.y,2.6]],gravity:420,damp:.9,colliders:thighCol},{w0:1.3,w1:1.0,col:P.cord,cross:true,g:'cloth',tip:P.cord})
 chain({anchor:'hips',rows:3,seg:3.6,dir:[.35,-1,.1],pins:[[6.9,40.4-hipsL.y,1.6]],gravity:420,damp:.9,colliders:thighCol},{w0:1.3,w1:1.0,col:P.cord,cross:true,g:'cloth'})
 chain({anchor:swd,rows:hi?3:2,seg:10/(hi?3:2),dir:[0,-1,0],pins:[[0,-7.2,0]],gravity:420,damp:.9,colliders:[]},{w0:1.4,w1:1.1,col:P.cord,cross:true,g:'cloth'})
 // ribbon groups: hi -> cloth / hair / scarf(dark) each own mesh; run/lo -> everything soft in one (dark: scarf apart)
 const rgOf=g=>hi?g:(dark&&g==='scarf'?'scarf':'one')
 const rgroups={}
 for(const ch of chains){const k=rgOf(ch.g);(rgroups[k]||(rgroups[k]={list:[],nv:0,ni:0})).list.push(ch)
  const nr=ch.rows+1,per=ch.cross?6:3;ch.v0=rgroups[k].nv;rgroups[k].nv+=nr*per;rgroups[k].ni+=ch.rows*(ch.cross?8:4)*3}
 const ribbons=[]
 for(const k of Object.keys(rgroups)){const G=rgroups[k],geo=new THREE.BufferGeometry()
  const pos=new Float32Array(G.nv*3),nor=new Float32Array(G.nv*3),col=new Float32Array(G.nv*3),uv=new Float32Array(G.nv*2),idx=[]
  for(const ch of G.list){const nr=ch.rows+1,strips=ch.cross?2:1
   for(let s=0;s<strips;s++){const base=ch.v0+s*nr*3
    for(let r=0;r<nr;r++){const t=r/ch.rows
     C.set(ch.hem&&r===ch.rows?K.mix(ch.col,ch.hem,.55):ch.col)
     for(let c=0;c<3;c++){const vi=base+r*3+c;col[vi*3]=C.r;col[vi*3+1]=C.g;col[vi*3+2]=C.b;uv[vi*2]=c*.5;uv[vi*2+1]=1-t}
     if(r<ch.rows){const a=base+r*3,b=a+3;idx.push(a,b,a+1,a+1,b,b+1,a+1,b+1,a+2,a+2,b+1,b+2)}}}}
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage))
  geo.setAttribute('normal',new THREE.BufferAttribute(nor,3).setUsage(THREE.DynamicDrawUsage))
  geo.setAttribute('color',new THREE.BufferAttribute(col,3));geo.setAttribute('uv',new THREE.BufferAttribute(uv,2))
  geo.setIndex(idx)
  const mat=k==='hair'?(hi?S.mat('hair',{color:'#ffffff',vc:true,cards:true,sheen:'#3a3440',rim:.35,lod}):S.mat('silk',{color:'#ffffff',vc:true,side:'double',sheen:silkSheen,sheenK:.4,lod}))
   :k==='scarf'?S.mat('silk',{color:'#ffffff',vc:true,side:'double',sheen:'#ff8a7a',sheenK:.6,emissive:P.glow,glow:.3,lod})
   :S.mat('silk',{color:'#ffffff',vc:true,side:'double',sheen:dark?'#7a4a4a':'#ff9c86',sheenK:.6,lod})
  const m=new THREE.Mesh(geo,mat);m.frustumCulled=false;m.castShadow=hi&&shadow;m.name='r3h0:ribbons:'+k
  m.userData.noInk=true;m.userData.noGhost=true;m.userData.r3rKeep=true
  R.root.add(m);ribbons.push({m,list:G.list,pos,nor})
 }
 function writeRibbons(){
  const T=r3h0T,inv=T.inv.copy(R.root.matrixWorld).invert()
  for(const rb of ribbons){const A=rb.pos,N=rb.nor
   for(const ch of rb.list){const Cn=ch.C,nr=ch.rows+1
    T.s.set(1,0,0).transformDirection(Cn.anchor.matrixWorld)
    for(let r=0;r<nr;r++){
     const j=r<ch.rows?r+1:r,k=r<ch.rows?r:r-1,P0=Cn.pos
     T.d.set(P0[j*3]-P0[k*3],P0[j*3+1]-P0[k*3+1],P0[j*3+2]-P0[k*3+2]).normalize()
     T.v.copy(T.s).addScaledVector(T.d,-T.s.dot(T.d));if(T.v.lengthSq()<1e-8)T.v.set(1,0,0);T.v.normalize()
     T.n.crossVectors(T.v,T.d).normalize()
     const t=r/ch.rows,w=(ch.w0+(ch.w1-ch.w0)*t)*.5*(ch.rag&&r===ch.rows?1.4:1)
     const px=P0[r*3],py=P0[r*3+1],pz=P0[r*3+2]
     for(let s=0;s<(ch.cross?2:1);s++){
      const ax=s?T.n:T.v,nn=s?T.v:T.n,o=(ch.v0+s*nr*3+r*3)*3
      let mx=px,my=py,mz=pz
      if(ch.fork&&r===ch.rows){const kx=ch.fork;mx=px+(P0[k*3]-px)*kx;my=py+(P0[k*3+1]-py)*kx;mz=pz+(P0[k*3+2]-pz)*kx
       if(ch.rag){mx+=ax.x*w*.3;my+=ax.y*w*.3;mz+=ax.z*w*.3}}
      T.v2.set(px-ax.x*w,py-ax.y*w,pz-ax.z*w).applyMatrix4(inv);A[o]=T.v2.x;A[o+1]=T.v2.y;A[o+2]=T.v2.z
      T.v2.set(mx,my,mz).applyMatrix4(inv);A[o+3]=T.v2.x;A[o+4]=T.v2.y;A[o+5]=T.v2.z
      T.v2.set(px+ax.x*w,py+ax.y*w,pz+ax.z*w).applyMatrix4(inv);A[o+6]=T.v2.x;A[o+7]=T.v2.y;A[o+8]=T.v2.z
      T.v3.copy(nn).transformDirection(inv);if(!s)T.v3.negate()   // flat strip: winding normal is d x v = -n
      for(let c=0;c<3;c++){N[o+c*3]=T.v3.x;N[o+c*3+1]=T.v3.y;N[o+c*3+2]=T.v3.z}
     }
    }
   }
   rb.m.geometry.attributes.position.needsUpdate=true;rb.m.geometry.attributes.normal.needsUpdate=true
  }
 }

 // ---------- ink (run / lo) ----------
 if(!hi)K.outline(root,S,dark?'#07080b':'#0c1418',lo?.62:.5)

 // tip marker (blade tip) for effects
 const tip=new THREE.Object3D();tip.name='r3h0Tip';tip.position.set(0,b0+bl,0);swd.add(tip)

 // ---------- pose ----------
 const NJ=allBones.length,TG=new Float32Array(NJ*3),TS=new Float32Array(NJ*3),CU=new Float32Array(NJ*3)
 const HT=new Float32Array(3),HS=new Float32Array(3),HC=new Float32Array(3)
 const jx=name=>BI[name]*3
 const iThL=jx('thighL'),iThR=jx('thighR')
 const st={mode:'',mT:0,phase:0,run:0,dash:0,sk:0,sd:.3,posed:false,sheath:0,plant:0,glow:.6,shim:0,
  pv:new Float32Array(10),pa:new Float32Array(10),tg:new Float32Array(8),pinit:false,rinit:false}   // panel/pendant spring velocity + angle
 const hipsRest=R.restPos[0]
 function setT(A,name,x,y,z){const i=BI[name]*3;A[i]=x;A[i+1]=y;A[i+2]=z}
 function addT(A,name,x,y,z){const i=BI[name]*3;A[i]+=x;A[i+1]+=y;A[i+2]+=z}
 // base pose for a mode into A (+ hips offset into H)
 function base(A,H,mode,t,tau){
  A.fill(0);H[0]=H[1]=H[2]=0
  const br=Math.sin(t*1.75)
  if(mode==='run'){
   const ph=st.phase,s=Math.sin(ph),c=Math.cos(ph)
   setT(A,'thighL',-.6*s-.1,0,.03);setT(A,'thighR',.6*s-.1,0,-.03)
   setT(A,'shinL',.18+1.0*Math.max(0,c),0,0);setT(A,'shinR',.18+1.0*Math.max(0,-c),0,0)
   setT(A,'footL',-.2*s,0,0);setT(A,'footR',.2*s,0,0)
   setT(A,'hips',0,.1*s,0);setT(A,'spine',.1,0,0);setT(A,'chest',.03,-.12*s,0);setT(A,'neck',-.05,.05*s,0);setT(A,'head',-.06,0,0)
   H[1]=-1.1+1.2*Math.abs(s)
   // sword arm trails behind, blade a line pointing back; free arm cuts forward in sword-fingers
   setT(A,'armR',.5+.06*s,0,-.3);setT(A,'foreR',-.22,-2.75,0);setT(A,'handR',.1,0,0)
   setT(A,'armL',-.5-.22*s,0,.2);setT(A,'foreL',-.55,0,0);setT(A,'handL',.15,0,0)
  }else if(mode==='dash'){
   setT(A,'spine',.6,0,0);setT(A,'chest',.18,0,0);setT(A,'neck',-.38,0,0);setT(A,'head',-.38,0,0)
   setT(A,'thighR',-1.05,0,-.04);setT(A,'shinR',.75,0,0);setT(A,'footR',.15,0,0)
   setT(A,'thighL',.95,0,.05);setT(A,'shinL',.18,0,0);setT(A,'footL',.55,0,0)
   H[1]=-5.2;H[2]=2.4
   setT(A,'armR',-2.45,0,-.06);setT(A,'foreR',-.05,0,0);setT(A,'handR',r3h0Beta-.05,0,0)
   setT(A,'armL',1.0,0,.32);setT(A,'foreL',-.15,0,0);setT(A,'handL',.2,0,0)
  }else if(mode==='victory'){
   setT(A,'spine',-.03,0,0);setT(A,'chest',-.04+.015*br,0,0);setT(A,'neck',-.04,0,0)
   setT(A,'thighL',.05,0,.05);setT(A,'thighR',-.04,0,-.05);setT(A,'shinL',.05,0,0);setT(A,'shinR',.05,0,0)
   H[1]=.15*br
   if(tau<.42){const k=tau/.42 // flick the blade clean: a sharp out-and-down snap
    setT(A,'armR',-.2,0,-.6-.35*Math.sin(k*Math.PI));setT(A,'foreR',-.15,0,0);setT(A,'handR',.55+.4*Math.sin(k*Math.PI*2),0,0)
    setT(A,'head',0,-.1,0)}
   else if(tau<1.3){ // sheathe without looking: hand to the left hip, head turned away
    setT(A,'armR',-.5,-.2,.48);setT(A,'foreR',-1.2,0,0);setT(A,'handR',.25,0,.2)
    setT(A,'armL',-.12,0,.14);setT(A,'foreL',-.7,0,0);setT(A,'head',-.04,-.28,0)}
   else{ // composed: right hand hangs, left hand rests on the scabbard mouth, chin up
    setT(A,'armR',.04,0,-.1);setT(A,'foreR',-.14,0,0);setT(A,'handR',.05,0,0)
    setT(A,'armL',-.14,0,.13);setT(A,'foreL',-.72,0,0);setT(A,'handL',.15,0,0);setT(A,'head',-.08,.05*Math.sin(t*.4),0)}
  }else if(mode==='defeat'){
   setT(A,'thighL',-1.42,0,.1);setT(A,'shinL',1.45,0,0);setT(A,'footL',-.05,0,0)
   setT(A,'thighR',-.12,0,-.08);setT(A,'shinR',1.78,0,0);setT(A,'footR',.6,0,0)
   H[1]=-16.6;H[2]=-.8
   setT(A,'spine',.16+.02*br,0,0);setT(A,'chest',.1,0,0);setT(A,'neck',.3,0,0);setT(A,'head',.42,0,0)
   setT(A,'armR',-.62,0,-.1);setT(A,'foreR',-.5,0,0);setT(A,'handR',0,0,0)
   setT(A,'armL',-.62,0,.18);setT(A,'foreL',-.62,0,0);setT(A,'handL',.2,0,0)
  }else{ // idle: still, upright, weight on the back foot, blade low and forward, sword-fingers at the hip
   setT(A,'spine',.015,0,0);setT(A,'chest',-.02+.022*br,0,0);setT(A,'neck',-.02,0,0);setT(A,'head',.02-.012*br,.05*Math.sin(t*.31),0)
   setT(A,'hips',0,.05+.03*Math.sin(t*.4),-.02)
   setT(A,'thighL',.16,0,.07);setT(A,'shinL',.1,0,0);setT(A,'footL',-.14,0,0)
   setT(A,'thighR',-.15,0,-.08);setT(A,'shinR',.12,0,0);setT(A,'footR',.04,0,0)
   H[0]=.45;H[1]=-.35+.12*br
   setT(A,'armR',.12,0,-.16-.01*br);setT(A,'foreR',-.16,0,0);setT(A,'handR',.31,0,0)
   setT(A,'armL',.06,0,.17+.01*br);setT(A,'foreL',-1.28,0,0);setT(A,'handL',.12,0,0)
  }
 }
 // one horizontal cut: wind-up, fast cut, 0.1 s freeze with the blade extended, recover (k 0..1)
 function cut(A,H,k){
  A.fill(0);H[0]=H[1]=H[2]=0
  const wind=r3h0SS(0,.2,k),cutK=r3h0SS(.2,.36,k)
  const psi=-.15-.45*wind+1.65*cutK
  setT(A,'thighR',-.38,0,-.06);setT(A,'shinR',.32,0,0);setT(A,'thighL',.22,0,.06);setT(A,'shinL',.14,0,0)
  setT(A,'spine',.06,0,0);setT(A,'chest',0,-.1+psi*.16,0);setT(A,'head',-.04,-psi*.12,0)
  setT(A,'armR',-.12,psi,-1.38);setT(A,'foreR',-.06,0,0);setT(A,'handR',r3h0Beta-.1,0,.25*(1-cutK)*wind)
  setT(A,'armL',.42,0,.5);setT(A,'foreL',-.5,0,0);setT(A,'handL',.15,0,0)
  H[1]=-1.4;H[2]=1.2*cutK
 }
 const sw={m:new THREE.Matrix4(),m2:new THREE.Matrix4(),p:new THREE.Vector3(),p2:new THREE.Vector3(),q:new THREE.Quaternion(),q2:new THREE.Quaternion(),
  sc:new THREE.Vector3(),down:new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI)}
 function pose(t,mode,dt){
  dt=Math.max(0,Math.min(.1,+dt||0));if(!(t>=0||t<0))t=0
  mode=mode||'idle'
  let strikeMode=false
  if(mode==='showcase'){ // lobby: still, then an occasional clean cut
   const ph=t%8.5;mode='idle';if(ph>6.9&&ph<7.6&&st.sk<=0){st.sd=.6;st.sk=.6}}
  if(mode!==st.mode){st.mode=mode;st.mT=0}else st.mT+=dt
  const runOn=mode==='run'||mode==='dash'
  st.run+=((runOn?1:0)-st.run)*(1-Math.exp(-8*dt));st.dash+=((mode==='dash'?1:0)-st.dash)*(1-Math.exp(-(mode==='dash'?20:6)*dt))
  st.phase+=dt*Math.PI*2*2.75*(mode==='run'?1:0)
  if(st.sk>0)st.sk=Math.max(0,st.sk-dt)
  base(TG,HT,mode,t,st.mT)
  // strike blend: 'attack' loops the cut; strike(dur) plays one over the current pose
  let a=0,k=0
  if(mode==='attack'){k=(st.mT%.62)/.62;a=1;strikeMode=true}
  else if(st.sk>0&&mode!=='dash'&&mode!=='victory'&&mode!=='defeat'){k=1-st.sk/st.sd;a=k<.1?k/.1:k>.75?(1-k)/.25:1}
  if(a>0){cut(TS,HS,k);const keepLegs=mode==='run'
   for(let i=0;i<TG.length;i++){const leg=i>=iThL&&i<iThL+9||i>=iThR&&i<iThR+9;if(keepLegs&&leg)continue;TG[i]+=(TS[i]-TG[i])*a}
   for(let i=0;i<3;i++)if(!keepLegs||i!==1)HT[i]+=(HS[i]-HT[i])*a}
  const rate=a>0?30:mode==='dash'?22:mode==='defeat'?6:12
  const kk=!st.posed?1:dt>0?1-Math.exp(-dt*rate):0
  st.posed=true
  for(let i=0;i<CU.length;i++)CU[i]+=(TG[i]-CU[i])*kk
  for(let i=0;i<3;i++)HC[i]+=(HT[i]-HC[i])*kk
  for(let i=0;i<R.bones.length;i++)R.bones[i].rotation.set(CU[i*3],CU[i*3+1],CU[i*3+2])
  R.j.hips.position.set(hipsRest.x+HC[0],hipsRest.y+HC[1],hipsRest.z+HC[2])
  // hem panels + pendant: follow the thighs, trail the motion, springy lag
  const thL=CU[iThL],thR=CU[iThR],trail=.28*st.run+.75*st.dash,fl=Math.sin(t*10.5)*.05*(st.run+st.dash)
  const pg=st.pa,pvv=st.pv
  const tgt0=Math.min(thL,thR,0)*.92-.04*st.run+fl*.5,tgt1=Math.max(thL,thR,0)*.7+trail+fl
  const tgt2=thL*.5+trail*.6+fl,tgt3=.06+Math.max(0,CU[iThL+2])*.9+.05*st.run
  const tgt4=thR*.5+trail*.6-fl,tgt5=-.06+Math.min(0,CU[iThR+2])*.9-.05*st.run
  const tgt6=.25*st.run+.7*st.dash+Math.sin(st.phase)*.25*st.run,tgt7=.1*Math.sin(t*1.3)+Math.cos(st.phase)*.12*st.run
  if(dt>0||!st.pinit){
   const tg=st.tg;tg[0]=tgt0;tg[1]=tgt1;tg[2]=tgt2;tg[3]=tgt3;tg[4]=tgt4;tg[5]=tgt5;tg[6]=tgt6;tg[7]=tgt7
   if(!st.pinit){for(let i=0;i<8;i++){pg[i]=tg[i];pvv[i]=0}st.pinit=true}
   else{const n=Math.max(1,Math.ceil(dt/.017)),h=dt/n
    for(let s=0;s<n;s++)for(let i=0;i<8;i++){const K2=i>=6?60:140,D=i>=6?6:15;pvv[i]+=((tg[i]-pg[i])*K2-pvv[i]*D)*h;pg[i]+=pvv[i]*h}}
  }
  xb.pF.rotation.set(pg[0],0,0);xb.pB.rotation.set(pg[1],0,0);xb.pL.rotation.set(pg[2],0,pg[3]);xb.pR.rotation.set(pg[4],0,pg[5])
  xb.pend.rotation.set(pg[6],0,pg[7])
  // matrices, then the sword: in the hand, sliding into the scabbard (victory) or planted point-down (defeat)
  root.updateWorldMatrix(true,false);R.root.updateMatrixWorld(true)
  const inv=r3h0T.m2.copy(R.root.matrixWorld).invert()
  sw.m.multiplyMatrices(inv,R.j.handR.matrixWorld).multiply(gripL);sw.m.decompose(sw.p,sw.q,sw.sc)
  const shK=mode==='victory'?r3h0SS(.6,1.15,st.mT):0,plK=mode==='defeat'?r3h0SS(.25,.8,st.mT):0
  if(shK>0){sw.m2.multiplyMatrices(inv,R.j.hips.matrixWorld).multiply(sheathL);sw.m2.decompose(sw.p2,sw.q2,sw.sc);sw.p.lerp(sw.p2,shK);sw.q.slerp(sw.q2,shK)}
  if(plK>0){sw.q2.copy(sw.down);sw.q.slerp(sw.q2,plK)}
  swd.position.copy(sw.p);swd.quaternion.copy(sw.q);swd.updateMatrixWorld(true)
  for(const Cn of R.cloths)Cn.update(dt,true)
  if(dt>0||!st.rinit){writeRibbons();st.rinit=true}
  // blade marks pulse on the cut
  if(glowMat){const g=.6+.15*Math.sin(t*3)+(a>0?.45*a:0)+(mode==='victory'&&st.mT<.5?.4:0);glowMat.emissiveIntensity=Math.min(1.2,g)}
 }
 function fx(flash,shimmer){
  S.u.flash.value=Math.max(0,Math.min(1,flash||0))*(dark?.45:.75)
  const sh=Math.max(0,Math.min(1,shimmer||0))
  S.u.rimS.value=(dark?1.1:hi?.55:.9)+sh*1.2
 }
 let gone=false
 function dispose(){
  if(gone)return;gone=true
  K.free(root,S,R)
 }
 const ud=root.userData
 ud.pose=pose;ud.poseSelf=pose
 ud.mode=hi&&!opts.game&&!dark?'showcase':'idle'
 ud.update=(dt,t)=>pose(t,ud.mode||'idle',dt)
 ud.fx=fx
 ud.fade=a=>S.fade(Math.max(0,Math.min(1,a==null?1:a)))
 ud.dispose=dispose
 ud.strike=dur=>{st.sd=Math.max(.15,Math.min(.6,dur||.3));st.sk=st.sd}
 ud.makeGhost=()=>K.makeGhost(root,{color:dark?'#ff5a4a':P.glow,opacity:.5})
 ud.syncGhost=gh=>K.syncGhost(gh)
 ud.hand=R.j.handR;ud.tip=tip;ud.rig=R;ud.lod=lod
 root.flash=f=>fx(f,0);root.fade=ud.fade;root.dispose=dispose
 pose(0,'idle',0)
 return root
}

// =====================================================================================================================
// WAVE 7 REDESIGN (EXPANSION-HEROES.md §4.0) — r3h0Build2(opts): Lin Yue as a traditional jianghu swordswoman, built
// from the wave-7 kit: sculpted calm head, finger hands, smooth skinned limbs, ankle-length hanfu robe (cross collar
// with an ivory inner edge), open long vest (bijia), charcoal sash + celadon cord belt knotted at the right hip,
// white-jade pendant, silver crown + high ponytail (strand ribbons), black lacquer scabbard, jian with celadon nephrite
// fittings. Matte natural dyes, neutral rim, ONE accent hue (celadon). Same userData contract as r3h0Build.
// 'run'/'lo': every skinned part merges into ONE vertex-coloured body mesh -> body, head, hair, sword, 2 ribbon meshes
// (+1 thin ink shell) = 7 draw calls. 'hi': one material per fabric/part.
const r3h0P2={skin:'#e2c09e',inner:'#d6ccb6',robe:'#aeb1a9',band:'#2c2b2e',vest:'#8d8f8a',cord:'#7fae96',
 jade:'#e6ecdf',pants:'#e2dccb',boot:'#1d1b1d',sole:'#e4ddcc',bracer:'#3a2e26',hair:'#15110f',hairSheen:'#4a4652',
 crown:'#b8b6b0',steel:'#c9ced0',neph:'#7fae96',grip:'#1b191c',scab:'#141214',chape:'#b8b6b0',lip:'#b8706a',
 iris:'#2b1d15',brow:'#1c1512',blush:'#d08f7e',breath:'#9fd6bd',flash:'#ff5a4a',ghost:'#81ffe1',eyeGlow:null,rim:'#fff1dc',ink:'#2a2420'}
const r3h0D2=Object.assign({},r3h0P2,{skin:'#cdb7a3',inner:'#4a4440',robe:'#1c1817',band:'#0b0a0a',vest:'#3a3533',
 cord:'#6e1a1c',jade:'#4a3c3a',pants:'#2a2624',boot:'#0e0c0c',sole:'#2a2624',bracer:'#1e1714',hair:'#0c0a0a',hairSheen:'#3a3236',
 crown:'#2a2624',steel:'#4a4446',neph:'#6e1a1c',grip:'#0c0a0a',scab:'#0a0909',chape:'#2a2624',lip:'#7a4a48',iris:'#5a1010',
 brow:'#0c0a0a',blush:'#8a5a54',breath:'#c0302a',flash:'#ffffff',ghost:'#ff5a4a',eyeGlow:'#ff3b30',rim:'#a8302a',ink:'#07080b'})
let r3h0Use2=true            // registration gate: false = keep the wave-6 model
function r3h0Paint(g,hex){ // vertex colour (linear) for the run/lo merge
 const n=g.attributes.position.count,a=new Float32Array(n*3),c=r3h0T.c.set(hex)
 for(let i=0;i<n;i++){a[i*3]=c.r;a[i*3+1]=c.g;a[i*3+2]=c.b}
 g.setAttribute('color',new THREE.BufferAttribute(a,3))
}
// open front of the long vest: drop the centre-column strip, snap the vertices inside the opening onto its edge
// (V at the neck, a narrow gap below) and ease the cloth outward over the sash band at y=sy.
function r3h0Carve(o,H,sy){
 const sh=o.shape,g=o.body.geometry,p=g.attributes.position,ix=g.index.array,n=p.count,ang=new Float32Array(n),q=[0,0,0]
 const open=y=>.17+.8*r3h0SS(sh.chest-.05*H,sh.neck-.01*H,y)
 for(let i=0;i<n;i++)ang[i]=Math.atan2(p.getX(i),p.getZ(i)-sh.zc(p.getY(i)))
 const out=[]
 for(let i=0;i<ix.length;i+=3){if(Math.abs(ang[ix[i]])<.02||Math.abs(ang[ix[i+1]])<.02||Math.abs(ang[ix[i+2]])<.02)continue;out.push(ix[i],ix[i+1],ix[i+2])}
 g.setIndex(out)
 for(let i=0;i<n;i++){const y=p.getY(i),a=ang[i],op=open(y)
  if(Math.abs(a)<op){o.surf(a<0?-op:op,y,q);p.setXYZ(i,q[0],q[1],q[2])}
  const b=.6*Math.exp(-((y-sy)*(y-sy))/(2*2.2*2.2))+.4*r3h0SS(sy+1,sy+5,y)
  if(b>.01){const dx=p.getX(i),dz=p.getZ(i)-sh.zc(y),L=Math.hypot(dx,dz)||1;p.setX(i,dx+dx/L*b);p.setZ(i,sh.zc(y)+dz+dz/L*b)}}
 p.needsUpdate=true;g.computeVertexNormals()
}
// slim body: ease the robe/vest in around the chest (the kit's robe shape bulges ~1.5 wider there than the line
// from shoulder to waist); positions are rest-space, normals left as built (the change is a few percent).
function r3h0Slim(m,sh,cy,H){
 const p=m.geometry.attributes.position,n=p.count,sg=.052*H,k2=2*sg*sg
 for(let i=0;i<n;i++){const y=p.getY(i),G=Math.exp(-(y-cy)*(y-cy)/k2);if(G<.005)continue
  const zc=sh.zc(y),dz=p.getZ(i)-zc;p.setX(i,p.getX(i)*(1-.08*G));if(dz>0)p.setZ(i,zc+dz*(1-.05*G))}
 p.needsUpdate=true;m.geometry.computeBoundingSphere()
}
function r3h0Build2(opts){
 opts=opts||{}
 const K=r3Art.kit
 if(!K||!K.headKit||!K.robe||!K.hand||!K.limb)throw new Error('r3h0: wave-7 kit missing')
 const lod=opts.lod==='hi'||opts.lod==='lo'?opts.lod:'run',hi=lod==='hi',lo=lod==='lo',dark=!!opts.dark
 const P=dark?r3h0D2:r3h0P2
 const S=K.set({lod,style:'wuxia'})
 const rimBase=dark?(hi?.55:.85):(hi?.2:.3)
 S.rim(P.rim,rimBase,dark?2.6:3.2)
 S.u.flashC.value.set(P.flash)
 const R=K.rig({height:70,heads:8,shoulders:.76,hips:.96,legs:1.02,arms:.97})
 const H=R.H
 const root=new THREE.Group();root.name='r3h0LinYue';root.add(R.root)
 const J={};for(const nm of K.joints)J[nm]=K.restPos(R,nm)
 const shadow=!!(typeof r3Gfx!=='undefined'&&r3Gfx.shadows&&r3Gfx.quality!=='low')
 const M=(preset,o)=>S.mat(preset,Object.assign({lod},o||{}))
 const robeM=M('matte',{color:P.robe,side:'double',repeat:4,dye:true}),vestM=M('matte',{color:P.vest,side:'double',repeat:4,dye:true})
 const bandM=M('matte',{color:P.band,side:'double',repeat:3}),innerM=M('linen',{color:P.inner,side:'double'})
 const cordM=M('matte',{color:P.cord,side:'double'}),pantsM=M('linen',{color:P.pants}),bootM=M('cloth',{color:P.boot})
 const soleM=M('linen',{color:P.sole}),bracerM=M('leather',{color:P.bracer,normal:.35,rough:.75}),skinM=M('skin',{color:P.skin})
 const scabM=M('lacquer',{color:P.scab,satin:true}),silverM=M('metal',{color:P.crown,finish:'polished',side:'double'})
 const jadeM=M('jade',{color:P.jade}),nephM=M('jade',{color:P.neph}),gripM=M('cloth',{color:P.grip})
 const hairM=M('hair',{color:P.hair,sheen:P.hairSheen})
 const parts=[]   // skinned parts [mesh, colour] -> merged on run/lo
 const keep=(m,col)=>{parts.push([m,col]);m.castShadow=shadow&&!lo;return m}
 const restM=name=>K.rest(R,()=>R.j[name].matrixWorld.clone())
 const rigid=(geo,bone,mat,col,mtx)=>{if(mtx)geo.applyMatrix4(mtx);return keep(R.skin(geo,mat,{bones:[bone],power:2}),col)}
 const V=new THREE.Vector3()

 // ---------- body: neck, legs (hi: under the robe), boots, arms in narrow archer sleeves, ivory cuffs, bracers, hands
 // wave 8: slim skinned neck on hi; on run/lo the head carries a rigid neck in its own skin material (the merged body is cloth-textured)
 if(hi||!K.neck)keep(K.neck?K.neck(R,{sex:'f',r:1.3,material:skinM,lod}):K.limb(R,{chain:['chest','neck','head'],r:[[0,2.5],[.42,1.85],[.7,1.72],[1,1.6]],sz:.92,post:1.2,material:skinM,bones:['chest','neck','head'],lod}),P.skin)   // wave 8: slim neck
 const handGrip={}
 for(const s of ['L','R']){
  if(hi)keep(K.limb(R,{chain:['thigh'+s,'shin'+s,'foot'+s],r:[[0,3.4],[.5,2.3],[1,1.65]],material:pantsM,lod}),P.pants)
  const kn=J['shin'+s],an=J['foot'+s],len=(kn.y-an.y)*.55
  const shf=new THREE.CylinderGeometry(2.15,1.85,len+.8,K.seg(10,lod),hi?4:1,true);shf.translate(an.x,an.y+len/2+.2,an.z+.1)
  keep(R.skin(shf,bootM,{bones:['shin'+s,'foot'+s],power:3}),P.boot)
  const ft=K.roundBox(3.2,Math.max(1.6,an.y+.4),6.8,1.1,hi?3:2);ft.translate(an.x,(an.y+.4)/2+.35,an.z+1.7);rigid(ft,'foot'+s,bootM,P.boot)
  const so=K.roundBox(3.35,.7,7.1,.3,1);so.translate(an.x,.35,an.z+1.7);rigid(so,'foot'+s,soleM,P.sole)
  keep(K.limb(R,{chain:['arm'+s,'fore'+s,'hand'+s],r:[[0,1.42],[.12,1.64],[.3,1.86],[.47,1.92],[.55,1.92],[.92,1.8],[1,1.72]],pre:.3,material:robeM,lod}),P.robe)
  keep(K.limb(R,{chain:['fore'+s,'hand'+s],r:[[0,.9],[.85,.9],[.9,1.66],[1,1.55]],post:.55,material:innerM,lod,caps:false}),P.inner)
  keep(K.limb(R,{chain:['fore'+s,'hand'+s],r:[[0,1.0],[.3,1.0],[.36,2.08],[.6,2.04],[.93,1.9],[1,1.0]],material:bracerM,lod}),P.bracer)
  const hg=K.hand({side:s,pose:s==='R'?'grip':'sword',gripR:.55,len:6.6,female:true,lod})
  const gp=hg.userData.grip.p
  if(s==='R'){hg.rotateX(Math.PI/2-r3h0Beta);handGrip.p=new THREE.Vector3(gp[0],gp[1],gp[2]).applyAxisAngle(new THREE.Vector3(1,0,0),Math.PI/2-r3h0Beta)}
  const hm=rigid(hg,'hand'+s,skinM,P.skin,restM('hand'+s));if(s==='L')handGrip.L=hm
 }
 // left palm for the victory salute (hi only; swapped with the sword-fingers hand)
 let palmL=null,fingL=handGrip.L
 if(hi){const pg=K.hand({side:'L',pose:'palm',len:6.6,female:true,lod});palmL=R.skin(pg.applyMatrix4(restM('handL')),skinM,{bones:['handL'],power:2});palmL.visible=false;palmL.castShadow=shadow}

 // ---------- garments: open long vest (built first), robe, sash, cord belt ----------
 const vest=K.robe(R,{material:vestM,layer:.75,hem:.15,folds:16,depth:.005,lap:0,shoulders:.8,chest:.97,waist:.86,flare:.98,lod})
 const sy=J.hips.y+.075*H
 r3h0Carve(vest,H,sy);r3h0Slim(vest.body,vest.shape,J.chest.y,H);keep(vest.body,P.vest)
 const robe=K.robe(R,{material:robeM,collar:bandM,inner:innerM,folds:16,depth:.005,shoulders:.8,chest:.95,waist:.84,flare:.94,collarW:.03,lod})
 for(const m of [robe.body,robe.collar,robe.inner])if(m)r3h0Slim(m,robe.shape,J.chest.y,H)
 keep(robe.body,P.robe);if(robe.collar)keep(robe.collar,P.band);if(robe.inner)keep(robe.inner,P.inner)
 const sh=robe.shape
 const sash=K.sash(R,{material:bandM,knot:false,tails:0,y:sy,w:.057,thick:.35,lod});keep(sash.band,P.band)
 const belt=K.sash(R,{material:cordM,knot:false,tails:0,y:sy-.4,w:.014,thick:1.0,lod});keep(belt.band,P.cord)
 const ka=-.95,kp=new THREE.Vector3(Math.sin(ka)*(sh.rx(sy)+1.5),sy-.4,sh.zc(sy)+Math.cos(ka)*(sh.rz(sy)+1.5))
 {const kl=[],sg=hi?10:6,c=new THREE.SphereGeometry(.72,sg,sg-2);c.scale(1,.9,.7);kl.push([c,new THREE.Matrix4().makeTranslation(kp.x,kp.y,kp.z)])
  for(const s of [1,-1]){const l=new THREE.TorusGeometry(.95,.26,5,sg);l.scale(1,.62,.5)
   kl.push([l,new THREE.Matrix4().makeRotationY(ka).premultiply(new THREE.Matrix4().makeTranslation(kp.x+Math.cos(ka)*s*1.15,kp.y+.25,kp.z-Math.sin(ka)*s*1.15))])}
  keep(R.skin(K.merge(kl,{dispose:true}),cordM,{bones:['hips','spine'],power:3}),P.cord)}

 // ---------- scabbard: black lacquer, silver fittings, worn on the left hip angled back ----------
 const scabMouth=new THREE.Vector3(sh.rx(sy)+.85+1.9,sy-1.2,sh.zc(sy)+1.6),scabD=new THREE.Vector3(.1,-.7,-.71).normalize()
 const scabZ=new THREE.Vector3(1,0,0).addScaledVector(scabD,-scabD.x).normalize(),scabX=new THREE.Vector3().crossVectors(scabD,scabZ).normalize()
 const scabB=new THREE.Matrix4().makeBasis(scabX,scabD,scabZ).setPosition(scabMouth)
 const bl=hi?31:33,bw=hi?1.5:1.9,bt=hi?.3:.42,b0=3.0,sL=bl+1.2,sg12=K.seg(12,lod),ss={sx:1,sz:.55}
 rigid(K.lathe([[1.05,.2],[1.08,6],[.98,sL*.6],[.86,sL-2.4]],sg12,ss),'hips',scabM,P.scab,scabB)
 for(const [y0,y1,r] of [[-.3,1.4,1.18],[6,6.9,1.15],[13,13.9,1.1]])rigid(K.lathe([[r-.1,y0],[r,y0+.1],[r,y1-.1],[r-.1,y1]],sg12,ss),'hips',silverM,P.chape,scabB)
 rigid(K.lathe([[.9,sL-2.6],[.92,sL-1.2],[.55,sL-.15],[0,sL]],sg12,ss),'hips',silverM,P.chape,scabB)
 // sheathed sword frame (sword space -> hips local): the guard sits at the scabbard mouth
 const sheathL=new THREE.Matrix4().makeBasis(scabX.clone().negate(),scabD,scabZ.clone().negate())
 sheathL.setPosition(V.copy(scabMouth).addScaledVector(scabD,-b0).sub(J.hips))

 // ---------- run/lo: merge every skinned part into one vertex-coloured body ----------
 let body=null
 if(!hi){
  const geos=[];for(const [m,col] of parts){r3h0Paint(m.geometry,col);geos.push(m.geometry)}
  body=new THREE.SkinnedMesh(K.merge(geos),M('matte',{color:'#ffffff',vc:true,side:'double'}))
  body.name='r3h0:body';R.root.add(body);body.bind(R.skeleton,parts[0][0].bindMatrix);body.frustumCulled=false;body.castShadow=shadow&&!lo
  for(const [m] of parts){R.root.remove(m);m.geometry.dispose()}
  parts.length=0;fingL=null
 }

 // ---------- head + hair (crown, pin, topknot) ----------
 // wave 8 reference face (W8/FACES.md): calm phoenix eyes, willow brows, soft makeup, painted round hairline + curtain fringe
 const HK=K.headKit({set:S,lod,sex:'f',age:.22,build:.3,w:6.75,jaw:.8,chin:.9,open:.62,tilt:.1,eyes:hi&&opts.eyes!=='mesh'?'paint':undefined,skin:P.skin,iris:P.iris,brow:P.brow,lip:P.lip,blush:P.blush,eyeGlow:P.eyeGlow||undefined,seed:11,
  eye:'phoenix',browStyle:'willow',expr:'calm',makeup:dark?'smoke':'soft',hair:P.hair,hairline:'round',fringe:'curtain',sideburns:.6,neck:!hi&&K.neck?{r:1.3,len:4.2}:undefined})
 const hgp=HK.group;hgp.position.set(0,-1.35,.3);R.j.head.add(hgp)
 HK.head.castShadow=shadow&&!lo
 const HP=HK.anchors.P,kt=new THREE.Vector3(0,HP.h*.93,-HP.d*.2)
 {const knM=new THREE.Matrix4().makeRotationX(-.75).premultiply(new THREE.Matrix4().makeTranslation(kt.x,kt.y,kt.z))
  const front=K.fringe?[K.fringe(HK.geo,{lod,seed:11})].concat(lo?[]:[K.sideLocks(HK.geo,{lod,len:2.6,w:.72,curl:.2})]):[]
  const list=[[K.fringe?K.merge([K.hairCap(HK.geo,{lod})].concat(front),{dispose:true}):K.hairCap(HK.geo,{line:'high',lod}),null,P.hair],[K.topknot({r:1.15,h:2.3}),knM,P.hair],[K.crown({r:1.3,h:1.35}),knM,P.crown],
   [K.hairpin({len:5.2,head:'plain'}),knM.clone().multiply(new THREE.Matrix4().makeTranslation(0,.85,.1)),P.crown]]
  const bead=new THREE.SphereGeometry(.34,8,6);bead.translate(-2.95,.85,.1);list.push([bead,knM,P.neph])
  if(hi){const mats=[hairM,hairM,silverM,silverM,nephM]
   list.forEach(([g,m],i)=>{if(m)g.applyMatrix4(m);const me=new THREE.Mesh(g,mats[i]);me.castShadow=shadow;hgp.add(me)})}
  else{for(const it of list){if(it[1])it[0].applyMatrix4(it[1]);r3h0Paint(it[0],it[2])}
   const me=new THREE.Mesh(K.merge(list.map(it=>it[0]),{dispose:true}),M('hair',{color:'#ffffff',vc:true,sheen:P.hairSheen}));me.name='r3h0:hair';hgp.add(me)}}

 // ---------- sword "Heron's Rest": +Y blade, origin = grip centre ----------
 const swd=new THREE.Group();swd.name='r3h0Sword';R.root.add(swd)
 {const sw=[]
  const rows=[[0,1],[.12,.97],[.6,.86],[.9,.7],[1-3.2/bl,.62],[1,0]],pos=[],uv=[]
  const sec=(t,k)=>{const y=b0+t*bl,w=bw*.5*k,h=bt*Math.max(.3,k);return [[w,y,0],[0,y,h],[-w,y,0],[0,y,-h]]}
  for(let f=0;f<4;f++)for(let i=0;i<rows.length-1;i++){
   const A=sec(rows[i][0],rows[i][1]),B=sec(rows[i+1][0],rows[i+1][1]),a=A[f],b=A[(f+1)%4],c=B[f],d=B[(f+1)%4]
   pos.push(...a,...c,...b,...b,...c,...d);uv.push(0,rows[i][0],0,rows[i+1][0],1,rows[i][0],1,rows[i][0],0,rows[i+1][0],1,rows[i+1][0])}
  const blade=new THREE.BufferGeometry();blade.setAttribute('position',new THREE.Float32BufferAttribute(pos,3));blade.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));blade.computeVertexNormals()
  sw.push([blade,'steel'])
  const gd=K.roundBox(3.3,.8,1.45,.34,2);gd.translate(0,b0-.45,0);sw.push([gd,'neph'])
  const gc=new THREE.CylinderGeometry(bw*.34,bw*.4,.5,K.seg(8,lod));gc.translate(0,b0+.2,0);sw.push([gc,'chape'])
  const gr=new THREE.CylinderGeometry(.55,.6,b0-.85+3.9,K.seg(10,lod),hi?14:2),gpp=gr.attributes.position
  if(hi)for(let i=0;i<gpp.count;i++){const x=gpp.getX(i),y=gpp.getY(i),z=gpp.getZ(i),w=Math.abs(Math.sin(Math.atan2(x,z)*2+y*1.9))>.6?1.07:1;gpp.setX(i,x*w);gpp.setZ(i,z*w)}
  gr.computeVertexNormals();gr.translate(0,(b0-.85-3.9)/2,0);sw.push([gr,'grip'])
  const pm=K.lathe([[0,-5.0],[.55,-4.92],[.92,-4.5],[.85,-4.0],[.62,-3.85]],K.seg(10,lod));sw.push([pm,'neph'])
  const sm={steel:M('metal',{color:P.steel,finish:'polished',emissive:P.breath,glow:0}),neph:nephM,chape:silverM,grip:gripM}
  const col={steel:P.steel,neph:P.neph,chape:P.chape,grip:P.grip}
  if(hi)for(const [g,k] of sw){const me=new THREE.Mesh(g,sm[k]);me.castShadow=shadow;swd.add(me)}
  else{for(const [g,k] of sw)r3h0Paint(g,col[k])
   const me=new THREE.Mesh(K.merge(sw.map(x=>x[0]),{dispose:true}),M('metal',{color:'#ffffff',vc:true,finish:'polished',emissive:P.breath,glow:0}));me.name='r3h0:sword';swd.add(me)}
 }
 const swordMat=swd.children[0].material
 const tip=new THREE.Object3D();tip.name='r3h0Tip';tip.position.set(0,b0+bl,0);swd.add(tip)
 const sb=Math.sin(r3h0Beta),cb=Math.cos(r3h0Beta)
 const gripL=new THREE.Matrix4().makeBasis(new THREE.Vector3(0,sb,cb),new THREE.Vector3(0,-cb,sb),new THREE.Vector3(1,0,0)).setPosition(handGrip.p||V.set(.8,-4,0))

 // ---------- pendant: white-jade ring + short celadon tassel on a cord at the left front hip ----------
 const chains={hair:[],cloth:[]}
 const addChain=(kind,C,w0,w1,col,ax)=>{chains[kind].push({C,w0,w1,col,ax:ax||[1,0,0],v0:0});return C}
 const hipLocal=v=>K.rest(R,()=>R.j.hips.worldToLocal(v.clone()))
 if(!lo){const pa=.62,py=sy-2.2,pw=new THREE.Vector3(Math.sin(pa)*(sh.rx(py)+1.3),py,sh.zc(py)+Math.cos(pa)*(sh.rz(py)+1.3)),pl=hipLocal(pw)
  const pend=new THREE.Group(),dg=K.jadeDisc(1.2,.45,.28,K.seg(16,lod))
  const ts=K.tassel(3.6,.32,hi?9:5);ts.translate(0,-2.3,0)
  if(hi){pend.add(new THREE.Mesh(dg,jadeM),new THREE.Mesh(ts,cordM))}
  else{r3h0Paint(dg,P.jade);r3h0Paint(ts,P.cord);pend.add(new THREE.Mesh(K.merge([dg,ts],{dispose:true}),M('matte',{color:'#ffffff',vc:true,side:'double'})))}
  const pd=K.pendant(R,{anchor:'hips',at:[pl.x,pl.y,pl.z],len:.06,cordW:.3,cordMat:false,obj:pend,rows:4})
  addChain('cloth',pd.cord,.32,.28,P.cord)}

 // ---------- dynamic ribbons: ponytail, temple locks, cord-belt ends, sword tassel ----------
 const headLocal=v=>V.copy(v).add(hgp.position)
 const pr=headLocal(kt.clone().add(new THREE.Vector3(0,.9,-1.2)))
 const ptN=hi?3:lo?1:2
 for(let i=0;i<ptN;i++){const ox=ptN===1?0:i===2?0:(i?.45:-.45),cross=i===2||(ptN===2&&i===1)
  addChain('hair',R.cloth({anchor:'head',rows:hi?8:lo?4:6,len:24-(i===1?2:0),pins:[[pr.x+ox,pr.y,pr.z]],dir:[0,-.25,-1],material:false,damp:.93,gravity:380}),
   ptN===1?3.2:2.6,.5,P.hair,cross?[0,0,1]:[1,0,0])}
 if(!lo&&!K.sideLocks)for(const s of [1,-1]){const q=HK.anchors.surf(s*1.2,.62,[0,0,0])   // wave 8: kit side locks replace these,v=headLocal(new THREE.Vector3(q[0]+s*.25,q[1],q[2]+.2))
  addChain('hair',R.cloth({anchor:'head',rows:hi?5:3,len:10,pins:[[v.x,v.y,v.z]],dir:[0,-1,.1],material:false,damp:.9}),.95,.25,P.hair,[0,0,1])}
 {const kl=hipLocal(kp)
  for(const s of [0,1])addChain('cloth',R.cloth({anchor:'hips',rows:hi?8:lo?3:5,len:s?16:19,pins:[[kl.x+(s?-.4:.4),kl.y-.6,kl.z+.3]],material:false,damp:.92}),.85,.6,P.cord)}
 if(!lo)addChain('cloth',R.cloth({anchor:swd,parent:R.root,rows:hi?5:3,len:6,pins:[[0,-5.0,0]],material:false,damp:.9}),.6,.25,P.cord)
 const ribbons=[]
 for(const kind of ['hair','cloth']){const L=chains[kind];if(!L.length)continue
  let nv=0;for(const ch of L){ch.v0=nv;nv+=(ch.C.rows+1)*2}
  const pos=new Float32Array(nv*3),nor=new Float32Array(nv*3),col=new Float32Array(nv*3),uv=new Float32Array(nv*2),idx=[],c=r3h0T.c
  for(const ch of L){const nr=ch.C.rows+1;c.set(ch.col)
   for(let r=0;r<nr;r++){for(let s=0;s<2;s++){const vi=ch.v0+r*2+s;col[vi*3]=c.r;col[vi*3+1]=c.g;col[vi*3+2]=c.b;uv[vi*2]=s;uv[vi*2+1]=1-r/(nr-1)}
    if(r<nr-1){const a=ch.v0+r*2;idx.push(a,a+2,a+1,a+1,a+2,a+3)}}}
  const geo=new THREE.BufferGeometry()
  geo.setAttribute('position',new THREE.BufferAttribute(pos,3).setUsage(THREE.DynamicDrawUsage))
  geo.setAttribute('normal',new THREE.BufferAttribute(nor,3).setUsage(THREE.DynamicDrawUsage))
  geo.setAttribute('color',new THREE.BufferAttribute(col,3));geo.setAttribute('uv',new THREE.BufferAttribute(uv,2));geo.setIndex(idx)
  const mat=kind==='hair'?M('hair',{color:'#ffffff',vc:true,side:'double',sheen:P.hairSheen}):M('matte',{color:'#ffffff',vc:true,side:'double'})
  const m=new THREE.Mesh(geo,mat);m.frustumCulled=false;m.castShadow=hi&&shadow;m.name='r3h0:ribbons:'+kind
  m.userData.noInk=true;m.userData.noGhost=true
  R.root.add(m);ribbons.push({geo,pos,nor,list:L})
 }
 const T=r3h0T
 function writeRibbons(){
  const inv=T.inv.copy(R.root.matrixWorld).invert()
  for(const rb of ribbons){const A=rb.pos,N=rb.nor
   for(const ch of rb.list){const C=ch.C,P0=C.pos,rows=C.rows
    T.s.set(ch.ax[0],ch.ax[1],ch.ax[2]).transformDirection(C.anchor.matrixWorld)
    for(let r=0;r<=rows;r++){
     const j=r<rows?r+1:r,k=r<rows?r:r-1
     T.d.set(P0[j*3]-P0[k*3],P0[j*3+1]-P0[k*3+1],P0[j*3+2]-P0[k*3+2]);if(T.d.lengthSq()<1e-10)T.d.set(0,-1,0);T.d.normalize()
     T.v.copy(T.s).addScaledVector(T.d,-T.s.dot(T.d));if(T.v.lengthSq()<1e-8)T.v.set(1,0,0);T.v.normalize()
     T.n.crossVectors(T.d,T.v).normalize()
     const w=(ch.w0+(ch.w1-ch.w0)*r/rows)*.5,px=P0[r*3],py=P0[r*3+1],pz=P0[r*3+2],o=(ch.v0+r*2)*3
     T.v2.set(px-T.v.x*w,py-T.v.y*w,pz-T.v.z*w).applyMatrix4(inv);A[o]=T.v2.x;A[o+1]=T.v2.y;A[o+2]=T.v2.z
     T.v2.set(px+T.v.x*w,py+T.v.y*w,pz+T.v.z*w).applyMatrix4(inv);A[o+3]=T.v2.x;A[o+4]=T.v2.y;A[o+5]=T.v2.z
     T.v3.copy(T.n).transformDirection(inv);N[o]=N[o+3]=T.v3.x;N[o+1]=N[o+4]=T.v3.y;N[o+2]=N[o+5]=T.v3.z
    }}
   rb.geo.attributes.position.needsUpdate=true;rb.geo.attributes.normal.needsUpdate=true}
 }

 // ---------- thin ink (run/lo, body only) ----------
 if(body)K.outline(body,S,P.ink,lo?.45:.3)

 // ---------- pose (wave-6 motion language, retuned: stillness first) ----------
 const NJ=R.bones.length,TG=new Float32Array(NJ*3),TS=new Float32Array(NJ*3),CU=new Float32Array(NJ*3)
 const HT=new Float32Array(3),HS=new Float32Array(3),HC=new Float32Array(3)
 const BI={};R.bones.forEach((b,i)=>{BI[b.name]=i})
 const iThL=BI.thighL*3,iThR=BI.thighR*3,legSet=new Set(['thighL','shinL','footL','thighR','shinR','footR'].map(n=>BI[n]))
 const st={mode:'',mT:0,phase:0,run:0,dash:0,sk:0,sd:.3,posed:false,rinit:false}
 const hipsRest=R.restPos[0]
 function setT(A,name,x,y,z){const i=BI[name]*3;A[i]=x;A[i+1]=y;A[i+2]=z}
 function base(A,H,mode,t,tau){
  A.fill(0);H[0]=H[1]=H[2]=0
  const br=Math.sin(t*1.57)   // 0.25 Hz breathing
  if(mode==='run'){
   const ph=st.phase,s=Math.sin(ph),c=Math.cos(ph)
   setT(A,'thighL',-.62*s-.12,0,.03);setT(A,'thighR',.62*s-.12,0,-.03)
   setT(A,'shinL',.2+1.05*Math.max(0,c),0,0);setT(A,'shinR',.2+1.05*Math.max(0,-c),0,0)
   setT(A,'footL',-.2*s,0,0);setT(A,'footR',.2*s,0,0)
   setT(A,'hips',0,.08*s,0);setT(A,'spine',.14,0,0);setT(A,'chest',.04,-.1*s,0);setT(A,'neck',-.06,.05*s,0);setT(A,'head',-.08,0,0)
   H[1]=-1.0+1.0*Math.abs(s)
   // sword reversed along the forearm, trailing; free hand forward in sword-fingers
   setT(A,'armR',.5+.06*s,0,-.3);setT(A,'foreR',-.22,-2.75,0);setT(A,'handR',.1,0,0)
   setT(A,'armL',-.45-.2*s,0,.22);setT(A,'foreL',-.6,0,0);setT(A,'handL',.15,0,0)
  }else if(mode==='dash'){ // low gliding lunge: blade leads, ponytail and sash stream
   setT(A,'spine',.6,0,0);setT(A,'chest',.18,0,0);setT(A,'neck',-.38,0,0);setT(A,'head',-.38,0,0)
   setT(A,'thighR',-1.05,0,-.04);setT(A,'shinR',.75,0,0);setT(A,'footR',.15,0,0)
   setT(A,'thighL',.95,0,.05);setT(A,'shinL',.18,0,0);setT(A,'footL',.55,0,0)
   H[1]=-5.2;H[2]=2.4
   setT(A,'armR',-2.45,0,-.06);setT(A,'foreR',-.05,0,0);setT(A,'handR',r3h0Beta-.05,0,0)
   setT(A,'armL',1.0,0,.32);setT(A,'foreL',-.15,0,0);setT(A,'handL',.2,0,0)
  }else if(mode==='victory'){
   setT(A,'spine',-.03,0,0);setT(A,'chest',-.04+.012*br,0,0);setT(A,'neck',-.04,0,0)
   setT(A,'thighL',.05,0,.04);setT(A,'thighR',-.04,0,-.04);setT(A,'shinL',.05,0,0);setT(A,'shinR',.05,0,0)
   H[1]=.1*br
   if(tau<.42){const k=tau/.42 // flick the blade clean
    setT(A,'armR',-.2,0,-.6-.35*Math.sin(k*Math.PI));setT(A,'foreR',-.15,0,0);setT(A,'handR',.55+.4*Math.sin(k*Math.PI*2),0,0)
    setT(A,'head',0,-.1,0)}
   else if(tau<1.3){ // sheathe in one motion: hand to the left hip, head turned away
    setT(A,'armR',-.5,-.2,.48);setT(A,'foreR',-1.2,0,0);setT(A,'handR',.25,0,.2)
    setT(A,'armL',-.12,0,.14);setT(A,'foreL',-.7,0,0);setT(A,'head',-.04,-.28,0)}
   else{ // martial salute: right fist into the left palm before the chest, a slight bow
    const bow=.08*r3h0SS(1.3,1.8,tau)*(1-r3h0SS(2.6,3.2,tau))
    setT(A,'spine',.02+bow,0,0);setT(A,'head',.06+bow,0,0)
    setT(A,'armR',-.62,0,.5);setT(A,'foreR',-1.66,.72,0);setT(A,'handR',.05,0,0)
    setT(A,'armL',-.64,0,-.5);setT(A,'foreL',-1.6,-.72,0);setT(A,'handL',0,0,0)}
  }else if(mode==='defeat'){ // controlled fall to one knee, sword planted, head bowed
   setT(A,'thighL',-1.42,0,.1);setT(A,'shinL',1.45,0,0);setT(A,'footL',-.05,0,0)
   setT(A,'thighR',-.12,0,-.08);setT(A,'shinR',1.78,0,0);setT(A,'footR',.6,0,0)
   H[1]=-16.6;H[2]=-.8
   setT(A,'spine',.16+.02*br,0,0);setT(A,'chest',.1,0,0);setT(A,'neck',.3,0,0);setT(A,'head',.42,0,0)
   setT(A,'armR',-.62,0,-.1);setT(A,'foreR',-.5,0,0);setT(A,'handR',0,0,0)
   setT(A,'armL',-.62,0,.18);setT(A,'foreL',-.62,0,0);setT(A,'handL',.2,0,0)
  }else{ // idle: upright, weight on the back foot, point lowered, left hand at the scabbard mouth
   setT(A,'spine',.015,0,0);setT(A,'chest',-.02+.018*br,0,0);setT(A,'neck',-.02,0,0);setT(A,'head',.02-.01*br,.04*Math.sin(t*.31),0)
   setT(A,'hips',0,.05+.02*Math.sin(t*.4),-.02)
   setT(A,'thighL',.12,0,.05);setT(A,'shinL',.08,0,0);setT(A,'footL',-.1,0,0)
   setT(A,'thighR',-.12,0,-.06);setT(A,'shinR',.1,0,0);setT(A,'footR',.03,0,0)
   H[0]=.4;H[1]=-.3+.1*br
   setT(A,'armR',.1,0,-.2-.01*br);setT(A,'foreR',-.18,0,0);setT(A,'handR',.31,0,0)
   setT(A,'armL',.04,0,.2+.01*br);setT(A,'foreL',-1.2,0,0);setT(A,'handL',.12,0,0)
  }
 }
 // one exact cut: short wind-up, fast flick, a held beat with the blade extended, recover (k 0..1)
 function cut(A,H,k){
  A.fill(0);H[0]=H[1]=H[2]=0
  const wind=r3h0SS(0,.2,k),cutK=r3h0SS(.2,.36,k),psi=-.15-.45*wind+1.65*cutK
  setT(A,'thighR',-.38,0,-.06);setT(A,'shinR',.32,0,0);setT(A,'thighL',.22,0,.06);setT(A,'shinL',.14,0,0)
  setT(A,'spine',.06,0,0);setT(A,'chest',0,-.1+psi*.16,0);setT(A,'head',-.04,-psi*.12,0)
  setT(A,'armR',-.12,psi,-1.38);setT(A,'foreR',-.06,0,0);setT(A,'handR',r3h0Beta-.1,0,.25*(1-cutK)*wind)
  setT(A,'armL',.42,0,.5);setT(A,'foreL',-.5,0,0);setT(A,'handL',.15,0,0)
  H[1]=-1.4;H[2]=1.2*cutK
 }
 const sw={m:new THREE.Matrix4(),m2:new THREE.Matrix4(),p:new THREE.Vector3(),p2:new THREE.Vector3(),q:new THREE.Quaternion(),q2:new THREE.Quaternion(),
  sc:new THREE.Vector3(),down:new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1,0,0),Math.PI)}
 function pose(t,mode,dt){
  dt=Math.max(0,Math.min(.1,+dt||0));if(!(t>=0||t<0))t=0
  mode=mode||'idle'
  if(mode==='showcase'){const ph=t%8.5;mode='idle';if(ph>6.9&&ph<7.6&&st.sk<=0){st.sd=.6;st.sk=.6}}
  if(mode!==st.mode){st.mode=mode;st.mT=0}else st.mT+=dt
  const runOn=mode==='run'||mode==='dash'
  st.run+=((runOn?1:0)-st.run)*(1-Math.exp(-8*dt));st.dash+=((mode==='dash'?1:0)-st.dash)*(1-Math.exp(-(mode==='dash'?20:6)*dt))
  st.phase+=dt*Math.PI*2*2.6*(mode==='run'?1:0)
  if(st.sk>0)st.sk=Math.max(0,st.sk-dt)
  base(TG,HT,mode,t,st.mT)
  let a=0,k=0
  if(mode==='attack'){k=(st.mT%.62)/.62;a=1}
  else if(st.sk>0&&mode!=='dash'&&mode!=='victory'&&mode!=='defeat'){k=1-st.sk/st.sd;a=k<.1?k/.1:k>.75?(1-k)/.25:1}
  if(a>0){cut(TS,HS,k);const keepLegs=mode==='run'
   for(let i=0;i<TG.length;i++){if(keepLegs&&legSet.has((i/3)|0))continue;TG[i]+=(TS[i]-TG[i])*a}
   for(let i=0;i<3;i++)if(!keepLegs||i!==1)HT[i]+=(HS[i]-HT[i])*a}
  const rate=a>0?30:mode==='dash'?22:mode==='defeat'?6:10
  const kk=!st.posed?1:dt>0?1-Math.exp(-dt*rate):0
  st.posed=true
  for(let i=0;i<CU.length;i++)CU[i]+=(TG[i]-CU[i])*kk
  for(let i=0;i<3;i++)HC[i]+=(HT[i]-HC[i])*kk
  for(let i=0;i<NJ;i++)R.bones[i].rotation.set(CU[i*3],CU[i*3+1],CU[i*3+2])
  R.j.hips.position.set(hipsRest.x+HC[0],hipsRest.y+HC[1],hipsRest.z+HC[2])
  if(palmL){const salute=mode==='victory'&&st.mT>1.3;palmL.visible=salute;fingL.visible=!salute}
  // the sword: in the hand, sliding into the scabbard (victory) or planted point-down (defeat)
  root.updateWorldMatrix(true,false);R.root.updateMatrixWorld(true)
  const inv=T.m2.copy(R.root.matrixWorld).invert()
  sw.m.multiplyMatrices(inv,R.j.handR.matrixWorld).multiply(gripL);sw.m.decompose(sw.p,sw.q,sw.sc)
  const shK=mode==='victory'?r3h0SS(.6,1.15,st.mT):0,plK=mode==='defeat'?r3h0SS(.25,.8,st.mT):0
  if(shK>0){sw.m2.multiplyMatrices(inv,R.j.hips.matrixWorld).multiply(sheathL);sw.m2.decompose(sw.p2,sw.q2,sw.sc);sw.p.lerp(sw.p2,shK);sw.q.slerp(sw.q2,shK)}
  if(plK>0){sw.q2.copy(sw.down);sw.q.slerp(sw.q2,plK)}
  swd.position.copy(sw.p);swd.quaternion.copy(sw.q);swd.updateMatrixWorld(true)
  R.update(dt)
  if(dt>0||!st.rinit){writeRibbons();st.rinit=true}
  // a faint celadon breath along the blade only while the art fires
  if(swordMat&&swordMat.emissiveIntensity!==undefined)swordMat.emissiveIntensity=a>0?.15*a:0
 }
 function fx(flash,shimmer){
  S.u.flash.value=Math.max(0,Math.min(1,flash||0))*(dark?.45:.75)
  S.u.rimS.value=rimBase+Math.max(0,Math.min(1,shimmer||0))*1.0
 }
 let gone=false
 function dispose(){if(gone)return;gone=true;if(palmL&&!palmL.parent)palmL.geometry.dispose();K.free(root,S,R)}
 const ud=root.userData
 ud.pose=pose;ud.poseSelf=pose
 ud.mode=hi&&!opts.game&&!dark?'showcase':'idle'
 ud.update=(dt,t)=>pose(t,ud.mode||'idle',dt)
 ud.fx=fx
 ud.fade=a=>S.fade(Math.max(0,Math.min(1,a==null?1:a)))
 ud.dispose=dispose
 ud.strike=dur=>{st.sd=Math.max(.15,Math.min(.6,dur||.3));st.sk=st.sd}
 ud.makeGhost=()=>K.makeGhost(root,{color:P.ghost,opacity:.5})
 ud.syncGhost=gh=>K.syncGhost(gh)
 ud.hand=R.j.handR;ud.tip=tip;ud.rig=R;ud.lod=lod;ud.v=2
 root.flash=f=>fx(f,0);root.fade=ud.fade;root.dispose=dispose
 pose(0,'idle',0)
 return root
}

// Registration gate: the wave-7 build (r3h0Build2) replaces the wave-6 model once r3h0Use2 is true and it builds.
if(typeof r3Art==='object'&&r3Art&&window.THREE)r3Art.heroes[0]=r3h0Use2?r3h0Build2:r3h0Build

