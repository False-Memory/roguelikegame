// r3held.js: everything arts.js artDrawHeld() draws, natively in 3D. Prefix r3m.
// Sword Spirit / Myriad flying swords, meteor hammers on chains (hammer, Iron Tempest), orbiting blade rings
// (Storm of Knives awakened, Iron Tempest) with its wind arcs, the Vermilion Bird and the shadow clones
// (Shadow Clone, Eclipse). World (x,y) -> three (x,h,y); an angle a points along (cos a,0,sin a) = rotation.y -a.
// Solid parts are pooled InstancedMeshes; every trail, tassel, scarf and wind arc goes into one additive
// ribbon batch that is refilled each frame (no allocation after init).
const r3mG={}
const r3mTau=Math.PI*2
const r3mTrN=14,r3mTrStep=1/45
const r3mRibCap=9000
const r3mSS=1.25,r3mKS=1.9,r3mCS=1.12,r3mBS=1.45
let r3mD=null,r3mTmp=null,r3mWhite=null,r3mC=null
let r3mRib=null,r3mRibPos=null,r3mRibCol=null,r3mRibUv=null,r3mRibN=0
let r3mTh=1
let r3mBird=null,r3mTr=null,r3mFrameNo=0
// strip builder scratch (one ribbon at a time)
const r3mSMax=72
const r3mSX=new Float32Array(r3mSMax),r3mSH=new Float32Array(r3mSMax),r3mSZ=new Float32Array(r3mSMax)
const r3mSW=new Float32Array(r3mSMax),r3mSK=new Float32Array(r3mSMax)
let r3mSN=0

