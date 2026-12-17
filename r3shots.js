// r3shots.js: every arts.js projectile (artRun.shots) rendered natively in 3D. Prefix r3s.
// One InstancedMesh per part (blade, ink outline, hilt, trail, glow, petals, paper, feather, dragon, gourd...).
// World (x,y) -> three (x,h,y); a shot at angle a points along (cos a, 0, sin a) = rotation.y of -a.
const r3sCap=256
const r3sSC=2
const r3sG={}
let r3sD=null,r3sTmp=null,r3sWhite=null,r3sOn=false
const r3sLooks={
 blade:{t:'b',len:15,w:4,col:'#ebfff5',tr:'#81ffe1',trl:40,trw:5,glow:'#81ffe1',gs:30},
 heaven:{t:'b',len:18,w:5,col:'#fff4c9',tr:'#ffd36b',trl:46,trw:6,glow:'#ffd36b',gs:36},
 myriad:{t:'b',len:17,w:4.5,col:'#f3fffb',tr:'#b8fff0',trl:48,trw:5,glow:'#ffd98a',gs:34},
 dagger:{t:'b',len:12,w:3,col:'#e6dbff',tr:'#c7a6ff',trl:24,trw:4,glow:'#c7a6ff',gs:20,hilt:'#c09351'},
 lotus:{t:'b',len:13,w:3.5,col:'#f1e6ff',tr:'#ff9fd8',trl:28,trw:5,glow:'#ff9fd8',gs:30,hilt:'#c09351'},
 shadow:{t:'b',len:12,w:3.5,col:'#8d6bff',tr:'#5a3fa8',trl:30,trw:8,glow:'#6a4cc0',gs:24},
 umbra:{t:'b',len:13,w:4,col:'#1c1230',tr:'#9a6bff',trl:30,trw:6,glow:'#9a6bff',gs:34},
 knife:{t:'b',len:12,w:3,col:'#f1f1f6',tr:'#d8d2e6',trl:22,trw:3,hilt:'#8d7350'},
 steel:{t:'b',len:14,w:3.5,col:'#e3e9f2',tr:'#9fb0c4',trl:30,trw:4,hilt:'#5d6878'},
 petal:{t:'p',col:'#ff947e',glow:'#ffe3c9',gs:14},
 bloom:{t:'p',col:'#ffb347',glow:'#ff6a3d',gs:44},
 talisman:{t:'t',paper:'#ffe08a',mark:'#c0392b'},
 sunseal:{t:'t',paper:'#fff0b0',mark:'#e0572a',glow:'#ffcf4a',gs:44},
 bluefire:{t:'t',paper:'#e8fbff',mark:'#2a8fd8',glow:'#7fe3ff',gs:52},
 feather:{t:'f',glow:'#ff6a3d',gs:34},
 dragon:{t:'d'},
 wave:{t:'w',col:'#9cc4ff',tr:'#e6f0ff'},
 inkdot:{t:'i',col:'#1a1714',tr:'#efe2c0'},
 crescent:{t:'c',col:'#eef3e0',glow:'#c3e070',gs:34}
}
function r3sCol(v){return v instanceof THREE.Color?v:new THREE.Color(v)}

