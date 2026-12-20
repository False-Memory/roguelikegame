// r3held.js: everything arts.js artDrawHeld() draws, natively in 3D. Prefix r3m.
// Sword Spirit / Myriad flying swords, meteor hammers on chains (hammer, Iron Tempest), orbiting blade rings
// (Storm of Knives awakened, Iron Tempest) with its wind arcs, the Vermilion Bird and the shadow clones
// (Shadow Clone, Eclipse). World (x,y) -> three (x,h,y); an angle a points along (cos a,0,sin a) = rotation.y -a.
// Solid parts are pooled InstancedMeshes; every trail, tassel, scarf and wind arc goes into one additive
// ribbon batch. One indexed, alpha-blended batch paints the awakened weapons’ silk, fire and wind.
const r3mG={}
const r3mTau=Math.PI*2
const r3mTrN=14,r3mTrStep=1/45
const r3mRibCap=9600
const r3mSS=1.25,r3mKS=1.9,r3mCS=1.12,r3mBS=1.45
let r3mD=null,r3mTmp=null,r3mWhite=null,r3mC=null
let r3mRib=null,r3mRibPos=null,r3mRibCol=null,r3mRibUv=null,r3mRibN=0
let r3mTh=1
let r3mBird=null,r3mTr=null,r3mFrameNo=0
const r3mWepState={requested:false,mats:{}}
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
 if(pal.jewel){
  // A flared gold guard and a lozenge of jade set into the fuller.
  for(let j=-1;j<=1;j+=2){
   const wing=new THREE.ConeGeometry(3.4+e,14+e,4)
   wing.rotateX(j*Math.PI*.5);wing.rotateY(j*.57);wing.translate(x0+1,0,j*8)
   const inlay=new THREE.OctahedronGeometry(1);inlay.scale(11,1.24,1.33);inlay.translate(2,j*1.36,0)
   parts.push({geo:wing,color:'#ffd557',shade:'#bd6924'},{geo:inlay,color:'#d79025'})
  }
  const jewel=new THREE.OctahedronGeometry(4.2+e);jewel.translate(x0,0,0)
  parts.push({geo:jewel,color:pal.jewel,shade:'#00666c'})
 }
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
// A pair of high swept temple blades, a brass brow and feather-shaped
// shoulder guards make a recognisable silhouette when viewed from above.
function r3mShadeArmour(){
 const parts=[]
 const belt=new THREE.CylinderGeometry(8.7,10,3,8);belt.translate(0,30,0)
 const collar=new THREE.CylinderGeometry(8.5,10,4,8);collar.translate(1,47,0)
 const crown=new THREE.TorusGeometry(7.45,1.1,4,10)
 crown.rotateX(Math.PI*.5);crown.rotateZ(.29);crown.translate(3,54,0)
 const stone=new THREE.OctahedronGeometry(2.6);stone.scale(1,1.6,1);stone.translate(9,57,0)
 parts.push({geo:belt,color:'#9055cf',shade:'#682f83'},{geo:collar,color:'#a83c82',shade:'#802768'},
  {geo:crown,color:'#ffcf73'},{geo:stone,color:'#ff807b',shade:'#ffc672'})
 for(let j=-1;j<=1;j+=2){
  const horn=new THREE.ConeGeometry(2.8,15,4)
  horn.rotateX(j*.37);horn.rotateZ(.89);horn.translate(0,59,j*8.5)
  const plate=new THREE.OctahedronGeometry(1)
  plate.scale(9,3.8,5.4);plate.rotateZ(-.28);plate.translate(0,45,j*11.6)
  const eye=new THREE.OctahedronGeometry(1)
  eye.scale(1.4,1,3.5);eye.rotateX(-j*.23);eye.rotateY(-j*.5);eye.translate(9.2,53,j*3.8)
  parts.push({geo:horn,color:'#f5c771',shade:'#ad5a37'},{geo:plate,color:'#694b95',shade:'#433265'},
   {geo:eye,color:'#fff5ec'})
 }
 return r3mMerge(parts)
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
// Fresnel qi-aura shell shader for textured weapon GLBs: hugs silhouette edges
// and spikes in additive HDR space so r3post bloom wraps each weapon cleanly
// without washing out carved jade, gold, iron or magma surface detail.
function r3mAuraMat(pow,rim,base,inflate){
 return new THREE.ShaderMaterial({
  uniforms:{uPow:{value:pow},uRim:{value:rim},uBase:{value:base},uInf:{value:inflate}},
  vertexShader:`uniform float uInf;
varying vec3 vN;
varying vec3 vV;
varying vec3 vCol;
void main(){
 vec3 p=position+normal*uInf;
 mat4 im=mat4(1.0);
 #ifdef USE_INSTANCING
  im=instanceMatrix;
 #endif
 vec4 mv=modelViewMatrix*im*vec4(p,1.0);
 vN=normalize(mat3(modelViewMatrix)*mat3(im)*normal);
 vV=normalize(-mv.xyz);
 vCol=vec3(1.0);
 #ifdef USE_INSTANCING_COLOR
  vCol=instanceColor;
 #endif
 gl_Position=projectionMatrix*mv;
}`,
  fragmentShader:`uniform float uPow;
uniform float uRim;
uniform float uBase;
varying vec3 vN;
varying vec3 vV;
varying vec3 vCol;
void main(){
 float ndv=clamp(abs(dot(normalize(vN),normalize(vV))),0.0,1.0);
 float rim=pow(1.0-ndv,uPow);
 gl_FragColor=vec4(vCol*(uBase+rim*uRim),1.0);
}`,
  transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,
  toneMapped:false,fog:false,side:THREE.FrontSide
 })
}
function r3mWepLoad(){
 if(r3mWepState.requested||location.protocol==='file:'||!window.THREE?.GLTFLoader||
   new URLSearchParams(location.search).get('weaponModels')==='classic')return
 r3mWepState.requested=true
 const loader=new THREE.GLTFLoader()
 const env=(typeof r3rEnvFor==='function'&&typeof r3Renderer!=='undefined'&&r3Renderer)?r3rEnvFor(r3Renderer):null
 const specs=[
  {key:'glbSwordJ',file:'flying-sword-jade.glb?v=1',em:'#6ceeff',emK:.62,metalMax:.72,envK:1.3,pow:2.2,rim:.95,base:.03,inf:.004},
  {key:'glbSwordG',file:'flying-sword-sovereign.glb?v=1',em:'#ffd870',emK:.68,metalMax:.78,envK:1.35,pow:2.1,rim:1.05,base:.03,inf:.004},
  {key:'glbHamI',file:'meteor-hammer-iron.glb?v=1',em:'#4a6c94',emK:.16,metalMax:.82,envK:1.4,pow:2.35,rim:.95,base:.025,inf:.015},
  {key:'glbHamS',file:'meteor-hammer-star.glb?v=1',em:'#ff9836',emK:2.1,metalMax:.82,envK:1.25,pow:2.0,rim:1.25,base:.07,inf:.016}
 ]
 for(const sp of specs){
  loader.load('assets/weapons/'+sp.file,gltf=>{
   if(!r3mD||!r3Root)return
   let src=null
   gltf.scene.traverse(n=>{if(!src&&n.isMesh)src=n})
   if(!src||!src.geometry)return
   const geo=src.geometry
   const orig=Array.isArray(src.material)?src.material[0]:src.material
   const mat=orig?orig.clone():new THREE.MeshStandardMaterial({color:'#ffffff'})
   if(env){mat.envMap=env;mat.envMapIntensity=sp.envK}
   if(typeof mat.metalness==='number')mat.metalness=Math.min(mat.metalness,sp.metalMax)
   if(mat.emissive){
    mat.emissive.set(sp.em)
    mat.emissiveIntensity=sp.emK
   }
   mat.needsUpdate=true
   const cast=!!(r3Gfx.shadows&&r3Gfx.quality!=='low')
   const body=r3mMk(sp.key,geo,mat,6,1)
   body.castShadow=cast
   r3mMk(sp.key+'Aura',geo,r3mAuraMat(sp.pow,sp.rim,sp.base,sp.inf),6,3)
   r3mWepState.mats[sp.key]=mat
  },undefined,err=>console.warn('Weapon GLB fallback to procedural:',sp.file,err))
 }
}
function r3mBuild(){
 r3mD=new THREE.Object3D();r3mD.rotation.order='YZX'
 r3mTmp=new THREE.Color();r3mWhite=new THREE.Color(1,1,1)
 const C=r3mC={}
 const cols={ink:'#101c21',jadeGlow:'#9fe7ff',goldGlow:'#ffd98a',jadeTassel:'#81ffe1',
  chain:'#9098a6',chainHot:'#ffae52',iron:'#3c3f45',ironSp:'#cfd6de',fiery:'#4a1716',fierySp:'#ffe2a0',temp:'#5d6878',
  tempTint:'#d4e6fa',ironAura:'#9ec4ee',tempAura:'#b2e0ff',fireAura:'#ff8428',
  fire1:'#ff7a2a',fire2:'#ffb347',steelTr:'#9fb0c4',tempBlade:'#e3e9f2',tempGlow:'#9fb0c4',knBlade:'#ecdfff',knGlow:'#c7a6ff',
  wind:'#c9d3e0',birdGlow:'#ffb347',birdTr:'#ff6a3d',birdHot:'#ffe9a0',
  clInk:'#2a1d4a',clInkD:'#120a22',clScarf:'#b9a2ff',clScarfD:'#9a6bff',clGlow:'#9d7bff',clGlowD:'#5a32a8',clEye:'#e6dbff',clEyeD:'#ffd36b',
  scarlet:'#ba201b',ice:'#afffff',jade:'#138ea7',orchid:'#ff65e9',clSteel:'#d8d2e6',shadow:'#07191c',goldRing:'#ffd98a'}
 for(const k in cols)C[k]=new THREE.Color(cols[k])
 const basic=o=>new THREE.MeshBasicMaterial(Object.assign({toneMapped:false},o))
 const toon=o=>new THREE.MeshToonMaterial(Object.assign({gradientMap:r3Ramp()},o))
 const env=(typeof r3rEnvFor==='function'&&typeof r3Renderer!=='undefined'&&r3Renderer)?r3rEnvFor(r3Renderer):null
 const inkM=basic({color:C.ink,side:THREE.BackSide,toneMapped:true})
 // flying swords
 const jade={edge:'#f3fdff',mid:'#aee9f7',guard:'#4f9ab0',grip:'#2c5a66'},gold={edge:'#fffbe8',mid:'#ffcd5b',guard:'#e0b04a',grip:'#064e53',jewel:'#61ffd5'}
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
 // Paired gilded equators and concentric raised disks on either face.
 const hot=[]
 for(let j=-1;j<=1;j+=2){
  const ring=new THREE.TorusGeometry(.825,.07,5,16)
  ring.rotateX(Math.PI*.5);ring.translate(0,j*.34,0)
  const boss=new THREE.TorusGeometry(.5,.078,4,12)
  boss.rotateX(Math.PI*.5);boss.translate(0,j*.735,0)
  hot.push({geo:ring,color:'#ff8b22'},{geo:boss,color:'#ffe281'})
 }
 r3mMk('hot',r3mMerge(hot),basic({vertexColors:true}),2,1)
 const lk=new THREE.TorusGeometry(3.4,1.15,8,16);lk.scale(1.42,1,.85)
 const lkMat=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.36,metalness:.82,envMap:env,envMapIntensity:1.35,emissive:new THREE.Color('#345880'),emissiveIntensity:.28})
 const lkHotMat=new THREE.MeshStandardMaterial({color:'#ffffff',roughness:.4,metalness:.72,envMap:env,envMapIntensity:1.2,emissive:new THREE.Color('#ff6a18'),emissiveIntensity:1.05})
 r3mMk('link',lk,lkMat,150,1)
 r3mMk('linkHot',lk,lkHotMat,150,1)
 r3mWepLoad()
 // shadow clones: dark translucent body, violet rim hull, pale daggers, faint afterimage
 const cg=r3mCloneGeo()
 r3mMk('clone',cg,basic({vertexColors:true,transparent:true,opacity:.92,toneMapped:true}),6,2)
 r3mMk('cloneRim',cg,basic({side:THREE.BackSide,transparent:true,blending:THREE.AdditiveBlending,depthWrite:false,fog:false}),6,3)
 r3mMk('cloneGhost',cg,basic({vertexColors:true,transparent:true,opacity:.26,depthWrite:false}),6,2)
 r3mMk('armour',r3mShadeArmour(),basic({vertexColors:true}),6,2)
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
 r3mInkPool()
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
 if(r3mPaint)r3mInkFlush()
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