function r3mCol(v){return v instanceof THREE.Color?v:new THREE.Color(v)}
// Merges transformed geometries into one flat-shaded, vertex-coloured geometry.
// part: {geo, color, shade, lit} - shade (a second colour) is used on faces whose normal leans to +z (blade ridge);
// lit bakes a fixed soft light into the colours (for unlit materials that must keep their hue on every stage).
function r3mMerge(parts){
 const gs=parts.map(q=>q.geo.index?q.geo.toNonIndexed():q.geo)
 let n=0;for(const g of gs)n+=g.attributes.position.count
 const pos=new Float32Array(n*3),col=new Float32Array(n*3);let o=0
 gs.forEach((g,i)=>{
  const a=g.attributes.position,c1=r3mCol(parts[i].color||'#ffffff'),c2=parts[i].shade?r3mCol(parts[i].shade):null
  for(let k=0;k<a.count;k+=3){
   let cc=c1,li=1
   const ux=a.getX(k+1)-a.getX(k),uy=a.getY(k+1)-a.getY(k),uz=a.getZ(k+1)-a.getZ(k)
   const vx=a.getX(k+2)-a.getX(k),vy=a.getY(k+2)-a.getY(k),vz=a.getZ(k+2)-a.getZ(k)
   const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx
   if(c2&&nz>0)cc=c2
   if(parts[i].lit){
    const nl=Math.hypot(nx,ny,nz)||1
    li=.5+.5*Math.max(0,(nx*.25+ny*.85+nz*.45)/nl)
   }
   for(let j=0;j<3;j++){
    const q=(o+k+j)*3
    pos[q]=a.getX(k+j);pos[q+1]=a.getY(k+j);pos[q+2]=a.getZ(k+j)
    col[q]=cc.r*li;col[q+1]=cc.g*li;col[q+2]=cc.b*li
   }
  }
  o+=a.count
 })
 const geo=new THREE.BufferGeometry()
 geo.setAttribute('position',new THREE.BufferAttribute(pos,3))
 geo.setAttribute('color',new THREE.BufferAttribute(col,3))
 geo.computeVertexNormals()
 for(const g of gs)g.dispose()
 for(const q of parts)q.geo.dispose()
 return geo
}
function r3mMk(name,geo,mat,cap,order){
 const m=new THREE.InstancedMesh(geo,mat,cap)
 m.frustumCulled=false;m.count=0;m.renderOrder=order||0
 m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
 m.setColorAt(0,r3mWhite);m.instanceColor.setUsage(THREE.DynamicDrawUsage)
 m.visible=false;m.castShadow=false;m.receiveShadow=false
 r3Root.add(m)
 r3mG[name]={mesh:m,n:0,cap}
 return m
}
// A diamond-section blade along +x: body from x0 to x1, point at xt; half width w (z), half thickness th (y).
function r3mBladeParts(x0,x1,xt,w,th,light,dark){
 const b=new THREE.CylinderGeometry(1,1,x1-x0,4,1);b.rotateZ(-Math.PI/2);b.scale(1,th,w);b.translate((x0+x1)/2,0,0)
 const t=new THREE.ConeGeometry(1,xt-x1,4,1);t.rotateZ(-Math.PI/2);t.scale(1,th,w);t.translate((x1+xt)/2,0,0)
 return [{geo:b,color:light,shade:dark},{geo:t,color:light,shade:dark}]
}
// Full flying sword (blade, guard, grip, pommel). e inflates every part (for the ink hull).
function r3mSwordGeo(len,pal,e){
 const x0=-len*.35,parts=r3mBladeParts(x0-e,len-8,len+e*1.6,4+e,1.7+e,pal.edge,pal.mid)
 const gd=new THREE.BoxGeometry(4+e*2,3.6+e*2,19+e*2);gd.translate(x0-1,0,0)
 const gp=new THREE.CylinderGeometry(2.1+e,2.1+e,12+e,6,1);gp.rotateZ(Math.PI/2);gp.translate(x0-9,0,0)
 const pm=new THREE.IcosahedronGeometry(3.1+e,0);pm.translate(x0-16,0,0)
 parts.push({geo:gd,color:pal.guard},{geo:gp,color:pal.grip},{geo:pm,color:pal.guard})
 return r3mMerge(parts)
}
// Orbiting throwing blade: short leaf blade with a small ring grip.
function r3mKnifeGeo(e){
 const parts=r3mBladeParts(-6-e,6,15+e*1.6,3.6+e,1.3+e,'#ffffff','#b9bfd0')
 const gp=new THREE.BoxGeometry(8+e,2+e*2,2.6+e*2);gp.translate(-10,0,0)
 const rg=new THREE.TorusGeometry(2.6+e*.5,.9+e*.6,4,6);rg.rotateX(Math.PI/2);rg.translate(-15.5,0,0)
 parts.push({geo:gp,color:'#6a6f7c'},{geo:rg,color:'#9aa1b0'})
 return r3mMerge(parts)
}
function r3mSpikeGeo(e){
 const parts=[]
 for(let i=0;i<8;i++){
  const c=new THREE.ConeGeometry(.3+e,.62+e,5,1);c.translate(0,.9+.31,0)
  if(i<6){c.rotateZ(-Math.PI/2);c.rotateY(i*r3mTau/6)}else if(i===7)c.rotateZ(Math.PI)
  parts.push({geo:c,color:'#ffffff'})
 }
 return r3mMerge(parts)
}
// Hooded shadow figure facing +x, feet at y=0, about 62 tall.
function r3mCloneGeo(){
 const skirt=new THREE.CylinderGeometry(7,18,30,7,1);skirt.translate(0,15,0);skirt.scale(1,1,.9)
 const t1=new THREE.ConeGeometry(8,30,4,1);t1.rotateZ(1.05);t1.rotateY(.35);t1.translate(-15,11,-5)
 const t2=new THREE.ConeGeometry(7,26,4,1);t2.rotateZ(1.0);t2.rotateY(-.4);t2.translate(-13,10,6)
 const torso=new THREE.CylinderGeometry(8.5,7,17,6,1);torso.translate(1,37,0)
 const sh=new THREE.BoxGeometry(10,5.5,27);sh.translate(1,44,0)
 const head=new THREE.IcosahedronGeometry(7.6,1);head.translate(3,53,0)
 const hood=new THREE.ConeGeometry(7.8,16,5,1);hood.rotateZ(1.2);hood.translate(-4.5,57.5,0)
 const a1=new THREE.BoxGeometry(19,4.6,4.6);a1.rotateZ(-.3);a1.rotateY(-.75);a1.translate(8,40,18)
 const a2=new THREE.BoxGeometry(17,4.6,4.6);a2.rotateZ(.25);a2.rotateY(.95);a2.translate(-4,40,-18)
 return r3mMerge([skirt,t1,t2,torso,sh,head,hood,a1,a2].map(geo=>({geo,color:'#ffffff',lit:true})))
}
function r3mDaggerGeo(){
 const d1=r3mBladeParts(0,13,22,3,1.2,'#ffffff','#b8b2cc')
 for(const q of d1){q.geo.rotateZ(.1);q.geo.rotateY(-.45);q.geo.translate(15,37,24)}
 const d2=r3mBladeParts(0,12,20,2.8,1.2,'#ffffff','#b8b2cc')
 for(const q of d2){q.geo.rotateZ(-.15);q.geo.rotateY(Math.PI-.55);q.geo.translate(-10,41,-25)}
 return r3mMerge(d1.concat(d2))
}
function r3mRibTex(){
 const cv=document.createElement('canvas');cv.width=4;cv.height=32
 const g=cv.getContext('2d'),gr=g.createLinearGradient(0,0,0,32)
 gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.3,'rgba(255,255,255,.7)');gr.addColorStop(.5,'rgba(255,255,255,1)')
 gr.addColorStop(.7,'rgba(255,255,255,.7)');gr.addColorStop(1,'rgba(255,255,255,0)')
 g.fillStyle=gr;g.fillRect(0,0,4,32)
 return new THREE.CanvasTexture(cv)
}
function r3mMkTrail(){return {x:new Float32Array(r3mTrN),z:new Float32Array(r3mTrN),h:new Float32Array(r3mTrN),n:0,acc:0,stamp:-9}}
function r3mBuildBird(){
 const basic=(col,o)=>new THREE.MeshBasicMaterial(Object.assign({color:new THREE.Color(col),toneMapped:false,fog:false,side:THREE.DoubleSide,forceSinglePass:true},o||{}))
 const g=new THREE.Group()
 const body=new THREE.OctahedronGeometry(1,0);body.scale(16,6.5,7.5)
 const neck=new THREE.ConeGeometry(5,16,5,1);neck.rotateZ(-Math.PI/2+.35);neck.translate(15,3,0)
 const hd=new THREE.IcosahedronGeometry(5,0);hd.translate(22,7,0)
 const beak=new THREE.ConeGeometry(2.4,9,4,1);beak.rotateZ(-Math.PI/2);beak.translate(29,6.5,0)
 const crest=new THREE.ConeGeometry(2.4,14,4,1);crest.rotateZ(1.15);crest.translate(15,12,0)
 const tailS=new THREE.Shape();tailS.moveTo(-10,0);tailS.lineTo(-44,-11);tailS.lineTo(-30,-2);tailS.lineTo(-50,0);tailS.lineTo(-30,2);tailS.lineTo(-44,11);tailS.closePath()
 const tail=new THREE.ShapeGeometry(tailS);tail.rotateX(Math.PI/2)
 const bm=new THREE.Mesh(r3mMerge([{geo:body,color:'#ffd36b',shade:'#ffb347'},{geo:neck,color:'#ffd36b'},{geo:hd,color:'#fff1c0'},{geo:beak,color:'#fffbe8'},{geo:crest,color:'#ff6a3d'},{geo:tail,color:'#ff4a22'}]),
  new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false,fog:false,side:THREE.DoubleSide}))
 g.add(bm)
 const wings=[]
 for(const s of [1,-1]){
  const sh=new THREE.Shape();sh.moveTo(9,0);sh.quadraticCurveTo(6,s*30,-20,s*50);sh.lineTo(-16,s*36);sh.lineTo(-24,s*30);sh.lineTo(-15,s*20);sh.lineTo(-20,s*12);sh.lineTo(-10,0);sh.closePath()
  const sh2=new THREE.Shape();sh2.moveTo(7,0);sh2.quadraticCurveTo(4,s*20,-9,s*30);sh2.quadraticCurveTo(-6,s*10,-6,0);sh2.closePath()
  const w1=new THREE.ShapeGeometry(sh,8);w1.rotateX(Math.PI/2)
  const w2=new THREE.ShapeGeometry(sh2,8);w2.rotateX(Math.PI/2);w2.translate(0,.8,0)
  const wm=new THREE.Mesh(r3mMerge([{geo:w1,color:'#ff6a3d'},{geo:w2,color:'#ffb347'}]),bm.material)
  wm.position.y=2
  g.add(wm);wings.push(wm)
 }
 g.traverse(o=>{o.frustumCulled=false})
 g.visible=false
 r3Root.add(g)
 r3mBird={g,wings}
}
function r3mBuild(){
 r3mD=new THREE.Object3D();r3mD.rotation.order='YZX'
 r3mTmp=new THREE.Color();r3mWhite=new THREE.Color(1,1,1)
 const C=r3mC={}
 const cols={ink:'#101c21',jadeGlow:'#9fe7ff',goldGlow:'#ffd98a',jadeTassel:'#81ffe1',goldTassel:'#ff6a3d',
  chain:'#7d828b',iron:'#3c3f45',ironSp:'#cfd6de',fiery:'#7a3a1a',fierySp:'#ffe2a0',temp:'#5d6878',
  fire1:'#ff7a2a',fire2:'#ffb347',steelTr:'#9fb0c4',tempBlade:'#e3e9f2',tempGlow:'#9fb0c4',knBlade:'#ecdfff',knGlow:'#c7a6ff',
  wind:'#c9d3e0',birdGlow:'#ffb347',birdTr:'#ff6a3d',birdHot:'#ffe9a0',
  clInk:'#2a1d4a',clInkD:'#120a22',clScarf:'#b9a2ff',clScarfD:'#9a6bff',clGlow:'#9d7bff',clGlowD:'#5a32a8',clEye:'#e6dbff',clEyeD:'#ffd36b',
  clSteel:'#d8d2e6',shadow:'#07191c',goldRing:'#ffd98a'}
 for(const k in cols)C[k]=new THREE.Color(cols[k])
 const basic=o=>new THREE.MeshBasicMaterial(Object.assign({toneMapped:false},o))
 const toon=o=>new THREE.MeshToonMaterial(Object.assign({gradientMap:r3Ramp()},o))
 const inkM=basic({color:C.ink,side:THREE.BackSide,toneMapped:true})
 // flying swords
 const jade={edge:'#f3fdff',mid:'#aee9f7',guard:'#4f9ab0',grip:'#2c5a66'},gold={edge:'#fffbe8',mid:'#ffe2a0',guard:'#e0b04a',grip:'#8a5a1a'}
 r3mMk('swordInkJ',r3mSwordGeo(24,jade,1.3),inkM,6)
 r3mMk('swordInkG',r3mSwordGeo(30,gold,1.3),inkM,6)
 r3mMk('swordJ',r3mSwordGeo(24,jade,0),basic({vertexColors:true}),6,1)
 r3mMk('swordG',r3mSwordGeo(30,gold,0),basic({vertexColors:true}),6,1)
 // blade rings
 r3mMk('knifeInk',r3mKnifeGeo(1),inkM,12)
 r3mMk('knife',r3mKnifeGeo(0),basic({vertexColors:true}),12,1)
 // hammers
 const ball=new THREE.IcosahedronGeometry(.9,1)
 const hull=r3mMerge([{geo:new THREE.IcosahedronGeometry(.9+.09,1)},{geo:r3mSpikeGeo(.07)}])
 r3mMk('hamInk',hull,inkM,6)
 r3mMk('hamBall',r3mMerge([{geo:ball}]),toon({}),6,1)
 r3mMk('hamSpike',r3mSpikeGeo(0),toon({}),6,1)
 const lk=new THREE.TorusGeometry(3.3,1.15,4,6);lk.scale(1.35,1,1)
 r3mMk('link',r3mMerge([{geo:lk}]),toon({}),140,1)
 // shadow clones: dark translucent body, violet rim hull, pale daggers, faint afterimage
 const cg=r3mCloneGeo()
 r3mMk('clone',cg,basic({vertexColors:true,transparent:true,opacity:.92,toneMapped:true}),6,2)
 r3mMk('cloneRim',cg,basic({side:THREE.BackSide,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}),6,3)
 r3mMk('cloneGhost',cg,basic({vertexColors:true,transparent:true,opacity:.26,depthWrite:false}),6,2)
 r3mMk('cloneDag',r3mDaggerGeo(),basic({vertexColors:true}),6,2)
 // shared soft bits
 const sg=new THREE.CircleGeometry(1,14);sg.rotateX(-Math.PI/2)
 r3mMk('shadow',sg,basic({color:C.shadow,transparent:true,opacity:.34,depthWrite:false,fog:false,toneMapped:true}),40,2)
 r3mMk('glow',new THREE.PlaneGeometry(1,1),basic({map:r3Glow('#ffffff',1).map,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false}),96,6)
 // ribbon batch
 r3mRibPos=new Float32Array(r3mRibCap*3);r3mRibCol=new Float32Array(r3mRibCap*3);r3mRibUv=new Float32Array(r3mRibCap*2)
 const rg=new THREE.BufferGeometry()
 for(const [nm,arr,sz] of [['position',r3mRibPos,3],['color',r3mRibCol,3],['uv',r3mRibUv,2]]){
  const at=new THREE.BufferAttribute(arr,sz);at.setUsage(THREE.DynamicDrawUsage);rg.setAttribute(nm,at)
 }
 rg.setDrawRange(0,0)
 r3mRib=new THREE.Mesh(rg,basic({map:r3mRibTex(),vertexColors:true,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  side:THREE.DoubleSide,fog:false,forceSinglePass:true}))
 r3mRib.frustumCulled=false;r3mRib.renderOrder=6;r3mRib.visible=false
 r3Root.add(r3mRib)
 r3mBuildBird()
 r3mTr={spirit:[],myriad:[],hammer:[],tempest:[],bird:[r3mMkTrail()]}
 for(let i=0;i<4;i++){r3mTr.spirit.push(r3mMkTrail());r3mTr.myriad.push(r3mMkTrail());r3mTr.hammer.push(r3mMkTrail());r3mTr.tempest.push(r3mMkTrail())}
}