function r3sTexTrail(){
 const cv=document.createElement('canvas');cv.width=64;cv.height=16
 const g=cv.getContext('2d')
 let gr=g.createLinearGradient(0,0,64,0);gr.addColorStop(0,'rgba(255,255,255,0)');gr.addColorStop(.6,'rgba(255,255,255,.4)');gr.addColorStop(1,'rgba(255,255,255,1)')
 g.fillStyle=gr;g.fillRect(0,0,64,16)
 const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;return t
}
function r3sTexGlow(){
 const cv=document.createElement('canvas');cv.width=cv.height=64
 const g=cv.getContext('2d'),gr=g.createRadialGradient(32,32,0,32,32,32)
 gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.25,'rgba(255,255,255,.55)');gr.addColorStop(1,'rgba(255,255,255,0)')
 g.fillStyle=gr;g.fillRect(0,0,64,64)
 const t=new THREE.CanvasTexture(cv);t.encoding=THREE.sRGBEncoding;return t
}
// Merge geometries (already transformed) into one non-indexed geometry with a vertex colour attribute.
function r3sMerge(parts){
 const gs=parts.map(p=>p.geo.index?p.geo.toNonIndexed():p.geo)
 let n=0;for(const g of gs)n+=g.attributes.position.count
 const pos=new Float32Array(n*3),col=new Float32Array(n*3);let o=0
 gs.forEach((g,i)=>{
  const a=g.attributes.position,c=r3sCol(parts[i].color)
  for(let k=0;k<a.count;k++){
   pos[(o+k)*3]=a.getX(k);pos[(o+k)*3+1]=a.getY(k);pos[(o+k)*3+2]=a.getZ(k)
   col[(o+k)*3]=c.r;col[(o+k)*3+1]=c.g;col[(o+k)*3+2]=c.b
  }
  o+=a.count
 })
 const geo=new THREE.BufferGeometry()
 geo.setAttribute('position',new THREE.BufferAttribute(pos,3))
 geo.setAttribute('color',new THREE.BufferAttribute(col,3))
 return geo
}
function r3sMk(name,geo,mat,cap,order){
 const m=new THREE.InstancedMesh(geo,mat,cap||r3sCap)
 m.frustumCulled=false;m.count=0;m.renderOrder=order||0
 m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
 m.setColorAt(0,r3sWhite);m.instanceColor.setUsage(THREE.DynamicDrawUsage)
 m.visible=false;m.castShadow=false;m.receiveShadow=false
 r3Root.add(m)
 r3sG[name]={mesh:m,n:0,cap:cap||r3sCap}
}
function r3sBuild(){
 r3sD=new THREE.Object3D();r3sD.rotation.order='YXZ'
 r3sTmp=new THREE.Color();r3sWhite=new THREE.Color(1,1,1)
 const basic=(o)=>new THREE.MeshBasicMaterial(Object.assign({toneMapped:false,forceSinglePass:true},o))
 // blade: swallow-tailed arrow, flat, with a little thickness
 const sh=new THREE.Shape();sh.moveTo(1,0);sh.lineTo(-1.4,1);sh.lineTo(-.8,0);sh.lineTo(-1.4,-1);sh.closePath()
 const bg=new THREE.ExtrudeGeometry(sh,{depth:1,bevelEnabled:false});bg.translate(0,0,-.5);bg.rotateX(-Math.PI/2)
 r3sMk('ink',bg,basic({color:0x0b1719}))
 r3sMk('blade',bg,basic({}))
 const hg=new THREE.BoxGeometry(1,1,1)
 r3sMk('hilt',hg,basic({}))
 // tapering ribbon: full width at the head (x=0), a point at the tail (x=-1)
 const tg=new THREE.BufferGeometry()
 tg.setAttribute('position',new THREE.BufferAttribute(new Float32Array([0,0,-.5, 0,0,.5, -1,0,0]),3))
 tg.setAttribute('uv',new THREE.BufferAttribute(new Float32Array([1,0, 1,1, 0,.5]),2))
 const tm=basic({map:r3sTexTrail(),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false,side:THREE.DoubleSide})
 r3sMk('trail',tg,tm,r3sCap,2)
 r3sMk('core',tg,tm,r3sCap,2)
 const gm=basic({map:r3sTexGlow(),transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,fog:false})
 r3sMk('glow',new THREE.PlaneGeometry(1,1),gm,r3sCap*2,3)
 // five-petal flower, flat
 const pp=[]
 for(let i=0;i<5;i++){
  const e=new THREE.Shape();e.absellipse(0,0,8,3,0,Math.PI*2,false)
  const g=new THREE.ShapeGeometry(e,10);g.translate(8,0,0);g.rotateZ(i*Math.PI*2/5);g.rotateX(-Math.PI/2)
  pp.push({geo:g,color:'#ffffff'})
 }
 r3sMk('petal',r3sMerge(pp),basic({vertexColors:true,side:THREE.DoubleSide}))
 // talisman paper + red marks
 const pg=new THREE.PlaneGeometry(12,18);pg.rotateX(-Math.PI/2)
 r3sMk('paper',pg,basic({side:THREE.DoubleSide}))
 const a1=new THREE.PlaneGeometry(3,12);a1.rotateX(-Math.PI/2);a1.translate(0,.35,0)
 const a2=new THREE.PlaneGeometry(8,2);a2.rotateX(-Math.PI/2);a2.translate(0,.35,-3)
 r3sMk('mark',r3sMerge([{geo:a1,color:'#fff'},{geo:a2,color:'#fff'}]),basic({side:THREE.DoubleSide}))
 // feather: lens + gold spine
 const fe=new THREE.Shape();fe.absellipse(0,0,13,4.5,0,Math.PI*2,false)
 const fg=new THREE.ShapeGeometry(fe,16);fg.rotateX(-Math.PI/2)
 const sp=new THREE.BoxGeometry(25,.6,1.2);sp.translate(0,.4,0)
 r3sMk('feather',r3sMerge([{geo:fg,color:'#ff6a3d'},{geo:sp,color:'#ffd36b'}]),basic({vertexColors:true,side:THREE.DoubleSide}))
 // dragon
 r3sMk('dgBody',new THREE.SphereGeometry(1,10,8),basic({transparent:true,opacity:.88}),160)
 const hc=new THREE.ConeGeometry(12,28,6);hc.rotateZ(-Math.PI/2);hc.translate(8,0,0);hc.scale(1,.55,1)
 const hp=[{geo:hc,color:'#d8f4ff'}]
 for(const sgn of[-1,1]){
  const hb=new THREE.BoxGeometry(18,1.6,1.6);hb.rotateY(-sgn*Math.atan2(11,14));hb.translate(-3,2,sgn*14.5)
  hp.push({geo:hb,color:'#ffe9a0'})
 }
 r3sMk('dgHead',r3sMerge(hp),basic({vertexColors:true}),40)
 // gourd: two bulbs, red band, stopper
 const b1=new THREE.SphereGeometry(8,12,9);b1.translate(0,-2,0)
 const b2=new THREE.SphereGeometry(5.2,12,9);b2.translate(0,7,0)
 const b3=new THREE.CylinderGeometry(6,6,2.6,10);b3.translate(0,3.2,0)
 const b4=new THREE.SphereGeometry(2.4,8,6);b4.translate(0,12.5,0)
 r3sMk('gourd',r3sMerge([{geo:b1,color:'#c77a3a'},{geo:b2,color:'#d98d47'},{geo:b3,color:'#a3282a'},{geo:b4,color:'#6b3b1a'}]),basic({vertexColors:true}),r3sCap)
 // wave: pale additive crescent fill + thin bright rim, unit radius (scaled by the live hit radius)
 const wf=new THREE.Shape();wf.absarc(-.55,0,1,-1,1,false);wf.absarc(-.9,0,1.02,.95,-.95,true)
 const wg=new THREE.ShapeGeometry(wf,14);wg.rotateX(-Math.PI/2)
 r3sMk('wave',wg,basic({transparent:true,opacity:.4,depthWrite:false,blending:THREE.AdditiveBlending,fog:false,side:THREE.DoubleSide}),r3sCap,2)
 const wr=new THREE.RingGeometry(.955,1,20,1,-.9,1.8);wr.translate(-.55,0,0);wr.rotateX(-Math.PI/2)
 r3sMk('waveRim',wr,basic({transparent:true,opacity:.9,depthWrite:false,blending:THREE.AdditiveBlending,fog:false,side:THREE.DoubleSide}),r3sCap,3)
 // awakened broadsword crescent: solid pale blade-qi moon
 const cf=new THREE.Shape();cf.absarc(-.4,0,1,-1.2,1.2,false);cf.absarc(-.85,0,1.05,1.1,-1.1,true)
 const cg=new THREE.ShapeGeometry(cf,14);cg.rotateX(-Math.PI/2)
 r3sMk('cres',cg,basic({side:THREE.DoubleSide}))
 // ink drop: dark ball inside a slightly larger pale one
 r3sMk('dotRim',new THREE.SphereGeometry(1,10,8),basic({}))
 r3sMk('dot',new THREE.SphereGeometry(1,10,8),basic({}))
 const sg=new THREE.CircleGeometry(1,16);sg.rotateX(-Math.PI/2)
 r3sMk('shadow',sg,basic({color:0x07191c,transparent:true,opacity:.4,depthWrite:false,fog:false}),r3sCap,1)
 for(const k in r3sLooks){
  const L=r3sLooks[k]
  for(const f of['col','tr','glow','hilt','paper','mark'])if(typeof L[f]==='string')L[f]=new THREE.Color(L[f])
 }
}
function r3sPut(g,col,k){
 if(g.n>=g.cap)return
 r3sD.updateMatrix()
 g.mesh.setMatrixAt(g.n,r3sD.matrix)
 if(col){
  if(k!==undefined&&k!==1){r3sTmp.copy(col).multiplyScalar(k);col=r3sTmp}
  g.mesh.setColorAt(g.n,col)
 }
 g.n++
}
function r3sGlow(x,h,z,size,col,k){
 r3sD.quaternion.copy(r3Camera.quaternion)
 r3sD.position.set(x,h,z);r3sD.scale.set(size,size,1)
 r3sPut(r3sG.glow,col,k)
}
function r3sFlat(g,x,h,z,a,sx,sy,sz,col,k,rx,rz){
 r3sD.rotation.set(rx||0,-a,rz||0);r3sD.position.set(x,h,z);r3sD.scale.set(sx,sy,sz)
 r3sPut(g,col,k)
}
function r3sUp(a,n){a.updateRange.offset=0;a.updateRange.count=n*a.itemSize;a.needsUpdate=true}
function r3sFlush(){
 for(const k in r3sG){
  const g=r3sG[k],m=g.mesh
  m.count=g.n;m.visible=g.n>0
  if(g.n){r3sUp(m.instanceMatrix,g.n);r3sUp(m.instanceColor,g.n)}
  g.n=0
 }
}
function r3sFrame(dt,t){
 if(!r3sD)return
 const ar=typeof artRun!=="undefined"?artRun:null
 if(!ar||!ar.shots||!ar.shots.length){r3sFlush();return}
 const sots=ar.shots,H=24,G=r3sG,fl=.8+.2*Math.sin(t*30),SC=r3sSC
 for(let i=0;i<sots.length&&i<r3sCap;i++){
  const s=sots[i],a=s.a,ca=Math.cos(a),sa=Math.sin(a),x=s.x,z=s.y
  if(s.lob){
   const k=Math.min(1,s.age/(s.flight||1)),h=Math.sin(Math.PI*k)*85
   r3sFlat(G.shadow,x,1,z,0,11*(1-h/260),1,11*(1-h/260))
   r3sFlat(G.gourd,x,16+h,z,a,1.3,1.3,1.3,r3sWhite,1,0,s.age*9)
   continue
  }
  let L=r3sLooks[s.look]||r3sLooks.blade
  if(L.bySrc&&L.bySrc[s.src])L=L.bySrc[s.src]   // a look may vary by source (wave 8: thorn darts of briar are violet)
  if(L.t==='b'){
   r3sFlat(G.ink,x,H-.8,z,a,L.len*SC*1.12,L.w*.9,L.w*SC*1.35,r3sInk)
   r3sFlat(G.blade,x,H,z,a,L.len*SC,L.w*.7,L.w*SC,L.col)
   if(L.hilt){
    r3sFlat(G.hilt,x-ca*8.5*SC,H+1.2,z-sa*8.5*SC,a,5*SC,2.5*SC,3*SC,L.hilt)
   }
   const tl=Math.max(30,Math.min(40,L.trl))*SC
   r3sFlat(G.trail,x-ca*3*SC,H-.5,z-sa*3*SC,a,tl,1,L.trw*SC*1.25,L.tr,1.1)
   r3sFlat(G.core,x-ca*3*SC,H-.2,z-sa*3*SC,a,tl*.7,1,L.trw*SC*.4,r3sWhite,.85)
   if(L.glow)r3sGlow(x,H+3,z,L.gs*SC*.8,L.glow,.4*fl)
  }else if(L.t==='p'){
   const sp=s.age*14
   r3sD.rotation.set(.45,sp,.25)
   r3sD.position.set(x,H+4,z);r3sD.scale.set(1.5,1.5,1.5)
   r3sPut(G.petal,L.col)
   r3sGlow(x,H+4,z,L.gs*1.4,L.glow,.7*fl)
  }else if(L.t==='t'){
   const roll=Math.sin(s.age*12)*.55
   r3sFlat(G.paper,x,H+3,z,a,SC,SC,SC,L.paper,1,roll,.35)
   r3sFlat(G.mark,x,H+3,z,a,SC,SC,SC,L.mark,1,roll,.35)
   if(L.glow)r3sGlow(x,H+4,z,L.gs*1.3,L.glow,.6*fl)
  }else if(L.t==='w'){
   const r=Math.max(12,s.r||16)*1.05,al=Math.min(1,(s.life||1)*3)
   r3sFlat(G.wave,x,H-2,z,a,r,1,r,L.col,.9*al)
   r3sFlat(G.waveRim,x,H-1,z,a,r,1,r,L.tr,al)
   r3sFlat(G.waveRim,x-ca*r*.3,H+1,z-sa*r*.3,a,r*.7,1,r*.7,L.tr,.5*al)
  }else if(L.t==='i'){
   r3sFlat(G.shadow,x-ca*9*SC,H-2,z-sa*9*SC,a,9*SC,1,3*SC,r3sInk,2.2)
   r3sD.rotation.set(0,0,0);r3sD.position.set(x,H,z);r3sD.scale.set(7.4,7.4,7.4);r3sPut(G.dotRim,L.tr)
   r3sD.position.set(x,H+.6,z);r3sD.scale.set(5.8,5.8,5.8);r3sPut(G.dot,L.col)
  }else if(L.t==='c'){
   const r=(s.r||22)*1.5
   r3sFlat(G.cres,x,H,z,a,r,1,r,L.col)
   r3sGlow(x,H+3,z,r*3,L.glow,.5*fl)
   r3sFlat(G.trail,x-ca*r*.5,H-1,z-sa*r*.5,a,60,1,r*1.1,L.glow,.8)
  }else if(L.t==='f'){
   const roll=Math.sin(s.age*10)*.5
   r3sFlat(G.feather,x,H+2,z,a,SC,SC,SC,r3sWhite,1,roll,0)
   r3sGlow(x,H+3,z,L.gs*1.4,L.glow,.65*fl)
   r3sFlat(G.trail,x-ca*8*SC,H-1,z-sa*8*SC,a,30*SC,1,7*SC,L.glow,1.0)
  }else{
   // azure dragon
   const sc=1.4*(s.r||30)/30
   for(let j=7;j>=1;j--){
    const lx=-j*13*sc,lz=Math.sin(s.age*14-j*.9)*9*sc,rad=(13-j*1.1)*sc*1.1
    r3sD.rotation.set(0,0,0)
    r3sD.position.set(x+lx*ca-lz*sa,H+3,z+lx*sa+lz*ca);r3sD.scale.set(rad,rad*.8,rad)
    r3sPut(G.dgBody,j%2?r3sDgA:r3sDgB,.55+.06*(8-j))
   }
   r3sFlat(G.dgHead,x,H+3,z,a,sc*1.1,sc*1.1,sc*1.1,r3sWhite)
   r3sGlow(x+ca*4*sc,H+6,z+sa*4*sc,34*sc*2,r3sDgG,.55*fl)
  }
 }
 r3sFlush()
}
const r3sInk=new (window.THREE?THREE.Color:Object)(0x0b1719)
let r3sDgA=null,r3sDgB=null,r3sDgG=null
r3Layer({name:'shots',order:20,
 init(){
  r3sBuild()
  r3sDgA=new THREE.Color('#4fb6ff');r3sDgB=new THREE.Color('#9fe2ff');r3sDgG=new THREE.Color('#7fd4ff')
  // No render here (it compiled the whole scene: 700-800 ms in init). r3Prewarm (lobby warm-up and r3Begin) draws
  // every hidden pool once, which compiles these programs and uploads the geometries behind the run start.
  for(const k in r3sG)r3sG[k].mesh.visible=false
 },
 begin(){r3sFlush();for(const k in r3sG)r3sG[k].mesh.visible=false},
 frame:r3sFrame,
 end(){for(const k in r3sG){r3sG[k].n=0;r3sG[k].mesh.visible=false}}
})
r3Native.shots=true