// One translucent mesh for all four awakenings. Each cross-section goes from a
// crisp dark outline through a bright ridge to a transparent edge, so the
// strokes still have a silhouette against snow or sand. All points are pooled.
let r3mPaint=null
function r3mInkPool(){
 const rows=1024,geo=new THREE.BufferGeometry()
 const pos=new THREE.BufferAttribute(new Float32Array(rows*4*3),3)
 const col=new THREE.BufferAttribute(new Float32Array(rows*4*4),4)
 const idx=new THREE.BufferAttribute(new Uint16Array(rows*18),1)
 for(const b of [pos,col,idx])b.setUsage(THREE.DynamicDrawUsage)
 geo.setAttribute('position',pos);geo.setAttribute('color',col);geo.setIndex(idx);geo.setDrawRange(0,0)
 const m=new THREE.Mesh(geo,new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide,
  transparent:true,depthWrite:false,forceSinglePass:true,toneMapped:false,fog:false}))
 m.frustumCulled=false;m.renderOrder=4;m.visible=false
 r3Root.add(m)
 r3mPaint={m,pos,col,idx,n:0,draw:0}
}
function r3mInkRow(first,x,h,z,dx,dh,dz,ink,rim,body,alpha){
 const B=r3mPaint,i=B.n
 if(i+4>B.pos.count)return
 B.pos.setXYZ(i,x+dx,h+dh,z+dz)
 B.pos.setXYZ(i+1,x+dx*.7,h+dh*.7,z+dz*.7)
 B.pos.setXYZ(i+2,x+dx*.26,h+dh*.26,z+dz*.26)
 B.pos.setXYZ(i+3,x-dx,h-dh,z-dz)
 B.col.setXYZW(i,ink.r,ink.g,ink.b,alpha)
 B.col.setXYZW(i+1,rim.r,rim.g,rim.b,alpha)
 B.col.setXYZW(i+2,body.r,body.g,body.b,alpha*.86)
 B.col.setXYZW(i+3,ink.r,ink.g,ink.b,0)
 if(!first){
  const a=B.idx.array
  for(let j=i;j<i+3;j++){
   a[B.draw++]=j-4;a[B.draw++]=j;a[B.draw++]=j-3
   a[B.draw++]=j-3;a[B.draw++]=j;a[B.draw++]=j+1
  }
 }
 B.n+=4
}
function r3mInkFlush(){
 const b=r3mPaint
 b.m.geometry.setDrawRange(0,b.draw);b.m.visible=b.draw>0
 if(b.draw){r3mUp(b.pos,b.n);r3mUp(b.col,b.n);r3mUp(b.idx,b.draw)}
 b.n=b.draw=0
}
// Two crossed lozenges form a four-point glint.
function r3mStar(x,h,z,a,r,col){
 for(let j=0;j<2;j++){
  const c=Math.cos(a+j*Math.PI*.5),s=Math.sin(a+j*Math.PI*.5),d=j?r*.52:r
  r3mS0()
  r3mSP(x-c*d,h,z-s*d,0,0)
  r3mSP(x,h,z,Math.min(4,r*.44),1.2)
  r3mSP(x+c*d,h,z+s*d,0,0)
  r3mS1(col)
 }
}
// Sovereign Spirit: long vermilion silk pennants with fine golden edges.
// Orbiting pennants follow a circular path, then stream straight in a lunge.
function r3mPennant(x,h,z,c,s,lunge,t,i){
 const C=r3mC,steps=r3Gfx.quality==='low'?9:18
 for(let j=0;j<2;j++){
  r3mS0()
  for(let k=0;k<=steps;k++){
   const u=k/steps,q=1-u,v=Math.sin(u*8-t*7+i+j)
   const back=u*(j?45:65)*(lunge?1.35:1)
   const side=u*((j?10:-5)+v*7)+(lunge?0:back*back*.005)
   const px=x-c*back-s*side,pz=z-s*back+c*side,py=h-u*(j?8:14)+u*v*6
   const w=(j?4.2:6.9)*Math.sin(.42+2.72*u)
   r3mInkRow(!k,px,py,pz,-s*w,-c*w*.23,c*w,C.clInkD,j?C.goldRing:C.fire2,j?C.fire1:C.scarlet,.9-.45*u)
   r3mSP(px-s*w,py-c*w*.23,pz+c*w,1.4*q,.8*q)
  }
  r3mS1(C.goldGlow)
 }
}
function r3mSovereign(radius,t){
 const C=r3mC
 for(let j=0;j<3;j++){
  const a=j*r3mTau/3-t*.63
  r3mArc(p.x,p.y,3,radius,a-.95,a+.95,2.1,2.1,.35,.35,C.goldRing,18,true)
  r3mArc(p.x,p.y,3,radius*.93,a-.61,a+.61,1.1,1.1,.25,.25,C.goldRing,12,true)
  const c=Math.cos(a),s=Math.sin(a),x=p.x+c*radius,z=p.y+s*radius
  r3mStar(x,3,z,a,10,C.goldRing)
 }
}
// Storm of Knives: counter-curving gusts sweep back from each ring grip.
function r3mSquall(a,h,r,sg,t){
 const C=r3mC,steps=r3Gfx.quality==='low'?10:20
 for(let j=0;j<2;j++){
  r3mS0()
  for(let k=0;k<=steps;k++){
   const u=k/steps,q=1-u,b=a-sg*(.10+u*(j?1.04:1.29)),s=Math.sin(b),c=Math.cos(b)
   const bow=Math.sin(u*Math.PI)
   const d=r+(j?-1:1)*(9*bow+u*6),w=bow*(j?7:13)*(.95-.3*u)
   const y=h+(j?-1:1)*(bow*7+3*Math.sin(5*u-t*4)*u)
   const x=p.x+c*d,z=p.y+s*d
   r3mInkRow(!k,x,y,z,c*w,-s*w*.23,s*w,C.clInkD,j?C.ice:C.clEye,j?C.jade:C.clGlowD,.97-.4*u)
   r3mSP(x+c*w*.7,y-s*w*.16,z+s*w*.7,2.6*bow,.9*q)
  }
  r3mS1(j?C.ice:C.clEye)
 }
 r3mArc(p.x,p.y,h+5,r+18,a-sg*.4,a-sg*1.53,2.8,1,.7,.15,C.ice,12,true)
}
// Falling Star: split comet tails, with torn outer flames and drifting cinders.
function r3mComet(hd,h,t,tr){
 const C=r3mC,R=hd.r,steps=r3Gfx.quality==='low'?12:26
 const c=Math.cos(hd.a),s=Math.sin(hd.a),orbit=115*(p.area||1)
 for(let j=-1;j<=1;j++){
  r3mS0()
  for(let k=0;k<=steps;k++){
   const u=k/steps,q=1-u,b=u*(j===1?.88:j===-1?.7:1.23),w=R*(j?.42:.94)*q
   const ripple=Math.sin(u*11-t*10+j*2)*.52+Math.sin(u*18-t*7+j)*.28
   const side=R*(j*.65+ripple*u*.66),ca=Math.cos(hd.a-b),sa=Math.sin(hd.a-b)
   let x=hd.x+ca*(orbit+side)-orbit*c,z=hd.y+sa*(orbit+side)-orbit*s
   // During a lash follow the actual path instead of the resting orbit.
   if(hd.mode&&tr.n>=3){
    const f=u*(tr.n-2),k0=Math.floor(f),blend=f-k0
    x=tr.x[k0]+(tr.x[k0+1]-tr.x[k0])*blend+ca*side
    z=tr.z[k0]+(tr.z[k0+1]-tr.z[k0])*blend+sa*side
   }
   const y=h+u*(j?11:16)+u*ripple*10
   r3mInkRow(!k,x,y,z,ca*w,-sa*w*.16,sa*w,C.scarlet,j?C.fire2:C.fierySp,j?C.scarlet:C.fire1,.96-u*.35)
   r3mSP(x,y,z,w*1.15,(j?.12:.42)*q*q)
  }
  r3mS1(j?C.fire1:C.fire2)
 }
 for(let j=0;j<9;j++){
  const u=(t*1.45+j*.618)%1,b=hd.a-u*1.47,d=R*(1.4+.51*Math.cos(j*4))*(j%2?1:-1)
  const sample=hd.mode&&tr.n>=3?Math.floor(u*tr.n):-1
  const ca=Math.cos(b),sa=Math.sin(b)
  const x=(sample<0?hd.x+(ca-c)*orbit:tr.x[sample])+ca*d
  const z=(sample<0?hd.y+(sa-s)*orbit:tr.z[sample])+sa*d
  const w=2*Math.sin(u*Math.PI)
  r3mS0()
  r3mSP(x,h+u*32,z,w*2,.96)
  r3mSP(x+sa*w*6,h+u*33+w*2,z-ca*w*6,0,0)
  r3mS1(j%2?C.fire1:C.fierySp)
 }
}
// Thousand Shades: twin wing-like streamers, and shards of shadow spiralling
// away from the hem. A brief crescent cuts in the throw direction on each echo.
function r3mMantle(cl,h,fa,t,i){
 const c=Math.cos(fa),s=Math.sin(fa),C=r3mC,flash=Math.min(1,Math.max(0,(cl.flash||0)/.15))
 const steps=r3Gfx.quality==='low'?10:19
 // The hood catches a glint when the daggers leave the hand.
 const reach=p.moving?26:19
 r3mStar(cl.x+reach*c,h+6,cl.y+reach*s,fa,5+flash*10,C.orchid)
 for(let j=-1;j<=1;j+=2){
  r3mS0()
  for(let k=0;k<=steps;k++){
   const u=k/steps,v=Math.sin(9*u-6*t+2*i+j),back=u*(j===1?63:76)
   const side=j*(7+18*Math.sin(u*2.38)+v*u*6)
   const x=cl.x-c*back-s*side,z=cl.y-s*back+c*side,y=h-u*10+v*u*12
   const w=2*(1-u)+8*Math.sin(Math.PI*u)
   r3mInkRow(!k,x,y,z,-s*w*j,-c*w*j*.13,c*w*j,C.clInkD,j>0?C.clScarfD:C.orchid,C.clInk,.94-u*.37)
   r3mSP(x-s*w*j,y-c*w*j*.13,z+c*w*j,1.8,1-u)
  }
  r3mS1(j>0?C.clGlow:C.orchid)
  for(let k=0;k<=steps;k++){
   const u=k/steps,b=t*3+i+u*2.44+j*Math.PI*.5,r=12+22*u
   const x=cl.x+Math.cos(b)*r,z=cl.y+Math.sin(b)*r,y=1+20*u*u,w=4.5*Math.sin(u*Math.PI)
   r3mInkRow(!k,x,y,z,w*Math.cos(b),w,w*Math.sin(b),C.clInkD,C.clGlow,C.clInk,.87*(1-u*u))
  }
 }
 for(let j=0;j<5;j++){
  const u=(j*.37+t*.89+i*.53)%1,b=fa+u*1.25+j*3.5
  const x=cl.x+Math.cos(b)*(25+u*11),z=cl.y+Math.sin(b)*(25+u*11)
  const w=Math.sin(u*Math.PI)
  r3mS0()
  r3mSP(x,4+u*33,z,3.3*w,.53*w)
  r3mSP(x-Math.sin(b)*6,7+u*33,z+Math.cos(b)*6,0,.02)
  r3mS1(j%2?C.orchid:C.clGlow)
 }
 if(flash){
  const r=32+(1-flash)*21
  r3mArc(cl.x,cl.y,h-11,r,fa-1.02,fa+.83,2,6,.12,flash,C.orchid,15,true)
  r3mArc(cl.x,cl.y,h-9,r+4,fa-.92,fa+.63,1,3,.08,flash,C.clEye,13,true)
 }
}