// ---------- instance + ribbon plumbing ----------
function r3mPut(g,col,k){
 if(g.n>=g.cap)return
 r3mD.updateMatrix()
 g.mesh.setMatrixAt(g.n,r3mD.matrix)
 if(col){
  if(k!==undefined&&k!==1){r3mTmp.copy(col).multiplyScalar(k);col=r3mTmp}
  g.mesh.setColorAt(g.n,col)
 }
 g.n++
}
// position (x,h,z), heading a (world angle), roll about its own length, pitch (tip up), uniform scale.
function r3mAt(g,x,h,z,a,roll,pitch,s,col,k){
 r3mD.rotation.set(roll,-a,pitch);r3mD.position.set(x,h,z);r3mD.scale.set(s,s*r3mTh,s*r3mTh)
 r3mPut(g,col,k)
}
function r3mGlowAt(x,h,z,size,col,k){
 r3mD.quaternion.copy(r3Camera.quaternion)
 r3mD.position.set(x,h,z);r3mD.scale.set(size,size,1)
 r3mPut(r3mG.glow,col,k)
}
function r3mShadow(x,z,a,sx,sz){
 r3mD.rotation.set(0,-a,0);r3mD.position.set(x,1.1,z);r3mD.scale.set(sx,1,sz)
 r3mPut(r3mG.shadow,null)
}
function r3mUp(a,n){a.updateRange.offset=0;a.updateRange.count=n*a.itemSize;a.needsUpdate=true}
function r3mFlush(){
 for(const k in r3mG){
  const g=r3mG[k],m=g.mesh
  m.count=g.n;m.visible=g.n>0
  if(g.n){r3mUp(m.instanceMatrix,g.n);r3mUp(m.instanceColor,g.n)}
  g.n=0
 }
 if(r3mRib){
  const geo=r3mRib.geometry
  geo.setDrawRange(0,r3mRibN);r3mRib.visible=r3mRibN>0
  if(r3mRibN){r3mUp(geo.attributes.position,r3mRibN);r3mUp(geo.attributes.color,r3mRibN);r3mUp(geo.attributes.uv,r3mRibN)}
  r3mRibN=0
 }
}
// Strip builder: r3mS0(), then r3mSP(x,h,z,width,brightness) per point, then r3mS1(colour).
// The ribbon lies flat (its width is horizontal, across the path), so it reads from the tilted camera.
function r3mS0(){r3mSN=0}
function r3mSP(x,h,z,w,k){
 if(r3mSN>=r3mSMax)return
 const i=r3mSN++
 r3mSX[i]=x;r3mSH[i]=h;r3mSZ[i]=z;r3mSW[i]=w*.5;r3mSK[i]=k
}
function r3mS1(col){
 const n=r3mSN
 if(n<2||r3mRibN+(n-1)*6>r3mRibCap)return
 const P=r3mRibPos,Cc=r3mRibCol,U=r3mRibUv,cr=col.r,cg=col.g,cb=col.b
 let plx=0,plz=0,prx=0,prz=0,lx=0,lz=0
 for(let i=0;i<n;i++){
  const a=i>0?i-1:0,b=i<n-1?i+1:n-1
  let tx=r3mSX[b]-r3mSX[a],tz=r3mSZ[b]-r3mSZ[a]
  const d=Math.hypot(tx,tz)
  if(d>1e-4){lx=-tz/d;lz=tx/d}
  const w=r3mSW[i],x0=r3mSX[i]+lx*w,z0=r3mSZ[i]+lz*w,x1=r3mSX[i]-lx*w,z1=r3mSZ[i]-lz*w
  if(i>0){
   const j=i-1,h0=r3mSH[j],h1=r3mSH[i],k0=r3mSK[j],k1=r3mSK[i],u0=j/(n-1),u1=i/(n-1)
   let q=r3mRibN*3,u=r3mRibN*2
   // tri 1: prevL, prevR, curL   tri 2: prevR, curR, curL
   P[q]=plx;P[q+1]=h0;P[q+2]=plz;Cc[q]=cr*k0;Cc[q+1]=cg*k0;Cc[q+2]=cb*k0;U[u]=u0;U[u+1]=0;q+=3;u+=2
   P[q]=prx;P[q+1]=h0;P[q+2]=prz;Cc[q]=cr*k0;Cc[q+1]=cg*k0;Cc[q+2]=cb*k0;U[u]=u0;U[u+1]=1;q+=3;u+=2
   P[q]=x0;P[q+1]=h1;P[q+2]=z0;Cc[q]=cr*k1;Cc[q+1]=cg*k1;Cc[q+2]=cb*k1;U[u]=u1;U[u+1]=0;q+=3;u+=2
   P[q]=prx;P[q+1]=h0;P[q+2]=prz;Cc[q]=cr*k0;Cc[q+1]=cg*k0;Cc[q+2]=cb*k0;U[u]=u0;U[u+1]=1;q+=3;u+=2
   P[q]=x1;P[q+1]=h1;P[q+2]=z1;Cc[q]=cr*k1;Cc[q+1]=cg*k1;Cc[q+2]=cb*k1;U[u]=u1;U[u+1]=1;q+=3;u+=2
   P[q]=x0;P[q+1]=h1;P[q+2]=z0;Cc[q]=cr*k1;Cc[q+1]=cg*k1;Cc[q+2]=cb*k1;U[u]=u1;U[u+1]=0
   r3mRibN+=6
  }
  plx=x0;plz=z0;prx=x1;prz=z1
 }
}
// Arc of a circle around (cx,cz) from a0 to a1; width and brightness run w0->w1, k0->k1 (bell-shaped when bell).
function r3mArc(cx,cz,h,r,a0,a1,w0,w1,k0,k1,col,segs,bell){
 r3mS0()
 for(let i=0;i<=segs;i++){
  const f=i/segs,a=a0+(a1-a0)*f,m=bell?Math.sin(Math.PI*f):1
  r3mSP(cx+Math.cos(a)*r,h,cz+Math.sin(a)*r,(w0+(w1-w0)*f)*(bell?.4+.6*m:1),(k0+(k1-k0)*f)*m)
 }
 r3mS1(col)
}
// Records where a moving thing was (sampled at a fixed rate while the game runs).
function r3mTrPush(tr,x,z,h,dt){
 if(tr.stamp!==r3mFrameNo-1)tr.n=0
 tr.stamp=r3mFrameNo
 if(tr.n&&Math.hypot(x-tr.x[0],z-tr.z[0])>240)tr.n=0
 if(!tr.n){tr.x[0]=x;tr.z[0]=z;tr.h[0]=h;tr.n=1;tr.acc=0;return}
 if(dt<=0)return
 tr.acc+=dt
 if(tr.acc<r3mTrStep)return
 tr.acc=Math.min(tr.acc-r3mTrStep,r3mTrStep)
 const n=Math.min(tr.n,r3mTrN-1)
 tr.x.copyWithin(1,0,n);tr.z.copyWithin(1,0,n);tr.h.copyWithin(1,0,n)
 tr.x[0]=x;tr.z[0]=z;tr.h[0]=h;tr.n=n+1
}
// Tapering ribbon from the live position back through the recorded path.
function r3mTrDraw(tr,x,z,h,w,k,col,pow){
 if(tr.n<2)return
 r3mS0()
 r3mSP(x,h,z,w,k)
 const n=tr.n
 for(let i=0;i<n;i++){
  const f=(i+1)/n,g=1-f
  r3mSP(tr.x[i],tr.h[i],tr.z[i],w*(.25+.75*g),k*Math.pow(g,pow||1.4))
 }
 r3mS1(col)
}

// ---------- the weapons ----------
function r3mSwords(blades,gold,trs,dt,t){
 const C=r3mC,G=r3mG,body=gold?G.swordG:G.swordJ,ink=gold?G.swordInkG:G.swordInkJ,glow=gold?C.goldGlow:C.jadeGlow
 const len=gold?30:24,S=r3mSS,low=r3Gfx.quality==='low'
 for(let i=0;i<blades.length&&i<trs.length;i++){
  const b=blades[i],lunge=b.mode?1:0,ca=Math.cos(b.a),sa=Math.sin(b.a)
  const h=lunge?31:37+3*Math.sin(t*3.1+i*2.1)
  const roll=lunge?t*26+i:.5+.14*Math.sin(t*2.3+i*1.7),pitch=lunge?0:-.1
  r3mAt(ink,b.x,h,b.y,b.a,roll,pitch,S,null)
  r3mAt(body,b.x,h,b.y,b.a,roll,pitch,S,r3mWhite)
  r3mShadow(b.x,b.y,b.a,len*S*.75,5.5)
  r3mGlowAt(b.x+ca*6,h+3,b.y+sa*6,len*S*(lunge?3.4:2.6),glow,lunge?.5:.34)
  const tr=trs[i]
  r3mTrPush(tr,b.x,b.y,h,dt)
  r3mTrDraw(tr,b.x,b.y,h-1,lunge?11:8,lunge?.6:.42,glow,lunge?1.5:1.7)
  if(!low)r3mTrDraw(tr,b.x,b.y,h-.5,lunge?3.4:2.4,lunge?.5:.28,r3mWhite,2.4)
  // silk tassel streaming from the pommel
  const bx=b.x-ca*(len*.35+18)*S,bz=b.y-sa*(len*.35+18)*S
  r3mS0()
  for(let j=0;j<5;j++){
   const off=Math.sin(t*9+j*1.25+i)*j*1.9
   r3mSP(bx-ca*j*7-sa*off,h-j*1.5,bz-sa*j*7+ca*off,4.6-j*.7,.9-j*.14)
  }
  r3mS1(gold?C.goldTassel:C.jadeTassel)
 }
 if(gold)r3mArc(p.x,p.y,2,72*p.area,0,r3mTau,2.6,2.6,.2,.2,C.goldRing,56,false)
}
function r3mHammers(heads,fiery,ballCol,spikeCol,trs,dt,t){
 const C=r3mC,G=r3mG,low=r3Gfx.quality==='low'
 // the chains start in the hero model's right hand (r3hHand from r3heroes, refreshed this frame), else at chest height
 let sx=p.x,sz=p.y,sh=34
 if(typeof r3hHand!=='undefined'&&r3hHand.ok&&r3hHand.tick>=r3hTick-1){sx+=r3hHand.x;sz+=r3hHand.z;sh=Math.max(8,Math.min(90,r3hHand.h))}
 for(let i=0;i<heads.length&&i<trs.length;i++){
  const hd=heads[i],R=hd.r,hy=Math.max(30,R+8)
  // chain from the hero's hand to the head, sagging a little
  const dx=hd.x-sx,dz=hd.y-sz,d=Math.hypot(dx,dz),ang=Math.atan2(dz,dx)
  const n=Math.min(30,Math.floor(d/8.4)),slope=Math.atan2(hy-sh,d||1)
  for(let j=0;j<n;j++){
   const f=(j+.6)/(n+.4)
   r3mAt(G.link,sx+dx*f,sh+(hy-sh)*f-Math.sin(Math.PI*f)*6,sz+dz*f,ang,j%2?Math.PI/2:0,slope,1,C.chain)
  }
  const spin=-hd.a*2.2
  r3mD.rotation.set(.35,spin,.2);r3mD.position.set(hd.x,hy,hd.y);r3mD.scale.set(R,R,R)
  r3mPut(G.hamInk,null);r3mPut(G.hamBall,ballCol);r3mPut(G.hamSpike,spikeCol)
  r3mShadow(hd.x,hd.y,0,R*.95,R*.95)
  const tr=trs[i]
  r3mTrPush(tr,hd.x,hd.y,hy,dt)
  if(fiery){
   r3mTrDraw(tr,hd.x,hd.y,hy,R*1.5,.42,C.fire1,1.7)
   if(!low)r3mTrDraw(tr,hd.x,hd.y,hy+1,R*.5,.3,C.fierySp,2.6)
   r3mGlowAt(hd.x,hy+4,hd.y,R*4.2,C.fire2,.36+.06*Math.sin(t*31+i))
   for(let k=2;k<tr.n&&k<9;k+=3)r3mGlowAt(tr.x[k],tr.h[k]+3+k,tr.z[k],R*(2.4-k*.2),C.fire1,.26-k*.025)
  }else r3mTrDraw(tr,hd.x,hd.y,hy,R*1.3,.22,C.steelTr,1.5)
 }
}
function r3mBladeRing(spin,n,r,col,glow,t){
 const G=r3mG,sg=Math.sign(spin||1)
 for(let j=0;j<n;j++){
  const a=spin+j*r3mTau/n,x=p.x+Math.cos(a)*r,z=p.y+Math.sin(a)*r,h=34+4*Math.sin(t*4+j*1.7)
  const head=a+Math.PI/2*sg
  r3mAt(G.knifeInk,x,h,z,head,.75*sg,0,r3mKS,null)
  r3mAt(G.knife,x,h,z,head,.75*sg,0,r3mKS,col)
  r3mShadow(x,z,head,16,4.5)
  r3mGlowAt(x,h+2,z,46,glow,.32)
  r3mArc(p.x,p.y,h-1,r,a,a-sg*.95,8,1,.62,0,glow,7,false)
 }
}
function r3mBirdDraw(b,dt,t){
 const C=r3mC,S=r3mBS,h=54+5*Math.sin(t*2.6),flap=Math.sin(t*14),g=r3mBird.g
 g.visible=true
 g.position.set(b.x,h,b.y)
 g.rotation.order='YZX'
 g.rotation.set(-.16,-b.a,.05*flap)
 g.scale.set(S,S,S)
 r3mBird.wings[0].rotation.x=-.2-flap*.6
 r3mBird.wings[1].rotation.x=.2+flap*.6
 const ca=Math.cos(b.a),sa=Math.sin(b.a),tr=r3mTr.bird[0]
 r3mShadow(b.x,b.y,b.a,30,22)
 r3mGlowAt(b.x,h+4,b.y,110,C.birdGlow,.4)
 const tx=b.x-ca*26*S,tz=b.y-sa*26*S
 r3mTrPush(tr,tx,tz,h,dt)
 r3mTrDraw(tr,tx,tz,h-1,22,.5,C.birdTr,1.6)
 // three long tail plumes
 for(let j=-1;j<=1;j++){
  r3mS0()
  for(let k=0;k<7;k++){
   const off=j*(3+k*3.2)+Math.sin(t*9-k*.8+j)*k*1.3,back=k*11
   r3mSP(tx-ca*back-sa*off,h-k*1.2+Math.sin(t*6-k)*1.5,tz-sa*back+ca*off,7-k*.7,.95-k*.12)
  }
  r3mS1(j?C.birdTr:C.birdHot)
 }
 for(let k=1;k<tr.n&&k<11;k+=2)r3mGlowAt(tr.x[k],tr.h[k]+Math.sin(t*10-k)*4,tr.z[k],40-k*2.6,C.birdTr,.3-k*.025)
}
function r3mClones(list,dark,t){
 const C=r3mC,G=r3mG,S=r3mCS
 const ink=dark?C.clInkD:C.clInk,scarf=dark?C.clScarfD:C.clScarf,glow=dark?C.clGlowD:C.clGlow
 const fa=(p.dx||p.dy)?Math.atan2(p.dy,p.dx):0,ca=Math.cos(fa),sa=Math.sin(fa),mv=p.moving?1:0
 for(let i=0;i<list.length;i++){
  const cl=list[i],fl=cl.flash>0?1:0,bob=1.6*Math.sin(t*2.2+i*2.4),lean=mv?-.24:-.1
  r3mD.rotation.set(0,-fa,lean);r3mD.position.set(cl.x,bob+2,cl.y);r3mD.scale.set(S,S,S)
  r3mPut(G.clone,ink,dark?2.6:2.4)
  r3mPut(G.cloneDag,C.clSteel,fl?1.5:1)
  r3mD.scale.set(S*1.075,S*1.035,S*1.075)
  r3mPut(G.cloneRim,glow,fl?1.6:(dark?1.1:.8))
  if(mv){
   r3mD.scale.set(S,S,S);r3mD.position.set(cl.x-p.dx*20,bob+2,cl.y-p.dy*20)
   r3mPut(G.cloneGhost,glow,.6)
  }
  r3mShadow(cl.x,cl.y,0,19,15)
  r3mGlowAt(cl.x,30,cl.y,fl?180:120,glow,fl?.5:.16)
  r3mGlowAt(cl.x+ca*10*S,(54+bob)*S,cl.y+sa*10*S,15,dark?C.clEyeD:C.clEye,1)
  // scarf trailing from the neck
  const nx=cl.x-ca*4,nz=cl.y-sa*4,nh=(48+bob)*S
  r3mS0()
  for(let j=0;j<6;j++){
   const off=Math.sin(t*8+j*1.1+i*2)*j*(mv?1.4:2.1)
   r3mSP(nx-ca*j*8-sa*off,nh+Math.sin(t*5+j)*1.5+(mv?j*.8:-j*2.2),nz-sa*j*8+ca*off,8-j*.9,1-j*.12)
  }
  r3mS1(scarf)
 }
}