// ---------- the weapons ----------
function r3mSwords(blades,gold,trs,dt,t){
 const C=r3mC,G=r3mG,glbBody=gold?G.glbSwordG:G.glbSwordJ,glbAura=gold?G.glbSwordGAura:G.glbSwordJAura
 const body=gold?G.swordG:G.swordJ,ink=gold?G.swordInkG:G.swordInkJ,glow=gold?C.goldGlow:C.jadeGlow
 const len=gold?30:24,S=r3mSS,low=r3Gfx.quality==='low',worldLen=gold?92:78
 const mat=r3mWepState.mats[gold?'glbSwordG':'glbSwordJ']
 if(mat&&mat.emissive)mat.emissiveIntensity=(gold?.68:.62)+.16*Math.sin(t*4.5)
 for(let i=0;i<blades.length&&i<trs.length;i++){
  const b=blades[i],lunge=b.mode?1:0,ca=Math.cos(b.a),sa=Math.sin(b.a)
  const h=lunge?31:37+3*Math.sin(t*3.1+i*2.1)
  const roll=lunge?t*24+i:(gold?.18:.24)+.12*Math.sin(t*2.3+i*1.7),pitch=lunge?0:-.08
  if(glbBody){
   r3mAt(glbBody,b.x,h,b.y,b.a,roll,pitch,worldLen,r3mWhite)
   if(glbAura)r3mAt(glbAura,b.x,h,b.y,b.a,roll,pitch,worldLen,glow,lunge?1.25:(.68+.14*Math.sin(t*5.5+i*2.1)))
  }else{
   r3mAt(ink,b.x,h,b.y,b.a,roll,pitch,S,null)
   r3mAt(body,b.x,h,b.y,b.a,roll,pitch,S,r3mWhite)
  }
  r3mShadow(b.x,b.y,b.a,glbBody?worldLen*.46:len*S*.75,6.5)
  r3mGlowAt(b.x+ca*8,h+3,b.y+sa*8,len*S*(lunge?3.6:2.8),glow,lunge?.46:gold?.2:.24)
  const tr=trs[i]
  r3mTrPush(tr,b.x,b.y,h,dt)
  r3mTrDraw(tr,b.x,b.y,h-1,lunge?11:8,lunge?.6:.42,glow,lunge?1.5:1.7)
  if(!low)r3mTrDraw(tr,b.x,b.y,h-.5,lunge?3.4:2.4,lunge?.5:.28,r3mWhite,2.4)
  // silk tassel streaming from the pommel
  const pomOff=glbBody?worldLen*.44:(len*.35+18)*S
  const tipOff=glbBody?worldLen*.54:len*S
  const bx=b.x-ca*pomOff,bz=b.y-sa*pomOff
  if(gold){
   r3mPennant(bx,h,bz,ca,sa,lunge,t,i)
   r3mStar(b.x+ca*tipOff,h+1,b.y+sa*tipOff,b.a,(lunge?13:9)+4*Math.sin(t*8+i*2),C.goldGlow)
   continue
  }
  r3mStar(b.x+ca*tipOff,h+1,b.y+sa*tipOff,b.a,(lunge?11:6.5)+2.5*Math.sin(t*7+i*2),C.jadeGlow)
  r3mS0()
  for(let j=0;j<5;j++){
   const off=Math.sin(t*9+j*1.25+i)*j*1.9
   r3mSP(bx-ca*j*7-sa*off,h-j*1.5,bz-sa*j*7+ca*off,4.6-j*.7,.9-j*.14)
  }
  r3mS1(C.jadeTassel)
 }
 if(gold)r3mSovereign(72*p.area,t)
}
function r3mHammers(heads,fiery,ballCol,spikeCol,trs,dt,t){
 const C=r3mC,G=r3mG,low=r3Gfx.quality==='low',isTemp=ballCol===C.temp
 const glbHam=fiery?G.glbHamS:G.glbHamI,glbAura=fiery?G.glbHamSAura:G.glbHamIAura
 const hamMat=r3mWepState.mats[fiery?'glbHamS':'glbHamI']
 if(hamMat&&hamMat.emissive){
  hamMat.emissiveIntensity=fiery?(2.1+.55*Math.sin(t*8.5)):(.16+.06*Math.sin(t*4.5))
 }
 // the chains start in the hero model's right hand (r3hHand from r3heroes, refreshed this frame), else at chest height
 let sx=p.x,sz=p.y,sh=34
 if(typeof r3hHand!=='undefined'&&r3hHand.ok&&r3hHand.tick>=r3hTick-1){sx+=r3hHand.x;sz+=r3hHand.z;sh=Math.max(8,Math.min(90,r3hHand.h))}
 for(let i=0;i<heads.length&&i<trs.length;i++){
  const hd=heads[i],R=hd.r,hy=Math.max(30,R+8),lash=hd.mode?1:0
  // chain from the hero's hand to the head (stopping cleanly at the shackle ring when GLB is active)
  const dx=hd.x-sx,dz=hd.y-sz,d=Math.hypot(dx,dz),ang=Math.atan2(dz,dx)
  const chainLen=glbHam?Math.max(0,d-R*1.18):d
  const ux=d>1e-4?dx/d:1,uz=d>1e-4?dz/d:0
  const n=Math.min(30,Math.floor(chainLen/8.4)),slope=Math.atan2(hy-sh,d||1)
  const lkPool=fiery?G.linkHot:G.link
  for(let j=0;j<n;j++){
   const f=(j+.6)/(n+.4)
   const lx=sx+ux*chainLen*f,lz=sz+uz*chainLen*f
   r3mAt(lkPool,lx,sh+(hy-sh)*f-Math.sin(Math.PI*f)*6,lz,ang,j%2?Math.PI/2:0,slope,1,fiery?(j%2?C.chainHot:C.fire1):(isTemp?C.tempTint:C.chain))
  }
  if(glbHam){
   const hs=R*1.08,roll=-hd.a*2.1+i*1.7
   r3mD.rotation.set(roll,-ang,slope);r3mD.position.set(hd.x,hy,hd.y);r3mD.scale.set(hs,hs,hs)
   r3mPut(glbHam,isTemp?C.tempTint:r3mWhite)
   if(glbAura){
    const auraCol=fiery?C.fireAura:(isTemp?C.tempAura:C.ironAura)
    const auraK=fiery?(lash?1.45:(.95+.22*Math.sin(t*11+i))):(lash?1.15:((isTemp?.72:.52)+.12*Math.sin(t*6+i)))
    r3mPut(glbAura,auraCol,auraK)
   }
  }else{
   const spin=-hd.a*2.2
   r3mD.rotation.set(.35,spin,.2);r3mD.position.set(hd.x,hy,hd.y);r3mD.scale.set(R,R,R)
   r3mPut(G.hamInk,null);r3mPut(G.hamBall,ballCol);r3mPut(G.hamSpike,spikeCol)
   if(fiery)r3mPut(G.hot,r3mWhite)
  }
  r3mShadow(hd.x,hd.y,0,R*1.05,R*1.05)
  const tr=trs[i]
  r3mTrPush(tr,hd.x,hd.y,hy,dt)
  if(fiery){
   r3mComet(hd,hy,t,tr)
   r3mTrDraw(tr,hd.x,hd.y,hy,R*1.5,.42,C.fire1,1.7)
   if(!low)r3mTrDraw(tr,hd.x,hd.y,hy+1,R*.5,.3,C.fierySp,2.6)
   r3mGlowAt(hd.x,hy+4,hd.y,R*(lash?4.4:3.9),C.fire2,(lash?.34:.24)+.06*Math.sin(t*31+i))
   for(let k=2;k<tr.n&&k<9;k+=3)r3mGlowAt(tr.x[k],tr.h[k]+3+k,tr.z[k],R*(2.4-k*.2),C.fire1,.26-k*.025)
  }else{
   r3mTrDraw(tr,hd.x,hd.y,hy,R*1.3,lash?.42:.28,isTemp?C.tempAura:C.steelTr,1.5)
   r3mGlowAt(hd.x,hy+3,hd.y,R*(lash?3.4:2.7),isTemp?C.tempAura:C.ironAura,(lash?.36:isTemp?.24:.18)+.04*Math.sin(t*14+i))
  }
 }
}
function r3mBladeRing(spin,n,r,col,glow,t,squall=false){
 const G=r3mG,C=r3mC,sg=Math.sign(spin||1)
 for(let j=0;j<n;j++){
  const a=spin+j*r3mTau/n,x=p.x+Math.cos(a)*r,z=p.y+Math.sin(a)*r,h=34+4*Math.sin(t*4+j*1.7)
  const head=a+Math.PI/2*sg
  const roll=(squall?.24:.75)*sg
  r3mAt(G.knifeInk,x,h,z,head,roll,0,r3mKS,null)
  r3mAt(G.knife,x,h,z,head,roll,0,r3mKS,col)
  r3mShadow(x,z,head,16,4.5)
  r3mGlowAt(x,h+2,z,46,glow,.32)
  if(squall){
   r3mSquall(a,h,r,sg,t)
   r3mStar(x-Math.sin(a)*sg*28,h+2,z+Math.cos(a)*sg*28,a,7+4*Math.sin(t*8+j*3),C.ice)
  }else r3mArc(p.x,p.y,h-1,r,a,a-sg*.95,8,1,.62,0,glow,7,false)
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
 const ink=dark?C.clInkD:C.clInk,glow=dark?C.clGlowD:C.clGlow
 const fa=(p.dx||p.dy)?Math.atan2(p.dy,p.dx):0,ca=Math.cos(fa),sa=Math.sin(fa),mv=p.moving?1:0
 for(let i=0;i<list.length;i++){
  const cl=list[i],fl=cl.flash>0?1:0,bob=1.6*Math.sin(t*2.2+i*2.4),lean=mv?-.24:-.1
  r3mD.rotation.set(0,-fa,lean);r3mD.position.set(cl.x,bob+2,cl.y);r3mD.scale.set(S,S,S)
  r3mPut(G.clone,ink,dark?2.6:2.4)
  if(dark)r3mPut(G.armour,r3mWhite)
  r3mPut(G.cloneDag,C.clSteel,fl?1.5:1)
  r3mD.scale.set(S*1.075,S*1.035,S*1.075)
  r3mPut(G.cloneRim,glow,fl?1.6:(dark?1.1:.8))
  if(mv){
   r3mD.scale.set(S,S,S);r3mD.position.set(cl.x-p.dx*20,bob+2,cl.y-p.dy*20)
   r3mPut(G.cloneGhost,glow,.6)
  }
  r3mShadow(cl.x,cl.y,0,19,15)
  r3mGlowAt(cl.x,30,cl.y,dark?92:fl?180:120,glow,fl?.5:.16)
  const eyeDist=dark&&mv?22:10
  r3mGlowAt(cl.x+ca*eyeDist*S,(54+bob)*S,cl.y+sa*eyeDist*S,15,dark?C.clEyeD:C.clEye,1)
  // scarf trailing from the neck
  const nx=cl.x-ca*4,nz=cl.y-sa*4,nh=(48+bob)*S
  if(dark){r3mMantle(cl,nh,fa,t,i);continue}
  r3mS0()
  for(let j=0;j<6;j++){
   const off=Math.sin(t*8+j*1.1+i*2)*j*(mv?1.4:2.1)
   r3mSP(nx-ca*j*8-sa*off,nh+Math.sin(t*5+j)*1.5+(mv?j*.8:-j*2.2),nz-sa*j*8+ca*off,8-j*.9,1-j*.12)
  }
  r3mS1(C.clScarf)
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
 if(p.weapons.knives&&aw.knives&&(w=ws.knives))r3mBladeRing(w.spin||0,4,88*area,C.knBlade,C.knGlow,t,true)
 if(p.fused.vermilion&&(w=ws.vermilion)&&w.bird)r3mBirdDraw(w.bird,dt,t)
 if(p.weapons.shade&&(w=ws.shade)&&w.clones)r3mClones(w.clones,!!aw.shade,t)
 if(p.fused.eclipse&&(w=ws.eclipse)&&w.clones)r3mClones(w.clones,true,t)
 r3mFlush()
}
function r3mBegin(){
 if(!r3mD)return
 const cast=!!(r3Gfx.shadows&&r3Gfx.quality!=='low')
 for(const k of ['swordJ','swordG','knife','hamBall','hamSpike','clone','glbSwordJ','glbSwordG','glbHamI','glbHamS'])if(r3mG[k])r3mG[k].mesh.castShadow=cast
 for(const k in r3mTr)for(const tr of r3mTr[k])tr.n=0
 r3mRibN=0;r3mFlush()
 r3mBird.g.visible=false
}
if(window.THREE&&typeof r3Layer==='function'){
 r3Layer({name:'held',order:55,init:r3mBuild,begin:r3mBegin,frame:r3mFrame,
  end(){if(!r3mD)return;r3mRibN=0;r3mFlush();r3mBird.g.visible=false}})
 r3Native.held=true
}