function r3mFrame(dt,t){
 if(!r3mD)return
 r3mFrameNo++
 r3mTh=r3Camera&&r3Camera.aspect<.8?1.4:1 // portrait phone: thicker blades read better
 r3mBird.g.visible=false
 const ar=typeof artRun!=='undefined'?artRun:null
 if(!ar||!ar.ws||typeof p==='undefined'||!p||!p.weapons||!p.fused){r3mFlush();return}
 const ws=ar.ws,aw=p.awake||{},C=r3mC,area=p.area||1
 let w
 if(p.weapons.spirit&&(w=ws.spirit)&&w.blades)r3mSwords(w.blades,!!aw.spirit,r3mTr.spirit,dt,t)
 if(p.fused.myriad&&(w=ws.myriad)&&w.spirit&&w.spirit.blades)r3mSwords(w.spirit.blades,true,r3mTr.myriad,dt,t)
 if(p.weapons.hammer&&(w=ws.hammer)&&w.heads){
  if(aw.hammer)r3mHammers(w.heads,true,C.fiery,C.fierySp,r3mTr.hammer,dt,t)
  else r3mHammers(w.heads,false,C.iron,C.ironSp,r3mTr.hammer,dt,t)
 }
 if(p.fused.tempest&&(w=ws.tempest)){
  if(w.heads)r3mHammers(w.heads,false,C.temp,C.ironSp,r3mTr.tempest,dt,t)
  r3mBladeRing(w.spin2||0,6,80*area,C.tempBlade,C.tempGlow,t)
  const gt=typeof time==='number'?time:t
  for(let i=0;i<3;i++){
   const a=gt*5+i*2.1
   r3mArc(p.x,p.y,18+i*13,105*area,a,a+1.2,7,7,.5,.5,C.wind,8,true)
  }
 }
 if(p.weapons.knives&&aw.knives&&(w=ws.knives))r3mBladeRing(w.spin||0,4,88*area,C.knBlade,C.knGlow,t)
 if(p.fused.vermilion&&(w=ws.vermilion)&&w.bird)r3mBirdDraw(w.bird,dt,t)
 if(p.weapons.shade&&(w=ws.shade)&&w.clones)r3mClones(w.clones,!!aw.shade,t)
 if(p.fused.eclipse&&(w=ws.eclipse)&&w.clones)r3mClones(w.clones,true,t)
 r3mFlush()
}
function r3mBegin(){
 if(!r3mD)return
 const cast=!!(r3Gfx.shadows&&r3Gfx.quality!=='low')
 for(const k of ['swordJ','swordG','knife','hamBall','hamSpike','clone'])r3mG[k].mesh.castShadow=cast
 for(const k in r3mTr)for(const tr of r3mTr[k])tr.n=0
 r3mRibN=0;r3mFlush()
 r3mBird.g.visible=false
}
if(window.THREE&&typeof r3Layer==='function'){
 r3Layer({name:'held',order:55,init:r3mBuild,begin:r3mBegin,frame:r3mFrame,
  end(){if(!r3mD)return;r3mRibN=0;r3mFlush();r3mBird.g.visible=false}})
 r3Native.held=true
}
